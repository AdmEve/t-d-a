# 07 — Final MVP Technical Architecture, UI Design System & Database Schema

This spec translates all locked decisions (`Q1`–`Q13`) into an implementation-ready blueprint for Phase 1.

---

## 1. Monorepo Architecture (Full-Stack TypeScript)

```text
t-d-a/
├── apps/
│   ├── server/                 # Node.js + TypeScript + Fastify + grammY + Drizzle ORM
│   │   ├── src/
│   │   │   ├── bot/            # grammY handlers (onboarding media, relay chat, Swipe-to-Reply, Stars billing, Admin mod channel)
│   │   │   ├── api/            # Fastify REST & WebSocket routes (Telegram initData HMAC auth, discovery, games, likes inbox, VIP)
│   │   │   ├── db/             # Drizzle schema, migrations & queries
│   │   │   ├── media/          # sharp server-side Gaussian blur + MinIO/Cloudflare R2 uploader
│   │   │   └── jobs/           # Daily quota reset, VIP expiry reminders, Boost timers
│   └── miniapp/                # React 19 + Vite + Tailwind CSS (RTL) + Framer Motion + @telegram-apps/sdk-react
│       ├── src/
│       │   ├── screens/        # Onboarding, Discovery Deck, Likes You (Blurred/VIP), Games, Matches, VIP Store, Profile
│       │   ├── components/     # ProfileCard, VideoCirclePlayer, QuizCard, SimultaneousRevealCard, GoldIntroModal, PaywallSheet
│       │   └── theme/          # Vazirmatn RTL font, dark glass palette, gold VIP tokens, Telegram Haptic helpers
├── packages/
│   └── shared/                 # Shared TypeScript DTOs, Zod schemas, Persian quiz templates, Simultaneous Reveal card decks, pricing constants
├── docker-compose.yml          # Local PostgreSQL 16 + Redis 7 + MinIO (S3-compatible bucket)
└── package.json                # pnpm workspace monorepo
```

---

## 2. Persian RTL UI/UX Design Principles ("Gorgeous & Effortless")

- **Native RTL First (`dir="rtl"`):** Styled with `Vazirmatn` variable Persian font, crisp numeric formatting, and thumb-friendly bottom navigation tailored for one-handed mobile use inside Telegram.
- **Warm Dark Glass & Gold Luxury Palette:**
  - Deep obsidian/plum dark theme (`#0D0B14` / `#171324`) that blends seamlessly with Telegram Dark Mode, accented with rose-coral (`#FF4D6D`) for chemistry/likes and luminous champagne gold (`#F5C451`) for **VIP** & **Priority Gold Intros**.
- **Tactile Micro-Interactions:**
  - `Framer Motion` 3D card-flip animations when **Simultaneous Reveal** unlocks both answers together, floating circular auto-playing **Video Circle** badges, and native `WebApp.HapticFeedback` (`impactOccurred`, `notificationOccurred`) on every quiz guess, match, and reveal.

---

## 3. Hardened PostgreSQL Schema (Drizzle ORM Blueprint)

