import { prisma } from '../../config/prisma.js';
import { slaService } from '../sla/sla.service.js';

const PRIORITY_ORDER = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const IN_PROGRESS_STATUSES = new Set(['IN_PROGRESS', 'WAITING_USER']);
const RESOLVED_STATUSES = new Set(['RESOLVED', 'CLOSED']);

function roundTo2Decimals(value) {
  return Number(value.toFixed(2));
}

function computeAvgResolutionHours(tickets) {
  if (!tickets || tickets.length === 0) {
    return 0;
  }

  let totalHours = 0;
  for (const ticket of tickets) {
    totalHours += (ticket.resolvedAt.getTime() - ticket.createdAt.getTime()) / 3600000;
  }

  return roundTo2Decimals(totalHours / tickets.length);
}

export const dashboardService = {
  /**
   * Compute admin dashboard metrics from live PostgreSQL records.
   */
  async getSummary() {
    const [
      statusGroups,
      priorityGroups,
      categories,
      technicians,
      techStatusGroups,
      resolvedTickets,
      slaCandidateTickets,
      ratingGroups,
      techRatingGroups,
    ] = await Promise.all([
      prisma.ticket.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.ticket.groupBy({
        by: ['priority'],
        _count: { _all: true },
      }),
      prisma.category.findMany({
        select: {
          id: true,
          name: true,
          _count: {
            select: { tickets: true },
          },
        },
      }),
      prisma.user.findMany({
        where: { role: 'TECHNICIAN' },
        select: {
          id: true,
          name: true,
          email: true,
        },
      }),
      prisma.ticket.groupBy({
        by: ['technicianId', 'status'],
        where: { technicianId: { not: null } },
        _count: { _all: true },
      }),
      prisma.ticket.findMany({
        where: {
          resolvedAt: { not: null },
          status: { not: 'CANCELLED' },
        },
        select: {
          technicianId: true,
          createdAt: true,
          resolvedAt: true,
        },
      }),
      prisma.ticket.findMany({
        where: {
          status: { not: 'CANCELLED' },
          resolutionDueAt: { not: null },
        },
        select: {
          id: true,
          status: true,
          priority: true,
          createdAt: true,
          resolvedAt: true,
          closedAt: true,
          firstResponseAt: true,
          firstResponseDueAt: true,
          resolutionDueAt: true,
          slaPausedAt: true,
          slaPausedMinutes: true,
        },
      }),
      prisma.ticketRating.groupBy({
        by: ['score'],
        _count: { _all: true },
      }),
      prisma.ticketRating.groupBy({
        by: ['technicianId'],
        where: { technicianId: { not: null } },
        _avg: { score: true },
        _count: { _all: true },
      }),
    ]);

    let total = 0;
    let open = 0;
    let inProgress = 0;
    let resolved = 0;

    for (const group of statusGroups) {
      const count = group._count._all;
      total += count;
      if (group.status === 'OPEN') {
        open += count;
      } else if (IN_PROGRESS_STATUSES.has(group.status)) {
        inProgress += count;
      } else if (RESOLVED_STATUSES.has(group.status)) {
        resolved += count;
      }
    }

    const priorityMap = new Map(
      priorityGroups.map((group) => [group.priority, group._count._all])
    );
    const byPriority = PRIORITY_ORDER.map((priority) => ({
      priority,
      count: priorityMap.get(priority) ?? 0,
    }));

    const byCategory = categories
      .map((category) => ({
        categoryId: category.id,
        categoryName: category.name,
        count: category._count.tickets,
      }))
      .sort((a, b) => b.count - a.count || a.categoryName.localeCompare(b.categoryName));

    const avgResolutionHours = computeAvgResolutionHours(resolvedTickets);

    const techCountsMap = new Map();
    for (const group of techStatusGroups) {
      if (!group.technicianId) continue;
      const current = techCountsMap.get(group.technicianId) ?? {
        assignedCount: 0,
        resolvedCount: 0,
      };
      const count = group._count._all;
      current.assignedCount += count;
      if (RESOLVED_STATUSES.has(group.status)) {
        current.resolvedCount += count;
      }
      techCountsMap.set(group.technicianId, current);
    }

    const resolvedByTechMap = new Map();
    for (const ticket of resolvedTickets) {
      if (!ticket.technicianId) continue;
      const list = resolvedByTechMap.get(ticket.technicianId);
      if (list) {
        list.push(ticket);
      } else {
        resolvedByTechMap.set(ticket.technicianId, [ticket]);
      }
    }

    const techRatingMap = new Map(
      techRatingGroups.map((g) => [
        g.technicianId,
        {
          avgRating: g._avg.score ? roundTo2Decimals(g._avg.score) : null,
          ratingCount: g._count._all,
        },
      ])
    );

    const technicianPerformance = technicians
      .map((tech) => {
        const counts = techCountsMap.get(tech.id) ?? {
          assignedCount: 0,
          resolvedCount: 0,
        };
        const ratings = techRatingMap.get(tech.id) ?? {
          avgRating: null,
          ratingCount: 0,
        };
        return {
          technicianId: tech.id,
          name: tech.name,
          email: tech.email,
          assignedCount: counts.assignedCount,
          resolvedCount: counts.resolvedCount,
          avgResolutionHours: computeAvgResolutionHours(resolvedByTechMap.get(tech.id)),
          avgRating: ratings.avgRating,
          ratingCount: ratings.ratingCount,
        };
      })
      .sort(
        (a, b) =>
          b.resolvedCount - a.resolvedCount ||
          b.assignedCount - a.assignedCount ||
          a.name.localeCompare(b.name)
      );

    const enrichedSlaTickets = await slaService.enrichTicketsWithSla(slaCandidateTickets);
    let onTrack = 0;
    let atRisk = 0;
    let breached = 0;
    let paused = 0;
    let met = 0;
    let firstResponseTotalHours = 0;
    let firstResponseCount = 0;

    for (const item of enrichedSlaTickets) {
      const st = item.sla?.overallStatus;
      if (st === 'ON_TRACK') onTrack += 1;
      else if (st === 'AT_RISK') atRisk += 1;
      else if (st === 'BREACHED') breached += 1;
      else if (st === 'PAUSED') paused += 1;
      else if (st === 'MET') met += 1;

      if (item.firstResponseAt) {
        firstResponseTotalHours +=
          (item.firstResponseAt.getTime() - item.createdAt.getTime()) / 3600000;
        firstResponseCount += 1;
      }
    }

    const totalWithSla = onTrack + atRisk + breached + paused + met;
    const complianceRate =
      totalWithSla > 0 ? roundTo2Decimals(((totalWithSla - breached) / totalWithSla) * 100) : 100;
    const avgFirstResponseHours =
      firstResponseCount > 0 ? roundTo2Decimals(firstResponseTotalHours / firstResponseCount) : 0;

    const ratingScoreMap = new Map(ratingGroups.map((g) => [g.score, g._count._all]));
    let totalRatings = 0;
    let scoreSum = 0;
    const ratingDistribution = [1, 2, 3, 4, 5].map((score) => {
      const count = ratingScoreMap.get(score) ?? 0;
      totalRatings += count;
      scoreSum += score * count;
      return { score, count };
    });
    const averageScore = totalRatings > 0 ? roundTo2Decimals(scoreSum / totalRatings) : 0;

    return {
      total,
      open,
      inProgress,
      resolved,
      avgResolutionHours,
      byPriority,
      byCategory,
      technicianPerformance,
      slaMetrics: {
        complianceRate,
        onTrack,
        atRisk,
        breached,
        paused,
        met,
        avgFirstResponseHours,
      },
      csatMetrics: {
        averageScore,
        totalRatings,
        distribution: ratingDistribution,
      },
    };
  },

  async getWallboard() {
    const activeStatuses = ['OPEN', 'IN_PROGRESS', 'WAITING_USER'];
    const now = new Date();

    const [activeTickets, technicians, activeAssignedCounts] = await Promise.all([
      prisma.ticket.findMany({
        where: { status: { in: activeStatuses } },
        orderBy: [{ resolutionDueAt: 'asc' }, { createdAt: 'asc' }],
        take: 15,
        select: {
          id: true,
          protocol: true,
          title: true,
          status: true,
          priority: true,
          technicianId: true,
          resolutionDueAt: true,
          firstResponseDueAt: true,
          firstResponseAt: true,
          slaPausedAt: true,
          slaBreaches: { select: { id: true }, take: 1 },
          createdAt: true,
          category: { select: { id: true, name: true } },
          technician: { select: { id: true, name: true } },
          requester: { select: { id: true, name: true } },
        },
      }),
      prisma.user.findMany({
        where: { role: 'TECHNICIAN', active: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          isAvailable: true,
          unavailableUntil: true,
          onCallShift: true,
        },
      }),
      prisma.ticket.groupBy({
        by: ['technicianId'],
        where: { status: { in: activeStatuses }, technicianId: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const [openCount, inProgressCount, unassignedCount, criticalCount] = await Promise.all([
      prisma.ticket.count({ where: { status: 'OPEN' } }),
      prisma.ticket.count({ where: { status: { in: ['IN_PROGRESS', 'WAITING_USER'] } } }),
      prisma.ticket.count({ where: { status: 'OPEN', technicianId: null } }),
      prisma.ticket.count({ where: { status: { in: activeStatuses }, priority: 'CRITICAL' } }),
    ]);

    const countByTech = new Map(activeAssignedCounts.map((r) => [r.technicianId, r._count._all]));

    const urgentTickets = activeTickets.map((t) => ({
      ...t,
      slaBreached:
        (t.slaBreaches && t.slaBreaches.length > 0) ||
        Boolean(t.resolutionDueAt && !t.slaPausedAt && new Date(t.resolutionDueAt) < now),
    }));

    return {
      generatedAt: now.toISOString(),
      counters: {
        open: openCount,
        inProgress: inProgressCount,
        unassigned: unassignedCount,
        critical: criticalCount,
        slaBreached: urgentTickets.filter((t) => t.slaBreached).length,
      },
      urgentTickets,
      technicians: technicians.map((tech) => ({
        ...tech,
        activeTickets: countByTech.get(tech.id) || 0,
      })),
    };
  },
};

export default dashboardService;
