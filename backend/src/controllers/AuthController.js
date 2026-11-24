import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  };
}

export class AuthController {
  constructor(authService, userRepo) {
    this.authService = authService;
    this.userRepo = userRepo;
  }

  demoTenants = asyncHandler(async (_req, res) => {
    const tenants = await this.authService.listDemoTenants();
    res.status(200).json({ status: 'ok', data: tenants });
  });

  login = asyncHandler(async (req, res) => {
    const result = await this.authService.login(req.body || {});
    res.cookie(env.cookieName, result.token, getCookieOptions());
    res.status(200).json({
      status: 'ok',
      data: {
        user: result.user,
        organization: result.organization,
        permissions: result.permissions,
        unreadNotifications: result.unreadNotifications,
        // Solo para pruebas programáticas/Postman; el navegador usa exclusivamente la cookie HttpOnly
        token: result.token,
      },
    });
  });

  me = asyncHandler(async (req, res) => {
    const data = await this.authService.getMe(req.auth);
    res.status(200).json({ status: 'ok', data });
  });

  session = asyncHandler(async (req, res) => {
    const token = req.cookies?.[env.cookieName];
    if (!token) {
      return res.status(200).json({ status: 'ok', data: { authenticated: false } });
    }
    try {
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await this.userRepo.findActiveByUuidWithVersion(payload.tenantId, payload.sub);
      if (!user || Number(user.tokenVersion || 0) !== Number(payload.tv || 0)) {
        return res.status(200).json({ status: 'ok', data: { authenticated: false } });
      }
      const data = await this.authService.getMe({
        userUuid: user.uuid,
        tenantId: user.tenantId,
        role: user.role,
      });
      return res.status(200).json({ status: 'ok', data });
    } catch {
      return res.status(200).json({ status: 'ok', data: { authenticated: false } });
    }
  });

  logout = asyncHandler(async (req, res) => {
    if (req.auth) {
      await this.authService.logout(req.auth);
    }
    res.clearCookie(env.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.cookieSecure,
      path: '/',
    });
    res.setHeader('Clear-Site-Data', '"cookies", "storage", "cache"');
    res.status(200).json({ status: 'ok', message: 'Sesión cerrada correctamente' });
  });
}
