# SupportDesk MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir o MVP completo e operacional do SupportDesk (API REST Node/Express/Prisma/PostgreSQL + SPA React/Tailwind CSS) com RBAC real no servidor, máquina de estados de chamados, anexos protegidos, trilha de auditoria, dashboard administrativo e testes automatizados.

**Architecture:** Monorepo modular com `/backend` em camadas (`routes -> middlewares -> controllers -> services -> prisma`), `/frontend` em feature modules (`auth`, `tickets`, `dashboard`, `admin`) e `docker-compose.yml` na raiz para PostgreSQL de desenvolvimento e testes. Autenticação com Access Token JWT em memória e Refresh Token opaco em cookie `HttpOnly` com rotação e detecção de reuso.

**Tech Stack:** Node.js 24 (ESM), Express, Prisma ORM, PostgreSQL 16, Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, `multer`, `nodemailer`, `swagger-ui-express`, Vitest, Supertest, React 18 (JS), Vite, Tailwind CSS, `react-router-dom`, `lucide-react`, `recharts`, `@testing-library/react`.

**Spec:** `docs/superpowers/specs/2026-12-08-supportdesk-design.md`

## Global Constraints

- Node.js v24.18.0 (ESM `"type": "module"` em `backend/` e `frontend/`), JavaScript puro (sem TypeScript).
- PostgreSQL 16 via Docker Compose com banco separado para testes (`supportdesk_test`).
- Todas as restrições de RBAC, visibilidade e máquina de estados aplicadas obrigatoriamente no backend.
- Nenhuma dependência desnecessária além da stack justificada na spec.
- Todos os textos de interface em Português (PT-BR); código, identificadores e rotas REST em Inglês.
- Variáveis sensíveis exclusivamente em `.env` (nunca commitadas; fornecer `.env.example`).

## Review Focus

- **Reuso de Refresh Token já revogado:** se um cliente enviar um Refresh Token já rotacionado/revogado em `POST /api/auth/refresh`, revogar todos os tokens ativos do usuário, registrar `AUTH_REFRESH_REUSE_DETECTED` no `AuditLog` e retornar `401`.
- **Upload de arquivo com extensão válida mas conteúdo malicioso/inválido:** arquivo `.png` ou `.pdf` cujo cabeçalho binário (magic bytes) não corresponde ao formato declarado deve ser rejeitado com `400` antes de gravar no disco.
- **Download de anexo por usuário sem permissão no chamado:** `EMPLOYEE` tentando baixar anexo de chamado de outro usuário ou `TECHNICIAN` tentando baixar anexo de chamado não atribuído a ele deve receber `403`.
- **Concorrência na geração de protocolo (`SD-YYYY-NNNNN`):** duas criações simultâneas de chamados devem gerar protocolos únicos e sequenciais sem colisão (`P2002`), usando `nextval` de uma `SEQUENCE` no PostgreSQL.
- **Desativação de técnico com chamados em andamento:** desativar um `TECHNICIAN` via `PATCH /api/users/:id/status` deve automaticamente desatribuir seus chamados `IN_PROGRESS`/`WAITING_USER` revertendo-os para `OPEN` em transação atômica.

---

### Task 1: Workspace, Git, Docker Compose & Project Skeletons

**Files:**
- Create: `.gitignore`, `docker-compose.yml`, `.env.example`
- Create: `backend/package.json`, `backend/.env.example`, `backend/vitest.config.js`, `backend/src/app.js`, `backend/src/server.js`
- Create: `frontend/package.json`, `frontend/.env.example`, `frontend/vite.config.js`, `frontend/tailwind.config.js`, `frontend/postcss.config.js`, `frontend/index.html`, `frontend/src/main.jsx`, `frontend/src/index.css`, `frontend/src/App.jsx`
- Test: `backend/tests/health.test.js`

**Interfaces:**
- Produces:
  - `GET /api/health` -> `200 { status: "ok", timestamp: string }`
  - `createApp()` in `backend/src/app.js` returning Express app instance (without `app.listen`)

