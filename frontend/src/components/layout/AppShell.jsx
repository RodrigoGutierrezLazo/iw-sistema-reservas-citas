import {
  Bell,
  BriefcaseMedical,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { ROLE_LABELS, shortUuid } from '../../utils/formatters.js';
import { NotificationDrawer } from './NotificationDrawer.jsx';

export function AppShell() {
  const { user, organization, hasPermission, hasAnyPermission, logout, unreadNotifications } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const menuButton = useRef(null);
  const closeMenuButton = useRef(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const trigger = menuButton.current;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    closeMenuButton.current?.focus();
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      trigger?.focus();
    };
  }, [mobileMenuOpen]);

  const navItems = [
    {
      to: '/dashboard',
      label: 'Panel Analítico',
      icon: LayoutDashboard,
      visible: hasPermission('dashboard:read'),
    },
    {
      to: '/agenda',
      label: 'Agenda Interactiva',
      icon: CalendarDays,
      visible: hasAnyPermission('appointments:read:all', 'appointments:read:own') && user?.role !== 'cliente',
    },
    {
      to: '/reservar',
      label: 'Reservar Cita',
      icon: CalendarPlus,
      visible: hasAnyPermission('appointments:create', 'appointments:create:own'),
    },
    {
      to: '/citas',
      label: user?.role === 'cliente' ? 'Mis Citas' : 'Gestión de Citas',
      icon: ClipboardList,
      visible: hasAnyPermission('appointments:read:all', 'appointments:read:own'),
    },
    {
      to: '/clientes',
      label: 'Clientes',
      icon: Users,
      visible: hasPermission('clients:read') && user?.role !== 'profesional',
    },
    {
      to: '/profesionales',
      label: 'Profesionales y Turnos',
      icon: UserCheck,
      visible: hasPermission('professionals:manage') || hasPermission('schedules:manage'),
    },
    {
      to: '/servicios',
      label: 'Servicios',
      icon: BriefcaseMedical,
      visible: hasPermission('services:read') && user?.role !== 'profesional',
    },
    {
      to: '/usuarios-rbac',
      label: 'Usuarios y RBAC',
      icon: ShieldCheck,
      visible: hasPermission('users:manage') || hasPermission('roles:manage'),
    },
  ].filter((item) => item.visible);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Saltar al contenido principal
      </a>

      {mobileMenuOpen ? (
        <div
          className="drawer-backdrop"
          style={{ justifyContent: 'flex-start' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        />
      ) : null}

      <aside id="main-navigation" className={`app-sidebar${mobileMenuOpen ? ' mobile-open' : ''}`} aria-label="Navegación lateral">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="brand-mark">
            <div className="brand-emblem" aria-hidden="true">
              <CalendarDays size={20} />
            </div>
            <div>
              <div className="brand-title">AgendaSaaS</div>
              <div className="brand-sub">Grupo G0208 · MERN</div>
            </div>
          </div>
          {mobileMenuOpen ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Cerrar menú"
              ref={closeMenuButton}
              onClick={() => setMobileMenuOpen(false)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="tenant-context-box">
          <span className="tenant-context-label">Organización activa (Tenant)</span>
          <span className="tenant-context-name">{organization?.name}</span>
          <span className="tenant-context-meta">
            {organization?.industry} · {organization?.currency} ·{' '}
            <span className="mono">{shortUuid(organization?.uuid)}</span>
          </span>
        </div>

        <nav aria-label="Principal">
          <ul className="nav-list">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className="nav-link"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="sidebar-footer">
          <div style={{ display: 'grid', gap: '2px' }}>
            <strong style={{ fontSize: 'var(--text-sm)' }}>{user?.name}</strong>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-secondary)' }}>
              Perfil: <strong>{ROLE_LABELS[user?.role] || user?.role}</strong>
            </span>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>{user?.email}</span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={logout}>
            <LogOut size={16} aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      <div className="app-main-wrap">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-sm mobile-menu-btn"
              aria-label="Abrir menú de navegación"
              aria-controls="main-navigation"
              aria-expanded={mobileMenuOpen}
              ref={menuButton}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={18} aria-hidden="true" />
              <span className="topbar-btn-label">Menú</span>
            </button>
            <div className="topbar-org">
              <span className="topbar-org-name">{organization?.name}</span>
              <span className="uuid-chip topbar-role-chip">{ROLE_LABELS[user?.role] || user?.role}</span>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
            >
              {theme === 'light' ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
              <span className="topbar-btn-label">{theme === 'light' ? 'Oscuro' : 'Claro'}</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label={`Notificaciones (${unreadNotifications} sin leer)`}
              onClick={() => setNotifOpen(true)}
            >
              <Bell size={16} aria-hidden="true" />
              <span className="topbar-btn-label">Avisos</span>
              {unreadNotifications > 0 ? (
                <span
                  style={{
                    minWidth: 20,
                    height: 20,
                    padding: '0 6px',
                    borderRadius: 'var(--radius-pill)',
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--on-accent)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    display: 'inline-grid',
                    placeItems: 'center',
                  }}
                >
                  {unreadNotifications}
                </span>
              ) : null}
            </button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="app-content">
          <Outlet />
        </main>
      </div>

      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
