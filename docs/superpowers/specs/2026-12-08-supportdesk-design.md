# SupportDesk — Documento de Design e Arquitetura (MVP)

**Data:** 2026-12-08  
**Status:** Rascunho para revisão e aprovação  
**Escopo:** MVP Funcional (Single-Tenant)

---

## 1. Visão Geral e Intenção

O **SupportDesk** é um sistema Full Stack de gerenciamento de chamados de suporte técnico (IT Help Desk) projetado para centralizar, organizar, priorizar e auditar solicitações de TI dentro de uma empresa.

O produto atende três perfis com permissões estritas aplicadas no servidor:
- **Funcionário (`EMPLOYEE`):** abre chamados, acompanha o andamento, envia anexos, interage com técnicos e confirma a resolução ou cancela solicitações em aberto.
- **Técnico de TI (`TECHNICIAN`):** visualiza seus chamados atribuídos e a fila de chamados abertos sem responsável, assume atendimentos, altera status/prioridade conforme regras, registra notas internas e soluções.
- **Administrador (`ADMIN`):** possui visão global, gerencia usuários, departamentos e categorias, atribui/reatribui chamados, acompanha logs de auditoria e analisa indicadores reais no dashboard administrativo.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos (MVP)
- Entregar um sistema operacional de ponta a ponta (Frontend React + Backend Express + PostgreSQL via Prisma) pronto para uso real.
- Garantir controle de acesso baseado em perfil (RBAC) e propriedade de recurso **100% no backend**.
- Manter trilha de auditoria completa por chamado (`TicketHistory`) e ações administrativas/segurança (`AuditLog`).
- Calcular indicadores do dashboard administrativo diretamente a partir dos dados reais persistidos.
- Disponibilizar documentação interativa da API (OpenAPI 3.0 / Swagger UI em `/api/docs`).
- Cobrir regras críticas e fluxos principais com testes unitários e de integração em banco PostgreSQL real.

### Não-Objetivos (Fora do MVP — Versões Futuras)
- Suporte multi-tenant (múltiplas empresas na mesma instância).
- Notificações em tempo real via WebSockets/SSE.
- Motor de SLA, escalonamento automático e alertas de vencimento.
- Pesquisa de satisfação (CSAT) pós-fechamento.
- Exportação avançada de relatórios (PDF/Excel) e integrações externas (Slack/Teams).

### Anti-Objetivos (O que evitar)
- Segurança apenas visual no frontend sem validação no backend.
- Interface genérica com excesso de gradientes, sombras pesadas ou animações decorativas.
- Dependência de disco efêmero sem abstração de armazenamento para anexos.
- Lógicas de negócio acopladas diretamente a rotas Express ou componentes React.

---

## 3. Abordagens Arquiteturais Consideradas

1. **Monorepo Modular em Camadas + Feature-Based SPA *(Escolhida)***
   - Repositório único com `/backend`, `/frontend` e `docker-compose.yml` na raiz.
   - Backend Express organizado em `routes -> middlewares -> controllers -> services -> prisma`, com validação Zod e máquina de estados explícita.
   - Frontend Vite + React (JS) + Tailwind CSS organizado por domínio (`features/auth`, `features/tickets`, `features/dashboard`, `features/admin`).
   - **Por que escolhida:** equilíbrio ideal entre separação de responsabilidades, testabilidade real, deploy independente (Vercel no frontend; Railway/Render/VPS no backend) e velocidade de entrega sem over-engineering.

2. **Clean/Hexagonal Architecture Estrita + Redux Toolkit**
   - Descartada para o MVP pelo volume excessivo de boilerplate em JavaScript puro sem ganho proporcional sobre o Prisma e Context/Hooks.

3. **Monólito Unificado (Express servindo o build do React)**
   - Descartada por acoplar o deploy das duas camadas e contrariar o requisito de hospedar o frontend na Vercel.

---

## 4. Stack Tecnológica e Justificativas

