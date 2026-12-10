import { z } from 'zod';

const emailField = z
  .string()
  .trim()
  .email('Invalid email address')
  .transform((value) => value.toLowerCase());

export const registerSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    email: emailField,
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    departmentId: z.string().uuid().optional(),
  }),
};

export const loginSchema = {
  body: z.object({
    email: emailField,
    password: z.string().min(1, 'Password is required'),
  }),
};

export const forgotPasswordSchema = {
  body: z.object({
    email: emailField,
  }),
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().trim().min(1, 'Reset token is required'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  }),
};

export const totpCodeSchema = {
  body: z.object({
    code: z.string().trim().regex(/^\d{6}$/, 'Código 2FA deve ter 6 dígitos'),
  }),
};

export const login2faSchema = {
  body: z.object({
    mfaToken: z.string().trim().min(1, 'Token MFA obrigatório'),
    code: z.string().trim().regex(/^\d{6}$/, 'Código 2FA deve ter 6 dígitos'),
  }),
};
