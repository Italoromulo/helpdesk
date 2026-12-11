import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';

const APPROVER_SELECT = { id: true, name: true, email: true };

export const departmentsService = {
  async list({ includeInactive = false } = {}) {
    return prisma.department.findMany({
      where: includeInactive ? undefined : { active: true },
      orderBy: { name: 'asc' },
      include: { approver: { select: APPROVER_SELECT } },
    });
  },

  async create({ name, description, active, approverId = null }, actorId, meta = {}) {
    const existing = await prisma.department.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      throw new AppError('Department name already exists', 409, 'DEPARTMENT_EXISTS');
    }

    return prisma.$transaction(async (tx) => {
      const created = await tx.department.create({
        data: {
          name,
          description: description ?? null,
          active: active ?? true,
          approverId: approverId || null,
        },
        include: { approver: { select: APPROVER_SELECT } },
      });

      await auditService.log(
        {
          actorId,
          action: 'DEPARTMENT_CREATED',
          entityType: 'Department',
          entityId: created.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          details: { name: created.name, active: created.active, approverId: created.approverId },
        },
        tx
      );

      return created;
    });
  },

  async update(id, data, actorId, meta = {}) {
    const existing = await prisma.department.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
    }

    if (data.name !== undefined && data.name.toLowerCase() !== existing.name.toLowerCase()) {
      const dup = await prisma.department.findFirst({
        where: { name: { equals: data.name, mode: 'insensitive' }, id: { not: id } },
        select: { id: true },
      });
      if (dup) {
        throw new AppError('Department name already exists', 409, 'DEPARTMENT_EXISTS');
      }
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.department.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.active !== undefined ? { active: data.active } : {}),
          ...(data.approverId !== undefined ? { approverId: data.approverId || null } : {}),
        },
        include: { approver: { select: APPROVER_SELECT } },
      });

      await auditService.log(
        {
          actorId,
          action: 'DEPARTMENT_UPDATED',
          entityType: 'Department',
          entityId: updated.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          details: { updatedFields: Object.keys(data) },
        },
        tx
      );

      return updated;
    });
  },
};

export default departmentsService;
