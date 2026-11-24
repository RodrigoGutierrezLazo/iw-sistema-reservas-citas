import { RolePolicy } from '../models/RolePolicy.js';
import { BaseTenantRepository } from './BaseTenantRepository.js';

export class RolePolicyRepository extends BaseTenantRepository {
  constructor() {
    super(RolePolicy);
  }

  async findByRole(tenantId, role) {
    return this.findOne(tenantId, { role });
  }

  async upsertRolePermissions(tenantId, role, permissions) {
    const cleanTenant = this.assertTenantId(tenantId);
    return this.model
      .findOneAndUpdate(
        { tenantId: cleanTenant, role },
        { $set: { permissions }, $setOnInsert: { tenantId: cleanTenant, role } },
        { new: true, upsert: true, runValidators: true },
      )
      .select('-_id')
      .lean();
  }
}
