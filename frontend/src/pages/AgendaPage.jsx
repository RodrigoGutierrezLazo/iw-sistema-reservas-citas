import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import { CalendarPlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppointmentActionDialog } from '../components/appointments/AppointmentActionDialog.jsx';
import { NativeDialog } from '../components/ui/NativeDialog.jsx';
import { QueryError } from '../components/ui/QueryError.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useLatestQuery } from '../hooks/useLatestQuery.js';
import { api, getIdempotentAttempt } from '../services/api.js';
import { notifySuccess } from '../utils/alerts.js';
import { calendarDateRange, calendarTimeZonePlugin, loadCalendarAppointments } from '../utils/calendar.js';
import { dayjs, STATUS_META } from '../utils/formatters.js';

const calendarPlugins = [dayGridPlugin, timeGridPlugin, interactionPlugin, calendarTimeZonePlugin];

const EVENT_COLORS = {
  programada: { bg: '#fef3c7', border: '#d97706', text: '#78350f' },
  confirmada: { bg: '#d1fae5', border: '#0d9488', text: '#064e3b' },
  completada: { bg: '#dbeafe', border: '#3b5ccc', text: '#1e3a8a' },
  cancelada: { bg: '#fee2e2', border: '#dc2626', text: '#7f1d1d' },
  no_asistio: { bg: '#f3e8ff', border: '#7e4a87', text: '#581c87' },
};

