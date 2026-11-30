import { AppError } from '../utils/AppError.js';
import { overlapsAnyInterval, workingIntervalsForDate } from '../utils/appointmentSchedule.js';
import { dayjs, getIsoWeekday, toTenantTime } from '../utils/date.js';
import { assertUuid, validateYmdDateString } from '../validators/domainValidators.js';

const SLOT_STEP_MINUTES = 15;

export class AvailabilityService {
  constructor({
    organizationRepo,
    professionalRepo,
    serviceRepo,
    appointmentRepo,
    appointmentService,
    authorizationPolicy,
  }) {
    this.organizationRepo = organizationRepo;
    this.professionalRepo = professionalRepo;
    this.serviceRepo = serviceRepo;
    this.appointmentRepo = appointmentRepo;
    this.appointmentService = appointmentService;
    this.authorizationPolicy = authorizationPolicy;
  }

  async getAvailableSlots(actor, { professionalUuid, date, serviceUuid, excludeAppointmentUuid = null }) {
    await this.authorizationPolicy.authorize(actor, 'availability:read');

    const cleanProfUuid = assertUuid(professionalUuid, 'professionalUuid');
    const cleanDate = validateYmdDateString(date, 'date');
    const appointment = excludeAppointmentUuid
      ? await this.appointmentService.getReschedulableAppointment(actor, excludeAppointmentUuid)
      : null;
    const cleanServiceUuid = appointment?.serviceUuid || assertUuid(serviceUuid, 'serviceUuid');

    const [org, prof, service] = await Promise.all([
      this.organizationRepo.findByUuid(actor.tenantId),
      this.professionalRepo.findByUuid(actor.tenantId, cleanProfUuid),
      appointment ? null : this.serviceRepo.findByUuid(actor.tenantId, cleanServiceUuid),
    ]);

    if (!org || !org.active) {
      throw AppError.notFound('Organización no encontrada');
    }
    if (!prof || !prof.active) {
      throw AppError.notFound('Profesional activo no encontrado en esta organización');
    }
    if (!appointment && !service?.active) {
      throw AppError.notFound('Servicio activo no encontrado en esta organización');
    }

    const tz = org.timezone || 'America/Lima';
    const durationMinutes = appointment ? appointment.agreedDurationMinutes : service.durationMinutes;
    const isoDay = getIsoWeekday(dayjs.tz(cleanDate, 'YYYY-MM-DD', tz));
    const schedules = (prof.schedules || []).filter((schedule) => schedule.dayOfWeek === isoDay);
    const workingIntervals = workingIntervalsForDate(schedules, cleanDate, tz);
    const slots = [];

    if (workingIntervals.length) {
      const existingAppointments = await this.appointmentRepo.findOverlappingForProfessional(
        actor.tenantId,
        cleanProfUuid,
        workingIntervals[0].startAt,
        workingIntervals.at(-1).endAt,
        { excludeUuid: appointment?.uuid },
      );
      const blocked = [...(prof.absences || []), ...existingAppointments];
      const now = Date.now();
      for (const interval of workingIntervals) {
        let start = dayjs(interval.startAt);
        while (true) {
          const startAt = start.toDate();
          const endAt = start.add(durationMinutes, 'minute').toDate();
          if (endAt > interval.endAt) break;
          if (startAt.getTime() > now && !overlapsAnyInterval(startAt, endAt, blocked)) {
            slots.push({
              startAt: startAt.toISOString(),
              endAt: endAt.toISOString(),
              startTime: toTenantTime(startAt, tz).format('HH:mm'),
              endTime: toTenantTime(endAt, tz).format('HH:mm'),
            });
          }
          start = start.add(SLOT_STEP_MINUTES, 'minute');
        }
      }
    }

    return {
      date: cleanDate,
      timezone: tz,
      professionalUuid: cleanProfUuid,
      serviceUuid: cleanServiceUuid,
      durationMinutes,
      schedule: schedules[0] || null,
      schedules,
      slots,
    };
  }
}
