import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { USER_PUBLIC_SELECT } from '../tickets/tickets.service.js';

/**
 * Verify whether the user is allowed to post a comment/attachment on a ticket.
 * Unlike viewing, TECHNICIAN must be assigned to the ticket (cannot interact with unassigned OPEN tickets).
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
      return ticket.technicianId === user.id;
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
        status: true,
        requesterId: true,
        technicianId: true,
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

    if (user.role === 'EMPLOYEE' && isInternal) {
      throw new AppError('Employees cannot post internal notes', 403, 'FORBIDDEN');
    }

    if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') {
      throw new AppError(
        `Cannot comment on a ${ticket.status.toLowerCase()} ticket`,
        400,
        'TICKET_INTERACTION_BLOCKED'
      );
    }

    const shouldResumeFromWaiting =
      user.role === 'EMPLOYEE' && !isInternal && ticket.status === 'WAITING_USER';

    return prisma.$transaction(async (tx) => {
      const comment = await tx.ticketComment.create({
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
          metadata: { commentId: comment.id },
        },
      });

      if (shouldResumeFromWaiting) {
        await tx.ticket.update({
          where: { id: ticket.id },
          data: { status: 'IN_PROGRESS' },
        });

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

      return comment;
    });
  },
};

export default commentsService;
