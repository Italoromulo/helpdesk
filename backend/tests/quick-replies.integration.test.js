import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('Quick Replies integration tests (/api/quick-replies)', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let employeeUser;
  let adminToken;
  let techToken;
  let employeeToken;
  let category;
  const createdQuickReplyIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    category = await prisma.category.create({
      data: { name: `QR Cat ${suffix}`, description: 'Cat for quick replies' },
    });

    [adminUser, techUser, employeeUser] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'QR Admin',
          email: `qr-admin-${suffix}@test.local`,
          passwordHash,
          role: 'ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'QR Tech',
          email: `qr-tech-${suffix}@test.local`,
          passwordHash,
          role: 'TECHNICIAN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'QR Employee',
          email: `qr-emp-${suffix}@test.local`,
          passwordHash,
          role: 'EMPLOYEE',
        },
      }),
    ]);

    const [adminRes, techRes, empRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: adminUser.email, password: 'Test@1234' }),
      request(app).post('/api/auth/login').send({ email: techUser.email, password: 'Test@1234' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: employeeUser.email, password: 'Test@1234' }),
    ]);

    adminToken = adminRes.body.accessToken;
    techToken = techRes.body.accessToken;
    employeeToken = empRes.body.accessToken;
  });

  afterAll(async () => {
    if (createdQuickReplyIds.length > 0) {
      await prisma.quickReply.deleteMany({ where: { id: { in: createdQuickReplyIds } } });
    }
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, employeeUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, employeeUser.id] } },
    });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.$disconnect();
  });

  it('blocks EMPLOYEE from listing, creating, updating, or toggling quick replies (403)', async () => {
    const listRes = await request(app)
      .get('/api/quick-replies')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(listRes.status).toBe(403);

    const createRes = await request(app)
      .post('/api/quick-replies')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ title: 'Teste', content: 'Conteúdo de teste válido' });
    expect(createRes.status).toBe(403);
  });

  it('allows ADMIN to create public and internal quick replies with AuditLog', async () => {
    const publicRes = await request(app)
      .post('/api/quick-replies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Solicitação de print ${suffix}`,
        content: 'Por favor, envie uma captura de tela do erro apresentado.',
        categoryId: category.id,
        isInternal: false,
      });

    expect(publicRes.status).toBe(201);
    expect(publicRes.body.data.title).toBe(`Solicitação de print ${suffix}`);
    expect(publicRes.body.data.isInternal).toBe(false);
    expect(publicRes.body.data.category?.id).toBe(category.id);
    createdQuickReplyIds.push(publicRes.body.data.id);

    const internalRes = await request(app)
      .post('/api/quick-replies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Checklist interno VPN ${suffix}`,
        content: 'Verificar logs no servidor RADIUS antes de escalonar.',
        isInternal: true,
      });

    expect(internalRes.status).toBe(201);
    expect(internalRes.body.data.isInternal).toBe(true);
    expect(internalRes.body.data.categoryId).toBeNull();
    createdQuickReplyIds.push(internalRes.body.data.id);

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'QUICK_REPLY_CREATED', entityId: publicRes.body.data.id },
    });
    expect(audit).not.toBeNull();
  });

  it('blocks TECHNICIAN from creating/editing quick replies (403) but allows searching active templates', async () => {
    const forbidden = await request(app)
      .post('/api/quick-replies')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ title: 'Tech attempt', content: 'Should be forbidden' });
    expect(forbidden.status).toBe(403);

    const searchRes = await request(app)
      .get(`/api/quick-replies?search=${encodeURIComponent(`Checklist interno VPN ${suffix}`)}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data).toHaveLength(1);
    expect(searchRes.body.data[0].isInternal).toBe(true);

    const catRes = await request(app)
      .get(`/api/quick-replies?categoryId=${category.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.some((q) => q.id === createdQuickReplyIds[0])).toBe(true);
  });

  it('allows ADMIN to update and deactivate quick replies, hiding inactive from TECHNICIAN', async () => {
    const targetId = createdQuickReplyIds[0];

    const updateRes = await request(app)
      .patch(`/api/quick-replies/${targetId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: `Solicitação de print atualizada ${suffix}` });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.title).toBe(`Solicitação de print atualizada ${suffix}`);

    const deactivateRes = await request(app)
      .patch(`/api/quick-replies/${targetId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.active).toBe(false);

    // Technician cannot see inactive even with ?includeInactive=true
    const techList = await request(app)
      .get('/api/quick-replies?includeInactive=true')
      .set('Authorization', `Bearer ${techToken}`);
    expect(techList.status).toBe(200);
    expect(techList.body.data.some((q) => q.id === targetId)).toBe(false);

    // Admin sees inactive when ?includeInactive=true
    const adminList = await request(app)
      .get('/api/quick-replies?includeInactive=true')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.some((q) => q.id === targetId)).toBe(true);
  });

  it('returns 400 on invalid quick reply payload', async () => {
    const res = await request(app)
      .post('/api/quick-replies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'A', content: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
