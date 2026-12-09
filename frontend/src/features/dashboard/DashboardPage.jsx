import { useCallback, useEffect, useMemo, useState } from 'react';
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
    accent: 'bg-slate-100 text-slate-700',
  },
  {
    key: 'open',
    label: 'Abertos',
    icon: FolderOpen,
    accent: 'bg-indigo-50 text-indigo-700',
  },
  {
    key: 'inProgress',
    label: 'Em Atendimento',
    icon: Hourglass,
    accent: 'bg-amber-50 text-amber-700',
  },
  {
    key: 'resolved',
    label: 'Resolvidos',
    icon: CheckCircle2,
    accent: 'bg-emerald-50 text-emerald-700',
  },
  {
    key: 'avgResolutionHours',
    label: 'Tempo Médio de Resolução',
    icon: Clock,
    accent: 'bg-sky-50 text-sky-700',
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
            <p className="font-medium text-slate-900">{row.name}</p>
            {row.email && <p className="text-xs text-slate-500">{row.email}</p>}
          </div>
        ),
      },
      {
        key: 'assignedCount',
        header: 'Chamados Atribuídos',
        cellClassName: 'whitespace-nowrap font-medium text-slate-900',
        render: (row) => row.assignedCount ?? 0,
      },
      {
        key: 'resolvedCount',
        header: 'Chamados Resolvidos',
        cellClassName: 'whitespace-nowrap font-medium text-emerald-700',
        render: (row) => row.resolvedCount ?? 0,
      },
      {
        key: 'avgResolutionHours',
        header: 'Tempo Médio de Resolução',
        cellClassName: 'whitespace-nowrap text-slate-700',
        render: (row) => formatHours(row.avgResolutionHours),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Dashboard Administrativo</h1>
          <p className="mt-1 text-sm text-slate-500">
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {KPI_CONFIG.map((item) => (
            <div
              key={item.key}
              className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white p-4"
            />
          ))}
        </div>
      ) : null}

      {summary && (
        <>
          {/* KPI Cards */}
          <section
            aria-label="Indicadores principais"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            {KPI_CONFIG.map((kpi) => {
              const Icon = kpi.icon;
              const rawValue = summary[kpi.key] ?? 0;
              const displayValue = kpi.format ? kpi.format(rawValue) : rawValue;

              return (
                <div
                  key={kpi.key}
                  className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${kpi.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                    {displayValue}
                  </p>
                </div>
              );
            })}
          </section>

          {/* Charts */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Distribuição por Prioridade
                </h2>
                <p className="text-xs text-slate-500">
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
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#475569', fontSize: 12 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#475569', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value) => [value, 'Chamados']}
                        contentStyle={{
                          borderRadius: '0.5rem',
                          borderColor: '#e2e8f0',
                          fontSize: '0.875rem',
                        }}
                      />
                      <Bar dataKey="count" name="Chamados" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Distribuição por Categoria
                </h2>
                <p className="text-xs text-slate-500">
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
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="categoryName"
                        tick={{ fill: '#475569', fontSize: 12 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#475569', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value) => [value, 'Chamados']}
                        contentStyle={{
                          borderRadius: '0.5rem',
                          borderColor: '#e2e8f0',
                          fontSize: '0.875rem',
                        }}
                      />
                      <Bar dataKey="count" name="Chamados" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          {/* Technician Performance Table */}
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Desempenho dos Técnicos</h2>
              <p className="text-xs text-slate-500">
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
