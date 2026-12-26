import type { RankTierKey } from '../types';

/** น้องหมี V-PEACE ชุดประจำแรงค์ (บรีฟ Gemini ข้อ 15.1): 512x512 พื้นใส ทุกภาพจัดวางเท้าระดับเดียวกัน */
export const RANK_BEAR_SRC: Record<RankTierKey, string> = {
  bronze: '/ranks/bear-bronze.webp',
  silver: '/ranks/bear-silver.webp',
  gold: '/ranks/bear-gold.webp',
  platinum: '/ranks/bear-platinum.webp',
  diamond: '/ranks/bear-diamond.webp',
  conqueror: '/ranks/bear-conqueror.webp',
};

export type GuideBearPose = 'wai' | 'present' | 'cheer';

/** ภาพน้องหมีนำทางสูง 720 px กรอบตัวหมีชุดพื้นฐานกว้าง 461 px */
export const GUIDE_BEAR_H = 720;
export const GUIDE_BEAR_BASE_W = 461;

/**
 * น้องหมีนำทาง 3 ท่าในชุดแต่ละแรงค์ (บรีฟข้อ 15.2 และ 15.4)
 * ทุกภาพตัดจากผืน 1024 เดียวกัน เท้าและตัวหมีอยู่ตำแหน่งเดิม แรงค์ที่มีผ้าคลุมหรือปีกกว้างกว่าจึงตัดกว้างขึ้น
 * `w` คือความกว้างภาพ `left` คือระยะจากขอบซ้ายของภาพถึงกรอบตัวหมีชุดพื้นฐาน (หน่วยเดียวกับความสูง 720)
 */
export const GUIDE_BEAR_ART: Record<RankTierKey, { suffix: string; w: number; left: number }> = {
  bronze: { suffix: '', w: 461, left: 0 },
  silver: { suffix: '-silver', w: 461, left: 0 },
  gold: { suffix: '-gold', w: 461, left: 0 },
  platinum: { suffix: '-platinum', w: 494, left: 26.9 },
  diamond: { suffix: '-diamond', w: 665, left: 73.4 },
  conqueror: { suffix: '-conqueror', w: 701, left: 85.7 },
};

export function guideBearSrc(pose: GuideBearPose, tier: RankTierKey | null | undefined): string {
  return `/assets/guide-bear-${pose}${GUIDE_BEAR_ART[tier ?? 'bronze']?.suffix ?? ''}.webp`;
}

/**
 * น้องหมีเดิน 4 ช่องในชุดแต่ละแรงค์ (บรีฟข้อ 15.5) ช่องละ 192 × 192 ทุกแรงค์ตัวหมีและแนวเท้าเท่าชุดพื้นฐาน
 * ผ้าคลุม ปีก และมงกุฎอยู่ในช่องของตัวเอง จึงใช้กรอบสี่เหลี่ยมและแอนิเมชันเดิมได้ทุกแรงค์
 */
export function walkSheetSrc(tier: RankTierKey | null | undefined): string {
  return `/assets/bear-walk-sheet${GUIDE_BEAR_ART[tier ?? 'bronze']?.suffix ?? ''}.webp`;
}

/** แรงค์ล่าสุดของคนที่ล็อกอินบนเครื่องนี้ ให้หน้าโหลดตอนเปิดแอปใส่ชุดเดียวกับในเกม */
export const LAST_TIER_KEY = 'dhammayatra_last_tier_v1';

export function readLastTier(): RankTierKey | null {
  try {
    const v = localStorage.getItem(LAST_TIER_KEY);
    return v && v in GUIDE_BEAR_ART ? (v as RankTierKey) : null;
  } catch {
    return null;
  }
}
