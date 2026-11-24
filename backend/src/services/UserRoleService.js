import bcrypt from 'bcryptjs';
import { toRolePolicyDto, toUserDto } from '../dtos/mappers.js';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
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

    let professionalUuid = payload.professionalUuid
      ? assertUuid(payload.professionalUuid, 'professionalUuid')
      : null;
    let clientUuid = payload.clientUuid ? assertUuid(payload.clientUuid, 'clientUuid') : null;

    if (role === 'profesional' && !professionalUuid) {
      const prof = await this.professionalRepo.create(actor.tenantId, {
        name,
        email,
        phone,
        specialty: cleanString(payload.specialty) || 'Atención General',
        active: true,
      });
      professionalUuid = prof.uuid;
    }

    if (role === 'cliente' && !clientUuid) {
      const cli = await this.clientRepo.create(actor.tenantId, {
        name,
        email,
        phone,
        notes: 'Cuenta creada desde administración',
        active: true,
      });
      clientUuid = cli.uuid;
    }

    const passwordHash = await bcrypt.hash(rawPassword, 12);
    const created = await this.userRepo.create(actor.tenantId, {
      name,
      email,
      phone,
      passwordHash,
      role,
      professionalUuid,
      clientUuid,
      active: true,
      tokenVersion: 0,
    });
    return toUserDto(created);
  }

  async updateUserRole(actor, userUuid, role) {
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

    const updated = await this.userRepo.updateByUuid(
      actor.tenantId,
      cleanUuid,
      { role: nextRole },
      '-_id -passwordHash',
    );
    return toUserDto(updated);
  }

  async updateUserStatus(actor, userUuid, active) {
    await this.authorizationPolicy.authorize(actor, 'users:manage');
    const cleanUuid = assertUuid(userUuid, 'userUuid');
    const nextActive = Boolean(active);

    const existing = await this.userRepo.findByUuid(actor.tenantId, cleanUuid, '-_id -passwordHash');
    if (!existing) {
      throw AppError.notFound('Usuario no encontrado en esta organización');
    }

    if (existing.role === 'admin' && !nextActive && existing.active) {
      const adminsCount = await this.userRepo.countActiveAdmins(actor.tenantId);
      if (adminsCount <= 1) {
        throw AppError.conflict(
          'No puedes desactivar al último administrador activo de la organización (S-05)',
          'LAST_ADMIN_PROTECTED',
        );
      }
    }

    const updated = await this.userRepo.updateByUuid(
      actor.tenantId,
      cleanUuid,
      { active: nextActive },
      '-_id -passwordHash',
    );
    return toUserDto(updated);
  }

  async listRolePolicies(actor) {
    await this.authorizationPolicy.authorize(actor, 'roles:manage');
    const policies = await Promise.all(
      ROLES.map(async (role) => {
        const stored = await this.rolePolicyRepo.findByRole(actor.tenantId, role);
        if (stored) return toRolePolicyDto(stored);
        return {
          uuid: null,
          tenantId: actor.tenantId,
          role,
          permissions: [...(DEFAULT_ROLE_PERMISSIONS[role] || [])],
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

    const validSet = new Set(ALL_PERMISSIONS);
    const sanitized = [...new Set(permissions.filter((p) => validSet.has(p)))];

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
