import { BriefcaseMedical, Edit3, Plus, Power } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { NativeDialog } from '../components/ui/NativeDialog.jsx';
import { ResponsiveTable } from '../components/ui/ResponsiveTable.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { notifyError, notifySuccess } from '../utils/alerts.js';
import { formatCurrency } from '../utils/formatters.js';

export default function ServicesPage() {
  const { organization, hasPermission } = useAuth();
  const currency = organization?.currency || 'PEN';
  const canManage = hasPermission('services:manage');

  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    category: 'General',
    description: '',
    durationMinutes: 30,
    price: 80,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = `Servicios | ${organization?.name || 'AgendaSaaS'}`;
  }, [organization]);

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/services${canManage ? '?includeInactive=true' : ''}`);
      setServices(res.data || []);
    } catch (err) {
      notifyError(err.message);
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', category: 'General', description: '', durationMinutes: 30, price: 80 });
    setDialogOpen(true);
  };

  const openEdit = (srv) => {
    setEditing(srv);
    setForm({
      name: srv.name,
      category: srv.category || 'General',
      description: srv.description || '',
      durationMinutes: srv.durationMinutes,
      price: srv.price,
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        durationMinutes: Number(form.durationMinutes),
        price: Number(form.price),
      };
      if (editing) {
        await api.patch(`/services/${editing.uuid}`, payload);
        notifySuccess('Servicio actualizado (reservas previas mantienen su tarifa acordada)');
      } else {
        await api.post('/services', payload);
        notifySuccess('Servicio creado correctamente');
      }
      setDialogOpen(false);
      await loadServices();
    } catch (err) {
      notifyError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (srv) => {
    try {
      await api.patch(`/services/${srv.uuid}/status`, { active: !srv.active });
      notifySuccess(srv.active ? 'Servicio desactivado del catálogo' : 'Servicio reactivado');
      await loadServices();
    } catch (err) {
      notifyError(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-lg)' }}>
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-eyebrow">Catálogo de prestaciones · {organization?.name}</span>
          <h1>Servicios, Duración y Tarifas</h1>
          <p className="page-subtitle">
            Configura duración en minutos y costo en {currency}. Editar precios nunca altera citas ya pactadas.
          </p>
        </div>

        <div className="page-actions">
          {canManage ? (
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              Nuevo servicio
            </button>
          ) : null}
        </div>
      </header>

      {loading ? (
        <p style={{ color: 'var(--ink-muted)' }}>Cargando servicios...</p>
      ) : (
        <ResponsiveTable
          caption="Servicios ofrecidos por la organización"
          rowKey={(r) => r.uuid}
          rows={services}
          empty={
            <EmptyState
              icon={BriefcaseMedical}
              title="No hay servicios registrados"
              description="Crea el catálogo de atenciones con duración y tarifa para habilitar reservas."
            />
          }
          columns={[
            {
              key: 'name',
              label: 'Servicio',
              render: (r) => (
                <div>
                  <div style={{ fontWeight: 600 }}>{r.name}</div>
                  {r.description ? (
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>{r.description}</div>
                  ) : null}
                </div>
              ),
            },
            { key: 'category', label: 'Categoría' },
            {
              key: 'durationMinutes',
              label: 'Duración',
              render: (r) => <span className="tabular">{r.durationMinutes} min</span>,
            },
            {
              key: 'price',
              label: 'Costo',
              render: (r) => <strong className="tabular">{formatCurrency(r.price, currency)}</strong>,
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
            ...(canManage
              ? [
                  {
                    key: 'actions',
                    label: 'Acciones',
                    render: (r) => (
                      <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(r)}>
                          <Edit3 size={14} aria-hidden="true" />
                          Editar
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${r.active ? 'btn-danger' : 'btn-primary'}`}
                          onClick={() => toggleActive(r)}
                        >
                          <Power size={14} aria-hidden="true" />
                          {r.active ? 'Retirar' : 'Activar'}
                        </button>
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}

      <NativeDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'Editar servicio' : 'Registrar nuevo servicio'}
      >
        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="srv-name" className="field-label">
              Nombre del servicio <span aria-hidden="true">*</span>
            </label>
            <input
              id="srv-name"
              type="text"
              className="field-control"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="srv-cat" className="field-label">
                Categoría
              </label>
              <input
                id="srv-cat"
                type="text"
                className="field-control"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              />
            </div>
            <div className="field">
              <label htmlFor="srv-dur" className="field-label">
                Duración (minutos) <span aria-hidden="true">*</span>
              </label>
              <input
                id="srv-dur"
                type="number"
                min={5}
                max={480}
                step={5}
                className="field-control"
                value={form.durationMinutes}
                onChange={(e) => setForm((f) => ({ ...f, durationMinutes: e.target.value }))}
                required
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="srv-price" className="field-label">
              Costo ({currency}) <span aria-hidden="true">*</span>
            </label>
            <input
              id="srv-price"
              type="number"
              min={0}
              step="0.5"
              className="field-control"
              value={form.price}
              onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="srv-desc" className="field-label">
              Descripción
            </label>
            <textarea
              id="srv-desc"
              className="field-control"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setDialogOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar servicio'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
