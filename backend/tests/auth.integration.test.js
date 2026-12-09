import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import express from 'express';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';
import { emailService } from '../src/services/email.service.js';
import { authenticate, requireRole } from '../src/middlewares/auth.js';
import { errorHandler } from '../src/middlewares/errorHandler.js';

describe('Auth integration tests (/api/auth)', () => {
  const app = createApp();
  const createdUserIds = [];
  const runId = Date.now();

  const makeEmail = (prefix) => `${prefix}-${runId}-${Math.random().toString(36).slice(2, 7)}@test.local`;

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { actorId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('POST /api/auth/register creates EMPLOYEE (ignoring role in body), returns 201, and logs AUTH_REGISTER', async () => {
    const email = makeEmail('register');
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Alice Employee',
        email,
        password: 'Password123!',
        role: 'ADMIN',
      });

    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe(email.toLowerCase());
    expect(res.body.user.role).toBe('EMPLOYEE');
    expect(res.body.user.passwordHash).toBeUndefined();

    createdUserIds.push(res.body.user.id);

    const audit = await prisma.auditLog.findFirst({
      where: { actorId: res.body.user.id, action: 'AUTH_REGISTER' },
    });
    expect(audit).not.toBeNull();
    expect(audit.entityType).toBe('User');
    expect(audit.entityId).toBe(res.body.user.id);
  });

  it('POST /api/auth/login returns accessToken + HttpOnly refreshToken cookie; rejects wrong password (401 + AUTH_LOGIN_FAILED) and inactive user (403)', async () => {
    const email = makeEmail('login');
    const password = 'SecretPassword1!';
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: 'Login User',
        email,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });
    createdUserIds.push(user.id);

    // 1. Valid login
    const okRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    expect(okRes.status).toBe(200);
    expect(typeof okRes.body.accessToken).toBe('string');
    expect(okRes.body.user.id).toBe(user.id);
    expect(okRes.body.user.passwordHash).toBeUndefined();

    const cookies = okRes.headers['set-cookie'];
    expect(Array.isArray(cookies)).toBe(true);
    const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie.toLowerCase()).toContain('httponly');

    const successAudit = await prisma.auditLog.findFirst({
      where: { actorId: user.id, action: 'AUTH_LOGIN_SUCCESS' },
    });
    expect(successAudit).not.toBeNull();

    // 2. Wrong password -> 401 + AUTH_LOGIN_FAILED
    const badRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'WrongPassword!' });

    expect(badRes.status).toBe(401);
    const failedAudit = await prisma.auditLog.findFirst({
      where: { actorId: user.id, action: 'AUTH_LOGIN_FAILED' },
    });
    expect(failedAudit).not.toBeNull();

    // 3. Inactive user -> 403
    await prisma.user.update({
      where: { id: user.id },
      data: { active: false },
    });

    const inactiveRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    expect(inactiveRes.status).toBe(403);
  });

  it('POST /api/auth/refresh rotates refresh token; reusing an already-rotated token revokes all user tokens, logs AUTH_REFRESH_REUSE_DETECTED, and returns 401', async () => {
    const email = makeEmail('refresh');
    const password = 'RefreshPass123!';
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: 'Refresh User',
        email,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    expect(loginRes.status).toBe(200);
    const originalCookie = loginRes.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(originalCookie).toBeDefined();

    // Rotate once
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', originalCookie);

    expect(refreshRes.status).toBe(200);
    expect(typeof refreshRes.body.accessToken).toBe('string');
    const rotatedCookie = refreshRes.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(rotatedCookie).toBeDefined();
    expect(rotatedCookie).not.toBe(originalCookie);

    // Reuse the old (already-rotated) refresh token
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', originalCookie);

    expect(reuseRes.status).toBe(401);

    // All active refresh tokens for this user must now be revoked
    const activeTokens = await prisma.refreshToken.count({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeTokens).toBe(0);

    // The newly rotated cookie should also no longer work
    const afterReuseRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', rotatedCookie);
    expect(afterReuseRes.status).toBe(401);

    const reuseAudit = await prisma.auditLog.findFirst({
      where: { actorId: user.id, action: 'AUTH_REFRESH_REUSE_DETECTED' },
    });
    expect(reuseAudit).not.toBeNull();
  });

  it('POST /api/auth/refresh handles concurrent Promise.all requests atomically: only one succeeds (200) and duplicate triggers 401 + revokes all user tokens', async () => {
    const email = makeEmail('concurrent-refresh');
    const password = 'RefreshPass123!';
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: 'Concurrent Refresh User',
        email,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    expect(loginRes.status).toBe(200);
    const refreshCookie = loginRes.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(refreshCookie).toBeDefined();

    const [resA, resB] = await Promise.all([
      request(app).post('/api/auth/refresh').set('Cookie', refreshCookie),
      request(app).post('/api/auth/refresh').set('Cookie', refreshCookie),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 401]);

    const failedRes = resA.status === 401 ? resA : resB;
    expect(failedRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const activeTokens = await prisma.refreshToken.count({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeTokens).toBe(0);

    const reuseAudit = await prisma.auditLog.findFirst({
      where: { actorId: user.id, action: 'AUTH_REFRESH_REUSE_DETECTED' },
    });
    expect(reuseAudit).not.toBeNull();
  });

  it('POST /api/auth/forgot-password returns 200 for existing and non-existing email; POST /api/auth/reset-password updates password and revokes active refresh tokens', async () => {
    const email = makeEmail('reset');
    const oldPassword = 'OldPassword123!';
    const newPassword = 'NewPassword456!';
    const passwordHash = await bcrypt.hash(oldPassword, 10);

    const user = await prisma.user.create({
      data: {
        name: 'Reset User',
        email,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });
    createdUserIds.push(user.id);

    // Login first so there is an active refresh token
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password: oldPassword });
    expect(loginRes.status).toBe(200);

    // Spy on emailService.sendPasswordReset to capture the reset token
    const sendSpy = vi.spyOn(emailService, 'sendPasswordReset');

    // Non-existing email still returns 200
    const nonExistingRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: makeEmail('nonexistent') });
    expect(nonExistingRes.status).toBe(200);

    // Existing email returns 200 and triggers email + audit log
    const existingRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email });
    expect(existingRes.status).toBe(200);
    expect(sendSpy).toHaveBeenCalledTimes(1);

    const { resetUrl } = sendSpy.mock.calls[0][0];
    sendSpy.mockRestore();

    const rawToken = new URL(resetUrl).searchParams.get('token');
    expect(rawToken).toBeTruthy();

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const storedResetToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    expect(storedResetToken).not.toBeNull();
    expect(storedResetToken.usedAt).toBeNull();

    const resetReqAudit = await prisma.auditLog.findFirst({
      where: { actorId: user.id, action: 'AUTH_PASSWORD_RESET_REQUESTED' },
    });
    expect(resetReqAudit).not.toBeNull();

    // Perform reset-password
    const resetRes = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, password: newPassword });
    expect(resetRes.status).toBe(200);

    // Active refresh tokens must be revoked
    const activeRefreshCount = await prisma.refreshToken.count({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeRefreshCount).toBe(0);

    // Old password fails, new password succeeds
    const oldLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password: oldPassword });
    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password: newPassword });
    expect(newLoginRes.status).toBe(200);

    const resetDoneAudit = await prisma.auditLog.findFirst({
      where: { actorId: user.id, action: 'AUTH_PASSWORD_RESET_COMPLETED' },
    });
    expect(resetDoneAudit).not.toBeNull();
  });

  it('GET /api/auth/me requires valid Bearer JWT and returns current user; POST /api/auth/logout revokes token and clears cookie', async () => {
    const email = makeEmail('me');
    const password = 'MePassword123!';
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: 'Me User',
        email,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    createdUserIds.push(user.id);

    // Unauthenticated /me -> 401
    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);

    // Login
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });
    expect(loginRes.status).toBe(200);

    const { accessToken } = loginRes.body;
    const refreshCookie = loginRes.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));

    // Authenticated /me -> 200
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.id).toBe(user.id);
    expect(meRes.body.user.role).toBe('ADMIN');
    expect(meRes.body.user.passwordHash).toBeUndefined();

    // Logout revokes token and clears cookie
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', refreshCookie);
    expect(logoutRes.status).toBe(200);

    const clearedCookie = logoutRes.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(clearedCookie).toBeDefined();
    expect(clearedCookie).toMatch(/refreshToken=;/);

    const activeTokens = await prisma.refreshToken.count({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeTokens).toBe(0);

    const logoutAudit = await prisma.auditLog.findFirst({
      where: { actorId: user.id, action: 'AUTH_LOGOUT' },
    });
    expect(logoutAudit).not.toBeNull();
  });

  it('requireRole middleware allows matching roles and returns 403 for disallowed roles', async () => {
    const email = makeEmail('rbac');
    const password = 'RbacPassword123!';
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: 'RBAC User',
        email,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });
    const { accessToken } = loginRes.body;

    const testApp = express();
    testApp.get('/admin-only', authenticate, requireRole('ADMIN'), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    testApp.get('/employee-or-admin', authenticate, requireRole('EMPLOYEE', 'ADMIN'), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    testApp.use(errorHandler);

    const deniedRes = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(deniedRes.status).toBe(403);

    const allowedRes = await request(testApp)
      .get('/employee-or-admin')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(allowedRes.status).toBe(200);
  });
});
