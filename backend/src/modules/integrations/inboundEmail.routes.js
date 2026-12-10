import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { ticketsService } from '../tickets/tickets.service.js';
import { commentsService } from '../comments/comments.service.js';

const router = Router();

router.post(
  '/inbound-email',
  authenticate,
  requireRole('ADMIN'),
  validate({
    body: z.object({
      fromEmail: z.string().trim().email(),
      subject: z.string().trim().min(1).max(200),
      body: z.string().trim().min(1).max(10000),
      categoryId: z.string().uuid().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const sender = await prisma.user.findUnique({
        where: { email: req.body.fromEmail.toLowerCase() },
        select: { id: true, name: true, email: true, role: true, active: true },
      });

      if (!sender || !sender.active) {
        throw new AppError(
          'Remetente não encontrado ou inativo no sistema.',
          404,
          'SENDER_NOT_FOUND'
        );
      }

      const protocolMatch = req.body.subject.match(/SD-\d{4}-\d{5}/i);
      if (protocolMatch) {
        const ticket = await prisma.ticket.findUnique({
          where: { protocol: protocolMatch[0].toUpperCase() },
          select: { id: true, protocol: true },
        });
        if (ticket) {
          const comment = await commentsService.create(
            ticket.id,
            { content: `[Via E-mail] ${req.body.body}`, isInternal: false },
            sender
          );
          return res.status(200).json({ mode: 'comment_added', ticketId: ticket.id, comment });
        }
      }

      let categoryId = req.body.categoryId;
      if (!categoryId) {
        const defaultCat = await prisma.category.findFirst({
          where: { active: true },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        });
        categoryId = defaultCat?.id;
      }

      if (!categoryId) {
        throw new AppError('Nenhuma categoria ativa disponível.', 400, 'INVALID_CATEGORY');
      }

      const ticket = await ticketsService.create(
        {
          title: req.body.subject,
          description: req.body.body,
          categoryId,
          priority: 'MEDIUM',
        },
        sender
      );

      return res.status(201).json({ mode: 'ticket_created', ticket });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
