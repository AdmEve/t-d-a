# 05 — Architecture Analysis, Locked MVP Decisions & Design Q&A

This document captures:
1. **Technical & Product Analysis** of docs `01`–`04` (including blind spots and schema improvements identified before coding).
2. **Locked-In MVP v1 Decisions** from our interactive `/grill-me` design interview.
3. **Remaining Questions to Resume Tomorrow** so the next session can pick up immediately from Question 10 and move straight into implementation.

---

## Part 1: Repository Analysis & Technical Blind Spots to Address

### Strategic Strengths of the Current Concept
- **Distribution & Cold-Start Fit:** Growing inside dense niche Telegram channels and university communities solves dating apps' #1 failure mode (empty pools + high customer acquisition cost).
- **Async-First Game Sequencing:** Prioritizing **asynchronous** chemistry mechanics (*Guess to Match* + *Simultaneous Reveal*) for v1 avoids dead real-time matchmaking queues when concurrency is still growing.
- **Telegram-Native Privacy & Trust:** Defaulting to an **Anonymous Bot Relay Chat** with mutual `@username` opt-in protects personal accounts and works even for Telegram users who have no public handle set.

### 6 Technical & Product Gaps Identified (With Solutions for Implementation)

1. **Telegram `file_id` Cannot Render Directly Inside a Mini App WebView**
   - **Issue:** In [04-roadmap-and-open-decisions.md](04-roadmap-and-open-decisions.md), `profiles` stores `video_circle_file_id`, `voice_prompt_file_id`, and `photos` as Telegram `file_id`s. While the **Bot** can send a `file_id` natively, a **WebView Mini App** cannot display a `file_id` directly—calling Telegram's `getFile` API yields temporary URLs and leaks the Bot Token if exposed client-side.
   - **Fix:** When the bot receives a photo, Voice Note, or Video Circle (`video_note`), download and upload it to **S3 / Cloudflare R2 (or MinIO)** on ingestion. Store **both** `tg_file_id` (for fast native Bot messages) and `cdn_key` (for fast Mini App playback).

2. **Photo Blurring Must Be Enforced Server-Side (Never CSS-Only)**
   - **Issue:** If a user chooses to blur their photos until matching, applying a CSS `filter: blur(...)` in the Mini App still sends the raw sharp image over the network where anyone can save or screenshot it via DevTools/network inspection.
   - **Fix:** Generate two image files on upload: `photo_blurred_key` (heavily Gaussian-blurred server-side WebP) and `photo_sharp_key`. Only return `photo_sharp_key` from the API after a mutual match (or unblur condition) is verified on the backend.

3. **Iran Network & MTProto Proxy Resilience**
   - **Issue:** Many Telegram users in Iran connect through **MTProto proxies** rather than a full-device VPN. Native Bot chats always work over MTProto, whereas external Mini App webviews connect via standard HTTPS.
   - **Fix:** Keep **notifications, media capture (Video Circles/Voice Notes), and post-match anonymous relay chat inside the Telegram Bot** (100% MTProto-proof), and serve the Mini App from a clean, accessible domain/CDN with lightweight assets.

4. **Video Circle (`video_note`) Anti-Spoofing**
   - **Issue:** Standard Telegram clients record Video Circles live from the camera, *but* users can forward pre-recorded round videos or send them via custom clients.
   - **Fix:** When verifying a user via `video_note` in the bot:
     - Reject forwarded messages (`forward_origin != null`).
     - Enforce message timestamp freshness.
     - Prompt a quick randomized gesture or short spoken phrase to grant the **Verified ✅** badge.

5. **Use Telegram's Native Affiliate API Alongside Channel Badges**
   - **Issue:** Building custom financial payout accounting for `partner_channels` rev-share adds operational overhead.
   - **Fix:** When monetizing with Telegram Stars, use Telegram's built-in **Mini App Affiliate Program** so Telegram splits Stars commissions to referring channel admins automatically, while still tracking `referred_by_channel_id` in our DB to display *"Shared Community"* badges on profiles.

