/**
 * ใบ้จากจุดที่ผู้เล่นยืนอยู่จริง: ค้นหาทางที่ยังได้ครบ 3 แสง ไม่บังคับให้เดินตามคำตอบตัวอย่าง
 * ฟังก์ชันล้วนเหมือน rules.ts จำกัดงานด้วยจำนวนจุดค้น (ไม่ใช้นาฬิกา) ผลจึงเท่ากันทุกเครื่อง
 * ตัวค้นย่อกติกาการเดินเป็น typed array เพื่อความเร็ว ทุกทางที่คืนออกไปต้องผ่าน judge() ก่อนเสมอ
 */
import type { LevelDef, PlayInput } from '../types.ts';
import { BASKET_PETALS, BIG_LAMP_NEED, BUDDY_WALK, WAVE_R2, boardOf, dist2, judge, neighbours, stateOf, toggleSpare, undoOne, undoTo, type Board } from './rules.ts';

export type Hint =
  /** why: goal = จากตรงนี้ทำโจทย์แถมไม่ได้แล้ว, more = ไปซุ้มต่อได้เลย ถอยเฉพาะถ้าอยากได้ครบ 3 แสง */
  | { type: 'back'; index: number; why?: 'goal' | 'more' }
  /** ตั้งโคมตรงนี้ หรือถ้ามีโคมในมือตั้งอยู่แล้ว = เก็บคืน (แตะช่องเดียวกันทั้งสองกรณี) */
  | { type: 'spare'; cell: number }
  /** less = ทางนี้ถึงซุ้มและโคมครบ แต่ไม่ครบ 3 แสง */
  | { type: 'walk'; cells: number[]; less?: boolean }
  | { type: 'still'; cell: number }
  | { type: 'done' };

/**
 * งบจุดค้นต่อการกดหนึ่งครั้ง: จากจุดที่ยืน และรวมตอนไล่ถอย (ราว 3 ไมโครวินาทีต่อจุดบนเครื่องพัฒนา)
 * วัดจากตำแหน่งสุ่ม 37,000 จุดทุกลาน ใช้มากสุดราว 1,600 จุด งบนี้จึงเป็นเพดานกันลานใหม่ที่ค้นยาก
 */
export const HINT_NODES = { here: 6000, total: 12000 };
const FAR = 999;

interface Grid {
  board: Board;
  n: number;
  nb: readonly (readonly number[])[];
  open: Uint8Array;
  buddyOpen: Uint8Array;
  /** ท่าคู่ของแต่ละช่อง (-1 = ไม่ใช่ท่า) */
  pier: Int16Array;
  /** ระยะสั้นสุดถึงซุ้มถ้าลานยังว่าง */
  toGate: Int16Array;
  tables: readonly number[];
  baskets: readonly number[];
  /** ลานบัวและบัวตูม */
  lotus: readonly number[];
  /** พื้นว่างที่ตั้งโคมแล้วช่วยได้: ข้างโคม หรือข้างบัวตูม */
  nearLamp: readonly number[];
}

const grids = new WeakMap<Board, Grid>();

function gridOf(board: Board): Grid {
  const hit = grids.get(board);
  if (hit) return hit;
  const { cells } = board;
  const n = cells.length;
  const at = (chars: string) => cells.flatMap((c, i) => (chars.includes(c) ? [i] : []));
  const nb = cells.map((_, c) => neighbours(board, c));
  const open = Uint8Array.from(cells, (c) => ('#~LD'.includes(c) ? 0 : 1));
  const buddyOpen = Uint8Array.from(cells, (c) => (BUDDY_WALK.includes(c) ? 1 : 0));
  const pier = Int16Array.from(cells, (_, c) => board.pier.get(c) ?? -1);
  const toGate = new Int16Array(n).fill(FAR);
  const queue = [board.gate];
  toGate[board.gate] = 0;
  for (const c of queue) {
    for (const m of nb[c]) {
      if (!open[m] || toGate[m] !== FAR) continue;
      toGate[m] = toGate[c] + 1;
      queue.push(m);
      const p = pier[m];
      // ลงเรือที่ท่าคู่แล้วมาโผล่ตรงนี้โดยไม่เสียกลีบเพิ่ม
      if (p >= 0 && toGate[p] === FAR) {
        toGate[p] = toGate[m];
        queue.push(p);
      }
    }
  }
  const grid: Grid = {
    board,
    n,
    nb,
    open,
    buddyOpen,
    pier,
    toGate,
    tables: at('123'),
    baskets: at('B'),
    lotus: at('OU'),
    nearLamp: cells.flatMap((c, i) => (c === '.' && nb[i].some((m) => 'LDU'.includes(cells[m])) ? [i] : [])),
  };
  grids.set(board, grid);
  return grid;
}

