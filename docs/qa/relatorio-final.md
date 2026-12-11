# Relatório Final da Auditoria Técnica, Funcional e de Segurança — SupportDesk

**Data:** 2026-12-11 (Ciclo 2 — Pós-Evolução Completa)  
**Branch:** `feat/supportdesk-mvp`  
**Ambiente de Testes:** Banco isolado `supportdesk_test` (Vitest + Supertest), jsdom (Vitest + Testing Library), Playwright Headless Chrome (`http://localhost:5173` + `http://localhost:3002`), com `SMTP_HOST` vazio (sem envio de e-mails reais).

---

## 1. Resumo Executivo da Auditoria

| Métrica | Resultado Observado |
|---|---|
| **Suítes Backend executadas (Vitest)** | **24** arquivos — **111** testes aprovados, **0** reprovados |
| **Suítes Frontend executadas (Vitest)** | **18** arquivos — **39** testes aprovados, **0** reprovados |
| **Verificações E2E em navegador real (Playwright — Ciclo 2)** | **19** fluxos aprovados, **0** erros JS (`pageerror`), **0** erros HTTP `>= 500` |
| **Análise Estática (`node --check` + `prisma validate`)** | **95** arquivos backend sem erros de sintaxe; schema Prisma válido (`12` migrations) |
| **Build de Produção (`vite build`)** | Aprovado (`2073` módulos transformados, saída em `dist/`) |
| **Erros reais encontrados e corrigidos (Ciclo 1 + Ciclo 2)** | **11** (`2` Críticos, `2` Altos, `7` Médios) |
| **Pendências** | **1** (ausência de script ESLint configurado nos `package.json` — ver Seção 4) |

---

## 2. Registro de Problemas Encontrados e Corrigidos

