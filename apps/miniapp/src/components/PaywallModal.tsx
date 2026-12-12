import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Crown, Sparkles, Star, X, Zap } from 'lucide-react';
import { STAR_SKUS, VIP_PERKS_FA, type StarSkuId } from '@tda/shared';
import { api } from '../lib/api';
import { getTelegramWebApp, hapticImpact, hapticNotify, toFaNum } from '../lib/tma';

interface PaywallModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (messageFa: string) => void;
  contextTitleFa?: string;
  contextSubtitleFa?: string;
  targetInteractionId?: string;
  focusTab?: 'vip' | 'powerups';
}

export const PaywallModal: React.FC<PaywallModalProps> = ({
  open,
  onClose,
  onSuccess,
  contextTitleFa = 'باز کردن امکانات VIP',
  contextSubtitleFa = 'بدون پرداخت در هر کلیک — یک اشتراک بگیر و همه چیز باز می‌شه',
  targetInteractionId,
  focusTab = 'vip',
}) => {
  const [tab, setTab] = useState<'vip' | 'powerups'>(focusTab);
  const [loadingSku, setLoadingSku] = useState<StarSkuId | null>(null);
  const [errorFa, setErrorFa] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(focusTab);
      setErrorFa(null);
    }
  }, [open, focusTab]);

  const handleBuy = async (sku: StarSkuId) => {
    hapticImpact('medium');
    setErrorFa(null);
    setLoadingSku(sku);
    try {
      const inv = await api.createInvoice(sku, targetInteractionId);
      if (inv.mode === 'telegram_stars' && inv.invoiceUrl) {
        const tg = getTelegramWebApp();
        if (tg?.openInvoice) {
          tg.openInvoice(inv.invoiceUrl, (status) => {
            if (status === 'paid') {
              hapticNotify('success');
              onSuccess(`بسته «${STAR_SKUS[sku].titleFa}» با موفقیت فعال شد ✨`);
              onClose();
            }
          });
        } else {
          window.open(inv.invoiceUrl, '_blank');
        }
      } else {
        // Local dev simulation mode when BOT_TOKEN isn't set yet
        await api.devPurchase(sku, targetInteractionId);
        hapticNotify('success');
        onSuccess(`بسته «${STAR_SKUS[sku].titleFa}» در حالت تست فعال شد ✨`);
        onClose();
      }
    } catch (err) {
      hapticNotify('error');
      setErrorFa(err instanceof Error ? err.message : 'خطا در اتصال به درگاه استارز');
    } finally {
      setLoadingSku(null);
    }
  };

  const vipSkus: StarSkuId[] = ['vip_1m_380', 'vip_1w_150', 'vip_3m_890'];
  const powerupSkus: StarSkuId[] = ['gold_5x_180', 'gold_1x_50', 'boost_3x_220', 'boost_1x_90'];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] max-h-[90vh] overflow-y-auto no-scrollbar rounded-t-[28px] bg-[#141021] border-t border-champagne/30 px-5 pt-4 pb-8 shadow-gold"
          >
            <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-white/20" />

            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-champagne/15 px-3 py-1 text-xs font-bold text-champagne mb-2">
                  <Crown className="h-3.5 w-3.5" />
                  <span>تلگرام استارز (پرداخت امن و ناشناس)</span>
                </div>
                <h2 className="text-xl font-extrabold text-white">{contextTitleFa}</h2>
                <p className="text-xs text-white/65 mt-1 leading-6">{contextSubtitleFa}</p>
              </div>
              <button
                onClick={onClose}
                className="rounded-full bg-white/10 p-2 text-white/75 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Segment Switch */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white/5 p-1 mb-4">
              <button
                onClick={() => setTab('vip')}
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  tab === 'vip'
                    ? 'gold-shimmer text-obsidian shadow'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                👑 بسته‌های VIP
              </button>
              <button
                onClick={() => setTab('powerups')}
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  tab === 'powerups'
                    ? 'rose-gradient text-white shadow'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                ⚡ معرفی طلایی و بوست
              </button>
            </div>

            {errorFa && (
              <div className="mb-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {errorFa}
              </div>
            )}

            {tab === 'vip' ? (
              <>
                <div className="space-y-2 mb-4 rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5">
                  {VIP_PERKS_FA.map((perk) => (
                    <div key={perk} className="flex items-start gap-2 text-xs text-white/85">
                      <Check className="h-4 w-4 shrink-0 text-champagne mt-0.5" />
                      <span className="leading-5">{perk}</span>
                    </div>
                  ))}
                </div>

                {/* Decoy Single Unlock Anchor when triggered from a specific blurred like */}
                {targetInteractionId && (
                  <button
                    disabled={loadingSku !== null}
                    onClick={() => handleBuy('single_reveal_75')}
                    className="w-full mb-3 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-right hover:bg-white/[0.06] transition"
                  >
                    <div>
                      <div className="text-xs font-bold text-white/75">
                        {STAR_SKUS.single_reveal_75.titleFa}
                      </div>
                      <div className="text-[11px] text-white/45 mt-0.5">
                        {STAR_SKUS.single_reveal_75.subtitleFa}
                      </div>
                    </div>
                    <div className="shrink-0 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-extrabold text-white/80">
                      {loadingSku === 'single_reveal_75' ? '...' : `${toFaNum(75)} ⭐`}
                    </div>
                  </button>
                )}

                <div className="space-y-2.5">
                  {vipSkus.map((skuId) => {
                    const def = STAR_SKUS[skuId];
                    const isBest = Boolean(def.highlight);
                    return (
                      <button
                        key={skuId}
                        disabled={loadingSku !== null}
                        onClick={() => handleBuy(skuId)}
                        className={`w-full rounded-2xl p-4 text-right transition active:scale-[0.98] ${
                          isBest
                            ? 'gold-panel relative ring-1 ring-champagne/60'
                            : 'glass-panel hover:border-champagne/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-white">{def.titleFa}</span>
                            {def.badgeFa && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  isBest
                                    ? 'bg-champagne text-obsidian'
                                    : 'bg-rosepulse/20 text-rosepulse'
                                }`}
                              >
                                {def.badgeFa}
                              </span>
                            )}
                          </div>
                          <div
                            className={`shrink-0 flex items-center gap-1 rounded-xl px-3 py-1.5 text-sm font-black ${
                              isBest ? 'gold-shimmer text-obsidian' : 'bg-white/10 text-champagne'
                            }`}
                          >
                            <Star className="h-3.5 w-3.5 fill-current" />
                            <span>
                              {loadingSku === skuId ? '...' : toFaNum(def.stars)}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1.5 text-[11px] text-white/65 leading-5">{def.subtitleFa}</p>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                {powerupSkus.map((skuId) => {
                  const def = STAR_SKUS[skuId];
                  const isGold = def.category === 'gold_intro';
                  return (
                    <button
                      key={skuId}
                      disabled={loadingSku !== null}
                      onClick={() => handleBuy(skuId)}
                      className={`w-full rounded-2xl p-4 text-right transition active:scale-[0.98] ${
                        isGold ? 'gold-panel' : 'glass-panel hover:border-rosepulse/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {isGold ? (
                            <Sparkles className="h-4 w-4 text-champagne" />
                          ) : (
                            <Zap className="h-4 w-4 text-rosepulse" />
                          )}
                          <span className="text-sm font-extrabold text-white">{def.titleFa}</span>
                          {def.badgeFa && (
                            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-champagne">
                              {def.badgeFa}
                            </span>
                          )}
                        </div>
                        <div className="shrink-0 flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-sm font-black text-champagne">
                          <Star className="h-3.5 w-3.5 fill-current" />
                          <span>{loadingSku === skuId ? '...' : toFaNum(def.stars)}</span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-[11px] text-white/65 leading-5">{def.subtitleFa}</p>
                    </button>
                  );
                })}
              </div>
            )}

            <p className="mt-4 text-center text-[11px] text-white/45 leading-5">
              پرداخت از طریق رسمی Telegram Stars انجام می‌شود؛ بدون نیاز به کارت بانکی داخل اپلیکیشن.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
