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
  const categoryMap = new Map();
  for (const category of DEFAULT_CATEGORIES) {
    const saved = await prisma.category.upsert({
      where: { name: category.name },
      update: { description: category.description },
      create: {
        name: category.name,
        description: category.description,
        active: true,
      },
    });
    categoryMap.set(category.name, saved.id);
  }

  const DEFAULT_QUICK_REPLIES = [
    {
      title: 'Confirmação de recebimento do chamado',
      content:
        'Olá! Recebemos sua solicitação e já iniciamos a análise técnica. Em breve retornaremos com uma atualização.',
      categoryName: null,
      isInternal: false,
    },
    {
      title: 'Solicitação de mais informações',
      content:
        'Para avançarmos no diagnóstico, por favor informe: 1) Em qual tela ou sistema o erro ocorre; 2) O horário aproximado da ocorrência; 3) Se outros colegas enfrentam o mesmo problema.',
      categoryName: null,
      isInternal: false,
    },
    {
      title: 'Solicitação de captura de tela',
      content:
        'Poderia anexar uma captura de tela completa exibindo a mensagem de erro ou comportamento inesperado?',
      categoryName: 'Software',
      isInternal: false,
    },
    {
      title: 'Orientação para reiniciar equipamento',
      content:
        'Por favor, salve seus arquivos em aberto, reinicie o equipamento completamente e verifique se o problema persiste após o login.',
      categoryName: 'Hardware',
      isInternal: false,
    },
    {
      title: 'Checklist interno de triagem inicial',
      content:
        'Nota interna: validar se há incidentes correlatos na mesma categoria, confirmar patrimônio/equipamento do solicitante e registrar evidências antes do escalonamento.',
      categoryName: null,
      isInternal: true,
    },
  ];

  for (const qr of DEFAULT_QUICK_REPLIES) {
    const existing = await prisma.quickReply.findFirst({ where: { title: qr.title } });
    if (!existing) {
      await prisma.quickReply.create({
        data: {
          title: qr.title,
          content: qr.content,
          categoryId: qr.categoryName ? categoryMap.get(qr.categoryName) ?? null : null,
          isInternal: qr.isInternal,
          active: true,
        },
      });
    }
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

  const DEFAULT_SLA_POLICIES = [
    { priority: 'LOW', firstResponseMinutes: 480, resolutionMinutes: 4320 },
    { priority: 'MEDIUM', firstResponseMinutes: 240, resolutionMinutes: 1440 },
    { priority: 'HIGH', firstResponseMinutes: 60, resolutionMinutes: 480 },
    { priority: 'CRITICAL', firstResponseMinutes: 15, resolutionMinutes: 240 },
  ];

  for (const policy of DEFAULT_SLA_POLICIES) {
    await prisma.slaPolicy.upsert({
      where: { priority: policy.priority },
      update: {},
      create: {
        priority: policy.priority,
        firstResponseMinutes: policy.firstResponseMinutes,
        resolutionMinutes: policy.resolutionMinutes,
        warningThresholdPct: 80,
        useBusinessHours: true,
      },
    });
  }

  const existingCalendar = await prisma.businessCalendar.findFirst();
  if (!existingCalendar) {
    await prisma.businessCalendar.create({
      data: {
        timezone: 'America/Sao_Paulo',
        workDays: [1, 2, 3, 4, 5],
        startTime: '09:00',
        endTime: '18:00',
      },
    });
  }

  const authorUser =
    (await prisma.user.findFirst({ where: { role: 'ADMIN', active: true } })) ||
    (await prisma.user.findFirst({ where: { active: true } }));

  if (authorUser) {
    const DEFAULT_KB_ARTICLES = [
      {
        title: 'Como configurar o e-mail corporativo no Outlook',
        slug: 'como-configurar-email-corporativo-outlook',
        summary: 'Passo a passo para adicionar sua conta corporativa no Outlook desktop e mobile.',
        content:
          '1. Abra o Microsoft Outlook e acesse Arquivo > Adicionar Conta.\n2. Informe seu e-mail corporativo (@empresa.com) e clique em Conectar.\n3. Selecione Microsoft 365 / Exchange e autentique com sua senha e MFA.\n4. Aguarde a sincronização inicial das pastas.',
        categoryName: 'E-mail',
        tags: ['outlook', 'email', 'mfa'],
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
      },
      {
        title: 'Como conectar à VPN e acessar a rede da empresa',
        slug: 'como-conectar-vpn-rede-empresa',
        summary: 'Instruções de acesso remoto via cliente VPN corporativo.',
        content:
          '1. Abra o cliente VPN instalado no notebook corporativo.\n2. Selecione o perfil Corporativo Principal.\n3. Informe seu usuário de rede e token MFA.\n4. Caso receba erro de certificado, reinicie o adaptador de rede ou abra um chamado em Rede e Internet.',
        categoryName: 'Rede e Internet',
        tags: ['vpn', 'rede', 'acesso-remoto'],
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
      },
      {
        title: 'Redefinição de senha e desbloqueio de conta',
        slug: 'redefinicao-senha-desbloqueio-conta',
        summary: 'Procedimento padrão para recuperar acesso após bloqueio por tentativas.',
        content:
          '1. Acesse o portal de identidade da empresa e clique em Esqueci minha senha.\n2. Valide seu segundo fator (SMS ou aplicativo autenticador).\n3. Defina uma nova senha com no mínimo 12 caracteres.\n4. Aguarde até 5 minutos para replicação em todos os sistemas.',
        categoryName: 'Acesso e permissões',
        tags: ['senha', 'acesso', 'desbloqueio'],
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
      },
      {
        title: 'Runbook interno: triagem de lentidão em estação de trabalho',
        slug: 'runbook-interno-triagem-lentidao-estacao',
        summary: 'Checklist técnico de diagnóstico de CPU, disco e rede antes de substituição.',
        content:
          '1. Verificar uso de disco/RAM no Gerenciador de Tarefas e saúde SMART.\n2. Checar políticas de antivírus e atualizações pendentes do sistema.\n3. Validar velocidade do link cabeado/Wi-Fi e DNS corporativo.\n4. Registrar evidências em nota interna antes de escalar para N2.',
        categoryName: 'Hardware',
        tags: ['runbook', 'diagnostico', 'hardware'],
        status: 'PUBLISHED',
        visibility: 'INTERNAL',
      },
    ];

    for (const article of DEFAULT_KB_ARTICLES) {
      await prisma.knowledgeArticle.upsert({
        where: { slug: article.slug },
        update: {},
        create: {
          title: article.title,
          slug: article.slug,
          summary: article.summary,
          content: article.content,
          categoryId: article.categoryName ? categoryMap.get(article.categoryName) ?? null : null,
          tags: article.tags,
          status: article.status,
          visibility: article.visibility,
          authorId: authorUser.id,
          publishedAt: new Date(),
        },
      });
    }
  }

  const demoEmployee = await prisma.user.findFirst({
    where: { role: 'EMPLOYEE', active: true },
  });

  const DEFAULT_ASSETS = [
    {
      name: 'Notebook Dell Latitude 5440',
      type: 'NOTEBOOK',
      assetTag: 'PAT-0001',
      serialNumber: 'SN-LAT5440-001',
      manufacturer: 'Dell',
      model: 'Latitude 5440',
      status: demoEmployee ? 'IN_USE' : 'IN_STOCK',
      departmentName: 'Operações',
      assignedToId: demoEmployee?.id ?? null,
    },
    {
      name: 'Monitor Dell UltraSharp 24"',
      type: 'MONITOR',
      assetTag: 'PAT-0002',
      serialNumber: 'SN-U2422H-002',
      manufacturer: 'Dell',
      model: 'U2422H',
      status: demoEmployee ? 'IN_USE' : 'IN_STOCK',
      departmentName: 'Operações',
      assignedToId: demoEmployee?.id ?? null,
    },
    {
      name: 'Impressora Laser HP Pro M404',
      type: 'PRINTER',
      assetTag: 'PAT-0003',
      serialNumber: 'SN-HPM404-003',
      manufacturer: 'HP',
      model: 'LaserJet Pro M404dn',
      status: 'IN_STOCK',
      departmentName: 'TI',
      assignedToId: null,
    },
  ];

  for (const item of DEFAULT_ASSETS) {
    const existing = await prisma.asset.findUnique({ where: { assetTag: item.assetTag } });
    if (!existing) {
      const created = await prisma.asset.create({
        data: {
          name: item.name,
          type: item.type,
          assetTag: item.assetTag,
          serialNumber: item.serialNumber,
          manufacturer: item.manufacturer,
          model: item.model,
          status: item.status,
          departmentId: item.departmentName ? departmentMap.get(item.departmentName) ?? null : null,
          assignedToId: item.assignedToId,
        },
      });
      if (authorUser) {
        await prisma.assetMovement.create({
          data: {
            assetId: created.id,
            actorId: authorUser.id,
            type: 'CREATED',
            description: `Ativo ${created.assetTag} cadastrado no inventário inicial`,
            toValue: created.status,
          },
        });
      }
    }
  }

  const DEFAULT_AUTOMATION_RULES = [
    {
      name: 'Alerta automático para chamados críticos',
      description: 'Notifica todos os administradores sempre que um chamado Crítico é aberto.',
      trigger: 'TICKET_CREATED',
      conditionPriority: 'CRITICAL',
      actionType: 'NOTIFY_ADMINS',
      priorityOrder: 10,
    },
    {
      name: 'Escalonamento automático de SLA violado',
      description: 'Eleva a prioridade e notifica responsáveis quando o prazo de SLA é ultrapassado.',
      trigger: 'SLA_BREACHED',
      conditionPriority: null,
      actionType: 'ESCALATE_PRIORITY',
      priorityOrder: 20,
    },
  ];

  for (const rule of DEFAULT_AUTOMATION_RULES) {
    const existing = await prisma.automationRule.findFirst({ where: { name: rule.name } });
    if (!existing) {
      await prisma.automationRule.create({
        data: {
          name: rule.name,
          description: rule.description,
          active: true,
          trigger: rule.trigger,
          conditionPriority: rule.conditionPriority,
          actionType: rule.actionType,
          priorityOrder: rule.priorityOrder,
        },
      });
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
