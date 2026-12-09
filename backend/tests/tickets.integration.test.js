import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';

describe('Tickets Integration Tests (/api/tickets)', () => {
  const app = createApp();
  const runId = Date.now();
  const createdUserIds = [];
  const createdCategoryIds = [];
  const createdTicketIds = [];

  const uniqueName = (prefix) =>
    `${prefix}-${runId}-${Math.random().toString(36).slice(2, 7)}`;
  const uniqueEmail = (prefix) => `${uniqueName(prefix)}@test.local`;

  async function createTestUser({ name, role = 'EMPLOYEE', active = true }) {
    const email = uniqueEmail(role.toLowerCase());
    const password = 'TestPassword123!';
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role,
        active,
      },
    });
    createdUserIds.push(user.id);

    let accessToken = null;
    if (active) {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email, password });
      accessToken = loginRes.body.accessToken;
    }

    return { user, accessToken };
  }

  let admin;
  let employee1;
  let employee2;
  let tech1;
  let tech2;
  let inactiveTech;
  let activeCategory;
  let inactiveCategory;

  beforeAll(async () => {
    await prisma.$connect();

    admin = await createTestUser({ name: 'Tickets Admin', role: 'ADMIN' });
    employee1 = await createTestUser({ name: 'Tickets Emp1', role: 'EMPLOYEE' });
    employee2 = await createTestUser({ name: 'Tickets Emp2', role: 'EMPLOYEE' });
    tech1 = await createTestUser({ name: 'Tickets Tech1', role: 'TECHNICIAN' });
    tech2 = await createTestUser({ name: 'Tickets Tech2', role: 'TECHNICIAN' });
    inactiveTech = await createTestUser({
      name: 'Tickets Inactive Tech',
      role: 'TECHNICIAN',
      active: false,
    });

    activeCategory = await prisma.category.create({
      data: { name: uniqueName('ActiveCat'), active: true },
    });
    createdCategoryIds.push(activeCategory.id);

    inactiveCategory = await prisma.category.create({
      data: { name: uniqueName('InactiveCat'), active: false },
    });
    createdCategoryIds.push(inactiveCategory.id);
  });

  afterAll(async () => {
    if (createdTicketIds.length > 0) {
      await prisma.ticketComment.deleteMany({
        where: { ticketId: { in: createdTicketIds } },
      });
      await prisma.ticketHistory.deleteMany({
        where: { ticketId: { in: createdTicketIds } },
      });
      await prisma.ticket.deleteMany({
        where: { id: { in: createdTicketIds } },
      });
    }

    const entityIds = [...createdTicketIds, ...createdUserIds, ...createdCategoryIds];
    if (entityIds.length > 0) {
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

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/tickets');
    expect(res.status).toBe(401);
  });

  it('POST /api/tickets creates a ticket with protocol SD-YYYY-NNNNN, CREATED history, and rejects inactive category', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'VPN connection drops every 10 minutes',
        description: 'Cannot stay connected to corporate VPN from home.',
        categoryId: activeCategory.id,
      });

    expect(createRes.status).toBe(201);
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    expect(ticket.protocol).toMatch(/^SD-\d{4}-\d{5,}$/);
    expect(ticket.status).toBe('OPEN');
    expect(ticket.priority).toBe('MEDIUM');
    expect(ticket.requesterId).toBe(employee1.user.id);

    const history = await prisma.ticketHistory.findMany({
      where: { ticketId: ticket.id },
    });
    expect(history).toHaveLength(1);
    expect(history[0].action).toBe('CREATED');
    expect(history[0].actorId).toBe(employee1.user.id);

    const inactiveRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'Should fail',
        description: 'Inactive category test',
        categoryId: inactiveCategory.id,
      });

    expect(inactiveRes.status).toBe(400);
  });

  it('GET /api/tickets scopes visibility by role and supports search, filters, sorting, and pagination', async () => {
    // Create tickets for emp1 and emp2
    const t1Res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: `Alpha Printer Jam ${runId}`,
        description: 'Printer on floor 2',
        categoryId: activeCategory.id,
        priority: 'CRITICAL',
      });
    const t1 = t1Res.body.ticket;
    createdTicketIds.push(t1.id);

    const t2Res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee2.accessToken}`)
      .send({
        title: `Beta Monitor Flicker ${runId}`,
        description: 'Monitor issue',
        categoryId: activeCategory.id,
        priority: 'LOW',
      });
    const t2 = t2Res.body.ticket;
    createdTicketIds.push(t2.id);

    // Assign t2 to tech2
    await request(app)
      .patch(`/api/tickets/${t2.id}/assign`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ technicianId: tech2.user.id });

    // Employee1 sees only their own tickets, never t2 even with unassigned/search
    const emp1List = await request(app)
      .get('/api/tickets')
      .query({ search: `${runId}` })
      .set('Authorization', `Bearer ${employee1.accessToken}`);

    expect(emp1List.status).toBe(200);
    expect(emp1List.body.data.some((t) => t.id === t1.id)).toBe(true);
    expect(emp1List.body.data.some((t) => t.id === t2.id)).toBe(false);

    // Tech1 sees unassigned OPEN (t1) but NOT t2 (assigned to tech2)
    const tech1List = await request(app)
      .get('/api/tickets')
      .query({ search: `${runId}` })
      .set('Authorization', `Bearer ${tech1.accessToken}`);

    expect(tech1List.status).toBe(200);
    expect(tech1List.body.data.some((t) => t.id === t1.id)).toBe(true);
    expect(tech1List.body.data.some((t) => t.id === t2.id)).toBe(false);

    // Admin sees both, and search by protocol works
    const adminProtocolSearch = await request(app)
      .get('/api/tickets')
      .query({ search: t2.protocol.toLowerCase() })
      .set('Authorization', `Bearer ${admin.accessToken}`);

    expect(adminProtocolSearch.status).toBe(200);
    expect(adminProtocolSearch.body.data).toHaveLength(1);
    expect(adminProtocolSearch.body.data[0].id).toBe(t2.id);

    // Pagination & sorting
    const pagedRes = await request(app)
      .get('/api/tickets')
      .query({
        search: `${runId}`,
        sortBy: 'priority',
        sortOrder: 'desc',
        page: 1,
        limit: 1,
      })
      .set('Authorization', `Bearer ${admin.accessToken}`);

    expect(pagedRes.status).toBe(200);
    expect(pagedRes.body.data).toHaveLength(1);
    expect(pagedRes.body.data[0].id).toBe(t1.id);
    expect(pagedRes.body.meta).toMatchObject({
      page: 1,
      limit: 1,
    });
    expect(pagedRes.body.meta.total).toBeGreaterThanOrEqual(2);
  });

  it('GET /api/tickets/:id filters internal comments for EMPLOYEE and enforces canAccessTicket', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'Internal note visibility test',
        description: 'Testing detail endpoint',
        categoryId: activeCategory.id,
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    await prisma.ticketComment.createMany({
      data: [
        {
          ticketId: ticket.id,
          authorId: tech1.user.id,
          content: 'Public reply',
          isInternal: false,
        },
        {
          ticketId: ticket.id,
          authorId: tech1.user.id,
          content: 'Secret internal note',
          isInternal: true,
        },
      ],
    });

    // Employee1 (owner) sees only public comment
    const emp1Detail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${employee1.accessToken}`);

    expect(emp1Detail.status).toBe(200);
    expect(emp1Detail.body.ticket.comments).toHaveLength(1);
    expect(emp1Detail.body.ticket.comments[0].content).toBe('Public reply');
    expect(emp1Detail.body.ticket.history).toHaveLength(1);

    // Admin sees both comments
    const adminDetail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);

    expect(adminDetail.status).toBe(200);
    expect(adminDetail.body.ticket.comments).toHaveLength(2);

    // List _count.comments excludes internal notes for EMPLOYEE, includes them for ADMIN
    const emp1List = await request(app)
      .get('/api/tickets')
      .query({ search: ticket.protocol })
      .set('Authorization', `Bearer ${employee1.accessToken}`);
    expect(emp1List.status).toBe(200);
    expect(emp1List.body.data[0]._count.comments).toBe(1);

    const adminList = await request(app)
      .get('/api/tickets')
      .query({ search: ticket.protocol })
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data[0]._count.comments).toBe(2);

    // Employee2 cannot access employee1's ticket
    const emp2Detail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${employee2.accessToken}`);
    expect(emp2Detail.status).toBe(403);
  });

  it('POST /api/tickets/:id/claim atomically claims an OPEN unassigned ticket and rejects concurrent/second claims with 409', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'Atomic claim test',
        description: 'Race condition check',
        categoryId: activeCategory.id,
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    // Employee & Admin cannot call claim
    const empClaim = await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${employee1.accessToken}`);
    expect(empClaim.status).toBe(403);

    // Concurrent claims by tech1 and tech2
    const [res1, res2] = await Promise.all([
      request(app)
        .post(`/api/tickets/${ticket.id}/claim`)
        .set('Authorization', `Bearer ${tech1.accessToken}`),
      request(app)
        .post(`/api/tickets/${ticket.id}/claim`)
        .set('Authorization', `Bearer ${tech2.accessToken}`),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const winnerRes = res1.status === 200 ? res1 : res2;
    expect(winnerRes.body.ticket.status).toBe('IN_PROGRESS');
    expect(winnerRes.body.ticket.technicianId).toBeTruthy();

    const history = await prisma.ticketHistory.findMany({
      where: { ticketId: ticket.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(history.map((h) => h.action)).toEqual(['CREATED', 'ASSIGNED', 'STATUS_CHANGED']);
  });

  it('PATCH /api/tickets/:id/assign assigns active tech with AuditLog, rejects inactive tech, and unassigning reverts IN_PROGRESS to OPEN', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'Assignment test',
        description: 'Admin assignment',
        categoryId: activeCategory.id,
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    // Reject inactive technician
    const badAssign = await request(app)
      .patch(`/api/tickets/${ticket.id}/assign`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ technicianId: inactiveTech.user.id });
    expect(badAssign.status).toBe(400);

    // Reject non-admin
    const techAssign = await request(app)
      .patch(`/api/tickets/${ticket.id}/assign`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ technicianId: tech1.user.id });
    expect(techAssign.status).toBe(403);

    // Admin assigns to tech1
    const assignRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/assign`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ technicianId: tech1.user.id });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.ticket.technicianId).toBe(tech1.user.id);

    const auditLog = await prisma.auditLog.findFirst({
      where: { entityType: 'TICKET', entityId: ticket.id, action: 'TICKET_ASSIGNED' },
    });
    expect(auditLog).not.toBeNull();

    // Move to IN_PROGRESS
    await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ status: 'IN_PROGRESS' });

    // Unassigning IN_PROGRESS reverts status to OPEN
    const unassignRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/assign`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ technicianId: null });

    expect(unassignRes.status).toBe(200);
    expect(unassignRes.body.ticket.technicianId).toBeNull();
    expect(unassignRes.body.ticket.status).toBe('OPEN');

    const history = await prisma.ticketHistory.findMany({
      where: { ticketId: ticket.id },
      orderBy: { createdAt: 'asc' },
    });
    const actions = history.map((h) => h.action);
    expect(actions).toContain('ASSIGNED');
    expect(actions).toContain('UNASSIGNED');
    expect(actions.filter((a) => a === 'STATUS_CHANGED').length).toBeGreaterThanOrEqual(2);
  });

  it('PATCH /api/tickets/:id/status handles lifecycle timestamps, reopening with AuditLog, and cancellation', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'Status lifecycle test',
        description: 'Full lifecycle',
        categoryId: activeCategory.id,
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    // Invalid direct OPEN -> RESOLVED
    const invalidRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'RESOLVED' });
    expect(invalidRes.status).toBe(400);

    // Tech1 claims -> IN_PROGRESS
    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${tech1.accessToken}`);

    // Tech1 resolves -> sets resolvedAt
    const resolveRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ status: 'RESOLVED' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.ticket.status).toBe('RESOLVED');
    expect(resolveRes.body.ticket.resolvedAt).not.toBeNull();

    // Employee1 reopens RESOLVED -> IN_PROGRESS -> clears resolvedAt, logs REOPENED + TICKET_REOPENED
    const reopenRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ status: 'IN_PROGRESS' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.ticket.status).toBe('IN_PROGRESS');
    expect(reopenRes.body.ticket.resolvedAt).toBeNull();

    const reopenAudit = await prisma.auditLog.findFirst({
      where: { entityType: 'TICKET', entityId: ticket.id, action: 'TICKET_REOPENED' },
    });
    expect(reopenAudit).not.toBeNull();

    // Tech1 resolves again, Employee1 closes -> sets closedAt
    await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ status: 'RESOLVED' });

    const closeRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ status: 'CLOSED' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.ticket.status).toBe('CLOSED');
    expect(closeRes.body.ticket.closedAt).not.toBeNull();

    // Employee1 cannot reopen CLOSED
    const empReopenClosed = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ status: 'IN_PROGRESS' });
    expect(empReopenClosed.status).toBe(400);

    // Admin can reopen CLOSED -> clears resolvedAt & closedAt
    const adminReopenClosed = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'IN_PROGRESS' });
    expect(adminReopenClosed.status).toBe(200);
    expect(adminReopenClosed.body.ticket.status).toBe('IN_PROGRESS');
    expect(adminReopenClosed.body.ticket.resolvedAt).toBeNull();
    expect(adminReopenClosed.body.ticket.closedAt).toBeNull();

    // Separate ticket for OPEN -> CANCELLED by owning EMPLOYEE
    const cancelCreateRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'Cancel test',
        description: 'Will be cancelled',
        categoryId: activeCategory.id,
      });
    const cancelTicket = cancelCreateRes.body.ticket;
    createdTicketIds.push(cancelTicket.id);

    const cancelRes = await request(app)
      .patch(`/api/tickets/${cancelTicket.id}/status`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ status: 'CANCELLED' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.ticket.status).toBe('CANCELLED');
  });

  it('PATCH /api/tickets/:id/priority allows ADMIN or assigned TECHNICIAN and records PRIORITY_CHANGED', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'Priority test',
        description: 'Priority change',
        categoryId: activeCategory.id,
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    // Employee cannot change priority
    const empPriority = await request(app)
      .patch(`/api/tickets/${ticket.id}/priority`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ priority: 'HIGH' });
    expect(empPriority.status).toBe(403);

    // Unassigned tech cannot change priority
    const unassignedTechPriority = await request(app)
      .patch(`/api/tickets/${ticket.id}/priority`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ priority: 'HIGH' });
    expect(unassignedTechPriority.status).toBe(403);

    // Tech1 claims, then changes priority
    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${tech1.accessToken}`);

    const techPriority = await request(app)
      .patch(`/api/tickets/${ticket.id}/priority`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ priority: 'CRITICAL' });
    expect(techPriority.status).toBe(200);
    expect(techPriority.body.ticket.priority).toBe('CRITICAL');

    const history = await prisma.ticketHistory.findFirst({
      where: { ticketId: ticket.id, action: 'PRIORITY_CHANGED' },
    });
    expect(history).not.toBeNull();
    expect(history.oldValue).toBe('MEDIUM');
    expect(history.newValue).toBe('CRITICAL');
  });

  it('PATCH /api/tickets/:id/status by TECHNICIAN on unassigned OPEN -> IN_PROGRESS auto-assigns technicianId and logs ASSIGNED + STATUS_CHANGED', async () => {
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({
        title: 'Implicit claim via status update',
        description: 'Tech moves OPEN unassigned ticket to IN_PROGRESS',
        categoryId: activeCategory.id,
      });
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    const statusRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ status: 'IN_PROGRESS' });

    expect(statusRes.status).toBe(200);
    expect(statusRes.body.ticket.status).toBe('IN_PROGRESS');
    expect(statusRes.body.ticket.technicianId).toBe(tech1.user.id);

    // Technician can still access and transition the ticket afterward
    const detailRes = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${tech1.accessToken}`);
    expect(detailRes.status).toBe(200);

    const history = await prisma.ticketHistory.findMany({
      where: { ticketId: ticket.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(history.map((h) => h.action)).toEqual(['CREATED', 'ASSIGNED', 'STATUS_CHANGED']);
  });

  it('TECHNICIAN requester can view, comment publicly on, and close their own ticket claimed by another technician without seeing internal notes', async () => {
    // 1. tech1 creates a ticket as requester
    const createRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({
        title: 'Tech1 own request',
        description: 'Need help from another tech',
        categoryId: activeCategory.id,
      });
    expect(createRes.status).toBe(201);
    const ticket = createRes.body.ticket;
    createdTicketIds.push(ticket.id);

    // 2. tech2 claims the ticket
    const claimRes = await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${tech2.accessToken}`);
    expect(claimRes.status).toBe(200);
    expect(claimRes.body.ticket.technicianId).toBe(tech2.user.id);

    // 3. tech2 posts an internal note and a public comment
    const internalRes = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${tech2.accessToken}`)
      .send({ content: 'Secret tech2 internal note', isInternal: true });
    expect(internalRes.status).toBe(201);

    const publicRes = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${tech2.accessToken}`)
      .send({ content: 'Public update for requester', isInternal: false });
    expect(publicRes.status).toBe(201);

    // 4. tech1 still sees the ticket in list and detail, without internal notes
    const listRes = await request(app)
      .get(`/api/tickets?search=${encodeURIComponent(ticket.protocol)}`)
      .set('Authorization', `Bearer ${tech1.accessToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((t) => t.id === ticket.id)).toBe(true);

    const detailRes = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${tech1.accessToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.ticket.comments.map((c) => c.content)).toEqual([
      'Public update for requester',
    ]);

    // 5. tech1 can post a public comment, but cannot post an internal note
    const tech1InternalRes = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ content: 'Should fail', isInternal: true });
    expect(tech1InternalRes.status).toBe(403);

    const tech1PublicRes = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ content: 'Requester reply', isInternal: false });
    expect(tech1PublicRes.status).toBe(201);

    // 6. tech2 resolves the ticket, then tech1 closes it
    const resolveRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${tech2.accessToken}`)
      .send({ status: 'RESOLVED' });
    expect(resolveRes.status).toBe(200);

    const closeRes = await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ status: 'CLOSED' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.ticket.status).toBe('CLOSED');
  });
});
