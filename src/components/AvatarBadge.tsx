import { useEffect, useState } from 'react';
import type { RankTierKey } from '../types';
import { RANK_FRAME_STYLES } from './RankEmblem';

export const PRESET_AVATAR_MAP: Record<string, { src: string; label: string }> = {
  '🌼': { src: '/avatars/marigold.jpg', label: 'ดอกดาวเรือง' },
  '🌸': { src: '/avatars/lotus.jpg', label: 'ดอกบัวบุญ' },
  '🪷': { src: '/avatars/lotus.jpg', label: 'ดอกบัวบุญ' },
  '🏮': { src: '/avatars/lantern.jpg', label: 'โคมประทีป' },
  '✨': { src: '/avatars/star.jpg', label: 'ดวงดาวบุญ' },
  '🌟': { src: '/avatars/star.jpg', label: 'ดวงดาวบุญ' },
  '🌿': { src: '/avatars/compass.jpg', label: 'เข็มทิศธรรมยาตรา' },
  '🧭': { src: '/avatars/compass.jpg', label: 'เข็มทิศธรรมยาตรา' },
  '🙏': { src: '/avatars/lotus.jpg', label: 'ดอกบัวบุญ' },
};

export function resolveAvatarBadgeSrc(avatarUrl?: string, avatarEmoji?: string): string {
  if (avatarUrl) return avatarUrl;
  const preset = PRESET_AVATAR_MAP[avatarEmoji ?? ''];
  return preset?.src ?? '/avatars/lotus.jpg';
}

export const AVATAR_FRAME_STYLES: Record<string, { label: string; emoji: string; ring: string }> = {
  compass: {
    label: 'เข็มทิศ',
    emoji: '🧭',
    ring: 'border-[3px] border-[#11A2FC] ring-2 ring-[#BAE6FD] shadow-[0_2px_0_#0284C7]',
  },
  lotus: {
    label: 'ดอกบัว',
    emoji: '🪷',
    ring: 'border-[3px] border-[#F43F5E] ring-2 ring-[#FECDD3] shadow-[0_2px_0_#BE123C]',
  },
  lantern: {
    label: 'โคมไฟ',
    emoji: '🏮',
    ring: 'border-[3px] border-[#F59E0B] ring-2 ring-[#FDE68A] shadow-[0_2px_0_#B45309]',
  },
  marigold: {
    label: 'ดาวเรือง',
    emoji: '🌼',
    ring: 'border-[3px] border-[#EAB308] ring-2 ring-[#FEF08A] shadow-[0_2px_0_#A16207]',
  },
};

interface AvatarBadgeProps {
  avatarUrl?: string;
  avatarEmoji?: string;
  name?: string;
  sizeClass?: string;
  rankTier?: RankTierKey;
  avatarFrame?: string;
}

export function AvatarBadge({
  avatarUrl,
  avatarEmoji = '🌼',
  name = '',
  sizeClass = 'w-10 h-10 text-xl',
  rankTier,
  avatarFrame,
}: AvatarBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedSrc = resolveAvatarBadgeSrc(avatarUrl, avatarEmoji);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const frameCls =
    avatarFrame && AVATAR_FRAME_STYLES[avatarFrame]
      ? AVATAR_FRAME_STYLES[avatarFrame].ring
      : rankTier
        ? RANK_FRAME_STYLES[rankTier].ring
        : 'border-2 border-[#CBD5E1]';

  if (resolvedSrc && !imgFailed) {
    return (
      <img
        src={resolvedSrc}
        alt={name || PRESET_AVATAR_MAP[avatarEmoji]?.label || 'avatar'}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-2xl object-cover object-top bg-white shrink-0 ${frameCls}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-2xl bg-[#FFFBEB] flex items-center justify-center shrink-0 ${frameCls}`}
    >
      <span>{avatarEmoji || '🌼'}</span>
    </div>
  );
}
