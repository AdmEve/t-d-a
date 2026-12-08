# 01 — Platform & Technical Architecture

## 1. Bot vs. Mini App vs. Hybrid

Telegram gives you two main surfaces—chat bots and web-based Mini Apps (TMA)—and combining them gives the best user experience.

| Approach | How It Works | Engineering Effort | Pros | Cons |
| :--- | :--- | :--- | :--- | :--- |
| **Pure Telegram Bot** *(Chat-based)* | Bot sends photo + bio cards in chat with inline buttons (`❤️ Like`, `👎 Pass`, `🎲 Icebreaker`). Proven at scale by bots like *LeoMatchBot*. | **Easy** *(Days to 1–2 weeks)* | Fastest time to market; zero frontend hosting; works smoothly even on low-end phones. | Profile editing, filtering, and multi-photo browsing feel clunky in chat; limited visual polish and interactive UI. |
| **Telegram Mini App (TMA)** | Full mobile web UI (React, Vue, Next.js) launched natively inside Telegram with passwordless login via Telegram `initData`. | **Moderate** *(3–6 weeks for polished MVP)* | Rich cards, smooth swipe/tap interactions, interactive mini-games, audio/video carousels, native Stars checkout. | Still needs a bot to deliver notifications and re-engage offline users. |
| **Hybrid: Mini App + Bot** *(Recommended)* | **Mini App** handles onboarding, profile creation, filters, discovery, and interactive games; **Bot** handles notifications, anonymous chat relay, and daily drops. | **Moderate** | Best of both worlds: modern app feel + Telegram's unbeatable chat open rates and push notifications. | Slightly more coordination between bot webhook events and web API state. |

> **Fast Validation Tip:** If you want to test demand in a single community within 1–2 weeks, you can ship a **Pure Bot** first (using inline buttons for asynchronous icebreaker games) and layer the **Mini App** on top of the exact same backend database once users love the loop.

---

## 2. Real Telegram-Specific Challenges (and How to Solve Them)

The hardest parts of a Telegram dating app aren't raw coding—they are product, privacy, and trust edge cases:

### A. Privacy & Users Without `@username`
- **Problem:** Many Telegram users **do not have a public `@username`** set, or their privacy settings block `tg://user?id=...` deep links from strangers. Also, exposing personal Telegram handles too early leads to unwanted harassment outside your app.
- **Solution:**
  1. Never reveal a user's Telegram `@username` before a mutual match (or mutual opt-in).
  2. Build an **Anonymous Relay Chat** (either inside the Bot or inside the Mini App) as the default post-match space. Both users can exchange text, voice notes, and icebreaker games safely, and tap **"Reveal Telegram Handle"** only when both agree.

### B. Spam, Scammers & Fake Profiles
- **Problem:** Telegram has high bot/scammer traffic (crypto scams, fake photos, spam links).
- **Solution:**
  - Require **1 live-captured Telegram Video Circle (round video)** or voice verification recorded directly in the bot (preventing gallery uploads of stolen photos).
  - Block outbound URLs/links in early relay chat messages.
  - Add 1-tap **Report & Block**, strict daily rate limits, and automated shadow-banning after multiple reports.

### C. Location Matching Without Being Creepy
- **Problem:** Asking for raw live GPS coordinates right away scares off privacy-conscious users.
- **Solution:** Start with **City / Campus / Neighborhood selection** during onboarding, with *optional* one-time Telegram location sharing only if the user wants rough distance (`~3 km away`, rounded so exact location is never exposed).

### D. The Cold Start Problem
- **Problem:** A dating app with 50 spread-out users feels dead ("No profiles left").
- **Solution:** Launch **hyper-locally or inside an existing community** (one university, one city's top Telegram channels, or one specific scene) and optionally restrict browsing to **scheduled live windows** (e.g., 9 PM nightly drop) until daily active density is high.

### E. Monetization via Telegram Stars
- **Problem:** Users hate \$30–\$40/month dating subscriptions, and external card checkouts add huge friction.
- **Solution:** Use native **Telegram Stars** for frictionless \$0.50–\$2.00 micro-transactions:
  - Unlock a *Spicy / Deep* premium icebreaker deck.
  - Extra *9 PM Lounge* tickets or profile boost.
  - Priority Voice/Game Intro to someone popular.
  - See who liked or guessed on your profile.

---

## 3. Suggested Tech Stack

### Option A: Python Backend + React Mini App (Fastest Bot + AI/Moderation Ecosystem)
- **Bot Framework:** `aiogram 3.x` (async Python)
- **Backend API:** `FastAPI` (validates Telegram `WebAppInitData` HMAC-SHA256 signature)
- **Mini App Frontend:** `React` + `Vite` (or `Next.js`) + `@telegram-apps/sdk-react` + `Tailwind CSS`
- **Real-time Games / Chat:** WebSockets (FastAPI / Socket.IO) + `Redis` pub/sub & ephemeral game state
- **Database:** `PostgreSQL` (with `PostGIS` later if distance search is needed)
- **Media Storage:** Telegram `file_id` caching for bot-native media + S3/Cloudflare R2 for Mini App image/audio delivery

### Option B: Unified TypeScript Stack (Single Language End-to-End)
- **Bot Framework:** `grammY`
- **Backend + Frontend:** `Next.js` or `Fastify` + `React` (`@telegram-apps/sdk-react`)
- **Database & Cache:** `PostgreSQL` (Prisma or Drizzle ORM) + `Redis`
