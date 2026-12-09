import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Star } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Table } from '../../components/ui/Table.jsx';
import { formatDateTime } from '../tickets/ticketUtils.js';

const SCORE_FILTER_OPTIONS = [
  { value: '2', label: 'Avaliações baixas (<= 2 estrelas)' },
  { value: '3', label: 'Até 3 estrelas' },
  { value: '5', label: 'Todas as notas' },
];

export default function RatingsPage() {
  const [ratings, setRatings] = useState([]);
  const [meta, setMeta] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
    averageScore: 0,
  });
  const [technicians, setTechnicians] = useState([]);
  const [categories, setCategories] = useState([]);

  const [technicianId, setTechnicianId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [maxScore, setMaxScore] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        const [techRes, catRes] = await Promise.all([
          apiClient.get('/users/technicians'),
          apiClient.get('/categories?includeInactive=true'),
        ]);
        if (active) {
          setTechnicians(techRes?.data || []);
          setCategories(catRes?.data || []);
        }
      } catch {
        // Non-blocking
      }
    }
    loadOptions();
    return () => {
      active = false;
    };
  }, []);

  const fetchRatings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '15');
      if (technicianId) params.set('technicianId', technicianId);
      if (categoryId) params.set('categoryId', categoryId);
      if (maxScore) params.set('maxScore', maxScore);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const res = await apiClient.get(`/ratings?${params.toString()}`);
      setRatings(res?.data || []);
      if (res?.meta) setMeta(res.meta);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar as avaliações.');
    } finally {
      setLoading(false);
    }
  }, [page, technicianId, categoryId, maxScore, startDate, endDate]);

  useEffect(() => {
    fetchRatings();
  }, [fetchRatings]);

  const hasFilters = Boolean(technicianId || categoryId || maxScore || startDate || endDate);

  function handleResetFilters() {
    setTechnicianId('');
    setCategoryId('');
    setMaxScore('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  }

  const columns = useMemo(
    () => [
      {
        key: 'ticket',
        header: 'Chamado',
        render: (row) => (
          <div>
            {row.ticket ? (
              <Link
                to={`/tickets/${row.ticket.id}`}
                className="font-mono text-xs font-semibold text-[#0F5C4D] hover:underline"
              >
                {row.ticket.protocol}
              </Link>
            ) : (
              '—'
            )}
            <p className="mt-0.5 text-xs text-[#5A626A] line-clamp-1">{row.ticket?.title}</p>
          </div>
        ),
      },
      {
        key: 'score',
        header: 'Nota',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (
          <Badge dot variant={row.score <= 2 ? 'danger' : row.score === 3 ? 'warning' : 'success'}>
            {row.score}/5 ★
          </Badge>
        ),
      },
      {
        key: 'comment',
        header: 'Comentário',
        cellClassName: 'max-w-sm text-xs text-[#5A626A]',
        render: (row) => row.comment || '—',
      },
      {
        key: 'technician',
        header: 'Técnico',
        cellClassName: 'whitespace-nowrap text-xs text-[#14171A]',
        render: (row) => row.technician?.name || '—',
      },
      {
        key: 'category',
        header: 'Categoria',
        cellClassName: 'whitespace-nowrap text-xs text-[#5A626A]',
        render: (row) => row.ticket?.category?.name || '—',
      },
      {
        key: 'createdAt',
        header: 'Data',
        cellClassName: 'whitespace-nowrap text-xs text-[#5A626A] tabular-nums',
        render: (row) => formatDateTime(row.createdAt),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14171A]">
            Avaliações de Satisfação (CSAT)
          </h1>
          <p className="mt-1 text-sm text-[#5A626A]">
            Consulte notas, comentários dos colaboradores e identifique chamados com baixa avaliação.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-md border border-[#E4E5E1] bg-white px-3 py-1.5 text-xs">
            <span className="text-[#5A626A]">Média filtrada: </span>
            <span className="font-semibold text-[#14171A] tabular-nums">
              {meta.averageScore || 0} / 5
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={fetchRatings} loading={loading}>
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

      <div className="rounded-lg border border-[#E4E5E1] bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select
            label="Técnico"
            placeholder="Todos os técnicos"
            value={technicianId}
            onChange={(e) => {
              setTechnicianId(e.target.value);
              setPage(1);
            }}
            options={technicians.map((t) => ({ value: t.id, label: t.name }))}
          />
          <Select
            label="Categoria"
            placeholder="Todas as categorias"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
          <Select
            label="Faixa de nota"
            placeholder="Todas as notas"
            value={maxScore}
            onChange={(e) => {
              setMaxScore(e.target.value);
              setPage(1);
            }}
            options={SCORE_FILTER_OPTIONS}
          />
          <Input
            label="Data inicial"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
          />
          <Input
            label="Data final"
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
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

      <Table
        columns={columns}
        data={ratings}
        loading={loading}
        emptyState={
          <EmptyState
            icon={Star}
            title="Nenhuma avaliação encontrada"
            description="Ainda não há avaliações registradas para os filtros selecionados."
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