```text
users
 ├── id (UUID, PK)
 ├── telegram_id (BIGINT, unique, indexed)
 ├── telegram_username (TEXT, nullable — never exposed before 10 mutual messages + mutual opt-in)
 ├── first_name (TEXT)
 ├── referred_by_channel_id (UUID, FK -> partner_channels.id, nullable)
 ├── referred_by_user_id (UUID, FK -> users.id, nullable)
 ├── active_relay_match_id (UUID, FK -> matches.id, nullable — current selected Bot chat target)
 ├── vip_until (TIMESTAMPTZ, nullable — covers paid VIP + 48h Video/Referral trials)
 ├── vip_plan (ENUM: none, trial_video, trial_referral, weekly, monthly_sub, quarterly)
 ├── incognito_enabled (BOOLEAN, default false — active only while vip_until > now())
 ├── gold_intro_credits (INT, default 0)
 ├── spotlight_boost_credits (INT, default 0)
 ├── boost_until (TIMESTAMPTZ, nullable, indexed)
 ├── report_count (INT, default 0 — auto-suspends at >= 3)
 ├── status (ENUM: onboarding, active, paused, auto_hidden, banned)
 └── created_at (TIMESTAMPTZ)

profiles
 ├── user_id (UUID, PK, FK -> users.id)
 ├── display_name (TEXT)
 ├── birth_year (SMALLINT)
 ├── confirmed_adult_at (TIMESTAMPTZ, not null)
 ├── gender (ENUM: male, female)
 ├── seeking_gender (ENUM: male, female, both)
 ├── city (TEXT, default 'tehran', indexed)
 ├── area_or_campus (TEXT, indexed — e.g., دانشگاه تهران, شریف, ونک, شهرک غرب)
 ├── bio_short (TEXT, max 220 chars)
 ├── interest_tags (TEXT[] — GIN indexed for shared-interest matching & badges)
 ├── prompt_answers (JSONB — array of { prompt_id, answer_text })
 ├── photo_visibility (ENUM: clear, blurred_until_match)
 ├── photos (JSONB — array of { tg_file_id, sharp_key, blurred_key })
 ├── video_circle_tg_file_id (TEXT, nullable)
 ├── video_circle_cdn_key (TEXT, nullable)
 ├── voice_intro_tg_file_id (TEXT, nullable)
 ├── voice_intro_cdn_key (TEXT, nullable)
 ├── is_video_verified (BOOLEAN, default false)
 └── updated_at (TIMESTAMPTZ)

profile_quizzes  ("Guess to Match" 3-choice profile hook)
 ├── id (UUID, PK)
 ├── user_id (UUID, unique, FK -> users.id)
 ├── mode (ENUM: preset_template, custom_two_truths)
 ├── template_id (TEXT, nullable)
 ├── question_text (TEXT)
 ├── options (JSONB — [option_0, option_1, option_2])
 └── correct_index (SMALLINT — 0, 1, or 2)

interactions  (Passes, Quiz Guesses & Priority Gold Intros)
 ├── id (UUID, PK)
 ├── from_user_id (UUID, FK -> users.id)
 ├── to_user_id (UUID, FK -> users.id)
 ├── action (ENUM: pass, quiz_guess, gold_intro)
 ├── guessed_index (SMALLINT, nullable)
 ├── is_correct_guess (BOOLEAN, nullable)
 ├── is_priority_gold (BOOLEAN, default false — pins to #1 of recipient queue)
 ├── intro_text (TEXT, nullable)
 ├── intro_voice_key (TEXT, nullable)
 ├── unlocked_via_single_reveal (BOOLEAN, default false — for 75⭐ decoy purchase)
 ├── created_at (TIMESTAMPTZ)
 └── UNIQUE (from_user_id, to_user_id)

matches
 ├── id (UUID, PK)
 ├── user_a_id (UUID, FK -> users.id — canonical: user_a_id < user_b_id)
 ├── user_b_id (UUID, FK -> users.id)
 ├── mutual_message_count (INT, default 0 — unlocks handle reveal button at >= 10)
 ├── user_a_revealed_handle (BOOLEAN, default false)
 ├── user_b_revealed_handle (BOOLEAN, default false)
 ├── photos_unblurred (BOOLEAN, default true on match)
 ├── status (ENUM: active_relay, graduated_to_dm, unmatched, blocked)
 ├── created_at (TIMESTAMPTZ)
 └── UNIQUE (user_a_id, user_b_id)

chat_game_sessions  ("Simultaneous Reveal" post-match cards)
 ├── id (UUID, PK)
 ├── match_id (UUID, FK -> matches.id)
 ├── game_type (ENUM: simultaneous_reveal)
 ├── deck_category (ENUM: playful, flirty_spicy, deep)
 ├── prompt_id (TEXT)
 ├── prompt_text (TEXT)
 ├── user_a_answer (JSONB, nullable — hidden from B until state = revealed)
 ├── user_b_answer (JSONB, nullable — hidden from A until state = revealed)
 ├── state (ENUM: waiting_both, waiting_a, waiting_b, revealed)
 └── completed_at (TIMESTAMPTZ, nullable)

relay_messages & bot_message_routing  (Anonymous Bot Chat + Swipe-to-Reply Map)
 ├── id (UUID, PK)
 ├── match_id (UUID, FK -> matches.id, indexed)
 ├── sender_id (UUID, FK -> users.id)
 ├── recipient_id (UUID, FK -> users.id)
 ├── recipient_bot_message_id (BIGINT, indexed — maps Telegram reply_to_message_id -> match_id!)
 ├── content_type (ENUM: text, voice, video_circle, system_card)
 ├── text_or_tg_file_id (TEXT)
 └── created_at (TIMESTAMPTZ)

user_blocks & moderation_reports  (Pre-match & Post-match Safety)
 ├── id (UUID, PK)
 ├── reporter_id (UUID, FK -> users.id)
 ├── reported_user_id (UUID, FK -> users.id)
 ├── reason (ENUM: fake_profile, inappropriate_media, spam_or_scam, harassment)
 ├── admin_review_msg_id (BIGINT, nullable — message in private Admin Telegram channel)
 ├── resolution (ENUM: pending, kept, banned)
 └── created_at (TIMESTAMPTZ)

star_transactions  (Telegram Stars Billing & Audit Ledger)
 ├── id (UUID, PK)
 ├── user_id (UUID, FK -> users.id, indexed)
 ├── sku (ENUM: single_reveal_75, vip_1w_150, vip_1m_380, vip_3m_890, gold_1x_50, gold_5x_180, boost_1x_90, boost_3x_220)
 ├── stars_amount (INT, not null)
 ├── telegram_payment_charge_id (TEXT, unique, not null — required for refundStarPayment & audits)
 ├── is_recurring_subscription (BOOLEAN, default false)
 ├── status (ENUM: succeeded, refunded)
 └── created_at (TIMESTAMPTZ)

partner_channels  (Community Badges & Attribution)
 ├── id (UUID, PK)
 ├── channel_slug (TEXT, unique — used in t.me/Bot/app?startapp=ch_<slug>)
 ├── channel_title_fa (TEXT — displayed on "هر دو عضو کانال ..." badge)
 └── created_at (TIMESTAMPTZ)
```