6. **Database Schema Hardening (Updates Needed Over `04` Sketch)**
   - **Pre-match Blocking & Reporting:** Add standalone `user_blocks` and `moderation_reports` tables so users can report/block profiles *during discovery* before matching (also required by Mini App UGC policies).
   - **Race-Safe Uniqueness Constraints:**
     - `interactions`: `UNIQUE (from_user_id, to_user_id)`
     - `matches`: `UNIQUE (LEAST(user_a_id, user_b_id), GREATEST(user_a_id, user_b_id))`
   - **18+ Compliance:** Store `birth_year` / `birth_date` + `confirmed_adult_at` timestamp instead of a static `age` integer.
   - **Multi-Match Bot Routing:** Track `active_relay_match_id` on `users` + store `bot_message_id -> match_id` mappings so Swipe-to-Reply inside the Bot always routes to the exact intended match.
   - **Stars Audit Ledger:** Add a `star_transactions` table storing `telegram_payment_charge_id` (required for auditing and `refundStarPayment`).

---

## Part 2: Locked-In MVP v1 Decisions (`/grill-me` Q&A Log)

### Q1. Target Launch Market & Primary Language
- **Question:** Who and where is your initial MVP launch market (and primary app language)?
- **Decision:** **Single-city / local launch in Persian** (e.g., Tehran universities & local Telegram channels — full **RTL Persian UI**, single timezone `Asia/Tehran` `+03:30`).

### Q2. Product Surface (Mini App vs. Bot, Factoring in MTProto Proxies)
- **Question:** Given that some users in Iran connect via Telegram MTProto proxies (where bot chats always work, while external webviews depend on domain accessibility or VPN), which MVP v1 surface do you want?
- **Decision:** **Hybrid (Mini App + Bot)**.
  - **Mini App (RTL Web UI):** Onboarding, profile cards, interest questions, daily discovery stack, and interactive icebreaker games.
  - **Telegram Bot:** Live Video Circle & Voice Note capture, match/turn push notifications, and **post-match anonymous relay chat** (so chatting works seamlessly even on MTProto-only connections).

### Q3. Shared Interests, Profile Questions & Referral Tracking
- **Question:** Beyond profile questions & interest tags (hobbies, vibe, campus/area) showing what two users have in common, should v1 also include partner Telegram Channel referral links and social referral tracking?
- **Decision:** **Yes — implement both rich profile questions/interest tags AND referral tracking in v1** (*"implement it, we will see how it plays out"*).
  - Every profile features structured interest tags & personality/lifestyle prompts showing shared interests.
  - Referral parameters (`start` / `startapp` links from partner Telegram channels or friends) are tracked from day one so profiles can highlight shared communities/channels.

### Q4. Live Video Circle & Voice Note Verification Rule
- **Question:** Should recording a live Video Circle (`video_note`) or Voice Note be required to use the app?
- **Decision:** **Optional at signup; earns a `"Verified ✅"` badge & boosts profile visibility to more people.**
  - Prevents signup drop-off for shy users or people signing up in public places, while strongly rewarding authentic live-verified profiles.

### Q5. Profile Photo Privacy & Blurring
- **Question:** In Iran, some people (especially women) worry about strangers screenshotting their photos before matching. How should profile photos work?
- **Decision:** **User's choice per profile:** *"Show clear photos"* **OR** *"Blur my photos until we match / play a game"*.
  - Encourages privacy-conscious users to upload real photos of themselves instead of fake pictures (flowers, cats, quotes). Implemented via true server-side blurred images until unlocked.

### Q6. Discovery Cadence (When Users Can Browse)
- **Question:** When should users be allowed to browse and match with profiles?
- **Decision:** **Anytime daily limit (15 profiles per day, 24/7) for v1 launch** — then unlock the scheduled **"9:00 PM Live Lounge"** event once 100+ active users join.
  - Gives immediate value whenever a new user clicks an invite link at any hour of the day, while capping daily cards at 15 to prevent mindless swiping.