type Outcome = { found: PlayInput } | 'none' | 'capped';

/** ใบ้ไปหาอะไร: ครบ 3 แสง, ครบ 3 แสงและได้โจทย์แถม, หรือแค่ทำงานหลักของลานแล้วถึงซุ้ม */
type Want = 'three' | 'goal' | 'main';

function wins(level: LevelDef, play: PlayInput, bonusPetals: number, want: Want): boolean {
  const r = judge(level, play, bonusPetals);
  if (!r.ok) return false;
  if (want === 'main') return r.result.gate && r.result.main;
  return r.result.light === 3 && (want === 'three' || r.result.side === true);
}

/** ค้นจากท้ายเส้นทาง `from` โดยโคมในมือตั้งไว้ตาม from.spares; skip = ก้าวแรกที่พิสูจน์แล้วว่าไปไม่ถึง */
function search(level: LevelDef, from: PlayInput, bonusPetals: number, skip: number, budget: { left: number }, dead: Set<string>, want: Want = 'three'): Outcome {
  const board = boardOf(level);
  const grid = gridOf(board);
  const { n, nb, open, buddyOpen, pier, toGate, lotus } = grid;
  const { cells, lamps, w, h, gate } = board;
  const cover = level.kind === 'cover';
  const side = want === 'goal' ? level.side : undefined;
  const spot = side?.cell ?? -1;
  const goalFriends = cover || want === 'main' ? 0 : board.friends.length;
  const inHand = (level.spares ?? 0) - from.spares.length;
  const hasBuddy = board.buddyStart >= 0;

  const laid = new Uint8Array(n);
  const block = new Uint8Array(n);
  for (const c of from.spares) block[c] = 1;
  const path: number[] = [];
  const buddyPath: number[] = [];
  const stills: number[] = [];
  /** รัศมีที่กว้างที่สุดที่แต่ละลานบัวเคยแผ่ (0 = ยังไม่แผ่) วงใหญ่คลุมวงเล็กเสมอ */
  const rings = new Uint8Array(lotus.length);
  /**
   * หยุดบนบัวที่ยังตูม แต่ยังมีโคมในมือให้ตั้ง: บานหรือไม่ขึ้นกับที่ตั้งโคมซึ่งเลือกตอนจบ
   * จึงจดทางและวงแสง ณ ตอนนั้นไว้ย้อนตรวจ (ลานมีบัดดี้ไม่ตั้งโคมเพิ่มระหว่างค้น จึงไม่ต้องจด)
   */
  interface Doze {
    k: number;
    size: number;
    laid: Uint8Array;
    rings: Uint8Array;
    key: string;
  }
  const dozes: Doze[] = [];
  const canWake = inHand > 0 && !hasBuddy;
  let petals = level.petals + bonusPetals;
  let friends = 0;
  let tables = 0;
  let buddy = board.buddyStart;
  let unlaid = 0;
  for (const c of board.walkable) if (!block[c]) unlaid += 1;

  const enter = (c: number) => {
    laid[c] = 1;
    unlaid -= 1;
    const ch = cells[c];
    if (ch === 'F') friends += 1;
    else if (ch === 'B') petals += BASKET_PETALS;
    else if (ch === '1' || ch === '2' || ch === '3') tables += 1;
  };
  const leave = (c: number) => {
    laid[c] = 0;
    unlaid += 1;
    const ch = cells[c];
    if (ch === 'F') friends -= 1;
    else if (ch === 'B') petals -= BASKET_PETALS;
    else if (ch === '1' || ch === '2' || ch === '3') tables -= 1;
  };
  /** เดินหนึ่งก้าวตามกติกาเดียวกับ rules.ts */
  const go = (c: number) => {
    const head = path[path.length - 1];
    petals -= 1;
    path.push(c);
    enter(c);
    if (hasBuddy) {
      const dx = (c % w) - (head % w);
      const x = (buddy % w) - dx;
      const y = Math.floor(buddy / w) + (dx === 0 ? Math.sign(c - head) : 0);
      if (x >= 0 && x < w && y >= 0 && y < h) {
        const t = y * w + x;
        if (buddyOpen[t] && !laid[t] && !block[t]) {
          buddy = t;
          buddyPath.push(t);
          enter(t);
        }
      }
    }
    const p = pier[c];
    if (p >= 0 && !laid[p]) {
      path.push(p);
      enter(p);
    }
  };
  /** หยุดนิ่งให้แสงเท่าที่ทำได้ ฟรีและไม่เคยทำให้แย่ลง ตัวที่ไม่จำเป็นตัดออกทีหลัง */
  const still = (always: boolean): boolean => {
    const size = Math.min(friends, WAVE_R2.length - 1) + 1;
    const mark = (c: number) => {
      const k = lotus.indexOf(c);
      if (k < 0 || rings[k] >= size) return false;
      if (cells[c] === 'U') {
        litWith([]);
        if (!nb[c].some((m) => lit[m])) {
          if (!canWake || dozes.some((z) => z.k === k)) return false;
          dozes.push({ k, size, laid: laid.slice(), rings: rings.slice(), key: `${k}:${laidKey()}:${rings.join('')}` });
          return true;
        }
      }
      rings[k] = size;
      return true;
    };
    let gain = false;
    // วงแสงของคนหนึ่งอาจทำให้บัวใต้อีกคนบาน แล้วแผ่ต่อในการหยุดครั้งเดียวกัน
    for (let more = true; more; ) {
      const a = mark(path[path.length - 1]);
      const b = hasBuddy && mark(buddy);
      more = a || b;
      gain ||= more;
    }
    if ((always || gain) && !stills.includes(path.length - 1)) stills.push(path.length - 1);
    return gain;
  };

  const laidKey = () => {
    let lo = 0;
    let hi = 0;
    for (let c = 0; c < n; c += 1) if (laid[c]) c < 30 ? (lo |= 1 << c) : (hi |= 1 << (c - 30));
    return `${lo},${hi}`;
  };

  // ---- แสง
  const touch = new Uint8Array(n);
  const lit = new Uint8Array(n);
  /** ไฟที่ติดจากทางและวงแสงที่ให้มา เมื่อตั้งโคมเพิ่มที่ extra */
  const lightUp = (extra: readonly number[], trail: Uint8Array, waves: Uint8Array): boolean => {
    const all = from.spares.length + extra.length > 0 ? [...lamps, ...from.spares, ...extra] : lamps;
    lit.fill(0);
    for (const l of all) {
      let t = 0;
      for (const m of nb[l]) t += trail[m];
      for (let k = 0; k < lotus.length; k += 1) if (waves[k] && dist2(board, lotus[k], l) <= WAVE_R2[waves[k] - 1]) t += 1;
      touch[l] = t;
    }
    for (let changed = true; changed; ) {
      changed = false;
      for (const l of all) {
        if (lit[l]) continue;
        let t = touch[l];
        for (const m of nb[l]) t += lit[m];
        if (t >= (cells[l] === 'D' ? BIG_LAMP_NEED : 1)) {
          lit[l] = 1;
          changed = true;
        }
      }
    }
    return lamps.every((l) => lit[l]);
  };
  const litWith = (extra: readonly number[]): boolean => {
    if (dozes.length === 0 || extra.length === 0) return lightUp(extra, laid, rings);
    // ไล่ตามเวลา: บัวที่เคยหยุดตอนตูม จะบานทันไหมถ้าโคมชุดนี้ตั้งอยู่ตั้งแต่ต้นทาง
    const woken = new Uint8Array(lotus.length);
    const merged = (base: Uint8Array) => base.map((r, k) => Math.max(r, woken[k]));
    for (const z of dozes) {
      lightUp(extra, z.laid, merged(z.rings));
      if (nb[lotus[z.k]].some((m) => lit[m])) woken[z.k] = z.size;
    }
    return lightUp(extra, laid, merged(rings));
  };

  // ---- โจทย์แถม: ขึ้นกับลำดับเวลา จึงจำไว้ว่าตัดสินไปแล้วหรือยัง (0 ยังไม่ถึง 1 ได้แล้ว 2 พลาดแล้ว)
  let phase = 0;
  let ready = false;
  // ยังเหลือโคมในมือ = จังหวะที่โคมติดยังเปลี่ยนได้ ให้ตัวตัดสินดูตอนจบแทน
  const timed = side !== undefined && side.kind !== 'rest' && side.kind !== 'last' && side.kind !== 'greet' && inHand <= 0;
  /** เลือกได้ว่าจะหยุดบนบัวหรือเดินผ่าน เพราะแสงที่มาก่อนเวลาทำให้พลาดโจทย์ */
  const mayPass = side?.kind === 'early' || side?.kind === 'still-last';
  const moment = (by: 'step' | 'still') => {
    if (!side || phase > 0) return;
    const here = spot >= 0 && laid[spot] === 1;
    if (side.kind === 'greet') {
      if (here) phase = 1;
    } else if (side.kind === 'rest') {
      if (here) phase = 2;
    } else if (side.kind === 'last') {
      if (here && path[path.length - 1] !== spot) phase = 2;
    } else if (timed) {
      litWith([]);
      const all = lamps.every((l) => lit[l]);
      const glow = lamps.some((l) => lit[l]) || from.spares.some((l) => lit[l]);
      if (side.kind === 'wait') phase = here ? (ready ? 1 : 2) : 0;
      else if (side.kind === 'early') phase = here ? 1 : glow ? 2 : 0;
      else if (side.kind === 'still-first' ? glow : all) phase = by === 'still' ? 1 : 2;
      ready = all;
    }
  };

  path.push(board.start);
  enter(board.start);
  if (hasBuddy) {
    buddyPath.push(buddy);
    enter(buddy);
  }
  const stopped = new Set(from.stills);
  if (stopped.has(0)) {
    still(true);
    moment('still');
  }
  while (path.length < from.path.length) {
    go(from.path[path.length]);
    moment('step');
    if (stopped.has(path.length - 1)) {
      still(true);
      moment('still');
    }
  }

  /** โคมในมือที่เหลือควรตั้งตรงไหน (null = ไม่มีที่ตั้งที่ช่วยได้) */
  const place = (): number[] | null => {
    if (litWith([])) return [];
    // มีบัดดี้: การตั้งโคมเปลี่ยนทางเดินย้อนหลังได้ จึงลองเฉพาะที่ตั้งไว้แล้ว
    if (inHand <= 0 || hasBuddy) return null;
    const near = grid.nearLamp.filter((c) => !laid[c] && !block[c] && !(c === spot && side?.kind === 'rest'));
    const cost = (1 + dozes.length) / 4;
    budget.left -= Math.ceil(near.length * cost);
    for (const c of near) if (litWith([c])) return [c];
    if (inHand < 2) return null;
    const free: number[] = [];
    for (let c = 0; c < n; c += 1) if (cells[c] === '.' && !laid[c] && !block[c] && !(c === spot && side?.kind === 'rest')) free.push(c);
    budget.left -= Math.ceil(near.length * free.length * cost);
    for (const c of near) for (const d of free) if (d !== c && litWith([c, d])) return [c, d];
    return null;
  };

  let answer: PlayInput | null = null;
  const finish = () => {
    if (friends < goalFriends || tables < board.tables || (cover && unlaid > 0)) return;
    const extra = place();
    if (!extra) return;
    let play: PlayInput = { path: [...path], stills: [...stills], spares: [...from.spares, ...extra] };
    if (!wins(level, play, bonusPetals, want)) return;
    for (const i of play.stills) {
      if (stopped.has(i)) continue;
      const less = { ...play, stills: play.stills.filter((s) => s !== i) };
      if (wins(level, less, bonusPetals, want)) play = less;
    }
    answer = play;
  };

  // ---- ตัดทาง
  const dist = new Int16Array(n);
  const queue = new Int16Array(n + 2);
  const flood = (head: number) => {
    dist.fill(FAR);
    dist[head] = 0;
    queue[0] = head;
    let end = 1;
    for (let i = 0; i < end; i += 1) {
      const c = queue[i];
      if (c === gate) continue;
      for (const m of nb[c]) {
        if (!open[m] || laid[m] || block[m] || dist[m] !== FAR) continue;
        dist[m] = dist[c] + 1;
        queue[end++] = m;
        const p = pier[m];
        if (p >= 0 && !laid[p] && dist[p] === FAR) {
          dist[p] = dist[m];
          queue[end++] = p;
        }
      }
    }
  };
  const hopeless = (head: number): boolean => {
    flood(head);
    let reach = petals;
    for (const c of grid.baskets) if (!laid[c]) reach += BASKET_PETALS;
    if (dist[gate] > reach) return true;
    for (const t of grid.tables) if (!laid[t] && dist[t] + toGate[t] > reach) return true;
    if (hasBuddy) return false;
    if (spot >= 0 && !laid[spot] && side?.kind !== 'rest' && dist[spot] + toGate[spot] > reach) return true;
    if (goalFriends) for (const f of board.friends) if (!laid[f] && dist[f] + toGate[f] > reach) return true;
    if (cover) {
      for (const c of board.walkable) {
        if (laid[c] || c === gate) continue;
        if (dist[c] === FAR) return true;
        // ช่องที่เข้าได้แต่ออกไม่ได้
        let doors = pier[c] >= 0 && !laid[pier[c]] ? 1 : 0;
        for (const m of nb[c]) if (m === head || (open[m] && !laid[m])) doors += 1;
        if (doors < 2) return true;
      }
    }
    return false;
  };

  const next = new Map<number, number>();
  level.solution.path.forEach((c, i, p) => {
    if (i + 1 < p.length) next.set(c, p[i + 1]);
  });
  const tag = from.spares.join('.');
  let capped = false;

  const visit = (first: boolean) => {
    if (phase === 2) return;
    if (budget.left <= 0) {
      capped = true;
      return;
    }
    budget.left -= 1;
    const head = path[path.length - 1];
    if (head === gate) {
      if (side?.kind !== 'last' || path[path.length - 2] === spot) finish();
      return;
    }
    if (petals < 1 || hopeless(head)) return;
    let key = '';
    if (!first) {
      key = `${laidKey()},${head},${buddy},${petals},${rings.join('')},${tag},${phase}`;
      for (const z of dozes) key += `;${z.key}`;
      if (dead.has(key)) return;
    }
    const want = next.get(head) ?? -1;
    const at = path.length;
    for (let k = -1; k < nb[head].length; k += 1) {
      const c = k < 0 ? want : nb[head][k];
      if (k >= 0 && c === want) continue;
      if (c < 0 || !open[c] || laid[c] || block[c] || !nb[head].includes(c) || (first && c === except)) continue;
      const ch = cells[c];
      if ((ch === '1' || ch === '2' || ch === '3') && Number(ch) !== tables + 1) continue;
      const mate = buddyPath.length;
      const mateAt = buddy;
      const stops = stills.length;
      const naps = dozes.length;
      const seen = lotus.length ? rings.slice() : rings;
      const phaseAt = phase;
      const readyAt = ready;
      go(c);
      moment('step');
      const phaseGo = phase;
      const readyGo = ready;
      // ถึงซุ้มแล้วลานจบทันที บัดดี้ที่ยืนบนบัวก็หยุดนิ่งไม่ทัน
      const rang = lotus.length > 0 && path[path.length - 1] !== gate && still(false);
      if (rang) moment('still');
      visit(false);
      if (rang && mayPass && !answer && !capped) {
        rings.set(seen);
        stills.length = stops;
        dozes.length = naps;
        phase = phaseGo;
        ready = readyGo;
        visit(false);
      }
      phase = phaseAt;
      ready = readyAt;
      while (path.length > at) leave(path.pop()!);
      while (buddyPath.length > mate) leave(buddyPath.pop()!);
      buddy = mateAt;
      petals += 1;
      stills.length = stops;
      if (lotus.length) rings.set(seen);
      dozes.length = naps;
      if (answer || capped) return;
    }
    if (key) dead.add(key);
  };

  // หยุดตรงนี้แล้วได้แสงที่ผู้เล่นข้ามไป: ก้าวเดิมที่เคยไปไม่ถึงอาจไปถึงแล้ว
  let except = skip;
  const stopsAt = stills.length;
  const napsAt = dozes.length;
  const ringsAt = rings.slice();
  const phaseHere = phase;
  const readyHere = ready;
  const rang = lotus.length > 0 && still(false);
  if (rang) {
    except = -1;
    moment('still');
  }
  visit(true);
  if (rang && mayPass && !answer && !capped) {
    rings.set(ringsAt);
    stills.length = stopsAt;
    dozes.length = napsAt;
    phase = phaseHere;
    ready = readyHere;
    visit(true);
  }
  if (answer) return { found: answer };
  return capped ? 'capped' : 'none';
}

