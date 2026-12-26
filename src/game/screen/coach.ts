/** ตัวสอนในลาน: เลือกว่าจะสอนอะไร สอนเสร็จเมื่อไร และชี้ช่องไหน (ข้อความหลักอยู่ใน content/days.ts) */
import { thaiDate } from '../api.ts';
import { COACH } from '../content/days.ts';
import { boardOf, isLotus, neighbours, stateOf, type Hint, type Move } from '../engine/rules.ts';
import type { CellChar, DayDef, DayElement, LevelDef, PlayInput, PlayState } from '../types.ts';

const SEEN_KEY = 'dhammayatra_court_seen_v1';
const DEED_KEY = 'dhammayatra_court_deed_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* โหมดส่วนตัว: สอนซ้ำได้ ไม่เสียหาย */
  }
}

export function readSeen(): Set<DayElement> {
  const raw = readJson<unknown>(SEEN_KEY, []);
  return new Set(Array.isArray(raw) ? (raw as DayElement[]) : []);
}

export const writeSeen = (seen: ReadonlySet<DayElement>): void => writeJson(SEEN_KEY, [...seen]);

/** สิ่งที่ลานนี้มี เรียงตามลำดับที่ควรรู้ก่อน ('chain' ขึ้นเองตอนโคมติดทอดแรก ไม่อยู่ในรายการนี้) */
export function elementsOf(level: LevelDef): DayElement[] {
  const cells = level.rows.join('');
  const has = (chars: string) => [...chars].some((c) => cells.includes(c));
  const list: [DayElement, boolean][] = [
    ['path', true],
    ['cover', level.kind === 'cover'],
    ['buddy', has('T')],
    ['mist', (level.mist?.length ?? 0) > 0],
    ['tables', has('123')],
    ['spare', (level.spares ?? 0) > 0],
    ['basket', has('B')],
    ['friend', has('F')],
    ['lotus', level.solution.stills.length > 0 && has('O')],
    ['bud', has('U')],
    ['big-lamp', has('D')],
    ['boat', has('PQ')],
  ];
  return list.filter(([, on]) => on).map(([el]) => el);
}

/** ผู้เล่นทำสิ่งนั้นเองแล้วหรือยัง = สอนจบ */
export function learnedBy(level: LevelDef, move: Move, bonusPetals: number): DayElement[] {
  const { events, state, play } = move;
  const board = boardOf(level);
  const out: DayElement[] = [];
  const saw = (type: Move['events'][number]['type']) => events.some((e) => e.type === type);
  // ลานแรกชี้ทางจนถึงซุ้ม ลานอื่นเดินเป็นแล้วให้สอนสิ่งใหม่ของลานต่อเลย
  if (state.atGate || (level.id !== 't1' && play.path.length > 3)) out.push('path');
  if (saw('wave')) out.push('lotus');
  // บัวบานเองใต้เท้าได้ จึงถือว่าเป็นเมื่อหยุดนิ่งบนดอกที่บานแล้ว
  if (events.some((e) => e.type === 'wave' && board.cells[e.cell] === 'U')) out.push('bud');
  if (saw('friend')) out.push('friend');
  if (saw('basket')) out.push('basket');
  if (saw('table')) out.push('tables');
  if (saw('boat')) out.push('boat');
  if (saw('buddy-step') && play.path.length > 3) out.push('buddy');
  if (play.spares.length > 0) out.push('spare');
  if (level.kind === 'cover' && play.path.length > 5) out.push('cover');
  if (events.some((e) => e.type === 'light' && board.cells[e.cell] === 'D')) out.push('big-lamp');
  if (level.mist && state.fog.size < stateOf(level, { path: [board.start], stills: [], spares: [] }, bonusPetals).fog.size) out.push('mist');
  return out;
}

const headOf = (play: PlayInput) => play.path[play.path.length - 1];

/** ยืนบนลานบัว (หรือบัวตูมที่บานแล้ว) ที่ยังไม่ได้หยุดนิ่ง */
export const waitingOnLotus = (level: LevelDef, play: PlayInput, state: PlayState): boolean =>
  isLotus(level, state, headOf(play)) && !play.stills.includes(play.path.length - 1);

/** บัวที่บานแล้วและยังเดินไปหยุดได้ */
const openBud = (level: LevelDef, state: PlayState): number | undefined =>
  boardOf(level).buds.find((c) => state.blooms.has(c) && (c === state.head || !state.laid.has(c)));

/** บทเรียนที่ต้องบอกเป็นขั้น หรือบอกให้ตรงกับมือจริงบนกระดาน */
export function lessonText(el: DayElement, level: LevelDef, play: PlayInput, state: PlayState): string {
  if (el === 'bud' && openBud(level, state) !== undefined) {
    return openBud(level, state) === state.head ? 'บัวบานแล้ว กดค้างที่น้องหมี หรือแตะปุ่มหยุดนิ่ง' : 'บัวบานแล้ว พาน้องหมีไปหยุดนิ่งบนดอก';
  }
  if (el === 'lotus') return waitingOnLotus(level, play, state) ? 'ถึงลานบัวแล้ว กดค้างที่น้องหมี หรือแตะปุ่มหยุดนิ่ง' : 'พาน้องหมีไปที่ลาน\u2060บัว แตะบัวดูระยะแสงได้';
  if (el === 'spare') return 'แตะโคมในมือ แล้วแตะพื้นที่จะตั้ง';
  return COACH[el];
}

/** ประโยคของวัน: ขึ้นเฉพาะลานที่มีสิ่งใหม่นั้นจริง วันที่ไม่มีสิ่งใหม่ขึ้นที่ลานแรกของวัน */
export function twistFor(level: LevelDef, day: DayDef): string | null {
  const here = day.introduces ? elementsOf(level).includes(day.introduces) : level.slot === 1;
  return here ? day.twist : null;
}

