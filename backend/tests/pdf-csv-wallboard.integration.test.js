import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

describe('PDF Custody Term, CSV Bulk Imports & Wallboard API', () => {
  const app = createApp();
  const suffix = Date.now();

  let adminUser;
  let techUser;
  let empUser;
  let otherEmp;
  let adminToken;
  let techToken;
  let empToken;
  let otherEmpToken;
  let asset;
  const createdUserIds = [];
  const createdAssetIds = [];

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Test@1234', 10);

    adminUser = await prisma.user.create({
      data: {
        name: 'PCW Admin',
        email: `pcw-admin-${suffix}@test.local`,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
    });
    techUser = await prisma.user.create({
      data: {
        name: 'PCW Tech',
        email: `pcw-tech-${suffix}@test.local`,
        passwordHash,
        role: 'TECHNICIAN',
        active: true,
      },
    });
    empUser = await prisma.user.create({
      data: {
        name: 'PCW Emp',
        email: `pcw-emp-${suffix}@test.local`,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });
    otherEmp = await prisma.user.create({
      data: {
        name: 'PCW Other',
        email: `pcw-other-${suffix}@test.local`,
        passwordHash,
        role: 'EMPLOYEE',
        active: true,
      },
    });
    createdUserIds.push(adminUser.id, techUser.id, empUser.id, otherEmp.id);

    const login = async (email) => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Test@1234' });
      return res.body.accessToken;
    };

    [adminToken, techToken, empToken, otherEmpToken] = await Promise.all([
      login(adminUser.email),
      login(techUser.email),
      login(empUser.email),
      login(otherEmp.email),
    ]);

    asset = await prisma.asset.create({
      data: {
        name: 'Notebook Termo PDF',
        type: 'NOTEBOOK',
        assetTag: `TAG-PDF-${suffix}`,
        status: 'IN_USE',
        assignedToId: empUser.id,
      },
    });
    createdAssetIds.push(asset.id);
  });

  afterAll(async () => {
    if (createdAssetIds.length) {
      await prisma.assetMovement.deleteMany({ where: { assetId: { in: createdAssetIds } } });
      await prisma.asset.deleteMany({ where: { id: { in: createdAssetIds } } });
    }
    if (createdUserIds.length) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  it('generates PDF custody term for assigned employee and blocks unrelated employee', async () => {
    const forbidden = await request(app)
      .get(`/api/assets/${asset.id}/custody-pdf`)
      .set('Authorization', `Bearer ${otherEmpToken}`);
    expect(forbidden.status).toBe(403);

    const res = await request(app)
      .get(`/api/assets/${asset.id}/custody-pdf`)
      .set('Authorization', `Bearer ${empToken}`)
      .buffer(true)
      .parse((resStream, cb) => {
        const chunks = [];
        resStream.on('data', (c) => chunks.push(c));
        resStream.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.body.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('bulk imports assets and users from CSV (ADMIN only) and handles duplicates', async () => {
    const nonAdmin = await request(app)
      .post('/api/assets/import')
      .set('Authorization', `Bearer ${techToken}`)
      .send({ csv: 'assetTag,name,type\nX1,Test,NOTEBOOK' });
    expect(nonAdmin.status).toBe(403);

    const assetCsv = [
      'assetTag;name;type;status',
      `CSV-NB-${suffix};Notebook CSV 1;NOTEBOOK;IN_STOCK`,
      `TAG-PDF-${suffix};Duplicate Tag;NOTEBOOK;IN_STOCK`,
    ].join('\n');

    const assetRes = await request(app)
      .post('/api/assets/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csv: assetCsv });
    expect(assetRes.status).toBe(200);
    expect(assetRes.body.data.createdCount).toBe(1);
    expect(assetRes.body.data.skippedCount).toBe(1);

    const importedAsset = await prisma.asset.findUnique({
      where: { assetTag: `CSV-NB-${suffix}` },
    });
    expect(importedAsset).toBeTruthy();
    createdAssetIds.push(importedAsset.id);

    const importedEmail = `csv-user-${suffix}@test.local`;
    const userCsv = [
      'name,email,password,role',
      `CSV User,${importedEmail},Senha@123,EMPLOYEE`,
      `Dup User,${empUser.email},Senha@123,EMPLOYEE`,
      `Short Pass,short-${suffix}@test.local,123456,EMPLOYEE`,
    ].join('\n');

    const userRes = await request(app)
      .post('/api/users/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csv: userCsv });
    expect(userRes.status).toBe(200);
    expect(userRes.body.data.createdCount).toBe(1);
    expect(userRes.body.data.skippedCount).toBe(2);

    const importedUser = await prisma.user.findUnique({ where: { email: importedEmail } });
    expect(importedUser).toBeTruthy();
    createdUserIds.push(importedUser.id);
  });

  it('returns wallboard counters, urgent tickets, and technician availability for TECHNICIAN/ADMIN and blocks EMPLOYEE', async () => {
    const empRes = await request(app)
      .get('/api/dashboard/wallboard')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empRes.status).toBe(403);

    const techRes = await request(app)
      .get('/api/dashboard/wallboard')
      .set('Authorization', `Bearer ${techToken}`);
    expect(techRes.status).toBe(200);
    expect(techRes.body.data.counters).toBeDefined();
    expect(Array.isArray(techRes.body.data.urgentTickets)).toBe(true);
    expect(Array.isArray(techRes.body.data.technicians)).toBe(true);
  });
});
