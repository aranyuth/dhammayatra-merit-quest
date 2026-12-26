/**
 * กติกาของลานแสง: ฟังก์ชันล้วน ไม่มีเวลา ไม่มีสุ่ม ไม่แตะ DOM
 * ใช้ชุดเดียวกันทั้งกระดานเล่น ปุ่มช่วยใบ้ ตัวตรวจด่าน และเซิร์ฟเวอร์ (ตรวจผลจาก PlayInput)
 * ห้ามเขียนกติกาซ้ำที่อื่น ถ้าจะเปลี่ยนตัวเลข เปลี่ยนที่นี่ แล้วสร้างด่านและรันเทสใหม่
 */
import type {
  CellChar,
  GoalCount,
  LevelDef,
  PlayEvent,
  PlayGoals,
  PlayInput,
  PlayResult,
  PlayState,
  SideGoalState,
  StepBlock,
} from '../types.ts';

export const BASKET_PETALS = 3;
/** กลีบเพิ่มต่อลาน เมื่อเช็กอินหน้างานจริงของวันนั้นแล้ว */
export const CHECKIN_PETALS = 3;
/** รัศมีวงแสง (กำลังสอง) ตามจำนวนเพื่อนที่มาด้วย 0, 1, 2, 3 คนขึ้นไป */
export const WAVE_R2 = [4, 5, 9, 13] as const;
/** ระยะเห็น (กำลังสอง) รอบตัว: เปิดหมอก และพบแสงจิ๋วเมื่อหยุดนิ่ง (8 ช่องรอบตัว) */
export const SIGHT_R2 = 2;
export const BIG_LAMP_NEED = 2;
/** พื้นที่บัดดี้เดินเข้าได้ */
export const BUDDY_WALK = '.OUFBS';
/** ลานปูกลีบ: เหลือว่างไม่เกินเท่านี้ถือว่าเต็มลาน */
export const COVER_SLACK = 3;

export interface Board {
  w: number;
  h: number;
  cells: readonly CellChar[];
  start: number;
  gate: number;
  buddyStart: number;
  /** L และ D */
  lamps: readonly number[];
  friends: readonly number[];
  /** บัวตูม */
  buds: readonly number[];
  tables: number;
  /** ท่าเรือ -> ท่าคู่ */
  pier: ReadonlyMap<number, number>;
  /** ช่องที่ต้องปูกลีบในลาน cover */
  walkable: readonly number[];
}

const boardCache = new WeakMap<LevelDef, Board>();

export function boardOf(level: LevelDef): Board {
  const hit = boardCache.get(level);
  if (hit) return hit;
  const h = level.rows.length;
  const w = level.rows[0].length;
  const cells = level.rows.join('').split('') as CellChar[];
  const find = (ch: CellChar) => cells.flatMap((c, i) => (c === ch ? [i] : []));
  const pier = new Map<number, number>();
  for (const ch of ['P', 'Q'] as const) {
    const pair = find(ch);
    if (pair.length === 2) {
      pier.set(pair[0], pair[1]);
      pier.set(pair[1], pair[0]);
    }
  }
  const board: Board = {
    w,
    h,
    cells,
    start: cells.indexOf('S'),
    gate: cells.indexOf('G'),
    buddyStart: cells.indexOf('T'),
    lamps: cells.flatMap((c, i) => (c === 'L' || c === 'D' ? [i] : [])),
    friends: find('F'),
    buds: find('U'),
    tables: cells.filter((c) => c === '1' || c === '2' || c === '3').length,
    pier,
    walkable: cells.flatMap((c, i) => (c === '#' || c === '~' || c === 'L' || c === 'D' ? [] : [i])),
  };
  boardCache.set(level, board);
  return board;
}

export function neighbours(board: Board, cell: number): number[] {
  const x = cell % board.w;
  const out: number[] = [];
  if (cell >= board.w) out.push(cell - board.w);
  if (x < board.w - 1) out.push(cell + 1);
  if (cell < board.w * (board.h - 1)) out.push(cell + board.w);
  if (x > 0) out.push(cell - 1);
  return out;
}

