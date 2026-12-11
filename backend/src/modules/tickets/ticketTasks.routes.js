import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';

const router = Router({ mergeParams: true });
router.use(authenticate, requireRole('TECHNICIAN', 'ADMIN'));

router.post(
  '/',
  validate({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({
      title: z.string().trim().min(2).max(200),
    }),
  }),
  async (req, res, next) => {
    try {
      const ticket = await prisma.ticket.findUnique({
        where: { id: req.params.id },
        select: { id: true, status: true },
      });
      if (!ticket) {
        throw new AppError('Chamado não encontrado.', 404, 'TICKET_NOT_FOUND');
      }
      if (ticket.status === 'CLOSED' || ticket.status === 'CANCELLED') {
        throw new AppError(
          'Não é possível alterar tarefas de um chamado fechado ou cancelado.',
          400,
          'TICKET_INTERACTION_BLOCKED'
        );
      }
      const count = await prisma.ticketTask.count({ where: { ticketId: ticket.id } });
      const data = await prisma.ticketTask.create({
        data: {
          ticketId: ticket.id,
          title: req.body.title,
          position: count,
        },
      });
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:taskId',
  validate({
    params: z.object({ id: z.string().uuid(), taskId: z.string().uuid() }),
    body: z.object({
      done: z.boolean().optional(),
      title: z.string().trim().min(2).max(200).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const existing = await prisma.ticketTask.findUnique({
        where: { id: req.params.taskId },
        include: { ticket: { select: { status: true } } },
      });
      if (!existing || existing.ticketId !== req.params.id) {
        throw new AppError('Subtarefa não encontrada.', 404, 'TASK_NOT_FOUND');
      }
      if (existing.ticket.status === 'CLOSED' || existing.ticket.status === 'CANCELLED') {
        throw new AppError(
          'Não é possível alterar tarefas de um chamado fechado ou cancelado.',
          400,
          'TICKET_INTERACTION_BLOCKED'
        );
      }
      const data = await prisma.ticketTask.update({
        where: { id: req.params.taskId },
        data: {
          ...(req.body.title !== undefined ? { title: req.body.title } : {}),
          ...(req.body.done !== undefined
            ? {
                done: req.body.done,
                completedById: req.body.done ? req.user.id : null,
                completedAt: req.body.done ? new Date() : null,
              }
            : {}),
        },
        include: { completedBy: { select: { id: true, name: true } } },
      });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:taskId',
  validate({
    params: z.object({ id: z.string().uuid(), taskId: z.string().uuid() }),
  }),
  async (req, res, next) => {
    try {
      const existing = await prisma.ticketTask.findUnique({
        where: { id: req.params.taskId },
        include: { ticket: { select: { status: true } } },
      });
      if (!existing || existing.ticketId !== req.params.id) {
        throw new AppError('Subtarefa não encontrada.', 404, 'TASK_NOT_FOUND');
      }
      if (existing.ticket.status === 'CLOSED' || existing.ticket.status === 'CANCELLED') {
        throw new AppError(
          'Não é possível remover tarefas de um chamado fechado ou cancelado.',
          400,
          'TICKET_INTERACTION_BLOCKED'
        );
      }
      await prisma.ticketTask.delete({ where: { id: req.params.taskId } });
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
