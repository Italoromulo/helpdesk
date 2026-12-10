import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('QA Security, RBAC, Lifecycle & Edge-Case Audit', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let tech1;
  let tech2;
  let emp1;
  let emp2;
  let adminToken;
  let tech1Token;
  let tech2Token;
  let emp1Token;
  let emp2Token;
  let activeCategory;
  let inactiveDept;
  const createdTicketIds = [];
  const createdUserIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    activeCategory = await prisma.category.findFirst({ where: { active: true } });
    if (!activeCategory) {
      activeCategory = await prisma.category.create({
        data: { name: `Audit Cat ${suffix}`, active: true },
      });
    }

    inactiveDept = await prisma.department.create({
      data: { name: `Inactive Dept ${suffix}`, active: false },
    });

    const createUser = async (name, role, idx) => {
      const u = await prisma.user.create({
        data: {
          name,
          email: `audit-${role.toLowerCase()}-${idx}-${suffix}@test.local`,
          passwordHash,
          role,
          active: true,
        },
      });
      createdUserIds.push(u.id);
      return u;
    };

    adminUser = await createUser('Audit Admin', 'ADMIN', 1);
    tech1 = await createUser('Audit Tech 1', 'TECHNICIAN', 1);
    tech2 = await createUser('Audit Tech 2', 'TECHNICIAN', 2);
    emp1 = await createUser('Audit Emp 1', 'EMPLOYEE', 1);
    emp2 = await createUser('Audit Emp 2', 'EMPLOYEE', 2);

    const login = async (email) => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Test@1234' });
      return { token: res.body.accessToken, cookies: res.headers['set-cookie'] };
    };

    adminToken = (await login(adminUser.email)).token;
    tech1Token = (await login(tech1.email)).token;
    tech2Token = (await login(tech2.email)).token;
    emp1Token = (await login(emp1.email)).token;
    emp2Token = (await login(emp2.email)).token;
  });

  afterAll(async () => {
    await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.department.deleteMany({ where: { id: inactiveDept.id } });
  });

  it('AUTH-SEC: strips disallowed role/active props on register, enforces HttpOnly cookie, and rejects inactive department', async () => {
    // 1. Register ignoring disallowed role/active
    const regRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Hacker Attempt',
        email: `hacker-${suffix}@test.local`,
        password: 'Password123',
        role: 'ADMIN',
        active: false,
      });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('EMPLOYEE');
    expect(regRes.body.user.active).toBe(true);
    expect(regRes.body.user.passwordHash).toBeUndefined();
    createdUserIds.push(regRes.body.user.id);

    // 2. Register with inactive department must fail (400 INVALID_DEPARTMENT)
    const inactiveDeptReg = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Inactive Dept User',
        email: `inact-dept-${suffix}@test.local`,
        password: 'Password123',
        departmentId: inactiveDept.id,
      });
    expect(inactiveDeptReg.status).toBe(400);

    // 3. Login sets HttpOnly cookie and logout revokes refresh token
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: `hacker-${suffix}@test.local`, password: 'Password123' });
    expect(loginRes.status).toBe(200);
    const cookieHeader = loginRes.headers['set-cookie']?.[0] || '';
    expect(cookieHeader).toContain('HttpOnly');

    await request(app).post('/api/auth/logout').set('Cookie', cookieHeader);
    const refreshAfterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader);
    expect(refreshAfterLogout.status).toBe(401);
  });

  it('RBAC-MATRIX: enforces strict backend authorization across all 3 roles', async () => {
    const adminOnlyEndpoints = [
      ['get', '/api/users'],
      ['get', '/api/dashboard/summary'],
      ['get', '/api/audit-logs'],
      ['get', '/api/reports'],
      ['get', '/api/automations'],
      ['post', '/api/categories'],
      ['post', '/api/departments'],
    ];

    for (const [method, path] of adminOnlyEndpoints) {
      const empRes = await request(app)[method](path).set('Authorization', `Bearer ${emp1Token}`);
      expect(empRes.status).toBe(403);

      const techRes = await request(app)[method](path).set('Authorization', `Bearer ${tech1Token}`);
      expect(techRes.status).toBe(403);
    }

    // EMPLOYEE cannot read another employee's ticket or assign/change status freely
    const tRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({
        title: 'Chamado privado emp1',
        description: 'Detalhes confidenciais.',
        categoryId: activeCategory.id,
        priority: 'MEDIUM',
      });
    expect(tRes.status).toBe(201);
    const ticketId = tRes.body.ticket.id;
    createdTicketIds.push(ticketId);

    const emp2Get = await request(app)
      .get(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${emp2Token}`);
    expect(emp2Get.status).toBe(403);

    const empAssign = await request(app)
      .patch(`/api/tickets/${ticketId}/assign`)
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({ technicianId: tech1.id });
    expect(empAssign.status).toBe(403);

    // Invalid status transitions rejected (OPEN -> CLOSED, OPEN -> RESOLVED)
    const badTransition = await request(app)
      .patch(`/api/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CLOSED' });
    expect(badTransition.status).toBe(400);
  });

  it('CONCURRENCY: simultaneous claim allows only 1 technician and simultaneous ticket creation yields unique protocols', async () => {
    // Concurrent ticket creation
    const creations = await Promise.all(
      Array.from({ length: 5 }).map((_, i) =>
        request(app)
          .post('/api/tickets')
          .set('Authorization', `Bearer ${emp1Token}`)
          .send({
            title: `Concorrente ${i} ${suffix}`,
            description: 'Teste de concorrência de protocolo.',
            categoryId: activeCategory.id,
            priority: 'LOW',
          })
      )
    );
    const protocols = creations.map((r) => {
      expect(r.status).toBe(201);
      createdTicketIds.push(r.body.ticket.id);
      return r.body.ticket.protocol;
    });
    expect(new Set(protocols).size).toBe(5);

    // Concurrent claim on first ticket
    const targetId = creations[0].body.ticket.id;
    const [c1, c2] = await Promise.all([
      request(app).post(`/api/tickets/${targetId}/claim`).set('Authorization', `Bearer ${tech1Token}`),
      request(app).post(`/api/tickets/${targetId}/claim`).set('Authorization', `Bearer ${tech2Token}`),
    ]);
    const statuses = [c1.status, c2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
  });

  it('ATTACHMENTS-SEC: rejects 0-byte empty file and sanitizes path traversal filenames', async () => {
    const tRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({
        title: `Anexo audit ${suffix}`,
        description: 'Teste de upload vazio e path traversal.',
        categoryId: activeCategory.id,
      });
    const ticketId = tRes.body.ticket.id;
    createdTicketIds.push(ticketId);

    // 0-byte empty file must be rejected (400)
    const emptyUpload = await request(app)
      .post(`/api/tickets/${ticketId}/attachments`)
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('files', Buffer.alloc(0), { filename: 'vazio.txt', contentType: 'text/plain' });
    expect(emptyUpload.status).toBe(400);

    // Path traversal filename is safely stored and downloaded without escaping UPLOAD_DIR
    const safeUpload = await request(app)
      .post(`/api/tickets/${ticketId}/attachments`)
      .set('Authorization', `Bearer ${emp1Token}`)
      .attach('files', Buffer.from('log content ok'), {
        filename: '../../etc/passwd.txt',
        contentType: 'text/plain',
      });
    expect(safeUpload.status).toBe(201);
    const att = safeUpload.body.attachments[0];
    expect(att.storedName).not.toContain('..');

    // emp2 cannot download emp1's attachment
    const emp2Download = await request(app)
      .get(`/api/attachments/${att.id}/download`)
      .set('Authorization', `Bearer ${emp2Token}`);
    expect(emp2Download.status).toBe(403);
  });

  it('ADMIN-SAFEGUARD: prevents deactivating or demoting the last active ADMIN', async () => {
    // Temporarily deactivate any other active admins in test DB so adminUser is the only active admin
    const otherAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN', active: true, id: { not: adminUser.id } },
      select: { id: true },
    });
    const otherAdminIds = otherAdmins.map((a) => a.id);
    if (otherAdminIds.length > 0) {
      await prisma.user.updateMany({
        where: { id: { in: otherAdminIds } },
        data: { active: false },
      });
    }

    try {
      const deactivateRes = await request(app)
        .patch(`/api/users/${adminUser.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ active: false });
      expect(deactivateRes.status).toBe(400);

      const demoteRes = await request(app)
        .patch(`/api/users/${adminUser.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: 'EMPLOYEE' });
      expect(demoteRes.status).toBe(400);
    } finally {
      if (otherAdminIds.length > 0) {
        await prisma.user.updateMany({
          where: { id: { in: otherAdminIds } },
          data: { active: true },
        });
      }
    }
  });

  it('PERFORMANCE: handles 20 concurrent read/dashboard requests within acceptable latency (<3s)', async () => {
    const start = Date.now();
    const responses = await Promise.all([
      ...Array.from({ length: 15 }).map(() =>
        request(app)
          .get('/api/tickets?page=1&limit=15')
          .set('Authorization', `Bearer ${adminToken}`)
      ),
      ...Array.from({ length: 5 }).map(() =>
        request(app)
          .get('/api/dashboard/summary')
          .set('Authorization', `Bearer ${adminToken}`)
      ),
    ]);
    const elapsedMs = Date.now() - start;

    for (const res of responses) {
      expect(res.status).toBe(200);
    }
    expect(elapsedMs).toBeLessThan(3000);
  });
});
