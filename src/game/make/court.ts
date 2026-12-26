/**
 * จัดลานให้เพื่อน: กติกาของลานที่ผู้เล่นจัดเอง ฟังก์ชันล้วน ใช้ร่วมกันทั้งหน้าจัดลานและเซิร์ฟเวอร์
 * การเดินและการตัดสินผลใช้ engine/rules.ts เท่านั้น ที่นี่มีแค่ขนาด ของที่วางได้ และจำนวนกลีบ
 */
import { DAYS } from '../content/days.ts';
import { boardOf, dist2, holdStill, judge, neighbours, newPlay, stateOf, step, type Board } from '../engine/rules.ts';
import { hintFor } from '../engine/hint.ts';
import type { CellChar, DayElement, LevelDef, PlayInput } from '../types.ts';

export const MAKE_W = 5;
export const MAKE_H = 6;
/** เปิดเมื่อรู้จักโคม ลานบัว และเพื่อนครบแล้ว */
export const MAKE_FROM_DAY = 4;
export const MIN_LAMPS = 3;
/** ลานจากเพื่อนที่เดินได้ต่อวัน */
export const WALKS_PER_DAY = 3;
/** กลีบที่เผื่อให้คนเดิน มากกว่าที่คนจัดใช้ */
const SLACK = 2;
/** กลีบตอนคนจัดลองเดินเอง: เดินครบทุกช่องได้พอดี จึงไม่มีวันหมดก่อน */
export const TRIAL_PETALS = MAKE_W * MAKE_H;

/** กลีบเพิ่มเมื่อหมอกคลุมทั้งลาน ให้เดินสำรวจได้ */
const VEIL_SLACK = 4;

export type ToolChar = 'L' | '#' | 'O' | 'F' | '1' | 'B' | 'T' | 'D' | 'P' | '~' | 'U';

export interface MakeTool {
  ch: ToolChar;
  /** ตัวอักษรทั้งหมดในผังที่นับเป็นของชิ้นนี้ */
  chars: string;
  name: string;
  /** ชิ้นนี้ทำอะไร บอกในหน้าของเพิ่มเติม */
  tip: string;
  /** วันที่ผู้เล่นรู้จักของชิ้นนี้แล้ว */
  from: number;
  /** วางได้มากสุดต่อลาน */
  max: number;
}

/** อ่านจากตารางวัน ถ้าวันเปิดตัวเลื่อน ของในถาดเลื่อนตาม */
const knownFrom = (el: DayElement): number => Math.max(MAKE_FROM_DAY, DAYS.find((d) => d.introduces === el)?.day ?? 31);

/** สี่อย่างแรกเป็นของพื้นฐาน ที่เหลือเพิ่มเข้ามาเมื่อถึงวันของมัน เรียงตามวัน */
export const TOOLS: readonly MakeTool[] = [
  { ch: 'L', chars: 'L', name: 'โคม', tip: 'ติดเมื่อเดินผ่านข้าง ๆ', from: MAKE_FROM_DAY, max: 10 },
  { ch: '#', chars: '#', name: 'สวน', tip: 'กั้นทางเดิน', from: MAKE_FROM_DAY, max: 12 },
  { ch: 'O', chars: 'O', name: 'ลานบัว', tip: 'หยุดนิ่งแล้วแสงแผ่', from: knownFrom('lotus'), max: 3 },
  { ch: 'F', chars: 'F', name: 'เพื่อน', tip: 'รับไปด้วย วงแสงกว้างขึ้น', from: knownFrom('friend'), max: 3 },
  { ch: '1', chars: '123', name: 'โต๊ะ', tip: 'แวะตามลำดับ 1 2 3', from: knownFrom('tables'), max: 3 },
  { ch: 'B', chars: 'B', name: 'พานกลีบ', tip: 'แวะแล้วได้กลีบเพิ่ม', from: knownFrom('basket'), max: 2 },
  { ch: 'T', chars: 'T', name: 'บัดดี้', tip: 'เดินสลับซ้ายขวากับเรา', from: knownFrom('buddy'), max: 1 },
  { ch: 'D', chars: 'D', name: 'โคมใหญ่', tip: 'ต้องได้แสงสองทาง', from: knownFrom('big-lamp'), max: 3 },
  { ch: 'P', chars: 'P', name: 'ท่าเรือ', tip: 'วางสองท่า เรือพาข้ามไป', from: knownFrom('boat'), max: 2 },
  { ch: '~', chars: '~', name: 'น้ำ', tip: 'เดินไม่ได้ แต่แสงข้ามได้', from: knownFrom('boat'), max: 12 },
  { ch: 'U', chars: 'U', name: 'บัวตูม', tip: 'บานเมื่อโคมข้าง ๆ ติด', from: knownFrom('bud'), max: 3 },
];

