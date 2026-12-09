import ExcelJS from 'exceljs';
import { prisma } from '../../config/prisma.js';
import { slaService } from '../sla/sla.service.js';
import { USER_PUBLIC_SELECT } from '../tickets/tickets.service.js';

function round2(n) {
  return Number((n || 0).toFixed(2));
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

const STATUS_PT = {
  OPEN: 'Aberto',
  IN_PROGRESS: 'Em Atendimento',
  WAITING_USER: 'Aguardando Usuário',
  RESOLVED: 'Resolvido',
  CLOSED: 'Fechado',
  CANCELLED: 'Cancelado',
};

const PRIORITY_PT = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Alta',
  CRITICAL: 'Crítica',
};

const SLA_PT = {
  ON_TRACK: 'No prazo',
  AT_RISK: 'Próx. vencimento',
  BREACHED: 'Violado',
  PAUSED: 'Pausado',
  MET: 'Cumprido',
  CANCELLED: 'Cancelado',
  'N/A': 'Sem SLA',
};

export const reportsService = {
  /**
   * Generate filtered analytical report from live PostgreSQL records.
   */
  async generate(filters = {}) {
    const {
      startDate,
      endDate,
      technicianId,
      departmentId,
      categoryId,
      priority,
      status,
      slaStatus,
    } = filters;

    const where = {};
    if (startDate || endDate) {
      where.createdAt = {
        ...(startDate ? { gte: new Date(startDate) } : {}),
        ...(endDate ? { lte: new Date(`${endDate.slice(0, 10)}T23:59:59.999Z`) } : {}),
      };
    }
    if (technicianId) where.technicianId = technicianId;
    if (categoryId) where.categoryId = categoryId;
    if (priority) where.priority = priority;
    if (status) where.status = status;
    if (departmentId) {
      where.requester = { departmentId };
    }

    const rawTickets = await prisma.ticket.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        category: { select: { id: true, name: true } },
        requester: {
          select: {
            ...USER_PUBLIC_SELECT,
            department: { select: { id: true, name: true } },
          },
        },
        technician: { select: USER_PUBLIC_SELECT },
        ratings: {
          orderBy: { resolutionCycle: 'desc' },
          take: 1,
          select: { score: true, comment: true },
        },
      },
    });

    const enriched = await slaService.enrichTicketsWithSla(rawTickets);
    const tickets = slaStatus
      ? enriched.filter((t) => t.sla?.overallStatus === slaStatus)
      : enriched;

    let resolvedTickets = 0;
    let firstRespSum = 0;
    let firstRespCount = 0;
    let resolutionSum = 0;
    let resolutionCount = 0;
    let slaWithinTarget = 0;
    let slaBreached = 0;
    let csatSum = 0;
    let totalRatings = 0;

    const categoryMap = new Map();
    const departmentMap = new Map();
    const techMap = new Map();
    const timelineMap = new Map();

    for (const t of tickets) {
      if (t.status === 'RESOLVED' || t.status === 'CLOSED') {
        resolvedTickets += 1;
      }

      if (t.firstResponseAt) {
        firstRespSum += (t.firstResponseAt.getTime() - t.createdAt.getTime()) / 3600000;
        firstRespCount += 1;
      }

      if (t.resolvedAt && t.status !== 'CANCELLED') {
        resolutionSum += (t.resolvedAt.getTime() - t.createdAt.getTime()) / 3600000;
        resolutionCount += 1;
      }

      const slaSt = t.sla?.overallStatus;
      if (slaSt === 'BREACHED') {
        slaBreached += 1;
      } else if (slaSt && slaSt !== 'CANCELLED' && slaSt !== 'N/A') {
        slaWithinTarget += 1;
      }

      const latestRating = t.ratings?.[0]?.score ?? null;
      if (typeof latestRating === 'number') {
        csatSum += latestRating;
        totalRatings += 1;
      }

      // Category aggregation
      if (t.category) {
        const cur = categoryMap.get(t.category.id) || {
          categoryId: t.category.id,
          categoryName: t.category.name,
          count: 0,
        };
        cur.count += 1;
        categoryMap.set(t.category.id, cur);
      }

      // Department aggregation
      const deptId = t.requester?.department?.id || 'none';
      const deptName = t.requester?.department?.name || 'Sem departamento';
      const deptCur = departmentMap.get(deptId) || {
        departmentId: deptId === 'none' ? null : deptId,
        departmentName: deptName,
        count: 0,
      };
      deptCur.count += 1;
      departmentMap.set(deptId, deptCur);

      // Technician aggregation
      if (t.technician) {
        const techCur = techMap.get(t.technician.id) || {
          technicianId: t.technician.id,
          name: t.technician.name,
          email: t.technician.email,
          assignedCount: 0,
          resolvedCount: 0,
          resolutionSum: 0,
          resolutionCount: 0,
          ratingSum: 0,
          ratingCount: 0,
        };
        techCur.assignedCount += 1;
        if (t.status === 'RESOLVED' || t.status === 'CLOSED') {
          techCur.resolvedCount += 1;
        }
        if (t.resolvedAt && t.status !== 'CANCELLED') {
          techCur.resolutionSum += (t.resolvedAt.getTime() - t.createdAt.getTime()) / 3600000;
          techCur.resolutionCount += 1;
        }
        if (typeof latestRating === 'number') {
          techCur.ratingSum += latestRating;
          techCur.ratingCount += 1;
        }
        techMap.set(t.technician.id, techCur);
      }

      // Timeline aggregation (createdAt & resolvedAt by YYYY-MM-DD)
      const createdDay = t.createdAt.toISOString().slice(0, 10);
      const dayEntry = timelineMap.get(createdDay) || { date: createdDay, created: 0, resolved: 0 };
      dayEntry.created += 1;
      timelineMap.set(createdDay, dayEntry);

      if (t.resolvedAt && t.status !== 'CANCELLED') {
        const resolvedDay = t.resolvedAt.toISOString().slice(0, 10);
        const resEntry = timelineMap.get(resolvedDay) || {
          date: resolvedDay,
          created: 0,
          resolved: 0,
        };
        resEntry.resolved += 1;
        timelineMap.set(resolvedDay, resEntry);
      }
    }

    const slaTotal = slaWithinTarget + slaBreached;
    const slaComplianceRate = slaTotal > 0 ? round2((slaWithinTarget / slaTotal) * 100) : 100;

    const byTechnician = Array.from(techMap.values())
      .map((item) => ({
        technicianId: item.technicianId,
        name: item.name,
        email: item.email,
        assignedCount: item.assignedCount,
        resolvedCount: item.resolvedCount,
        avgResolutionHours:
          item.resolutionCount > 0 ? round2(item.resolutionSum / item.resolutionCount) : 0,
        avgRating: item.ratingCount > 0 ? round2(item.ratingSum / item.ratingCount) : null,
        ratingCount: item.ratingCount,
      }))
      .sort((a, b) => b.resolvedCount - a.resolvedCount || a.name.localeCompare(b.name));

    return {
      summary: {
        totalTickets: tickets.length,
        resolvedTickets,
        avgFirstResponseHours: firstRespCount > 0 ? round2(firstRespSum / firstRespCount) : 0,
        avgResolutionHours: resolutionCount > 0 ? round2(resolutionSum / resolutionCount) : 0,
        slaComplianceRate,
        slaWithinTarget,
        slaBreached,
        avgCsatScore: totalRatings > 0 ? round2(csatSum / totalRatings) : 0,
        totalRatings,
      },
      byCategory: Array.from(categoryMap.values()).sort((a, b) => b.count - a.count),
      byDepartment: Array.from(departmentMap.values()).sort((a, b) => b.count - a.count),
      byTechnician,
      timeline: Array.from(timelineMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      tickets: tickets.map((t) => ({
        id: t.id,
        protocol: t.protocol,
        title: t.title,
        status: t.status,
        priority: t.priority,
        slaStatus: t.sla?.overallStatus || 'N/A',
        categoryName: t.category?.name || '—',
        departmentName: t.requester?.department?.name || '—',
        requesterName: t.requester?.name || '—',
        technicianName: t.technician?.name || 'Não atribuído',
        createdAt: t.createdAt,
        firstResponseAt: t.firstResponseAt,
        resolvedAt: t.resolvedAt,
        ratingScore: t.ratings?.[0]?.score ?? null,
      })),
    };
  },

  /**
   * Build UTF-8 BOM CSV buffer from report data.
   */
  toCsvBuffer(report) {
    const headers = [
      'Protocolo',
      'Título',
      'Status',
      'Prioridade',
      'SLA',
      'Categoria',
      'Departamento',
      'Solicitante',
      'Técnico',
      'Aberto em',
      '1ª Resposta em',
      'Resolvido em',
      'Nota CSAT',
    ];

    const rows = report.tickets.map((t) => [
      t.protocol,
      t.title,
      STATUS_PT[t.status] || t.status,
      PRIORITY_PT[t.priority] || t.priority,
      SLA_PT[t.slaStatus] || t.slaStatus,
      t.categoryName,
      t.departmentName,
      t.requesterName,
      t.technicianName,
      t.createdAt ? new Date(t.createdAt).toISOString() : '',
      t.firstResponseAt ? new Date(t.firstResponseAt).toISOString() : '',
      t.resolvedAt ? new Date(t.resolvedAt).toISOString() : '',
      t.ratingScore ?? '',
    ]);

    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ];

    return Buffer.from(`\uFEFF${lines.join('\r\n')}`, 'utf8');
  },

  /**
   * Build multi-sheet XLSX buffer using ExcelJS.
   */
  async toXlsxBuffer(report) {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SupportDesk';

    const summarySheet = workbook.addWorksheet('Resumo');
    summarySheet.columns = [
      { header: 'Indicador', key: 'metric', width: 32 },
      { header: 'Valor', key: 'value', width: 20 },
    ];
    summarySheet.addRows([
      { metric: 'Total de Chamados', value: report.summary.totalTickets },
      { metric: 'Chamados Resolvidos/Fechados', value: report.summary.resolvedTickets },
      { metric: 'Tempo Médio 1ª Resposta (h)', value: report.summary.avgFirstResponseHours },
      { metric: 'Tempo Médio Resolução (h)', value: report.summary.avgResolutionHours },
      { metric: 'Conformidade SLA (%)', value: report.summary.slaComplianceRate },
      { metric: 'SLA Dentro do Prazo', value: report.summary.slaWithinTarget },
      { metric: 'SLA Violado', value: report.summary.slaBreached },
      { metric: 'Média CSAT', value: report.summary.avgCsatScore },
      { metric: 'Total de Avaliações', value: report.summary.totalRatings },
    ]);

    const ticketsSheet = workbook.addWorksheet('Chamados');
    ticketsSheet.columns = [
      { header: 'Protocolo', key: 'protocol', width: 18 },
      { header: 'Título', key: 'title', width: 40 },
      { header: 'Status', key: 'status', width: 18 },
      { header: 'Prioridade', key: 'priority', width: 14 },
      { header: 'SLA', key: 'sla', width: 18 },
      { header: 'Categoria', key: 'category', width: 20 },
      { header: 'Departamento', key: 'department', width: 20 },
      { header: 'Solicitante', key: 'requester', width: 24 },
      { header: 'Técnico', key: 'technician', width: 24 },
      { header: 'Aberto em', key: 'createdAt', width: 22 },
      { header: 'Resolvido em', key: 'resolvedAt', width: 22 },
      { header: 'Nota CSAT', key: 'ratingScore', width: 12 },
    ];
    ticketsSheet.addRows(
      report.tickets.map((t) => ({
        protocol: t.protocol,
        title: t.title,
        status: STATUS_PT[t.status] || t.status,
        priority: PRIORITY_PT[t.priority] || t.priority,
        sla: SLA_PT[t.slaStatus] || t.slaStatus,
        category: t.categoryName,
        department: t.departmentName,
        requester: t.requesterName,
        technician: t.technicianName,
        createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : '',
        resolvedAt: t.resolvedAt ? new Date(t.resolvedAt).toISOString() : '',
        ratingScore: t.ratingScore ?? '',
      }))
    );

    const deptSheet = workbook.addWorksheet('Por Departamento');
    deptSheet.columns = [
      { header: 'Departamento', key: 'departmentName', width: 28 },
      { header: 'Quantidade', key: 'count', width: 14 },
    ];
    deptSheet.addRows(report.byDepartment);

    const techSheet = workbook.addWorksheet('Por Técnico');
    techSheet.columns = [
      { header: 'Técnico', key: 'name', width: 26 },
      { header: 'Atribuídos', key: 'assignedCount', width: 14 },
      { header: 'Resolvidos', key: 'resolvedCount', width: 14 },
      { header: 'Tempo Médio (h)', key: 'avgResolutionHours', width: 18 },
      { header: 'Média CSAT', key: 'avgRating', width: 14 },
    ];
    techSheet.addRows(report.byTechnician);

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  },
};
