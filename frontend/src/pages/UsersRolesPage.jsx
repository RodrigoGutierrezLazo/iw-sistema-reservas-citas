import { Plus, Power, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { NativeDialog } from '../components/ui/NativeDialog.jsx';
import { ResponsiveTable } from '../components/ui/ResponsiveTable.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { notifyError, notifySuccess } from '../utils/alerts.js';
import { ROLE_LABELS, shortUuid } from '../utils/formatters.js';

export default function UsersRolesPage() {
  const { organization, refreshMe } = useAuth();
  const [users, setUsers] = useState([]);
  const [rolesData, setRolesData] = useState({ roles: [], catalog: [] });
  const [selectedRole, setSelectedRole] = useState('recepcionista');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'recepcionista',
    password: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = `Usuarios y RBAC | ${organization?.name || 'AgendaSaaS'}`;
  }, [organization]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, rRes] = await Promise.all([api.get('/users'), api.get('/roles')]);
      setUsers(uRes.data || []);
      setRolesData(rRes.data || { roles: [], catalog: [] });
    } catch (err) {
      notifyError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/users', form);
      notifySuccess('Cuenta creada dentro de la organización');
      setCreateOpen(false);
      setForm({ name: '', email: '', phone: '', role: 'recepcionista', password: '' });
      await loadAll();
    } catch (err) {
      notifyError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const changeUserRole = async (uuid, role) => {
    try {
      await api.patch(`/users/${uuid}/role`, { role });
      notifySuccess('Rol asignado correctamente');
      await loadAll();
    } catch (err) {
      notifyError(err.message);
    }
  };

  const toggleUserActive = async (userRow) => {
    try {
      await api.patch(`/users/${userRow.uuid}/status`, { active: !userRow.active });
      notifySuccess(userRow.active ? 'Cuenta desactivada' : 'Cuenta reactivada');
      await loadAll();
    } catch (err) {
      notifyError(err.message);
    }
  };

  const activePolicy = rolesData.roles.find((r) => r.role === selectedRole);
  const currentPermissions = new Set(activePolicy?.permissions || []);

  const togglePermission = async (perm) => {
    const next = new Set(currentPermissions);
    if (next.has(perm)) next.delete(perm);
    else next.add(perm);

    try {
      await api.put(`/roles/${selectedRole}/permissions`, { permissions: [...next] });
      notifySuccess(`Permisos actualizados para ${ROLE_LABELS[selectedRole]}`);
      await Promise.all([loadAll(), refreshMe()]);
    } catch (err) {
      notifyError(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-xl)' }}>
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-eyebrow">Seguridad centralizada RBAC · {organization?.name}</span>
          <h1>Usuarios y Permisos por Perfil</h1>
          <p className="page-subtitle">
            Gestiona las cuentas del inquilino y configura permisos granulares evaluados en rutas y servicios.
          </p>
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} aria-hidden="true" />
            Nueva cuenta
          </button>
        </div>
      </header>

      {loading ? (
        <p style={{ color: 'var(--ink-muted)' }}>Cargando cuentas y matriz RBAC...</p>
      ) : (
        <>
          <ResponsiveTable
            caption="Cuentas registradas en la organización"
            rowKey={(r) => r.uuid}
            rows={users}
            columns={[
              {
                key: 'name',
                label: 'Usuario',
                render: (r) => (
                  <div>
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    <span className="uuid-chip">{shortUuid(r.uuid)}</span>
                  </div>
                ),
              },
              { key: 'email', label: 'Correo' },
              {
                key: 'role',
                label: 'Rol asignado',
                render: (r) => (
                  <select
                    aria-label={`Rol de ${r.name}`}
                    className="field-control"
                    style={{ minHeight: 38, padding: '0.25rem 0.5rem', width: 'auto' }}
                    value={r.role}
                    onChange={(e) => changeUserRole(r.uuid, e.target.value)}
                  >
                    <option value="admin">Administrador</option>
                    <option value="recepcionista">Recepcionista</option>
                    <option value="profesional">Profesional</option>
                    <option value="cliente">Cliente</option>
                  </select>
                ),
              },
              {
                key: 'active',
                label: 'Estado',
                render: (r) => (
                  <span className={`status-badge ${r.active ? 'status-confirmada' : 'status-cancelada'}`}>
                    {r.active ? 'Activo' : 'Inactivo'}
                  </span>
                ),
              },
              {
                key: 'actions',
                label: 'Acción',
                render: (r) => (
                  <button
                    type="button"
                    className={`btn btn-sm ${r.active ? 'btn-danger' : 'btn-primary'}`}
                    onClick={() => toggleUserActive(r)}
                  >
                    <Power size={14} aria-hidden="true" />
                    {r.active ? 'Desactivar' : 'Activar'}
                  </button>
                ),
              },
            ]}
          />

          <section className="surface-panel" style={{ padding: 'var(--space-lg)', display: 'grid', gap: 'var(--space-md)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-md)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                <ShieldCheck size={20} aria-hidden="true" style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h2 style={{ fontSize: 'var(--text-lg)' }}>Matriz de permisos por rol</h2>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                    Cada cambio actualiza la política central en MongoDB y se aplica en la capa de servicios.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
                {['admin', 'recepcionista', 'profesional', 'cliente'].map((role) => (
                  <button
                    key={role}
                    type="button"
                    className={`btn btn-sm ${selectedRole === role ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setSelectedRole(role)}
                  >
                    {ROLE_LABELS[role]}
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gap: 'var(--space-sm)',
                gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
              }}
            >
              {rolesData.catalog.map((perm) => {
                const checked = currentPermissions.has(perm);
                const locked = !activePolicy?.assignable?.includes(perm) ||
                  (selectedRole === 'admin' && (perm === 'roles:manage' || perm === 'users:manage'));
                return (
                  <label
                    key={perm}
                    className="surface-subtle"
                    style={{
                      padding: 'var(--space-sm) var(--space-md)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-sm)',
                      cursor: locked ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={locked}
                      onChange={() => togglePermission(perm)}
                    />
                    <code className="mono" style={{ fontSize: 'var(--text-xs)' }}>
                      {perm}
                    </code>
                  </label>
                );
              })}
            </div>
          </section>
        </>
      )}

      <NativeDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Crear cuenta en la organización"
      >
        <form className="form-stack" onSubmit={handleCreateUser}>
          <div className="field">
            <label htmlFor="usr-name" className="field-label">
              Nombre completo
            </label>
            <input
              id="usr-name"
              type="text"
              className="field-control"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="usr-email" className="field-label">
                Correo electrónico
              </label>
              <input
                id="usr-email"
                type="email"
                className="field-control"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="usr-phone" className="field-label">
                Teléfono
              </label>
              <input
                id="usr-phone"
                type="tel"
                className="field-control"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="usr-role" className="field-label">
                Rol
              </label>
              <select
                id="usr-role"
                className="field-control"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              >
                <option value="admin">Administrador</option>
                <option value="recepcionista">Recepcionista</option>
                <option value="profesional">Profesional</option>
                <option value="cliente">Cliente</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="usr-pass" className="field-label">
                Contraseña (mín. 8)
              </label>
              <input
                id="usr-pass"
                type="password"
                className="field-control"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                minLength={8}
                required
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creando...' : 'Crear cuenta'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