- [ ] **Step 1: Initialize Git repository and root infrastructure files**

Initialize `git init` in `d:\helpdesk`, create `.gitignore` (ignoring `node_modules`, `.env`, `uploads/`, `dist/`, `coverage/`), `docker-compose.yml` (PostgreSQL 16 on port `5432` with `supportdesk_dev` and init script creating `supportdesk_test`), and root `.env.example`.

- [ ] **Step 2: Write the failing healthcheck test**

```js
// backend/tests/health.test.js
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('GET /api/health', () => {
  it('returns 200 and status ok', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.timestamp).toBe('string');
  });
});
```

- [ ] **Step 3: Scaffold backend & frontend `package.json`, install dependencies, and run failing test**

Install backend deps (`express`, `@prisma/client`, `zod`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit`, `multer`, `nodemailer`, `swagger-ui-express`, `dotenv`) and devDeps (`prisma`, `vitest`, `supertest`).
Install frontend deps (`react`, `react-dom`, `react-router-dom`, `lucide-react`, `recharts`) and devDeps (`vite`, `@vitejs/plugin-react`, `tailwindcss`, `postcss`, `autoprefixer`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`).
Run: `npm --prefix backend test -- health.test.js`
Expected: FAIL (`Cannot find module '../src/app.js'`).

- [ ] **Step 4: Implement minimal `backend/src/app.js`, `backend/src/server.js`, and frontend Vite/Tailwind entry files**

Implement `createApp()` with `express.json()`, `cookieParser()`, and `GET /api/health`. Configure Tailwind (`slate` + `indigo` theme, `Inter` font) in `frontend/`.

- [ ] **Step 5: Run health test and verify PostgreSQL container starts**

Run: `docker compose up -d` and `npm --prefix backend test -- health.test.js`
Expected: PASS (`1 passed`).

- [ ] **Step 6: Commit**

```bash
git add .gitignore docker-compose.yml .env.example backend/ frontend/
git commit -m "chore: initialize monorepo, docker postgres, and backend/frontend skeletons"
```

---

### Task 2: Database Schema, Atomic Protocol Sequence & Seed

**Files:**
- Create: `backend/prisma/schema.prisma`
- Create: `backend/prisma/migrations/` (via `prisma migrate dev`)
- Create: `backend/prisma/seed.js`
- Create: `backend/src/config/prisma.js`
- Test: `backend/tests/schema.test.js`

**Interfaces:**
- Produces:
  - `prisma` singleton in `backend/src/config/prisma.js`
  - `generateProtocol(tx)` in `backend/src/modules/tickets/protocol.js` -> `Promise<string>` (`SD-YYYY-NNNNN`)
  - Prisma models: `Department`, `User`, `RefreshToken`, `PasswordResetToken`, `Category`, `Ticket`, `TicketComment`, `TicketAttachment`, `TicketHistory`, `AuditLog`
  - Enums: `Role`, `Priority`, `TicketStatus`, `TicketAction`

- [ ] **Step 1: Write `backend/prisma/schema.prisma` matching Section 5 of the spec**

Include all 10 models, 4 enums, foreign keys, and indexes on `Ticket(status)`, `(priority)`, `(categoryId)`, `(requesterId)`, `(technicianId)`, `(createdAt)`, `(protocol)`.

- [ ] **Step 2: Run Prisma migration and add PostgreSQL `ticket_protocol_seq` sequence**

Create migration `init` (`npx prisma migrate dev --name init`) and add `CREATE SEQUENCE IF NOT EXISTS ticket_protocol_seq START 1;` in a migration SQL file so protocol generation is atomic under concurrency. Apply migrations to both `supportdesk_dev` and `supportdesk_test`.

- [ ] **Step 3: Write failing test for `generateProtocol` concurrency and seed idempotency**