export default function AgendaPage() {
  const { organization, hasPermission, user } = useAuth();
  const tz = organization?.timezone || 'America/Lima';
  const canReadAll = hasPermission('appointments:read:all');
  const canLoadProfessionals = hasPermission('professionals:read');
  const canReadClients = hasPermission('clients:read');
  const canReadServices = hasPermission('services:read');
  const canCreate = hasPermission('appointments:create');
  const [range, setRange] = useState(null);

  const [filterProf, setFilterProf] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [selectedAppt, setSelectedAppt] = useState(null);

  const [quickOpen, setQuickOpen] = useState(false);
  const [quickForm, setQuickForm] = useState({
    clientUuid: '',
    professionalUuid: '',
    serviceUuid: '',
    startAt: '',
    notes: '',
  });
  const [savingQuick, setSavingQuick] = useState(false);
  const [quickError, setQuickError] = useState('');
  const quickAttempt = useRef(null);

  useEffect(() => {
    document.title = `Agenda Interactiva | ${organization?.name || 'AgendaSaaS'}`;
  }, [organization]);

  const loadOptions = useCallback(async (signal) => {
    const [professionals, services, clients] = await Promise.all([
      canLoadProfessionals ? api.get('/professionals', { signal }) : null,
      canCreate && canReadServices ? api.get('/services', { signal }) : null,
      canCreate && canReadClients ? api.get('/clients?limit=150', { signal }) : null,
    ]);
    return { professionals: professionals?.data || [], services: services?.data || [], clients: clients?.data || [] };
  }, [canCreate, canLoadProfessionals, canReadClients, canReadServices]);
  const options = useLatestQuery(loadOptions);
  const { professionals = [], services = [], clients = [] } = options.data || {};

  const loadEvents = useCallback((signal) => loadCalendarAppointments({
    ...range, professionalUuid: canReadAll && canLoadProfessionals ? filterProf : '', status: filterStatus,
  }, signal), [range, canReadAll, canLoadProfessionals, filterProf, filterStatus]);
  const calendar = useLatestQuery(range ? loadEvents : null);
  const handleDatesSet = useCallback((info) => {
    const next = calendarDateRange(info);
    setRange((previous) => previous?.from === next.from && previous.to === next.to ? previous : next);
  }, []);

  const events = useMemo(
    () =>
      (calendar.data || []).map((a) => {
        const palette = EVENT_COLORS[a.status] || EVENT_COLORS.programada;
        return {
          id: a.uuid,
          title: `${a.client?.name || 'Cliente'} · ${a.service?.name || 'Servicio'} · ${STATUS_META[a.status]?.label || a.status}`,
          start: a.startAt,
          end: a.endAt,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          textColor: palette.text,
          interactive: true,
          extendedProps: { appointment: a },
        };
      }),
    [calendar.data],
  );

  const handleDateClick = (info) => {
    if (!canCreate || !options.data) return;
    const defaultStart = info.allDay ? `${info.dateStr.slice(0, 10)}T10:00` : info.dateStr.slice(0, 16);
    setQuickError('');
    quickAttempt.current = null;
    setQuickForm({
      clientUuid: clients[0]?.uuid || '',
      professionalUuid: filterProf || professionals[0]?.uuid || '',
      serviceUuid: services[0]?.uuid || '',
      startAt: defaultStart,
      notes: '',
    });
    setQuickOpen(true);
  };

  const handleQuickCreate = async (e) => {
    e.preventDefault();
    if (savingQuick) return;
    setSavingQuick(true);
    setQuickError('');
    try {
      const payload = { ...quickForm, startAt: dayjs.tz(quickForm.startAt, 'YYYY-MM-DDTHH:mm', tz).toISOString() };
      quickAttempt.current = getIdempotentAttempt(quickAttempt.current, payload);
      await api.post('/appointments', payload, { idempotencyKey: quickAttempt.current.key });
      notifySuccess('Cita registrada correctamente en la agenda');
      setQuickOpen(false);
      calendar.reload();
    } catch (err) {
      setQuickError(err.message || 'No se pudo agendar la cita');
    } finally {
      setSavingQuick(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-lg)' }}>
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-eyebrow">
            {user?.role === 'profesional' ? 'Agenda del especialista' : 'Agenda de la organización'}
          </span>
          <h1>Calendario Interactivo</h1>
          <p className="page-subtitle">
            Alterna entre vistas diaria, semanal y mensual. Haz clic en una cita para gestionarla o en un bloque libre
            para agendar.
          </p>
        </div>

        <div className="page-actions">
          {canCreate ? (
            <Link to="/reservar" className="btn btn-primary">
              <CalendarPlus size={16} aria-hidden="true" />
              Nueva cita guiada
            </Link>
          ) : null}
        </div>
      </header>

      <section className="surface-panel filter-bar" aria-label="Filtros de agenda">
        {canReadAll && canLoadProfessionals ? (
          <div className="field">
            <label htmlFor="agenda-prof" className="field-label">
              Profesional
            </label>
            <select
              id="agenda-prof"
              className="field-control"
              value={filterProf}
              onChange={(e) => setFilterProf(e.target.value)}
            >
              <option value="">Todos los profesionales</option>
              {professionals.map((p) => (
                <option key={p.uuid} value={p.uuid}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="agenda-status" className="field-label">
            Estado
          </label>
          <select
            id="agenda-status"
            className="field-control"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="">Todos los estados</option>
            <option value="programada">Programada</option>
            <option value="confirmada">Confirmada</option>
            <option value="completada">Completada</option>
            <option value="cancelada">Cancelada</option>
            <option value="no_asistio">No asistió</option>
          </select>
        </div>
      </section>

      {options.error ? <QueryError message={options.error} onRetry={options.reload} /> : null}
      <section className="surface-panel calendar-panel" aria-label="Calendario diario, semanal y mensual">
        {calendar.error ? <QueryError message={calendar.error} onRetry={calendar.reload} /> : (
          <p className="calendar-status" role="status">
            {calendar.loading || !range ? 'Cargando citas del período…' : calendar.data?.length === 0 ? 'No hay citas en este período.' : ''}
          </p>
        )}
        <FullCalendar
          plugins={calendarPlugins}
          locale={esLocale}
          timeZone={tz}
          initialView={window.matchMedia('(max-width: 600px)').matches ? 'timeGridDay' : 'timeGridWeek'}
          firstDay={1}
          scrollTime="07:00:00"
          allDaySlot={false}
          height={640}
          dayMaxEvents
          eventMinHeight={24}
          views={{ timeGridWeek: { dayHeaderFormat: { weekday: 'short', day: 'numeric' } } }}
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'timeGridDay,timeGridWeek,dayGridMonth',
          }}
          events={events}
          datesSet={handleDatesSet}
          dateClick={handleDateClick}
          eventClick={(info) => {
            setSelectedAppt(info.event.extendedProps.appointment);
          }}
        />
      </section>

      <AppointmentActionDialog
        appointment={selectedAppt}
        open={Boolean(selectedAppt)}
        onClose={() => setSelectedAppt(null)}
        onUpdated={calendar.reload}
        professionals={professionals}
      />

      <NativeDialog
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        title="Registrar cita rápida desde calendario"
      >
        <form className="form-stack" onSubmit={handleQuickCreate}>
          {quickError ? <p className="field-error" role="alert">{quickError}</p> : null}
          <div className="field">
            <label htmlFor="quick-client" className="field-label">
              Cliente
            </label>
            <select
              id="quick-client"
              className="field-control"
              value={quickForm.clientUuid}
              onChange={(e) => setQuickForm((f) => ({ ...f, clientUuid: e.target.value }))}
              required
            >
              {clients.map((c) => (
                <option key={c.uuid} value={c.uuid}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="quick-prof" className="field-label">
                Profesional
              </label>
              <select
                id="quick-prof"
                className="field-control"
                value={quickForm.professionalUuid}
                onChange={(e) => setQuickForm((f) => ({ ...f, professionalUuid: e.target.value }))}
                required
              >
                {professionals.map((p) => (
                  <option key={p.uuid} value={p.uuid}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="quick-service" className="field-label">
                Servicio
              </label>
              <select
                id="quick-service"
                className="field-control"
                value={quickForm.serviceUuid}
                onChange={(e) => setQuickForm((f) => ({ ...f, serviceUuid: e.target.value }))}
                required
              >
                {services.map((s) => (
                  <option key={s.uuid} value={s.uuid}>
                    {s.name} ({s.durationMinutes} min)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="quick-start" className="field-label">
              Fecha y hora de inicio ({tz})
            </label>
            <input
              id="quick-start"
              type="datetime-local"
              className="field-control"
              value={quickForm.startAt}
              onChange={(e) => setQuickForm((f) => ({ ...f, startAt: e.target.value }))}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="quick-notes" className="field-label">
              Notas (opcional)
            </label>
            <textarea
              id="quick-notes"
              className="field-control"
              value={quickForm.notes}
              onChange={(e) => setQuickForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setQuickOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingQuick}>
              {savingQuick ? 'Validando horario...' : 'Confirmar cita'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
