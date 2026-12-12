# 06 — Deep-Dive Monetization & Founder Safety Blueprint

This document defines the commercial revenue engine, pricing psychology, Telegram Stars payout mechanics, and operational security (OpSec) rules for operating safely while targeting the Persian/Tehran market.

---

## 1. Founder Operational Security (OpSec) Rules — Non-Negotiable

1. **Zero Iranian Fiat / Bank Touchpoints:**
   - Never integrate Shaparak gateways (Zarinpal, IDPay, PayPing), Iranian Card-to-Card, or manual Toman support sales. A single domestic test transaction exposes the recipient's Iranian bank account and National ID (`کد ملی`).
2. **Never Resell Bot-Earned Stars or Telegram Premium Locally in Iran:**
   - Telegram does not allow transferring raw Stars between balances.
   - Using `giftPremiumSubscription` or `sendGift` to sell discounted Premium/Gifts to Iranian resellers displays **`"[Your Dating Bot] gifted you Telegram Premium!"`** to the recipient — immediately revealing to third parties inside Iran that you own the dating bot.
3. **Register `@BotFather` on a Non-`+98` Telegram Account from Day 1:**
   - Create and own the Bot from a dedicated non-`+98` SIM or `+888` anonymous Fragment number with 2FA enabled, completely isolated from personal `+98` accounts and contacts.
   - Earned Telegram Stars (`XTR`) safely accumulate inside the Bot's balance (and can optionally fund **Telegram Ads** with zero KYC) until withdrawn to **TON cryptocurrency** via **Fragment.com** using a trusted non-Iranian KYC partner abroad.
4. **Never Use an Iranian VPS or `.ir` Domain:**
   - Iranian VPS hosts (ArvanCloud, ParsPack, Liara, IranServer) mandate `کد ملی` KYC, allow physical server inspection, and suffer from domestic firewall blocks against `api.telegram.org` (which breaks Telegram Stars 10-second `pre_checkout_query` deadlines).
   - Host on a **crypto-paid European Linux VPS** behind **Cloudflare Proxy (Orange Cloud) + Cloudflare R2** on an international `.com` / `.app` domain with WHOIS privacy.

---

## 2. Revenue Strategy: All-Access VIP Packages (80%) + Whale Power-Ups (20%)

In a two-sided dating market, **verified active women are the scarce supply** and **men generate ~85% of revenue**.
- Never put hard paywalls on basic matching/chatting that drive women away.
- Do not use annoying "pay-on-every-click" coin walls — sell **All-Access VIP Time Packages** anchored by a high-priced **1-Off Decoy**, supplemented by **2 impulse Power-Up Packs** for high-spending users.

### The 4 High-Conversion Paywall Triggers
*(Free tier limits: **15 profile cards/day**, **3 active Bot chat slots**, blurred Likes inbox, public discovery visibility)*

1. **Blurred "Who Liked / Guessed You" Inbox (`لایک‌های من`) — ~45% of VIP Sales**
   - Instant Bot push notification when someone guesses the user's profile quiz:
     > *"🔥 یکی از بچه‌های [دانشگاه / کانال مشترک] حدس کوئیزت رو زد و برات پیام گذاشت!"*
   - Shows blurred photo, real age, shared channel/interests, and locked intro note until unlocked via VIP.
2. **Incognito / Invisible Mode (`حالت نامرئی`) — ~20% of High-Retention VIP**
   - Hides the user's profile from everyone in Tehran *except* people the user Likes/Guesses first. Essential for professionals, students, and privacy-conscious users who don't want classmates, coworkers, or relatives spotting them. Drives strong monthly renewal.
3. **Late-Night Scarcity Caps (15 Cards/Day & 3 Chat Slots) — ~15% of VIP Sales**
   - Hitting card #15 during peak evening hours (10 PM – 1 AM Tehran time) prompts upgrading to **45 cards/day**.
   - Landing a 4th match while holding 3 active Bot chats prompts upgrading to **7 active chat slots** (or graduating existing chats to real Telegram IDs).
4. **Wrong Quiz Guess / Popular Crush Competition — ~20% Revenue (Power-Ups)**
   - Popular profiles accumulate 50–100+ queued likes. Guessing someone's 3-choice quiz wrong (or tapping *"Stand Out"*) offers a **Priority Gold Intro (`معرفی طلایی`)**: grants a 2nd chance + pins a custom voice/text intro to **#1 at the top of their queue with a glowing gold border**.

---

## 3. Package Lineup, Decoy Pricing & Unit Economics

*(1 Telegram Star costs users ~\$0.015–\$0.020 via Persian Stars bots or App Stores; Telegram pays developers **\$0.013 USD net per Star** after a 21-day hold)*

| Tier / Product | Funnel Role | Price (Stars) | User Cost (Approx.) | Developer Net (USD/TON) | Included Perks |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Reveal 1 Admirer** | **Decoy Anchor** *(makes 1-Week VIP look cheap)* | **75 ⭐** | ~\$1.15 | **\$0.97** | Unblurs only 1 admirer in *Likes You*. |
| **1-Week VIP Starter** | **Entry Package** *(price of 1 Tehran coffee)* | **150 ⭐** | ~\$2.30 | **\$1.95** | Unlimited *Likes You*, **Incognito Mode**, 45 cards/day, 7 chat slots, Unlimited Rewinds, Spicy/Deep decks, + 1 Gold Intro. |
| **1-Month VIP Gold** | **Core Recurring MRR** *(30-day auto-renew)* | **380 ⭐ / mo** | ~\$5.80 / mo | **\$4.94 / mo** | Full VIP + **4 Priority Gold Intros** + **2 Evening Boosts** per month (`subscription_period = 2592000`). |
| **3-Month VIP Platinum** | **Max Upfront Cash** | **890 ⭐** | ~\$13.50 | **\$11.57** | 3 months full VIP (saves ~22%) + **15 Gold Intros** + **8 Evening Boosts**. |
| **Priority Gold Intro** | **Impulse Whale Add-On** | **50 ⭐** (1x) / **180 ⭐** (5x) | ~\$0.75 / ~\$2.75 | **\$0.65 / \$2.34** | #1 top-of-queue placement + custom voice/text intro + wrong-quiz 2nd chance. |
| **60-Min Spotlight Boost** | **Peak-Hour Add-On** *(9–11 PM)* | **90 ⭐** (1x) / **220 ⭐** (3x) | ~\$1.35 / ~\$3.35 | **\$1.17 / \$2.86** | Top discovery stack placement across Tehran for 60 minutes. |

---

## 4. Built-In Zero-CAC Growth & Supply Multipliers

1. **48-Hour Free VIP for Live Video Circle Verification (`Verified ✅`):**
   - Rewards real users (especially women) for recording a live `video_note`, rapidly building a high-trust verified pool that multiplies male conversion.
2. **48-Hour Free VIP for Inviting 2 Completed Signups:**
   - Lets non-payers experience *Who Liked You* + *Incognito Mode* for 48 hours; once the trial expires and a new blurred admirer notification arrives, loss aversion drives high paid conversion.
3. **25% Telegram Native Mini App Affiliate Program (`commission_permille = 250`):**
   - Configured natively via Telegram so Tehran channel admins and influencers automatically earn **25% of all Stars** spent by users joining through their referral link — paid directly by Telegram with zero upfront ad risk or manual contact.
