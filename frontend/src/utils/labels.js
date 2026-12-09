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
