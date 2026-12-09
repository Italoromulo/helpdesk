import jwt from 'jsonwebtoken';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { getRequestMeta } from '../../utils/http.js';
import { departmentsService } from './departments.service.js';

/**
 * Resolve whether an optional Bearer token belongs to an active ADMIN user.
 * Never rejects unauthenticated or invalid tokens since GET /api/departments is public.
 */
async function isRequestFromActiveAdmin(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return false;
  }

  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (!payload?.sub || typeof payload.sub !== 'string') {
      return false;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { role: true, active: true },
    });

    return Boolean(user && user.active && user.role === 'ADMIN');
  } catch {
    return false;
  }
}

export const departmentsController = {
  async list(req, res, next) {
    try {
      const wantsInactive = req.query.includeInactive === true;
      const includeInactive = wantsInactive && (await isRequestFromActiveAdmin(req));
      const departments = await departmentsService.list({ includeInactive });
      return res.status(200).json({ data: departments });
    } catch (err) {
      return next(err);
    }
  },

  async create(req, res, next) {
    try {
      const department = await departmentsService.create(
        req.body,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(201).json({ department });
    } catch (err) {
      return next(err);
    }
  },

  async update(req, res, next) {
    try {
      const department = await departmentsService.update(
        req.params.id,
        req.body,
        req.user.id,
        getRequestMeta(req)
      );
      return res.status(200).json({ department });
    } catch (err) {
      return next(err);
    }
  },
};

export default departmentsController;
