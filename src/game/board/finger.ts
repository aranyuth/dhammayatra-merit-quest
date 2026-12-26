/**
 * นิ้วกับหัวแถว: แปลงการลากต่อเนื่องเป็นก้าว ถอย หรือ "ไปไม่ได้" ไม่แตะ DOM จึงตรวจด้วย node ได้
 *
 * ผู้เล่นมักลากต่ำกว่าน้องหมีเพื่อจะมองเห็น นิ้วจึงอยู่คนละแถวกับหมีได้ตลอดทาง
 * แต่ละแกนจำ "ที่ประจำ" ของนิ้วเทียบกับหมี (base) ซึ่งตามนิ้วช้า ๆ เฉพาะตอนลากในอีกแกน
 * จะเปลี่ยนแถวเมื่อเข้าช่องข้าง ๆ แล้ว และขยับออกจากที่ประจำชัดเจนเท่านั้น
 */
import { boardOf, neighbours, step, straightTo, undoTo, type Board } from '../engine/rules.ts';
import type { LevelDef, PlayInput } from '../types.ts';
import { cellAt, centreOf, type Pt } from './geometry.ts';
import { glide } from './route.ts';

/** ระยะจากกลางช่องหมีถึงจุดที่นับว่าเข้าช่องข้าง ๆ (เลยเส้น 0.12 กันนิ้วสั่นที่รอยต่อ) */
const ENTER = 0.62;
/** ต้องขยับออกจากที่ประจำอีกเท่านี้จึงเปลี่ยนแถว มากกว่ามือสั่น 14 px บนช่องเล็กสุด */
const CLEAR = 0.42;
/** ที่ประจำไกลสุด: เลยกว่านี้นิ้วตั้งใจอยู่แถวข้าง ๆ แล้ว */
const BASE_MAX = 0.62;
/** ถึงกลางช่องข้าง ๆ แล้ว = ตั้งใจแน่ */
const FULL = 1.08;
/** วางนิ้วห่างหมีไม่เกินนี้แล้วลาก = จับหมี (แตะเฉย ๆ ยังเป็นการแตะช่องนั้น) */
const NEAR = 0.85;
/** ลากกี่ช่องที่ประจำจึงตามนิ้วทัน: แรกจับยังหาที่อยู่จึงตามไว แล้วนิ่งขึ้นเมื่อลากมาไกล */
const SETTLE = [0.7, 2.5] as const;
const SAMPLE = 0.07;
const INSET = 0.12;

export interface FingerHost {
  level: LevelDef;
  bonus(): number;
  play(): PlayInput;
  /** เดินหนึ่งก้าว ถ้าไม่ได้ให้ตอบผู้เล่นเอง แล้วคืน false */
  walk(cell: number): boolean;
  back(next: PlayInput): void;
  /** ช่องทแยงที่ไปไม่ได้: ตอบแบบเดียวกับก้าวที่ไปไม่ได้ (via = ช่องมุมที่จะเดินผ่าน) */
  refuse(cell: number, via: number): void;
  /** นิ้วไปต่อแล้วหมีตามไม่ได้: ตอบครั้งเดียวต่อที่ (cell = สิ่งที่ขวาง, EDGE = สุดลาน, FAR = นิ้วไปไกลกว่าที่จะเดินตรงถึง) */
  bump(cell: number, dir: Pt): void;
}

export const EDGE = -1;
export const FAR = -2;
/** นิ้วต้องลากออกนอกลานจริงเท่านี้ (ช่อง) จึงบอกว่าสุดลาน ลากต่ำกว่าแถวล่างเพื่อมองเห็นไม่นับ */
const PUSH = 0.4;
/** ทางอ้อมสั้นสุดที่ยอมเดินให้ (ก้าว) */
const DETOUR = 4;
/** ลากสั้นแค่ไหน (ช่อง) ยังนับว่าตั้งใจไปทางนั้น */
const SHORT = 0.3;

const stops = (ch: string) => '#~LD'.includes(ch);
const pull = (v: number) => Math.max(-BASE_MAX, Math.min(BASE_MAX, v));

