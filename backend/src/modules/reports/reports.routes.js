import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { reportsController } from './reports.controller.js';
import { exportReportQuerySchema, reportQuerySchema } from './reports.schemas.js';

const router = Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/', validate({ query: reportQuerySchema }), reportsController.getReport);
router.get(
  '/export',
  validate({ query: exportReportQuerySchema }),
  reportsController.exportReport
);

export default router;
