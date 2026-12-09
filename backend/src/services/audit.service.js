import { prisma } from '../config/prisma.js';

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
};

export default auditService;
