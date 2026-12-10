import { useCallback, useEffect, useState } from 'react';
import { Activity, Plus } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import {
  SERVICE_HEALTH_LABELS,
  SERVICE_HEALTH_VARIANTS,
} from '../../utils/labels.js';
import { formatDateTime } from '../tickets/ticketUtils.js';

export default function StatusPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';

  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('OPERATIONAL');
  const [saving, setSaving] = useState(false);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/services');
      setServices(res?.data || []);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar o status dos serviços.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const handleStatusChange = async (id, nextStatus) => {
    try {
      await apiClient.patch(`/services/${id}`, { status: nextStatus });
      await loadServices();
    } catch (err) {
      setError(err?.message || 'Não foi possível atualizar o status.');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiClient.post('/services', {
        name: name.trim(),
        description: description.trim() || null,
        status,
      });
      setModalOpen(false);
      setName('');
      setDescription('');
      setStatus('OPERATIONAL');
      await loadServices();
    } catch (err) {
      setError(err?.message || 'Não foi possível cadastrar o serviço.');
    } finally {
      setSaving(false);
    }
  };

  const hasOutage = services.some((s) => s.status !== 'OPERATIONAL');

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#E2E4DF] bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#11161A]">
              Status dos Serviços Corporativos
            </h2>
            <p className="mt-1 text-sm text-[#57606A]">
              {hasOutage
                ? 'Atenção: há serviços com instabilidade ou manutenção programada.'
                : 'Todos os sistemas monitorados estão operando normalmente.'}
            </p>
          </div>
          {isStaff ? (
            <Button type="button" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Novo serviço
            </Button>
          ) : null}
        </div>
      </section>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      {loading ? (
        <div className="h-40 animate-pulse rounded-lg border border-[#E2E4DF] bg-white" />
      ) : services.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="Nenhum serviço monitorado"
          description="Adicione os sistemas críticos da empresa para exibir o status."
        />
      ) : (
        <div className="divide-y divide-[#E2E4DF] overflow-hidden rounded-lg border border-[#E2E4DF] bg-white">
          {services.map((svc) => (
            <div
              key={svc.id}
              className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-semibold text-[#11161A]">{svc.name}</span>
                  <Badge dot variant={SERVICE_HEALTH_VARIANTS[svc.status] || 'default'}>
                    {SERVICE_HEALTH_LABELS[svc.status] || svc.status}
                  </Badge>
                </div>
                {svc.description ? (
                  <p className="mt-0.5 text-xs text-[#57606A]">{svc.description}</p>
                ) : null}
                <p className="mt-1 text-[11px] text-[#6E7781]">
                  Atualizado em {formatDateTime(svc.updatedAt)}
                  {svc.updatedBy?.name ? ` por ${svc.updatedBy.name}` : ''}
                </p>
              </div>

              {isStaff ? (
                <div className="w-full sm:w-48">
                  <Select
                    aria-label={`Status de ${svc.name}`}
                    value={svc.status}
                    onChange={(e) => handleStatusChange(svc.id, e.target.value)}
                  >
                    {Object.entries(SERVICE_HEALTH_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Adicionar serviço monitorado"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Nome do serviço"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Portal de RH"
            required
          />
          <Input
            label="Descrição (opcional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Select
            label="Status inicial"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {Object.entries(SERVICE_HEALTH_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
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
