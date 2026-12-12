import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import * as schema from './schema.js';
import { config } from '../config.js';

export type AppDb = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

interface DatabaseHandle {
  db: AppDb;
  execRaw: (sqlText: string) => Promise<void>;
  close: () => Promise<void>;
  driver: 'postgres' | 'pglite';
}

const SCHEMA_SQL = `
DO $$ BEGIN CREATE TYPE user_status AS ENUM ('onboarding', 'active', 'paused', 'auto_hidden', 'banned'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE vip_plan AS ENUM ('none', 'trial_video', 'trial_referral', 'weekly', 'monthly_sub', 'quarterly'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE gender AS ENUM ('male', 'female'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE seeking_gender AS ENUM ('male', 'female', 'both'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE photo_visibility AS ENUM ('clear', 'blurred_until_match'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE quiz_mode AS ENUM ('preset_template', 'custom_two_truths'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE interaction_action AS ENUM ('pass', 'quiz_guess', 'gold_intro'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE match_status AS ENUM ('active_relay', 'graduated_to_dm', 'unmatched', 'blocked'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE reveal_deck AS ENUM ('playful', 'flirty_spicy', 'deep'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE game_state AS ENUM ('waiting_both', 'waiting_a', 'waiting_b', 'revealed'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE relay_content_type AS ENUM ('text', 'voice', 'video_circle', 'system_card'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE report_reason AS ENUM ('fake_profile', 'inappropriate_media', 'spam_or_scam', 'harassment'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE report_resolution AS ENUM ('pending', 'kept', 'banned'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE star_tx_status AS ENUM ('succeeded', 'refunded'); EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS partner_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_slug TEXT NOT NULL UNIQUE,
  channel_title_fa TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id BIGINT NOT NULL UNIQUE,
  telegram_username TEXT,
  first_name TEXT NOT NULL,
  referred_by_channel_id UUID REFERENCES partner_channels(id),
  referred_by_user_id UUID,
  referral_reward_claimed_count INT NOT NULL DEFAULT 0,
  active_relay_match_id UUID,
  vip_until TIMESTAMPTZ,
  vip_plan vip_plan NOT NULL DEFAULT 'none',
  incognito_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  gold_intro_credits INT NOT NULL DEFAULT 0,
  spotlight_boost_credits INT NOT NULL DEFAULT 0,
  boost_until TIMESTAMPTZ,
  report_count INT NOT NULL DEFAULT 0,
  status user_status NOT NULL DEFAULT 'onboarding',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_boost_until ON users(boost_until);

CREATE TABLE IF NOT EXISTS profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  birth_year SMALLINT NOT NULL,
  confirmed_adult_at TIMESTAMPTZ NOT NULL,
  gender gender NOT NULL,
  seeking_gender seeking_gender NOT NULL,
  city TEXT NOT NULL DEFAULT 'تهران',
  bio_short TEXT NOT NULL DEFAULT '',
  interest_tags TEXT[] NOT NULL DEFAULT '{}',
  prompt_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  photo_visibility photo_visibility NOT NULL DEFAULT 'clear',
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  video_circle_tg_file_id TEXT,
  video_circle_cdn_key TEXT,
  voice_intro_tg_file_id TEXT,
  voice_intro_cdn_key TEXT,
  is_video_verified BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_profiles_city_gender ON profiles(city, gender);

CREATE TABLE IF NOT EXISTS profile_quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  mode quiz_mode NOT NULL,
  template_id TEXT,
  question_text TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_index SMALLINT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action interaction_action NOT NULL,
  guessed_index SMALLINT,
  is_correct_guess BOOLEAN,
  is_priority_gold BOOLEAN NOT NULL DEFAULT FALSE,
  intro_text TEXT,
  intro_voice_key TEXT,
  unlocked_via_single_reveal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_interactions_pair ON interactions(from_user_id, to_user_id);
CREATE INDEX IF NOT EXISTS idx_interactions_to_user ON interactions(to_user_id, is_priority_gold);

CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mutual_message_count INT NOT NULL DEFAULT 0,
  user_a_message_count INT NOT NULL DEFAULT 0,
  user_b_message_count INT NOT NULL DEFAULT 0,
  user_a_revealed_handle BOOLEAN NOT NULL DEFAULT FALSE,
  user_b_revealed_handle BOOLEAN NOT NULL DEFAULT FALSE,
  photos_unblurred BOOLEAN NOT NULL DEFAULT TRUE,
  status match_status NOT NULL DEFAULT 'active_relay',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_matches_canonical_pair ON matches(user_a_id, user_b_id);
CREATE INDEX IF NOT EXISTS idx_matches_user_a ON matches(user_a_id, status);
CREATE INDEX IF NOT EXISTS idx_matches_user_b ON matches(user_b_id, status);

CREATE TABLE IF NOT EXISTS chat_game_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  deck_category reveal_deck NOT NULL,
  prompt_id TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  user_a_answer TEXT,
  user_b_answer TEXT,
  state game_state NOT NULL DEFAULT 'waiting_both',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_games_match ON chat_game_sessions(match_id);

CREATE TABLE IF NOT EXISTS relay_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_bot_message_id BIGINT,
  content_type relay_content_type NOT NULL DEFAULT 'text',
  text_or_tg_file_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_relay_match ON relay_messages(match_id, created_at);
CREATE INDEX IF NOT EXISTS idx_relay_reply_lookup ON relay_messages(recipient_id, recipient_bot_message_id);

CREATE TABLE IF NOT EXISTS user_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_blocks_pair ON user_blocks(blocker_id, blocked_id);

CREATE TABLE IF NOT EXISTS moderation_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason report_reason NOT NULL,
  details TEXT,
  admin_review_msg_id BIGINT,
  resolution report_resolution NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_report_pair ON moderation_reports(reporter_id, reported_user_id);

CREATE TABLE IF NOT EXISTS star_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  stars_amount INT NOT NULL,
  telegram_payment_charge_id TEXT NOT NULL UNIQUE,
  is_recurring_subscription BOOLEAN NOT NULL DEFAULT FALSE,
  target_interaction_id UUID,
  status star_tx_status NOT NULL DEFAULT 'succeeded',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_star_tx_user ON star_transactions(user_id);

CREATE TABLE IF NOT EXISTS daily_quota_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tehran_date TEXT NOT NULL,
  cards_swiped INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_daily_quota_user_date ON daily_quota_usage(user_id, tehran_date);
`;

export async function createDatabase(databaseUrl = config.databaseUrl): Promise<DatabaseHandle> {
  if (databaseUrl.startsWith('postgres://') || databaseUrl.startsWith('postgresql://')) {
    const pool = new pg.Pool({ connectionString: databaseUrl });
    const db = drizzlePg(pool, { schema });
    await pool.query(SCHEMA_SQL);
    return {
      db,
      driver: 'postgres',
      execRaw: async (sqlText: string) => {
        await pool.query(sqlText);
      },
      close: async () => {
        await pool.end();
      },
    };
  }

  let dataDir: string | undefined;
  if (databaseUrl.startsWith('pglite://') && databaseUrl !== 'pglite://memory') {
    const rel = databaseUrl.replace('pglite://', '');
    dataDir = path.isAbsolute(rel) ? rel : path.resolve(config.repoRoot, rel);
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const client = dataDir ? new PGlite(dataDir) : new PGlite();
  await client.waitReady;
  await client.exec(SCHEMA_SQL);
  const db = drizzlePglite(client, { schema });

  return {
    db,
    driver: 'pglite',
    execRaw: async (sqlText: string) => {
      await client.exec(sqlText);
    },
    close: async () => {
      await client.close();
    },
  };
}