const AREA: Partial<Record<CellChar, string>> = {
  O: 'ลองดูที่ลานบัวก่อน', U: 'ลองดูที่บัวตูมก่อน', F: 'ลองดูที่เพื่อนก่อน', B: 'ลองดูที่พานดอกไม้ก่อน', P: 'ลองดูที่ท่าเรือก่อน', Q: 'ลองดูที่ท่าเรือก่อน',
  '1': 'ลองดูที่โต๊ะก่อน', '2': 'ลองดูที่โต๊ะก่อน', '3': 'ลองดูที่โต๊ะก่อน',
};

export interface HintArea {
  cell: number;
  text: string;
}

/** ใบ้ครั้งแรกของลาน: บอกแค่ว่าควรมองตรงไหน ยังไม่เฉลยทาง (null = ใบ้แบบนี้ไม่ได้เฉลยทางอยู่แล้ว) */
export function hintArea(level: LevelDef, play: PlayInput, hint: Hint, bonusPetals: number): HintArea | null {
  if (hint.type === 'done' || hint.type === 'still') return null;
  if (hint.type === 'back') return { cell: play.path[hint.index], text: 'ลองถอยกลับมาแถวนี้' };
  if (hint.type === 'spare' && play.spares.includes(hint.cell)) return { cell: hint.cell, text: 'ลองดูโคมที่ตั้งไว้ดวงนี้ก่อน' };
  const board = boardOf(level);
  const state = stateOf(level, play, bonusPetals);
  const near = hint.type === 'spare' ? [hint.cell] : hint.cells;
  if (hint.type === 'walk') {
    const thing = near.find((c) => AREA[board.cells[c]] && !state.friendCells.includes(c));
    if (thing !== undefined) return { cell: thing, text: AREA[board.cells[thing]]! };
  }
  const lamp = near.flatMap((c) => neighbours(board, c)).find((c) => 'LD'.includes(board.cells[c]) && !state.lit.has(c));
  const bud = hint.type === 'spare' ? neighbours(board, hint.cell).find((c) => board.cells[c] === 'U' && !state.blooms.has(c)) : undefined;
  if (bud !== undefined) return { cell: bud, text: 'บัวตูมดอกนี้รอโคมข้าง ๆ อยู่' };
  if (hint.type === 'spare') return { cell: lamp ?? hint.cell, text: 'ลองตั้งโคมในมือแถวนี้' };
  if (lamp !== undefined) return { cell: lamp, text: 'ลองดูที่โคมดวงนี้ก่อน' };
  return { cell: near[near.length - 1], text: 'ลองไปทางนี้ดู' };
}

/** ช่องที่นิ้วนำทางควรวิ่งหรือชี้ ชี้เฉพาะช่องที่อยู่ในคำตอบ จะได้ไม่พาไปที่ที่เดินไม่ถึง */
export function cellsFor(el: DayElement, level: LevelDef, play: PlayInput, state: PlayState): number[] | undefined {
  const board = boardOf(level);
  const { path, stills } = level.solution;
  const firstOf = (chars: string) => path.filter((c) => chars.includes(board.cells[c])).slice(0, 1);
  let cells: number[] = [];
  if (el === 'path' || el === 'cover') cells = play.path.length === 1 ? (level.id === 't1' ? path : path.slice(0, 3)) : [];
  else if (el === 'lotus' && waitingOnLotus(level, play, state)) cells = [headOf(play)];
  else if (el === 'lotus') cells = stills.map((i) => path[i]).filter((c) => board.cells[c] === 'O').slice(0, 1);
  else if (el === 'bud') {
    // ชี้โคมข้างบัวก่อน บัวบานแล้วจึงชี้ดอก (ไม่มีโคมข้าง ๆ = ชี้ดอก ไม่เฉลยว่าต้องตั้งโคมตรงไหน)
    const open = openBud(level, state);
    const lamp = board.buds.flatMap((c) => neighbours(board, c)).find((c) => board.lamps.includes(c) && !state.lit.has(c));
    cells = [open ?? lamp ?? board.buds[0]];
  } else if (el === 'friend') cells = firstOf('F');
  else if (el === 'basket') cells = firstOf('B');
  else if (el === 'tables') cells = firstOf('1');
  else if (el === 'boat') cells = firstOf('PQ');
  else if (el === 'big-lamp') cells = board.lamps.filter((c) => board.cells[c] === 'D').slice(0, 1);
  else if (el === 'buddy') cells = [board.buddyStart];
  return cells.length > 0 ? cells : undefined;
}

const LEAF_KEY = 'dhammayatra_court_lightfoot_v1';
/** "ก้าวเบา" ครั้งแรกของเครื่องนี้ ต้องบอกว่าหมายถึงอะไร */
export const leafKnown = (): boolean => readJson<boolean>(LEAF_KEY, false) === true;
export const markLeafKnown = (): void => writeJson(LEAF_KEY, true);

interface DeedShown {
  date: string;
  days: number[];
}

let deedMemory: DeedShown = { date: '', days: [] };

/** คำชวนทำจริงขึ้นวันละครั้ง และวันของเกมเดิมไม่ชวนซ้ำ */
export function deedDue(day: number): boolean {
  const saved = readJson<DeedShown>(DEED_KEY, deedMemory);
  return saved.date !== thaiDate() && !(saved.days ?? []).includes(day);
}

export function markDeedShown(day: number): void {
  const saved = readJson<DeedShown>(DEED_KEY, deedMemory);
  deedMemory = { date: thaiDate(), days: [...new Set([...(saved.days ?? []), day])] };
  writeJson(DEED_KEY, deedMemory);
}
