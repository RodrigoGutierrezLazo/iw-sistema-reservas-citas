import { createHash } from 'node:crypto';
import { toAppointmentDto } from '../dtos/mappers.js';
import { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import { AppError } from '../utils/AppError.js';
import {
  dayjs,
  getIsoWeekday,
  intervalsOverlap,
  parseTenantDateTime,
  toTenantTime,
} from '../utils/date.js';
import { KeyedMutex } from '../utils/mutex.js';
import {
  assertUuid,
  cleanString,
  validateIsoDateString,
  validateYmdDateString,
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
  }) {
    this.organizationRepo = organizationRepo;
    this.clientRepo = clientRepo;
    this.professionalRepo = professionalRepo;
    this.serviceRepo = serviceRepo;
    this.appointmentRepo = appointmentRepo;
    this.authorizationPolicy = authorizationPolicy;
    this.notificationService = notificationService;
    this.mutex = new KeyedMutex();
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

  assertProfessionalAvailabilityWindow(prof, startDate, endDate, tz) {
    const startLocal = toTenantTime(startDate, tz);
    const endLocal = toTenantTime(endDate, tz);
    const nowLocal = toTenantTime(new Date(), tz);

    if (!startLocal.isAfter(nowLocal)) {
      throw AppError.unprocessable('No es posible programar ni mover citas a una fecha u hora pasada', {
        field: 'startAt',
      });
    }

    if (startLocal.format('YYYY-MM-DD') !== endLocal.format('YYYY-MM-DD')) {
      throw AppError.unprocessable('La cita debe iniciar y finalizar dentro de la misma jornada diaria');
    }

    const isoDay = getIsoWeekday(startLocal);
    const schedule = (prof.schedules || []).find((s) => s.dayOfWeek === isoDay);
    if (!schedule || !schedule.enabled) {
      throw AppError.conflict('El profesional no atiende en el día seleccionado', 'OUTSIDE_SCHEDULE');
    }

    const dayStr = startLocal.format('YYYY-MM-DD');
    const shiftStart = parseTenantDateTime(dayStr, schedule.startTime, tz);
    const shiftEnd = parseTenantDateTime(dayStr, schedule.endTime, tz);

    if (startLocal.isBefore(shiftStart) || endLocal.isAfter(shiftEnd)) {
      throw AppError.conflict(
        `El horario elegido queda fuera de la jornada del profesional (${schedule.startTime} - ${schedule.endTime})`,
        'OUTSIDE_SCHEDULE',
      );
    }

    const overlapsAbsence = (prof.absences || []).some((abs) =>
      intervalsOverlap(startDate, endDate, abs.startAt, abs.endAt),
    );
    if (overlapsAbsence) {
      throw AppError.conflict('El profesional tiene un bloqueo de ausencia en ese horario', 'PROFESSIONAL_ABSENCE');
    }
  }

  async list(actor, query = {}) {
    const canReadAll = await this.authorizationPolicy.hasPermission(actor, 'appointments:read:all');
    const canReadOwn = await this.authorizationPolicy.hasPermission(actor, 'appointments:read:own');
    if (!canReadAll && !canReadOwn) {
      throw AppError.forbidden('No tienes permiso para consultar citas');
    }

    const org = await this.organizationRepo.findByUuid(actor.tenantId);
    const tz = org?.timezone || 'America/Lima';

    const filter = {};
    if (!canReadAll) {
      if (actor.role === 'profesional') {
        if (!actor.professionalUuid) return { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } };
        filter.professionalUuid = actor.professionalUuid;
      } else if (actor.role === 'cliente') {
        if (!actor.clientUuid) return { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } };
        filter.clientUuid = actor.clientUuid;
      } else {
        throw AppError.forbidden('Alcance insuficiente para listar citas');
      }
    }

    if (query.professionalUuid && canReadAll) {
      filter.professionalUuid = assertUuid(query.professionalUuid, 'professionalUuid');
    }
    if (query.clientUuid && canReadAll) {
      filter.clientUuid = assertUuid(query.clientUuid, 'clientUuid');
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

    if (query.from || query.to) {
      filter.startAt = {};
      if (query.from) {
        const ymdFrom = validateYmdDateString(query.from, 'from');
        filter.startAt.$gte = dayjs.tz(ymdFrom, 'YYYY-MM-DD', tz).startOf('day').toDate();
      }
      if (query.to) {
        const ymdTo = validateYmdDateString(query.to, 'to');
        filter.startAt.$lte = dayjs.tz(ymdTo, 'YYYY-MM-DD', tz).endOf('day').toDate();
      }
    }

    const search = cleanString(query.search);
    if (search && canReadAll) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const matchingClients = await this.clientRepo.findMany(
        actor.tenantId,
        { $or: [{ name: regex }, { email: regex }, { phone: regex }] },
        { select: '-_id uuid' },
      );
      const uuids = matchingClients.map((c) => c.uuid);
      filter.clientUuid = uuids.length ? { $in: uuids } : '__no_match__';
    }

    const page = Number(query.page) || 1;
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 25));

    const result = await this.appointmentRepo.findPaginated(actor.tenantId, filter, {
      page,
      limit,
      sort: { startAt: 1 },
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

    const [org, client, prof, service] = await Promise.all([
      this.organizationRepo.findByUuid(actor.tenantId),
      this.clientRepo.findByUuid(actor.tenantId, clientUuid),
      this.professionalRepo.findByUuid(actor.tenantId, professionalUuid),
      this.serviceRepo.findByUuid(actor.tenantId, serviceUuid),
    ]);

    if (!org) throw AppError.notFound('Organización no encontrada');
    if (!client || !client.active) {
      throw AppError.notFound('Cliente no encontrado en esta organización');
    }
    if (!prof || !prof.active) {
      throw AppError.notFound('Profesional activo no encontrado en esta organización');
    }
    if (!service || !service.active) {
      throw AppError.notFound('Servicio activo no encontrado en esta organización');
    }

    const tz = org.timezone || 'America/Lima';
    const endDate = dayjs(startDate).add(service.durationMinutes, 'minute').toDate();
    this.assertProfessionalAvailabilityWindow(prof, startDate, endDate, tz);

    const lockKey = `${actor.tenantId}:${professionalUuid}`;
    const { appointment, created } = await this.mutex.runExclusive(lockKey, async () => {
      const retry = await findRetry();
      if (retry) return { appointment: retry, created: false };

      const overlapping = await this.appointmentRepo.findOverlappingForProfessional(
        actor.tenantId,
        professionalUuid,
        startDate,
        endDate,
      );

      if (overlapping.length > 0) {
        throw AppError.conflict(
          'El profesional ya cuenta con otra reserva que se solapa con el horario elegido',
          'APPOINTMENT_OVERLAP',
        );
      }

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
      return { appointment, created: true };
    }).catch(async (error) => {
      if (cleanKey && error.code === 11000) {
        const retry = await findRetry();
        if (retry) return { appointment: retry, created: false };
      }
      throw error;
    });

    const dto = await this.hydrateOne(actor.tenantId, appointment);
    if (created) await this.notificationService.notifyAppointmentEvent(actor.tenantId, dto, 'created', tz);
    return dto;
  }

  async updateDetails(actor, uuid, payload) {
    await this.authorizationPolicy.authorize(actor, 'appointments:update');
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    const existing = await this.appointmentRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Cita no encontrada en esta organización');
    }
    if (!['programada', 'confirmada'].includes(existing.status)) {
      throw AppError.conflict('Solo se pueden editar citas en estado programada o confirmada', 'INVALID_STATE');
    }

    const nextClientUuid = payload.clientUuid ? assertUuid(payload.clientUuid, 'clientUuid') : existing.clientUuid;
    const nextServiceUuid = payload.serviceUuid ? assertUuid(payload.serviceUuid, 'serviceUuid') : existing.serviceUuid;
    const nextNotes = payload.notes !== undefined ? cleanString(payload.notes) : existing.notes;

    const [org, client, service, prof] = await Promise.all([
      this.organizationRepo.findByUuid(actor.tenantId),
      this.clientRepo.findByUuid(actor.tenantId, nextClientUuid),
      this.serviceRepo.findByUuid(actor.tenantId, nextServiceUuid),
      this.professionalRepo.findByUuid(actor.tenantId, existing.professionalUuid),
    ]);

    if (!client || !client.active) throw AppError.notFound('Cliente no encontrado en esta organización');
    if (!service || !service.active) throw AppError.notFound('Servicio activo no encontrado en esta organización');
    if (!prof || !prof.active) throw AppError.notFound('Profesional no encontrado en esta organización');

    const lockKey = `${actor.tenantId}:${existing.professionalUuid}`;
    const updatedDoc = await this.mutex.runExclusive(lockKey, async () => {
      const updates = {
        clientUuid: nextClientUuid,
        serviceUuid: nextServiceUuid,
        notes: nextNotes,
      };

      if (nextServiceUuid !== existing.serviceUuid) {
        const nextEndAt = dayjs(existing.startAt).add(service.durationMinutes, 'minute').toDate();
        this.assertProfessionalAvailabilityWindow(prof, existing.startAt, nextEndAt, org?.timezone || 'America/Lima');
        const overlapping = await this.appointmentRepo.findOverlappingForProfessional(
          actor.tenantId,
          existing.professionalUuid,
          existing.startAt,
          nextEndAt,
          { excludeUuid: cleanUuid },
        );
        if (overlapping.length > 0) {
          throw AppError.conflict(
            'La duración del nuevo servicio se solapa con otra cita del profesional',
            'APPOINTMENT_OVERLAP',
          );
        }
        updates.endAt = nextEndAt;
        updates.agreedDurationMinutes = service.durationMinutes;
        updates.agreedPrice = service.price;
      }

      return this.appointmentRepo.updateByUuid(actor.tenantId, cleanUuid, updates);
    });

    return this.hydrateOne(actor.tenantId, updatedDoc);
  }

  async reschedule(actor, uuid, payload) {
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    const canRescheduleAll = await this.authorizationPolicy.hasPermission(actor, 'appointments:reschedule');
    const canRescheduleOwn = await this.authorizationPolicy.hasPermission(actor, 'appointments:reschedule:own');
    if (!canRescheduleAll && !canRescheduleOwn) {
      throw AppError.forbidden('No tienes permiso para reprogramar citas');
    }

    const existing = await this.appointmentRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Cita no encontrada en esta organización');
    }

    if (!canRescheduleAll) {
      if (actor.role !== 'cliente' || existing.clientUuid !== actor.clientUuid) {
        throw AppError.forbidden('Solo puedes reprogramar tus propias citas');
      }
      if (new Date(existing.startAt).getTime() <= Date.now()) {
        throw AppError.conflict('No puedes reprogramar una cita cuyo horario de inicio ya pasó', 'PAST_APPOINTMENT');
      }
    }

    if (!['programada', 'confirmada'].includes(existing.status)) {
      throw AppError.conflict('Solo pueden reprogramarse citas programadas o confirmadas', 'INVALID_STATE');
    }

    const targetProfUuid = payload.professionalUuid
      ? assertUuid(payload.professionalUuid, 'professionalUuid')
      : existing.professionalUuid;
    const newStart = validateIsoDateString(payload.startAt, 'startAt');
    const [org, prof] = await Promise.all([
      this.organizationRepo.findByUuid(actor.tenantId),
      this.professionalRepo.findByUuid(actor.tenantId, targetProfUuid),
    ]);

    if (!org) throw AppError.notFound('Organización no encontrada');
    if (!prof || !prof.active) {
      throw AppError.notFound('Profesional activo no encontrado en esta organización');
    }

    const tz = org.timezone || 'America/Lima';
    const newEnd = dayjs(newStart).add(existing.agreedDurationMinutes, 'minute').toDate();
    this.assertProfessionalAvailabilityWindow(prof, newStart, newEnd, tz);

    const lockKey = `${actor.tenantId}:${targetProfUuid}`;
    const updatedDoc = await this.mutex.runExclusive(lockKey, async () => {
      const overlapping = await this.appointmentRepo.findOverlappingForProfessional(
        actor.tenantId,
        targetProfUuid,
        newStart,
        newEnd,
        { excludeUuid: cleanUuid },
      );

      if (overlapping.length > 0) {
        throw AppError.conflict(
          'El nuevo horario se solapa con otra cita existente para ese profesional',
          'APPOINTMENT_OVERLAP',
        );
      }

      return this.appointmentRepo.updateByUuid(actor.tenantId, cleanUuid, {
        professionalUuid: targetProfUuid,
        startAt: newStart,
        endAt: newEnd,
        ...(payload.notes !== undefined ? { notes: cleanString(payload.notes) } : {}),
      });
    });

    const dto = await this.hydrateOne(actor.tenantId, updatedDoc);
    await this.notificationService.notifyAppointmentEvent(actor.tenantId, dto, 'rescheduled', tz);
    return dto;
  }

  async transitionStatus(actor, uuid, { status, cancelReason = '' }) {
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    const targetStatus = cleanString(status);
    if (!APPOINTMENT_STATUSES.includes(targetStatus) || targetStatus === 'programada') {
      throw AppError.unprocessable('Estado destino inválido para transición');
    }

    const existing = await this.appointmentRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Cita no encontrada en esta organización');
    }

    // Autorización granular por estado destino y rol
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

    // Idempotencia para confirmación/cancelación repetida (S-06)
    if (existing.status === targetStatus && (targetStatus === 'confirmada' || targetStatus === 'cancelada')) {
      return this.hydrateOne(actor.tenantId, existing);
    }

    const allowedNext = ALLOWED_TRANSITIONS[existing.status];
    if (!allowedNext || !allowedNext.has(targetStatus)) {
      throw AppError.conflict(
        `Transición de estado no permitida: ${existing.status} → ${targetStatus}`,
        'INVALID_STATE_TRANSITION',
      );
    }

    const updated = await this.appointmentRepo.updateByUuid(actor.tenantId, cleanUuid, {
      status: targetStatus,
      ...(targetStatus === 'cancelada' ? { cancelReason: cleanString(cancelReason) || 'Cancelada desde plataforma' } : {}),
    });

    const org = await this.organizationRepo.findByUuid(actor.tenantId);
    const dto = await this.hydrateOne(actor.tenantId, updated);
    const eventMap = {
      confirmada: 'confirmed',
      cancelada: 'cancelled',
      completada: 'completed',
      no_asistio: 'no_show',
    };
    await this.notificationService.notifyAppointmentEvent(
      actor.tenantId,
      dto,
      eventMap[targetStatus],
      org?.timezone || 'America/Lima',
    );
    return dto;
  }

  async removeCancelled(actor, uuid) {
    await this.authorizationPolicy.authorize(actor, 'appointments:delete');
    const cleanUuid = assertUuid(uuid, 'appointmentUuid');
    const existing = await this.appointmentRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Cita no encontrada en esta organización');
    }
    if (existing.status !== 'cancelada') {
      throw AppError.conflict(
        'Solo pueden eliminarse citas en estado cancelada registradas por error (HU-022)',
        'ONLY_CANCELLED_DELETABLE',
      );
    }
    await this.appointmentRepo.deleteByUuid(actor.tenantId, cleanUuid);
    return { deleted: true, uuid: cleanUuid };
  }
}
