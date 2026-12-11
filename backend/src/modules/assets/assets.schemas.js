import { z } from 'zod';

const ASSET_TYPES = [
  'DESKTOP',
  'NOTEBOOK',
  'MONITOR',
  'PRINTER',
  'MOBILE',
  'PERIPHERAL',
  'NETWORK',
  'OTHER',
];

const ASSET_STATUSES = ['IN_USE', 'IN_STOCK', 'MAINTENANCE', 'RETIRED'];

export const assetIdParamsSchema = z.object({
  id: z.string().uuid('ID do ativo inválido'),
});

export const listAssetsQuerySchema = z.object({
  search: z.string().trim().optional(),
  type: z.enum(ASSET_TYPES).optional(),
  status: z.enum(ASSET_STATUSES).optional(),
  departmentId: z.string().uuid().optional(),
  assignedToId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

export const createAssetSchema = z.object({
  name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres').max(140),
  type: z.enum(ASSET_TYPES),
  assetTag: z.string().trim().min(2, 'Código patrimonial obrigatório').max(60),
  serialNumber: z.string().trim().max(100).nullable().optional(),
  manufacturer: z.string().trim().max(80).nullable().optional(),
  model: z.string().trim().max(80).nullable().optional(),
  status: z.enum(ASSET_STATUSES).default('IN_STOCK'),
  departmentId: z.string().uuid().nullable().optional(),
  assignedToId: z.string().uuid().nullable().optional(),
  purchaseDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).nullable().optional(),
  warrantyUntil: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const updateAssetSchema = createAssetSchema.partial();

export const importAssetsCsvSchema = z.object({
  csv: z.string().min(1, 'Conteúdo CSV obrigatório').max(2_000_000),
});
