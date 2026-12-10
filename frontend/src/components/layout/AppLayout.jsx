import { useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { ROLE_LABELS, ROLE_VARIANTS } from '../../utils/labels.js';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { NotificationBell } from './NotificationBell.jsx';

function getPageContext(pathname) {
  if (pathname.startsWith('/tickets/new')) return 'Abertura de Chamado';
  if (pathname.startsWith('/tickets/')) return 'Detalhe do Chamado';
  if (pathname.startsWith('/tickets')) return 'Central de Chamados';
  if (pathname.startsWith('/kb')) return 'Base de Conhecimento';
  if (pathname.startsWith('/assets')) return 'Ativos de TI';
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
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#7C848D]">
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
                  'relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors duration-150',
                  isActive
                    ? 'bg-[#EBF5F2] font-semibold text-[#0B463B]'
                    : 'font-medium text-[#5A626A] hover:bg-[#F6F7F5] hover:text-[#14171A]',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-1.5 left-0 w-0.5 rounded-r bg-[#0F5C4D]"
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
    <div className="min-h-screen bg-[#F6F7F5] text-[#14171A]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#14171A]/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={[
          'fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-[#E4E5E1] bg-white transition-transform duration-200 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#E4E5E1] px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F5C4D] text-white">
              <Headset className="h-4 w-4" />
            </div>
            <div className="leading-none">
              <span className="block text-sm font-bold tracking-tight text-[#14171A]">
                SupportDesk
              </span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-wider text-[#7C848D]">
                IT Service Desk
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fechar menu"
            className="rounded-md p-1 text-[#5A626A] hover:bg-[#F6F7F5] lg:hidden"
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
          <div className="border-t border-[#E4E5E1] bg-[#F6F7F5]/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#14171A]">{user.name}</p>
                <p className="truncate text-xs text-[#5A626A]">{user.email}</p>
              </div>
              <Badge variant={ROLE_VARIANTS[user.role] || 'default'}>
                {ROLE_LABELS[user.role] || user.role}
              </Badge>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleLogout}
              className="mt-3 w-full justify-center"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </Button>
          </div>
        )}
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E4E5E1] bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menu"
              className="rounded-md p-1.5 text-[#5A626A] hover:bg-[#F6F7F5] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden font-medium text-[#7C848D] sm:inline">SupportDesk</span>
              <span className="hidden text-[#D5D7D2] sm:inline">/</span>
              <span className="font-semibold text-[#14171A]">{sectionTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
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

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
}
