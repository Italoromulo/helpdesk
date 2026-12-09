import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { auditService } from '../services/audit.service.js';
import { optionalBooleanQuery } from './http.js';

/**
 * Build Zod validation schemas for a named admin-managed entity (e.g. Department, Category).
 * @param {string} label - Lowercase entity label for error messages
 */
export function createNamedEntitySchemas(label) {
  return {
    listSchema: {
      query: z.object({
        includeInactive: optionalBooleanQuery,
      }),
    },
    createSchema: {
      body: z.object({
        name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
        description: z.string().trim().max(500).nullable().optional(),
        active: z.boolean().optional(),
      }),
    },
    updateSchema: {
      params: z.object({
        id: z.string().uuid(`Invalid ${label} ID`),
      }),
      body: z
        .object({
          name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
          description: z.string().trim().max(500).nullable().optional(),
          active: z.boolean().optional(),
        })
        .refine((data) => Object.keys(data).length > 0, {
          message: 'At least one field must be provided',
        }),
    },
  };
}

/**
 * Build a service for a named entity with active/inactive listing, case-insensitive uniqueness,
 * and transactional audit logging.
 * @param {{ model: 'department' | 'category', entityType: string, label: string, codePrefix: string }} config
 */
export function createNamedEntityService({ model, entityType, label, codePrefix }) {
  return {
    /**
     * List records, returning only active ones unless includeInactive is true.
     * @param {{ includeInactive?: boolean }} [options={}]
     */
    async list({ includeInactive = false } = {}) {
      return prisma[model].findMany({
        where: includeInactive ? undefined : { active: true },
        orderBy: { name: 'asc' },
      });
    },

    /**
     * Create a new record and write a *_CREATED audit log entry.
     */
    async create({ name, description, active }, actorId, meta = {}) {
      const existing = await prisma[model].findFirst({
        where: { name: { equals: name, mode: 'insensitive' } },
        select: { id: true },
      });

      if (existing) {
        throw new AppError(`${label} name already exists`, 409, `${codePrefix}_EXISTS`);
      }

      return prisma.$transaction(async (tx) => {
        const created = await tx[model].create({
          data: {
            name,
            description: description ?? null,
            active: active ?? true,
          },
        });

        await auditService.log(
          {
            actorId,
            action: `${codePrefix}_CREATED`,
            entityType,
            entityId: created.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            details: { name: created.name, active: created.active },
          },
          tx
        );

        return created;
      });
    },

    /**
     * Update an existing record and write a *_UPDATED audit log entry.
     */
    async update(id, data, actorId, meta = {}) {
      const existing = await prisma[model].findUnique({
        where: { id },
        select: { id: true },
      });

      if (!existing) {
        throw new AppError(`${label} not found`, 404, `${codePrefix}_NOT_FOUND`);
      }

      if (data.name !== undefined) {
        const duplicate = await prisma[model].findFirst({
          where: {
            id: { not: id },
            name: { equals: data.name, mode: 'insensitive' },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new AppError(`${label} name already exists`, 409, `${codePrefix}_EXISTS`);
        }
      }

      const updateData = {};
      if (data.name !== undefined) updateData.name = data.name;
      if (data.description !== undefined) updateData.description = data.description;
      if (data.active !== undefined) updateData.active = data.active;

      return prisma.$transaction(async (tx) => {
        const updated = await tx[model].update({
          where: { id },
          data: updateData,
        });

        await auditService.log(
          {
            actorId,
            action: `${codePrefix}_UPDATED`,
            entityType,
            entityId: updated.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            details: { updatedFields: Object.keys(updateData) },
          },
          tx
        );

        return updated;
      });
    },
  };
}
