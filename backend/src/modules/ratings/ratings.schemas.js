import { z } from 'zod';

export const ticketRatingParamsSchema = z.object({
  id: z.string().uuid('ID de chamado inválido.'),
});

export const createRatingBodySchema = z.object({
  score: z
    .number({ required_error: 'Nota é obrigatória.' })
    .int()
    .min(1, 'A nota mínima é 1.')
    .max(5, 'A nota máxima é 5.'),
  comment: z.string().trim().max(1500, 'Comentário muito longo.').optional(),
});

export const listRatingsQuerySchema = z.object({
  technicianId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  maxScore: z.coerce.number().int().min(1).max(5).optional(),
  minScore: z.coerce.number().int().min(1).max(5).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});
