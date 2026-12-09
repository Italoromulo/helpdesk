import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { notificationsController } from './notifications.controller.js';
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
  updatePreferencesSchema,
} from './notifications.schemas.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  validate({ query: listNotificationsQuerySchema }),
  notificationsController.list
);
router.get('/unread-count', notificationsController.unreadCount);
router.post('/read-all', notificationsController.markAllAsRead);
router.get('/preferences', notificationsController.getPreferences);
router.put(
  '/preferences',
  validate({ body: updatePreferencesSchema }),
  notificationsController.updatePreferences
);
router.patch(
  '/:id/read',
  validate({ params: notificationIdParamSchema }),
  notificationsController.markAsRead
);

export default router;
