import { Appointment, PENDING_APPOINTMENT_STATUSES } from '../models/Appointment.js';
import { BaseTenantRepository } from './BaseTenantRepository.js';

function pendingForProfessional(professionalUuid, after) {
  return {
    professionalUuid,
    status: { $in: PENDING_APPOINTMENT_STATUSES },
    endAt: { $gt: after },
  };
}

export class AppointmentRepository extends BaseTenantRepository {
  constructor() {
    super(Appointment);
  }

  async findByIdempotencyKey(tenantId, idempotencyKey) {
    if (!idempotencyKey) return null;
    return this.findOne(tenantId, { idempotencyKey });
  }

  async distinctServiceUuids(tenantId, filter) {
    return this.model.distinct('serviceUuid', this.scopedFilter(tenantId, filter));
  }

  async findOverlappingForProfessional(
    tenantId,
    professionalUuid,
    startAt,
    endAt,
    { excludeUuid = null } = {},
  ) {
    const filter = {
      professionalUuid,
      status: { $ne: 'cancelada' },
      startAt: { $lt: new Date(endAt) },
      endAt: { $gt: new Date(startAt) },
    };
    if (excludeUuid) {
      filter.uuid = { $ne: excludeUuid };
    }
    return this.findMany(tenantId, filter, { sort: { startAt: 1 } });
  }

  async findPendingForProfessional(tenantId, professionalUuid, after, before) {
    const filter = pendingForProfessional(professionalUuid, after);
    if (before) filter.startAt = { $lt: before };
    return this.findMany(tenantId, filter, { sort: { startAt: 1 } });
  }

  async countByClient(tenantId, clientUuid) {
    return this.count(tenantId, { clientUuid });
  }

  async findClientUuidsForProfessional(tenantId, professionalUuid) {
    if (!professionalUuid) return [];
    return this.model.distinct('clientUuid', this.scopedFilter(tenantId, { professionalUuid }));
  }

  async countFuturePendingByProfessional(tenantId, professionalUuid, nowDate) {
    return this.count(tenantId, pendingForProfessional(professionalUuid, nowDate));
  }
}
