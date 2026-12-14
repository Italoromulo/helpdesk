import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { usersController } from './users.controller.js';
import {
  listUsersSchema,
  getUserByIdSchema,
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
  updateAvailabilitySchema,
  importUsersCsvSchema,
} from './users.schemas.js';

const router = Router();

router.use(authenticate);

router.patch(
  '/me/availability',
  requireRole('TECHNICIAN', 'ADMIN'),
  validate(updateAvailabilitySchema),
  usersController.updateMyAvailability
);

router.use(requireRole('ADMIN'));

router.get('/', validate(listUsersSchema), usersController.list);
router.get('/technicians', usersController.listTechnicians);
router.post('/', validate(createUserSchema), usersController.create);
router.post('/import', validate(importUsersCsvSchema), usersController.importCsv);
router.get('/:id', validate(getUserByIdSchema), usersController.getById);
router.get('/:id/gdpr-export', validate(getUserByIdSchema), usersController.exportGdpr);
router.post('/:id/anonymize', validate(getUserByIdSchema), usersController.anonymize);
router.patch('/:id', validate(updateUserSchema), usersController.update);
router.patch('/:id/status', validate(updateUserStatusSchema), usersController.setStatus);

export default router;
