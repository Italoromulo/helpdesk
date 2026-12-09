import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, RefreshCw, BarChart3 } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Table } from '../../components/ui/Table.jsx';
import {
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  SLA_STATUS_LABELS,
  SLA_STATUS_VARIANTS,
  STATUS_LABELS,
  STATUS_VARIANTS,
} from '../../utils/labels.js';
import {
  formatDateTime,
  PRIORITY_OPTIONS,
  SLA_STATUS_OPTIONS,
  STATUS_OPTIONS,
} from '../tickets/ticketUtils.js';

function formatHours(value) {
  const num = Number(value ?? 0);
  return `${num.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} h`;
}

export default function ReportsPage() {
  const [report, setReport] = useState(null);
  const [technicians, setTechnicians] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [technicianId, setTechnicianId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');
  const [slaStatus, setSlaStatus] = useState('');

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadFilterOptions() {
      try {
        const [techRes, deptRes, catRes] = await Promise.all([
          apiClient.get('/users/technicians'),
          apiClient.get('/departments?includeInactive=true'),
          apiClient.get('/categories?includeInactive=true'),
        ]);
        if (active) {
          setTechnicians(techRes?.data || []);
          setDepartments(deptRes?.data || []);
          setCategories(catRes?.data || []);
        }
      } catch {
        // Non-blocking
      }
    }
    loadFilterOptions();
    return () => {
      active = false;
    };
  }, []);

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (technicianId) params.set('technicianId', technicianId);
    if (departmentId) params.set('departmentId', departmentId);
    if (categoryId) params.set('categoryId', categoryId);
    if (priority) params.set('priority', priority);
    if (status) params.set('status', status);
    if (slaStatus) params.set('slaStatus', slaStatus);
    return params;
  }, [startDate, endDate, technicianId, departmentId, categoryId, priority, status, slaStatus]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = buildQueryParams().toString();
      const res = await apiClient.get(`/reports${qs ? `?${qs}` : ''}`);
      setReport(res?.data || null);
    } catch (err) {
      setError(err?.message || 'Não foi possível gerar o relatório.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  async function handleExport(format) {
    setExporting(format);
    setError('');
    try {
      const params = buildQueryParams();
      params.set('format', format);
      const stamp = new Date().toISOString().slice(0, 10);
      await apiClient.downloadFile(
        `/reports/export?${params.toString()}`,
        `supportdesk-relatorio-${stamp}.${format}`
      );
    } catch (err) {
      setError(err?.message || `Não foi possível exportar em ${format.toUpperCase()}.`);
    } finally {
      setExporting('');
    }
  }

  const hasFilters = Boolean(
    startDate || endDate || technicianId || departmentId || categoryId || priority || status || slaStatus
  );

  function handleResetFilters() {
    setStartDate('');
    setEndDate('');
    setTechnicianId('');
    setDepartmentId('');
    setCategoryId('');
    setPriority('');
    setStatus('');
    setSlaStatus('');
  }

  const ticketColumns = useMemo(
    () => [
      {
        key: 'protocol',
        header: 'Protocolo',
        render: (row) => (
          <Link
            to={`/tickets/${row.id}`}
            className="font-mono text-xs font-semibold text-[#0F5C4D] hover:underline"
          >
            {row.protocol}
          </Link>
        ),
      },
      {
        key: 'title',
        header: 'Título',
        cellClassName: 'max-w-xs truncate font-medium text-[#14171A]',
        render: (row) => row.title,
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => (
          <Badge dot variant={STATUS_VARIANTS[row.status] || 'default'}>
            {STATUS_LABELS[row.status] || row.status}
          </Badge>
        ),
      },
      {
        key: 'priority',
        header: 'Prioridade',
        render: (row) => (
          <Badge dot variant={PRIORITY_VARIANTS[row.priority] || 'default'}>
            {PRIORITY_LABELS[row.priority] || row.priority}
          </Badge>
        ),
      },
      {
        key: 'slaStatus',
        header: 'SLA',
        render: (row) => (
          <Badge dot variant={SLA_STATUS_VARIANTS[row.slaStatus] || 'default'}>
            {SLA_STATUS_LABELS[row.slaStatus] || row.slaStatus}
          </Badge>
        ),
      },
      {
        key: 'departmentName',
        header: 'Departamento',
        cellClassName: 'text-xs text-[#5A626A]',
      },
      {
        key: 'technicianName',
        header: 'Técnico',
        cellClassName: 'text-xs text-[#5A626A]',
      },
      {
        key: 'createdAt',
        header: 'Aberto em',
        cellClassName: 'whitespace-nowrap text-xs text-[#5A626A] tabular-nums',
        render: (row) => formatDateTime(row.createdAt),
      },
    ],
    []
  );

  const summary = report?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14171A]">
            Relatórios e Exportação
          </h1>
          <p className="mt-1 text-sm text-[#5A626A]">
            Analise indicadores operacionais por período, equipe, departamento e SLA, com exportação em CSV e XLSX.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleExport('csv')}
            loading={exporting === 'csv'}
            disabled={loading}
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </Button>
          <Button
            size="sm"
            onClick={() => handleExport('xlsx')}
            loading={exporting === 'xlsx'}
            disabled={loading}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Exportar XLSX
          </Button>
          <Button variant="ghost" size="sm" onClick={fetchReport} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Filters */}
      <div className="rounded-lg border border-[#E4E5E1] bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Data inicial"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="Data final"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
          <Select
            label="Técnico"
            placeholder="Todos os técnicos"
            value={technicianId}
            onChange={(e) => setTechnicianId(e.target.value)}
            options={technicians.map((t) => ({ value: t.id, label: t.name }))}
          />
          <Select
            label="Departamento"
            placeholder="Todos os departamentos"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
          />
          <Select
            label="Categoria"
            placeholder="Todas as categorias"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
          <Select
            label="Prioridade"
            placeholder="Todas as prioridades"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={PRIORITY_OPTIONS}
          />
          <Select
            label="Status"
            placeholder="Todos os status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={STATUS_OPTIONS}
          />
          <Select
            label="Cumprimento de SLA"
            placeholder="Todos os SLAs"
            value={slaStatus}
            onChange={(e) => setSlaStatus(e.target.value)}
            options={SLA_STATUS_OPTIONS}
          />
        </div>

        {hasFilters && (
          <div className="flex justify-end border-t border-[#E4E5E1] pt-2">
            <Button variant="ghost" size="sm" onClick={handleResetFilters}>
              Limpar filtros
            </Button>
          </div>
        )}
      </div>

      {loading && !summary ? (
        <div className="h-32 animate-pulse rounded-lg border border-[#E4E5E1] bg-white" />
      ) : null}

      {summary && (
        <>
          <section
            aria-label="Resumo do relatório"
            className="overflow-hidden rounded-lg border border-[#E4E5E1] bg-white shadow-xs"
          >
            <div className="grid grid-cols-2 divide-y divide-[#E4E5E1] sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
              <div className="p-4">
                <span className="text-xs text-[#5A626A]">Total Filtrado</span>
                <p className="mt-1.5 text-2xl font-semibold text-[#14171A] tabular-nums">
                  {summary.totalTickets}
                </p>
              </div>
              <div className="p-4">
                <span className="text-xs text-[#5A626A]">Resolvidos</span>
                <p className="mt-1.5 text-2xl font-semibold text-[#067647] tabular-nums">
                  {summary.resolvedTickets}
                </p>
              </div>
              <div className="p-4">
                <span className="text-xs text-[#5A626A]">1ª Resposta Média</span>
                <p className="mt-1.5 text-2xl font-semibold text-[#14171A] tabular-nums">
                  {formatHours(summary.avgFirstResponseHours)}
                </p>
              </div>
              <div className="p-4">
                <span className="text-xs text-[#5A626A]">Resolução Média</span>
                <p className="mt-1.5 text-2xl font-semibold text-[#14171A] tabular-nums">
                  {formatHours(summary.avgResolutionHours)}
                </p>
              </div>
              <div className="p-4">
                <span className="text-xs text-[#5A626A]">Conformidade SLA</span>
                <p className="mt-1.5 text-2xl font-semibold text-[#0B463B] tabular-nums">
                  {summary.slaComplianceRate}%
                </p>
              </div>
              <div className="p-4">
                <span className="text-xs text-[#5A626A]">Média CSAT</span>
                <p className="mt-1.5 text-2xl font-semibold text-[#14171A] tabular-nums">
                  {summary.avgCsatScore || 0} <span className="text-sm text-[#7C848D]">/ 5</span>
                </p>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs lg:col-span-7">
              <h2 className="text-sm font-semibold text-[#14171A]">
                Criados vs. Resolvidos por Dia
              </h2>
              {report.timeline.length === 0 ? (
                <p className="mt-6 text-center text-xs text-[#5A626A]">
                  Sem movimentações no período.
                </p>
              ) : (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height={256}>
                    <BarChart data={report.timeline}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4E5E1" vertical={false} />
                      <XAxis dataKey="date" tick={{ fill: '#5A626A', fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fill: '#5A626A', fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="created" name="Criados" fill="#344054" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="resolved" name="Resolvidos" fill="#0F5C4D" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs lg:col-span-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#14171A]">Volume por Departamento</h2>
              {report.byDepartment.length === 0 ? (
                <p className="text-xs text-[#5A626A]">Nenhum registro.</p>
              ) : (
                <ul className="space-y-2.5">
                  {report.byDepartment.map((d) => {
                    const pct =
                      summary.totalTickets > 0
                        ? Math.round((d.count / summary.totalTickets) * 100)
                        : 0;
                    return (
                      <li key={d.departmentName} className="space-y-1 text-xs">
                        <div className="flex justify-between font-medium text-[#14171A]">
                          <span>{d.departmentName}</span>
                          <span className="tabular-nums">
                            {d.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#F2F4F7]">
                          <div
                            className="h-full rounded-full bg-[#0F5C4D]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-[#14171A]">
              Chamados Filtrados ({report.tickets.length})
            </h2>
            <Table
              columns={ticketColumns}
              data={report.tickets}
              loading={loading}
              emptyState={
                <EmptyState
                  icon={BarChart3}
                  title="Nenhum chamado encontrado"
                  description="Ajuste os filtros acima para visualizar chamados no relatório."
                />
              }
            />
          </section>
        </>
      )}
    </div>
  );
}
