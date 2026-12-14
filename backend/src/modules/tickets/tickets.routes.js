import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { ticketsController } from './tickets.controller.js';
import { ticketsService } from './tickets.service.js';
import { getRequestMeta } from '../../utils/http.js';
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
router.post(
  '/lifecycle-batch',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      type: z.enum(['ONBOARDING', 'OFFBOARDING']),
      employeeName: z.string().trim().min(2).max(120),
      employeeEmail: z.string().trim().email(),
      departmentName: z.string().trim().max(100).optional(),
      effectiveDate: z.string().trim().max(30).optional(),
      items: z.array(z.enum(['EMAIL', 'ACCESS', 'HARDWARE'])).min(1).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const data = await ticketsService.createLifecycleBatch(
        req.body,
        req.user,
        getRequestMeta(req)
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  }
);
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
