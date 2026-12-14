import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { formatWebhookPayload } from '../src/modules/webhooks/webhooks.service.js';

describe('Webhook Templates/Test, Category Default Tasks, Onboarding Batch & LGPD', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let targetEmp;
  let adminToken;
  let empToken;
  let checklistCat;
  const createdTicketIds = [];
  const createdWebhookIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    adminUser = await prisma.user.create({
      data: {
        name: 'WTOL Admin',
        email: `wtol-admin-${suffix}@test.local`,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    targetEmp = await prisma.user.create({
      data: {
        name: 'WTOL Employee',
        email: `wtol-emp-${suffix}@test.local`,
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

    [adminToken, empToken] = await Promise.all([
      login(adminUser.email),
      login(targetEmp.email),
    ]);
  });

  afterAll(async () => {
    await prisma.ticketRelation.deleteMany({
      where: {
        OR: [
          { sourceTicket: { requesterId: { in: [adminUser.id, targetEmp.id] } } },
          { targetTicket: { requesterId: { in: [adminUser.id, targetEmp.id] } } },
        ],
      },
    });
    await prisma.ticketTask.deleteMany({
      where: { ticket: { requesterId: { in: [adminUser.id, targetEmp.id] } } },
    });
    await prisma.ticketHistory.deleteMany({
      where: { ticket: { requesterId: { in: [adminUser.id, targetEmp.id] } } },
    });
    await prisma.ticket.deleteMany({
      where: { requesterId: { in: [adminUser.id, targetEmp.id] } },
    });
    if (checklistCat) {
      await prisma.category.delete({ where: { id: checklistCat.id } });
    }
    if (createdWebhookIds.length) {
      await prisma.webhookDelivery.deleteMany({ where: { webhookId: { in: createdWebhookIds } } });
      await prisma.webhookEndpoint.deleteMany({ where: { id: { in: createdWebhookIds } } });
    }
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, targetEmp.id] } },
    });
    await prisma.refreshToken.deleteMany({
      where: { userId: { in: [adminUser.id, targetEmp.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, targetEmp.id] } },
    });
  });

  it('formats Slack/Discord/Teams payloads and runs manual POST /api/webhooks/:id/test', async () => {
    const slackPayload = formatWebhookPayload('SLACK', 'TICKET_CREATED', {
      protocol: 'SD-2026-00099',
      title: 'Erro VPN',
    });
    expect(slackPayload.blocks).toBeDefined();

    const discordPayload = formatWebhookPayload('DISCORD', 'TICKET_CREATED', {
      protocol: 'SD-2026-00099',
      title: 'Erro VPN',
    });
    expect(discordPayload.embeds).toHaveLength(1);

    const teamsPayload = formatWebhookPayload('TEAMS', 'TICKET_CREATED', {
      protocol: 'SD-2026-00099',
      title: 'Erro VPN',
    });
    expect(teamsPayload['@type']).toBe('MessageCard');

    const createWh = await request(app)
      .post('/api/webhooks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Slack TI ${suffix}`,
        url: 'https://hooks.slack.com/services/T00/B00/XXX',
        format: 'SLACK',
        events: ['TICKET_CREATED'],
      });
    expect(createWh.status).toBe(201);
    expect(createWh.body.data.format).toBe('SLACK');
    createdWebhookIds.push(createWh.body.data.id);

    const empTest = await request(app)
      .post(`/api/webhooks/${createWh.body.data.id}/test`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(empTest.status).toBe(403);

    const testRes = await request(app)
      .post(`/api/webhooks/${createWh.body.data.id}/test`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(testRes.status).toBe(200);
    expect(testRes.body.data.success).toBe(true);
    expect(testRes.body.data.formattedPayload.blocks).toBeDefined();
  });

  it('auto-creates default TicketTask checklist items from Category.defaultTasks on ticket creation', async () => {
    const catRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Checklist Cat ${suffix}`,
        defaultTasks: ['Validar patrimônio', 'Instalar antivírus', 'Testar VPN'],
      });
    expect(catRes.status).toBe(201);
    checklistCat = catRes.body.category || catRes.body.data;

    const ticketRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'Solicitação com checklist automático',
        description: 'Teste de criação automática de tarefas da categoria.',
        categoryId: checklistCat.id,
        priority: 'MEDIUM',
      });
    expect(ticketRes.status).toBe(201);
    createdTicketIds.push(ticketRes.body.ticket.id);

    const tasks = await prisma.ticketTask.findMany({
      where: { ticketId: ticketRes.body.ticket.id },
      orderBy: { position: 'asc' },
    });
    expect(tasks.map((t) => t.title)).toEqual([
      'Validar patrimônio',
      'Instalar antivírus',
      'Testar VPN',
    ]);
  });

  it('creates linked Onboarding ticket batch via POST /api/tickets/lifecycle-batch (ADMIN only)', async () => {
    const empForbidden = await request(app)
      .post('/api/tickets/lifecycle-batch')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'ONBOARDING',
        employeeName: 'Novo Colaborador',
        employeeEmail: `novo-${suffix}@empresa.local`,
      });
    expect(empForbidden.status).toBe(403);

    const batchRes = await request(app)
      .post('/api/tickets/lifecycle-batch')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        type: 'ONBOARDING',
        employeeName: 'Maria Onboarding',
        employeeEmail: `maria-${suffix}@empresa.local`,
        departmentName: 'TI',
        items: ['EMAIL', 'ACCESS', 'HARDWARE'],
      });
    expect(batchRes.status).toBe(201);
    expect(batchRes.body.data.tickets).toHaveLength(3);

    batchRes.body.data.tickets.forEach((t) => createdTicketIds.push(t.id));

    const relations = await prisma.ticketRelation.findMany({
      where: { sourceTicketId: batchRes.body.data.tickets[0].id },
    });
    expect(relations).toHaveLength(2);
  });

  it('exports LGPD user data and anonymizes user PII while preserving historical tickets', async () => {
    const exportRes = await request(app)
      .get(`/api/users/${targetEmp.id}/gdpr-export`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.body.data.user.email).toBe(targetEmp.email);
    expect(exportRes.body.data.ticketsRequested.length).toBeGreaterThanOrEqual(1);

    const selfAnon = await request(app)
      .post(`/api/users/${adminUser.id}/anonymize`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(selfAnon.status).toBe(400);

    const anonRes = await request(app)
      .post(`/api/users/${targetEmp.id}/anonymize`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(anonRes.status).toBe(200);
    expect(anonRes.body.user.name).toBe('Usuário Anonimizado');
    expect(anonRes.body.user.email).toMatch(/@anonymized\.local$/);
    expect(anonRes.body.user.active).toBe(false);

    const secondAnon = await request(app)
      .post(`/api/users/${targetEmp.id}/anonymize`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(secondAnon.status).toBe(400);
  });
});
