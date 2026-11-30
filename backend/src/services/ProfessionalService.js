import crypto from 'node:crypto';
import { toProfessionalCatalogDto, toProfessionalDto } from '../dtos/mappers.js';
import { AppError } from '../utils/AppError.js';
import { fitsWorkingHours, professionalScheduleKey } from '../utils/appointmentSchedule.js';
import { toTenantTime } from '../utils/date.js';
import {
  assertNonEmptyName,
  assertUuid,
  cleanString,
  validateIsoDateString,
  validatePersonContact,
  validateScheduleList,
} from '../validators/domainValidators.js';

export class ProfessionalService {
  constructor({ organizationRepo, professionalRepo, appointmentRepo, authorizationPolicy, scheduleMutex }) {
    this.organizationRepo = organizationRepo;
    this.professionalRepo = professionalRepo;
    this.appointmentRepo = appointmentRepo;
    this.authorizationPolicy = authorizationPolicy;
    this.scheduleMutex = scheduleMutex;
  }

  async list(actor, { includeInactive = false } = {}) {
    await this.authorizationPolicy.authorize(actor, 'professionals:read');
    const canManage = await this.authorizationPolicy.hasPermission(actor, 'professionals:manage');
    const filter = includeInactive && canManage ? {} : { active: true };
    const items = await this.professionalRepo.findMany(actor.tenantId, filter, { sort: { name: 1 } });
    return items.map(actor.role === 'cliente' ? toProfessionalCatalogDto : toProfessionalDto);
  }

  async getByUuid(actor, uuid) {
    await this.authorizationPolicy.authorize(actor, 'professionals:read');
    const cleanUuid = assertUuid(uuid, 'professionalUuid');
    const prof = await this.professionalRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!prof || (actor.role === 'cliente' && !prof.active)) {
      throw AppError.notFound('Profesional no encontrado en esta organización');
    }
    return actor.role === 'cliente' ? toProfessionalCatalogDto(prof) : toProfessionalDto(prof);
  }

  async create(actor, payload) {
    await this.authorizationPolicy.authorize(actor, 'professionals:manage');
    const contact = validatePersonContact(payload);
    const specialty = assertNonEmptyName(payload.specialty || 'Atención General', 'specialty', 100);
    const schedules = payload.schedules ? validateScheduleList(payload.schedules) : undefined;

    const created = await this.professionalRepo.create(actor.tenantId, {
      ...contact,
      specialty,
      ...(schedules ? { schedules } : {}),
      active: true,
    });
    return toProfessionalDto(created);
  }

  async update(actor, uuid, payload) {
    await this.authorizationPolicy.authorize(actor, 'professionals:manage');
    const cleanUuid = assertUuid(uuid, 'professionalUuid');
    const existing = await this.professionalRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Profesional no encontrado en esta organización');
    }

    const contact = validatePersonContact({
      name: payload.name !== undefined ? payload.name : existing.name,
      email: payload.email !== undefined ? payload.email : existing.email,
      phone: payload.phone !== undefined ? payload.phone : existing.phone,
    });

    const specialty =
      payload.specialty !== undefined
        ? assertNonEmptyName(payload.specialty, 'specialty', 100)
        : existing.specialty;

    const updated = await this.professionalRepo.updateByUuid(actor.tenantId, cleanUuid, {
      ...contact,
      specialty,
    });
    return toProfessionalDto(updated);
  }

  async withScheduleLock(tenantId, uuid, update) {
    const cleanUuid = assertUuid(uuid, 'professionalUuid');
    return this.scheduleMutex.runExclusive(professionalScheduleKey(tenantId, cleanUuid), async () => {
      if (!(await this.professionalRepo.findByUuid(tenantId, cleanUuid))) {
        throw AppError.notFound('Profesional no encontrado en esta organización');
      }
      return toProfessionalDto(await update(cleanUuid));
    });
  }

  async updateSchedules(actor, uuid, schedules) {
    await this.authorizationPolicy.authorize(actor, 'schedules:manage');
    const validated = validateScheduleList(schedules);
    return this.withScheduleLock(actor.tenantId, uuid, async (cleanUuid) => {
      const [organization, pending] = await Promise.all([
        this.organizationRepo.findByUuid(actor.tenantId),
        this.appointmentRepo.findPendingForProfessional(actor.tenantId, cleanUuid, new Date()),
      ]);
      const timezone = organization?.timezone || 'America/Lima';
      const conflict = pending.find((appointment) =>
        !fitsWorkingHours(validated, appointment.startAt, appointment.endAt, timezone),
      );
      if (conflict) {
        const start = toTenantTime(conflict.startAt, timezone).format('DD/MM/YYYY HH:mm');
        throw AppError.conflict(
          `La jornada dejaría fuera la cita pendiente del ${start}. Reprográmala o cancélala primero.`,
          'SCHEDULE_CONFLICTS_WITH_APPOINTMENT',
        );
      }
      return this.professionalRepo.replaceSchedules(actor.tenantId, cleanUuid, validated);
    });
  }

  async addAbsence(actor, uuid, payload) {
    await this.authorizationPolicy.authorize(actor, 'schedules:manage');
    const startAt = validateIsoDateString(payload.startAt, 'startAt');
    const endAt = validateIsoDateString(payload.endAt, 'endAt');
    if (endAt.getTime() <= startAt.getTime()) {
      throw AppError.unprocessable('La fecha/hora de fin de la ausencia debe ser posterior al inicio');
    }

    const reason = cleanString(payload.reason) || 'Ausencia programada';
    return this.withScheduleLock(actor.tenantId, uuid, async (cleanUuid) => {
      const pending = await this.appointmentRepo.findPendingForProfessional(actor.tenantId, cleanUuid, startAt, endAt);
      if (pending.length) {
        throw AppError.conflict(
          'La ausencia coincide con una cita pendiente. Reprográmala o cancélala antes de bloquear el horario.',
          'ABSENCE_CONFLICTS_WITH_APPOINTMENT',
        );
      }
      return this.professionalRepo.addAbsence(actor.tenantId, cleanUuid, {
        uuid: crypto.randomUUID(), startAt, endAt, reason,
      });
    });
  }

  async removeAbsence(actor, uuid, absenceUuid) {
    await this.authorizationPolicy.authorize(actor, 'schedules:manage');
    const cleanAbsence = assertUuid(absenceUuid, 'absenceUuid');
    return this.withScheduleLock(actor.tenantId, uuid, (cleanUuid) =>
      this.professionalRepo.removeAbsence(actor.tenantId, cleanUuid, cleanAbsence),
    );
  }

  async setActive(actor, uuid, active) {
    await this.authorizationPolicy.authorize(actor, 'professionals:manage');
    const nextActive = Boolean(active);
    return this.withScheduleLock(actor.tenantId, uuid, async (cleanUuid) => {
      if (!nextActive) {
        const pendingCount = await this.appointmentRepo.countFuturePendingByProfessional(
          actor.tenantId, cleanUuid, new Date(),
        );
        if (pendingCount > 0) {
          throw AppError.conflict(
            `El profesional tiene ${pendingCount} cita(s) pendiente(s). Reprograma o cancela esas citas antes de retirarlo.`,
            'PROFESSIONAL_HAS_FUTURE_APPOINTMENTS',
          );
        }
      }
      return this.professionalRepo.updateByUuid(actor.tenantId, cleanUuid, { active: nextActive });
    });
  }
}
