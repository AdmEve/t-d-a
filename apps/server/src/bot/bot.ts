import { Bot, InlineKeyboard } from 'grammy';
import { and, desc, eq, or } from 'drizzle-orm';
import { LIMITS, STAR_SKUS, type StarSkuId } from '@tda/shared';
import { config } from '../config.js';
import type { AppDb } from '../db/client.js';
import type { MediaStorage } from '../media/storage.js';
import type { BotHooks } from '../context.js';
import { ensureTelegramUser } from '../services/user-bootstrap.js';
import { matches, profiles, relayMessages, users } from '../db/schema.js';
import { applyStarPurchase, grantVipDuration } from '../services/entitlements.js';
import { processRelayTextMessage } from '../services/matching.js';

interface InvoicePayload {
  userId: string;
  sku: StarSkuId;
  targetInteractionId?: string;
}

const VERIFY_PHRASES = [
  'سلام تهران، من واقعی‌ام!',
  'این ویدیوی زنده منه برای تایید پروفایل!',
  'سلام! دو تا انگشتت رو بیار بالا و لبخند بزن ✌️',
];

export interface TelegramBotRuntime {
  bot: Bot | null;
  hooks: BotHooks;
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

export function createTelegramBotRuntime(
  db: AppDb,
  storage: MediaStorage,
  botToken = config.botToken,
): TelegramBotRuntime {
  if (!botToken) {
    const noopHooks: BotHooks = {
      async notifyIncomingLike() {},
      async notifyNewMatch() {},
      async notifyRevealUnlocked() {},
      async notifyAdminModeration() {
        return null;
      },
      async createStarsInvoiceLink() {
        return null;
      },
      async forwardRelayMessageToBot() {
        return null;
      },
    };
    return {
      bot: null,
      hooks: noopHooks,
      async start() {},
      async stop() {},
    };
  }

  const bot = new Bot(botToken);

  const miniappLaunchKeyboard = () =>
    new InlineKeyboard()
      .webApp('✨ ورود به اپلیکیشن', config.miniappPublicUrl)
      .row()
      .text('💬 چت‌های فعال من', 'list_active_chats');

  // /start [ch_<slug> | ref_<userId> | verify_video]
  bot.command('start', async (ctx) => {
    const from = ctx.from;
    if (!from) return;

    const payload = ctx.match?.trim() || null;
    await ensureTelegramUser(db, {
      telegramId: from.id,
      username: from.username ?? null,
      firstName: from.first_name || 'کاربر',
      startParam: payload && payload !== 'verify_video' ? payload : null,
      isDevAuth: false,
    });

    if (payload === 'verify_video') {
      const phrase = VERIFY_PHRASES[Math.floor(Math.random() * VERIFY_PHRASES.length)];
      await ctx.reply(
        `🎥 <b>تایید هویت زنده با ویدیو دایره‌ای (Video Circle)</b>\n\n` +
          `برای دریافت <b>تیک تایید ✅</b> + <b>۴۸ ساعت اشتراک رایگان VIP</b>:\n` +
          `همین الان آیکون دوربین کنار کادر پیام را بزن و یک ویدیو دایره‌ای ۵ ثانیه‌ای مستقیم ضبط کن و بگو:\n\n` +
          `<blockquote>«${phrase}»</blockquote>\n\n` +
          `⚠️ ویدیوهای فورواردشده به صورت خودکار رد می‌شوند.`,
        { parse_mode: 'HTML' },
      );
      return;
    }

    await ctx.reply(
      `✨ <b>خوش اومدی به محفل آشنایی تهران!</b>\n\n` +
        `بدون سوایپ بی‌پایان و بدون «سلام خوبی؟»های تکراری:\n` +
        `• روی پروفایل‌ها <b>کوئیز حدس بزن</b> تا مچ بشی 🎯\n` +
        `• عکس‌هات رو می‌تونی تا زمان مچ شدن <b>تار (خصوصی)</b> نگه داری 🔒\n` +
        `• چت اولیه کاملاً <b>ناشناس همین‌جا داخل ربات</b> انجام می‌شه و آیدی تلگرامت مخفی می‌مونه 🛡️`,
      {
        parse_mode: 'HTML',
        reply_markup: miniappLaunchKeyboard(),
      },
    );
  });

  // Switch chat menu command or callback
  async function sendActiveChatsMenu(telegramId: number, replyFn: (text: string, kb?: InlineKeyboard) => Promise<unknown>) {
    const [user] = await db.select().from(users).where(eq(users.telegramId, telegramId));
    if (!user) return;

    const myMatches = await db
      .select()
      .from(matches)
      .where(
        and(
          eq(matches.status, 'active_relay'),
          or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)),
        ),
      )
      .orderBy(desc(matches.createdAt));

