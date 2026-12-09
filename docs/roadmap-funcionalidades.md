# SupportDesk — Auditoria Técnica e Roadmap de Funcionalidades

**Data da auditoria:** 2026-12-09  
**Base auditada:** Branch `feat/supportdesk-mvp` (`be52841`)  
**Objetivo:** Mapear o estado atual do MVP, identificar lacunas frente às evoluções propostas e definir um plano técnico em fases sem retrabalho nem duplicação.

---

## 1. Funcionalidades Já Existentes (Inventário Auditado)

### 1.1 Banco de Dados (`backend/prisma/schema.prisma`)
- **Modelos ativos (10):** `Department`, `User`, `RefreshToken`, `PasswordResetToken`, `Category`, `Ticket`, `TicketComment`, `TicketAttachment`, `TicketHistory`, `AuditLog`.
- **Enums (4):** `Role` (`EMPLOYEE`, `TECHNICIAN`, `ADMIN`), `Priority` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), `TicketStatus` (`OPEN`, `IN_PROGRESS`, `WAITING_USER`, `RESOLVED`, `CLOSED`, `CANCELLED`), `TicketAction`.
- **Sequence:** `ticket_protocol_seq` gerando protocolos atômicos `SD-YYYY-NNNNN` (`backend/src/modules/tickets/protocol.js`).
- **Timestamps de ciclo de vida já existentes em `Ticket`:** `createdAt`, `updatedAt`, `resolvedAt`, `closedAt`. *(Não existe `firstResponseAt` nem campos de SLA.)*

### 1.2 Backend (`backend/src/`)
- **Autenticação & Sessão (`modules/auth/`):** Cadastro público (`EMPLOYEE`), login, JWT Access Token (15m), Refresh Token em cookie `HttpOnly` com rotação atômica e detecção de reuso (`AUTH_REFRESH_REUSE_DETECTED`), logout, `forgot-password` / `reset-password` com token SHA-256 expirável (1h), `GET /api/auth/me`.
- **Serviços transversais (`services/`):**
  - `email.service.js`: `nodemailer` com SMTP configurável e fallback `dev-log` (atualmente usado apenas para `sendPasswordReset`).
  - `storage.service.js`: `LocalStorageService` abstrato para anexos com proteção contra path traversal.
  - `audit.service.js`: gravação de eventos em `AuditLog` com suporte a transações Prisma.
- **Gestão Administrativa (`modules/users/`, `departments/`, `categories/`, `audit/`):** CRUD de usuários, ativação/desativação (revogando tokens e devolvendo chamados ativos de técnicos para `OPEN`), listagem de técnicos ativos, CRUD de departamentos e categorias, consulta paginada/filtrável de `AuditLog`.
- **Chamados, Comunicação e Anexos (`modules/tickets/`, `comments/`, `attachments/`):**
  - Máquina de estados (`ticketStateMachine.js`) e RBAC estrito no servidor (`canAccessTicket`, `validateTransition`, `canInteractWithTicket`).
  - Claim atômico (`POST /api/tickets/:id/claim`), atribuição/desatribuição (`PATCH /api/tickets/:id/assign`), alteração de prioridade e status.
  - Comentários públicos e **notas internas** (`isInternal: true` ocultas para solicitantes), retomada automática `WAITING_USER -> IN_PROGRESS` em resposta pública do solicitante.
  - Anexos com validação de quantidade (5), tamanho (5 MB), extensão, MIME e *magic bytes*, além de download autenticado.
- **Dashboard (`modules/dashboard/`):** `GET /api/dashboard/summary` com `total`, `open`, `inProgress`, `resolved`, `avgResolutionHours`, `byPriority`, `byCategory` e `technicianPerformance`.
- **Documentação e Testes:** OpenAPI 3.0 + Swagger UI (`/api/docs`, `/api/docs.json`) e **65 testes automatizados** (9 arquivos em `backend/tests/`) contra PostgreSQL real (`supportdesk_test`).

