import { eq } from 'drizzle-orm';
import type { AppDb } from '../db/client.js';
import { partnerChannels, users } from '../db/schema.js';
import type { VerifiedTelegramUser } from '../auth/telegram-auth.js';

export async function ensureTelegramUser(
  db: AppDb,
  tgUser: VerifiedTelegramUser,
): Promise<typeof users.$inferSelect> {
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.telegramId, tgUser.telegramId));

  if (existing) {
    // Keep latest username & firstName synced from Telegram
    if (
      existing.telegramUsername !== tgUser.username ||
      existing.firstName !== tgUser.firstName
    ) {
      const [updated] = await db
        .update(users)
        .set({
          telegramUsername: tgUser.username,
          firstName: tgUser.firstName,
        })
        .where(eq(users.id, existing.id))
        .returning();
      return updated;
    }
    return existing;
  }

  let referredByChannelId: string | null = null;
  let referredByUserId: string | null = null;

  if (tgUser.startParam) {
    if (tgUser.startParam.startsWith('ch_')) {
      const slug = tgUser.startParam.slice(3).trim().toLowerCase();
      if (slug) {
        const [ch] = await db
          .select()
          .from(partnerChannels)
          .where(eq(partnerChannels.channelSlug, slug));
        if (ch) {
          referredByChannelId = ch.id;
        }
      }
    } else if (tgUser.startParam.startsWith('ref_')) {
      const refCode = tgUser.startParam.slice(4).trim();
      if (/^[0-9a-f-]{36}$/i.test(refCode)) {
        const [refUser] = await db.select().from(users).where(eq(users.id, refCode));
        if (refUser && refUser.telegramId !== tgUser.telegramId) {
          referredByUserId = refUser.id;
        }
      }
    }
  }

  const [created] = await db
    .insert(users)
    .values({
      telegramId: tgUser.telegramId,
      telegramUsername: tgUser.username,
      firstName: tgUser.firstName,
      referredByChannelId,
      referredByUserId,
      status: 'onboarding',
    })
    .returning();

  return created;
}
