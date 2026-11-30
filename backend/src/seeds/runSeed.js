import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { seedDatabase } from './seed.js';

async function run() {
  if (!env.demoEnabled) {
    throw new Error('El seed demo requiere DEMO_MODE=true en desarrollo local y MONGODB_URI vacío');
  }
  const forceReset = process.argv.includes('--reset');
  const dbInfo = await connectDatabase();
  const result = await seedDatabase({ forceReset });
  console.log('[Seed]', { dbMode: dbInfo.mode, ...result });
  await disconnectDatabase();
}

run().catch(async (err) => {
  console.error('[Seed Error]', err);
  await disconnectDatabase();
  process.exit(1);
});
