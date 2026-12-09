import { Clock } from 'lucide-react';
import { ACTION_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '../../../utils/labels.js';
import { formatDateTime } from '../ticketUtils.js';

function formatHistoryValue(field, value) {
  if (!value) return value;
  if (field === 'status') return STATUS_LABELS[value] || value;
  if (field === 'priority') return PRIORITY_LABELS[value] || value;
  if (field === 'technicianId') return null;
  return value;
}

function getTransitionSummary(item) {
  if (item.field === 'technicianId') return null;
  if (!item.oldValue && !item.newValue) return null;
  const oldLabel = formatHistoryValue(item.field, item.oldValue);
  const newLabel = formatHistoryValue(item.field, item.newValue);
  if (oldLabel && newLabel) {
    return `${oldLabel} → ${newLabel}`;
  }
  return newLabel || oldLabel || null;
}

export function TicketTimeline({ history = [] }) {
  return (
    <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
        <Clock className="h-4 w-4 text-[#7C848D]" />
        Histórico do Chamado
      </h2>

      {history.length === 0 ? (
        <p className="mt-3 text-sm text-[#5A626A]">Nenhum evento registrado.</p>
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
                    className="absolute left-[4.5px] top-3 h-full w-px bg-[#E4E5E1]"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[#0F5C4D] bg-white"
                />

                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <p className="text-sm font-medium text-[#14171A]">
                    {ACTION_LABELS[item.action] || item.action}
                  </p>
                  <time className="text-xs text-[#7C848D] tabular-nums">
                    {formatDateTime(item.createdAt)}
                  </time>
                </div>

                {summary && <p className="mt-0.5 text-xs font-medium text-[#0B463B]">{summary}</p>}

                {item.actor?.name && (
                  <p className="mt-0.5 text-xs text-[#5A626A]">Por {item.actor.name}</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