| Camada | Tecnologia | Justificativa |
|---|---|---|
| Frontend | React + JavaScript + Vite + Tailwind CSS | Requisito do projeto; UI modular e responsiva com design system consistente. |
| Roteamento / Ícones / Gráficos (FE) | `react-router-dom`, `lucide-react`, `recharts` | Roteamento SPA padrão, iconografia sóbria B2B e gráficos limpos para o dashboard. |
| Backend | Node.js 24 + Express (ESM) | Requisito do projeto; ecossistema maduro para API REST em camadas. |
| Banco e ORM | PostgreSQL + Prisma ORM | Integridade relacional, transações ACID, migrations versionadas e queries parametrizadas contra SQL Injection. |
| Validação | Zod | Schemas compartilháveis/padronizados para body, query e params com mensagens claras. |
| Segurança | `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit` | Hash seguro de senhas, JWT curto + Refresh Token em cookie `HttpOnly`, proteção de headers e mitigação de brute-force. |
| Upload | `multer` + verificação de extensão, tamanho e assinatura (magic bytes) | Prevenção contra upload malicioso e controle estrito de acesso no download. |
| E-mail | `nodemailer` (via `EmailService` abstrato) | Envio via SMTP configurável com fallback de log/preview em desenvolvimento. |
| Documentação API | `swagger-ui-express` + especificação OpenAPI 3.0 | Documentação viva e testável em `/api/docs`. |
| Testes | `vitest`, `supertest`, `@testing-library/react` | Execução rápida para testes unitários, de integração HTTP e de componentes React. |

---

## 5. Modelagem de Dados (PostgreSQL + Prisma)

### Enums
- **`Role`**: `EMPLOYEE`, `TECHNICIAN`, `ADMIN`
- **`Priority`**: `LOW` (Baixa), `MEDIUM` (Média), `HIGH` (Alta), `CRITICAL` (Crítica)
- **`TicketStatus`**: `OPEN` (Aberto), `IN_PROGRESS` (Em atendimento), `WAITING_USER` (Aguardando usuário), `RESOLVED` (Resolvido), `CLOSED` (Fechado), `CANCELLED` (Cancelado)
- **`TicketAction`**: `CREATED`, `STATUS_CHANGED`, `PRIORITY_CHANGED`, `ASSIGNED`, `UNASSIGNED`, `COMMENT_ADDED`, `INTERNAL_NOTE_ADDED`, `ATTACHMENT_ADDED`, `REOPENED`, `CANCELLED`

### Entidades Principais

1. **`Department`**
   - `id` (UUID, PK), `name` (String, unique), `description` (String?), `active` (Boolean, default `true`), `createdAt`, `updatedAt`.
2. **`User`**
   - `id` (UUID, PK), `name` (String), `email` (String, unique), `passwordHash` (String), `role` (`Role`, default `EMPLOYEE`), `departmentId` (UUID?, FK -> `Department`), `active` (Boolean, default `true`), `createdAt`, `updatedAt`.
3. **`RefreshToken`**
   - `id` (UUID, PK), `tokenHash` (String, unique), `userId` (UUID, FK -> `User`), `expiresAt` (DateTime), `revokedAt` (DateTime?), `createdAt`.
4. **`PasswordResetToken`**
   - `id` (UUID, PK), `tokenHash` (String, unique), `userId` (UUID, FK -> `User`), `expiresAt` (DateTime), `usedAt` (DateTime?), `createdAt`.
5. **`Category`**
   - `id` (UUID, PK), `name` (String, unique), `description` (String?), `active` (Boolean, default `true`), `createdAt`, `updatedAt`.
   - Categorias iniciais (seed): *Hardware*, *Software*, *Rede e Internet*, *Acesso e permissões*, *E-mail*, *Telefonia*, *Outros*.
6. **`Ticket`**
   - `id` (UUID, PK), `protocol` (String, unique — formato `SD-YYYY-NNNNN` gerado via sequência atômica no PostgreSQL), `title` (String), `description` (Text), `status` (`TicketStatus`, default `OPEN`), `priority` (`Priority`, default `MEDIUM`), `categoryId` (UUID, FK -> `Category`), `requesterId` (UUID, FK -> `User`), `technicianId` (UUID?, FK -> `User`), `createdAt`, `updatedAt`, `resolvedAt` (DateTime?), `closedAt` (DateTime?).
   - Índices: `(status)`, `(priority)`, `(categoryId)`, `(requesterId)`, `(technicianId)`, `(createdAt)` e `(protocol)`.
