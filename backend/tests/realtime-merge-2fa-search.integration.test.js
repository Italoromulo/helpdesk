import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateTotpCode } from '../src/modules/auth/totp.js';

describe('2FA TOTP, Ticket Merge, Global Search & SSE Auth tests', () => {
  const app = createApp();
  const suffix = Date.now();

  let techUser;
  let empUser;
  let techToken;
  let empToken;
  let category;
  const createdTicketIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);
    category = await prisma.category.findFirst({ where: { active: true } });

    techUser = await prisma.user.create({
      data: {
        name: 'Adv Tech',
        email: `adv-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    empUser = await prisma.user.create({
      data: {
        name: 'Adv Emp',
        email: `adv-emp-${suffix}@test.local`,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });

    const login = async (email) => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Test@1234' });
      return res.body.accessToken;
    };

    techToken = await login(techUser.email);
    empToken = await login(empUser.email);
  });

  afterAll(async () => {
    await prisma.ticketHistory.deleteMany({
      where: { actorId: { in: [techUser.id, empUser.id] } },
    });
    await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [techUser.id, empUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [techUser.id, empUser.id] } },
    });
  });

  it('supports 2FA TOTP setup, verification, login challenge, and disable', async () => {
    const setupRes = await request(app)
      .post('/api/auth/2fa/setup')
      .set('Authorization', `Bearer ${techToken}`);
    expect(setupRes.status).toBe(200);
    expect(setupRes.body.secret).toBeTruthy();
    expect(setupRes.body.otpauthUrl).toContain('otpauth://totp/');

    const validCode = generateTotpCode(setupRes.body.secret);
    const verifyRes = await request(app)
      .post('/api/auth/2fa/verify')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ code: validCode });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.totpEnabled).toBe(true);

    // Login now requires MFA challenge
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: techUser.email, password: 'Test@1234' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.mfaRequired).toBe(true);
    expect(loginRes.body.mfaToken).toBeTruthy();

    // Wrong 2FA code rejected
    const bad2fa = await request(app)
      .post('/api/auth/login/2fa')
      .send({ mfaToken: loginRes.body.mfaToken, code: '000000' });
    expect(bad2fa.status).toBe(401);

    // Valid 2FA code completes login
    const ok2fa = await request(app)
      .post('/api/auth/login/2fa')
      .send({
        mfaToken: loginRes.body.mfaToken,
        code: generateTotpCode(setupRes.body.secret),
      });
    expect(ok2fa.status).toBe(200);
    expect(ok2fa.body.accessToken).toBeTruthy();

    // Disable 2FA
    const disableRes = await request(app)
      .post('/api/auth/2fa/disable')
      .set('Authorization', `Bearer ${ok2fa.body.accessToken}`)
      .send({ code: generateTotpCode(setupRes.body.secret) });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.totpEnabled).toBe(false);
  });

  it('merges duplicate ticket public comments into target ticket and cancels source', async () => {
    const t1 = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: `Principal VPN ${suffix}`,
        description: 'Chamado principal',
        categoryId: category.id,
      });
    const t2 = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: `Duplicado VPN ${suffix}`,
        description: 'Chamado duplicado',
        categoryId: category.id,
      });
    const target = t1.body.ticket;
    const source = t2.body.ticket;
    createdTicketIds.push(target.id, source.id);

    await request(app)
      .post(`/api/tickets/${source.id}/comments`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ content: 'Detalhe extra do usuário no duplicado.' });

    // EMPLOYEE cannot merge
    const empMerge = await request(app)
      .post(`/api/tickets/${source.id}/merge`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ targetTicketId: target.id });
    expect(empMerge.status).toBe(403);

    // TECHNICIAN merges source into target
    const mergeRes = await request(app)
      .post(`/api/tickets/${source.id}/merge`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ targetTicketId: target.id });
    expect(mergeRes.status).toBe(200);
    expect(mergeRes.body.ticket.status).toBe('CANCELLED');

    const targetDetail = await request(app)
      .get(`/api/tickets/${target.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(
      targetDetail.body.ticket.comments.some((c) =>
        c.content.includes('Detalhe extra do usuário no duplicado.')
      )
    ).toBe(true);
  });

  it('supports RBAC-scoped global search (/api/search) and rejects unauthenticated SSE stream', async () => {
    const searchRes = await request(app)
      .get(`/api/search?q=VPN`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(searchRes.status).toBe(200);
    expect(Array.isArray(searchRes.body.tickets)).toBe(true);
    expect(Array.isArray(searchRes.body.articles)).toBe(true);
    expect(Array.isArray(searchRes.body.assets)).toBe(true);

    const sseNoAuth = await request(app).get('/api/events/stream');
    expect(sseNoAuth.status).toBe(401);
  });
});
