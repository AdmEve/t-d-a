import { count, eq } from 'drizzle-orm';
import { QUIZ_TEMPLATES } from '@tda/shared';
import { createDatabase, type AppDb } from './client.js';
import {
  chatGameSessions,
  interactions,
  partnerChannels,
  profileQuizzes,
  profiles,
  users,
} from './schema.js';
import { createMediaStorage, type MediaStorage } from '../media/storage.js';
import { renderSeedPortrait } from '../media/image-processor.js';
import { createOrGetMatch } from '../services/matching.js';
import { config } from '../config.js';

interface SeedPersona {
  telegramId: number;
  username: string;
  firstName: string;
  displayName: string;
  birthYear: number;
  gender: 'male' | 'female';
  seekingGender: 'male' | 'female' | 'both';
  city: string;
  bioShort: string;
  interests: string[];
  promptAnswers: Array<{ promptId: string; answerText: string }>;
  photoVisibility: 'clear' | 'blurred_until_match';
  isVideoVerified: boolean;
  channelSlug: string;
  quizIndex: number;
  correctIndex: number;
  avatar: { initials: string; accentFrom: string; accentTo: string; emoji: string; subtitle: string };
}

const DEMO_CHANNELS = [
  { channelSlug: 'indie_cinema_tehran', channelTitleFa: 'سینمای مستقل تهران 🎬' },
  { channelSlug: 'teh_coffee_club', channelTitleFa: 'کافه‌گردی تهران ☕' },
  { channelSlug: 'sharif_tech_hub', channelTitleFa: 'جامعه استارتاپ و شریف 🚀' },
];

