import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { ratingsController } from './ratings.controller.js';
import {
  createRatingBodySchema,
  listRatingsQuerySchema,
  ticketRatingParamsSchema,
} from './ratings.schemas.js';

export const ticketRatingRouter = Router({ mergeParams: true });
ticketRatingRouter.use(authenticate);
ticketRatingRouter.post(
  '/',
  validate({ params: ticketRatingParamsSchema, body: createRatingBodySchema }),
  ratingsController.create
);

const ratingsRouter = Router();
ratingsRouter.use(authenticate, requireRole('ADMIN'));
ratingsRouter.get(
  '/',
  validate({ query: listRatingsQuerySchema }),
  ratingsController.list
);

export default ratingsRouter;
