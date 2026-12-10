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

router.get('/', async (_req, res, next) => {
  try {
    const data = await prisma.problemRecord.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        tickets: {
          select: { id: true, protocol: true, title: true, status: true },
        },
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
      rootCause: z.string().trim().max(3000).nullable().optional(),
      workaround: z.string().trim().max(3000).nullable().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const code = `PRB-${new Date().getUTCFullYear()}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;
      const meta = getRequestMeta(req);
      const data = await prisma.$transaction(async (tx) => {
        const created = await tx.problemRecord.create({
          data: {
            code,
            title: req.body.title,
            description: req.body.description,
            rootCause: req.body.rootCause || null,
            workaround: req.body.workaround || null,
            ownerId: req.user.id,
          },
          include: {
            owner: { select: { id: true, name: true, email: true } },
            tickets: { select: { id: true, protocol: true, title: true, status: true } },
          },
        });
        await auditService.log(
          {
            actorId: req.user.id,
            action: 'PROBLEM_CREATED',
            entityType: 'ProblemRecord',
            entityId: created.id,
            metadata: { code: created.code },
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
      rootCause: z.string().trim().max(3000).nullable().optional(),
      workaround: z.string().trim().max(3000).nullable().optional(),
      status: z.enum(['OPEN', 'INVESTIGATING', 'RESOLVED']).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const data = await prisma.problemRecord.update({
        where: { id: req.params.id },
        data: req.body,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          tickets: { select: { id: true, protocol: true, title: true, status: true } },
        },
      });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/tickets',
  validate({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({ ticketId: z.string().uuid() }),
  }),
  async (req, res, next) => {
    try {
      const problem = await prisma.problemRecord.findUnique({ where: { id: req.params.id } });
      if (!problem) {
        throw new AppError('Problema não encontrado.', 404, 'PROBLEM_NOT_FOUND');
      }
      await prisma.ticket.update({
        where: { id: req.body.ticketId },
        data: { problemId: problem.id },
      });
      res.status(200).json({ linked: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