/** หมอกคลุมทั้งลาน: เปิดหรือปิดทั้งผืน ไม่ต้องวางทีละช่อง */
export const VEIL_FROM = knownFrom('mist');

export const toolsOn = (day: number): MakeTool[] => TOOLS.filter((t) => t.from <= day);

const countOf = (rows: readonly string[], chars: string): number => [...rows.join('')].filter((c) => chars.includes(c)).length;
export const toolCount = (rows: readonly string[], tool: MakeTool): number => countOf(rows, tool.chars);

/** ท่าเรือมีข้างเดียว ยังข้ามไม่ได้ */
export const lonePier = (rows: readonly string[]): boolean => countOf(rows, 'P') === 1;

/** จัดผังได้ถูกไหม: ขนาด ตัวอักษร จำนวน และของที่ยังไม่ถึงวัน (ข้อมูลจากภายนอก จึงรับ unknown) */
export function rowsOk(rows: unknown, day: number): rows is string[] {
  if (!Array.isArray(rows) || rows.length !== MAKE_H) return false;
  if (!rows.every((r) => typeof r === 'string' && r.length === MAKE_W)) return false;
  const tools = toolsOn(day);
  const allowed = `.SG${tools.map((t) => t.chars).join('')}`;
  if ([...rows.join('')].some((c) => !allowed.includes(c))) return false;
  if (countOf(rows, 'S') !== 1 || countOf(rows, 'G') !== 1 || lonePier(rows)) return false;
  const tables = [...rows.join('')].filter((c) => '123'.includes(c)).sort().join('');
  if (!'123'.startsWith(tables)) return false;
  return tools.every((t) => toolCount(rows, t) <= t.max) && lampCount(rows) >= MIN_LAMPS;
}

export const lampCount = (rows: readonly string[]): number => countOf(rows, 'LD');

/** วันแรกที่คนเดินรู้จักของทุกชิ้นในลานนี้ */
export const dayNeeded = (rows: readonly string[], veil = false): number =>
  Math.max(MAKE_FROM_DAY, veil ? VEIL_FROM : 0, ...TOOLS.filter((t) => toolCount(rows, t) > 0).map((t) => t.from));

/** หมอกไม่เปลี่ยนกติกาการเดิน แค่บังไว้ เห็นแต่ตัวเองกับซุ้มเหมือนวันหมอกในเกม */
const veilCells = (rows: readonly string[]): number[] => [...rows.join('')].flatMap((c, i) => (c === 'S' || c === 'G' ? [] : [i]));

export const toLevel = (id: string, rows: readonly string[], petals: number, solution: PlayInput = NO_ANSWER, veil = false): LevelDef => ({
  id, day: 0, slot: 0, kind: 'lamps', rows, petals, solution, ...(veil ? { mist: veilCells(rows) } : {}),
});

/** ยังไม่มีคำตอบ: path ว่างไม่ตรงกับทางเดินใด ปุ่มใบ้จึงค้นหาเองทุกครั้ง */
const NO_ANSWER: PlayInput = { path: [], stills: [], spares: [] };

/** กลีบของลาน = น้อยที่สุดที่ทางของคนจัดยังเดินได้ + ที่เผื่อไว้ (null = ทางนั้นไม่ได้ครบ 3 แสง) */
export function petalsFor(rows: readonly string[], proof: PlayInput, veil = false): number | null {
  for (let petals = 1; petals <= TRIAL_PETALS; petals += 1) {
    const res = judge(toLevel('make', rows, petals), proof);
    if (res.ok) return res.result.light === 3 ? petals + SLACK + (veil ? VEIL_SLACK : 0) : null;
  }
  return null;
}

/** ช่องที่ก้าวไปได้จากตรงนี้ พร้อมที่ที่ไปยืนจริง (ขึ้นเรือแล้วโผล่ท่าคู่) */
function moves(board: Board, from: number): { cell: number; land: number }[] {
  return neighbours(board, from)
    .filter((n) => !'#~LD'.includes(board.cells[n]))
    .map((cell) => ({ cell, land: board.pier.get(cell) ?? cell }));
}

