import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('SLA Management integration tests (/api/sla & ticket lifecycle)', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let employeeUser;
  let adminToken;
  let techToken;
  let employeeToken;
  let category;
  const createdTicketIds = [];
  const createdHolidayIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    category = await prisma.category.create({
      data: { name: `SLA Cat ${suffix}`, description: 'Cat for SLA' },
    });

    [adminUser, techUser, employeeUser] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'SLA Admin',
          email: `sla-admin-${suffix}@test.local`,
          passwordHash,
          role: 'ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'SLA Tech',
          email: `sla-tech-${suffix}@test.local`,
          passwordHash,
          role: 'TECHNICIAN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'SLA Employee',
          email: `sla-emp-${suffix}@test.local`,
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
    const validIds = createdTicketIds.filter(Boolean);
    await prisma.ticket.deleteMany({
      where: {
        OR: [
          ...(validIds.length > 0 ? [{ id: { in: validIds } }] : []),
          { requesterId: employeeUser.id },
        ],
      },
    });
    if (createdHolidayIds.length > 0) {
      await prisma.businessHoliday.deleteMany({ where: { id: { in: createdHolidayIds } } });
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

  it('enforces ADMIN RBAC on /api/sla/* and updates policies, calendar, and holidays', async () => {
    const forbidden = await request(app)
      .get('/api/sla/policies')
      .set('Authorization', `Bearer ${techToken}`);
    expect(forbidden.status).toBe(403);

    const getRes = await request(app)
      .get('/api/sla/policies')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.policies).toHaveLength(4);

    const putPolicy = await request(app)
      .put('/api/sla/policies/HIGH')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstResponseMinutes: 60,
        resolutionMinutes: 480,
        warningThresholdPct: 80,
        useBusinessHours: false,
      });
    expect(putPolicy.status).toBe(200);
    expect(putPolicy.body.data.firstResponseMinutes).toBe(60);

    const holidayRes = await request(app)
      .post('/api/sla/holidays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ date: `2027-12-${String(10 + (suffix % 15)).padStart(2, '0')}`, name: 'Feriado Teste' });
    expect(holidayRes.status).toBe(201);
    createdHolidayIds.push(holidayRes.body.data.id);

    const delHoliday = await request(app)
      .delete(`/api/sla/holidays/${holidayRes.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delHoliday.status).toBe(200);
  });

  it('sets deadlines on creation, ignores internal notes for firstResponseAt, and records firstResponseAt on public reply', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        title: `SLA Lifecycle ${suffix}`,
        description: 'Testing SLA timestamps',
        categoryId: category.id,
        priority: 'HIGH',
      });

    expect(createRes.status).toBe(201);
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);
    expect(ticket.firstResponseDueAt).toBeTruthy();
    expect(ticket.resolutionDueAt).toBeTruthy();
    expect(ticket.sla.overallStatus).toBe('ON_TRACK');

    // Tech claims ticket
    const claimRes = await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(claimRes.status).toBe(200);

    // Internal note must NOT set firstResponseAt
    await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ content: 'Nota interna inicial', isInternal: true });

    let detail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    const detail1 = detail.body.ticket;
    expect(detail1.firstResponseAt).toBeNull();

    // Public comment sets firstResponseAt
    await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ content: 'Olá, estamos analisando.', isInternal: false });

    detail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    const detail2 = detail.body.ticket;
    expect(detail2.firstResponseAt).toBeTruthy();
    expect(detail2.sla.firstResponseStatus).toBe('MET');
  });

  it('pauses SLA in WAITING_USER, recalculates on priority change, and detects/filters breaches', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        title: `SLA Pause & Breach ${suffix}`,
        description: 'Testing pause and breach',
        categoryId: category.id,
        priority: 'MEDIUM',
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${techToken}`);

    // Pause in WAITING_USER
    const waitRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'WAITING_USER' });
    expect(waitRes.status).toBe(200);
    const waitBody = waitRes.body.ticket;
    expect(waitBody.sla.isPaused).toBe(true);
    expect(waitBody.sla.overallStatus).toBe('PAUSED');

    // Resume to IN_PROGRESS
    const resumeRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'IN_PROGRESS' });
    expect(resumeRes.status).toBe(200);
    const resumeBody = resumeRes.body.ticket;
    expect(resumeBody.sla.isPaused).toBe(false);

    // Priority change -> recalculates and logs POLICY_RECALCULATED
    const prioRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/priority`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ priority: 'CRITICAL' });
    expect(prioRes.status).toBe(200);

    // Force breach in DB to verify breach detection, filtering, and dashboard metrics
    const past = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { firstResponseDueAt: past, resolutionDueAt: past },
    });

    const detail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detail.status).toBe(200);
    const detailBody = detail.body.ticket;
    expect(detailBody.sla.overallStatus).toBe('BREACHED');
    expect(detailBody.slaBreaches.some((b) => b.type === 'RESOLUTION_BREACH')).toBe(true);
    expect(detailBody.slaBreaches.some((b) => b.type === 'POLICY_RECALCULATED')).toBe(true);

    const filtered = await request(app)
      .get(`/api/tickets?slaStatus=BREACHED&search=${encodeURIComponent(ticket.protocol)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.some((t) => t.id === ticket.id)).toBe(true);

    const dash = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    const dashBody = dash.body;
    expect(dashBody.slaMetrics.breached).toBeGreaterThanOrEqual(1);
    expect(typeof dashBody.slaMetrics.complianceRate).toBe('number');
  });
});
