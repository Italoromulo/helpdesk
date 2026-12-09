import { ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../errors/AppError.js';
import { env } from '../config/env.js';

/**
 * Global Express error-handling middleware.
 * Normalizes ZodError, AppError, Prisma constraint/record errors, malformed JSON, and unexpected errors.
 * @param {unknown} err
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function errorHandler(err, _req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof ZodError || err?.name === 'ZodError') {
    const details = (err.issues || []).map((issue) => ({
      path: Array.isArray(issue.path) ? issue.path.join('.') : '',
      message: issue.message,
      code: issue.code,
    }));

    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details,
      },
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details ?? null,
      },
    });
  }

  if (err instanceof multer.MulterError || err?.name === 'MulterError') {
    return res.status(400).json({
      error: {
        code: err.code || 'UPLOAD_ERROR',
        message: err.message || 'File upload error',
      },
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
  }

  if (err?.code === 'P2002') {
    return res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'A record with the provided unique value already exists',
      },
    });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Requested record was not found',
      },
    });
  }

  const isProduction = (process.env.NODE_ENV || env.NODE_ENV) === 'production';

  if (isProduction) {
    return res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
      },
    });
  }

  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: err?.message || 'Internal server error',
      ...(err?.stack ? { details: { stack: err.stack } } : {}),
    },
  });
}

export default errorHandler;
