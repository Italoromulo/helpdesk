import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { slaController } from './sla.controller.js';
import {
  createHolidaySchema,
  holidayIdParamSchema,
  priorityParamSchema,
  updateCalendarSchema,
  updatePolicySchema,
} from './sla.schemas.js';

const router = Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/policies', slaController.getConfig);
router.put(
  '/policies/:priority',
  validate({ params: priorityParamSchema, body: updatePolicySchema }),
  slaController.updatePolicy
);
router.put(
  '/calendar',
  validate({ body: updateCalendarSchema }),
  slaController.updateCalendar
);
router.post(
  '/holidays',
  validate({ body: createHolidaySchema }),
  slaController.createHoliday
);
router.delete(
  '/holidays/:id',
  validate({ params: holidayIdParamSchema }),
  slaController.deleteHoliday
);

export default router;
