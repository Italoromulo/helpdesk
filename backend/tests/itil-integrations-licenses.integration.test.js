import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('ITIL Problems, Status Page, Tasks, Webhooks, Inbound Email & Licenses tests', () => {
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
  const createdProblemIds = [];
  const createdServiceIds = [];
  const createdWebhookIds = [];
  const createdLicenseIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);
    category = await prisma.category.findFirst({ where: { active: true } });

    adminUser = await prisma.user.create({
      data: {
        name: 'ITIL Admin',
        email: `itil-admin-${suffix}@test.local`,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    techUser = await prisma.user.create({
      data: {
        name: 'ITIL Tech',
        email: `itil-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    empUser = await prisma.user.create({
      data: {
        name: 'ITIL Emp',
        email: `itil-emp-${suffix}@test.local`,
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
    await prisma.problemRecord.deleteMany({ where: { id: { in: createdProblemIds } } });
    await prisma.serviceComponent.deleteMany({ where: { id: { in: createdServiceIds } } });
    await prisma.webhookEndpoint.deleteMany({ where: { id: { in: createdWebhookIds } } });
    await prisma.softwareLicense.deleteMany({ where: { id: { in: createdLicenseIds } } });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
  });

  it('manages ticket checklist tasks and exposes them on ticket detail', async () => {
    const tRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: `Onboarding ${suffix}`,
        description: 'Setup completo de estação.',
        categoryId: category.id,
      });
    const ticketId = tRes.body.ticket.id;
    createdTicketIds.push(ticketId);

    // EMPLOYEE cannot add tasks
    const empAdd = await request(app)
      .post(`/api/tickets/${ticketId}/tasks`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ title: 'Criar conta' });
    expect(empAdd.status).toBe(403);

    // TECHNICIAN adds and completes task
    const addRes = await request(app)
      .post(`/api/tickets/${ticketId}/tasks`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ title: 'Criar conta de e-mail' });
    expect(addRes.status).toBe(201);
    const taskId = addRes.body.data.id;

    const patchRes = await request(app)
      .patch(`/api/tickets/${ticketId}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ done: true });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.done).toBe(true);

    const detail = await request(app)
      .get(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(detail.body.ticket.tasks).toHaveLength(1);
    expect(detail.body.ticket.tasks[0].done).toBe(true);
  });

  it('manages Service Status Page and ITIL Problems with RBAC', async () => {
    // EMPLOYEE cannot create service or problem
    const empSvc = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ name: `Svc ${suffix}` });
    expect(empSvc.status).toBe(403);

    const empPrb = await request(app)
      .get('/api/problems')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empPrb.status).toBe(403);

    // TECHNICIAN creates service and updates status; EMPLOYEE can read
    const svcRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ name: `Portal ${suffix}`, status: 'DEGRADED' });
    expect(svcRes.status).toBe(201);
    createdServiceIds.push(svcRes.body.data.id);

    const empReadSvc = await request(app)
      .get('/api/services')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empReadSvc.status).toBe(200);
    expect(empReadSvc.body.data.some((s) => s.id === svcRes.body.data.id)).toBe(true);

    // TECHNICIAN creates ITIL problem
    const prbRes = await request(app)
      .post('/api/problems')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        title: `Instabilidade DNS ${suffix}`,
        description: 'Vários chamados de queda intermitente.',
        workaround: 'Alternar para DNS secundário.',
      });
    expect(prbRes.status).toBe(201);
    expect(prbRes.body.data.code).toMatch(/^PRB-/);
    createdProblemIds.push(prbRes.body.data.id);
  });

  it('manages Webhooks (ADMIN), Inbound Email-to-Ticket, and Software Licenses', async () => {
    // TECHNICIAN cannot manage webhooks
    const techWh = await request(app)
      .get('/api/webhooks')
      .set('Authorization', `Bearer ${techToken}`);
    expect(techWh.status).toBe(403);

    const whRes = await request(app)
      .post('/api/webhooks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Slack TI ${suffix}`,
        url: 'https://hooks.example.com/services/test',
        events: ['TICKET_CREATED', 'SLA_BREACHED'],
      });
    expect(whRes.status).toBe(201);
    createdWebhookIds.push(whRes.body.data.id);

    // Inbound Email creates a new ticket and appends comment when protocol is in subject
    const emailNew = await request(app)
      .post('/api/integrations/inbound-email')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromEmail: empUser.email,
        subject: `Erro no ERP ${suffix}`,
        body: 'Não consigo emitir nota fiscal.',
        categoryId: category.id,
      });
    expect(emailNew.status).toBe(201);
    expect(emailNew.body.mode).toBe('ticket_created');
    const createdTicket = emailNew.body.ticket;
    createdTicketIds.push(createdTicket.id);

    const emailReply = await request(app)
      .post('/api/integrations/inbound-email')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromEmail: empUser.email,
        subject: `Re: [${createdTicket.protocol}] Erro no ERP`,
        body: 'Segue detalhe adicional enviado por e-mail.',
      });
    expect(emailReply.status).toBe(200);
    expect(emailReply.body.mode).toBe('comment_added');

    // Software Licenses
    const licRes = await request(app)
      .post('/api/licenses')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        name: `JetBrains All Products ${suffix}`,
        vendor: 'JetBrains',
        totalSeats: 15,
        usedSeats: 12,
      });
    expect(licRes.status).toBe(201);
    createdLicenseIds.push(licRes.body.data.id);
  });
});
