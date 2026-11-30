import { AppError } from '../utils/AppError.js';

export const ROLES = ['admin', 'recepcionista', 'profesional', 'cliente'];

export const ALL_PERMISSIONS = [
  'clients:read',
  'clients:create',
  'clients:update',
  'clients:delete',
  'professionals:read',
  'professionals:manage',
  'schedules:manage',
  'services:read',
  'services:manage',
  'availability:read',
  'appointments:read:all',
  'appointments:read:own',
  'appointments:create',
  'appointments:create:own',
  'appointments:update',
  'appointments:reschedule',
  'appointments:reschedule:own',
  'appointments:cancel',
  'appointments:cancel:own',
  'appointments:confirm',
  'appointments:complete',
  'appointments:no_show',
  'appointments:delete',
  'dashboard:read',
  'users:manage',
  'roles:manage',
  'notifications:read:own',
];

export const DEFAULT_ROLE_PERMISSIONS = {
  admin: [...ALL_PERMISSIONS],
  recepcionista: [
    'clients:read',
    'clients:create',
    'clients:update',
    'professionals:read',
    'services:read',
    'availability:read',
    'appointments:read:all',
    'appointments:create',
    'appointments:update',
    'appointments:reschedule',
    'appointments:cancel',
    'appointments:confirm',
    'notifications:read:own',
  ],
  profesional: [
    'clients:read',
    'professionals:read',
    'services:read',
    'availability:read',
    'appointments:read:own',
    'appointments:complete',
    'appointments:no_show',
    'notifications:read:own',
  ],
  cliente: [
    'professionals:read',
    'services:read',
    'availability:read',
    'appointments:read:own',
    'appointments:create:own',
    'appointments:reschedule:own',
    'appointments:cancel:own',
    'notifications:read:own',
  ],
};

const ADMIN_PERMISSIONS = ['users:manage', 'roles:manage', 'appointments:delete'];

export function getAssignablePermissions(role) {
  if (role === 'admin') return ALL_PERMISSIONS;
  if (role === 'recepcionista') {
    return ALL_PERMISSIONS.filter((permission) => !ADMIN_PERMISSIONS.includes(permission));
  }
  if (role === 'profesional' || role === 'cliente') return DEFAULT_ROLE_PERMISSIONS[role];
  return [];
}

/**
 * Política de autorización centralizada (RNF-04 / RNF-06 / HU-044 / HU-045 / HU-056).
 * Denegación por defecto: toda operación en capa de servicios valida permisos aquí.
 */
export class AuthorizationPolicy {
  constructor(rolePolicyRepo) {
    this.rolePolicyRepo = rolePolicyRepo;
  }

  async getPermissionsForRole(tenantId, role) {
    if (!ROLES.includes(role)) {
      return [];
    }
    const stored = await this.rolePolicyRepo.findByRole(tenantId, role);
    const assignable = getAssignablePermissions(role);
    return Array.isArray(stored?.permissions)
      ? stored.permissions.filter((permission) => assignable.includes(permission))
      : [];
  }

  async hasPermission(actor, permission) {
    if (!actor || !actor.tenantId || !actor.role) return false;
    const perms = await this.getPermissionsForRole(actor.tenantId, actor.role);
    return perms.includes(permission);
  }

  async hasAnyPermission(actor, permissions = []) {
    if (!actor || !actor.tenantId || !actor.role) return false;
    const perms = await this.getPermissionsForRole(actor.tenantId, actor.role);
    return permissions.some((perm) => perms.includes(perm));
  }

  async authorize(actor, permission, message = 'No tienes permiso para ejecutar esta operación') {
    const allowed = await this.hasPermission(actor, permission);
    if (!allowed) {
      throw AppError.forbidden(message, 'RBAC_FORBIDDEN');
    }
  }

  async authorizeAny(actor, permissions = [], message = 'No tienes permiso para ejecutar esta operación') {
    const allowed = await this.hasAnyPermission(actor, permissions);
    if (!allowed) {
      throw AppError.forbidden(message, 'RBAC_FORBIDDEN');
    }
  }
}
