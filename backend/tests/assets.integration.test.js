import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('IT Asset Inventory integration tests (/api/assets)', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let emp1;
  let emp2;
  let adminToken;
  let techToken;
  let emp1Token;
  let category;
  let department;
  const createdAssetIds = [];
  const createdTicketIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    category = await prisma.category.findFirst({ where: { active: true } });
    if (!category) {
      category = await prisma.category.create({
        data: { name: `Asset Cat ${suffix}`, active: true },
      });
    }

    department = await prisma.department.findFirst({ where: { active: true } });
    if (!department) {
      department = await prisma.department.create({
        data: { name: `Asset Dept ${suffix}`, active: true },
      });
    }

    adminUser = await prisma.user.create({
      data: {
        name: 'Asset Admin',
        email: `asset-admin-${suffix}@test.local`,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    techUser = await prisma.user.create({
      data: {
        name: 'Asset Tech',
        email: `asset-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    emp1 = await prisma.user.create({
      data: {
        name: 'Asset Emp1',
        email: `asset-emp1-${suffix}@test.local`,
        passwordHash,
        role: 'EMPLOYEE',
        departmentId: department.id,
        active: true,
      },
    });
    emp2 = await prisma.user.create({
      data: {
        name: 'Asset Emp2',
        email: `asset-emp2-${suffix}@test.local`,
        passwordHash,
        role: 'EMPLOYEE',
        departmentId: department.id,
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
    emp1Token = await login(emp1.email);
  });

  afterAll(async () => {
    await prisma.ticket.deleteMany({ where: { id: { in: createdTicketIds } } });
    await prisma.asset.deleteMany({ where: { id: { in: createdAssetIds } } });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminUser.id, techUser.id, emp1.id, emp2.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, techUser.id, emp1.id, emp2.id] } },
    });
  });

  it('enforces RBAC, unique assetTag, and logs automatic AssetMovements on updates', async () => {
    // EMPLOYEE cannot create assets
    const empCreate = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({
        name: 'Notebook Dell Latitude',
        type: 'NOTEBOOK',
        assetTag: `PAT-EMP-${suffix}`,
      });
    expect(empCreate.status).toBe(403);

    // ADMIN creates asset1 assigned to emp1 and asset2 assigned to emp2
    const create1 = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Notebook Dell Latitude 5430',
        type: 'NOTEBOOK',
        assetTag: `PAT-1001-${suffix}`,
        serialNumber: `SN-DELL-1001-${suffix}`,
        manufacturer: 'Dell',
        model: 'Latitude 5430',
        status: 'IN_USE',
        departmentId: department.id,
        assignedToId: emp1.id,
      });
    expect(create1.status).toBe(201);
    const asset1 = create1.body.data;
    createdAssetIds.push(asset1.id);

    const create2 = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Monitor LG 27',
        type: 'MONITOR',
        assetTag: `PAT-1002-${suffix}`,
        status: 'IN_USE',
        assignedToId: emp2.id,
      });
    expect(create2.status).toBe(201);
    const asset2 = create2.body.data;
    createdAssetIds.push(asset2.id);

    // Duplicate assetTag returns 409
    const dupTag = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Outro Notebook',
        type: 'NOTEBOOK',
        assetTag: `PAT-1001-${suffix}`,
      });
    expect(dupTag.status).toBe(409);

    // EMPLOYEE list only shows their own assigned asset
    const empList = await request(app)
      .get('/api/assets')
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(empList.status).toBe(200);
    expect(empList.body.data).toHaveLength(1);
    expect(empList.body.data[0].id).toBe(asset1.id);

    // EMPLOYEE cannot view another employee's asset detail
    const empForbiddenDetail = await request(app)
      .get(`/api/assets/${asset2.id}`)
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(empForbiddenDetail.status).toBe(403);

    // ADMIN updates status and reassigns asset1 -> logs movements
    const patchRes = await request(app)
      .patch(`/api/assets/${asset1.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'MAINTENANCE',
        assignedToId: emp2.id,
      });
    expect(patchRes.status).toBe(200);

    const detailRes = await request(app)
      .get(`/api/assets/${asset1.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detailRes.status).toBe(200);
    const types = detailRes.body.data.movements.map((m) => m.type);
    expect(types).toContain('CREATED');
    expect(types).toContain('STATUS_CHANGED');
    expect(types).toContain('ASSIGNED');
  });

  it('links an asset to a ticket on creation and exposes asset details to technician', async () => {
    const ownAssetRes = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        name: 'ThinkPad T14',
        type: 'NOTEBOOK',
        assetTag: `PAT-2001-${suffix}`,
        status: 'IN_USE',
        assignedToId: emp1.id,
      });
    expect(ownAssetRes.status).toBe(201);
    const ownAsset = ownAssetRes.body.data;
    createdAssetIds.push(ownAsset.id);

    const otherAssetRes = await request(app)
      .post('/api/assets')
      .set('Authorization', `Bearer ${techToken}`)
      .send({
        name: 'Impressora HP',
        type: 'PRINTER',
        assetTag: `PAT-2002-${suffix}`,
        status: 'IN_USE',
        assignedToId: emp2.id,
      });
    expect(otherAssetRes.status).toBe(201);
    const otherAsset = otherAssetRes.body.data;
    createdAssetIds.push(otherAsset.id);

    // EMPLOYEE cannot link another employee's asset
    const badTicket = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({
        title: 'Problema na impressora de outro setor',
        description: 'Teste com ativo de terceiros.',
        categoryId: category.id,
        priority: 'MEDIUM',
        assetId: otherAsset.id,
      });
    expect(badTicket.status).toBe(403);

    // EMPLOYEE can link their own asset
    const goodTicket = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${emp1Token}`)
      .send({
        title: 'Notebook ThinkPad não liga',
        description: 'Equipamento não dá sinal ao pressionar botão power.',
        categoryId: category.id,
        priority: 'HIGH',
        assetId: ownAsset.id,
      });
    expect(goodTicket.status).toBe(201);
    const ticket = goodTicket.body.ticket;
    createdTicketIds.push(ticket.id);

    // Technician views ticket detail and sees linked asset
    const ticketDetail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(ticketDetail.status).toBe(200);
    expect(ticketDetail.body.ticket.asset?.id).toBe(ownAsset.id);
    expect(ticketDetail.body.ticket.asset?.assetTag).toBe(`PAT-2001-${suffix}`);

    // Asset detail includes linked ticket
    const assetDetail = await request(app)
      .get(`/api/assets/${ownAsset.id}`)
      .set('Authorization', `Bearer ${techToken}`);
    expect(assetDetail.status).toBe(200);
    expect(assetDetail.body.data.tickets).toHaveLength(1);
    expect(assetDetail.body.data.tickets[0].id).toBe(ticket.id);
  });
});