7. **`TicketComment`**
   - `id` (UUID, PK), `ticketId` (UUID, FK -> `Ticket`), `authorId` (UUID, FK -> `User`), `content` (Text), `isInternal` (Boolean, default `false`), `createdAt`, `updatedAt`.
8. **`TicketAttachment`**
   - `id` (UUID, PK), `ticketId` (UUID, FK -> `Ticket`), `uploadedById` (UUID, FK -> `User`), `originalName` (String), `storedName` (String), `mimeType` (String), `sizeBytes` (Int), `storageKey` (String), `createdAt`.
9. **`TicketHistory`**
   - `id` (UUID, PK), `ticketId` (UUID, FK -> `Ticket`), `actorId` (UUID, FK -> `User`), `action` (`TicketAction`), `field` (String?), `oldValue` (String?), `newValue` (String?), `metadata` (Json?), `createdAt`.
10. **`AuditLog`**
    - `id` (UUID, PK), `actorId` (UUID?, FK -> `User`), `action` (String), `entityType` (String), `entityId` (String?), `ipAddress` (String?), `userAgent` (String?), `details` (Json?), `createdAt`.

> **Decisão técnica:** `Priority` é modelada como Enum fixo com os 4 níveis especificados (*Baixa, Média, Alta, Crítica*), evitando joins desnecessários no dashboard e filtros; o Administrador gerencia a prioridade aplicada a cada chamado diretamente.

---

## 6. Regras de Negócio e RBAC

### Visibilidade de Chamados
- **`EMPLOYEE`:** visualiza apenas chamados onde `requesterId === user.id`.
- **`TECHNICIAN`:** visualiza chamados atribuídos a ele (`technicianId === user.id`) **mais** a fila de chamados abertos sem responsável (`status === OPEN && technicianId === null`).
- **`ADMIN`:** visualiza todos os chamados.

### Máquina de Estados de Chamados

| De | Para | Quem pode executar | Efeitos colaterais |
|---|---|---|---|
| *(novo)* | `OPEN` | Todos autenticados | Gera protocolo `SD-YYYY-NNNNN`; registra `CREATED` no histórico. |
| `OPEN` | `IN_PROGRESS` | `TECHNICIAN` (ao assumir ou já atribuído), `ADMIN` | Se sem técnico, atribui o técnico executor automaticamente (`ASSIGNED`). |
| `OPEN` | `CANCELLED` | `EMPLOYEE` (apenas próprio chamado), `ADMIN` | Registra `CANCELLED`. |
| `IN_PROGRESS` | `WAITING_USER` | `TECHNICIAN` (atribuído), `ADMIN` | Registra `STATUS_CHANGED`. |
| `IN_PROGRESS` | `RESOLVED` | `TECHNICIAN` (atribuído), `ADMIN` | Preenche `resolvedAt = now()`. |
| `WAITING_USER` | `IN_PROGRESS` | `TECHNICIAN` (atribuído), `ADMIN`, ou automático quando `EMPLOYEE` envia comentário público | Registra `STATUS_CHANGED`. |
| `WAITING_USER` | `RESOLVED` | `TECHNICIAN` (atribuído), `ADMIN` | Preenche `resolvedAt = now()`. |
| `RESOLVED` | `CLOSED` | `EMPLOYEE` (próprio chamado), `ADMIN` | Preenche `closedAt = now()`. |
| `RESOLVED` | `IN_PROGRESS` | `EMPLOYEE` (próprio chamado), `ADMIN` | Reabre chamado; limpa `resolvedAt`; registra `REOPENED`. |
| `CLOSED` | `IN_PROGRESS` | `ADMIN` | Reabre chamado; limpa `resolvedAt` e `closedAt`; registra `REOPENED`. |

