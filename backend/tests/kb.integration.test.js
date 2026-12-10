import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('Knowledge Base integration tests (/api/kb & /api/tickets/:id/articles)', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let empUser;
  let adminToken;
  let techToken;
  let empToken;
  let category;
  const createdArticleIds = [];
  const createdTicketIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    category = await prisma.category.create({
      data: { name: `KB Cat ${suffix}` },
    });

    [adminUser, techUser, empUser] = await Promise.all([
      prisma.user.create({
        data: { name: 'KB Admin', email: `kb-admin-${suffix}@test.local`, passwordHash, role: 'ADMIN' },
      }),
      prisma.user.create({
        data: { name: 'KB Tech', email: `kb-tech-${suffix}@test.local`, passwordHash, role: 'TECHNICIAN' },
      }),
      prisma.user.create({
        data: { name: 'KB Emp', email: `kb-emp-${suffix}@test.local`, passwordHash, role: 'EMPLOYEE' },
      }),
    ]);

    const [aRes, tRes, eRes] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: adminUser.email, password: 'Test@1234' }),
      request(app).post('/api/auth/login').send({ email: techUser.email, password: 'Test@1234' }),
      request(app).post('/api/auth/login').send({ email: empUser.email, password: 'Test@1234' }),
    ]);

    adminToken = aRes.body.accessToken;
    techToken = tRes.body.accessToken;
    empToken = eRes.body.accessToken;
  });

  afterAll(async () => {
    if (createdTicketIds.length > 0) {
      await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    }
    if (createdArticleIds.length > 0) {
      await prisma.knowledgeArticle.deleteMany({ where: { id: { in: createdArticleIds } } });
    }
    await prisma.notification.deleteMany({
      where: { userId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, empUser.id] } },
    });
    await prisma.category.deleteMany({ where: { id: category.id } });
    await prisma.$disconnect();
  });

  it('enforces RBAC on article management and visibility (EMPLOYEE sees only PUBLISHED + PUBLIC)', async () => {
    const empCreate = await request(app)
      .post('/api/kb/articles')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ title: 'Tentativa', content: 'Conteúdo' });
    expect(empCreate.status).toBe(403);

    // Tech creates public published article
    const pubRes = await request(app)
      .post('/api/kb/articles')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        title: `Como configurar VPN ${suffix}`,
        summary: 'Passo a passo da VPN corporativa',
        content: 'Instale o cliente OpenVPN e importe o perfil.',
        categoryId: category.id,
        tags: ['vpn', 'rede'],
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
      });
    expect(pubRes.status).toBe(201);
    createdArticleIds.push(pubRes.body.data.id);

    // Admin creates internal published article and draft article
    const intRes = await request(app)
      .post('/api/kb/articles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Runbook interno RADIUS ${suffix}`,
        content: 'Procedimento restrito à equipe de TI.',
        tags: ['radius'],
        status: 'PUBLISHED',
        visibility: 'INTERNAL',
      });
    expect(intRes.status).toBe(201);
    createdArticleIds.push(intRes.body.data.id);

    const draftRes = await request(app)
      .post('/api/kb/articles')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        title: `Rascunho ${suffix}`,
        content: 'Ainda em revisão',
        status: 'DRAFT',
        visibility: 'PUBLIC',
      });
    expect(draftRes.status).toBe(201);
    createdArticleIds.push(draftRes.body.data.id);

    // EMPLOYEE search even with ?visibility=INTERNAL&status=DRAFT only sees PUBLISHED + PUBLIC
    const empList = await request(app)
      .get(`/api/kb/articles?search=${suffix}&visibility=INTERNAL&status=DRAFT`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(empList.status).toBe(200);
    expect(empList.body.data.map((a) => a.id)).toEqual([pubRes.body.data.id]);

    // EMPLOYEE reading INTERNAL or DRAFT directly gets 403
    const forbiddenInt = await request(app)
      .get(`/api/kb/articles/${intRes.body.data.id}`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(forbiddenInt.status).toBe(403);

    const forbiddenDraft = await request(app)
      .get(`/api/kb/articles/${draftRes.body.data.id}`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(forbiddenDraft.status).toBe(403);

    // EMPLOYEE reading PUBLIC PUBLISHED increments viewCount
    const readPub = await request(app)
      .get(`/api/kb/articles/${pubRes.body.data.id}`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(readPub.status).toBe(200);
    expect(readPub.body.data.viewCount).toBe(1);
  });

  it('links and unlinks KB articles to tickets and hides INTERNAL articles from EMPLOYEE in ticket detail', async () => {
    const ticketRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        title: `Ticket KB Link ${suffix}`,
        description: 'Preciso de ajuda com VPN',
        categoryId: category.id,
        priority: 'MEDIUM',
      });
    const ticket = ticketRes.body.ticket;
    createdTicketIds.push(ticket.id);

    const pubArticleId = createdArticleIds[0];
    const intArticleId = createdArticleIds[1];

    // EMPLOYEE cannot link articles
    const empLink = await request(app)
      .post(`/api/tickets/${ticket.id}/articles`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ articleId: pubArticleId });
    expect(empLink.status).toBe(403);

    // Tech claims and links both public and internal articles
    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${techToken}`);

    const link1 = await request(app)
      .post(`/api/tickets/${ticket.id}/articles`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ articleId: pubArticleId });
    expect(link1.status).toBe(201);

    const link2 = await request(app)
      .post(`/api/tickets/${ticket.id}/articles`)
      .set('Authorization', `Bearer ${techToken}`)
      .send({ articleId: intArticleId });
    expect(link2.status).toBe(201);

    // Tech sees both articles in GET /api/tickets/:id
    const techDetail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(techDetail.body.ticket.linkedArticles).toHaveLength(2);

    // EMPLOYEE sees ONLY the PUBLIC PUBLISHED article
    const empDetail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${empToken}`);
    expect(empDetail.body.ticket.linkedArticles).toHaveLength(1);
    expect(empDetail.body.ticket.linkedArticles[0].article.id).toBe(pubArticleId);

    // Tech unlinks public article
    const unlinkRes = await request(app)
      .delete(`/api/tickets/${ticket.id}/articles/${pubArticleId}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(unlinkRes.status).toBe(200);
  });
});
