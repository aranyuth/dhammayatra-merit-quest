/** หาแสงจิ๋วแบบค่อย ๆ อนุมาน: บอกว่าใกล้ขึ้นหรือไกลออกไป แล้วบีบพื้นที่ให้แคบเมื่อหยุดฟังมาหลายครั้ง ไม่มีบทลงโทษ */
import { boardOf, dist2 } from '../engine/rules.ts';
import type { LevelDef, PlayState } from '../types.ts';

/** จุดที่หยุดฟังแล้วยังไม่พบ (ช่องของผู้เล่น และระยะกำลังสองถึงแสงจิ๋ว) */
export interface Heard {
  cell: number;
  d: number;
}
/** 1 เงียบ 2 อุ่น 3 อุ่นมาก ขอบเขตเดียวกับคำที่กระดานพูด */
export type Heat = 1 | 2 | 3;

export const heatAt = (d: number): Heat => (d <= 8 ? 3 : d <= 18 ? 2 : 1);

/** ระยะจากคนที่ใกล้กว่า (ตัวเราหรือบัดดี้) null = ลานนี้ไม่มีแสงจิ๋วให้หาแล้ว */
export function distanceToSpark(level: LevelDef, state: PlayState): number | null {
  if (level.secret === undefined || state.secretFound) return null;
  const board = boardOf(level);
  return Math.min(...[state.head, ...state.buddyPath.slice(-1)].map((c) => dist2(board, c, level.secret!)));
}

/** จำจุดใหม่ หยุดซ้ำที่เดิมไม่นับเพิ่ม */
export const hear = (heard: readonly Heard[], now: Heard): Heard[] => (heard.at(-1)?.cell === now.cell ? [...heard] : [...heard.filter((h) => h.cell !== now.cell), now]);

/** ครึ่งไหนของลาน (กลางพอดี = กลาง) */
const side = (at: number, size: number, low: string, mid: string, high: string): string => {
  const c = (size - 1) / 2;
  return at < c ? low : at > c ? high : mid;
};

/** พบไม่เจอ 2 ครั้ง: ครึ่งลาน, 3 ครั้ง: มุมลาน, 4 ครั้งขึ้นไป: บอกแถวเลย */
export function narrowed(level: LevelDef, misses: number): string {
  const w = level.rows[0].length;
  const h = level.rows.length;
  const row = Math.floor(level.secret! / w);
  const across = side(level.secret! % w, w, 'ฝั่งซ้าย', 'ตรงกลาง', 'ฝั่งขวา');
  if (misses >= 4) return `อยู่แถวที่ ${row + 1} จากบน ${across}`;
  const tall = side(row, h, 'ครึ่งบน', 'แถวกลาง', 'ครึ่งล่าง');
  return misses === 3 ? `อยู่${tall}ของลาน ${across}` : `อยู่${tall}ของลาน`;
}

/** ลานนี้ไม่มีให้หา: บอกตรง ๆ และชี้ไปที่ที่มี (บอกแค่ว่าลานอื่น ไม่เฉลยว่าลานไหน) */
export function noSparkText(level: LevelDef, foundToday: boolean): string {
  if (level.day === 0) return level.id.startsWith('s') ? 'ลานลับไม่มีแสงจิ๋วซ่อน ถึงซุ้มก็ได้คำสอน' : 'ลานเดินเล่นไม่มีแสงจิ๋ว ไปหาได้ในลานของแต่ละวัน';
  return foundToday ? 'ลานนี้ไม่มีแสงจิ๋ว ของวันนี้คุณพบแล้ว' : 'ลานนี้ไม่มีแสงจิ๋ว ลองไปฟังในลานอื่นของวันนี้';
}

/** ประโยคหลังหยุดฟัง heard ต้องรวมครั้งล่าสุดแล้ว */
export function sparkText(level: LevelDef, heard: readonly Heard[]): string {
  const now = heard[heard.length - 1];
  const last = heard[heard.length - 2];
  const heat = heatAt(now.d);
  if (!last) {
    const shared = level.rows.some((r) => r.includes('T'));
    if (heat === 3) return shared ? 'อุ่นมาก แสงจิ๋วอยู่ใกล้คุณหรือบัดดี้' : 'อุ่นมาก แสงจิ๋วอยู่ไม่เกิน 2 ช่อง';
    if (heat === 2) return shared ? 'อุ่น แสงจิ๋วอยู่ไม่ไกลจากคุณหรือบัดดี้' : 'อุ่น แสงจิ๋วอยู่ห่าง 3 ถึง 4 ช่อง';
    return 'เงียบ แสงจิ๋วอยู่ไกลจากตรงนี้';
  }
  const trend = now.d < last.d ? 'ใกล้ขึ้นแล้ว' : now.d > last.d ? 'ไกลออกไป' : 'ไกลเท่าเดิม';
  return `${trend} แสงจิ๋ว${narrowed(level, heard.length)}`;
}
