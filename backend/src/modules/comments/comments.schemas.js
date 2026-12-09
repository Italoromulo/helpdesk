import { z } from 'zod';

export const createCommentSchema = {
  params: z.object({
    id: z.string().uuid('Invalid ticket ID'),
  }),
  body: z.object({
    content: z.string().trim().min(1, 'Comment content is required').max(5000),
    isInternal: z.boolean().optional().default(false),
  }),
};
