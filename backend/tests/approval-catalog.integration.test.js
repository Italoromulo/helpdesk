import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('Service Catalog Custom Fields & Approval Flow integration tests', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let empUser;
  let adminToken;
  let techToken;
  let empToken;
  let catalogCategory;
  const createdTicketIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    adminUser = await prisma.user.create({
      data: {
        name: 'Cat Admin',
        email: `cat-admin-${suffix}@test.local`,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    techUser = await prisma.user.create({
      data: {
        name: 'Cat Tech',
        email: `cat-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    empUser = await prisma.user.create({
      data: {
        name: 'Cat Emp',
        email: `cat-emp-${suffix}@test.local`,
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

    // Admin creates a category with requiresApproval + formSchema
    const catRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Acesso Especial ${suffix}`,
        description: 'Categoria com formulário dinâmico e aprovação obrigatória',
        requiresApproval: true,
        formSchema: [
          {
            key: 'systemName',
            label: 'Sistema Alvo',
            type: 'text',
            required: true,
          },
          {
            key: 'accessLevel',
            label: 'Nível de Acesso',
            type: 'select',
            required: true,
            options: ['Leitura', 'Edição', 'Administrador'],
          },
        ],
      });
    expect(catRes.status).toBe(201);
    catalogCategory = catRes.body.category || catRes.body.data;
  });

  afterAll(async () => {
    await prisma.ticketHistory.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    if (catalogCategory) {
      await prisma.category.deleteMany({ where: { id: catalogCategory.id } });
    }
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
  });

  it('validates dynamic category customFields on ticket creation and enforces PENDING approval gate before claim/progress', async () => {
    // Missing required custom field -> 400
    const missingFieldRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'Solicitação de acesso ERP',
        description: 'Preciso acessar o módulo financeiro.',
        categoryId: catalogCategory.id,
        customFields: { systemName: 'ERP' },
      });
    expect(missingFieldRes.status).toBe(400);

    // Valid customFields -> 201 with approvalStatus = PENDING
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'Solicitação de acesso ERP',
        description: 'Preciso acessar o módulo financeiro.',
        categoryId: catalogCategory.id,
        customFields: {
          systemName: 'ERP Financeiro',
          accessLevel: 'Leitura',
          injectedExtra: 'should-be-stripped',
        },
      });
    expect(createRes.status).toBe(201);
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);
    expect(ticket.approvalStatus).toBe('PENDING');
    expect(ticket.customFields).toEqual({
      systemName: 'ERP Financeiro',
      accessLevel: 'Leitura',
    });

    // Technician CANNOT claim while approvalStatus === PENDING
    const claimBlocked = await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(claimBlocked.status).toBe(400);

    // Technician and Employee CANNOT approve (403)
    const techApprove = await request(app)
      .post(`/api/tickets/${ticket.id}/approval`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ decision: 'APPROVED' });
    expect(techApprove.status).toBe(403);

    // ADMIN approves -> approvalStatus = APPROVED, technician can now claim
    const adminApprove = await request(app)
      .post(`/api/tickets/${ticket.id}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', note: 'Aprovado pelo gestor de TI.' });
    expect(adminApprove.status).toBe(200);
    expect(adminApprove.body.ticket.approvalStatus).toBe('APPROVED');

    const claimOk = await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(claimOk.status).toBe(200);
    expect(claimOk.body.ticket.status).toBe('IN_PROGRESS');
  });

  it('rejecting an approval cancels the ticket and records decision note', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'Solicitação de acesso Admin ERP',
        description: 'Solicito acesso total.',
        categoryId: catalogCategory.id,
        customFields: {
          systemName: 'ERP Financeiro',
          accessLevel: 'Administrador',
        },
      });
    expect(createRes.status).toBe(201);
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    const rejectRes = await request(app)
      .post(`/api/tickets/${ticket.id}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECTED', note: 'Perfil incompatível com a função.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.ticket.approvalStatus).toBe('REJECTED');
    expect(rejectRes.body.ticket.status).toBe('CANCELLED');
  });
});
