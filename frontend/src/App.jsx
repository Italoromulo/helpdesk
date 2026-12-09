import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import { ProtectedRoute } from './components/layout/ProtectedRoute.jsx';
import { AppLayout } from './components/layout/AppLayout.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import RegisterPage from './features/auth/RegisterPage.jsx';
import ForgotPasswordPage from './features/auth/ForgotPasswordPage.jsx';
import ResetPasswordPage from './features/auth/ResetPasswordPage.jsx';
import { getHomeRouteForUser } from './features/auth/authUtils.js';

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={getHomeRouteForUser(user)} replace />;
}

function PlaceholderPage({ title, description }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<HomeRedirect />} />
              <Route
                path="/tickets"
                element={
                  <PlaceholderPage
                    title="Chamados"
                    description="Lista e acompanhamento de chamados."
                  />
                }
              />
              <Route
                path="/tickets/new"
                element={
                  <PlaceholderPage
                    title="Novo Chamado"
                    description="Abertura de novo chamado de suporte."
                  />
                }
              />
              <Route path="/dashboard" element={<Navigate to="/admin/dashboard" replace />} />

              <Route element={<ProtectedRoute roles={['ADMIN']} />}>
                <Route
                  path="/admin/dashboard"
                  element={
                    <PlaceholderPage
                      title="Dashboard"
                      description="Indicadores e métricas de atendimento."
                    />
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <PlaceholderPage
                      title="Usuários"
                      description="Gestão de usuários e permissões."
                    />
                  }
                />
                <Route
                  path="/admin/settings"
                  element={
                    <PlaceholderPage
                      title="Configurações"
                      description="Departamentos e categorias de atendimento."
                    />
                  }
                />
                <Route
                  path="/admin/audit"
                  element={
                    <PlaceholderPage
                      title="Auditoria"
                      description="Registro de atividades do sistema."
                    />
                  }
                />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