### 1.3 Frontend (`frontend/src/`)
- **Design System (*Precision Ops*):** Paleta `#F6F7F5` / `#FFFFFF` / `#14171A` / `#0F5C4D` (*Signal Pine*), tipografia `Plus Jakarta Sans` + `JetBrains Mono`, componentes reutilizáveis em `components/ui/` e shell em `AppLayout.jsx`.
- **Páginas existentes:** Login, Cadastro, Esqueci minha senha, Redefinir senha (`features/auth/`); Listagem com busca/filtros/paginação, Abertura de chamado e Detalhe com timeline/anexos/comentários (`features/tickets/`); Dashboard executivo com KPI Strip e gráficos Recharts (`features/dashboard/`); Gestão de Usuários, Categorias/Departamentos e Auditoria (`features/admin/`).
- **Testes Frontend:** **25 testes** (7 arquivos Vitest + React Testing Library).

---

## 2. Funcionalidades Ausentes ou Incompletas

### Fase 1 — Funcionalidades Prioritárias

| Módulo | Status Atual | O que falta implementar |
|---|---|---|
| **A. Gerenciamento de SLA** | **Ausente** | Políticas por prioridade (`SlaPolicy`), calendário de horário comercial e feriados (`BusinessCalendar` / `Holiday`), cálculo de prazos em tempo útil no backend, campo `firstResponseAt` no `Ticket`, controle de pausa (`slaPausedAt`, `slaPausedSeconds`) em `WAITING_USER`, detecção de risco/violação (`SlaBreachLog`), indicadores no Dashboard e badges/contagem regressiva na UI. |
| **B. Central de Notificações** | **Parcial (apenas `EmailService` base)** | `email.service.js` já existe para reset de senha. Falta persistência (`Notification`, `NotificationPreference`), dispatcher idempotente nos eventos de chamados/SLA (sem vazar notas internas), endpoints (`/api/notifications`), envio de e-mail integrado conforme preferência, sino com contador de não lidas na topbar, painel/página de histórico e redirecionamento para o chamado. |
| **C. Avaliação de Satisfação (CSAT)** | **Ausente** | Tabela `TicketRating` vinculada ao ciclo de encerramento (`RESOLVED`/`CLOSED` — impedindo duplicidade por ciclo e preservando histórico em reaberturas), endpoints de envio (solicitante) e consulta/filtros (admin), modal/widget de avaliação no detalhe do chamado e métricas de CSAT no Dashboard. |
| **D. Respostas Rápidas (Modelos)** | **Ausente** | Tabela `QuickReply` (título, conteúdo, `categoryId` opcional, `isInternal`, `active`), CRUD para `ADMIN`, endpoint de busca/listagem para `TECHNICIAN`/`ADMIN`, e seletor com busca no compositor de comentários de `TicketDetailPage` respeitando `isInternal`. |
| **E. Relatórios Avançados e Exportação** | **Parcial (`dashboard/summary`)** | `GET /api/dashboard/summary` não aceita filtros (período, departamento, categoria, técnico, prioridade, status, SLA), não calcula tempo médio de primeira resposta, não agrupa por departamento ou série temporal e não exporta CSV/XLSX. Faltam endpoints analíticos dedicados, exportação CSV/XLSX e nova tela de Relatórios no frontend. |

### Fases 2 e 3 — Segunda Fase e Automação

| Módulo | Status Atual | O que falta implementar |
|---|---|---|
| **F. Base de Conhecimento (KB)** | **Ausente** | Modelos `KnowledgeArticle` + tags + vínculo com `Ticket`, controle de visibilidade (`PUBLIC` vs `INTERNAL`) e status (`DRAFT`, `PUBLISHED`, `ARCHIVED`), busca full-text/título/conteúdo, CRUD editorial e sugestão/pesquisa durante a abertura e atendimento de chamados. |
| **G. Inventário de Ativos de TI** | **Ausente** | Modelos `Asset` (patrimônio, série, fabricante, modelo, garantia, estado, departamento, responsável), `AssetMovement` (histórico de movimentações) e vínculo `Ticket.assetId` (ou N:N), CRUD administrativo e visualização do ativo no detalhe do chamado. |
| **H. Chamados Relacionados e Duplicados** | **Ausente** | Modelo `TicketRelation` (`RELATED`, `DUPLICATE_OF`, `PARENT_CHILD`), endpoints para vincular/marcar duplicado preservando histórico individual, e seção de vínculos em `TicketDetailPage`. |
| **I. Automações de Chamados** | **Parcial (regras fixas pontuais)** | Existem 2 comportamentos fixos (`users.service.js` desatribui chamados ao desativar técnico; `comments.service.js` retoma `WAITING_USER -> IN_PROGRESS`). Falta motor configurável (`AutomationRule` + `AutomationExecutionLog`) com triggers explícitos, proteção contra duplicidade/ciclos e auditoria. |

