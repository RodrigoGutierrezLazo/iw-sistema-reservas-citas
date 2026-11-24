import { Organization } from '../models/Organization.js';

export class OrganizationRepository {
  async findAllActive() {
    return Organization.find({ active: true }).select('-_id').sort({ name: 1 }).lean();
  }

  async findByUuid(uuid) {
    if (!uuid) return null;
    return Organization.findOne({ uuid }).select('-_id').lean();
  }

  async findBySlug(slug) {
    if (!slug) return null;
    return Organization.findOne({ slug: String(slug).trim().toLowerCase() }).select('-_id').lean();
  }

  async create(data) {
    const doc = await Organization.create(data);
    return doc.toObject();
  }
}
