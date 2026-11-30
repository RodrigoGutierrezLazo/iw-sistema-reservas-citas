import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(backendRoot, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const rawOrigins = process.env.CORS_ORIGINS || 'http://localhost:5173';
const mongodbUri = (process.env.MONGODB_URI || '').trim();
const jwtSecret = (process.env.JWT_SECRET || '').trim();
const knownSecrets = new Set([
  'reemplazar_por_secreto_largo_aleatorio_minimo_32_bytes',
  'dev-only-ephemeral-secret-not-for-production-2026',
]);

if (nodeEnv === 'production') {
  if (!mongodbUri) {
    throw new Error('MONGODB_URI es obligatorio en entorno production');
  }
  if (jwtSecret.length < 32 || knownSecrets.has(jwtSecret)) {
    throw new Error('JWT_SECRET debe contener al menos 32 caracteres y ser un secreto propio en production');
  }
}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT || 5000),
  mongodbUri,
  demoEnabled: nodeEnv === 'development' && !mongodbUri && process.env.DEMO_MODE === 'true',
  jwtSecret: jwtSecret.length >= 16 && !knownSecrets.has(jwtSecret) ? jwtSecret : randomBytes(32).toString('hex'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  corsOrigins: rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || nodeEnv === 'production',
  cookieName: process.env.COOKIE_SECURE === 'true' || nodeEnv === 'production' ? '__Host-session' : 'iw_session',
  localMongoPath: path.join(backendRoot, '.local-mongo-data'),
};
