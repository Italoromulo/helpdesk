import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { createNamedEntityService } from '../../utils/namedEntity.js';

const baseService = createNamedEntityService({
  model: 'category',
  entityType: 'Category',
  label: 'Category',
  codePrefix: 'CATEGORY',
});

export const categoriesService = {
  list: baseService.list,

  async create(
    { name, description, active, requiresApproval = false, formSchema = null, defaultTasks = null },
    actorId,
    meta = {}
  ) {
    const existing = await prisma.category.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      throw new AppError('Category name already exists', 409, 'CATEGORY_EXISTS');
    }

    return prisma.$transaction(async (tx) => {
      const created = await tx.category.create({
        data: {
          name,
          description: description ?? null,
          active: active ?? true,
          requiresApproval: Boolean(requiresApproval),
          formSchema: formSchema ?? undefined,
          defaultTasks: defaultTasks ?? undefined,
        },
      });

      await auditService.log(
        {
          actorId,
          action: 'CATEGORY_CREATED',
          entityType: 'Category',
          entityId: created.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          details: {
            name: created.name,
            active: created.active,
            requiresApproval: created.requiresApproval,
          },
        },
        tx
      );

      return created;
    });
  },

  async update(id, data, actorId, meta = {}) {
    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }

    if (data.name !== undefined && data.name.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await prisma.category.findFirst({
        where: { name: { equals: data.name, mode: 'insensitive' }, id: { not: id } },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError('Category name already exists', 409, 'CATEGORY_EXISTS');
      }
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.category.update({
        where: { id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.active !== undefined ? { active: data.active } : {}),
          ...(data.requiresApproval !== undefined
            ? { requiresApproval: data.requiresApproval }
            : {}),
          ...(data.formSchema !== undefined ? { formSchema: data.formSchema } : {}),
          ...(data.defaultTasks !== undefined ? { defaultTasks: data.defaultTasks } : {}),
        },
      });

      await auditService.log(
        {
          actorId,
          action: 'CATEGORY_UPDATED',
          entityType: 'Category',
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

export default categoriesService;
