import { Clock } from 'lucide-react';
import { ACTION_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '../../../utils/labels.js';
import { formatDateTime } from '../ticketUtils.js';

function formatHistoryValue(field, value) {
  if (!value) return value;
  if (field === 'status') return STATUS_LABELS[value] || value;
  if (field === 'priority') return PRIORITY_LABELS[value] || value;
  return value;
}

function getTransitionSummary(item) {
  if (!item.oldValue && !item.newValue) return null;
  const oldLabel = formatHistoryValue(item.field, item.oldValue);
  const newLabel = formatHistoryValue(item.field, item.newValue);
  if (oldLabel && newLabel) {
    return `${oldLabel} → ${newLabel}`;
  }
  if (newLabel) {
    return newLabel;
  }
  return oldLabel;
}

export function TicketTimeline({ history = [] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Clock className="h-4 w-4 text-slate-400" />
        Histórico do Chamado
      </h2>

      {history.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Nenhum evento registrado.</p>
      ) : (
        <ol className="mt-4 space-y-4">
          {history.map((item, idx) => {
            const summary = getTransitionSummary(item);
            const isLast = idx === history.length - 1;

            return (
              <li key={item.id || `${item.action}-${idx}`} className="relative pl-5">
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[5px] top-3 h-full w-px bg-slate-200"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-indigo-600 bg-white"
                />

                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <p className="text-sm font-medium text-slate-900">
                    {ACTION_LABELS[item.action] || item.action}
                  </p>
                  <time className="text-xs text-slate-400">{formatDateTime(item.createdAt)}</time>
                </div>

                {summary && <p className="mt-0.5 text-xs text-slate-600">{summary}</p>}

                {item.actor?.name && (
                  <p className="mt-0.5 text-xs text-slate-500">Por {item.actor.name}</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
