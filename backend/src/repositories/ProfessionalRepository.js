import crypto from 'node:crypto';
import { Professional } from '../models/Professional.js';
import { BaseTenantRepository } from './BaseTenantRepository.js';

export class ProfessionalRepository extends BaseTenantRepository {
  constructor() {
    super(Professional);
  }

  async replaceSchedules(tenantId, uuid, schedules) {
    return this.model
      .findOneAndUpdate(
        this.scopedFilter(tenantId, { uuid }),
        { $set: { schedules } },
        { new: true, runValidators: true },
      )
      .select('-_id')
      .lean();
  }

  async addAbsence(tenantId, uuid, absence) {
    const entry = {
      uuid: absence.uuid || crypto.randomUUID(),
      startAt: absence.startAt,
      endAt: absence.endAt,
      reason: absence.reason || 'Ausencia programada',
    };
    return this.model
      .findOneAndUpdate(
        this.scopedFilter(tenantId, { uuid }),
        { $push: { absences: entry } },
        { new: true, runValidators: true },
      )
      .select('-_id')
      .lean();
  }

  async removeAbsence(tenantId, uuid, absenceUuid) {
    return this.model
      .findOneAndUpdate(
        this.scopedFilter(tenantId, { uuid }),
        { $pull: { absences: { uuid: absenceUuid } } },
        { new: true },
      )
      .select('-_id')
      .lean();
  }

  async findByUuids(tenantId, uuids = []) {
    if (!uuids.length) return [];
    return this.findMany(tenantId, { uuid: { $in: uuids } }, { select: '-_id uuid name specialty' });
  }
}
