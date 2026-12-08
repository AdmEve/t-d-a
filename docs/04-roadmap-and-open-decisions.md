# 04 — Roadmap, Open Decisions & Schema Sketch

## 1. Four Product Decisions to Lock In Next

When picking this project back up, decide on these four questions first so we can move straight into wireframes and code:

1. **Initial Launch Niche / Beachhead:**
   - *Options:* A specific city, university students, specific Telegram communities/channels, or a language/expat niche?
   - *Goal:* Get 200–500 active singles in *one* tight pool rather than 2,000 scattered worldwide.

2. **Discovery Cadence:**
   - *Option A:* **Anytime Discovery** (swipe/guess on profiles 24/7, capped at ~15–20 profiles/day to stop mindless swiping).
   - *Option B:* **The 9 PM Live Lounge** (scheduled 45-minute nightly live event where everyone is online simultaneously).
   - *Option C:* **Hybrid** (10 async daily profiles anytime + a live 9 PM Mini-Game Lounge).

3. **MVP v1 Game Combination (Pick 1–2 to ship first):**
   - *Recommended starter pair:* **Async "Guess to Match"** on profiles + **"Simultaneous Reveal" / "Sync or Debate"** inside new match chats.

4. **MVP Surface & Tech Stack:**
   - *Fastest Hybrid Stack:* **Python (`aiogram` + `FastAPI`)** or **TypeScript (`grammY` + `Next.js`)** + **React Telegram Mini App** + **PostgreSQL** + **Redis**.

---

## 2. Initial Database Schema Sketch (MVP)

```text
users
 ├── id (UUID, PK)
 ├── telegram_id (BIGINT, unique, indexed)
 ├── telegram_username (TEXT, nullable — never exposed until mutual reveal)
 ├── first_name (TEXT)
 ├── referred_by_channel_id (UUID, FK -> partner_channels.id, nullable)
 ├── referred_by_user_id (UUID, FK -> users.id, nullable)
 ├── stars_balance / premium_flags (JSONB)
 ├── status (ENUM: onboarding, active, paused, banned)
 └── created_at (TIMESTAMPTZ)

profiles
 ├── user_id (UUID, PK, FK -> users.id)
 ├── display_name (TEXT)
 ├── birth_year / age (INT)
 ├── gender (TEXT)
 ├── seeking_genders (TEXT[])
 ├── city / region (TEXT, indexed)
 ├── bio_short (TEXT)
 ├── video_circle_file_id (TEXT — bot-verified live round video)
 ├── voice_prompt_id (TEXT)
 ├── voice_prompt_file_id (TEXT)
 ├── photos (JSONB — Telegram file_ids / CDN URLs)
 └── is_verified (BOOLEAN)

profile_mini_games  (For "Guess to Match" async profile hook)
 ├── id (UUID, PK)
 ├── user_id (UUID, FK -> users.id)
 ├── game_type (ENUM: two_truths_one_bluff, guess_story, hot_take)
 ├── prompt_text (TEXT)
 ├── options (JSONB — array of 3 choices)
 └── correct_option_index (SMALLINT)

interactions  (Likes / Profile Game Guesses)
 ├── id (UUID, PK)
 ├── from_user_id (UUID, FK -> users.id)
 ├── to_user_id (UUID, FK -> users.id)
 ├── action (ENUM: pass, like, game_guess)
 ├── guessed_option_index (SMALLINT, nullable)
 ├── intro_note_or_voice (TEXT, nullable)
 └── created_at (TIMESTAMPTZ)

matches
 ├── id (UUID, PK)
 ├── user_a_id (UUID, FK -> users.id)
 ├── user_b_id (UUID, FK -> users.id)
 ├── user_a_revealed_handle (BOOLEAN, default false)
 ├── user_b_revealed_handle (BOOLEAN, default false)
 ├── status (ENUM: active, unmatched, blocked)
 └── created_at (TIMESTAMPTZ)

chat_game_sessions  (Simultaneous Reveal / Sync or Debate / Draft Our Date)
 ├── id (UUID, PK)
 ├── match_id (UUID, FK -> matches.id)
 ├── game_type (ENUM: simultaneous_reveal, sync_or_debate, draft_first_date)
 ├── deck_or_prompts (JSONB)
 ├── user_a_answers (JSONB, hidden until user_b submits)
 ├── user_b_answers (JSONB, hidden until user_a submits)
 ├── state (ENUM: waiting_for_both, waiting_for_a, waiting_for_b, revealed)
 └── completed_at (TIMESTAMPTZ, nullable)

relay_messages  (Anonymous in-bot / Mini App chat before handle reveal)
 ├── id (UUID, PK)
 ├── match_id (UUID, FK -> matches.id)
 ├── sender_id (UUID, FK -> users.id)
 ├── content_type (ENUM: text, voice, video_circle, game_card)
 ├── body_or_file_id (TEXT)
 └── created_at (TIMESTAMPTZ)

partner_channels  (Optional B2B2C distribution & Stars rev-share)
 ├── id (UUID, PK)
 ├── telegram_channel_username (TEXT)
 ├── admin_telegram_id (BIGINT)
 ├── referral_code (TEXT, unique)
 └── rev_share_bps (INT — e.g. 3000 = 30%)
```

---

## 3. Phased MVP Execution Plan

### Phase 1: Core Loop & Async Icebreakers (Weeks 1–2)
- Telegram Bot setup + Mini App auth (`initData` verification).
- Fast 60-second onboarding: basic info + 1 photo + optional live Video Circle / Voice Note + **1 "Guess to Match" profile mini-game**.
- Daily curated profile stack (15 cards/day) with 1-tap Guess/Like.
- Anonymous Bot Relay Chat + **Simultaneous Reveal Card** at the start of every match.

### Phase 2: Chemistry Games & Trust Layer (Weeks 3–4)
- **Sync or Debate** (5-question rapid fire inside Mini App / Bot).
- **Friend Vouch link** (1-tap shareable card for friends to add green-flag badges).
- Report/block moderation queue + mandatory Video Circle verification badge.

### Phase 3: Growth & Monetization (Weeks 5–6)
- **The 9 PM Live Lounge** scheduled event notification + live matchmaking.
- **Draft Our First Date** 3-card co-op closer.
- **Telegram Stars** micro-payments + **Channel Admin Referral Dashboard** for community launches.