### Regras Adicionais e Casos de Borda *(Decisões de Design)*
- **Atribuição e Desatribuição:**
  - `TECHNICIAN` pode **assumir** (`POST /api/tickets/:id/claim`) apenas chamados com `technicianId === null` e `status === OPEN`.
  - Apenas `ADMIN` pode atribuir/reatribuir ou remover o técnico (`technicianId = null`) via `PATCH /api/tickets/:id/assign`.
  - Se um `ADMIN` remover o técnico (`technicianId = null`) de um chamado em `IN_PROGRESS` ou `WAITING_USER`, o status reverte automaticamente para `OPEN` (evitando chamados órfãos invisíveis na fila) e registra `UNASSIGNED` + `STATUS_CHANGED` no histórico.
  - Um `ADMIN` não pode mover `OPEN -> IN_PROGRESS` sem que o chamado tenha um `technicianId` (já definido ou enviado na requisição).
- **Prioridade:** `EMPLOYEE` define a prioridade inicial na abertura; `TECHNICIAN` pode alterar prioridade de chamados atribuídos a ele; `ADMIN` pode alterar de qualquer chamado.
- **Comentários, Notas Internas e Anexos:**
  - `EMPLOYEE` só envia e visualiza comentários com `isInternal = false` em seus próprios chamados.
  - `TECHNICIAN` (apenas em chamados atribuídos a ele — precisa assumir o chamado `OPEN` antes de interagir) e `ADMIN` podem enviar e visualizar comentários públicos e notas internas (`isInternal = true`), além de enviar anexos.
  - Comentários, notas internas e uploads de anexos são bloqueados em chamados `CLOSED` ou `CANCELLED` (exceto após reabertura).
  - Apenas um comentário público do `EMPLOYEE` em `WAITING_USER` transiciona automaticamente para `IN_PROGRESS`; upload isolado de anexo não altera o status.
- **Usuários Desativados (`active = false`):** têm todos os `RefreshToken` revogados, são impedidos de fazer login e recebem `403` caso tentem operar com token residual. Se o usuário desativado for um `TECHNICIAN`, seus chamados ativos (`IN_PROGRESS` ou `WAITING_USER`) são automaticamente desatribuídos (`technicianId = null`) e revertidos para `OPEN` com registro `UNASSIGNED` no histórico, enquanto chamados já finalizados (`RESOLVED`, `CLOSED`, `CANCELLED`) mantêm o vínculo histórico.

---

## 7. Segurança e Tratamento de Arquivos

### Autenticação e Sessão
- **Cadastro Público:** cria exclusivamente usuários `EMPLOYEE` (com seleção de departamento ativo ou sem departamento). Criação/alteração para `TECHNICIAN` ou `ADMIN` é restrita a rotas `ADMIN`.
- **Senhas:** hash com `bcryptjs` (salt rounds >= 10), política mínima de 8 caracteres.
- **Tokens:**
  - **Access Token (JWT):** validade curta (15 minutos), retornado no JSON de login/refresh e mantido em memória no frontend (nunca em `localStorage`).
  - **Refresh Token:** token opaco aleatório (hash SHA-256 salvo no banco em `RefreshToken`), enviado em cookie `HttpOnly`, `Secure` (em produção), `SameSite=Lax` (dev) / `SameSite=None` (prod cross-site), com rotação a cada `/auth/refresh` e detecção de reuso.
- **Recuperação de Senha e Escopo do `EmailService`:** `POST /api/auth/forgot-password` gera token aleatório com validade de 1 hora (hash SHA-256 salvo em `PasswordResetToken`), envia via `EmailService` (SMTP quando configurado, ou log estruturado em ambiente de desenvolvimento). Resposta sempre genérica (`200`) para evitar enumeração de e-mails. No MVP, o `EmailService` é utilizado **exclusivamente** para recuperação de senha (notificações por e-mail de eventos de chamados ficam para versões futuras).

