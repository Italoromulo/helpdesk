import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { generateProtocol } from '../src/modules/tickets/protocol.js';
import { seedDatabase } from '../prisma/seed.js';

describe('Database schema, protocol sequence & seed', () => {
  beforeAll(async () => {
    await seedDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('connects to the isolated test database', async () => {
    const [{ current_database }] = await prisma.$queryRaw`SELECT current_database()`;
    expect(current_database).toBe('supportdesk_test');
  });

  it('generates unique sequential protocols concurrently', async () => {
    const protocols = await Promise.all([
      generateProtocol(prisma),
      generateProtocol(prisma),
      generateProtocol(prisma),
    ]);
    const unique = new Set(protocols);
    expect(unique.size).toBe(3);

    const year = new Date().getUTCFullYear();
    const pattern = new RegExp(`^SD-${year}-\\d{5}$`);
    protocols.forEach((p) => expect(p).toMatch(pattern));

    const numbers = protocols
      .map((p) => Number.parseInt(p.split('-')[2], 10))
      .sort((a, b) => a - b);
    expect(numbers[1]).toBe(numbers[0] + 1);
    expect(numbers[2]).toBe(numbers[1] + 1);

    const txProtocol = await prisma.$transaction(async (tx) => generateProtocol(tx));
    expect(txProtocol).toMatch(pattern);
    expect(Number.parseInt(txProtocol.split('-')[2], 10)).toBe(numbers[2] + 1);
  });

  it('seeds the 7 default categories and initial admin/departments idempotently', async () => {
    await seedDatabase(prisma);

    const expectedCategories = [
      'Hardware',
      'Software',
      'Rede e Internet',
      'Acesso e permissões',
      'E-mail',
      'Telefonia',
      'Outros',
    ];
    const categories = await prisma.category.findMany();
    expect(categories.length).toBeGreaterThanOrEqual(7);
    const categoryNames = categories.map((c) => c.name);
    for (const name of expectedCategories) {
      expect(categoryNames).toContain(name);
    }

    const departments = await prisma.department.findMany();
    const departmentNames = departments.map((d) => d.name);
    for (const name of ['TI', 'RH', 'Financeiro']) {
      expect(departmentNames).toContain(name);
    }

    const users = await prisma.user.findMany();
    const roles = users.map((u) => u.role);
    expect(roles).toContain('ADMIN');
    expect(roles).toContain('TECHNICIAN');
    expect(roles).toContain('EMPLOYEE');
  });
});
