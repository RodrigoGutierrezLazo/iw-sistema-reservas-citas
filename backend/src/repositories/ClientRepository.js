import { Client } from '../models/Client.js';
import { BaseTenantRepository } from './BaseTenantRepository.js';

export class ClientRepository extends BaseTenantRepository {
  constructor() {
    super(Client);
  }

  async searchPaginated(tenantId, { search = '', page = 1, limit = 20, clientUuids } = {}) {
    const filter = { active: true };
    if (clientUuids) filter.uuid = { $in: clientUuids };
    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }
    return this.findPaginated(tenantId, filter, { page, limit, sort: { name: 1 } });
  }

  async findByUuids(tenantId, uuids = []) {
    if (!uuids.length) return [];
    return this.findMany(tenantId, { uuid: { $in: uuids } }, { select: '-_id uuid name email phone' });
  }
}
