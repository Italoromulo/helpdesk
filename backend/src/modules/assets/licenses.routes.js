import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { prisma } from '../../config/prisma.js';

const router = Router();
router.use(authenticate, requireRole('TECHNICIAN', 'ADMIN'));

router.get('/', async (_req, res, next) => {
  try {
    const data = await prisma.softwareLicense.findMany({
      orderBy: { name: 'asc' },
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
      name: z.string().trim().min(2).max(120),
      vendor: z.string().trim().max(100).nullable().optional(),
      totalSeats: z.coerce.number().int().min(1).default(1),
      usedSeats: z.coerce.number().int().min(0).default(0),
      expiresAt: z
        .string()
        .datetime()
        .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
        .nullable()
        .optional(),
      notes: z.string().trim().max(1000).nullable().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const data = await prisma.softwareLicense.create({
        data: {
          name: req.body.name,
          vendor: req.body.vendor || null,
          totalSeats: req.body.totalSeats,
          usedSeats: Math.min(req.body.usedSeats, req.body.totalSeats),
          expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
          notes: req.body.notes || null,
        },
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
      name: z.string().trim().min(2).max(120).optional(),
      vendor: z.string().trim().max(100).nullable().optional(),
      totalSeats: z.coerce.number().int().min(1).optional(),
      usedSeats: z.coerce.number().int().min(0).optional(),
      expiresAt: z
        .string()
        .datetime()
        .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
        .nullable()
        .optional(),
      notes: z.string().trim().max(1000).nullable().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const existing = await prisma.softwareLicense.findUnique({
        where: { id: req.params.id },
      });
      if (!existing) {
        return res.status(404).json({
          error: { code: 'LICENSE_NOT_FOUND', message: 'Licença não encontrada.' },
        });
      }

      const nextTotal = req.body.totalSeats ?? existing.totalSeats;
      const nextUsed = req.body.usedSeats ?? existing.usedSeats;
      if (nextUsed > nextTotal) {
        return res.status(400).json({
          error: {
            code: 'INVALID_SEAT_COUNT',
            message: 'Assentos em uso não podem exceder o total de assentos.',
          },
        });
      }

      const data = await prisma.softwareLicense.update({
        where: { id: req.params.id },
        data: {
          ...req.body,
          ...(req.body.expiresAt !== undefined
            ? { expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null }
            : {}),
        },
      });
      return res.status(200).json({ data });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:id',
  validate({ params: z.object({ id: z.string().uuid() }) }),
  async (req, res, next) => {
    try {
      await prisma.softwareLicense.delete({ where: { id: req.params.id } });
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
