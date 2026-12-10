import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GitMerge, Link2, Unlink } from 'lucide-react';
import { apiClient } from '../../../api/client.js';
import { Alert } from '../../../components/ui/Alert.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Select } from '../../../components/ui/Select.jsx';
import {
  STATUS_LABELS,
  STATUS_VARIANTS,
  TICKET_RELATION_LABELS,
} from '../../../utils/labels.js';

export function TicketRelationsPanel({ ticket, user, onUpdated }) {
  const canManage = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';
  const outgoing = ticket?.outgoingRelations || [];
  const incoming = ticket?.incomingRelations || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [relationType, setRelationType] = useState('RELATED');
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const fetchCandidates = async (term = '') => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '10' });
      if (term.trim()) params.set('search', term.trim());
      const res = await apiClient.get(`/tickets?${params.toString()}`);
      setCandidates((res?.data || []).filter((item) => item.id !== ticket.id));
    } catch (err) {
      setError(err?.message || 'Não foi possível buscar chamados.');
    } finally {
      setLoading(false);
    }
  };

  const openModal = () => {
    setModalOpen(true);
    setSearch('');
    setRelationType('RELATED');
    fetchCandidates('');
  };

  const handleLink = async (targetTicketId) => {
    setBusyId(targetTicketId);
    setError('');
    try {
      await apiClient.post(`/tickets/${ticket.id}/relations`, {
        targetTicketId,
        type: relationType,
      });
      setModalOpen(false);
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(err?.message || 'Não foi possível vincular o chamado.');
    } finally {
      setBusyId('');
    }
  };

  const handleRemove = async (relationId) => {
    setBusyId(relationId);
    setError('');
    try {
      await apiClient.delete(`/tickets/${ticket.id}/relations/${relationId}`);
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(err?.message || 'Não foi possível remover o vínculo.');
    } finally {
      setBusyId('');
    }
  };

  const handleMergeInto = async (targetTicketId) => {
    setBusyId(targetTicketId);
    setError('');
    try {
      await apiClient.post(`/tickets/${ticket.id}/merge`, { targetTicketId });
      setModalOpen(false);
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(err?.message || 'Não foi possível mesclar o chamado.');
    } finally {
      setBusyId('');
    }
  };

  const allItems = [
    ...outgoing.map((rel) => ({
      id: rel.id,
      badge: TICKET_RELATION_LABELS[rel.type] || rel.type,
      badgeVariant: rel.type === 'DUPLICATE_OF' ? 'warning' : 'neutral',
      linkedTicket: rel.targetTicket,
    })),
    ...incoming.map((rel) => ({
      id: rel.id,
      badge: rel.type === 'DUPLICATE_OF' ? 'Duplicado recebido' : 'Relacionado',
      badgeVariant: rel.type === 'DUPLICATE_OF' ? 'info' : 'neutral',
      linkedTicket: rel.sourceTicket,
    })),
  ].filter((item) => Boolean(item.linkedTicket));

  return (
    <div className="rounded-lg border border-[#E4E5E1] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitMerge className="h-4 w-4 text-[#0F5C4D]" />
          <h3 className="text-sm font-semibold text-[#14171A]">
            Chamados Relacionados
          </h3>
        </div>
        {canManage ? (
          <Button type="button" size="sm" variant="secondary" onClick={openModal}>
            <Link2 className="h-3.5 w-3.5" />
            Vincular
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="mt-3">
          <Alert variant="danger">{error}</Alert>
        </div>
      ) : null}

      {allItems.length === 0 ? (
        <p className="mt-3 text-xs text-[#6E7781]">
          Nenhum chamado relacionado ou duplicado registrado.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {allItems.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-2 rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={item.badgeVariant}>{item.badge}</Badge>
                  <Badge variant={STATUS_VARIANTS[item.linkedTicket.status] || 'default'}>
                    {STATUS_LABELS[item.linkedTicket.status] || item.linkedTicket.status}
                  </Badge>
                </div>
                <Link
                  to={`/tickets/${item.linkedTicket.id}`}
                  className="mt-1.5 block truncate text-xs font-semibold text-[#0F5C4D] hover:underline"
                >
                  <span className="font-mono">{item.linkedTicket.protocol}</span> —{' '}
                  {item.linkedTicket.title}
                </Link>
              </div>

              {canManage ? (
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleRemove(item.id)}
                  title="Remover vínculo"
                  aria-label={`Remover vínculo ${item.linkedTicket.protocol}`}
                  className="rounded p-1 text-[#6E7781] transition-colors hover:bg-[#E4E5E1] hover:text-[#B42318] disabled:opacity-50"
                >
                  <Unlink className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Relacionar chamado ou marcar duplicado"
        size="md"
      >
        <div className="space-y-3">
          <Select
            label="Tipo de vínculo"
            value={relationType}
            onChange={(e) => setRelationType(e.target.value)}
          >
            <option value="RELATED">Chamado relacionado / semelhante</option>
            <option value="DUPLICATE_OF">Este chamado é duplicado de...</option>
          </Select>

          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              fetchCandidates(e.target.value);
            }}
            placeholder="Buscar por protocolo ou título..."
            className="w-full rounded-md border border-[#D4D6D0] bg-white px-3 py-2 text-sm text-[#14171A] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
          />

          {loading ? (
            <p className="text-sm text-[#57606A]">Buscando chamados...</p>
          ) : candidates.length === 0 ? (
            <p className="text-sm text-[#6E7781]">Nenhum chamado encontrado.</p>
          ) : (
            <ul className="max-h-72 divide-y divide-[#E4E5E1] overflow-y-auto rounded-md border border-[#E4E5E1]">
              {candidates.map((cand) => (
                <li
                  key={cand.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#14171A]">
                      <span className="font-mono text-xs text-[#0F5C4D]">
                        {cand.protocol}
                      </span>{' '}
                      — {cand.title}
                    </p>
                    <p className="text-xs text-[#6E7781]">
                      {STATUS_LABELS[cand.status] || cand.status}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {ticket.status !== 'CLOSED' && ticket.status !== 'CANCELLED' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busyId === cand.id}
                        onClick={() => handleMergeInto(cand.id)}
                      >
                        Mesclar
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyId === cand.id}
                      onClick={() => handleLink(cand.id)}
                    >
                      {busyId === cand.id ? '...' : 'Vincular'}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </div>
  );
}
