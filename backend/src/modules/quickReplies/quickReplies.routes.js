import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { quickRepliesController } from './quickReplies.controller.js';
import {
  createQuickReplySchema,
  listQuickRepliesQuerySchema,
  quickReplyIdParamsSchema,
  setQuickReplyStatusSchema,
  updateQuickReplySchema,
} from './quickReplies.schemas.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requireRole('TECHNICIAN', 'ADMIN'),
  validate({ query: listQuickRepliesQuerySchema }),
  quickRepliesController.list
);

router.post(
  '/',
  requireRole('ADMIN'),
  validate({ body: createQuickReplySchema }),
  quickRepliesController.create
);

router.patch(
  '/:id',
  requireRole('ADMIN'),
  validate({ params: quickReplyIdParamsSchema, body: updateQuickReplySchema }),
  quickRepliesController.update
);

router.patch(
  '/:id/status',
  requireRole('ADMIN'),
  validate({ params: quickReplyIdParamsSchema, body: setQuickReplyStatusSchema }),
  quickRepliesController.setStatus
);

export default router;
