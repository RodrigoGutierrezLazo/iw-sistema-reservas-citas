import { CalendarOff, Clock, Edit3, Plus, Power, Trash2, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { NativeDialog } from '../components/ui/NativeDialog.jsx';
import { ResponsiveTable } from '../components/ui/ResponsiveTable.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { confirmAction, notifyError, notifySuccess } from '../utils/alerts.js';
import { dayjs, formatDateTime, WEEKDAY_NAMES } from '../utils/formatters.js';

export default function ProfessionalsPage() {
  const { organization, hasPermission } = useAuth();
  const tz = organization?.timezone || 'America/Lima';

  const [professionals, setProfessionals] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', specialty: '', email: '', phone: '' });

  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [scheduleError, setScheduleError] = useState('');

  const [absenceTarget, setAbsenceTarget] = useState(null);
  const [absenceForm, setAbsenceForm] = useState({ startAt: '', endAt: '', reason: '' });
  const [absenceError, setAbsenceError] = useState('');

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = `Profesionales y Turnos | ${organization?.name || 'AgendaSaaS'}`;
  }, [organization]);

  const loadProfessionals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/professionals?includeInactive=true');
      setProfessionals(res.data || []);
    } catch (err) {
      notifyError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfessionals();
  }, [loadProfessionals]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', specialty: '', email: '', phone: '' });
    setFormOpen(true);
  };

  const openEdit = (prof) => {
    setEditing(prof);
    setForm({
      name: prof.name || '',
      specialty: prof.specialty || '',
      email: prof.email || '',
      phone: prof.phone || '',
    });
    setFormOpen(true);
  };

  const openSchedules = (prof) => {
    setScheduleTarget(prof);
    setScheduleError('');
    const full = [1, 2, 3, 4, 5, 6, 7].flatMap((day) => {
      const existing = (prof.schedules || []).filter((schedule) => schedule.dayOfWeek === day);
      return existing.length ? existing : [{ dayOfWeek: day, startTime: '09:00', endTime: '18:00', enabled: false }];
    });
    setSchedules(full);
  };

  const updateSchedule = (index, changes) => {
    setSchedules((previous) => previous.map((row, i) => i === index ? { ...row, ...changes } : row));
  };

  const addScheduleInterval = (index, dayOfWeek) => {
    setSchedules((previous) => {
      const next = [...previous];
      next.splice(index + 1, 0, { dayOfWeek, startTime: '14:00', endTime: '18:00', enabled: true });
      return next;
    });
  };

  const openAbsences = (prof) => {
    setAbsenceTarget(prof);
    setAbsenceError('');
    const tomorrow = dayjs().tz(tz).add(1, 'day');
    setAbsenceForm({
      startAt: tomorrow.hour(13).minute(0).format('YYYY-MM-DDTHH:mm'),
      endAt: tomorrow.hour(15).minute(0).format('YYYY-MM-DDTHH:mm'),
      reason: 'Capacitación o descanso programado',
    });
  };

  const saveProfessional = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/professionals/${editing.uuid}`, form);
        notifySuccess('Datos del profesional actualizados');
      } else {
        await api.post('/professionals', form);
        notifySuccess('Profesional registrado con jornada estándar');
      }
      setFormOpen(false);
      await loadProfessionals();
    } catch (err) {
      notifyError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveSchedules = async (e) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    setScheduleError('');
    setSaving(true);
    try {
      await api.put(`/professionals/${scheduleTarget.uuid}/schedules`, { schedules });
      notifySuccess('Jornada semanal actualizada');
      setScheduleTarget(null);
      await loadProfessionals();
    } catch (err) {
      setScheduleError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddAbsence = async (e) => {
    e.preventDefault();
    if (!absenceTarget) return;
    setAbsenceError('');
    setSaving(true);
    try {
      const res = await api.post(`/professionals/${absenceTarget.uuid}/absences`, {
        startAt: dayjs.tz(absenceForm.startAt, 'YYYY-MM-DDTHH:mm', tz).toISOString(),
        endAt: dayjs.tz(absenceForm.endAt, 'YYYY-MM-DDTHH:mm', tz).toISOString(),
        reason: absenceForm.reason,
      });
      setAbsenceTarget(res.data);
      notifySuccess('Bloqueo de ausencia agregado');
      await loadProfessionals();
    } catch (err) {
      setAbsenceError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAbsence = async (absenceUuid) => {
    if (!absenceTarget) return;
    setAbsenceError('');
    try {
      const res = await api.del(`/professionals/${absenceTarget.uuid}/absences/${absenceUuid}`);
      setAbsenceTarget(res.data);
      notifySuccess('Bloqueo eliminado');
      await loadProfessionals();
    } catch (err) {
      setAbsenceError(err.message);
    }
  };

  const toggleStatus = async (prof) => {
    const next = !prof.active;
    if (!next) {
      const check = await confirmAction({
        title: `¿Retirar a ${prof.name}?`,
        text: 'Se impedirán nuevas reservas. Si tiene citas futuras pendientes, deberás resolverlas primero.',
        confirmText: 'Retirar profesional',
        isDestructive: true,
      });
      if (!check.confirmed) return;
    }
    try {
      await api.patch(`/professionals/${prof.uuid}/status`, { active: next });
      notifySuccess(next ? 'Profesional reactivado' : 'Profesional retirado de nuevas reservas');
      await loadProfessionals();
    } catch (err) {
      notifyError(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-lg)' }}>
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-eyebrow">Capacidad operativa · {organization?.name}</span>
          <h1>Profesionales, Jornadas y Ausencias</h1>
          <p className="page-subtitle">
            Define los responsables de atención, sus turnos semanales y bloqueos de indisponibilidad.
          </p>
        </div>

        <div className="page-actions">
          {hasPermission('professionals:manage') ? (
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} aria-hidden="true" />
              Nuevo profesional
            </button>
          ) : null}
        </div>
      </header>

      {loading ? (
        <p style={{ color: 'var(--ink-muted)' }}>Cargando profesionales...</p>
      ) : (
        <ResponsiveTable
          caption="Profesionales registrados"
          rowKey={(r) => r.uuid}
          rows={professionals}
          empty={
            <EmptyState
              icon={UserCheck}
              title="Sin profesionales registrados"
              description="Agrega especialistas para habilitar la agenda y los cálculos de disponibilidad."
            />
          }
          columns={[
            {
              key: 'name',
              label: 'Profesional',
              render: (r) => (
                <div>
                  <div style={{ fontWeight: 600 }}>{r.name}</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>{r.specialty}</div>
                </div>
              ),
            },
            {
              key: 'contact',
              label: 'Contacto',
              render: (r) => (
                <div style={{ fontSize: 'var(--text-xs)' }}>
                  <div>{r.email || '—'}</div>
                  <div style={{ color: 'var(--ink-muted)' }}>{r.phone || '—'}</div>
                </div>
              ),
            },
            {
              key: 'schedules',
              label: 'Días activos',
              render: (r) => `${new Set((r.schedules || []).filter((s) => s.enabled).map((s) => s.dayOfWeek)).size} días / semana`,
            },
            {
              key: 'active',
              label: 'Estado',
              render: (r) => (
                <span className={`status-badge ${r.active ? 'status-confirmada' : 'status-cancelada'}`}>
                  {r.active ? 'Activo' : 'Retirado'}
                </span>
              ),
            },
            {
              key: 'actions',
              label: 'Gestión',
              render: (r) => (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-xs)' }}>
                  {hasPermission('professionals:manage') ? (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(r)}>
                      <Edit3 size={14} aria-hidden="true" />
                      Editar
                    </button>
                  ) : null}
                  {hasPermission('schedules:manage') ? (
                    <>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openSchedules(r)}>
                        <Clock size={14} aria-hidden="true" />
                        Turnos
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openAbsences(r)}>
                        <CalendarOff size={14} aria-hidden="true" />
                        Ausencias ({r.absences?.length || 0})
                      </button>
                    </>
                  ) : null}
                  {hasPermission('professionals:manage') ? (
                    <button
                      type="button"
                      className={`btn btn-sm ${r.active ? 'btn-danger' : 'btn-primary'}`}
                      onClick={() => toggleStatus(r)}
                    >
                      <Power size={14} aria-hidden="true" />
                      {r.active ? 'Retirar' : 'Reactivar'}
                    </button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}

      {/* Modal Crear/Editar */}
      <NativeDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar profesional' : 'Nuevo profesional'}
      >
        <form className="form-stack" onSubmit={saveProfessional}>
          <div className="field">
            <label htmlFor="prof-name" className="field-label">
              Nombre completo <span aria-hidden="true">*</span>
            </label>
            <input
              id="prof-name"
              type="text"
              className="field-control"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="prof-spec" className="field-label">
              Especialidad <span aria-hidden="true">*</span>
            </label>
            <input
              id="prof-spec"
              type="text"
              className="field-control"
              value={form.specialty}
              onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
              required
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="prof-email" className="field-label">
                Correo
              </label>
              <input
                id="prof-email"
                type="email"
                className="field-control"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="field">
              <label htmlFor="prof-phone" className="field-label">
                Teléfono
              </label>
              <input
                id="prof-phone"
                type="tel"
                className="field-control"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Modal Jornadas Semanales */}
      <NativeDialog
        open={Boolean(scheduleTarget)}
        onClose={() => setScheduleTarget(null)}
        title={`Jornada semanal — ${scheduleTarget?.name || ''}`}
        wide
      >
        <form className="form-stack" onSubmit={saveSchedules}>
          {scheduleError ? <p className="field-error" role="alert">{scheduleError}</p> : null}
          <div style={{ display: 'grid', gap: 'var(--space-sm)' }}>
            {schedules.map((item, idx) => {
              const hasPreviousInterval = schedules[idx - 1]?.dayOfWeek === item.dayOfWeek;
              const hasNextInterval = schedules[idx + 1]?.dayOfWeek === item.dayOfWeek;
              return (
                <div
                  key={`${item.dayOfWeek}-${idx}`}
                  className="surface-subtle"
                  style={{
                    padding: 'var(--space-sm) var(--space-md)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-sm)',
                  }}
                >
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-sm)', minWidth: 130, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) => updateSchedule(idx, { enabled: e.target.checked })}
                    />
                    {WEEKDAY_NAMES[item.dayOfWeek]}
                  </label>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                    <input
                      type="time"
                      className="field-control"
                      style={{ minHeight: 40, width: 'auto' }}
                      disabled={!item.enabled}
                      aria-label={`Inicio del tramo · ${WEEKDAY_NAMES[item.dayOfWeek]}`}
                      value={item.startTime}
                      required
                      onChange={(e) => updateSchedule(idx, { startTime: e.target.value })}
                    />
                    <span>a</span>
                    <input
                      type="time"
                      className="field-control"
                      style={{ minHeight: 40, width: 'auto' }}
                      disabled={!item.enabled}
                      aria-label={`Fin del tramo · ${WEEKDAY_NAMES[item.dayOfWeek]}`}
                      value={item.endTime}
                      required
                      onChange={(e) => updateSchedule(idx, { endTime: e.target.value })}
                    />
                  </div>
                  <div className="page-actions">
                    {!hasNextInterval ? (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => addScheduleInterval(idx, item.dayOfWeek)}>
                        Añadir tramo
                      </button>
                    ) : null}
                    {hasPreviousInterval || hasNextInterval ? (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSchedules((previous) => previous.filter((_, index) => index !== idx))}>
                        Quitar tramo
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setScheduleTarget(null)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar turnos'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Modal Ausencias */}
      <NativeDialog
        open={Boolean(absenceTarget)}
        onClose={() => setAbsenceTarget(null)}
        title={`Ausencias y bloqueos — ${absenceTarget?.name || ''}`}
        wide
      >
        <div style={{ display: 'grid', gap: 'var(--space-lg)' }}>
          <form className="form-stack" onSubmit={handleAddAbsence}>
            {absenceError ? <p className="field-error" role="alert">{absenceError}</p> : null}
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="abs-start" className="field-label">
                  Inicio ({tz})
                </label>
                <input
                  id="abs-start"
                  type="datetime-local"
                  className="field-control"
                  value={absenceForm.startAt}
                  onChange={(e) => setAbsenceForm((f) => ({ ...f, startAt: e.target.value }))}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="abs-end" className="field-label">
                  Fin ({tz})
                </label>
                <input
                  id="abs-end"
                  type="datetime-local"
                  className="field-control"
                  value={absenceForm.endAt}
                  onChange={(e) => setAbsenceForm((f) => ({ ...f, endAt: e.target.value }))}
                  required
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="abs-reason" className="field-label">
                Motivo del bloqueo
              </label>
              <input
                id="abs-reason"
                type="text"
                className="field-control"
                value={absenceForm.reason}
                onChange={(e) => setAbsenceForm((f) => ({ ...f, reason: e.target.value }))}
                required
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                Agregar bloqueo
              </button>
            </div>
          </form>

          <div style={{ display: 'grid', gap: 'var(--space-sm)' }}>
            <h2 style={{ fontSize: 'var(--text-base)' }}>Bloqueos registrados</h2>
            {!absenceTarget?.absences?.length ? (
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-muted)' }}>
                No tiene bloqueos de ausencia activos.
              </p>
            ) : (
              absenceTarget.absences.map((abs) => (
                <div
                  key={abs.uuid}
                  className="surface-subtle"
                  style={{
                    padding: 'var(--space-sm) var(--space-md)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 'var(--space-sm)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{abs.reason}</div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-secondary)' }} className="tabular">
                      {formatDateTime(abs.startAt, tz)} → {formatDateTime(abs.endAt, tz)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleRemoveAbsence(abs.uuid)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Quitar
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </NativeDialog>
    </div>
  );
}
