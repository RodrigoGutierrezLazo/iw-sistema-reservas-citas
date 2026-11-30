import { CalendarClock, CheckCheck, CheckCircle2, Trash2, UserX, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { confirmAction, notifySuccess } from '../../utils/alerts.js';
import { formatCurrency, formatDateInput, formatDateTime, shortUuid } from '../../utils/formatters.js';
import { NativeDialog } from '../ui/NativeDialog.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function AppointmentActionDialog({
  appointment,
  open,
  onClose,
  onUpdated,
  professionals = [],
}) {
  const { organization, hasPermission, user } = useAuth();
  const tz = organization?.timezone || 'America/Lima';
  const dialogContent = useRef(null);

  const [mode, setMode] = useState('detail'); // 'detail' | 'reschedule'
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleProfUuid, setRescheduleProfUuid] = useState('');
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && appointment) {
      setMode('detail');
      setRescheduleDate(formatDateInput(appointment.startAt, tz));
      setRescheduleProfUuid(appointment.professionalUuid);
      setSelectedSlot('');
      setSlots([]);
      setError('');
    }
  }, [open, appointment, tz]);

  useEffect(() => {
    if (!open || mode !== 'reschedule' || !appointment) return;
    setSlots([]);
    setSelectedSlot('');
    setError('');
    if (!rescheduleDate || !rescheduleProfUuid) {
      setLoadingSlots(false);
      return;
    }

    let current = true;
    setLoadingSlots(true);
    const params = new URLSearchParams({
      professionalUuid: rescheduleProfUuid,
      date: rescheduleDate,
      excludeAppointmentUuid: appointment.uuid,
    });
    api
      .get(`/availability?${params}`)
      .then((res) => {
        if (current) setSlots(res.data.slots || []);
      })
      .catch((err) => {
        if (current) setError(err.message);
      })
      .finally(() => {
        if (current) setLoadingSlots(false);
      });
    return () => { current = false; };
  }, [open, mode, appointment, rescheduleDate, rescheduleProfUuid]);

  if (!appointment) return null;

  const isPending = ['programada', 'confirmada'].includes(appointment.status);
  const canConfirm = isPending && appointment.status === 'programada' && hasPermission('appointments:confirm');
  const canComplete = isPending && hasPermission('appointments:complete');
  const canNoShow = isPending && hasPermission('appointments:no_show');
  const canReschedule =
    isPending &&
    (hasPermission('appointments:reschedule') ||
      (hasPermission('appointments:reschedule:own') && appointment.clientUuid === user?.clientUuid));
  const canCancel =
    isPending &&
    (hasPermission('appointments:cancel') ||
      (hasPermission('appointments:cancel:own') && appointment.clientUuid === user?.clientUuid));
  const canDeleteCancelled =
    appointment.status === 'cancelada' && hasPermission('appointments:delete');

  const confirmInDialog = (options) => confirmAction({
    ...options,
    target: dialogContent.current?.closest('dialog'),
  });

  const runStatus = async (nextStatus, { requireConfirm = false, withReason = false } = {}) => {
    let cancelReason = '';
    if (requireConfirm) {
      const check = await confirmInDialog({
        title: nextStatus === 'cancelada' ? '¿Cancelar esta cita?' : 'Confirmar cambio de estado',
        text:
          nextStatus === 'cancelada'
            ? 'El horario quedará liberado inmediatamente para otras reservas.'
            : 'La cita se marcará como «No asistió».',
        confirmText: nextStatus === 'cancelada' ? 'Sí, cancelar cita' : 'Confirmar',
        withInput: withReason,
        isDestructive: nextStatus === 'cancelada' || nextStatus === 'no_asistio',
      });
      if (!check.confirmed) return;
      cancelReason = check.value;
    }

    setError('');
    setBusy(true);
    try {
      await api.patch(`/appointments/${appointment.uuid}/status`, {
        status: nextStatus,
        ...(cancelReason ? { cancelReason } : {}),
      });
      notifySuccess('Estado de cita actualizado');
      onUpdated?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const runReschedule = async (e) => {
    e.preventDefault();
    if (!selectedSlot || loadingSlots) {
      setError('Selecciona un horario disponible');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await api.patch(`/appointments/${appointment.uuid}/reschedule`, {
        professionalUuid: rescheduleProfUuid,
        startAt: selectedSlot,
      });
      notifySuccess('Cita reprogramada correctamente');
      onUpdated?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const runDelete = async () => {
    const check = await confirmInDialog({
      title: '¿Eliminar registro cancelado?',
      text: 'Esta acción depura definitivamente la cita cancelada registrada por error.',
      confirmText: 'Eliminar registro',
      isDestructive: true,
    });
    if (!check.confirmed) return;
    setError('');
    setBusy(true);
    try {
      await api.del(`/appointments/${appointment.uuid}`);
      notifySuccess('Cita cancelada eliminada');
      onUpdated?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      title={mode === 'reschedule' ? 'Reprogramar cita' : 'Detalle de cita'}
      wide={mode === 'reschedule'}
    >
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {mode === 'detail' ? (
        <div ref={dialogContent} style={{ display: 'grid', gap: 'var(--space-md)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-sm)', alignItems: 'center' }}>
            <StatusBadge status={appointment.status} />
            <span className="uuid-chip">UUID: {shortUuid(appointment.uuid)}</span>
          </div>

          <dl
            style={{
              margin: 0,
              display: 'grid',
              gap: 'var(--space-sm)',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              padding: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Cliente</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{appointment.client?.name || '—'}</dd>
            </div>
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Profesional</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{appointment.professional?.name || '—'}</dd>
            </div>
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Servicio</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{appointment.service?.name || '—'}</dd>
            </div>
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Horario</dt>
              <dd style={{ margin: 0, fontWeight: 600 }} className="tabular">
                {formatDateTime(appointment.startAt, tz)} ({appointment.agreedDurationMinutes} min)
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Costo acordado</dt>
              <dd style={{ margin: 0, fontWeight: 600 }} className="tabular">
                {formatCurrency(appointment.agreedPrice, appointment.currency)}
              </dd>
            </div>
            {appointment.notes ? (
              <div>
                <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Notas</dt>
                <dd style={{ margin: 0 }}>{appointment.notes}</dd>
              </div>
            ) : null}
            {appointment.cancelReason ? (
              <div>
                <dt style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>Motivo de cancelación</dt>
                <dd style={{ margin: 0 }}>{appointment.cancelReason}</dd>
              </div>
            ) : null}
          </dl>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
            {canConfirm ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => runStatus('confirmada')}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                Confirmar cita
              </button>
            ) : null}

            {canComplete ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => runStatus('completada')}
              >
                <CheckCheck size={16} aria-hidden="true" />
                Marcar completada
              </button>
            ) : null}

            {canNoShow ? (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => runStatus('no_asistio', { requireConfirm: true })}
              >
                <UserX size={16} aria-hidden="true" />
                No asistió
              </button>
            ) : null}

            {canReschedule ? (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => setMode('reschedule')}
              >
                <CalendarClock size={16} aria-hidden="true" />
                Reprogramar
              </button>
            ) : null}

            {canCancel ? (
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => runStatus('cancelada', { requireConfirm: true, withReason: true })}
              >
                <XCircle size={16} aria-hidden="true" />
                Cancelar cita
              </button>
            ) : null}

            {canDeleteCancelled ? (
              <button type="button" className="btn btn-danger" disabled={busy} onClick={runDelete}>
                <Trash2 size={16} aria-hidden="true" />
                Eliminar registro cancelado
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <form className="form-stack" onSubmit={runReschedule}>
          <div className="form-grid-2">
            {professionals.length > 0 && hasPermission('appointments:reschedule') ? (
              <div className="field">
                <label htmlFor="resched-prof" className="field-label">
                  Profesional
                </label>
                <select
                  id="resched-prof"
                  className="field-control"
                  value={rescheduleProfUuid}
                  onChange={(e) => setRescheduleProfUuid(e.target.value)}
                >
                  {professionals.map((p) => (
                    <option key={p.uuid} value={p.uuid}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="field">
              <label htmlFor="resched-date" className="field-label">
                Nueva fecha
              </label>
              <input
                id="resched-date"
                type="date"
                className="field-control"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">Horarios disponibles ({appointment.agreedDurationMinutes} min)</span>
            {loadingSlots ? (
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-muted)' }}>Calculando disponibilidad...</p>
            ) : slots.length === 0 && !error ? (
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--danger-ink)' }}>
                No existen espacios disponibles en esa fecha. Prueba con otro día o especialista.
              </p>
            ) : slots.length > 0 ? (
              <div className="slots-grid">
                {slots.map((slot) => (
                  <button
                    key={slot.startAt}
                    type="button"
                    className="slot-btn"
                    aria-pressed={selectedSlot === slot.startAt}
                    onClick={() => setSelectedSlot(slot.startAt)}
                  >
                    {slot.startTime}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => { setError(''); setMode('detail'); }}>
              Volver
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || loadingSlots || !selectedSlot}>
              {busy ? 'Guardando...' : 'Confirmar reprogramación'}
            </button>
          </div>
        </form>
      )}
    </NativeDialog>
  );
}
