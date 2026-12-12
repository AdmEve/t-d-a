# 05 — Architecture Analysis & Complete Locked MVP Decisions (Q1–Q13)

This document records:
1. **Technical & Product Analysis** of docs `01`–`04` (including 6 technical & security gaps resolved before coding).
2. **All 13 Locked-In MVP v1 Decisions** from our complete `/grill-me` design interview.

---

## Part 1: Technical & Security Blind Spots Resolved

1. **Dual Media Storage (`tg_file_id` + S3/R2/MinIO Keys):**
   - Telegram `file_id`s work natively in Bot chats (`video_note`, `voice`, `photo`) but cannot render directly inside a Mini App WebView without temporary `getFile` links or leaking the Bot Token.
   - **Solution:** Stream incoming Bot media to S3-compatible object storage (`MinIO` locally, `Cloudflare R2` in production) and store both `tg_file_id` and CDN/object keys.
2. **True Server-Side Photo Blurring (Zero CSS-Only Blur):**
   - Generate two WebP files via `sharp` on upload: `photo_blurred_key` (heavy Gaussian blur) and `photo_sharp_key`. The backend API **never** sends `photo_sharp_key` until mutual match or VIP reveal permission is verified server-side.
3. **Iran Network & MTProto Proxy Resilience:**
   - Keep **notifications, Video Circle/Voice capture, and anonymous post-match relay chat inside the Telegram Bot** (100% functional even on MTProto-only proxies), while serving the sleek RTL React Mini App behind Cloudflare CDN.
4. **Video Circle (`video_note`) Anti-Spoofing:**
   - Reject forwarded round videos (`forward_origin != null`), enforce timestamp freshness, and prompt a randomized gesture/short spoken phrase to grant the **Verified ✅** badge (+ 48h free VIP reward).
5. **Founder Operational Security (OpSec) & Sanctions-Aware Billing:**
   - Zero Iranian bank gateways, zero Shaparak/Card-to-Card, zero Iranian VPS (`کد ملی` KYC + `api.telegram.org` firewall blocks), and zero `.ir` domains.
   - Register `@BotFather` bot on a **non-`+98` Telegram account** from Day 1 so accumulated **Telegram Stars (`XTR`)** remain eligible for Fragment TON cash-out via an abroad KYC partner (see [06-monetization-and-safety-blueprint.md](06-monetization-and-safety-blueprint.md)).
6. **Hardened PostgreSQL Schema:**
   - Added race-safe uniqueness constraints on `interactions` and `matches`, pre-match `user_blocks` and `moderation_reports`, `bot_relay_message_map` for Swipe-to-Reply multi-chat routing, `vip_entitlements`, `star_transactions`, and `priority_intros` / `profile_boosts` (see [07-mvp-technical-spec.md](07-mvp-technical-spec.md)).

---

## Part 2: Complete Locked-In MVP v1 Decisions (Q1–Q13)

### Q1. Target Launch Market & Primary Language
- **Locked Decision:** **Single-city / local launch in Persian** (Tehran universities & local Telegram channels — full **RTL Persian UI**, timezone `Asia/Tehran` `+03:30`).

### Q2. Product Surface
- **Locked Decision:** **Hybrid (Telegram Mini App + Bot)**.
  - **Mini App (Gorgeous RTL React UI):** Fast onboarding, profile cards, shared interest tags, *"Likes You"* blurred inbox, VIP/Power-Up store, daily discovery stack, and interactive icebreaker games.
  - **Telegram Bot:** Live Video Circle & Voice Note capture, instant push alerts, Admin 1-tap moderation group, and **post-match anonymous relay chat** (MTProto-resilient).

### Q3. Shared Interests, Profile Questions & Referral Tracking
- **Locked Decision:** **Include both structured profile questions/interest tags AND referral link tracking in v1.**
  - Profiles highlight shared hobbies, lifestyle prompts, university/neighborhood, plus shared partner Telegram channel badges (`startapp` / `start` deep-link payloads) and friend referral tracking.

### Q4. Live Video Circle & Voice Note Verification
- **Locked Decision:** **Optional at signup; earns a `"Verified ✅"` badge + higher discovery visibility + 48 hours of Free VIP.**
  - Keeps signup friction low while flooding the pool (especially real female profiles) with verified live faces.

### Q5. Profile Photo Privacy & Blurring
- **Locked Decision:** **User's choice per profile:** *"Show clear photos"* **OR** *"Blur my photos until we match / play a game"* (enforced via server-side `sharp` Gaussian-blurred image variants).

### Q6. Discovery Cadence
- **Locked Decision:** **Anytime daily limit (15 profiles/day free, 45/day VIP, 24/7) for v1 launch** — then unlock the scheduled **"9:00 PM Live Lounge"** nightly event once 100+ active users join.