export function dist2(board: Board, a: number, b: number): number {
  const dx = (a % board.w) - (b % board.w);
  const dy = Math.floor(a / board.w) - Math.floor(b / board.w);
  return dx * dx + dy * dy;
}

export function waveRadius2(friends: number): number {
  return WAVE_R2[Math.min(friends, WAVE_R2.length - 1)];
}

export function newPlay(level: LevelDef): PlayInput {
  return { path: [boardOf(level).start], stills: [], spares: [] };
}

interface Sim {
  board: Board;
  spares: Set<number>;
  lit: Set<number>;
  /** จำนวนทางที่แสงเข้าถึงโดยตรง (ก้าว วงแสง) ของแต่ละโคม */
  touch: Map<number, number>;
  /** ลานบัวหนึ่งแห่งให้แสงโคมดวงเดิมได้ครั้งเดียว ถึงจะหยุดซ้ำ (คีย์ = ลานบัว * 100 + โคม) */
  waved: Set<number>;
  /** ลานบัวที่เคยแผ่วงแสง -> รัศมีครั้งล่าสุด */
  rang: Map<number, number>;
  /** บัวที่ให้ทำเป็นไม่แผ่ ใช้แยกภาพก่อนและหลังบัวแผ่เท่านั้น */
  mute: ReadonlySet<number>;
  laid: Set<number>;
  visited: number[];
  buddy: number;
  buddyPath: number[];
  steps: number;
  petals: number;
  friendCells: number[];
  tablesDone: number;
  fog: Set<number>;
  secretFound: boolean;
}

function isLamp(sim: Sim, cell: number): boolean {
  const ch = sim.board.cells[cell];
  return ch === 'L' || ch === 'D' || sim.spares.has(cell);
}

/** บัวตูมบานเมื่อโคมข้าง ๆ ติด จึงรู้ได้จากไฟอย่างเดียว ไม่ต้องจำแยก */
function isOpenBud(board: Board, lit: ReadonlySet<number>, cell: number): boolean {
  return board.cells[cell] === 'U' && neighbours(board, cell).some((n) => lit.has(n));
}

/** ช่องนี้แผ่วงแสงได้ตอนนี้ไหม: ลานบัว หรือบัวตูมที่บานแล้ว */
export function isLotus(level: LevelDef, state: Pick<PlayState, 'lit'>, cell: number): boolean {
  const board = boardOf(level);
  return board.cells[cell] === 'O' || isOpenBud(board, state.lit, cell);
}

/** แสงเดินทอดต่อ: โคมที่ติดกัน (บนล่างซ้ายขวา) รับไฟจากกัน จนไม่มีดวงใหม่ */
function spread(sim: Sim): void {
  const { board, lit, touch } = sim;
  let changed = true;
  while (changed) {
    changed = false;
    for (const cell of [...board.lamps, ...sim.spares]) {
      if (lit.has(cell)) continue;
      let sources = touch.get(cell) ?? 0;
      for (const n of neighbours(board, cell)) if (lit.has(n)) sources += 1;
      if (sources >= (board.cells[cell] === 'D' ? BIG_LAMP_NEED : 1)) {
        lit.add(cell);
        changed = true;
      }
    }
  }
}

function addTouch(sim: Sim, cell: number): void {
  sim.touch.set(cell, (sim.touch.get(cell) ?? 0) + 1);
}

function clearFog(sim: Sim, centre: number, r2: number): void {
  for (const cell of [...sim.fog]) if (dist2(sim.board, centre, cell) <= r2) sim.fog.delete(cell);
}

/** คนเดิน (ผู้เล่นหรือบัดดี้) เข้ามาในช่อง */
function enter(sim: Sim, cell: number, level: LevelDef): void {
  const ch = sim.board.cells[cell];
  sim.laid.add(cell);
  if (ch === 'F') sim.friendCells.push(cell);
  if (ch === 'B') sim.petals += BASKET_PETALS;
  if (ch === '1' || ch === '2' || ch === '3') sim.tablesDone += 1;
  for (const n of neighbours(sim.board, cell)) if (isLamp(sim, n)) addTouch(sim, n);
  if (level.mist) clearFog(sim, cell, SIGHT_R2);
}

