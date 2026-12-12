# 08 — Updated Execution Roadmap (Phase 1 Done → Phase 2, Phase 3 & Launch)

This document reflects the **current project status** after completing Phase 1 MVP (commit `2c3e718`) and lays out the exact execution plan for **Phase 2**, **Phase 3**, and **Production Launch**.

---

## ✅ Phase 1 — Core MVP, Revenue Engine & Privacy Foundations *(COMPLETED)*

Everything below is built, compiled (`@tda/shared`, `@tda/server`, `@tda/miniapp`), verified with automated Vitest integration tests against real PostgreSQL (`PGlite`) + `sharp`, and visually verified in Persian RTL:

- **Monorepo & Infrastructure:** Full-Stack TypeScript (`npm workspaces`), `docker-compose.yml` (`PostgreSQL 16`, `Redis 7`, `MinIO`), plus zero-Docker local dev fallback (`PGlite` + in-memory cache + local `sharp` storage).
- **Privacy by Design:**
  - **City-Only Location Privacy:** Only the user's city (e.g. `تهران`) is collected or displayed; exact neighborhoods, campuses, and GPS/EXIF photo metadata are never exposed.
  - **True Server-Side Photo Blurring (`sharp`):** Irreversible Gaussian-blurred WebP variants are generated on upload; sharp URLs are never returned for `blurred_until_match` profiles or locked likes until matched or VIP-unlocked.
- **Core Loop & First 2 Games:**
  - 60-second Persian RTL onboarding wizard (`Vazirmatn`, obsidian-glass & champagne-gold UI, Telegram haptics) with 1-tap Persian **"Guess to Match"** templates + custom *2 Truths & 1 Lie*.
  - Curated daily discovery deck (`15/day` free, `45/day` VIP), shared channel & shared interest chips, VIP Rewind, and interactive **"Simultaneous Reveal"** 3D-flip cards (Playful free deck + VIP Flirty/Spicy & Deep decks).
- **MTProto-Resilient `grammY` Bot & Safety:**
  - Anonymous multi-match relay chat (`3` free / `7` VIP active slots) with **Swipe-to-Reply** routing, anti-link / anti-`@ID` / anti-phone guard (`chat-guard.ts`), **10-mutual-message** `@username` reveal gate, 3-report auto-hide, and private **Admin Telegram 1-tap moderation group**.
  - Live non-forwarded **Video Circle (`video_note`) verification** rewarding `Verified ✅` + **48h Free VIP**.
- **Full Monetization Engine (`Telegram Stars XTR`):**
  - Blurred *"Likes You" (`لایک‌های من`)* inbox + Decoy-Anchored Paywall (`75⭐` single unlock vs. `150⭐` 1-Week VIP, `380⭐` auto-renewing 1-Month VIP, `890⭐` 3-Month VIP).
  - **Incognito Mode (`حالت نامرئی`)**, **Priority Gold Intros** (`50⭐` / `180⭐`), **60-Min Spotlight Boosts** (`90⭐` / `220⭐`), and **2-Friend Referral → 48h Free VIP**.

---

## 🔜 Phase 2 — Viral Growth, Rich Media & Game #3

**Goal:** Maximize profile quality, retention, and organic word-of-mouth growth before scaling paid channel traffic.

### 1. Game #3 — "Sync or Debate" (`هم‌نظریم یا بحث؟`)
- **Scope:** 5 rapid-fire opinionated `This or That` cards playable asynchronously (or live) inside any match.
- **Output:** Computes a **Sync Score** (e.g., `۴ از ۵ هم‌نظر ⚡`) and highlights 1 disagreement directly inside the chat & Bot relay (*"شما در ۴ مورد هم‌نظر بودید — اما روی ویس ۳ دقیقه‌ای اختلاف دارید! دفاع کنید 👇"*).
- **Files to add/update:**
  - `packages/shared/src/persian-content.ts` — Add 30+ Persian `This or That` pairs.
  - `apps/server/src/api/routes.ts` — `POST /api/games/sync-debate/start` and `/submit`.
  - `apps/miniapp/src/components/SyncOrDebateCard.tsx` — Swipeable 5-card quick-tap UI + animated match-score summary card.

### 2. "Friend Vouch" (`معرفی دوست`) Viral Loop
- **Scope:** Users share a 1-tap Telegram Mini App link (`startapp=vouch_<userId>`) to 1–3 friends (even friends who are in relationships!).
- **Flow:** The friend opens a 20-second guest card (no dating profile signup required!) and answers 2 prompts (*«بزرگ‌ترین گرین‌فلگش چیه؟»* and *«باهاش قرار بذار اگه عاشق ... هستی»*) → owner approves the endorsement → earns a **Friend-Verified Badge (`تاییدشده توسط دوستان 💚`)** on their profile card.
- **Database addition:** `friend_vouches` table (`id`, `target_user_id`, `author_telegram_id`, `author_first_name`, `green_flag_text`, `date_them_if_text`, `is_approved`, `created_at`).