const DEMO_PERSONAS: SeedPersona[] = [
  {
    telegramId: 900001,
    username: 'amir_sharif',
    firstName: 'امیرحسین',
    displayName: 'امیرحسین',
    birthYear: 1999,
    gender: 'male',
    seekingGender: 'female',
    city: 'تهران',
    bioShort: 'برنامه‌نویس و عاشق قهوه دمی، فیلم‌های کیارستمی و پیاده‌روی شبانه.',
    interests: ['استارتاپ و تک', 'سینمای مستقل', 'کافه‌گردی', 'کوهنوردی توچال', 'موسیقی آلترناتیو'],
    promptAnswers: [
      { promptId: 'first_date', answerText: 'یه V60 خفن و بعدش گشت‌وگذار تو کتاب‌فروشی‌ها.' },
    ],
    photoVisibility: 'clear',
    isVideoVerified: true,
    channelSlug: 'indie_cinema_tehran',
    quizIndex: 0,
    correctIndex: 0,
    avatar: {
      initials: 'امیر',
      accentFrom: '#2F1D4A',
      accentTo: '#0E4E5E',
      emoji: '☕',
      subtitle: 'Tehran',
    },
  },
  {
    telegramId: 900002,
    username: 'sara_ut',
    firstName: 'سارا',
    displayName: 'سارا',
    birthYear: 2001,
    gender: 'female',
    seekingGender: 'male',
    city: 'تهران',
    bioShort: 'معماری می‌خونم، عکاسی آنالوگ می‌کنم و همیشه دنبال یه کافه دنج جدیدم.',
    interests: ['سینمای مستقل', 'عکاسی آنالوگ', 'کافه‌گردی', 'تئاتر و گالری', 'موسیقی آلترناتیو'],
    promptAnswers: [
      { promptId: 'weekend_vibe', answerText: 'گالری‌گردی جمعه عصر و بعدش پیتزا خیابانی.' },
      { promptId: 'green_flag', answerText: 'آدمی که با شوق درباره علاقه‌هاش حرف می‌زنه و شوخ‌طبعه.' },
    ],
    photoVisibility: 'clear',
    isVideoVerified: true,
    channelSlug: 'indie_cinema_tehran',
    quizIndex: 2,
    correctIndex: 0,
    avatar: {
      initials: 'سارا',
      accentFrom: '#7A1C4B',
      accentTo: '#24183B',
      emoji: '🎞️',
      subtitle: 'Tehran',
    },
  },
  {
    telegramId: 900003,
    username: 'niloofar_art',
    firstName: 'نیلوفر',
    displayName: 'نیلوفر',
    birthYear: 2000,
    gender: 'female',
    seekingGender: 'male',
    city: 'تهران',
    bioShort: 'طراح گرافیک، طرفدار بردگیم و سفرهای بی‌برنامه. عکس‌هام تا مچ شدن تاره برای حفظ حریم شخصی 🔒',
    interests: ['طراحی و گرافیک', 'بازی رومیزی (بردگیم)', 'کافه‌گردی', 'سفر جاده‌ای', 'پادکست'],
    promptAnswers: [
      { promptId: 'hot_take', answerText: 'چای ماسالا از همه قهوه‌های دنیا بهتره و قابل بحث نیست!' },
    ],
    photoVisibility: 'blurred_until_match',
    isVideoVerified: true,
    channelSlug: 'teh_coffee_club',
    quizIndex: 3,
    correctIndex: 1,
    avatar: {
      initials: 'نیلو',
      accentFrom: '#5B1E6E',
      accentTo: '#16354D',
      emoji: '🎨',
      subtitle: 'Tehran',
    },
  },
  {
    telegramId: 900004,
    username: 'parisa_vanak',
    firstName: 'پریسا',
    displayName: 'پریسا',
    birthYear: 1998,
    gender: 'female',
    seekingGender: 'male',
    city: 'تهران',
    bioShort: 'روانشناسی می‌خونم، صبح‌های جمعه کوهنوردی و شب‌ها پادکست و پیاده‌روی.',
    interests: ['روانشناسی', 'کوهنوردی توچال', 'پادکست', 'کتاب و فلسفه', 'پیاده‌روی شبانه'],
    promptAnswers: [
      { promptId: 'first_date', answerText: 'قدم زدن تو پارک با دو تا قهوه بیرون‌بر.' },
    ],
    photoVisibility: 'clear',
    isVideoVerified: false,
    channelSlug: 'indie_cinema_tehran',
    quizIndex: 1,
    correctIndex: 0,
    avatar: {
      initials: 'پری',
      accentFrom: '#9E2A4B',
      accentTo: '#3D1E42',
      emoji: '⛰️',
      subtitle: 'Tehran',
    },
  },
  {
    telegramId: 900005,
    username: 'tara_gharb',
    firstName: 'تارا',
    displayName: 'تارا',
    birthYear: 2002,
    gender: 'female',
    seekingGender: 'male',
    city: 'تهران',
    bioShort: 'تازه گیتار زدن رو شروع کردم، عاشق موسیقی ایندی و آشپزی‌ام.',
    interests: ['موسیقی آلترناتیو', 'آشپزی و غذای خیابانی', 'سینمای مستقل', 'حیوانات خانگی', 'کافه‌گردی'],
    promptAnswers: [
      { promptId: 'green_flag', answerText: 'اگه گربه‌ها دوستت داشته باشن یعنی آدم امنی‌ای!' },
    ],
    photoVisibility: 'clear',
    isVideoVerified: true,
    channelSlug: 'teh_coffee_club',
    quizIndex: 4,
    correctIndex: 0,
    avatar: {
      initials: 'تارا',
      accentFrom: '#3B1E54',
      accentTo: '#943554',
      emoji: '🎸',
      subtitle: 'Tehran',
    },
  },
  {
    telegramId: 900006,
    username: 'kian_tajrish',
    firstName: 'کیان',
    displayName: 'کیان',
    birthYear: 1997,
    gender: 'male',
    seekingGender: 'female',
    city: 'تهران',
    bioShort: 'موزیسین و طراح محصول. آخر هفته‌ها طبیعت‌گردی و فیلم‌های کلاسیک.',
    interests: ['موسیقی سنتی / تلفیقی', 'طراحی و گرافیک', 'کوهنوردی توچال', 'تئاتر و گالری'],
    promptAnswers: [
      { promptId: 'weekend_vibe', answerText: 'صبحانه بیرون و بعدش کنسرت یا تئاتر.' },
    ],
    photoVisibility: 'clear',
    isVideoVerified: true,
    channelSlug: 'sharif_tech_hub',
    quizIndex: 5,
    correctIndex: 1,
    avatar: {
      initials: 'کیان',
      accentFrom: '#1C3A5E',
      accentTo: '#4B1F4E',
      emoji: '🎷',
      subtitle: 'Tehran',
    },
  },
];

export async function ensureSeededIfEmpty(db: AppDb, storage: MediaStorage): Promise<void> {
  const [existingCount] = await db.select({ total: count() }).from(users);
  if (Number(existingCount?.total ?? 0) > 0) return;
  await seedDemoData(db, storage);
}

