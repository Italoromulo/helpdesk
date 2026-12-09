import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';

describe('Dashboard Summary, Audit Logs & OpenAPI Docs Integration Tests', () => {
  const app = createApp();
  const runId = Date.now();
  const createdUserIds = [];
  const createdCategoryIds = [];
  const createdTicketIds = [];
  const createdAuditLogIds = [];

  const uniqueName = (prefix) =>
    `${prefix}-${runId}-${Math.random().toString(36).slice(2, 7)}`;
  const uniqueEmail = (prefix) => `${uniqueName(prefix)}@test.local`;

  async function createTestUser({ name, role = 'EMPLOYEE' }) {
    const email = uniqueEmail(role.toLowerCase());
    const password = 'TestPassword123!';
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role,
        active: true,
      },
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    expect(loginRes.status).toBe(200);
    return { user, accessToken: loginRes.body.accessToken };
  }

  let admin;
  let employee;
  let tech1;
  let tech2;
  let tech3;
  let cat1;
  let cat2;
  let baselineTickets = [];

  const round2 = (value) => Number(value.toFixed(2));

  beforeAll(async () => {
    await prisma.$connect();

    baselineTickets = await prisma.ticket.findMany({
      select: {
        status: true,
        priority: true,
        categoryId: true,
        technicianId: true,
        createdAt: true,
        resolvedAt: true,
      },
    });

    admin = await createTestUser({ name: 'Dash Admin', role: 'ADMIN' });
    employee = await createTestUser({ name: 'Dash Employee', role: 'EMPLOYEE' });
    tech1 = await createTestUser({ name: 'Dash Tech One', role: 'TECHNICIAN' });
    tech2 = await createTestUser({ name: 'Dash Tech Two', role: 'TECHNICIAN' });
    tech3 = await createTestUser({ name: 'Dash Tech Three', role: 'TECHNICIAN' });

    cat1 = await prisma.category.create({
      data: { name: uniqueName('DashCat1'), active: true },
    });
    createdCategoryIds.push(cat1.id);

    cat2 = await prisma.category.create({
      data: { name: uniqueName('DashCat2'), active: true },
    });
    createdCategoryIds.push(cat2.id);

    const baseTime = new Date('2026-06-01T10:00:00.000Z');
    const hoursAfter = (hours) => new Date(baseTime.getTime() + hours * 3600 * 1000);

    const ticketDefs = [
      {
        protocol: `SD-TEST-${runId}-01`,
        title: 'Open ticket',
        description: 'Open ticket description',
        status: 'OPEN',
        priority: 'MEDIUM',
        categoryId: cat1.id,
        requesterId: employee.user.id,
        technicianId: null,
        createdAt: baseTime,
        resolvedAt: null,
      },
      {
        protocol: `SD-TEST-${runId}-02`,
        title: 'In progress ticket',
        description: 'In progress ticket description',
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        categoryId: cat1.id,
        requesterId: employee.user.id,
        technicianId: tech1.user.id,
        createdAt: baseTime,
        resolvedAt: null,
      },
      {
        protocol: `SD-TEST-${runId}-03`,
        title: 'Waiting user ticket',
        description: 'Waiting user ticket description',
        status: 'WAITING_USER',
        priority: 'HIGH',
        categoryId: cat2.id,
        requesterId: employee.user.id,
        technicianId: tech2.user.id,
        createdAt: baseTime,
        resolvedAt: null,
      },
      {
        protocol: `SD-TEST-${runId}-04`,
        title: 'Resolved ticket 1',
        description: 'Resolved in 1h',
        status: 'RESOLVED',
        priority: 'CRITICAL',
        categoryId: cat1.id,
        requesterId: employee.user.id,
        technicianId: tech1.user.id,
        createdAt: baseTime,
        resolvedAt: hoursAfter(1),
      },
      {
        protocol: `SD-TEST-${runId}-05`,
        title: 'Closed ticket 1',
        description: 'Resolved in 2h',
        status: 'CLOSED',
        priority: 'HIGH',
        categoryId: cat2.id,
        requesterId: employee.user.id,
        technicianId: tech1.user.id,
        createdAt: baseTime,
        resolvedAt: hoursAfter(2),
        closedAt: hoursAfter(3),
      },
      {
        protocol: `SD-TEST-${runId}-06`,
        title: 'Resolved ticket 2',
        description: 'Resolved in 2h',
        status: 'RESOLVED',
        priority: 'MEDIUM',
        categoryId: cat1.id,
        requesterId: employee.user.id,
        technicianId: tech2.user.id,
        createdAt: baseTime,
        resolvedAt: hoursAfter(2),
      },
      {
        protocol: `SD-TEST-${runId}-07`,
        title: 'Cancelled ticket',
        description: 'Cancelled ticket should not count toward avgResolutionHours',
        status: 'CANCELLED',
        priority: 'CRITICAL',
        categoryId: cat2.id,
        requesterId: employee.user.id,
        technicianId: tech3.user.id,
        createdAt: baseTime,
        resolvedAt: hoursAfter(100),
      },
    ];

    for (const data of ticketDefs) {
      const ticket = await prisma.ticket.create({ data });
      createdTicketIds.push(ticket.id);
    }

    // Seed deterministic audit logs across actors, actions, and entity types
    const auditBase = new Date('2026-06-02T12:00:00.000Z');
    const auditDefs = [
      {
        actorId: admin.user.id,
        action: `DASH_TEST_USER_CREATE_${runId}`,
        entityType: 'User',
        entityId: employee.user.id,
        details: { step: 1 },
        createdAt: new Date(auditBase.getTime() + 1000),
      },
      {
        actorId: admin.user.id,
        action: `DASH_TEST_TICKET_ASSIGN_${runId}`,
        entityType: 'Ticket',
        entityId: createdTicketIds[0],
        details: { step: 2 },
        createdAt: new Date(auditBase.getTime() + 2000),
      },
      {
        actorId: tech1.user.id,
        action: `DASH_TEST_TICKET_ASSIGN_${runId}`,
        entityType: 'Ticket',
        entityId: createdTicketIds[1],
        details: { step: 3 },
        createdAt: new Date(auditBase.getTime() + 3000),
      },
      {
        actorId: admin.user.id,
        action: `DASH_TEST_CAT_UPDATE_${runId}`,
        entityType: 'Category',
        entityId: cat1.id,
        details: { step: 4 },
        createdAt: new Date(auditBase.getTime() + 4000),
      },
    ];

    for (const data of auditDefs) {
      const entry = await prisma.auditLog.create({ data });
      createdAuditLogIds.push(entry.id);
    }
  });

  afterAll(async () => {
    if (createdAuditLogIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { id: { in: createdAuditLogIds } },
      });
    }

    if (createdTicketIds.length > 0) {
      await prisma.ticket.deleteMany({
        where: { id: { in: createdTicketIds } },
      });
    }

    const entityIds = [...createdUserIds, ...createdCategoryIds];
    if (createdUserIds.length > 0 || entityIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            { actorId: { in: createdUserIds } },
            { entityId: { in: entityIds } },
          ],
        },
      });
    }

    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }

    if (createdUserIds.length > 0) {
      await prisma.refreshToken.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }

    await prisma.$disconnect();
  });

  describe('GET /api/dashboard/summary', () => {
    it('rejects unauthenticated requests with 401 and EMPLOYEE / TECHNICIAN with 403', async () => {
      const unauthRes = await request(app).get('/api/dashboard/summary');
      expect(unauthRes.status).toBe(401);

      const empRes = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${employee.accessToken}`);
      expect(empRes.status).toBe(403);

      const techRes = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${tech1.accessToken}`);
      expect(techRes.status).toBe(403);
    });

    it('returns exact metrics, priority/category breakdowns, and technician performance for ADMIN', async () => {
      const res = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${admin.accessToken}`);

      expect(res.status).toBe(200);

      // Compute expected totals combining any baseline tickets with our 7 seeded tickets
      const baselineResolved = baselineTickets.filter(
        (t) => t.resolvedAt !== null && t.status !== 'CANCELLED'
      );
      const baselineHoursSum = baselineResolved.reduce(
        (sum, t) => sum + (t.resolvedAt.getTime() - t.createdAt.getTime()) / 3600000,
        0
      );
      const totalResolvedForAvg = baselineResolved.length + 3;
      const expectedAvgResolutionHours = round2((baselineHoursSum + 5) / totalResolvedForAvg);

      expect(res.body.total).toBe(baselineTickets.length + 7);
      expect(res.body.open).toBe(
        baselineTickets.filter((t) => t.status === 'OPEN').length + 1
      );
      expect(res.body.inProgress).toBe(
        baselineTickets.filter((t) => ['IN_PROGRESS', 'WAITING_USER'].includes(t.status)).length + 2
      );
      expect(res.body.resolved).toBe(
        baselineTickets.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status)).length + 3
      );
      expect(res.body.avgResolutionHours).toBe(expectedAvgResolutionHours);

      expect(res.body.byPriority).toEqual([
        {
          priority: 'LOW',
          count: baselineTickets.filter((t) => t.priority === 'LOW').length + 0,
        },
        {
          priority: 'MEDIUM',
          count: baselineTickets.filter((t) => t.priority === 'MEDIUM').length + 3,
        },
        {
          priority: 'HIGH',
          count: baselineTickets.filter((t) => t.priority === 'HIGH').length + 2,
        },
        {
          priority: 'CRITICAL',
          count: baselineTickets.filter((t) => t.priority === 'CRITICAL').length + 2,
        },
      ]);

      const cat1Entry = res.body.byCategory.find((c) => c.categoryId === cat1.id);
      const cat2Entry = res.body.byCategory.find((c) => c.categoryId === cat2.id);
      expect(cat1Entry).toEqual({
        categoryId: cat1.id,
        categoryName: cat1.name,
        count: 4,
      });
      expect(cat2Entry).toEqual({
        categoryId: cat2.id,
        categoryName: cat2.name,
        count: 3,
      });

      const techPerf = res.body.technicianPerformance;
      expect(Array.isArray(techPerf)).toBe(true);

      // Must be ordered by resolvedCount descending
      for (let i = 1; i < techPerf.length; i += 1) {
        expect(techPerf[i - 1].resolvedCount).toBeGreaterThanOrEqual(techPerf[i].resolvedCount);
      }

      const tech1Perf = techPerf.find((t) => t.technicianId === tech1.user.id);
      const tech2Perf = techPerf.find((t) => t.technicianId === tech2.user.id);
      const tech3Perf = techPerf.find((t) => t.technicianId === tech3.user.id);

      expect(tech1Perf).toEqual({
        technicianId: tech1.user.id,
        name: tech1.user.name,
        email: tech1.user.email,
        assignedCount: 3,
        resolvedCount: 2,
        avgResolutionHours: 1.5,
        avgRating: null,
        ratingCount: 0,
      });
      expect(tech2Perf).toEqual({
        technicianId: tech2.user.id,
        name: tech2.user.name,
        email: tech2.user.email,
        assignedCount: 2,
        resolvedCount: 1,
        avgResolutionHours: 2,
        avgRating: null,
        ratingCount: 0,
      });
      expect(tech3Perf).toEqual({
        technicianId: tech3.user.id,
        name: tech3.user.name,
        email: tech3.user.email,
        assignedCount: 1,
        resolvedCount: 0,
        avgResolutionHours: 0,
        avgRating: null,
        ratingCount: 0,
      });
    });
  });

  describe('GET /api/audit-logs', () => {
    it('rejects unauthenticated requests with 401 and non-admin users with 403', async () => {
      const unauthRes = await request(app).get('/api/audit-logs');
      expect(unauthRes.status).toBe(401);

      const empRes = await request(app)
        .get('/api/audit-logs')
        .set('Authorization', `Bearer ${employee.accessToken}`);
      expect(empRes.status).toBe(403);

      const techRes = await request(app)
        .get('/api/audit-logs')
        .set('Authorization', `Bearer ${tech1.accessToken}`);
      expect(techRes.status).toBe(403);
    });

    it('filters by action, entityType, actorId and paginates for ADMIN', async () => {
      const assignAction = `DASH_TEST_TICKET_ASSIGN_${runId}`;

      const byActionRes = await request(app)
        .get('/api/audit-logs')
        .query({ action: assignAction })
        .set('Authorization', `Bearer ${admin.accessToken}`);

      expect(byActionRes.status).toBe(200);
      expect(byActionRes.body.meta.total).toBe(2);
      expect(byActionRes.body.data).toHaveLength(2);
      expect(byActionRes.body.data.every((item) => item.action === assignAction)).toBe(true);

      const byActorAndEntityRes = await request(app)
        .get('/api/audit-logs')
        .query({
          action: assignAction,
          entityType: 'Ticket',
          actorId: tech1.user.id,
        })
        .set('Authorization', `Bearer ${admin.accessToken}`);

      expect(byActorAndEntityRes.status).toBe(200);
      expect(byActorAndEntityRes.body.meta.total).toBe(1);
      expect(byActorAndEntityRes.body.data[0].actorId).toBe(tech1.user.id);
      expect(byActorAndEntityRes.body.data[0].entityType).toBe('Ticket');

      const page1Res = await request(app)
        .get('/api/audit-logs')
        .query({ action: assignAction, page: 1, limit: 1 })
        .set('Authorization', `Bearer ${admin.accessToken}`);

      expect(page1Res.status).toBe(200);
      expect(page1Res.body.data).toHaveLength(1);
      expect(page1Res.body.meta).toEqual({
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
      });

      const page2Res = await request(app)
        .get('/api/audit-logs')
        .query({ action: assignAction, page: 2, limit: 1 })
        .set('Authorization', `Bearer ${admin.accessToken}`);

      expect(page2Res.status).toBe(200);
      expect(page2Res.body.data).toHaveLength(1);
      expect(page2Res.body.data[0].id).not.toBe(page1Res.body.data[0].id);
    });

    it('returns 400 on invalid query parameters', async () => {
      const res = await request(app)
        .get('/api/audit-logs')
        .query({ actorId: 'not-a-uuid', page: 0 })
        .set('Authorization', `Bearer ${admin.accessToken}`);

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/docs & /api/docs.json', () => {
    it('serves Swagger UI HTML at GET /api/docs/ and OpenAPI 3.0 JSON at GET /api/docs.json', async () => {
      const uiRes = await request(app).get('/api/docs/');
      expect(uiRes.status).toBe(200);
      expect(uiRes.headers['content-type']).toMatch(/text\/html/);
      expect(uiRes.text.toLowerCase()).toContain('swagger');

      const specRes = await request(app).get('/api/docs.json');
      expect(specRes.status).toBe(200);
      expect(specRes.body.openapi).toMatch(/^3\.0\./);

      const expectedPaths = [
        '/api/health',
        '/api/auth/register',
        '/api/auth/login',
        '/api/auth/refresh',
        '/api/auth/logout',
        '/api/auth/forgot-password',
        '/api/auth/reset-password',
        '/api/auth/me',
        '/api/users',
        '/api/users/technicians',
        '/api/users/{id}',
        '/api/users/{id}/status',
        '/api/departments',
        '/api/departments/{id}',
        '/api/categories',
        '/api/categories/{id}',
        '/api/tickets',
        '/api/tickets/{id}',
        '/api/tickets/{id}/status',
        '/api/tickets/{id}/priority',
        '/api/tickets/{id}/assign',
        '/api/tickets/{id}/claim',
        '/api/tickets/{id}/comments',
        '/api/tickets/{id}/attachments',
        '/api/attachments/{attachmentId}/download',
        '/api/dashboard/summary',
        '/api/audit-logs',
      ];

      for (const routePath of expectedPaths) {
        expect(specRes.body.paths).toHaveProperty(routePath);
      }
    });
  });
});
