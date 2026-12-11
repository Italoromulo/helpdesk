# SupportDesk

Sistema completo de **Help Desk / Service Desk de TI** para abertura, triagem, atendimento e gestão de chamados, ativos e processos ITIL.

Construído com **Node.js, Express, Prisma e PostgreSQL** no backend e **React, Vite e Tailwind CSS** no frontend.

---

## Principais Funcionalidades

### Gestão de Chamados e Atendimento
- **Protocolo automático** (`SD-YYYY-NNNNN`), histórico completo de alterações e timeline de atividades.
- **Ciclo de vida completo:** `Aberto`, `Em Atendimento`, `Aguardando Usuário` (retorna automaticamente para atendimento quando o solicitante responde), `Resolvido`, `Fechado` e `Cancelado`.
- **Conversa e Notas Internas:** comentários públicos visíveis ao solicitante e notas internas restritas à equipe de TI.
- **Respostas Rápidas:** modelos prontos de resposta (públicos ou internos) inseridos diretamente no atendimento.
- **Anexos seguros:** upload e download protegido com validação de extensão, tamanho e assinatura (magic bytes).
- **Mesclagem, Relações e Tarefas:** vincular chamados relacionados/duplicados, mesclar duplicados e gerenciar checklists internos de tarefas.
- **Tempo real (SSE) e Busca Global:** notificações e atualizações ao vivo e atalho `Ctrl + K` para buscar chamados, artigos e ativos.

### SLA, Aprovações e Satisfação (CSAT)
- **Políticas de SLA configuráveis:** metas de primeira resposta e resolução por prioridade, com cálculo em horário comercial/dias úteis, pausa automática em `Aguardando Usuário` e alertas de vencimento/violação.
- **Aprovação por Categoria e Departamento:** categorias que exigem aprovação antes do atendimento podem ser aprovadas por administradores ou pelo aprovador configurado no departamento.
- **Avaliação de Satisfação (CSAT):** pesquisa de 1 a 5 estrelas com comentário após a resolução/fechamento, com painel gerencial de notas.

### Automações e Integrações
- **Regras de Automação:** atribuição automática (incluindo balanceamento por menor carga entre técnicos disponíveis), alteração de prioridade e escalonamento de SLA.
- **Webhooks com Log e Retry:** envio de eventos (`TICKET_CREATED`, `SLA_BREACHED`, etc.) com tentativas automáticas, histórico de entregas e reenvio manual.
- **Simulador Email-to-Ticket:** criação de chamados e respostas via entrada de e-mail.

### Base de Conhecimento, Ativos e ITIL
- **Base de Conhecimento (KB):** artigos e tutoriais com categorias, tags, busca e controle de visibilidade (`Pública` ou `Interna`).
- **Inventário de Ativos e Licenças:** controle de notebooks, monitores, impressoras e licenças de software, histórico de movimentações, **Termo de Responsabilidade Digital** com aceite do colaborador e **Etiqueta QR** para impressão.
- **ITIL (Problemas, Mudanças e Status):**
  - **Problemas:** registro de causa raiz e solução de contorno (workaround).
  - **Mudanças:** planejamento de janelas de manutenção, nível de risco e plano de rollback.
  - **Status dos Serviços:** página de disponibilidade dos serviços corporativos.

### Segurança, Perfis e Relatórios
- **Controle de Acesso (RBAC):**
  - **Colaborador (`EMPLOYEE`):** abre e acompanha os próprios chamados, envia comentários/anexos, aceita termo de equipamentos, consulta a KB e avalia atendimentos.
  - **Técnico (`TECHNICIAN`):** visualiza a fila, assume chamados, registra notas internas, gerencia problemas/mudanças ITIL e configura sua disponibilidade/escala de plantão.
  - **Administrador (`ADMIN`):** acesso total ao dashboard executivo, usuários, categorias, departamentos, SLA, automações, relatórios e trilha de auditoria.
- **Autenticação segura:** JWT em memória + refresh token em cookie `HttpOnly` com rotação, recuperação de senha por e-mail e **2FA (TOTP)**.
- **Dashboard, Relatórios e Auditoria:** gráficos em tempo real, exportação em **CSV e XLSX**, e registro detalhado de auditoria.

---

## Pré-requisitos

- **Node.js** 20+ e **npm**
- **Docker** e **Docker Compose** (ou PostgreSQL 16 rodando localmente)

---

## Como rodar localmente

### 1. Suba o banco de dados (PostgreSQL)

```bash
cp .env.example .env
docker compose up -d
```

O container cria automaticamente os bancos `supportdesk_dev` (uso local) e `supportdesk_test` (testes automatizados).

### 2. Configure as variáveis de ambiente

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

> Os valores padrão dos arquivos `.env.example` já funcionam para rodar localmente com o Docker.

### 3. Instale as dependências, rode as migrations e o seed

```bash
npm --prefix backend install
npm --prefix frontend install

npm --prefix backend run prisma:migrate
npm --prefix backend run prisma:seed
```

### 4. Inicie o backend e o frontend

Em dois terminais separados:

```bash
npm --prefix backend run dev
```

```bash
npm --prefix frontend run dev
```

Acesse no navegador:
- **Aplicação:** `http://localhost:5173`
- **API:** `http://localhost:3001/api`
- **Documentação Swagger:** `http://localhost:3001/api/docs`

---

## Contas de Demonstração

Após rodar o `prisma:seed`, você pode entrar com os usuários de teste:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Administrador (`ADMIN`) | `admin@supportdesk.local` | `Admin@123` |
| Técnico (`TECHNICIAN`) | `tecnico@supportdesk.local` | `Tecnico@123` |
| Colaborador (`EMPLOYEE`) | `colaborador@supportdesk.local` | `Colaborador@123` |

---

## Testes, Lint e Build

```bash
# Testes automatizados
npm --prefix backend test
npm --prefix frontend test

# Verificação de código (ESLint)
npm --prefix backend run lint
npm --prefix frontend run lint

# Build de produção do frontend
npm --prefix frontend run build
```

---

## Documentação Adicional

- [Referência da API REST e RBAC](docs/api.md)
- Documentação interativa OpenAPI/Swagger disponível em `http://localhost:3001/api/docs` quando o backend estiver rodando.
