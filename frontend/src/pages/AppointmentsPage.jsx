import { CalendarPlus, ClipboardList, Edit3, Eye } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppointmentActionDialog } from '../components/appointments/AppointmentActionDialog.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { NativeDialog } from '../components/ui/NativeDialog.jsx';
import { QueryError } from '../components/ui/QueryError.jsx';
import { ResponsiveTable } from '../components/ui/ResponsiveTable.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useLatestQuery } from '../hooks/useLatestQuery.js';
import { api } from '../services/api.js';
import { notifySuccess } from '../utils/alerts.js';
import { formatCurrency, formatDateTime, formatTime } from '../utils/formatters.js';

export default function AppointmentsPage() {
  const { organization, hasPermission, user } = useAuth();
  const tz = organization?.timezone || 'America/Lima';
  const canReadAll = hasPermission('appointments:read:all');
  const canReadProfessionals = hasPermission('professionals:read');
  const canEdit = hasPermission('appointments:update');
  const canReadClients = hasPermission('clients:read');

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState({
    professionalUuid: '',
    serviceUuid: '',
    status: '',
    from: '',
    to: '',
    page: 1,
  });

  const [selectedAppt, setSelectedAppt] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ clientUuid: '', serviceUuid: '', notes: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  useEffect(() => {
    document.title = `Citas | ${organization?.name || 'AgendaSaaS'}`;
  }, [organization]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setFilters((f) => ({ ...f, page: 1 }));
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadOptions = useCallback(async (signal) => {
    const [pRes, sRes, cRes] = await Promise.all([
      canReadProfessionals ? api.get('/professionals', { signal }) : null,
      api.get('/appointments/filter-services', { signal }),
      canEdit && canReadClients ? api.get('/clients?limit=150', { signal }) : null,
    ]);
    return { professionals: pRes?.data || [], services: sRes.data, clients: cRes?.data || [] };
  }, [canReadProfessionals, canEdit, canReadClients]);
  const options = useLatestQuery(loadOptions);
  const { professionals = [], services = [], clients = [] } = options.data || {};

  const loadAppointments = useCallback((signal) => {
    const params = new URLSearchParams({ page: String(filters.page), limit: '15' });
    if (canReadAll && debouncedSearch) params.set('search', debouncedSearch);
    if (canReadAll && canReadProfessionals && filters.professionalUuid) {
      params.set('professionalUuid', filters.professionalUuid);
    }
    for (const key of ['serviceUuid', 'status', 'from', 'to']) {
      if (filters[key]) params.set(key, filters[key]);
    }
    return api.get(`/appointments?${params}`, { signal });
  }, [filters, debouncedSearch, canReadAll, canReadProfessionals]);
  const invalidRange = filters.from && filters.to && filters.from > filters.to;
  const searchPending = canReadAll && searchInput.trim() !== debouncedSearch;
  const query = useLatestQuery(invalidRange || searchPending ? null : loadAppointments);
  const appointments = query.data?.data || [];
  const pagination = query.data?.pagination;

  const openEditDetails = (appt) => {
    setEditError('');
    setEditTarget(appt);
    setEditForm({
      clientUuid: appt.clientUuid,
      serviceUuid: appt.serviceUuid,
      notes: appt.notes || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget || savingEdit) return;
    setEditError('');
    setSavingEdit(true);
    try {
      await api.patch(`/appointments/${editTarget.uuid}`, editForm);
      notifySuccess('Datos de la cita actualizados');
      setEditTarget(null);
      query.reload();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-lg)' }}>
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-eyebrow">
            {user?.role === 'cliente' ? 'Mis reservas' : 'Operación diaria de citas'}
          </span>
          <h1>{user?.role === 'cliente' ? 'Mis Citas' : 'Gestión y Búsqueda de Citas'}</h1>
          <p className="page-subtitle">
            Filtra por cliente, profesional, servicio, estado o rango de fechas.
            {pagination ? ` ${pagination.total} registros.` : ''}
          </p>
        </div>

        <div className="page-actions">
          {hasPermission('appointments:create') || hasPermission('appointments:create:own') ? (
            <Link to="/reservar" className="btn btn-primary">
              <CalendarPlus size={16} aria-hidden="true" />
              Reservar cita
            </Link>
          ) : null}
        </div>
      </header>

      <search>
        <form
          className="surface-panel filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            setDebouncedSearch(searchInput.trim());
            setFilters((f) => ({ ...f, page: 1 }));
          }}
        >
          {canReadAll ? (
            <div className="field">
              <label htmlFor="appt-search" className="field-label">
                Buscar cliente
              </label>
              <input
                id="appt-search"
                type="search"
                className="field-control"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Nombre, correo o teléfono..."
              />
            </div>
          ) : null}

          {canReadAll && canReadProfessionals ? (
            <div className="field">
              <label htmlFor="appt-prof" className="field-label">
                Profesional
              </label>
              <select
                id="appt-prof"
                className="field-control"
                value={filters.professionalUuid}
                onChange={(e) => setFilters((f) => ({ ...f, professionalUuid: e.target.value, page: 1 }))}
              >
                <option value="">Todos</option>
                {professionals.map((p) => (
                  <option key={p.uuid} value={p.uuid}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="appt-service" className="field-label">
              Servicio
            </label>
            <select
              id="appt-service"
              className="field-control"
              value={filters.serviceUuid}
              onChange={(e) => setFilters((f) => ({ ...f, serviceUuid: e.target.value, page: 1 }))}
            >
              <option value="">Todos</option>
              {services.map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.name}{s.active ? '' : ' (inactivo)'}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="appt-status" className="field-label">
              Estado
            </label>
            <select
              id="appt-status"
              className="field-control"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
            >
              <option value="">Todos</option>
              <option value="programada">Programada</option>
              <option value="confirmada">Confirmada</option>
              <option value="completada">Completada</option>
              <option value="cancelada">Cancelada</option>
              <option value="no_asistio">No asistió</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="appt-from" className="field-label">
              Desde
            </label>
            <input
              id="appt-from"
              type="date"
              className="field-control"
              value={filters.from}
              aria-invalid={Boolean(invalidRange)}
              aria-describedby={invalidRange ? 'appointment-range-error' : undefined}
              onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value, page: 1 }))}
            />
          </div>

          <div className="field">
            <label htmlFor="appt-to" className="field-label">
              Hasta
            </label>
            <input
              id="appt-to"
              type="date"
              className="field-control"
              value={filters.to}
              aria-invalid={Boolean(invalidRange)}
              aria-describedby={invalidRange ? 'appointment-range-error' : undefined}
              onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value, page: 1 }))}
            />
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setSearchInput('');
              setDebouncedSearch('');
              setFilters({ professionalUuid: '', serviceUuid: '', status: '', from: '', to: '', page: 1 });
            }}
          >
            Limpiar
          </button>
        </form>
      </search>

      {options.error ? <QueryError message={options.error} onRetry={options.reload} /> : null}
      {invalidRange ? <p id="appointment-range-error" className="field-error" role="alert">La fecha Desde debe ser anterior o igual a la fecha Hasta.</p> : null}
      {query.error ? <QueryError message={query.error} onRetry={query.reload} /> : null}
      {!invalidRange && (query.loading || searchPending) ? <p role="status">Cargando citas…</p> : null}
      {query.data ? (
        <ResponsiveTable
          caption="Listado de reservas filtradas"
          rowKey={(r) => r.uuid}
          rows={appointments}
          empty={
            <EmptyState
              icon={ClipboardList}
              title="No hay citas con esos filtros"
              description="Ajusta los criterios de búsqueda o programa una nueva reserva en un horario libre."
            />
          }
          columns={[
            {
              key: 'startAt',
              label: 'Fecha y hora',
              render: (r) => (
                <div className="tabular">
                  <div style={{ fontWeight: 600 }}>{formatDateTime(r.startAt, tz)}</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                    hasta {formatTime(r.endAt, tz)} · {r.agreedDurationMinutes} min
                  </div>
                </div>
              ),
            },
            {
              key: 'client',
              label: 'Cliente',
              render: (r) => r.client?.name || '—',
            },
            {
              key: 'professional',
              label: 'Profesional',
              render: (r) => r.professional?.name || '—',
            },
            {
              key: 'service',
              label: 'Servicio',
              render: (r) => (
                <div>
                  <div>{r.service?.name || '—'}</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }} className="tabular">
                    {formatCurrency(r.agreedPrice, r.currency)}
                  </div>
                </div>
              ),
            },
            {
              key: 'status',
              label: 'Estado',
              render: (r) => <StatusBadge status={r.status} />,
            },
            {
              key: 'actions',
              label: 'Acciones',
              render: (r) => (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-xs)' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setSelectedAppt(r)}
                  >
                    <Eye size={14} aria-hidden="true" />
                    Gestionar
                  </button>
                  {canEdit && options.data &&
                  ['programada', 'confirmada'].includes(r.status) ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => openEditDetails(r)}
                    >
                      <Edit3 size={14} aria-hidden="true" />
                      Editar
                    </button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {pagination?.totalPages > 1 ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-secondary)' }}>
            Página {pagination.page} de {pagination.totalPages}
          </span>
          <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
            >
              Anterior
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
            >
              Siguiente
            </button>
          </div>
        </div>
      ) : null}

      <AppointmentActionDialog
        appointment={selectedAppt}
        open={Boolean(selectedAppt)}
        onClose={() => setSelectedAppt(null)}
        onUpdated={query.reload}
        professionals={professionals}
      />

      <NativeDialog
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Modificar datos de la cita"
      >
        <form className="form-stack" onSubmit={handleSaveEdit}>
          {editError ? <p className="field-error" role="alert">{editError}</p> : null}
          <div className="field">
            <label htmlFor="edit-appt-client" className="field-label">
              Cliente
            </label>
            <select
              id="edit-appt-client"
              className="field-control"
              value={editForm.clientUuid}
              onChange={(e) => setEditForm((f) => ({ ...f, clientUuid: e.target.value }))}
            >
              {clients.map((c) => (
                <option key={c.uuid} value={c.uuid}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="edit-appt-service" className="field-label">
              Servicio
            </label>
            <select
              id="edit-appt-service"
              className="field-control"
              value={editForm.serviceUuid}
              onChange={(e) => setEditForm((f) => ({ ...f, serviceUuid: e.target.value }))}
            >
              {services.filter((s) => s.active || s.uuid === editTarget?.serviceUuid).map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.name} ({s.durationMinutes} min){s.active ? '' : ' · inactivo'}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="edit-appt-notes" className="field-label">
              Notas
            </label>
            <textarea
              id="edit-appt-notes"
              className="field-control"
              value={editForm.notes}
              onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setEditTarget(null)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingEdit}>
              {savingEdit ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
