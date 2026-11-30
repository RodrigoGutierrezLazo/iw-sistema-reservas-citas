import { User } from '../models/User.js';
import { BaseTenantRepository } from './BaseTenantRepository.js';

export class UserRepository extends BaseTenantRepository {
  constructor() {
    super(User);
  }

  async findByEmailWithSecret(tenantId, email) {
    return this.model
      .findOne(this.scopedFilter(tenantId, { email: String(email).trim().toLowerCase() }))
      .lean();
  }

  async findActiveByUuidWithVersion(tenantId, uuid) {
    return this.model
      .findOne(this.scopedFilter(tenantId, { uuid, active: true }))
      .select('uuid tenantId name email phone role professionalUuid clientUuid active tokenVersion')
      .lean();
  }

  async incrementTokenVersion(tenantId, uuid) {
    return this.model
      .findOneAndUpdate(
        this.scopedFilter(tenantId, { uuid }),
        { $inc: { tokenVersion: 1 } },
        { new: true },
      )
      .select('-_id -passwordHash')
      .lean();
  }

  async setActiveAndRevokeSessions(tenantId, uuid, active) {
    return this.model
      .findOneAndUpdate(
        this.scopedFilter(tenantId, { uuid }),
        { $set: { active }, $inc: { tokenVersion: 1 } },
        { new: true, runValidators: true },
      )
      .select('-_id -passwordHash')
      .lean();
  }

  async countActiveAdmins(tenantId) {
    return this.count(tenantId, { role: 'admin', active: true });
  }

  async findUsersLinkedToProfessional(tenantId, professionalUuid) {
    return this.findMany(tenantId, { professionalUuid, role: 'profesional', active: true }, { select: '-_id -passwordHash' });
  }

  async findUsersLinkedToClient(tenantId, clientUuid) {
    return this.findMany(tenantId, { clientUuid, role: 'cliente', active: true }, { select: '-_id -passwordHash' });
  }
}