const startsWith = (long: readonly number[], short: readonly number[]) => short.every((c, i) => c === long[i]);

/** ก้าวถัดไปบนทาง route ที่ต่อจาก play ได้พอดี */
function follow(level: LevelDef, play: PlayInput, route: PlayInput, bonusPetals: number): Hint {
  const back = play.spares.find((c) => !route.spares.includes(c));
  if (back !== undefined) return { type: 'spare', cell: back };
  const index = play.path.length - 1;
  const missing = route.spares.filter((c) => !play.spares.includes(c));
  if (missing.length > 0) {
    // ยังมีหมอกบังอยู่ก็ยังตั้งไม่ได้ เดินไปให้เห็นก่อน
    const { fog } = stateOf(level, play, bonusPetals);
    const clear = missing.find((c) => !fog.has(c));
    if (clear !== undefined) {
      // บัดดี้เดินทับช่องนั้นไปแล้ว: ถอยถึงจุดล่าสุดที่ยังตั้งได้
      let i = index;
      while (i > 0 && !toggleSpare(level, undoTo(level, play, i), clear, bonusPetals)) i -= 1;
      return i < index ? { type: 'back', index: undoTo(level, play, i).path.length - 1 } : { type: 'spare', cell: clear };
    }
  }
  if (route.stills.includes(index) && !play.stills.includes(index)) return { type: 'still', cell: play.path[index] };
  if (index === route.path.length - 1) return { type: 'done' };
  const nextStill = Math.min(Infinity, ...route.stills.filter((i) => i > index));
  let end = Math.min(index + 5, nextStill + 1);
  // ไม่ตัดกลางเรือ
  if (boardOf(level).pier.get(route.path[end - 1]) === route.path[end] && end - 1 > index) end += 1;
  return { type: 'walk', cells: route.path.slice(index + 1, end) };
}

