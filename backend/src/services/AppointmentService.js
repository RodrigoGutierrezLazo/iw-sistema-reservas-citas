import { createHash } from 'node:crypto';
import { toAppointmentDto } from '../dtos/mappers.js';
import { APPOINTMENT_STATUSES, PENDING_APPOINTMENT_STATUSES } from '../models/Appointment.js';
import { AppError } from '../utils/AppError.js';
import { fitsWorkingHours, overlapsAnyInterval, professionalScheduleKey } from '../utils/appointmentSchedule.js';
import { dayjs } from '../utils/date.js';
import {
  assertUuid,
  cleanString,
  validateIsoDateString,
  validateDateRange,
} from '../validators/domainValidators.js';

const ALLOWED_TRANSITIONS = {
  programada: new Set(['confirmada', 'completada', 'cancelada', 'no_asistio']),
  confirmada: new Set(['completada', 'cancelada', 'no_asistio']),
  completada: new Set([]),
  cancelada: new Set([]),
  no_asistio: new Set([]),
};

function bookingFingerprint({ clientUuid, professionalUuid, serviceUuid, startAt, notes }) {
  return createHash('sha256')
    .update(JSON.stringify([clientUuid, professionalUuid, serviceUuid, startAt.toISOString(), notes || '']))
    .digest('hex');
}

export class AppointmentService {
  constructor({
    organizationRepo,
    clientRepo,
    professionalRepo,
    serviceRepo,
    appointmentRepo,
    authorizationPolicy,
    notificationService,
    scheduleMutex,
  }) {
    this.organizationRepo = organizationRepo;
    this.clientRepo = clientRepo;
    this.professionalRepo = professionalRepo;
    this.serviceRepo = serviceRepo;
    this.appointmentRepo = appointmentRepo;
    this.authorizationPolicy = authorizationPolicy;
    this.notificationService = notificationService;
    this.scheduleMutex = scheduleMutex;
  }

  async hydrateMany(tenantId, appointments) {
    if (!appointments.length) return [];
    const clientUuids = [...new Set(appointments.map((a) => a.clientUuid))];
    const profUuids = [...new Set(appointments.map((a) => a.professionalUuid))];
    const serviceUuids = [...new Set(appointments.map((a) => a.serviceUuid))];

    const [clients, professionals, services] = await Promise.all([
      this.clientRepo.findByUuids(tenantId, clientUuids),
      this.professionalRepo.findByUuids(tenantId, profUuids),
      this.serviceRepo.findByUuids(tenantId, serviceUuids),
    ]);

    const lookups = {
      clientsByUuid: new Map(clients.map((c) => [c.uuid, c])),
      professionalsByUuid: new Map(professionals.map((p) => [p.uuid, p])),
      servicesByUuid: new Map(services.map((s) => [s.uuid, s])),
    };

    return appointments.map((doc) => toAppointmentDto(doc, lookups));
  }

  async hydrateOne(tenantId, appointment) {
    const [dto] = await this.hydrateMany(tenantId, [appointment]);
    return dto;
  }

  async notifySavedAppointment(tenantId, appointment, eventType, timezone) {
    try {
      const org = timezone ? null : await this.organizationRepo.findByUuid(tenantId);
      await this.notificationService.notifyAppointmentEvent(
        tenantId, appointment, eventType, timezone || org?.timezone || 'America/Lima',
      );
    } catch {
      // El aviso se intenta después de guardar la cita y puede fallar de forma independiente.
      console.warn('[appointment-notification] Aviso sin confirmar', { appointmentUuid: appointment.uuid, eventType });
    }
  }

  async assertBookableInterval(tenantId, professional, startDate, endDate, timezone, excludeUuid) {
    if (startDate.getTime() <= Date.now()) {
      throw AppError.unprocessable('No es posible programar ni mover citas a una fecha u hora pasada', {
        field: 'startAt',
      });
    }
    if (!fitsWorkingHours(professional.schedules, startDate, endDate, timezone)) {
      throw AppError.conflict('La duración completa de la cita debe caber en la jornada del profesional', 'OUTSIDE_SCHEDULE');
    }
    if (overlapsAnyInterval(startDate, endDate, professional.absences || [])) {
      throw AppError.conflict('El profesional tiene un bloqueo de ausencia en ese horario', 'PROFESSIONAL_ABSENCE');
    }
    const overlapping = await this.appointmentRepo.findOverlappingForProfessional(
      tenantId, professional.uuid, startDate, endDate, { excludeUuid },
    );
    if (overlapping.length) {
      throw AppError.conflict('El horario se solapa con otra cita del profesional', 'APPOINTMENT_OVERLAP');
    }
  }

