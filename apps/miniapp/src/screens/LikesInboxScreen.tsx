import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BadgeCheck, Crown, Heart, Lock, MapPin, Sparkles, X } from 'lucide-react';
import { api, type LikeItem, type MeResponse } from '../lib/api';
import { hapticImpact, hapticNotify, toFaNum } from '../lib/tma';

interface LikesInboxScreenProps {
  me: MeResponse;
  onRefreshMe: () => Promise<void>;
  onOpenPaywall: (opts: {
    titleFa: string;
    subtitleFa: string;
    targetInteractionId?: string;
  }) => void;
  onToast: (msg: string) => void;
  onJumpToMatches: () => void;
}

export const LikesInboxScreen: React.FC<LikesInboxScreenProps> = ({
  me,
  onRefreshMe,
  onOpenPaywall,
  onToast,
  onJumpToMatches,
}) => {
  const [items, setItems] = useState<LikeItem[]>([]);
  const [isVip, setIsVip] = useState(me.user.isVip);
  const [loading, setLoading] = useState(true);

  const loadLikes = async () => {
    setLoading(true);
    try {
      const res = await api.getLikes();
      setItems(res.items);
      setIsVip(res.isVip);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLikes();
  }, [me.user.id, me.user.isVip, me.pendingLikesCount]);

  const handleRespond = async (item: LikeItem, accept: boolean) => {
    hapticImpact('medium');
    try {
      const res = await api.respondLike(item.interactionId, accept);
      if (accept && res.matched) {
        hapticNotify('success');
        onToast(`🎉 مچ شدی با ${item.displayName}! کارت بازی همزمانتون آماده است.`);
        await onRefreshMe();
        onJumpToMatches();
      } else {
        setItems((prev) => prev.filter((i) => i.interactionId !== item.interactionId));
        await onRefreshMe();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در ثبت پاسخ');
    }
  };

  const lockedCount = items.filter((i) => !i.isUnlocked).length;

  return (
    <div className="px-4 pt-3 pb-28 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-black text-white flex items-center gap-2">
            <Heart className="h-5 w-5 text-rosepulse fill-rosepulse" />
            <span>لایک‌های من</span>
          </h1>
          <p className="text-[11px] text-white/55">
            {items.length > 0
              ? `${toFaNum(items.length)} نفر همین الان روی پروفایل تو حدس زدن`
              : 'وقتی کسی کوئیزت رو حدس بزنه اینجا می‌بینیش'}
          </p>
        </div>

        {!isVip && lockedCount > 0 && (
          <button
            onClick={() =>
              onOpenPaywall({
                titleFa: `دیدن همه ${toFaNum(lockedCount)} نفر بدون تار شدن`,
                subtitleFa: 'به‌جای ۷۵ استارز برای ۱ نفر، با ۱۵۰ استارز یک هفته کامل VIP بگیر!',
              })
            }
            className="gold-shimmer rounded-2xl px-3 py-2 text-xs font-black text-obsidian shadow-gold"
          >
            باز کردن همه 👑
          </button>
        )}
      </div>

      {!isVip && lockedCount > 0 && (
        <div className="gold-panel rounded-3xl p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-champagne flex items-center gap-1.5">
              <Crown className="h-4 w-4" />
              <span>{toFaNum(lockedCount)} نفر منتظر جواب تو هستن!</span>
            </div>
            <p className="text-[11px] text-white/75 leading-5">
              عکس‌ها برای حفظ راز تا فعال شدن VIP تار هستن. همین الان ببین کی تو شهر یا کانال مشترک تو لایکت کرده!
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="glass-panel h-48 rounded-3xl animate-pulse" />
      ) : items.length === 0 ? (
        <div className="glass-panel rounded-3xl p-8 text-center space-y-3">
          <Heart className="mx-auto h-10 w-10 text-rosepulse/60" />
          <div className="text-sm font-bold text-white">هنوز لایک منتظری نداری</div>
          <p className="text-xs text-white/55 leading-6">
            با یک بوست ۱ ساعته ساعت ۹ تا ۱۱ شب یا تایید زنده ویدیو دایره‌ای، بازدید پروفایلت تا ۳ برابر بیشتر می‌شه.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => (
            <motion.div
              key={item.interactionId}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`overflow-hidden rounded-[26px] ${
                item.isPriorityGold ? 'gold-panel ring-1 ring-champagne/60' : 'glass-panel'
              }`}
            >
              {item.isPriorityGold && (
                <div className="gold-shimmer px-4 py-1.5 text-[11px] font-black text-obsidian flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" />
                    معرفی طلایی اختصاصی (نفر اول صف تو)
                  </span>
                  <span>⭐</span>
                </div>
              )}

              <div className="p-3.5 flex gap-3.5">
                {/* Server-Blurred or Sharp Thumbnail */}
                <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-2xl bg-velvet border border-white/10">
                  {item.photos[0] && (
                    <img
                      src={item.photos[0].url}
                      alt={item.displayName}
                      className="h-full w-full object-cover"
                    />
                  )}
                  {!item.isUnlocked && (
                    <div className="absolute inset-0 flex items-center justify-center bg-obsidian/35">
                      <div className="rounded-full bg-obsidian/80 p-2 border border-champagne/40">
                        <Lock className="h-4 w-4 text-champagne" />
                      </div>
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-extrabold text-white truncate">
                      {item.displayName}، {toFaNum(item.age)}
                    </h3>
                    {item.isVideoVerified && (
                      <BadgeCheck className="h-4 w-4 text-sky-400 shrink-0" />
                    )}
                  </div>

                  <div className="flex items-center gap-1 text-[11px] text-white/65">
                    <MapPin className="h-3 w-3 text-rosepulse shrink-0" />
                    <span className="truncate">{item.city}</span>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {item.isCorrectGuess && (
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        🎯 کوئیزت رو درست حدس زد
                      </span>
                    )}
                    {item.sharedChannelTitleFa && (
                      <span className="rounded-full bg-champagne/15 px-2 py-0.5 text-[10px] font-bold text-champagne">
                        کانال مشترک ✨
                      </span>
                    )}
                    {item.sharedInterests.length > 0 && (
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/80">
                        {toFaNum(item.sharedInterests.length)} علاقه مشترک
                      </span>
                    )}
                  </div>

                  {item.introText && (
                    <p
                      className={`rounded-xl px-2.5 py-1.5 text-[11px] leading-5 ${
                        item.isUnlocked
                          ? 'bg-white/[0.06] text-white/90'
                          : 'bg-white/[0.03] text-champagne/90'
                      }`}
                    >
                      «{item.introText}»
                    </p>
                  )}
                </div>
              </div>

              {/* Action Row */}
              <div className="px-3.5 pb-3.5">
                {item.isUnlocked ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleRespond(item, false)}
                      className="flex items-center justify-center gap-1 rounded-2xl bg-white/5 border border-white/10 py-2.5 text-xs font-bold text-white/70"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>رد کردن</span>
                    </button>
                    <button
                      onClick={() => handleRespond(item, true)}
                      className="rose-gradient flex items-center justify-center gap-1 rounded-2xl py-2.5 text-xs font-extrabold text-white shadow-rose"
                    >
                      <Heart className="h-3.5 w-3.5 fill-white" />
                      <span>مچ و شروع بازی ✨</span>
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() =>
                      onOpenPaywall({
                        titleFa: 'باز کردن عکس و نام این فرد',
                        subtitleFa:
                          'فقط این ۱ نفر ۷۵ استارز — یا با ۱۵۰ استارز یک هفته کامل همه لایک‌ها و حالت نامرئی رو باز کن!',
                        targetInteractionId: item.interactionId,
                      })
                    }
                    className="gold-shimmer w-full rounded-2xl py-2.5 text-xs font-black text-obsidian shadow-gold"
                  >
                    🔓 مشاهده پروفایل و مچ فوری
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};
