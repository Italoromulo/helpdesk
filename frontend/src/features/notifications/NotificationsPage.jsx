import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { formatDateTime } from '../tickets/ticketUtils.js';

export default function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';

  const [notifications, setNotifications] = useState([]);
  const [meta, setMeta] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    unreadCount: 0,
  });
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [prefs, setPrefs] = useState(null);
  const [savingPref, setSavingPref] = useState(false);
  const [prefFeedback, setPrefFeedback] = useState('');

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '20');
      if (unreadOnly) params.set('unreadOnly', 'true');
      const res = await apiClient.get(`/notifications?${params.toString()}`);
      setNotifications(res?.data || []);
      if (res?.meta) setMeta(res.meta);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar as notificações.');
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  const fetchPreferences = useCallback(async () => {
    try {
      const res = await apiClient.get('/notifications/preferences');
      if (res?.data) setPrefs(res.data);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    fetchPreferences();
  }, [fetchPreferences]);

  async function handleMarkAsRead(notif) {
    if (!notif.readAt) {
      try {
        await apiClient.patch(`/notifications/${notif.id}/read`);
      } catch {
        // Non-blocking
      }
    }
    if (notif.ticketId) {
      navigate(`/tickets/${notif.ticketId}`);
    } else {
      fetchNotifications();
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiClient.post('/notifications/read-all');
      await fetchNotifications();
    } catch (err) {
      setError(err?.message || 'Não foi possível marcar todas como lidas.');
    }
  }

  async function handleTogglePreference(key) {
    if (!prefs) return;
    const nextValue = !prefs[key];
    setSavingPref(true);
    setPrefFeedback('');
    try {
      const res = await apiClient.put('/notifications/preferences', { [key]: nextValue });
      if (res?.data) setPrefs(res.data);
      setPrefFeedback('Preferências atualizadas.');
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar preferências.');
    } finally {
      setSavingPref(false);
    }
  }

  const PREF_ITEMS = [
    { key: 'inAppEnabled', label: 'Notificações no sistema' },
    { key: 'emailEnabled', label: 'Notificações por e-mail' },
    { key: 'notifyOnComments', label: 'Novos comentários públicos' },
    { key: 'notifyOnStatusChanges', label: 'Alterações de status e prioridade' },
    { key: 'notifyOnAssignments', label: 'Chamados atribuídos / assumidos' },
    ...(isStaff ? [{ key: 'notifyOnSlaAlerts', label: 'Alertas de SLA próximo/violado' }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14171A]">Notificações</h1>
          <p className="mt-1 text-sm text-[#5A626A]">
            Acompanhe atualizações dos seus chamados e configure como deseja ser avisado.
          </p>
        </div>

        {meta.unreadCount > 0 && (
          <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
            <CheckCheck className="h-4 w-4" />
            Marcar todas como lidas ({meta.unreadCount})
          </Button>
        )}
      </div>

      {error && (
        <Alert variant="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex items-center gap-2 border-b border-[#E4E5E1] pb-3">
            <Button
              variant={!unreadOnly ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setUnreadOnly(false);
                setPage(1);
              }}
            >
              Todas
            </Button>
            <Button
              variant={unreadOnly ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setUnreadOnly(true);
                setPage(1);
              }}
            >
              Não lidas {meta.unreadCount > 0 ? `(${meta.unreadCount})` : ''}
            </Button>
          </div>

          {loading ? (
            <div className="rounded-lg border border-[#E4E5E1] bg-white p-8 text-center text-sm text-[#5A626A]">
              Carregando notificações...
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="Nenhuma notificação encontrada"
              description={
                unreadOnly
                  ? 'Você não possui notificações pendentes de leitura.'
                  : 'As movimentações dos seus chamados aparecerão aqui.'
              }
            />
          ) : (
            <div className="divide-y divide-[#E4E5E1] overflow-hidden rounded-lg border border-[#E4E5E1] bg-white shadow-xs">
              {notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMarkAsRead(item)}
                  className={[
                    'flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#F6F7F5]',
                    !item.readAt ? 'bg-[#EBF5F2]/35' : '',
                  ].join(' ')}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.readAt && (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full bg-[#0F5C4D]"
                        />
                      )}
                      <p className="text-sm font-semibold text-[#14171A]">{item.title}</p>
                      {item.ticket?.protocol && (
                        <Badge variant="default" className="font-mono">
                          {item.ticket.protocol}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-[#5A626A]">{item.message}</p>
                  </div>
                  <time className="shrink-0 text-xs text-[#7C848D] tabular-nums">
                    {formatDateTime(item.createdAt)}
                  </time>
                </button>
              ))}
            </div>
          )}

          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            totalItems={meta.total}
            onPageChange={setPage}
          />
        </div>

        <aside className="lg:col-span-4">
          <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#14171A]">Preferências de Aviso</h2>
              <p className="mt-0.5 text-xs text-[#5A626A]">
                Escolha quais eventos geram notificações para sua conta.
              </p>
            </div>

            {prefFeedback && (
              <Alert variant="success" onClose={() => setPrefFeedback('')}>
                {prefFeedback}
              </Alert>
            )}

            {prefs && (
              <div className="space-y-3 border-t border-[#E4E5E1] pt-3">
                {PREF_ITEMS.map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between gap-3 text-sm text-[#14171A]"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[item.key])}
                      disabled={savingPref}
                      onChange={() => handleTogglePreference(item.key)}
                      className="h-4 w-4 rounded border-[#D5D7D2] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
