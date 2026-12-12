import crypto from 'node:crypto';
import { config } from '../config.js';

export interface VerifiedTelegramUser {
  telegramId: number;
  username: string | null;
  firstName: string;
  startParam: string | null;
  isDevAuth: boolean;
}

export function verifyTelegramInitData(
  initDataRaw: string,
  botToken: string,
  maxAgeSeconds = 86400,
): VerifiedTelegramUser | null {
  if (!initDataRaw || !botToken) return null;

  const params = new URLSearchParams(initDataRaw);
  const hash = params.get('hash');
  if (!hash) return null;

  const authDate = Number(params.get('auth_date') ?? '0');
  const nowSec = Math.floor(Date.now() / 1000);
  if (!authDate || Math.abs(nowSec - authDate) > maxAgeSeconds) {
    return null;
  }

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const hashBuf = Buffer.from(hash, 'hex');
  const computedBuf = Buffer.from(computedHash, 'hex');
  if (hashBuf.length !== computedBuf.length || !crypto.timingSafeEqual(hashBuf, computedBuf)) {
    return null;
  }

  const userJson = params.get('user');
  if (!userJson) return null;

  try {
    const parsed = JSON.parse(userJson) as {
      id?: number;
      username?: string;
      first_name?: string;
    };
    if (!parsed.id || typeof parsed.id !== 'number') return null;
    return {
      telegramId: parsed.id,
      username: parsed.username ?? null,
      firstName: parsed.first_name?.trim() || 'کاربر',
      startParam: params.get('start_param') ?? null,
      isDevAuth: false,
    };
  } catch {
    return null;
  }
}

export function extractAuthFromHeaders(
  headers: Record<string, string | string[] | undefined>,
  botToken = config.botToken,
  allowDevAuth = config.allowDevAuth,
): VerifiedTelegramUser | null {
  const rawInitData =
    typeof headers['x-telegram-init-data'] === 'string'
      ? headers['x-telegram-init-data']
      : undefined;

  if (rawInitData && botToken) {
    const verified = verifyTelegramInitData(rawInitData, botToken);
    if (verified) return verified;
  }

  if (allowDevAuth) {
    const devIdHeader = headers['x-dev-telegram-id'];
    if (typeof devIdHeader === 'string' && /^\d+$/.test(devIdHeader)) {
      const telegramId = Number(devIdHeader);
      const devUsername =
        typeof headers['x-dev-username'] === 'string' ? headers['x-dev-username'] || null : null;
      const devFirstName =
        typeof headers['x-dev-first-name'] === 'string' && headers['x-dev-first-name'].trim()
          ? decodeURIComponent(headers['x-dev-first-name'])
          : `کاربر ${telegramId % 1000}`;
      const devStartParam =
        typeof headers['x-dev-start-param'] === 'string'
          ? headers['x-dev-start-param'] || null
          : null;

      return {
        telegramId,
        username: devUsername,
        firstName: devFirstName,
        startParam: devStartParam,
        isDevAuth: true,
      };
    }
  }

  return null;
}
