import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  ExternalLink,
  Lock,
  MessageCircle,
  Send,
  Shield,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { REVEAL_DECK_META, type RevealDeckCategory } from '@tda/shared';
import { ApiError, api, type MatchItem, type MeResponse } from '../lib/api';
import { SimultaneousRevealCard } from '../components/SimultaneousRevealCard';
import { hapticImpact, hapticNotify, openTelegramDeepLink, toFaNum } from '../lib/tma';

interface MatchesAndGameScreenProps {
  me: MeResponse;
  onRefreshMe: () => Promise<void>;
  onOpenPaywall: (opts: { titleFa: string; subtitleFa: string }) => void;
  onToast: (msg: string) => void;
}

export const MatchesAndGameScreen: React.FC<MatchesAndGameScreenProps> = ({
  me,
  onRefreshMe,
  onOpenPaywall,
  onToast,
}) => {
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [activeSlotLimit, setActiveSlotLimit] = useState(me.quotas.activeChatSlotLimit);
  const [activeCount, setActiveCount] = useState(me.quotas.activeChatsCount);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [msgText, setMsgText] = useState('');
  const [guardErrorFa, setGuardErrorFa] = useState<string | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);

  const loadMatches = async () => {
    setLoading(true);
    try {
      const res = await api.getMatches();
      setMatches(res.matches);
      setActiveSlotLimit(res.activeSlotLimit);
      setActiveCount(res.activeCount);
      if (!selectedMatchId && res.matches[0]) {
        setSelectedMatchId(res.matches[0].matchId);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, [me.user.id, me.user.isVip]);

  const selected = matches.find((m) => m.matchId === selectedMatchId) ?? matches[0] ?? null;

  const handleStartNewCard = async (deck: RevealDeckCategory) => {
    if (!selected) return;
    if (REVEAL_DECK_META[deck].vipOnly && !me.user.isVip) {
      onOpenPaywall({
        titleFa: `کارت‌های ${REVEAL_DECK_META[deck].titleFa}`,
        subtitleFa: 'با اشتراک VIP تمام بسته‌های «جذاب و صمیمی» و «عمیق» برای گفتگوهای داغ‌تر باز می‌شن.',
      });
      return;
    }
    hapticImpact('medium');
    try {
      await api.startRevealGame(selected.matchId, deck);
      await loadMatches();
      onToast(`کارت جدید از بسته «${REVEAL_DECK_META[deck].titleFa}» کشیده شد 🃏`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در شروع کارت');
    }
  };

  const handleSubmitRevealAnswer = async (sessionId: string, answerText: string) => {
    const res = await api.answerRevealGame(sessionId, answerText);
    await loadMatches();
    if (res.game.state === 'revealed') {
      onToast('🎉 پاسخ هر دو همزمان باز شد!');
    } else {
      onToast('پاسخت قفل شد — به محض جواب طرف مقابل هر دو باز می‌شن 🔒');
    }
  };

  const handleActivateInBot = async (matchId: string) => {
    hapticImpact('light');
    await api.activateMatchChat(matchId);
    await loadMatches();
    openTelegramDeepLink(me.botDeepLinks.openBotChat);
  };

  const handleSendRelayMsg = async () => {
    if (!selected || !msgText.trim() || sendingMsg) return;
    setGuardErrorFa(null);
    setSendingMsg(true);
    try {
      const res = await api.sendRelayMessage(selected.matchId, msgText.trim());
      setMsgText('');
      hapticImpact('light');
      if (res.idRevealJustUnlocked) {
        hapticNotify('success');
        onToast('🔓 به ۱۰ پیام دوطرفه رسیدید! دکمه اشتراک‌گذاری آیدی باز شد.');
      }
      await loadMatches();
    } catch (err) {
      hapticNotify('error');
      if (err instanceof ApiError) {
        setGuardErrorFa(err.messageFa || err.message);
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleRevealHandle = async () => {
    if (!selected) return;
    try {
      const res = await api.revealHandle(selected.matchId);
      hapticNotify('success');
      if (res.bothRevealed && res.partnerTelegramUsername) {
        onToast(`🎉 آیدی تلگرام ${selected.partner.displayName}: @${res.partnerTelegramUsername}`);
      } else {
        onToast('موافقت تو ثبت شد! منتظر تایید طرف مقابل هستی 🔓');
      }
      await loadMatches();
      await onRefreshMe();
    } catch (err) {
      hapticNotify('error');
      onToast(err instanceof Error ? err.message : 'خطا در اشتراک آیدی');
    }
  };

  return (
    <div className="px-4 pt-3 pb-36 space-y-4">
      {/* Header + Active Chat Slot Meter */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-black text-white flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-rosepulse" />
            <span>مچ‌ها و بازی همزمان</span>
          </h1>
          <p className="text-[11px] text-white/55">
            ظرفیت چت ناشناس ربات: {toFaNum(activeCount)} از {toFaNum(activeSlotLimit)} گفتگو
          </p>
        </div>

        {!me.user.isVip && (
          <button
            onClick={() =>
              onOpenPaywall({
                titleFa: 'افزایش ظرفیت به ۷ چت همزمان',
                subtitleFa: 'کاربران عادی تا ۳ چت همزمان در ربات دارند؛ با VIP تا ۷ گفتگو باز نگه دار!',
              })
            }
            className="rounded-2xl bg-white/10 px-3 py-1.5 text-[11px] font-bold text-champagne"
          >
            ۷ ظرفیت با VIP
          </button>
        )}
      </div>

      {loading ? (
        <div className="glass-panel h-48 rounded-3xl animate-pulse" />
      ) : matches.length === 0 ? (
        <div className="glass-panel rounded-3xl p-8 text-center space-y-3">
          <Sparkles className="mx-auto h-10 w-10 text-champagne/70" />
          <div className="text-sm font-bold text-white">هنوز مچ فعالی نداری</div>
          <p className="text-xs text-white/55 leading-6">
            برو به تب «کشف» و روی کوئیز پروفایل‌ها حدس بزن تا اولین مچت ساخته بشه!
          </p>
        </div>
      ) : (
        <>
          {/* Match Avatar Selector Strip */}
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {matches.map((m) => {
              const isSelected = selected?.matchId === m.matchId;
              return (
                <button
                  key={m.matchId}
                  onClick={() => {
                    hapticImpact('light');
                    setSelectedMatchId(m.matchId);
                    setGuardErrorFa(null);
                  }}
                  className={`shrink-0 flex items-center gap-2.5 rounded-2xl px-3 py-2 border transition ${
                    isSelected
                      ? 'bg-rosepulse/20 border-rosepulse shadow-rose'
                      : 'glass-panel border-white/10'
                  }`}
                >
                  <div className="h-10 w-10 rounded-full overflow-hidden bg-velvet border border-white/20">
                    {m.partner.photos[0] && (
                      <img
                        src={m.partner.photos[0].url}
                        alt={m.partner.displayName}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-extrabold text-white flex items-center gap-1">
                      <span>{m.partner.displayName}</span>
                      {m.partner.isVideoVerified && <BadgeCheck className="h-3.5 w-3.5 text-sky-400" />}
                    </div>
                    <div className="text-[10px] text-white/60">
                      {m.bothRevealedHandle
                        ? `@${m.partnerTelegramUsername}`
                        : `${toFaNum(m.mutualMessageCount)} پیام ناشناس`}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="space-y-4">
              {/* Simultaneous Reveal Deck Launcher */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-extrabold text-white/90">
                    🎲 بازی «کارت‌های همزمان» با {selected.partner.displayName}
                  </h2>
                  <span className="text-[10px] text-white/50">کارت جدید بکش 👇</span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(['playful', 'flirty_spicy', 'deep'] as RevealDeckCategory[]).map((deckKey) => {
                    const meta = REVEAL_DECK_META[deckKey];
                    const locked = meta.vipOnly && !me.user.isVip;
                    return (
                      <button
                        key={deckKey}
                        onClick={() => handleStartNewCard(deckKey)}
                        className={`rounded-2xl p-2.5 text-center border transition active:scale-95 ${
                          locked
                            ? 'bg-white/[0.03] border-champagne/25 text-white/70'
                            : 'glass-panel hover:border-rosepulse/50 text-white'
                        }`}
                      >
                        <div className="text-lg mb-0.5">{meta.emoji}</div>
                        <div className="text-[11px] font-extrabold leading-4">{meta.titleFa}</div>
                        {locked && (
                          <div className="mt-1 inline-flex items-center gap-0.5 text-[9px] text-champagne font-bold">
                            <Lock className="h-2.5 w-2.5" />
                            <span>VIP</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selected.games[0] && (
                  <SimultaneousRevealCard
                    game={selected.games[0]}
                    partnerName={selected.partner.displayName}
                    onSubmitAnswer={handleSubmitRevealAnswer}
                  />
                )}
              </div>

              {/* Anonymous Relay Chat Panel + 10-Message Mutual Handle Reveal Gate */}
              <div className="glass-panel rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <Shield className="h-4 w-4 text-emerald-400" />
                      <span>چت ناشناس امن (رله ربات تلگرام)</span>
                    </div>
                    <p className="text-[10px] text-white/55 mt-0.5">
                      ارسال لینک، آیدی و شماره تا ۱۰ پیام دوطرفه مسدود است
                    </p>
                  </div>
                  <button
                    onClick={() => handleActivateInBot(selected.matchId)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-sky-500/20 border border-sky-400/35 px-2.5 py-1.5 text-[11px] font-bold text-sky-200"
                  >
                    <span>چت در ربات</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>

                {/* Progress Bar toward Mutual Telegram ID Reveal */}
                <div className="rounded-2xl bg-obsidian/60 p-3 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-white/75 font-bold">
                      {selected.bothRevealedHandle
                        ? `🎉 آیدی تلگرام آزاد شد: @${selected.partnerTelegramUsername}`
                        : selected.canRevealHandle
                          ? '🔓 قفل اشتراک‌گذاری آیدی تلگرام باز شد!'
                          : `تا باز شدن آیدی تلگرام: ${toFaNum(selected.mutualMessageCount)} از ${toFaNum(selected.messagesNeededForReveal)} پیام دوطرفه`}
                    </span>
                    {selected.canRevealHandle && !selected.bothRevealedHandle && (
                      <button
                        onClick={handleRevealHandle}
                        className="gold-shimmer inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-black text-obsidian"
                      >
                        <Unlock className="h-3 w-3" />
                        <span>{selected.myRevealedHandle ? 'منتظر تاییدش...' : 'اشتراک آیدی'}</span>
                      </button>
                    )}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full gold-shimmer transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          (selected.mutualMessageCount / selected.messagesNeededForReveal) * 100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Message Feed */}
                <div className="max-h-48 overflow-y-auto space-y-2 pr-0.5">
                  {selected.messages.length === 0 ? (
                    <div className="text-center py-4 text-[11px] text-white/45">
                      اولین پیام ناشناست رو اینجا یا داخل ربات بفرست (حتی با پروکسی MTProto کار می‌کنه!)
                    </div>
                  ) : (
                    selected.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex ${msg.isMine ? 'justify-start' : 'justify-end'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-5 ${
                            msg.isMine
                              ? 'rose-gradient text-white'
                              : 'bg-white/10 text-white/90'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {guardErrorFa && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-100 leading-5">
                    🛡️ {guardErrorFa}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    dir="auto"
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendRelayMsg()}
                    placeholder={`پیام ناشناس به ${selected.partner.displayName}...`}
                    className="flex-1 rounded-2xl bg-obsidian/80 border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder:text-white/35 focus:border-rosepulse focus:outline-none"
                  />
                  <button
                    disabled={!msgText.trim() || sendingMsg}
                    onClick={handleSendRelayMsg}
                    className="rose-gradient h-10 w-10 shrink-0 rounded-2xl flex items-center justify-center text-white disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
