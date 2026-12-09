import { z } from 'zod';
import { optionalBooleanQuery } from '../../utils/http.js';

export const listNotificationsQuerySchema = z.object({
  unreadOnly: optionalBooleanQuery,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const notificationIdParamSchema = z.object({
  id: z.string().uuid('ID de notificação inválido.'),
});

export const updatePreferencesSchema = z
  .object({
    inAppEnabled: z.boolean().optional(),
    emailEnabled: z.boolean().optional(),
    notifyOnComments: z.boolean().optional(),
    notifyOnStatusChanges: z.boolean().optional(),
    notifyOnAssignments: z.boolean().optional(),
    notifyOnSlaAlerts: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos uma preferência para atualizar.',
  });
