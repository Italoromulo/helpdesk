import 'dotenv/config';
import { z } from 'zod';

const TEST_JWT_FALLBACK = 'test-jwt-access-secret-at-least-32-chars';

const emptyToUndefined = (value) => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
};

const optionalNonEmptyString = z.preprocess(emptyToUndefined, z.string().optional());

const envSchema = z.object({
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(['development', 'test', 'production']).default('development')
  ),
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(3001)),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  TEST_DATABASE_URL: optionalNonEmptyString,
  JWT_ACCESS_SECRET: z.string().min(1, 'JWT_ACCESS_SECRET is required'),
  JWT_ACCESS_EXPIRES_IN: z.preprocess(emptyToUndefined, z.string().min(1).default('15m')),
  REFRESH_TOKEN_EXPIRES_DAYS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(7)
  ),
  PASSWORD_RESET_EXPIRES_MINUTES: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(60)
  ),
  FRONTEND_URL: z.preprocess(emptyToUndefined, z.string().url().default('http://localhost:5173')),
  UPLOAD_DIR: z.preprocess(emptyToUndefined, z.string().min(1).default('./uploads')),
  SMTP_HOST: optionalNonEmptyString,
  SMTP_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(587)),
  SMTP_SECURE: z.preprocess(
    (value) => value === true || value === 'true',
    z.boolean().default(false)
  ),
  SMTP_USER: optionalNonEmptyString,
  SMTP_PASS: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().optional()
  ),
  SMTP_FROM: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default('SupportDesk <no-reply@supportdesk.local>')
  ),
});

/**
 * Validate and normalize environment variables using Zod.
 * Applies a safe JWT_ACCESS_SECRET fallback only when NODE_ENV === 'test'.
 * @param {Record<string, unknown>} [source=process.env]
 * @returns {z.infer<typeof envSchema>}
 */
export function parseEnv(source = process.env) {
  const normalized = { ...source };

  if (normalized.NODE_ENV === 'test') {
    if (!normalized.JWT_ACCESS_SECRET || String(normalized.JWT_ACCESS_SECRET).trim() === '') {
      normalized.JWT_ACCESS_SECRET = TEST_JWT_FALLBACK;
    }
    if (!normalized.DATABASE_URL && normalized.TEST_DATABASE_URL) {
      normalized.DATABASE_URL = normalized.TEST_DATABASE_URL;
    }
  }

  const parsed = envSchema.safeParse(normalized);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return parsed.data;
}

/**
 * Validated application environment configuration.
 */
export const env = parseEnv(process.env);

export default env;
