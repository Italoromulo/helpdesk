import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { departmentsController } from './departments.controller.js';
import {
  listDepartmentsSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
} from './departments.schemas.js';

const router = Router();

router.get('/', validate(listDepartmentsSchema), departmentsController.list);
router.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate(createDepartmentSchema),
  departmentsController.create
);
router.patch(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate(updateDepartmentSchema),
  departmentsController.update
);

export default router;
