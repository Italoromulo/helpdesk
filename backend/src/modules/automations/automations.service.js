import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { slaService } from '../sla/sla.service.js';
import { notificationsService } from '../notifications/notifications.service.js';

const TECH_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
};

const NEXT_PRIORITY = {
  LOW: 'MEDIUM',
  MEDIUM: 'HIGH',
  HIGH: 'CRITICAL',
  CRITICAL: 'CRITICAL',
};

const RULE_INCLUDE = {
  conditionCategory: { select: { id: true, name: true } },
  actionTechnician: { select: TECH_SELECT },
  _count: { select: { executions: true } },
};

function matchesRule(rule, ticket) {
  if (rule.conditionCategoryId && ticket.categoryId !== rule.conditionCategoryId) {
    return false;
  }
  if (rule.conditionPriority && ticket.priority !== rule.conditionPriority) {
    return false;
  }
  if (rule.conditionKeyword) {
    const kw = rule.conditionKeyword.toLowerCase();
    const haystack = `${ticket.title || ''} ${ticket.description || ''}`.toLowerCase();
    if (!haystack.includes(kw)) {
      return false;
    }
  }
  return true;
}

async function pickLeastLoadedTechnician() {
  const now = new Date();
  const technicians = await prisma.user.findMany({
    where: {
      role: 'TECHNICIAN',
      active: true,
      isAvailable: true,
      OR: [{ unavailableUntil: null }, { unavailableUntil: { lte: now } }],
    },
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          assignedTickets: {
            where: { status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_USER'] } },
          },
        },
      },
    },
  });
  if (technicians.length === 0) return null;
  technicians.sort((a, b) => a._count.assignedTickets - b._count.assignedTickets);
  return technicians[0];
}

async function getActiveAdminIds() {
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN', active: true },
    select: { id: true },
  });
  return admins.map((a) => a.id);
}

