/** เหตุผลของแสงบนแผ่นผล: ฟังก์ชันล้วน ไม่เปลี่ยนจำนวนแสงที่เซิร์ฟเวอร์นับ */
import { COVER_SLACK } from '../engine/rules.ts';
import type { LevelDef, PlayGoals, PlayResult } from '../types.ts';

export interface Reason {
  won: boolean;
  text: string;
  /** ข้อนี้ให้กี่แสง */
  lights: 1 | 2;
}

/**
 * ได้แล้วบอกว่าเพราะอะไร ยังไม่ได้บอกแค่ว่าเหลืออีกเท่าไร
 * ลานที่ไม่มีเพื่อนและไม่ได้ให้ปูเต็ม แสงข้อที่สามติดพร้อมกับการถึงซุ้มเสมอ จึงบอกตรง ๆ ว่าถึงซุ้มได้สองแสง
 */
export function reasonsOf(level: LevelDef, goals: PlayGoals, result: PlayResult): Reason[] {
  const lampsLeft = goals.lamps.total - goals.lamps.done;
  const tablesLeft = goals.tables.total - goals.tables.done;
  const friendsLeft = goals.friends.total - goals.friends.done;
  const tilesLeft = goals.cover.total - goals.cover.done;
  const cover = level.kind === 'cover';

  let main: string;
  if (result.main) {
    if (cover) main = goals.lamps.total > 0 ? 'โคมติด ปูทั่วลาน' : 'ปูทั่วลาน';
    else if (goals.tables.total === 0) main = 'โคมติดครบ';
    else main = goals.lamps.total > 0 ? 'โคมและโต๊ะครบ' : 'แวะโต๊ะครบ';
  } else if (lampsLeft > 0) main = `โคมอีก ${lampsLeft} ดวง`;
  else if (tablesLeft > 0) main = `โต๊ะอีก ${tablesLeft} โต๊ะ`;
  else main = `ปูอีก ${tilesLeft - COVER_SLACK} ช่อง`;
  const mainRow: Reason = { won: result.main, text: main, lights: 1 };

  if (!cover && goals.friends.total === 0) return [{ won: result.gate, text: 'ถึงซุ้ม', lights: 2 }, mainRow];

  let extra: string;
  if (cover) extra = result.extra ? 'เต็มทุกช่อง' : `เต็มลาน อีก ${tilesLeft} ช่อง`;
  else extra = result.extra ? 'เพื่อนมาครบ' : `เพื่อนอีก ${friendsLeft} คน`;
  return [{ won: result.gate, text: 'ถึงซุ้ม', lights: 1 }, mainRow, { won: result.extra, text: extra, lights: 1 }];
}
