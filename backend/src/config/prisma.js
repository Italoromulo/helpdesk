import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const databaseUrl =
  process.env.NODE_ENV === 'test' && process.env.TEST_DATABASE_URL
    ? process.env.TEST_DATABASE_URL
    : process.env.DATABASE_URL;

const globalForPrisma = globalThis;

/**
 * Shared PrismaClient singleton configured for the active environment.
 * Uses TEST_DATABASE_URL automatically when NODE_ENV === 'test'.
 * @type {PrismaClient}
 */
export const prisma =
  globalForPrisma.__supportdeskPrisma ??
  new PrismaClient(
    databaseUrl
      ? { datasources: { db: { url: databaseUrl } } }
      : undefined
  );

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__supportdeskPrisma = prisma;
}

export default prisma;