### Segurança de API e Dados
- `helmet()` configurado para headers HTTP seguros.
- `cors()` restrito à origem configurada em `FRONTEND_URL` com `credentials: true`.
- `express-rate-limit` mais estrito em `/api/auth/login`, `/api/auth/register` e `/api/auth/forgot-password`.
- Proteção contra XSS: validação Zod com limites de tamanho, sanitização de conteúdo textual na entrada e renderização escapada padrão do React (sem `dangerouslySetInnerHTML`).
- Proteção contra SQL Injection: uso exclusivo de queries tipadas do Prisma (sem interpolação de strings SQL).
- Middleware centralizado de erros mapeando erros de domínio (`AppError`), validação (`ZodError`) e Prisma (`P2002`, `P2025`) para respostas JSON padronizadas sem vazar stack traces em produção.

### Upload e Download de Anexos
- **Limites:** máximo de **5 MB por arquivo** e até **5 arquivos por envio**.
- **Extensões e MIME permitidos:** `.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`, `.txt`, `.log`, `.csv`, `.docx`, `.xlsx`.
- **Validação dupla:** verificação de extensão, `mimeType` e assinatura binária (magic bytes) para imagens e PDFs.
- **Armazenamento:** `StorageService` abstrato com implementação padrão em disco local (`./uploads`, fora de pastas estáticas públicas) usando nome UUID gerado no servidor — pronto para troca para S3/Cloudflare R2 via variável de ambiente.
- **Controle de acesso:** arquivos nunca são servidos diretamente por URL estática; o download passa por `GET /api/attachments/:id/download`, que valida autenticação, RBAC/visibilidade do chamado associado e envia `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`.

---

## 8. Contratos da API REST

Prefixo base: `/api` (e `/api/docs` para Swagger UI; `/api/health` para healthcheck).

- **Auth (`/api/auth`):**
  - `POST /register` (público -> `EMPLOYEE`)
  - `POST /login`
  - `POST /refresh` (lê cookie `HttpOnly`)
  - `POST /logout` (revoga refresh token)
  - `POST /forgot-password`
  - `POST /reset-password`
  - `GET /me` (autenticado)
- **Users (`/api/users` — `ADMIN` para CRUD; `GET /technicians` para `ADMIN`):**
  - `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status` (ativar/desativar)
- **Departments (`/api/departments`):**
  - `GET /` (público/autenticado para listagem de ativos no cadastro)
  - `POST /`, `PATCH /:id` (`ADMIN`)
- **Categories (`/api/categories`):**
  - `GET /` (autenticado — ativos para abertura/filtro; todos para `ADMIN`)
  - `POST /`, `PATCH /:id` (`ADMIN`)
- **Tickets (`/api/tickets`):**
  - `GET /` (filtros: `search` por protocolo/título, `status`, `priority`, `categoryId`, `technicianId`, `unassigned`, `sortBy`, `sortOrder`, `page`, `limit`)
  - `POST /` (cria chamado)
  - `GET /:id` (detalhes + comentários filtrados por perfil + anexos + histórico)
  - `PATCH /:id/status` (transição validada pela máquina de estados)
  - `PATCH /:id/priority`
  - `PATCH /:id/assign` (`ADMIN` atribui/reatribui)
  - `POST /:id/claim` (`TECHNICIAN` assume chamado aberto sem técnico)
- **Comments (`/api/tickets/:id/comments`):**
  - `POST /` (suporta `isInternal` para `TECHNICIAN`/`ADMIN`)
- **Attachments (`/api/tickets/:id/attachments` e `/api/attachments/:attachmentId`):**
  - `POST /api/tickets/:id/attachments` (multipart/form-data)
  - `GET /api/attachments/:attachmentId/download`
- **Dashboard (`/api/dashboard` — `ADMIN`):**
  - `GET /summary`:
    - `total`: total de chamados.
    - `open`: chamados em `OPEN`.
    - `inProgress`: chamados em `IN_PROGRESS` + `WAITING_USER` (ou detalhado por status).
    - `resolved`: chamados com resolução concluída (`status IN ('RESOLVED', 'CLOSED')` / `resolvedAt IS NOT NULL`).
    - `avgResolutionHours`: média de `(resolvedAt - createdAt)` em horas sobre todos os chamados com `resolvedAt IS NOT NULL` (excluindo `CANCELLED`).
    - `byPriority` e `byCategory`: contagem agrupada por prioridade e por categoria.
    - `technicianPerformance`: por técnico (`id`, `name`), total atualmente atribuído (`assignedCount`), total resolvido/fechado (`resolvedCount` onde `resolvedAt IS NOT NULL`) e tempo médio de resolução (`avgResolutionHours`).
