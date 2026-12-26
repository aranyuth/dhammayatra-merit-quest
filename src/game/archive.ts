/**
 * ผลที่เดินบนผังรุ่นก่อนยังนับเสมอ ใช้ที่เซิร์ฟเวอร์เท่านั้น
 * คนที่เล่นตอนไม่มีเน็ตอาจส่งรอบที่เดินบนผังเก่ามาหลังเราเปลี่ยนลาน: ผังปัจจุบันให้ไม่ครบ ลองผังเก่าของลานเดียวกัน แล้วใช้ผลที่ดีที่สุด
 */
import { OLD_LEVELS } from './content/levels.old.ts';
import { judge } from './engine/rules.ts';
import type { LevelDef, PlayInput } from './types.ts';

export function judgeSaved(level: LevelDef, play: PlayInput, bonusPetals = 0): ReturnType<typeof judge> {
  let best = judge(level, play, bonusPetals);
  // ดอกโพธิ์และโจทย์แถมไม่ขึ้นกับผังที่ให้แสงมากกว่า ได้จากผังไหนก็นับ
  let secretFound = best.ok && best.result.secretFound;
  let side = best.ok && best.result.side === true;
  for (const old of OLD_LEVELS) {
    if (old.id !== level.id) continue;
    const res = judge(old, play, bonusPetals);
    if (!res.ok) continue;
    secretFound ||= res.result.secretFound;
    side ||= res.result.side === true;
    if (!best.ok || res.result.light > best.result.light) best = res;
  }
  return best.ok ? { ok: true, result: { ...best.result, secretFound, side } } : best;
}