/** นิ้วห่างหมี r ช่อง ที่ประจำ base: หมายถึงช่องที่เท่าไรนับจากหมี */
function snap(r: number, base: number): number {
  const s = Math.sign(r);
  const b = base * s;
  // ประจำอยู่ฝั่งนี้ = ต้องขยับออกชัด ๆ, ประจำอยู่ฝั่งตรงข้าม = ขยับข้ามมาก็ชัดแล้ว
  const line = b >= 0 ? Math.max(ENTER, Math.min(b + CLEAR, Math.max(FULL, b + 0.15))) : ENTER - Math.max(0, -b - 0.18);
  const d = Math.abs(r);
  return d <= line ? 0 : s * Math.max(1, Math.floor(d - Math.max(0, pull(b)) + 0.5 - INSET));
}

export class Finger {
  last: Pt;
  /** จับน้องหมีอยู่จริงหรือยัง */
  engaged: boolean;
  /** การลากนี้ทำอะไรไปแล้ว ยกนิ้วไม่นับเป็นแตะ */
  moved = false;
  /** ขึ้นเรือไปแล้ว นิ้วยังอยู่ฝั่งเดิม */
  private shore: Pt | null = null;
  private readonly from: Pt;
  private readonly near: boolean;
  private readonly board: Board;
  private readonly host: FingerHost;
  readonly origin: number;
  private bx = 0;
  private by = 0;
  private gone = 0;
  /** นิ้วเอนไปทางนอน (+) หรือตั้ง (-) มากกว่ากัน ตั้งแต่ออกจากช่องนี้ */
  private lean = 0;
  /** ช่องที่ตอบไปแล้ว ไม่ตอบซ้ำจนกว่านิ้วจะไปช่องอื่น */
  private seen = -1;
  private raw = -1;
  /** นิ้วอยู่ตรงไหนตอนหมีมาถึงช่องนี้ */
  private mark: Pt;
  /** ที่ที่ตอบไปแล้วจากช่องนี้ */
  private told = new Set<number>();

  /** onBear = แตะโดนตัวน้องหมีที่วาดเลยช่องออกมา */
  constructor(host: FingerHost, at: Pt, origin: number, onBear: boolean) {
    this.host = host;
    this.origin = origin;
    this.board = boardOf(host.level);
    this.last = this.from = this.mark = at;
    const r = this.offset(at);
    this.engaged = onBear || origin === this.head();
    this.near = !this.engaged && Math.abs(r.x) <= NEAR && Math.abs(r.y) <= NEAR;
    this.bx = r.x;
    this.by = r.y;
  }

  private head(): number {
    const { path } = this.host.play();
    return path[path.length - 1];
  }

  private offset(p: Pt): Pt {
    const c = centreOf(this.board.w, this.head());
    return { x: p.x - c.x, y: p.y - c.y };
  }

  /**
   * ยกนิ้วแล้วแต่ยังไม่ได้ตอบอะไรเลย: ลากสั้น ๆ เข้าหาโคมหรือพุ่มไม้ที่ติดกัน ไม่ถึงช่องนั้น
   * ตอบครั้งเดียวตอนยก (ช่องที่เดินได้ไม่เดินให้ เพราะนิ้วยังไปไม่ถึง) คืน true ถ้าตอบแล้ว
   */
  release(): boolean {
    if (this.moved || !this.engaged || this.shore) return false;
    const x = this.last.x - this.from.x;
    const y = this.last.y - this.from.y;
    const flat = Math.abs(x) > Math.abs(y);
    if (Math.max(Math.abs(x), Math.abs(y)) < SHORT || Math.min(Math.abs(x), Math.abs(y)) > 0.7 * Math.max(Math.abs(x), Math.abs(y))) return false;
    const h = this.head();
    const { board, host } = this;
    if (h === board.gate) return false;
    const t = h + (flat ? Math.sign(x) : Math.sign(y) * board.w);
    // ช่องที่เพิ่งเดินมา = ท่าถอย ไม่ใช่ทางตัน
    if (host.play().path.slice(-3).includes(t)) return false;
    if (!neighbours(board, h).includes(t) || step(host.level, host.play(), t, host.bonus()).move) return false;
    this.moved = true;
    host.walk(t);
    return true;
  }

  /** ปุ่มข้างนอกเปลี่ยนเส้นทาง: ต้องจับน้องหมีใหม่ */
  drop(): void {
    this.engaged = false;
    this.shore = null;
  }

