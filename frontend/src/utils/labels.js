export const STATUS_LABELS = {
  OPEN: 'Aberto',
  IN_PROGRESS: 'Em Atendimento',
  WAITING_USER: 'Aguardando Usuário',
  RESOLVED: 'Resolvido',
  CLOSED: 'Fechado',
  CANCELLED: 'Cancelado',
};

export const STATUS_VARIANTS = {
  OPEN: 'info',
  IN_PROGRESS: 'warning',
  WAITING_USER: 'neutral',
  RESOLVED: 'success',
  CLOSED: 'default',
  CANCELLED: 'danger',
};

export const PRIORITY_LABELS = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Alta',
  CRITICAL: 'Crítica',
};

export const PRIORITY_VARIANTS = {
  LOW: 'default',
  MEDIUM: 'info',
  HIGH: 'warning',
  CRITICAL: 'danger',
};

export const ROLE_LABELS = {
  EMPLOYEE: 'Colaborador',
  TECHNICIAN: 'Técnico',
  ADMIN: 'Administrador',
};

export const ROLE_VARIANTS = {
  EMPLOYEE: 'default',
  TECHNICIAN: 'info',
  ADMIN: 'warning',
};

export const ACTION_LABELS = {
  CREATED: 'Chamado criado',
  STATUS_CHANGED: 'Status alterado',
  PRIORITY_CHANGED: 'Prioridade alterada',
  ASSIGNED: 'Técnico atribuído',
  UNASSIGNED: 'Técnico removido',
  COMMENT_ADDED: 'Comentário adicionado',
  INTERNAL_NOTE_ADDED: 'Nota interna adicionada',
  ATTACHMENT_ADDED: 'Anexo adicionado',
  REOPENED: 'Chamado reaberto',
  CANCELLED: 'Chamado cancelado',
};

export const AUDIT_ACTION_LABELS = {
  AUTH_REGISTER: 'Cadastro de usuário',
  AUTH_LOGIN_SUCCESS: 'Login realizado',
  AUTH_LOGIN_FAILED: 'Falha de login',
  AUTH_LOGOUT: 'Logout realizado',
  AUTH_REFRESH_REUSE_DETECTED: 'Reuso de token detectado',
  AUTH_PASSWORD_RESET_REQUESTED: 'Redefinição de senha solicitada',
  AUTH_PASSWORD_RESET_COMPLETED: 'Senha redefinida',
  USER_CREATED: 'Usuário criado',
  USER_UPDATED: 'Usuário atualizado',
  USER_STATUS_CHANGED: 'Status do usuário alterado',
  CATEGORY_CREATED: 'Categoria criada',
  CATEGORY_UPDATED: 'Categoria atualizada',
  DEPARTMENT_CREATED: 'Departamento criado',
  DEPARTMENT_UPDATED: 'Departamento atualizado',
  TICKET_ASSIGNED: 'Chamado atribuído',
  TICKET_REOPENED: 'Chamado reaberto',
  QUICK_REPLY_CREATED: 'Resposta rápida criada',
  QUICK_REPLY_UPDATED: 'Resposta rápida atualizada',
  QUICK_REPLY_STATUS_CHANGED: 'Status da resposta rápida alterado',
  SLA_POLICY_UPDATED: 'Política de SLA atualizada',
  SLA_CALENDAR_UPDATED: 'Calendário de SLA atualizado',
  SLA_HOLIDAY_CREATED: 'Feriado de SLA cadastrado',
  SLA_HOLIDAY_DELETED: 'Feriado de SLA removido',
  TICKET_RATED: 'Chamado avaliado (CSAT)',
  KB_ARTICLE_CREATED: 'Artigo da base criado',
  KB_ARTICLE_UPDATED: 'Artigo da base atualizado',
  KB_ARTICLE_STATUS_CHANGED: 'Status do artigo alterado',
  KB_ARTICLE_LINKED: 'Artigo vinculado ao chamado',
  KB_ARTICLE_UNLINKED: 'Artigo desvinculado do chamado',
  ASSET_CREATED: 'Ativo cadastrado',
  ASSET_UPDATED: 'Ativo atualizado',
  TICKET_RELATION_ADDED: 'Chamado relacionado/duplicado vinculado',
  TICKET_RELATION_REMOVED: 'Vínculo entre chamados removido',
  AUTOMATION_RULE_CREATED: 'Regra de automação criada',
  AUTOMATION_RULE_UPDATED: 'Regra de automação atualizada',
  AUTOMATION_RULE_DELETED: 'Regra de automação removida',
  TICKET_APPROVED: 'Solicitação aprovada',
  TICKET_REJECTED: 'Solicitação rejeitada',
  TICKET_MERGED: 'Chamado mesclado',
  AUTH_2FA_ENABLED: '2FA ativado',
  AUTH_2FA_DISABLED: '2FA desativado',
  SERVICE_STATUS_UPDATED: 'Status de serviço atualizado',
  PROBLEM_CREATED: 'Problema ITIL registrado',
  WEBHOOK_CREATED: 'Webhook configurado',
  CHANGE_CREATED: 'Mudança ITIL agendada',
  ASSET_CUSTODY_ACCEPTED: 'Termo de ativo aceito',
};

