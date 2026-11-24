import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { toOrganizationDto, toUserDto } from '../dtos/mappers.js';
import { AppError } from '../utils/AppError.js';
import { assertNonEmptyName, cleanString } from '../validators/domainValidators.js';

export class AuthService {
  constructor({
    organizationRepo,
    userRepo,
    authorizationPolicy,
    notificationRepo,
  }) {
    this.organizationRepo = organizationRepo;
    this.userRepo = userRepo;
    this.authorizationPolicy = authorizationPolicy;
    this.notificationRepo = notificationRepo;
  }

  async listDemoTenants() {
    const orgs = await this.organizationRepo.findAllActive();
    const result = await Promise.all(
      orgs.map(async (org) => {
        const users = await this.userRepo.findMany(
          org.uuid,
          { active: true },
          { select: '-_id uuid name email role', sort: { role: 1, name: 1 } },
        );
        return {
          ...toOrganizationDto(org),
          demoAccounts: users.map((u) => ({
            uuid: u.uuid,
            name: u.name,
            email: u.email,
            role: u.role,
          })),
        };
      }),
    );
    return result;
  }

  async login({ organizationSlug, email, password }) {
    const slug = assertNonEmptyName(organizationSlug, 'organizationSlug', 80).toLowerCase();
    const cleanEmail = cleanString(email).toLowerCase();
    const rawPassword = typeof password === 'string' ? password : '';

    if (!cleanEmail || !rawPassword) {
      throw AppError.unprocessable('Ingresa tu correo electrónico y contraseña', { field: 'credentials' });
    }

    const org = await this.organizationRepo.findBySlug(slug);
    if (!org || !org.active) {
      throw AppError.unauthorized('Credenciales inválidas o organización inactiva', 'INVALID_CREDENTIALS');
    }

    const user = await this.userRepo.findByEmailWithSecret(org.uuid, cleanEmail);
    if (!user || !user.active) {
      throw AppError.unauthorized('Credenciales inválidas o usuario inactivo', 'INVALID_CREDENTIALS');
    }

    const matches = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!matches) {
      throw AppError.unauthorized('Credenciales inválidas', 'INVALID_CREDENTIALS');
    }

    const token = jwt.sign(
      {
        sub: user.uuid,
        tenantId: org.uuid,
        role: user.role,
        tv: Number(user.tokenVersion || 0),
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn },
    );

    const permissions = await this.authorizationPolicy.getPermissionsForRole(org.uuid, user.role);
    const unreadNotifications = await this.notificationRepo.countUnreadForUser(org.uuid, user.uuid);

    return {
      token,
      user: toUserDto(user),
      organization: toOrganizationDto(org),
      permissions,
      unreadNotifications,
    };
  }

  async getMe(actor) {
    const [user, org, permissions, unreadNotifications] = await Promise.all([
      this.userRepo.findByUuid(actor.tenantId, actor.userUuid, '-_id -passwordHash'),
      this.organizationRepo.findByUuid(actor.tenantId),
      this.authorizationPolicy.getPermissionsForRole(actor.tenantId, actor.role),
      this.notificationRepo.countUnreadForUser(actor.tenantId, actor.userUuid),
    ]);

    if (!user || !org) {
      throw AppError.unauthorized('Sesión inválida');
    }

    return {
      authenticated: true,
      user: toUserDto(user),
      organization: toOrganizationDto(org),
      permissions,
      unreadNotifications,
    };
  }

  async logout(actor) {
    await this.userRepo.incrementTokenVersion(actor.tenantId, actor.userUuid);
    return { ok: true };
  }
}