  async requireAppointment(tenantId, uuid) {
    const appointment = await this.appointmentRepo.findByUuid(tenantId, uuid);
    if (!appointment) throw AppError.notFound('Cita no encontrada en esta organización');
    return appointment;
  }

  async withLockedAppointment(tenantId, uuid, update, requestedProfessionalUuid = null) {
    const previous = await this.requireAppointment(tenantId, uuid);
    const keys = [professionalScheduleKey(tenantId, previous.professionalUuid)];
    if (requestedProfessionalUuid && requestedProfessionalUuid !== previous.professionalUuid) {
      keys.push(professionalScheduleKey(tenantId, requestedProfessionalUuid));
    }
    // Un orden común evita que dos cambios de profesional se bloqueen mutuamente.
    const [firstKey, secondKey] = keys.sort();
    const updateCurrent = async () => {
      const appointment = await this.requireAppointment(tenantId, uuid);
      if (appointment.professionalUuid !== previous.professionalUuid) {
        throw AppError.conflict('La cita cambió de profesional. Actualiza su detalle y vuelve a intentar.', 'APPOINTMENT_CHANGED');
      }
      return update(appointment);
    };
    return this.scheduleMutex.runExclusive(firstKey, () =>
      secondKey ? this.scheduleMutex.runExclusive(secondKey, updateCurrent) : updateCurrent(),
    );
  }

  async getReadScope(actor) {
    const canReadAll = await this.authorizationPolicy.hasPermission(actor, 'appointments:read:all');
    const canReadOwn = await this.authorizationPolicy.hasPermission(actor, 'appointments:read:own');
    if (!canReadAll && !canReadOwn) {
      throw AppError.forbidden('No tienes permiso para consultar citas');
    }

    if (canReadAll) return { canReadAll, filter: {} };
    if (actor.role === 'profesional') return { canReadAll, filter: { professionalUuid: actor.professionalUuid || { $in: [] } } };
    if (actor.role === 'cliente') return { canReadAll, filter: { clientUuid: actor.clientUuid || { $in: [] } } };
    throw AppError.forbidden('Alcance insuficiente para listar citas');
  }

  async getFilterServices(actor) {
    const { filter } = await this.getReadScope(actor);
    const [serviceUuids, canReadCatalog] = await Promise.all([
      this.appointmentRepo.distinctServiceUuids(actor.tenantId, filter),
      this.authorizationPolicy.hasPermission(actor, 'services:read'),
    ]);
    const referenced = { uuid: { $in: serviceUuids } };
    const serviceFilter = canReadCatalog ? { $or: [{ active: true }, referenced] } : referenced;
    const services = await this.serviceRepo.findMany(actor.tenantId, serviceFilter, {
      select: '-_id uuid name active durationMinutes',
      sort: { name: 1, uuid: 1 },
    });
    return services;
  }