### Ciclo 1 (Core & Segurança)
- **BUG-01 (Alta):** Desativação ou rebaixamento do último Administrador ativo permitido em [users.service.js](file:///d:/helpdesk/backend/src/modules/users/users.service.js). Corrigido com bloqueio transacional (`400 LAST_ADMIN_PROTECTED`). Regressão em [security-rbac-audit.integration.test.js](file:///d:/helpdesk/backend/tests/security-rbac-audit.integration.test.js).
- **BUG-02 (Média):** Ausência de rate limiting em `POST /api/auth/reset-password` em [auth.routes.js](file:///d:/helpdesk/backend/src/modules/auth/auth.routes.js). Corrigido com `authLimiter`.
- **BUG-03 (Média):** Upload de arquivos vazios (0 bytes) aceito em [attachments.validation.js](file:///d:/helpdesk/backend/src/modules/attachments/attachments.validation.js). Corrigido com `400 EMPTY_FILE`. Regressão em [security-rbac-audit.integration.test.js](file:///d:/helpdesk/backend/tests/security-rbac-audit.integration.test.js).
- **BUG-04 (Média):** Departamento inativo aceito no cadastro/edição de usuários em [auth.service.js](file:///d:/helpdesk/backend/src/modules/auth/auth.service.js) e [users.service.js](file:///d:/helpdesk/backend/src/modules/users/users.service.js). Corrigido com `400 INVALID_DEPARTMENT`. Regressão em [security-rbac-audit.integration.test.js](file:///d:/helpdesk/backend/tests/security-rbac-audit.integration.test.js).
- **BUG-05 (Crítica):** Crash de inicialização do servidor por dependência circular ESM (`TDZ`) entre `tickets.service.js` e [automations.service.js](file:///d:/helpdesk/backend/src/modules/automations/automations.service.js). Corrigido com seleção local `TECH_SELECT`.
- **BUG-06 (Crítica):** Revogação involuntária de sessão ao recarregar página sob `React.StrictMode` em [AuthContext.jsx](file:///d:/helpdesk/frontend/src/contexts/AuthContext.jsx). Corrigido com deduplicação `inFlightBootstrap`. Regressão em [AuthContext.test.jsx](file:///d:/helpdesk/frontend/src/contexts/AuthContext.test.jsx).
- **BUG-07 (Média):** Sugestões de KB em `/tickets/new` falhavam para títulos compostos em [kb.service.js](file:///d:/helpdesk/backend/src/modules/kb/kb.service.js). Corrigido com tokenização por palavras (`>= 3` caracteres).

### Ciclo 2 (Módulos Evoluídos: Merge, Webhooks, Licenças & Checklists)
- **BUG-08 (Média) — Mesclagem para chamado destino `CLOSED` ou `CANCELLED`** ([tickets.service.js](file:///d:/helpdesk/backend/src/modules/tickets/tickets.service.js))  
  - **Causa raiz:** `mergeTicket` validava apenas o status do chamado origem, permitindo mesclar um chamado aberto para dentro de um chamado destino já encerrado/cancelado.  
  - **Correção:** Adicionado bloqueio `400 MERGE_TARGET_CLOSED` quando `target.status` for `CLOSED` ou `CANCELLED`.  
  - **Regressão:** `BUG-08` em [audit-cycle2.integration.test.js](file:///d:/helpdesk/backend/tests/audit-cycle2.integration.test.js).
- **BUG-09 (Alta) — Risco de SSRF em URLs de Webhooks** ([webhooks.routes.js](file:///d:/helpdesk/backend/src/modules/webhooks/webhooks.routes.js))  
  - **Causa raiz:** `POST /api/webhooks` aceitava qualquer URL válida, incluindo `http://127.0.0.1` e IPs de metadados cloud (`http://169.254.169.254/...`).  
  - **Correção:** Implementado `isSafeWebhookUrl` restringindo protocolo a `http:`/`https:` e bloqueando loopback, link-local (`169.254.*`), redes privadas RFC1918 e sufixos `.local`.  
  - **Regressão:** `BUG-09` em [audit-cycle2.integration.test.js](file:///d:/helpdesk/backend/tests/audit-cycle2.integration.test.js).
- **BUG-10 (Média) — Inconsistência de assentos em `PATCH /api/licenses/:id`** ([licenses.routes.js](file:///d:/helpdesk/backend/src/modules/assets/licenses.routes.js))  
  - **Causa raiz:** `PATCH /:id` atualizava `usedSeats` sem validar contra `totalSeats`, permitindo `usedSeats > totalSeats`.  
  - **Correção:** Adicionada validação retornando `400 INVALID_SEAT_COUNT` quando `nextUsed > nextTotal`.  
  - **Regressão:** `BUG-10` em [audit-cycle2.integration.test.js](file:///d:/helpdesk/backend/tests/audit-cycle2.integration.test.js).
- **BUG-11 (Média) — Mutação de checklist em chamados `CLOSED` ou `CANCELLED`** ([ticketTasks.routes.js](file:///d:/helpdesk/backend/src/modules/tickets/ticketTasks.routes.js))  
  - **Causa raiz:** `POST/PATCH/DELETE /api/tickets/:id/tasks` permitia criar, concluir ou remover tarefas após o encerramento do chamado.  
  - **Correção:** Bloqueada interação (`400 TICKET_INTERACTION_BLOCKED`) em chamados fechados ou cancelados.  
  - **Regressão:** `BUG-11` em [audit-cycle2.integration.test.js](file:///d:/helpdesk/backend/tests/audit-cycle2.integration.test.js).

---

## 3. Resultados por Módulo

| Módulo | Status | Evidência |
|---|---|---|
| **Autenticação & 2FA TOTP** | Aprovado | Cadastro, login, 2FA TOTP (`setup`/`verify`/`login/2fa`/`disable`), logout, rotação atômica + reuso, reset de senha (`auth.integration.test.js`, `realtime-merge-2fa-search.integration.test.js`). |
| **Segurança & SSRF** | Aprovado | Rate limit (`429`), SSRF em webhooks bloqueado, arquivos 0 bytes bloqueados, CSV injection mitigado, sem `passwordHash` exposto (`security-rbac-audit.integration.test.js`, `audit-cycle2.integration.test.js`). |
| **RBAC** | Aprovado | Matriz validada para `EMPLOYEE`, `TECHNICIAN` e `ADMIN` em todos os módulos, incluindo proteção do último `ADMIN` ativo. |
| **Chamados, Catálogo, Aprovação, Mesclagem & Checklists** | Aprovado | Ciclo completo, campos dinâmicos, gate `PENDING`, mesclagem com destino ativo, checklist bloqueado após encerramento, concorrência de `claim` e protocolo (`tickets.integration.test.js`, `approval-catalog.integration.test.js`, `audit-cycle2.integration.test.js`). |
| **Comentários & Anexos (Lightbox)** | Aprovado | Notas internas isoladas, magic bytes + tamanho + 0 bytes + path traversal validados (`comments-attachments.integration.test.js`). |
| **Pesquisa, Kanban, `Ctrl+K` & SSE** | Aprovado | Filtros, paginação, `Ctrl+K`, Kanban/Tabela e badge **Ao vivo** validados no Playwright E2E e [CommandPalette.test.jsx](file:///d:/helpdesk/frontend/src/components/layout/CommandPalette.test.jsx). |
| **ITIL (Status Page & Problemas), Inventário & Licenças** | Aprovado | Status Page, Problemas ITIL, ativos, garantia e licenças validados em [itil-integrations-licenses.integration.test.js](file:///d:/helpdesk/backend/tests/itil-integrations-licenses.integration.test.js) e E2E. |
| **Dashboard, Relatórios & Auditoria** | Aprovado | Indicadores reais, exportação CSV/XLSX e trilha `AuditLog` (`dashboard-audit.integration.test.js`, `reports.integration.test.js`). |
| **Performance** | Aprovado | 20 requisições concorrentes (`15x GET /api/tickets` + `5x GET /api/dashboard/summary`) concluídas com `200 OK` em `< 3s`. |

---

## 4. Pendências

1. **ESLint / Lint automatizado:** Não existe script `lint` configurado nos `package.json` de `backend/` ou `frontend/`.  
   - **Risco:** Baixo (mitigado por `node --check`, `prisma validate` e `vite build`).  
   - **Resolução recomendada:** Adicionar `eslint` + `eslint-plugin-react-hooks` e configurar `npm run lint` no CI (`.github/workflows/ci.yml`).
