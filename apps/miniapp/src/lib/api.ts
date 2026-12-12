import type {
  OnboardingInput,
  RevealDeckCategory,
  StarSkuId,
} from '@tda/shared';
import { getTelegramWebApp } from './tma';

const DEV_TG_STORAGE_KEY = 'tda_dev_telegram_id';
const DEV_NAME_STORAGE_KEY = 'tda_dev_first_name';

export function getActiveDevTelegramId(): number {
  const stored = localStorage.getItem(DEV_TG_STORAGE_KEY);
  if (stored && /^\d+$/.test(stored)) return Number(stored);
  return 900001; // Default seeded persona: امیرحسین
}

export function setActiveDevPersona(telegramId: number, firstName?: string): void {
  localStorage.setItem(DEV_TG_STORAGE_KEY, String(telegramId));
  if (firstName) {
    localStorage.setItem(DEV_NAME_STORAGE_KEY, firstName);
  } else {
    localStorage.removeItem(DEV_NAME_STORAGE_KEY);
  }
}

export function isRunningInsideTelegram(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(tg?.initData && tg.initData.length > 10);
}

export class ApiError extends Error {
  status: number;
  code: string;
  messageFa?: string;

  constructor(status: number, code: string, messageFa?: string) {
    super(messageFa || code);
    this.status = status;
    this.code = code;
    this.messageFa = messageFa;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has('Content-Type') && init?.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const tg = getTelegramWebApp();
  if (tg?.initData && tg.initData.length > 10) {
    headers.set('x-telegram-init-data', tg.initData);
  } else {
    headers.set('x-dev-telegram-id', String(getActiveDevTelegramId()));
    const devName = localStorage.getItem(DEV_NAME_STORAGE_KEY);
    if (devName) {
      headers.set('x-dev-first-name', encodeURIComponent(devName));
    }
  }

  const res = await fetch(path, { ...init, headers });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok) {
    throw new ApiError(
      res.status,
      String(json.error ?? 'REQUEST_FAILED'),
      typeof json.messageFa === 'string' ? json.messageFa : undefined,
    );
  }
  return json as T;
}

export interface MeResponse {
  user: {
    id: string;
    telegramId: number;
    telegramUsername: string | null;
    firstName: string;
    status: 'onboarding' | 'active' | 'paused' | 'auto_hidden' | 'banned';
    isVip: boolean;
    vipUntil: string | null;
    vipPlan: string;
    incognitoEnabled: boolean;
    goldIntroCredits: number;
    spotlightBoostCredits: number;
    isBoostActive: boolean;
    boostUntil: string | null;
    activeRelayMatchId: string | null;
    partnerChannel: { id: string; slug: string; titleFa: string } | null;
  };
  profile: {
    userId: string;
    displayName: string;
    birthYear: number;
    age: number;
    gender: 'male' | 'female';
    seekingGender: 'male' | 'female' | 'both';
    city: string;
    bioShort: string;
    interestTags: string[];
    promptAnswers: Array<{ promptId: string; answerText: string }>;
    photoVisibility: 'clear' | 'blurred_until_match';
    photos: Array<{ id: string; sharpUrl: string; blurredUrl: string }>;
    isVideoVerified: boolean;
    videoCircleUrl: string | null;
  } | null;
  quiz: {
    mode: 'preset_template' | 'custom_two_truths';
    questionText: string;
    options: [string, string, string];
    correctIndex: number;
  } | null;
  quotas: {
    cardsSwipedToday: number;
    dailyCardLimit: number;
    activeChatsCount: number;
    activeChatSlotLimit: number;
  };
  pendingLikesCount: number;
  referral: {
    completedCount: number;
    targetPerReward: number;
    inviteLink: string;
    miniappInviteLink: string;
  };
  botDeepLinks: {
    verifyVideoCircle: string;
    openBotChat: string;
  };
}

export interface DiscoveryCard {
  userId: string;
  displayName: string;
  age: number;
  city: string;
  bioShort: string;
  interestTags: string[];
  sharedInterests: string[];
  promptAnswers: Array<{ promptId: string; answerText: string }>;
  photoVisibility: 'clear' | 'blurred_until_match';
  photos: Array<{ id: string; url: string; isBlurred: boolean }>;
  isVideoVerified: boolean;
  videoCircleUrl: string | null;
  isBoosted: boolean;
  channelBadgeFa: string | null;
  sharedChannelTitleFa: string | null;
  quiz: {
    mode: 'preset_template' | 'custom_two_truths';
    questionText: string;
    options: [string, string, string];
  };
}

export interface LikeItem {
  interactionId: string;
  fromUserId: string | null;
  isUnlocked: boolean;
  isPriorityGold: boolean;
  isCorrectGuess: boolean | null;
  displayName: string;
  age: number;
  city: string;
  isVideoVerified: boolean;
  sharedInterests: string[];
  sharedChannelTitleFa: string | null;
  introText: string | null;
  photos: Array<{ id: string; url: string; isBlurred: boolean }>;
  createdAt: string;
}

export interface MatchGame {
  id: string;
  deckCategory: RevealDeckCategory;
  promptText: string;
  state: 'waiting_both' | 'waiting_a' | 'waiting_b' | 'revealed';
  myAnswer: string | null;
  partnerAnswered: boolean;
  partnerAnswer: string | null;
  completedAt: string | null;
}

