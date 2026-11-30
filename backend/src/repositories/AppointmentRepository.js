import { Appointment } from '../models/Appointment.js';
import { BaseTenantRepository } from './BaseTenantRepository.js';

export class AppointmentRepository extends BaseTenantRepository {
  constructor() {
    super(Appointment);
  }

  async findByIdempotencyKey(tenantId, idempotencyKey) {
    if (!idempotencyKey) return null;
    return this.findOne(tenantId, { idempotencyKey });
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

  async findActiveForProfessionalRange(tenantId, professionalUuid, rangeStart, rangeEnd) {
    return this.findMany(
      tenantId,
      {
        professionalUuid,
        status: { $ne: 'cancelada' },
        startAt: { $lt: new Date(rangeEnd) },
        endAt: { $gt: new Date(rangeStart) },
      },
      { sort: { startAt: 1 } },
    );
  }

  async countByClient(tenantId, clientUuid) {
    return this.count(tenantId, { clientUuid });
  }

  async findClientUuidsForProfessional(tenantId, professionalUuid) {
    if (!professionalUuid) return [];
    return this.model.distinct('clientUuid', this.scopedFilter(tenantId, { professionalUuid }));
  }

  async countFuturePendingByProfessional(tenantId, professionalUuid, nowDate) {
    return this.count(tenantId, {
      professionalUuid,
      status: { $in: ['programada', 'confirmada'] },
      endAt: { $gt: new Date(nowDate) },
    });
  }
}