/** ใบ้แรก: เอาแค่หนึ่งถึงสองก้าวแรกที่ติดกับน้องหมี ปลายทางไกล ๆ เก็บไว้ใบ้ครั้งถัดไป (null = ใบ้นี้ไม่ใช่การเดิน) */
export function nearHint(level: LevelDef, hint: Hint): Hint | null {
  if (hint.type !== 'walk') return null;
  const { pier } = boardOf(level);
  const { cells } = hint;
  // ก้าวที่สองคือท่าเรือ: พาไปให้ถึงอีกฝั่ง ไม่ตัดกลางน้ำ
  const end = pier.get(cells[1]) === cells[2] ? 3 : 2;
  return { type: 'walk', cells: cells.slice(0, end) };
}

/** ชุดโคมที่น่าลอง: ตามที่ตั้งไว้ก่อน แล้วค่อยเก็บคืนทีละดวง */
function lampSets(spares: readonly number[]): number[][] {
  const sets = [[...spares]];
  for (const c of spares) sets.push(spares.filter((s) => s !== c));
  if (spares.length > 1) sets.push([]);
  return sets;
}

/** เดินต่อจาก play ตาม route จนจบ (หยุดที่ผู้เล่นหยุดเองไว้แล้วนับรวม) */
const joined = (play: PlayInput, route: PlayInput): PlayInput => ({ ...route, stills: [...new Set([...play.stills, ...route.stills])].sort((a, b) => a - b) });

