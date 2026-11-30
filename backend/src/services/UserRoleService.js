import bcrypt from 'bcryptjs';
import { toRolePolicyDto, toUserDto } from '../dtos/mappers.js';
import {
  ALL_PERMISSIONS,
  getAssignablePermissions,
  ROLES,
} from '../policies/AuthorizationPolicy.js';
import { AppError } from '../utils/AppError.js';
import {
  assertEmailOptional,
  assertNonEmptyName,
  assertPhoneOptional,
  assertUuid,
  cleanString,
} from '../validators/domainValidators.js';

export class UserRoleService {
  constructor({
    userRepo,
    rolePolicyRepo,
    clientRepo,
    professionalRepo,
    authorizationPolicy,
  }) {
    this.userRepo = userRepo;
    this.rolePolicyRepo = rolePolicyRepo;
    this.clientRepo = clientRepo;
    this.professionalRepo = professionalRepo;
    this.authorizationPolicy = authorizationPolicy;
  }

  async listUsers(actor) {
    await this.authorizationPolicy.authorize(actor, 'users:manage');
    const users = await this.userRepo.findMany(
      actor.tenantId,
      {},
      { select: '-_id -passwordHash', sort: { role: 1, name: 1 } },
    );
    return users.map(toUserDto);
  }

  async resolveProfileUuid(repository, tenantId, uuid, field, profile) {
    if (uuid == null) {
      const created = await repository.create(tenantId, { ...profile, active: true });
      return created.uuid;
    }
    const existing = await repository.findByUuid(tenantId, assertUuid(uuid, field));
    if (!existing?.active) throw AppError.notFound('Ficha activa no encontrada en esta organización');
    return existing.uuid;
  }

  async resolveRoleLinks(tenantId, role, { professionalUuid, clientUuid }, { name, email, phone, specialty }) {
    if ((role !== 'profesional' && professionalUuid != null) || (role !== 'cliente' && clientUuid != null)) {
      throw AppError.unprocessable('La ficha indicada no corresponde al rol de la cuenta');
    }

    const links = { professionalUuid: null, clientUuid: null };
    if (role === 'profesional') {
      links.professionalUuid = await this.resolveProfileUuid(this.professionalRepo, tenantId, professionalUuid, 'professionalUuid', {
        name, email, phone, specialty: cleanString(specialty) || 'Atención General',
      });
    }
    if (role === 'cliente') {
      links.clientUuid = await this.resolveProfileUuid(this.clientRepo, tenantId, clientUuid, 'clientUuid', {
        name, email, phone, notes: 'Cuenta creada desde administración',
      });
    }
    return links;
  }

  async createUser(actor, payload) {
    await this.authorizationPolicy.authorize(actor, 'users:manage');
    const name = assertNonEmptyName(payload.name, 'name', 120);
    const email = assertEmailOptional(payload.email, 'email');
    if (!email) {
      throw AppError.unprocessable('El correo electrónico es obligatorio para crear una cuenta', {
        field: 'email',
      });
    }
    const phone = assertPhoneOptional(payload.phone, 'phone');
    const role = cleanString(payload.role);
    if (!ROLES.includes(role)) {
      throw AppError.unprocessable('Rol inválido');
    }

    const rawPassword = typeof payload.password === 'string' ? payload.password : '';
    if (rawPassword.length < 8) {
      throw AppError.unprocessable('La contraseña debe tener al menos 8 caracteres', {
        field: 'password',
      });
    }

    const links = await this.resolveRoleLinks(actor.tenantId, role, payload, {
      name, email, phone, specialty: payload.specialty,
    });
    const passwordHash = await bcrypt.hash(rawPassword, 12);
    const created = await this.userRepo.create(actor.tenantId, {
      name,
      email,
      phone,
      passwordHash,
      role,
      ...links,
      active: true,
      tokenVersion: 0,
    });
    return toUserDto(created);
  }

