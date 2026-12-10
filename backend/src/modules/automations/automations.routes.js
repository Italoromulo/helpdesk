import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { automationsController } from './automations.controller.js';
import {
  createAutomationRuleSchema,
  listExecutionsQuerySchema,
  ruleIdParamsSchema,
  updateAutomationRuleSchema,
} from './automations.schemas.js';

const router = Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/', automationsController.listRules);
router.post(
  '/',
  validate({ body: createAutomationRuleSchema }),
  automationsController.createRule
);
router.patch(
  '/:id',
  validate({ params: ruleIdParamsSchema, body: updateAutomationRuleSchema }),
  automationsController.updateRule
);
router.delete(
  '/:id',
  validate({ params: ruleIdParamsSchema }),
  automationsController.deleteRule
);
router.get(
  '/executions',
  validate({ query: listExecutionsQuerySchema }),
  automationsController.listExecutions
);
router.post('/run-sla-check', automationsController.runSlaCheck);

export default router;