/**
 * ช่วยใบ้โดยเคารพทางที่ผู้เล่นเลือกเอง
 * ตรงกับคำตอบตัวอย่าง -> ใบ้ตามนั้น; ไม่ตรง -> ค้นจากจุดที่ยืน; ไม่มีทางแล้ว -> ถอยถึงจุดล่าสุดที่ยังไปต่อได้
 * goal = กำลังทำโจทย์แถม: คำตอบตัวอย่างคือรอบตัวอย่างของโจทย์ และทุกทางต้องได้โจทย์ด้วย
 */
export function hintFor(level: LevelDef, play: PlayInput, bonusPetals = 0, goal = false): Hint {
  if (goal && !level.side) return hintFor(level, play, bonusPetals);
  const sample = goal ? level.side!.play : level.solution;
  const want: Want = goal ? 'goal' : 'three';
  const last = play.path.length - 1;
  const onSample =
    // คำตอบที่ต้องหยุดหลังถึงซุ้มทำตามจริงไม่ได้ ให้ค้นทางที่หยุดก่อนถึงแทน
    !sample.stills.includes(sample.path.length - 1) &&
    startsWith(sample.path, play.path) &&
    play.spares.every((c) => sample.spares.includes(c)) &&
    sample.stills.every((i) => i >= last || play.stills.includes(i)) &&
    (!goal || wins(level, joined(play, sample), bonusPetals, want));
  if (onSample) return follow(level, play, sample, bonusPetals);

  const { gate, pier } = boardOf(level);
  if (play.path[last] === gate && wins(level, play, bonusPetals, want)) return { type: 'done' };

  // โจทย์แถมขึ้นกับจังหวะที่โคมติด จึงลองชุดโคมของรอบตัวอย่างด้วย
  const sets = lampSets(play.spares);
  if (goal && sample.spares.length > 0 && !sets.some((x) => x.length === sample.spares.length && x.every((c) => sample.spares.includes(c)))) sets.splice(1, 0, [...sample.spares]);
  const dead = new Set<string>();
  const total = { left: HINT_NODES.total };
  let tried = new Map<string, number>();
  let capped = false;
  for (let i = last; i >= 0 && !capped; i -= 1) {
    if (i < last && pier.get(play.path[i]) === play.path[i + 1]) continue;
    const at: PlayInput = { path: play.path.slice(0, i + 1), stills: play.stills.filter((s) => s <= i), spares: play.spares };
    if (play.path[i] !== gate) {
      const now = new Map<string, number>();
      for (const spares of sets) {
        const from = { ...at, spares };
        if (spares !== sets[0] && !judge(level, from, bonusPetals).ok) continue;
        const budget = { left: i === last ? Math.min(total.left, HINT_NODES.here) : total.left };
        const before = budget.left;
        const res = search(level, from, bonusPetals, tried.get(spares.join()) ?? -1, budget, dead, want);
        total.left -= before - budget.left;
        if (typeof res === 'object') return i === last ? follow(level, play, res.found, bonusPetals) : retreat(level, play, bonusPetals, i, goal);
        if (res === 'capped') capped = true;
        if (capped) break;
        now.set(spares.join(), play.path[i]);
      }
      tried = now;
    }
  }
  return stored(level, play, bonusPetals, sample, goal);
}

