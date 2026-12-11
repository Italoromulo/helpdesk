import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { USER_PUBLIC_SELECT } from '../tickets/tickets.service.js';

const ASSET_INCLUDE = {
  department: { select: { id: true, name: true } },
  assignedTo: { select: USER_PUBLIC_SELECT },
};

function parseOptionalDate(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const assetsService = {
  async list(query, user) {
    const {
      search,
      type,
      status,
      departmentId,
      assignedToId,
      page = 1,
      limit = 15,
    } = query;

    const where = {};

    if (user.role === 'EMPLOYEE') {
      where.assignedToId = user.id;
    } else {
      if (departmentId) where.departmentId = departmentId;
      if (assignedToId) where.assignedToId = assignedToId;
    }

    if (type) where.type = type;
    if (status) where.status = status;

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { assetTag: { contains: search, mode: 'insensitive' } },
        { serialNumber: { contains: search, mode: 'insensitive' } },
        { manufacturer: { contains: search, mode: 'insensitive' } },
        { model: { contains: search, mode: 'insensitive' } },
      ];
    }

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      prisma.asset.findMany({
        where,
        include: ASSET_INCLUDE,
        orderBy: [{ updatedAt: 'desc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      prisma.asset.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async getById(id, user) {
    const asset = await prisma.asset.findUnique({
      where: { id },
      include: {
        ...ASSET_INCLUDE,
        movements: {
          orderBy: { createdAt: 'desc' },
          include: {
            actor: { select: USER_PUBLIC_SELECT },
          },
        },
        tickets: {
          orderBy: { createdAt: 'desc' },
          take: 15,
          select: {
            id: true,
            protocol: true,
            title: true,
            status: true,
            priority: true,
            createdAt: true,
          },
        },
      },
    });

    if (!asset) {
      throw new AppError('Ativo não encontrado.', 404, 'ASSET_NOT_FOUND');
    }

    if (user.role === 'EMPLOYEE' && asset.assignedToId !== user.id) {
      throw new AppError(
        'Você não tem permissão para visualizar este ativo.',
        403,
        'FORBIDDEN'
      );
    }

    return asset;
  },

  async create(payload, user, meta = {}) {
    const existingTag = await prisma.asset.findUnique({
      where: { assetTag: payload.assetTag },
    });
    if (existingTag) {
      throw new AppError(
        'Já existe um ativo com este código patrimonial.',
        409,
        'ASSET_TAG_EXISTS'
      );
    }

    if (payload.serialNumber) {
      const existingSerial = await prisma.asset.findUnique({
        where: { serialNumber: payload.serialNumber },
      });
      if (existingSerial) {
        throw new AppError(
          'Já existe um ativo com este número de série.',
          409,
          'SERIAL_NUMBER_EXISTS'
        );
      }
    }

    const asset = await prisma.$transaction(async (tx) => {
      const created = await tx.asset.create({
        data: {
          name: payload.name,
          type: payload.type,
          assetTag: payload.assetTag,
          serialNumber: payload.serialNumber || null,
          manufacturer: payload.manufacturer || null,
          model: payload.model || null,
          status: payload.status || (payload.assignedToId ? 'IN_USE' : 'IN_STOCK'),
          departmentId: payload.departmentId || null,
          assignedToId: payload.assignedToId || null,
          purchaseDate: parseOptionalDate(payload.purchaseDate) ?? null,
          warrantyUntil: parseOptionalDate(payload.warrantyUntil) ?? null,
          notes: payload.notes || null,
        },
        include: ASSET_INCLUDE,
      });

      await tx.assetMovement.create({
        data: {
          assetId: created.id,
          actorId: user.id,
          type: 'CREATED',
          description: `Ativo ${created.assetTag} cadastrado no inventário`,
          toValue: created.status,
        },
      });

      await auditService.log(
        {
          actorId: user.id,
          action: 'ASSET_CREATED',
          entityType: 'Asset',
          entityId: created.id,
          metadata: { assetTag: created.assetTag, type: created.type },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );

      return created;
    });

    return asset;
  },

  async update(id, payload, user, meta = {}) {
    const existing = await prisma.asset.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Ativo não encontrado.', 404, 'ASSET_NOT_FOUND');
    }

    if (payload.assetTag && payload.assetTag !== existing.assetTag) {
      const dupTag = await prisma.asset.findUnique({
        where: { assetTag: payload.assetTag },
      });
      if (dupTag) {
        throw new AppError(
          'Já existe um ativo com este código patrimonial.',
          409,
          'ASSET_TAG_EXISTS'
        );
      }
    }

    if (
      payload.serialNumber &&
      payload.serialNumber !== existing.serialNumber
    ) {
      const dupSerial = await prisma.asset.findUnique({
        where: { serialNumber: payload.serialNumber },
      });
      if (dupSerial) {
        throw new AppError(
          'Já existe um ativo com este número de série.',
          409,
          'SERIAL_NUMBER_EXISTS'
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const data = {
        ...(payload.name !== undefined ? { name: payload.name } : {}),
        ...(payload.type !== undefined ? { type: payload.type } : {}),
        ...(payload.assetTag !== undefined ? { assetTag: payload.assetTag } : {}),
        ...(payload.serialNumber !== undefined
          ? { serialNumber: payload.serialNumber || null }
          : {}),
        ...(payload.manufacturer !== undefined
          ? { manufacturer: payload.manufacturer || null }
          : {}),
        ...(payload.model !== undefined ? { model: payload.model || null } : {}),
        ...(payload.status !== undefined ? { status: payload.status } : {}),
        ...(payload.departmentId !== undefined
          ? { departmentId: payload.departmentId || null }
          : {}),
        ...(payload.assignedToId !== undefined
          ? {
              assignedToId: payload.assignedToId || null,
              ...((payload.assignedToId || null) !== existing.assignedToId
                ? { custodyAcceptedAt: null, custodyAcceptedByIp: null }
                : {}),
            }
          : {}),
        ...(payload.purchaseDate !== undefined
          ? { purchaseDate: parseOptionalDate(payload.purchaseDate) }
          : {}),
        ...(payload.warrantyUntil !== undefined
          ? { warrantyUntil: parseOptionalDate(payload.warrantyUntil) }
          : {}),
        ...(payload.notes !== undefined ? { notes: payload.notes || null } : {}),
      };

      const saved = await tx.asset.update({
        where: { id },
        data,
        include: ASSET_INCLUDE,
      });

      const movements = [];

      if (payload.status !== undefined && payload.status !== existing.status) {
        movements.push({
          assetId: id,
          actorId: user.id,
          type: 'STATUS_CHANGED',
          description: `Status alterado de ${existing.status} para ${payload.status}`,
          fromValue: existing.status,
          toValue: payload.status,
        });
      }

      if (
        payload.assignedToId !== undefined &&
        (payload.assignedToId || null) !== existing.assignedToId
      ) {
        movements.push({
          assetId: id,
          actorId: user.id,
          type: payload.assignedToId ? 'ASSIGNED' : 'UNASSIGNED',
          description: payload.assignedToId
            ? `Ativo atribuído para ${saved.assignedTo?.name || payload.assignedToId}`
            : 'Responsável pelo ativo removido',
          fromValue: existing.assignedToId || null,
          toValue: payload.assignedToId || null,
        });
      }

      if (
        payload.departmentId !== undefined &&
        (payload.departmentId || null) !== existing.departmentId
      ) {
        movements.push({
          assetId: id,
          actorId: user.id,
          type: 'DEPARTMENT_CHANGED',
          description: `Departamento alterado para ${saved.department?.name || 'Nenhum'}`,
          fromValue: existing.departmentId || null,
          toValue: payload.departmentId || null,
        });
      }

      if (movements.length === 0) {
        movements.push({
          assetId: id,
          actorId: user.id,
          type: 'UPDATED',
          description: 'Dados cadastrais do ativo atualizados',
        });
      }

      await tx.assetMovement.createMany({ data: movements });

      await auditService.log(
        {
          actorId: user.id,
          action: 'ASSET_UPDATED',
          entityType: 'Asset',
          entityId: id,
          metadata: { assetTag: saved.assetTag, movements: movements.map((m) => m.type) },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );

      return saved;
    });

    return updated;
  },

  async acceptCustody(id, user, meta = {}) {
    const asset = await prisma.asset.findUnique({ where: { id } });
    if (!asset) {
      throw new AppError('Ativo não encontrado.', 404, 'ASSET_NOT_FOUND');
    }
    if (asset.assignedToId !== user.id) {
      throw new AppError(
        'Apenas o colaborador responsável pode aceitar o termo deste ativo.',
        403,
        'FORBIDDEN'
      );
    }

    return prisma.$transaction(async (tx) => {
      const saved = await tx.asset.update({
        where: { id },
        data: {
          custodyAcceptedAt: new Date(),
          custodyAcceptedByIp: meta.ipAddress || null,
        },
        include: ASSET_INCLUDE,
      });

      await tx.assetMovement.create({
        data: {
          assetId: id,
          actorId: user.id,
          type: 'UPDATED',
          description: `Termo de responsabilidade aceito por ${user.name || user.email}`,
        },
      });

      await auditService.log(
        {
          actorId: user.id,
          action: 'ASSET_CUSTODY_ACCEPTED',
          entityType: 'Asset',
          entityId: id,
          metadata: { assetTag: asset.assetTag },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );

      return saved;
    });
  },
};
