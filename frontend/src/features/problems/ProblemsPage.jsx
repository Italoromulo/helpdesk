import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Plus } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import {
  PROBLEM_STATUS_LABELS,
  PROBLEM_STATUS_VARIANTS,
} from '../../utils/labels.js';

export default function ProblemsPage() {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [workaround, setWorkaround] = useState('');
  const [status, setStatus] = useState('OPEN');
  const [saving, setSaving] = useState(false);

  const loadProblems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/problems');
      setProblems(res?.data || []);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar os problemas ITIL.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProblems();
  }, [loadProblems]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setRootCause('');
    setWorkaround('');
    setStatus('OPEN');
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setTitle(item.title || '');
    setDescription(item.description || '');
    setRootCause(item.rootCause || '');
    setWorkaround(item.workaround || '');
    setStatus(item.status || 'OPEN');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        rootCause: rootCause.trim() || null,
        workaround: workaround.trim() || null,
        ...(editing ? { status } : {}),
      };
      if (editing) {
        await apiClient.patch(`/problems/${editing.id}`, payload);
      } else {
        await apiClient.post('/problems', payload);
      }
      setModalOpen(false);
      await loadProblems();
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar o registro.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#E2E4DF] bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#11161A]">
              Gestão de Problemas (Causa Raiz / ITIL)
            </h2>
            <p className="mt-1 text-sm text-[#57606A]">
              Documente causas raiz e soluções de contorno para incidentes recorrentes.
            </p>
          </div>
          <Button type="button" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Novo problema
          </Button>
        </div>
      </section>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      {loading ? (
        <div className="h-40 animate-pulse rounded-lg border border-[#E2E4DF] bg-white" />
      ) : problems.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Nenhum problema registrado"
          description="Registre um problema para investigar a causa raiz de incidentes recorrentes."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {problems.map((prb) => (
            <article
              key={prb.id}
              className="rounded-lg border border-[#E2E4DF] bg-white p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#0D5245]">
                    {prb.code}
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#11161A]">{prb.title}</h3>
                </div>
                <Badge variant={PROBLEM_STATUS_VARIANTS[prb.status] || 'default'}>
                  {PROBLEM_STATUS_LABELS[prb.status] || prb.status}
                </Badge>
              </div>
              <p className="text-sm text-[#57606A]">{prb.description}</p>
              {prb.rootCause ? (
                <div className="rounded bg-[#F4F5F2] p-2.5 text-xs">
                  <strong className="text-[#11161A]">Causa raiz:</strong> {prb.rootCause}
                </div>
              ) : null}
              {prb.workaround ? (
                <div className="rounded bg-[#EBF5F2] p-2.5 text-xs text-[#0B463B]">
                  <strong>Solução de contorno:</strong> {prb.workaround}
                </div>
              ) : null}
              {prb.tickets?.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {prb.tickets.map((t) => (
                    <Link
                      key={t.id}
                      to={`/tickets/${t.id}`}
                      className="rounded border border-[#E2E4DF] px-2 py-0.5 font-mono text-[11px] text-[#0D5245] hover:bg-[#F4F5F2]"
                    >
                      {t.protocol}
                    </Link>
                  ))}
                </div>
              ) : null}
              <div className="flex justify-end border-t border-[#E2E4DF] pt-3">
                <Button size="sm" variant="secondary" onClick={() => openEdit(prb)}>
                  Editar / Atualizar
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar ${editing.code}` : 'Registrar Problema ITIL'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Título"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          {editing ? (
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {Object.entries(PROBLEM_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          ) : null}
          <div>
            <label className="mb-1 block text-[13px] font-medium text-[#11161A]">
              Descrição do problema
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-[#D4D6D0] p-2.5 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-medium text-[#11161A]">
              Causa raiz (opcional)
            </label>
            <textarea
              rows={2}
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              className="w-full rounded-md border border-[#D4D6D0] p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-medium text-[#11161A]">
              Solução de contorno (Workaround)
            </label>
            <textarea
              rows={2}
              value={workaround}
              onChange={(e) => setWorkaround(e.target.value)}
              className="w-full rounded-md border border-[#D4D6D0] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[#E2E4DF] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Salvar
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