/** หาทางไปซุ้มที่ทำงานหลักของลานครบจากท้าย play (null = ไม่มี หรือลานนี้งานหลักก็คือ 3 แสง) */
function mainRoute(level: LevelDef, play: PlayInput, bonusPetals: number): PlayInput | null {
  if (level.kind === 'cover') return null;
  const res = search(level, play, bonusPetals, -1, { left: HINT_NODES.here }, new Set(), 'main');
  return typeof res === 'object' ? res.found : null;
}

/**
 * ต้องถอยถึง index จึงได้ครบ 3 แสง (หรือได้โจทย์แถม) แต่ถ้าทางไปซุ้มขาดอยู่ ชวนถอยแค่ถึงจุดที่มีทางก่อน
 * การถอยยาวเพื่อ 3 แสงเป็นทางเลือก บอกจำนวนก้าวแล้วให้ผู้เล่นตัดสินใจเอง
 */
function retreat(level: LevelDef, play: PlayInput, bonusPetals: number, index: number, goal: boolean): Hint {
  if (goal) return { type: 'back', index, why: 'goal' };
  const end = deadEnd(level, play, bonusPetals);
  if (!end) return play.path[play.path.length - 1] === boardOf(level).gate ? { type: 'back', index } : { type: 'back', index, why: 'more' };
  if ('lamp' in end) return { type: 'spare', cell: end.lamp };
  let p = play;
  for (let n = 0; n < end.back; n += 1) p = undoOne(level, p);
  return { type: 'back', index: Math.max(index, p.path.length - 1) };
}

