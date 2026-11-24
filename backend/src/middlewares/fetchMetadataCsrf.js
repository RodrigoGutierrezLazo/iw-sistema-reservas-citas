import { AppError } from '../utils/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Defensa CSRF por Fetch Metadata ejecutada ANTES de autenticar (app-performance-security).
 * Permite peticiones same-origin o sin Sec-Fetch-Site (clientes API/Postman/supertest),
 * y bloquea mutaciones cross-site o same-site de otros subdominios desde navegador.
 */
export function fetchMetadataCsrf(req, res, next) {
  res.vary('Sec-Fetch-Dest');
  res.vary('Sec-Fetch-Mode');
  res.vary('Sec-Fetch-Site');

  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return next(
      AppError.forbidden('Solicitud bloqueada por política CSRF (Sec-Fetch-Site)', 'CSRF_BLOCKED'),
    );
  }

  return next();
}
