import { z } from 'zod';
import { optionalBooleanQuery } from '../../utils/http.js';

const statusEnum = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
const visibilityEnum = z.enum(['PUBLIC', 'INTERNAL']);

export const articleIdParamsSchema = z.object({
  id: z.string().uuid('ID do artigo inválido.'),
});

export const ticketArticleParamsSchema = z.object({
  id: z.string().uuid('ID do chamado inválido.'),
  articleId: z.string().uuid('ID do artigo inválido.'),
});

export const ticketIdParamsSchema = z.object({
  id: z.string().uuid('ID do chamado inválido.'),
});

export const listArticlesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().optional(),
  tag: z.string().trim().max(50).optional(),
  status: statusEnum.optional(),
  visibility: visibilityEnum.optional(),
  includeDrafts: optionalBooleanQuery,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

export const createArticleSchema = z.object({
  title: z.string().trim().min(3, 'Título deve ter pelo menos 3 caracteres.').max(180),
  summary: z.string().trim().max(400).nullable().optional(),
  content: z.string().trim().min(5, 'Conteúdo é obrigatório.').max(30000),
  categoryId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
  status: statusEnum.optional().default('DRAFT'),
  visibility: visibilityEnum.optional().default('PUBLIC'),
});

export const updateArticleSchema = z
  .object({
    title: z.string().trim().min(3).max(180).optional(),
    summary: z.string().trim().max(400).nullable().optional(),
    content: z.string().trim().min(5).max(30000).optional(),
    categoryId: z.string().uuid().nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    status: statusEnum.optional(),
    visibility: visibilityEnum.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const setArticleStatusSchema = z.object({
  status: statusEnum,
});

export const linkArticleBodySchema = z.object({
  articleId: z.string().uuid('ID do artigo inválido.'),
});
