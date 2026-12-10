import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { ticketsController } from './tickets.controller.js';
import {
  listTicketsSchema,
  createTicketSchema,
  getTicketByIdSchema,
  updateTicketStatusSchema,
  updateTicketPrioritySchema,
  assignTicketSchema,
  claimTicketSchema,
  addTicketRelationSchema,
  removeTicketRelationSchema,
  decideApprovalSchema,
  mergeTicketSchema,
} from './tickets.schemas.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listTicketsSchema), ticketsController.list);
router.post('/', validate(createTicketSchema), ticketsController.create);
router.get('/:id', validate(getTicketByIdSchema), ticketsController.getById);
router.patch('/:id/status', validate(updateTicketStatusSchema), ticketsController.updateStatus);
router.patch('/:id/priority', validate(updateTicketPrioritySchema), ticketsController.updatePriority);
router.patch(
  '/:id/assign',
  requireRole('ADMIN'),
  validate(assignTicketSchema),
  ticketsController.assign
);
router.post(
  '/:id/claim',
  requireRole('TECHNICIAN'),
  validate(claimTicketSchema),
  ticketsController.claim
);
router.post(
  '/:id/relations',
  requireRole('TECHNICIAN', 'ADMIN'),
  validate(addTicketRelationSchema),
  ticketsController.addRelation
);
router.delete(
  '/:id/relations/:relationId',
  requireRole('TECHNICIAN', 'ADMIN'),
  validate(removeTicketRelationSchema),
  ticketsController.removeRelation
);
router.post(
  '/:id/approval',
  requireRole('ADMIN'),
  validate(decideApprovalSchema),
  ticketsController.decideApproval
);
router.post(
  '/:id/merge',
  requireRole('TECHNICIAN', 'ADMIN'),
  validate(mergeTicketSchema),
  ticketsController.merge
);

export default router;
