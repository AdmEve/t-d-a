import { and, count, eq, sql } from 'drizzle-orm';
import { LIMITS, STAR_SKUS, type StarSkuId } from '@tda/shared';
import type { AppDb } from '../db/client.js';
import {
  dailyQuotaUsage,
  interactions,
  starTransactions,
  users,
  type StoredPhoto,
} from '../db/schema.js';
import type { MediaStorage } from '../media/storage.js';

export type UserRow = typeof users.$inferSelect;

export function isVipActive(user: Pick<UserRow, 'vipUntil'>, now = new Date()): boolean {
  return Boolean(user.vipUntil && user.vipUntil.getTime() > now.getTime());
}

export function isBoostActive(user: Pick<UserRow, 'boostUntil'>, now = new Date()): boolean {
  return Boolean(user.boostUntil && user.boostUntil.getTime() > now.getTime());
}

export function getDailyCardLimit(user: Pick<UserRow, 'vipUntil'>, now = new Date()): number {
  return isVipActive(user, now) ? LIMITS.VIP_DAILY_CARDS : LIMITS.FREE_DAILY_CARDS;
}

export function getActiveChatSlotLimit(user: Pick<UserRow, 'vipUntil'>, now = new Date()): number {
  return isVipActive(user, now) ? LIMITS.VIP_ACTIVE_CHATS : LIMITS.FREE_ACTIVE_CHATS;
}

export function getTehranDateString(date = new Date()): string {
  // Format YYYY-MM-DD in Asia/Tehran timezone cleanly
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Security Gate: Never returns sharpKey URLs unless showSharp is explicitly true.
 */
export function resolveProfilePhotos(
  photos: StoredPhoto[],
  opts: { showSharp: boolean; storage: MediaStorage },
): Array<{ id: string; url: string; isBlurred: boolean }> {
  return photos.map((photo) => ({
    id: photo.id,
    url: opts.storage.getPublicUrl(opts.showSharp ? photo.sharpKey : photo.blurredKey),
    isBlurred: !opts.showSharp,
  }));
}

export async function getTodayCardsSwiped(db: AppDb, userId: string): Promise<number> {
  const tehranDate = getTehranDateString();
  const [row] = await db
    .select()
    .from(dailyQuotaUsage)
    .where(and(eq(dailyQuotaUsage.userId, userId), eq(dailyQuotaUsage.tehranDate, tehranDate)));
  return row?.cardsSwiped ?? 0;
}

export async function incrementTodayCardsSwiped(db: AppDb, userId: string): Promise<number> {
  const tehranDate = getTehranDateString();
  const [existing] = await db
    .select()
    .from(dailyQuotaUsage)
    .where(and(eq(dailyQuotaUsage.userId, userId), eq(dailyQuotaUsage.tehranDate, tehranDate)));

  if (!existing) {
    await db.insert(dailyQuotaUsage).values({
      userId,
      tehranDate,
      cardsSwiped: 1,
    });
    return 1;
  }

  const next = existing.cardsSwiped + 1;
  await db
    .update(dailyQuotaUsage)
    .set({ cardsSwiped: next, updatedAt: new Date() })
    .where(eq(dailyQuotaUsage.id, existing.id));
  return next;
}

export async function grantVipDuration(
  db: AppDb,
  userId: string,
  durationMs: number,
  plan: 'trial_video' | 'trial_referral' | 'weekly' | 'monthly_sub' | 'quarterly',
): Promise<Date> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) throw new Error('User not found');

  const now = Date.now();
  const baseMs = user.vipUntil && user.vipUntil.getTime() > now ? user.vipUntil.getTime() : now;
  const nextUntil = new Date(baseMs + durationMs);

  // Never downgrade a paid plan label to trial
  const isPaidExisting =
    user.vipPlan === 'weekly' || user.vipPlan === 'monthly_sub' || user.vipPlan === 'quarterly';
  const isTrialNew = plan === 'trial_video' || plan === 'trial_referral';
  const nextPlan = isPaidExisting && isTrialNew ? user.vipPlan : plan;

  await db
    .update(users)
    .set({
      vipUntil: nextUntil,
      vipPlan: nextPlan,
    })
    .where(eq(users.id, userId));

  return nextUntil;
}

