import { z } from 'zod';

/**
 * Extract client IP address and User-Agent metadata from an Express request.
 * @param {import('express').Request} req
 * @returns {{ ipAddress: string | null, userAgent: string | null }}
 */
export function getRequestMeta(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null,
  };
}

/**
 * Zod schema for an optional boolean query parameter ('true' | 'false' | boolean).
 * Avoids z.coerce.boolean() treating the string "false" as truthy.
 */
export const optionalBooleanQuery = z.preprocess((value) => {
  if (value === undefined || value === '') {
    return undefined;
  }
  if (value === true || value === 'true') {
    return true;
  }
  if (value === false || value === 'false') {
    return false;
  }
  return value;
}, z.boolean().optional());

/**
 * Build standard pagination metadata for paginated list endpoints.
 * @param {number} page
 * @param {number} limit
 * @param {number} total
 * @returns {{ page: number, limit: number, total: number, totalPages: number }}
 */
export function buildPaginationMeta(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}
