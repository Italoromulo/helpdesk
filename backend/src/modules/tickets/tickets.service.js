import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { slaService } from '../sla/sla.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { automationsService } from '../automations/automations.service.js';
import { generateProtocol } from './protocol.js';
import { canAccessTicket, validateTransition } from './ticketStateMachine.js';

export const USER_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
};

const TICKET_SUMMARY_INCLUDE = {
  category: {
    select: {
      id: true,
      name: true,
    },
  },
  requester: {
    select: USER_PUBLIC_SELECT,
  },
  technician: {
    select: USER_PUBLIC_SELECT,
  },
};

export const ticketsService = {
  /**
   * List tickets with role-based visibility scoping, filtering, sorting, and pagination.
   */
  async list(
    {
      search,
      status,
      priority,
      categoryId,
      technicianId,
      unassigned,
      slaStatus,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1,
      limit = 15,
    } = {},
    user
  ) {
    const conditions = [];

    if (user.role === 'EMPLOYEE') {
      conditions.push({ requesterId: user.id });
    } else if (user.role === 'TECHNICIAN') {
      conditions.push({
        OR: [
          { requesterId: user.id },
          { technicianId: user.id },
          { status: 'OPEN', technicianId: null },
        ],
      });
    }

    if (search) {
      conditions.push({
        OR: [
          { protocol: { contains: search, mode: 'insensitive' } },
          { title: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (status !== undefined) {
      conditions.push({ status });
    }
    if (priority !== undefined) {
      conditions.push({ priority });
    }
    if (categoryId !== undefined) {
      conditions.push({ categoryId });
    }
    if (technicianId !== undefined) {
      conditions.push({ technicianId });
    }
    if (unassigned === true) {
      conditions.push({ technicianId: null });
    } else if (unassigned === false) {
      conditions.push({ technicianId: { not: null } });
    }

    const where = conditions.length > 0 ? { AND: conditions } : {};
    const skip = (page - 1) * limit;

    if (slaStatus) {
      const allMatching = await prisma.ticket.findMany({
        where,
        include: {
          ...TICKET_SUMMARY_INCLUDE,
          _count: {
            select: {
              comments:
                user.role === 'EMPLOYEE' ? { where: { isInternal: false } } : true,
              attachments: true,
            },
          },
        },
        orderBy: { [sortBy]: sortOrder },
      });

      const enrichedAll = await slaService.enrichTicketsWithSla(allMatching);
      const filtered = enrichedAll.filter((t) => t.sla?.overallStatus === slaStatus);
      const total = filtered.length;

      return {
        data: filtered.slice(skip, skip + limit),
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    const [tickets, total] = await Promise.all([
      prisma.ticket.findMany({
        where,
        include: {
          ...TICKET_SUMMARY_INCLUDE,
          _count: {
            select: {
              comments:
                user.role === 'EMPLOYEE' ? { where: { isInternal: false } } : true,
              attachments: true,
            },
          },
        },
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      prisma.ticket.count({ where }),
    ]);

    const enrichedTickets = await slaService.enrichTicketsWithSla(tickets);

    return {
      data: enrichedTickets,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  /**
   * Create a new ticket, generate a unique protocol, and record CREATED history.
   */
  async create({ title, description, categoryId, priority = 'MEDIUM', assetId = null }, user) {
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true, active: true },
    });

    if (!category || !category.active) {
      throw new AppError('Category not found or inactive', 400, 'INVALID_CATEGORY');
    }

    if (assetId) {
      const asset = await prisma.asset.findUnique({
        where: { id: assetId },
        select: { id: true, assignedToId: true },
      });
      if (!asset) {
        throw new AppError('Ativo não encontrado.', 404, 'ASSET_NOT_FOUND');
      }
      if (user.role === 'EMPLOYEE' && asset.assignedToId !== user.id) {
        throw new AppError(
          'Você só pode vincular ativos atribuídos ao seu usuário.',
          403,
          'FORBIDDEN'
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const protocol = await generateProtocol(tx);
      const now = new Date();
      const deadlines = await slaService.calculateInitialDeadlines(priority, now, tx);

      const ticket = await tx.ticket.create({
        data: {
          protocol,
          title,
          description,
          categoryId,
          priority,
          requesterId: user.id,
          assetId: assetId || null,
          status: 'OPEN',
          createdAt: now,
          firstResponseDueAt: deadlines.firstResponseDueAt,
          resolutionDueAt: deadlines.resolutionDueAt,
        },
        include: {
          ...TICKET_SUMMARY_INCLUDE,
          asset: {
            select: {
              id: true,
              name: true,
              type: true,
              assetTag: true,
              status: true,
            },
          },
        },
      });

      await tx.ticketHistory.create({
        data: {
          ticketId: ticket.id,
          actorId: user.id,
          action: 'CREATED',
          field: 'status',
          newValue: 'OPEN',
        },
      });

      const [enriched] = await slaService.enrichTicketsWithSla([ticket], now, tx);
      return enriched;
    });

    await notificationsService.notifyAdminsTicketCreated(created, user.id);
    await automationsService.runForTicket(created.id, 'TICKET_CREATED', user.id);
    return created;
  },

  /**
   * Get full ticket details including comments (internal notes hidden from EMPLOYEE),
   * attachments, and history ordered ascending.
   */
  async getById(id, user) {
    const ticket = await prisma.ticket.findUnique({
      where: { id },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        requester: {
          select: USER_PUBLIC_SELECT,
        },
        technician: {
          select: USER_PUBLIC_SELECT,
        },
        comments: {
          where: user.role === 'EMPLOYEE' ? { isInternal: false } : undefined,
          orderBy: { createdAt: 'asc' },
          include: {
            author: {
              select: USER_PUBLIC_SELECT,
            },
          },
        },
        attachments: {
          orderBy: { createdAt: 'asc' },
          include: {
            uploadedBy: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        history: {
          orderBy: { createdAt: 'asc' },
          include: {
            actor: {
              select: USER_PUBLIC_SELECT,
            },
          },
        },
        slaBreaches: {
          orderBy: { detectedAt: 'desc' },
        },
        asset: {
          select: {
            id: true,
            name: true,
            type: true,
            assetTag: true,
            serialNumber: true,
            manufacturer: true,
            model: true,
            status: true,
            warrantyUntil: true,
          },
        },
        ratings: {
          orderBy: { resolutionCycle: 'asc' },
          include: {
            requester: {
              select: USER_PUBLIC_SELECT,
            },
          },
        },
        linkedArticles: {
          orderBy: { createdAt: 'desc' },
          include: {
            article: {
              include: {
                category: {
                  select: { id: true, name: true },
                },
                author: {
                  select: USER_PUBLIC_SELECT,
                },
              },
            },
          },
        },
        outgoingRelations: {
          orderBy: { createdAt: 'desc' },
          include: {
            targetTicket: {
              select: {
                id: true,
                protocol: true,
                title: true,
                status: true,
                priority: true,
                requesterId: true,
              },
            },
          },
        },
        incomingRelations: {
          orderBy: { createdAt: 'desc' },
          include: {
            sourceTicket: {
              select: {
                id: true,
                protocol: true,
                title: true,
                status: true,
                priority: true,
                requesterId: true,
              },
            },
          },
        },
      },
    });

    if (!ticket) {
      throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
    }

    if (!canAccessTicket(ticket, user)) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }

    if (
      user.role === 'EMPLOYEE' ||
      (user.role === 'TECHNICIAN' && ticket.technicianId !== user.id)
    ) {
      ticket.comments = ticket.comments.filter((comment) => !comment.isInternal);
    }

    if (user.role === 'EMPLOYEE' && ticket.linkedArticles) {
      ticket.linkedArticles = ticket.linkedArticles.filter(
        (link) =>
          link.article?.status === 'PUBLISHED' &&
          link.article?.visibility === 'PUBLIC'
      );
    }

    if (user.role === 'EMPLOYEE') {
      ticket.outgoingRelations = (ticket.outgoingRelations || []).filter(
        (rel) => rel.targetTicket?.requesterId === user.id
      );
      ticket.incomingRelations = (ticket.incomingRelations || []).filter(
        (rel) => rel.sourceTicket?.requesterId === user.id
      );
    }

    const now = new Date();
    const [enriched] = await slaService.enrichTicketsWithSla([ticket], now);
    await slaService.recordBreachesIfNeeded(ticket, enriched.sla);
    if (
      (enriched.sla.firstResponseStatus === 'BREACHED' ||
        enriched.sla.resolutionStatus === 'BREACHED') &&
      ticket.slaBreaches
    ) {
      enriched.slaBreaches = await prisma.slaBreachLog.findMany({
        where: { ticketId: ticket.id },
        orderBy: { detectedAt: 'desc' },
      });
    }

    if (enriched.sla.overallStatus === 'BREACHED') {
      await notificationsService.notifySlaAlert(enriched, 'SLA_BREACHED');
    } else if (enriched.sla.overallStatus === 'AT_RISK') {
      await notificationsService.notifySlaAlert(enriched, 'SLA_AT_RISK');
    }

    return enriched;
  },

  /**
   * Transition ticket status with state machine validation, lifecycle timestamps,
   * TicketHistory logging, and AuditLog entry on reopen.
   */
  async updateStatus(id, newStatus, user, meta = {}) {
    const existing = await prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        priority: true,
        createdAt: true,
        requesterId: true,
        technicianId: true,
        firstResponseAt: true,
        firstResponseDueAt: true,
        resolutionDueAt: true,
        slaPausedAt: true,
        slaPausedMinutes: true,
      },
    });

    if (!existing) {
      throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
    }

    if (!canAccessTicket(existing, user)) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }

    const transition = validateTransition({
      from: existing.status,
      to: newStatus,
      user,
      ticket: existing,
    });

    if (!transition.valid) {
      throw new AppError(transition.reason, 400, 'INVALID_STATUS_TRANSITION');
    }

    const isReopen =
      (existing.status === 'RESOLVED' || existing.status === 'CLOSED') &&
      newStatus === 'IN_PROGRESS';

    const isImplicitClaim =
      existing.status === 'OPEN' &&
      newStatus === 'IN_PROGRESS' &&
      !existing.technicianId &&
      user.role === 'TECHNICIAN';

    const now = new Date();
    const updateData = { status: newStatus };
    if (isImplicitClaim) {
      updateData.technicianId = user.id;
    }
    if (newStatus === 'WAITING_USER' && existing.status !== 'WAITING_USER') {
      updateData.slaPausedAt = now;
    }
    if (newStatus === 'RESOLVED') {
      updateData.resolvedAt = now;
      if (!existing.firstResponseAt) {
        updateData.firstResponseAt = now;
      }
    } else if (newStatus === 'CLOSED') {
      updateData.closedAt = now;
    } else if (isReopen) {
      updateData.resolvedAt = null;
      updateData.closedAt = null;
      updateData.slaPausedAt = null;
      updateData.resolutionCycle = { increment: 1 };
    }

    const historyAction = isReopen
      ? 'REOPENED'
      : newStatus === 'CANCELLED'
        ? 'CANCELLED'
        : 'STATUS_CHANGED';

    const result = await prisma.$transaction(async (tx) => {
      if (existing.status === 'WAITING_USER' && newStatus !== 'WAITING_USER') {
        const pauseExt = await slaService.computePauseExtension(existing, now, tx);
        updateData.slaPausedAt = null;
        updateData.slaPausedMinutes = pauseExt.slaPausedMinutes;
        updateData.firstResponseDueAt = pauseExt.firstResponseDueAt;
        updateData.resolutionDueAt = pauseExt.resolutionDueAt;
      }

      let updated;
      if (isImplicitClaim) {
        const claimResult = await tx.ticket.updateMany({
          where: { id, status: 'OPEN', technicianId: null },
          data: updateData,
        });
        if (claimResult.count === 0) {
          throw new AppError(
            'Ticket is not open or has already been claimed',
            409,
            'TICKET_ALREADY_CLAIMED'
          );
        }
        updated = await tx.ticket.findUnique({
          where: { id },
          include: TICKET_SUMMARY_INCLUDE,
        });
      } else {
        updated = await tx.ticket.update({
          where: { id },
          data: updateData,
          include: TICKET_SUMMARY_INCLUDE,
        });
      }

      if (isImplicitClaim) {
        await tx.ticketHistory.create({
          data: {
            ticketId: id,
            actorId: user.id,
            action: 'ASSIGNED',
            field: 'technicianId',
            oldValue: null,
            newValue: user.id,
          },
        });
      }

      await tx.ticketHistory.create({
        data: {
          ticketId: id,
          actorId: user.id,
          action: historyAction,
          field: 'status',
          oldValue: existing.status,
          newValue: newStatus,
        },
      });

      if (isReopen) {
        await auditService.log(
          {
            actorId: user.id,
            action: 'TICKET_REOPENED',
            entityType: 'TICKET',
            entityId: id,
            ipAddress: meta.ipAddress ?? null,
            userAgent: meta.userAgent ?? null,
            details: {
              from: existing.status,
              to: newStatus,
            },
          },
          tx
        );
      }

      const [enriched] = await slaService.enrichTicketsWithSla([updated], now, tx);
      await slaService.recordBreachesIfNeeded(updated, enriched.sla, tx);
      return enriched;
    });

    const notifType = isReopen
      ? 'TICKET_REOPENED'
      : newStatus === 'WAITING_USER'
        ? 'TICKET_WAITING_USER'
        : newStatus === 'RESOLVED'
          ? 'TICKET_RESOLVED'
          : 'TICKET_STATUS_CHANGED';

    await notificationsService.dispatch({
      recipientIds: [result.requesterId, result.technicianId],
      actorId: user.id,
      ticketId: result.id,
      type: notifType,
      title: `Status atualizado: ${result.protocol}`,
      message: `O chamado "${result.title}" agora está em ${newStatus}.`,
    });

    return result;
  },

  /**
   * Update ticket priority (allowed for ADMIN or assigned TECHNICIAN).
   */
  async updatePriority(id, priority, user) {
    const existing = await prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        priority: true,
        createdAt: true,
        firstResponseAt: true,
        firstResponseDueAt: true,
        resolutionDueAt: true,
        slaPausedMinutes: true,
        technicianId: true,
      },
    });

    if (!existing) {
      throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
    }

    const isAllowed =
      user.role === 'ADMIN' ||
      (user.role === 'TECHNICIAN' && existing.technicianId === user.id);

    if (!isAllowed) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }

    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();
      let deadlineUpdate = {};
      if (existing.priority !== priority) {
        deadlineUpdate = await slaService.recalculateOnPriorityChange(
          existing,
          priority,
          now,
          tx
        );
      }

      const updated = await tx.ticket.update({
        where: { id },
        data: { priority, ...deadlineUpdate },
        include: TICKET_SUMMARY_INCLUDE,
      });

      if (existing.priority !== priority) {
        await tx.ticketHistory.create({
          data: {
            ticketId: id,
            actorId: user.id,
            action: 'PRIORITY_CHANGED',
            field: 'priority',
            oldValue: existing.priority,
            newValue: priority,
          },
        });
      }

      const [enriched] = await slaService.enrichTicketsWithSla([updated], now, tx);
      return enriched;
    });

    if (existing.priority !== priority) {
      await notificationsService.dispatch({
        recipientIds: [result.requesterId, result.technicianId],
        actorId: user.id,
        ticketId: result.id,
        type: 'TICKET_PRIORITY_CHANGED',
        title: `Prioridade alterada: ${result.protocol}`,
        message: `A prioridade do chamado "${result.title}" foi alterada para ${priority}.`,
      });
    }

    return result;
  },

  /**
   * Assign or unassign a ticket (ADMIN only).
   * Unassigning an IN_PROGRESS or WAITING_USER ticket reverts its status to OPEN.
   */
  async assign(id, technicianId, user, meta = {}) {
    const existing = await prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        technicianId: true,
      },
    });

    if (!existing) {
      throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
    }

    if (technicianId !== null) {
      const targetUser = await prisma.user.findUnique({
        where: { id: technicianId },
        select: { id: true, role: true, active: true },
      });

      if (!targetUser || targetUser.role !== 'TECHNICIAN' || !targetUser.active) {
        throw new AppError(
          'Target user must be an active technician',
          400,
          'INVALID_TECHNICIAN'
        );
      }

      const assigned = await prisma.$transaction(async (tx) => {
        const updated = await tx.ticket.update({
          where: { id },
          data: { technicianId },
          include: TICKET_SUMMARY_INCLUDE,
        });

        await tx.ticketHistory.create({
          data: {
            ticketId: id,
            actorId: user.id,
            action: 'ASSIGNED',
            field: 'technicianId',
            oldValue: existing.technicianId,
            newValue: technicianId,
          },
        });

        await auditService.log(
          {
            actorId: user.id,
            action: 'TICKET_ASSIGNED',
            entityType: 'TICKET',
            entityId: id,
            ipAddress: meta.ipAddress ?? null,
            userAgent: meta.userAgent ?? null,
            details: {
              previousTechnicianId: existing.technicianId,
              technicianId,
            },
          },
          tx
        );

        return updated;
      });

      await notificationsService.dispatch({
        recipientIds: [technicianId, assigned.requesterId],
        actorId: user.id,
        ticketId: assigned.id,
        type: 'TICKET_ASSIGNED',
        title: `Chamado atribuído: ${assigned.protocol}`,
        message: `O chamado "${assigned.title}" foi atribuído para atendimento.`,
      });

      return assigned;
    }

    const shouldRevertToOpen =
      existing.status === 'IN_PROGRESS' || existing.status === 'WAITING_USER';

    return prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({
        where: { id },
        data: {
          technicianId: null,
          ...(shouldRevertToOpen ? { status: 'OPEN' } : {}),
        },
        include: TICKET_SUMMARY_INCLUDE,
      });

      await tx.ticketHistory.create({
        data: {
          ticketId: id,
          actorId: user.id,
          action: 'UNASSIGNED',
          field: 'technicianId',
          oldValue: existing.technicianId,
          newValue: null,
        },
      });

      if (shouldRevertToOpen) {
        await tx.ticketHistory.create({
          data: {
            ticketId: id,
            actorId: user.id,
            action: 'STATUS_CHANGED',
            field: 'status',
            oldValue: existing.status,
            newValue: 'OPEN',
          },
        });
      }

      return updated;
    });
  },

  /**
   * Atomically claim an unassigned OPEN ticket (TECHNICIAN only).
   */
  async claim(id, user) {
    const claimed = await prisma.$transaction(async (tx) => {
      const result = await tx.ticket.updateMany({
        where: {
          id,
          status: 'OPEN',
          technicianId: null,
        },
        data: {
          technicianId: user.id,
          status: 'IN_PROGRESS',
        },
      });

      if (result.count === 0) {
        const exists = await tx.ticket.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!exists) {
          throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
        }
        throw new AppError(
          'Ticket is not open or has already been claimed',
          409,
          'TICKET_ALREADY_CLAIMED'
        );
      }

      await tx.ticketHistory.createMany({
        data: [
          {
            ticketId: id,
            actorId: user.id,
            action: 'ASSIGNED',
            field: 'technicianId',
            oldValue: null,
            newValue: user.id,
          },
          {
            ticketId: id,
            actorId: user.id,
            action: 'STATUS_CHANGED',
            field: 'status',
            oldValue: 'OPEN',
            newValue: 'IN_PROGRESS',
          },
        ],
      });

      return tx.ticket.findUnique({
        where: { id },
        include: TICKET_SUMMARY_INCLUDE,
      });
    });

    await notificationsService.dispatch({
      recipientIds: [claimed.requesterId],
      actorId: user.id,
      ticketId: claimed.id,
      type: 'TICKET_CLAIMED',
      title: `Chamado assumido: ${claimed.protocol}`,
      message: `${user.name || 'Um técnico'} assumiu o atendimento do chamado "${claimed.title}".`,
    });

    return claimed;
  },

  async addRelation(sourceTicketId, { targetTicketId, type = 'RELATED' }, user, meta = {}) {
    if (sourceTicketId === targetTicketId) {
      throw new AppError(
        'Não é possível relacionar um chamado a si mesmo.',
        400,
        'SELF_RELATION_NOT_ALLOWED'
      );
    }

    const [source, target] = await Promise.all([
      prisma.ticket.findUnique({ where: { id: sourceTicketId }, select: { id: true, protocol: true } }),
      prisma.ticket.findUnique({ where: { id: targetTicketId }, select: { id: true, protocol: true } }),
    ]);

    if (!source || !target) {
      throw new AppError('Chamado não encontrado.', 404, 'TICKET_NOT_FOUND');
    }

    const existing = await prisma.ticketRelation.findFirst({
      where: { sourceTicketId, targetTicketId, type },
    });
    if (existing) {
      throw new AppError(
        'Este relacionamento entre os chamados já existe.',
        409,
        'RELATION_ALREADY_EXISTS'
      );
    }

    return prisma.$transaction(async (tx) => {
      const relation = await tx.ticketRelation.create({
        data: {
          sourceTicketId,
          targetTicketId,
          type,
          createdById: user.id,
        },
        include: {
          targetTicket: {
            select: {
              id: true,
              protocol: true,
              title: true,
              status: true,
              priority: true,
            },
          },
        },
      });

      await auditService.log(
        {
          actorId: user.id,
          action: 'TICKET_RELATION_ADDED',
          entityType: 'TICKET',
          entityId: sourceTicketId,
          metadata: {
            targetTicketId,
            targetProtocol: target.protocol,
            type,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );

      return relation;
    });
  },

  async removeRelation(ticketId, relationId, user, meta = {}) {
    const relation = await prisma.ticketRelation.findUnique({
      where: { id: relationId },
    });
    if (
      !relation ||
      (relation.sourceTicketId !== ticketId && relation.targetTicketId !== ticketId)
    ) {
      throw new AppError('Relacionamento não encontrado.', 404, 'RELATION_NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      await tx.ticketRelation.delete({ where: { id: relationId } });
      await auditService.log(
        {
          actorId: user.id,
          action: 'TICKET_RELATION_REMOVED',
          entityType: 'TICKET',
          entityId: ticketId,
          metadata: {
            relationId,
            type: relation.type,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );
    });

    return { removed: true };
  },
};

export default ticketsService;
