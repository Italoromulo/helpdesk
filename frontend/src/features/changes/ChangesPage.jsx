import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Plus } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import {
  CHANGE_STATUS_LABELS,
  CHANGE_STATUS_VARIANTS,
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
} from '../../utils/labels.js';
import { formatDateTime } from '../tickets/ticketUtils.js';

function toLocalInputValue(dateLike) {
  if (!dateLike) return '';
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export default function ChangesPage() {
  const [changes, setChanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [riskLevel, setRiskLevel] = useState('MEDIUM');
  const [status, setStatus] = useState('SCHEDULED');
  const [rollbackPlan, setRollbackPlan] = useState('');
  const [scheduledStart, setScheduledStart] = useState('');
  const [scheduledEnd, setScheduledEnd] = useState('');
  const [saving, setSaving] = useState(false);

  const loadChanges = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/changes');
      setChanges(res?.data || []);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar as mudanças ITIL.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChanges();
  }, [loadChanges]);

  const openCreate = () => {
    const now = new Date();
    const start = new Date(now.getTime() + 60 * 60000);
    const end = new Date(now.getTime() + 3 * 60 * 60000);
    setEditing(null);
    setTitle('');
    setDescription('');
    setRiskLevel('MEDIUM');
    setStatus('SCHEDULED');
    setRollbackPlan('');
    setScheduledStart(toLocalInputValue(start));
    setScheduledEnd(toLocalInputValue(end));
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setTitle(item.title || '');
    setDescription(item.description || '');
    setRiskLevel(item.riskLevel || 'MEDIUM');
    setStatus(item.status || 'SCHEDULED');
    setRollbackPlan(item.rollbackPlan || '');
    setScheduledStart(toLocalInputValue(item.scheduledStart));
    setScheduledEnd(toLocalInputValue(item.scheduledEnd));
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
        riskLevel,
        status,
        rollbackPlan: rollbackPlan.trim() || null,
        scheduledStart: new Date(scheduledStart).toISOString(),
        scheduledEnd: new Date(scheduledEnd).toISOString(),
      };
      if (editing) {
        await apiClient.patch(`/changes/${editing.id}`, payload);
      } else {
        await apiClient.post('/changes', payload);
      }
      setModalOpen(false);
      await loadChanges();
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar a mudança.');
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
              Gestão de Mudanças (Change Management / ITIL)
            </h2>
            <p className="mt-1 text-sm text-[#57606A]">
              Planeje janelas de manutenção, avalie riscos e documente planos de rollback.
            </p>
          </div>
          <Button type="button" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nova mudança
          </Button>
        </div>
      </section>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      {loading ? (
        <div className="h-40 animate-pulse rounded-lg border border-[#E2E4DF] bg-white" />
      ) : changes.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Nenhuma mudança agendada"
          description="Registre janelas de manutenção e alterações planejadas em infraestrutura ou sistemas."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {changes.map((chg) => (
            <article
              key={chg.id}
              className="rounded-lg border border-[#E2E4DF] bg-white p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#0D5245]">
                    {chg.code}
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[#11161A]">{chg.title}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={PRIORITY_VARIANTS[chg.riskLevel] || 'default'}>
                    Risco: {PRIORITY_LABELS[chg.riskLevel] || chg.riskLevel}
                  </Badge>
                  <Badge variant={CHANGE_STATUS_VARIANTS[chg.status] || 'default'}>
                    {CHANGE_STATUS_LABELS[chg.status] || chg.status}
                  </Badge>
                </div>
              </div>
              <p className="text-sm text-[#57606A]">{chg.description}</p>
              <div className="rounded-md bg-[#F7F8F6] px-3 py-2 text-xs text-[#57606A] space-y-1">
                <div>
                  <span className="font-semibold text-[#11161A]">Janela:</span>{' '}
                  {formatDateTime(chg.scheduledStart)} até {formatDateTime(chg.scheduledEnd)}
                </div>
                {chg.owner?.name ? (
                  <div>
                    <span className="font-semibold text-[#11161A]">Responsável:</span>{' '}
                    {chg.owner.name}
                  </div>
                ) : null}
                {chg.rollbackPlan ? (
                  <div>
                    <span className="font-semibold text-[#11161A]">Plano de rollback:</span>{' '}
                    {chg.rollbackPlan}
                  </div>
                ) : null}
              </div>
              <div className="flex justify-end pt-1">
                <Button type="button" size="sm" variant="secondary" onClick={() => openEdit(chg)}>
                  Editar
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar mudança ${editing.code}` : 'Nova mudança ITIL'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Título da mudança"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="Ex.: Atualização do servidor de banco de dados"
          />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#11161A]">Descrição</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-[#E2E4DF] bg-white px-3 py-2 text-sm text-[#11161A] focus:border-[#0D5245] focus:outline-none"
              placeholder="Escopo técnico, sistemas impactados e justificativa."
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Nível de risco"
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value)}
            >
              <option value="LOW">Baixa</option>
              <option value="MEDIUM">Média</option>
              <option value="HIGH">Alta</option>
              <option value="CRITICAL">Crítica</option>
            </Select>
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="DRAFT">Rascunho</option>
              <option value="SCHEDULED">Agendada</option>
              <option value="IN_PROGRESS">Em execução</option>
              <option value="COMPLETED">Concluída</option>
              <option value="ROLLED_BACK">Revertida (Rollback)</option>
              <option value="CANCELLED">Cancelada</option>
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Início da janela"
              type="datetime-local"
              value={scheduledStart}
              onChange={(e) => setScheduledStart(e.target.value)}
              required
            />
            <Input
              label="Fim da janela"
              type="datetime-local"
              value={scheduledEnd}
              onChange={(e) => setScheduledEnd(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#11161A]">
              Plano de rollback (opcional)
            </label>
            <textarea
              rows={2}
              value={rollbackPlan}
              onChange={(e) => setRollbackPlan(e.target.value)}
              className="w-full rounded-md border border-[#E2E4DF] bg-white px-3 py-2 text-sm text-[#11161A] focus:border-[#0D5245] focus:outline-none"
              placeholder="Passos para reverter a alteração caso ocorra falha."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Agendar mudança'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
