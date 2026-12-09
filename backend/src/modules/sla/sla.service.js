import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import {
  addBusinessMinutes,
  computeTicketSlaState,
  diffBusinessMinutes,
} from './slaCalculator.js';

const DEFAULT_POLICIES = {
  LOW: { firstResponseMinutes: 480, resolutionMinutes: 4320, warningThresholdPct: 80, useBusinessHours: true },
  MEDIUM: { firstResponseMinutes: 240, resolutionMinutes: 1440, warningThresholdPct: 80, useBusinessHours: true },
  HIGH: { firstResponseMinutes: 60, resolutionMinutes: 480, warningThresholdPct: 80, useBusinessHours: true },
  CRITICAL: { firstResponseMinutes: 15, resolutionMinutes: 240, warningThresholdPct: 80, useBusinessHours: true },
};

const DEFAULT_CALENDAR = {
  timezone: 'America/Sao_Paulo',
  workDays: [1, 2, 3, 4, 5],
  startTime: '09:00',
  endTime: '18:00',
};

const PRIORITY_ORDER = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export const slaService = {
  /**
   * Load SLA policies, business calendar, and holidays (ensuring defaults exist).
   */
  async getConfig(tx = prisma) {
    const [policiesRaw, calendarRaw, holidays] = await Promise.all([
      tx.slaPolicy.findMany(),
      tx.businessCalendar.findFirst(),
      tx.businessHoliday.findMany({ orderBy: { date: 'asc' } }),
    ]);

    const policyMap = new Map(policiesRaw.map((p) => [p.priority, p]));
    const policies = PRIORITY_ORDER.map((priority) => {
      if (policyMap.has(priority)) return policyMap.get(priority);
      return { priority, ...DEFAULT_POLICIES[priority] };
    });

    const calendar = calendarRaw || DEFAULT_CALENDAR;
    const holidaysSet = new Set(holidays.map((h) => h.date));

    return { policies, policyMap, calendar, holidays, holidaysSet };
  },

  /**
   * Calculate initial SLA deadlines for a newly created ticket.
   */
  async calculateInitialDeadlines(priority, createdAt = new Date(), tx = prisma) {
    const { policyMap, calendar, holidaysSet } = await this.getConfig(tx);
    const policy = policyMap.get(priority) || DEFAULT_POLICIES[priority] || DEFAULT_POLICIES.MEDIUM;

    const firstResponseDueAt = addBusinessMinutes(
      createdAt,
      policy.firstResponseMinutes,
      calendar,
      holidaysSet,
      policy.useBusinessHours
    );
    const resolutionDueAt = addBusinessMinutes(
      createdAt,
      policy.resolutionMinutes,
      calendar,
      holidaysSet,
      policy.useBusinessHours
    );

    return { firstResponseDueAt, resolutionDueAt };
  },

  /**
   * Recalculate SLA deadlines when a ticket's priority changes and log POLICY_RECALCULATED.
   */
  async recalculateOnPriorityChange(ticket, newPriority, now = new Date(), tx = prisma) {
    const { policyMap, calendar, holidaysSet } = await this.getConfig(tx);
    const policy =
      policyMap.get(newPriority) || DEFAULT_POLICIES[newPriority] || DEFAULT_POLICIES.MEDIUM;

    const pausedMins = ticket.slaPausedMinutes || 0;

    const firstResponseDueAt = ticket.firstResponseAt
      ? ticket.firstResponseDueAt
      : addBusinessMinutes(
          ticket.createdAt,
          policy.firstResponseMinutes + pausedMins,
          calendar,
          holidaysSet,
          policy.useBusinessHours
        );

    const resolutionDueAt = addBusinessMinutes(
      ticket.createdAt,
      policy.resolutionMinutes + pausedMins,
      calendar,
      holidaysSet,
      policy.useBusinessHours
    );

    if (resolutionDueAt) {
      await tx.slaBreachLog.create({
        data: {
          ticketId: ticket.id,
          type: 'POLICY_RECALCULATED',
          targetDueAt: resolutionDueAt,
          detectedAt: now,
          details: {
            previousPriority: ticket.priority,
            newPriority,
          },
        },
      });
    }

    return { firstResponseDueAt, resolutionDueAt };
  },

  /**
   * Compute accumulated pause minutes and extended deadlines when leaving WAITING_USER.
   */
  async computePauseExtension(ticket, now = new Date(), tx = prisma) {
    if (!ticket.slaPausedAt) {
      return {
        slaPausedMinutes: ticket.slaPausedMinutes || 0,
        firstResponseDueAt: ticket.firstResponseDueAt,
        resolutionDueAt: ticket.resolutionDueAt,
      };
    }

    const { policyMap, calendar, holidaysSet } = await this.getConfig(tx);
    const policy =
      policyMap.get(ticket.priority) ||
      DEFAULT_POLICIES[ticket.priority] ||
      DEFAULT_POLICIES.MEDIUM;

    const pausedDelta = diffBusinessMinutes(
      ticket.slaPausedAt,
      now,
      calendar,
      holidaysSet,
      policy.useBusinessHours
    );

    const nextFirstResponseDueAt =
      !ticket.firstResponseAt && ticket.firstResponseDueAt && pausedDelta > 0
        ? addBusinessMinutes(
            ticket.firstResponseDueAt,
            pausedDelta,
            calendar,
            holidaysSet,
            policy.useBusinessHours
          )
        : ticket.firstResponseDueAt;

    const nextResolutionDueAt =
      ticket.resolutionDueAt && pausedDelta > 0
        ? addBusinessMinutes(
            ticket.resolutionDueAt,
            pausedDelta,
            calendar,
            holidaysSet,
            policy.useBusinessHours
          )
        : ticket.resolutionDueAt;

    return {
      slaPausedMinutes: (ticket.slaPausedMinutes || 0) + pausedDelta,
      firstResponseDueAt: nextFirstResponseDueAt,
      resolutionDueAt: nextResolutionDueAt,
    };
  },

  /**
   * Idempotently record FIRST_RESPONSE_BREACH and RESOLUTION_BREACH in SlaBreachLog.
   */
  async recordBreachesIfNeeded(ticket, slaState, tx = prisma) {
    const needed = [];
    if (slaState.firstResponseStatus === 'BREACHED' && ticket.firstResponseDueAt) {
      needed.push({ type: 'FIRST_RESPONSE_BREACH', targetDueAt: ticket.firstResponseDueAt });
    }
    if (slaState.resolutionStatus === 'BREACHED' && ticket.resolutionDueAt) {
      needed.push({ type: 'RESOLUTION_BREACH', targetDueAt: ticket.resolutionDueAt });
    }
    if (needed.length === 0) return;

    const existing = await tx.slaBreachLog.findMany({
      where: {
        ticketId: ticket.id,
        type: { in: needed.map((n) => n.type) },
      },
      select: { type: true },
    });
    const existingTypes = new Set(existing.map((e) => e.type));

    for (const item of needed) {
      if (!existingTypes.has(item.type)) {
        await tx.slaBreachLog.create({
          data: {
            ticketId: ticket.id,
            type: item.type,
            targetDueAt: item.targetDueAt,
          },
        });
      }
    }
  },

  /**
   * Attach computed `sla` state to an array of tickets.
   */
  async enrichTicketsWithSla(tickets, now = new Date(), tx = prisma) {
    if (!tickets || tickets.length === 0) return [];
    const { policyMap, calendar, holidaysSet } = await this.getConfig(tx);

    return tickets.map((ticket) => {
      const policy =
        policyMap.get(ticket.priority) ||
        DEFAULT_POLICIES[ticket.priority] ||
        DEFAULT_POLICIES.MEDIUM;
      const sla = computeTicketSlaState(ticket, now, calendar, holidaysSet, policy);
      return { ...ticket, sla };
    });
  },

  async updatePolicy(priority, data, actor, requestMeta = {}) {
    return prisma.$transaction(async (tx) => {
      const policy = await tx.slaPolicy.upsert({
        where: { priority },
        update: data,
        create: { priority, ...data },
      });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'SLA_POLICY_UPDATED',
          entityType: 'SlaPolicy',
          entityId: policy.id,
          ipAddress: requestMeta.ipAddress,
          userAgent: requestMeta.userAgent,
          details: { priority, ...data },
        },
        tx
      );

      return policy;
    });
  },

  async updateCalendar(data, actor, requestMeta = {}) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.businessCalendar.findFirst();
      const calendar = existing
        ? await tx.businessCalendar.update({ where: { id: existing.id }, data })
        : await tx.businessCalendar.create({ data });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'SLA_CALENDAR_UPDATED',
          entityType: 'BusinessCalendar',
          entityId: calendar.id,
          ipAddress: requestMeta.ipAddress,
          userAgent: requestMeta.userAgent,
          details: data,
        },
        tx
      );

      return calendar;
    });
  },

  async createHoliday(data, actor, requestMeta = {}) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.businessHoliday.findUnique({ where: { date: data.date } });
      if (existing) {
        throw new AppError('Já existe um feriado cadastrado nesta data.', 409, 'HOLIDAY_EXISTS');
      }

      const holiday = await tx.businessHoliday.create({ data });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'SLA_HOLIDAY_CREATED',
          entityType: 'BusinessHoliday',
          entityId: holiday.id,
          ipAddress: requestMeta.ipAddress,
          userAgent: requestMeta.userAgent,
          details: data,
        },
        tx
      );

      return holiday;
    });
  },

  async deleteHoliday(id, actor, requestMeta = {}) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.businessHoliday.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError('Feriado não encontrado.', 404, 'HOLIDAY_NOT_FOUND');
      }

      await tx.businessHoliday.delete({ where: { id } });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'SLA_HOLIDAY_DELETED',
          entityType: 'BusinessHoliday',
          entityId: id,
          ipAddress: requestMeta.ipAddress,
          userAgent: requestMeta.userAgent,
          details: { date: existing.date, name: existing.name },
        },
        tx
      );

      return { deleted: true };
    });
  },
};
