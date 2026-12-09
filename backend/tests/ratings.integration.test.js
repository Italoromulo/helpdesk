import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('CSAT Ratings integration tests (/api/tickets/:id/rating & /api/ratings)', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let employeeUser;
  let otherEmployee;
  let adminToken;
  let techToken;
  let employeeToken;
  let otherEmployeeToken;
  let category;
  const createdTicketIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    category = await prisma.category.create({
      data: { name: `CSAT Cat ${suffix}`, description: 'Cat for CSAT' },
    });

    [adminUser, techUser, employeeUser, otherEmployee] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'CSAT Admin',
          email: `csat-admin-${suffix}@test.local`,
          passwordHash,
          role: 'ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'CSAT Tech',
          email: `csat-tech-${suffix}@test.local`,
          passwordHash,
          role: 'TECHNICIAN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'CSAT Employee',
          email: `csat-emp-${suffix}@test.local`,
          passwordHash,
          role: 'EMPLOYEE',
        },
      }),
      prisma.user.create({
        data: {
          name: 'CSAT Other Emp',
          email: `csat-other-${suffix}@test.local`,
          passwordHash,
          role: 'EMPLOYEE',
        },
      }),
    ]);

    const [adminRes, techRes, empRes, otherRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: adminUser.email, password: 'Test@1234' }),
      request(app).post('/api/auth/login').send({ email: techUser.email, password: 'Test@1234' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: employeeUser.email, password: 'Test@1234' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: otherEmployee.email, password: 'Test@1234' }),
    ]);

    adminToken = adminRes.body.accessToken;
    techToken = techRes.body.accessToken;
    employeeToken = empRes.body.accessToken;
    otherEmployeeToken = otherRes.body.accessToken;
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
    await prisma.notification.deleteMany({
      where: { userId: { in: [adminUser.id, techUser.id, employeeUser.id, otherEmployee.id] } },
    });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, employeeUser.id, otherEmployee.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, employeeUser.id, otherEmployee.id] } },
    });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.$disconnect();
  });

  it('enforces lifecycle, ownership, immutability, and cycle preservation on reopen', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        title: `CSAT Ticket ${suffix}`,
        description: 'Testing CSAT ratings',
        categoryId: category.id,
        priority: 'MEDIUM',
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    // Cannot rate an OPEN ticket
    const openRateRes = await request(app)
      .post(`/api/tickets/${ticket.id}/rating`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ score: 5, comment: 'Muito bom' });
    expect(openRateRes.status).toBe(400);

    // Tech claims and resolves ticket
    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${techToken}`);
    await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'RESOLVED' });

    // Other employee or tech cannot rate (403)
    const forbiddenEmp = await request(app)
      .post(`/api/tickets/${ticket.id}/rating`)
      .set('Authorization', `Bearer ${otherEmployeeToken}`)
      .send({ score: 1 });
    expect(forbiddenEmp.status).toBe(403);

    const forbiddenTech = await request(app)
      .post(`/api/tickets/${ticket.id}/rating`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ score: 5 });
    expect(forbiddenTech.status).toBe(403);

    // Requester submits cycle 1 rating (low score = 2)
    const rate1 = await request(app)
      .post(`/api/tickets/${ticket.id}/rating`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ score: 2, comment: 'Demorou e não resolveu totalmente' });
    expect(rate1.status).toBe(201);
    expect(rate1.body.data.score).toBe(2);
    expect(rate1.body.data.resolutionCycle).toBe(1);

    // Duplicate rating in same cycle is rejected (409)
    const dupRate = await request(app)
      .post(`/api/tickets/${ticket.id}/rating`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ score: 5 });
    expect(dupRate.status).toBe(409);

    // Reopen ticket -> increments resolutionCycle to 2
    const reopenRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ status: 'IN_PROGRESS' });
    expect(reopenRes.status).toBe(200);

    // Resolve again and close
    await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'RESOLVED' });
    await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ status: 'CLOSED' });

    // Requester submits cycle 2 rating (score = 5)
    const rate2 = await request(app)
      .post(`/api/tickets/${ticket.id}/rating`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ score: 5, comment: 'Agora sim, excelente!' });
    expect(rate2.status).toBe(201);
    expect(rate2.body.data.resolutionCycle).toBe(2);

    // Ticket detail preserves both ratings in history
    const detail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.ticket.ratings).toHaveLength(2);
  });

  it('allows ADMIN to filter ratings and exposes CSAT metrics in dashboard summary', async () => {
    const nonAdmin = await request(app)
      .get('/api/ratings')
      .set('Authorization', `Bearer ${techToken}`);
    expect(nonAdmin.status).toBe(403);

    const lowRatings = await request(app)
      .get(`/api/ratings?technicianId=${techUser.id}&categoryId=${category.id}&maxScore=2`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(lowRatings.status).toBe(200);
    expect(lowRatings.body.data.length).toBeGreaterThanOrEqual(1);
    expect(lowRatings.body.data.every((r) => r.score <= 2)).toBe(true);

    const dash = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.csatMetrics.totalRatings).toBeGreaterThanOrEqual(2);
    expect(dash.body.csatMetrics.averageScore).toBeGreaterThan(0);
    expect(dash.body.csatMetrics.distribution).toHaveLength(5);

    const techPerf = dash.body.technicianPerformance.find((t) => t.technicianId === techUser.id);
    expect(techPerf.ratingCount).toBeGreaterThanOrEqual(2);
    expect(techPerf.avgRating).toBe(3.5);
  });
});
