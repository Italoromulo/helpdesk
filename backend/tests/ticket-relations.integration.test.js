import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('Ticket Relations & Duplicates integration tests (/api/tickets/:id/relations)', () => {
  const app = createApp();
  const suffix = Date.now();

  let techUser;
  let emp1;
  let emp2;
  let techToken;
  let emp1Token;
  let emp2Token;
  let category;
  const createdTicketIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    category = await prisma.category.findFirst({ where: { active: true } });
    if (!category) {
      category = await prisma.category.create({
        data: { name: `Rel Cat ${suffix}`, active: true },
      });
    }

    techUser = await prisma.user.create({
      data: {
        name: 'Rel Tech',
        email: `rel-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    emp1 = await prisma.user.create({
      data: {
        name: 'Rel Emp1',
        email: `rel-emp1-${suffix}@test.local`,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });
    emp2 = await prisma.user.create({
      data: {
        name: 'Rel Emp2',
        email: `rel-emp2-${suffix}@test.local`,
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

    techToken = await login(techUser.email);
    emp1Token = await login(emp1.email);
    emp2Token = await login(emp2.email);
  });

  afterAll(async () => {
    await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [techUser.id, emp1.id, emp2.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [techUser.id, emp1.id, emp2.id] } },
    });
  });

  it('links RELATED and DUPLICATE_OF tickets, blocks self-linking and EMPLOYEE access, and filters third-party tickets for EMPLOYEE', async () => {
    const createTicket = async (token, title) => {
      const res = await request(app)
        .post('/api/tickets')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title,
          description: 'Descrição de incidente de rede corporativa.',
          categoryId: category.id,
          priority: 'HIGH',
        });
      createdTicketIds.push(res.body.ticket.id);
      return res.body.ticket;
    };

    const mainTicket = await createTicket(emp1Token, 'Queda de VPN matriz');
    const dupTicket = await createTicket(emp2Token, 'Sem acesso à VPN hoje');
    const ownRelTicket = await createTicket(emp1Token, 'Lentidão na intranet');

    // EMPLOYEE cannot create ticket relations
    const empAttempt = await request(app)
      .post(`/api/tickets/${dupTicket.id}/relations`)
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({ targetTicketId: mainTicket.id, type: 'RELATED' });
    expect(empAttempt.status).toBe(403);

    // Self-linking returns 400
    const selfAttempt = await request(app)
      .post(`/api/tickets/${mainTicket.id}/relations`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ targetTicketId: mainTicket.id, type: 'RELATED' });
    expect(selfAttempt.status).toBe(400);

    // Tech marks dupTicket as DUPLICATE_OF mainTicket, and links ownRelTicket as RELATED to mainTicket
    const dupRes = await request(app)
      .post(`/api/tickets/${dupTicket.id}/relations`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ targetTicketId: mainTicket.id, type: 'DUPLICATE_OF' });
    expect(dupRes.status).toBe(201);
    const dupRelationId = dupRes.body.data.id;

    const relRes = await request(app)
      .post(`/api/tickets/${ownRelTicket.id}/relations`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ targetTicketId: mainTicket.id, type: 'RELATED' });
    expect(relRes.status).toBe(201);

    // Duplicate link returns 409
    const dupAgain = await request(app)
      .post(`/api/tickets/${dupTicket.id}/relations`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ targetTicketId: mainTicket.id, type: 'DUPLICATE_OF' });
    expect(dupAgain.status).toBe(409);

    // Tech viewing mainTicket sees both incoming relations (1 DUPLICATE_OF, 1 RELATED)
    const techDetail = await request(app)
      .get(`/api/tickets/${mainTicket.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(techDetail.status).toBe(200);
    expect(techDetail.body.ticket.incomingRelations).toHaveLength(2);

    // emp1 viewing mainTicket only sees ownRelTicket (not emp2's dupTicket)
    const empDetail = await request(app)
      .get(`/api/tickets/${mainTicket.id}`)
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(empDetail.status).toBe(200);
    expect(empDetail.body.ticket.incomingRelations).toHaveLength(1);
    expect(empDetail.body.ticket.incomingRelations[0].sourceTicket.id).toBe(ownRelTicket.id);

    // Tech removes duplicate relation
    const delRes = await request(app)
      .delete(`/api/tickets/${dupTicket.id}/relations/${dupRelationId}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(delRes.status).toBe(200);

    const afterDel = await request(app)
      .get(`/api/tickets/${mainTicket.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(afterDel.body.ticket.incomingRelations).toHaveLength(1);
  });
});
