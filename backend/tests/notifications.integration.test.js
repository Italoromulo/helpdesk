import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('Notifications integration tests (/api/notifications)', () => {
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

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    category = await prisma.category.create({
      data: { name: `Notif Cat ${suffix}`, description: 'Cat for notifications' },
    });

    [adminUser, techUser, employeeUser] = await Promise.all([
      prisma.user.create({
        data: {
          name: 'Notif Admin',
          email: `notif-admin-${suffix}@test.local`,
          passwordHash,
          role: 'ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'Notif Tech',
          email: `notif-tech-${suffix}@test.local`,
          passwordHash,
          role: 'TECHNICIAN',
        },
      }),
      prisma.user.create({
        data: {
          name: 'Notif Employee',
          email: `notif-emp-${suffix}@test.local`,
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
    await prisma.notification.deleteMany({
      where: { userId: { in: [adminUser.id, techUser.id, employeeUser.id] } },
    });
    await prisma.notificationPreference.deleteMany({
      where: { userId: { in: [adminUser.id, techUser.id, employeeUser.id] } },
    });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, employeeUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, employeeUser.id] } },
    });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.$disconnect();
  });

  it('creates notifications on ticket lifecycle and NEVER sends internal notes to EMPLOYEE', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        title: `Notif Ticket ${suffix}`,
        description: 'Testing notifications',
        categoryId: category.id,
        priority: 'HIGH',
      });
    expect(createRes.status).toBe(201);
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    // Admin and active Technicians received TICKET_CREATED
    const [adminNotifs, techCreatedNotifs] = await Promise.all([
      request(app)
        .get('/api/notifications?unreadOnly=true')
        .set('Authorization', `Bearer ${adminToken}`),
      request(app)
        .get('/api/notifications?unreadOnly=true')
        .set('Authorization', `Bearer ${techToken}`),
    ]);
    expect(adminNotifs.status).toBe(200);
    expect(
      adminNotifs.body.data.some((n) => n.ticketId === ticket.id && n.type === 'TICKET_CREATED')
    ).toBe(true);
    expect(techCreatedNotifs.status).toBe(200);
    expect(
      techCreatedNotifs.body.data.some(
        (n) => n.ticketId === ticket.id && n.type === 'TICKET_CREATED'
      )
    ).toBe(true);

    // Tech claims ticket -> Employee receives TICKET_CLAIMED
    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${techToken}`);

    // Tech posts internal note -> Employee MUST NOT receive notification or secret content
    await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ content: 'SEGREDO INTERNO DO TECNICO', isInternal: true });

    // Tech posts public comment -> Employee receives TICKET_COMMENT_ADDED
    await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ content: 'Resposta pública ao colaborador', isInternal: false });

    const empNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empNotifs.status).toBe(200);

    const texts = empNotifs.body.data.map((n) => `${n.title} ${n.message}`).join(' ');
    expect(texts).not.toContain('SEGREDO INTERNO DO TECNICO');
    expect(
      empNotifs.body.data.some((n) => n.ticketId === ticket.id && n.type === 'TICKET_CLAIMED')
    ).toBe(true);
    expect(
      empNotifs.body.data.some(
        (n) => n.ticketId === ticket.id && n.type === 'TICKET_COMMENT_ADDED'
      )
    ).toBe(true);

    // Tech cannot mark Employee's notification as read (403)
    const empNotifId = empNotifs.body.data[0].id;
    const forbiddenRead = await request(app)
      .patch(`/api/notifications/${empNotifId}/read`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(forbiddenRead.status).toBe(403);

    // Employee marks one as read and then marks all as read
    const readOne = await request(app)
      .patch(`/api/notifications/${empNotifId}/read`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(readOne.status).toBe(200);
    expect(readOne.body.data.readAt).toBeTruthy();

    const readAll = await request(app)
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(readAll.status).toBe(200);

    const unreadCount = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(unreadCount.status).toBe(200);
    expect(unreadCount.body.unreadCount).toBe(0);
  });

  it('respects user notification preferences and deduplicates SLA breach alerts', async () => {
    // Employee disables comment notifications
    const prefRes = await request(app)
      .put('/api/notifications/preferences')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ notifyOnComments: false });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.data.notifyOnComments).toBe(false);

    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        title: `Notif Pref & SLA ${suffix}`,
        description: 'Testing prefs and SLA dedupe',
        categoryId: category.id,
        priority: 'CRITICAL',
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${techToken}`);

    await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ content: 'Comentário com preferência desativada', isInternal: false });

    const empNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(
      empNotifs.body.data.some(
        (n) => n.ticketId === ticket.id && n.type === 'TICKET_COMMENT_ADDED'
      )
    ).toBe(false);

    // Force SLA breach and trigger GET /:id twice -> SLA_BREACHED notification created only ONCE per recipient
    const past = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { firstResponseDueAt: past, resolutionDueAt: past },
    });

    await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    const techNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${techToken}`);
    const breachNotifs = techNotifs.body.data.filter(
      (n) => n.ticketId === ticket.id && n.type === 'SLA_BREACHED'
    );
    expect(breachNotifs).toHaveLength(1);
  });
});
