import { AppError } from '../utils/AppError.js';

/**
 * Repositorio base multiinquilino (RNF-05 / S-08).
 * Exige tenantId explícito en toda operación de lectura, escritura o agregación.
 */
export class BaseTenantRepository {
  constructor(model) {
    this.model = model;
  }

  assertTenantId(tenantId) {
    if (!tenantId || typeof tenantId !== 'string' || tenantId.trim().length === 0) {
      throw new AppError(500, 'Error de aislamiento: tenantId es obligatorio en el repositorio', 'TENANT_REQUIRED');
    }
    return tenantId.trim();
  }

  scopedFilter(tenantId, filter = {}) {
    const cleanTenant = this.assertTenantId(tenantId);
    const { tenantId: _ignored, ...rest } = filter;
    return { ...rest, tenantId: cleanTenant };
  }

  async findMany(tenantId, filter = {}, { select = '-_id', sort = { createdAt: -1 }, limit = 0 } = {}) {
    const query = this.model.find(this.scopedFilter(tenantId, filter)).select(select).sort(sort);
    if (limit > 0) {
      query.limit(limit);
    }
    return query.lean();
  }

  async findPaginated(
    tenantId,
    filter = {},
    { page = 1, limit = 20, select = '-_id', sort = { createdAt: -1 } } = {},
  ) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 20));
    const scoped = this.scopedFilter(tenantId, filter);

    const [items, total] = await Promise.all([
      this.model
        .find(scoped)
        .select(select)
        .sort(sort)
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      this.model.countDocuments(scoped),
    ]);

    return {
      items,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async findByUuid(tenantId, uuid, select = '-_id') {
    if (!uuid) return null;
    return this.model.findOne(this.scopedFilter(tenantId, { uuid })).select(select).lean();
  }

  async findOne(tenantId, filter = {}, select = '-_id') {
    return this.model.findOne(this.scopedFilter(tenantId, filter)).select(select).lean();
  }

  async count(tenantId, filter = {}) {
    return this.model.countDocuments(this.scopedFilter(tenantId, filter));
  }

  async create(tenantId, payload) {
    const cleanTenant = this.assertTenantId(tenantId);
    const { _id: _omitId, tenantId: _omitTenant, ...safeData } = payload;
    const doc = await this.model.create({ ...safeData, tenantId: cleanTenant });
    return doc.toObject();
  }

  async updateByUuid(tenantId, uuid, updates, select = '-_id') {
    const { _id: _omitId, uuid: _omitUuid, tenantId: _omitTenant, ...safeUpdates } = updates;
    return this.model
      .findOneAndUpdate(this.scopedFilter(tenantId, { uuid }), { $set: safeUpdates }, { new: true, runValidators: true })
      .select(select)
      .lean();
  }

  async deleteByUuid(tenantId, uuid) {
    return this.model.findOneAndDelete(this.scopedFilter(tenantId, { uuid })).select('-_id').lean();
  }

  async aggregate(tenantId, pipeline = []) {
    const cleanTenant = this.assertTenantId(tenantId);
    return this.model.aggregate([{ $match: { tenantId: cleanTenant } }, ...pipeline]);
  }
}
