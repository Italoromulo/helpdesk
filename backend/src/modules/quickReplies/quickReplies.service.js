import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';

const QUICK_REPLY_INCLUDE = {
  category: {
    select: {
      id: true,
      name: true,
      active: true,
    },
  },
};

export const quickRepliesService = {
  /**
   * List quick replies with optional search, category, and visibility filters.
   * Non-admins always receive only active quick replies.
   */
  async list({ search, categoryId, isInternal, includeInactive }, actor) {
    const showAll = actor?.role === 'ADMIN' && includeInactive === true;

    const where = {};
    if (!showAll) {
      where.active = true;
    }
    if (typeof isInternal === 'boolean') {
      where.isInternal = isInternal;
    }
    if (categoryId) {
      where.OR = [{ categoryId }, { categoryId: null }];
    }
    if (search) {
      where.AND = [
        {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { content: { contains: search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    return prisma.quickReply.findMany({
      where,
      include: QUICK_REPLY_INCLUDE,
      orderBy: [{ title: 'asc' }],
    });
  },

  /**
   * Create a new quick reply template (ADMIN only).
   */
  async create({ title, content, categoryId = null, isInternal = false }, actor, requestMeta = {}) {
    if (categoryId) {
      const category = await prisma.category.findUnique({ where: { id: categoryId } });
      if (!category) {
        throw new AppError('Categoria não encontrada.', 404, 'CATEGORY_NOT_FOUND');
      }
    }

    return prisma.$transaction(async (tx) => {
      const created = await tx.quickReply.create({
        data: {
          title,
          content,
          categoryId: categoryId || null,
          isInternal: Boolean(isInternal),
        },
        include: QUICK_REPLY_INCLUDE,
      });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'QUICK_REPLY_CREATED',
          entityType: 'QuickReply',
          entityId: created.id,
          ipAddress: requestMeta.ipAddress,
          userAgent: requestMeta.userAgent,
          details: {
            title: created.title,
            categoryId: created.categoryId,
            isInternal: created.isInternal,
          },
        },
        tx
      );

      return created;
    });
  },

  /**
   * Update an existing quick reply template (ADMIN only).
   */
  async update(id, data, actor, requestMeta = {}) {
    const existing = await prisma.quickReply.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Resposta rápida não encontrada.', 404, 'QUICK_REPLY_NOT_FOUND');
    }

    if (data.categoryId) {
      const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
      if (!category) {
        throw new AppError('Categoria não encontrada.', 404, 'CATEGORY_NOT_FOUND');
      }
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.quickReply.update({
        where: { id },
        data,
        include: QUICK_REPLY_INCLUDE,
      });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'QUICK_REPLY_UPDATED',
          entityType: 'QuickReply',
          entityId: updated.id,
          ipAddress: requestMeta.ipAddress,
          userAgent: requestMeta.userAgent,
          details: data,
        },
        tx
      );

      return updated;
    });
  },

  /**
   * Activate or deactivate a quick reply template (ADMIN only).
   */
  async setStatus(id, active, actor, requestMeta = {}) {
    const existing = await prisma.quickReply.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Resposta rápida não encontrada.', 404, 'QUICK_REPLY_NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.quickReply.update({
        where: { id },
        data: { active },
        include: QUICK_REPLY_INCLUDE,
      });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'QUICK_REPLY_STATUS_CHANGED',
          entityType: 'QuickReply',
          entityId: updated.id,
          ipAddress: requestMeta.ipAddress,
          userAgent: requestMeta.userAgent,
          details: { active },
        },
        tx
      );

      return updated;
    });
  },
};
