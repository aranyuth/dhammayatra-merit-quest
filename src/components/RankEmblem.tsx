import { useState } from 'react';
import type { RankTierKey } from '../types';

export const RANK_FRAME_STYLES: Record<
  RankTierKey,
  { ring: string; badgeBg: string; badgeText: string; hex: string }
> = {
  bronze: {
    ring: 'ring-2 ring-amber-700/70 border-amber-700',
    badgeBg: 'bg-amber-100 border-amber-300',
    badgeText: 'text-amber-900',
    hex: '#B45309',
  },
  silver: {
    ring: 'ring-2 ring-slate-400 border-slate-500',
    badgeBg: 'bg-slate-100 border-slate-300',
    badgeText: 'text-slate-800',
    hex: '#64748B',
  },
  gold: {
    ring: 'ring-2 ring-[#FCBD1E] border-amber-500 shadow-xs',
    badgeBg: 'bg-[#FFFBEB] border-[#FCBD1E]',
    badgeText: 'text-amber-900',
    hex: '#D97706',
  },
  platinum: {
    ring: 'ring-2 ring-[#11A2FC] border-sky-600 shadow-xs',
    badgeBg: 'bg-[#E0F2FE] border-[#11A2FC]',
    badgeText: 'text-[#2B3BBA]',
    hex: '#0284C7',
  },
  diamond: {
    ring: 'ring-3 ring-[#2B3BBA] border-[#172033] shadow-sm',
    badgeBg: 'bg-blue-50 border-blue-400',
    badgeText: 'text-[#2B3BBA]',
    hex: '#2B3BBA',
  },
  conqueror: {
    ring: 'ring-3 ring-[#FCBD1E] border-[#E42422] shadow-md',
    badgeBg: 'bg-gradient-to-r from-[#FFFBEB] to-amber-100 border-[#E42422]',
    badgeText: 'text-[#C50E44]',
    hex: '#E42422',
  },
};

const RANK_IMAGE_SRC: Record<RankTierKey, string> = {
  bronze: '/ranks/bronze.jpg',
  silver: '/ranks/silver.jpg',
  gold: '/ranks/gold.jpg',
  platinum: '/ranks/platinum.jpg',
  diamond: '/ranks/diamond.jpg',
  conqueror: '/ranks/conqueror.jpg',
};

/**
 * ตราเกียรติยศ 6 ระดับ RBK 4U 3D Enamel (พร้อม SVG Fallback อัตโนมัติ)
 */
export function RankEmblem({
  tierKey,
  className = 'w-5 h-5',
}: {
  tierKey: RankTierKey;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <img
        src={RANK_IMAGE_SRC[tierKey]}
        alt={`${tierKey} rank emblem`}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`${className} object-contain rounded-md bg-white/95 p-[1px] select-none`}
      />
    );
  }

  if (tierKey === 'bronze') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path
          d="M10 8h28v16c0 10-14 16-14 16S10 34 10 24V8z"
          fill="#B45309"
          stroke="#172033"
          strokeWidth="2.5"
        />
        <path d="M14 12h20v12c0 7-10 12-10 12s-10-5-10-12V12z" fill="#D97706" />
        <circle cx="24" cy="22" r="3.5" fill="#FDE68A" />
      </svg>
    );
  }

  if (tierKey === 'silver') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path
          d="M10 8h28v16c0 10-14 16-14 16S10 34 10 24V8z"
          fill="#94A3B8"
          stroke="#172033"
          strokeWidth="2.5"
        />
        <path d="M14 12h20v12c0 7-10 12-10 12s-10-5-10-12V12z" fill="#E2E8F0" />
        <path d="M24 15l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#11A2FC" />
      </svg>
    );
  }

  if (tierKey === 'gold') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path d="M7 22c0 8 4 14 10 17M41 22c0 8-4 14-10 17" fill="none" stroke="#FCBD1E" strokeWidth="3" strokeLinecap="round" />
        <path
          d="M12 9h24v15c0 9-12 15-12 15s-12-6-12-15V9z"
          fill="#FCBD1E"
          stroke="#172033"
          strokeWidth="2.5"
        />
        <path d="M16 13h16v11c0 6-8 10-8 10s-8-4-8-10V13z" fill="#FDE047" />
      </svg>
    );
  }

  if (tierKey === 'platinum') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path d="M4 16l8 3-4 9-4-12zm40 0l-8 3 4 9 4-12z" fill="#BAE6FD" stroke="#11A2FC" strokeWidth="1.5" />
        <path
          d="M12 10h24v14c0 9-12 15-12 15s-12-6-12-15V10z"
          fill="#E0F2FE"
          stroke="#172033"
          strokeWidth="2.5"
        />
        <path d="M24 14v18M17 20h14" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (tierKey === 'diamond') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <polygon points="24,4 41,14 41,34 24,44 7,34 7,14" fill="#2B3BBA" stroke="#FCBD1E" strokeWidth="2.5" />
        <polygon points="24,10 35,20 24,38 13,20" fill="#11A2FC" />
        <polygon points="24,10 29,20 24,38 19,20" fill="#E0F2FE" />
      </svg>
    );
  }

  // Conqueror — Golden Winged Crown with RBK Crimson & Sapphire Gems
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M3 16l9 4-3 10-6-14zm42 0l-9 4 3 10 6-14z" fill="#FCBD1E" stroke="#172033" strokeWidth="1.5" />
      <path d="M10 34l3-16 11 8 11-8 3 16H10z" fill="#FCBD1E" stroke="#172033" strokeWidth="2" />
      <polygon points="24,7 29,14 24,21 19,14" fill="#E42422" stroke="#FFFFFF" strokeWidth="1.5" />
      <circle cx="15" cy="27" r="2.2" fill="#2B3BBA" />
      <circle cx="24" cy="29" r="2.5" fill="#2B3BBA" />
      <circle cx="33" cy="27" r="2.2" fill="#2B3BBA" />
      <rect x="10" y="34" width="28" height="5" rx="2.5" fill="#C50E44" />
    </svg>
  );
}
