import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Table } from '../../components/ui/Table.jsx';
import { AUDIT_ACTION_LABELS, AUDIT_ENTITY_LABELS } from '../../utils/labels.js';
import { formatDateTime } from '../tickets/ticketUtils.js';

const ACTION_OPTIONS = Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const ENTITY_TYPE_OPTIONS = Object.entries(AUDIT_ENTITY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

function getActionBadgeVariant(action) {
  if (!action) return 'default';
  if (action.includes('FAILED') || action.includes('REUSE')) return 'danger';
  if (action.includes('CREATED') || action.includes('SUCCESS') || action.includes('REGISTER')) {
    return 'success';
  }
  if (action.includes('STATUS') || action.includes('UPDATED') || action.includes('ASSIGNED')) {
    return 'info';
  }
  return 'default';
}

function formatDetails(details) {
  if (!details || typeof details !== 'object') return '—';
  const entries = Object.entries(details);
  if (entries.length === 0) return '—';
  return entries
    .map(([key, value]) => {
      const formattedValue = Array.isArray(value)
        ? value.join(', ')
        : typeof value === 'object' && value !== null
          ? JSON.stringify(value)
          : String(value);
      return `${key}: ${formattedValue}`;
    })
    .join(' · ');
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [actionFilter, setActionFilter] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '15');
      if (actionFilter) params.set('action', actionFilter);
      if (entityTypeFilter) params.set('entityType', entityTypeFilter);

      const res = await apiClient.get(`/audit-logs?${params.toString()}`);
      setLogs(res?.data || []);
      setMeta(res?.meta || { page: 1, limit: 15, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar os registros de auditoria.');
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, entityTypeFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const hasActiveFilters = Boolean(actionFilter || entityTypeFilter);

  function handleResetFilters() {
    setActionFilter('');
    setEntityTypeFilter('');
    setPage(1);
  }

  const columns = useMemo(
    () => [
      {
        key: 'createdAt',
        header: 'Data / Hora',
        cellClassName: 'whitespace-nowrap text-xs text-[#5A626A] tabular-nums',
        render: (row) => formatDateTime(row.createdAt),
      },
      {
        key: 'actor',
        header: 'Usuário',
        render: (row) =>
          row.actor ? (
            <div>
              <p className="font-medium text-slate-900">{row.actor.name}</p>
              <p className="text-xs text-slate-500">{row.actor.email}</p>
            </div>
          ) : (
            <span className="text-xs text-slate-500">Sistema / Não autenticado</span>
          ),
      },
      {
        key: 'action',
        header: 'Ação',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (
          <div className="flex flex-col items-start gap-1">
            <Badge variant={getActionBadgeVariant(row.action)}>
              {AUDIT_ACTION_LABELS[row.action] || row.action}
            </Badge>
            <span className="font-mono text-[11px] text-slate-400">{row.action}</span>
          </div>
        ),
      },
      {
        key: 'entityType',
        header: 'Entidade',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (
          <div>
            <p className="text-sm font-medium text-slate-800">
              {AUDIT_ENTITY_LABELS[row.entityType] || row.entityType}
            </p>
            {row.entityId && (
              <p className="font-mono text-[11px] text-slate-400" title={row.entityId}>
                {row.entityId.slice(0, 8)}...
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'details',
        header: 'Detalhes',
        cellClassName: 'max-w-sm text-xs text-[#5A626A]',
        render: (row) => (
          <div className="space-y-0.5">
            <p className="break-words">{formatDetails(row.details)}</p>
            {row.ipAddress && (
              <p className="font-mono text-[11px] text-[#7C848D]">IP: {row.ipAddress}</p>
            )}
          </div>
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
            Logs de Auditoria
          </h1>
          <p className="mt-1 text-sm text-[#5A626A]">
            Histórico de ações de autenticação, usuários, configurações e chamados.
          </p>
        </div>

        <Button variant="secondary" onClick={fetchLogs} loading={loading}>
          <RefreshCw className="h-4 w-4" />
          Atualizar
        </Button>
      </div>

      {error && (
        <Alert variant="error" title="Erro ao carregar logs">
          {error}
        </Alert>
      )}

      {/* Filters */}
      <div className="grid gap-3 rounded-lg border border-[#E4E5E1] bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-3">
        <Select
          label="Ação"
          aria-label="Filtrar por ação"
          placeholder="Todas as ações"
          options={ACTION_OPTIONS}
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
        />

        <Select
          label="Tipo de entidade"
          aria-label="Filtrar por tipo de entidade"
          placeholder="Todas as entidades"
          options={ENTITY_TYPE_OPTIONS}
          value={entityTypeFilter}
          onChange={(e) => {
            setEntityTypeFilter(e.target.value);
            setPage(1);
          }}
        />

        {hasActiveFilters && (
          <div className="flex items-end">
            <Button variant="ghost" size="sm" onClick={handleResetFilters}>
              Limpar filtros
            </Button>
          </div>
        )}
      </div>

      <Table
        columns={columns}
        data={logs}
        loading={loading}
        emptyState={
          <EmptyState
            icon={FileText}
            title="Nenhum registro de auditoria encontrado"
            description={
              hasActiveFilters
                ? 'Nenhum evento corresponde aos filtros selecionados.'
                : 'Os eventos de auditoria aparecerão aqui conforme o uso do sistema.'
            }
            action={
              hasActiveFilters && (
                <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                  Limpar filtros
                </Button>
              )
            }
          />
        }
      />

      <Pagination
        page={meta.page}
        totalPages={meta.totalPages}
        totalItems={meta.total}
        onPageChange={setPage}
      />
    </div>
  );
}
