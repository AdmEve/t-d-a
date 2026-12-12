import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');

dotenv.config({ path: path.join(repoRoot, '.env') });

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';

export const config = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT ?? 3001),
  host: process.env.HOST ?? '127.0.0.1',
  repoRoot,
  miniappPublicUrl: process.env.MINIAPP_PUBLIC_URL ?? 'http://127.0.0.1:5173',
  apiPublicUrl: process.env.API_PUBLIC_URL ?? 'http://127.0.0.1:3001',
  botToken: process.env.BOT_TOKEN?.trim() || '',
  botUsername: (process.env.BOT_USERNAME?.trim() || 'tda_tehran_bot').replace(/^@/, ''),
  adminModChatId: process.env.ADMIN_MOD_CHAT_ID?.trim() || '',
  // Security guardrail: dev auth can NEVER be enabled in production.
  allowDevAuth: !isProd && (process.env.ALLOW_DEV_AUTH ?? 'true') === 'true',
  databaseUrl: process.env.DATABASE_URL?.trim() || 'pglite://./.local-data/pg',
  redisUrl: process.env.REDIS_URL?.trim() || '',
  s3: {
    endpoint: process.env.S3_ENDPOINT?.trim() || '',
    region: process.env.S3_REGION?.trim() || 'auto',
    bucket: process.env.S3_BUCKET?.trim() || 'tda-media',
    accessKey: process.env.S3_ACCESS_KEY?.trim() || '',
    secretKey: process.env.S3_SECRET_KEY?.trim() || '',
    publicBaseUrl: process.env.S3_PUBLIC_BASE_URL?.trim() || '',
  },
  localMediaDir: path.join(repoRoot, '.local-data', 'media'),
} as const;
