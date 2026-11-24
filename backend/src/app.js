import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { buildContainer } from './container.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { fetchMetadataCsrf } from './middlewares/fetchMetadataCsrf.js';
import { apiRateLimiter } from './middlewares/rateLimiter.js';
import { sanitizeNoSql } from './middlewares/sanitizeNoSql.js';
import { securityHeaders } from './middlewares/securityHeaders.js';
import { createApiRouter } from './routes/apiRoutes.js';
import { AppError } from './utils/AppError.js';

export function createApp() {
  const app = express();
  const container = buildContainer();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeaders());
  app.use(compression());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(AppError.forbidden('Origen CORS no autorizado', 'CORS_FORBIDDEN'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Tenant-Id'],
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '256kb' }));
  app.use(sanitizeNoSql);

  // Defensa CSRF antes de autenticar cualquier endpoint API
  app.use('/api', fetchMetadataCsrf);
  app.use('/api/v1', apiRateLimiter, createApiRouter(container));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, container };
}
