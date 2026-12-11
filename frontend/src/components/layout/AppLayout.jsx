import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Ticket,
  Plus,
  LayoutDashboard,
  Users,
  Settings,
  FileText,
  LogOut,
  Menu,
  X,
  Headset,
  Bell,
  BookOpen,
  Laptop,
  Star,
  BarChart3,
  Zap,
  Search,
  KeyRound,
  Activity,
  AlertTriangle,
  CalendarClock,
  Tv,
} from 'lucide-react';
import { ThemeSwitcher } from '../ui/ThemeSwitcher.jsx';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { ROLE_LABELS, ROLE_VARIANTS } from '../../utils/labels.js';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { NotificationBell } from './NotificationBell.jsx';
import { CommandPalette } from './CommandPalette.jsx';

function getPageContext(pathname) {
  if (pathname.startsWith('/tickets/new')) return 'Abertura de Chamado';
  if (pathname.startsWith('/tickets/')) return 'Detalhe do Chamado';
  if (pathname.startsWith('/tickets')) return 'Central de Chamados';
  if (pathname.startsWith('/kb')) return 'Base de Conhecimento';
  if (pathname.startsWith('/assets')) return 'Ativos de TI';
  if (pathname.startsWith('/status')) return 'Status dos Serviços';
  if (pathname.startsWith('/problems')) return 'Problemas ITIL';
  if (pathname.startsWith('/changes')) return 'Mudanças ITIL';
  if (pathname.startsWith('/wallboard')) return 'Wallboard (TV)';
  if (pathname.startsWith('/security')) return 'Segurança e 2FA';
  if (pathname.startsWith('/notifications')) return 'Notificações';
  if (pathname.startsWith('/admin/dashboard')) return 'Painel Executivo';
  if (pathname.startsWith('/admin/users')) return 'Usuários e Técnicos';
  if (pathname.startsWith('/admin/settings')) return 'Categorias, SLA e Modelos';
  if (pathname.startsWith('/admin/ratings')) return 'Avaliações (CSAT)';
  if (pathname.startsWith('/admin/reports')) return 'Relatórios e Exportação';
  if (pathname.startsWith('/admin/automations')) return 'Automações';
  if (pathname.startsWith('/admin/audit')) return 'Trilha de Auditoria';
  return 'SupportDesk';
}

