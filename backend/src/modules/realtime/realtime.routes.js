import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { realtimeHub } from './realtimeHub.js';

const router = Router();

router.get('/stream', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const token = bearerToken || (typeof req.query.token === 'string' ? req.query.token : null);

  if (!token) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Token required' } });
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid token' } });
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, active: true },
  });
  if (!user || !user.active) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'User inactive' } });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  realtimeHub.addClient(user.id, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ userId: user.id })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    realtimeHub.removeClient(user.id, res);
  });
});

export default router;
