import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app.js';

describe('Comments & Protected Attachments Integration Tests', () => {
  const app = createApp();
  const runId = Date.now();
  const createdUserIds = [];
  const createdCategoryIds = [];
  const createdTicketIds = [];
  const uploadedStorageKeys = [];

  const uniqueName = (prefix) =>
    `${prefix}-${runId}-${Math.random().toString(36).slice(2, 7)}`;
  const uniqueEmail = (prefix) => `${uniqueName(prefix)}@test.local`;

  // Valid minimal magic-byte buffers
  const VALID_PNG_BUFFER = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde,
  ]);
  const VALID_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
  const SPOOFED_PNG_BUFFER = Buffer.from('MZ\x90\x00This is not a real PNG file');
  const EXE_BUFFER = Buffer.from('MZ\x90\x00\x03\x00\x00\x00');

  async function createTestUser({ name, role = 'EMPLOYEE' }) {
    const email = uniqueEmail(role.toLowerCase());
    const password = 'TestPassword123!';
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role,
        active: true,
      },
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    return { user, accessToken: loginRes.body.accessToken };
  }

  async function createTicket(token, titlePrefix = 'CommAttach') {
    const res = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: uniqueName(titlePrefix),
        description: 'Integration test ticket for comments and attachments',
        categoryId: category.id,
        priority: 'MEDIUM',
      });

    expect(res.status).toBe(201);
    createdTicketIds.push(res.body.ticket.id);
    return res.body.ticket;
  }

  let admin;
  let employee1;
  let employee2;
  let tech1;
  let tech2;
  let category;

  beforeAll(async () => {
    await prisma.$connect();

    admin = await createTestUser({ name: 'CA Admin', role: 'ADMIN' });
    employee1 = await createTestUser({ name: 'CA Emp1', role: 'EMPLOYEE' });
    employee2 = await createTestUser({ name: 'CA Emp2', role: 'EMPLOYEE' });
    tech1 = await createTestUser({ name: 'CA Tech1', role: 'TECHNICIAN' });
    tech2 = await createTestUser({ name: 'CA Tech2', role: 'TECHNICIAN' });

    category = await prisma.category.create({
      data: { name: uniqueName('CACat'), active: true },
    });
    createdCategoryIds.push(category.id);
  });

  afterAll(async () => {
    for (const key of uploadedStorageKeys) {
      const fullPath = path.resolve(env.UPLOAD_DIR, key);
      await fs.unlink(fullPath).catch(() => {});
    }

    if (createdTicketIds.length > 0) {
      await prisma.ticket.deleteMany({
        where: { id: { in: createdTicketIds } },
      });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('1. Assigned TECHNICIAN adds internal note -> visible to TECHNICIAN/ADMIN in GET /api/tickets/:id, stripped for EMPLOYEE', async () => {
    const ticket = await createTicket(employee1.accessToken, 'InternalNote');

    const claimRes = await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${tech1.accessToken}`);
    expect(claimRes.status).toBe(200);

    const noteRes = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ content: 'Internal investigation note', isInternal: true });

    expect(noteRes.status).toBe(201);
    expect(noteRes.body.comment.isInternal).toBe(true);
    expect(noteRes.body.comment.content).toBe('Internal investigation note');

    const pubRes = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ content: 'Public reply for employee', isInternal: false });
    expect(pubRes.status).toBe(201);

    const techDetail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${tech1.accessToken}`);
    expect(techDetail.status).toBe(200);
    expect(techDetail.body.ticket.comments).toHaveLength(2);

    const adminDetail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(adminDetail.status).toBe(200);
    expect(adminDetail.body.ticket.comments).toHaveLength(2);

    const empDetail = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${employee1.accessToken}`);
    expect(empDetail.status).toBe(200);
    expect(empDetail.body.ticket.comments).toHaveLength(1);
    expect(empDetail.body.ticket.comments[0].isInternal).toBe(false);
    expect(empDetail.body.ticket.comments[0].content).toBe('Public reply for employee');
  });

  it('2. EMPLOYEE attempting to post an internal note (isInternal: true) receives 403', async () => {
    const ticket = await createTicket(employee1.accessToken, 'EmpInternalBlocked');

    const res = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ content: 'Trying internal note', isInternal: true });

    expect(res.status).toBe(403);
  });

  it('3. EMPLOYEE posting public comment on WAITING_USER ticket auto-transitions to IN_PROGRESS and records STATUS_CHANGED', async () => {
    const ticket = await createTicket(employee1.accessToken, 'WaitingUserReply');

    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .expect(200);

    await request(app)
      .patch(`/api/tickets/${ticket.id}/status`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ status: 'WAITING_USER' })
      .expect(200);

    const commentRes = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ content: 'Here is the requested info', isInternal: false });

    expect(commentRes.status).toBe(201);

    const detailRes = await request(app)
      .get(`/api/tickets/${ticket.id}`)
      .set('Authorization', `Bearer ${employee1.accessToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.ticket.status).toBe('IN_PROGRESS');

    const statusChangedEntries = detailRes.body.ticket.history.filter(
      (h) => h.action === 'STATUS_CHANGED' && h.oldValue === 'WAITING_USER' && h.newValue === 'IN_PROGRESS'
    );
    expect(statusChangedEntries.length).toBeGreaterThanOrEqual(1);

    const commentAddedEntries = detailRes.body.ticket.history.filter(
      (h) => h.action === 'COMMENT_ADDED'
    );
    expect(commentAddedEntries.length).toBeGreaterThanOrEqual(1);
  });

  it('4. TECHNICIAN cannot comment or upload attachment on unassigned OPEN ticket before claiming it (403)', async () => {
    const ticket = await createTicket(employee1.accessToken, 'UnassignedOpen');

    const commentRes = await request(app)
      .post(`/api/tickets/${ticket.id}/comments`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ content: 'Trying to comment before claiming' });
    expect(commentRes.status).toBe(403);

    const uploadRes = await request(app)
      .post(`/api/tickets/${ticket.id}/attachments`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .attach('files', VALID_PNG_BUFFER, { filename: 'screenshot.png', contentType: 'image/png' });
    expect(uploadRes.status).toBe(403);
  });

  it('5. Comments and uploads are blocked on CLOSED and CANCELLED tickets (400)', async () => {
    // CANCELLED ticket
    const cancelledTicket = await createTicket(employee1.accessToken, 'CancelledTicket');
    await request(app)
      .patch(`/api/tickets/${cancelledTicket.id}/status`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ status: 'CANCELLED' })
      .expect(200);

    const cancelCommentRes = await request(app)
      .post(`/api/tickets/${cancelledTicket.id}/comments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ content: 'Comment on cancelled' });
    expect(cancelCommentRes.status).toBe(400);

    const cancelUploadRes = await request(app)
      .post(`/api/tickets/${cancelledTicket.id}/attachments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .attach('files', VALID_PNG_BUFFER, { filename: 'test.png', contentType: 'image/png' });
    expect(cancelUploadRes.status).toBe(400);

    // CLOSED ticket
    const closedTicket = await createTicket(employee1.accessToken, 'ClosedTicket');
    await request(app)
      .post(`/api/tickets/${closedTicket.id}/claim`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .expect(200);
    await request(app)
      .patch(`/api/tickets/${closedTicket.id}/status`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .send({ status: 'RESOLVED' })
      .expect(200);
    await request(app)
      .patch(`/api/tickets/${closedTicket.id}/status`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ status: 'CLOSED' })
      .expect(200);

    const closedCommentRes = await request(app)
      .post(`/api/tickets/${closedTicket.id}/comments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .send({ content: 'Comment on closed' });
    expect(closedCommentRes.status).toBe(400);

    const closedUploadRes = await request(app)
      .post(`/api/tickets/${closedTicket.id}/attachments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .attach('files', VALID_PNG_BUFFER, { filename: 'test.png', contentType: 'image/png' });
    expect(closedUploadRes.status).toBe(400);
  });

  it('6. Attachment upload rejects .exe (400), rejects >5MB (400), rejects spoofed .png with non-PNG magic bytes (400)', async () => {
    const ticket = await createTicket(employee1.accessToken, 'InvalidAttachments');

    // Reject .exe
    const exeRes = await request(app)
      .post(`/api/tickets/${ticket.id}/attachments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .attach('files', EXE_BUFFER, { filename: 'malware.exe', contentType: 'application/x-msdownload' });
    expect(exeRes.status).toBe(400);

    // Reject >5MB
    const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 10, 0x41);
    const bigRes = await request(app)
      .post(`/api/tickets/${ticket.id}/attachments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .attach('files', oversizedBuffer, { filename: 'huge.txt', contentType: 'text/plain' });
    expect(bigRes.status).toBe(400);

    // Reject spoofed .png
    const spoofRes = await request(app)
      .post(`/api/tickets/${ticket.id}/attachments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .attach('files', SPOOFED_PNG_BUFFER, { filename: 'fake.png', contentType: 'image/png' });
    expect(spoofRes.status).toBe(400);
  });

  it('7. Valid .png and .pdf upload saves to UPLOAD_DIR; download streams with Content-Disposition & nosniff for authorized users and returns 403 for unauthorized users', async () => {
    const ticket = await createTicket(employee1.accessToken, 'ValidAttachments');

    await request(app)
      .post(`/api/tickets/${ticket.id}/claim`)
      .set('Authorization', `Bearer ${tech1.accessToken}`)
      .expect(200);

    const uploadRes = await request(app)
      .post(`/api/tickets/${ticket.id}/attachments`)
      .set('Authorization', `Bearer ${employee1.accessToken}`)
      .attach('files', VALID_PNG_BUFFER, { filename: 'evidence.png', contentType: 'image/png' })
      .attach('files', VALID_PDF_BUFFER, { filename: 'report.pdf', contentType: 'application/pdf' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.attachments).toHaveLength(2);

    for (const att of uploadRes.body.attachments) {
      uploadedStorageKeys.push(att.storageKey);
      const savedPath = path.resolve(env.UPLOAD_DIR, att.storageKey);
      const stat = await fs.stat(savedPath);
      expect(stat.isFile()).toBe(true);
    }

    const pngAttachment = uploadRes.body.attachments.find((a) => a.originalName === 'evidence.png');
    expect(pngAttachment).toBeDefined();

    // Authorized EMPLOYEE owner can download
    const empDownload = await request(app)
      .get(`/api/attachments/${pngAttachment.id}/download`)
      .set('Authorization', `Bearer ${employee1.accessToken}`);
    expect(empDownload.status).toBe(200);
    expect(empDownload.headers['content-disposition']).toMatch(/attachment/);
    expect(empDownload.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(Buffer.from(empDownload.body), VALID_PNG_BUFFER)).toBe(0);

    // Authorized assigned TECHNICIAN can download
    const tech1Download = await request(app)
      .get(`/api/attachments/${pngAttachment.id}/download`)
      .set('Authorization', `Bearer ${tech1.accessToken}`);
    expect(tech1Download.status).toBe(200);

    // Unauthorized other EMPLOYEE receives 403
    const emp2Download = await request(app)
      .get(`/api/attachments/${pngAttachment.id}/download`)
      .set('Authorization', `Bearer ${employee2.accessToken}`);
    expect(emp2Download.status).toBe(403);

    // Unauthorized non-assigned TECHNICIAN receives 403
    const tech2Download = await request(app)
      .get(`/api/attachments/${pngAttachment.id}/download`)
      .set('Authorization', `Bearer ${tech2.accessToken}`);
    expect(tech2Download.status).toBe(403);
  });
});
