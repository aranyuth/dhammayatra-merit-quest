import type { LevelDef } from '../types.ts';
import { dayProgress, levelsOfDay, lightFootOf, recordOf, sideGoalOf, type CourtRecord, type CourtState } from '../progress.ts';

/** ก้าวเบาของลานหนึ่ง จากผลที่ดีที่สุด (petalsLeft ในบันทึกหักกลีบแถมแล้ว) null = ลานปูกลีบ หรือยังไม่ครบ 3 แสง */
export const leafOf = (level: LevelDef, record: CourtRecord | undefined): 'done' | 'more' | null => (record ? lightFootOf(level, record, 0) : null);

export interface DayMarks {
  leaf: { done: number; total: number };
  side: { done: number; total: number };
  /** ครบ 9 แสง แสงจิ๋ว ก้าวเบา และผีเสื้อทุกลาน */
  full: boolean;
  /** เหตุผลหนึ่งข้อให้กลับไปเล่นลานเดิม ไล่ตามลำดับลาน ในลานเดียวกันผีเสื้อมาก่อน */
  again: { level: LevelDef; why: 'leaf' | 'side' } | null;
}

/** ของที่เก็บได้จากการเล่นลานเดิมอีกรอบ null = วันนี้ยังไม่มีลานที่ครบ 3 แสง ไม่มีดวงบุญ ไม่มีวันหมดอายุ */
export function marksOfDay(state: Pick<CourtState, 'records'>, day: number): DayMarks | null {
  const list = levelsOfDay(day).map((level) => {
    const record = recordOf(state.records, level.id);
    return { level, light: record?.light ?? 0, leaf: leafOf(level, record), side: sideGoalOf(level, record) };
  });
  if (!list.some((c) => c.light === 3)) return null;
  const leaf = { done: list.filter((c) => c.leaf === 'done').length, total: list.filter((c) => c.level.kind !== 'cover').length };
  const side = { done: list.filter((c) => c.side?.done).length, total: list.filter((c) => c.level.side).length };
  const lit = dayProgress(state.records, day);
  const next = list.find((c) => (c.side && !c.side.done) || c.leaf === 'more');
  return {
    leaf,
    side,
    full: lit.light === lit.total && lit.spark && leaf.done === leaf.total && side.done === side.total,
    again: next ? { level: next.level, why: next.side && !next.side.done ? 'side' : 'leaf' } : null,
  };
}

/** จำนวนวันที่เก็บครบทุกอย่าง */
export const fullDays = (state: Pick<CourtState, 'records' | 'openThrough'>): number => Array.from({ length: state.openThrough }, (_, i) => i + 1).filter((d) => marksOfDay(state, d)?.full).length;
