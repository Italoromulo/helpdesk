import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Maximize2, Minimize2, RefreshCw, Tv } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import {
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  STATUS_LABELS,
  STATUS_VARIANTS,
} from '../../utils/labels.js';
import { formatDateTime } from '../tickets/ticketUtils.js';

export default function WallboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nowStr, setNowStr] = useState(() => new Date().toLocaleTimeString('pt-BR'));
  const [isFullscreen, setIsFullscreen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get('/dashboard/wallboard');
      setData(res?.data || null);
      setError('');
    } catch (err) {
      setError(err?.message || 'Não foi possível atualizar o Wallboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const poll = setInterval(load, 30000);
    const clock = setInterval(() => {
      setNowStr(new Date().toLocaleTimeString('pt-BR'));
    }, 1000);
    const onTicketUpdate = () => load();
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));

    window.addEventListener('supportdesk:ticket_updated', onTicketUpdate);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
      window.removeEventListener('supportdesk:ticket_updated', onTicketUpdate);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [load]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // ignore browser fullscreen restriction
    }
  };

  const counters = data?.counters || {
    open: 0,
    inProgress: 0,
    unassigned: 0,
    critical: 0,
    slaBreached: 0,
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 rounded-lg border border-[#E2E4DF] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-[#EBF3F0] text-[#0D5245]">
            <Tv className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#11161A]">
              Wallboard — Monitoramento de Fila em Tempo Real
            </h2>
            <p className="text-xs text-[#57606A]">
              Atualização automática via SSE e a cada 30s • Hora local: <span className="font-mono font-semibold text-[#11161A]">{nowStr}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={load}>
            <RefreshCw className="h-4 w-4" />
            Atualizar
          </Button>
          <Button type="button" size="sm" onClick={toggleFullscreen}>
            {isFullscreen ? (
              <>
                <Minimize2 className="h-4 w-4" />
                Sair da Tela Cheia
              </>
            ) : (
              <>
                <Maximize2 className="h-4 w-4" />
                Modo TV (Tela Cheia)
              </>
            )}
          </Button>
        </div>
      </section>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-lg border border-[#E2E4DF] bg-white p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-[#57606A]">Abertos</span>
          <p className="mt-2 font-mono text-3xl font-bold text-[#11161A]">{counters.open}</p>
        </div>
        <div className="rounded-lg border border-[#E2E4DF] bg-white p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-[#57606A]">Em Atendimento</span>
          <p className="mt-2 font-mono text-3xl font-bold text-[#0D5245]">{counters.inProgress}</p>
        </div>
        <div className="rounded-lg border border-[#E2E4DF] bg-white p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-[#57606A]">Sem Responsável</span>
          <p className="mt-2 font-mono text-3xl font-bold text-[#B54708]">{counters.unassigned}</p>
        </div>
        <div className="rounded-lg border border-[#E2E4DF] bg-white p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-[#57606A]">Críticos Ativos</span>
          <p className="mt-2 font-mono text-3xl font-bold text-[#B42318]">{counters.critical}</p>
        </div>
        <div className="rounded-lg border border-[#E2E4DF] bg-white p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-[#57606A]">SLA Violado</span>
          <p className="mt-2 font-mono text-3xl font-bold text-[#B42318]">{counters.slaBreached}</p>
        </div>
      </div>

      {loading && !data ? (
        <div className="h-48 animate-pulse rounded-lg border border-[#E2E4DF] bg-white" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-lg border border-[#E2E4DF] bg-white p-5 lg:col-span-2">
            <h3 className="mb-3 text-sm font-semibold text-[#11161A]">
              Chamados Ativos Mais Urgentes
            </h3>
            {data?.urgentTickets?.length === 0 ? (
              <p className="text-sm text-[#57606A]">Nenhum chamado ativo na fila no momento.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#E2E4DF] text-xs">
                  <thead className="bg-[#F6F7F5] text-left uppercase tracking-wider text-[#57606A]">
                    <tr>
                      <th className="px-3 py-2">Protocolo</th>
                      <th className="px-3 py-2">Título</th>
                      <th className="px-3 py-2">Prioridade</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Responsável</th>
                      <th className="px-3 py-2">SLA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E4DF]">
                    {(data?.urgentTickets || []).map((t) => (
                      <tr key={t.id} className="hover:bg-[#F6F7F5]/60">
                        <td className="px-3 py-2.5 font-mono font-semibold text-[#0D5245]">
                          <Link to={`/tickets/${t.id}`} className="hover:underline">
                            {t.protocol}
                          </Link>
                        </td>
                        <td className="max-w-xs truncate px-3 py-2.5 font-medium text-[#11161A]">
                          {t.title}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant={PRIORITY_VARIANTS[t.priority] || 'default'}>
                            {PRIORITY_LABELS[t.priority] || t.priority}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant={STATUS_VARIANTS[t.status] || 'default'}>
                            {STATUS_LABELS[t.status] || t.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-[#57606A]">
                          {t.technician?.name || 'Na fila'}
                        </td>
                        <td className="px-3 py-2.5">
                          {t.slaBreached ? (
                            <Badge variant="danger">Violado</Badge>
                          ) : t.resolutionDueAt ? (
                            <span className="text-[#57606A]">{formatDateTime(t.resolutionDueAt)}</span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-[#E2E4DF] bg-white p-5">
            <h3 className="mb-3 text-sm font-semibold text-[#11161A]">
              Equipe Técnica e Plantão
            </h3>
            {data?.technicians?.length === 0 ? (
              <p className="text-sm text-[#57606A]">Nenhum técnico ativo.</p>
            ) : (
              <ul className="divide-y divide-[#E2E4DF] text-xs">
                {(data?.technicians || []).map((tech) => (
                  <li key={tech.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#11161A]">{tech.name}</p>
                      <p className="truncate text-[11px] text-[#57606A]">
                        {tech.onCallShift || 'Escala padrão'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] text-[#57606A]">
                        {tech.activeTickets} ativo(s)
                      </span>
                      <Badge variant={tech.isAvailable ? 'success' : 'warning'}>
                        {tech.isAvailable ? 'Disponível' : 'Ausente'}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