/** จำนวนก้าวน้อยสุดจากจุดเริ่มถึงทุกช่อง (-1 = ไปไม่ถึง) */
function fromStart(board: Board): Int16Array {
  const far = new Int16Array(board.cells.length).fill(-1);
  const queue = [board.start];
  far[board.start] = 0;
  for (const c of queue) {
    if (c === board.gate) continue;
    for (const { land } of moves(board, c)) {
      if (far[land] >= 0) continue;
      far[land] = far[c] + 1;
      queue.push(land);
    }
  }
  return far;
}

/** จำนวนก้าวสั้นที่สุดถึงซุ้ม (-1 = มีของขวางหมดทุกทาง) */
export function shortest(rows: readonly string[]): number {
  const board = boardOf(toLevel('make', rows, 1));
  return fromStart(board)[board.gate];
}

/** เดินตรงไปที่ซุ้มโดยไม่ต้องหยุดหรืออ้อมเลยก็ได้ครบ = ให้เพื่อนยังไม่ได้ (ลานเล็ก ทางสั้นสุดมีไม่เกินร้อยกว่าทาง) */
export function tooEasy(rows: readonly string[]): boolean {
  const level = toLevel('make', rows, TRIAL_PETALS);
  const board = boardOf(level);
  const far = fromStart(board);
  const goal = far[board.gate];
  const walk = (path: number[], head: number, n: number): boolean => {
    if (head === board.gate) {
      const res = judge(level, { path, stills: [], spares: [] });
      return res.ok && res.result.light === 3;
    }
    if (n >= goal) return false;
    return moves(board, head).some(({ cell, land }) => far[land] === n + 1 && !path.includes(cell) && !path.includes(land) && walk(cell === land ? [...path, cell] : [...path, cell, land], land, n + 1));
  };
  return goal > 0 && walk([board.start], board.start, 0);
}

/** หาทางที่ได้ครบ 3 แสง ลองกลีบน้อยก่อนเพื่อให้ได้ทางสั้น (null = ค้นในงบที่มีแล้วยังไม่เจอ) */
export function findAnswer(rows: readonly string[], late: () => boolean = () => false): PlayInput | null {
  const near = shortest(rows);
  if (near < 0) return null;
  for (let petals = near; !late(); petals = Math.min(TRIAL_PETALS, petals + 4)) {
    const answer = followHints(toLevel('make', rows, petals));
    if (answer || petals === TRIAL_PETALS) return answer;
  }
  return null;
}

function followHints(level: LevelDef): PlayInput | null {
  let play = newPlay(level);
  for (let guard = 0; guard < 2 * TRIAL_PETALS; guard += 1) {
    const hint = hintFor(level, play);
    if (hint.type === 'done') return play;
    if (hint.type === 'still') play = holdStill(level, play).play;
    else if (hint.type === 'walk' && hint.cells.length > 0) {
      for (const cell of hint.cells) {
        // ขึ้นเรือแล้วเราอยู่ท่าคู่เอง ช่องนั้นไม่ต้องก้าวซ้ำ
        if (cell === play.path[play.path.length - 1]) continue;
        const { move } = step(level, play, cell);
        if (!move) return null;
        play = move.play;
      }
    } else return null;
    // ถึงซุ้มแล้วจบ ผลครบหรือไม่ให้ judge ตัดสิน
    if (stateOf(level, play).atGate) {
      const res = judge(level, play);
      return res.ok && res.result.light === 3 ? play : null;
    }
  }
  return null;
}

/** ชิ้นที่ทำให้ลานเดินไม่ครบ: เอาชิ้นนั้นออกแล้วเดินได้ (null = ติดหลายชิ้นพร้อมกัน หรือหมดเวลาค้น) */
export function troubleCell(rows: readonly string[], late: () => boolean = () => false): number | null {
  const all = [...rows.join('')];
  for (const kinds of ['LDF123', '#~U']) {
    const cell = all.findIndex((c, i) => !late() && kinds.includes(c) && findAnswer(withCell(rows, i, '.'), late) !== null);
    if (cell >= 0) return cell;
  }
  return null;
}

