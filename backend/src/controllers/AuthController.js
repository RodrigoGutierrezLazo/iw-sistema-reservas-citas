import { DEMO_PASSWORD } from '../config/demo.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
  };
}

export class AuthController {
  constructor(authService) {
    this.authService = authService;
  }

  demoTenants = asyncHandler(async (_req, res) => {
    const tenants = this.authService.listDemoTenants();
    res.status(200).json({
      status: 'ok',
      data: tenants,
      ...(tenants.length ? { demoPassword: DEMO_PASSWORD } : {}),
    });
  });

  login = asyncHandler(async (req, res) => {
    const result = await this.authService.login(req.body || {});
    res.cookie(env.cookieName, result.token, { ...getCookieOptions(), maxAge: result.sessionMaxAge });
    res.status(200).json({
      status: 'ok',
      data: {
        user: result.user,
        organization: result.organization,
        permissions: result.permissions,
        unreadNotifications: result.unreadNotifications,
      },
    });
  });

  me = asyncHandler(async (req, res) => {
    const data = await this.authService.getMe(req.auth);
    res.status(200).json({ status: 'ok', data });
  });

  session = asyncHandler(async (req, res) => {
    const token = req.cookies?.[env.cookieName];
    try {
      const actor = await this.authService.authenticate(token);
      const data = await this.authService.getMe(actor);
      return res.status(200).json({ status: 'ok', data });
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 401) {
        return res.status(200).json({ status: 'ok', data: { authenticated: false } });
      }
      throw error;
    }
  });

  logout = asyncHandler(async (req, res) => {
    if (req.auth) {
      await this.authService.logout(req.auth);
    }
    res.clearCookie(env.cookieName, getCookieOptions());
    res.setHeader('Clear-Site-Data', '"cookies", "storage", "cache"');
    res.status(200).json({ status: 'ok', message: 'Sesión cerrada correctamente' });
  });
}
