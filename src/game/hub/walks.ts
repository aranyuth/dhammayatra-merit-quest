/** ลานเดินเล่นจัดกลุ่มตามสิ่งในลาน: ฟังก์ชันล้วน หนึ่งลานอยู่กลุ่มเดียว คือสิ่งที่ใหม่ที่สุดในลานนั้น ลานที่ติดป้ายชวนคิดแยกเป็นกลุ่มของตัวเอง */
import { DAYS } from '../content/days.ts';
import { openWalks, recordOf, type CourtRecord } from '../progress.ts';
import { elementsOf } from '../screen/coach.ts';
import type { LevelDef } from '../types.ts';
import type { WalkIdea } from '../contracts.ts';

const introDay = new Map(DAYS.flatMap((d) => (d.introduces ? [[d.introduces, d.day] as const] : [])));

/** ลานที่ไม่มีอะไรนอกจากโคมกับทางเดิน = โคมต่อกัน */
export const ideaOf = (level: LevelDef): WalkIdea =>
  level.think
    ? 'think'
    : (elementsOf(level)
        .filter((el) => introDay.has(el))
        .sort((a, b) => introDay.get(b)! - introDay.get(a)!)[0] ?? 'chain');

export interface WalkGroup {
  idea: WalkIdea;
  walked: number;
  total: number;
  /** เดินครบแล้ว: โคมของกลุ่มติดบนภาพแห่งแสง และไม่ดับอีกแม้มีลานใหม่เพิ่ม */
  lamp: boolean;
}

const walkedOn = (records: readonly CourtRecord[], level: LevelDef) => (recordOf(records, level.id)?.light ?? 0) > 0;

/**
 * โคมติดเมื่อเดินครบทุกลานที่เปิด ณ วันใดวันหนึ่ง (ไล่จากลานที่เปิดก่อน)
 * คำนวณจากผลที่เซิร์ฟเวอร์เก็บ จึงเหมือนกันทุกเครื่อง และเพิ่มได้อย่างเดียว
 */
function lampOf(records: readonly CourtRecord[], walks: readonly LevelDef[]): boolean {
  const oldest = [...walks].reverse();
  const gap = oldest.findIndex((l) => !walkedOn(records, l));
  return gap < 0 || oldest.some((l) => (l.from ?? 0) < (oldest[gap].from ?? 0));
}

/** ชวนคิดอยู่ท้ายสุดเสมอ */
const rank = (idea: WalkIdea) => (idea === 'think' ? 99 : (introDay.get(idea) ?? 0));

/** เฉพาะกลุ่มที่มีลานเปิดแล้ว เรียงตามวันที่สิ่งนั้นเปิดตัว */
export function walkGroups(records: readonly CourtRecord[], openThrough: number): WalkGroup[] {
  const groups = new Map<WalkIdea, LevelDef[]>();
  for (const l of openWalks(openThrough)) groups.set(ideaOf(l), [...(groups.get(ideaOf(l)) ?? []), l]);
  return [...groups]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([idea, walks]) => ({ idea, walked: walks.filter((l) => walkedOn(records, l)).length, total: walks.length, lamp: lampOf(records, walks) }));
}

/** กลุ่มของลานเดินเล่นที่เพิ่งถึงซุ้ม นับลานนี้ด้วยแม้เซิร์ฟเวอร์ยังไม่ตอบ */
export function groupAfter(records: readonly CourtRecord[], openThrough: number, level: LevelDef): WalkGroup | null {
  const walked = walkedOn(records, level) ? records : [...records.filter((r) => r.levelId !== level.id), { levelId: level.id, light: 1 as const, spark: false, petalsLeft: -1 }];
  return walkGroups(walked, openThrough).find((g) => g.idea === ideaOf(level)) ?? null;
}

/** ลานเดินเล่นลานถัดไปของกลุ่ม (null = กลุ่มไหนก็ได้): ที่ยังไม่เคยเดิน แล้วที่ยังไม่ครบ 3 แสง ครบหมดแล้ววนใหม่แบบกลับซ้ายขวา */
export function pickWalk(records: readonly CourtRecord[], openThrough: number, idea: WalkIdea | null, last: string | null): { level: LevelDef; mirrored: boolean } {
  const all = openWalks(openThrough);
  const mine = idea ? all.filter((l) => ideaOf(l) === idea) : all;
  const open = mine.length > 0 ? mine : all;
  // ลานที่เพิ่งเดินจบไม่ขึ้นซ้ำทันที เว้นแต่มีลานเดียว
  const others = open.filter((l) => l.id !== last);
  const level = others.find((l) => !walkedOn(records, l)) ?? others.find((l) => recordOf(records, l.id)!.light < 3);
  if (level) return { level, mirrored: false };
  return { level: open[(open.findIndex((l) => l.id === last) + 1) % open.length], mirrored: true };
}
