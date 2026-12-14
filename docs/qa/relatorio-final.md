# Relatório Final da Auditoria Técnica e Funcional (Ciclo 3) — SupportDesk

**Data:** 2026-12-14  
**Branch:** `main`  
**Ambiente de Testes:** PostgreSQL 16 Docker (`supportdesk_test` para suíte backend; `supportdesk_dev` para E2E Playwright), `SMTP_HOST` vazio (log local sem envio real).

---

## 1. Resumo da Auditoria

| Métrica | Quantidade |
| --- | --- |
| **Testes de Backend executados (Vitest + Supertest)** | 117 (26 arquivos) |
| **Testes de Backend aprovados** | 117 |
| **Testes de Frontend unitários/componentes executados (Vitest + RTL)** | 39 (18 arquivos) |
| **Testes de Frontend aprovados** | 39 |
| **Testes E2E reais no navegador executados (Playwright)** | 5 |
| **Testes E2E aprovados** | 5 |
| **Total geral de testes executados e aprovados** | **161 / 161 (100%)** |
| **Erros novos encontrados neste ciclo** | 2 |
| **Erros novos corrigidos neste ciclo** | 2 |
| **Problemas pendentes** | 0 críticos/funcionais (1 aviso não bloqueante de lint) |

---

## 2. Registro de Problemas Encontrados e Corrigidos (Ciclo 3)

### BUG-C3-01 — `PATCH /api/changes/:id` sem validação de janela, 404 explícito e auditoria
- **Gravidade:** Média
- **Descrição:** Ao criar uma mudança ITIL (`POST /api/changes`), o backend validava `scheduledEnd > scheduledStart`, mas ao editar (`PATCH /api/changes/:id`) aceitava `scheduledEnd` anterior a `scheduledStart`, não tratava ID inexistente com `AppError` `404` e não registrava `CHANGE_UPDATED` no `AuditLog`.
- **Como reproduzir:** Enviar `PATCH /api/changes/{id}` com `scheduledEnd` anterior ao `scheduledStart` existente, ou `PATCH /api/changes/00000000-0000-0000-0000-000000000000`.
- **Causa raiz:** Handler de `PATCH /:id` atualizava diretamente o registro sem consultar o estado atual nem validar a janela combinada.
- **Arquivo afetado:** `backend/src/modules/changes/changes.routes.js`
- **Correção realizada:** Consulta prévia com retorno `404 CHANGE_NOT_FOUND`, validação `end <= start` retornando `400 INVALID_CHANGE_WINDOW` e registro transacional de `CHANGE_UPDATED` via `auditService.log`.
- **Teste de regressão:** Adicionado em `backend/tests/changes-custody-availability-approver.integration.test.js`.

### BUG-C3-02 — `POST /api/users/import` divergia da política mínima de senha
- **Gravidade:** Média
- **Descrição:** A importação em massa de usuários via CSV aceitava senhas com 6 caracteres, enquanto o cadastro padrão (`createUserSchema` em `POST /api/users`) exige no mínimo 8 caracteres.
- **Como reproduzir:** Enviar `POST /api/users/import` com linha CSV contendo senha de 6 caracteres (`123456`).
- **Causa raiz:** Validação manual `password.length < 6` em `usersService.importCsv`.
- **Arquivo afetado:** `backend/src/modules/users/users.service.js`
- **Correção realizada:** Alinhada a validação para exigir `password.length >= 8`, rejeitando e reportando a linha na lista `errors`.
- **Teste de regressão:** Adicionado em `backend/tests/pdf-csv-wallboard.integration.test.js`.

---

## 3. Resultados por Módulo (Verificados por Testes Reais)

| Módulo | Cobertura Executada | Resultado |
| --- | --- | --- |
| **Autenticação & Segurança** | `auth.integration.test.js` (7), `security-rbac-audit.integration.test.js` (6), `realtime-merge-2fa-search.integration.test.js` (3) | Aprovado — Hash bcrypt, JWT em memória, rotação atômica de refresh token com detecção de reuso, cookie `HttpOnly`, 2FA TOTP e rate limiting validados. |
| **RBAC (EMPLOYEE / TECHNICIAN / ADMIN)** | `security-rbac-audit.integration.test.js`, `tickets.integration.test.js`, `approval-catalog.integration.test.js`, `changes-custody-availability-approver.integration.test.js`, `pdf-csv-wallboard.integration.test.js` | Aprovado — Todas as rotas bloqueiam acesso cruzado no backend (`403`), inclusive aprovação por departamento, notas internas, CSV import, Wallboard e PDF de custódia. |
| **Chamados, Ciclo de Vida & SLA** | `tickets.integration.test.js` (10), `ticketStateMachine.test.js` (11), `sla.integration.test.js` (3), `slaCalculator.test.js` (6) | Aprovado — Protocolo único sob concorrência, máquina de estados, pausa de SLA em `WAITING_USER` e retorno automático após resposta do colaborador. |
| **Comentários, Anexos & Notas Internas** | `comments-attachments.integration.test.js` (7) | Aprovado — Magic bytes, bloqueio de `.exe`/spoofing/`>5MB`, path traversal protegido e notas internas ocultas de `EMPLOYEE` (validado também em E2E). |
| **Pesquisa, Filtros & Paginação** | `tickets.integration.test.js`, `TicketListPage.test.jsx` (3), `CommandPalette.test.jsx` (1) | Aprovado — Busca por protocolo/título, filtros combinados e escopo por perfil na busca global. |
| **Dashboard, Wallboard & Relatórios** | `dashboard-audit.integration.test.js` (6), `reports.integration.test.js` (3), `pdf-csv-wallboard.integration.test.js` (3), `DashboardPage.test.jsx` (3) | Aprovado — Métricas reais do PostgreSQL, CSV/XLSX e `/api/dashboard/wallboard`. |
| **Gestão Administrativa, Ativos, KB & ITIL** | `admin-entities.integration.test.js` (7), `assets.integration.test.js` (2), `kb.integration.test.js` (2), `itil-integrations-licenses.integration.test.js` (3), `automations.integration.test.js` (2) | Aprovado — Desativação de técnico devolve chamados à fila, PDF/QR/aceite de custódia, CSV import, webhooks com retry, problemas e mudanças ITIL. |
| **Auditoria & Notificações** | `dashboard-audit.integration.test.js`, `notifications.integration.test.js` (2), `AuditLogsPage` / `NotificationBell.test.jsx` | Aprovado — Logs de ações sensíveis e deduplicação/isolamento de notas internas nas notificações. |
| **Frontend, Build, Lint & E2E** | `eslint` (backend + frontend), `vite build`, 39 testes Vitest + 5 testes Playwright E2E | Aprovado — Fluxo completo entre perfis no navegador, modo noturno e escala de fonte persistentes. |
| **Performance & Concorrência** | `security-rbac-audit.integration.test.js` | Aprovado — 20 requisições concorrentes de leitura/dashboard abaixo de 3s, claim concorrente garantindo apenas 1 técnico e protocolos únicos sem colisão. |

---

## 4. Pendências e Observações

- **Aviso não bloqueante de Lint:** `frontend/src/features/admin/CategoriesDepartmentsPage.jsx:412` possui 1 aviso `react-hooks/exhaustive-deps` sobre `openEditModal` em `useMemo` (pré-existente; mantido sem refatoração ampla por não causar erro funcional).
