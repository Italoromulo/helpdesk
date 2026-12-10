import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { getRequestMeta } from '../../utils/http.js';

const STATUS_ENUM = z.enum(['OPERATIONAL', 'DEGRADED', 'OUTAGE', 'MAINTENANCE']);

const router = Router();
router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const data = await prisma.serviceComponent.findMany({
      orderBy: { name: 'asc' },
      include: {
        updatedBy: { select: { id: true, name: true } },
      },
    });
    res.status(200).json({ data });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireRole('TECHNICIAN', 'ADMIN'),
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(100),
      description: z.string().trim().max(300).nullable().optional(),
      status: STATUS_ENUM.default('OPERATIONAL'),
    }),
  }),
  async (req, res, next) => {
    try {
      const existing = await prisma.serviceComponent.findUnique({
        where: { name: req.body.name },
      });
      if (existing) {
        throw new AppError('Já existe um serviço com este nome.', 409, 'SERVICE_EXISTS');
      }
      const meta = getRequestMeta(req);
      const data = await prisma.$transaction(async (tx) => {
        const created = await tx.serviceComponent.create({
          data: {
            name: req.body.name,
            description: req.body.description || null,
            status: req.body.status,
            updatedById: req.user.id,
          },
          include: { updatedBy: { select: { id: true, name: true } } },
        });
        await auditService.log(
          {
            actorId: req.user.id,
            action: 'SERVICE_STATUS_UPDATED',
            entityType: 'ServiceComponent',
            entityId: created.id,
            metadata: { name: created.name, status: created.status },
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
  requireRole('TECHNICIAN', 'ADMIN'),
  validate({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(300).nullable().optional(),
      status: STATUS_ENUM.optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const meta = getRequestMeta(req);
      const data = await prisma.$transaction(async (tx) => {
        const updated = await tx.serviceComponent.update({
          where: { id: req.params.id },
          data: {
            ...(req.body.name !== undefined ? { name: req.body.name } : {}),
            ...(req.body.description !== undefined
              ? { description: req.body.description }
              : {}),
            ...(req.body.status !== undefined ? { status: req.body.status } : {}),
            updatedById: req.user.id,
          },
          include: { updatedBy: { select: { id: true, name: true } } },
        });
        await auditService.log(
          {
            actorId: req.user.id,
            action: 'SERVICE_STATUS_UPDATED',
            entityType: 'ServiceComponent',
            entityId: updated.id,
            metadata: { name: updated.name, status: updated.status },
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

router.delete(
  '/:id',
  requireRole('ADMIN'),
  validate({ params: z.object({ id: z.string().uuid() }) }),
  async (req, res, next) => {
    try {
      await prisma.serviceComponent.delete({ where: { id: req.params.id } });
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
