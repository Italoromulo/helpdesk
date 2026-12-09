import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { slaService } from '../sla/sla.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { USER_PUBLIC_SELECT } from '../tickets/tickets.service.js';

/**
 * Verify whether the user is allowed to post a comment/attachment on a ticket.
 * TECHNICIANs can interact with tickets assigned to them or tickets they created as requester.
 * @param {{ requesterId: string, technicianId: string | null }} ticket
 * @param {{ id: string, role: string }} user
 * @returns {boolean}
 */
export function canInteractWithTicket(ticket, user) {
  if (!ticket || !user) {
    return false;
  }

  switch (user.role) {
    case 'ADMIN':
      return true;
    case 'EMPLOYEE':
      return ticket.requesterId === user.id;
    case 'TECHNICIAN':
      return ticket.technicianId === user.id || ticket.requesterId === user.id;
    default:
      return false;
  }
}

export const commentsService = {
  /**
   * Create a comment or internal note on a ticket, recording TicketHistory
   * and auto-transitioning WAITING_USER -> IN_PROGRESS on public EMPLOYEE replies.
   * @param {string} ticketId
   * @param {{ content: string, isInternal?: boolean }} payload
   * @param {{ id: string, role: string }} user
   */
  async create(ticketId, { content, isInternal = false }, user) {
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        protocol: true,
        title: true,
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

    if (!ticket) {
      throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
    }

    if (!canInteractWithTicket(ticket, user)) {
      throw new AppError(
        user.role === 'TECHNICIAN'
          ? 'Technician must be assigned to this ticket before commenting'
          : 'Access denied',
        403,
        'FORBIDDEN'
      );
    }

    if (
      isInternal &&
      (user.role === 'EMPLOYEE' ||
        (user.role === 'TECHNICIAN' && ticket.technicianId !== user.id))
    ) {
      throw new AppError(
        user.role === 'EMPLOYEE'
          ? 'Employees cannot post internal notes'
          : 'Technician must be assigned to this ticket to post internal notes',
        403,
        'FORBIDDEN'
      );
    }

    if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') {
      throw new AppError(
        `Cannot comment on a ${ticket.status.toLowerCase()} ticket`,
        400,
        'TICKET_INTERACTION_BLOCKED'
      );
    }

    const shouldResumeFromWaiting =
      !isInternal &&
      ticket.status === 'WAITING_USER' &&
      (user.role === 'EMPLOYEE' ||
        (user.role === 'TECHNICIAN' &&
          ticket.requesterId === user.id &&
          ticket.technicianId !== user.id));

    const isStaffFirstResponse =
      !isInternal &&
      (user.role === 'TECHNICIAN' || user.role === 'ADMIN') &&
      !ticket.firstResponseAt;

    const comment = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const createdComment = await tx.ticketComment.create({
        data: {
          ticketId: ticket.id,
          authorId: user.id,
          content,
          isInternal,
        },
        include: {
          author: {
            select: USER_PUBLIC_SELECT,
          },
        },
      });

      await tx.ticketHistory.create({
        data: {
          ticketId: ticket.id,
          actorId: user.id,
          action: isInternal ? 'INTERNAL_NOTE_ADDED' : 'COMMENT_ADDED',
          metadata: { commentId: createdComment.id },
        },
      });

      const ticketUpdateData = {};
      if (isStaffFirstResponse) {
        ticketUpdateData.firstResponseAt = now;
      }

      if (shouldResumeFromWaiting) {
        const pauseExt = await slaService.computePauseExtension(ticket, now, tx);
        ticketUpdateData.status = 'IN_PROGRESS';
        ticketUpdateData.slaPausedAt = null;
        ticketUpdateData.slaPausedMinutes = pauseExt.slaPausedMinutes;
        ticketUpdateData.firstResponseDueAt = pauseExt.firstResponseDueAt;
        ticketUpdateData.resolutionDueAt = pauseExt.resolutionDueAt;
      }

      if (Object.keys(ticketUpdateData).length > 0) {
        const updatedTicket = await tx.ticket.update({
          where: { id: ticket.id },
          data: ticketUpdateData,
        });
        const [enriched] = await slaService.enrichTicketsWithSla([updatedTicket], now, tx);
        await slaService.recordBreachesIfNeeded(updatedTicket, enriched.sla, tx);
      }

      if (shouldResumeFromWaiting) {
        await tx.ticketHistory.create({
          data: {
            ticketId: ticket.id,
            actorId: user.id,
            action: 'STATUS_CHANGED',
            field: 'status',
            oldValue: 'WAITING_USER',
            newValue: 'IN_PROGRESS',
          },
        });
      }

      return createdComment;
    });

    if (!isInternal) {
      await notificationsService.dispatch({
        recipientIds: [ticket.requesterId, ticket.technicianId],
        actorId: user.id,
        ticketId: ticket.id,
        type: 'TICKET_COMMENT_ADDED',
        title: `Novo comentário em ${ticket.protocol}`,
        message: `${user.name || 'Usuário'} comentou no chamado "${ticket.title}".`,
      });
    }

    return comment;
  },
};

export default commentsService;
