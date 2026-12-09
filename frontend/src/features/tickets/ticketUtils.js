import { PRIORITY_LABELS, STATUS_LABELS } from '../../utils/labels.js';

export const MAX_ATTACHMENT_FILES = 5;
export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.pdf',
  '.txt',
  '.log',
  '.csv',
  '.docx',
  '.xlsx',
];

export const ATTACHMENT_ACCEPT_ATTR = ALLOWED_ATTACHMENT_EXTENSIONS.join(',');

export const STATUS_OPTIONS = Object.entries(STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const PRIORITY_OPTIONS = Object.entries(PRIORITY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const SLA_STATUS_OPTIONS = [
  { value: 'ON_TRACK', label: 'No prazo' },
  { value: 'AT_RISK', label: 'Próx. vencimento' },
  { value: 'BREACHED', label: 'Violado' },
  { value: 'PAUSED', label: 'Pausado' },
  { value: 'MET', label: 'Cumprido' },
];

export function formatSlaRemaining(minutes) {
  if (typeof minutes !== 'number' || Number.isNaN(minutes)) return null;
  const abs = Math.abs(Math.round(minutes));
  const days = Math.floor(abs / 1440);
  const hours = Math.floor((abs % 1440) / 60);
  const mins = abs % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
  const formatted = parts.slice(0, 2).join(' ');

  return minutes < 0 ? `${formatted} em atraso` : `${formatted} rest.`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function formatFileSize(bytes) {
  if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileExtension(filename = '') {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

export function validateAttachmentSelection(files, existingCount = 0) {
  if (!files || files.length === 0) {
    return { valid: false, error: 'Selecione ao menos um arquivo.' };
  }

  if (files.length > MAX_ATTACHMENT_FILES) {
    return {
      valid: false,
      error: `Máximo de ${MAX_ATTACHMENT_FILES} arquivos por envio.`,
    };
  }

  if (existingCount + files.length > 20) {
    return {
      valid: false,
      error: 'Limite máximo de anexos atingido para este chamado.',
    };
  }

  for (const file of files) {
    if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      return {
        valid: false,
        error: `O arquivo "${file.name}" excede o limite de 5 MB.`,
      };
    }

    const ext = getFileExtension(file.name);
    if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(ext)) {
      return {
        valid: false,
        error: `Formato não permitido para "${file.name}". Use PNG, JPG, WEBP, PDF, TXT, LOG, CSV, DOCX ou XLSX.`,
      };
    }
  }

  return { valid: true, error: null };
}
