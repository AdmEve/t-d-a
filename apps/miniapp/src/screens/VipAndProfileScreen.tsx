import React, { useState } from 'react';
import {
  BadgeCheck,
  Copy,
  Crown,
  EyeOff,
  Gift,
  Lock,
  Sparkles,
  Video,
  Zap,
} from 'lucide-react';
import { api, type MeResponse } from '../lib/api';
import { hapticImpact, hapticNotify, openTelegramDeepLink, toFaNum } from '../lib/tma';

interface VipAndProfileScreenProps {
  me: MeResponse;
  onRefreshMe: () => Promise<void>;
  onOpenPaywall: (opts: { titleFa: string; subtitleFa: string; focusTab?: 'vip' | 'powerups' }) => void;
  onToast: (msg: string) => void;
}

export const VipAndProfileScreen: React.FC<VipAndProfileScreenProps> = ({
  me,
  onRefreshMe,
  onOpenPaywall,
  onToast,
}) => {
  const [toggling, setToggling] = useState(false);

  const handleToggleIncognito = async () => {
    if (!me.user.isVip) {
      onOpenPaywall({
        titleFa: 'فعال‌سازی «حالت نامرئی» 🕶️',
        subtitleFa:
          'پروفایلت برای هیچ‌کس تو تهران (همکار، همکلاسی یا آشنا) نمایش داده نمی‌شه — فقط کسانی که خودت لایک کنی می‌بیننت!',
      });
      return;
    }
    setToggling(true);
    try {
      const next = !me.user.incognitoEnabled;
      await api.updateSettings({ incognitoEnabled: next });
      hapticNotify('success');
      onToast(next ? '🕶️ حالت نامرئی فعال شد' : 'پروفایلت دوباره در لیست کشف تهران نمایش داده می‌شود');
      await onRefreshMe();
    } finally {
      setToggling(false);
    }
  };

  const handleTogglePhotoBlur = async () => {
    if (!me.profile) return;
    setToggling(true);
    try {
      const next =
        me.profile.photoVisibility === 'clear' ? 'blurred_until_match' : 'clear';
      await api.updateSettings({ photoVisibility: next });
      hapticImpact('light');
      onToast(
        next === 'blurred_until_match'
          ? '🔒 عکس‌هایت از الان تا زمان مچ شدن در سرور تار نمایش داده می‌شوند'
          : '👁️ عکس‌هایت دوباره واضح نمایش داده می‌شوند',
      );
      await onRefreshMe();
    } finally {
      setToggling(false);
    }
  };

  const handleActivateBoost = async () => {
    if (me.user.spotlightBoostCredits < 1) {
      onOpenPaywall({
        titleFa: 'بوست ۱ ساعته تهران ⚡',
        subtitleFa: 'پروفایلت تا ۶۰ دقیقه می‌ره صدر لیست کشف کاربران آنلاین تهران!',
        focusTab: 'powerups',
      });
      return;
    }
    try {
      await api.activateBoost();
      hapticNotify('success');
      onToast('⚡ بوست ۶۰ دقیقه‌ای فعال شد! الان جزو اولین پروفایل‌های تهران هستی.');
      await onRefreshMe();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'خطا در فعال‌سازی بوست');
    }
  };

  const handleCopyInvite = async () => {
    hapticImpact('light');
    try {
      await navigator.clipboard.writeText(me.referral.inviteLink);
      onToast('لینک دعوتت کپی شد! با ۲ دعوت، ۴۸ ساعت VIP رایگان می‌گیری 🎁');
    } catch {
      onToast(me.referral.inviteLink);
    }
  };

  const refProgress = me.referral.completedCount % me.referral.targetPerReward;

  return (
    <div className="px-4 pt-3 pb-28 space-y-4">
      {/* Profile Hero Card */}
      <div className="glass-panel rounded-[28px] p-4 flex items-center gap-3.5">
        <div className="relative h-20 w-20 shrink-0 rounded-full overflow-hidden border-2 border-champagne/60 bg-velvet">
          {me.profile?.photos[0] && (
            <img
              src={me.profile.photos[0].sharpUrl}
              alt={me.profile.displayName}
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="text-lg font-black text-white truncate">
              {me.profile?.displayName ?? me.user.firstName}
              {me.profile ? `، ${toFaNum(me.profile.age)}` : ''}
            </h1>
            {me.profile?.isVideoVerified && <BadgeCheck className="h-5 w-5 text-sky-400 shrink-0" />}
          </div>
          <p className="text-xs text-white/60 mt-0.5">{me.profile?.city}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {me.user.isVip ? (
              <span className="gold-shimmer rounded-full px-2.5 py-0.5 text-[10px] font-black text-obsidian">
                👑 VIP فعال ({me.user.vipPlan})
              </span>
            ) : (
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] text-white/75">
                حساب رایگان
              </span>
            )}
            {me.user.partnerChannel && (
              <span className="rounded-full bg-rosepulse/20 px-2.5 py-0.5 text-[10px] font-bold text-rosepulse">
                {me.user.partnerChannel.titleFa}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main VIP Banner */}
      <div className="gold-panel rounded-[28px] p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown className="h-6 w-6 text-champagne" />
            <div>
              <h2 className="text-base font-black text-white">اشتراک VIP محفل تهران</h2>
              <p className="text-[11px] text-white/70">شروع از ۱۵۰ استارز • تمدید خودکار ماهانه</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-obsidian/55 p-2.5 border border-champagne/20">
            <div className="text-lg font-black text-champagne">
              {toFaNum(me.user.goldIntroCredits)}
            </div>
            <div className="text-[10px] text-white/65">معرفی طلایی ⭐</div>
          </div>
          <div className="rounded-2xl bg-obsidian/55 p-2.5 border border-champagne/20">
            <div className="text-lg font-black text-rosepulse">
              {toFaNum(me.user.spotlightBoostCredits)}
            </div>
            <div className="text-[10px] text-white/65">بوست ۱ ساعته ⚡</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() =>
              onOpenPaywall({
                titleFa: 'بسته‌های VIP محفل',
                subtitleFa: 'دیدن همه لایک‌ها + حالت نامرئی + ۴۵ کارت روزانه + ۷ چت همزمان',
                focusTab: 'vip',
              })
            }
            className="gold-shimmer rounded-2xl py-3 text-xs font-black text-obsidian shadow-gold"
          >
            {me.user.isVip ? 'تمدید / ارتقا VIP 👑' : 'خرید بسته VIP 👑'}
          </button>
          <button
            onClick={handleActivateBoost}
            className="glass-panel rounded-2xl py-3 text-xs font-extrabold text-white border-rosepulse/40 flex items-center justify-center gap-1"
          >
            <Zap className="h-3.5 w-3.5 text-rosepulse" />
            <span>{me.user.isBoostActive ? 'بوست فعاله!' : 'فعال‌سازی بوست'}</span>
          </button>
        </div>
      </div>

      {/* Live Video Circle Verification (+48h Free VIP) */}
      {!me.profile?.isVideoVerified && (
        <div className="glass-panel rounded-3xl p-4 border-sky-400/30 bg-gradient-to-l from-sky-500/10 to-transparent space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-sky-300 flex items-center gap-1.5">
                <Video className="h-4 w-4" />
                <span>تیک تایید زنده + ۴۸ ساعت VIP رایگان 🎁</span>
              </div>
              <p className="text-[11px] text-white/70 mt-1 leading-5">
                یک ویدیو دایره‌ای ۵ ثانیه‌ای مستقیم داخل ربات ضبط کن تا تیک آبی واقعی بگیری و بازدید پروفایلت ۳ برابر بشه!
              </p>
            </div>
          </div>
          <button
            onClick={() => openTelegramDeepLink(me.botDeepLinks.verifyVideoCircle)}
            className="w-full rounded-2xl bg-sky-500/25 border border-sky-400/45 py-2.5 text-xs font-extrabold text-sky-100"
          >
            ضبط ویدیو دایره‌ای در ربات 🎥
          </button>
        </div>
      )}

      {/* Privacy & Stealth Controls */}
      <div className="glass-panel rounded-3xl p-4 space-y-3">
        <h3 className="text-xs font-extrabold text-white/80">تنظیمات حریم خصوصی تهران 🔒</h3>

        <button
          disabled={toggling}
          onClick={handleToggleIncognito}
          className="w-full flex items-center justify-between gap-3 rounded-2xl bg-white/[0.04] p-3 text-right border border-white/10"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-champagne/15 flex items-center justify-center text-champagne">
              <EyeOff className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <span>حالت نامرئی (Incognito)</span>
                {!me.user.isVip && <span className="text-[10px] text-champagne">VIP</span>}
              </div>
              <div className="text-[11px] text-white/55">
                فقط کسانی که خودت لایک کنی پروفایلت رو می‌بینن
              </div>
            </div>
          </div>
          <div
            className={`h-6 w-11 rounded-full p-0.5 transition ${
              me.user.incognitoEnabled ? 'bg-champagne' : 'bg-white/15'
            }`}
          >
            <div
              className={`h-5 w-5 rounded-full transition-transform ${
                me.user.incognitoEnabled
                  ? 'bg-obsidian -translate-x-5'
                  : 'bg-white/75 translate-x-0'
              }`}
            />
          </div>
        </button>

        <button
          disabled={toggling}
          onClick={handleTogglePhotoBlur}
          className="w-full flex items-center justify-between gap-3 rounded-2xl bg-white/[0.04] p-3 text-right border border-white/10"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-rosepulse/15 flex items-center justify-center text-rosepulse">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-white">تار بودن عکس تا زمان مچ شدن</div>
              <div className="text-[11px] text-white/55">
                {me.profile?.photoVisibility === 'blurred_until_match'
                  ? 'فعال — عکس در سرور تار ارسال می‌شود'
                  : 'غیرفعال — نمایش واضح در کشف'}
              </div>
            </div>
          </div>
          <div
            className={`h-6 w-11 rounded-full p-0.5 transition ${
              me.profile?.photoVisibility === 'blurred_until_match'
                ? 'bg-rosepulse'
                : 'bg-white/15'
            }`}
          >
            <div
              className={`h-5 w-5 rounded-full bg-white transition-transform ${
                me.profile?.photoVisibility === 'blurred_until_match'
                  ? '-translate-x-5'
                  : 'translate-x-0'
              }`}
            />
          </div>
        </button>
      </div>

      {/* Invite 2 Friends -> 48h Free VIP */}
      <div className="glass-panel rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-extrabold text-white">
            <Gift className="h-4 w-4 text-champagne" />
            <span>دعوت از ۲ دوست = ۴۸ ساعت VIP رایگان!</span>
          </div>
          <span className="text-xs font-bold text-champagne">
            {toFaNum(refProgress)} / {toFaNum(me.referral.targetPerReward)}
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rose-gradient transition-all"
            style={{ width: `${(refProgress / me.referral.targetPerReward) * 100}%` }}
          />
        </div>
        <p className="text-[11px] text-white/60 leading-5">
          تعداد کل دعوت‌های تکمیل‌شده: {toFaNum(me.referral.completedCount)} نفر. به ازای هر ۲ دوستی که پروفایل بسازن، ۴۸ ساعت VIP به حسابت اضافه می‌شه!
        </p>
        <button
          onClick={handleCopyInvite}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-white/10 hover:bg-white/15 py-2.5 text-xs font-extrabold text-white"
        >
          <Copy className="h-3.5 w-3.5 text-champagne" />
          <span>کپی لینک دعوت اختصاصی</span>
          <Sparkles className="h-3.5 w-3.5 text-rosepulse" />
        </button>
      </div>
    </div>
  );
};
