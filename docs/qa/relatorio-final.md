# Relatório Final da Auditoria Técnica, Funcional e de Segurança — SupportDesk

**Data:** 2026-12-10  
**Branch:** `feat/supportdesk-mvp`  
**Ambiente de Testes:** Banco isolado `supportdesk_test` (Vitest + Supertest), jsdom (Vitest + Testing Library), Playwright Headless Chromium (`http://localhost:5173` + `http://localhost:3002`), com `SMTP_HOST` vazio (sem envio de e-mails reais).

---

## 1. Resumo Executivo da Auditoria

| Métrica | Resultado Observado |
|---|---|
| **Suítes Backend executadas (Vitest)** | **20** arquivos — **99** testes aprovados, **0** reprovados |
| **Suítes Frontend executadas (Vitest)** | **16** arquivos — **37** testes aprovados, **0** reprovados |
| **Verificações E2E em navegador real (Playwright)** | **22** fluxos aprovados, **0** erros de página (`pageerror`), **0** erros HTTP `>= 500` |
| **Análise Estática (`node --check` + `prisma validate`)** | **83** arquivos backend sem erros de sintaxe; schema Prisma válido |
| **Build de Produção (`vite build`)** | Aprovado (`2068` módulos transformados, saída em `dist/`) |
| **Erros reais encontrados e corrigidos** | **7** (`2` Críticos, `1` Alto, `4` Médios) |
| **Pendências** | **1** (ausência de script ESLint configurado nos `package.json` — ver Seção 4) |

---

## 2. Registro de Problemas Encontrados e Corrigidos

