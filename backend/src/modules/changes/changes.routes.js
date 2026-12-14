import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { getRequestMeta } from '../../utils/http.js';

const router = Router();
router.use(authenticate, requireRole('TECHNICIAN', 'ADMIN'));

const RISK_ENUM = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const STATUS_ENUM = z.enum([
  'DRAFT',
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'ROLLED_BACK',
  'CANCELLED',
]);

router.get('/', async (_req, res, next) => {
  try {
    const data = await prisma.changeRequest.findMany({
      orderBy: { scheduledStart: 'asc' },
      include: {
        owner: { select: { id: true, name: true, email: true } },
      },
    });
    res.status(200).json({ data });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  validate({
    body: z.object({
      title: z.string().trim().min(3).max(160),
      description: z.string().trim().min(5).max(5000),
      riskLevel: RISK_ENUM.default('MEDIUM'),
      status: STATUS_ENUM.default('SCHEDULED'),
      rollbackPlan: z.string().trim().max(3000).nullable().optional(),
      scheduledStart: z.string().datetime(),
      scheduledEnd: z.string().datetime(),
    }),
  }),
  async (req, res, next) => {
    try {
      const start = new Date(req.body.scheduledStart);
      const end = new Date(req.body.scheduledEnd);
      if (end <= start) {
        throw new AppError(
          'A data de término deve ser posterior à data de início.',
          400,
          'INVALID_CHANGE_WINDOW'
        );
      }

      const code = `CHG-${new Date().getUTCFullYear()}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;
      const meta = getRequestMeta(req);

      const data = await prisma.$transaction(async (tx) => {
        const created = await tx.changeRequest.create({
          data: {
            code,
            title: req.body.title,
            description: req.body.description,
            riskLevel: req.body.riskLevel,
            status: req.body.status,
            rollbackPlan: req.body.rollbackPlan || null,
            scheduledStart: start,
            scheduledEnd: end,
            ownerId: req.user.id,
          },
          include: {
            owner: { select: { id: true, name: true, email: true } },
          },
        });
        await auditService.log(
          {
            actorId: req.user.id,
            action: 'CHANGE_CREATED',
            entityType: 'ChangeRequest',
            entityId: created.id,
            metadata: { code: created.code, riskLevel: created.riskLevel },
            ...meta,
          },
          tx
        );
        return created;
      });
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  validate({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({
      title: z.string().trim().min(3).max(160).optional(),
      description: z.string().trim().min(5).max(5000).optional(),
      riskLevel: RISK_ENUM.optional(),
      status: STATUS_ENUM.optional(),
      rollbackPlan: z.string().trim().max(3000).nullable().optional(),
      scheduledStart: z.string().datetime().optional(),
      scheduledEnd: z.string().datetime().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const existing = await prisma.changeRequest.findUnique({
        where: { id: req.params.id },
      });
      if (!existing) {
        throw new AppError('Solicitação de mudança não encontrada.', 404, 'CHANGE_NOT_FOUND');
      }

      const start = req.body.scheduledStart
        ? new Date(req.body.scheduledStart)
        : existing.scheduledStart;
      const end = req.body.scheduledEnd
        ? new Date(req.body.scheduledEnd)
        : existing.scheduledEnd;

      if (end <= start) {
        throw new AppError(
          'A data de término deve ser posterior à data de início.',
          400,
          'INVALID_CHANGE_WINDOW'
        );
      }

      const meta = getRequestMeta(req);
      const data = await prisma.$transaction(async (tx) => {
        const updated = await tx.changeRequest.update({
          where: { id: req.params.id },
          data: {
            ...req.body,
            ...(req.body.scheduledStart ? { scheduledStart: start } : {}),
            ...(req.body.scheduledEnd ? { scheduledEnd: end } : {}),
          },
          include: {
            owner: { select: { id: true, name: true, email: true } },
          },
        });
        await auditService.log(
          {
            actorId: req.user.id,
            action: 'CHANGE_UPDATED',
            entityType: 'ChangeRequest',
            entityId: updated.id,
            metadata: { code: updated.code, status: updated.status },
            ...meta,
          },
          tx
        );
        return updated;
      });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
