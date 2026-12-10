import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { USER_PUBLIC_SELECT } from '../tickets/tickets.service.js';

const ARTICLE_INCLUDE = {
  category: { select: { id: true, name: true } },
  author: { select: USER_PUBLIC_SELECT },
};

function slugify(text) {
  return String(text || 'artigo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
}

async function generateUniqueSlug(title, tx = prisma) {
  const base = slugify(title) || 'artigo';
  const existing = await tx.knowledgeArticle.findUnique({ where: { slug: base } });
  if (!existing) return base;
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

export const kbService = {
  async list(query, user) {
    const {
      search,
      categoryId,
      tag,
      status,
      visibility,
      includeDrafts,
      page = 1,
      limit = 15,
    } = query;

    const isStaff = user.role === 'ADMIN' || user.role === 'TECHNICIAN';
    const where = {};

    if (!isStaff) {
      where.status = 'PUBLISHED';
      where.visibility = 'PUBLIC';
    } else {
      if (status) {
        where.status = status;
      } else if (!includeDrafts) {
        where.status = 'PUBLISHED';
      }
      if (visibility) {
        where.visibility = visibility;
      }
    }

    if (categoryId) where.categoryId = categoryId;
    if (tag) where.tags = { has: tag.toLowerCase() };

    if (search) {
      const tokens = search
        .trim()
        .split(/\s+/)
        .map((t) => t.replace(/[^\p{L}\p{N}-]/gu, ''))
        .filter((t) => t.length >= 3);

      const orConditions = [
        { title: { contains: search, mode: 'insensitive' } },
        { summary: { contains: search, mode: 'insensitive' } },
        { content: { contains: search, mode: 'insensitive' } },
        { tags: { has: search.toLowerCase() } },
      ];

      for (const token of tokens.slice(0, 5)) {
        orConditions.push(
          { title: { contains: token, mode: 'insensitive' } },
          { tags: { has: token.toLowerCase() } }
        );
      }

      where.OR = orConditions;
    }

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      prisma.knowledgeArticle.findMany({
        where,
        include: ARTICLE_INCLUDE,
        orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.knowledgeArticle.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async getById(id, user) {
    const article = await prisma.knowledgeArticle.findUnique({
      where: { id },
      include: ARTICLE_INCLUDE,
    });

    if (!article) {
      throw new AppError('Artigo não encontrado.', 404, 'ARTICLE_NOT_FOUND');
    }

    const isStaff = user.role === 'ADMIN' || user.role === 'TECHNICIAN';
    if (!isStaff && (article.status !== 'PUBLISHED' || article.visibility !== 'PUBLIC')) {
      throw new AppError('Acesso negado a este artigo.', 403, 'FORBIDDEN');
    }

    if (article.status === 'PUBLISHED') {
      return prisma.knowledgeArticle.update({
        where: { id },
        data: { viewCount: { increment: 1 } },
        include: ARTICLE_INCLUDE,
      });
    }

    return article;
  },

  async create(data, actor, requestMeta = {}) {
    if (data.categoryId) {
      const cat = await prisma.category.findUnique({ where: { id: data.categoryId } });
      if (!cat) {
        throw new AppError('Categoria não encontrada.', 404, 'CATEGORY_NOT_FOUND');
      }
    }

    const normalizedTags = (data.tags || []).map((t) => t.toLowerCase());

    return prisma.$transaction(async (tx) => {
      const slug = await generateUniqueSlug(data.title, tx);
      const article = await tx.knowledgeArticle.create({
        data: {
          title: data.title,
          slug,
          summary: data.summary || null,
          content: data.content,
          categoryId: data.categoryId || null,
          tags: normalizedTags,
          status: data.status || 'DRAFT',
          visibility: data.visibility || 'PUBLIC',
          authorId: actor.id,
          publishedAt: data.status === 'PUBLISHED' ? new Date() : null,
        },
        include: ARTICLE_INCLUDE,
      });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'KB_ARTICLE_CREATED',
          entityType: 'KnowledgeArticle',
          entityId: article.id,
          ipAddress: requestMeta.ipAddress ?? null,
          userAgent: requestMeta.userAgent ?? null,
          details: { title: article.title, status: article.status, visibility: article.visibility },
        },
        tx
      );

      return article;
    });
  },

  async update(id, data, actor, requestMeta = {}) {
    const existing = await prisma.knowledgeArticle.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Artigo não encontrado.', 404, 'ARTICLE_NOT_FOUND');
    }

    if (data.categoryId) {
      const cat = await prisma.category.findUnique({ where: { id: data.categoryId } });
      if (!cat) {
        throw new AppError('Categoria não encontrada.', 404, 'CATEGORY_NOT_FOUND');
      }
    }

    const updateData = { ...data };
    if (data.tags) {
      updateData.tags = data.tags.map((t) => t.toLowerCase());
    }
    if (data.status === 'PUBLISHED' && !existing.publishedAt) {
      updateData.publishedAt = new Date();
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.knowledgeArticle.update({
        where: { id },
        data: updateData,
        include: ARTICLE_INCLUDE,
      });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'KB_ARTICLE_UPDATED',
          entityType: 'KnowledgeArticle',
          entityId: updated.id,
          ipAddress: requestMeta.ipAddress ?? null,
          userAgent: requestMeta.userAgent ?? null,
          details: { title: updated.title, status: updated.status },
        },
        tx
      );

      return updated;
    });
  },

  async setStatus(id, status, actor, requestMeta = {}) {
    const existing = await prisma.knowledgeArticle.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Artigo não encontrado.', 404, 'ARTICLE_NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.knowledgeArticle.update({
        where: { id },
        data: {
          status,
          ...(status === 'PUBLISHED' && !existing.publishedAt ? { publishedAt: new Date() } : {}),
        },
        include: ARTICLE_INCLUDE,
      });

      await auditService.log(
        {
          actorId: actor.id,
          action: 'KB_ARTICLE_STATUS_CHANGED',
          entityType: 'KnowledgeArticle',
          entityId: updated.id,
          ipAddress: requestMeta.ipAddress ?? null,
          userAgent: requestMeta.userAgent ?? null,
          details: { from: existing.status, to: status },
        },
        tx
      );

      return updated;
    });
  },

  async linkToTicket(ticketId, articleId, user) {
    const [ticket, article] = await Promise.all([
      prisma.ticket.findUnique({ where: { id: ticketId }, select: { id: true, technicianId: true } }),
      prisma.knowledgeArticle.findUnique({ where: { id: articleId }, select: { id: true } }),
    ]);

    if (!ticket) {
      throw new AppError('Chamado não encontrado.', 404, 'TICKET_NOT_FOUND');
    }
    if (!article) {
      throw new AppError('Artigo não encontrado.', 404, 'ARTICLE_NOT_FOUND');
    }

    if (user.role === 'TECHNICIAN' && ticket.technicianId !== user.id) {
      throw new AppError('Assuma o chamado antes de vincular artigos.', 403, 'FORBIDDEN');
    }

    const existing = await prisma.ticketKnowledgeArticle.findUnique({
      where: { ticketId_articleId: { ticketId, articleId } },
    });
    if (existing) {
      throw new AppError('Artigo já vinculado a este chamado.', 409, 'ARTICLE_ALREADY_LINKED');
    }

    return prisma.ticketKnowledgeArticle.create({
      data: { ticketId, articleId, linkedById: user.id },
      include: {
        article: { include: ARTICLE_INCLUDE },
      },
    });
  },

  async unlinkFromTicket(ticketId, articleId, user) {
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true, technicianId: true },
    });
    if (!ticket) {
      throw new AppError('Chamado não encontrado.', 404, 'TICKET_NOT_FOUND');
    }
    if (user.role === 'TECHNICIAN' && ticket.technicianId !== user.id) {
      throw new AppError('Assuma o chamado antes de desvincular artigos.', 403, 'FORBIDDEN');
    }

    const deleted = await prisma.ticketKnowledgeArticle.deleteMany({
      where: { ticketId, articleId },
    });
    if (deleted.count === 0) {
      throw new AppError('Vínculo não encontrado.', 404, 'LINK_NOT_FOUND');
    }
    return { unlinked: true };
  },
};
