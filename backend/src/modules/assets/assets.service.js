import PDFDocument from 'pdfkit';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { parseCsv } from '../../utils/csv.js';
import { createAssetSchema } from './assets.schemas.js';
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

  async generateCustodyPdf(id, user) {
    const asset = await prisma.asset.findUnique({
      where: { id },
      include: ASSET_INCLUDE,
    });
    if (!asset) {
      throw new AppError('Ativo não encontrado.', 404, 'ASSET_NOT_FOUND');
    }
    if (user.role === 'EMPLOYEE' && asset.assignedToId !== user.id) {
      throw new AppError(
        'Você não tem permissão para baixar o termo deste ativo.',
        403,
        'FORBIDDEN'
      );
    }

    const buffer = await new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(18).fillColor('#0D5245').text('SupportDesk — Termo de Responsabilidade de Ativo');
      doc.moveDown(0.5);
      doc.fontSize(10).fillColor('#57606A').text(`Documento gerado em: ${new Date().toLocaleString('pt-BR')}`);
      doc.moveDown(1.2);

      doc.fontSize(12).fillColor('#11161A').text('1. Identificação do Equipamento', { underline: true });
      doc.moveDown(0.4);
      doc.fontSize(10.5);
      doc.text(`Código Patrimonial: ${asset.assetTag}`);
      doc.text(`Equipamento: ${asset.name}`);
      doc.text(`Tipo: ${asset.type}`);
      doc.text(`Fabricante / Modelo: ${[asset.manufacturer, asset.model].filter(Boolean).join(' / ') || 'Não informado'}`);
      doc.text(`Número de Série: ${asset.serialNumber || 'Não informado'}`);
      doc.text(`Departamento: ${asset.department?.name || 'Não vinculado'}`);
      doc.moveDown(1);

      doc.fontSize(12).fillColor('#11161A').text('2. Colaborador Responsável e Aceite Digital', { underline: true });
      doc.moveDown(0.4);
      doc.fontSize(10.5);
      doc.text(`Responsável: ${asset.assignedTo ? `${asset.assignedTo.name} (${asset.assignedTo.email})` : 'Não atribuído'}`);
      doc.text(
        `Status do Aceite: ${
          asset.custodyAcceptedAt
            ? `Aceito digitalmente em ${new Date(asset.custodyAcceptedAt).toLocaleString('pt-BR')}`
            : 'Pendente de aceite digital'
        }`
      );
      if (asset.custodyAcceptedByIp) {
        doc.text(`IP de registro do aceite: ${asset.custodyAcceptedByIp}`);
      }
      doc.moveDown(1);

      doc.fontSize(12).fillColor('#11161A').text('3. Declaração de Guarda e Uso', { underline: true });
      doc.moveDown(0.4);
      doc.fontSize(10).fillColor('#333333').text(
        'Declaro ter recebido o equipamento acima descrito em perfeitas condições de funcionamento, comprometendo-me a utilizá-lo exclusivamente para fins corporativos, zelar por sua integridade física e devolvê-lo à equipe de TI quando solicitado ou ao término do vínculo.',
        { align: 'justify' }
      );
      doc.moveDown(2.5);
      doc.fontSize(10).fillColor('#11161A').text('____________________________________________________');
      doc.text(asset.assignedTo?.name || 'Responsável pelo ativo');

      doc.end();
    });

    return { buffer, filename: `termo-ativo-${asset.assetTag}.pdf` };
  },

  async importCsv(csvText, user, meta = {}) {
    const rows = parseCsv(csvText);
    if (rows.length === 0) {
      throw new AppError('O arquivo CSV está vazio ou sem linhas válidas.', 400, 'EMPTY_CSV');
    }

    const [departments, users] = await Promise.all([
      prisma.department.findMany({ select: { id: true, name: true } }),
      prisma.user.findMany({ select: { id: true, email: true } }),
    ]);
    const deptByName = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));
    const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u.id]));

    let createdCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (const row of rows) {
      try {
        const deptName = (row.department || row.departamento || '').toLowerCase();
        const assignedEmail = (row.assignedemail || row.responsavel || '').toLowerCase();
        const parsed = createAssetSchema.parse({
          assetTag: row.assettag || row.patrimonio || '',
          name: row.name || row.nome || '',
          type: (row.type || row.tipo || 'NOTEBOOK').toUpperCase(),
          status: (row.status || row.estado || 'IN_STOCK').toUpperCase(),
          serialNumber: row.serialnumber || row.serie || null,
          manufacturer: row.manufacturer || row.fabricante || null,
          model: row.model || row.modelo || null,
          departmentId: deptName ? deptByName.get(deptName) || null : null,
          assignedToId: assignedEmail ? userByEmail.get(assignedEmail) || null : null,
          notes: row.notes || row.observacoes || null,
        });

        const exists = await prisma.asset.findUnique({ where: { assetTag: parsed.assetTag } });
        if (exists) {
          skippedCount += 1;
          errors.push({ row: row._rowNumber, message: `Patrimônio ${parsed.assetTag} já existe.` });
          continue;
        }

        await this.create(parsed, user, meta);
        createdCount += 1;
      } catch (err) {
        skippedCount += 1;
        errors.push({
          row: row._rowNumber,
          message: err?.issues?.[0]?.message || err?.message || 'Linha inválida.',
        });
      }
    }

    return { createdCount, skippedCount, errors };
  },
};
