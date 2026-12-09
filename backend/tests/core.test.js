import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import nodemailer from 'nodemailer';
import { z, ZodError } from 'zod';

import { env, parseEnv } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import { AppError } from '../src/errors/AppError.js';
import { errorHandler } from '../src/middlewares/errorHandler.js';
import { validate } from '../src/middlewares/validate.js';
import { auditService } from '../src/services/audit.service.js';
import { emailService } from '../src/services/email.service.js';
import { createApp } from '../src/app.js';

describe('Core Infrastructure', () => {
  const createdAuditIds = [];
  const originalNodeEnv = process.env.NODE_ENV;
  const originalSmtpHost = process.env.SMTP_HOST;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalSmtpHost === undefined) {
      delete process.env.SMTP_HOST;
    } else {
      process.env.SMTP_HOST = originalSmtpHost;
    }
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { id: { in: createdAuditIds } },
      });
    }
    await prisma.$disconnect();
  });

  describe('env config', () => {
    it('loads validated environment variables with defaults', () => {
      expect(env.PORT).toBeTypeOf('number');
      expect(env.JWT_ACCESS_EXPIRES_IN).toBe('15m');
      expect(env.REFRESH_TOKEN_EXPIRES_DAYS).toBe(7);
      expect(env.FRONTEND_URL).toBe('http://localhost:5173');
      expect(env.UPLOAD_DIR).toBe('./uploads');
      expect(env.JWT_ACCESS_SECRET).toBeTruthy();
    });

    it('uses safe JWT_ACCESS_SECRET fallback only when NODE_ENV === test', () => {
      const testEnv = parseEnv({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/supportdesk_test',
      });
      expect(testEnv.JWT_ACCESS_SECRET).toBeTruthy();
      expect(testEnv.PORT).toBe(3001);

      expect(() =>
        parseEnv({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/supportdesk_prod',
        })
      ).toThrow();
    });
  });

  describe('AppError', () => {
    it('creates an operational error with default and custom properties', () => {
      const defaultErr = new AppError('Bad request');
      expect(defaultErr).toBeInstanceOf(Error);
      expect(defaultErr).toBeInstanceOf(AppError);
      expect(defaultErr.message).toBe('Bad request');
      expect(defaultErr.statusCode).toBe(400);
      expect(defaultErr.code).toBe('APP_ERROR');
      expect(defaultErr.details).toBeNull();

      const customErr = new AppError('Forbidden action', 403, 'FORBIDDEN', { role: 'EMPLOYEE' });
      expect(customErr.statusCode).toBe(403);
      expect(customErr.code).toBe('FORBIDDEN');
      expect(customErr.details).toEqual({ role: 'EMPLOYEE' });
    });
  });

  describe('validate middleware', () => {
    it('passes valid body, query, and params and assigns parsed values', () => {
      const middleware = validate({
        params: z.object({ id: z.string().uuid() }),
        query: z.object({ page: z.coerce.number().int().positive().default(1) }),
        body: z.object({ title: z.string().trim().min(3) }),
      });

      const req = {
        params: { id: '11111111-1111-4111-8111-111111111111' },
        query: { page: '2' },
        body: { title: '  Printer offline  ' },
      };
      const next = vi.fn();

      middleware(req, {}, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
      expect(req.query.page).toBe(2);
      expect(req.body.title).toBe('Printer offline');
    });

    it('passes ZodError to next(err) when body, query, or params are invalid', () => {
      const middleware = validate({
        params: z.object({ id: z.string().uuid() }),
        body: z.object({ title: z.string().min(5) }),
      });

      const badParamsReq = {
        params: { id: 'not-a-uuid' },
        query: {},
        body: { title: 'Valid title' },
      };
      const nextParams = vi.fn();
      middleware(badParamsReq, {}, nextParams);
      expect(nextParams).toHaveBeenCalledTimes(1);
      expect(nextParams.mock.calls[0][0]).toBeInstanceOf(ZodError);

      const badBodyReq = {
        params: { id: '11111111-1111-4111-8111-111111111111' },
        query: {},
        body: { title: 'Hi' },
      };
      const nextBody = vi.fn();
      middleware(badBodyReq, {}, nextBody);
      expect(nextBody).toHaveBeenCalledTimes(1);
      expect(nextBody.mock.calls[0][0]).toBeInstanceOf(ZodError);
    });
  });

  describe('errorHandler middleware', () => {
    function buildAppWithRoute(handler) {
      const app = express();
      app.use(express.json());
      app.get('/test', handler);
      app.post('/test', validate({ body: z.object({ email: z.string().email() }) }), (req, res) => {
        res.json({ ok: true, email: req.body.email });
      });
      app.use(errorHandler);
      return app;
    }

    it('formats ZodError as 400 VALIDATION_ERROR with details', async () => {
      const app = buildAppWithRoute((_req, res) => res.json({ ok: true }));

      const res = await request(app).post('/test').send({ email: 'invalid-email' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toBeTruthy();
      expect(Array.isArray(res.body.error.details)).toBe(true);
      expect(res.body.error.details.length).toBeGreaterThan(0);
    });

    it('formats AppError using its statusCode, code, message, and details', async () => {
      const app = buildAppWithRoute((_req, _res, next) => {
        next(new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND', { ticketId: 'abc' }));
      });

      const res = await request(app).get('/test');

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: {
          code: 'TICKET_NOT_FOUND',
          message: 'Ticket not found',
          details: { ticketId: 'abc' },
        },
      });
    });

    it('formats Prisma P2002 as 409 CONFLICT and P2025 as 404 NOT_FOUND', async () => {
      const conflictApp = buildAppWithRoute((_req, _res, next) => {
        const err = new Error('Unique constraint failed');
        err.name = 'PrismaClientKnownRequestError';
        err.code = 'P2002';
        err.meta = { target: ['email'] };
        next(err);
      });

      const conflictRes = await request(conflictApp).get('/test');
      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body.error.code).toBe('CONFLICT');
      expect(conflictRes.body.error.message).toBeTruthy();

      const notFoundApp = buildAppWithRoute((_req, _res, next) => {
        const err = new Error('Record to update not found.');
        err.name = 'PrismaClientKnownRequestError';
        err.code = 'P2025';
        next(err);
      });

      const notFoundRes = await request(notFoundApp).get('/test');
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.error.code).toBe('NOT_FOUND');
      expect(notFoundRes.body.error.message).toBeTruthy();
    });

    it('formats unknown errors as 500 without leaking stack traces in production', async () => {
      process.env.NODE_ENV = 'production';
      const app = buildAppWithRoute((_req, _res, next) => {
        next(new Error('Sensitive DB connection string failure'));
      });

      const res = await request(app).get('/test');

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
      expect(res.body.error.stack).toBeUndefined();
      expect(res.body.stack).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('Sensitive DB connection string failure');
      expect(JSON.stringify(res.body)).not.toContain('core.test.js');
    });

    it('wires errorHandler into createApp()', async () => {
      const app = createApp();
      const res = await request(app)
        .post('/api/health')
        .set('Content-Type', 'application/json')
        .send('{"broken":');

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
      expect(res.body.error.code).toBe('INVALID_JSON');
    });
  });

  describe('emailService', () => {
    beforeEach(() => {
      delete process.env.SMTP_HOST;
    });

    it('returns dev-log preview payload when SMTP_HOST is not configured', async () => {
      const resetUrl = 'http://localhost:5173/reset-password?token=abc123';
      const result = await emailService.sendPasswordReset({
        to: 'user@example.com',
        name: 'Maria Silva',
        resetUrl,
      });

      expect(result).toEqual({
        delivered: true,
        mode: 'dev-log',
        previewUrl: resetUrl,
      });
    });

    it('uses nodemailer transport when SMTP_HOST is configured', async () => {
      process.env.SMTP_HOST = 'smtp.example.com';
      const sendMail = vi.fn().mockResolvedValue({ messageId: '<msg-123@example.com>' });
      const createTransportSpy = vi
        .spyOn(nodemailer, 'createTransport')
        .mockReturnValue({ sendMail });

      const resetUrl = 'http://localhost:5173/reset-password?token=xyz789';
      const result = await emailService.sendPasswordReset({
        to: 'tech@example.com',
        name: 'Carlos',
        resetUrl,
      });

      expect(createTransportSpy).toHaveBeenCalledTimes(1);
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(sendMail.mock.calls[0][0]).toMatchObject({
        to: 'tech@example.com',
      });
      expect(sendMail.mock.calls[0][0].text).toContain(resetUrl);
      expect(result).toEqual({
        delivered: true,
        mode: 'smtp',
        messageId: '<msg-123@example.com>',
      });
    });
  });

  describe('auditService', () => {
    it('persists an AuditLog record in supportdesk_test and supports transactions', async () => {
      const record = await auditService.log({
        actorId: null,
        action: 'CORE_TEST_ACTION',
        entityType: 'System',
        entityId: 'test-entity-1',
        ipAddress: '127.0.0.1',
        userAgent: 'vitest',
        details: { test: true },
      });

      createdAuditIds.push(record.id);

      expect(record.id).toBeTruthy();
      expect(record.action).toBe('CORE_TEST_ACTION');
      expect(record.entityType).toBe('System');
      expect(record.entityId).toBe('test-entity-1');
      expect(record.details).toEqual({ test: true });

      const found = await prisma.auditLog.findUnique({ where: { id: record.id } });
      expect(found).not.toBeNull();
      expect(found.action).toBe('CORE_TEST_ACTION');

      const txRecord = await prisma.$transaction(async (tx) =>
        auditService.log(
          {
            action: 'CORE_TEST_TX_ACTION',
            entityType: 'System',
            entityId: 'test-entity-2',
          },
          tx
        )
      );

      createdAuditIds.push(txRecord.id);
      const foundTx = await prisma.auditLog.findUnique({ where: { id: txRecord.id } });
      expect(foundTx).not.toBeNull();
      expect(foundTx.action).toBe('CORE_TEST_TX_ACTION');
    });
  });
});