/** ใบ้ทางไปซุ้มจากตรงนี้ เมื่อครบ 3 แสงไม่ได้แล้วแต่ยังจบลานได้ (null = ไม่มีทางแบบนั้น) */
export function onward(level: LevelDef, play: PlayInput, bonusPetals = 0): Hint | null {
  const route = mainRoute(level, play, bonusPetals);
  if (!route) return null;
  const hint = follow(level, play, route, bonusPetals);
  return hint.type === 'walk' ? { ...hint, less: true } : hint;
}

/** งบค้นหมดก่อนรู้คำตอบ: กลับไปที่จุดที่ยังตรงกับคำตอบตัวอย่าง (ได้ครบแน่นอน) */
function stored(level: LevelDef, play: PlayInput, bonusPetals: number, sample: PlayInput, goal: boolean): Hint {
  let same = 0;
  while (same < play.path.length && play.path[same] === sample.path[same]) same += 1;
  const skipped = sample.stills.find((i) => i < same && !play.stills.includes(i)) ?? Infinity;
  const index = Math.max(0, Math.min(same - 1, skipped));
  if (index < play.path.length - 1) return retreat(level, play, bonusPetals, index, goal);
  const extra = play.spares.find((c) => !sample.spares.includes(c));
  // เก็บโคมแล้วบัดดี้อาจเดินคนละทาง ถ้าเส้นที่เดินมาใช้ไม่ได้ต้องเริ่มจากต้นทางก่อน
  if (extra !== undefined && index > 0 && !judge(level, { ...play, spares: play.spares.filter((c) => c !== extra) }, bonusPetals).ok) return { type: 'back', index: 0 };
  return follow(level, play, sample, bonusPetals);
}

/** กดถอยกี่ครั้งจึงกลับถึงลำดับ index (ลงเรือนับครั้งเดียว) */
export function stepsBack(level: LevelDef, play: PlayInput, index: number): number {
  let n = 0;
  for (let p = play; p.path.length - 1 > index; p = undoOne(level, p)) n += 1;
  return n;
}

