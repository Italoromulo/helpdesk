import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { categoriesController } from './categories.controller.js';
import {
  listCategoriesSchema,
  createCategorySchema,
  updateCategorySchema,
} from './categories.schemas.js';

const router = Router();

router.get('/', authenticate, validate(listCategoriesSchema), categoriesController.list);
router.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate(createCategorySchema),
  categoriesController.create
);
router.patch(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate(updateCategorySchema),
  categoriesController.update
);

export default router;
