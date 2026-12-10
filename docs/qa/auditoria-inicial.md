# Auditoria Inicial — SupportDesk

**Data:** 2026-12-10  
**Branch:** `feat/supportdesk-mvp`  
**Escopo:** Auditoria técnica, funcional, de segurança (AppSec) e QA ponta a ponta do SupportDesk.

---

## 1. Arquitetura e Stack Encontrada

### Backend (`backend/`)
- **Runtime & Framework:** Node.js (ESM), Express `^4.21.2`.
- **Banco de Dados & ORM:** PostgreSQL (Docker `supportdesk-postgres`) com Prisma `^6.19.0` (`9` migrations aplicadas em `supportdesk_dev` e `supportdesk_test`).
- **Validação & Segurança:** Zod `^3.24.2`, `helmet ^8.1.0`, `cors ^2.8.5`, `express-rate-limit ^7.5.0`, `cookie-parser ^1.4.7`, `bcryptjs ^3.0.2`, `jsonwebtoken ^9.0.2`.
- **Recursos Adicionais:** `multer` (upload de anexos), `exceljs` (exportação XLSX/CSV), `nodemailer` (e-mails, desabilitado com `SMTP_HOST=` vazio no ambiente local), `swagger-ui-express` (`/api/docs` e `/api/docs.json`).
- **Módulos (`backend/src/modules/`):** `auth`, `users`, `departments`, `categories`, `tickets`, `comments`, `attachments`, `dashboard`, `audit`, `quickReplies`, `sla`, `notifications`, `ratings`, `reports`, `kb`, `assets`, `automations`.

### Frontend (`frontend/`)
- **Framework & Build:** React `^18.3.1`, Vite `^6.2.5`, Tailwind CSS `^3.4.17`.
- **Roteamento & Visualização:** `react-router-dom ^7.4.0`, `recharts ^2.15.2`, `lucide-react ^0.487.0`.
- **Áreas (`frontend/src/features/`):** `auth`, `tickets`, `dashboard`, `admin` (usuários, categorias/departamentos/SLA/modelos, avaliações CSAT, relatórios, auditoria, automações), `kb`, `assets`, `notifications`.

---

## 2. Ambiente, Comandos e Isolamento de Testes

- **Banco de Desenvolvimento:** `supportdesk_dev` (`localhost:5432`).
- **Banco de Testes Automatizados:** `supportdesk_test` (`TEST_DATABASE_URL` carregada em `backend/tests/setup.js`), garantindo isolamento total sem tocar dados de produção ou desenvolvimento.
- **Envio de E-mails:** `SMTP_HOST` vazio no `.env`; nenhum e-mail real é disparado durante os testes.
- **Comandos disponíveis:**
  - Backend dev: `npm --prefix backend run dev` (porta `3002`)
  - Backend testes: `npm --prefix backend test` (Vitest + Supertest)
  - Frontend dev: `npm --prefix frontend run dev` (porta `5173`)
  - Frontend build: `npm --prefix frontend run build`
  - Frontend testes: `npm --prefix frontend test` (Vitest + Testing Library + jsdom)
- **Observação inicial:** Não há script `lint` ou `typecheck` configurado no `package.json` de backend ou frontend; a verificação estática será feita via build do Vite, checagem sintática Node (`node --check`) e inspeção estática direcionada.

---

## 3. Cobertura Atual de Testes (Baseline)

- **Backend:** `19` arquivos de teste (`93` testes passando via Vitest + Supertest).
- **Frontend:** `15` arquivos de teste (`36` testes passando via Vitest + Testing Library).
- **E2E (Browser real):** Ainda não há suíte E2E dedicada executada contra os servidores vivos.

---

## 4. Perfis de Usuário e Fluxos Principais

1. **EMPLOYEE (Funcionário):** Cadastro/login, abertura de chamados (com anexo opcional, ativo vinculado e sugestão de KB), consulta/filtro apenas dos próprios chamados, comentários públicos, download de anexos próprios, cancelamento, confirmação de fechamento (`CLOSED`), reabertura (`RESOLVED` -> `IN_PROGRESS`), avaliação CSAT, leitura de KB pública e visualização dos próprios ativos.
2. **TECHNICIAN (Técnico de TI):** Visualização de fila aberta e chamados atribuídos, assumir chamados (`claim`), atualizar status/prioridade, notas internas, respostas rápidas, anexos, vínculo de artigos KB e chamados relacionados/duplicados, gestão de ativos.
3. **ADMIN (Administrador):** Acesso total a chamados, atribuição/reatribuição, gestão de usuários/técnicos (com desativação segura), categorias, departamentos, SLA, modelos, relatórios/exportação CSV/XLSX, avaliações CSAT, dashboard executivo, trilha de auditoria e regras de automação.

---

## 5. Riscos Prioritários a Auditar

1. **Autenticação & Sessão:** Enumeração de contas no cadastro/login/reset, reutilização de token após logout ou troca de senha, race conditions no refresh, flags de cookies (`HttpOnly`, `SameSite`, `Secure`), rate limiting.
2. **RBAC & IDOR:** Acesso de `EMPLOYEE` a chamados/anexos/ativos/artigos internos de terceiros; acesso de `TECHNICIAN` a chamados não atribuídos ou funções exclusivas de `ADMIN`; manipulação de parâmetros `role` no registro/edição; proteção contra desativação do último `ADMIN`.
3. **Ciclo de Vida & Concorrência:** Transições de status inválidas via API direta, race condition em `claim` simultâneo, geração concorrente de protocolo `SD-YYYY-NNNNN`, preservação de timestamps e `AuditLog`.
4. **Anexos:** Magic bytes vs MIME spoofing, path traversal no `originalName`/`storedName`, upload vazio ou >5MB, download não autorizado.
5. **Dashboard & Relatórios:** Divisão por zero, tratamento de chamados cancelados/reabertos/sem resolução, consistência dos filtros e paginação.
6. **Frontend & E2E:** Fluxos reais dos 3 perfis no navegador, atualização de estado após ações, duplo clique, responsividade e erros de console.
