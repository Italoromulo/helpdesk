# Auditoria Inicial (Ciclo 2 — Pós-Evolução Completa) — SupportDesk

**Data:** 2026-12-11  
**Branch:** `feat/supportdesk-mvp`  
**Escopo:** Auditoria técnica, funcional, de segurança (AppSec) e QA ponta a ponta cobrindo o MVP e todos os módulos evoluídos (Catálogo & Aprovação, 2FA TOTP, SSE Tempo Real, Busca `Ctrl+K`, Mesclagem, Checklists, Status Page, Problemas ITIL, Webhooks, Email-to-Ticket, Kanban, Lightbox e Licenças).

---

## 1. Arquitetura e Stack Atualizada

### Backend (`backend/`)
- **Runtime & Framework:** Node.js (ESM), Express `^4.21.2`.
- **Banco de Dados & ORM:** PostgreSQL (Docker `supportdesk-postgres`) com Prisma `^6.19.0` (`12` migrations aplicadas em `supportdesk_dev` e `supportdesk_test`).
- **Módulos (`backend/src/modules/`):** `auth` (com 2FA TOTP), `users`, `departments`, `categories` (com Catálogo dinâmico + flag `requiresApproval`), `tickets` (com Aprovação, Mesclagem, Relacionados/Duplicados, Checklists `tasks`), `comments`, `attachments`, `dashboard`, `audit`, `quickReplies`, `sla` (com job agendado), `notifications`, `ratings`, `reports`, `kb`, `assets` (Hardware + Licenças), `automations`, `services` (Status Page), `problems` (ITIL), `webhooks`, `integrations` (Inbound Email), `realtime` (SSE), `search` (`Ctrl+K`).

### Frontend (`frontend/`)
- **Framework & Build:** React `^18.3.1`, Vite `^6.2.5`, Tailwind CSS `^3.4.17`.
- **Identidade Visual:** Barra lateral *Deep Forest Pine* (`#0B2822`), canvas pedra (`#F4F5F2`), superfícies brancas com borda hairline (`#E2E4DF`), indicador **Ao vivo** (SSE) e Command Palette `Ctrl+K`.

---

## 2. Ambiente, Isolamento e Baseline

- **Banco de Testes:** `supportdesk_test` (`TEST_DATABASE_URL`).
- **E-mails:** `SMTP_HOST` vazio no `.env` (modo log local, sem envio real).
- **Baseline de Testes antes da auditoria:**
  - Backend: `23` suítes (`107` testes).
  - Frontend: `18` suítes (`39` testes).
  - E2E: será reexecutada contra os servidores vivos (`3002` e `5173`) cobrindo a nova UI e os novos fluxos.
