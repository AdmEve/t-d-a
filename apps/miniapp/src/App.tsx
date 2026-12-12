import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Heart, MessageCircle, User, Users } from 'lucide-react';
import {
  api,
  getActiveDevTelegramId,
  isRunningInsideTelegram,
  setActiveDevPersona,
  type DevPersona,
  type MeResponse,
} from './lib/api';
import { hapticImpact, initTelegramApp, toFaNum } from './lib/tma';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { DiscoveryScreen } from './screens/DiscoveryScreen';
import { LikesInboxScreen } from './screens/LikesInboxScreen';
import { MatchesAndGameScreen } from './screens/MatchesAndGameScreen';
import { VipAndProfileScreen } from './screens/VipAndProfileScreen';
import { PaywallModal } from './components/PaywallModal';

type TabKey = 'discovery' | 'likes' | 'matches' | 'profile';

export const App: React.FC = () => {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('discovery');
  const [toast, setToast] = useState<string | null>(null);

  const [paywall, setPaywall] = useState<{
    open: boolean;
    titleFa?: string;
    subtitleFa?: string;
    targetInteractionId?: string;
    focusTab?: 'vip' | 'powerups';
  }>({ open: false });

  // Local dev persona switcher (hidden automatically inside real Telegram)
  const [devPersonas, setDevPersonas] = useState<DevPersona[]>([]);
  const [devBarOpen, setDevBarOpen] = useState(false);
  const inTelegram = isRunningInsideTelegram();

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  };

  const fetchMe = async () => {
    try {
      const data = await api.getMe();
      setMe(data);
    } catch (err) {
      console.error('Failed to load session:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    initTelegramApp();
    fetchMe();
    if (!inTelegram) {
      api
        .getDevPersonas()
        .then((res) => setDevPersonas(res.personas))
        .catch(() => {});
    }
  }, []);

  const switchDevPersona = async (telegramId: number, firstName?: string) => {
    setActiveDevPersona(telegramId, firstName);
    setDevBarOpen(false);
    setLoading(true);
    await fetchMe();
  };

  return (
    <div className="ambient-bg min-h-screen w-full flex justify-center">
      <div className="relative w-full max-w-[430px] min-h-screen flex flex-col">
        {/* Subtle Local Browser Dev Switcher (Only visible outside Telegram in dev mode) */}
        {!inTelegram && devPersonas.length > 0 && (
          <div className="px-4 pt-2.5">
            <button
              onClick={() => setDevBarOpen((o) => !o)}
              className="w-full flex items-center justify-between rounded-xl bg-white/[0.06] border border-white/10 px-3 py-1.5 text-[11px] text-white/75"
            >
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-champagne" />
                <span>
                  حالت تست محلی: <b className="text-white">{me?.profile?.displayName ?? me?.user.firstName ?? '...'}</b>
                </span>
              </span>
              <span className="text-champagne font-bold">تغییر کاربر ▾</span>
            </button>

            <AnimatePresence>
              {devBarOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden mt-1.5 rounded-2xl bg-[#191429] border border-white/15 p-2 space-y-1"
                >
                  {devPersonas.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => switchDevPersona(p.telegramId, p.firstName)}
                      className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                        getActiveDevTelegramId() === p.telegramId
                          ? 'bg-rosepulse/25 text-white font-bold'
                          : 'hover:bg-white/5 text-white/75'
                      }`}
                    >
                      <span>
                        {p.displayName ?? p.firstName} ({p.city ?? 'جدید'})
                      </span>
                      <span className="text-[10px] text-champagne">
                        {p.isVip ? 'VIP' : 'رایگان'}
                      </span>
                    </button>
                  ))}
                  <button
                    onClick={() =>
                      switchDevPersona(950000 + Math.floor(Math.random() * 9000), 'کاربر جدید')
                    }
                    className="w-full rounded-xl bg-champagne/15 px-3 py-2 text-xs font-bold text-champagne"
                  >
                    + تست ثبت‌نام ۶۰ ثانیه‌ای کاربر جدید
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Toast Banner */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="fixed top-4 left-1/2 z-50 w-[90%] max-w-[390px] -translate-x-1/2 rounded-2xl bg-[#211A36]/95 border border-champagne/40 px-4 py-3 text-xs font-bold text-white shadow-glass backdrop-blur-xl text-center leading-5"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content */}
        {loading || !me ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <div className="rose-gradient h-12 w-12 rounded-2xl flex items-center justify-center animate-pulse shadow-rose">
              <Flame className="h-6 w-6 text-white" />
            </div>
            <p className="text-xs text-white/60">در حال اتصال به محفل تهران...</p>
          </div>
        ) : me.user.status === 'onboarding' || !me.profile ? (
          <OnboardingScreen
            defaultFirstName={me.user.firstName}
            onCompleted={async () => {
              await fetchMe();
              showToast('خوش اومدی به محفل تهران ✨');
            }}
          />
        ) : (
          <>
            <main className="flex-1">
              {activeTab === 'discovery' && (
                <DiscoveryScreen
                  me={me}
                  onRefreshMe={fetchMe}
                  onOpenPaywall={(opts) => setPaywall({ open: true, ...opts })}
                  onToast={showToast}
                  onJumpToMatches={() => setActiveTab('matches')}
                />
              )}
              {activeTab === 'likes' && (
                <LikesInboxScreen
                  me={me}
                  onRefreshMe={fetchMe}
                  onOpenPaywall={(opts) => setPaywall({ open: true, ...opts })}
                  onToast={showToast}
                  onJumpToMatches={() => setActiveTab('matches')}
                />
              )}
              {activeTab === 'matches' && (
                <MatchesAndGameScreen
                  me={me}
                  onRefreshMe={fetchMe}
                  onOpenPaywall={(opts) => setPaywall({ open: true, ...opts })}
                  onToast={showToast}
                />
              )}
              {activeTab === 'profile' && (
                <VipAndProfileScreen
                  me={me}
                  onRefreshMe={fetchMe}
                  onOpenPaywall={(opts) => setPaywall({ open: true, ...opts })}
                  onToast={showToast}
                />
              )}
            </main>

            {/* Floating Translucent Bottom Navigation Dock */}
            <nav className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-24px)] max-w-[406px] -translate-x-1/2 rounded-[26px] bg-[#151024]/90 border border-white/12 backdrop-blur-2xl px-2 py-2 shadow-glass">
              <div className="grid grid-cols-4 gap-1">
                {[
                  { key: 'discovery' as const, label: 'کشف', icon: Flame, badge: 0 },
                  {
                    key: 'likes' as const,
                    label: 'لایک‌ها',
                    icon: Heart,
                    badge: me.pendingLikesCount,
                  },
                  {
                    key: 'matches' as const,
                    label: 'مچ و بازی',
                    icon: MessageCircle,
                    badge: me.quotas.activeChatsCount,
                  },
                  { key: 'profile' as const, label: 'VIP و من', icon: User, badge: 0 },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      onClick={() => {
                        hapticImpact('light');
                        setActiveTab(tab.key);
                      }}
                      className={`relative flex flex-col items-center justify-center rounded-2xl py-2 transition ${
                        active ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white/80'
                      }`}
                    >
                      <div className="relative">
                        <Icon
                          className={`h-5 w-5 ${
                            active
                              ? tab.key === 'profile'
                                ? 'text-champagne'
                                : 'text-rosepulse'
                              : ''
                          }`}
                        />
                        {tab.badge > 0 && (
                          <span className="absolute -top-1.5 -left-2.5 min-w-[16px] h-4 rounded-full bg-rosepulse px-1 text-[9px] font-black text-white flex items-center justify-center">
                            {toFaNum(tab.badge)}
                          </span>
                        )}
                      </div>
                      <span className={`mt-1 text-[10px] ${active ? 'font-extrabold' : 'font-medium'}`}>
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>

            <PaywallModal
              open={paywall.open}
              onClose={() => setPaywall({ open: false })}
              contextTitleFa={paywall.titleFa}
              contextSubtitleFa={paywall.subtitleFa}
              targetInteractionId={paywall.targetInteractionId}
              focusTab={paywall.focusTab}
              onSuccess={async (msg) => {
                showToast(msg);
                await fetchMe();
              }}
            />
          </>
        )}
      </div>
    </div>
  );
};
