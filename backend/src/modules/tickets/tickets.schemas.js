import { z } from 'zod';
import { optionalBooleanQuery } from '../../utils/http.js';

const ticketStatusEnum = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'WAITING_USER',
  'RESOLVED',
  'CLOSED',
  'CANCELLED',
]);

const priorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

const idParams = z.object({
  id: z.string().uuid('Invalid ticket ID'),
});

export const listTicketsSchema = {
  query: z.object({
    search: z.string().trim().min(1).max(120).optional(),
    status: ticketStatusEnum.optional(),
    priority: priorityEnum.optional(),
    categoryId: z.string().uuid('Invalid category ID').optional(),
    technicianId: z.string().uuid('Invalid technician ID').optional(),
    unassigned: optionalBooleanQuery,
    slaStatus: z.enum(['ON_TRACK', 'AT_RISK', 'BREACHED', 'PAUSED', 'MET']).optional(),
    sortBy: z.enum(['createdAt', 'updatedAt', 'priority']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(15),
  }),
};

export const createTicketSchema = {
  body: z.object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
    description: z.string().trim().min(1, 'Description is required').max(10000),
    categoryId: z.string().uuid('Invalid category ID'),
    priority: priorityEnum.default('MEDIUM'),
    assetId: z.string().uuid('Invalid asset ID').nullable().optional(),
    customFields: z.record(z.any()).nullable().optional(),
  }),
};

export const getTicketByIdSchema = {
  params: idParams,
};

export const updateTicketStatusSchema = {
  params: idParams,
  body: z.object({
    status: ticketStatusEnum,
  }),
};

export const updateTicketPrioritySchema = {
  params: idParams,
  body: z.object({
    priority: priorityEnum,
  }),
};

export const assignTicketSchema = {
  params: idParams,
  body: z.object({
    technicianId: z.string().uuid('Invalid technician ID').nullable(),
  }),
};

export const claimTicketSchema = {
  params: idParams,
};

export const addTicketRelationSchema = {
  params: idParams,
  body: z.object({
    targetTicketId: z.string().uuid('Invalid target ticket ID'),
    type: z.enum(['RELATED', 'DUPLICATE_OF']).default('RELATED'),
  }),
};

export const removeTicketRelationSchema = {
  params: z.object({
    id: z.string().uuid('Invalid ticket ID'),
    relationId: z.string().uuid('Invalid relation ID'),
  }),
};

export const decideApprovalSchema = {
  params: idParams,
  body: z.object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    note: z.string().trim().max(1000).nullable().optional(),
  }),
};

export const mergeTicketSchema = {
  params: idParams,
  body: z.object({
    targetTicketId: z.string().uuid('Invalid target ticket ID'),
  }),
};
