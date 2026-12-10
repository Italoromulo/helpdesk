import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { formatDateTime } from '../../features/tickets/ticketUtils.js';

export function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await apiClient.get('/notifications/unread-count');
      if (typeof res?.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // Non-blocking polling
    }
  }, []);

  const fetchRecent = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/notifications?limit=8');
      setItems(res?.data || []);
      if (typeof res?.meta?.unreadCount === 'number') {
        setUnreadCount(res.meta.unreadCount);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const timer = setInterval(fetchUnreadCount, 30000);
    const onFocus = () => fetchUnreadCount();
    const onRealtimeNotification = () => {
      fetchUnreadCount();
      if (open) fetchRecent();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('supportdesk:notification', onRealtimeNotification);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('supportdesk:notification', onRealtimeNotification);
    };
  }, [fetchUnreadCount, fetchRecent, open]);

  useEffect(() => {
    if (!open) return undefined;
    fetchRecent();

    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open, fetchRecent]);

  async function handleItemClick(notif) {
    setOpen(false);
    if (!notif.readAt) {
      try {
        await apiClient.patch(`/notifications/${notif.id}/read`);
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // Non-blocking
      }
    }
    if (notif.ticketId) {
      navigate(`/tickets/${notif.ticketId}`);
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiClient.post('/notifications/read-all');
      setUnreadCount(0);
      setItems((prev) =>
        prev.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() }))
      );
    } catch {
      // Non-blocking
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Notificações"
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E4E5E1] bg-white text-[#5A626A] transition-colors hover:bg-[#F6F7F5] hover:text-[#14171A]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0F5C4D] px-1 text-[10px] font-semibold text-white tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Central de notificações"
          className="absolute right-0 z-40 mt-2 w-80 rounded-lg border border-[#E4E5E1] bg-white shadow-panel sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-[#E4E5E1] px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5A626A]">
              Notificações {unreadCount > 0 ? `(${unreadCount})` : ''}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5C4D] hover:text-[#0B463B]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar todas como lidas
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#E4E5E1]">
            {loading && items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#5A626A]">
                Carregando notificações...
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#5A626A]">
                Nenhuma notificação até o momento.
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={[
                    'flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[#F6F7F5]',
                    !item.readAt ? 'bg-[#EBF5F2]/40' : '',
                  ].join(' ')}
                >
                  <span
                    aria-hidden="true"
                    className={[
                      'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                      !item.readAt ? 'bg-[#0F5C4D]' : 'bg-transparent',
                    ].join(' ')}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#14171A]">{item.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#5A626A]">{item.message}</p>
                    <time className="mt-1 block text-[11px] text-[#7C848D] tabular-nums">
                      {formatDateTime(item.createdAt)}
                    </time>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-[#E4E5E1] bg-[#F6F7F5]/60 px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-[#0F5C4D] hover:text-[#0B463B]"
            >
              Ver histórico completo e preferências
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