export const AUDIT_ENTITY_LABELS = {
  User: 'Usuário',
  TICKET: 'Chamado',
  Category: 'Categoria',
  Department: 'Departamento',
  RefreshToken: 'Sessão / Token',
  QuickReply: 'Resposta rápida',
  SlaPolicy: 'Política de SLA',
  BusinessCalendar: 'Calendário comercial',
  BusinessHoliday: 'Feriado',
  TicketRating: 'Avaliação CSAT',
  KnowledgeArticle: 'Base de Conhecimento',
  TicketKnowledgeArticle: 'Vínculo Artigo-Chamado',
  Asset: 'Ativo de TI',
  AutomationRule: 'Regra de Automação',
};

export const SLA_STATUS_LABELS = {
  ON_TRACK: 'No prazo',
  AT_RISK: 'Próx. vencimento',
  BREACHED: 'Violado',
  PAUSED: 'Pausado',
  MET: 'Cumprido',
  CANCELLED: 'Cancelado',
  'N/A': 'Sem SLA',
};

export const SLA_STATUS_VARIANTS = {
  ON_TRACK: 'success',
  AT_RISK: 'warning',
  BREACHED: 'danger',
  PAUSED: 'neutral',
  MET: 'info',
  CANCELLED: 'default',
  'N/A': 'default',
};

export const ARTICLE_STATUS_LABELS = {
  DRAFT: 'Rascunho',
  PUBLISHED: 'Publicado',
  ARCHIVED: 'Arquivado',
};

export const ARTICLE_STATUS_VARIANTS = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

export const ARTICLE_VISIBILITY_LABELS = {
  PUBLIC: 'Público',
  INTERNAL: 'Interno TI',
};

export const ASSET_TYPE_LABELS = {
  DESKTOP: 'Desktop',
  NOTEBOOK: 'Notebook',
  MONITOR: 'Monitor',
  PRINTER: 'Impressora',
  MOBILE: 'Celular Corporativo',
  PERIPHERAL: 'Periférico',
  NETWORK: 'Rede',
  OTHER: 'Outro',
};

export const ASSET_STATUS_LABELS = {
  IN_USE: 'Em uso',
  IN_STOCK: 'Em estoque',
  MAINTENANCE: 'Em manutenção',
  RETIRED: 'Desativado',
};

export const ASSET_STATUS_VARIANTS = {
  IN_USE: 'success',
  IN_STOCK: 'info',
  MAINTENANCE: 'warning',
  RETIRED: 'default',
};

export const ASSET_MOVEMENT_LABELS = {
  CREATED: 'Cadastro',
  ASSIGNED: 'Atribuição',
  UNASSIGNED: 'Desvinculação',
  DEPARTMENT_CHANGED: 'Troca de departamento',
  STATUS_CHANGED: 'Alteração de status',
  UPDATED: 'Atualização cadastral',
};

export const TICKET_RELATION_LABELS = {
  RELATED: 'Relacionado',
  DUPLICATE_OF: 'Duplicado de',
};

export const AUTOMATION_TRIGGER_LABELS = {
  TICKET_CREATED: 'Ao criar chamado',
  SLA_AT_RISK: 'SLA próximo do vencimento',
  SLA_BREACHED: 'SLA violado',
};

export const AUTOMATION_ACTION_LABELS = {
  ASSIGN_TECHNICIAN: 'Atribuir técnico',
  SET_PRIORITY: 'Definir prioridade',
  NOTIFY_ADMINS: 'Alertar administradores',
  ESCALATE_PRIORITY: 'Escalonar prioridade e alertar',
};

export const APPROVAL_STATUS_LABELS = {
  PENDING: 'Aguardando Aprovação',
  APPROVED: 'Aprovado',
  REJECTED: 'Rejeitado',
};

export const APPROVAL_STATUS_VARIANTS = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
};

export const SERVICE_HEALTH_LABELS = {
  OPERATIONAL: 'Operacional',
  DEGRADED: 'Degradado',
  OUTAGE: 'Indisponível',
  MAINTENANCE: 'Manutenção',
};

export const SERVICE_HEALTH_VARIANTS = {
  OPERATIONAL: 'success',
  DEGRADED: 'warning',
  OUTAGE: 'danger',
  MAINTENANCE: 'info',
};

export const PROBLEM_STATUS_LABELS = {
  OPEN: 'Aberto',
  INVESTIGATING: 'Em investigação',
  RESOLVED: 'Resolvido',
};

export const PROBLEM_STATUS_VARIANTS = {
  OPEN: 'danger',
  INVESTIGATING: 'warning',
  RESOLVED: 'success',
};

export const CHANGE_STATUS_LABELS = {
  DRAFT: 'Rascunho',
  SCHEDULED: 'Agendada',
  IN_PROGRESS: 'Em execução',
  COMPLETED: 'Concluída',
  ROLLED_BACK: 'Revertida',
  CANCELLED: 'Cancelada',
};

export const CHANGE_STATUS_VARIANTS = {
  DRAFT: 'neutral',
  SCHEDULED: 'info',
  IN_PROGRESS: 'warning',
  COMPLETED: 'success',
  ROLLED_BACK: 'danger',
  CANCELLED: 'default',
};