  async updateUserRole(actor, userUuid, { role, professionalUuid, clientUuid }) {
    await this.authorizationPolicy.authorize(actor, 'users:manage');
    const cleanUuid = assertUuid(userUuid, 'userUuid');
    const nextRole = cleanString(role);
    if (!ROLES.includes(nextRole)) {
      throw AppError.unprocessable('Rol inválido');
    }

    const existing = await this.userRepo.findByUuid(actor.tenantId, cleanUuid, '-_id -passwordHash');
    if (!existing) {
      throw AppError.notFound('Usuario no encontrado en esta organización');
    }

    if (existing.role === 'admin' && nextRole !== 'admin' && existing.active) {
      const adminsCount = await this.userRepo.countActiveAdmins(actor.tenantId);
      if (adminsCount <= 1) {
        throw AppError.conflict(
          'No puedes quitar el rol administrador al último administrador activo de la organización (S-05)',
          'LAST_ADMIN_PROTECTED',
        );
      }
    }

    const sameRole = existing.role === nextRole;
    const links = await this.resolveRoleLinks(actor.tenantId, nextRole, {
      professionalUuid: professionalUuid ?? (sameRole && nextRole === 'profesional' ? existing.professionalUuid : null),
      clientUuid: clientUuid ?? (sameRole && nextRole === 'cliente' ? existing.clientUuid : null),
    }, existing);
    const updated = await this.userRepo.updateByUuid(
      actor.tenantId,
      cleanUuid,
      { role: nextRole, ...links },
      '-_id -passwordHash',
    );
    return toUserDto(updated);
  }

  async updateUserStatus(actor, userUuid, active) {
    await this.authorizationPolicy.authorize(actor, 'users:manage');
    const cleanUuid = assertUuid(userUuid, 'userUuid');
    if (typeof active !== 'boolean') throw AppError.unprocessable('active debe ser un valor booleano');

    const existing = await this.userRepo.findByUuid(actor.tenantId, cleanUuid, '-_id -passwordHash');
    if (!existing) {
      throw AppError.notFound('Usuario no encontrado en esta organización');
    }
    if (existing.active === active) return toUserDto(existing);

    if (existing.role === 'admin' && !active && existing.active) {
      const adminsCount = await this.userRepo.countActiveAdmins(actor.tenantId);
      if (adminsCount <= 1) {
        throw AppError.conflict(
          'No puedes desactivar al último administrador activo de la organización (S-05)',
          'LAST_ADMIN_PROTECTED',
        );
      }
    }

    const updated = await this.userRepo.setActiveAndRevokeSessions(actor.tenantId, cleanUuid, active);
    return toUserDto(updated);
  }

  async listRolePolicies(actor) {
    await this.authorizationPolicy.authorize(actor, 'roles:manage');
    const policies = await Promise.all(
      ROLES.map(async (role) => {
        const stored = await this.rolePolicyRepo.findByRole(actor.tenantId, role);
        const assignable = getAssignablePermissions(role);
        return {
          uuid: stored?.uuid || null,
          tenantId: actor.tenantId,
          role,
          permissions: (stored?.permissions || []).filter((permission) => assignable.includes(permission)),
          assignable,
        };
      }),
    );

    return {
      roles: policies,
      catalog: ALL_PERMISSIONS,
    };
  }

  async updateRolePermissions(actor, role, permissions) {
    await this.authorizationPolicy.authorize(actor, 'roles:manage');
    const cleanRole = cleanString(role);
    if (!ROLES.includes(cleanRole)) {
      throw AppError.unprocessable('Rol inválido');
    }
    if (!Array.isArray(permissions)) {
      throw AppError.unprocessable('permissions debe ser un arreglo de permisos');
    }

    const assignable = getAssignablePermissions(cleanRole);
    if (permissions.some((permission) => !assignable.includes(permission))) {
      throw AppError.unprocessable('La lista contiene permisos desconocidos o incompatibles con el rol');
    }
    const sanitized = [...new Set(permissions)];

    if (cleanRole === 'admin') {
      for (const critical of ['roles:manage', 'users:manage']) {
        if (!sanitized.includes(critical)) {
          sanitized.push(critical);
        }
      }
    }

    const updated = await this.rolePolicyRepo.upsertRolePermissions(actor.tenantId, cleanRole, sanitized);
    return toRolePolicyDto(updated);
  }
}