```js
// backend/tests/schema.test.js
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { generateProtocol } from '../src/modules/tickets/protocol.js';
import { seedDatabase } from '../prisma/seed.js';

describe('Database schema, protocol sequence & seed', () => {
  beforeAll(async () => { await seedDatabase(prisma); });
  afterAll(async () => { await prisma.$disconnect(); });

  it('generates unique sequential protocols concurrently', async () => {
    const protocols = await Promise.all([
      generateProtocol(prisma),
      generateProtocol(prisma),
      generateProtocol(prisma),
    ]);
    const unique = new Set(protocols);
    expect(unique.size).toBe(3);
    protocols.forEach((p) => expect(p).toMatch(/^SD-\d{4}-\d{5}$/));
  });

  it('seeds the 7 default categories and initial admin/departments idempotently', async () => {
    await seedDatabase(prisma);
    const categories = await prisma.category.findMany();
    expect(categories.length).toBeGreaterThanOrEqual(7);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npm --prefix backend test -- schema.test.js`
Expected: FAIL (`Cannot find module '../src/modules/tickets/protocol.js'`).

- [ ] **Step 5: Implement `prisma.js`, `generateProtocol(tx)`, and `seedDatabase(prisma)`**

`seedDatabase` upserts the 7 spec categories (*Hardware*, *Software*, *Rede e Internet*, *Acesso e permissões*, *E-mail*, *Telefonia*, *Outros*), 3 sample departments (*TI*, *RH*, *Financeiro*), and 1 default `ADMIN` + 1 `TECHNICIAN` + 1 `EMPLOYEE` for dev convenience (when `SEED_DEMO_USERS=true` or in dev).

- [ ] **Step 6: Run test to verify it passes and commit**

Run: `npm --prefix backend test -- schema.test.js`
Expected: PASS.
```bash
git add backend/prisma/ backend/src/config/prisma.js backend/src/modules/tickets/protocol.js backend/tests/schema.test.js
git commit -m "feat(db): add prisma schema, atomic protocol sequence, and seed"
```

---

### Task 3: Backend Core Infrastructure (Config, Errors, Validation, Audit & Email Services)

**Files:**
- Create: `backend/src/config/env.js`
- Create: `backend/src/errors/AppError.js`
- Create: `backend/src/middlewares/errorHandler.js`
- Create: `backend/src/middlewares/validate.js`
- Create: `backend/src/services/audit.service.js`
- Create: `backend/src/services/email.service.js`
- Test: `backend/tests/core.test.js`

**Interfaces:**
- Produces:
  - `env` object validated with Zod in `backend/src/config/env.js`
  - `AppError(message, statusCode, code, details)` in `backend/src/errors/AppError.js`
  - `errorHandler(err, req, res, next)` in `backend/src/middlewares/errorHandler.js`
  - `validate({ body, query, params })` middleware in `backend/src/middlewares/validate.js`
  - `auditService.log({ actorId, action, entityType, entityId, ipAddress, userAgent, details }, tx?)` in `backend/src/services/audit.service.js`
  - `emailService.sendPasswordReset({ to, name, resetUrl })` in `backend/src/services/email.service.js`

- [ ] **Step 1: Write failing unit tests for `errorHandler`, `validate`, and `emailService` dev fallback**

Test Zod validation error formatting (`400`), `AppError` formatting (`403/404/409`), Prisma `P2002` -> `409`, unknown errors -> `500` without stack trace in `production`, and `emailService.sendPasswordReset` returning `{ delivered: true, mode: 'dev-log', previewUrl }` when SMTP is not configured.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix backend test -- core.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `env.js`, `AppError.js`, `errorHandler.js`, `validate.js`, `audit.service.js`, and `email.service.js`**

