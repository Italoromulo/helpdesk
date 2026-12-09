import { prisma } from '../config/prisma.js';
import { buildPaginationMeta } from '../utils/http.js';

/**
 * Audit logging service backed by Prisma AuditLog.
 */
export const auditService = {
  /**
   * Persist an audit log entry using the supplied transaction client or the shared Prisma client.
   * @param {object} entry
   * @param {string | null} [entry.actorId=null]
   * @param {string} entry.action
   * @param {string} entry.entityType
   * @param {string | null} [entry.entityId=null]
   * @param {string | null} [entry.ipAddress=null]
   * @param {string | null} [entry.userAgent=null]
   * @param {import('@prisma/client').Prisma.InputJsonValue | null} [entry.details=null]
   * @param {import('@prisma/client').Prisma.TransactionClient | import('@prisma/client').PrismaClient} [tx=prisma]
   * @returns {Promise<import('@prisma/client').AuditLog>}
   */
  async log(
    {
      actorId = null,
      action,
      entityType,
      entityId = null,
      ipAddress = null,
      userAgent = null,
      details = null,
    },
    tx = prisma
  ) {
    const db = tx ?? prisma;

    return db.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action,
        entityType,
        entityId: entityId != null ? String(entityId) : null,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        details: details ?? undefined,
      },
    });
  },

  /**
   * List audit logs with optional filtering by action, entityType, and actorId, plus pagination.
   * @param {object} [filters={}]
   * @param {string} [filters.action]
   * @param {string} [filters.entityType]
   * @param {string} [filters.actorId]
   * @param {number} [filters.page=1]
   * @param {number} [filters.limit=15]
   */
  async list({ action, entityType, actorId, page = 1, limit = 15 } = {}) {
    const where = {};

    if (action !== undefined) {
      where.action = action;
    }
    if (entityType !== undefined) {
      where.entityType = entityType;
    }
    if (actorId !== undefined) {
      where.actorId = actorId;
    }

    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          actor: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs,
      meta: buildPaginationMeta(page, limit, total),
    };
  },
};

export default auditService;
