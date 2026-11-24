import { AppError } from '../utils/AppError.js';
import {
  dayjs,
  getIsoWeekday,
  intervalsOverlap,
  parseTenantDateTime,
  toTenantTime,
} from '../utils/date.js';
import { assertUuid, validateYmdDateString } from '../validators/domainValidators.js';

const SLOT_STEP_MINUTES = 15;

export class AvailabilityService {
  constructor({
    organizationRepo,
    professionalRepo,
    serviceRepo,
    appointmentRepo,
    authorizationPolicy,
  }) {
    this.organizationRepo = organizationRepo;
    this.professionalRepo = professionalRepo;
    this.serviceRepo = serviceRepo;
    this.appointmentRepo = appointmentRepo;
    this.authorizationPolicy = authorizationPolicy;
  }

  async getAvailableSlots(actor, { professionalUuid, date, serviceUuid, excludeAppointmentUuid = null }) {
    await this.authorizationPolicy.authorize(actor, 'availability:read');

    const cleanProfUuid = assertUuid(professionalUuid, 'professionalUuid');
    const cleanServiceUuid = assertUuid(serviceUuid, 'serviceUuid');
    const cleanDate = validateYmdDateString(date, 'date');

    const [org, prof, service] = await Promise.all([
      this.organizationRepo.findByUuid(actor.tenantId),
      this.professionalRepo.findByUuid(actor.tenantId, cleanProfUuid),
      this.serviceRepo.findByUuid(actor.tenantId, cleanServiceUuid),
    ]);

    if (!org || !org.active) {
      throw AppError.notFound('Organización no encontrada');
    }
    if (!prof || !prof.active) {
      throw AppError.notFound('Profesional activo no encontrado en esta organización');
    }
    if (!service || !service.active) {
      throw AppError.notFound('Servicio activo no encontrado en esta organización');
    }

    const tz = org.timezone || 'America/Lima';
    const dayStart = dayjs.tz(cleanDate, 'YYYY-MM-DD', tz).startOf('day');
    const dayEnd = dayStart.add(1, 'day');
    const isoDay = getIsoWeekday(dayStart);

    const schedule = (prof.schedules || []).find((s) => s.dayOfWeek === isoDay);
    if (!schedule || !schedule.enabled) {
      return {
        date: cleanDate,
        timezone: tz,
        professionalUuid: cleanProfUuid,
        serviceUuid: cleanServiceUuid,
        durationMinutes: service.durationMinutes,
        schedule: schedule || null,
        slots: [],
      };
    }

    const shiftStart = parseTenantDateTime(cleanDate, schedule.startTime, tz);
    const shiftEnd = parseTenantDateTime(cleanDate, schedule.endTime, tz);

    const existingAppointments = await this.appointmentRepo.findActiveForProfessionalRange(
      actor.tenantId,
      cleanProfUuid,
      dayStart.toDate(),
      dayEnd.toDate(),
    );

    const blockingAppointments = existingAppointments.filter(
      (appt) => !excludeAppointmentUuid || appt.uuid !== excludeAppointmentUuid,
    );
    const absences = prof.absences || [];
    const nowTenant = toTenantTime(new Date(), tz);
    const slots = [];

    let cursor = shiftStart;
    while (true) {
      const slotEnd = cursor.add(service.durationMinutes, 'minute');
      if (slotEnd.isAfter(shiftEnd)) {
        break;
      }

      const isFuture = cursor.isAfter(nowTenant);
      const startDate = cursor.toDate();
      const endDate = slotEnd.toDate();

      const blockedByAbsence = absences.some((abs) =>
        intervalsOverlap(startDate, endDate, abs.startAt, abs.endAt),
      );
      const blockedByAppt = blockingAppointments.some((appt) =>
        intervalsOverlap(startDate, endDate, appt.startAt, appt.endAt),
      );

      if (isFuture && !blockedByAbsence && !blockedByAppt) {
        slots.push({
          startAt: startDate.toISOString(),
          endAt: endDate.toISOString(),
          startTime: cursor.format('HH:mm'),
          endTime: slotEnd.format('HH:mm'),
        });
      }

      cursor = cursor.add(SLOT_STEP_MINUTES, 'minute');
    }

    return {
      date: cleanDate,
      timezone: tz,
      professionalUuid: cleanProfUuid,
      serviceUuid: cleanServiceUuid,
      durationMinutes: service.durationMinutes,
      schedule: {
        dayOfWeek: schedule.dayOfWeek,
        startTime: schedule.startTime,
        endTime: schedule.endTime,
        enabled: true,
      },
      slots,
    };
  }
}