export function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const token = apiClient.getAccessToken();
    if (!user || !token || typeof window.EventSource === 'undefined') {
      setLiveConnected(false);
      return undefined;
    }

    const baseUrl = apiClient.getBaseUrl();
    const streamUrl = `${baseUrl}/events/stream?token=${encodeURIComponent(token)}`;
    const source = new EventSource(streamUrl);

    source.addEventListener('connected', () => setLiveConnected(true));
    source.addEventListener('notification', (ev) => {
      try {
        const detail = JSON.parse(ev.data);
        window.dispatchEvent(new CustomEvent('supportdesk:notification', { detail }));
      } catch {
        window.dispatchEvent(new CustomEvent('supportdesk:notification'));
      }
    });
    source.addEventListener('ticket_updated', (ev) => {
      try {
        const detail = JSON.parse(ev.data);
        window.dispatchEvent(new CustomEvent('supportdesk:ticket_updated', { detail }));
      } catch {
        window.dispatchEvent(new CustomEvent('supportdesk:ticket_updated'));
      }
    });
    source.onerror = () => {
      setLiveConnected(false);
    };

    return () => {
      setLiveConnected(false);
      source.close();
    };
  }, [user]);

  const isAdmin = user?.role === 'ADMIN';
  const isEmployee = user?.role === 'EMPLOYEE';
  const sectionTitle = getPageContext(location.pathname);

  const operationItems = [
    {
      to: '/tickets',
      label: isEmployee ? 'Meus Chamados' : 'Chamados',
      icon: Ticket,
      end: true,
    },
    {
      to: '/tickets/new',
      label: 'Novo Chamado',
      icon: Plus,
    },
    {
      to: '/kb',
      label: 'Base de Conhecimento',
      icon: BookOpen,
    },
    {
      to: '/assets',
      label: isEmployee ? 'Meus Equipamentos' : 'Ativos de TI',
      icon: Laptop,
    },
    {
      to: '/status',
      label: 'Status dos Serviços',
      icon: Activity,
    },
    ...(!isEmployee
      ? [
          {
            to: '/problems',
            label: 'Problemas ITIL',
            icon: AlertTriangle,
          },
          {
            to: '/changes',
            label: 'Mudanças ITIL',
            icon: CalendarClock,
          },
          {
            to: '/wallboard',
            label: 'Wallboard (TV)',
            icon: Tv,
          },
        ]
      : []),
    {
      to: '/notifications',
      label: 'Notificações',
      icon: Bell,
    },
  ];

  const adminItems = isAdmin
    ? [
        {
          to: '/admin/dashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
        },
        {
          to: '/admin/users',
          label: 'Usuários',
          icon: Users,
        },
        {
          to: '/admin/settings',
          label: 'Configurações',
          icon: Settings,
        },
        {
          to: '/admin/ratings',
          label: 'Avaliações',
          icon: Star,
        },
        {
          to: '/admin/reports',
          label: 'Relatórios',
          icon: BarChart3,
        },
        {
          to: '/admin/automations',
          label: 'Automações',
          icon: Zap,
        },
        {
          to: '/admin/audit',
          label: 'Auditoria',
          icon: FileText,
        },
      ]
    : [];

  async function handleLogout() {
    try {
      await logout();
    } catch {
      // Clear local session regardless of network errors
    }
    navigate('/login', { replace: true });
  }

  function renderNavGroup(title, items) {
    if (items.length === 0) return null;

    return (
      <div className="space-y-1">
        <p className="px-3 pb-1 text-[11px] font-medium text-[#8BB3A8]">
          {title}
        </p>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                [
                  'relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-150',
                  isActive
                    ? 'bg-white/12 font-semibold text-white'
                    : 'font-medium text-[#B8D1CA] hover:bg-white/6 hover:text-white',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-2 left-0 w-0.5 rounded-r bg-[#5CE0BA]"
                    />
                  )}
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F5F2] text-[#11161A]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#11161A]/45 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={[
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[#081F1A] bg-[#0B2822] text-white transition-transform duration-200 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5CE0BA]/15 text-[#5CE0BA] ring-1 ring-[#5CE0BA]/30">
              <Headset className="h-4 w-4" />
            </div>
            <div className="leading-none">
              <span className="block text-sm font-bold tracking-tight text-white">
                SupportDesk
              </span>
              <span className="mt-0.5 block text-[10px] font-medium text-[#8BB3A8]">
                Service Management
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fechar menu"
            className="rounded-md p-1 text-[#B8D1CA] hover:bg-white/10 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav
          className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
          aria-label="Navegação principal"
        >
          {renderNavGroup('Operação', operationItems)}
          {renderNavGroup('Administração', adminItems)}
        </nav>

        {user && (
          <div className="border-t border-white/10 bg-[#081F1A]/80 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{user.name}</p>
                <p className="truncate text-xs text-[#8BB3A8]">{user.email}</p>
              </div>
              <Badge variant={ROLE_VARIANTS[user.role] || 'default'}>
                {ROLE_LABELS[user.role] || user.role}
              </Badge>
            </div>
            <div className="mt-3 flex gap-2">
              <Link
                to="/security"
                onClick={() => setSidebarOpen(false)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[#D7E8E3] transition-colors hover:bg-white/10"
              >
                <KeyRound className="h-3.5 w-3.5" />
                2FA
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[#D7E8E3] transition-colors hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair
              </button>
            </div>
          </div>
        )}
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E2E4DF] bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menu"
              className="rounded-md p-1.5 text-[#5A626A] hover:bg-[#F4F5F2] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden font-medium text-[#7C848D] sm:inline">SupportDesk</span>
              <span className="hidden text-[#D5D7D2] sm:inline">/</span>
              <span className="font-semibold text-[#11161A]">{sectionTitle}</span>
              {liveConnected && (
                <span
                  title="Atualizações em tempo real conectadas"
                  className="hidden items-center gap-1 rounded-full bg-[#EBF5F2] px-2 py-0.5 text-[11px] font-medium text-[#0D5245] sm:inline-flex"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#12B76A]" />
                  Ao vivo
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-[#E2E4DF] bg-[#F4F5F2] px-2.5 py-1.5 text-xs text-[#57606A] transition-colors hover:border-[#C7CBC4] hover:text-[#11161A]"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Busca rápida</span>
              <kbd className="hidden rounded border border-[#D4D6D0] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#6E7781] sm:inline">
                Ctrl K
              </kbd>
            </button>
            <ThemeSwitcher compact />
            <NotificationBell />
            {location.pathname !== '/tickets/new' && (
              <Link to="/tickets/new">
                <Button size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Novo Chamado</span>
                </Button>
              </Link>
            )}
          </div>
        </header>

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
}