Wire `errorHandler` at the end of `createApp()` in `backend/src/app.js`.

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix backend test -- core.test.js`
Expected: PASS.
```bash
git add backend/src/
git commit -m "feat(backend): add env config, error handler, zod validator, audit and email services"
```

---

### Task 4: Authentication, Refresh Token Rotation & Password Reset

**Files:**
- Create: `backend/src/middlewares/auth.js` (`authenticate`, `requireRole(...roles)`)
- Create: `backend/src/modules/auth/auth.schemas.js`
- Create: `backend/src/modules/auth/auth.service.js`
- Create: `backend/src/modules/auth/auth.controller.js`
- Create: `backend/src/modules/auth/auth.routes.js`
- Modify: `backend/src/app.js` (add `helmet`, `cors`, `rateLimit`, mount `/api/auth`)
- Test: `backend/tests/auth.integration.test.js`

**Interfaces:**
- Consumes: `prisma`, `env`, `AppError`, `validate`, `auditService`, `emailService`
- Produces:
  - `authenticate` middleware (attaches `req.user = { id, email, role, name, departmentId }`, rejects inactive users with `403`)
  - `requireRole(...roles)` middleware (returns `403` if role not allowed)
  - Routes: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/me`

- [ ] **Step 1: Write failing integration tests for `/api/auth/*`**

Cover:
1. `POST /api/auth/register` creates `EMPLOYEE` (ignores any `role` field sent by client), returns `201`, logs `AUTH_REGISTER`.
2. `POST /api/auth/login` returns `accessToken` + sets `HttpOnly` refresh cookie; wrong password returns `401` and logs `AUTH_LOGIN_FAILED`; inactive user returns `403`.
3. `POST /api/auth/refresh` rotates refresh token; reusing an already-rotated token revokes all user tokens, logs `AUTH_REFRESH_REUSE_DETECTED`, and returns `401` (Review Focus #1).
4. `POST /api/auth/forgot-password` + `POST /api/auth/reset-password` resets password and revokes active refresh tokens.
5. `GET /api/auth/me` requires valid Bearer JWT and returns current user.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix backend test -- auth.integration.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `auth.js` middlewares and `modules/auth/*`**

Configure `helmet()`, `cors({ origin: env.FRONTEND_URL, credentials: true })`, and `express-rate-limit` on auth endpoints in `app.js`.

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix backend test -- auth.integration.test.js`
Expected: PASS.
```bash
git add backend/src/
git commit -m "feat(auth): implement JWT access, rotating httpOnly refresh tokens, and password reset"
```

---

### Task 5: Users, Departments & Categories Management

**Files:**
- Create: `backend/src/modules/users/users.schemas.js`, `users.service.js`, `users.controller.js`, `users.routes.js`
- Create: `backend/src/modules/departments/departments.schemas.js`, `departments.service.js`, `departments.controller.js`, `departments.routes.js`
- Create: `backend/src/modules/categories/categories.schemas.js`, `categories.service.js`, `categories.controller.js`, `categories.routes.js`
- Modify: `backend/src/app.js`
- Test: `backend/tests/admin-entities.integration.test.js`

**Interfaces:**
- Consumes: `authenticate`, `requireRole`, `validate`, `auditService`, `prisma`, `AppError`
- Produces:
  - `/api/users` (`GET /`, `POST /`, `GET /technicians`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`) — `ADMIN` only
  - `/api/departments` (`GET /` public/auth, `POST /`, `PATCH /:id` `ADMIN`)
  - `/api/categories` (`GET /` auth, `POST /`, `PATCH /:id` `ADMIN`)

- [ ] **Step 1: Write failing integration tests**

