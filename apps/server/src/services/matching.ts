import { and, count, eq, or } from 'drizzle-orm';
import { LIMITS, REVEAL_CARDS, type RevealDeckCategory } from '@tda/shared';
import type { AppDb } from '../db/client.js';
import { chatGameSessions, matches, relayMessages, users } from '../db/schema.js';
import { checkAnonymousRelayMessage } from '../safety/chat-guard.js';
import { getActiveChatSlotLimit } from './entitlements.js';

export function canonicalPair(userId1: string, userId2: string): [string, string] {
  return userId1 < userId2 ? [userId1, userId2] : [userId2, userId1];
}

export async function getActiveRelayMatchCount(db: AppDb, userId: string): Promise<number> {
  const [res] = await db
    .select({ total: count() })
    .from(matches)
    .where(
      and(
        eq(matches.status, 'active_relay'),
        or(eq(matches.userAId, userId), eq(matches.userBId, userId)),
      ),
    );
  return Number(res?.total ?? 0);
}

export async function createOrGetMatch(
  db: AppDb,
  userId1: string,
  userId2: string,
): Promise<{
  match: typeof matches.$inferSelect;
  isNew: boolean;
  initialGameId: string | null;
  slotLimitReachedFor?: string;
}> {
  const [userAId, userBId] = canonicalPair(userId1, userId2);
  const [existing] = await db
    .select()
    .from(matches)
    .where(and(eq(matches.userAId, userAId), eq(matches.userBId, userBId)));

  if (existing) {
    return { match: existing, isNew: false, initialGameId: null };
  }

  const [u1] = await db.select().from(users).where(eq(users.id, userId1));
  if (u1) {
    const activeCount = await getActiveRelayMatchCount(db, userId1);
    const maxSlots = getActiveChatSlotLimit(u1);
    if (activeCount >= maxSlots) {
      return {
        match: null as unknown as typeof matches.$inferSelect,
        isNew: false,
        initialGameId: null,
        slotLimitReachedFor: userId1,
      };
    }
  }

  const [created] = await db
    .insert(matches)
    .values({
      userAId,
      userBId,
      photosUnblurred: true,
      status: 'active_relay',
    })
    .returning();

  // Set as active relay match for any user who didn't have one selected yet
  await db
    .update(users)
    .set({ activeRelayMatchId: created.id })
    .where(and(or(eq(users.id, userAId), eq(users.id, userBId))));

  // Automatically create an initial Playful Simultaneous Reveal session so chat never starts blank
  const playfulCards = REVEAL_CARDS.filter((c) => c.deck === 'playful');
  const starterCard = playfulCards[Math.floor(Math.random() * playfulCards.length)] ?? playfulCards[0];

  const [game] = await db
    .insert(chatGameSessions)
    .values({
      matchId: created.id,
      deckCategory: 'playful',
      promptId: starterCard.id,
      promptText: starterCard.promptFa,
      state: 'waiting_both',
    })
    .returning();

  return { match: created, isNew: true, initialGameId: game.id };
}

export async function createRevealGameSession(
  db: AppDb,
  matchId: string,
  deckCategory: RevealDeckCategory,
): Promise<typeof chatGameSessions.$inferSelect> {
  const existingSessions = await db
    .select({ promptId: chatGameSessions.promptId })
    .from(chatGameSessions)
    .where(eq(chatGameSessions.matchId, matchId));

  const usedIds = new Set(existingSessions.map((s) => s.promptId));
  const pool = REVEAL_CARDS.filter((c) => c.deck === deckCategory);
  const fresh = pool.filter((c) => !usedIds.has(c.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];

  const [session] = await db
    .insert(chatGameSessions)
    .values({
      matchId,
      deckCategory,
      promptId: picked.id,
      promptText: picked.promptFa,
      state: 'waiting_both',
    })
    .returning();

  return session;
}

export interface ProcessRelaySendResult {
  ok: boolean;
  errorFa?: string;
  violationType?: string;
  message?: typeof relayMessages.$inferSelect;
  mutualMessageCount?: number;
  idRevealJustUnlocked?: boolean;
}

export async function processRelayTextMessage(
  db: AppDb,
  params: {
    matchId: string;
    senderId: string;
    text: string;
    recipientBotMessageId?: number | null;
  },
): Promise<ProcessRelaySendResult> {
  const [match] = await db.select().from(matches).where(eq(matches.id, params.matchId));
  if (!match || match.status !== 'active_relay') {
    return { ok: false, errorFa: 'این گفتگو دیگر فعال نیست.' };
  }

  const isUserA = match.userAId === params.senderId;
  const isUserB = match.userBId === params.senderId;
  if (!isUserA && !isUserB) {
    return { ok: false, errorFa: 'شما عضو این گفتگو نیستید.' };
  }

  const guard = checkAnonymousRelayMessage(params.text);
  if (!guard.allowed) {
    return {
      ok: false,
      errorFa: guard.reasonFa,
      violationType: guard.violationType,
    };
  }

  const recipientId = isUserA ? match.userBId : match.userAId;

  const [savedMsg] = await db
    .insert(relayMessages)
    .values({
      matchId: match.id,
      senderId: params.senderId,
      recipientId,
      recipientBotMessageId: params.recipientBotMessageId ?? null,
      contentType: 'text',
      textOrTgFileId: params.text.trim(),
    })
    .returning();

  const nextA = isUserA ? match.userAMessageCount + 1 : match.userAMessageCount;
  const nextB = isUserB ? match.userBMessageCount + 1 : match.userBMessageCount;
  // Total exchanged messages count toward 10 only when BOTH users have participated at least once
  const prevTotal = match.mutualMessageCount;
  const nextTotal = nextA > 0 && nextB > 0 ? nextA + nextB : Math.min(nextA + nextB, LIMITS.MESSAGES_BEFORE_ID_REVEAL - 1);

  await db
    .update(matches)
    .set({
      userAMessageCount: nextA,
      userBMessageCount: nextB,
      mutualMessageCount: nextTotal,
    })
    .where(eq(matches.id, match.id));

  const idRevealJustUnlocked =
    prevTotal < LIMITS.MESSAGES_BEFORE_ID_REVEAL && nextTotal >= LIMITS.MESSAGES_BEFORE_ID_REVEAL;

  return {
    ok: true,
    message: savedMsg,
    mutualMessageCount: nextTotal,
    idRevealJustUnlocked,
  };
}
