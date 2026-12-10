import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { emailService } from '../../services/email.service.js';
import { realtimeHub } from '../realtime/realtimeHub.js';

const DEFAULT_PREFERENCES = {
  inAppEnabled: true,
  emailEnabled: true,
  notifyOnComments: true,
  notifyOnStatusChanges: true,
  notifyOnAssignments: true,
  notifyOnSlaAlerts: true,
};

function isTypeAllowedByPreference(type, pref) {
  switch (type) {
    case 'TICKET_COMMENT_ADDED':
      return pref.notifyOnComments;
    case 'TICKET_ASSIGNED':
    case 'TICKET_CLAIMED':
      return pref.notifyOnAssignments;
    case 'SLA_AT_RISK':
    case 'SLA_BREACHED':
      return pref.notifyOnSlaAlerts;
    case 'TICKET_CREATED':
    case 'TICKET_STATUS_CHANGED':
    case 'TICKET_PRIORITY_CHANGED':
    case 'TICKET_WAITING_USER':
    case 'TICKET_RESOLVED':
    case 'TICKET_REOPENED':
    default:
      return pref.notifyOnStatusChanges;
  }
}

export const notificationsService = {
  async list(userId, { unreadOnly, page = 1, limit = 20 } = {}) {
    const where = {
      userId,
      ...(unreadOnly === true ? { readAt: null } : {}),
    };
    const skip = (page - 1) * limit;

    const [data, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          ticket: {
            select: { id: true, protocol: true, title: true, status: true },
          },
        },
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        unreadCount,
      },
    };
  },

  async getUnreadCount(userId) {
    const unreadCount = await prisma.notification.count({
      where: { userId, readAt: null },
    });
    return { unreadCount };
  },

  async markAsRead(id, userId) {
    const notification = await prisma.notification.findUnique({ where: { id } });
    if (!notification) {
      throw new AppError('Notificação não encontrada.', 404, 'NOTIFICATION_NOT_FOUND');
    }
    if (notification.userId !== userId) {
      throw new AppError('Acesso negado.', 403, 'FORBIDDEN');
    }

    if (notification.readAt) {
      return notification;
    }

    return prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });
  },

  async markAllAsRead(userId) {
    const result = await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count };
  },

  async getPreferences(userId) {
    const pref = await prisma.notificationPreference.findUnique({ where: { userId } });
    if (pref) return pref;
    return prisma.notificationPreference.create({
      data: { userId, ...DEFAULT_PREFERENCES },
    });
  },

  async updatePreferences(userId, data) {
    return prisma.notificationPreference.upsert({
      where: { userId },
      update: data,
      create: { userId, ...DEFAULT_PREFERENCES, ...data },
    });
  },

  /**
   * Dispatch notifications to recipient user IDs, honoring preferences, deduplication,
   * and fault-tolerant email delivery.
   */
  async dispatch({ recipientIds, actorId = null, ticketId = null, type, title, message, dedupeKey = null }) {
    const uniqueRecipients = [...new Set((recipientIds || []).filter(Boolean))].filter(
      (id) => id !== actorId
    );
    if (uniqueRecipients.length === 0) return [];

    const users = await prisma.user.findMany({
      where: { id: { in: uniqueRecipients }, active: true },
      select: {
        id: true,
        name: true,
        email: true,
        notificationPreference: true,
      },
    });

    const created = [];
    const ticketUrl = ticketId ? `${env.FRONTEND_URL}/tickets/${ticketId}` : undefined;

    for (const recipient of users) {
      const pref = recipient.notificationPreference || DEFAULT_PREFERENCES;
      if (!isTypeAllowedByPreference(type, pref)) continue;

      if (dedupeKey) {
        const existing = await prisma.notification.findFirst({
          where: { userId: recipient.id, dedupeKey },
          select: { id: true },
        });
        if (existing) continue;
      }

      if (pref.inAppEnabled) {
        const notif = await prisma.notification.create({
          data: {
            userId: recipient.id,
            ticketId,
            type,
            title,
            message,
            dedupeKey,
          },
        });
        created.push(notif);
        realtimeHub.emitToUser(recipient.id, 'notification', notif);
        if (ticketId) {
          realtimeHub.emitToUser(recipient.id, 'ticket_updated', { ticketId });
        }
      }

      if (pref.emailEnabled) {
        try {
          await emailService.sendNotificationEmail({
            to: recipient.email,
            name: recipient.name,
            title,
            message,
            ticketUrl,
          });
        } catch {
          // Never fail main workflow if SMTP is temporarily unreachable
        }
      }
    }

    return created;
  },

  async notifyAdminsTicketCreated(ticket, actorId) {
    const staff = await prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'TECHNICIAN'] }, active: true },
      select: { id: true },
    });
    return this.dispatch({
      recipientIds: staff.map((u) => u.id),
      actorId,
      ticketId: ticket.id,
      type: 'TICKET_CREATED',
      title: `Novo chamado ${ticket.protocol}`,
      message: `${ticket.title}`,
    });
  },

  async notifySlaAlert(ticket, alertType) {
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN', active: true },
      select: { id: true },
    });
    const recipientIds = [...admins.map((a) => a.id)];
    if (ticket.technicianId) {
      recipientIds.push(ticket.technicianId);
    }

    const isBreach = alertType === 'SLA_BREACHED';
    const title = isBreach
      ? `SLA violado no chamado ${ticket.protocol}`
      : `SLA próximo do vencimento: ${ticket.protocol}`;
    const message = isBreach
      ? `O chamado "${ticket.title}" ultrapassou o prazo de SLA.`
      : `O chamado "${ticket.title}" está próximo de atingir o limite de SLA.`;

    return this.dispatch({
      recipientIds,
      ticketId: ticket.id,
      type: alertType,
      title,
      message,
      dedupeKey: `${alertType}:${ticket.id}`,
    });
  },
};
