import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('Advanced Reports & Export integration tests (/api/reports)', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let empUser;
  let adminToken;
  let techToken;
  let department;
  let category;
  const createdTicketIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    department = await prisma.department.create({
      data: { name: `Rep Dept ${suffix}` },
    });
    category = await prisma.category.create({
      data: { name: `Rep Cat ${suffix}` },
    });

    [adminUser, techUser, empUser] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Rep Admin',
          email: `rep-admin-${suffix}@test.local`,
          passwordHash,
          role: 'ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'Rep Tech',
          email: `rep-tech-${suffix}@test.local`,
          passwordHash,
          role: 'TECHNICIAN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'Rep Emp',
          email: `rep-emp-${suffix}@test.local`,
          passwordHash,
          role: 'EMPLOYEE',
          departmentId: department.id,
        },
      }),
    ]);

    const [adminRes, techRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: adminUser.email, password: 'Test@1234' }),
      request(app).post('/api/auth/login').send({ email: techUser.email, password: 'Test@1234' }),
    ]);
    adminToken = adminRes.body.accessToken;
    techToken = techRes.body.accessToken;

    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 3600000);
    const oneHourAgo = new Date(now.getTime() - 1 * 3600000);

    const t1 = await prisma.ticket.create({
      data: {
        protocol: `SD-REP-${suffix}-1`,
        title: 'Report Resolved Ticket',
        description: 'Desc 1',
        status: 'RESOLVED',
        priority: 'HIGH',
        categoryId: category.id,
        requesterId: empUser.id,
        technicianId: techUser.id,
        createdAt: twoHoursAgo,
        firstResponseAt: oneHourAgo,
        resolvedAt: now,
        firstResponseDueAt: now,
        resolutionDueAt: new Date(now.getTime() + 3600000),
      },
    });
    createdTicketIds.push(t1.id);

    await prisma.ticketRating.create({
      data: {
        ticketId: t1.id,
        resolutionCycle: 1,
        requesterId: empUser.id,
        technicianId: techUser.id,
        score: 5,
        comment: 'Ótimo suporte',
      },
    });
  });

  afterAll(async () => {
    if (createdTicketIds.length > 0) {
      await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    }
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.department.deleteMany({ where: { id: department.id } });
    await prisma.$disconnect();
  });

  it('rejects non-ADMIN users on /api/reports and /api/reports/export (403)', async () => {
    const res1 = await request(app)
      .get('/api/reports')
      .set('Authorization', `Bearer ${techToken}`);
    expect(res1.status).toBe(403);

    const res2 = await request(app)
      .get('/api/reports/export?format=csv')
      .set('Authorization', `Bearer ${techToken}`);
    expect(res2.status).toBe(403);
  });

  it('returns filtered analytics summary, department/category/timeline breakdowns, and technician CSAT', async () => {
    const res = await request(app)
      .get(`/api/reports?departmentId=${department.id}&categoryId=${category.id}&slaStatus=MET`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    const report = res.body.data;
    expect(report.summary.totalTickets).toBe(1);
    expect(report.summary.resolvedTickets).toBe(1);
    expect(report.summary.avgFirstResponseHours).toBe(1);
    expect(report.summary.avgResolutionHours).toBe(2);
    expect(report.summary.avgCsatScore).toBe(5);
    expect(report.summary.slaComplianceRate).toBe(100);
    expect(report.byDepartment).toEqual([
      expect.objectContaining({ departmentId: department.id, departmentName: department.name, count: 1 }),
    ]);
    expect(report.byCategory).toEqual([
      expect.objectContaining({ categoryId: category.id, categoryName: category.name, count: 1 }),
    ]);
    expect(report.timeline.length).toBeGreaterThanOrEqual(1);
    expect(report.tickets).toHaveLength(1);
  });

  it('exports filtered report in CSV and XLSX formats', async () => {
    const csvRes = await request(app)
      .get(`/api/reports/export?format=csv&departmentId=${department.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.headers['content-disposition']).toContain('attachment');
    expect(csvRes.text).toContain(`SD-REP-${suffix}-1`);

    const xlsxRes = await request(app)
      .get(`/api/reports/export?format=xlsx&departmentId=${department.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(xlsxRes.headers['content-disposition']).toContain('.xlsx');
    // XLSX is a ZIP archive starting with PK\x03\x04
    expect(xlsxRes.body.subarray(0, 2).toString('utf8')).toBe('PK');
  });
});
