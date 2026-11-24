import { toClientDto } from '../dtos/mappers.js';
import { AppError } from '../utils/AppError.js';
import { assertUuid, cleanString, validatePersonContact } from '../validators/domainValidators.js';

export class ClientService {
  constructor({ clientRepo, appointmentRepo, authorizationPolicy }) {
    this.clientRepo = clientRepo;
    this.appointmentRepo = appointmentRepo;
    this.authorizationPolicy = authorizationPolicy;
  }

  async list(actor, { search = '', page = 1, limit = 20 } = {}) {
    await this.authorizationPolicy.authorize(actor, 'clients:read');
    const result = await this.clientRepo.searchPaginated(actor.tenantId, { search, page, limit });
    return {
      items: result.items.map(toClientDto),
      pagination: result.pagination,
    };
  }

  async getByUuid(actor, uuid) {
    const cleanUuid = assertUuid(uuid, 'clientUuid');
    if (actor.role === 'cliente' && actor.clientUuid === cleanUuid) {
      const ownClient = await this.clientRepo.findByUuid(actor.tenantId, cleanUuid);
      if (!ownClient) throw AppError.notFound('Cliente no encontrado');
      return toClientDto(ownClient);
    }

    await this.authorizationPolicy.authorize(actor, 'clients:read');
    const client = await this.clientRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!client) {
      throw AppError.notFound('Cliente no encontrado en esta organización');
    }
    return toClientDto(client);
  }

  async create(actor, payload) {
    await this.authorizationPolicy.authorize(actor, 'clients:create');
    const contact = validatePersonContact(payload);
    const notes = cleanString(payload.notes);

    const created = await this.clientRepo.create(actor.tenantId, {
      ...contact,
      notes,
      active: true,
    });
    return toClientDto(created);
  }

  async update(actor, uuid, payload) {
    await this.authorizationPolicy.authorize(actor, 'clients:update');
    const cleanUuid = assertUuid(uuid, 'clientUuid');
    const existing = await this.clientRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Cliente no encontrado en esta organización');
    }

    const merged = {
      name: payload.name !== undefined ? payload.name : existing.name,
      email: payload.email !== undefined ? payload.email : existing.email,
      phone: payload.phone !== undefined ? payload.phone : existing.phone,
    };
    const contact = validatePersonContact(merged);
    const updates = {
      ...contact,
      notes: payload.notes !== undefined ? cleanString(payload.notes) : existing.notes,
    };

    const updated = await this.clientRepo.updateByUuid(actor.tenantId, cleanUuid, updates);
    return toClientDto(updated);
  }

  async delete(actor, uuid) {
    await this.authorizationPolicy.authorize(actor, 'clients:delete');
    const cleanUuid = assertUuid(uuid, 'clientUuid');
    const existing = await this.clientRepo.findByUuid(actor.tenantId, cleanUuid);
    if (!existing) {
      throw AppError.notFound('Cliente no encontrado en esta organización');
    }

    const appointmentsCount = await this.appointmentRepo.countByClient(actor.tenantId, cleanUuid);
    if (appointmentsCount > 0) {
      throw AppError.conflict(
        `No se puede eliminar al cliente porque tiene ${appointmentsCount} cita(s) registrada(s) en el historial`,
        'CLIENT_HAS_APPOINTMENTS',
      );
    }

    await this.clientRepo.deleteByUuid(actor.tenantId, cleanUuid);
    return { deleted: true, uuid: cleanUuid };
  }
}
