import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { kbController } from './kb.controller.js';
import {
  articleIdParamsSchema,
  createArticleSchema,
  linkArticleBodySchema,
  listArticlesQuerySchema,
  setArticleStatusSchema,
  ticketArticleParamsSchema,
  ticketIdParamsSchema,
  updateArticleSchema,
} from './kb.schemas.js';

const router = Router();
router.use(authenticate);

router.get('/articles', validate({ query: listArticlesQuerySchema }), kbController.list);
router.get('/articles/:id', validate({ params: articleIdParamsSchema }), kbController.getById);

router.post(
  '/articles',
  requireRole('ADMIN', 'TECHNICIAN'),
  validate({ body: createArticleSchema }),
  kbController.create
);
router.patch(
  '/articles/:id',
  requireRole('ADMIN', 'TECHNICIAN'),
  validate({ params: articleIdParamsSchema, body: updateArticleSchema }),
  kbController.update
);
router.patch(
  '/articles/:id/status',
  requireRole('ADMIN', 'TECHNICIAN'),
  validate({ params: articleIdParamsSchema, body: setArticleStatusSchema }),
  kbController.setStatus
);

export const ticketArticlesRouter = Router({ mergeParams: true });
ticketArticlesRouter.use(authenticate, requireRole('ADMIN', 'TECHNICIAN'));

ticketArticlesRouter.post(
  '/',
  validate({ params: ticketIdParamsSchema, body: linkArticleBodySchema }),
  kbController.linkToTicket
);
ticketArticlesRouter.delete(
  '/:articleId',
  validate({ params: ticketArticleParamsSchema }),
  kbController.unlinkFromTicket
);

export default router;
