import { z } from 'zod';
import { createNamedEntitySchemas } from '../../utils/namedEntity.js';

const formFieldSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[a-zA-Z0-9_]+$/, 'Chave deve conter apenas letras, números e _'),
  label: z.string().trim().min(1).max(100),
  type: z.enum(['text', 'textarea', 'select', 'number']),
  required: z.boolean().default(false),
  placeholder: z.string().trim().max(120).optional(),
  options: z.array(z.string().trim().min(1)).optional(),
});

const base = createNamedEntitySchemas('category');

const listCategoriesSchema = base.listSchema;

const createCategorySchema = {
  body: base.createSchema.body.extend({
    requiresApproval: z.boolean().optional(),
    formSchema: z.array(formFieldSchema).max(20).nullable().optional(),
    defaultTasks: z.array(z.string().trim().min(1).max(160)).max(20).nullable().optional(),
  }),
};

const updateCategorySchema = {
  params: base.updateSchema.params,
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(500).nullable().optional(),
      active: z.boolean().optional(),
      requiresApproval: z.boolean().optional(),
      formSchema: z.array(formFieldSchema).max(20).nullable().optional(),
      defaultTasks: z.array(z.string().trim().min(1).max(160)).max(20).nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

export { listCategoriesSchema, createCategorySchema, updateCategorySchema };
