import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('QA Cycle 2 Security & Data Integrity Regression Tests', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let empUser;
  let adminToken;
  let techToken;
  let empToken;
  let category;
  const createdTicketIds = [];
  const createdLicenseIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);
    category = await prisma.category.findFirst({ where: { active: true } });

    adminUser = await prisma.user.create({
      data: {
        name: 'QA2 Admin',
        email: `qa2-admin-${suffix}@test.local`,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    techUser = await prisma.user.create({
      data: {
        name: 'QA2 Tech',
        email: `qa2-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    empUser = await prisma.user.create({
      data: {
        name: 'QA2 Emp',
        email: `qa2-emp-${suffix}@test.local`,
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

    adminToken = await login(adminUser.email);
    techToken = await login(techUser.email);
    empToken = await login(empUser.email);
  });

  afterAll(async () => {
    await prisma.ticketHistory.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    await prisma.softwareLicense.deleteMany({ where: { id: { in: createdLicenseIds } } });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
  });

  it('BUG-08: blocks merging a ticket into a CANCELLED or CLOSED target ticket', async () => {
    const t1 = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: `Target Cancelled ${suffix}`,
        description: 'Target',
        categoryId: category.id,
      });
    const t2 = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: `Source Open ${suffix}`,
        description: 'Source',
        categoryId: category.id,
      });
    const targetId = t1.body.ticket.id;
    const sourceId = t2.body.ticket.id;
    createdTicketIds.push(targetId, sourceId);

    // Cancel target
    await request(app)
      .patch(`/api/tickets/${targetId}/status`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ status: 'CANCELLED' });

    const mergeRes = await request(app)
      .post(`/api/tickets/${sourceId}/merge`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ targetTicketId: targetId });
    expect(mergeRes.status).toBe(400);
  });

  it('BUG-09: blocks SSRF webhook URLs targeting localhost or cloud metadata IPs', async () => {
    const metadataRes = await request(app)
      .post('/api/webhooks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'SSRF Metadata',
        url: 'http://169.254.169.254/latest/meta-data/',
        events: ['TICKET_CREATED'],
      });
    expect(metadataRes.status).toBe(400);

    const localhostRes = await request(app)
      .post('/api/webhooks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'SSRF Localhost',
        url: 'http://127.0.0.1:3002/api/health',
        events: ['TICKET_CREATED'],
      });
    expect(localhostRes.status).toBe(400);
  });

  it('BUG-10: prevents updating SoftwareLicense usedSeats above totalSeats', async () => {
    const licRes = await request(app)
      .post('/api/licenses')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        name: `License ${suffix}`,
        totalSeats: 5,
        usedSeats: 2,
      });
    expect(licRes.status).toBe(201);
    const licId = licRes.body.data.id;
    createdLicenseIds.push(licId);

    const badPatch = await request(app)
      .patch(`/api/licenses/${licId}`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ usedSeats: 10 });
    expect(badPatch.status).toBe(400);
  });

  it('BUG-11: blocks adding checklist tasks on CANCELLED or CLOSED tickets', async () => {
    const tRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: `Task Closed Guard ${suffix}`,
        description: 'Test task guard',
        categoryId: category.id,
      });
    const ticketId = tRes.body.ticket.id;
    createdTicketIds.push(ticketId);

    await request(app)
      .patch(`/api/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ status: 'CANCELLED' });

    const addTask = await request(app)
      .post(`/api/tickets/${ticketId}/tasks`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ title: 'Etapa após encerramento' });
    expect(addTask.status).toBe(400);
  });
});