function startSim(level: LevelDef, play: PlayInput, bonusPetals: number, mute: ReadonlySet<number>): Sim {
  const board = boardOf(level);
  const sim: Sim = {
    board,
    spares: new Set(play.spares),
    lit: new Set(),
    touch: new Map(),
    waved: new Set(),
    rang: new Map(),
    mute,
    laid: new Set(),
    visited: [],
    buddy: board.buddyStart,
    buddyPath: board.buddyStart >= 0 ? [board.buddyStart] : [],
    steps: 0,
    petals: level.petals + bonusPetals,
    friendCells: [],
    tablesDone: 0,
    fog: new Set(level.mist ?? []),
    secretFound: false,
  };
  sim.visited.push(board.start);
  enter(sim, board.start, level);
  if (board.buddyStart >= 0) enter(sim, board.buddyStart, level);
  spread(sim);
  return sim;
}

/** บัดดี้เดินสะท้อนซ้ายขวา ถ้าไปไม่ได้จะยืนรอ */
function moveBuddy(sim: Sim, from: number, to: number, level: LevelDef): void {
  if (sim.buddy < 0) return;
  const { w, h, cells } = sim.board;
  const dx = (to % w) - (from % w);
  const dy = Math.floor(to / w) - Math.floor(from / w);
  const x = (sim.buddy % w) - dx;
  const y = Math.floor(sim.buddy / w) + dy;
  if (x < 0 || x >= w || y < 0 || y >= h) return;
  const target = y * w + x;
  if (!BUDDY_WALK.includes(cells[target]) || sim.spares.has(target) || sim.laid.has(target)) return;
  sim.buddy = target;
  sim.buddyPath.push(target);
  enter(sim, target, level);
}

function blockOf(sim: Sim, cell: number): StepBlock | null {
  const { board } = sim;
  const head = sim.visited[sim.visited.length - 1];
  if (cell < 0 || cell >= board.cells.length) return 'off-board';
  if (head === board.gate) return 'at-gate';
  if (!neighbours(board, head).includes(cell)) return 'not-adjacent';
  const ch = board.cells[cell];
  if (ch === '#' || ch === '~' || ch === 'L' || ch === 'D' || sim.spares.has(cell)) return 'blocked';
  if (sim.laid.has(cell)) return 'petal-laid';
  if ((ch === '1' || ch === '2' || ch === '3') && Number(ch) !== sim.tablesDone + 1) return 'table-order';
  if (sim.petals - sim.steps < 1) return 'no-petals';
  return null;
}

/** เดินหนึ่งก้าว (รวมขึ้นเรือถ้าเป็นท่า) คืนช่องที่เพิ่มใน path */
function doStep(sim: Sim, cell: number, level: LevelDef): number[] {
  const from = sim.visited[sim.visited.length - 1];
  const added = [cell];
  sim.steps += 1;
  sim.visited.push(cell);
  enter(sim, cell, level);
  moveBuddy(sim, from, cell, level);
  const partner = sim.board.pier.get(cell);
  if (partner !== undefined && !sim.laid.has(partner)) {
    sim.visited.push(partner);
    enter(sim, partner, level);
    added.push(partner);
  }
  spread(sim);
  return added;
}

interface Wave {
  cell: number;
  r2: number;
}

/**
 * หยุดนิ่งที่หัวแถว: ลานบัวแผ่วงแสง และเห็นแสงจิ๋วที่ซ่อนอยู่ใกล้ตัว
 * ถ้าวงแสงทำให้บัวตูมใต้อีกคนบาน บัวดอกนั้นแผ่ต่อในการหยุดครั้งเดียวกัน (onPass = เรียกหลังแต่ละทอด)
 */
