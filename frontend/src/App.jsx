import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  applyFontScale,
  applyTheme,
  getInitialFontScale,
  getInitialTheme,
} from './utils/theme.js';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import { ProtectedRoute } from './components/layout/ProtectedRoute.jsx';
import { AppLayout } from './components/layout/AppLayout.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import RegisterPage from './features/auth/RegisterPage.jsx';
import ForgotPasswordPage from './features/auth/ForgotPasswordPage.jsx';
import ResetPasswordPage from './features/auth/ResetPasswordPage.jsx';
import { getHomeRouteForUser } from './features/auth/authUtils.js';
import TicketListPage from './features/tickets/TicketListPage.jsx';
import NewTicketPage from './features/tickets/NewTicketPage.jsx';
import TicketDetailPage from './features/tickets/TicketDetailPage.jsx';
import DashboardPage from './features/dashboard/DashboardPage.jsx';
import UsersPage from './features/admin/UsersPage.jsx';
import CategoriesDepartmentsPage from './features/admin/CategoriesDepartmentsPage.jsx';
import AuditLogsPage from './features/admin/AuditLogsPage.jsx';
import AutomationsPage from './features/admin/AutomationsPage.jsx';
import RatingsPage from './features/admin/RatingsPage.jsx';
import ReportsPage from './features/admin/ReportsPage.jsx';
import NotificationsPage from './features/notifications/NotificationsPage.jsx';
import KnowledgeBasePage from './features/kb/KnowledgeBasePage.jsx';
import AssetsPage from './features/assets/AssetsPage.jsx';
import SecurityPage from './features/auth/SecurityPage.jsx';
import StatusPage from './features/services/StatusPage.jsx';
import ProblemsPage from './features/problems/ProblemsPage.jsx';
import ChangesPage from './features/changes/ChangesPage.jsx';
import WallboardPage from './features/dashboard/WallboardPage.jsx';

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={getHomeRouteForUser(user)} replace />;
}

export default function App() {
  useEffect(() => {
    applyTheme(getInitialTheme());
    applyFontScale(getInitialFontScale());
  }, []);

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
              <Route path="/tickets" element={<TicketListPage />} />
              <Route path="/tickets/new" element={<NewTicketPage />} />
              <Route path="/tickets/:id" element={<TicketDetailPage />} />
              <Route path="/kb" element={<KnowledgeBasePage />} />
              <Route path="/assets" element={<AssetsPage />} />
              <Route path="/status" element={<StatusPage />} />
              <Route path="/security" element={<SecurityPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/dashboard" element={<Navigate to="/admin/dashboard" replace />} />

              <Route element={<ProtectedRoute roles={['TECHNICIAN', 'ADMIN']} />}>
                <Route path="/problems" element={<ProblemsPage />} />
                <Route path="/changes" element={<ChangesPage />} />
                <Route path="/wallboard" element={<WallboardPage />} />
              </Route>

              <Route element={<ProtectedRoute roles={['ADMIN']} />}>
                <Route path="/admin/dashboard" element={<DashboardPage />} />
                <Route path="/admin/users" element={<UsersPage />} />
                <Route path="/admin/settings" element={<CategoriesDepartmentsPage />} />
                <Route path="/admin/ratings" element={<RatingsPage />} />
                <Route path="/admin/reports" element={<ReportsPage />} />
                <Route path="/admin/automations" element={<AutomationsPage />} />
                <Route path="/admin/audit" element={<AuditLogsPage />} />
                <Route path="/admin/audit-logs" element={<Navigate to="/admin/audit" replace />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
