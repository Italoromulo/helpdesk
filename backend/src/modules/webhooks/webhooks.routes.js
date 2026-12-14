import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { prisma } from '../../config/prisma.js';
import { auditService } from '../../services/audit.service.js';
import { getRequestMeta } from '../../utils/http.js';
import { webhooksService } from './webhooks.service.js';

const router = Router();
router.use(authenticate, requireRole('ADMIN'));

function isSafeWebhookUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('127.') ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

router.get('/', async (_req, res, next) => {
  try {
    const data = await prisma.webhookEndpoint.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        url: true,
        format: true,
        events: true,
        active: true,
        createdAt: true,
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
      name: z.string().trim().min(2).max(100),
      url: z
        .string()
        .url('URL inválida')
        .refine(isSafeWebhookUrl, 'URL de webhook não permitida (endereços internos/locais bloqueados)'),
      format: z.enum(['JSON', 'SLACK', 'DISCORD', 'TEAMS']).default('JSON'),
      events: z.array(z.string().trim().min(1)).min(1),
      secret: z.string().trim().max(128).nullable().optional(),
      active: z.boolean().default(true),
    }),
  }),
  async (req, res, next) => {
    try {
      const meta = getRequestMeta(req);
      const data = await prisma.$transaction(async (tx) => {
        const created = await tx.webhookEndpoint.create({
          data: {
            name: req.body.name,
            url: req.body.url,
            format: req.body.format,
            events: req.body.events,
            secret: req.body.secret || null,
            active: req.body.active,
          },
          select: {
            id: true,
            name: true,
            url: true,
            format: true,
            events: true,
            active: true,
            createdAt: true,
          },
        });
        await auditService.log(
          {
            actorId: req.user.id,
            action: 'WEBHOOK_CREATED',
            entityType: 'WebhookEndpoint',
            entityId: created.id,
            metadata: { name: created.name, events: created.events },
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
      active: z.boolean().optional(),
      events: z.array(z.string()).optional(),
      name: z.string().trim().min(2).max(100).optional(),
      format: z.enum(['JSON', 'SLACK', 'DISCORD', 'TEAMS']).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const data = await prisma.webhookEndpoint.update({
        where: { id: req.params.id },
        data: req.body,
        select: {
          id: true,
          name: true,
          url: true,
          format: true,
          events: true,
          active: true,
          createdAt: true,
        },
      });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/test',
  validate({ params: z.object({ id: z.string().uuid() }) }),
  async (req, res, next) => {
    try {
      const result = await webhooksService.testEndpoint(req.params.id);
      if (!result) {
        return res.status(404).json({
          error: { code: 'WEBHOOK_NOT_FOUND', message: 'Webhook não encontrado.' },
        });
      }
      return res.status(200).json({ data: result });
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
      await prisma.webhookEndpoint.delete({ where: { id: req.params.id } });
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/deliveries', async (_req, res, next) => {
  try {
    const data = await prisma.webhookDelivery.findMany({
      take: 30,
      orderBy: { createdAt: 'desc' },
      include: {
        webhook: { select: { id: true, name: true, url: true } },
      },
    });
    res.status(200).json({ data });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/deliveries/:id/retry',
  validate({ params: z.object({ id: z.string().uuid() }) }),
  async (req, res, next) => {
    try {
      const result = await webhooksService.retryDelivery(req.params.id);
      if (!result) {
        return res.status(404).json({
          error: { code: 'DELIVERY_NOT_FOUND', message: 'Entrega não encontrada.' },
        });
      }
      return res.status(200).json({ data: result });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
