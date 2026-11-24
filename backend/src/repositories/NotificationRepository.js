import { Notification } from '../models/Notification.js';
import { BaseTenantRepository } from './BaseTenantRepository.js';

export class NotificationRepository extends BaseTenantRepository {
  constructor() {
    super(Notification);
  }

  async findForUser(tenantId, recipientUserUuid, { limit = 40 } = {}) {
    return this.findMany(
      tenantId,
      { recipientUserUuid },
      { sort: { createdAt: -1 }, limit },
    );
  }

  async countUnreadForUser(tenantId, recipientUserUuid) {
    return this.count(tenantId, { recipientUserUuid, read: false });
  }

  async markReadForUser(tenantId, uuid, recipientUserUuid) {
    return this.model
      .findOneAndUpdate(
        this.scopedFilter(tenantId, { uuid, recipientUserUuid }),
        { $set: { read: true, readAt: new Date() } },
        { new: true },
      )
      .select('-_id')
      .lean();
  }

  async markAllReadForUser(tenantId, recipientUserUuid) {
    const result = await this.model.updateMany(
      this.scopedFilter(tenantId, { recipientUserUuid, read: false }),
      { $set: { read: true, readAt: new Date() } },
    );
    return result.modifiedCount || 0;
  }
}
