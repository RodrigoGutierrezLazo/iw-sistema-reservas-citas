import { AppError } from '../utils/AppError.js';

/**
 * Guardián multiinquilino (S-08 / HU-047):
 * El tenant efectivo proviene siempre del token JWT.
 * Cualquier tenantId explícito enviado desde cliente que contradiga req.auth.tenantId se rechaza con 403.
 */
export function tenantGuard(req, _res, next) {
  if (!req.auth?.tenantId) {
    return next(AppError.unauthorized('Contexto de organización no disponible'));
  }

  const candidates = [
    req.body?.tenantId,
    req.query?.tenantId,
    req.headers['x-tenant-id'],
  ].filter((v) => v !== undefined && v !== null && String(v).trim() !== '');

  for (const candidate of candidates) {
    if (String(candidate).trim() !== req.auth.tenantId) {
      return next(
        AppError.forbidden(
          'No puedes operar fuera de tu organización autenticada (tenantId contradictorio)',
          'TENANT_MISMATCH',
        ),
      );
    }
  }

  return next();
}