  /** ไม่ได้ลากไปไหน: ยกนิ้วนับเป็นแตะ (วางใกล้หมีแล้วเริ่มลาก ไม่ใช่การแตะช่องข้าง ๆ) */
  get tapped(): boolean {
    return !this.moved && !(this.near && Math.hypot(this.last.x - this.from.x, this.last.y - this.from.y) > 0.3);
  }

  /** นิ้วยังอยู่กับน้องหมี (ใช้กับการหยุดนิ่ง) */
  atHead(): boolean {
    if (!this.engaged || this.shore) return false;
    const r = this.offset(this.last);
    return snap(r.x, this.bx) === 0 && snap(r.y, this.by) === 0;
  }

  move(to: Pt): void {
    const { last } = this;
    if (!this.engaged && this.near && !this.moved && Math.hypot(to.x - this.from.x, to.y - this.from.y) >= 0.16) this.engaged = true;
    const far = Math.hypot(to.x - last.x, to.y - last.y);
    if (far < 1.2 || !this.leap(to)) {
      const n = Math.max(1, Math.ceil(far / SAMPLE));
      const dx = (to.x - last.x) / n;
      const dy = (to.y - last.y) / n;
      for (let i = 1; i <= n; i += 1) {
        const at = { x: last.x + dx * i, y: last.y + dy * i };
        if (this.engaged && !this.shore) this.follow(at, dx, dy);
        else this.visit(at);
      }
    }
    this.last = to;
  }

  /** ยังไม่ได้จับหมี หรือนิ้วค้างอีกฝั่งของเรือ: ดูแค่ช่องที่นิ้วอยู่ */
  private visit(at: Pt): void {
    const off = this.shore ?? { x: 0, y: 0 };
    const c = cellAt(this.board.w, this.board.h, { x: at.x - off.x, y: at.y - off.y }, INSET);
    if (c < 0 || c === this.raw) return;
    this.raw = c;
    if (this.shore) {
      const { path } = this.host.play();
      // ลากกลับช่องก่อนขึ้นเรือ = ถอยลงจากเรือ
      if (c === path[path.length - 3]) this.host.back(undoTo(this.host.level, this.host.play(), path.length - 3));
      else if (c !== this.head()) return;
      this.shore = null;
      this.rebase(at);
      return;
    }
    if (!this.moved && c === this.origin) return;
    if (!this.moved) {
      this.moved = true;
      this.grab();
    }
    if (c === this.head()) this.engaged = true;
    if (!this.engaged || this.shore) return;
    this.rebase(at);
    this.follow(at, 0, 0);
  }

  /** เริ่มลากจากช่องอื่น: จับเส้นเดิมกลางทาง หรือเรียกน้องหมีมาช่องข้าง ๆ */
  private grab(): void {
    const { host, origin } = this;
    const p = host.play();
    const i = p.path.indexOf(origin);
    if (i >= 0) {
      host.back(undoTo(host.level, p, i));
      this.engaged = this.head() === origin;
      return;
    }
    if (!neighbours(this.board, this.head()).includes(origin)) return;
    if (step(host.level, p, origin, host.bonus()).move && host.walk(origin)) {
      this.engaged = true;
      if (this.head() !== origin) this.shore = { x: 0, y: 0 };
    }
  }

  private rebase(at: Pt): void {
    const r = this.offset(at);
    this.bx = pull(r.x);
    this.by = pull(r.y);
    this.arrived(at);
  }

  private arrived(at: Pt): void {
    this.lean = 0;
    this.seen = -1;
    this.mark = at;
    this.told.clear();
  }

  private follow(at: Pt, dx: number, dy: number): void {
    let r = this.offset(at);
    const far = Math.hypot(dx, dy);
    this.gone += far;
    const slow = Math.min(SETTLE[1], SETTLE[0] + this.gone);
    this.by += (pull(r.y) - this.by) * (1 - Math.exp(-Math.abs(dx) / slow));
    this.bx += (pull(r.x) - this.bx) * (1 - Math.exp(-Math.abs(dy) / slow));
    this.lean += (Math.abs(r.x) - Math.abs(r.y)) * far;
    for (let k = 0; k < 4 && this.engaged && !this.shore; k += 1) {
      const h = this.head();
      this.aim(r, at);
      if (this.head() === h) return;
      // ที่ประจำไม่เปลี่ยนตามก้าว: ลากต่ำกว่าหมีครึ่งช่องก็ได้ทางเดิมทุกโค้ง
      r = this.offset(at);
      this.arrived(at);
    }
  }

