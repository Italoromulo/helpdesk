import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { auditController } from './audit.controller.js';
import { listAuditLogsSchema } from './audit.schemas.js';

const router = Router();

router.use(authenticate, requireRole('ADMIN'));
router.get('/', validate(listAuditLogsSchema), auditController.list);

export default router;
