import { config } from './config.js';
import { buildApp } from './app.js';
import { ensureSeededIfEmpty } from './db/seed.js';

async function main() {
  const instance = await buildApp({ logger: true });

  if (!config.isProd) {
    await ensureSeededIfEmpty(instance.db, instance.storage);
  }

  await instance.app.listen({ port: config.port, host: config.host });
  console.log(
    `[server] Fastify listening on http://${config.host}:${config.port} (storage=${instance.storage.mode}, devAuth=${config.allowDevAuth})`,
  );

  if (instance.botRuntime.bot) {
    await instance.botRuntime.start();
  } else {
    console.log(
      `[bot] BOT_TOKEN not set — running in local Dev Persona mode. Add a non-+98 BOT_TOKEN in .env to enable live Telegram Bot.`,
    );
  }

  const shutdown = async () => {
    await instance.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
