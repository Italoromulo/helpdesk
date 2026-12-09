import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { commentsController } from './comments.controller.js';
import { createCommentSchema } from './comments.schemas.js';

const router = Router({ mergeParams: true });

router.use(authenticate);
router.post('/', validate(createCommentSchema), commentsController.create);

export default router;
