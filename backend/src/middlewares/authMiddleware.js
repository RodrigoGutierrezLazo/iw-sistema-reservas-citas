import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function extractToken(req) {
  const cookieToken = req.cookies?.[env.cookieName];
  if (cookieToken && typeof cookieToken === 'string') {
    return cookieToken;
  }
  const authHeader = req.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function createAuthMiddleware(userRepo) {
  return async (req, _res, next) => {
    try {
      const token = extractToken(req);
      if (!token) {
        return next(AppError.unauthorized('Sesión no autenticada', 'TOKEN_MISSING'));
      }

      let payload;
      try {
        payload = jwt.verify(token, env.jwtSecret);
      } catch {
        return next(AppError.unauthorized('Tu sesión es inválida o ha expirado', 'TOKEN_INVALID'));
      }

      if (!payload?.sub || !payload?.tenantId) {
        return next(AppError.unauthorized('Token sin contexto de identidad válido', 'TOKEN_INVALID'));
      }

      const user = await userRepo.findActiveByUuidWithVersion(payload.tenantId, payload.sub);
      if (!user || Number(user.tokenVersion || 0) !== Number(payload.tv || 0)) {
        return next(AppError.unauthorized('La sesión ya fue cerrada o revocada', 'SESSION_REVOKED'));
      }

      req.auth = {
        userUuid: user.uuid,
        tenantId: user.tenantId,
        role: user.role,
        professionalUuid: user.professionalUuid || null,
        clientUuid: user.clientUuid || null,
        name: user.name,
        email: user.email,
      };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function createRequirePermission(authorizationPolicy, ...permissions) {
  return async (req, _res, next) => {
    try {
      if (!req.auth) {
        return next(AppError.unauthorized());
      }
      await authorizationPolicy.authorizeAny(req.auth, permissions);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
