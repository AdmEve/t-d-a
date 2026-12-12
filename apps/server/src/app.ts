import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { config } from './config.js';
import { createDatabase, type AppDb } from './db/client.js';
import { createCacheStore, type CacheStore } from './cache/store.js';
import { createMediaStorage, type MediaStorage } from './media/storage.js';
import { createTelegramBotRuntime, type TelegramBotRuntime } from './bot/bot.js';
import { registerRoutes } from './api/routes.js';

export interface AppInstance {
  app: FastifyInstance;
  db: AppDb;
  cache: CacheStore;
  storage: MediaStorage;
  botRuntime: TelegramBotRuntime;
  close: () => Promise<void>;
}

export async function buildApp(opts?: {
  databaseUrl?: string;
  localMediaDir?: string;
  botToken?: string;
  logger?: boolean;
}): Promise<AppInstance> {
  const dbHandle = await createDatabase(opts?.databaseUrl ?? config.databaseUrl);
  const cache = createCacheStore(config.redisUrl);
  const storage = createMediaStorage(opts?.localMediaDir ?? config.localMediaDir);
  const botRuntime = createTelegramBotRuntime(
    dbHandle.db,
    storage,
    opts?.botToken !== undefined ? opts.botToken : config.botToken,
  );

  const app = Fastify({
    logger: opts?.logger ?? false,
    bodyLimit: 12 * 1024 * 1024, // supports base64 photo uploads up to ~8MB
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  await app.register(multipart, {
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  });

  registerRoutes(app, {
    db: dbHandle.db,
    cache,
    storage,
    botHooks: botRuntime.hooks,
  });

  return {
    app,
    db: dbHandle.db,
    cache,
    storage,
    botRuntime,
    async close() {
      await botRuntime.stop();
      await app.close();
      await cache.close();
      await dbHandle.close();
    },
  };
}