### Q7. Icebreaker Games Included in MVP v1
- **Question:** Which icebreaker games from [03-icebreaker-games-design.md](03-icebreaker-games-design.md) should we build into version 1?
- **Decision:** **Ship 2 games in v1:**
  1. **"Guess to Match"** (3-choice mini-quiz directly on profile cards during discovery; visitors guess to like/match).
  2. **"Simultaneous Reveal"** (right after matching, both users answer the same Playful/Flirty/Deep prompt; Person A's answer stays locked until Person B also submits, then both reveal simultaneously).
  - *(Save "Sync or Debate" and "Draft Our First Date" for v1.1 / Phase 2.)*

### Q8. Onboarding UX for Setting Up the "Guess to Match" Quiz
- **Question:** Writing a 3-choice quiz from a blank page during signup can make people get stuck and quit. How should users set up their profile quiz?
- **Decision:** **Ready-made Persian templates** (pick a fun preset question & tap your true answer in 5 seconds) **+ optional custom *"2 Truths & 1 Lie"*** for creative users who want to write their own.

### Q9. Handling Multiple Matches Inside One Telegram Bot Chat Window
- **Question:** Since a Telegram Bot is a single chat window, what should happen when someone matches with 2 or 3 people at the same time?
- **Decision:** **Allow up to 3 active chats in the Bot at once**, with:
  - **Swipe-to-Reply routing** (replying directly to any message from Match B automatically sends your answer to Match B) + a **"Switch Active Chat"** inline menu showing who you are currently messaging.
  - **3-active-chat cap** prevents match hoarding and naturally motivates good matches to mutually tap **"Reveal Real Telegram ID"** (moving their conversation to direct Telegram DMs and freeing up an active slot).
  - *Edge-case rule:* If a user taps *"Reveal Real Telegram ID"* without having a Telegram `@username` configured, prompt them to set a `@username` in Telegram Settings first (never expose raw phone numbers).

---

## Part 3: Where to Resume Tomorrow (Remaining `/grill-me` Questions)

We paused at **Question 10**. To finish planning tomorrow and move directly into project scaffolding, answer these final 4 questions:

### Q10. Moderation, Anti-Spam & Chat Safety Rules *(Paused Here)*
- **Context:** Dating bots in Iran often struggle with spam, fake profiles, and users immediately dropping their `@ID`, Instagram, or phone number in message #1.
- **Recommended Option:** **Instant signup + automated guardrails:**
  - Automatically filter/block links, `@handles`, and phone numbers in anonymous relay chat.
  - Require **~10 mutual messages** (or completing the Simultaneous Reveal game + messages) before the *"Reveal Telegram ID"* button unlocks.
  - Auto-hide profiles after **3 user reports**.
  - Stream newly created and reported profiles to a **private Admin Telegram group/channel** with 1-tap `[✅ Keep]` / `[🚫 Ban]` inline buttons.
- **Alternatives:** Strict manual admin approval before *any* new profile becomes visible to others, or minimal report-only moderation.

### Q11. Monetization Strategy for Launch in Iran
- **Context:** While Telegram Stars are frictionless globally, local Iranian users don't have international Visa/Mastercard cards (though some buy Stars via Fragment/TON or local resellers).
- **Options to Decide:**
  1. *(Recommended for first 500–1,000 users)* **100% Free + Invite-to-Unlock** during launch (e.g., invite 1 friend or get a Friend Vouch to unlock Spicy/Deep card decks or extra daily cards), while wiring the schema for **Telegram Stars** to turn on once density is high.
  2. **Telegram Stars active on day 1** (targeting tech-savvy / Telegram Premium / TON users in Tehran).
  3. **Hybrid / Alternative payment path** later if needed.

### Q12. Tech Stack Choice
- **Options to Decide:**
  1. **Python Backend + React Mini App:** `aiogram 3.x` + `FastAPI` + `SQLAlchemy 2.0 / Alembic` + `PostgreSQL` + `Redis` + `React (Vite + Tailwind RTL + @telegram-apps/sdk-react)`.
  2. **Unified TypeScript Monorepo:** `grammY` + `Fastify` (or `Next.js`) + `Drizzle / Prisma` + `PostgreSQL` + `Redis` + `React (Tailwind RTL + @telegram-apps/sdk-react)`.

### Q13. Hosting, Domain & Media Storage Setup
- **Decisions to Confirm:**
  - Local dev setup via `docker-compose` (`postgres`, `redis`, `minio` S3-compatible bucket) + Cloudflare Tunnel / `ngrok` for live Mini App testing in Telegram.
  - Production hosting (VPS + reverse proxy + Cloudflare/clean domain accessible in Iran + R2/S3 object storage for sharp/blurred photos & media).
