import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Clock,
  FolderOpen,
  Hourglass,
  RefreshCw,
  Star,
  Ticket,
  Users,
} from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Table } from '../../components/ui/Table.jsx';
import { PRIORITY_LABELS } from '../../utils/labels.js';

function formatHours(value) {
  const numeric = Number(value ?? 0);
  if (Number.isNaN(numeric)) return '0 h';
  return `${numeric.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} h`;
}

const KPI_CONFIG = [
  {
    key: 'total',
    label: 'Total de Chamados',
    icon: Ticket,
    iconColor: 'text-[#5A626A]',
  },
  {
    key: 'open',
    label: 'Abertos',
    icon: FolderOpen,
    iconColor: 'text-[#0F5C4D]',
  },
  {
    key: 'inProgress',
    label: 'Em Atendimento',
    icon: Hourglass,
    iconColor: 'text-[#B54708]',
  },
  {
    key: 'resolved',
    label: 'Resolvidos',
    icon: CheckCircle2,
    iconColor: 'text-[#067647]',
  },
  {
    key: 'avgResolutionHours',
    label: 'Tempo Médio de Resolução',
    icon: Clock,
    iconColor: 'text-[#344054]',
    format: formatHours,
  },
];

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiClient.get('/dashboard/summary');
      setSummary(data);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar os indicadores do dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const priorityData = useMemo(() => {
    if (!summary?.byPriority) return [];
    return summary.byPriority.map((item) => ({
      ...item,
      label: PRIORITY_LABELS[item.priority] || item.priority,
    }));
  }, [summary]);

  const categoryData = useMemo(() => {
    if (!summary?.byCategory) return [];
    return summary.byCategory;
  }, [summary]);

  const techColumns = useMemo(
    () => [
      {
        key: 'name',
        header: 'Técnico',
        render: (row) => (
          <div>
            <p className="font-medium text-[#14171A]">{row.name}</p>
            {row.email && <p className="text-xs text-[#5A626A]">{row.email}</p>}
          </div>
        ),
      },
      {
        key: 'assignedCount',
        header: 'Chamados Atribuídos',
        cellClassName: 'whitespace-nowrap font-medium text-[#14171A] tabular-nums',
        render: (row) => row.assignedCount ?? 0,
      },
      {
        key: 'resolvedCount',
        header: 'Chamados Resolvidos',
        cellClassName: 'whitespace-nowrap font-semibold text-[#067647] tabular-nums',
        render: (row) => row.resolvedCount ?? 0,
      },
      {
        key: 'avgResolutionHours',
        header: 'Tempo Médio de Resolução',
        cellClassName: 'whitespace-nowrap text-[#5A626A] tabular-nums',
        render: (row) => formatHours(row.avgResolutionHours),
      },
      {
        key: 'avgRating',
        header: 'Satisfação (CSAT)',
        cellClassName: 'whitespace-nowrap text-[#14171A] tabular-nums',
        render: (row) =>
          row.ratingCount > 0 ? (
            <span>
              <span className="font-semibold">{row.avgRating}</span> ★{' '}
              <span className="text-xs text-[#7C848D]">({row.ratingCount})</span>
            </span>
          ) : (
            <span className="text-[#7C848D]">—</span>
          ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14171A]">
            Dashboard Administrativo
          </h1>
          <p className="mt-1 text-sm text-[#5A626A]">
            Indicadores operacionais, distribuição de chamados e desempenho dos técnicos.
          </p>
        </div>

        <Button variant="secondary" onClick={fetchSummary} loading={loading}>
          <RefreshCw className="h-4 w-4" />
          Atualizar
        </Button>
      </div>

      {error && (
        <Alert variant="error" title="Erro ao carregar dashboard">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={fetchSummary}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      )}

      {loading && !summary ? (
        <div className="h-28 animate-pulse rounded-lg border border-[#E4E5E1] bg-white" />
      ) : null}

      {summary && (
        <>
          {/* Unified KPI Strip */}
          <section
            aria-label="Indicadores principais"
            className="overflow-hidden rounded-lg border border-[#E4E5E1] bg-white shadow-xs"
          >
            <div className="grid grid-cols-2 divide-y divide-[#E4E5E1] sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
              {KPI_CONFIG.map((kpi) => {
                const Icon = kpi.icon;
                const rawValue = summary[kpi.key] ?? 0;
                const displayValue = kpi.format ? kpi.format(rawValue) : rawValue;

                return (
                  <div key={kpi.key} className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#5A626A]">{kpi.label}</span>
                      <Icon className={`h-4 w-4 shrink-0 ${kpi.iconColor}`} />
                    </div>
                    <p className="mt-3 text-3xl font-semibold tracking-tight text-[#14171A] tabular-nums">
                      {displayValue}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {summary.slaMetrics && (
            <section
              aria-label="Indicadores de SLA"
              className="overflow-hidden rounded-lg border border-[#E4E5E1] bg-white shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-[#E4E5E1] bg-[#F6F7F5]/60 px-5 py-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5A626A]">
                  Cumprimento de SLA
                </h2>
                <span className="text-xs font-semibold text-[#0B463B] tabular-nums">
                  Conformidade: {summary.slaMetrics.complianceRate ?? 100}%
                </span>
              </div>
              <div className="grid grid-cols-2 divide-y divide-[#E4E5E1] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
                <div className="px-5 py-3.5">
                  <span className="text-xs text-[#5A626A]">1ª Resposta Média</span>
                  <p className="mt-1 text-lg font-semibold text-[#14171A] tabular-nums">
                    {formatHours(summary.slaMetrics.avgFirstResponseHours)}
                  </p>
                </div>
                <div className="px-5 py-3.5">
                  <span className="text-xs text-[#5A626A]">No Prazo</span>
                  <p className="mt-1 text-lg font-semibold text-[#067647] tabular-nums">
                    {(summary.slaMetrics.onTrack ?? 0) + (summary.slaMetrics.met ?? 0)}
                  </p>
                </div>
                <div className="px-5 py-3.5">
                  <span className="text-xs text-[#5A626A]">Próx. Vencimento</span>
                  <p className="mt-1 text-lg font-semibold text-[#B54708] tabular-nums">
                    {summary.slaMetrics.atRisk ?? 0}
                  </p>
                </div>
                <div className="px-5 py-3.5">
                  <span className="text-xs text-[#5A626A]">Pausados</span>
                  <p className="mt-1 text-lg font-semibold text-[#475467] tabular-nums">
                    {summary.slaMetrics.paused ?? 0}
                  </p>
                </div>
                <div className="px-5 py-3.5">
                  <span className="text-xs text-[#5A626A]">SLA Violado</span>
                  <p className="mt-1 text-lg font-semibold text-[#B42318] tabular-nums">
                    {summary.slaMetrics.breached ?? 0}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Charts */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-[#14171A]">
                  Distribuição por Prioridade
                </h2>
                <p className="text-xs text-[#5A626A]">
                  Quantidade de chamados agrupados por nível de prioridade.
                </p>
              </div>
              {priorityData.length === 0 ? (
                <EmptyState title="Sem dados de prioridade" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height={256}>
                    <BarChart
                      data={priorityData}
                      margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4E5E1" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#5A626A', fontSize: 12 }}
                        axisLine={{ stroke: '#D5D7D2' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#5A626A', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value) => [value, 'Chamados']}
                        contentStyle={{
                          borderRadius: '0.375rem',
                          borderColor: '#E4E5E1',
                          fontSize: '0.875rem',
                        }}
                      />
                      <Bar dataKey="count" name="Chamados" fill="#0F5C4D" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-[#14171A]">
                  Distribuição por Categoria
                </h2>
                <p className="text-xs text-[#5A626A]">
                  Volume de chamados registrados em cada categoria.
                </p>
              </div>
              {categoryData.length === 0 ? (
                <EmptyState title="Sem dados de categoria" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height={256}>
                    <BarChart
                      data={categoryData}
                      margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4E5E1" vertical={false} />
                      <XAxis
                        dataKey="categoryName"
                        tick={{ fill: '#5A626A', fontSize: 12 }}
                        axisLine={{ stroke: '#D5D7D2' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#5A626A', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value) => [value, 'Chamados']}
                        contentStyle={{
                          borderRadius: '0.375rem',
                          borderColor: '#E4E5E1',
                          fontSize: '0.875rem',
                        }}
                      />
                      <Bar dataKey="count" name="Chamados" fill="#344054" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          {summary.csatMetrics && (
            <section
              aria-label="Indicadores de CSAT"
              className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E5E1] pb-3">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 text-[#F79009]" />
                  <h2 className="text-sm font-semibold text-[#14171A]">
                    Satisfação dos Usuários (CSAT)
                  </h2>
                </div>
                <Link
                  to="/admin/ratings"
                  className="text-xs font-semibold text-[#0F5C4D] hover:text-[#0B463B]"
                >
                  Ver avaliações detalhadas
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-12">
                <div className="flex items-center gap-6 md:col-span-4">
                  <div>
                    <p className="text-xs text-[#5A626A]">Média Geral</p>
                    <p className="mt-1 text-3xl font-semibold tracking-tight text-[#14171A] tabular-nums">
                      {summary.csatMetrics.averageScore || 0}
                      <span className="text-base font-normal text-[#7C848D]"> / 5</span>
                    </p>
                  </div>
                  <div className="border-l border-[#E4E5E1] pl-6">
                    <p className="text-xs text-[#5A626A]">Avaliações Recebidas</p>
                    <p className="mt-1 text-3xl font-semibold tracking-tight text-[#14171A] tabular-nums">
                      {summary.csatMetrics.totalRatings ?? 0}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 md:col-span-8">
                  {[...(summary.csatMetrics.distribution || [])]
                    .sort((a, b) => b.score - a.score)
                    .map((item) => {
                      const total = summary.csatMetrics.totalRatings || 0;
                      const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
                      return (
                        <div key={item.score} className="flex items-center gap-3 text-xs">
                          <span className="w-10 font-medium text-[#5A626A] tabular-nums">
                            {item.score} ★
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F2F4F7]">
                            <div
                              className="h-full rounded-full bg-[#0F5C4D]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-12 text-right text-[#5A626A] tabular-nums">
                            {item.count}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            </section>
          )}

          {/* Technician Performance Table */}
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-[#14171A]">Desempenho dos Técnicos</h2>
              <p className="text-xs text-[#5A626A]">
                Produtividade e tempo médio de resolução por técnico cadastrado.
              </p>
            </div>
            <Table
              columns={techColumns}
              data={summary.technicianPerformance || []}
              keyField="technicianId"
              loading={loading}
              emptyState={
                <EmptyState
                  icon={Users}
                  title="Nenhum técnico cadastrado"
                  description="Cadastre usuários com perfil Técnico para acompanhar métricas de atendimento."
                />
              }
            />
          </section>
        </>
      )}
    </div>
  );
}
