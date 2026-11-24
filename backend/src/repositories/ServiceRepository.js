import { Service } from '../models/Service.js';
import { BaseTenantRepository } from './BaseTenantRepository.js';

export class ServiceRepository extends BaseTenantRepository {
  constructor() {
    super(Service);
  }

  async findByUuids(tenantId, uuids = []) {
    if (!uuids.length) return [];
    return this.findMany(
      tenantId,
      { uuid: { $in: uuids } },
      { select: '-_id uuid name category durationMinutes price' },
    );
  }
}
