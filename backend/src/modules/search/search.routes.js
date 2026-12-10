import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { prisma } from '../../config/prisma.js';

const router = Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2) {
      return res.status(200).json({ tickets: [], articles: [], assets: [] });
    }

    const user = req.user;
    const isEmployee = user.role === 'EMPLOYEE';

    const ticketWhere = {
      ...(isEmployee ? { requesterId: user.id } : {}),
      OR: [
        { protocol: { contains: q, mode: 'insensitive' } },
        { title: { contains: q, mode: 'insensitive' } },
      ],
    };

    const kbWhere = {
      ...(isEmployee ? { status: 'PUBLISHED', visibility: 'PUBLIC' } : {}),
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
      ],
    };

    const assetWhere = {
      ...(isEmployee ? { assignedToId: user.id } : {}),
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { assetTag: { contains: q, mode: 'insensitive' } },
        { model: { contains: q, mode: 'insensitive' } },
      ],
    };

    const [tickets, articles, assets] = await Promise.all([
      prisma.ticket.findMany({
        where: ticketWhere,
        take: 5,
        orderBy: { updatedAt: 'desc' },
        select: { id: true, protocol: true, title: true, status: true },
      }),
      prisma.knowledgeArticle.findMany({
        where: kbWhere,
        take: 5,
        orderBy: { updatedAt: 'desc' },
        select: { id: true, title: true, visibility: true },
      }),
      prisma.asset.findMany({
        where: assetWhere,
        take: 5,
        orderBy: { updatedAt: 'desc' },
        select: { id: true, assetTag: true, name: true, type: true },
      }),
    ]);

    return res.status(200).json({ tickets, articles, assets });
  } catch (err) {
    return next(err);
  }
});

export default router;
