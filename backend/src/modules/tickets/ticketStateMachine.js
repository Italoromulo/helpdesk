/**
 * Check whether a user is allowed to view/access a ticket.
 * @param {{ status: string, requesterId: string, technicianId: string | null } | null | undefined} ticket
 * @param {{ id: string, role: string } | null | undefined} user
 * @returns {boolean}
 */
export function canAccessTicket(ticket, user) {
  if (!ticket || !user) {
    return false;
  }

  switch (user.role) {
    case 'ADMIN':
      return true;
    case 'EMPLOYEE':
      return ticket.requesterId === user.id;
    case 'TECHNICIAN':
      return (
        ticket.requesterId === user.id ||
        ticket.technicianId === user.id ||
        (ticket.status === 'OPEN' && ticket.technicianId === null)
      );
    default:
      return false;
  }
}

const isOwner = (user, ticket) => Boolean(ticket && ticket.requesterId === user.id);
const isAssignedTech = (user, ticket) => Boolean(ticket && ticket.technicianId === user.id);

const TRANSITION_RULES = {
  'OPEN->IN_PROGRESS': (user, ticket) => {
    if (user.role === 'ADMIN') {
      return ticket?.technicianId
        ? { valid: true }
        : { valid: false, reason: 'Ticket must have an assigned technician before moving to IN_PROGRESS' };
    }
    if (user.role === 'TECHNICIAN') {
      return ticket?.technicianId === null || isAssignedTech(user, ticket)
        ? { valid: true }
        : { valid: false, reason: 'Ticket is assigned to another technician' };
    }
    return { valid: false, reason: 'Only an assigned technician or admin can start this ticket' };
  },

  'OPEN->CANCELLED': (user, ticket) => {
    if (
      user.role === 'ADMIN' ||
      ((user.role === 'EMPLOYEE' || user.role === 'TECHNICIAN') && isOwner(user, ticket))
    ) {
      return { valid: true };
    }
    return { valid: false, reason: 'Only the ticket requester or an admin can cancel an open ticket' };
  },

  'IN_PROGRESS->WAITING_USER': (user, ticket) => {
    if (user.role === 'ADMIN' || (user.role === 'TECHNICIAN' && isAssignedTech(user, ticket))) {
      return { valid: true };
    }
    return { valid: false, reason: 'Only the assigned technician or an admin can request user info' };
  },

  'IN_PROGRESS->RESOLVED': (user, ticket) => {
    if (user.role === 'ADMIN' || (user.role === 'TECHNICIAN' && isAssignedTech(user, ticket))) {
      return { valid: true };
    }
    return { valid: false, reason: 'Only the assigned technician or an admin can resolve this ticket' };
  },

  'WAITING_USER->IN_PROGRESS': (user, ticket) => {
    if (user.role === 'ADMIN' || (user.role === 'TECHNICIAN' && isAssignedTech(user, ticket))) {
      return { valid: true };
    }
    return { valid: false, reason: 'Only the assigned technician or an admin can resume this ticket' };
  },

  'WAITING_USER->RESOLVED': (user, ticket) => {
    if (user.role === 'ADMIN' || (user.role === 'TECHNICIAN' && isAssignedTech(user, ticket))) {
      return { valid: true };
    }
    return { valid: false, reason: 'Only the assigned technician or an admin can resolve this ticket' };
  },

  'RESOLVED->CLOSED': (user, ticket) => {
    if (
      user.role === 'ADMIN' ||
      ((user.role === 'EMPLOYEE' || user.role === 'TECHNICIAN') && isOwner(user, ticket))
    ) {
      return { valid: true };
    }
    return { valid: false, reason: 'Only the ticket requester or an admin can close a resolved ticket' };
  },

  'RESOLVED->IN_PROGRESS': (user, ticket) => {
    if (
      user.role === 'ADMIN' ||
      ((user.role === 'EMPLOYEE' || user.role === 'TECHNICIAN') && isOwner(user, ticket))
    ) {
      return { valid: true };
    }
    return { valid: false, reason: 'Only the ticket requester or an admin can reopen a resolved ticket' };
  },

  'CLOSED->IN_PROGRESS': (user) => {
    if (user.role === 'ADMIN') {
      return { valid: true };
    }
    return { valid: false, reason: 'Only an admin can reopen a closed ticket' };
  },
};

/**
 * Validate a ticket status transition against the state machine and user role/ownership.
 * @param {{ from: string, to: string, user: { id: string, role: string }, ticket: object }} params
 * @returns {{ valid: boolean, reason?: string }}
 */
export function validateTransition({ from, to, user, ticket }) {
  if (!user) {
    return { valid: false, reason: 'User is required' };
  }

  const rule = TRANSITION_RULES[`${from}->${to}`];
  if (!rule) {
    return { valid: false, reason: `Invalid status transition from ${from} to ${to}` };
  }

  return rule(user, ticket);
}