function doStill(sim: Sim, level: LevelDef, onPass?: (waves: readonly Wave[]) => void): void {
  let waiting = [sim.visited[sim.visited.length - 1]];
  if (sim.buddy >= 0) waiting.push(sim.buddy);
  if (level.secret !== undefined && waiting.some((c) => dist2(sim.board, c, level.secret!) <= SIGHT_R2)) sim.secretFound = true;
  for (;;) {
    const ready = waiting.filter((c) => !sim.mute.has(c) && (sim.board.cells[c] === 'O' || isOpenBud(sim.board, sim.lit, c)));
    if (ready.length === 0) return;
    waiting = waiting.filter((c) => !ready.includes(c));
    const waves = radiate(sim, level, ready);
    onPass?.(waves);
  }
}

/** ลานบัวแผ่วงแสงพร้อมกัน */
function radiate(sim: Sim, level: LevelDef, spots: readonly number[]): Wave[] {
  const r2 = waveRadius2(sim.friendCells.length);
  for (const cell of spots) {
    sim.rang.set(cell, r2);
    for (const lamp of [...sim.board.lamps, ...sim.spares]) {
      const key = cell * 100 + lamp;
      if (sim.waved.has(key) || dist2(sim.board, cell, lamp) > r2) continue;
      sim.waved.add(key);
      addTouch(sim, lamp);
    }
    if (level.mist) clearFog(sim, cell, r2);
  }
  spread(sim);
  return spots.map((cell) => ({ cell, r2 }));
}

interface RunOk {
  ok: true;
  sim: Sim;
}
interface RunBad {
  ok: false;
  reason: string;
}

const NONE: ReadonlySet<number> = new Set();

/** onMoment = เรียกหลังทุกก้าวและทุกการหยุดนิ่ง ใช้ดูลำดับว่าอะไรเกิดก่อนหลัง */
function run(
  level: LevelDef,
  play: PlayInput,
  bonusPetals: number,
  mute = NONE,
  onMoment?: (sim: Sim, by: 'step' | 'still') => void,
): RunOk | RunBad {
  const board = boardOf(level);
  if (play.path[0] !== board.start) return { ok: false, reason: 'start' };
  const spares = new Set(play.spares);
  if (spares.size !== play.spares.length || spares.size > (level.spares ?? 0)) return { ok: false, reason: 'spares' };
  for (const cell of spares) {
    if (board.cells[cell] !== '.' || play.path.includes(cell)) return { ok: false, reason: 'spares' };
  }
  const stills = new Set(play.stills);
  if (stills.size !== play.stills.length) return { ok: false, reason: 'stills' };
  for (const i of stills) if (!Number.isInteger(i) || i < 0 || i >= play.path.length) return { ok: false, reason: 'stills' };

  const sim = startSim(level, play, bonusPetals, mute);
  onMoment?.(sim, 'step');
  const hold = () => {
    doStill(sim, level);
    onMoment?.(sim, 'still');
  };
  if (stills.has(0)) hold();
  let i = 1;
  while (i < play.path.length) {
    const cell = play.path[i];
    const block = Number.isInteger(cell) ? blockOf(sim, cell) : 'off-board';
    if (block) return { ok: false, reason: block };
    const added = doStep(sim, cell, level);
    // path ต้องมีท่าคู่ต่อท้ายเสมอเมื่อขึ้นเรือ
    for (let k = 1; k < added.length; k += 1) if (play.path[i + k] !== added[k]) return { ok: false, reason: 'boat' };
    i += added.length;
    onMoment?.(sim, 'step');
    if (stills.has(i - 1)) hold();
  }
  return { ok: true, sim };
}

function mustRun(level: LevelDef, play: PlayInput, bonusPetals: number): Sim {
  const res = run(level, play, bonusPetals);
  if (!res.ok) throw new Error(`${level.id}: illegal play (${res.reason})`);
  return res.sim;
}

