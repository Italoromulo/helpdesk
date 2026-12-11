import { z } from 'zod';
import { optionalBooleanQuery } from '../../utils/http.js';

const roleEnum = z.enum(['EMPLOYEE', 'TECHNICIAN', 'ADMIN']);

const emailField = z
  .string()
  .trim()
  .email('Invalid email address')
  .transform((value) => value.toLowerCase());

const idParams = z.object({
  id: z.string().uuid('Invalid user ID'),
});

export const listUsersSchema = {
  query: z.object({
    role: roleEnum.optional(),
    active: optionalBooleanQuery,
    departmentId: z.string().uuid('Invalid department ID').optional(),
    search: z.string().trim().min(1).max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(15),
  }),
};

export const getUserByIdSchema = {
  params: idParams,
};

export const createUserSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    email: emailField,
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    role: roleEnum.default('EMPLOYEE'),
    departmentId: z.string().uuid('Invalid department ID').nullable().optional(),
    active: z.boolean().optional(),
  }),
};

export const updateUserSchema = {
  params: idParams,
  body: z
    .object({
      name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
      email: emailField.optional(),
      role: roleEnum.optional(),
      departmentId: z.string().uuid('Invalid department ID').nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

export const updateUserStatusSchema = {
  params: idParams,
  body: z.object({
    active: z.boolean(),
  }),
};

export const updateAvailabilitySchema = {
  body: z.object({
    isAvailable: z.boolean().optional(),
    unavailableUntil: z.string().datetime().nullable().optional(),
    onCallShift: z.string().trim().max(80).nullable().optional(),
  }),
};

export const importUsersCsvSchema = {
  body: z.object({
    csv: z.string().min(1, 'Conteúdo CSV obrigatório').max(2_000_000),
  }),
};
