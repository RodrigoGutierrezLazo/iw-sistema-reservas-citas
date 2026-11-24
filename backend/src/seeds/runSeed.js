import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from './seed.js';

async function run() {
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
