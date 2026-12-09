import { z } from 'zod';

const ticketStatusEnum = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'WAITING_USER',
  'RESOLVED',
  'CLOSED',
  'CANCELLED',
]);

const priorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const slaStatusEnum = z.enum(['ON_TRACK', 'AT_RISK', 'BREACHED', 'PAUSED', 'MET']);

export const reportQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  technicianId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  priority: priorityEnum.optional(),
  status: ticketStatusEnum.optional(),
  slaStatus: slaStatusEnum.optional(),
});

export const exportReportQuerySchema = reportQuerySchema.extend({
  format: z.enum(['csv', 'xlsx']).default('csv'),
});
