import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { QUIZ_TEMPLATES } from '@tda/shared';
import { buildApp, type AppInstance } from '../src/app.js';
import { verifyTelegramInitData } from '../src/auth/telegram-auth.js';
import { checkAnonymousRelayMessage } from '../src/safety/chat-guard.js';
import { renderSeedPortrait } from '../src/media/image-processor.js';

function signTelegramInitData(
  botToken: string,
  user: { id: number; first_name: string; username?: string },
  authDate = Math.floor(Date.now() / 1000),
): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDate));
  params.set('user', JSON.stringify(user));
  params.set('start_param', 'ch_indie_cinema_tehran');

  const pairs = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort();
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(pairs.join('\n')).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

describe('Telegram Dating App (t-d-a) Phase 1 MVP Integration Suite', () => {
  let instance: AppInstance;
  let tempMediaDir: string;

  const devHeaders = (
    telegramId: number,
    username: string,
    firstName: string,
    startParam?: string,
  ) => ({
    'x-dev-telegram-id': String(telegramId),
    'x-dev-username': username,
    'x-dev-first-name': encodeURIComponent(firstName),
    ...(startParam ? { 'x-dev-start-param': startParam } : {}),
  });

  beforeAll(async () => {
    tempMediaDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tda-test-media-'));
    instance = await buildApp({
      databaseUrl: 'pglite://memory',
      localMediaDir: tempMediaDir,
      botToken: '',
      logger: false,
    });
  });

  afterAll(async () => {
    await instance.close();
    await fs.rm(tempMediaDir, { recursive: true, force: true });
  });

  it('verifies Telegram WebApp initData HMAC-SHA256 signatures strictly', () => {
    const token = '123456:TEST_BOT_TOKEN_SECRET';
    const valid = signTelegramInitData(token, { id: 555001, first_name: 'Sara', username: 'sara' });
    const parsed = verifyTelegramInitData(valid, token);
    expect(parsed?.telegramId).toBe(555001);
    expect(parsed?.startParam).toBe('ch_indie_cinema_tehran');

    // Tampered hash must be rejected
    expect(verifyTelegramInitData(valid.replace('sara', 'hacker'), token)).toBeNull();

    // Expired auth_date (> 24h) must be rejected
    const expired = signTelegramInitData(
      token,
      { id: 555001, first_name: 'Sara' },
      Math.floor(Date.now() / 1000) - 100000,
    );
    expect(verifyTelegramInitData(expired, token)).toBeNull();
  });

  it('blocks links, @handles, and Persian/English phone numbers in anonymous relay chat', () => {
    expect(checkAnonymousRelayMessage('سلام! آخر هفته کافه انقلاب بریم؟').allowed).toBe(true);
    expect(checkAnonymousRelayMessage('بیا اینستا @amir_tehran').allowed).toBe(false);
    expect(checkAnonymousRelayMessage('شماره‌ام ۰۹۱۲۳۴۵۶۷۸۹ هست زنگ بزن').allowed).toBe(false);
    expect(checkAnonymousRelayMessage('call me +98 912 345 6789').allowed).toBe(false);
    expect(checkAnonymousRelayMessage('لینک کانالم https://t.me/mychannel').allowed).toBe(false);
  });

  it('enforces server-side photo blurring, discovery privacy, blurred likes, VIP unlock, Incognito, Simultaneous Reveal & 10-message ID reveal', async () => {
    const app = instance.app;
    const amirH = devHeaders(1001, 'amir_dev', 'امیر');
    const saraH = devHeaders(1002, 'sara_dev', 'سارا');
    const kianH = devHeaders(1003, 'kian_dev', 'کیان');

    // 1. Upload real portrait photos through sharp pipeline
    const pngA = await renderSeedPortrait({
      initials: 'امیر',
      accentFrom: '#2F1D4A',
      accentTo: '#0E4E5E',
      emoji: '☕',
      subtitle: 'Amir',
    });
    const pngB = await renderSeedPortrait({
      initials: 'سارا',
      accentFrom: '#7A1C4B',
      accentTo: '#24183B',
      emoji: '🎞️',
      subtitle: 'Sara',
    });

    const upAmir = await app.inject({
      method: 'POST',
      url: '/api/me/photo',
      headers: amirH,
      payload: { dataUrl: `data:image/png;base64,${pngA.toString('base64')}` },
    });
    expect(upAmir.statusCode).toBe(200);
    const amirPhoto = upAmir.json().photo;
    expect(amirPhoto.sharpKey).toContain('sharp/');
    expect(amirPhoto.blurredKey).toContain('blurred/');

    const upSara = await app.inject({
      method: 'POST',
      url: '/api/me/photo',
      headers: saraH,
      payload: { dataUrl: `data:image/png;base64,${pngB.toString('base64')}` },
    });
    expect(upSara.statusCode).toBe(200);
    const saraPhoto = upSara.json().photo;

    // Verify sharp and blurred files are genuinely different WebP buffers on disk
    const sharpResp = await app.inject({ method: 'GET', url: saraPhoto.sharpUrl });
    const blurResp = await app.inject({ method: 'GET', url: saraPhoto.blurredUrl });
    expect(sharpResp.statusCode).toBe(200);
    expect(blurResp.statusCode).toBe(200);
    expect(sharpResp.rawPayload.equals(blurResp.rawPayload)).toBe(false);

    // 2. Complete onboarding: Sara sets photoVisibility = 'blurred_until_match'
    const tpl = QUIZ_TEMPLATES[0];
    const onboardAmir = await app.inject({
      method: 'POST',
      url: '/api/me/onboarding',
      headers: amirH,
      payload: {
        displayName: 'امیر',
        birthYear: 1999,
        confirmedAdult: true,
        gender: 'male',
        seekingGender: 'female',
        city: 'تهران',
        bioShort: 'کافه‌گردی و سینما',
        interestTags: ['سینمای مستقل', 'کافه‌گردی'],
        photoVisibility: 'clear',
        photos: [amirPhoto],
        quiz: {
          mode: 'preset_template',
          templateId: tpl.id,
          questionText: tpl.questionFa,
          options: tpl.options,
          correctIndex: 0,
        },
      },
    });
    expect(onboardAmir.statusCode).toBe(200);

    const onboardSara = await app.inject({
      method: 'POST',
      url: '/api/me/onboarding',
      headers: saraH,
      payload: {
        displayName: 'سارا',
        birthYear: 2001,
        confirmedAdult: true,
        gender: 'female',
        seekingGender: 'male',
        city: 'تهران',
        bioShort: 'معماری و عکاسی',
        interestTags: ['سینمای مستقل', 'عکاسی آنالوگ'],
        photoVisibility: 'blurred_until_match',
        photos: [saraPhoto],
        quiz: {
          mode: 'preset_template',
          templateId: tpl.id,
          questionText: tpl.questionFa,
          options: tpl.options,
          correctIndex: 1,
        },
      },
    });
    expect(onboardSara.statusCode).toBe(200);

    const onboardKian = await app.inject({
      method: 'POST',
      url: '/api/me/onboarding',
      headers: kianH,
      payload: {
        displayName: 'کیان',
        birthYear: 1998,
        confirmedAdult: true,
        gender: 'male',
        seekingGender: 'female',
        city: 'تهران',
        bioShort: 'موزیک و کوهنوردی',
        interestTags: ['کوهنوردی توچال', 'پادکست'],
        photoVisibility: 'clear',
        photos: [amirPhoto],
        quiz: {
          mode: 'preset_template',
          templateId: tpl.id,
          questionText: tpl.questionFa,
          options: tpl.options,
          correctIndex: 2,
        },
      },
    });
    expect(onboardKian.statusCode).toBe(200);

    // 3. Discovery Privacy Gate: Amir MUST receive Sara's server-blurred photo (NEVER sharp!) and NO correctIndex
    const discAmir = await app.inject({ method: 'GET', url: '/api/discovery', headers: amirH });
    expect(discAmir.statusCode).toBe(200);
    const saraCard = discAmir.json().cards[0];
    expect(saraCard.displayName).toBe('سارا');
    expect(saraCard.city).toBe('تهران');
    expect(saraCard.areaOrCampus).toBeUndefined();
    expect(saraCard.photos[0].url).toContain('/media/blurred/');
    expect(saraCard.photos[0].url).not.toContain('/media/sharp/');
    expect(saraCard.quiz.correctIndex).toBeUndefined();

    // 4. Amir guesses Sara's quiz correctly -> Sara sees a BLURRED locked admirer in Likes You
    const guessRes = await app.inject({
      method: 'POST',
      url: '/api/discovery/interact',
      headers: amirH,
      payload: {
        targetUserId: saraCard.userId,
        action: 'quiz_guess',
        guessedIndex: 1,
      },
    });
    expect(guessRes.statusCode).toBe(200);
    expect(guessRes.json().isCorrectGuess).toBe(true);
    expect(guessRes.json().matched).toBe(false);

    const likesFree = await app.inject({ method: 'GET', url: '/api/likes', headers: saraH });
    expect(likesFree.statusCode).toBe(200);
    expect(likesFree.json().isVip).toBe(false);
    expect(likesFree.json().items[0].isUnlocked).toBe(false);
    expect(likesFree.json().items[0].photos[0].url).toContain('/media/blurred/');
    expect(likesFree.json().items[0].displayName).toContain('ناشناس'.replace('ناشناس', 'علاقه‌مند'));

    // 5. Kian buys 1x Priority Gold Intro and sends it to Sara -> pins at #1 ahead of Amir!
    await app.inject({
      method: 'POST',
      url: '/api/billing/dev-purchase',
      headers: kianH,
      payload: { sku: 'gold_1x_50' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/discovery/interact',
      headers: kianH,
      payload: {
        targetUserId: saraCard.userId,
        action: 'gold_intro',
        introText: 'معرفی طلایی از کیان!',
      },
    });

    const likesWithGold = await app.inject({ method: 'GET', url: '/api/likes', headers: saraH });
    expect(likesWithGold.json().items.length).toBe(2);
    expect(likesWithGold.json().items[0].isPriorityGold).toBe(true);
    expect(likesWithGold.json().items[0].displayName).toBe('کیان');
    expect(likesWithGold.json().items[1].isPriorityGold).toBe(false);

    // 6. Sara buys 1-Week VIP (150 Stars) -> Amir unlocks sharp photo & Incognito hides Sara from new users!
    const buyVip = await app.inject({
      method: 'POST',
      url: '/api/billing/dev-purchase',
      headers: saraH,
      payload: { sku: 'vip_1w_150' },
    });
    expect(buyVip.statusCode).toBe(200);

    const likesVip = await app.inject({ method: 'GET', url: '/api/likes', headers: saraH });
    const amirLike = likesVip.json().items.find((i: { displayName: string }) => i.displayName === 'امیر');
    expect(amirLike.isUnlocked).toBe(true);
    expect(amirLike.photos[0].url).toContain('/media/sharp/');

    // Enable Incognito for Sara -> new user (1004) must NOT see Sara in discovery!
    const incogRes = await app.inject({
      method: 'PATCH',
      url: '/api/me/settings',
      headers: saraH,
      payload: { incognitoEnabled: true },
    });
    expect(incogRes.statusCode).toBe(200);

    const newGuyH = devHeaders(1004, 'reza_dev', 'رضا');
    await app.inject({
      method: 'POST',
      url: '/api/me/onboarding',
      headers: newGuyH,
      payload: {
        displayName: 'رضا',
        birthYear: 1999,
        confirmedAdult: true,
        gender: 'male',
        seekingGender: 'female',
        city: 'تهران',
        interestTags: ['کافه‌گردی', 'پادکست'],
        photoVisibility: 'clear',
        quiz: {
          mode: 'preset_template',
          templateId: tpl.id,
          questionText: tpl.questionFa,
          options: tpl.options,
          correctIndex: 0,
        },
      },
    });
    const discNewGuy = await app.inject({ method: 'GET', url: '/api/discovery', headers: newGuyH });
    expect(discNewGuy.json().cards.length).toBe(0);

    // 7. Sara accepts Amir -> Match created + sharp photos unblurred + Simultaneous Reveal starts
    const acceptRes = await app.inject({
      method: 'POST',
      url: `/api/likes/${amirLike.interactionId}/respond`,
      headers: saraH,
      payload: { accept: true },
    });
    expect(acceptRes.statusCode).toBe(200);
    const matchId = acceptRes.json().matchId;
    expect(matchId).toBeTruthy();

    // Amir sees Sara's sharp photo now & sees starter Simultaneous Reveal card
    const amirMatches1 = await app.inject({ method: 'GET', url: '/api/matches', headers: amirH });
    const amirMatch = amirMatches1.json().matches[0];
    expect(amirMatch.partner.photos[0].url).toContain('/media/sharp/');
    const gameId = amirMatch.games[0].id;

    // Amir submits secret answer -> Sara MUST NOT see Amir's answer before she submits!
    await app.inject({
      method: 'POST',
      url: '/api/games/reveal/answer',
      headers: amirH,
      payload: { sessionId: gameId, answerText: 'پاسخ محرمانه امیر' },
    });

    const saraMatchesBefore = await app.inject({ method: 'GET', url: '/api/matches', headers: saraH });
    expect(saraMatchesBefore.json().matches[0].games[0].partnerAnswered).toBe(true);
    expect(saraMatchesBefore.json().matches[0].games[0].partnerAnswer).toBeNull();

    // Sara submits answer -> BOTH answers unlock simultaneously!
    const revealDone = await app.inject({
      method: 'POST',
      url: '/api/games/reveal/answer',
      headers: saraH,
      payload: { sessionId: gameId, answerText: 'پاسخ سارا' },
    });
    expect(revealDone.json().game.state).toBe('revealed');
    expect(revealDone.json().game.partnerAnswer).toBe('پاسخ محرمانه امیر');

    // Free user (Amir) cannot start VIP flirty_spicy deck; VIP user (Sara) CAN!
    const spicyDenied = await app.inject({
      method: 'POST',
      url: '/api/games/reveal/start',
      headers: amirH,
      payload: { matchId, deckCategory: 'flirty_spicy' },
    });
    expect(spicyDenied.statusCode).toBe(402);

    const spicyAllowed = await app.inject({
      method: 'POST',
      url: '/api/games/reveal/start',
      headers: saraH,
      payload: { matchId, deckCategory: 'flirty_spicy' },
    });
    expect(spicyAllowed.statusCode).toBe(200);

    // 8. Chat Guard + 10-Message Mutual Handle Reveal Gate
    const badMsg = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/messages`,
      headers: amirH,
      payload: { text: 'بیا تلگرامم @amir_dev' },
    });
    expect(badMsg.statusCode).toBe(400);
    expect(badMsg.json().error).toBe('CHAT_GUARD_BLOCKED');

    // Reveal before 10 mutual messages must fail
    const earlyReveal = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/reveal-handle`,
      headers: amirH,
    });
    expect(earlyReveal.statusCode).toBe(400);

    // Exchange 10 clean mutual messages (5 each)
    for (let i = 0; i < 5; i++) {
      await app.inject({
        method: 'POST',
        url: `/api/matches/${matchId}/messages`,
        headers: amirH,
        payload: { text: `سلام پیام شماره ${i + 1}` },
      });
      await app.inject({
        method: 'POST',
        url: `/api/matches/${matchId}/messages`,
        headers: saraH,
        payload: { text: `مرسی جواب شماره ${i + 1}` },
      });
    }

    // Amir opts in -> handle still hidden until Sara opts in too
    const reveal1 = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/reveal-handle`,
      headers: amirH,
    });
    expect(reveal1.statusCode).toBe(200);
    expect(reveal1.json().bothRevealed).toBe(false);

    // Sara opts in -> BOTH handles revealed!
    const reveal2 = await app.inject({
      method: 'POST',
      url: `/api/matches/${matchId}/reveal-handle`,
      headers: saraH,
    });
    expect(reveal2.statusCode).toBe(200);
    expect(reveal2.json().bothRevealed).toBe(true);
    expect(reveal2.json().partnerTelegramUsername).toBe('amir_dev');
  });

  it('awards 48h Free VIP after 2 referred signups and auto-hides profile after 3 reports', async () => {
    const app = instance.app;
    const amirH = devHeaders(1001, 'amir_dev', 'امیر');
    const amirMeBefore = (await app.inject({ method: 'GET', url: '/api/me', headers: amirH })).json();
    expect(amirMeBefore.user.isVip).toBe(false);

    const tpl = QUIZ_TEMPLATES[1];
    // Two friends sign up via Amir's referral code
    for (const friendId of [2001, 2002]) {
      const fH = devHeaders(friendId, `friend_${friendId}`, 'دوست', `ref_${amirMeBefore.user.id}`);
      const res = await app.inject({
        method: 'POST',
        url: '/api/me/onboarding',
        headers: fH,
        payload: {
          displayName: `دوست ${friendId}`,
          birthYear: 2000,
          confirmedAdult: true,
          gender: 'male',
          seekingGender: 'female',
          city: 'تهران',
          interestTags: ['کافه‌گردی', 'پادکست'],
          photoVisibility: 'clear',
          quiz: {
            mode: 'preset_template',
            templateId: tpl.id,
            questionText: tpl.questionFa,
            options: tpl.options,
            correctIndex: 0,
          },
        },
      });
      expect(res.statusCode).toBe(200);
    }

    // Amir must now automatically hold 48h trial_referral VIP!
    const amirMeAfter = (await app.inject({ method: 'GET', url: '/api/me', headers: amirH })).json();
    expect(amirMeAfter.user.isVip).toBe(true);
    expect(amirMeAfter.user.vipPlan).toBe('trial_referral');

    // 3-report auto-hide check against user 1004 (Reza)
    const rezaMe = (
      await app.inject({ method: 'GET', url: '/api/me', headers: devHeaders(1004, 'reza_dev', 'رضا') })
    ).json();
    const targetId = rezaMe.user.id;

    const r1 = await app.inject({
      method: 'POST',
      url: '/api/moderation/report',
      headers: devHeaders(2001, 'friend_2001', 'دوست'),
      payload: { targetUserId: targetId, reason: 'spam_or_scam' },
    });
    expect(r1.json().autoHidden).toBe(false);

    const r2 = await app.inject({
      method: 'POST',
      url: '/api/moderation/report',
      headers: devHeaders(2002, 'friend_2002', 'دوست'),
      payload: { targetUserId: targetId, reason: 'spam_or_scam' },
    });
    expect(r2.json().autoHidden).toBe(false);

    const r3 = await app.inject({
      method: 'POST',
      url: '/api/moderation/report',
      headers: amirH,
      payload: { targetUserId: targetId, reason: 'fake_profile' },
    });
    expect(r3.json().reportCount).toBe(3);
    expect(r3.json().autoHidden).toBe(true);
  });
});
