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

5. **[05 — Architecture Analysis, Locked MVP Decisions & Design Q&A](docs/05-analysis-and-design-qa.md)**
   - Technical review & 6 critical blind spots fixed (Mini App `file_id` rendering via R2/S3, server-side photo blurring, Iran MTProto proxy resilience, Video Circle anti-spoofing, schema hardening).
   - **Locked-in MVP v1 decisions (Q1–Q9)** from the interactive `/grill-me` session (Persian RTL Tehran launch, Hybrid Mini App + Bot, optional Video Circle badge, user-selectable photo blur, 15/day discovery cap, *Guess to Match* + *Simultaneous Reveal* games, 3-slot Bot relay chat with Swipe-to-Reply).
   - **Remaining 4 questions (Q10–Q13)** to finish tomorrow before scaffolding code.

---

## Where to Pick Up Next

Open **[docs/05-analysis-and-design-qa.md](docs/05-analysis-and-design-qa.md)** (**Part 3: Where to Resume Tomorrow**) to finish the final 4 decisions:
1. **Q10:** Moderation, anti-spam & chat safety rules (10-message ID-reveal threshold + private Admin Telegram moderation channel).
2. **Q11:** Launch monetization in Iran (Free / Invite-to-Unlock first vs. Telegram Stars on day 1).
3. **Q12:** Final tech stack (`Python aiogram + FastAPI + React` vs. `TypeScript grammY + Fastify/Next.js + React`).
4. **Q13:** Local Docker setup (`postgres`, `redis`, `minio`) & production domain/VPS setup.
