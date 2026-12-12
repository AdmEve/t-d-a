import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { and, count, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import {
  CreateInvoiceSchema,
  InteractionInputSchema,
  LIMITS,
  OnboardingSchema,
  REVEAL_DECK_META,
  ReportUserSchema,
  STAR_SKUS,
  StartRevealGameSchema,
  SubmitRevealAnswerSchema,
} from '@tda/shared';
import { z } from 'zod';
import { config } from '../config.js';
import type { ServerContext } from '../context.js';
import { extractAuthFromHeaders } from '../auth/telegram-auth.js';
import { ensureTelegramUser } from '../services/user-bootstrap.js';
import {
  chatGameSessions,
  interactions,
  matches,
  moderationReports,
  partnerChannels,
  profileQuizzes,
  profiles,
  relayMessages,
  userBlocks,
  users,
} from '../db/schema.js';
import {
  applyStarPurchase,
  checkAndAwardReferralVip,
  getActiveChatSlotLimit,
  getDailyCardLimit,
  getTodayCardsSwiped,
  incrementTodayCardsSwiped,
  isBoostActive,
  isVipActive,
  resolveProfilePhotos,
} from '../services/entitlements.js';
import {
  createOrGetMatch,
  createRevealGameSession,
  getActiveRelayMatchCount,
  processRelayTextMessage,
} from '../services/matching.js';

declare module 'fastify' {
  interface FastifyRequest {
    currentUser?: typeof users.$inferSelect;
  }
}

function getAge(birthYear: number): number {
  return new Date().getFullYear() - birthYear;
}

export function registerRoutes(app: FastifyInstance, ctx: ServerContext): void {
  const { db, storage, botHooks } = ctx;

  // Healthcheck
  app.get('/health', async () => ({
    ok: true,
    storageMode: storage.mode,
    devAuthEnabled: config.allowDevAuth,
    botConnected: Boolean(config.botToken),
  }));

  // Local media delivery route (used in local dev; production serves directly from R2/S3 CDN)
  app.get<{ Params: { folder: string; file: string } }>(
    '/media/:folder/:file',
    async (req, reply) => {
      const { folder, file } = req.params;
      if (!['sharp', 'blurred', 'videos', 'voices'].includes(folder)) {
        return reply.code(404).send({ error: 'Not found' });
      }
      const buf = await storage.readLocalFile(`${folder}/${file}`);
      if (!buf) return reply.code(404).send({ error: 'Not found' });

      const contentType = file.endsWith('.webp')
        ? 'image/webp'
        : file.endsWith('.mp4')
          ? 'video/mp4'
          : file.endsWith('.ogg')
            ? 'audio/ogg'
            : 'application/octet-stream';
      return reply
        .header('Content-Type', contentType)
        .header('Cache-Control', 'public, max-age=31536000, immutable')
        .send(buf);
    },
  );

  // Local Dev Persona list (strictly disabled in production)
  app.get('/api/dev/personas', async (_req, reply) => {
    if (!config.allowDevAuth) {
      return reply.code(404).send({ error: 'Not available' });
    }
    const rows = await db
      .select({
        id: users.id,
        telegramId: users.telegramId,
        telegramUsername: users.telegramUsername,
        firstName: users.firstName,
        status: users.status,
        vipUntil: users.vipUntil,
        displayName: profiles.displayName,
        gender: profiles.gender,
        city: profiles.city,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .orderBy(users.telegramId);

    return {
      personas: rows.map((r) => ({
        ...r,
        isVip: isVipActive({ vipUntil: r.vipUntil }),
      })),
    };
  });

  // Auth helper for all protected /api/* routes
  async function requireUser(
    req: FastifyRequest,
    reply: FastifyReply,
  ): Promise<typeof users.$inferSelect | null> {
    const tgUser = extractAuthFromHeaders(req.headers);
    if (!tgUser) {
      reply.code(401).send({ error: 'UNAUTHORIZED', messageFa: 'احراز هویت تلگرام معتبر نیست.' });
      return null;
    }
    const user = await ensureTelegramUser(db, tgUser);
    if (user.status === 'banned') {
      reply.code(403).send({
        error: 'BANNED',
        messageFa: 'حساب کاربری شما به دلیل نقض قوانین امنیت جامعه مسدود شده است.',
      });
      return null;
    }
    req.currentUser = user;
    return user;
  }

  // ---------------------------------------------------------------------------
  // 1. ME, ONBOARDING, MEDIA UPLOAD & SETTINGS
  // ---------------------------------------------------------------------------
  app.get('/api/me', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
    const [quiz] = await db.select().from(profileQuizzes).where(eq(profileQuizzes.userId, user.id));
    const [channel] = user.referredByChannelId
      ? await db
          .select()
          .from(partnerChannels)
          .where(eq(partnerChannels.id, user.referredByChannelId))
      : [];

    const vipActive = isVipActive(user);
    const cardsSwipedToday = await getTodayCardsSwiped(db, user.id);
    const activeChatsCount = await getActiveRelayMatchCount(db, user.id);

    const [refCountRow] = await db
      .select({ total: count() })
      .from(users)
      .where(and(eq(users.referredByUserId, user.id), eq(users.status, 'active')));

    // Count pending admirers for bottom-tab badge
    const viewerMatchedRows = await db
      .select({ userAId: matches.userAId, userBId: matches.userBId })
      .from(matches)
      .where(or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)));
    const matchedIds = new Set(
      viewerMatchedRows.map((m) => (m.userAId === user.id ? m.userBId : m.userAId)),
    );

    const viewerOutgoingPasses = await db
      .select({ toUserId: interactions.toUserId })
      .from(interactions)
      .where(and(eq(interactions.fromUserId, user.id), eq(interactions.action, 'pass')));
    const passedIds = new Set(viewerOutgoingPasses.map((p) => p.toUserId));

    const incomingRows = await db
      .select({ fromUserId: interactions.fromUserId })
      .from(interactions)
      .where(
        and(
          eq(interactions.toUserId, user.id),
          or(eq(interactions.action, 'quiz_guess'), eq(interactions.action, 'gold_intro')),
        ),
      );
    const pendingLikesCount = incomingRows.filter(
      (r) => !matchedIds.has(r.fromUserId) && !passedIds.has(r.fromUserId),
    ).length;

    return {
      user: {
        id: user.id,
        telegramId: user.telegramId,
        telegramUsername: user.telegramUsername,
        firstName: user.firstName,
        status: user.status,
        isVip: vipActive,
        vipUntil: user.vipUntil,
        vipPlan: user.vipPlan,
        incognitoEnabled: vipActive && user.incognitoEnabled,
        goldIntroCredits: user.goldIntroCredits,
        spotlightBoostCredits: user.spotlightBoostCredits,
        isBoostActive: isBoostActive(user),
        boostUntil: user.boostUntil,
        activeRelayMatchId: user.activeRelayMatchId,
        partnerChannel: channel
          ? { id: channel.id, slug: channel.channelSlug, titleFa: channel.channelTitleFa }
          : null,
      },
      profile: profile
        ? {
            ...profile,
            age: getAge(profile.birthYear),
            photos: profile.photos.map((p) => ({
              id: p.id,
              sharpUrl: storage.getPublicUrl(p.sharpKey),
              blurredUrl: storage.getPublicUrl(p.blurredKey),
            })),
            videoCircleUrl: profile.videoCircleCdnKey
              ? storage.getPublicUrl(profile.videoCircleCdnKey)
              : null,
          }
        : null,
      quiz: quiz ?? null,
      quotas: {
        cardsSwipedToday,
        dailyCardLimit: getDailyCardLimit(user),
        activeChatsCount,
        activeChatSlotLimit: getActiveChatSlotLimit(user),
      },
      pendingLikesCount,
      referral: {
        completedCount: Number(refCountRow?.total ?? 0),
        targetPerReward: LIMITS.REFERRALS_FOR_TRIAL,
        inviteLink: `https://t.me/${config.botUsername}?start=ref_${user.id}`,
        miniappInviteLink: `https://t.me/${config.botUsername}/app?startapp=ref_${user.id}`,
      },
      botDeepLinks: {
        verifyVideoCircle: `https://t.me/${config.botUsername}?start=verify_video`,
        openBotChat: `https://t.me/${config.botUsername}`,
      },
    };
  });

  // Upload photo (supports base64 JSON or multipart)
  app.post('/api/me/photo', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    let imageBuffer: Buffer | null = null;

    if (req.isMultipart()) {
      const part = await req.file();
      if (!part) return reply.code(400).send({ error: 'NO_FILE' });
      imageBuffer = await part.toBuffer();
    } else {
      const parsed = z
        .object({
          dataUrl: z.string().min(30),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'INVALID_IMAGE_PAYLOAD' });
      }
      const match = parsed.data.dataUrl.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/);
      const rawB64 = match ? match[1] : parsed.data.dataUrl;
      imageBuffer = Buffer.from(rawB64, 'base64');
    }

    if (!imageBuffer || imageBuffer.length < 32 || imageBuffer.length > 8 * 1024 * 1024) {
      return reply
        .code(400)
        .send({ error: 'INVALID_IMAGE_SIZE', messageFa: 'حجم تصویر باید کمتر از ۸ مگابایت باشد.' });
    }

    const saved = await storage.saveProfilePhoto(imageBuffer);
    const [existingProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.id));

    if (existingProfile) {
      const nextPhotos = [
        ...existingProfile.photos.slice(0, 3),
        { id: saved.id, sharpKey: saved.sharpKey, blurredKey: saved.blurredKey },
      ];
      await db
        .update(profiles)
        .set({ photos: nextPhotos, updatedAt: new Date() })
        .where(eq(profiles.userId, user.id));
    }

    return {
      photo: {
        id: saved.id,
        sharpKey: saved.sharpKey,
        blurredKey: saved.blurredKey,
        sharpUrl: storage.getPublicUrl(saved.sharpKey),
        blurredUrl: storage.getPublicUrl(saved.blurredKey),
      },
    };
  });

  // Complete Onboarding (Profile + Quiz + Referral 48h VIP check + Admin feed)
  app.post('/api/me/onboarding', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const bodySchema = OnboardingSchema.extend({
      photos: z
        .array(
          z.object({
            id: z.string().min(1),
            sharpKey: z.string().min(1),
            blurredKey: z.string().min(1),
          }),
        )
        .max(4)
        .optional(),
    });

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        details: parsed.error.flatten(),
        messageFa: 'لطفاً همه فیلدهای ضروری پروفایل را کامل کنید.',
      });
    }

    const data = parsed.data;
    const [existingProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.id));

    const finalPhotos = data.photos ?? existingProfile?.photos ?? [];

    if (!existingProfile) {
      await db.insert(profiles).values({
        userId: user.id,
        displayName: data.displayName,
        birthYear: data.birthYear,
        confirmedAdultAt: new Date(),
        gender: data.gender,
        seekingGender: data.seekingGender,
        city: data.city,
        bioShort: data.bioShort,
        interestTags: data.interestTags,
        promptAnswers: data.promptAnswers,
        photoVisibility: data.photoVisibility,
        photos: finalPhotos,
      });
    } else {
      await db
        .update(profiles)
        .set({
          displayName: data.displayName,
          birthYear: data.birthYear,
          gender: data.gender,
          seekingGender: data.seekingGender,
          city: data.city,
          bioShort: data.bioShort,
          interestTags: data.interestTags,
          promptAnswers: data.promptAnswers,
          photoVisibility: data.photoVisibility,
          photos: finalPhotos,
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, user.id));
    }

    const [existingQuiz] = await db
      .select()
      .from(profileQuizzes)
      .where(eq(profileQuizzes.userId, user.id));

    if (!existingQuiz) {
      await db.insert(profileQuizzes).values({
        userId: user.id,
        mode: data.quiz.mode,
        templateId: data.quiz.templateId ?? null,
        questionText: data.quiz.questionText,
        options: data.quiz.options,
        correctIndex: data.quiz.correctIndex,
      });
    } else {
      await db
        .update(profileQuizzes)
        .set({
          mode: data.quiz.mode,
          templateId: data.quiz.templateId ?? null,
          questionText: data.quiz.questionText,
          options: data.quiz.options,
          correctIndex: data.quiz.correctIndex,
          updatedAt: new Date(),
        })
        .where(eq(profileQuizzes.userId, user.id));
    }

    const wasOnboarding = user.status === 'onboarding';
    if (wasOnboarding) {
      await db.update(users).set({ status: 'active' }).where(eq(users.id, user.id));
      if (user.referredByUserId) {
        await checkAndAwardReferralVip(db, user.referredByUserId);
      }
      await botHooks.notifyAdminModeration({
        event: 'new_profile',
        targetUserId: user.id,
        displayName: data.displayName,
        city: data.city,
        reportCount: 0,
      });
    }

    return { ok: true, status: 'active' };
  });

  // Update Privacy / Incognito / Photo Blur Settings
  app.patch('/api/me/settings', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const schema = z.object({
      incognitoEnabled: z.boolean().optional(),
      photoVisibility: z.enum(['clear', 'blurred_until_match']).optional(),
      bioShort: z.string().trim().max(220).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_SETTINGS' });

    if (parsed.data.incognitoEnabled === true && !isVipActive(user)) {
      return reply.code(402).send({
        error: 'VIP_REQUIRED',
        messageFa: '«حالت نامرئی» مخصوص کاربران VIP است.',
      });
    }

    if (parsed.data.incognitoEnabled !== undefined) {
      await db
        .update(users)
        .set({ incognitoEnabled: parsed.data.incognitoEnabled })
        .where(eq(users.id, user.id));
    }

    if (parsed.data.photoVisibility !== undefined || parsed.data.bioShort !== undefined) {
      await db
        .update(profiles)
        .set({
          ...(parsed.data.photoVisibility ? { photoVisibility: parsed.data.photoVisibility } : {}),
          ...(parsed.data.bioShort !== undefined ? { bioShort: parsed.data.bioShort } : {}),
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, user.id));
    }

    return { ok: true };
  });

  // ---------------------------------------------------------------------------
  // 2. DAILY DISCOVERY STACK & INTERACTIONS (GUESS TO MATCH / GOLD INTRO / REWIND)
  // ---------------------------------------------------------------------------
  app.get('/api/discovery', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const [myProfile] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
    if (!myProfile || user.status !== 'active') {
      return reply.code(400).send({
        error: 'ONBOARDING_REQUIRED',
        messageFa: 'ابتدا ساخت پروفایل خود را کامل کنید.',
      });
    }

    const cardsSwipedToday = await getTodayCardsSwiped(db, user.id);
    const dailyCardLimit = getDailyCardLimit(user);
    const remainingToday = Math.max(0, dailyCardLimit - cardsSwipedToday);

    if (remainingToday === 0) {
      return {
        cards: [],
        cardsSwipedToday,
        dailyCardLimit,
        remainingToday: 0,
        limitReached: true,
      };
    }

    // Gather exclusions: blocked (either direction), already interacted, already matched
    const blockRows = await db
      .select()
      .from(userBlocks)
      .where(or(eq(userBlocks.blockerId, user.id), eq(userBlocks.blockedId, user.id)));
    const blockedIds = new Set(
      blockRows.map((b) => (b.blockerId === user.id ? b.blockedId : b.blockerId)),
    );

    const existingOut = await db
      .select({ toUserId: interactions.toUserId })
      .from(interactions)
      .where(eq(interactions.fromUserId, user.id));
    const interactedIds = new Set(existingOut.map((r) => r.toUserId));

    const matchRows = await db
      .select({ userAId: matches.userAId, userBId: matches.userBId })
      .from(matches)
      .where(or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)));
    const matchedIds = new Set(
      matchRows.map((m) => (m.userAId === user.id ? m.userBId : m.userAId)),
    );

    // Find users who already liked viewer (so Incognito users who liked viewer ARE visible!)
    const incomingLikes = await db
      .select({ fromUserId: interactions.fromUserId })
      .from(interactions)
      .where(
        and(
          eq(interactions.toUserId, user.id),
          or(eq(interactions.action, 'quiz_guess'), eq(interactions.action, 'gold_intro')),
        ),
      );
    const likedMeIds = new Set(incomingLikes.map((i) => i.fromUserId));

    // Fetch active candidates matching gender preference
    const rows = await db
      .select({
        user: users,
        profile: profiles,
        quiz: profileQuizzes,
        channel: partnerChannels,
      })
      .from(users)
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .innerJoin(profileQuizzes, eq(profileQuizzes.userId, users.id))
      .leftJoin(partnerChannels, eq(partnerChannels.id, users.referredByChannelId))
      .where(and(eq(users.status, 'active'), ne(users.id, user.id)));

    const now = new Date();
    const myInterests = new Set(myProfile.interestTags);

    const filtered = rows
      .filter(({ user: candUser, profile: candProfile }) => {
        if (blockedIds.has(candUser.id)) return false;
        if (interactedIds.has(candUser.id)) return false;
        if (matchedIds.has(candUser.id)) return false;

        // Gender compatibility check (both ways)
        if (myProfile.seekingGender !== 'both' && candProfile.gender !== myProfile.seekingGender) {
          return false;
        }
        if (
          candProfile.seekingGender !== 'both' &&
          myProfile.gender !== candProfile.seekingGender
        ) {
          return false;
        }

        // Strict Incognito enforcement: if candidate has active VIP + incognito,
        // they are ONLY visible if they already liked/guessed the viewer first!
        if (candUser.incognitoEnabled && isVipActive(candUser, now) && !likedMeIds.has(candUser.id)) {
          return false;
        }

        return true;
      })
      .map(({ user: candUser, profile: candProfile, quiz, channel }) => {
        const sharedInterests = candProfile.interestTags.filter((t) => myInterests.has(t));
        const sharedChannel =
          Boolean(user.referredByChannelId && candUser.referredByChannelId === user.referredByChannelId) &&
          channel
            ? channel.channelTitleFa
            : null;
        const boosted = isBoostActive(candUser, now);

        const score =
          (boosted ? 1000 : 0) +
          (candProfile.isVideoVerified ? 200 : 0) +
          (sharedChannel ? 120 : 0) +
          sharedInterests.length * 30 +
          (candProfile.city === myProfile.city ? 40 : 0);

        const showSharp = candProfile.photoVisibility === 'clear';

        return {
          score,
          card: {
            userId: candUser.id,
            displayName: candProfile.displayName,
            age: getAge(candProfile.birthYear),
            city: candProfile.city,
            bioShort: candProfile.bioShort,
            interestTags: candProfile.interestTags,
            sharedInterests,
            promptAnswers: candProfile.promptAnswers,
            photoVisibility: candProfile.photoVisibility,
            photos: resolveProfilePhotos(candProfile.photos, { showSharp, storage }),
            isVideoVerified: candProfile.isVideoVerified,
            videoCircleUrl:
              showSharp && candProfile.videoCircleCdnKey
                ? storage.getPublicUrl(candProfile.videoCircleCdnKey)
                : null,
            isBoosted: boosted,
            channelBadgeFa: channel?.channelTitleFa ?? null,
            sharedChannelTitleFa: sharedChannel,
            quiz: {
              mode: quiz.mode,
              questionText: quiz.questionText,
              options: quiz.options,
              // Never leak correctIndex before guessing!
            },
          },
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.min(remainingToday, 15))
      .map((item) => item.card);

    return {
      cards: filtered,
      cardsSwipedToday,
      dailyCardLimit,
      remainingToday,
      limitReached: false,
    };
  });

  app.post('/api/discovery/interact', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const parsed = InteractionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'INVALID_INTERACTION', details: parsed.error.flatten() });
    }

    const { targetUserId, action, guessedIndex, introText } = parsed.data;
    if (targetUserId === user.id) {
      return reply.code(400).send({ error: 'CANNOT_INTERACT_SELF' });
    }

    const [targetUser] = await db.select().from(users).where(eq(users.id, targetUserId));
    const [targetQuiz] = await db
      .select()
      .from(profileQuizzes)
      .where(eq(profileQuizzes.userId, targetUserId));
    const [myProfile] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
    const [targetProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, targetUserId));

    if (!targetUser || !targetQuiz || !myProfile || !targetProfile) {
      return reply.code(404).send({ error: 'TARGET_NOT_FOUND' });
    }

    // Check daily quota (only for new non-upgrade interactions)
    const [existingInteraction] = await db
      .select()
      .from(interactions)
      .where(and(eq(interactions.fromUserId, user.id), eq(interactions.toUserId, targetUserId)));

    const dailyLimit = getDailyCardLimit(user);
    const swipedToday = await getTodayCardsSwiped(db, user.id);

    if (!existingInteraction && swipedToday >= dailyLimit) {
      return reply.code(402).send({
        error: 'DAILY_LIMIT_REACHED',
        messageFa: `سقف ${dailyLimit} کارت امروزت پر شد! با VIP تا ۴۵ پروفایل در روز باز کن.`,
      });
    }

    let isCorrectGuess: boolean | null = null;
    if (action === 'quiz_guess' || action === 'gold_intro') {
      if (guessedIndex !== undefined) {
        isCorrectGuess = guessedIndex === targetQuiz.correctIndex;
      }
    }

    if (action === 'gold_intro') {
      if (user.goldIntroCredits < 1) {
        return reply.code(402).send({
          error: 'NEED_GOLD_INTRO_CREDITS',
          messageFa: 'اعتبار معرفی طلایی نداری! برای ایستادن در نفر اول صف، معرفی طلایی تهیه کن.',
        });
      }
      await db
        .update(users)
        .set({ goldIntroCredits: sql`${users.goldIntroCredits} - 1` })
        .where(eq(users.id, user.id));
    }

    if (existingInteraction) {
      // Allow upgrading a wrong quiz_guess into a Priority Gold Intro (2nd Chance!)
      if (action === 'gold_intro') {
        await db
          .update(interactions)
          .set({
            action: 'gold_intro',
            guessedIndex: guessedIndex ?? existingInteraction.guessedIndex,
            isCorrectGuess: isCorrectGuess ?? existingInteraction.isCorrectGuess,
            isPriorityGold: true,
            introText: introText ?? existingInteraction.introText,
            createdAt: new Date(),
          })
          .where(eq(interactions.id, existingInteraction.id));
      } else {
        return reply.code(409).send({ error: 'ALREADY_INTERACTED' });
      }
    } else {
      await db.insert(interactions).values({
        fromUserId: user.id,
        toUserId: targetUserId,
        action,
        guessedIndex: guessedIndex ?? null,
        isCorrectGuess,
        isPriorityGold: action === 'gold_intro',
        introText: introText ?? null,
      });
      await incrementTodayCardsSwiped(db, user.id);
    }

    if (action === 'pass') {
      return { ok: true, action: 'pass', matched: false };
    }

    // Check if target already liked/guessed current user -> Mutual Match!
    const [reverseLike] = await db
      .select()
      .from(interactions)
      .where(
        and(
          eq(interactions.fromUserId, targetUserId),
          eq(interactions.toUserId, user.id),
          or(eq(interactions.action, 'quiz_guess'), eq(interactions.action, 'gold_intro')),
        ),
      );

    if (reverseLike) {
      const matchRes = await createOrGetMatch(db, user.id, targetUserId);
      if (matchRes.slotLimitReachedFor) {
        return reply.code(402).send({
          error: 'CHAT_SLOTS_FULL',
          messageFa: `هر ۳ ظرفیت چت همزمانت پر شده! برای داشتن ۷ چت همزمان VIP بگیر یا یکی از چت‌ها را به تلگرام منتقل کن.`,
        });
      }

      if (matchRes.isNew) {
        await botHooks.notifyNewMatch({
          userATelegramId: user.telegramId,
          userBTelegramId: targetUser.telegramId,
          userAName: myProfile.displayName,
          userBName: targetProfile.displayName,
          matchId: matchRes.match.id,
        });
      }

      return {
        ok: true,
        action,
        isCorrectGuess,
        correctOptionText: targetQuiz.options[targetQuiz.correctIndex],
        matched: true,
        matchId: matchRes.match.id,
        initialGameId: matchRes.initialGameId,
      };
    }

    // Notify target user of blurred incoming like / Gold Intro
    let sharedChannelTitle: string | null = null;
    if (user.referredByChannelId && user.referredByChannelId === targetUser.referredByChannelId) {
      const [ch] = await db
        .select()
        .from(partnerChannels)
        .where(eq(partnerChannels.id, user.referredByChannelId));
      sharedChannelTitle = ch?.channelTitleFa ?? null;
    }

    await botHooks.notifyIncomingLike({
      targetTelegramId: targetUser.telegramId,
      senderCity: myProfile.city,
      sharedChannelTitle,
      isGoldIntro: action === 'gold_intro',
      guessedCorrectly: Boolean(isCorrectGuess),
    });

    return {
      ok: true,
      action,
      isCorrectGuess,
      correctOptionText: targetQuiz.options[targetQuiz.correctIndex],
      matched: false,
    };
  });

  // Rewind last pass (VIP exclusive)
  app.post('/api/discovery/rewind', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    if (!isVipActive(user)) {
      return reply.code(402).send({
        error: 'VIP_REQUIRED',
        messageFa: 'بازگشت به کارت قبلی (Rewind) مخصوص کاربران VIP است.',
      });
    }

    const [lastPass] = await db
      .select()
      .from(interactions)
      .where(and(eq(interactions.fromUserId, user.id), eq(interactions.action, 'pass')))
      .orderBy(desc(interactions.createdAt))
      .limit(1);

    if (!lastPass) {
      return reply.code(404).send({ error: 'NO_PASS_TO_REWIND', messageFa: 'کارتی برای بازگشت وجود ندارد.' });
    }

    await db.delete(interactions).where(eq(interactions.id, lastPass.id));
    return { ok: true, rewoundTargetUserId: lastPass.toUserId };
  });

  // ---------------------------------------------------------------------------
  // 3. LIKES YOU INBOX (BLURRED PAYWALL + GOLD INTROS #1 + 75-STAR SINGLE UNLOCK)
  // ---------------------------------------------------------------------------
  app.get('/api/likes', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const [myProfile] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
    const vip = isVipActive(user);

    const matchRows = await db
      .select({ userAId: matches.userAId, userBId: matches.userBId })
      .from(matches)
      .where(or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)));
    const matchedIds = new Set(
      matchRows.map((m) => (m.userAId === user.id ? m.userBId : m.userAId)),
    );

    const passedRows = await db
      .select({ toUserId: interactions.toUserId })
      .from(interactions)
      .where(and(eq(interactions.fromUserId, user.id), eq(interactions.action, 'pass')));
    const passedIds = new Set(passedRows.map((p) => p.toUserId));

    const blockRows = await db
      .select()
      .from(userBlocks)
      .where(or(eq(userBlocks.blockerId, user.id), eq(userBlocks.blockedId, user.id)));
    const blockedIds = new Set(
      blockRows.map((b) => (b.blockerId === user.id ? b.blockedId : b.blockerId)),
    );

    const incoming = await db
      .select({
        interaction: interactions,
        senderUser: users,
        senderProfile: profiles,
        senderChannel: partnerChannels,
      })
      .from(interactions)
      .innerJoin(users, eq(users.id, interactions.fromUserId))
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .leftJoin(partnerChannels, eq(partnerChannels.id, users.referredByChannelId))
      .where(
        and(
          eq(interactions.toUserId, user.id),
          or(eq(interactions.action, 'quiz_guess'), eq(interactions.action, 'gold_intro')),
          eq(users.status, 'active'),
        ),
      )
      .orderBy(desc(interactions.isPriorityGold), desc(interactions.createdAt));

    const myInterests = new Set(myProfile?.interestTags ?? []);

    const items = incoming
      .filter(
        ({ senderUser }) =>
          !matchedIds.has(senderUser.id) &&
          !passedIds.has(senderUser.id) &&
          !blockedIds.has(senderUser.id),
      )
      .map(({ interaction, senderUser, senderProfile, senderChannel }) => {
        // Priority Gold Intros, VIP holders, or 75-Star Single-Unlocked interactions are unblurred!
        const isUnlocked =
          vip || interaction.unlockedViaSingleReveal || interaction.isPriorityGold;
        const canShowSharpPhoto =
          isUnlocked && senderProfile.photoVisibility === 'clear';

        const sharedInterests = senderProfile.interestTags.filter((t) => myInterests.has(t));
        const sharedChannelTitleFa =
          user.referredByChannelId &&
          senderUser.referredByChannelId === user.referredByChannelId &&
          senderChannel
            ? senderChannel.channelTitleFa
            : null;

        return {
          interactionId: interaction.id,
          fromUserId: isUnlocked ? senderUser.id : null,
          isUnlocked,
          isPriorityGold: interaction.isPriorityGold,
          isCorrectGuess: interaction.isCorrectGuess,
          displayName: isUnlocked ? senderProfile.displayName : 'یک کاربر علاقه‌مند ✨',
          age: getAge(senderProfile.birthYear),
          city: senderProfile.city,
          isVideoVerified: senderProfile.isVideoVerified,
          sharedInterests,
          sharedChannelTitleFa,
          introText: isUnlocked ? interaction.introText : interaction.introText ? '🔒 یادداشت اختصاصی فرستاده شده' : null,
          photos: resolveProfilePhotos(senderProfile.photos, {
            showSharp: canShowSharpPhoto,
            storage,
          }),
          createdAt: interaction.createdAt,
        };
      });

    return { isVip: vip, items };
  });

  app.post<{ Params: { interactionId: string } }>(
    '/api/likes/:interactionId/respond',
    async (req, reply) => {
      const user = await requireUser(req, reply);
      if (!user) return;

      const parsed = z.object({ accept: z.boolean() }).safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'INVALID_BODY' });

      const [incoming] = await db
        .select()
        .from(interactions)
        .where(
          and(
            eq(interactions.id, req.params.interactionId),
            eq(interactions.toUserId, user.id),
          ),
        );

      if (!incoming) return reply.code(404).send({ error: 'INTERACTION_NOT_FOUND' });

      const canAccess =
        isVipActive(user) || incoming.unlockedViaSingleReveal || incoming.isPriorityGold;
      if (!canAccess) {
        return reply.code(402).send({
          error: 'VIP_OR_UNLOCK_REQUIRED',
          messageFa: 'برای مشاهده و مچ مستقیم با این فرد، اشتراک VIP بگیر یا همین ۱ کارت را باز کن.',
        });
      }

      if (!parsed.data.accept) {
        await db
          .insert(interactions)
          .values({
            fromUserId: user.id,
            toUserId: incoming.fromUserId,
            action: 'pass',
          })
          .onConflictDoNothing();
        return { ok: true, matched: false };
      }

      const matchRes = await createOrGetMatch(db, user.id, incoming.fromUserId);
      if (matchRes.slotLimitReachedFor) {
        return reply.code(402).send({
          error: 'CHAT_SLOTS_FULL',
          messageFa: `ظرفیت چت همزمانت پر شده (${getActiveChatSlotLimit(user)} گفتگو). برای افزایش ظرفیت به ۷ چت همزمان، VIP بگیر.`,
        });
      }

      // Record reciprocal like if not present
      await db
        .insert(interactions)
        .values({
          fromUserId: user.id,
          toUserId: incoming.fromUserId,
          action: 'quiz_guess',
          isCorrectGuess: true,
        })
        .onConflictDoNothing();

      if (matchRes.isNew) {
        const [senderUser] = await db
          .select()
          .from(users)
          .where(eq(users.id, incoming.fromUserId));
        const [myProf] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
        const [theirProf] = await db
          .select()
          .from(profiles)
          .where(eq(profiles.userId, incoming.fromUserId));
        if (senderUser && myProf && theirProf) {
          await botHooks.notifyNewMatch({
            userATelegramId: user.telegramId,
            userBTelegramId: senderUser.telegramId,
            userAName: myProf.displayName,
            userBName: theirProf.displayName,
            matchId: matchRes.match.id,
          });
        }
      }

      return {
        ok: true,
        matched: true,
        matchId: matchRes.match.id,
        initialGameId: matchRes.initialGameId,
      };
    },
  );

  // ---------------------------------------------------------------------------
  // 4. MATCHES, ANONYMOUS RELAY CHAT & SIMULTANEOUS REVEAL GAMES
  // ---------------------------------------------------------------------------
  app.get('/api/matches', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const myMatches = await db
      .select()
      .from(matches)
      .where(
        and(
          or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)),
          inArray(matches.status, ['active_relay', 'graduated_to_dm']),
        ),
      )
      .orderBy(desc(matches.createdAt));

    const results = [];
    for (const m of myMatches) {
      const isUserA = m.userAId === user.id;
      const partnerId = isUserA ? m.userBId : m.userAId;

      const [partnerUser] = await db.select().from(users).where(eq(users.id, partnerId));
      const [partnerProfile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, partnerId));
      if (!partnerUser || !partnerProfile) continue;

      const games = await db
        .select()
        .from(chatGameSessions)
        .where(eq(chatGameSessions.matchId, m.id))
        .orderBy(desc(chatGameSessions.createdAt))
        .limit(5);

      const recentMsgs = await db
        .select()
        .from(relayMessages)
        .where(eq(relayMessages.matchId, m.id))
        .orderBy(desc(relayMessages.createdAt))
        .limit(20);

      const bothRevealed = m.userARevealedHandle && m.userBRevealedHandle;
      const myRevealed = isUserA ? m.userARevealedHandle : m.userBRevealedHandle;
      const partnerRevealed = isUserA ? m.userBRevealedHandle : m.userARevealedHandle;

      results.push({
        matchId: m.id,
        status: m.status,
        isActiveBotChat: user.activeRelayMatchId === m.id,
        mutualMessageCount: m.mutualMessageCount,
        messagesNeededForReveal: LIMITS.MESSAGES_BEFORE_ID_REVEAL,
        canRevealHandle: m.mutualMessageCount >= LIMITS.MESSAGES_BEFORE_ID_REVEAL,
        myRevealedHandle: myRevealed,
        partnerRevealedHandle: partnerRevealed,
        bothRevealedHandle: bothRevealed,
        partnerTelegramUsername: bothRevealed ? partnerUser.telegramUsername : null,
        partner: {
          userId: partnerUser.id,
          displayName: partnerProfile.displayName,
          age: getAge(partnerProfile.birthYear),
          city: partnerProfile.city,
          isVideoVerified: partnerProfile.isVideoVerified,
          photos: resolveProfilePhotos(partnerProfile.photos, {
            showSharp: m.photosUnblurred,
            storage,
          }),
        },
        games: games.map((g) => {
          const myAnswer = isUserA ? g.userAAnswer : g.userBAnswer;
          const partnerAnswerRaw = isUserA ? g.userBAnswer : g.userAAnswer;
          const isRevealed = g.state === 'revealed';
          return {
            id: g.id,
            deckCategory: g.deckCategory,
            promptText: g.promptText,
            state: g.state,
            myAnswer,
            // SECURITY GATE: never expose partner's answer before both submit!
            partnerAnswered: Boolean(partnerAnswerRaw),
            partnerAnswer: isRevealed ? partnerAnswerRaw : null,
            completedAt: g.completedAt,
          };
        }),
        messages: recentMsgs.reverse().map((msg) => ({
          id: msg.id,
          isMine: msg.senderId === user.id,
          contentType: msg.contentType,
          text: msg.textOrTgFileId,
          createdAt: msg.createdAt,
        })),
      });
    }

    return {
      activeSlotLimit: getActiveChatSlotLimit(user),
      activeCount: results.filter((r) => r.status === 'active_relay').length,
      matches: results,
    };
  });

  app.post<{ Params: { matchId: string } }>('/api/matches/:matchId/activate', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const [match] = await db
      .select()
      .from(matches)
      .where(
        and(
          eq(matches.id, req.params.matchId),
          or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)),
          eq(matches.status, 'active_relay'),
        ),
      );
    if (!match) return reply.code(404).send({ error: 'MATCH_NOT_FOUND' });

    await db.update(users).set({ activeRelayMatchId: match.id }).where(eq(users.id, user.id));
    return { ok: true, activeRelayMatchId: match.id };
  });

  app.post<{ Params: { matchId: string } }>('/api/matches/:matchId/messages', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const parsed = z.object({ text: z.string().trim().min(1).max(1000) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'EMPTY_MESSAGE' });

    const [match] = await db.select().from(matches).where(eq(matches.id, req.params.matchId));
    if (!match) return reply.code(404).send({ error: 'MATCH_NOT_FOUND' });

    const res = await processRelayTextMessage(db, {
      matchId: match.id,
      senderId: user.id,
      text: parsed.data.text,
    });

    if (!res.ok) {
      return reply.code(400).send({
        error: res.violationType ? 'CHAT_GUARD_BLOCKED' : 'SEND_FAILED',
        violationType: res.violationType,
        messageFa: res.errorFa,
      });
    }

    // Also deliver into recipient's Telegram Bot chat if Bot is connected
    const recipientId = match.userAId === user.id ? match.userBId : match.userAId;
    const [recipientUser] = await db.select().from(users).where(eq(users.id, recipientId));
    const [myProfile] = await db.select().from(profiles).where(eq(profiles.userId, user.id));

    if (recipientUser && myProfile && res.message) {
      const botMsgId = await botHooks.forwardRelayMessageToBot({
        recipientTelegramId: recipientUser.telegramId,
        senderDisplayName: myProfile.displayName,
        text: parsed.data.text,
        matchId: match.id,
        mutualMessageCount: res.mutualMessageCount ?? 0,
        idRevealJustUnlocked: Boolean(res.idRevealJustUnlocked),
      });
      if (botMsgId) {
        await db
          .update(relayMessages)
          .set({ recipientBotMessageId: botMsgId })
          .where(eq(relayMessages.id, res.message.id));
      }
    }

    return {
      ok: true,
      message: res.message,
      mutualMessageCount: res.mutualMessageCount,
      idRevealJustUnlocked: res.idRevealJustUnlocked,
    };
  });

  app.post<{ Params: { matchId: string } }>(
    '/api/matches/:matchId/reveal-handle',
    async (req, reply) => {
      const user = await requireUser(req, reply);
      if (!user) return;

      const [match] = await db
        .select()
        .from(matches)
        .where(
          and(
            eq(matches.id, req.params.matchId),
            or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)),
          ),
        );
      if (!match) return reply.code(404).send({ error: 'MATCH_NOT_FOUND' });

      if (match.mutualMessageCount < LIMITS.MESSAGES_BEFORE_ID_REVEAL) {
        return reply.code(400).send({
          error: 'NOT_ENOUGH_MESSAGES',
          messageFa: `برای امنیت بیشتر، بعد از ${LIMITS.MESSAGES_BEFORE_ID_REVEAL} پیام دوطرفه می‌توانید آیدی تلگرام خود را به اشتراک بگذارید (فعلاً ${match.mutualMessageCount} پیام).`,
        });
      }

      if (!user.telegramUsername) {
        return reply.code(400).send({
          error: 'USERNAME_NOT_SET',
          messageFa:
            'شما هنوز در تنظیمات تلگرام خود آیدی (@username) نساخته‌اید. برای حفظ شماره موبایلتان، ابتدا در تلگرام یک Username بسازید و دوباره تلاش کنید.',
        });
      }

      const isUserA = match.userAId === user.id;
      const nextA = isUserA ? true : match.userARevealedHandle;
      const nextB = isUserA ? match.userBRevealedHandle : true;
      const bothRevealed = nextA && nextB;

      await db
        .update(matches)
        .set({
          userARevealedHandle: nextA,
          userBRevealedHandle: nextB,
          status: bothRevealed ? 'graduated_to_dm' : match.status,
        })
        .where(eq(matches.id, match.id));

      const partnerId = isUserA ? match.userBId : match.userAId;
      const [partnerUser] = await db.select().from(users).where(eq(users.id, partnerId));

      return {
        ok: true,
        bothRevealed,
        partnerTelegramUsername: bothRevealed ? partnerUser?.telegramUsername ?? null : null,
      };
    },
  );

  // Start new Simultaneous Reveal card game
  app.post('/api/games/reveal/start', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const parsed = StartRevealGameSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_GAME_REQUEST' });

    const deckMeta = REVEAL_DECK_META[parsed.data.deckCategory];
    if (deckMeta.vipOnly && !isVipActive(user)) {
      return reply.code(402).send({
        error: 'VIP_REQUIRED',
        messageFa: `بسته کارت‌های «${deckMeta.titleFa}» مخصوص کاربران VIP است.`,
      });
    }

    const [match] = await db
      .select()
      .from(matches)
      .where(
        and(
          eq(matches.id, parsed.data.matchId),
          or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)),
        ),
      );
    if (!match) return reply.code(404).send({ error: 'MATCH_NOT_FOUND' });

    const session = await createRevealGameSession(db, match.id, parsed.data.deckCategory);
    return {
      ok: true,
      game: {
        id: session.id,
        deckCategory: session.deckCategory,
        promptText: session.promptText,
        state: session.state,
        myAnswer: null,
        partnerAnswered: false,
        partnerAnswer: null,
      },
    };
  });

  // Submit answer to Simultaneous Reveal (stays locked until BOTH submit)
  app.post('/api/games/reveal/answer', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const parsed = SubmitRevealAnswerSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_ANSWER' });

    const [session] = await db
      .select()
      .from(chatGameSessions)
      .where(eq(chatGameSessions.id, parsed.data.sessionId));
    if (!session) return reply.code(404).send({ error: 'SESSION_NOT_FOUND' });

    const [match] = await db.select().from(matches).where(eq(matches.id, session.matchId));
    if (!match || (match.userAId !== user.id && match.userBId !== user.id)) {
      return reply.code(403).send({ error: 'FORBIDDEN' });
    }

    const isUserA = match.userAId === user.id;
    const nextA = isUserA ? parsed.data.answerText : session.userAAnswer;
    const nextB = isUserA ? session.userBAnswer : parsed.data.answerText;

    const bothDone = Boolean(nextA && nextB);
    const nextState = bothDone
      ? 'revealed'
      : nextA && !nextB
        ? 'waiting_b'
        : 'waiting_a';

    const [updated] = await db
      .update(chatGameSessions)
      .set({
        userAAnswer: nextA,
        userBAnswer: nextB,
        state: nextState,
        completedAt: bothDone ? new Date() : null,
      })
      .where(eq(chatGameSessions.id, session.id))
      .returning();

    if (bothDone && nextA && nextB) {
      const [userA] = await db.select().from(users).where(eq(users.id, match.userAId));
      const [userB] = await db.select().from(users).where(eq(users.id, match.userBId));
      const [profA] = await db.select().from(profiles).where(eq(profiles.userId, match.userAId));
      const [profB] = await db.select().from(profiles).where(eq(profiles.userId, match.userBId));
      if (userA && userB && profA && profB) {
        await botHooks.notifyRevealUnlocked({
          userATelegramId: userA.telegramId,
          userBTelegramId: userB.telegramId,
          promptText: session.promptText,
          userAName: profA.displayName,
          userAAnswer: nextA,
          userBName: profB.displayName,
          userBAnswer: nextB,
        });
      }
    }

    return {
      ok: true,
      game: {
        id: updated.id,
        deckCategory: updated.deckCategory,
        promptText: updated.promptText,
        state: updated.state,
        myAnswer: isUserA ? updated.userAAnswer : updated.userBAnswer,
        partnerAnswered: Boolean(isUserA ? updated.userBAnswer : updated.userAAnswer),
        partnerAnswer:
          updated.state === 'revealed'
            ? isUserA
              ? updated.userBAnswer
              : updated.userAAnswer
            : null,
      },
    };
  });

  // ---------------------------------------------------------------------------
  // 5. TELEGRAM STARS BILLING & SPOTLIGHT BOOSTS
  // ---------------------------------------------------------------------------
  app.post('/api/billing/invoice', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const parsed = CreateInvoiceSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_SKU' });

    const invoiceUrl = await botHooks.createStarsInvoiceLink({
      userId: user.id,
      sku: parsed.data.sku,
      targetInteractionId: parsed.data.targetInteractionId,
    });

    if (invoiceUrl) {
      return { ok: true, mode: 'telegram_stars', invoiceUrl, sku: STAR_SKUS[parsed.data.sku] };
    }

    if (config.allowDevAuth) {
      return {
        ok: true,
        mode: 'dev_simulation',
        invoiceUrl: null,
        sku: STAR_SKUS[parsed.data.sku],
      };
    }

    return reply.code(503).send({
      error: 'BILLING_UNAVAILABLE',
      messageFa: 'درگاه تلگرام استارز در حال حاضر در دسترس نیست.',
    });
  });

  app.post('/api/billing/dev-purchase', async (req, reply) => {
    if (!config.allowDevAuth) {
      return reply.code(404).send({ error: 'NOT_FOUND' });
    }
    const user = await requireUser(req, reply);
    if (!user) return;

    const parsed = CreateInvoiceSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_SKU' });

    const chargeId = `dev_xtr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const result = await applyStarPurchase(db, {
      userId: user.id,
      sku: parsed.data.sku,
      telegramPaymentChargeId: chargeId,
      targetInteractionId: parsed.data.targetInteractionId,
    });

    return { ok: true, chargeId, vipUntil: result.vipUntil };
  });

  app.post('/api/billing/activate-boost', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    if (user.spotlightBoostCredits < 1) {
      return reply.code(402).send({
        error: 'NEED_BOOST_CREDITS',
        messageFa: 'اعتبار بوست نداری! با بسته بوست به مدت ۱ ساعت نفر اول لیست تهران باش.',
      });
    }

    const baseMs =
      user.boostUntil && user.boostUntil.getTime() > Date.now()
        ? user.boostUntil.getTime()
        : Date.now();
    const nextBoostUntil = new Date(baseMs + LIMITS.SPOTLIGHT_BOOST_MINUTES * 60 * 1000);

    await db
      .update(users)
      .set({
        spotlightBoostCredits: sql`${users.spotlightBoostCredits} - 1`,
        boostUntil: nextBoostUntil,
      })
      .where(eq(users.id, user.id));

    return { ok: true, boostUntil: nextBoostUntil };
  });

  // ---------------------------------------------------------------------------
  // 6. PRE-MATCH & POST-MATCH BLOCKING AND MODERATION REPORTING
  // ---------------------------------------------------------------------------
  app.post('/api/moderation/block', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const parsed = z.object({ targetUserId: z.string().uuid() }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_TARGET' });

    await db
      .insert(userBlocks)
      .values({ blockerId: user.id, blockedId: parsed.data.targetUserId })
      .onConflictDoNothing();

    await db
      .update(matches)
      .set({ status: 'blocked' })
      .where(
        or(
          and(eq(matches.userAId, user.id), eq(matches.userBId, parsed.data.targetUserId)),
          and(eq(matches.userAId, parsed.data.targetUserId), eq(matches.userBId, user.id)),
        ),
      );

    return { ok: true };
  });

  app.post('/api/moderation/report', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return;

    const parsed = ReportUserSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'INVALID_REPORT' });

    const { targetUserId, reason, details } = parsed.data;

    // Auto-block reported user for the reporter immediately
    await db
      .insert(userBlocks)
      .values({ blockerId: user.id, blockedId: targetUserId })
      .onConflictDoNothing();

    await db
      .update(matches)
      .set({ status: 'blocked' })
      .where(
        or(
          and(eq(matches.userAId, user.id), eq(matches.userBId, targetUserId)),
          and(eq(matches.userAId, targetUserId), eq(matches.userBId, user.id)),
        ),
      );

    const [existingReport] = await db
      .select()
      .from(moderationReports)
      .where(
        and(
          eq(moderationReports.reporterId, user.id),
          eq(moderationReports.reportedUserId, targetUserId),
        ),
      );

    if (!existingReport) {
      const [targetUser] = await db.select().from(users).where(eq(users.id, targetUserId));
      const [targetProfile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, targetUserId));

      if (targetUser) {
        const nextReports = targetUser.reportCount + 1;
        const autoHidden = nextReports >= LIMITS.AUTO_HIDE_REPORT_THRESHOLD;

        await db
          .update(users)
          .set({
            reportCount: nextReports,
            ...(autoHidden && targetUser.status !== 'banned' ? { status: 'auto_hidden' } : {}),
          })
          .where(eq(users.id, targetUserId));

        const adminMsgId = await botHooks.notifyAdminModeration({
          event: 'report',
          targetUserId,
          displayName: targetProfile?.displayName ?? targetUser.firstName,
          city: targetProfile?.city ?? 'تهران',
          reportCount: nextReports,
          reason,
          details,
        });

        await db.insert(moderationReports).values({
          reporterId: user.id,
          reportedUserId: targetUserId,
          reason,
          details: details ?? null,
          adminReviewMsgId: adminMsgId,
        });

        return { ok: true, reportCount: nextReports, autoHidden };
      }
    }

    return { ok: true, alreadyReported: true };
  });
}