/** เปลี่ยนของหนึ่งช่อง คืนผังใหม่ โต๊ะเรียงเลขต่อกันเสมอ (วางโต๊ะ = ได้เลขถัดไป) */
export function withCell(rows: readonly string[], cell: number, ch: CellChar): string[] {
  const all = [...rows.join('')];
  all[cell] = '.';
  const tables = all.flatMap((c, i) => ('123'.includes(c) ? [i] : [])).sort((a, b) => Number(all[a]) - Number(all[b]));
  tables.forEach((at, i) => (all[at] = String(i + 1)));
  all[cell] = '123'.includes(ch) ? String(Math.min(3, tables.length + 1)) : ch;
  return Array.from({ length: MAKE_H }, (_, y) => all.slice(y * MAKE_W, (y + 1) * MAKE_W).join(''));
}

export interface Advice {
  ch: ToolChar;
  cell: number;
}

/**
 * ของหนึ่งชิ้นที่ควรเติมตรงไหน: โคมยังไม่ครบ = โคม, เดินตรงไปก็ครบ = เพื่อน สวน หรือโคมที่ทำให้ต้องคิด
 * ทุกคำแนะนำผ่านการค้นทางแล้วว่ายังเดินได้ครบและไม่ง่ายเกินไป (null = ไม่มีชิ้นเดียวที่พอ หรือหมดเวลาค้น)
 */
export function advise(rows: readonly string[], late: () => boolean = () => false): Advice | null {
  const kinds: ToolChar[] = lampCount(rows) < MIN_LAMPS ? ['L'] : ['F', '#', 'L'];
  const board = boardOf(toLevel('make', rows, 1));
  // เริ่มจากช่องแถวกลางลาน ของที่อยู่กลางทางเปลี่ยนการเดินได้มากกว่า
  const free = [...rows.join('')]
    .flatMap((c, i) => (c === '.' && i !== board.start - MAKE_W && i !== board.gate + MAKE_W ? [i] : []))
    .sort((a, b) => dist2(board, a, 12) - dist2(board, b, 12) || a - b);
  for (const ch of kinds) {
    const tool = TOOLS.find((t) => t.ch === ch)!;
    if (toolCount(rows, tool) >= tool.max) continue;
    for (const cell of free) {
      if (late()) return null;
      const next = withCell(rows, cell, ch);
      if (shortest(next) > 0 && !tooEasy(next) && findAnswer(next, late)) return { ch, cell };
    }
  }
  return null;
}

/** ต่างจากแบบตั้งต้นที่ใกล้ที่สุดกี่ช่อง (ย้ายของหนึ่งชิ้นนับเป็นสองช่อง) */
export function changesFrom(rows: readonly string[]): number {
  const cells = rows.join('');
  return Math.min(...TEMPLATES.map((t) => [...t.rows.join('')].filter((c, i) => c !== cells[i]).length));
}

/** จัดเพิ่มจากแบบตั้งต้นไม่เกินเท่านี้ ถือว่ายังเหมือนเดิมมาก */
export const FEW_CHANGES = 2;

/**
 * ลานยังเหมือนแบบตั้งต้น: ของหนึ่งชิ้นที่ทำให้เพื่อนได้คิดหรือเดินนานขึ้นมากที่สุดเท่าที่หาทันในเวลา
 * ทุกคำแนะนำค้นทางแล้วว่ายังเดินได้ครบ (null = จัดมามากพอแล้ว หรือหาไม่ทัน)
 */
export function enrich(rows: readonly string[], late: () => boolean = () => false): Advice | null {
  if (changesFrom(rows) > FEW_CHANGES) return null;
  const now = findAnswer(rows, late);
  if (!now) return null;
  const board = boardOf(toLevel('make', rows, 1));
  const onWay = new Set(now.path);
  // เพื่อนกับโคม: ช่องไกลจากทางที่เดินอยู่เปลี่ยนการเดินได้มากกว่า สวน: ต้องกั้นทางเดิมจึงมีผล
  const away = (c: number) => Math.min(...now.path.map((p) => dist2(board, c, p)));
  const free = [...rows.join('')].flatMap((c, i) => (c === '.' ? [i] : [])).sort((a, b) => away(b) - away(a) || a - b);
  const effort = (play: PlayInput) => play.path.length + 3 * play.stills.length;
  let best: Advice | null = null;
  let most = effort(now);
  for (const ch of ['F', '#', 'L'] as const) {
    const tool = TOOLS.find((t) => t.ch === ch)!;
    if (toolCount(rows, tool) >= tool.max) continue;
    for (const cell of free) {
      if (onWay.has(cell) !== (ch === '#')) continue;
      if (late()) return best;
      const next = withCell(rows, cell, ch);
      if (shortest(next) < 0) continue;
      const play = findAnswer(next, late);
      if (play && effort(play) > most) {
        most = effort(play);
        best = { ch, cell };
      }
    }
    if (best) return best;
  }
  return best;
}

