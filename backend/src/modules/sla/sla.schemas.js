import { z } from 'zod';

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const priorityParamSchema = z.object({
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
});

export const updatePolicySchema = z.object({
  firstResponseMinutes: z
    .number()
    .int()
    .min(1, 'Tempo de primeira resposta deve ser pelo menos 1 minuto.')
    .max(43200),
  resolutionMinutes: z
    .number()
    .int()
    .min(1, 'Tempo de resolução deve ser pelo menos 1 minuto.')
    .max(129600),
  warningThresholdPct: z.number().int().min(10).max(99).optional().default(80),
  useBusinessHours: z.boolean().optional().default(true),
});

export const updateCalendarSchema = z
  .object({
    timezone: z.string().trim().min(1).max(80),
    workDays: z.array(z.number().int().min(0).max(6)).min(1, 'Selecione ao menos um dia útil.'),
    startTime: z.string().regex(HHMM_REGEX, 'Horário inicial inválido (HH:MM).'),
    endTime: z.string().regex(HHMM_REGEX, 'Horário final inválido (HH:MM).'),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: 'Horário final deve ser maior que o horário inicial.',
    path: ['endTime'],
  });

export const createHolidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD.'),
  name: z.string().trim().min(2, 'Nome do feriado obrigatório.').max(120),
});

export const holidayIdParamSchema = z.object({
  id: z.string().uuid('ID de feriado inválido.'),
});