/** จุดค้นสูงสุดของการถามว่า "ยังไปถึงซุ้มได้ไหม" ปกติใช้ไม่กี่จุด งบหมดก่อนรู้ = ถือว่ายังไปได้ */
const GATE_NODES = 200;

/** จากตรงนี้ยังเดินถึงซุ้มได้ไหม โดยไม่สนว่าได้กี่แสง */
function reachesGate(level: LevelDef, play: PlayInput, bonusPetals: number): boolean {
  const board = boardOf(level);
  const { nb, open, pier, toGate, baskets } = gridOf(board);
  const { cells, gate } = board;
  let left = GATE_NODES;
  const walk = (p: PlayInput): boolean => {
    const head = p.path[p.path.length - 1];
    if (head === gate) return true;
    left -= 1;
    if (left <= 0) return true;
    const { laid, petalsLeft, tablesDone } = stateOf(level, p, bonusPetals);
    const free = (c: number) => open[c] === 1 && !laid.has(c) && !p.spares.includes(c);
    // น้ำท่วมจากหมีก่อน: ถูกตัดขาดแล้วก็จบ ไม่ต้องลองเดิน
    const dist = new Map([[head, 0]]);
    const queue = [head];
    for (const c of queue) {
      if (c === gate) break;
      for (const m of nb[c]) {
        if (!free(m) || dist.has(m)) continue;
        dist.set(m, dist.get(c)! + 1);
        queue.push(m);
        const mate = pier[m];
        if (mate >= 0 && !laid.has(mate) && !dist.has(mate)) {
          dist.set(mate, dist.get(m)!);
          queue.push(mate);
        }
      }
    }
    const far = dist.get(gate);
    if (far === undefined || far > petalsLeft + BASKET_PETALS * baskets.filter((c) => !laid.has(c)).length) return false;
    // ไม่มีบัดดี้ โต๊ะ หรือพานมาเกี่ยว: ทางสั้นสุดเดินได้จริงแน่นอน
    if (far <= petalsLeft && board.buddyStart < 0 && tablesDone === board.tables) return true;
    if (petalsLeft < 1) return false;
    const ways = nb[head].filter((c) => free(c) && !('123'.includes(cells[c]) && Number(cells[c]) !== tablesDone + 1));
    return ways.sort((a, b) => toGate[a] - toGate[b]).some((c) => {
      const mate = pier[c];
      return walk({ ...p, path: mate >= 0 && !laid.has(mate) ? [...p.path, c, mate] : [...p.path, c] });
    });
  };
  return walk(play);
}

/** ทางไปซุ้มถูกตัดขาด: กดถอยอย่างน้อย back ครั้งจึงมีทางอีก หรือแค่เก็บโคมในมือที่ช่อง lamp ก็มีทางเลย */
export type DeadEnd = { back: number } | { lamp: number };

/** คำตอบของเส้นทางเดิม: กระดานกับหน้าจอถามเรื่องเดียวกันในจังหวะเดียวกัน (รอบเล่นไม่ถูกแก้ในที่เดิม) */
const asked = new WeakMap<PlayInput, { level: LevelDef; bonus: number; end: DeadEnd | null }>();

/** จากตรงนี้ไม่มีทางไปซุ้มแล้วใช่ไหม (null = ยังมีทาง) */
export function deadEnd(level: LevelDef, play: PlayInput, bonusPetals = 0): DeadEnd | null {
  const hit = asked.get(play);
  if (hit && hit.level === level && hit.bonus === bonusPetals) return hit.end;
  const end = findDeadEnd(level, play, bonusPetals);
  asked.set(play, { level, bonus: bonusPetals, end });
  return end;
}

function findDeadEnd(level: LevelDef, play: PlayInput, bonusPetals: number): DeadEnd | null {
  if (reachesGate(level, play, bonusPetals)) return null;
  for (const lamp of play.spares) {
    const up = toggleSpare(level, play, lamp, bonusPetals);
    if (up && reachesGate(level, up.play, bonusPetals)) return { lamp };
  }
  let n = 0;
  for (let p = play; p.path.length > 1; ) {
    p = undoOne(level, p);
    n += 1;
    if (reachesGate(level, p, bonusPetals)) return { back: n };
  }
  // ถอยจนสุดก็ยังไม่มีทาง = โคมในมือขวางอยู่
  return play.spares.length > 0 ? { lamp: play.spares[play.spares.length - 1] } : null;
}
