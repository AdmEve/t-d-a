import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Send, Sparkles, Unlock } from 'lucide-react';
import { REVEAL_DECK_META } from '@tda/shared';
import type { MatchGame } from '../lib/api';
import { hapticImpact, hapticNotify } from '../lib/tma';

interface SimultaneousRevealCardProps {
  game: MatchGame;
  partnerName: string;
  onSubmitAnswer: (sessionId: string, text: string) => Promise<void>;
}

export const SimultaneousRevealCard: React.FC<SimultaneousRevealCardProps> = ({
  game,
  partnerName,
  onSubmitAnswer,
}) => {
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const deck = REVEAL_DECK_META[game.deckCategory];
  const isRevealed = game.state === 'revealed';
  const hasAnswered = Boolean(game.myAnswer);

  const handleSend = async () => {
    if (draft.trim().length < 2 || submitting) return;
    hapticImpact('medium');
    setSubmitting(true);
    try {
      await onSubmitAnswer(game.id, draft.trim());
      setDraft('');
      hapticNotify('success');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-3xl p-4 ${
        isRevealed
          ? 'gold-panel'
          : 'glass-panel border-rosepulse/30 bg-gradient-to-br from-rosepulse/10 via-plum/80 to-velvet/90'
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-white/90">
          <span>{deck.emoji}</span>
          <span>کارت همزمان • {deck.titleFa}</span>
        </span>
        {isRevealed ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-champagne">
            <Unlock className="h-3.5 w-3.5" />
            باز شد!
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] text-white/60">
            <Lock className="h-3.5 w-3.5" />
            قفل تا جواب هر دو
          </span>
        )}
      </div>

      <p className="text-[15px] font-bold leading-7 text-white mb-4">«{game.promptText}»</p>

      {isRevealed ? (
        <motion.div
          initial={{ rotateX: 85, opacity: 0 }}
          animate={{ rotateX: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 20 }}
          className="space-y-2.5"
        >
          <div className="rounded-2xl bg-white/10 p-3 border border-white/15">
            <div className="text-[11px] font-bold text-champagne mb-1">پاسخ {partnerName} ✨</div>
            <p className="text-sm text-white leading-6">{game.partnerAnswer}</p>
          </div>
          <div className="rounded-2xl bg-obsidian/55 p-3 border border-white/10">
            <div className="text-[11px] font-bold text-rosepulse mb-1">پاسخ تو</div>
            <p className="text-sm text-white/90 leading-6">{game.myAnswer}</p>
          </div>
        </motion.div>
      ) : hasAnswered ? (
        <div className="space-y-2.5">
          <div className="rounded-2xl bg-obsidian/50 p-3 border border-white/10">
            <div className="text-[11px] font-bold text-rosepulse mb-1">پاسخ ثبت‌شده تو</div>
            <p className="text-sm text-white/85 leading-6">{game.myAnswer}</p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-white/5 px-3 py-2.5 text-xs text-white/70">
            <Sparkles className="h-4 w-4 text-champagne animate-pulse shrink-0" />
            <span>پاسخت امن و قفل شده — به محض اینکه {partnerName} هم جواب بده، هر دو همزمان باز می‌شن!</span>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {game.partnerAnswered && (
            <div className="flex items-center gap-2 rounded-2xl bg-champagne/15 border border-champagne/35 px-3 py-2 text-xs font-bold text-champagne">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{partnerName} جوابشو ثبت کرده و منتظرته! جواب بده تا هر دو همزمان باز بشن 👇</span>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="پاسخ واقعی و بامزه‌ات رو بنویس..."
              className="flex-1 resize-none rounded-2xl bg-obsidian/70 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-rosepulse focus:outline-none"
            />
            <button
              disabled={draft.trim().length < 2 || submitting}
              onClick={handleSend}
              className="rose-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-rose disabled:opacity-40 active:scale-95 transition"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};
