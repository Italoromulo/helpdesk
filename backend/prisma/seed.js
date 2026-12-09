import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';

const DEFAULT_CATEGORIES = [
  {
    name: 'Hardware',
    description: 'Equipamentos físicos, desktops, notebooks, periféricos e impressoras.',
  },
  {
    name: 'Software',
    description: 'Instalação, atualização, erros e licenças de aplicativos.',
  },
  {
    name: 'Rede e Internet',
    description: 'Conectividade Wi-Fi, VPN, cabeamento e acesso à rede.',
  },
  {
    name: 'Acesso e permissões',
    description: 'Criação de contas, redefinição de senhas e permissões em sistemas.',
  },
  {
    name: 'E-mail',
    description: 'Contas de e-mail corporativo, envio, recebimento e configurações.',
  },
  {
    name: 'Telefonia',
    description: 'Ramais, telefonia IP e headsets.',
  },
  {
    name: 'Outros',
    description: 'Demais solicitações de suporte técnico.',
  },
];

const DEFAULT_DEPARTMENTS = [
  {
    name: 'TI',
    description: 'Tecnologia da Informação',
  },
  {
    name: 'RH',
    description: 'Recursos Humanos',
  },
  {
    name: 'Financeiro',
    description: 'Departamento Financeiro',
  },
];

const DEMO_USERS = [
  {
    name: 'Administrador SupportDesk',
    email: 'admin@supportdesk.local',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123',
    role: 'ADMIN',
    departmentName: 'TI',
  },
  {
    name: 'Técnico SupportDesk',
    email: 'tecnico@supportdesk.local',
    password: process.env.SEED_TECH_PASSWORD || 'Tecnico@123',
    role: 'TECHNICIAN',
    departmentName: 'TI',
  },
  {
    name: 'Colaborador SupportDesk',
    email: 'colaborador@supportdesk.local',
    password: process.env.SEED_EMPLOYEE_PASSWORD || 'Colaborador@123',
    role: 'EMPLOYEE',
    departmentName: 'RH',
  },
];

/**
 * Idempotently seeds default categories, sample departments, and (in dev/when enabled) demo users.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @returns {Promise<{ categories: number, departments: number, users: number }>}
 */
export async function seedDatabase(prisma) {
  for (const category of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { name: category.name },
      update: { description: category.description },
      create: {
        name: category.name,
        description: category.description,
        active: true,
      },
    });
  }

  const departmentMap = new Map();
  for (const department of DEFAULT_DEPARTMENTS) {
    const record = await prisma.department.upsert({
      where: { name: department.name },
      update: { description: department.description },
      create: {
        name: department.name,
        description: department.description,
        active: true,
      },
    });
    departmentMap.set(record.name, record.id);
  }

  const shouldSeedDemoUsers =
    process.env.SEED_DEMO_USERS === 'true' ||
    (process.env.SEED_DEMO_USERS !== 'false' && process.env.NODE_ENV !== 'production');

  let seededUsers = 0;
  if (shouldSeedDemoUsers) {
    for (const demo of DEMO_USERS) {
      const passwordHash = await bcrypt.hash(demo.password, 10);
      await prisma.user.upsert({
        where: { email: demo.email },
        update: {},
        create: {
          name: demo.name,
          email: demo.email,
          passwordHash,
          role: demo.role,
          departmentId: departmentMap.get(demo.departmentName) ?? null,
          active: true,
        },
      });
      seededUsers += 1;
    }
  }

  return {
    categories: DEFAULT_CATEGORIES.length,
    departments: DEFAULT_DEPARTMENTS.length,
    users: seededUsers,
  };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  const { prisma } = await import('../src/config/prisma.js');
  try {
    const summary = await seedDatabase(prisma);
    console.log('Seed completed:', summary);
  } catch (error) {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