async function executeRuleOnTicket(rule, ticket, trigger, actorId) {
  const alreadyRan = await prisma.automationExecutionLog.findUnique({
    where: {
      ruleId_ticketId_trigger: {
        ruleId: rule.id,
        ticketId: ticket.id,
        trigger,
      },
    },
  });
  if (alreadyRan) return false;

  let details = '';
  let status = 'EXECUTED';

  if (rule.actionType === 'ASSIGN_TECHNICIAN') {
    let targetTechId = rule.actionTechnicianId;
    if (!targetTechId) {
      const picked = await pickLeastLoadedTechnician();
      targetTechId = picked?.id || null;
    }

    if (!targetTechId || ticket.technicianId) {
      status = 'SKIPPED';
      details = ticket.technicianId
        ? 'Chamado já possui técnico atribuído'
        : 'Nenhum técnico ativo disponível';
    } else {
      const nextStatus = ticket.status === 'OPEN' ? 'IN_PROGRESS' : ticket.status;
      await prisma.$transaction(async (tx) => {
        await tx.ticket.update({
          where: { id: ticket.id },
          data: {
            technicianId: targetTechId,
            status: nextStatus,
          },
        });
        await tx.ticketHistory.create({
          data: {
            ticketId: ticket.id,
            actorId: actorId || ticket.requesterId,
            action: 'ASSIGNED',
            field: 'technicianId',
            oldValue: null,
            newValue: targetTechId,
            metadata: { automationRuleId: rule.id, automationRuleName: rule.name },
          },
        });
        if (nextStatus !== ticket.status) {
          await tx.ticketHistory.create({
            data: {
              ticketId: ticket.id,
              actorId: actorId || ticket.requesterId,
              action: 'STATUS_CHANGED',
              field: 'status',
              oldValue: ticket.status,
              newValue: nextStatus,
            },
          });
        }
      });

      ticket.technicianId = targetTechId;
      ticket.status = nextStatus;

      await notificationsService.dispatch({
        recipientIds: [targetTechId],
        actorId: actorId || ticket.requesterId,
        ticketId: ticket.id,
        type: 'TICKET_ASSIGNED',
        title: `Chamado atribuído automaticamente: ${ticket.protocol}`,
        message: `Regra "${rule.name}" atribuiu o chamado "${ticket.title}" para você.`,
      });

      details = `Atribuído automaticamente ao técnico (${rule.actionTechnician?.name || 'Balanceamento'})`;
    }
  } else if (rule.actionType === 'SET_PRIORITY') {
    const targetPriority = rule.actionPriority;
    if (!targetPriority || ticket.priority === targetPriority) {
      status = 'SKIPPED';
      details = 'Prioridade já corresponde ao alvo';
    } else {
      const oldPriority = ticket.priority;
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        const deadlines = await slaService.recalculateOnPriorityChange(
          ticket,
          targetPriority,
          now,
          tx
        );
        await tx.ticket.update({
          where: { id: ticket.id },
          data: {
            priority: targetPriority,
            firstResponseDueAt: deadlines.firstResponseDueAt,
            resolutionDueAt: deadlines.resolutionDueAt,
          },
        });
        await tx.ticketHistory.create({
          data: {
            ticketId: ticket.id,
            actorId: actorId || ticket.requesterId,
            action: 'PRIORITY_CHANGED',
            field: 'priority',
            oldValue: oldPriority,
            newValue: targetPriority,
            metadata: { automationRuleId: rule.id, automationRuleName: rule.name },
          },
        });
      });
      ticket.priority = targetPriority;
      details = `Prioridade alterada de ${oldPriority} para ${targetPriority}`;
    }
  } else if (rule.actionType === 'ESCALATE_PRIORITY') {
    const oldPriority = ticket.priority;
    const nextPriority = NEXT_PRIORITY[oldPriority] || 'CRITICAL';
    if (nextPriority !== oldPriority) {
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        const deadlines = await slaService.recalculateOnPriorityChange(
          ticket,
          nextPriority,
          now,
          tx
        );
        await tx.ticket.update({
          where: { id: ticket.id },
          data: {
            priority: nextPriority,
            firstResponseDueAt: deadlines.firstResponseDueAt,
            resolutionDueAt: deadlines.resolutionDueAt,
          },
        });
        await tx.ticketHistory.create({
          data: {
            ticketId: ticket.id,
            actorId: actorId || ticket.requesterId,
            action: 'PRIORITY_CHANGED',
            field: 'priority',
            oldValue: oldPriority,
            newValue: nextPriority,
            metadata: { automationRuleId: rule.id, escalated: true },
          },
        });
      });
      ticket.priority = nextPriority;
    }

    const adminIds = await getActiveAdminIds();
    const recipients = [...new Set([...adminIds, ...(ticket.technicianId ? [ticket.technicianId] : [])])];
    await notificationsService.dispatch({
      recipientIds: recipients,
      actorId: actorId || ticket.requesterId,
      ticketId: ticket.id,
      type: trigger === 'SLA_BREACHED' ? 'SLA_BREACHED' : 'TICKET_PRIORITY_CHANGED',
      title: `Escalonamento automático: ${ticket.protocol}`,
      message: `Regra "${rule.name}" escalonou o chamado "${ticket.title}" (${oldPriority} → ${nextPriority}).`,
    });

    details =
      nextPriority !== oldPriority
        ? `Escalonado de ${oldPriority} para ${nextPriority} e administradores notificados`
        : 'Administradores notificados (prioridade já Crítica)';
  } else if (rule.actionType === 'NOTIFY_ADMINS') {
    const adminIds = await getActiveAdminIds();
    await notificationsService.dispatch({
      recipientIds: adminIds,
      actorId: actorId || ticket.requesterId,
      ticketId: ticket.id,
      type: trigger === 'SLA_BREACHED' ? 'SLA_BREACHED' : 'TICKET_CREATED',
      title: `Alerta automático: ${ticket.protocol}`,
      message: `Regra "${rule.name}" disparada para o chamado "${ticket.title}".`,
    });
    details = `${adminIds.length} administrador(es) notificado(s)`;
  }

  try {
    await prisma.automationExecutionLog.create({
      data: {
        ruleId: rule.id,
        ticketId: ticket.id,
        trigger,
        status,
        details,
      },
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      return false;
    }
    throw err;
  }

  return status === 'EXECUTED';
}

