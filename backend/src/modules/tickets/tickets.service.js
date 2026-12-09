import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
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

    return {
      data: tickets,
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
  async create({ title, description, categoryId, priority = 'MEDIUM' }, user) {
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true, active: true },
    });

    if (!category || !category.active) {
      throw new AppError('Category not found or inactive', 400, 'INVALID_CATEGORY');
    }

    return prisma.$transaction(async (tx) => {
      const protocol = await generateProtocol(tx);

      const ticket = await tx.ticket.create({
        data: {
          protocol,
          title,
          description,
          categoryId,
          priority,
          requesterId: user.id,
          status: 'OPEN',
        },
        include: TICKET_SUMMARY_INCLUDE,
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

      return ticket;
    });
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

    return ticket;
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
        requesterId: true,
        technicianId: true,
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

    const updateData = { status: newStatus };
    if (isImplicitClaim) {
      updateData.technicianId = user.id;
    }
    if (newStatus === 'RESOLVED') {
      updateData.resolvedAt = new Date();
    } else if (newStatus === 'CLOSED') {
      updateData.closedAt = new Date();
    } else if (isReopen) {
      updateData.resolvedAt = null;
      updateData.closedAt = null;
    }

    const historyAction = isReopen
      ? 'REOPENED'
      : newStatus === 'CANCELLED'
        ? 'CANCELLED'
        : 'STATUS_CHANGED';

    return prisma.$transaction(async (tx) => {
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

      return updated;
    });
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

    return prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({
        where: { id },
        data: { priority },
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

      return updated;
    });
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

      return prisma.$transaction(async (tx) => {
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
    return prisma.$transaction(async (tx) => {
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
  },
};

export default ticketsService;
