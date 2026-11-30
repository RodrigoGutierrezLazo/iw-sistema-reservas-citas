import { CalendarCheck2, Clock, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QueryError } from '../components/ui/QueryError.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useLatestQuery } from '../hooks/useLatestQuery.js';
import { api, getIdempotentAttempt } from '../services/api.js';
import { notifySuccess } from '../utils/alerts.js';
import { dayjs, formatCurrency } from '../utils/formatters.js';

export default function BookingWizardPage() {
  const { organization, user, hasPermission, refreshMe } = useAuth();
  const navigate = useNavigate();
  const tz = organization?.timezone || 'America/Lima';
  const currency = organization?.currency || 'PEN';
  const isStaffBooking = hasPermission('appointments:create');

  const stepHeadingRef = useRef(null);
  const [step, setStep] = useState(1);

  const [selectedServiceUuid, setSelectedServiceUuid] = useState('');
  const [selectedProfUuid, setSelectedProfUuid] = useState('');
  const [selectedClientUuid, setSelectedClientUuid] = useState('');
  const [date, setDate] = useState(() => dayjs().tz(tz).add(1, 'day').format('YYYY-MM-DD'));
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState('');
  const bookingAttempt = useRef(null);

  useEffect(() => {
    document.title = `Reservar Cita | ${organization?.name || 'AgendaSaaS'}`;
  }, [organization]);

  const loadCatalog = useCallback(async (signal) => {
    const [services, professionals, clients] = await Promise.all([
      api.get('/services', { signal }),
      api.get('/professionals', { signal }),
      isStaffBooking ? api.get('/clients?limit=150', { signal }) : null,
    ]);
    return { services: services.data, professionals: professionals.data, clients: clients?.data || [] };
  }, [isStaffBooking]);
  const catalog = useLatestQuery(loadCatalog);
  const { services = [], professionals = [], clients = [] } = catalog.data || {};
  const firstService = services[0]?.uuid;
  const firstProfessional = professionals[0]?.uuid;
  const firstClient = clients[0]?.uuid;

  useEffect(() => {
    setSelectedServiceUuid((current) => current || firstService || '');
    setSelectedProfUuid((current) => current || firstProfessional || '');
    setSelectedClientUuid((current) => current || firstClient || '');
  }, [firstService, firstProfessional, firstClient]);

  const loadSlots = useCallback(async (signal) => {
    const params = new URLSearchParams({ professionalUuid: selectedProfUuid, serviceUuid: selectedServiceUuid, date });
    const response = await api.get(`/availability?${params}`, { signal });
    return response.data.slots;
  }, [selectedProfUuid, selectedServiceUuid, date]);
  const availability = useLatestQuery(step === 2 && selectedProfUuid && selectedServiceUuid && date ? loadSlots : null);
  const slots = availability.data || [];

  const goToStep = (nextStep) => {
    setSaveError('');
    setStep(nextStep);
    setTimeout(() => stepHeadingRef.current?.focus(), 0);
  };

  const selectedService = services.find((s) => s.uuid === selectedServiceUuid);
  const selectedProf = professionals.find((p) => p.uuid === selectedProfUuid);
  const selectedClient = clients.find((c) => c.uuid === selectedClientUuid);

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!selectedSlot || submitting) return;

    setSubmitting(true);
    setSaveError('');
    try {
      const payload = {
        ...(isStaffBooking ? { clientUuid: selectedClientUuid } : {}),
        professionalUuid: selectedProfUuid,
        serviceUuid: selectedServiceUuid,
        startAt: selectedSlot.startAt,
        notes,
      };
      bookingAttempt.current = getIdempotentAttempt(bookingAttempt.current, payload);
      await api.post('/appointments', payload, { idempotencyKey: bookingAttempt.current.key });
      notifySuccess('¡Cita reservada con éxito!');
      await refreshMe();
      navigate(hasPermission('appointments:read:all') || hasPermission('appointments:read:own') ? '/citas' : '/');
    } catch (err) {
      setSaveError(err.message || 'No se pudo completar la reserva');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-lg)', maxWidth: '920px' }}>
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-eyebrow">Reserva en tiempo real · {organization?.name}</span>
          <h1>Programar nueva cita</h1>
          <p className="page-subtitle">
            Disponibilidad verificada contra jornadas laborales, bloqueos de ausencia y reservas activas.
          </p>
        </div>
      </header>

      <nav aria-label="Progreso de reserva">
        <ol className="stepper">
          <li
            className={`step-item${step > 1 ? ' step-done' : ''}`}
            aria-current={step === 1 ? 'step' : undefined}
          >
            1. Servicio {isStaffBooking ? 'y cliente' : ''}
          </li>
          <li
            className={`step-item${step > 2 ? ' step-done' : ''}`}
            aria-current={step === 2 ? 'step' : undefined}
          >
            2. Profesional y horario
          </li>
          <li className="step-item" aria-current={step === 3 ? 'step' : undefined}>
            3. Confirmación
          </li>
        </ol>
      </nav>

      {catalog.loading ? <p role="status">Cargando opciones de reserva…</p> : null}
      {catalog.error ? <QueryError message={catalog.error} onRetry={catalog.reload} /> : null}
      {step === 1 && catalog.data ? (
        <section className="surface-panel" style={{ padding: 'var(--space-lg)', display: 'grid', gap: 'var(--space-lg)' }}>
          <h2 ref={stepHeadingRef} tabIndex={-1}>
            Selecciona el servicio {isStaffBooking ? 'y el cliente' : 'que necesitas'}
          </h2>

          {isStaffBooking ? (
            <div className="field">
              <label htmlFor="wiz-client" className="field-label">
                Cliente <span aria-hidden="true">*</span>
              </label>
              <select
                id="wiz-client"
                className="field-control"
                value={selectedClientUuid}
                onChange={(e) => setSelectedClientUuid(e.target.value)}
              >
                {clients.map((c) => (
                  <option key={c.uuid} value={c.uuid}>
                    {c.name} — {c.phone || c.email}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'grid', gap: 'var(--space-sm)' }}>
            <legend className="field-label" style={{ marginBottom: 'var(--space-xs)' }}>
              Catálogo de servicios disponibles
            </legend>
            <div style={{ display: 'grid', gap: 'var(--space-sm)', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' }}>
              {services.map((srv) => {
                const checked = srv.uuid === selectedServiceUuid;
                return (
                  <label
                    key={srv.uuid}
                    style={{
                      display: 'grid',
                      gap: 'var(--space-xs)',
                      padding: 'var(--space-md)',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${checked ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      backgroundColor: checked ? 'var(--accent-primary-soft)' : 'var(--surface-elevated)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                      <input
                        type="radio"
                        name="serviceUuid"
                        value={srv.uuid}
                        checked={checked}
                        onChange={() => setSelectedServiceUuid(srv.uuid)}
                      />
                      <strong>{srv.name}</strong>
                    </div>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-secondary)' }}>
                      {srv.description || srv.category}
                    </span>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)', fontWeight: 600 }} className="tabular">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={14} aria-hidden="true" />
                        {srv.durationMinutes} min
                      </span>
                      <span>{formatCurrency(srv.price, currency)}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!selectedService || !selectedProf || (isStaffBooking && !selectedClient)}
              onClick={() => goToStep(2)}
            >
              Elegir horario disponible
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="surface-panel" style={{ padding: 'var(--space-lg)', display: 'grid', gap: 'var(--space-lg)' }}>
          <h2 ref={stepHeadingRef} tabIndex={-1}>
            Elige profesional, fecha y horario libre
          </h2>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="wiz-prof" className="field-label">
                Profesional responsable
              </label>
              <select
                id="wiz-prof"
                className="field-control"
                value={selectedProfUuid}
                onChange={(e) => setSelectedProfUuid(e.target.value)}
              >
                {professionals.map((p) => (
                  <option key={p.uuid} value={p.uuid}>
                    {p.name} ({p.specialty})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="wiz-date" className="field-label">
                Fecha de atención
              </label>
              <input
                id="wiz-date"
                type="date"
                className="field-control"
                min={dayjs().tz(tz).format('YYYY-MM-DD')}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">
              Horarios disponibles para {selectedService?.name} ({selectedService?.durationMinutes} min)
            </span>
            {availability.loading ? (
              <p role="status" style={{ color: 'var(--ink-muted)', fontSize: 'var(--text-sm)' }}>Consultando agenda en vivo…</p>
            ) : availability.error ? (
              <QueryError message={availability.error} onRetry={availability.reload} />
            ) : slots.length === 0 ? (
              <p style={{ color: 'var(--danger-ink)', fontSize: 'var(--text-sm)' }}>
                No hay turnos libres para esa fecha o profesional. Selecciona otra fecha.
              </p>
            ) : (
              <div className="slots-grid">
                {slots.map((slot) => (
                  <button
                    key={slot.startAt}
                    type="button"
                    className="slot-btn"
                    aria-pressed={selectedSlot?.startAt === slot.startAt}
                    onClick={() => setSelectedSlot(slot)}
                  >
                    {slot.startTime} – {slot.endTime}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="page-actions" style={{ justifyContent: 'space-between' }}>
            <button type="button" className="btn btn-secondary" onClick={() => goToStep(1)}>
              Paso anterior
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!slots.some((slot) => slot.startAt === selectedSlot?.startAt)}
              onClick={() => goToStep(3)}
            >
              Revisar y confirmar
            </button>
          </div>
        </section>
      ) : null}

      {step === 3 && catalog.data ? (
        <form
          className="surface-panel form-stack"
          style={{ padding: 'var(--space-lg)' }}
          onSubmit={handleConfirm}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <Sparkles size={18} aria-hidden="true" style={{ color: 'var(--accent-primary)' }} />
            <h2 ref={stepHeadingRef} tabIndex={-1}>
              Resumen antes de confirmar
            </h2>
          </div>

          <dl
            className="surface-subtle"
            style={{
              margin: 0,
              padding: 'var(--space-md)',
              display: 'grid',
              gap: 'var(--space-sm)',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
            }}
          >
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Cliente</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>
                {isStaffBooking ? selectedClient?.name : user?.name}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Servicio</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{selectedService?.name}</dd>
            </div>
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Profesional</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{selectedProf?.name}</dd>
            </div>
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Fecha y horario</dt>
              <dd style={{ margin: 0, fontWeight: 600 }} className="tabular">
                {date} · {selectedSlot?.startTime} – {selectedSlot?.endTime}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Costo acordado</dt>
              <dd style={{ margin: 0, fontWeight: 700 }} className="tabular">
                {formatCurrency(selectedService?.price, currency)}
              </dd>
            </div>
          </dl>

          <div className="field">
            <label htmlFor="wiz-notes" className="field-label">
              Indicaciones adicionales (opcional)
            </label>
            <textarea
              id="wiz-notes"
              className="field-control"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Primera visita, preferencia de atención..."
            />
          </div>

          {saveError ? <p className="field-error" role="alert">{saveError}</p> : null}
          <div className="page-actions" style={{ justifyContent: 'space-between' }}>
            <button type="button" className="btn btn-secondary" onClick={() => goToStep(2)} disabled={submitting}>
              Cambiar horario
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <CalendarCheck2 size={16} aria-hidden="true" />
              {submitting ? 'Confirmando reserva...' : 'Confirmar reserva'}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
