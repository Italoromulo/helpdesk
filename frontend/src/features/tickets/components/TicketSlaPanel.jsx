import { Clock, PauseCircle, ShieldAlert } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge.jsx';
import { SLA_STATUS_LABELS, SLA_STATUS_VARIANTS } from '../../../utils/labels.js';
import { formatDateTime, formatSlaRemaining } from '../ticketUtils.js';

const BREACH_LABELS = {
  FIRST_RESPONSE_BREACH: 'Violação de 1ª Resposta',
  RESOLUTION_BREACH: 'Violação de Resolução',
  POLICY_RECALCULATED: 'SLA recalculado (mudança de prioridade)',
};

export function TicketSlaPanel({ ticket }) {
  const sla = ticket?.sla;
  if (!sla) return null;

  const firstRemaining = formatSlaRemaining(sla.firstResponseRemainingMinutes);
  const resRemaining = formatSlaRemaining(sla.resolutionRemainingMinutes);
  const breaches = ticket?.slaBreaches || [];

  return (
    <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
          <Clock className="h-4 w-4 text-[#7C848D]" />
          Acordo de Nível (SLA)
        </h2>
        <Badge dot variant={SLA_STATUS_VARIANTS[sla.overallStatus] || 'default'}>
          {SLA_STATUS_LABELS[sla.overallStatus] || sla.overallStatus}
        </Badge>
      </div>

      {sla.isPaused && (
        <div className="flex items-center gap-2 rounded-md border border-[#E4E7EC] bg-[#F2F4F7] px-3 py-2 text-xs text-[#475467]">
          <PauseCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Contagem pausada enquanto aguarda retorno do solicitante.</span>
        </div>
      )}

      <dl className="space-y-3 text-xs">
        <div className="rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <dt className="font-semibold text-[#14171A]">1ª Resposta</dt>
            <Badge variant={SLA_STATUS_VARIANTS[sla.firstResponseStatus] || 'default'}>
              {SLA_STATUS_LABELS[sla.firstResponseStatus] || sla.firstResponseStatus}
            </Badge>
          </div>
          <dd className="mt-1.5 space-y-0.5 text-[#5A626A] tabular-nums">
            <p>Prazo: {formatDateTime(sla.firstResponseDueAt)}</p>
            {sla.firstResponseAt ? (
              <p className="text-[#067647]">Respondido em: {formatDateTime(sla.firstResponseAt)}</p>
            ) : (
              firstRemaining && (
                <p
                  className={
                    sla.firstResponseStatus === 'BREACHED'
                      ? 'font-medium text-[#B42318]'
                      : 'text-[#14171A]'
                  }
                >
                  {firstRemaining}
                </p>
              )
            )}
          </dd>
        </div>

        <div className="rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <dt className="font-semibold text-[#14171A]">Resolução</dt>
            <Badge variant={SLA_STATUS_VARIANTS[sla.resolutionStatus] || 'default'}>
              {SLA_STATUS_LABELS[sla.resolutionStatus] || sla.resolutionStatus}
            </Badge>
          </div>
          <dd className="mt-1.5 space-y-0.5 text-[#5A626A] tabular-nums">
            <p>Prazo: {formatDateTime(sla.resolutionDueAt)}</p>
            {ticket.resolvedAt ? (
              <p className="text-[#067647]">Resolvido em: {formatDateTime(ticket.resolvedAt)}</p>
            ) : (
              resRemaining && (
                <p
                  className={
                    sla.resolutionStatus === 'BREACHED'
                      ? 'font-medium text-[#B42318]'
                      : 'text-[#14171A]'
                  }
                >
                  {resRemaining}
                </p>
              )
            )}
          </dd>
        </div>

        {sla.slaPausedMinutes > 0 && (
          <p className="text-[#5A626A] tabular-nums">
            Tempo total pausado: <span className="font-medium text-[#14171A]">{sla.slaPausedMinutes} min</span>
          </p>
        )}
      </dl>

      {breaches.length > 0 && (
        <div className="border-t border-[#E4E5E1] pt-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5A626A]">
            <ShieldAlert className="h-3.5 w-3.5 text-[#B42318]" />
            Eventos de SLA
          </p>
          <ul className="mt-2 space-y-1.5">
            {breaches.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 text-xs text-[#5A626A]">
                <span className="font-medium text-[#14171A]">
                  {BREACH_LABELS[b.type] || b.type}
                </span>
                <time className="text-[11px] text-[#7C848D] tabular-nums">
                  {formatDateTime(b.detectedAt)}
                </time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
