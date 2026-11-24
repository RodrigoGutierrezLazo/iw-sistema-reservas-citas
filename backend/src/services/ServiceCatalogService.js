import { toServiceDto } from '../dtos/mappers.js';
import { AppError } from '../utils/AppError.js';
import { assertUuid, validateServicePayload } from '../validators/domainValidators.js';

export class ServiceCatalogService {
  constructor({ serviceRepo, authorizationPolicy }) {
    this.serviceRepo = serviceRepo;
    this.authorizationPolicy = authorizationPolicy;
  }

  async list(actor, { includeInactive = false } = {}) {
    await this.authorizationPolicy.authorize(actor, 'services:read');
    const canManage = await this.authorizationPolicy.hasPermission(actor, 'services:manage');
    const filter = includeInactive && canManage ? {} : { active: true };
    const items = await this.serviceRepo.findMany(actor.tenantId, filter, { sort: { category: 1, name: 1 } });
    return items.map(toServiceDto);
  }

  async getByUuid(actor, uuid) {
    await this.authorizationPolicy.authorize(actor, 'services:read');
    const cleanUuid = assertUuid(uuid, 'serviceUuid');
    const service = await this.serviceRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!service) {
      throw AppError.notFound('Servicio no encontrado en esta organización');
    }
    return toServiceDto(service);
  }

  async create(actor, payload) {
    await this.authorizationPolicy.authorize(actor, 'services:manage');
    const valid = validateServicePayload(payload, { partial: false });
    const created = await this.serviceRepo.create(actor.tenantId, {
      ...valid,
      active: true,
    });
    return toServiceDto(created);
  }

  async update(actor, uuid, payload) {
    await this.authorizationPolicy.authorize(actor, 'services:manage');
    const cleanUuid = assertUuid(uuid, 'serviceUuid');
    const existing = await this.serviceRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Servicio no encontrado en esta organización');
    }
    const valid = validateServicePayload(payload, { partial: true });
    const updated = await this.serviceRepo.updateByUuid(actor.tenantId, cleanUuid, valid);
    return toServiceDto(updated);
  }

  async setActive(actor, uuid, active) {
    await this.authorizationPolicy.authorize(actor, 'services:manage');
    const cleanUuid = assertUuid(uuid, 'serviceUuid');
    const existing = await this.serviceRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Servicio no encontrado en esta organización');
    }
    const updated = await this.serviceRepo.updateByUuid(actor.tenantId, cleanUuid, {
      active: Boolean(active),
    });
    return toServiceDto(updated);
  }
}