export interface MatchItem {
  matchId: string;
  status: 'active_relay' | 'graduated_to_dm';
  isActiveBotChat: boolean;
  mutualMessageCount: number;
  messagesNeededForReveal: number;
  canRevealHandle: boolean;
  myRevealedHandle: boolean;
  partnerRevealedHandle: boolean;
  bothRevealedHandle: boolean;
  partnerTelegramUsername: string | null;
  partner: {
    userId: string;
    displayName: string;
    age: number;
    city: string;
    isVideoVerified: boolean;
    photos: Array<{ id: string; url: string; isBlurred: boolean }>;
  };
  games: MatchGame[];
  messages: Array<{
    id: string;
    isMine: boolean;
    contentType: string;
    text: string;
    createdAt: string;
  }>;
}

export interface DevPersona {
  id: string;
  telegramId: number;
  telegramUsername: string | null;
  firstName: string;
  displayName: string | null;
  gender: 'male' | 'female' | null;
  city: string | null;
  isVip: boolean;
  status: string;
}

export const api = {
  getMe: () => request<MeResponse>('/api/me'),
  getDevPersonas: () => request<{ personas: DevPersona[] }>('/api/dev/personas'),
  uploadPhoto: (dataUrl: string) =>
    request<{
      photo: {
        id: string;
        sharpKey: string;
        blurredKey: string;
        sharpUrl: string;
        blurredUrl: string;
      };
    }>('/api/me/photo', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),
  submitOnboarding: (
    payload: OnboardingInput & {
      photos?: Array<{ id: string; sharpKey: string; blurredKey: string }>;
    },
  ) =>
    request<{ ok: boolean }>('/api/me/onboarding', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSettings: (payload: {
    incognitoEnabled?: boolean;
    photoVisibility?: 'clear' | 'blurred_until_match';
    bioShort?: string;
  }) =>
    request<{ ok: boolean }>('/api/me/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getDiscovery: () =>
    request<{
      cards: DiscoveryCard[];
      cardsSwipedToday: number;
      dailyCardLimit: number;
      remainingToday: number;
      limitReached: boolean;
    }>('/api/discovery'),
  interact: (payload: {
    targetUserId: string;
    action: 'pass' | 'quiz_guess' | 'gold_intro';
    guessedIndex?: number;
    introText?: string;
  }) =>
    request<{
      ok: boolean;
      action: string;
      isCorrectGuess?: boolean | null;
      correctOptionText?: string;
      matched: boolean;
      matchId?: string;
    }>('/api/discovery/interact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  rewind: () => request<{ ok: boolean }>('/api/discovery/rewind', { method: 'POST' }),
  getLikes: () => request<{ isVip: boolean; items: LikeItem[] }>('/api/likes'),
  respondLike: (interactionId: string, accept: boolean) =>
    request<{ ok: boolean; matched: boolean; matchId?: string }>(
      `/api/likes/${interactionId}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({ accept }),
      },
    ),
  getMatches: () =>
    request<{ activeSlotLimit: number; activeCount: number; matches: MatchItem[] }>('/api/matches'),
  activateMatchChat: (matchId: string) =>
    request<{ ok: boolean }>(`/api/matches/${matchId}/activate`, { method: 'POST' }),
  sendRelayMessage: (matchId: string, text: string) =>
    request<{ ok: boolean; mutualMessageCount: number; idRevealJustUnlocked: boolean }>(
      `/api/matches/${matchId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      },
    ),
  revealHandle: (matchId: string) =>
    request<{ ok: boolean; bothRevealed: boolean; partnerTelegramUsername: string | null }>(
      `/api/matches/${matchId}/reveal-handle`,
      { method: 'POST' },
    ),
  startRevealGame: (matchId: string, deckCategory: RevealDeckCategory) =>
    request<{ ok: boolean; game: MatchGame }>('/api/games/reveal/start', {
      method: 'POST',
      body: JSON.stringify({ matchId, deckCategory }),
    }),
  answerRevealGame: (sessionId: string, answerText: string) =>
    request<{ ok: boolean; game: MatchGame }>('/api/games/reveal/answer', {
      method: 'POST',
      body: JSON.stringify({ sessionId, answerText }),
    }),
  createInvoice: (sku: StarSkuId, targetInteractionId?: string) =>
    request<{ ok: boolean; mode: 'telegram_stars' | 'dev_simulation'; invoiceUrl: string | null }>(
      '/api/billing/invoice',
      {
        method: 'POST',
        body: JSON.stringify({ sku, targetInteractionId }),
      },
    ),
  devPurchase: (sku: StarSkuId, targetInteractionId?: string) =>
    request<{ ok: boolean; vipUntil: string | null }>('/api/billing/dev-purchase', {
      method: 'POST',
      body: JSON.stringify({ sku, targetInteractionId }),
    }),
  activateBoost: () =>
    request<{ ok: boolean; boostUntil: string }>('/api/billing/activate-boost', { method: 'POST' }),
  reportUser: (targetUserId: string, reason: 'fake_profile' | 'inappropriate_media' | 'spam_or_scam' | 'harassment', details?: string) =>
    request<{ ok: boolean; autoHidden?: boolean }>('/api/moderation/report', {
      method: 'POST',
      body: JSON.stringify({ targetUserId, reason, details }),
    }),
  blockUser: (targetUserId: string) =>
    request<{ ok: boolean }>('/api/moderation/block', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
};