  /** ช่องที่นิ้วหมายถึง นับจากหมี: เลยขอบลานไปไม่เกินหนึ่งช่องยังนับเป็นแถวริม */
  private point(r: Pt): Pt | null {
    const { w, h } = this.board;
    const c = centreOf(w, this.head());
    const p = { x: c.x + r.x, y: c.y + r.y };
    if (p.x < -1 || p.y < -1 || p.x > w + 1 || p.y > h + 1) return null;
    const at = (v: number, o: number, n: number) => Math.max(0, Math.min(n - 1, v - 0.5 + o)) - (v - 0.5);
    return { x: at(c.x, snap(r.x, this.bx), w), y: at(c.y, snap(r.y, this.by), h) };
  }

  private bump(cell: number, dir: Pt): void {
    this.moved = true;
    if (this.told.has(cell)) return;
    this.told.add(cell);
    this.host.bump(cell, dir);
  }

  /** นิ้วลากออกนอกลานไปทางไหน (ไม่ใช่แค่ลากเยื้องอยู่ริมลาน) */
  private off(r: Pt, at: Pt): Pt | null {
    const { w, h } = this.board;
    const c = centreOf(w, this.head());
    const gx = at.x - this.mark.x;
    const gy = at.y - this.mark.y;
    const out = (v: number, n: number, p: number, go: number) => {
      const s = Math.sign(p);
      return (s < 0 ? v < 1 : v > n - 1) && Math.abs(p) > 0.9 && go * s >= PUSH ? s : 0;
    };
    let x = out(c.x, w, r.x, gx);
    let y = out(c.y, h, r.y, gy);
    // ออกทั้งสองทางพร้อมกัน = มุมลาน ออกทางเดียวต้องเป็นทางที่นิ้วตั้งใจไป
    if (!x || !y) {
      if (Math.abs(gx) <= 1.5 * Math.abs(gy)) x = 0;
      if (Math.abs(gy) <= 1.5 * Math.abs(gx)) y = 0;
    }
    return x || y ? { x, y } : null;
  }

  /** ทางเดินไปช่องใต้นิ้ว (ห่าง o) ที่มีอยู่ทางเดียว ไม่ผ่านซุ้ม ท่าเรือ หรือโต๊ะ (มีหลายทางหรือไม่มี = []) */
  private only(p: PlayInput, o: Pt): number[] {
    if (!o.x || !o.y || Math.abs(o.x) + Math.abs(o.y) > DETOUR) return [];
    const { host, board } = this;
    const h = this.head();
    const tx = (h % board.w) + o.x;
    const ty = Math.floor(h / board.w) + o.y;
    if (tx < 0 || ty < 0 || tx >= board.w || ty >= board.h) return [];
    const found: number[][] = [];
    const go = (cur: PlayInput, c: number, x: number, y: number, way: number[]) => {
      if (!x && !y) found.push(way);
      for (const [mx, my] of [[Math.sign(x), 0], [0, Math.sign(y)]]) {
        if ((!mx && !my) || found.length > 1) continue;
        const next = c + mx + my * board.w;
        if ('GPQ123'.includes(board.cells[next])) continue;
        const { move } = step(host.level, cur, next, host.bonus());
        if (move) go(move.play, next, x - mx, y - my, [...way, next]);
      }
    };
    go(p, h, o.x, o.y, []);
    return found.length === 1 ? found[0] : [];
  }

