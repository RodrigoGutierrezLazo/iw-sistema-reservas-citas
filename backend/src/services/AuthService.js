import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { DEMO_ORGANIZATIONS, DEMO_PASSWORD } from '../config/demo.js';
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

  listDemoTenants() {
    if (!env.demoEnabled) return [];
    return DEMO_ORGANIZATIONS.map(({ accounts, ...organization }) => ({
      ...organization,
      demoAccounts: Object.entries(accounts).map(([role, email]) => ({ role, email })),
    }));
  }

  async login({ organizationSlug, email, password }) {
    const slug = assertNonEmptyName(organizationSlug, 'organizationSlug', 80).toLowerCase();
    const cleanEmail = cleanString(email).toLowerCase();
    const rawPassword = typeof password === 'string' ? password : '';

    if (!cleanEmail || !rawPassword) {
      throw AppError.unprocessable('Ingresa tu correo electrónico y contraseña', { field: 'credentials' });
    }

    const isDemoCredential = rawPassword === DEMO_PASSWORD && DEMO_ORGANIZATIONS.some(
      (demo) => demo.slug === slug && Object.values(demo.accounts).includes(cleanEmail),
    );
    if (isDemoCredential && !env.demoEnabled && env.nodeEnv !== 'test') {
      throw AppError.unauthorized('Credenciales inválidas', 'INVALID_CREDENTIALS');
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
      { algorithm: 'HS256', expiresIn: env.jwtExpiresIn },
    );
    const { exp, iat } = jwt.decode(token);

    const permissions = await this.authorizationPolicy.getPermissionsForRole(org.uuid, user.role);
    const unreadNotifications = await this.notificationRepo.countUnreadForUser(org.uuid, user.uuid);

    return {
      token,
      sessionMaxAge: (exp - iat) * 1000,
      user: toUserDto(user),
      organization: toOrganizationDto(org),
      permissions,
      unreadNotifications,
    };
  }

  async authenticate(token) {
    if (!token) {
      throw AppError.unauthorized('Sesión no autenticada', 'TOKEN_MISSING');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      throw AppError.unauthorized('Tu sesión es inválida o ha expirado', 'TOKEN_INVALID');
    }
    if (
      typeof payload?.sub !== 'string' ||
      !payload.sub ||
      typeof payload.tenantId !== 'string' ||
      !payload.tenantId ||
      !Number.isInteger(payload.tv) ||
      payload.tv < 0 ||
      !Number.isInteger(payload.exp)
    ) {
      throw AppError.unauthorized('Token sin contexto de identidad válido', 'TOKEN_INVALID');
    }

    const [user, org] = await Promise.all([
      this.userRepo.findActiveByUuidWithVersion(payload.tenantId, payload.sub),
      this.organizationRepo.findByUuid(payload.tenantId),
    ]);
    if (!org?.active || !user || Number(user.tokenVersion ?? 0) !== payload.tv) {
      throw AppError.unauthorized('La sesión ya fue cerrada o revocada', 'SESSION_REVOKED');
    }

    return {
      userUuid: user.uuid,
      tenantId: user.tenantId,
      role: user.role,
      professionalUuid: user.role === 'profesional' ? user.professionalUuid || null : null,
      clientUuid: user.role === 'cliente' ? user.clientUuid || null : null,
      name: user.name,
      email: user.email,
    };
  }

  async getMe(actor) {
    const [user, org, permissions, unreadNotifications] = await Promise.all([
      this.userRepo.findByUuid(actor.tenantId, actor.userUuid, '-_id -passwordHash'),
      this.organizationRepo.findByUuid(actor.tenantId),
      this.authorizationPolicy.getPermissionsForRole(actor.tenantId, actor.role),
      this.notificationRepo.countUnreadForUser(actor.tenantId, actor.userUuid),
    ]);

    if (!user?.active || !org?.active) {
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
