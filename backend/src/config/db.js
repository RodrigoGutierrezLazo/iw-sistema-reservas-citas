import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;
let connectionMode = 'disconnected';

export async function connectDatabase({ uriOverride = null } = {}) {
  if (mongoose.connection.readyState === 1) {
    return { mode: connectionMode, uri: mongoose.connection.host };
  }

  let targetUri = uriOverride || env.mongodbUri;

  if (targetUri) {
    connectionMode = targetUri.includes('mongodb+srv://') ? 'atlas' : 'external-mongo';
  } else {
    if (env.nodeEnv === 'production') {
      throw new Error('MONGODB_URI es obligatorio en producción');
    }

    const { MongoMemoryServer } = await import('mongodb-memory-server');

    if (env.nodeEnv === 'test') {
      memoryServer = await MongoMemoryServer.create({
        instance: { dbName: 'reservas_saas_test' },
      });
      connectionMode = 'memory-test';
    } else {
      await fs.mkdir(env.localMongoPath, { recursive: true });
      memoryServer = await MongoMemoryServer.create({
        instance: {
          dbName: 'reservas_saas',
          dbPath: env.localMongoPath,
          storageEngine: 'wiredTiger',
        },
      });
      connectionMode = 'local-wiredtiger';
    }
    targetUri = memoryServer.getUri('reservas_saas');
  }

  await mongoose.connect(targetUri, {
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 45000,
  });

  return {
    mode: connectionMode,
    dbName: mongoose.connection.name,
  };
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  connectionMode = 'disconnected';
}

export function getDatabaseStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    state: states[mongoose.connection.readyState] || 'unknown',
    mode: connectionMode,
    dbName: mongoose.connection.name || null,
  };
}
