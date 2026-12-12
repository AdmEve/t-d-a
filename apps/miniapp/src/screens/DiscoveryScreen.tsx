import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BadgeCheck,
  Crown,
  Flag,
  Flame,
  Lock,
  MapPin,
  RotateCcw,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { PROFILE_PROMPTS } from '@tda/shared';
import { ApiError, api, type DiscoveryCard, type MeResponse } from '../lib/api';
import { hapticImpact, hapticNotify, toFaNum } from '../lib/tma';

interface DiscoveryScreenProps {
  me: MeResponse;
  onRefreshMe: () => Promise<void>;
  onOpenPaywall: (opts: { titleFa: string; subtitleFa: string; focusTab?: 'vip' | 'powerups' }) => void;
  onToast: (msg: string) => void;
  onJumpToMatches: () => void;
}

export const DiscoveryScreen: React.FC<DiscoveryScreenProps> = ({
  me,
  onRefreshMe,
  onOpenPaywall,
  onToast,
  onJumpToMatches,
}) => {
  const [cards, setCards] = useState<DiscoveryCard[]>([]);
  const [cardsSwipedToday, setCardsSwipedToday] = useState(me.quotas.cardsSwipedToday);
  const [dailyLimit, setDailyLimit] = useState(me.quotas.dailyCardLimit);
  const [limitReached, setLimitReached] = useState(false);
  const [loading, setLoading] = useState(true);

  const [guessResult, setGuessResult] = useState<{
    card: DiscoveryCard;
    isCorrect: boolean;
    correctOptionText?: string;
    matched: boolean;
  } | null>(null);

  const [goldModalCard, setGoldModalCard] = useState<DiscoveryCard | null>(null);
  const [goldIntroText, setGoldIntroText] = useState('');
  const [reportModalCard, setReportModalCard] = useState<DiscoveryCard | null>(null);
  const [busy, setBusy] = useState(false);

  const loadCards = async () => {
    setLoading(true);
    try {
      const res = await api.getDiscovery();
      setCards(res.cards);
      setCardsSwipedToday(res.cardsSwipedToday);
      setDailyLimit(res.dailyCardLimit);
      setLimitReached(res.limitReached);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCards();
  }, [me.user.id, me.user.isVip]);

  const currentCard = cards[0] ?? null;

  const advanceCard = () => {
    setCards((prev) => prev.slice(1));
    setGuessResult(null);
  };

  const handlePass = async (card: DiscoveryCard) => {
    if (busy) return;
    hapticImpact('light');
    setBusy(true);
    try {
      await api.interact({ targetUserId: card.userId, action: 'pass' });
      setCardsSwipedToday((c) => c + 1);
      advanceCard();
      await onRefreshMe();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DAILY_LIMIT_REACHED') {
        setLimitReached(true);
        onOpenPaywall({
          titleFa: 'کارت‌های امروزت تموم شد!',
          subtitleFa: 'با اشتراک VIP به‌جای ۱۵ کارت، هر روز ۴۵ پروفایل جدید تهران رو ببین.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGuess = async (card: DiscoveryCard, optionIdx: number) => {
    if (busy) return;
    hapticImpact('medium');
    setBusy(true);
    try {
      const res = await api.interact({
        targetUserId: card.userId,
        action: 'quiz_guess',
        guessedIndex: optionIdx,
      });
      setCardsSwipedToday((c) => c + 1);
      if (res.matched) {
        hapticNotify('success');
      } else {
        hapticNotify(res.isCorrectGuess ? 'success' : 'warning');
      }
      setGuessResult({
        card,
        isCorrect: Boolean(res.isCorrectGuess),
        correctOptionText: res.correctOptionText,
        matched: res.matched,
      });
      await onRefreshMe();
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'DAILY_LIMIT_REACHED' || err.code === 'CHAT_SLOTS_FULL')) {
        onOpenPaywall({
          titleFa: err.code === 'CHAT_SLOTS_FULL' ? 'ظرفیت چت همزمانت پر شده!' : 'کارت‌های امروزت تموم شد!',
          subtitleFa: err.messageFa || 'برای باز کردن محدودیت‌ها VIP بگیر.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendGoldIntro = async () => {
    if (!goldModalCard || busy) return;
    if (me.user.goldIntroCredits < 1) {
      setGoldModalCard(null);
      onOpenPaywall({
        titleFa: 'ارسال معرفی طلایی ⭐',
        subtitleFa: 'پروفایلت با قاب طلایی و یادداشت شخصی می‌ره نفر اول صفش!',
        focusTab: 'powerups',
      });
      return;
    }
    setBusy(true);
    try {
      const res = await api.interact({
        targetUserId: goldModalCard.userId,
        action: 'gold_intro',
        introText: goldIntroText.trim() || 'حس کردم خیلی وجه اشتراک داریم! دوست دارم بیشتر آشنا بشیم ✨',
      });
      hapticNotify('success');
      setGoldModalCard(null);
      setGoldIntroText('');
      if (res.matched) {
        onToast(`🎉 مچ شدی با ${goldModalCard.displayName}!`);
        onJumpToMatches();
      } else {
        onToast(`⭐ معرفی طلایی تو رفت نفر اول صف ${goldModalCard.displayName}!`);
      }
      advanceCard();
      await onRefreshMe();
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        onOpenPaywall({
          titleFa: 'اعتبار معرفی طلایی نداری',
          subtitleFa: err.messageFa || 'بسته معرفی طلایی یا اشتراک VIP بگیر.',
          focusTab: 'powerups',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRewind = async () => {
    if (!me.user.isVip) {
      onOpenPaywall({
        titleFa: 'بازگشت به کارت قبلی (Rewind)',
        subtitleFa: 'دستت اشتباهی خورد روی رد کردن؟ با VIP بی‌نهایت بار برگرد عقب!',
      });
      return;
    }
    try {
      await api.rewind();
      hapticNotify('success');
      onToast('کارت قبلی برگشت ✨');
      await loadCards();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'کارتی برای بازگشت نیست');
    }
  };

  const handleReport = async (reason: 'fake_profile' | 'inappropriate_media' | 'spam_or_scam' | 'harassment') => {
    if (!reportModalCard) return;
    await api.reportUser(reportModalCard.userId, reason);
    hapticNotify('warning');
    onToast('گزارش ثبت شد و این پروفایل دیگر برای تو نمایش داده نمی‌شود 🛡️');
    setReportModalCard(null);
    advanceCard();
  };

  return (
    <div className="px-4 pt-3 pb-28">
      {/* Top Status Bar */}
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="flex items-center gap-1.5">
            <Flame className="h-5 w-5 text-rosepulse fill-rosepulse/30" />
            <h1 className="text-lg font-black text-white">کشف تهران</h1>
            {me.user.isVip && (
              <span className="gold-shimmer rounded-full px-2 py-0.5 text-[10px] font-black text-obsidian">
                VIP
              </span>
            )}
          </div>
          <p className="text-[11px] text-white/55">
            {toFaNum(cardsSwipedToday)} از {toFaNum(dailyLimit)} کارت امروز
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleRewind}
            title="بازگشت به کارت قبلی"
            className="glass-panel flex h-9 w-9 items-center justify-center rounded-2xl text-champagne hover:bg-white/10 active:scale-95 transition"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            onClick={() =>
              onOpenPaywall({
                titleFa: 'بوست ۱ ساعته پروفایل ⚡',
                subtitleFa: 'ساعت ۹ تا ۱۱ شب نفر اول لیست کشف تهران دیده شو!',
                focusTab: 'powerups',
              })
            }
            className="gold-panel flex items-center gap-1 rounded-2xl px-3 py-2 text-xs font-extrabold text-champagne active:scale-95 transition"
          >
            <Zap className="h-3.5 w-3.5 fill-champagne" />
            <span>{me.user.isBoostActive ? 'بوست فعال!' : 'بوست'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="glass-panel h-[520px] rounded-[30px] animate-pulse flex items-center justify-center text-white/40 text-sm">
          در حال چیدن پروفایل‌های هماهنگ با سلیقه تو...
        </div>
      ) : limitReached ? (
        <div className="gold-panel rounded-[30px] p-6 text-center space-y-4 mt-4">
          <div className="mx-auto h-16 w-16 rounded-3xl gold-shimmer flex items-center justify-center shadow-gold">
            <Crown className="h-8 w-8 text-obsidian" />
          </div>
          <h2 className="text-xl font-black text-white">
            سقف {toFaNum(dailyLimit)} کارت امروزت تکمیل شد!
          </h2>
          <p className="text-xs text-white/75 leading-6">
            برای جلوگیری از سوایپ بی‌هدف، کارت‌های روزانه محدودن. می‌تونی فردا برگردی یا همین الان با VIP تا ۴۵ کارت روزانه و لیست «کی لایکت کرده» رو باز کنی!
          </p>
          <button
            onClick={() =>
              onOpenPaywall({
                titleFa: 'باز کردن ۴۵ کارت روزانه',
                subtitleFa: 'بسته ۱ هفته‌ای فقط ۱۵۰ استارز (به‌اندازه یک قهوه!) + دیدن همه لایک‌ها',
              })
            }
            className="gold-shimmer w-full rounded-2xl py-3.5 text-sm font-black text-obsidian shadow-gold"
          >
            باز کردن VIP همین الان 👑
          </button>
        </div>
      ) : !currentCard ? (
        <div className="glass-panel rounded-[30px] p-8 text-center space-y-3 mt-4">
          <Sparkles className="mx-auto h-10 w-10 text-champagne" />
          <h2 className="text-base font-extrabold text-white">همه پروفایل‌های فعلی تهران رو دیدی!</h2>
          <p className="text-xs text-white/60 leading-6">
            دوستات رو دعوت کن تا با ۲ دعوت هم ۴۸ ساعت VIP رایگان بگیری هم جمع محفل بزرگ‌تر بشه.
          </p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={currentCard.userId}
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -14 }}
            transition={{ duration: 0.24 }}
            className="glass-panel overflow-hidden rounded-[30px] shadow-glass"
          >
            {/* Hero Photo Area */}
            <div className="relative aspect-[4/4.3] w-full bg-velvet overflow-hidden">
              {currentCard.photos[0] ? (
                <img
                  src={currentCard.photos[0].url}
                  alt={currentCard.displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-white/30">
                  بدون عکس
                </div>
              )}

              {/* Subtle Bottom Dark Scrim */}
              <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/25 to-transparent" />

              {/* Top Badges */}
              <div className="absolute top-3 inset-x-3 flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1.5 items-start">
                  {currentCard.sharedChannelTitleFa && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-obsidian/75 backdrop-blur-md border border-champagne/40 px-3 py-1 text-[11px] font-bold text-champagne">
                      <Sparkles className="h-3 w-3" />
                      <span>هر دو عضو «{currentCard.sharedChannelTitleFa}»</span>
                    </span>
                  )}
                  {currentCard.photoVisibility === 'blurred_until_match' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-obsidian/75 backdrop-blur-md border border-white/20 px-3 py-1 text-[11px] font-bold text-white/90">
                      <Lock className="h-3 w-3 text-champagne" />
                      <span>عکس خصوصی — با مچ شدن واضح می‌شه</span>
                    </span>
                  )}
                </div>

                <button
                  onClick={() => setReportModalCard(currentCard)}
                  className="rounded-full bg-obsidian/65 backdrop-blur p-2 text-white/70 hover:text-red-300"
                  title="گزارش یا مسدودسازی"
                >
                  <Flag className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Name, Age, Verified & Area Overlay */}
              <div className="absolute bottom-3.5 inset-x-4">
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-black text-white">
                    {currentCard.displayName}، {toFaNum(currentCard.age)}
                  </h2>
                  {currentCard.isVideoVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/50 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      <span>ویدیو تاییدشده</span>
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-white/80">
                  <MapPin className="h-3.5 w-3.5 text-rosepulse" />
                  <span>{currentCard.city}</span>
                </div>
              </div>
            </div>

            {/* Body: Shared Interests, Bio, Prompts, and Interactive Quiz */}
            <div className="p-4 space-y-4">
              {/* Interest Chips (Highlighting Shared Common Ground!) */}
              <div className="flex flex-wrap gap-1.5">
                {currentCard.interestTags.map((tag) => {
                  const isShared = currentCard.sharedInterests.includes(tag);
                  return (
                    <span
                      key={tag}
                      className={`rounded-full px-2.5 py-1 text-[11px] ${
                        isShared
                          ? 'bg-rosepulse/20 border border-rosepulse/50 text-white font-bold'
                          : 'bg-white/5 border border-white/10 text-white/70'
                      }`}
                    >
                      {isShared ? `✨ ${tag}` : tag}
                    </span>
                  );
                })}
              </div>

              {currentCard.bioShort && (
                <p className="text-xs leading-6 text-white/85">{currentCard.bioShort}</p>
              )}

              {currentCard.promptAnswers[0] && (
                <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3">
                  <div className="text-[11px] font-bold text-champagne mb-1">
                    {PROFILE_PROMPTS.find((p) => p.id === currentCard.promptAnswers[0].promptId)
                      ?.labelFa ?? 'درباره من'}
                  </div>
                  <p className="text-xs text-white/90 leading-5">
                    {currentCard.promptAnswers[0].answerText}
                  </p>
                </div>
              )}

              {/* Interactive "Guess to Match" Quiz Card */}
              <div className="rounded-2xl bg-gradient-to-br from-velvet/95 to-obsidian/90 border border-rosepulse/30 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-rosepulse">
                    🎯 حدس بزن تا لایک و مچ بشی
                  </span>
                  <span className="text-[10px] text-white/50">۱ کلیک کافیست</span>
                </div>
                <p className="text-sm font-bold text-white leading-6">
                  {currentCard.quiz.questionText}
                </p>

                {guessResult && guessResult.card.userId === currentCard.userId ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="space-y-3 pt-1"
                  >
                    <div
                      className={`rounded-2xl p-3 text-xs leading-6 ${
                        guessResult.matched
                          ? 'gold-panel text-white'
                          : guessResult.isCorrect
                            ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-100'
                            : 'bg-amber-500/15 border border-amber-400/35 text-amber-100'
                      }`}
                    >
                      {guessResult.matched ? (
                        <div className="font-extrabold text-champagne text-sm">
                          🎉 مچ شدی با {currentCard.displayName}! عکس واضح باز شد و کارت بازی همزمانتون آماده است!
                        </div>
                      ) : guessResult.isCorrect ? (
                        <div>
                          <span className="font-extrabold">🎯 ایول! دقیق حدس زدی!</span> لایک و حدس درستت برای {currentCard.displayName} ارسال شد.
                        </div>
                      ) : (
                        <div>
                          <span className="font-extrabold">😅 نزدیک بود!</span> جواب درست «{guessResult.correctOptionText}» بود. می‌خوای با یه <b>معرفی طلایی ⭐</b> شانس دوم بگیری و بری نفر اول صفش؟
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2">
                      {guessResult.matched ? (
                        <button
                          onClick={onJumpToMatches}
                          className="gold-shimmer flex-1 rounded-2xl py-3 text-xs font-black text-obsidian"
                        >
                          رفتن به بازی همزمان و چت 💬
                        </button>
                      ) : !guessResult.isCorrect ? (
                        <button
                          onClick={() => setGoldModalCard(currentCard)}
                          className="gold-shimmer flex-1 rounded-2xl py-3 text-xs font-black text-obsidian"
                        >
                          ⭐ شانس دوم + معرفی طلایی
                        </button>
                      ) : null}
                      <button
                        onClick={advanceCard}
                        className="glass-panel rounded-2xl px-5 py-3 text-xs font-bold text-white"
                      >
                        کارت بعدی
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <div className="space-y-2">
                    {currentCard.quiz.options.map((opt, idx) => (
                      <button
                        key={opt}
                        disabled={busy}
                        onClick={() => handleGuess(currentCard, idx)}
                        className="w-full rounded-2xl bg-white/[0.06] hover:bg-rosepulse/25 border border-white/10 hover:border-rosepulse/60 px-3.5 py-3 text-right text-xs font-semibold text-white transition active:scale-[0.98]"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Footer: Pass vs Priority Gold Intro */}
              {!guessResult && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    disabled={busy}
                    onClick={() => handlePass(currentCard)}
                    className="flex items-center justify-center gap-1.5 rounded-2xl bg-white/[0.06] border border-white/10 py-3 text-xs font-bold text-white/75 hover:bg-white/10 active:scale-95 transition"
                  >
                    <X className="h-4 w-4" />
                    <span>رد کردن</span>
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => setGoldModalCard(currentCard)}
                    className="gold-shimmer flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-black text-obsidian shadow-gold active:scale-95 transition"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>معرفی طلایی ({toFaNum(me.user.goldIntroCredits)})</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      {/* Priority Gold Intro Sheet */}
      <AnimatePresence>
        {goldModalCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setGoldModalCard(null)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] rounded-t-[28px] bg-[#161124] border-t border-champagne/40 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-champagne" />
                  <h3 className="text-base font-black text-white">
                    معرفی طلایی برای {goldModalCard.displayName}
                  </h3>
                </div>
                <button onClick={() => setGoldModalCard(null)} className="text-white/60">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="text-xs text-white/70 leading-6">
                پیام تو بدون نوبت و با قاب طلایی می‌ره <b>نفر اولِ صف {goldModalCard.displayName}</b> (موجودی فعلی: {toFaNum(me.user.goldIntroCredits)} معرفی طلایی).
              </p>
              <textarea
                rows={3}
                maxLength={220}
                value={goldIntroText}
                onChange={(e) => setGoldIntroText(e.target.value)}
                placeholder="یه پیام بامزه و شخصی بنویس که جواب دادنش راحت باشه..."
                className="w-full resize-none rounded-2xl bg-obsidian/80 border border-champagne/35 px-3.5 py-3 text-sm text-white focus:border-champagne focus:outline-none"
              />
              <button
                disabled={busy}
                onClick={handleSendGoldIntro}
                className="gold-shimmer w-full rounded-2xl py-3.5 text-sm font-black text-obsidian shadow-gold"
              >
                {me.user.goldIntroCredits > 0
                  ? 'ارسال معرفی طلایی ⭐'
                  : 'تهیه معرفی طلایی (۵۰ استارز) ⭐'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Report / Block Sheet */}
      <AnimatePresence>
        {reportModalCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setReportModalCard(null)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] rounded-t-[28px] bg-[#161124] border-t border-white/15 p-5 space-y-2.5"
            >
              <h3 className="text-sm font-black text-white mb-2">
                گزارش تخلف یا مسدود کردن {reportModalCard.displayName}
              </h3>
              {[
                { id: 'fake_profile' as const, label: 'پروفایل جعلی یا عکس غیرواقعی' },
                { id: 'spam_or_scam' as const, label: 'اسپم، تبلیغات یا کلاهبرداری' },
                { id: 'inappropriate_media' as const, label: 'محتوای نامناسب' },
                { id: 'harassment' as const, label: 'مزاحمت یا رفتار نامحترمانه' },
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => handleReport(r.id)}
                  className="w-full rounded-2xl bg-white/5 hover:bg-red-500/20 border border-white/10 px-4 py-3 text-right text-xs font-bold text-white"
                >
                  {r.label}
                </button>
              ))}
              <button
                onClick={() => setReportModalCard(null)}
                className="w-full py-2.5 text-xs text-white/55"
              >
                انصراف
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
