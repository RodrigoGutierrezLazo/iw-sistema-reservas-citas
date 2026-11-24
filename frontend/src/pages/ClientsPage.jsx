import { Edit3, Plus, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import validator from 'validator';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { NativeDialog } from '../components/ui/NativeDialog.jsx';
import { ResponsiveTable } from '../components/ui/ResponsiveTable.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useFormValidation } from '../hooks/useFormValidation.js';
import { api } from '../services/api.js';
import { confirmAction, notifyError, notifySuccess } from '../utils/alerts.js';
import { shortUuid } from '../utils/formatters.js';

export default function ClientsPage() {
  const { organization, hasPermission } = useAuth();
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const { validateAndFocus } = useFormValidation(formRef);

  useEffect(() => {
    document.title = `Clientes | ${organization?.name || 'AgendaSaaS'}`;
  }, [organization]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 280);
    return () => clearTimeout(t);
  }, [search]);

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/clients?search=${encodeURIComponent(debounced)}&limit=100`);
      setClients(res.data || []);
    } catch (err) {
      notifyError(err.message);
    } finally {
      setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', email: '', phone: '', notes: '' });
    setDialogOpen(true);
  };

  const openEdit = (cli) => {
    setEditing(cli);
    setForm({
      name: cli.name || '',
      email: cli.email || '',
      phone: cli.phone || '',
      notes: cli.notes || '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateAndFocus()) return;

    const cleanEmail = form.email.trim();
    const cleanPhone = form.phone.trim();
    if (!cleanEmail && !cleanPhone) {
      notifyError('Ingresa al menos un correo electrónico o un teléfono de contacto (regla S-01).');
      return;
    }
    if (cleanEmail && !validator.isEmail(cleanEmail)) {
      notifyError('El formato del correo electrónico no es válido.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/clients/${editing.uuid}`, form);
        notifySuccess('Ficha de cliente actualizada');
      } else {
        await api.post('/clients', form);
        notifySuccess('Cliente registrado correctamente');
      }
      setDialogOpen(false);
      await loadClients();
    } catch (err) {
      notifyError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cli) => {
    const check = await confirmAction({
      title: `¿Eliminar a ${cli.name}?`,
      text: 'Solo se eliminan fichas sin historial de citas asociadas (integridad S-02).',
      confirmText: 'Eliminar cliente',
      isDestructive: true,
    });
    if (!check.confirmed) return;

    try {
      await api.del(`/clients/${cli.uuid}`);
      notifySuccess('Cliente eliminado');
      await loadClients();
    } catch (err) {
      notifyError(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-lg)' }}>
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-eyebrow">Directorio aislado · {organization?.name}</span>
          <h1>Clientes</h1>
          <p className="page-subtitle">
            Administración CRUD de clientes con validación de contacto y protección de historial.
          </p>
        </div>

        <div className="page-actions">
          {hasPermission('clients:create') ? (
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              Nuevo cliente
            </button>
          ) : null}
        </div>
      </header>

      <search>
        <form className="surface-panel filter-bar" onSubmit={(e) => e.preventDefault()}>
          <div className="field">
            <label htmlFor="cli-search" className="field-label">
              Buscar cliente
            </label>
            <input
              id="cli-search"
              type="search"
              className="field-control"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar por nombre, correo o teléfono..."
            />
          </div>
        </form>
      </search>

      {loading ? (
        <p style={{ color: 'var(--ink-muted)' }}>Cargando clientes...</p>
      ) : (
        <ResponsiveTable
          caption="Clientes registrados en la organización"
          rowKey={(r) => r.uuid}
          rows={clients}
          empty={
            <EmptyState
              icon={Users}
              title="No se encontraron clientes"
              description="Registra el primer cliente para comenzar a asociar citas y reservas."
            />
          }
          columns={[
            {
              key: 'name',
              label: 'Nombre',
              render: (r) => (
                <div>
                  <div>{r.name}</div>
                  <span className="uuid-chip">{shortUuid(r.uuid)}</span>
                </div>
              ),
            },
            { key: 'email', label: 'Correo', render: (r) => r.email || '—' },
            { key: 'phone', label: 'Teléfono', render: (r) => r.phone || '—' },
            { key: 'notes', label: 'Notas', render: (r) => r.notes || '—' },
            {
              key: 'actions',
              label: 'Acciones',
              render: (r) => (
                <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
                  {hasPermission('clients:update') ? (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(r)}>
                      <Edit3 size={14} aria-hidden="true" />
                      Editar
                    </button>
                  ) : null}
                  {hasPermission('clients:delete') ? (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(r)}>
                      <Trash2 size={14} aria-hidden="true" />
                      Eliminar
                    </button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}

      <NativeDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'Actualizar cliente' : 'Registrar nuevo cliente'}
      >
        <form ref={formRef} className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="cli-name" className="field-label">
              Nombre completo <span aria-hidden="true">*</span>
            </label>
            <input
              id="cli-name"
              type="text"
              className="field-control"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
              minLength={2}
              autoComplete="name"
              data-error="cli-name-err"
            />
            <div id="cli-name-err" className="field-error" hidden>
              Ingresa un nombre de al menos 2 caracteres.
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="cli-email" className="field-label">
                Correo electrónico
              </label>
              <input
                id="cli-email"
                type="email"
                className="field-control"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                autoComplete="email"
                data-error="cli-email-err"
              />
              <div id="cli-email-err" className="field-error" hidden>
                Correo inválido.
              </div>
            </div>

            <div className="field">
              <label htmlFor="cli-phone" className="field-label">
                Teléfono
              </label>
              <input
                id="cli-phone"
                type="tel"
                className="field-control"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                autoComplete="tel"
                placeholder="+51 999 000 111"
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="cli-notes" className="field-label">
              Notas de atención
            </label>
            <textarea
              id="cli-notes"
              className="field-control"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setDialogOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Registrar cliente'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
