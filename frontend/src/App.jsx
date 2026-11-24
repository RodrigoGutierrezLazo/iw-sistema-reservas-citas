import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AppShell } from './components/layout/AppShell.jsx';
import { PageSkeleton } from './components/ui/Skeleton.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider, useTheme } from './context/ThemeContext.jsx';

const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const AgendaPage = lazy(() => import('./pages/AgendaPage.jsx'));
const BookingWizardPage = lazy(() => import('./pages/BookingWizardPage.jsx'));
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage.jsx'));
const ClientsPage = lazy(() => import('./pages/ClientsPage.jsx'));
const ProfessionalsPage = lazy(() => import('./pages/ProfessionalsPage.jsx'));
const ServicesPage = lazy(() => import('./pages/ServicesPage.jsx'));
const UsersRolesPage = lazy(() => import('./pages/UsersRolesPage.jsx'));

function DefaultLanding() {
  const { user, hasPermission } = useAuth();
  if (hasPermission('dashboard:read')) return <Navigate to="/dashboard" replace />;
  if (user?.role === 'cliente') return <Navigate to="/reservar" replace />;
  return <Navigate to="/agenda" replace />;
}

function ProtectedRoute({ anyOf = [], children }) {
  const { loading, authenticated, hasAnyPermission } = useAuth();
  if (loading) return <PageSkeleton />;
  if (!authenticated) return <Navigate to="/login" replace />;
  if (anyOf.length > 0 && !hasAnyPermission(...anyOf)) {
    return <DefaultLanding />;
  }
  return children;
}

function AppRoutes() {
  const { loading, authenticated } = useAuth();
  const { theme } = useTheme();

  if (loading) {
    return (
      <div style={{ padding: 'var(--space-2xl)' }}>
        <PageSkeleton />
      </div>
    );
  }

  return (
    <>
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={authenticated ? <AppShell /> : <Navigate to="/login" replace />}
          >
            <Route index element={<DefaultLanding />} />
            <Route
              path="dashboard"
              element={
                <ProtectedRoute anyOf={['dashboard:read']}>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="agenda"
              element={
                <ProtectedRoute anyOf={['appointments:read:all', 'appointments:read:own']}>
                  <AgendaPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="reservar"
              element={
                <ProtectedRoute anyOf={['appointments:create', 'appointments:create:own']}>
                  <BookingWizardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="citas"
              element={
                <ProtectedRoute anyOf={['appointments:read:all', 'appointments:read:own']}>
                  <AppointmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="clientes"
              element={
                <ProtectedRoute anyOf={['clients:read']}>
                  <ClientsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="profesionales"
              element={
                <ProtectedRoute anyOf={['professionals:manage', 'schedules:manage']}>
                  <ProfessionalsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="servicios"
              element={
                <ProtectedRoute anyOf={['services:read']}>
                  <ServicesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="usuarios-rbac"
              element={
                <ProtectedRoute anyOf={['users:manage', 'roles:manage']}>
                  <UsersRolesPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<DefaultLanding />} />
          </Route>
          <Route path="*" element={<Navigate to={authenticated ? '/' : '/login'} replace />} />
        </Routes>
      </Suspense>

      <ToastContainer
        position="bottom-right"
        autoClose={3200}
        newestOnTop
        theme={theme === 'dark' ? 'dark' : 'light'}
      />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
