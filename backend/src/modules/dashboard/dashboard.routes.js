import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { dashboardController } from './dashboard.controller.js';

const router = Router();

router.use(authenticate);
router.get('/wallboard', requireRole('TECHNICIAN', 'ADMIN'), dashboardController.getWallboard);
router.get('/summary', requireRole('ADMIN'), dashboardController.getSummary);

export default router;