Cover:
1. Non-admin (`EMPLOYEE`, `TECHNICIAN`) calling `/api/users` or `POST /api/categories` receives `403`.
2. `ADMIN` creates a `TECHNICIAN`, lists technicians, updates user department/role.
3. Deactivating a `TECHNICIAN` (`PATCH /api/users/:id/status` with `active: false`) revokes their refresh tokens AND automatically unassigns their `IN_PROGRESS`/`WAITING_USER` tickets back to `OPEN` with `TicketHistory` entry `UNASSIGNED` (Review Focus #5).
4. `ADMIN` creates/updates departments and categories, writing `DEPARTMENT_*` and `CATEGORY_*` to `AuditLog`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix backend test -- admin-entities.integration.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `users`, `departments`, and `categories` modules**

Ensure `users.service.setStatus` runs inside `prisma.$transaction` to revoke tokens, unassign active tickets if role is `TECHNICIAN`, record `TicketHistory` + `AuditLog`.

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix backend test -- admin-entities.integration.test.js`
Expected: PASS.
```bash
git add backend/src/
git commit -m "feat(admin): add users, departments, and categories management with tech deactivation cleanup"
```

---

### Task 6: Tickets Core, State Machine, Claiming, Assignment & History

**Files:**
- Create: `backend/src/modules/tickets/ticketStateMachine.js`
- Create: `backend/src/modules/tickets/tickets.schemas.js`
- Create: `backend/src/modules/tickets/tickets.service.js`
- Create: `backend/src/modules/tickets/tickets.controller.js`
- Create: `backend/src/modules/tickets/tickets.routes.js`
- Modify: `backend/src/app.js`
- Test: `backend/tests/ticketStateMachine.test.js`
- Test: `backend/tests/tickets.integration.test.js`

**Interfaces:**
- Consumes: `generateProtocol`, `authenticate`, `requireRole`, `validate`, `auditService`, `prisma`, `AppError`
- Produces:
  - `canAccessTicket(ticket, user)` -> `boolean`
  - `validateTransition({ from, to, user, ticket })` -> `{ valid: boolean, reason?: string }`
  - Routes: `GET /api/tickets`, `POST /api/tickets`, `GET /api/tickets/:id`, `PATCH /api/tickets/:id/status`, `PATCH /api/tickets/:id/priority`, `PATCH /api/tickets/:id/assign`, `POST /api/tickets/:id/claim`

- [ ] **Step 1: Write failing unit tests for `ticketStateMachine.js` and integration tests for `/api/tickets`**

Unit tests: all allowed and forbidden transitions per role (`EMPLOYEE`, `TECHNICIAN`, `ADMIN`), including `RESOLVED -> CLOSED` (requester/admin), `RESOLVED -> IN_PROGRESS` (reopen), `OPEN -> CANCELLED` (requester/admin).
Integration tests:
1. `EMPLOYEE` creates ticket -> receives `SD-YYYY-NNNNN` protocol and `CREATED` history; `EMPLOYEE` cannot see another employee's ticket (`403` on `GET /:id`, excluded from `GET /`).
2. `TECHNICIAN` sees assigned tickets + unassigned `OPEN` queue; claims (`POST /:id/claim`) unassigned `OPEN` ticket -> status becomes `IN_PROGRESS`, `technicianId` set, history recorded. Second technician trying to claim gets `409`.
3. `ADMIN` assigns/unassigns technician (`PATCH /:id/assign`): unassigning (`technicianId: null`) an `IN_PROGRESS` ticket reverts status to `OPEN` and logs `UNASSIGNED` + `STATUS_CHANGED`.
4. `GET /api/tickets` supports search (`protocol` or `title`), filters (`status`, `priority`, `categoryId`, `technicianId`, `unassigned`), sorting (`createdAt`, `updatedAt`), and pagination (`page`, `limit`, `meta`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix backend test -- ticketStateMachine.test.js tickets.integration.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `ticketStateMachine.js` and `modules/tickets/*`**

Implement strict RBAC visibility filters, state machine transitions (`resolvedAt` / `closedAt` timestamps), and transactional `TicketHistory` + `AuditLog` entries.

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix backend test -- ticketStateMachine.test.js tickets.integration.test.js`
Expected: PASS.
```bash
git add backend/src/
git commit -m "feat(tickets): implement ticket CRUD, state machine, claiming, assignment, and filters"
```

---

### Task 7: Comments, Internal Notes & Protected Attachments

**Files:**
- Create: `backend/src/services/storage.service.js` (`LocalStorageService` behind `StorageService` interface)
- Create: `backend/src/modules/comments/comments.schemas.js`, `comments.service.js`, `comments.controller.js`, `comments.routes.js`
- Create: `backend/src/modules/attachments/attachments.validation.js`, `attachments.service.js`, `attachments.controller.js`, `attachments.routes.js`
- Modify: `backend/src/app.js`
- Test: `backend/tests/comments-attachments.integration.test.js`

**Interfaces:**
- Consumes: `canAccessTicket`, `storageService`, `authenticate`, `validate`, `prisma`, `AppError`
- Produces:
  - `POST /api/tickets/:id/comments`
  - `POST /api/tickets/:id/attachments`
  - `GET /api/attachments/:attachmentId/download`

- [ ] **Step 1: Write failing integration tests**

Cover:
1. `TECHNICIAN` (assigned) adds internal note (`isInternal: true`) -> visible in `GET /api/tickets/:id` for `TECHNICIAN`/`ADMIN`, stripped from `EMPLOYEE` response.
2. `EMPLOYEE` attempting `isInternal: true` receives `403`.
3. `EMPLOYEE` posting public comment on `WAITING_USER` ticket auto-transitions ticket to `IN_PROGRESS` and records `STATUS_CHANGED`.
4. `TECHNICIAN` cannot comment or upload attachment on an unassigned `OPEN` ticket before claiming it (`403`).
5. Comments and uploads blocked on `CLOSED` and `CANCELLED` tickets (`400`).
6. Attachment upload rejects `.exe` (`400`), rejects >5MB (`400`), rejects spoofed `.png` with non-PNG magic bytes (`400`, Review Focus #2).
7. Valid `.png` / `.pdf` upload saves to local storage and `GET /api/attachments/:id/download` streams with `Content-Disposition: attachment` for authorized users and `403` for unauthorized `EMPLOYEE` or non-assigned `TECHNICIAN` (Review Focus #3).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix backend test -- comments-attachments.integration.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `storage.service.js`, `modules/comments/*`, and `modules/attachments/*`**

Use `multer.memoryStorage()` with `limits: { fileSize: 5 * 1024 * 1024, files: 5 }`, validate extension + MIME + magic bytes (`PNG`, `JPEG`, `WEBP`, `PDF`), then persist via `storageService.save()`.

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix backend test -- comments-attachments.integration.test.js`
Expected: PASS.
```bash
git add backend/src/
git commit -m "feat(communication): add comments, internal notes, and magic-byte validated protected attachments"
```

---

### Task 8: Admin Dashboard Summary, Audit Logs Endpoint & OpenAPI Docs

**Files:**
- Create: `backend/src/modules/dashboard/dashboard.service.js`, `dashboard.controller.js`, `dashboard.routes.js`
- Create: `backend/src/modules/audit/audit.controller.js`, `audit.routes.js`
- Create: `backend/src/docs/openapi.js`
- Modify: `backend/src/app.js` (mount `/api/dashboard`, `/api/audit-logs`, `/api/docs`)
- Test: `backend/tests/dashboard-audit.integration.test.js`

**Interfaces:**
- Consumes: `authenticate`, `requireRole`, `prisma`
- Produces:
  - `GET /api/dashboard/summary` (`ADMIN`) -> `{ total, open, inProgress, resolved, avgResolutionHours, byPriority, byCategory, technicianPerformance }`
  - `GET /api/audit-logs` (`ADMIN`) -> paginated `{ data, meta }`
  - `GET /api/docs` -> Swagger UI serving OpenAPI 3.0 spec

- [ ] **Step 1: Write failing integration tests**

Seed known tickets (`OPEN`, `IN_PROGRESS`, `WAITING_USER`, `RESOLVED`, `CLOSED`, `CANCELLED` with known `createdAt`/`resolvedAt` deltas) and verify:
1. `GET /api/dashboard/summary` returns `403` for `EMPLOYEE` and `TECHNICIAN`, and exact counts + `avgResolutionHours` + `byPriority` + `byCategory` + `technicianPerformance` for `ADMIN`.
2. `GET /api/audit-logs` filters by `action` and `entityType` and paginates properly for `ADMIN`.
3. `GET /api/docs/` returns `200` HTML.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix backend test -- dashboard-audit.integration.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `dashboard`, `audit`, and `openapi.js`**

- [ ] **Step 4: Run full backend test suite to verify everything passes and commit**

Run: `npm --prefix backend test`
Expected: All backend unit & integration tests PASS.
```bash
git add backend/src/
git commit -m "feat(dashboard): add admin metrics summary, audit logs endpoint, and OpenAPI Swagger UI"
```

---

### Task 9: Frontend Core, Design System UI, AuthContext & Auto-Refresh API Client

**Files:**
- Create: `frontend/src/api/client.js`
- Create: `frontend/src/contexts/AuthContext.jsx`
- Create: `frontend/src/components/ui/Button.jsx`, `Input.jsx`, `Select.jsx`, `Badge.jsx`, `Modal.jsx`, `Table.jsx`, `Pagination.jsx`, `EmptyState.jsx`, `Alert.jsx`
- Create: `frontend/src/components/layout/AppLayout.jsx`, `ProtectedRoute.jsx`
- Create: `frontend/src/utils/labels.js` (PT-BR labels & semantic badge styles for Status, Priority, Role, TicketAction)
- Test: `frontend/src/api/client.test.js`, `frontend/src/components/layout/ProtectedRoute.test.jsx`

**Interfaces:**
- Produces:
  - `apiClient` (`get`, `post`, `patch`, `upload`, `downloadUrl`) handling Bearer token injection and single-flight refresh on `401`
  - `useAuth()` hook (`user`, `loading`, `login`, `register`, `logout`)
  - Reusable B2B SaaS UI primitives (`slate`/`indigo` palette)

- [ ] **Step 1: Write failing tests for `apiClient` auto-refresh on `401` and `ProtectedRoute` RBAC redirect**

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test`
Expected: FAIL.

- [ ] **Step 3: Implement `api/client.js`, `AuthContext.jsx`, `utils/labels.js`, `components/ui/*`, `AppLayout.jsx`, and `ProtectedRoute.jsx`**

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix frontend test`
Expected: PASS.
```bash
git add frontend/src/
git commit -m "feat(frontend): add design system UI primitives, AuthContext, and auto-refresh API client"
```

---

### Task 10: Frontend Auth Pages (Login, Register, Forgot & Reset Password)

**Files:**
- Create: `frontend/src/features/auth/LoginPage.jsx`
- Create: `frontend/src/features/auth/RegisterPage.jsx`
- Create: `frontend/src/features/auth/ForgotPasswordPage.jsx`
- Create: `frontend/src/features/auth/ResetPasswordPage.jsx`
- Modify: `frontend/src/App.jsx`
- Test: `frontend/src/features/auth/LoginPage.test.jsx`

**Interfaces:**
- Consumes: `useAuth`, `apiClient`, `Button`, `Input`, `Select`, `Alert`
- Produces: Public routes `/login`, `/register`, `/forgot-password`, `/reset-password`

- [ ] **Step 1: Write failing test for `LoginPage` validation and error handling**

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- LoginPage.test.jsx`
Expected: FAIL.

- [ ] **Step 3: Implement auth pages and wire routes in `App.jsx`**

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix frontend test`
Expected: PASS.
```bash
git add frontend/src/
git commit -m "feat(frontend): implement login, registration, and password recovery pages"
```

---

### Task 11: Frontend Ticket Management (List, Create, Detail, Comments, Attachments & History)

**Files:**
- Create: `frontend/src/features/tickets/TicketListPage.jsx`
- Create: `frontend/src/features/tickets/NewTicketPage.jsx`
- Create: `frontend/src/features/tickets/TicketDetailPage.jsx`
- Create: `frontend/src/features/tickets/components/TicketTimeline.jsx`
- Create: `frontend/src/features/tickets/components/TicketAttachments.jsx`
- Modify: `frontend/src/App.jsx`
- Test: `frontend/src/features/tickets/TicketListPage.test.jsx`

**Interfaces:**
- Consumes: `apiClient`, `useAuth`, `Badge`, `Table`, `Pagination`, `Modal`, `labels.js`
- Produces: Protected routes `/tickets`, `/tickets/new`, `/tickets/:id`

- [ ] **Step 1: Write failing test for `TicketListPage` rendering filters, search, and role-specific actions**

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- TicketListPage.test.jsx`
Expected: FAIL.

- [ ] **Step 3: Implement `TicketListPage`, `NewTicketPage`, `TicketDetailPage`, `TicketTimeline`, and `TicketAttachments`**

Ensure:
- Search by protocol/title with debounce, filters for status/priority/category/technician, sorting, and pagination.
- `TicketDetailPage` shows role-appropriate controls (Claim button for Tech on unassigned `OPEN`; Assign modal for Admin; Status & Priority controls per state machine; Public comments & Internal notes toggle for Tech/Admin; secure authenticated attachment download).

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix frontend test`
Expected: PASS.
```bash
git add frontend/src/
git commit -m "feat(frontend): implement ticket list, creation, detail workflow, comments, and attachments"
```

---

### Task 12: Frontend Admin Dashboard & Management Pages

**Files:**
- Create: `frontend/src/features/dashboard/DashboardPage.jsx`
- Create: `frontend/src/features/admin/UsersPage.jsx`
- Create: `frontend/src/features/admin/CategoriesDepartmentsPage.jsx`
- Create: `frontend/src/features/admin/AuditLogsPage.jsx`
- Modify: `frontend/src/App.jsx`
- Test: `frontend/src/features/dashboard/DashboardPage.test.jsx`

**Interfaces:**
- Consumes: `apiClient`, `recharts`, `Table`, `Modal`, `Badge`, `Pagination`
- Produces: Admin-only routes `/dashboard`, `/admin/users`, `/admin/settings`, `/admin/audit-logs`

- [ ] **Step 1: Write failing test for `DashboardPage` rendering KPI cards and technician performance table from API summary**

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix frontend test -- DashboardPage.test.jsx`
Expected: FAIL.

- [ ] **Step 3: Implement `DashboardPage` and admin management pages**

- [ ] **Step 4: Run tests to verify they pass and commit**

Run: `npm --prefix frontend test`
Expected: PASS.
```bash
git add frontend/src/
git commit -m "feat(frontend): implement admin dashboard KPIs/charts and users/categories/audit management"
```

---

### Task 13: Final Verification, Documentation & Deployment Config

**Files:**
- Create: `README.md`, `docs/api.md`, `frontend/vercel.json`
- Modify: `backend/package.json` (ensure `start`, `test`, `prisma:migrate`, `prisma:seed` scripts)

**Interfaces:**
- Produces: Production build verification (`frontend`), full backend & frontend test suites passing, complete setup & deploy instructions.

- [ ] **Step 1: Create `README.md`, `docs/api.md`, and `frontend/vercel.json` (SPA rewrite rule)**

- [ ] **Step 2: Run full backend test suite, frontend test suite, and frontend production build**

Run:
- `npm --prefix backend test`
- `npm --prefix frontend test`
- `npm --prefix frontend run build`
Expected: All tests PASS and Vite production build succeeds with zero errors.

- [ ] **Step 3: Commit**

```bash
git add README.md docs/api.md frontend/vercel.json backend/package.json
git commit -m "docs: add README, API documentation, and Vercel deployment configuration"
```