  async list(actor, query = {}) {
    const { canReadAll, filter } = await this.getReadScope(actor);
    const { from, to } = validateDateRange(query);

    for (const field of ['professionalUuid', 'clientUuid']) {
      if (!query[field]) continue;
      if (!canReadAll) throw AppError.forbidden('No tienes permiso para filtrar por cliente o profesional');
      filter[field] = assertUuid(query[field], field);
    }
    if (query.serviceUuid) {
      filter.serviceUuid = assertUuid(query.serviceUuid, 'serviceUuid');
    }
    if (query.status) {
      const status = cleanString(query.status);
      if (!APPOINTMENT_STATUSES.includes(status)) {
        throw AppError.unprocessable('Estado de cita inválido');
      }
      filter.status = status;
    }

    if (from || to) {
      const org = await this.organizationRepo.findByUuid(actor.tenantId);
      const tz = org?.timezone || 'America/Lima';
      filter.startAt = {};
      if (from) filter.startAt.$gte = dayjs.tz(from, 'YYYY-MM-DD', tz).startOf('day').toDate();
      if (to) filter.startAt.$lte = dayjs.tz(to, 'YYYY-MM-DD', tz).endOf('day').toDate();
    }

    const search = cleanString(query.search);
    if (search) {
      if (!canReadAll) throw AppError.forbidden('No tienes permiso para buscar fichas de clientes');
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const matchingClients = await this.clientRepo.findMany(
        actor.tenantId,
        { $or: [{ name: regex }, { email: regex }, { phone: regex }] },
        { select: '-_id uuid' },
      );
      const uuids = matchingClients.map((c) => c.uuid);
      filter.clientUuid = { $in: filter.clientUuid ? uuids.filter((uuid) => uuid === filter.clientUuid) : uuids };
    }

    const page = Number(query.page) || 1;
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 25));

    const result = await this.appointmentRepo.findPaginated(actor.tenantId, filter, {
      page,
      limit,
      sort: { startAt: 1, uuid: 1 },
    });

    const hydrated = await this.hydrateMany(actor.tenantId, result.items);
    return {
      items: hydrated,
      pagination: result.pagination,
    };
  }

  async getByUuid(actor, uuid) {
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    const canReadAll = await this.authorizationPolicy.hasPermission(actor, 'appointments:read:all');
    const canReadOwn = await this.authorizationPolicy.hasPermission(actor, 'appointments:read:own');
    if (!canReadAll && !canReadOwn) {
      throw AppError.forbidden();
    }

    const appt = await this.appointmentRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!appt) {
      throw AppError.notFound('Cita no encontrada en esta organización');
    }

    if (!canReadAll) {
      const ownsAsClient = actor.role === 'cliente' && appt.clientUuid === actor.clientUuid;
      const ownsAsProf = actor.role === 'profesional' && appt.professionalUuid === actor.professionalUuid;
      if (!ownsAsClient && !ownsAsProf) {
        throw AppError.forbidden('No puedes consultar citas asignadas a otros usuarios');
      }
    }

    return this.hydrateOne(actor.tenantId, appt);
  }

  async create(actor, payload, { idempotencyKey = null } = {}) {
    const canCreateAll = await this.authorizationPolicy.hasPermission(actor, 'appointments:create');
    const canCreateOwn = await this.authorizationPolicy.hasPermission(actor, 'appointments:create:own');

    if (!canCreateAll && !canCreateOwn) {
      throw AppError.forbidden('No tienes permiso para registrar citas');
    }

    let clientUuid;
    if (canCreateAll && payload.clientUuid) {
      clientUuid = assertUuid(payload.clientUuid, 'clientUuid');
    } else if (canCreateOwn && actor.clientUuid) {
      if (payload.clientUuid && payload.clientUuid !== actor.clientUuid && !canCreateAll) {
        throw AppError.forbidden('Un cliente solo puede reservar citas a su propio nombre');
      }
      clientUuid = actor.clientUuid;
    } else {
      throw AppError.unprocessable('El identificador de cliente es obligatorio', { field: 'clientUuid' });
    }

    const professionalUuid = assertUuid(payload.professionalUuid, 'professionalUuid');
    const serviceUuid = assertUuid(payload.serviceUuid, 'serviceUuid');
    const startDate = validateIsoDateString(payload.startAt, 'startAt');
    const notes = cleanString(payload.notes);

    const cleanKey = cleanString(idempotencyKey);
    const fingerprint = cleanKey
      ? bookingFingerprint({ clientUuid, professionalUuid, serviceUuid, startAt: startDate, notes })
      : undefined;

    const findRetry = async () => {
      if (!cleanKey) return null;
      const existing = await this.appointmentRepo.findByIdempotencyKey(actor.tenantId, cleanKey);
      if (!existing) return null;

      const ownsRetry = existing.createdByUuid === actor.userUuid;
      const canReadResult = canCreateAll || existing.clientUuid === actor.clientUuid;
      const unchanged = existing.createdAt && existing.createdAt.getTime() === existing.updatedAt?.getTime();
      // Las citas antiguas solo permiten comparar su contenido si sigue siendo el original.
      const sameRequest = existing.idempotencyFingerprint
        ? existing.idempotencyFingerprint === fingerprint
        : unchanged && bookingFingerprint(existing) === fingerprint;
      if (!ownsRetry || !canReadResult || !sameRequest) {
        throw AppError.conflict('La clave de reintento no corresponde a esta reserva', 'IDEMPOTENCY_CONFLICT');
      }
      return existing;
    };

    const existing = await findRetry();
    if (existing) return this.hydrateOne(actor.tenantId, existing);

    const lockKey = professionalScheduleKey(actor.tenantId, professionalUuid);
    const { appointment, created, timezone } = await this.scheduleMutex.runExclusive(lockKey, async () => {
      const retry = await findRetry();
      if (retry) return { appointment: retry, created: false };

      const [org, client, professional, service] = await Promise.all([
        this.organizationRepo.findByUuid(actor.tenantId),
        this.clientRepo.findByUuid(actor.tenantId, clientUuid),
        this.professionalRepo.findByUuid(actor.tenantId, professionalUuid),
        this.serviceRepo.findByUuid(actor.tenantId, serviceUuid),
      ]);
      if (!org) throw AppError.notFound('Organización no encontrada');
      if (!client?.active) throw AppError.notFound('Cliente no encontrado en esta organización');
      if (!professional?.active) throw AppError.notFound('Profesional activo no encontrado en esta organización');
      if (!service?.active) throw AppError.notFound('Servicio activo no encontrado en esta organización');

      const timezone = org.timezone || 'America/Lima';
      const endDate = dayjs(startDate).add(service.durationMinutes, 'minute').toDate();
      await this.assertBookableInterval(actor.tenantId, professional, startDate, endDate, timezone);

      const appointment = await this.appointmentRepo.create(actor.tenantId, {
        clientUuid,
        professionalUuid,
        serviceUuid,
        startAt: startDate,
        endAt: endDate,
        agreedDurationMinutes: service.durationMinutes,
        agreedPrice: service.price,
        currency: org.currency || 'PEN',
        status: 'programada',
        notes,
        ...(cleanKey ? { idempotencyKey: cleanKey, idempotencyFingerprint: fingerprint } : {}),
        createdByUuid: actor.userUuid,
      });
      return { appointment, created: true, timezone };
    }).catch(async (error) => {
      if (cleanKey && error.code === 11000) {
        const retry = await findRetry();
        if (retry) return { appointment: retry, created: false };
      }
      throw error;
    });

    const dto = await this.hydrateOne(actor.tenantId, appointment);
    if (created) await this.notifySavedAppointment(actor.tenantId, dto, 'created', timezone);
    return dto;
  }

  async updateDetails(actor, uuid, payload) {
    await this.authorizationPolicy.authorize(actor, 'appointments:update');
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    const updatedDoc = await this.withLockedAppointment(actor.tenantId, cleanUuid, async (existing) => {
      if (!PENDING_APPOINTMENT_STATUSES.includes(existing.status)) {
        throw AppError.conflict('Solo se pueden editar citas en estado programada o confirmada', 'INVALID_STATE');
      }

      const nextClientUuid = payload.clientUuid ? assertUuid(payload.clientUuid, 'clientUuid') : existing.clientUuid;
      const nextServiceUuid = payload.serviceUuid ? assertUuid(payload.serviceUuid, 'serviceUuid') : existing.serviceUuid;
      const [client, professional] = await Promise.all([
        this.clientRepo.findByUuid(actor.tenantId, nextClientUuid),
        this.professionalRepo.findByUuid(actor.tenantId, existing.professionalUuid),
      ]);
      if (!client?.active) throw AppError.notFound('Cliente no encontrado en esta organización');
      if (!professional?.active) throw AppError.notFound('Profesional no encontrado en esta organización');

      const updates = {
        clientUuid: nextClientUuid,
        serviceUuid: nextServiceUuid,
        notes: payload.notes !== undefined ? cleanString(payload.notes) : existing.notes,
      };

      if (nextServiceUuid !== existing.serviceUuid) {
        const [org, service] = await Promise.all([
          this.organizationRepo.findByUuid(actor.tenantId),
          this.serviceRepo.findByUuid(actor.tenantId, nextServiceUuid),
        ]);
        if (!service?.active) throw AppError.notFound('Servicio activo no encontrado en esta organización');
        const nextEndAt = dayjs(existing.startAt).add(service.durationMinutes, 'minute').toDate();
        await this.assertBookableInterval(
          actor.tenantId, professional, existing.startAt, nextEndAt, org?.timezone || 'America/Lima', cleanUuid,
        );
        updates.endAt = nextEndAt;
        updates.agreedDurationMinutes = service.durationMinutes;
        updates.agreedPrice = service.price;
      }

      return this.appointmentRepo.updateByUuid(actor.tenantId, cleanUuid, updates);
    });

    return this.hydrateOne(actor.tenantId, updatedDoc);
  }

  async assertCanReschedule(actor, existing) {
    const canRescheduleAll = await this.authorizationPolicy.hasPermission(actor, 'appointments:reschedule');
    const canRescheduleOwn = await this.authorizationPolicy.hasPermission(actor, 'appointments:reschedule:own');
    if (!canRescheduleAll && !canRescheduleOwn) {
      throw AppError.forbidden('No tienes permiso para reprogramar citas');
    }

    if (!canRescheduleAll) {
      if (actor.role !== 'cliente' || existing.clientUuid !== actor.clientUuid) {
        throw AppError.forbidden('Solo puedes reprogramar tus propias citas');
      }
      if (new Date(existing.startAt).getTime() <= Date.now()) {
        throw AppError.conflict('No puedes reprogramar una cita cuyo horario de inicio ya pasó', 'PAST_APPOINTMENT');
      }
    }

    if (!PENDING_APPOINTMENT_STATUSES.includes(existing.status)) {
      throw AppError.conflict('Solo pueden reprogramarse citas programadas o confirmadas', 'INVALID_STATE');
    }
  }

  async getReschedulableAppointment(actor, uuid) {
    const appointment = await this.requireAppointment(actor.tenantId, assertUuid(uuid, 'appointmentUuid'));
    await this.assertCanReschedule(actor, appointment);
    return appointment;
  }

  async reschedule(actor, uuid, payload) {
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    const requestedProfessionalUuid = payload.professionalUuid ? assertUuid(payload.professionalUuid, 'professionalUuid') : null;
    const newStart = validateIsoDateString(payload.startAt, 'startAt');
    const { appointment, timezone, changedSchedule } = await this.withLockedAppointment(actor.tenantId, cleanUuid, async (existing) => {
      await this.assertCanReschedule(actor, existing);
      const targetProfessionalUuid = requestedProfessionalUuid || existing.professionalUuid;
      const notes = payload.notes === undefined ? existing.notes : cleanString(payload.notes);
      const changedSchedule = targetProfessionalUuid !== existing.professionalUuid || newStart.getTime() !== existing.startAt.getTime();
      const [org, professional] = await Promise.all([
        this.organizationRepo.findByUuid(actor.tenantId),
        this.professionalRepo.findByUuid(actor.tenantId, targetProfessionalUuid),
      ]);
      if (!org) throw AppError.notFound('Organización no encontrada');
      if (!professional?.active) throw AppError.notFound('Profesional activo no encontrado en esta organización');

      const timezone = org.timezone || 'America/Lima';
      const newEnd = dayjs(newStart).add(existing.agreedDurationMinutes, 'minute').toDate();
      await this.assertBookableInterval(actor.tenantId, professional, newStart, newEnd, timezone, cleanUuid);
      if (!changedSchedule && notes === existing.notes) return { appointment: existing, changedSchedule };
      const appointment = await this.appointmentRepo.updateByUuid(actor.tenantId, cleanUuid, {
        professionalUuid: targetProfessionalUuid,
        startAt: newStart,
        endAt: newEnd,
        notes,
      });
      return { appointment, timezone, changedSchedule };
    }, requestedProfessionalUuid);

    const dto = await this.hydrateOne(actor.tenantId, appointment);
    if (changedSchedule) await this.notifySavedAppointment(actor.tenantId, dto, 'rescheduled', timezone);
    return dto;
  }

  async authorizeStatusChange(actor, existing, targetStatus) {
    if (targetStatus === 'confirmada') {
      await this.authorizationPolicy.authorize(actor, 'appointments:confirm');
    } else if (targetStatus === 'completada') {
      await this.authorizationPolicy.authorize(actor, 'appointments:complete');
      if (actor.role === 'profesional' && existing.professionalUuid !== actor.professionalUuid) {
        throw AppError.forbidden('Solo puedes completar citas asignadas a tu agenda');
      }
    } else if (targetStatus === 'no_asistio') {
      await this.authorizationPolicy.authorize(actor, 'appointments:no_show');
      if (actor.role === 'profesional' && existing.professionalUuid !== actor.professionalUuid) {
        throw AppError.forbidden('Solo puedes marcar inasistencias en citas asignadas a tu agenda');
      }
    } else if (targetStatus === 'cancelada') {
      const canCancelAll = await this.authorizationPolicy.hasPermission(actor, 'appointments:cancel');
      const canCancelOwn = await this.authorizationPolicy.hasPermission(actor, 'appointments:cancel:own');
      if (!canCancelAll && !canCancelOwn) {
        throw AppError.forbidden('No tienes permiso para cancelar citas');
      }
      if (!canCancelAll) {
        if (actor.role !== 'cliente' || existing.clientUuid !== actor.clientUuid) {
          throw AppError.forbidden('Solo puedes cancelar tus propias citas');
        }
        if (new Date(existing.startAt).getTime() <= Date.now()) {
          throw AppError.conflict('No puedes cancelar una cita que ya inició', 'PAST_APPOINTMENT');
        }
      }
    }
  }

  async transitionStatus(actor, uuid, { status, cancelReason = '' }) {
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    const targetStatus = cleanString(status);
    if (!APPOINTMENT_STATUSES.includes(targetStatus) || targetStatus === 'programada') {
      throw AppError.unprocessable('Estado destino inválido para transición');
    }

    const { appointment, changed } = await this.withLockedAppointment(actor.tenantId, cleanUuid, async (existing) => {
      await this.authorizeStatusChange(actor, existing, targetStatus);
      if (existing.status === targetStatus && (targetStatus === 'confirmada' || targetStatus === 'cancelada')) {
        return { appointment: existing, changed: false };
      }
      if (!ALLOWED_TRANSITIONS[existing.status]?.has(targetStatus)) {
        throw AppError.conflict(
          `Transición de estado no permitida: ${existing.status} → ${targetStatus}`,
          'INVALID_STATE_TRANSITION',
        );
      }

      const now = Date.now();
      if (targetStatus === 'completada' && now < existing.startAt.getTime()) {
        throw AppError.conflict('Puedes completar la cita a partir de su hora de inicio', 'APPOINTMENT_NOT_STARTED');
      }
      if (targetStatus === 'no_asistio' && now < existing.endAt.getTime()) {
        throw AppError.conflict('Puedes registrar la inasistencia a partir de la hora de fin', 'APPOINTMENT_NOT_ENDED');
      }

      const appointment = await this.appointmentRepo.updateByUuid(actor.tenantId, cleanUuid, {
        status: targetStatus,
        ...(targetStatus === 'cancelada' ? { cancelReason: cleanString(cancelReason) || 'Cancelada desde plataforma' } : {}),
      });
      return { appointment, changed: true };
    });

    const dto = await this.hydrateOne(actor.tenantId, appointment);
    if (!changed) return dto;
    const eventMap = {
      confirmada: 'confirmed',
      cancelada: 'cancelled',
      completada: 'completed',
      no_asistio: 'no_show',
    };
    await this.notifySavedAppointment(actor.tenantId, dto, eventMap[targetStatus]);
    return dto;
  }

  async removeCancelled(actor, uuid) {
    await this.authorizationPolicy.authorize(actor, 'appointments:delete');
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    return this.withLockedAppointment(actor.tenantId, cleanUuid, async (existing) => {
      if (existing.status !== 'cancelada') {
        throw AppError.conflict(
          'Solo pueden eliminarse citas en estado cancelada registradas por error (HU-022)',
          'ONLY_CANCELLED_DELETABLE',
        );
      }
      await this.appointmentRepo.deleteByUuid(actor.tenantId, cleanUuid);
      return { deleted: true, uuid: cleanUuid };
    });
  }
}