export const automationsService = {
  async listRules() {
    return prisma.automationRule.findMany({
      include: RULE_INCLUDE,
      orderBy: [{ priorityOrder: 'asc' }, { createdAt: 'desc' }],
    });
  },

  async createRule(payload, user, meta = {}) {
    const rule = await prisma.$transaction(async (tx) => {
      const created = await tx.automationRule.create({
        data: {
          name: payload.name,
          description: payload.description || null,
          active: payload.active ?? true,
          trigger: payload.trigger,
          conditionCategoryId: payload.conditionCategoryId || null,
          conditionPriority: payload.conditionPriority || null,
          conditionKeyword: payload.conditionKeyword || null,
          actionType: payload.actionType,
          actionTechnicianId: payload.actionTechnicianId || null,
          actionPriority: payload.actionPriority || null,
          priorityOrder: payload.priorityOrder ?? 100,
        },
        include: RULE_INCLUDE,
      });

      await auditService.log(
        {
          actorId: user.id,
          action: 'AUTOMATION_RULE_CREATED',
          entityType: 'AutomationRule',
          entityId: created.id,
          metadata: { name: created.name, trigger: created.trigger, actionType: created.actionType },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );

      return created;
    });

    return rule;
  },

  async updateRule(id, payload, user, meta = {}) {
    const existing = await prisma.automationRule.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Regra de automação não encontrada.', 404, 'RULE_NOT_FOUND');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.automationRule.update({
        where: { id },
        data: {
          ...(payload.name !== undefined ? { name: payload.name } : {}),
          ...(payload.description !== undefined ? { description: payload.description || null } : {}),
          ...(payload.active !== undefined ? { active: payload.active } : {}),
          ...(payload.trigger !== undefined ? { trigger: payload.trigger } : {}),
          ...(payload.conditionCategoryId !== undefined
            ? { conditionCategoryId: payload.conditionCategoryId || null }
            : {}),
          ...(payload.conditionPriority !== undefined
            ? { conditionPriority: payload.conditionPriority || null }
            : {}),
          ...(payload.conditionKeyword !== undefined
            ? { conditionKeyword: payload.conditionKeyword || null }
            : {}),
          ...(payload.actionType !== undefined ? { actionType: payload.actionType } : {}),
          ...(payload.actionTechnicianId !== undefined
            ? { actionTechnicianId: payload.actionTechnicianId || null }
            : {}),
          ...(payload.actionPriority !== undefined
            ? { actionPriority: payload.actionPriority || null }
            : {}),
          ...(payload.priorityOrder !== undefined ? { priorityOrder: payload.priorityOrder } : {}),
        },
        include: RULE_INCLUDE,
      });

      await auditService.log(
        {
          actorId: user.id,
          action: 'AUTOMATION_RULE_UPDATED',
          entityType: 'AutomationRule',
          entityId: id,
          metadata: { name: saved.name, active: saved.active },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );

      return saved;
    });

    return updated;
  },

  async deleteRule(id, user, meta = {}) {
    const existing = await prisma.automationRule.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Regra de automação não encontrada.', 404, 'RULE_NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      await tx.automationRule.delete({ where: { id } });
      await auditService.log(
        {
          actorId: user.id,
          action: 'AUTOMATION_RULE_DELETED',
          entityType: 'AutomationRule',
          entityId: id,
          metadata: { name: existing.name },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );
    });

    return { deleted: true };
  },

  async listExecutions(limit = 30) {
    return prisma.automationExecutionLog.findMany({
      take: limit,
      orderBy: { executedAt: 'desc' },
      include: {
        rule: { select: { id: true, name: true, actionType: true } },
        ticket: { select: { id: true, protocol: true, title: true } },
      },
    });
  },

  async runForTicket(ticketId, trigger, actorId) {
    const rules = await prisma.automationRule.findMany({
      where: { active: true, trigger },
      include: { actionTechnician: { select: TECH_SELECT } },
      orderBy: [{ priorityOrder: 'asc' }, { createdAt: 'asc' }],
    });
    if (rules.length === 0) return 0;

    const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) return 0;

    let executed = 0;
    for (const rule of rules) {
      if (!matchesRule(rule, ticket)) continue;
      const didRun = await executeRuleOnTicket(rule, ticket, trigger, actorId);
      if (didRun) executed += 1;
    }
    return executed;
  },

  async runSlaCheck(actorId) {
    const slaRules = await prisma.automationRule.findMany({
      where: {
        active: true,
        trigger: { in: ['SLA_AT_RISK', 'SLA_BREACHED'] },
      },
      include: { actionTechnician: { select: TECH_SELECT } },
      orderBy: [{ priorityOrder: 'asc' }, { createdAt: 'asc' }],
    });

    const openTickets = await prisma.ticket.findMany({
      where: { status: { in: ['OPEN', 'IN_PROGRESS'] } },
    });
    if (openTickets.length === 0 || slaRules.length === 0) {
      return { checkedCount: openTickets.length, executedCount: 0 };
    }

    const enriched = await slaService.enrichTicketsWithSla(openTickets);
    let executedCount = 0;

    for (const ticket of enriched) {
      const slaStatus = ticket.sla?.overallStatus;
      if (slaStatus !== 'AT_RISK' && slaStatus !== 'BREACHED') continue;

      const trigger = slaStatus === 'BREACHED' ? 'SLA_BREACHED' : 'SLA_AT_RISK';
      for (const rule of slaRules) {
        if (rule.trigger !== trigger) continue;
        if (!matchesRule(rule, ticket)) continue;
        const didRun = await executeRuleOnTicket(rule, ticket, trigger, actorId);
        if (didRun) executedCount += 1;
      }
    }

    return { checkedCount: openTickets.length, executedCount };
  },
};
