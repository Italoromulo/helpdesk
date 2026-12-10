import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('Ticket Automations integration tests (/api/automations)', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let empUser;
  let adminToken;
  let techToken;
  let empToken;
  let category;
  const createdRuleIds = [];
  const createdTicketIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    category = await prisma.category.create({
      data: { name: `Auto Cat ${suffix}`, active: true },
    });

    adminUser = await prisma.user.create({
      data: {
        name: 'Auto Admin',
        email: `auto-admin-${suffix}@test.local`,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    techUser = await prisma.user.create({
      data: {
        name: 'Auto Tech',
        email: `auto-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    empUser = await prisma.user.create({
      data: {
        name: 'Auto Emp',
        email: `auto-emp-${suffix}@test.local`,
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
    await prisma.ticket.deleteMany({ where: { categoryId: category.id } });
    await prisma.automationRule.deleteMany({ where: { id: { in: createdRuleIds } } });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
  });

  it('enforces ADMIN-only rule management and executes TICKET_CREATED rules (assign + priority + notify)', async () => {
    // TECHNICIAN and EMPLOYEE cannot manage rules
    const techForbidden = await request(app)
      .get('/api/automations')
      .set('Authorization', `Bearer ${techToken}`);
    expect(techForbidden.status).toBe(403);

    const empForbidden = await request(app)
      .post('/api/automations')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        name: 'Invalid',
        trigger: 'TICKET_CREATED',
        actionType: 'NOTIFY_ADMINS',
      });
    expect(empForbidden.status).toBe(403);

    // ADMIN creates rule 1: keyword "servidor" -> SET_PRIORITY CRITICAL
    const rule1Res = await request(app)
      .post('/api/automations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Elevar servidor ${suffix}`,
        trigger: 'TICKET_CREATED',
        conditionCategoryId: category.id,
        conditionKeyword: 'servidor',
        actionType: 'SET_PRIORITY',
        actionPriority: 'CRITICAL',
        priorityOrder: 10,
      });
    expect(rule1Res.status).toBe(201);
    createdRuleIds.push(rule1Res.body.data.id);

    // ADMIN creates rule 2: category match -> ASSIGN_TECHNICIAN techUser
    const rule2Res = await request(app)
      .post('/api/automations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Atribuir categoria ${suffix}`,
        trigger: 'TICKET_CREATED',
        conditionCategoryId: category.id,
        actionType: 'ASSIGN_TECHNICIAN',
        actionTechnicianId: techUser.id,
        priorityOrder: 20,
      });
    expect(rule2Res.status).toBe(201);
    createdRuleIds.push(rule2Res.body.data.id);

    // Employee creates ticket matching both rules
    const ticketRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'Servidor de arquivos indisponível',
        description: 'Ninguém consegue acessar o servidor compartilhado.',
        categoryId: category.id,
        priority: 'LOW',
      });
    expect(ticketRes.status).toBe(201);
    const ticketId = ticketRes.body.ticket.id;
    createdTicketIds.push(ticketId);

    // Verify ticket was updated by both rules
    const detail = await request(app)
      .get(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.ticket.priority).toBe('CRITICAL');
    expect(detail.body.ticket.technicianId).toBe(techUser.id);
    expect(detail.body.ticket.status).toBe('IN_PROGRESS');

    // Verify execution logs
    const logsRes = await request(app)
      .get('/api/automations/executions')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    const ticketLogs = logsRes.body.data.filter((l) => l.ticketId === ticketId);
    expect(ticketLogs).toHaveLength(2);
  });

  it('executes SLA_BREACHED escalation rule once without duplicate execution', async () => {
    const ruleRes = await request(app)
      .post('/api/automations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Escalar SLA violado ${suffix}`,
        trigger: 'SLA_BREACHED',
        conditionCategoryId: category.id,
        actionType: 'ESCALATE_PRIORITY',
        priorityOrder: 10,
      });
    expect(ruleRes.status).toBe(201);
    const ruleId = ruleRes.body.data.id;
    createdRuleIds.push(ruleId);

    // Create a ticket with past resolutionDueAt to simulate SLA breach
    const ticketRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: 'Impressora travada',
        description: 'Aguardando verificação.',
        categoryId: category.id,
        priority: 'LOW',
      });
    const ticketId = ticketRes.body.ticket.id;
    createdTicketIds.push(ticketId);

    await prisma.ticket.update({
      where: { id: ticketId },
      data: {
        createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
        firstResponseDueAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        resolutionDueAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
      },
    });

    // Run SLA automation sweep twice -> must execute ruleId only once!
    const run1 = await request(app)
      .post('/api/automations/run-sla-check')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(run1.status).toBe(200);
    expect(run1.body.executedCount).toBeGreaterThanOrEqual(1);

    const afterRun1 = await prisma.ticket.findUnique({ where: { id: ticketId } });
    expect(['MEDIUM', 'HIGH']).toContain(afterRun1.priority);

    const run2 = await request(app)
      .post('/api/automations/run-sla-check')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(run2.status).toBe(200);

    const afterRun2 = await prisma.ticket.findUnique({ where: { id: ticketId } });
    // Priority must NOT escalate again on second run
    expect(afterRun2.priority).toBe(afterRun1.priority);

    const execLogs = await prisma.automationExecutionLog.findMany({
      where: { ruleId, ticketId, trigger: 'SLA_BREACHED' },
    });
    expect(execLogs).toHaveLength(1);
  });
});
