import { prisma as defaultPrisma } from '../../config/prisma.js';

/**
 * Generates a unique, sequential ticket protocol in the format `SD-YYYY-NNNNN`
 * using the PostgreSQL `ticket_protocol_seq` sequence for concurrency safety.
 *
 * @param {import('@prisma/client').Prisma.TransactionClient | import('@prisma/client').PrismaClient} [tx]
 * @returns {Promise<string>}
 */
export async function generateProtocol(tx = defaultPrisma) {
  const rows = await tx.$queryRaw`SELECT nextval('ticket_protocol_seq') AS seq`;
  const seq = rows[0].seq;
  const year = new Date().getUTCFullYear();
  const padded = String(seq).padStart(5, '0');
  return `SD-${year}-${padded}`;
}
