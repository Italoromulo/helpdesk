import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('Changes ITIL, Asset Custody, Tech Availability, Dept Approver & Webhook Deliveries', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let deptManager;
  let empUser;
  let adminToken;
  let techToken;
  let managerToken;
  let empToken;
  let dept;
  let approvalCat;
  const createdTicketIds = [];
  const createdAssetIds = [];
  const createdChangeIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    adminUser = await prisma.user.create({
      data: {
        name: 'Ext Admin',
        email: `ext-admin-${suffix}@test.local`,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    techUser = await prisma.user.create({
      data: {
        name: 'Ext Tech',
        email: `ext-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    deptManager = await prisma.user.create({
      data: {
        name: 'Ext Manager',
        email: `ext-mgr-${suffix}@test.local`,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });

    dept = await prisma.department.create({
      data: {
        name: `Ext Dept ${suffix}`,
        active: true,
        approverId: deptManager.id,
      },
    });

    empUser = await prisma.user.create({
      data: {
        name: 'Ext Emp',
        email: `ext-emp-${suffix}@test.local`,
        passwordHash,
        role: 'EMPLOYEE',
        departmentId: dept.id,
        active: true,
      },
    });

    approvalCat = await prisma.category.create({
      data: {
        name: `Ext Approval Cat ${suffix}`,
        active: true,
        requiresApproval: true,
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
    managerToken = await login(deptManager.email);
    empToken = await login(empUser.email);
  });

  afterAll(async () => {
    await prisma.ticketHistory.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, deptManager.id, empUser.id] } },
    });
    await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    await prisma.asset.deleteMany({ where: { id: { in: createdAssetIds } } });
    await prisma.changeRequest.deleteMany({ where: { id: { in: createdChangeIds } } });
    await prisma.category.deleteMany({ where: { id: approvalCat.id } });
    await prisma.department.deleteMany({ where: { id: dept.id } });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, deptManager.id, empUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, deptManager.id, empUser.id] } },
    });
  });

  it('allows department approver (non-ADMIN) to approve a PENDING ticket from their department', async () => {
    const tRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: `Acesso departamento ${suffix}`,
        description: 'Preciso de acesso.',
        categoryId: approvalCat.id,
      });
    expect(tRes.status).toBe(201);
    const ticketId = tRes.body.ticket.id;
    createdTicketIds.push(ticketId);
    expect(tRes.body.ticket.approvalStatus).toBe('PENDING');

    // Requester cannot approve their own ticket
    const selfApprove = await request(app)
      .post(`/api/tickets/${ticketId}/approval`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ decision: 'APPROVED' });
    expect(selfApprove.status).toBe(403);

    // Department manager CAN approve
    const mgrApprove = await request(app)
      .post(`/api/tickets/${ticketId}/approval`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ decision: 'APPROVED', note: 'Aprovado pela gestora da área.' });
    expect(mgrApprove.status).toBe(200);
    expect(mgrApprove.body.ticket.approvalStatus).toBe('APPROVED');
  });

  it('records digital custody acceptance on assigned asset and blocks non-assignee', async () => {
    const aRes = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        name: `MacBook Pro ${suffix}`,
        type: 'NOTEBOOK',
        assetTag: `PAT-CUST-${suffix}`,
        assignedToId: empUser.id,
      });
    expect(aRes.status).toBe(201);
    const assetId = aRes.body.data.id;
    createdAssetIds.push(assetId);

    const badAccept = await request(app)
      .post(`/api/assets/${assetId}/accept-custody`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(badAccept.status).toBe(403);

    const okAccept = await request(app)
      .post(`/api/assets/${assetId}/accept-custody`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(okAccept.status).toBe(200);
    expect(okAccept.body.data.custodyAcceptedAt).toBeTruthy();
  });

  it('schedules ITIL ChangeRequest, updates technician availability, and lists webhook deliveries', async () => {
    // Change Management
    const chgRes = await request(app)
      .post('/api/changes')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        title: `Atualização Firewall ${suffix}`,
        description: 'Aplicação de patch de segurança.',
        riskLevel: 'HIGH',
        rollbackPlan: 'Restaurar snapshot anterior.',
        scheduledStart: new Date(Date.now() + 3600_000).toISOString(),
        scheduledEnd: new Date(Date.now() + 7200_000).toISOString(),
      });
    expect(chgRes.status).toBe(201);
    expect(chgRes.body.data.code).toMatch(/^CHG-/);
    createdChangeIds.push(chgRes.body.data.id);

    const invalidPatch = await request(app)
      .patch(`/api/changes/${chgRes.body.data.id}`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        scheduledEnd: new Date(Date.now() - 3600_000).toISOString(),
      });
    expect(invalidPatch.status).toBe(400);
    expect(invalidPatch.body.error.code).toBe('INVALID_CHANGE_WINDOW');

    const missingPatch = await request(app)
      .patch('/api/changes/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ status: 'COMPLETED' });
    expect(missingPatch.status).toBe(404);

    // Technician availability
    const availRes = await request(app)
      .patch('/api/users/me/availability')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        isAvailable: false,
        onCallShift: 'Plantão Noturno 22h-06h',
      });
    expect(availRes.status).toBe(200);
    expect(availRes.body.user.isAvailable).toBe(false);
    expect(availRes.body.user.onCallShift).toBe('Plantão Noturno 22h-06h');

    // Webhook deliveries list (ADMIN)
    const delivRes = await request(app)
      .get('/api/webhooks/deliveries')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delivRes.status).toBe(200);
    expect(Array.isArray(delivRes.body.data)).toBe(true);
  });
});
