import { z } from 'zod';

const TRIGGER_ENUM = z.enum(['TICKET_CREATED', 'SLA_AT_RISK', 'SLA_BREACHED']);
const ACTION_ENUM = z.enum([
  'ASSIGN_TECHNICIAN',
  'SET_PRIORITY',
  'NOTIFY_ADMINS',
  'ESCALATE_PRIORITY',
]);
const PRIORITY_ENUM = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

export const ruleIdParamsSchema = z.object({
  id: z.string().uuid('ID da regra inválido'),
});

export const createAutomationRuleSchema = z.object({
  name: z.string().trim().min(3, 'Nome deve ter pelo menos 3 caracteres').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  active: z.boolean().default(true),
  trigger: TRIGGER_ENUM,
  conditionCategoryId: z.string().uuid().nullable().optional(),
  conditionPriority: PRIORITY_ENUM.nullable().optional(),
  conditionKeyword: z.string().trim().max(100).nullable().optional(),
  actionType: ACTION_ENUM,
  actionTechnicianId: z.string().uuid().nullable().optional(),
  actionPriority: PRIORITY_ENUM.nullable().optional(),
  priorityOrder: z.coerce.number().int().min(1).max(999).default(100),
});

export const updateAutomationRuleSchema = createAutomationRuleSchema.partial();

export const listExecutionsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