### 3. In-Card Video Circle & 10-Second Voice Prompt Player
- **Scope:**
  - Circular muted-autoplay looping **Video Circle** preview ring directly on Discovery & Match cards (tap to unmute/expand), streaming from `videoCircleCdnKey` on R2/MinIO.
  - 10-second **Voice Prompt** recording in Bot (`message:voice` during prompt capture) + waveform audio player directly on profile cards.

### 4. Full Profile Editor & Multi-Photo Carousel
- **Scope:**
  - Upload, reorder, and delete up to **4 photos** from `VipAndProfileScreen` (with automatic `sharp` sharp+blurred WebP generation for every photo).
  - Tap left/right photo carousel with story-style progress bars on `DiscoveryScreen`.
  - In-place editing for display name, city, bio, prompt answers, interest tags, and *Guess to Match* quiz after onboarding.

---

## 🔜 Phase 3 — Live Events, Real-Date Closer & Founder Analytics

**Goal:** Trigger once the app reaches **100+ active daily users** in Tehran to create a daily habit, convert chats into real-world dates, and optimize Stars revenue.

### 1. "The 9 PM Live Lounge" (`محفل ساعت ۹ شب`)
- **Scope:** Scheduled nightly 45-minute live event at **21:00 `Asia/Tehran` (`+03:30`)**.
- **Mechanics:**
  - Automated Bot push alert at 20:55 Tehran time to active users.
  - Fastify WebSocket + Redis pub/sub live lobby pairing online users instantaneously into 5-minute live speed-rounds with *Sync or Debate* and progressive photo unblur.
  - Monetization tie-in: Extra Lounge entry tickets or Priority Lounge seat included in VIP / Stars add-on.

### 2. Game #4 — "Draft Our First Date" (`طراحی دیت اول`)
- **Scope:** Unlocks inside a match after **~10–15 mutual messages** (right alongside `@username` reveal) to convert endless texting into an actual coffee/walk date.
- **Mechanics:** 3-round async co-op picker (Player A picks 2 activities → B picks winner; B picks 2 timings → A picks winner; both spin a lighthearted wildcard rule) → generates a shareable **"Official Date Ticket (`بلیت دیت اول 🎟️`)"** card posted in both the Mini App and Bot chat.

### 3. Founder Revenue & Channel Growth Dashboard
- **Scope:** Admin-only protected route/Mini App panel (gated to admin Telegram IDs) displaying:
  - Daily signups, active users (DAU/MAU), and live **male/female liquidity ratio**.
  - Stars revenue breakdown by SKU (`75⭐` decoy vs `150⭐` / `380⭐` / `890⭐` VIP vs Gold Intros vs Boosts) and recurring monthly subscription renewal rate.
  - Partner Telegram channel leaderboard (signups, verified rate, and Stars generated per `ch_<slug>` channel).

---

## 🚀 Production Launch & OpSec Deployment Checklist

Can be executed **immediately after Phase 1** (or right after Phase 2):

1. **Founder-Safe Bot Setup (Non-`+98`):**
   - Create the production bot in `@BotFather` from a **non-`+98` Telegram account** (foreign SIM or `+888` anonymous Fragment number) with 2FA enabled.
   - Configure the Mini App URL in `@BotFather` and enable **Telegram's Native Mini App Affiliate Program (`25%` commission)** so Tehran channel admins automatically earn Stars commissions with zero upfront ad spend.
   - Create a private Admin Telegram Group, add the bot as admin, and set `ADMIN_MOD_CHAT_ID` in `.env`.
2. **Production Container & HTTPS Deployment:**
   - Add production `Dockerfile` (multi-stage build for `@tda/shared` + `@tda/server` + static `@tda/miniapp`) and `Caddyfile` (automatic Let's Encrypt HTTPS + reverse proxy for `/api`, `/bot/webhook`, and SPA static files).
   - Switch `grammY` from long-polling to HTTPS webhook mode (`BOT_WEBHOOK_SECRET`) for production scale.
3. **Founder-Safe Infrastructure (Zero Iranian KYC / Firewall Blocks):**
   - Provision a **crypto-paid European Linux VPS** (never an Iranian VPS — avoids `کد ملی` exposure and `api.telegram.org` filtering).
   - Register an international `.com` / `.app` domain with WHOIS privacy behind **Cloudflare Proxy (Orange Cloud)** + **Cloudflare R2** object storage (for sharp & blurred photos + Video Circles).
   - Set `NODE_ENV=production` and `ALLOW_DEV_AUTH=false` (strict HMAC-SHA256 Telegram `initData` enforcement only).
