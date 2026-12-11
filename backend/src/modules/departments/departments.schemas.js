import { z } from 'zod';
import { createNamedEntitySchemas } from '../../utils/namedEntity.js';

const base = createNamedEntitySchemas('department');

const listDepartmentsSchema = base.listSchema;

const createDepartmentSchema = {
  body: base.createSchema.body.extend({
    approverId: z.string().uuid().nullable().optional(),
  }),
};

const updateDepartmentSchema = {
  params: base.updateSchema.params,
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(500).nullable().optional(),
      active: z.boolean().optional(),
      approverId: z.string().uuid().nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

export { listDepartmentsSchema, createDepartmentSchema, updateDepartmentSchema };
