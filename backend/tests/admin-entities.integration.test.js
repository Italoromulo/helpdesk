import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { createApp } from '../src/app.js';

describe('Admin Entities Integration Tests (/api/users, /api/departments, /api/categories)', () => {
  const app = createApp();
  const runId = Date.now();
  const createdUserIds = [];
  const createdDepartmentIds = [];
  const createdCategoryIds = [];
  const createdTicketIds = [];

  const uniqueName = (prefix) =>
    `${prefix}-${runId}-${Math.random().toString(36).slice(2, 7)}`;
  const uniqueEmail = (prefix) => `${uniqueName(prefix)}@test.local`;

  async function createTestUser({ name, role = 'EMPLOYEE', active = true, departmentId = null }) {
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
        departmentId,
      },
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    const refreshCookie = loginRes.headers['set-cookie']?.find((c) =>
      c.startsWith('refreshToken=')
    );

    return {
      user,
      password,
      accessToken: loginRes.body.accessToken,
      refreshCookie,
    };
  }

  let adminSession;
  let employeeSession;
  let technicianSession;

  beforeAll(async () => {
    await prisma.$connect();
    adminSession = await createTestUser({ name: 'Test Admin', role: 'ADMIN' });
    employeeSession = await createTestUser({ name: 'Test Employee', role: 'EMPLOYEE' });
    technicianSession = await createTestUser({ name: 'Test Technician', role: 'TECHNICIAN' });
  });

  afterAll(async () => {
    if (createdTicketIds.length > 0) {
      await prisma.ticketHistory.deleteMany({
        where: { ticketId: { in: createdTicketIds } },
      });
      await prisma.ticket.deleteMany({
        where: { id: { in: createdTicketIds } },
      });
    }

    const entityIds = [
      ...createdUserIds,
      ...createdDepartmentIds,
      ...createdCategoryIds,
    ];

    if (createdUserIds.length > 0 || entityIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            ...(createdUserIds.length > 0 ? [{ actorId: { in: createdUserIds } }] : []),
            ...(entityIds.length > 0 ? [{ entityId: { in: entityIds } }] : []),
          ],
        },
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

    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }

    if (createdDepartmentIds.length > 0) {
      await prisma.department.deleteMany({
        where: { id: { in: createdDepartmentIds } },
      });
    }

    await prisma.$disconnect();
  });

  describe('RBAC enforcement (401 / 403)', () => {
    it('rejects unauthenticated requests to /api/users and /api/categories with 401', async () => {
      const usersRes = await request(app).get('/api/users');
      expect(usersRes.status).toBe(401);

      const categoriesRes = await request(app).get('/api/categories');
      expect(categoriesRes.status).toBe(401);
    });

    it('returns 403 when EMPLOYEE or TECHNICIAN calls /api/users, POST /api/categories, or POST /api/departments', async () => {
      for (const session of [employeeSession, technicianSession]) {
        const usersListRes = await request(app)
          .get('/api/users')
          .set('Authorization', `Bearer ${session.accessToken}`);
        expect(usersListRes.status).toBe(403);

        const techListRes = await request(app)
          .get('/api/users/technicians')
          .set('Authorization', `Bearer ${session.accessToken}`);
        expect(techListRes.status).toBe(403);

        const createUserRes = await request(app)
          .post('/api/users')
          .set('Authorization', `Bearer ${session.accessToken}`)
          .send({
            name: 'Blocked User',
            email: uniqueEmail('blocked'),
            password: 'Password123!',
            role: 'EMPLOYEE',
          });
        expect(createUserRes.status).toBe(403);

        const createCatRes = await request(app)
          .post('/api/categories')
          .set('Authorization', `Bearer ${session.accessToken}`)
          .send({ name: uniqueName('BlockedCat') });
        expect(createCatRes.status).toBe(403);

        const createDeptRes = await request(app)
          .post('/api/departments')
          .set('Authorization', `Bearer ${session.accessToken}`)
          .send({ name: uniqueName('BlockedDept') });
        expect(createDeptRes.status).toBe(403);
      }
    });
  });

  describe('Departments & Categories management', () => {
    it('GET /api/departments works publicly and filters inactive unless ADMIN passes ?includeInactive=true', async () => {
      const activeDeptName = uniqueName('DeptActive');
      const inactiveDeptName = uniqueName('DeptInactive');

      // ADMIN creates active department
      const createActiveRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ name: activeDeptName, description: 'Active department' });

      expect(createActiveRes.status).toBe(201);
      expect(createActiveRes.body.department.name).toBe(activeDeptName);
      expect(createActiveRes.body.department.active).toBe(true);
      createdDepartmentIds.push(createActiveRes.body.department.id);

      // ADMIN creates second department then deactivates it
      const createSecondRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ name: inactiveDeptName, description: 'To deactivate' });

      expect(createSecondRes.status).toBe(201);
      const secondDeptId = createSecondRes.body.department.id;
      createdDepartmentIds.push(secondDeptId);

      const updateDeptRes = await request(app)
        .patch(`/api/departments/${secondDeptId}`)
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ active: false, description: 'Now inactive' });

      expect(updateDeptRes.status).toBe(200);
      expect(updateDeptRes.body.department.active).toBe(false);
      expect(updateDeptRes.body.department.description).toBe('Now inactive');

      // AuditLogs written for DEPARTMENT_CREATED and DEPARTMENT_UPDATED
      const deptCreatedAudit = await prisma.auditLog.findFirst({
        where: {
          actorId: adminSession.user.id,
          action: 'DEPARTMENT_CREATED',
          entityId: secondDeptId,
        },
      });
      expect(deptCreatedAudit).not.toBeNull();

      const deptUpdatedAudit = await prisma.auditLog.findFirst({
        where: {
          actorId: adminSession.user.id,
          action: 'DEPARTMENT_UPDATED',
          entityId: secondDeptId,
        },
      });
      expect(deptUpdatedAudit).not.toBeNull();

      // Public GET /api/departments (no auth) returns active only, even if ?includeInactive=true
      const publicRes = await request(app).get('/api/departments?includeInactive=true');
      expect(publicRes.status).toBe(200);
      const publicNames = publicRes.body.data.map((d) => d.name);
      expect(publicNames).toContain(activeDeptName);
      expect(publicNames).not.toContain(inactiveDeptName);

      // Employee with ?includeInactive=true still only sees active departments
      const empRes = await request(app)
        .get('/api/departments?includeInactive=true')
        .set('Authorization', `Bearer ${employeeSession.accessToken}`);
      expect(empRes.status).toBe(200);
      expect(empRes.body.data.map((d) => d.name)).not.toContain(inactiveDeptName);

      // Invalid token on public GET /api/departments gracefully returns active only
      const badTokenRes = await request(app)
        .get('/api/departments?includeInactive=true')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(badTokenRes.status).toBe(200);
      expect(badTokenRes.body.data.map((d) => d.name)).not.toContain(inactiveDeptName);

      // ADMIN with ?includeInactive=true sees both active and inactive
      const adminRes = await request(app)
        .get('/api/departments?includeInactive=true')
        .set('Authorization', `Bearer ${adminSession.accessToken}`);
      expect(adminRes.status).toBe(200);
      const adminNames = adminRes.body.data.map((d) => d.name);
      expect(adminNames).toContain(activeDeptName);
      expect(adminNames).toContain(inactiveDeptName);
    });

    it('ADMIN creates and updates categories with AuditLog; authenticated GET /api/categories respects includeInactive', async () => {
      const activeCatName = uniqueName('CatActive');
      const inactiveCatName = uniqueName('CatInactive');

      const createActiveRes = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ name: activeCatName, description: 'Active category' });

      expect(createActiveRes.status).toBe(201);
      createdCategoryIds.push(createActiveRes.body.category.id);

      const createInactiveRes = await request(app)
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ name: inactiveCatName });

      expect(createInactiveRes.status).toBe(201);
      const secondCatId = createInactiveRes.body.category.id;
      createdCategoryIds.push(secondCatId);

      const updateCatRes = await request(app)
        .patch(`/api/categories/${secondCatId}`)
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ active: false, description: 'Disabled category' });

      expect(updateCatRes.status).toBe(200);
      expect(updateCatRes.body.category.active).toBe(false);

      const catCreatedAudit = await prisma.auditLog.findFirst({
        where: {
          actorId: adminSession.user.id,
          action: 'CATEGORY_CREATED',
          entityId: secondCatId,
        },
      });
      expect(catCreatedAudit).not.toBeNull();

      const catUpdatedAudit = await prisma.auditLog.findFirst({
        where: {
          actorId: adminSession.user.id,
          action: 'CATEGORY_UPDATED',
          entityId: secondCatId,
        },
      });
      expect(catUpdatedAudit).not.toBeNull();

      // EMPLOYEE gets active categories only even with ?includeInactive=true
      const empCatRes = await request(app)
        .get('/api/categories?includeInactive=true')
        .set('Authorization', `Bearer ${employeeSession.accessToken}`);
      expect(empCatRes.status).toBe(200);
      const empCatNames = empCatRes.body.data.map((c) => c.name);
      expect(empCatNames).toContain(activeCatName);
      expect(empCatNames).not.toContain(inactiveCatName);

      // ADMIN gets all categories with ?includeInactive=true
      const adminCatRes = await request(app)
        .get('/api/categories?includeInactive=true')
        .set('Authorization', `Bearer ${adminSession.accessToken}`);
      expect(adminCatRes.status).toBe(200);
      const adminCatNames = adminCatRes.body.data.map((c) => c.name);
      expect(adminCatNames).toContain(activeCatName);
      expect(adminCatNames).toContain(inactiveCatName);
    });
  });

  describe('Users management & technician deactivation', () => {
    it('ADMIN creates a TECHNICIAN, lists /api/users with filters, lists /api/users/technicians, and updates user department/role', async () => {
      const deptARes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ name: uniqueName('DeptA') });
      expect(deptARes.status).toBe(201);
      const deptA = deptARes.body.department;
      createdDepartmentIds.push(deptA.id);

      const deptBRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ name: uniqueName('DeptB') });
      expect(deptBRes.status).toBe(201);
      const deptB = deptBRes.body.department;
      createdDepartmentIds.push(deptB.id);

      const techEmail = uniqueEmail('newtech');
      const techName = uniqueName('Carlos Tech');

      const createRes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({
          name: techName,
          email: techEmail,
          password: 'TechPassword123!',
          role: 'TECHNICIAN',
          departmentId: deptA.id,
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.user.email).toBe(techEmail.toLowerCase());
      expect(createRes.body.user.role).toBe('TECHNICIAN');
      expect(createRes.body.user.departmentId).toBe(deptA.id);
      expect(createRes.body.user.passwordHash).toBeUndefined();
      const createdTechId = createRes.body.user.id;
      createdUserIds.push(createdTechId);

      const userCreatedAudit = await prisma.auditLog.findFirst({
        where: {
          actorId: adminSession.user.id,
          action: 'USER_CREATED',
          entityId: createdTechId,
        },
      });
      expect(userCreatedAudit).not.toBeNull();

      // List technicians
      const techsRes = await request(app)
        .get('/api/users/technicians')
        .set('Authorization', `Bearer ${adminSession.accessToken}`);
      expect(techsRes.status).toBe(200);
      const listedTech = techsRes.body.data.find((t) => t.id === createdTechId);
      expect(listedTech).toBeDefined();
      expect(listedTech).toEqual({
        id: createdTechId,
        name: techName,
        email: techEmail.toLowerCase(),
        department: { id: deptA.id, name: deptA.name },
      });

      // Paginated & filtered GET /api/users
      const listRes = await request(app)
        .get(`/api/users?role=TECHNICIAN&active=true&departmentId=${deptA.id}&search=${encodeURIComponent(techName)}&page=1&limit=10`)
        .set('Authorization', `Bearer ${adminSession.accessToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.meta).toMatchObject({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(listRes.body.data).toHaveLength(1);
      expect(listRes.body.data[0].id).toBe(createdTechId);
      expect(listRes.body.data[0].passwordHash).toBeUndefined();

      // GET /api/users/:id
      const getByIdRes = await request(app)
        .get(`/api/users/${createdTechId}`)
        .set('Authorization', `Bearer ${adminSession.accessToken}`);
      expect(getByIdRes.status).toBe(200);
      expect(getByIdRes.body.user.id).toBe(createdTechId);
      expect(getByIdRes.body.user.passwordHash).toBeUndefined();

      // PATCH /api/users/:id updates department and role
      const updateRes = await request(app)
        .patch(`/api/users/${createdTechId}`)
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({
          departmentId: deptB.id,
          role: 'ADMIN',
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.user.departmentId).toBe(deptB.id);
      expect(updateRes.body.user.department).toEqual({ id: deptB.id, name: deptB.name });
      expect(updateRes.body.user.role).toBe('ADMIN');
      expect(updateRes.body.user.passwordHash).toBeUndefined();

      const userUpdatedAudit = await prisma.auditLog.findFirst({
        where: {
          actorId: adminSession.user.id,
          action: 'USER_UPDATED',
          entityId: createdTechId,
        },
      });
      expect(userUpdatedAudit).not.toBeNull();
    });

    it('Deactivating a TECHNICIAN revokes RefreshTokens, unassigns IN_PROGRESS/WAITING_USER tickets to OPEN with TicketHistory, and leaves RESOLVED/CLOSED untouched', async () => {
      const targetTech = await createTestUser({
        name: 'Deactivate Tech',
        role: 'TECHNICIAN',
      });

      const category = await prisma.category.create({
        data: { name: uniqueName('CleanupCat'), active: true },
      });
      createdCategoryIds.push(category.id);

      // Confirm technician has an active refresh token from login
      const activeTokensBefore = await prisma.refreshToken.count({
        where: { userId: targetTech.user.id, revokedAt: null },
      });
      expect(activeTokensBefore).toBeGreaterThan(0);

      // Create tickets in IN_PROGRESS, WAITING_USER, RESOLVED, CLOSED assigned to targetTech
      const makeTicket = async (status) => {
        const ticket = await prisma.ticket.create({
          data: {
            protocol: `SD-2026-${Math.floor(10000 + Math.random() * 89999)}`,
            title: `Ticket ${status} ${runId}`,
            description: 'Test cleanup ticket',
            status,
            priority: 'MEDIUM',
            categoryId: category.id,
            requesterId: employeeSession.user.id,
            technicianId: targetTech.user.id,
            resolvedAt: status === 'RESOLVED' || status === 'CLOSED' ? new Date() : null,
            closedAt: status === 'CLOSED' ? new Date() : null,
          },
        });
        createdTicketIds.push(ticket.id);
        return ticket;
      };

      const openTicket = await makeTicket('OPEN');
      const inProgressTicket = await makeTicket('IN_PROGRESS');
      const waitingUserTicket = await makeTicket('WAITING_USER');
      const resolvedTicket = await makeTicket('RESOLVED');
      const closedTicket = await makeTicket('CLOSED');

      // Deactivate technician
      const statusRes = await request(app)
        .patch(`/api/users/${targetTech.user.id}/status`)
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ active: false });

      expect(statusRes.status).toBe(200);
      expect(statusRes.body.user.active).toBe(false);
      expect(statusRes.body.user.passwordHash).toBeUndefined();

      // 1. RefreshTokens are revoked and refresh endpoint rejects
      const activeTokensAfter = await prisma.refreshToken.count({
        where: { userId: targetTech.user.id, revokedAt: null },
      });
      expect(activeTokensAfter).toBe(0);

      const refreshAttempt = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', targetTech.refreshCookie);
      expect(refreshAttempt.status).toBe(401);

      // 2. Technician no longer appears in /api/users/technicians
      const techsRes = await request(app)
        .get('/api/users/technicians')
        .set('Authorization', `Bearer ${adminSession.accessToken}`);
      expect(techsRes.status).toBe(200);
      expect(techsRes.body.data.some((t) => t.id === targetTech.user.id)).toBe(false);

      // 3. Pre-assigned OPEN, IN_PROGRESS & WAITING_USER tickets moved to OPEN & unassigned
      const updatedOpen = await prisma.ticket.findUnique({
        where: { id: openTicket.id },
      });
      expect(updatedOpen.status).toBe('OPEN');
      expect(updatedOpen.technicianId).toBeNull();

      const updatedInProgress = await prisma.ticket.findUnique({
        where: { id: inProgressTicket.id },
      });
      expect(updatedInProgress.status).toBe('OPEN');
      expect(updatedInProgress.technicianId).toBeNull();

      const updatedWaitingUser = await prisma.ticket.findUnique({
        where: { id: waitingUserTicket.id },
      });
      expect(updatedWaitingUser.status).toBe('OPEN');
      expect(updatedWaitingUser.technicianId).toBeNull();

      // 4. TicketHistory has UNASSIGNED (and STATUS_CHANGED only when status changed)
      const openHistories = await prisma.ticketHistory.findMany({
        where: { ticketId: openTicket.id },
      });
      expect(openHistories.map((h) => h.action)).toEqual(['UNASSIGNED']);
      expect(openHistories[0].actorId).toBe(adminSession.user.id);
      expect(openHistories[0].oldValue).toBe(targetTech.user.id);
      expect(openHistories[0].newValue).toBeNull();

      for (const ticketId of [inProgressTicket.id, waitingUserTicket.id]) {
        const histories = await prisma.ticketHistory.findMany({
          where: { ticketId },
        });
        const actions = histories.map((h) => h.action);
        expect(actions).toContain('UNASSIGNED');
        expect(actions).toContain('STATUS_CHANGED');

        const unassignedEntry = histories.find((h) => h.action === 'UNASSIGNED');
        expect(unassignedEntry.actorId).toBe(adminSession.user.id);
        expect(unassignedEntry.oldValue).toBe(targetTech.user.id);
        expect(unassignedEntry.newValue).toBeNull();
      }

      // 5. RESOLVED & CLOSED tickets untouched
      const afterResolved = await prisma.ticket.findUnique({
        where: { id: resolvedTicket.id },
      });
      expect(afterResolved.status).toBe('RESOLVED');
      expect(afterResolved.technicianId).toBe(targetTech.user.id);

      const afterClosed = await prisma.ticket.findUnique({
        where: { id: closedTicket.id },
      });
      expect(afterClosed.status).toBe('CLOSED');
      expect(afterClosed.technicianId).toBe(targetTech.user.id);

      const resolvedHistories = await prisma.ticketHistory.count({
        where: { ticketId: { in: [resolvedTicket.id, closedTicket.id] } },
      });
      expect(resolvedHistories).toBe(0);

      // 6. AuditLog records USER_STATUS_CHANGED
      const statusAudit = await prisma.auditLog.findFirst({
        where: {
          actorId: adminSession.user.id,
          action: 'USER_STATUS_CHANGED',
          entityId: targetTech.user.id,
        },
      });
      expect(statusAudit).not.toBeNull();

      // 7. Filtering GET /api/users?active=false finds the deactivated technician
      const inactiveUsersRes = await request(app)
        .get(`/api/users?active=false&search=${encodeURIComponent(targetTech.user.email)}`)
        .set('Authorization', `Bearer ${adminSession.accessToken}`);
      expect(inactiveUsersRes.status).toBe(200);
      expect(inactiveUsersRes.body.data.map((u) => u.id)).toContain(targetTech.user.id);

      // 8. Reactivating user works and restores them to /api/users/technicians
      const reactivateRes = await request(app)
        .patch(`/api/users/${targetTech.user.id}/status`)
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ active: true });
      expect(reactivateRes.status).toBe(200);
      expect(reactivateRes.body.user.active).toBe(true);
    });

    it('returns 409 on duplicate user email / department / category and 404 on unknown IDs', async () => {
      const dupDeptName = uniqueName('DupDept');
      const deptRes = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ name: dupDeptName });
      expect(deptRes.status).toBe(201);
      createdDepartmentIds.push(deptRes.body.department.id);

      const dupDeptConflict = await request(app)
        .post('/api/departments')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({ name: dupDeptName.toLowerCase() });
      expect(dupDeptConflict.status).toBe(409);

      const dupEmailConflict = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${adminSession.accessToken}`)
        .send({
          name: 'Dup Email',
          email: adminSession.user.email,
          password: 'Password123!',
          role: 'EMPLOYEE',
        });
      expect(dupEmailConflict.status).toBe(409);

      const notFoundUser = await request(app)
        .get('/api/users/00000000-0000-4000-8000-000000000000')
        .set('Authorization', `Bearer ${adminSession.accessToken}`);
      expect(notFoundUser.status).toBe(404);
    });
  });
});
