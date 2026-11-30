import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AppShell } from './components/layout/AppShell.jsx';
import { EmptyState } from './components/ui/EmptyState.jsx';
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

const privatePages = [
  { path: 'dashboard', Page: DashboardPage, permissions: ['dashboard:read'] },
  { path: 'agenda', Page: AgendaPage, permissions: ['appointments:read:all', 'appointments:read:own'] },
  { path: 'reservar', Page: BookingWizardPage, permissions: ['appointments:create', 'appointments:create:own'] },
  { path: 'citas', Page: AppointmentsPage, permissions: ['appointments:read:all', 'appointments:read:own'] },
  { path: 'clientes', Page: ClientsPage, permissions: ['clients:read'] },
  { path: 'profesionales', Page: ProfessionalsPage, permissions: ['professionals:manage', 'schedules:manage'] },
  { path: 'servicios', Page: ServicesPage, permissions: ['services:read'] },
  { path: 'usuarios-rbac', Page: UsersRolesPage, permissions: ['users:manage', 'roles:manage'] },
];

function DefaultLanding() {
  const { user, hasAnyPermission, hasPermission } = useAuth();
  if (hasPermission('dashboard:read')) return <Navigate to="/dashboard" replace />;
  if (user?.role === 'cliente' && hasAnyPermission('appointments:create', 'appointments:create:own')) {
    return <Navigate to="/reservar" replace />;
  }
  const page = privatePages.find(({ permissions, path }) =>
    !(user?.role === 'cliente' && path === 'agenda') && hasAnyPermission(...permissions),
  );
  return <Navigate to={page ? `/${page.path}` : '/sin-acceso'} replace />;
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
  const { loading, authenticated, user, organization } = useAuth();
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
            element={authenticated ? <AppShell key={`${organization.uuid}:${user.uuid}`} /> : <Navigate to="/login" replace />}
          >
            <Route index element={<DefaultLanding />} />
            {privatePages.map(({ path, Page, permissions }) => (
              <Route
                key={path}
                path={path}
                element={<ProtectedRoute anyOf={permissions}><Page /></ProtectedRoute>}
              />
            ))}
            <Route
              path="sin-acceso"
              element={<EmptyState title="Sin módulos asignados" description="Contacta al administrador de tu organización." />}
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