    if (myMatches.length === 0) {
      await replyFn(
        'هنوز گفتگوی فعالی نداری! وارد مینی‌اپ شو و با حدس زدن کوئیز پروفایل‌ها اولین مچت رو بساز ✨',
        miniappLaunchKeyboard(),
      );
      return;
    }

    const kb = new InlineKeyboard();
    for (const m of myMatches) {
      const partnerId = m.userAId === user.id ? m.userBId : m.userAId;
      const [partnerProf] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, partnerId));
      const activeMarker = user.activeRelayMatchId === m.id ? '🟢 ' : '';
      kb.text(
        `${activeMarker}${partnerProf?.displayName ?? 'مخاطب'} (${m.mutualMessageCount} پیام)`,
        `switch_chat:${m.id}`,
      ).row();
    }
    kb.webApp('🎲 باز کردن مینی‌اپ و بازی همزمان', config.miniappPublicUrl);

    await replyFn(
      '💬 <b>مخاطب فعال چت ناشناس را انتخاب کن:</b>\n(یا روی هر پیام از هر مخاطبی مستقیم Reply بزن تا به خودش ارسال شود)',
      kb,
    );
  }

  bot.command('chats', async (ctx) => {
    if (!ctx.from) return;
    await sendActiveChatsMenu(ctx.from.id, (text, kb) =>
      ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }),
    );
  });

  bot.callbackQuery('list_active_chats', async (ctx) => {
    await ctx.answerCallbackQuery();
    if (!ctx.from) return;
    await sendActiveChatsMenu(ctx.from.id, (text, kb) =>
      ctx.reply(text, { parse_mode: 'HTML', reply_markup: kb }),
    );
  });

  bot.callbackQuery(/^switch_chat:([0-9a-f-]{36})$/, async (ctx) => {
    const matchId = ctx.match[1];
    if (!ctx.from) return;
    const [user] = await db.select().from(users).where(eq(users.telegramId, ctx.from.id));
    if (!user) return ctx.answerCallbackQuery({ text: 'کاربر یافت نشد' });

    const [match] = await db
      .select()
      .from(matches)
      .where(
        and(
          eq(matches.id, matchId),
          eq(matches.status, 'active_relay'),
          or(eq(matches.userAId, user.id), eq(matches.userBId, user.id)),
        ),
      );
    if (!match) return ctx.answerCallbackQuery({ text: 'این گفتگو دیگر فعال نیست' });

    await db.update(users).set({ activeRelayMatchId: match.id }).where(eq(users.id, user.id));
    const partnerId = match.userAId === user.id ? match.userBId : match.userAId;
    const [partnerProf] = await db.select().from(profiles).where(eq(profiles.userId, partnerId));

    await ctx.answerCallbackQuery({ text: `گفتگو با ${partnerProf?.displayName ?? 'مخاطب'} فعال شد` });
    await ctx.reply(
      `🟢 اکنون هر پیامی اینجا بفرستی به صورت ناشناس برای <b>${partnerProf?.displayName ?? 'مخاطب'}</b> ارسال می‌شود.`,
      { parse_mode: 'HTML' },
    );
  });

  // Mutual Telegram Handle Reveal inside Bot (strictly requires >= 10 mutual messages & @username set)
  bot.callbackQuery(/^reveal_id:([0-9a-f-]{36})$/, async (ctx) => {
    const matchId = ctx.match[1];
    if (!ctx.from) return;

    const [user] = await db.select().from(users).where(eq(users.telegramId, ctx.from.id));
    if (!user) return ctx.answerCallbackQuery({ text: 'کاربر یافت نشد' });

    // Sync latest telegram username from ctx.from
    const liveUsername = ctx.from.username ?? user.telegramUsername ?? null;
    if (liveUsername !== user.telegramUsername) {
      await db.update(users).set({ telegramUsername: liveUsername }).where(eq(users.id, user.id));
    }

    if (!liveUsername) {
      await ctx.answerCallbackQuery({ text: 'ابتدا آیدی تلگرام بساز!', show_alert: true });
      await ctx.reply(
        '⚠️ شما هنوز در تنظیمات تلگرام خود <b>Username (@آیدی)</b> نساخته‌اید.\n' +
          'برای اینکه شماره موبایلتان هرگز لو نرود، ابتدا از بخش Settings تلگرام یک Username بسازید و دوباره این دکمه را بزنید.',
        { parse_mode: 'HTML' },
      );
      return;
    }

    const [match] = await db.select().from(matches).where(eq(matches.id, matchId));
    if (!match || (match.userAId !== user.id && match.userBId !== user.id)) {
      return ctx.answerCallbackQuery({ text: 'گفتگو یافت نشد' });
    }

    if (match.mutualMessageCount < LIMITS.MESSAGES_BEFORE_ID_REVEAL) {
      return ctx.answerCallbackQuery({
        text: `هنوز ${LIMITS.MESSAGES_BEFORE_ID_REVEAL - match.mutualMessageCount} پیام دیگر تا باز شدن اشتراک‌گذاری آیدی مانده!`,
        show_alert: true,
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
    const [myProf] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
    const [partnerProf] = await db.select().from(profiles).where(eq(profiles.userId, partnerId));

    await ctx.answerCallbackQuery({ text: 'تایید شما ثبت شد!' });

    if (bothRevealed && partnerUser?.telegramUsername) {
      await ctx.reply(
        `🎉 <b>هر دو موافقت کردید!</b>\n\nآیدی تلگرام <b>${partnerProf?.displayName ?? 'مخاطب'}</b>: @${partnerUser.telegramUsername}\n\n(یکی از ظرفیت‌های چت ناشناس ربات هم برای شما آزاد شد ✨)`,
        { parse_mode: 'HTML' },
      );
      await bot.api.sendMessage(
        partnerUser.telegramId,
        `🎉 <b>هر دو موافقت کردید!</b>\n\nآیدی تلگرام <b>${myProf?.displayName ?? 'مخاطب'}</b>: @${liveUsername}\n\n(یکی از ظرفیت‌های چت ناشناس ربات هم برای شما آزاد شد ✨)`,
        { parse_mode: 'HTML' },
      );
    } else if (partnerUser) {
      await ctx.reply('✅ موافقتت ثبت شد! به محض اینکه طرف مقابل هم تایید کند، آیدی‌ها برای هر دو ارسال می‌شود.');
      await bot.api.sendMessage(
        partnerUser.telegramId,
        `🔓 <b>${myProf?.displayName ?? 'مخاطبت'}</b> مایل است آیدی تلگرامش را با تو به اشتراک بگذارد! اگر تو هم موافقی روی دکمه زیر بزن:`,
        {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard().text('🔓 تایید و نمایش آیدی تلگرام', `reveal_id:${match.id}`),
        },
      );
    }
  });

  // Admin 1-Tap Moderation Callbacks inside Private Admin Telegram Group
  bot.callbackQuery(/^mod_(keep|ban):([0-9a-f-]{36})$/, async (ctx) => {
    if (!config.adminModChatId || String(ctx.chat?.id) !== config.adminModChatId) {
      return ctx.answerCallbackQuery({ text: 'دسترسی غیرمجاز', show_alert: true });
    }
    const action = ctx.match[1];
    const targetUserId = ctx.match[2];

    if (action === 'ban') {
      await db.update(users).set({ status: 'banned' }).where(eq(users.id, targetUserId));
      await ctx.answerCallbackQuery({ text: 'کاربر مسدود شد 🚫' });
      await ctx.editMessageReplyMarkup({
        reply_markup: new InlineKeyboard().text('🚫 مسدود شد', 'noop'),
      });
    } else {
      await db.update(users).set({ status: 'active' }).where(eq(users.id, targetUserId));
      await ctx.answerCallbackQuery({ text: 'پروفایل تایید و فعال شد ✅' });
      await ctx.editMessageReplyMarkup({
        reply_markup: new InlineKeyboard().text('✅ تایید شده', 'noop'),
      });
    }
  });

  bot.callbackQuery('noop', (ctx) => ctx.answerCallbackQuery());

  // Live Video Circle (video_note) verification + 48h Free VIP reward
  bot.on('message:video_note', async (ctx) => {
    if (!ctx.from) return;
    const [user] = await db.select().from(users).where(eq(users.telegramId, ctx.from.id));
    if (!user) return;
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id));

    // If not yet verified, treat non-forwarded live Video Circle as Verification!
    if (profile && !profile.isVideoVerified) {
      if (ctx.msg.forward_origin) {
        await ctx.reply(
          '⚠️ ویدیوهای فورواردشده برای تایید هویت قبول نیستند. لطفاً همین الان مستقیم با دوربین گوشی یک ویدیو دایره‌ای جدید ضبط کن.',
        );
        return;
      }

      const ageSec = Math.floor(Date.now() / 1000) - ctx.msg.date;
      if (ageSec > 180) {
        await ctx.reply('⚠️ این ویدیو قدیمی است. لطفاً یک ویدیو دایره‌ای زنده ضبط کن.');
        return;
      }

      const fileId = ctx.msg.video_note.file_id;
      let cdnKey: string | null = null;
      try {
        const tgFile = await ctx.api.getFile(fileId);
        if (tgFile.file_path) {
          const url = `https://api.telegram.org/file/bot${botToken}/${tgFile.file_path}`;
          const res = await fetch(url);
          if (res.ok) {
            const buf = Buffer.from(await res.arrayBuffer());
            cdnKey = await storage.saveRawMedia('videos', 'mp4', buf, 'video/mp4');
          }
        }
      } catch {
        // Keep tgFileId even if download fails transiently
      }

      await db
        .update(profiles)
        .set({
          videoCircleTgFileId: fileId,
          videoCircleCdnKey: cdnKey,
          isVideoVerified: true,
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, user.id));

      await grantVipDuration(db, user.id, LIMITS.TRIAL_VIP_HOURS * 60 * 60 * 1000, 'trial_video');

      await ctx.reply(
        `✅ <b>پروفایلت با موفقیت تایید زنده شد!</b>\n\n` +
          `🎁 به عنوان جایزه، <b>۴۸ ساعت اشتراک رایگان VIP</b> برای حسابت فعال شد و تیک تایید آبی روی کارتت نمایش داده می‌شود!`,
        { parse_mode: 'HTML', reply_markup: miniappLaunchKeyboard() },
      );
      return;
    }

    // Otherwise forward live Video Circle inside active anonymous relay chat
    const targetMatchId = await resolveBotTargetMatchId(db, user, ctx.msg.reply_to_message?.message_id);
    if (!targetMatchId) {
      await ctx.reply('برای ارسال ویدیو دایره‌ای، ابتدا از /chats یکی از گفتگوهای فعالت را انتخاب کن.');
      return;
    }

    const [match] = await db.select().from(matches).where(eq(matches.id, targetMatchId));
    if (!match || match.status !== 'active_relay') return;
    const partnerId = match.userAId === user.id ? match.userBId : match.userAId;
    const [partner] = await db.select().from(users).where(eq(users.id, partnerId));
    if (!partner) return;

    const sent = await bot.api.sendVideoNote(partner.telegramId, ctx.msg.video_note.file_id);
    await db.insert(relayMessages).values({
      matchId: match.id,
      senderId: user.id,
      recipientId: partner.id,
      recipientBotMessageId: sent.message_id,
      contentType: 'video_circle',
      textOrTgFileId: ctx.msg.video_note.file_id,
    });
  });

  // Voice note relay inside active anonymous chat
  bot.on('message:voice', async (ctx) => {
    if (!ctx.from) return;
    const [user] = await db.select().from(users).where(eq(users.telegramId, ctx.from.id));
    if (!user) return;

    const targetMatchId = await resolveBotTargetMatchId(db, user, ctx.msg.reply_to_message?.message_id);
    if (!targetMatchId) {
      await ctx.reply('ابتدا از /chats مخاطب فعال چت را انتخاب کن.');
      return;
    }
    const [match] = await db.select().from(matches).where(eq(matches.id, targetMatchId));
    if (!match || match.status !== 'active_relay') return;
    const partnerId = match.userAId === user.id ? match.userBId : match.userAId;
    const [partner] = await db.select().from(users).where(eq(users.id, partnerId));
    const [myProf] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
    if (!partner) return;

    const sent = await bot.api.sendVoice(partner.telegramId, ctx.msg.voice.file_id, {
      caption: `🎙️ ویس از طرف ${myProf?.displayName ?? 'مخاطب'} (برای پاسخ، روی همین پیام Reply بزن)`,
    });
    await db.insert(relayMessages).values({
      matchId: match.id,
      senderId: user.id,
      recipientId: partner.id,
      recipientBotMessageId: sent.message_id,
      contentType: 'voice',
      textOrTgFileId: ctx.msg.voice.file_id,
    });
  });

  // Anonymous Text Relay Chat with Swipe-to-Reply routing + Anti-Link/ID/Phone Guard
  bot.on('message:text', async (ctx) => {
    if (!ctx.from || ctx.msg.text.startsWith('/')) return;
    const [user] = await db.select().from(users).where(eq(users.telegramId, ctx.from.id));
    if (!user || user.status !== 'active') {
      await ctx.reply('ابتدا وارد مینی‌اپ شو و پروفایلت را در ۶۰ ثانیه بساز ✨', {
        reply_markup: miniappLaunchKeyboard(),
      });
      return;
    }

    const targetMatchId = await resolveBotTargetMatchId(db, user, ctx.msg.reply_to_message?.message_id);
    if (!targetMatchId) {
      await ctx.reply(
        'مخاطب فعالی برای ارسال پیام انتخاب نشده. از دکمه زیر یکی از مچ‌هات رو انتخاب کن:',
        { reply_markup: miniappLaunchKeyboard() },
      );
      return;
    }

    const result = await processRelayTextMessage(db, {
      matchId: targetMatchId,
      senderId: user.id,
      text: ctx.msg.text,
    });

    if (!result.ok) {
      await ctx.reply(`🛡️ ${result.errorFa}`);
      return;
    }

    const [match] = await db.select().from(matches).where(eq(matches.id, targetMatchId));
    if (!match) return;
    const partnerId = match.userAId === user.id ? match.userBId : match.userAId;
    const [partner] = await db.select().from(users).where(eq(users.id, partnerId));
    const [myProf] = await db.select().from(profiles).where(eq(profiles.userId, user.id));
    if (!partner) return;

    const sentMsgId = await hooks.forwardRelayMessageToBot({
      recipientTelegramId: partner.telegramId,
      senderDisplayName: myProf?.displayName ?? user.firstName,
      text: ctx.msg.text,
      matchId: match.id,
      mutualMessageCount: result.mutualMessageCount ?? 0,
      idRevealJustUnlocked: Boolean(result.idRevealJustUnlocked),
    });

    if (sentMsgId && result.message) {
      await db
        .update(relayMessages)
        .set({ recipientBotMessageId: sentMsgId })
        .where(eq(relayMessages.id, result.message.id));
    }

    if (result.idRevealJustUnlocked) {
      await ctx.reply(
        '🔓 <b>تبریک! به ۱۰ پیام دوطرفه رسیدید.</b>\nحالا هر دو می‌توانید با خیال راحت آیدی تلگرام خود را به اشتراک بگذارید:',
        {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard().text('🔓 اشتراک‌گذاری آیدی تلگرام', `reveal_id:${match.id}`),
        },
      );
    }
  });

  // Telegram Stars (XTR) Pre-Checkout & Successful Payment
  bot.on('pre_checkout_query', async (ctx) => {
    try {
      const payload = JSON.parse(ctx.preCheckoutQuery.invoice_payload) as InvoicePayload;
      if (!payload.userId || !STAR_SKUS[payload.sku]) {
        await ctx.answerPreCheckoutQuery(false, { error_message: 'بسته انتخاب‌شده نامعتبر است.' });
        return;
      }
      await ctx.answerPreCheckoutQuery(true);
    } catch {
      await ctx.answerPreCheckoutQuery(false, { error_message: 'خطا در بررسی سفارش.' });
    }
  });

  bot.on('message:successful_payment', async (ctx) => {
    const payment = ctx.msg.successful_payment;
    if (!payment || payment.currency !== 'XTR') return;

    try {
      const payload = JSON.parse(payment.invoice_payload) as InvoicePayload;
      const def = STAR_SKUS[payload.sku];
      if (!def) return;

      await applyStarPurchase(db, {
        userId: payload.userId,
        sku: payload.sku,
        telegramPaymentChargeId: payment.telegram_payment_charge_id,
        targetInteractionId: payload.targetInteractionId,
        isRecurringSubscription: Boolean(payment.is_recurring || def.recurring),
      });

      await ctx.reply(
        `✨ <b>پرداخت با موفقیت انجام شد!</b>\n\nبسته <b>${def.titleFa}</b> فوراً برای حساب شما فعال شد. لذت ببرید 💎`,
        { parse_mode: 'HTML', reply_markup: miniappLaunchKeyboard() },
      );
    } catch (err) {
      console.error('Failed to process successful_payment:', err);
    }
  });

  // Hook implementations called by Fastify API routes
  const hooks: BotHooks = {
    async notifyIncomingLike({ targetTelegramId, senderCity, sharedChannelTitle, isGoldIntro, guessedCorrectly }) {
      const originBadge = sharedChannelTitle ? `کانال «${sharedChannelTitle}»` : `شهر ${senderCity}`;
      const headline = isGoldIntro
        ? `⭐ <b>یک معرفی طلایی اختصاصی دریافت کردی!</b>`
        : guessedCorrectly
          ? `🎯 <b>یکی از بچه‌های ${originBadge} کوئیز پروفایلت رو درست حدس زد!</b>`
          : `🔥 <b>یکی از بچه‌های ${originBadge} به پروفایلت علاقه‌مند شده!</b>`;

      try {
        await bot.api.sendMessage(
          targetTelegramId,
          `${headline}\n\nوارد مینی‌اپ شو و در بخش «لایک‌های من» ببین چه کسی برات پیام گذاشته 👀`,
          {
            parse_mode: 'HTML',
            reply_markup: new InlineKeyboard().webApp('👀 مشاهده در لایک‌های من', config.miniappPublicUrl),
          },
        );
      } catch {
        // User may have blocked the bot
      }
    },

    async notifyNewMatch({ userATelegramId, userBTelegramId, userAName, userBName, matchId }) {
      const sendTo = async (tgId: number, otherName: string) => {
        try {
          await bot.api.sendMessage(
            tgId,
            `✨ <b>مچ جدید با ${otherName}!</b>\n\nعکس‌های واضح هر دو باز شد و کارت اول <b>بازی «کارت‌های همزمان»</b> براتون آماده شده.\nهمین الان می‌تونی همین‌جا پیام بفرستی یا وارد بازی بشی:`,
            {
              parse_mode: 'HTML',
              reply_markup: new InlineKeyboard()
                .webApp('🎲 شروع بازی همزمان', config.miniappPublicUrl)
                .row()
                .text(`💬 فعال‌سازی چت با ${otherName}`, `switch_chat:${matchId}`),
            },
          );
        } catch {
          // ignore blocked users
        }
      };
      await Promise.all([sendTo(userATelegramId, userBName), sendTo(userBTelegramId, userAName)]);
    },

    async notifyRevealUnlocked({
      userATelegramId,
      userBTelegramId,
      promptText,
      userAName,
      userAAnswer,
      userBName,
      userBAnswer,
    }) {
      const body =
        `🃏 <b>پاسخ کارت همزمان باز شد!</b>\n\n` +
        `❓ <i>${promptText}</i>\n\n` +
        `• <b>${userAName}:</b> ${userAAnswer}\n` +
        `• <b>${userBName}:</b> ${userBAnswer}\n\n` +
        `حالا همین‌جا جوابش رو بده 👇`;
      await Promise.allSettled([
        bot.api.sendMessage(userATelegramId, body, { parse_mode: 'HTML' }),
        bot.api.sendMessage(userBTelegramId, body, { parse_mode: 'HTML' }),
      ]);
    },

    async notifyAdminModeration({ event, targetUserId, displayName, city, reportCount, reason, details }) {
      if (!config.adminModChatId) return null;
      const title =
        event === 'new_profile'
          ? `🆕 <b>پروفایل جدید ثبت شد</b>`
          : `🚨 <b>گزارش تخلف جدید (تعداد گزارش: ${reportCount})</b>`;
      const extra = reason ? `\n• دلیل: <code>${reason}</code>${details ? `\n• توضیح: ${details}` : ''}` : '';
      try {
        const msg = await bot.api.sendMessage(
          config.adminModChatId,
          `${title}\n• نام: <b>${displayName}</b>\n• شهر: ${city}\n• شناسه: <code>${targetUserId}</code>${extra}`,
          {
            parse_mode: 'HTML',
            reply_markup: new InlineKeyboard()
              .text('✅ تایید / حفظ', `mod_keep:${targetUserId}`)
              .text('🚫 مسدودسازی فوری', `mod_ban:${targetUserId}`),
          },
        );
        return msg.message_id;
      } catch {
        return null;
      }
    },

    async createStarsInvoiceLink({ userId, sku, targetInteractionId }) {
      const def = STAR_SKUS[sku];
      if (!def) return null;

      const payload: InvoicePayload = { userId, sku, targetInteractionId };
      try {
        // Note: subscription_period is supported natively by Bot API 7.10+ for XTR recurring subs
        const params: Record<string, unknown> = {
          title: def.titleFa,
          description: def.subtitleFa,
          payload: JSON.stringify(payload),
          provider_token: '',
          currency: 'XTR',
          prices: [{ label: def.titleFa, amount: def.stars }],
        };
        if (def.recurring) {
          params.subscription_period = LIMITS.SUBSCRIPTION_PERIOD_SECONDS;
        }
        return await (
          bot.api.raw as unknown as {
            createInvoiceLink: (p: Record<string, unknown>) => Promise<string>;
          }
        ).createInvoiceLink(params);
      } catch (err) {
        console.error('createInvoiceLink error:', err);
        return null;
      }
    },

    async forwardRelayMessageToBot({
      recipientTelegramId,
      senderDisplayName,
      text,
      matchId,
      mutualMessageCount,
      idRevealJustUnlocked,
    }) {
      const kb = new InlineKeyboard().text('🔄 تغییر مخاطب', 'list_active_chats');
      if (mutualMessageCount >= LIMITS.MESSAGES_BEFORE_ID_REVEAL) {
        kb.text('🔓 اشتراک آیدی', `reveal_id:${matchId}`);
      }
      const unlockBanner = idRevealJustUnlocked
        ? `\n\n🔓 <i>به ۱۰ پیام دوطرفه رسیدید! اکنون دکمه اشتراک آیدی فعال شد.</i>`
        : '';

      try {
        const sent = await bot.api.sendMessage(
          recipientTelegramId,
          `💬 <b>${senderDisplayName}:</b>\n${text}${unlockBanner}`,
          { parse_mode: 'HTML', reply_markup: kb },
        );
        return sent.message_id;
      } catch {
        return null;
      }
    },
  };

  return {
    bot,
    hooks,
    async start() {
      // Run long-polling cleanly in background without blocking Fastify startup
      bot.start({
        onStart: (info) => {
          console.log(`[bot] @${info.username} started polling`);
        },
      });
    },
    async stop() {
      await bot.stop();
    },
  };
}

async function resolveBotTargetMatchId(
  db: AppDb,
  user: typeof users.$inferSelect,
  replyToMessageId?: number,
): Promise<string | null> {
  if (replyToMessageId) {
    const [repliedMsg] = await db
      .select({ matchId: relayMessages.matchId })
      .from(relayMessages)
      .where(
        and(
          eq(relayMessages.recipientId, user.id),
          eq(relayMessages.recipientBotMessageId, replyToMessageId),
        ),
      )
      .limit(1);
    if (repliedMsg?.matchId) {
      return repliedMsg.matchId;
    }
  }
  return user.activeRelayMatchId ?? null;
}