  private aim(r: Pt, at: Pt): void {
    const { host, board } = this;
    const h = this.head();
    if (h !== board.gate) {
      const off = this.off(r, at);
      if (off) this.bump(EDGE, off);
    }
    const o = this.point(r);
    if (!o) {
      // เลยขอบไปเกินหนึ่งช่องแล้ว
      const { w, h: rows } = board;
      const past = (v: number, n: number) => (v < -1 ? -1 : v > n + 1 ? 1 : 0);
      if (h !== board.gate) this.bump(EDGE, { x: past(at.x, w), y: past(at.y, rows) });
      return;
    }
    if (o.x === 0 && o.y === 0) {
      // สั่นอยู่ตรงเส้นของช่องที่เพิ่งตอบว่าไปไม่ได้: ไม่ตอบซ้ำรัว ๆ
      const sx = (this.seen % board.w) - (h % board.w);
      const sy = Math.floor(this.seen / board.w) - Math.floor(h / board.w);
      if (this.seen >= 0 && r.x * sx + r.y * sy <= 0.5 * Math.abs(sx || sy)) this.seen = -1;
      // กลับมาหาหมีแล้วลองใหม่ = ตอบใหม่
      if (Math.hypot(r.x, r.y) < 0.5) this.told.clear();
      return;
    }
    const p = host.play();
    const { path } = p;
    const t = h + o.x + o.y * board.w;
    // นิ้วไปถึงกลางช่องที่มีทางอ้อมอยู่ทางเดียว = ตั้งใจไปช่องนั้น
    const q = { x: Math.round(r.x), y: Math.round(r.y) };
    if (h !== board.gate && Math.abs(q.x) + Math.abs(q.y) > 2 && Math.hypot(r.x - q.x, r.y - q.y) < 0.35) {
      const way = this.only(p, q);
      if (way.length) {
        this.moved = true;
        for (const next of way) if (!host.walk(next)) break;
        this.rebase(at);
        return;
      }
    }
    if (t === this.seen) return;
    const side = Math.abs(o.x) + Math.abs(o.y) === 1;
    if (h === board.gate && t !== path[path.length - 2]) return;
    const was = path.lastIndexOf(t);
    if (was >= 0 && was >= path.length - 3) {
      this.moved = true;
      host.back(undoTo(host.level, p, was));
      return;
    }
    if (side) {
      const main = Math.abs(o.x ? r.x : r.y);
      const cross = o.x ? r.y : r.x;
      const drift = Math.abs(cross - (o.x ? this.by : this.bx));
      // กำลังลากทแยงและเอนสองทางพอ ๆ กัน: รอให้ชัดก่อน ไม่เสียกลีบกับทางที่ไม่ได้เลือก
      // ถ้าช่องทแยงคือทางถอย หรือมุมนี้คือซุ้มหรือท่าเรือ (ก้าวแล้วเปลี่ยนเรื่อง) รอนานขึ้นอีกนิด
      const tx = (h % board.w) + (o.x || Math.sign(cross));
      const ty = Math.floor(h / board.w) + (o.y || Math.sign(cross));
      const diag = tx >= 0 && ty >= 0 && tx < board.w && ty < board.h ? tx + ty * board.w : -1;
      const big = 'GPQ'.includes(board.cells[t]) || (diag >= 0 && path.indexOf(diag, Math.max(0, path.length - 3)) >= 0);
      if (diag >= 0 && drift > 0.25 && main < (big ? 0.9 : 0.8) && main - Math.abs(cross) < (big ? 0.3 : 0.1)) return;
      // มุมที่เอนไปปิดอยู่ แต่อ้อมอีกมุมได้: ยังไม่ต้องตอบว่าไปไม่ได้
      if (diag >= 0 && drift > 0.2 && Math.abs(cross) > 0.3 && main < 0.9 && !step(host.level, p, t, host.bonus()).move && this.around(p, h + diag - t, diag)) return;
      this.moved = true;
      this.seen = t;
      this.told.add(t);
      if (host.walk(t) && this.head() !== t) this.aboard(o);
      return;
    }
    this.moved = true;
    this.seen = t;
    if (Math.abs(o.x) === 1 && Math.abs(o.y) === 1) {
      this.corner(t, o);
      return;
    }
    // นิ้วอ้อมสิ่งกีดขวางมาไกล: ถ้าเดินตรงถึงกันได้ก็ตามไป
    const line = straightTo(host.level, p, t, host.bonus());
    for (const next of line) if (!host.walk(next)) break;
    if (line.length && this.head() !== t) this.aboard(o);
    if (!line.length) this.wall(p, o);
  }

