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

export function createAuthMiddleware(authService) {
  return async (req, _res, next) => {
    try {
      req.auth = await authService.authenticate(extractToken(req));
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
