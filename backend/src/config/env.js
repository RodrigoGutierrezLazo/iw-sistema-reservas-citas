import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(backendRoot, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const rawOrigins = process.env.CORS_ORIGINS || 'http://localhost:5173';

if (nodeEnv === 'production') {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI es obligatorio en entorno production');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres en production');
  }
}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT || 5000),
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret:
    process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
      ? process.env.JWT_SECRET.trim()
      : 'dev-only-ephemeral-secret-not-for-production-2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  corsOrigins: rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || nodeEnv === 'production',
  cookieName: process.env.COOKIE_SECURE === 'true' || nodeEnv === 'production' ? '__Host-session' : 'iw_session',
  localMongoPath: path.join(backendRoot, '.local-mongo-data'),
};