---

## 4. Implementation Build Order (Phase 1 Execution)

1. **Step 1 — Monorepo & Local Infrastructure:** Initialize `pnpm` TypeScript monorepo, `docker-compose.yml` (`PostgreSQL`, `Redis`, `MinIO`), Drizzle migrations, and environment config.
2. **Step 2 — Backend Auth & Media Engine:** Telegram `initData` HMAC-SHA256 verification, `sharp` dual sharp/blurred WebP pipeline to MinIO/R2, and Persian seed data (quiz templates, interest tags, Simultaneous Reveal decks).
3. **Step 3 — Gorgeous Persian RTL Mini App:**
   - 60-second Onboarding wizard (basic info, interests/prompts, clear vs. blurred photo toggle, 1-tap Persian *Guess to Match* quiz template or custom 2 Truths & 1 Lie).
   - Daily Discovery Deck (15/45 limit, shared channel/interest chips, Video Circle preview, interactive quiz guess, Priority Gold Intro modal).
   - Blurred *"Likes You"* Inbox + Decoy-Anchored **VIP & Power-Ups Store** + Profile/Incognito controls.
   - Interactive **Simultaneous Reveal** 3D flip-card game view.
4. **Step 4 — `grammY` Telegram Bot & Revenue Wiring:**
   - Live Video Circle verification flow (`forward_origin == null` check + 48h VIP reward).
   - Multi-match Anonymous Relay Chat (3/7 active slot cap, Swipe-to-Reply routing, link/`@ID`/phone regex blocker, 10-message mutual ID reveal gate).
   - Native **Telegram Stars (`XTR`)** invoices, recurring 30-day VIP subscriptions, `pre_checkout_query` handler, and 2-friend referral 48h VIP trigger.
   - Private **Admin Moderation Telegram Channel** feed with 1-tap `[✅ Keep]` / `[🚫 Ban]` inline actions.
