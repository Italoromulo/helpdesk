import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { openApiSpec } from './docs/openapi.js';
import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import departmentsRoutes from './modules/departments/departments.routes.js';
import categoriesRoutes from './modules/categories/categories.routes.js';
import ticketsRoutes from './modules/tickets/tickets.routes.js';
import commentsRoutes from './modules/comments/comments.routes.js';
import attachmentsRoutes, {
  ticketAttachmentsRouter,
} from './modules/attachments/attachments.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import auditRoutes from './modules/audit/audit.routes.js';
import quickRepliesRoutes from './modules/quickReplies/quickReplies.routes.js';
import slaRoutes from './modules/sla/sla.routes.js';
import notificationsRoutes from './modules/notifications/notifications.routes.js';
import ratingsRoutes, { ticketRatingRouter } from './modules/ratings/ratings.routes.js';
import reportsRoutes from './modules/reports/reports.routes.js';
import kbRoutes, { ticketArticlesRouter } from './modules/kb/kb.routes.js';
import assetsRoutes from './modules/assets/assets.routes.js';
import automationsRoutes from './modules/automations/automations.routes.js';
import realtimeRoutes from './modules/realtime/realtime.routes.js';
import searchRoutes from './modules/search/search.routes.js';
import ticketTasksRoutes from './modules/tickets/ticketTasks.routes.js';
import servicesRoutes from './modules/services/services.routes.js';
import problemsRoutes from './modules/problems/problems.routes.js';
import webhooksRoutes from './modules/webhooks/webhooks.routes.js';
import inboundEmailRoutes from './modules/integrations/inboundEmail.routes.js';
import licensesRoutes from './modules/assets/licenses.routes.js';
import changesRoutes from './modules/changes/changes.routes.js';

/**
 * Create and configure the Express application instance without starting a listener.
 * @returns {import('express').Express}
 */
export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/departments', departmentsRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/tickets', ticketsRoutes);
  app.use('/api/tickets/:id/comments', commentsRoutes);
  app.use('/api/tickets/:id/attachments', ticketAttachmentsRouter);
  app.use('/api/tickets/:id/rating', ticketRatingRouter);
  app.use('/api/tickets/:id/articles', ticketArticlesRouter);
  app.use('/api/tickets/:id/tasks', ticketTasksRoutes);
  app.use('/api/attachments', attachmentsRoutes);
  app.use('/api/ratings', ratingsRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/kb', kbRoutes);
  app.use('/api/assets', assetsRoutes);
  app.use('/api/automations', automationsRoutes);
  app.use('/api/events', realtimeRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/services', servicesRoutes);
  app.use('/api/problems', problemsRoutes);
  app.use('/api/webhooks', webhooksRoutes);
  app.use('/api/integrations', inboundEmailRoutes);
  app.use('/api/licenses', licensesRoutes);
  app.use('/api/changes', changesRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/audit-logs', auditRoutes);
  app.use('/api/quick-replies', quickRepliesRoutes);
  app.use('/api/sla', slaRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.get('/api/docs.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use(errorHandler);

  return app;
}
