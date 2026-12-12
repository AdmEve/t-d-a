import type { AppDb } from './db/client.js';
import type { CacheStore } from './cache/store.js';
import type { MediaStorage } from './media/storage.js';
import type { StarSkuId } from '@tda/shared';

export interface BotHooks {
  notifyIncomingLike: (params: {
    targetTelegramId: number;
    senderCity: string;
    sharedChannelTitle?: string | null;
    isGoldIntro: boolean;
    guessedCorrectly: boolean;
  }) => Promise<void>;
  notifyNewMatch: (params: {
    userATelegramId: number;
    userBTelegramId: number;
    userAName: string;
    userBName: string;
    matchId: string;
  }) => Promise<void>;
  notifyRevealUnlocked: (params: {
    userATelegramId: number;
    userBTelegramId: number;
    promptText: string;
    userAName: string;
    userAAnswer: string;
    userBName: string;
    userBAnswer: string;
  }) => Promise<void>;
  notifyAdminModeration: (params: {
    event: 'new_profile' | 'report';
    targetUserId: string;
    displayName: string;
    city: string;
    reportCount: number;
    reason?: string;
    details?: string;
  }) => Promise<number | null>;
  createStarsInvoiceLink: (params: {
    userId: string;
    sku: StarSkuId;
    targetInteractionId?: string;
  }) => Promise<string | null>;
  forwardRelayMessageToBot: (params: {
    recipientTelegramId: number;
    senderDisplayName: string;
    text: string;
    matchId: string;
    mutualMessageCount: number;
    idRevealJustUnlocked: boolean;
  }) => Promise<number | null>;
}

export interface ServerContext {
  db: AppDb;
  cache: CacheStore;
  storage: MediaStorage;
  botHooks: BotHooks;
}

export const noopBotHooks: BotHooks = {
  async notifyIncomingLike() {},
  async notifyNewMatch() {},
  async notifyRevealUnlocked() {},
  async notifyAdminModeration() {
    return null;
  },
  async createStarsInvoiceLink() {
    return null;
  },
  async forwardRelayMessageToBot() {
    return null;
  },
};
