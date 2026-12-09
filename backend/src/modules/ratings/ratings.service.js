import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { USER_PUBLIC_SELECT } from '../tickets/ticketStateMachine.js';

export const ratingsService = {
  /**
   * Submit a CSAT rating (1-5) for a RESOLVED or CLOSED ticket's current resolution cycle.
   * Only the ticket requester can submit, and only once per resolutionCycle.
   */
  async create(ticketId, { score, comment }, user, requestMeta = {}) {
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        protocol: true,
        status: true,
        requesterId: true,
        technicianId: true,
        resolutionCycle: true,
      },
    });

    if (!ticket) {
      throw new AppError('Chamado não encontrado.', 404, 'TICKET_NOT_FOUND');
    }

    if (ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED') {
      throw new AppError(
        'A avaliação só pode ser enviada após o chamado ser resolvido ou fechado.',
        400,
        'TICKET_NOT_RESOLVED'
      );
    }

    if (ticket.requesterId !== user.id) {
      throw new AppError(
        'Apenas o solicitante do chamado pode enviar a avaliação.',
        403,
        'FORBIDDEN'
      );
    }

    const existing = await prisma.ticketRating.findUnique({
      where: {
        ticketId_resolutionCycle: {
          ticketId: ticket.id,
          resolutionCycle: ticket.resolutionCycle,
        },
      },
    });

    if (existing) {
      throw new AppError(
        'Este ciclo de atendimento já foi avaliado.',
        409,
        'RATING_ALREADY_EXISTS'
      );
    }

    return prisma.$transaction(async (tx) => {
      const rating = await tx.ticketRating.create({
        data: {
          ticketId: ticket.id,
          resolutionCycle: ticket.resolutionCycle,
          requesterId: user.id,
          technicianId: ticket.technicianId,
          score,
          comment: comment?.trim() || null,
        },
        include: {
          requester: { select: USER_PUBLIC_SELECT },
          technician: { select: USER_PUBLIC_SELECT },
        },
      });

      await auditService.log(
        {
          actorId: user.id,
          action: 'TICKET_RATED',
          entityType: 'TicketRating',
          entityId: rating.id,
          ipAddress: requestMeta.ipAddress ?? null,
          userAgent: requestMeta.userAgent ?? null,
          details: {
            ticketId: ticket.id,
            protocol: ticket.protocol,
            resolutionCycle: ticket.resolutionCycle,
            score,
          },
        },
        tx
      );

      return rating;
    });
  },

  /**
   * List CSAT ratings with filters (ADMIN only).
   */
  async list({ technicianId, categoryId, maxScore, minScore, startDate, endDate, page = 1, limit = 15 }) {
    const where = {};

    if (technicianId) where.technicianId = technicianId;
    if (categoryId) {
      where.ticket = { categoryId };
    }
    if (maxScore !== undefined || minScore !== undefined) {
      where.score = {
        ...(minScore !== undefined ? { gte: minScore } : {}),
        ...(maxScore !== undefined ? { lte: maxScore } : {}),
      };
    }
    if (startDate || endDate) {
      where.createdAt = {
        ...(startDate ? { gte: new Date(startDate) } : {}),
        ...(endDate ? { lte: new Date(`${endDate.slice(0, 10)}T23:59:59.999Z`) } : {}),
      };
    }

    const skip = (page - 1) * limit;

    const [data, total, agg] = await Promise.all([
      prisma.ticketRating.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          requester: { select: USER_PUBLIC_SELECT },
          technician: { select: USER_PUBLIC_SELECT },
          ticket: {
            select: {
              id: true,
              protocol: true,
              title: true,
              status: true,
              category: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.ticketRating.count({ where }),
      prisma.ticketRating.aggregate({
        where,
        _avg: { score: true },
      }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        averageScore: agg._avg.score ? Number(agg._avg.score.toFixed(2)) : 0,
      },
    };
  },
};