function toState(level: LevelDef, sim: Sim): PlayState {
  const { board } = sim;
  const head = sim.visited[sim.visited.length - 1];
  const half = new Set<number>();
  for (const cell of board.lamps) {
    if (board.cells[cell] !== 'D' || sim.lit.has(cell)) continue;
    let sources = sim.touch.get(cell) ?? 0;
    for (const n of neighbours(board, cell)) if (sim.lit.has(n)) sources += 1;
    if (sources > 0) half.add(cell);
  }
  return {
    lit: sim.lit,
    half,
    blooms: new Set(board.buds.filter((c) => isOpenBud(board, sim.lit, c))),
    waved: new Set(sim.rang.keys()),
    laid: sim.laid,
    head,
    buddyPath: sim.buddyPath,
    petalsLeft: sim.petals - sim.steps,
    friends: sim.friendCells.length,
    friendCells: sim.friendCells,
    tablesDone: sim.tablesDone,
    fog: sim.fog,
    secretFound: sim.secretFound,
    atGate: head === board.gate,
    waveR2: waveRadius2(sim.friendCells.length),
    uncovered: level.kind === 'cover' ? board.walkable.filter((c) => !sim.laid.has(c)).length : 0,
  };
}

/** ภาพของตอนนี้ ไม่เปลี่ยนตามเมื่อเดินต่อ (เฉพาะส่วนที่ใช้เทียบก่อนและหลัง) */
function snap(level: LevelDef, sim: Sim): PlayState {
  return toState(level, { ...sim, lit: new Set(sim.lit), friendCells: [...sim.friendCells], buddyPath: [...sim.buddyPath] });
}

/** ภาพย่อของแต่ละจังหวะในรอบเล่น (หลังก้าวหรือหลังหยุดนิ่ง) เรียงตามเวลา */
export interface Moment {
  by: 'step' | 'still';
  /** โคมทุกดวงที่ติดแล้ว รวมโคมในมือ */
  glow: number;
  /** โคมบังคับที่ติดแล้ว */
  lit: number;
  /** ช่องที่สนใจถูกปูกลีบแล้ว */
  onCell: boolean;
}

/** ลำดับเหตุการณ์ทั้งรอบ คืน null ถ้าเส้นทางผิดกติกา */
export function momentsOf(level: LevelDef, play: PlayInput, cell = -1, bonusPetals = 0): Moment[] | null {
  const { lamps } = boardOf(level);
  const out: Moment[] = [];
  const res = run(level, play, bonusPetals, NONE, (sim, by) => {
    out.push({
      by,
      glow: sim.lit.size,
      lit: lamps.filter((c) => sim.lit.has(c)).length,
      onCell: sim.laid.has(cell),
    });
  });
  return res.ok ? out : null;
}

/**
 * โจทย์แถมของรอบที่กำลังเล่น (ดูเฉพาะเงื่อนไขของโจทย์ ยังไม่ดูว่าได้ 3 แสงไหม)
 * คืน null ถ้าลานนี้ไม่มีโจทย์แถม หรือเส้นทางผิดกติกา
 */
export function sideGoalState(level: LevelDef, play: PlayInput, bonusPetals = 0): SideGoalState | null {
  const goal = level.side;
  if (!goal) return null;
  const { kind, cell = -1 } = goal;
  const board = boardOf(level);
  const all = board.lamps.length;
  const moments = momentsOf(level, play, cell, bonusPetals);
  if (!moments) return null;
  const atGate = play.path[play.path.length - 1] === board.gate;
  /** สิ่งนี้เกิดครั้งแรกเมื่อไร และก่อนหน้านั้นโคมบังคับติดครบหรือยัง */
  const first = (when: (m: Moment) => boolean) => {
    const i = moments.findIndex(when);
    return i < 0 ? null : { by: moments[i].by, ready: i > 0 && moments[i - 1].lit === all };
  };
  if (kind === 'rest') return first((m) => m.onCell) || play.spares.includes(cell) ? 'broken' : atGate ? 'met' : 'open';
  if (kind === 'last') {
    if (atGate) return play.path[play.path.length - 2] === cell ? 'met' : 'broken';
    if (play.path[play.path.length - 1] === cell) return 'met';
    return first((m) => m.onCell) ? 'broken' : 'open';
  }
  if (kind === 'early') {
    const at = moments.findIndex((m) => m.onCell);
    const dark = at < 0 ? moments : moments.slice(0, at);
    if (dark.some((m) => m.glow > 0)) return 'broken';
    return at >= 0 ? 'met' : atGate ? 'broken' : 'open';
  }
  const hit =
    kind === 'still-first' ? first((m) => m.glow > 0)
    : kind === 'still-last' ? first((m) => m.lit === all)
    : first((m) => m.onCell);
  if (!hit) return atGate ? 'broken' : 'open';
  const good = kind === 'greet' || (kind === 'still-first' || kind === 'still-last' ? hit.by === 'still' : hit.ready);
  return good ? 'met' : 'broken';
}

