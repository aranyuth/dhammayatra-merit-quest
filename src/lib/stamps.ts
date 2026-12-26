import type { RouteStop } from '../types';

/** ตราประจำวัน 8 แบบตามประเภทงาน (ภาพจาก Gemini, บรีฟ docs/IMAGE_BRIEF_GEMINI.md หัวข้อ 4) */
export const STAMP_TYPES = [
  { key: 'lantern', name: 'จุดประทีป', label: 'ตราจุดประทีป', src: '/assets/stamps/stamp-lantern.webp' },
  { key: 'alms', name: 'ตักบาตร', label: 'ตราตักบาตร', src: '/assets/stamps/stamp-alms.webp' },
  { key: 'rest', name: 'พักใจใส', label: 'ตราวันพักใจใส', src: '/assets/stamps/stamp-rest.webp' },
  { key: 'welcome', name: 'ต้อนรับพระ', label: 'ตราต้อนรับพระ', src: '/assets/stamps/stamp-welcome.webp' },
  { key: 'newyear', name: 'บูชาข้าวพระ', label: 'ตราบูชาข้าวพระ', src: '/assets/stamps/stamp-newyear.webp' },
  { key: 'sanghadana', name: 'สังฆทาน', label: 'ตราถวายสังฆทาน', src: '/assets/stamps/stamp-sanghadana.webp' },
  { key: 'birthday', name: 'ชิตังเม', label: 'ตราชิตังเม', src: '/assets/stamps/stamp-birthday.webp' },
  { key: 'finale', name: 'วันสุดท้าย', label: 'ตราวันสุดท้าย', src: '/assets/stamps/stamp-finale.webp' },
] as const;

export type StampKey = (typeof STAMP_TYPES)[number]['key'];
export interface StampInfo {
  key: StampKey | 'generic';
  name: string;
  label: string;
  src: string;
}

const GENERIC: StampInfo = { key: 'generic', name: 'ตราประทับ', label: 'ตราประทับ', src: '/assets/passport-stamp.webp' };
const BY_KEY = Object.fromEntries(STAMP_TYPES.map((t) => [t.key, t])) as Record<StampKey, StampInfo>;

/** เลือกตราจากคำในชื่อจุด (ลำดับสำคัญ: วันสุดท้ายมีคำว่า "ประทีป" และ "ชิตังเม" ด้วย) */
export function stampFor(stop: RouteStop, lastDay: number): StampInfo {
  const text = `${stop.title} ${stop.landmarkName}`;
  if (stop.dayNumber === lastDay) return BY_KEY.finale;
  if (text.includes('คุณยาย')) return BY_KEY.birthday;
  if (text.includes('สังฆทาน')) return BY_KEY.sanghadana;
  if (text.includes('ข้าวพระ') || text.includes('ปีใหม่')) return BY_KEY.newyear;
  if (text.includes('ตักบาตร')) return BY_KEY.alms;
  if (text.includes('ต้อนรับ')) return BY_KEY.welcome;
  if (text.includes('พัก') || text.includes('ใจใส')) return BY_KEY.rest;
  if (text.includes('ประทีป')) return BY_KEY.lantern;
  return GENERIC;
}

/** เอียงตราแต่ละวันไม่เท่ากันเล็กน้อย ให้เหมือนกดตรายางด้วยมือ */
export const stampTilt = (day: number) => ((day * 37) % 15) - 7;
