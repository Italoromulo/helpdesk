import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { parseCsv } from '../../utils/csv.js';

const BCRYPT_SALT_ROUNDS = 10;

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  departmentId: true,
  active: true,
  isAvailable: true,
  unavailableUntil: true,
  onCallShift: true,
  createdAt: true,
  updatedAt: true,
  department: {
    select: {
      id: true,
      name: true,
    },
  },
};

async function ensureDepartmentExists(departmentId) {
  if (!departmentId) {
    return;
  }

  const department = await prisma.department.findUnique({
    where: { id: departmentId },
    select: { id: true, active: true },
  });

  if (!department || !department.active) {
    throw new AppError('Department not found or inactive', 400, 'INVALID_DEPARTMENT');
  }
}

export const usersService = {
  /**
   * List users with optional filtering and pagination, excluding passwordHash.
   */
  async list({ role, active, departmentId, search, page = 1, limit = 15 } = {}) {
    const where = {};

    if (role !== undefined) {
      where.role = role;
    }
    if (active !== undefined) {
      where.active = active;
    }
    if (departmentId !== undefined) {
      where.departmentId = departmentId;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: USER_SELECT,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      data: users,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  /**
   * List active technicians for ticket assignment dropdowns.
   */
  async listTechnicians() {
    return prisma.user.findMany({
      where: {
        role: 'TECHNICIAN',
        active: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        department: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  },

  /**
   * Get single user by ID without passwordHash.
   */
  async getById(id) {
    const user = await prisma.user.findUnique({
      where: { id },
      select: USER_SELECT,
    });

    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    return user;
  },

  /**
   * Admin-initiated user creation. Hashes password and logs USER_CREATED.
   */
  async create({ name, email, password, role, departmentId, active }, actorId, meta = {}) {
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new AppError('Email already in use', 409, 'EMAIL_IN_USE');
    }

    await ensureDepartmentExists(departmentId);

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    return prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role,
          departmentId: departmentId ?? null,
          active: active ?? true,
        },
        select: USER_SELECT,
      });

      await auditService.log(
        {
          actorId,
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: created.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          details: {
            role: created.role,
            departmentId: created.departmentId,
            active: created.active,
          },
        },
        tx
      );

      return created;
    });
  },

  /**
   * Update user profile fields (name, email, role, departmentId) and log USER_UPDATED.
   */
  async update(id, data, actorId, meta = {}) {
    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, role: true, active: true },
    });

    if (!existing) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    if (
      existing.role === 'ADMIN' &&
      existing.active &&
      data.role !== undefined &&
      data.role !== 'ADMIN'
    ) {
      const otherActiveAdmins = await prisma.user.count({
        where: { role: 'ADMIN', active: true, id: { not: id } },
      });
      if (otherActiveAdmins === 0) {
        throw new AppError(
          'Cannot demote the last active administrator',
          400,
          'LAST_ADMIN_PROTECTED'
        );
      }
    }

    if (data.email !== undefined && data.email !== existing.email) {
      const duplicate = await prisma.user.findUnique({
        where: { email: data.email },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError('Email already in use', 409, 'EMAIL_IN_USE');
      }
    }

    if (data.departmentId !== undefined) {
      await ensureDepartmentExists(data.departmentId);
    }

    const updateData = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.role !== undefined) updateData.role = data.role;
    if (data.departmentId !== undefined) updateData.departmentId = data.departmentId;

    return prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: updateData,
        select: USER_SELECT,
      });

      await auditService.log(
        {
          actorId,
          action: 'USER_UPDATED',
          entityType: 'User',
          entityId: updated.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          details: { updatedFields: Object.keys(updateData) },
        },
        tx
      );

      return updated;
    });
  },

  /**
   * Activate or deactivate a user inside a transaction.
   * Deactivation revokes active refresh tokens and, for TECHNICIANs,
   * atomically unassigns OPEN / IN_PROGRESS / WAITING_USER tickets back to OPEN with TicketHistory entries.
   */
  async setStatus(id, active, actorId, meta = {}) {
    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, active: true },
    });

    if (!existing) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    if (!active && existing.role === 'ADMIN' && existing.active) {
      const otherActiveAdmins = await prisma.user.count({
        where: { role: 'ADMIN', active: true, id: { not: id } },
      });
      if (otherActiveAdmins === 0) {
        throw new AppError(
          'Cannot deactivate the last active administrator',
          400,
          'LAST_ADMIN_PROTECTED'
        );
      }
    }

    const now = new Date();

    return prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { active },
        select: USER_SELECT,
      });

      let unassignedTicketCount = 0;

      if (active === false) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: now },
        });

        if (existing.role === 'TECHNICIAN') {
          const affectedTickets = await tx.ticket.findMany({
            where: {
              technicianId: id,
              status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_USER'] },
            },
            select: {
              id: true,
              status: true,
            },
          });

          if (affectedTickets.length > 0) {
            unassignedTicketCount = affectedTickets.length;

            await tx.ticket.updateMany({
              where: {
                id: { in: affectedTickets.map((ticket) => ticket.id) },
              },
              data: {
                technicianId: null,
                status: 'OPEN',
              },
            });

            const historyEntries = affectedTickets.flatMap((ticket) => {
              const entries = [
                {
                  ticketId: ticket.id,
                  actorId,
                  action: 'UNASSIGNED',
                  field: 'technicianId',
                  oldValue: id,
                  newValue: null,
                  metadata: { reason: 'TECHNICIAN_DEACTIVATED' },
                },
              ];

              if (ticket.status !== 'OPEN') {
                entries.push({
                  ticketId: ticket.id,
                  actorId,
                  action: 'STATUS_CHANGED',
                  field: 'status',
                  oldValue: ticket.status,
                  newValue: 'OPEN',
                  metadata: { reason: 'TECHNICIAN_DEACTIVATED' },
                });
              }

              return entries;
            });

            await tx.ticketHistory.createMany({
              data: historyEntries,
            });
          }
        }
      }

      await auditService.log(
        {
          actorId,
          action: 'USER_STATUS_CHANGED',
          entityType: 'User',
          entityId: updated.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          details: {
            previousActive: existing.active,
            active: updated.active,
            role: updated.role,
            ...(unassignedTicketCount > 0 ? { unassignedTicketCount } : {}),
          },
        },
        tx
      );

      return updated;
    });
  },

  async updateAvailability(userId, { isAvailable, unavailableUntil, onCallShift }) {
    const data = {};
    if (isAvailable !== undefined) data.isAvailable = isAvailable;
    if (unavailableUntil !== undefined) {
      data.unavailableUntil = unavailableUntil ? new Date(unavailableUntil) : null;
    }
    if (onCallShift !== undefined) data.onCallShift = onCallShift || null;

    return prisma.user.update({
      where: { id: userId },
      data,
      select: USER_SELECT,
    });
  },

  async importCsv(csvText, actorId, meta = {}) {
    const rows = parseCsv(csvText);
    if (rows.length === 0) {
      throw new AppError('O arquivo CSV está vazio ou sem linhas válidas.', 400, 'EMPTY_CSV');
    }

    const departments = await prisma.department.findMany({
      select: { id: true, name: true },
    });
    const deptByName = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));

    let createdCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (const row of rows) {
      try {
        const name = (row.name || row.nome || '').trim();
        const email = (row.email || '').trim().toLowerCase();
        const password = (row.password || row.senha || 'Support@123').trim();
        const rawRole = (row.role || row.perfil || 'EMPLOYEE').trim().toUpperCase();
        const role = ['EMPLOYEE', 'TECHNICIAN', 'ADMIN'].includes(rawRole)
          ? rawRole
          : 'EMPLOYEE';
        const deptName = (row.department || row.departamento || '').trim().toLowerCase();

        if (name.length < 2) {
          throw new Error('Nome inválido (mínimo 2 caracteres).');
        }
        if (!email.includes('@')) {
          throw new Error('E-mail inválido.');
        }
        if (password.length < 8) {
          throw new Error('Senha deve ter pelo menos 8 caracteres.');
        }

        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) {
          skippedCount += 1;
          errors.push({ row: row._rowNumber, message: `E-mail ${email} já cadastrado.` });
          continue;
        }

        await this.create(
          {
            name,
            email,
            password,
            role,
            departmentId: deptName ? deptByName.get(deptName) || null : null,
          },
          actorId,
          meta
        );
        createdCount += 1;
      } catch (err) {
        skippedCount += 1;
        errors.push({ row: row._rowNumber, message: err?.message || 'Linha inválida.' });
      }
    }

    return { createdCount, skippedCount, errors };
  },

  async exportGdprData(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...USER_SELECT,
        anonymizedAt: true,
      },
    });
    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    const [ticketsRequested, commentsAuthored, assignedAssets, ratingsSubmitted] =
      await Promise.all([
        prisma.ticket.findMany({
          where: { requesterId: userId },
          select: { id: true, protocol: true, title: true, status: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.ticketComment.findMany({
          where: { authorId: userId },
          select: { id: true, ticketId: true, content: true, isInternal: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.asset.findMany({
          where: { assignedToId: userId },
          select: { id: true, assetTag: true, name: true, serialNumber: true, custodyAcceptedAt: true },
        }),
        prisma.ticketRating.findMany({
          where: { requesterId: userId },
          select: { id: true, ticketId: true, score: true, comment: true, createdAt: true },
        }),
      ]);

    return {
      exportedAt: new Date().toISOString(),
      user,
      ticketsRequested,
      commentsAuthored,
      assignedAssets,
      ratingsSubmitted,
    };
  },

  async anonymizeUser(userId, actorId, meta = {}) {
    if (userId === actorId) {
      throw new AppError(
        'Não é possível anonimizar o próprio usuário administrador.',
        400,
        'CANNOT_ANONYMIZE_SELF'
      );
    }

    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, active: true, anonymizedAt: true },
    });
    if (!existing) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    if (existing.anonymizedAt) {
      throw new AppError('Usuário já foi anonimizado.', 400, 'ALREADY_ANONYMIZED');
    }
    if (existing.role === 'ADMIN' && existing.active) {
      const otherAdmins = await prisma.user.count({
        where: { role: 'ADMIN', active: true, id: { not: userId } },
      });
      if (otherAdmins === 0) {
        throw new AppError(
          'Não é possível anonimizar o último administrador ativo.',
          409,
          'LAST_ADMIN'
        );
      }
    }

    const anonEmail = `anon-${userId.slice(0, 8)}@anonymized.local`;

    return prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          name: 'Usuário Anonimizado',
          email: anonEmail,
          active: false,
          totpEnabled: false,
          totpSecret: null,
          isAvailable: false,
          unavailableUntil: null,
          onCallShift: null,
          anonymizedAt: new Date(),
        },
        select: USER_SELECT,
      });

      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.passwordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.ticket.updateMany({
        where: { technicianId: userId, status: { in: ['IN_PROGRESS', 'WAITING_USER'] } },
        data: { technicianId: null, status: 'OPEN' },
      });

      await tx.asset.updateMany({
        where: { assignedToId: userId },
        data: { assignedToId: null, custodyAcceptedAt: null, custodyAcceptedByIp: null },
      });

      await auditService.log(
        {
          actorId,
          action: 'USER_ANONYMIZED',
          entityType: 'User',
          entityId: userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          details: { anonymizedEmail: anonEmail },
        },
        tx
      );

      return updated;
    });
  },
};

export default usersService;
