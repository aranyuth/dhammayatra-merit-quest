import { levelById, sideGoalOf, type CourtState } from '../progress.ts';

export interface SideCount {
  done: number;
  /** วันแรกที่มีโจทย์แถมรออยู่ (null = ไม่มี) เห็นเฉพาะลานที่ได้ 3 แสงแล้ว */
  waiting: number | null;
}

/** โจทย์แถมที่ทำได้แล้ว นับทุกวัน ไม่มีคะแนนและไม่บอกจำนวนเต็ม */
export function sideCount(state: Pick<CourtState, 'records' | 'openThrough'>): SideCount {
  let done = 0;
  let waiting: number | null = null;
  for (const r of state.records) {
    const level = levelById(r.levelId);
    const side = level && sideGoalOf(level, r);
    if (!side) continue;
    if (side.done) done += 1;
    else if (level.day > 0 && level.day <= state.openThrough) waiting = Math.min(waiting ?? level.day, level.day);
  }
  return { done, waiting };
}
