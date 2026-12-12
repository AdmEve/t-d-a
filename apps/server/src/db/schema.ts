import {
  pgTable,
  pgEnum,
  uuid,
  bigint,
  text,
  integer,
  smallint,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

export const userStatusEnum = pgEnum('user_status', [
  'onboarding',
  'active',
  'paused',
  'auto_hidden',
  'banned',
]);

export const vipPlanEnum = pgEnum('vip_plan', [
  'none',
  'trial_video',
  'trial_referral',
  'weekly',
  'monthly_sub',
  'quarterly',
]);

export const genderEnum = pgEnum('gender', ['male', 'female']);
export const seekingGenderEnum = pgEnum('seeking_gender', ['male', 'female', 'both']);
export const photoVisibilityEnum = pgEnum('photo_visibility', ['clear', 'blurred_until_match']);
export const quizModeEnum = pgEnum('quiz_mode', ['preset_template', 'custom_two_truths']);
export const interactionActionEnum = pgEnum('interaction_action', [
  'pass',
  'quiz_guess',
  'gold_intro',
]);
export const matchStatusEnum = pgEnum('match_status', [
  'active_relay',
  'graduated_to_dm',
  'unmatched',
  'blocked',
]);
export const revealDeckEnum = pgEnum('reveal_deck', ['playful', 'flirty_spicy', 'deep']);
export const gameStateEnum = pgEnum('game_state', [
  'waiting_both',
  'waiting_a',
  'waiting_b',
  'revealed',
]);
export const relayContentTypeEnum = pgEnum('relay_content_type', [
  'text',
  'voice',
  'video_circle',
  'system_card',
]);
export const reportReasonEnum = pgEnum('report_reason', [
  'fake_profile',
  'inappropriate_media',
  'spam_or_scam',
  'harassment',
]);
export const reportResolutionEnum = pgEnum('report_resolution', ['pending', 'kept', 'banned']);
export const starTxStatusEnum = pgEnum('star_tx_status', ['succeeded', 'refunded']);

export interface StoredPhoto {
  id: string;
  tgFileId?: string | null;
  sharpKey: string;
  blurredKey: string;
}

export interface StoredPromptAnswer {
  promptId: string;
  answerText: string;
}

export const partnerChannels = pgTable('partner_channels', {
  id: uuid('id').defaultRandom().primaryKey(),
  channelSlug: text('channel_slug').notNull().unique(),
  channelTitleFa: text('channel_title_fa').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    telegramId: bigint('telegram_id', { mode: 'number' }).notNull().unique(),
    telegramUsername: text('telegram_username'),
    firstName: text('first_name').notNull(),
    referredByChannelId: uuid('referred_by_channel_id').references(() => partnerChannels.id),
    referredByUserId: uuid('referred_by_user_id'),
    referralRewardClaimedCount: integer('referral_reward_claimed_count').default(0).notNull(),
    activeRelayMatchId: uuid('active_relay_match_id'),
    vipUntil: timestamp('vip_until', { withTimezone: true }),
    vipPlan: vipPlanEnum('vip_plan').default('none').notNull(),
    incognitoEnabled: boolean('incognito_enabled').default(false).notNull(),
    goldIntroCredits: integer('gold_intro_credits').default(0).notNull(),
    spotlightBoostCredits: integer('spotlight_boost_credits').default(0).notNull(),
    boostUntil: timestamp('boost_until', { withTimezone: true }),
    reportCount: integer('report_count').default(0).notNull(),
    status: userStatusEnum('status').default('onboarding').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_status').on(table.status),
    index('idx_users_boost_until').on(table.boostUntil),
  ],
);

export const profiles = pgTable(
  'profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    birthYear: smallint('birth_year').notNull(),
    confirmedAdultAt: timestamp('confirmed_adult_at', { withTimezone: true }).notNull(),
    gender: genderEnum('gender').notNull(),
    seekingGender: seekingGenderEnum('seeking_gender').notNull(),
    city: text('city').default('تهران').notNull(),
    bioShort: text('bio_short').default('').notNull(),
    interestTags: text('interest_tags').array().default([]).notNull(),
    promptAnswers: jsonb('prompt_answers').$type<StoredPromptAnswer[]>().default([]).notNull(),
    photoVisibility: photoVisibilityEnum('photo_visibility').default('clear').notNull(),
    photos: jsonb('photos').$type<StoredPhoto[]>().default([]).notNull(),
    videoCircleTgFileId: text('video_circle_tg_file_id'),
    videoCircleCdnKey: text('video_circle_cdn_key'),
    voiceIntroTgFileId: text('voice_intro_tg_file_id'),
    voiceIntroCdnKey: text('voice_intro_cdn_key'),
    isVideoVerified: boolean('is_video_verified').default(false).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_profiles_city_gender').on(table.city, table.gender)],
);

export const profileQuizzes = pgTable('profile_quizzes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  mode: quizModeEnum('mode').notNull(),
  templateId: text('template_id'),
  questionText: text('question_text').notNull(),
  options: jsonb('options').$type<[string, string, string]>().notNull(),
  correctIndex: smallint('correct_index').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const interactions = pgTable(
  'interactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    fromUserId: uuid('from_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    toUserId: uuid('to_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: interactionActionEnum('action').notNull(),
    guessedIndex: smallint('guessed_index'),
    isCorrectGuess: boolean('is_correct_guess'),
    isPriorityGold: boolean('is_priority_gold').default(false).notNull(),
    introText: text('intro_text'),
    introVoiceKey: text('intro_voice_key'),
    unlockedViaSingleReveal: boolean('unlocked_via_single_reveal').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_interactions_pair').on(table.fromUserId, table.toUserId),
    index('idx_interactions_to_user').on(table.toUserId, table.isPriorityGold),
  ],
);

export const matches = pgTable(
  'matches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userAId: uuid('user_a_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userBId: uuid('user_b_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mutualMessageCount: integer('mutual_message_count').default(0).notNull(),
    userAMessageCount: integer('user_a_message_count').default(0).notNull(),
    userBMessageCount: integer('user_b_message_count').default(0).notNull(),
    userARevealedHandle: boolean('user_a_revealed_handle').default(false).notNull(),
    userBRevealedHandle: boolean('user_b_revealed_handle').default(false).notNull(),
    photosUnblurred: boolean('photos_unblurred').default(true).notNull(),
    status: matchStatusEnum('status').default('active_relay').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_matches_canonical_pair').on(table.userAId, table.userBId),
    index('idx_matches_user_a').on(table.userAId, table.status),
    index('idx_matches_user_b').on(table.userBId, table.status),
  ],
);

export const chatGameSessions = pgTable(
  'chat_game_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    deckCategory: revealDeckEnum('deck_category').notNull(),
    promptId: text('prompt_id').notNull(),
    promptText: text('prompt_text').notNull(),
    userAAnswer: text('user_a_answer'),
    userBAnswer: text('user_b_answer'),
    state: gameStateEnum('state').default('waiting_both').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [index('idx_games_match').on(table.matchId)],
);

export const relayMessages = pgTable(
  'relay_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientId: uuid('recipient_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientBotMessageId: bigint('recipient_bot_message_id', { mode: 'number' }),
    contentType: relayContentTypeEnum('content_type').default('text').notNull(),
    textOrTgFileId: text('text_or_tg_file_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_relay_match').on(table.matchId, table.createdAt),
    index('idx_relay_reply_lookup').on(table.recipientId, table.recipientBotMessageId),
  ],
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_user_blocks_pair').on(table.blockerId, table.blockedId)],
);

export const moderationReports = pgTable(
  'moderation_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reportedUserId: uuid('reported_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: reportReasonEnum('reason').notNull(),
    details: text('details'),
    adminReviewMsgId: bigint('admin_review_msg_id', { mode: 'number' }),
    resolution: reportResolutionEnum('resolution').default('pending').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_report_pair').on(table.reporterId, table.reportedUserId)],
);

export const starTransactions = pgTable(
  'star_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sku: text('sku').notNull(),
    starsAmount: integer('stars_amount').notNull(),
    telegramPaymentChargeId: text('telegram_payment_charge_id').notNull().unique(),
    isRecurringSubscription: boolean('is_recurring_subscription').default(false).notNull(),
    targetInteractionId: uuid('target_interaction_id'),
    status: starTxStatusEnum('status').default('succeeded').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_star_tx_user').on(table.userId)],
);

export const dailyQuotaUsage = pgTable(
  'daily_quota_usage',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tehranDate: text('tehran_date').notNull(), // YYYY-MM-DD in Asia/Tehran
    cardsSwiped: integer('cards_swiped').default(0).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_daily_quota_user_date').on(table.userId, table.tehranDate)],
);
