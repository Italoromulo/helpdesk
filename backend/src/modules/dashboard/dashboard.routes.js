import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { dashboardController } from './dashboard.controller.js';

const router = Router();

router.use(authenticate, requireRole('ADMIN'));
router.get('/summary', dashboardController.getSummary);

export default router;