- **Audit Logs (`/api/audit-logs` — `ADMIN`):**
  - `GET /` (paginado, filtros por `action`, `actorId`, `entityType`).
  - **Catálogo padronizado de eventos:**
    - `AUTH`: `AUTH_REGISTER`, `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_REFRESH_REUSE_DETECTED`, `AUTH_LOGOUT`, `AUTH_PASSWORD_RESET_REQUESTED`, `AUTH_PASSWORD_RESET_COMPLETED`.
    - `USER`: `USER_CREATED`, `USER_UPDATED`, `USER_STATUS_CHANGED`.
    - `DEPARTMENT`: `DEPARTMENT_CREATED`, `DEPARTMENT_UPDATED`.
    - `CATEGORY`: `CATEGORY_CREATED`, `CATEGORY_UPDATED`.
    - `TICKET`: `TICKET_ASSIGNED`, `TICKET_REOPENED`.

---

## 9. Arquitetura Frontend e Direção Visual

### Estrutura Modular (`/frontend/src`)
- `api/`: cliente HTTP (`fetch` wrapper) com fila de renovação automática de token em respostas `401`.
- `contexts/`: `AuthContext` (usuário logado, access token em memória, `login`, `logout`, `register`).
- `components/ui/`: `Button`, `Input`, `Select`, `Badge`, `Modal`, `Table`, `Pagination`, `EmptyState`, `Alert`.
- `components/layout/`: `AppLayout` (sidebar fixa responsiva + topbar + área de conteúdo).
- `features/`:
  - `auth/`: Login, Cadastro, Esqueci minha senha, Redefinir senha.
  - `tickets/`: Lista com filtros/busca/paginação, Abertura de chamado, Detalhe do chamado (metadados, ações de workflow, comentários públicos/notas internas, upload/download de anexos, linha do tempo de histórico).
  - `dashboard/`: Indicadores KPI + gráficos de barras/distribuição + tabela de desempenho de técnicos (`ADMIN`).
  - `admin/`: Gestão de Usuários, Departamentos, Categorias e Logs de Auditoria (`ADMIN`).

### Direção Visual (SaaS B2B)
- Paleta neutra profissional: fundo `slate-50`, superfícies `white` com borda `1px solid slate-200`, texto principal `slate-900`, secundário `slate-500`, acento primário `indigo-600`.
- Badges semânticos discretos para **Status** e **Prioridade** (cores suaves com alto contraste de texto).
- Tipografia limpa (`Inter`), hierarquia clara entre títulos, metadados e conteúdo, tabelas densas e legíveis, zero gradientes decorativos ou animações exageradas.

---

## 10. Estratégia de Testes e Ambiente Local

- **Infraestrutura local:** `docker-compose.yml` na raiz com PostgreSQL 16 (serviço `postgres` para dev e banco/schema separado para testes automatizados).
- **Testes Backend (`Vitest` + `Supertest`):**
  - Unitários: máquina de estados de chamados, regras de RBAC, gerador de protocolo, cálculo de métricas do dashboard.
  - Integração: fluxos completos HTTP contra PostgreSQL de teste (auth + refresh rotation, abertura/atribuição/resolução de chamado, isolamento de notas internas, upload/download protegido, agregações do dashboard).
- **Testes Frontend (`Vitest` + `React Testing Library`):**
  - Renderização condicional por perfil, validação de formulários, filtros de listagem e estados de erro/carregamento.

---

## 11. Decisões Deixadas para a Implementação

- Escolha exata de nomes de scripts `npm` e detalhes de lint/formatação (ESLint/Prettier).
- Ajuste fino de paginação padrão (ex.: 15 itens por página) e debounce da barra de busca.
- Detalhes de layout responsivo mobile da sidebar (drawer colapsável).
