import { z } from 'zod';
import { optionalBooleanQuery } from '../../utils/http.js';

export const listQuickRepliesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid('ID de categoria inválido.').optional(),
  isInternal: optionalBooleanQuery,
  includeInactive: optionalBooleanQuery,
});

export const quickReplyIdParamsSchema = z.object({
  id: z.string().uuid('ID de resposta rápida inválido.'),
});

export const createQuickReplySchema = z.object({
  title: z
    .string({ required_error: 'Título é obrigatório.' })
    .trim()
    .min(2, 'O título deve ter pelo menos 2 caracteres.')
    .max(120, 'O título pode ter no máximo 120 caracteres.'),
  content: z
    .string({ required_error: 'Conteúdo é obrigatório.' })
    .trim()
    .min(3, 'O conteúdo deve ter pelo menos 3 caracteres.')
    .max(4000, 'O conteúdo pode ter no máximo 4000 caracteres.'),
  categoryId: z.string().uuid('ID de categoria inválido.').nullable().optional(),
  isInternal: z.boolean().optional().default(false),
});

export const updateQuickReplySchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'O título deve ter pelo menos 2 caracteres.')
      .max(120, 'O título pode ter no máximo 120 caracteres.')
      .optional(),
    content: z
      .string()
      .trim()
      .min(3, 'O conteúdo deve ter pelo menos 3 caracteres.')
      .max(4000, 'O conteúdo pode ter no máximo 4000 caracteres.')
      .optional(),
    categoryId: z.string().uuid('ID de categoria inválido.').nullable().optional(),
    isInternal: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const setQuickReplyStatusSchema = z.object({
  active: z.boolean({ required_error: 'Status active é obrigatório.' }),
});