export function stateOf(level: LevelDef, play: PlayInput, bonusPetals = 0): PlayState {
  return toState(level, mustRun(level, play, bonusPetals));
}

export function checkStep(level: LevelDef, play: PlayInput, cell: number, bonusPetals = 0): StepBlock | null {
  return blockOf(mustRun(level, play, bonusPetals), cell);
}

export function legalSteps(level: LevelDef, play: PlayInput, bonusPetals = 0): number[] {
  const sim = mustRun(level, play, bonusPetals);
  return neighbours(sim.board, sim.visited[sim.visited.length - 1]).filter((c) => blockOf(sim, c) === null);
}

/** เรียงโคมที่เพิ่งติดเป็นทอด ๆ จากจุดที่เกิดเหตุ แล้วตามด้วยบัวตูมที่บานเพราะโคมเหล่านั้น */
function lightEvents(board: Board, before: PlayState, after: PlayState, origins: readonly number[], byDistance: boolean): PlayEvent[] {
  const fresh = [...after.lit].filter((c) => !before.lit.has(c));
  const order = new Map<number, number>();
  const near = (c: number) => Math.min(...origins.map((o) => dist2(board, o, c)));
  let ring = fresh.filter((c) => neighbours(board, c).some((n) => origins.includes(n) || before.lit.has(n)));
  if (byDistance || ring.length === 0) {
    for (const c of fresh) order.set(c, Math.round(Math.sqrt(near(c))) - 1);
  } else {
    let wave = 0;
    while (ring.length > 0) {
      for (const c of ring) order.set(c, wave);
      wave += 1;
      ring = fresh.filter((c) => !order.has(c) && neighbours(board, c).some((n) => order.has(n)));
    }
    for (const c of fresh) if (!order.has(c)) order.set(c, wave);
  }
  const events: PlayEvent[] = fresh
    .map((cell) => ({ type: 'light' as const, cell, wave: Math.max(0, order.get(cell) ?? 0) }))
    .sort((a, b) => a.wave - b.wave || near(a.cell) - near(b.cell));
  for (const cell of after.half) if (!before.half.has(cell)) events.push({ type: 'half-light', cell });
  for (const cell of after.blooms) {
    if (before.blooms.has(cell)) continue;
    const beside = neighbours(board, cell);
    const from = events.find((e) => e.type === 'light' && beside.includes(e.cell)) as { cell: number };
    events.push({ type: 'bloom', cell, from: from.cell });
  }
  return events;
}

export interface Move {
  play: PlayInput;
  state: PlayState;
  events: PlayEvent[];
}