export async function checkAndAwardReferralVip(
  db: AppDb,
  referrerUserId: string,
): Promise<{ awarded: boolean; completedReferrals: number }> {
  const [referrer] = await db.select().from(users).where(eq(users.id, referrerUserId));
  if (!referrer) return { awarded: false, completedReferrals: 0 };

  const [counted] = await db
    .select({ total: count() })
    .from(users)
    .where(and(eq(users.referredByUserId, referrerUserId), eq(users.status, 'active')));

  const completedReferrals = Number(counted?.total ?? 0);
  const eligibleRewards = Math.floor(completedReferrals / LIMITS.REFERRALS_FOR_TRIAL);

  if (eligibleRewards > referrer.referralRewardClaimedCount) {
    const newAwards = eligibleRewards - referrer.referralRewardClaimedCount;
    await grantVipDuration(
      db,
      referrerUserId,
      newAwards * LIMITS.TRIAL_VIP_HOURS * 60 * 60 * 1000,
      'trial_referral',
    );
    await db
      .update(users)
      .set({ referralRewardClaimedCount: eligibleRewards })
      .where(eq(users.id, referrerUserId));
    return { awarded: true, completedReferrals };
  }

  return { awarded: false, completedReferrals };
}

export async function applyStarPurchase(
  db: AppDb,
  params: {
    userId: string;
    sku: StarSkuId;
    telegramPaymentChargeId: string;
    targetInteractionId?: string;
    isRecurringSubscription?: boolean;
  },
): Promise<{ alreadyProcessed: boolean; vipUntil: Date | null }> {
  const def = STAR_SKUS[params.sku];
  if (!def) throw new Error(`Unknown SKU: ${params.sku}`);

  const [existingTx] = await db
    .select()
    .from(starTransactions)
    .where(eq(starTransactions.telegramPaymentChargeId, params.telegramPaymentChargeId));

  if (existingTx) {
    const [u] = await db.select().from(users).where(eq(users.id, params.userId));
    return { alreadyProcessed: true, vipUntil: u?.vipUntil ?? null };
  }

  await db.insert(starTransactions).values({
    userId: params.userId,
    sku: params.sku,
    starsAmount: def.stars,
    telegramPaymentChargeId: params.telegramPaymentChargeId,
    isRecurringSubscription: Boolean(params.isRecurringSubscription ?? def.recurring),
    targetInteractionId: params.targetInteractionId ?? null,
    status: 'succeeded',
  });

  let vipUntil: Date | null = null;

  if (def.vipDays && def.vipPlan) {
    vipUntil = await grantVipDuration(
      db,
      params.userId,
      def.vipDays * 24 * 60 * 60 * 1000,
      def.vipPlan,
    );
  }

  if (def.goldIntros || def.boosts) {
    await db
      .update(users)
      .set({
        goldIntroCredits: sql`${users.goldIntroCredits} + ${def.goldIntros ?? 0}`,
        spotlightBoostCredits: sql`${users.spotlightBoostCredits} + ${def.boosts ?? 0}`,
      })
      .where(eq(users.id, params.userId));
  }

  if (params.sku === 'single_reveal_75' && params.targetInteractionId) {
    await db
      .update(interactions)
      .set({ unlockedViaSingleReveal: true })
      .where(
        and(
          eq(interactions.id, params.targetInteractionId),
          eq(interactions.toUserId, params.userId),
        ),
      );
  }

  if (!vipUntil) {
    const [u] = await db.select().from(users).where(eq(users.id, params.userId));
    vipUntil = u?.vipUntil ?? null;
  }

  return { alreadyProcessed: false, vipUntil };
}
