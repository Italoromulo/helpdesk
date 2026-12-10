import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookmarkPlus, Columns3, List, Plus, Search, Ticket } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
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
  formatSlaRemaining,
  PRIORITY_OPTIONS,
  SLA_STATUS_OPTIONS,
  STATUS_OPTIONS,
} from './ticketUtils.js';

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Mais recentes' },
  { value: 'createdAt:asc', label: 'Mais antigos' },
  { value: 'updatedAt:desc', label: 'Atualizados recentemente' },
  { value: 'updatedAt:asc', label: 'Atualizados há mais tempo' },
];

export default function TicketListPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const isAdmin = user?.role === 'ADMIN';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';

  const [tickets, setTickets] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [categories, setCategories] = useState([]);
  const [technicians, setTechnicians] = useState([]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [technicianId, setTechnicianId] = useState('');
  const [unassigned, setUnassigned] = useState(false);
  const [slaStatus, setSlaStatus] = useState('');
  const [sort, setSort] = useState('createdAt:desc');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState('table');
  const [savedViews, setSavedViews] = useState(() => {
    try {
      const raw = localStorage.getItem('supportdesk_saved_views');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const handleSaveView = () => {
    const label = window.prompt('Nome da visão salva (ex.: Críticos abertos):');
    if (!label || !label.trim()) return;
    const next = [
      ...savedViews,
      {
        id: String(Date.now()),
        label: label.trim(),
        filters: { searchInput, status, priority, categoryId, technicianId, unassigned, slaStatus, sort },
      },
    ];
    setSavedViews(next);
    try {
      localStorage.setItem('supportdesk_saved_views', JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  };

  const handleApplyView = (view) => {
    const f = view.filters || {};
    setSearchInput(f.searchInput || '');
    setStatus(f.status || '');
    setPriority(f.priority || '');
    setCategoryId(f.categoryId || '');
    setTechnicianId(f.technicianId || '');
    setUnassigned(Boolean(f.unassigned));
    setSlaStatus(f.slaStatus || '');
    setSort(f.sort || 'createdAt:desc');
    setPage(1);
  };

  const handleDeleteView = (viewId) => {
    const next = savedViews.filter((v) => v.id !== viewId);
    setSavedViews(next);
    try {
      localStorage.setItem('supportdesk_saved_views', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  useEffect(() => {
    let active = true;

    async function loadFilterOptions() {
      try {
        const catRes = await apiClient.get('/categories');
        if (active) {
          setCategories(catRes?.data || []);
        }
      } catch {
        // Non-blocking: filter options fallback to empty
      }

      if (isAdmin) {
        try {
          const techRes = await apiClient.get('/users/technicians');
          if (active) {
            setTechnicians(techRes?.data || []);
          }
        } catch {
          // Non-blocking
        }
      } else if (active) {
        setTechnicians([]);
      }
    }

    loadFilterOptions();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sortBy, sortOrder] = sort.split(':');
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '15');
      params.set('sortBy', sortBy);
      params.set('sortOrder', sortOrder);

      if (debouncedSearch) params.set('search', debouncedSearch);
      if (status) params.set('status', status);
      if (priority) params.set('priority', priority);
      if (categoryId) params.set('categoryId', categoryId);
      if (isAdmin && technicianId) params.set('technicianId', technicianId);
      if (isStaff && unassigned) params.set('unassigned', 'true');
      if (slaStatus) params.set('slaStatus', slaStatus);

      const res = await apiClient.get(`/tickets?${params.toString()}`);
      setTickets(res?.data || []);
      setMeta(res?.meta || { page: 1, limit: 15, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar os chamados.');
    } finally {
      setLoading(false);
    }
  }, [
    page,
    sort,
    debouncedSearch,
    status,
    priority,
    categoryId,
    isAdmin,
    technicianId,
    isStaff,
    unassigned,
    slaStatus,
  ]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const hasActiveFilters = Boolean(
    debouncedSearch || status || priority || categoryId || technicianId || unassigned || slaStatus
  );

  function handleResetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setStatus('');
    setPriority('');
    setCategoryId('');
    setTechnicianId('');
    setUnassigned(false);
    setSlaStatus('');
    setSort('createdAt:desc');
    setPage(1);
  }

  const columns = useMemo(
    () => [
      {
        key: 'protocol',
        header: 'Protocolo',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (
          <span className="inline-block rounded bg-[#F6F7F5] px-2 py-0.5 font-mono text-xs font-semibold text-[#14171A] border border-[#E4E5E1]">
            {row.protocol}
          </span>
        ),
      },
      {
        key: 'title',
        header: 'Título',
        render: (row) => (
          <div className="min-w-[200px]">
            <p className="font-medium text-[#14171A]">{row.title}</p>
            {row.requester?.name && (
              <p className="mt-0.5 text-xs text-[#5A626A]">Solicitante: {row.requester.name}</p>
            )}
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (
          <Badge dot variant={STATUS_VARIANTS[row.status] || 'default'}>
            {STATUS_LABELS[row.status] || row.status}
          </Badge>
        ),
      },
      {
        key: 'priority',
        header: 'Prioridade',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (
          <Badge dot variant={PRIORITY_VARIANTS[row.priority] || 'default'}>
            {PRIORITY_LABELS[row.priority] || row.priority}
          </Badge>
        ),
      },
      {
        key: 'sla',
        header: 'SLA',
        cellClassName: 'whitespace-nowrap',
        render: (row) => {
          const sla = row.sla;
          if (!sla) return <span className="text-xs text-[#7C848D]">—</span>;
          const remaining =
            sla.firstResponseStatus !== 'MET' &&
            typeof sla.firstResponseRemainingMinutes === 'number'
              ? sla.firstResponseRemainingMinutes
              : sla.resolutionRemainingMinutes;
          const remainingLabel = formatSlaRemaining(remaining);

          return (
            <div className="space-y-0.5">
              <Badge dot variant={SLA_STATUS_VARIANTS[sla.overallStatus] || 'default'}>
                {SLA_STATUS_LABELS[sla.overallStatus] || sla.overallStatus}
              </Badge>
              {remainingLabel && (
                <p
                  className={[
                    'text-[11px] tabular-nums',
                    sla.overallStatus === 'BREACHED'
                      ? 'font-medium text-[#B42318]'
                      : 'text-[#5A626A]',
                  ].join(' ')}
                >
                  {remainingLabel}
                </p>
              )}
            </div>
          );
        },
      },
      {
        key: 'category',
        header: 'Categoria',
        cellClassName: 'whitespace-nowrap text-[#5A626A]',
        render: (row) => row.category?.name || '—',
      },
      {
        key: 'technician',
        header: 'Técnico',
        cellClassName: 'whitespace-nowrap text-[#5A626A]',
        render: (row) =>
          row.technician?.name || <span className="text-[#7C848D]">Não atribuído</span>,
      },
      {
        key: 'updatedAt',
        header: 'Atualizado em',
        cellClassName: 'whitespace-nowrap text-xs text-[#5A626A] tabular-nums',
        render: (row) => formatDateTime(row.updatedAt),
      },
    ],
    []
  );

  const categoryOptions = categories.map((cat) => ({ value: cat.id, label: cat.name }));
  const technicianOptions = technicians.map((tech) => ({ value: tech.id, label: tech.name }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14171A]">Chamados</h1>
          <p className="mt-1 text-sm text-[#5A626A]">
            Acompanhe solicitações, filtre prioridades e gerencie atendimentos técnicos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#E2E4DF] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={[
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors',
                viewMode === 'table'
                  ? 'bg-[#0D5245] text-white'
                  : 'text-[#57606A] hover:text-[#11161A]',
              ].join(' ')}
            >
              <List className="h-3.5 w-3.5" />
              Tabela
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={[
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors',
                viewMode === 'kanban'
                  ? 'bg-[#0D5245] text-white'
                  : 'text-[#57606A] hover:text-[#11161A]',
              ].join(' ')}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={handleSaveView}>
            <BookmarkPlus className="h-3.5 w-3.5" />
            Salvar visão
          </Button>
          <Link
            to="/tickets/new"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-[#0F5C4D] bg-[#0F5C4D] px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B463B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C4D] focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" />
            Novo Chamado
          </Link>
        </div>
      </div>

      {savedViews.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#57606A]">Visões salvas:</span>
          {savedViews.map((v) => (
            <span
              key={v.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E4DF] bg-white px-3 py-1 text-xs font-medium text-[#11161A]"
            >
              <button
                type="button"
                onClick={() => handleApplyView(v)}
                className="hover:text-[#0D5245]"
              >
                {v.label}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteView(v.id)}
                aria-label={`Remover visão ${v.label}`}
                className="text-[#6E7781] hover:text-[#B42318]"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="rounded-lg border border-[#E4E5E1] bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <div className="sm:col-span-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#7C848D]" />
              <Input
                aria-label="Buscar chamados"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar por protocolo ou título..."
                className="pl-9"
              />
            </div>
          </div>

          <Select
            aria-label="Filtrar por status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            placeholder="Todos os status"
            options={STATUS_OPTIONS}
          />

          <Select
            aria-label="Filtrar por prioridade"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
            placeholder="Todas as prioridades"
            options={PRIORITY_OPTIONS}
          />

          <Select
            aria-label="Filtrar por categoria"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            placeholder="Todas as categorias"
            options={categoryOptions}
          />

          <Select
            aria-label="Ordenar por"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            options={SORT_OPTIONS}
          />
        </div>

        {(isAdmin || isStaff || hasActiveFilters) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E5E1] pt-3">
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-48">
                <Select
                  aria-label="Filtrar por SLA"
                  value={slaStatus}
                  onChange={(e) => {
                    setSlaStatus(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Todos os SLAs"
                  options={SLA_STATUS_OPTIONS}
                />
              </div>

              {isAdmin && (
                <div className="w-56">
                  <Select
                    aria-label="Filtrar por técnico"
                    value={technicianId}
                    onChange={(e) => {
                      setTechnicianId(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Todos os técnicos"
                    options={technicianOptions}
                  />
                </div>
              )}

              {isStaff && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#14171A]">
                  <input
                    type="checkbox"
                    aria-label="Apenas não atribuídos"
                    checked={unassigned}
                    onChange={(e) => {
                      setUnassigned(e.target.checked);
                      setPage(1);
                    }}
                    className="h-4 w-4 rounded border-[#D5D7D2] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                  />
                  Apenas não atribuídos
                </label>
              )}
            </div>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={handleResetFilters}>
                Limpar filtros
              </Button>
            )}
          </div>
        )}
      </div>

      {error && (
        <Alert variant="error" title="Erro ao carregar chamados" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {['OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED'].map((colStatus) => {
            const colTickets = tickets.filter((t) => t.status === colStatus);
            return (
              <div
                key={colStatus}
                className="rounded-lg border border-[#E2E4DF] bg-[#F4F5F2]/70 p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <Badge dot variant={STATUS_VARIANTS[colStatus] || 'default'}>
                    {STATUS_LABELS[colStatus] || colStatus}
                  </Badge>
                  <span className="font-mono text-xs text-[#6E7781]">
                    {colTickets.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTickets.length === 0 ? (
                    <p className="rounded border border-dashed border-[#D4D6D0] p-4 text-center text-xs text-[#6E7781]">
                      Sem chamados
                    </p>
                  ) : (
                    colTickets.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(`/tickets/${item.id}`)}
                        className="w-full rounded-md border border-[#E2E4DF] bg-white p-3 text-left shadow-xs transition-colors hover:border-[#0D5245]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#0D5245]">
                            {item.protocol}
                          </span>
                          <Badge variant={PRIORITY_VARIANTS[item.priority] || 'default'}>
                            {PRIORITY_LABELS[item.priority] || item.priority}
                          </Badge>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-[#11161A]">
                          {item.title}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[#6E7781]">
                          {item.technician?.name || 'Sem técnico'}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Table
          columns={columns}
          data={tickets}
          loading={loading}
          onRowClick={(row) => navigate(`/tickets/${row.id}`)}
          emptyState={
            <EmptyState
              icon={Ticket}
              title="Nenhum chamado encontrado"
              description={
                hasActiveFilters
                  ? 'Tente ajustar os filtros ou termos de busca para encontrar chamados.'
                  : 'Ainda não há chamados registrados nesta visualização.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Limpar filtros
                  </Button>
                ) : (
                  <Link
                    to="/tickets/new"
                    className="inline-flex h-8 items-center justify-center rounded-md bg-[#0F5C4D] px-3 text-xs font-medium text-white hover:bg-[#0B463B]"
                  >
                    Abrir primeiro chamado
                  </Link>
                )
              }
            />
          }
        />
      )}

      <Pagination
        page={meta.page}
        totalPages={meta.totalPages}
        totalItems={meta.total}
        onPageChange={setPage}
      />
    </div>
  );
}