export function step(
  level: LevelDef,
  play: PlayInput,
  cell: number,
  bonusPetals = 0,
): { move: Move; blocked: null } | { move: null; blocked: StepBlock } {
  const sim = mustRun(level, play, bonusPetals);
  const blocked = blockOf(sim, cell);
  if (blocked) return { move: null, blocked };
  const { board } = sim;
  const before = snap(level, sim);
  const added = doStep(sim, cell, level);
  const after = toState(level, sim);
  const next: PlayInput = { ...play, path: [...play.path, ...added] };

  const events: PlayEvent[] = [{ type: 'step', cell, index: play.path.length }];
  if (added.length > 1) events.push({ type: 'boat', from: added[0], to: added[1] });
  const buddyFrom = before.buddyPath[before.buddyPath.length - 1];
  const buddyTo = after.buddyPath[after.buddyPath.length - 1];
  if (board.buddyStart >= 0) {
    events.push(buddyFrom === buddyTo ? { type: 'buddy-wait', cell: buddyTo } : { type: 'buddy-step', from: buddyFrom, to: buddyTo });
  }
  const touched = buddyFrom === buddyTo ? added : [...added, buddyTo];
  for (const c of touched) {
    const ch = board.cells[c];
    if (ch === 'F') events.push({ type: 'friend', cell: c, count: after.friends });
    if (ch === 'B') events.push({ type: 'basket', cell: c, gained: BASKET_PETALS });
    if (ch === '1' || ch === '2' || ch === '3') events.push({ type: 'table', cell: c, order: Number(ch) });
  }
  events.push(...lightEvents(board, before, after, touched, false));
  if (after.atGate) events.push({ type: 'gate', cell: board.gate });
  return { move: { play: next, state: after, events }, blocked: null };
}

/** ถอยกลับไปที่ลำดับ index ใน path (ไม่เสียอะไร) ถ้า index ตกที่ท่าต้นทาง จะถอยไปก่อนขึ้นเรือ */
export function undoTo(level: LevelDef, play: PlayInput, index: number): PlayInput {
  const board = boardOf(level);
  let keep = Math.max(0, Math.min(play.path.length - 1, index));
  if (keep < play.path.length - 1 && keep > 0 && board.pier.get(play.path[keep]) === play.path[keep + 1]) keep -= 1;
  return { path: play.path.slice(0, keep + 1), stills: play.stills.filter((i) => i <= keep), spares: play.spares };
}

export function undoOne(level: LevelDef, play: PlayInput): PlayInput {
  return undoTo(level, play, play.path.length - 2);
}

function waveEvents(board: Board, before: PlayState, after: PlayState, waves: readonly Wave[]): PlayEvent[] {
  return [...waves.map((w) => ({ type: 'wave' as const, ...w })), ...lightEvents(board, before, after, waves.map((w) => w.cell), true)];
}

/** หยุดนิ่งครบวงที่หัวแถว ทำซ้ำที่เดิมไม่มีผลเพิ่ม (คืน events ว่าง) */
export function holdStill(level: LevelDef, play: PlayInput, bonusPetals = 0): Move {
  const index = play.path.length - 1;
  const before = stateOf(level, play, bonusPetals);
  if (play.stills.includes(index)) return { play, state: before, events: [] };
  const next: PlayInput = { ...play, stills: [...play.stills, index] };
  const sim = mustRun(level, play, bonusPetals);
  const events: PlayEvent[] = [];
  let was = before;
  doStill(sim, level, (waves) => {
    const now = snap(level, sim);
    events.push(...waveEvents(sim.board, was, now, waves));
    was = now;
  });
  const after = toState(level, sim);
  if (after.secretFound && !before.secretFound && level.secret !== undefined) events.push({ type: 'secret', cell: level.secret });
  return { play: next, state: after, events };
}

/**
 * ตั้งหรือเก็บโคมในมือ (โคมนับว่าอยู่ตรงนั้นตั้งแต่ต้นทาง) ถ้าเคยหยุดนิ่งบนบัวตูมที่โคมดวงนี้ทำให้บาน บัวจะแผ่แสงทันที
 * คืน null ถ้าวางตรงนั้นไม่ได้หรือโคมหมด
 */
