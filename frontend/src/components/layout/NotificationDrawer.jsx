import { Bell, CheckCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { notifyError, notifySuccess } from '../../utils/alerts.js';
import { formatDateTime } from '../../utils/formatters.js';

export function NotificationDrawer({ open, onClose }) {
  const { organization, setUnreadNotifications } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications');
      setItems(res.data.items || []);
      setUnreadNotifications(res.data.unreadCount || 0);
    } catch (err) {
      notifyError(err.message);
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotifications]);

  useEffect(() => {
    if (open) {
      loadNotifications();
    }
  }, [open, loadNotifications]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const markOne = async (uuid) => {
    try {
      await api.patch(`/notifications/${uuid}/read`, {});
      await loadNotifications();
    } catch (err) {
      notifyError(err.message);
    }
  };

  const markAll = async () => {
    try {
      await api.patch('/notifications/read-all', {});
      notifySuccess('Todas las notificaciones marcadas como leídas');
      await loadNotifications();
    } catch (err) {
      notifyError(err.message);
    }
  };

  const tz = organization?.timezone || 'America/Lima';

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer-panel" aria-label="Bandeja de notificaciones">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'var(--space-md) var(--space-lg)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <Bell size={18} aria-hidden="true" />
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Notificaciones</h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Cerrar bandeja de notificaciones"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div
          style={{
            padding: 'var(--space-sm) var(--space-lg)',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
            Avisos persistentes de tus citas
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={markAll}>
            <CheckCheck size={15} aria-hidden="true" />
            Marcar todo leído
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-md)', display: 'grid', gap: 'var(--space-sm)', alignContent: 'start' }}>
          {loading ? (
            <p style={{ color: 'var(--ink-muted)', fontSize: 'var(--text-sm)' }}>Cargando avisos...</p>
          ) : items.length === 0 ? (
            <p style={{ color: 'var(--ink-muted)', fontSize: 'var(--text-sm)', padding: 'var(--space-lg)' }}>
              Aún no tienes notificaciones registradas.
            </p>
          ) : (
            items.map((item) => (
              <article
                key={item.uuid}
                className="surface-panel"
                style={{
                  padding: 'var(--space-md)',
                  backgroundColor: item.read ? 'var(--surface-elevated)' : 'var(--accent-primary-soft)',
                  display: 'grid',
                  gap: 'var(--space-xs)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)', alignItems: 'start' }}>
                  <strong style={{ fontSize: 'var(--text-sm)' }}>{item.title}</strong>
                  {!item.read ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => markOne(item.uuid)}
                    >
                      Leída
                    </button>
                  ) : null}
                </div>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-secondary)' }}>{item.message}</p>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  {formatDateTime(item.createdAt, tz)}
                </span>
              </article>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