---

## 3. Oportunidades de Melhoria (Identificadas na Auditoria)

1. **Padronização de `entityType` no `AuditLog`:** Hoje coexistem `'User'`, `'Category'`, `'Department'`, `'RefreshToken'` (PascalCase) e `'TICKET'` (UPPERCASE). Padronizar novos módulos e manter compatibilidade nos filtros evita inconsistências em relatórios e auditoria.
2. **Code-splitting no Frontend:** O build atual gera um chunk principal de `693.36 kB` por causa do `recharts`. Adotar `React.lazy` nas rotas administrativas (`/admin/*`) reduzirá o bundle inicial para colaboradores e técnicos.
3. **Respostas JSON para rotas desconhecidas da API:** Adicionar handler `404` JSON em `app.js` antes do `errorHandler` para evitar HTML padrão do Express em endpoints inexistentes.
4. **Tradução consistente de erros na UI de chamados:** Replicar o padrão de `authUtils.js` para mapear códigos de erro de chamados/anexos/SLA para mensagens claras em PT-BR.

---

## 4. Prioridade, Complexidade e Dependências Técnicas

| Funcionalidade | Prioridade | Complexidade | Dependências Técnicas |
|---|---|---|---|
| **Respostas Rápidas (Modelos)** | **P1 (Alta)** | Baixa / Média | `Category`, `TicketComment`, `TicketDetailPage` |
| **Gerenciamento de SLA** | **P0 (Crítica)** | Alta | `Ticket` (`firstResponseAt`), `TicketHistory`, `Dashboard`, motor de cálculo de horário comercial |
| **Central de Notificações** | **P0 (Crítica)** | Média / Alta | `EmailService`, eventos de `Ticket`/`Comment`/`SLA`, `AppLayout` (topbar) |
| **Avaliação de Satisfação (CSAT)** | **P1 (Alta)** | Média | `Ticket` (estados `RESOLVED`/`CLOSED` e reabertura), `Dashboard` |
| **Relatórios Avançados + Exportação** | **P1 (Alta)** | Média / Alta | `Ticket` (`firstResponseAt`), `SLA`, `CSAT`, `Department`, lib de exportação CSV/XLSX (ex.: `exceljs` ou gerador CSV RFC 4180 + `xlsx`) |
| **Base de Conhecimento (KB)** | **P2 (Média)** | Média | `Category`, `Ticket`, `NewTicketPage`, `TicketDetailPage` |
| **Inventário de Ativos de TI** | **P2 (Média)** | Média / Alta | `Department`, `User`, `Ticket`, `NewTicketPage`, `TicketDetailPage` |
| **Chamados Relacionados e Duplicados** | **P2 (Média)** | Baixa / Média | `Ticket`, `TicketHistory` |
| **Automações de Chamados** | **P3 (Média/Futura)** | Alta | `Category`, `SLA`, `Central de Notificações`, `AuditLog` |

---

## 5. Sugestão de Ordem de Implementação (Plano em Fases)

### Fase 1 — Aprimoramento Operacional (Marco 1 e Marco 2)
1. **1.1 Respostas Rápidas e Modelos de Atendimento** *(baixo risco, entrega imediata para técnicos)*
2. **1.2 Gerenciamento de SLA** *(estabelece `firstResponseAt`, calendário útil, pausas e status de SLA no backend)*
3. **1.3 Central de Notificações** *(conecta todos os eventos de chamados + alertas de SLA + `EmailService`)*
4. **1.4 Avaliação de Satisfação (CSAT)** *(fecha o ciclo de atendimento e alimenta métricas de qualidade)*
5. **1.5 Relatórios Avançados e Exportação (CSV/XLSX)** *(consolida chamados, primeira resposta, SLA e CSAT com filtros completos)*

### Fase 2 — Conhecimento e Gestão de TI
6. **2.1 Base de Conhecimento (KB)** *(reduz volume de abertura com autoatendimento e vinculação técnica)*
7. **2.2 Inventário de Ativos de TI** *(contexto de hardware/equipamentos associado aos chamados)*
8. **2.3 Chamados Relacionados e Duplicados** *(gestão de incidentes em massa)*

### Fase 3 — Automação
9. **3.1 Motor de Automações Configuráveis** *(regras determinísticas de atribuição, prioridade e escalonamento com trava anti-loop e log de execução)*
