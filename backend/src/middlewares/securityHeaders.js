import helmet from 'helmet';
import { env } from '../config/env.js';

export function securityHeaders() {
  const helmetMiddleware = helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'none'"],
        'base-uri': ["'none'"],
        'object-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'report-to': ['main-endpoint'],
      },
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    hsts: env.cookieSecure
      ? { maxAge: 300, includeSubDomains: true }
      : false,
  });

  return (req, res, next) => {
    res.setHeader('Reporting-Endpoints', 'main-endpoint="/api/v1/csp-reports"');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), geolocation=(), microphone=(), focus-without-user-activation=()',
    );
    helmetMiddleware(req, res, next);
  };
}
