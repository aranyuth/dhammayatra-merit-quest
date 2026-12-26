import type { CSSProperties } from 'react';
import type { RankTierKey } from '../types';
import { GUIDE_BEAR_ART, GUIDE_BEAR_BASE_W, GUIDE_BEAR_H, guideBearSrc, type GuideBearPose } from './rankBears';

interface GuideBearProps {
  pose: GuideBearPose;
  tier?: RankTierKey | null;
  /** ความสูงที่แสดง (px) */
  height: number;
  /** ตำแหน่งและเงา ใช้กับกรอบตัวหมีชุดพื้นฐาน ผ้าคลุมหรือปีกของแรงค์สูงยื่นออกนอกกรอบได้ */
  className?: string;
  style?: CSSProperties;
  loading?: 'lazy' | 'eager';
}

/** น้องหมีนำทางในชุดตามแรงค์ ตัวหมีอยู่ตำแหน่งเดิมทุกแรงค์ เปลี่ยนแค่ชุด */
export function GuideBear({ pose, tier, height, className = '', style, loading }: GuideBearProps) {
  const art = GUIDE_BEAR_ART[tier ?? 'bronze'] ?? GUIDE_BEAR_ART.bronze;
  const s = height / GUIDE_BEAR_H;
  const positioned = /\b(absolute|fixed)\b/.test(className);
  const hasDisplay = /(^|\s)(hidden|block|inline-block|flex)(\s|$)/.test(className);
  return (
    <span
      aria-hidden="true"
      className={`${positioned ? '' : 'relative '}${hasDisplay ? '' : 'block '}pointer-events-none select-none ${className}`}
      style={{ width: Math.round(GUIDE_BEAR_BASE_W * s), height, ...style }}
    >
      <img
        src={guideBearSrc(pose, tier)}
        alt=""
        width={art.w}
        height={GUIDE_BEAR_H}
        loading={loading}
        decoding="async"
        draggable={false}
        className="absolute top-0 max-w-none"
        style={{ left: -Math.round(art.left * s), height, width: Math.round(art.w * s) }}
      />
    </span>
  );
}