### BUG-01 — Desativação ou rebaixamento do último Administrador ativo
- **Gravidade:** Alta
- **Como reproduzir:** Como `ADMIN`, enviar `PATCH /api/users/:id/status` com `{ active: false }` ou `PATCH /api/users/:id` com `{ role: 'EMPLOYEE' }` para o único administrador ativo do sistema.
- **Causa raiz:** `usersService.setStatus` e `usersService.update` não verificavam se restava outro usuário com `role = 'ADMIN'` e `active = true`.
- **Arquivos afetados:** [users.service.js](file:///d:/helpdesk/backend/src/modules/users/users.service.js)
- **Correção realizada:** Adicionada validação transacional antes da desativação ou troca de perfil de um `ADMIN` ativo, retornando `400 LAST_ADMIN_PROTECTED` caso seja o último administrador ativo.
- **Teste de regressão:** `ADMIN-SAFEGUARD` em [security-rbac-audit.integration.test.js](file:///d:/helpdesk/backend/tests/security-rbac-audit.integration.test.js)

### BUG-02 — Ausência de rate limiting em `POST /api/auth/reset-password`
- **Gravidade:** Média
- **Como reproduzir:** Enviar múltiplas requisições consecutivas para `POST /api/auth/reset-password` em ambiente não-teste sem bloqueio por `429`.
- **Causa raiz:** O middleware `authLimiter` estava aplicado em `/register`, `/login` e `/forgot-password`, mas omitido em `/reset-password`.
- **Arquivos afetados:** [auth.routes.js](file:///d:/helpdesk/backend/src/modules/auth/auth.routes.js)
- **Correção realizada:** Aplicado `authLimiter` na rota `POST /api/auth/reset-password`.
- **Teste de regressão:** Validado no roteamento de [auth.routes.js](file:///d:/helpdesk/backend/src/modules/auth/auth.routes.js) e comportamento de `429 Too Many Requests` observado ao vivo em `/api/auth/login` durante os testes E2E.

### BUG-03 — Aceitação de arquivos vazios (0 bytes) no upload de anexos
- **Gravidade:** Média
- **Como reproduzir:** Enviar `POST /api/tickets/:id/attachments` com um arquivo `.txt` de 0 bytes (`Buffer.alloc(0)`).
- **Causa raiz:** `validateUploadedFile` validava apenas `file.size > MAX_FILE_SIZE_BYTES`, sem rejeitar `file.size === 0` ou `file.buffer.length === 0`.
- **Arquivos afetados:** [attachments.validation.js](file:///d:/helpdesk/backend/src/modules/attachments/attachments.validation.js)
- **Correção realizada:** Adicionada rejeição explícita (`400 EMPTY_FILE`) para arquivos com tamanho ou buffer vazio.
- **Teste de regressão:** `ATTACHMENTS-SEC` em [security-rbac-audit.integration.test.js](file:///d:/helpdesk/backend/tests/security-rbac-audit.integration.test.js)

### BUG-04 — Aceitação de departamento inativo no cadastro e gerenciamento de usuários
- **Gravidade:** Média
- **Como reproduzir:** Enviar `POST /api/auth/register` ou `POST/PATCH /api/users` informando o `departmentId` de um departamento com `active = false`.
- **Causa raiz:** `authService.register` e `ensureDepartmentExists` em `usersService` verificavam apenas a existência do registro (`!department`), ignorando `!department.active`.
- **Arquivos afetados:** [auth.service.js](file:///d:/helpdesk/backend/src/modules/auth/auth.service.js), [users.service.js](file:///d:/helpdesk/backend/src/modules/users/users.service.js)
- **Correção realizada:** Passou a exigir `department && department.active`, retornando `400 INVALID_DEPARTMENT` para departamentos inativos.
- **Teste de regressão:** `AUTH-SEC` em [security-rbac-audit.integration.test.js](file:///d:/helpdesk/backend/tests/security-rbac-audit.integration.test.js)

### BUG-05 — Crash de inicialização do servidor por dependência circular ESM (`TDZ`)
- **Gravidade:** Crítica
- **Como reproduzir:** Iniciar a API diretamente com `node src/server.js` (`npm --prefix backend start`).
- **Causa raiz:** `tickets.service.js` importava `automationsService`, enquanto `automations.service.js` importava `USER_PUBLIC_SELECT` de `tickets.service.js` e o avaliava em escopo de módulo (`RULE_INCLUDE`), causando `ReferenceError: Cannot access 'USER_PUBLIC_SELECT' before initialization`.
- **Arquivos afetados:** [automations.service.js](file:///d:/helpdesk/backend/src/modules/automations/automations.service.js)
- **Correção realizada:** Removida a importação circular usando seleção local `TECH_SELECT` em `automations.service.js`.
- **Verificação:** Servidor inicializado na porta `3002` com `GET /api/health` respondendo `200 OK` e suíte E2E executada contra o servidor real.

### BUG-06 — Revogação involuntária de sessão ao recarregar página (`StrictMode` / duplo `/auth/refresh`)
- **Gravidade:** Crítica
- **Como reproduzir:** Autenticar no frontend em modo dev (`React.StrictMode`) e navegar diretamente ou recarregar `/kb` (`F5`).
- **Causa raiz:** O ciclo de dupla montagem do `StrictMode` disparava duas requisições simultâneas `POST /api/auth/refresh` com o mesmo token de atualização; a detecção atômica de reuso no backend (`REFRESH_TOKEN_REUSED`) revogava a sessão do usuário e redirecionava para `/login`.
- **Arquivos afetados:** [AuthContext.jsx](file:///d:/helpdesk/frontend/src/contexts/AuthContext.jsx)
- **Correção realizada:** Implementada deduplicação `inFlightBootstrap` em `AuthContext.jsx` para compartilhar a mesma promise de refresh inicial durante montagens concorrentes.
- **Teste de regressão:** [AuthContext.test.jsx](file:///d:/helpdesk/frontend/src/contexts/AuthContext.test.jsx) (renderizando `AuthProvider` dentro de `<StrictMode>`) + navegação direta E2E em `/kb` e `/assets`.

### BUG-07 — Sugestões da Base de Conhecimento não encontravam artigos com títulos compostos
- **Gravidade:** Média
- **Como reproduzir:** Na tela `/tickets/new`, digitar um título com múltiplas palavras como `"VPN não conecta no notebook"`.
- **Causa raiz:** `kbService.list` aplicava `contains: search` apenas sobre a frase inteira, não encontrando artigos como `"Como conectar à VPN e acessar a rede da empresa"`.
- **Arquivos afetados:** [kb.service.js](file:///d:/helpdesk/backend/src/modules/kb/kb.service.js)
- **Correção realizada:** Adicionada tokenização por palavras (`>= 3` caracteres) combinada por `OR` em título e tags na busca da Base de Conhecimento.
- **Verificação:** Validado ao vivo no fluxo E2E em `/tickets/new` exibindo o card `"Artigos que podem ajudar"`.

---

## 3. Resultados por Módulo

| Módulo | Status | Evidência / Observações |
|---|---|---|
| **Autenticação** | Aprovado | Cadastro (rejeita departamento inativo, ignora `role`/`active` injetados), login (`HttpOnly` cookie), logout (revoga refresh), rotação atômica + detecção de reuso, recuperação de senha (`auth.integration.test.js`, `security-rbac-audit.integration.test.js`). |
| **Segurança** | Aprovado | Rate limiting (`429` verificado), sem exposição de `passwordHash`, proteção contra CSV formula injection (`reports.service.js`), sem `dangerouslySetInnerHTML`/`$queryRawUnsafe`, `StrictMode` deduplicado. |
| **RBAC** | Aprovado | Matriz completa validada para `EMPLOYEE`, `TECHNICIAN` e `ADMIN` em usuários, dashboard, auditoria, relatórios, automações, categorias, departamentos, chamados, KB e ativos; proteção do último administrador ativo. |
| **Chamados** | Aprovado | Criação com protocolo sequencial concorrente (`SD-YYYY-NNNNN`), `claim` concorrente atômico (`200` vs `409`), máquina de estados (transições válidas/inválidas), reabertura, cancelamento, retorno automático de `WAITING_USER` para `IN_PROGRESS`, relacionados/duplicados. |
| **Comentários** | Aprovado | Notas internas bloqueadas para `EMPLOYEE` (`403`) e filtradas no `GET /api/tickets/:id` e na UI E2E; comentários bloqueados em `CLOSED`/`CANCELLED`. |
| **Anexos** | Aprovado | Validação de extensão, MIME, magic bytes, limite de 5 arquivos / 5MB, rejeição de 0 bytes, sanitização contra path traversal, controle de acesso no download. |
| **Pesquisa e Filtros** | Aprovado | Busca por protocolo/título, status, prioridade, categoria, técnico, não atribuídos, SLA, ordenação e paginação validados em `tickets.integration.test.js` e `TicketListPage.test.jsx`. |
| **Dashboard** | Aprovado | Cálculos reais a partir do PostgreSQL (totais, médias sem divisão por zero, SLA, CSAT, desempenho técnico) validados em `dashboard-audit.integration.test.js` e `DashboardPage.test.jsx`. |
| **Gestão Administrativa** | Aprovado | Usuários, desativação segura de técnico, categorias/departamentos, SLA, respostas rápidas, CSAT, relatórios CSV/XLSX e automações testados em API e UI. |
| **Auditoria** | Aprovado | `AuditLog` registrando ações de auth, usuários, chamados, SLA, CSAT, KB, ativos, relações e automações; acesso restrito a `ADMIN`. |
| **Frontend & E2E** | Aprovado | 22 verificações Playwright nos 3 perfis + responsividade mobile (`390x844`) sem overflow horizontal, `0` erros JS de página e `0` erros `5xx`. |
| **Performance** | Aprovado | 20 requisições concorrentes (`15x GET /api/tickets` + `5x GET /api/dashboard/summary`) concluídas com `200 OK` em `< 3s` (`428ms` na última execução). |

---

## 4. Pendências e Limitações Conhecidas

1. **ESLint / Verificação de Lint automatizada:** Não existe configuração ou script `lint` nos arquivos `package.json` de `backend/` ou `frontend/`.
   - **Risco:** Baixo (a verificação estática foi compensada por `node --check`, `prisma validate`, `vite build` e inspeção manual).
   - **Impacto:** Padronização de estilo e regras de hooks dependem de revisão manual ou configuração do editor.
   - **Resolução recomendada:** Adicionar `eslint` + `eslint-plugin-react-hooks` com scripts `npm run lint` caso deseje enforcement em CI.
2. **Chrome DevTools remoto:** A conexão direta ao perfil local do Chrome (`DevToolsActivePort`) não estava habilitada no ambiente; a auditoria E2E em navegador real foi executada integralmente via **Playwright Headless Chromium**.