### Q7. Icebreaker Games Included in MVP v1
- **Locked Decision:** **Ship 2 asynchronous-friendly games in v1:**
  1. **"Guess to Match"** (3-choice quiz on profile cards during discovery; visitors guess to like/match).
  2. **"Simultaneous Reveal"** (right after matching, both answer the same Playful / Flirty-Spicy / Deep prompt; answers stay locked until both submit, then reveal simultaneously).
  - *(Save "Sync or Debate" and "Draft Our First Date" for Phase 2.)*

### Q8. Onboarding UX for Setting Up "Guess to Match"
- **Locked Decision:** **Ready-made Persian templates** (pick a question & tap your true answer in 5 seconds) **+ optional custom *"2 Truths & 1 Lie"*** for creative users.

### Q9. Multiple Matches Inside One Telegram Bot Chat Window
- **Locked Decision:** **Up to 3 active Bot chats for Free users (7 active chats for VIP)**, using **Telegram Swipe-to-Reply routing** + a **"Switch Active Chat"** inline switcher.
  - Encourages real connections to mutually tap **"Reveal Real Telegram ID"** (moving to direct DMs and freeing a slot). Prompts users without a public `@username` to set one first (never leaks phone numbers).

### Q10. Safety, Anti-Spam & Moderation Rules
- **Locked Decision:** **Instant signup + automated guardrails + private Admin Telegram moderation chat:**
  - Block URLs, `@handles`, Instagram handles, and phone numbers in anonymous relay chat.
  - Require **10 mutual messages** before *"Reveal Real Telegram ID"* unlocks.
  - Auto-hide profiles after **3 user reports**.
  - Stream newly created and reported profiles to a **private Admin Telegram group/channel** with 1-tap `[✅ Keep]` / `[🚫 Ban]` inline buttons.

### Q11. Monetization, Pricing & Safe Payout Strategy
- **Locked Decision:** **100% Telegram Stars (`XTR`) on a non-`+98` Bot account**, accumulating Stars safely in the bot balance until withdrawn to **TON crypto via Fragment** through an abroad KYC partner (zero Iranian bank touchpoints, zero domestic P2P Star/Premium reselling).
- **Commercial Model:** **All-Access VIP Time Packages (80% of revenue) + Decoy Anchor + 2 Whale Power-Up Packs (20% of revenue) + 25% Telegram Native Affiliate Program:**
  - **Decoy Single Unlock (`75 ⭐`):** Unblurs 1 admirer in *Likes You* (steers 70%+ of buyers into VIP Packages).
  - **1-Week VIP Starter (`150 ⭐`):** Unlimited *Likes You*, **Incognito Mode (`حالت نامرئی`)**, 45 cards/day, 7 active chat slots, Unlimited Rewinds, Flirty/Spicy & Deep decks, + 1 Priority Gold Intro.
  - **1-Month VIP Gold (`380 ⭐ / mo`, Auto-Renewing Subscription):** All VIP perks + 4 Priority Gold Intros + 2 Evening Spotlight Boosts/month.
  - **3-Month VIP Platinum (`890 ⭐`):** All VIP perks + 15 Priority Gold Intros + 8 Evening Boosts.
  - **Whale Add-Ons:** **Priority Gold Intro** (`50 ⭐` 1x / `180 ⭐` 5-pack — #1 queue jump + voice/text note + wrong-quiz 2nd chance) & **60-Min Evening Spotlight Boost** (`90 ⭐` 1x / `220 ⭐` 3-pack).
  - **Free Viral Growth Multipliers:** **48h Free VIP** for completing Live Video Circle Verification *or* referring **2 friends** who finish signup + **25% Telegram Native Affiliate commission** for channel admins.

### Q12. Tech Stack & Visual Design Quality
- **Locked Decision:** **Full-Stack TypeScript Monorepo** + **Gorgeous, User-Friendly Persian RTL UI**:
  - **Backend & Bot:** `Node.js` + `TypeScript` + `grammY` (Bot) + `Fastify` (REST/WebSocket API) + `Drizzle ORM` + `sharp` (server-side image processing).
  - **Frontend Mini App:** `React` + `Vite` + `Tailwind CSS` (full RTL) + `Framer Motion` + `@telegram-apps/sdk-react` + `Vazirmatn` variable Persian typography + Telegram native `HapticFeedback`.
  - **Data Layer:** `PostgreSQL` + `Redis` + S3-compatible object storage (`MinIO` locally / `Cloudflare R2` in prod).

### Q13. Local Development & Safe Production Hosting
- **Locked Decision:**
  - **Local Dev (Windows):** `docker-compose.yml` running `PostgreSQL`, `Redis`, and `MinIO` in one command + Cloudflare Tunnel / `ngrok` for live Mini App testing inside Telegram.
  - **Production Hosting (Founder-Safe):** Crypto-paid **European Linux VPS** (never an Iranian VPS — avoids `کد ملی` KYC exposure and `api.telegram.org` filtering) behind **Cloudflare Proxy + CDN + Cloudflare R2** on a privacy-protected `.com` / `.app` domain.
