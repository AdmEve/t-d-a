# Telegram Dating App — Product Brainstorm & Architecture Notes

This repository captures the initial product strategy, market differentiation brainstorm, icebreaker game mechanics, and technical architecture for building a **Telegram-native Dating App**.

---

## Why Build on Telegram?

Mainstream dating apps suffer from **endless doom-swiping, dead "hey" conversations, fake profiles, and expensive \$30+/month paywalls**. At the same time, Telegram offers unique built-in advantages over standalone iOS/Android apps:

- **Zero App Store Friction:** Instant onboarding inside an app users already open dozens of times a day.
- **Existing Interest & Community Graph:** Millions of users already belong to niche local, university, hobby, and culture channels.
- **Native Authentic Media:** Round **Video Circles** and **Voice Notes** are second nature on Telegram and hard to fake.
- **Privacy-First Relay:** Matches can talk and play icebreakers through a bot/Mini App without exposing phone numbers or `@username` handles upfront.
- **Frictionless Micro-Payments:** Built-in **Telegram Stars** enable \$0.50–\$2.00 impulse unlocks instead of heavy monthly subscriptions.

---

## Repository Contents

1. **[01 — Platform & Technical Architecture](docs/01-platform-architecture.md)**
   - Pure Bot vs. Telegram Mini App (TMA) vs. **Hybrid (Mini App + Bot)** comparison.
   - Core Telegram-specific challenges (no-username users, privacy, anti-scam/moderation, location, cold-start, Stars monetization).
   - Recommended tech stack for a fast, scalable MVP.

2. **[02 — Market-Winning Product Concepts](docs/02-product-concepts-brainstorm.md)**
   - **5 distinct product angles:**
     1. *Community-Graph Dating ("Date Your Channels")* — B2B2C channel admin Stars revenue-share.
     2. *"Vibe-First" Video Circle & Voice Dating* — Anti-catfish, high-chemistry profiles.
     3. *"The 9 PM Lounge"* — Live daily synchronous 45-minute drop + progressive photo unblur.
     4. *"Vouched"* — Friend-backed profiles & Wingman viral loop.
     5. *"Plans, Not Pen-Pals"* — 48–72 hour expiring micro-date cards.
   - **The "Winning Formula"** combining distribution + trust + engagement + micro-monetization.

3. **[03 — Icebreaker & Chemistry Games Design](docs/03-icebreaker-games-design.md)**
   - Why arcade/board games fail in dating apps & **The Golden Rule** for dating games.
   - **4 dating-native game mechanics:**
     1. *Simultaneous Reveal Cards* (Playful / Spicy / Deep decks).
     2. *Sync or Debate* (60-second rapid-fire compatibility + built-in debate starter).
     3. *Async Profile Hook ("Guess to Match")* (24/7 asynchronous profile mini-game).
     4. *Draft Our First Date* (3-round co-op transition from chat to real-life date).
   - Synchronous vs. Asynchronous game trade-offs.

4. **[04 — Roadmap, Open Decisions & Schema Sketch](docs/04-roadmap-and-open-decisions.md)**
   - Key product decisions to lock in next.
   - Initial database schema sketch.
   - Phased MVP execution plan.

5. **[05 — Architecture Analysis & Complete Locked MVP Decisions (Q1–Q13)](docs/05-analysis-and-design-qa.md)**
   - Technical review & 6 critical gaps solved (dual `tg_file_id` + R2/MinIO media storage, server-side `sharp` photo blurring, Iran MTProto resilience, Video Circle anti-spoofing, schema hardening).
   - Complete record of all **13 locked MVP decisions** from `/grill-me`.

6. **[06 — Deep-Dive Monetization & Founder Safety Blueprint](docs/06-monetization-and-safety-blueprint.md)**
   - Founder Operational Security (OpSec) rules (zero Iranian bank touchpoints, non-`+98` Bot account, European VPS behind Cloudflare, why local Star/Premium reselling is unsafe).
   - High-converting commercial model: **All-Access VIP Packages (`150⭐` Weekly / `380⭐` Auto-Renew Monthly / `890⭐` Quarterly) + `75⭐` Decoy Single Unlock + Priority Gold Intros & Spotlight Boosts + Incognito Mode + 48h Video/Referral VIP Trials + 25% Telegram Native Affiliate Program**.

7. **[07 — Final MVP Technical Architecture, UI Design System & Database Schema](docs/07-mvp-technical-spec.md)**
   - Full-Stack TypeScript monorepo blueprint (`grammY` + `Fastify` + `Drizzle ORM` + `PostgreSQL` + `Redis` + `MinIO/R2` + `React/Vite/Tailwind RTL/Framer Motion`).
   - Hardened PostgreSQL schema and 4-step Phase 1 build order.

---

## Next Step: Build Phase 1 MVP

All product, monetization, safety, and stack decisions are locked in! Proceed straight to **Step 1 of [docs/07-mvp-technical-spec.md](docs/07-mvp-technical-spec.md)** to scaffold the Full-Stack TypeScript monorepo and `docker-compose.yml`.
