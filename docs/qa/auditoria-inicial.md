# Auditoria Inicial (Ciclo 3 — Plataforma Completa + Evoluções) — SupportDesk

**Data:** 2026-12-14  
**Branch:** `main`  
**Escopo:** Auditoria técnica, funcional, de segurança (AppSec), RBAC, qualidade estática, integração e E2E ponta a ponta cobrindo o MVP e todas as evoluções implementadas até o momento.

---

## 1. Arquitetura e Tecnologias Encontradas

### Backend (`backend/`)
- **Runtime & Framework:** Node.js (ESM), Express `^4.21.2`, Zod `^3.24.2`, Helmet `^8.1.0`, `express-rate-limit` `^7.5.0`, `bcryptjs` `^3.0.2`, `jsonwebtoken` `^9.0.2`, `multer` `^1.4.5-lts.2`, `pdfkit`, `exceljs` `^4.4.0`.
- **Banco de Dados & ORM:** PostgreSQL 16 (Docker `supportdesk-postgres`) + Prisma `^6.19.0`.
- **Módulos (`backend/src/modules/`):**
  `auth` (JWT + Refresh rotation + Reset + 2FA TOTP), `users` (RBAC + disponibilidade/plantão + importação CSV), `departments` (com `approverId`), `categories` (Catálogo dinâmico + `requiresApproval`), `tickets` (ciclo de vida, aprovação, mesclagem, relações/duplicados, checklists), `comments`, `attachments` (magic bytes + path traversal protection), `dashboard` (`summary` + `wallboard`), `audit`, `quickReplies`, `sla`, `notifications`, `ratings` (CSAT), `reports` (CSV/XLSX), `kb`, `assets` (inventário, movimentações, aceite digital, PDF, CSV, licenças), `automations`, `services` (Status Page), `problems` (ITIL), `changes` (ITIL), `webhooks` (deliveries + retry), `integrations` (Inbound Email), `realtime` (SSE), `search` (`Ctrl+K`).

### Frontend (`frontend/`)
- **Framework & Build:** React `^18.3.1`, Vite `^6.2.5`, Tailwind CSS `^3.4.17`, `recharts`, `lucide-react`.
- **Recursos de UX:** Tema Claro / Modo Noturno persistente (`ThemeSwitcher`), ajuste de escala de fonte (`FontScaleSettings`), Wallboard Modo TV (`/wallboard`), Command Palette (`Ctrl+K`), notificações ao vivo (SSE).

---

## 2. Comandos Disponíveis e Ambiente Isolado

- **Lint:** `npm --prefix backend run lint` e `npm --prefix frontend run lint`
- **Build:** `npm --prefix frontend run build`
- **Testes Backend:** `npm --prefix backend test` (Vitest + Supertest contra `TEST_DATABASE_URL` = `supportdesk_test`)
- **Testes Frontend:** `npm --prefix frontend test` (Vitest + React Testing Library em `jsdom`)
- **Testes E2E:** `npm --prefix frontend run test:e2e` (Playwright contra backend/frontend locais e `supportdesk_dev`)

---

## 3. Baseline Inicial e Riscos Identificados

- **Análise estática inicial (já executada):**
  - `backend lint`: 0 erros.
  - `frontend lint`: 0 erros, 1 aviso (`CategoriesDepartmentsPage.jsx:412` `react-hooks/exhaustive-deps`).
  - `frontend test`: 18 suítes, 39 testes aprovados.
  - `frontend build`: concluído com sucesso (`vite build`).
- **Impedimento momentâneo:** Docker Desktop / PostgreSQL (`localhost:5432`) está parado após reinício do host, impedindo a execução imediata das suítes de integração (`supportdesk_test`) e E2E (`supportdesk_dev`) até que o Docker seja iniciado.
- **Riscos já mapeados na inspeção inicial de código:**
  1. `PATCH /api/changes/:id` em `backend/src/modules/changes/changes.routes.js` não valida `scheduledEnd > scheduledStart` nem trata ID inexistente de forma explícita com `AppError` 404.
  2. `users.service.js` (`importCsv`) aceita senhas com 6 caracteres, divergindo da política mínima de 8 caracteres exigida em `createUserSchema` (`POST /api/users`).