export async function seedDemoData(db: AppDb, storage: MediaStorage): Promise<void> {
  // 1. Seed partner channels
  const channelMap = new Map<string, string>();
  for (const ch of DEMO_CHANNELS) {
    const [existing] = await db
      .select()
      .from(partnerChannels)
      .where(eq(partnerChannels.channelSlug, ch.channelSlug));
    if (existing) {
      channelMap.set(ch.channelSlug, existing.id);
    } else {
      const [inserted] = await db.insert(partnerChannels).values(ch).returning();
      channelMap.set(ch.channelSlug, inserted.id);
    }
  }

  // 2. Seed Tehran personas with genuine sharp + server-blurred WebP photos
  const userIdsByTg = new Map<number, string>();
  for (const p of DEMO_PERSONAS) {
    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.telegramId, p.telegramId));
    if (existing) {
      userIdsByTg.set(p.telegramId, existing.id);
      continue;
    }

    const [createdUser] = await db
      .insert(users)
      .values({
        telegramId: p.telegramId,
        telegramUsername: p.username,
        firstName: p.firstName,
        referredByChannelId: channelMap.get(p.channelSlug) ?? null,
        status: 'active',
        // Give امیرحسین 1 starter Gold Intro credit so user can try Gold Intro immediately in dev
        goldIntroCredits: p.telegramId === 900001 ? 1 : 0,
      })
      .returning();

    const portraitPng = await renderSeedPortrait(p.avatar);
    const savedPhoto = await storage.saveProfilePhoto(portraitPng);

    await db.insert(profiles).values({
      userId: createdUser.id,
      displayName: p.displayName,
      birthYear: p.birthYear,
      confirmedAdultAt: new Date(),
      gender: p.gender,
      seekingGender: p.seekingGender,
      city: p.city,
      bioShort: p.bioShort,
      interestTags: p.interests,
      promptAnswers: p.promptAnswers,
      photoVisibility: p.photoVisibility,
      photos: [{ id: savedPhoto.id, sharpKey: savedPhoto.sharpKey, blurredKey: savedPhoto.blurredKey }],
      isVideoVerified: p.isVideoVerified,
    });

    const tpl = QUIZ_TEMPLATES[p.quizIndex] ?? QUIZ_TEMPLATES[0];
    await db.insert(profileQuizzes).values({
      userId: createdUser.id,
      mode: 'preset_template',
      templateId: tpl.id,
      questionText: tpl.questionFa,
      options: tpl.options,
      correctIndex: p.correctIndex,
    });

    userIdsByTg.set(p.telegramId, createdUser.id);
  }

  // 3. Seed realistic interactions so امیرحسین (900001) immediately sees:
  // - 1 blurred admirer (پریسا) & 1 Priority Gold Intro admirer (تارا) in "لایک‌های من"
  // - 1 active Match + Simultaneous Reveal game with سارا (where سارا already submitted her secret answer!)
  const amirId = userIdsByTg.get(900001);
  const saraId = userIdsByTg.get(900002);
  const parisaId = userIdsByTg.get(900004);
  const taraId = userIdsByTg.get(900005);

  if (amirId && parisaId) {
    await db
      .insert(interactions)
      .values({
        fromUserId: parisaId,
        toUserId: amirId,
        action: 'quiz_guess',
        guessedIndex: 0,
        isCorrectGuess: true,
        introText: 'سلیقه‌ات تو قهوه و فیلم خیلی شبیه منه! ☕🎬',
      })
      .onConflictDoNothing();
  }

  if (amirId && taraId) {
    await db
      .insert(interactions)
      .values({
        fromUserId: taraId,
        toUserId: amirId,
        action: 'gold_intro',
        guessedIndex: 0,
        isCorrectGuess: true,
        isPriorityGold: true,
        introText: 'این معرفی طلایی رو فرستادم چون هر دومون عاشق سینمای مستقل و موزیک ایندی هستیم 🎸✨',
      })
      .onConflictDoNothing();
  }

  if (amirId && saraId) {
    await db
      .insert(interactions)
      .values([
        { fromUserId: amirId, toUserId: saraId, action: 'quiz_guess', guessedIndex: 0, isCorrectGuess: true },
        { fromUserId: saraId, toUserId: amirId, action: 'quiz_guess', guessedIndex: 0, isCorrectGuess: true },
      ])
      .onConflictDoNothing();

    const matchRes = await createOrGetMatch(db, amirId, saraId);
    if (matchRes.isNew && matchRes.initialGameId) {
      const isSaraUserA = matchRes.match.userAId === saraId;
      await db
        .update(chatGameSessions)
        .set({
          ...(isSaraUserA
            ? {
                userAAnswer: 'راستش وقتی کسی با شوق درباره فیلم یا کتاب موردعلاقه‌اش حرف می‌زنه سریعاً توجهم جلب می‌شه ✨',
                state: 'waiting_b',
              }
            : {
                userBAnswer: 'راستش وقتی کسی با شوق درباره فیلم یا کتاب موردعلاقه‌اش حرف می‌زنه سریعاً توجهم جلب می‌شه ✨',
                state: 'waiting_a',
              }),
        })
        .where(eq(chatGameSessions.id, matchRes.initialGameId));
    }
  }
}

// Allow running directly via `npm run db:seed`
const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  (async () => {
    const dbHandle = await createDatabase(config.databaseUrl);
    const storage = createMediaStorage(config.localMediaDir);
    await seedDemoData(dbHandle.db, storage);
    console.log('[seed] Seeded Tehran demo channels, personas, sharp/blurred photos, likes, and match.');
    await dbHandle.close();
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
