import { z } from 'zod';

export const listAuditLogsSchema = {
  query: z.object({
    action: z.string().trim().min(1).max(120).optional(),
    entityType: z.string().trim().min(1).max(120).optional(),
    actorId: z.string().uuid('Invalid actor ID').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(15),
  }),
};
