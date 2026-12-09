import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';

export function ProtectedRoute({ roles, children }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-sm text-slate-600"
      >
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent"
          />
          <span>Carregando sessão...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (Array.isArray(roles) && roles.length > 0 && !roles.includes(user.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-rose-600">
            Erro 403
          </p>
          <h1 className="mt-1 text-lg font-semibold text-slate-900">Acesso Negado</h1>
          <p className="mt-1 text-sm text-slate-500">
            Você não tem permissão para acessar esta página.
          </p>
          <Link
            to="/tickets"
            className="mt-5 inline-flex h-9 items-center justify-center rounded-md bg-indigo-600 px-4 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
          >
            Voltar para Chamados
          </Link>
        </div>
      </div>
    );
  }

  return children || <Outlet />;
}
