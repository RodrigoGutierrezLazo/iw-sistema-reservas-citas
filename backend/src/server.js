import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { seedDatabase } from './seeds/seed.js';

async function bootstrap() {
  const dbInfo = await connectDatabase();
  const seedInfo = env.demoEnabled ? await seedDatabase() : null;

  const { app } = createApp();
  const server = app.listen(env.port, () => {
    console.log(
      `[API] Servidor escuchando en http://localhost:${server.address().port}/api/v1 (DB: ${dbInfo.mode})`,
    );
    if (seedInfo) console.log(`[Demo] Datos ${seedInfo.skipped ? 'existentes' : 'inicializados'}`);
  });

  async function gracefulShutdown(signal) {
    console.log(`[API] Señal ${signal} recibida, cerrando servidor...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[API Fatal]', err);
  process.exit(1);
});
