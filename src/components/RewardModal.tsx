import { CheckCircle2, Sparkles, X } from 'lucide-react';
import type { RankTierKey } from '../types';
import { RankEmblem } from './RankEmblem';
import { MeritStar } from './MeritStar';
import { RANK_BEAR_SRC } from './rankBears';

export interface RewardCelebration {
  tagLabel: string;
  tagTone: 'gold' | 'emerald' | 'sky' | 'crimson';
  title: string;
  points: number;
  iconEmoji: string;
  rankTier?: RankTierKey;
  highlights: string[];
  primaryLabel: string;
  primaryAction: 'close' | 'card';
  secondaryLabel?: string;
}

interface RewardModalProps {
  reward: RewardCelebration;
  onPrimary: () => void;
  onClose: () => void;
}

const TAG_STYLES: Record<RewardCelebration['tagTone'], string> = {
  gold: 'bg-amber-100 border-amber-400 text-amber-900',
  emerald: 'bg-emerald-100 border-emerald-400 text-emerald-900',
  sky: 'bg-sky-100 border-sky-400 text-sky-900',
  crimson: 'bg-rose-100 border-rose-400 text-rose-900',
};

const GLOW_STYLES: Record<RewardCelebration['tagTone'], string> = {
  gold: 'from-amber-200/80 via-yellow-100/50 to-transparent',
  emerald: 'from-emerald-200/80 via-teal-100/50 to-transparent',
  sky: 'from-sky-200/80 via-blue-100/50 to-transparent',
  crimson: 'from-rose-200/80 via-amber-100/50 to-transparent',
};

export function RewardModal({ reward, onPrimary, onClose }: RewardModalProps) {
  return (
    <div
      className="fixed inset-0 z-[60] bg-[#172033]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={reward.title}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[360px] rounded-3xl bg-[#FFFDF8] border-2 border-[#172033] shadow-[0_8px_0_#172033] overflow-hidden animate-pop"
      >
        {/* Top Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดหน้าต่าง"
          className="absolute top-3 right-3 z-20 w-9 h-9 rounded-xl bg-white/95 border-2 border-[#CBD5E1] text-[#475569] hover:text-[#172033] hover:border-[#172033] flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* เลื่อนแรงค์: น้องหมีในชุดของแรงค์ใหม่ (บรีฟ Gemini ข้อ 15.1) ยืนเหนือแถบหัว ตราแรงค์อยู่มุมล่าง */}
        {reward.rankTier && (
          <div className="relative pt-4 bg-gradient-to-b from-[#E0F2FE] to-[#FFFBEB]">
            <div aria-hidden="true" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 rounded-full bg-rbk-gold/40 blur-2xl" />
            <div className="relative mx-auto w-[184px] h-[184px]">
              <div className="w-full h-full animate-bear-hop">
              <img
                src={RANK_BEAR_SRC[reward.rankTier]}
                alt="น้องหมีในชุดของแรงค์ใหม่"
                width={512}
                height={512}
                draggable={false}
                className="w-full h-full object-contain select-none drop-shadow-[0_4px_4px_rgba(23,32,51,0.22)] animate-bear-bob [animation-delay:720ms]"
              />
              </div>
              <span className="absolute right-0 bottom-2 w-12 h-12 rounded-2xl bg-white border-2 border-[#172033] shadow-[0_3px_0_#172033] flex items-center justify-center">
                <RankEmblem tierKey={reward.rankTier} className="w-9 h-9" />
              </span>
            </div>
          </div>
        )}

        {/* Hero Band with Soft Radial Glow + Emblem */}
        <div className="relative px-5 pt-5 pb-4 bg-gradient-to-b from-[#FFFBEB] via-white to-[#FFFDF8] border-b border-amber-200/70">
          <div className="flex items-center gap-4">
            {/* Emblem with Radial Glow & Sparkles (ตอนเลื่อนแรงค์ น้องหมีด้านบนแทนกล่องนี้) */}
            {!reward.rankTier && (
            <div className="relative shrink-0 w-[86px] h-[86px] flex items-center justify-center">
              <div
                aria-hidden="true"
                className={`absolute inset-0 rounded-full bg-radial ${GLOW_STYLES[reward.tagTone]} blur-[2px] scale-110`}
              />
              <Sparkles
                aria-hidden="true"
                className="w-4 h-4 text-amber-500 absolute top-0 left-0.5 animate-pulse"
              />
              <Sparkles
                aria-hidden="true"
                className="w-3.5 h-3.5 text-yellow-500 absolute bottom-1 right-0"
              />
              <div className="relative z-10 w-[72px] h-[72px] rounded-2xl bg-white border-2 border-[#172033] shadow-[0_4px_0_#172033] flex items-center justify-center overflow-hidden">
                <span className="text-4xl leading-none select-none">{reward.iconEmoji}</span>
              </div>
            </div>
            )}

            {/* Category Tag + Title + Points Pill */}
            <div className="min-w-0 flex-1 pr-6 space-y-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[0.75rem] font-extrabold tracking-wide ${TAG_STYLES[reward.tagTone]}`}
              >
                {reward.tagLabel}
              </span>
              <h2 className="font-display text-lg font-extrabold text-[#172033] leading-snug">
                {reward.title}
              </h2>
              {reward.points > 0 && (
                <div className="inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-[#FDE047] to-[#FCBD1E] border-2 border-[#172033] shadow-[0_2px_0_#172033] px-2.5 py-0.5 text-xs font-num font-extrabold text-[#172033]">
                  <MeritStar label="" />
                  <span>+{reward.points.toLocaleString()} ดวงบุญ</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Checklist Highlights + Single Bold CTA */}
        <div className="p-5 space-y-4">
          {reward.highlights.length > 0 && (
            <ul className="space-y-2 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-3.5">
              {reward.highlights.map((line, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-sm font-semibold text-[#1E293B] leading-snug"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={onPrimary}
              className="rbk-btn rbk-btn-sky w-full py-3.5 px-4 text-base font-extrabold"
            >
              {reward.primaryLabel}
            </button>
            {reward.secondaryLabel && (
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-2xl bg-white border-2 border-[#CBD5E1] text-sm font-bold text-[#475569] hover:bg-slate-50 hover:text-[#172033] cursor-pointer"
              >
                {reward.secondaryLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