  /** เดินตามไม่ได้: หาสิ่งที่ขวางระหว่างหมีกับนิ้ว */
  private wall(p: PlayInput, o: Pt): void {
    const { board } = this;
    const h = this.head();
    const x = Math.sign(o.x);
    const y = Math.sign(o.y);
    const ways = [x, y * board.w].filter((d) => d !== 0);
    if (Math.abs(o.y) > Math.abs(o.x)) ways.reverse();
    if (x && y) ways.push(x + y * board.w);
    const was = p.path[p.path.length - 2];
    const shut = ways.map((d) => h + d).find((c) => c !== was && (stops(board.cells[c]) || p.path.includes(c) || p.spares.includes(c)));
    if (shut !== undefined && this.told.has(shut)) return;
    const d = shut === undefined ? 0 : shut - h;
    this.bump(shut ?? FAR, d === x ? { x, y: 0 } : d === y * board.w ? { x: 0, y } : { x: x * 0.7, y: y * 0.7 });
  }

  /** ลงเรือไปโผล่อีกท่า นิ้วยังอยู่ท่าเดิม */
  private aboard(o: Pt): void {
    this.shore = { x: o.x ? 0 : pull(this.bx), y: o.y ? 0 : pull(this.by) };
    this.raw = -1;
  }

  /** เดินผ่านมุม mid ไปถึง t ได้จริง โดยไม่ขึ้นเรือกลางทาง */
  private around(p: PlayInput, mid: number, t: number): boolean {
    const { level } = this.host;
    const one = step(level, p, mid, this.host.bonus()).move;
    if (!one || one.play.path[one.play.path.length - 1] !== mid) return false;
    return !!step(level, one.play, t, this.host.bonus()).move;
  }

  /** นิ้วอยู่ช่องทแยง: ผ่านมุมที่นิ้วเอนไปก่อน ถ้าปิดจึงใช้อีกมุม ปิดทั้งคู่ก็ตอบเหมือนก้าวที่ไปไม่ได้ */
  private corner(t: number, o: Pt): void {
    const { host, board } = this;
    const h = this.head();
    const p = host.play();
    const mids = this.lean >= 0 ? [h + o.x, h + o.y * board.w] : [h + o.y * board.w, h + o.x];
    for (const mid of mids) {
      if (mid === p.path[p.path.length - 2]) {
        // ตัดมุมย้อน: ถอยหนึ่งก้าวแล้วไปช่องใต้นิ้ว
        const cut = undoTo(host.level, p, p.path.length - 2);
        if (!step(host.level, cut, t, host.bonus()).move) continue;
        host.back(cut);
      } else {
        if (!this.around(p, mid, t)) continue;
        host.walk(mid);
      }
      if (host.walk(t) && this.head() !== t) this.aboard({ x: 0, y: 0 });
      return;
    }
    const shut = mids.find((m) => !step(host.level, p, m, host.bonus()).move && m !== p.path[p.path.length - 2]);
    // มุมปิด: ตอบที่สิ่งที่ขวางตรงหน้านิ้ว ครั้งเดียวต่อที่
    if (this.told.has(shut ?? t)) return;
    this.told.add(shut ?? t);
    if (shut !== undefined) host.walk(shut);
    else host.refuse(t, mids[0]);
  }

  /** นิ้วเร็วจนเหตุการณ์เดียวข้ามเกินหนึ่งช่อง: เส้นตรงอาจตัดมุมโคม จึงหาทางที่เดินได้จริงก่อน */
  private leap(to: Pt): boolean {
    const { host, board, last } = this;
    if (!this.engaged || this.shore || !this.atHead()) return false;
    const o = this.point(this.offset(to));
    if (!o || (o.x === 0 && o.y === 0)) return false;
    const off = { x: o.x ? 0 : pull(this.bx), y: o.y ? 0 : pull(this.by) };
    const line = glide(
      host.level,
      host.play(),
      this.head() + o.x + o.y * board.w,
      { x: last.x - off.x, y: last.y - off.y },
      { x: to.x - off.x, y: to.y - off.y },
      host.bonus(),
    );
    if (!line.length) return false;
    this.moved = true;
    for (const next of line) if (!host.walk(next)) break;
    this.lean = 0;
    this.seen = -1;
    return true;
  }
}
