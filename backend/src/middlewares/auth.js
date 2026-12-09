import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';

/**
 * Authenticate requests using an Authorization Bearer JWT access token.
 * Attaches `req.user = { id, email, role, name, departmentId }`.
 * @type {import('express').RequestHandler}
 */
export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    } catch {
      throw new AppError('Invalid or expired access token', 401, 'INVALID_ACCESS_TOKEN');
    }

    const userId = payload?.sub;
    if (!userId || typeof userId !== 'string') {
      throw new AppError('Invalid access token payload', 401, 'INVALID_ACCESS_TOKEN');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        name: true,
        departmentId: true,
        active: true,
      },
    });

    if (!user) {
      throw new AppError('User not found', 401, 'UNAUTHORIZED');
    }

    if (!user.active) {
      throw new AppError('User account is inactive', 403, 'ACCOUNT_INACTIVE');
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      departmentId: user.departmentId,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Enforce that the authenticated user has one of the allowed roles.
 * @param {...('EMPLOYEE' | 'TECHNICIAN' | 'ADMIN')} roles
 * @returns {import('express').RequestHandler}
 */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    if (!roles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions', 403, 'FORBIDDEN'));
    }

    return next();
  };
}