/** ความชวนคิดของลาน ใช้คละลานสบายกับลานยากให้คนเดิน (ไม่แสดงเป็นตัวเลข) */
export const weigh = (rows: readonly string[], proof: PlayInput, veil = false): number =>
  proof.path.length + 3 * proof.stills.length + 2 * countOf(rows, 'F123') + 3 * countOf(rows, 'DUP') + 5 * countOf(rows, 'T') + (veil ? 4 : 0);

/* ---------- ดอกไม้ที่คนเดินฝากไว้ ---------- */

export const FLOWERS = ['marigold', 'lotus', 'jasmine'] as const;
export type Flower = (typeof FLOWERS)[number];
export type FlowerCount = Record<Flower, number>;
/** ร่องรอยการเดินบอกเป็นภาพรวมเท่านั้น และต้องมีคนเดินครบเท่านี้ก่อน */
export const GLOW_FROM = 3;

/** ดอกไม้อยู่ช่องไหน: แต่ละชนิดมีช่องประจำของตัวเอง ดอกเก่าจึงไม่ย้ายที่เมื่อมีดอกใหม่ ลานเต็มแล้วเหลือแค่จำนวน */
export function flowersOn(rows: readonly string[], count: FlowerCount): Map<number, Flower> {
  const free = [...rows.join('')].flatMap((c, i) => (c === '.' ? [i] : [])).sort((a, b) => ((a * 17 + 5) % 31) - ((b * 17 + 5) % 31));
  const out = new Map<number, Flower>();
  free.forEach((cell, i) => {
    const kind = FLOWERS[i % FLOWERS.length];
    if (Math.floor(i / FLOWERS.length) < count[kind]) out.set(cell, kind);
  });
  return out;
}

/**
 * ลานที่จัดไว้ครึ่งทาง ให้ทุกคนเริ่มจากของที่มีอยู่แล้ว โคมยังไม่ครบ ผู้จัดจึงได้วางเองเสมอ
 * สี่แบบแรกใช้ของพื้นฐาน แบบต่อ ๆ ไปเปิดเมื่อรู้จักของในแบบนั้นครบ
 */
export const TEMPLATES: readonly { name: string; rows: readonly string[]; veil?: boolean }[] = [
  { name: 'บัวกลางลาน', rows: ['..G..', '.#.#.', 'L.O.L', '.#.#.', '.....', '..S..'] },
  { name: 'สองฟากสวน', rows: ['G....', '.###.', '.L.L.', '..#..', '.....', '....S'] },
  { name: 'ไปรับเพื่อน', rows: ['..G..', 'L...L', '.#O#.', '.....', 'F.#..', '...S.'] },
  { name: 'ทางเลี้ยว', rows: ['L...G', '...#.', '..###', '.##..', '...L.', 'S..#.'] },
  { name: 'สองโต๊ะ', rows: ['..G..', '#...#', '2.L.1', '..#..', 'L....', '..S..'] },
  { name: 'เดินสองคน', rows: ['..G..', 'L...L', '.#.#.', '.....', '.....', '.S.T.'] },
  { name: 'โคมใหญ่กลางสวน', rows: ['..G..', '.#D#.', 'L.O..', '.#.#.', '.....', '..S..'] },
  { name: 'ในม่านหมอก', rows: ['G...L', '.##..', '..O..', '..##.', 'L....', '....S'], veil: true },
  { name: 'ข้ามน้ำ', rows: ['..P.G', '~~L~~', '.....', '.#O#.', 'P...L', '..S..'] },
  { name: 'ปลุกบัว', rows: ['..G..', 'L#.#L', '..U..', '.....', '.#.#.', '..S..'] },
];

export const templatesOn = (day: number) => TEMPLATES.filter((t) => dayNeeded(t.rows, t.veil) <= day);