export function toggleSpare(level: LevelDef, play: PlayInput, cell: number, bonusPetals = 0): Move | null {
  const board = boardOf(level);
  const before = stateOf(level, play, bonusPetals);
  const placed = play.spares.includes(cell);
  if (!placed) {
    if (play.spares.length >= (level.spares ?? 0)) return null;
    if (board.cells[cell] !== '.' || before.laid.has(cell) || before.fog.has(cell)) return null;
  }
  const next: PlayInput = { ...play, spares: placed ? play.spares.filter((c) => c !== cell) : [...play.spares, cell] };
  const res = run(level, next, bonusPetals);
  if (!res.ok) return null;
  const state = toState(level, res.sim);
  if (placed) return { play: next, state, events: [] };
  const woken = board.buds.filter((c) => state.waved.has(c) && !before.waved.has(c)).map((c) => ({ cell: c, r2: res.sim.rang.get(c)! }));
  if (woken.length === 0) return { play: next, state, events: lightEvents(board, before, state, [cell], false) };
  const quiet = run(level, next, bonusPetals, new Set(woken.map((w) => w.cell)));
  if (!quiet.ok) return null;
  const mid = toState(level, quiet.sim);
  return { play: next, state, events: [...lightEvents(board, before, mid, [cell], false), ...waveEvents(board, mid, state, woken)] };
}

const count = (done: number, total: number): GoalCount => ({ done, total });

export function goalsOf(level: LevelDef, state: PlayState): PlayGoals {
  const board = boardOf(level);
  const cover = level.kind === 'cover' ? board.walkable.length : 0;
  return {
    lamps: count(board.lamps.filter((c) => state.lit.has(c)).length, board.lamps.length),
    friends: count(state.friends, board.friends.length),
    tables: count(state.tablesDone, board.tables),
    cover: count(cover - state.uncovered, cover),
  };
}

export function resultOf(level: LevelDef, state: PlayState): PlayResult {
  const goals = goalsOf(level, state);
  const gate = state.atGate;
  const main =
    goals.lamps.done === goals.lamps.total &&
    goals.tables.done === goals.tables.total &&
    (level.kind !== 'cover' || state.uncovered <= COVER_SLACK);
  const extra = level.kind === 'cover' ? state.uncovered === 0 : goals.friends.done === goals.friends.total;
  const light = gate ? ((1 + (main ? 1 : 0) + (extra ? 1 : 0)) as 1 | 2 | 3) : 0;
  return { gate, main, extra, light, petalsLeft: state.petalsLeft, secretFound: state.secretFound };
}

/** เซิร์ฟเวอร์ใช้ตัวนี้: ตรวจว่าเดินได้จริงตามกติกา แล้วคำนวณผลใหม่ */
export function judge(
  level: LevelDef,
  play: PlayInput,
  bonusPetals = 0,
): { ok: true; result: PlayResult } | { ok: false; reason: string } {
  const res = run(level, play, bonusPetals);
  if (!res.ok) return res;
  const result = resultOf(level, toState(level, res.sim));
  return { ok: true, result: { ...result, side: result.light === 3 && sideGoalState(level, play, bonusPetals) === 'met' } };
}

/**
 * แตะเพื่อเดิน (ทางเลือกแทนการลาก): คืนรายการช่องที่ต้องเดินเป็นเส้นตรงจากหัวแถวไปยังช่องที่แตะ
 * คืน [] ถ้าไม่ได้อยู่แนวเดียวกันหรือมีอะไรขวาง
 */
export function straightTo(level: LevelDef, play: PlayInput, target: number, bonusPetals = 0): number[] {
  const board = boardOf(level);
  const head = play.path[play.path.length - 1];
  const dx = Math.sign((target % board.w) - (head % board.w));
  const dy = Math.sign(Math.floor(target / board.w) - Math.floor(head / board.w));
  if ((dx === 0) === (dy === 0)) return [];
  const out: number[] = [];
  let cur = play;
  let cell = head;
  while (cell !== target) {
    cell += dx + dy * board.w;
    const res = step(level, cur, cell, bonusPetals);
    if (!res.move) return [];
    out.push(cell);
    cur = res.move.play;
    if (cur.path[cur.path.length - 1] !== cell) break; // ขึ้นเรือแล้วหยุดที่ท่าคู่
  }
  return out;
}

export { hintFor } from './hint.ts';
export type { Hint } from './hint.ts';
