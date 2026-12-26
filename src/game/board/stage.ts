/**
 * เวทีของกระดาน: เล่นภาพและเสียงตามเหตุการณ์ ด้วยนาฬิกาเดียวใน requestAnimationFrame
 * กติกาเดินนำหน้าภาพเสมอ (นิ้วไม่เคยต้องรอ) เวทีมีหน้าที่ไล่ให้ทัน และเมื่อคิวหมดจะจัดภาพให้ตรงกับ PlayState เสมอ
 * React วาดของนิ่งครั้งเดียวต่อลาน ที่เหลือเวทีสลับคลาสและ transform เอง
 */
import type { CourtSound } from '../contracts';
import { boardOf, dist2, goalsOf, isLotus, legalSteps, neighbours, resultOf, waveRadius2, type Board, type Move } from '../engine/rules';
import type { DayMood, LevelDef, PlayEvent, PlayInput, PlayState } from '../types';
import { Fx, isColour, type FxPalette } from './fx';
import { centreOf, gatherAt, type Pt } from './geometry';
import { Glow } from './glow';
import { T } from './timing';

interface Task {
  at: number;
  run: () => void;
}

interface Actor {
  el: HTMLElement;
  body: HTMLElement;
  sheet: HTMLElement;
  /** ระยะที่เดินสะสม ใช้เลือกเฟรมเดิน */
  walked: number;
  x: number;
  y: number;
  face: 1 | -1;
  /** เวลาที่เริ่มกระโดด (-1 = ไม่ได้กระโดด) */
  hopAt: number;
  hopMs: number;
  /** ค่าที่เขียนลงจอล่าสุด เขียนซ้ำเฉพาะเมื่อเปลี่ยน */
  shown: string[];
  there: boolean;
  /** เวลาที่เท้าแตะพื้นหลังเดินจบ (-1 = ไม่มี) */
  landAt: number;
  walking: boolean;
}

interface Walker extends Actor {
  trail: number[];
  s: number;
  /** ส่วนต่างที่ค่อย ๆ หาย เมื่อเส้นทางเปลี่ยนกลางคัน */
  ex: number;
  ey: number;
  /** ถอยอยู่: ความยาวจริงของเส้นทางหลังถอยเสร็จ */
  cut: number;
}

interface Friend extends Actor {
  cell: number;
  joined: boolean;
  /** 0 = อยู่ที่เดิม 1 = อยู่ในขบวน */
  j: number;
  owner: 'hero' | 'buddy';
  rank: number;
  /** 0 = อยู่ในขบวน 1 = ยืนรอบซุ้มแล้ว */
  g: number;
}

/** ระยะห่างของคนในขบวน (ช่อง) พอดีตัว ไม่ซ้อนกันแม้เดินแนวตั้ง */
const GAP = 0.9;
/** น้องหมีหยุดก่อนถึงโต๊ะเท่านี้ ไม่ยืนบนโต๊ะ */
const BESIDE = 0.6;

/** ความทึบของแสงรอบลานเมื่อโคมติดครบ */
const HALO = 0.45;

export interface StageDeps {
  level: LevelDef;
  mood: DayMood;
  bonusPetals: number;
  sound: CourtSound;
  reduced: boolean;
}

const all = (root: ParentNode, sel: string) => [...root.querySelectorAll<HTMLElement>(sel)];
const byCell = (root: ParentNode, sel: string) => new Map(all(root, sel).map((el) => [Number(el.dataset.cell), el]));

export class Stage {
  private board: Board;
  private now = 0;
  private last = 0;
  private raf = 0;
  private tasks: Task[] = [];
  private nextStepAt = 0;
  private freeze = 0;
  private cell = 48;
  private tiles: Map<number, HTMLElement>;
  private petals: Map<number, HTMLElement>;
  private pieces: Map<number, HTMLElement>;
  private lamps: Map<number, HTMLElement>;
  private mists: Map<number, HTMLElement>;
  private route: SVGPathElement;
  private reach: HTMLElement;
  private shade: HTMLElement;
  private pop: HTMLElement;
  private boat: HTMLElement | null;
  private hero: Walker;
  /** ที่ยืนรอบซุ้มตามลำดับในขบวน */
  private spots: Pt[];
  /** ก้าวที่ต่อจังหวะกันอยู่ */
  private beat = 0;
  private beatAt = -1e9;
  /** ลมหายใจของน้องหมี 0-1 */
  private lungs = 0;
  private buddy: Walker | null;
  private friends: Friend[];
  private seen = new Set<number>();
  private litShown = new Set<number>();
  private spareShown = new Set<number>();
  private want: { play: PlayInput; state: PlayState };
  private coloured = true;
  private lastRatio = -1;
  private varShown = '';
  private halo: HTMLElement;
  private hold: { from: number; stop: () => void; done: () => void; auto: boolean } | null = null;
  private wasDone = false;
  private glow: Glow;
  private widths = new Map<string, number>();
  /** บอกครั้งเดียวต่อลานว่าทำไมบัดดี้ไม่ขยับ */
  private toldWait = false;
  /** คำที่ต้องอ่านทันแม้ผู้เล่นเดินต่อ: ห้ามลบก่อนเวลานี้ */
  private popUntil = 0;
  readonly fx: Fx;
  /** ให้ตัวรับนิ้วตรวจเวลาค้างในเฟรมเดียวกัน คืน true ถ้ายังต้องเดินนาฬิกาต่อ */
  onFrame: (now: number) => boolean = () => false;

  constructor(
    private root: HTMLElement,
    private deps: StageDeps,
    first: { play: PlayInput; state: PlayState },
  ) {
    const { level } = deps;
    this.board = boardOf(level);
    this.want = first;
    this.tiles = byCell(root, '.cb-tile');
    this.petals = byCell(root, '.cb-petal');
    this.pieces = byCell(root, '.cb-piece');
    this.lamps = byCell(root, '.cb-lamp');
    this.mists = byCell(root, '.cb-mist');
    const one = <E extends Element = HTMLElement>(sel: string) => root.querySelector(sel) as unknown as E;
    this.route = one<SVGPathElement>('.cb-route-line');
    this.reach = one('.cb-reach');
    this.shade = one('.cb-shade');
    this.halo = one('.cb-halo');
    this.pop = one('.cb-pop');
    this.boat = root.querySelector<HTMLElement>('.cb-boat');
    const palette = this.readPalette();
    this.fx = new Fx(one<HTMLCanvasElement>('.cb-fx'), palette, deps.reduced);
    this.glow = new Glow(
      one<HTMLCanvasElement>('.cb-glow'),
      this.board.w,
      this.board.h,
      this.board.cells,
      deps.reduced,
      palette.flameSoft,
      palette.flame,
    );
    const actor = (el: HTMLElement, cell: number): Actor => {
      const c = centreOf(this.board.w, cell);
      return {
        el,
        body: el.querySelector<HTMLElement>('.cb-body')!,
        sheet: el.querySelector<HTMLElement>('.cb-sheet')!,
        walked: 0,
        x: c.x,
        y: c.y,
        face: c.x > this.board.w / 2 ? -1 : 1,
        hopAt: -1,
        hopMs: T.hop,
        shown: [],
        there: false,
        landAt: -1,
        walking: false,
      };
    };
    const walker = (el: HTMLElement, trail: readonly number[]): Walker => ({
      ...actor(el, trail[trail.length - 1]),
      trail: [...trail],
      s: trail.length - 1,
      ex: 0,
      ey: 0,
      cut: -1,
    });
    this.hero = walker(one('.cb-actor[data-role="hero"]'), first.play.path);
    const mate = root.querySelector<HTMLElement>('.cb-actor[data-role="buddy"]');
    this.buddy = mate ? walker(mate, first.state.buddyPath) : null;
    this.friends = all(root, '.cb-actor[data-role="friend"]').map((el) => ({
      ...actor(el, Number(el.dataset.home)),
      cell: Number(el.dataset.home),
      joined: false,
      j: 0,
      owner: 'hero',
      rank: 0,
      g: 0,
    }));
    this.spots = gatherAt(this.board.w, this.board.h, this.board.cells, this.board.gate, this.friends.length);
    this.settle(true);
    for (const f of this.friends) {
      f.j = f.joined ? 1 : 0;
      f.g = first.state.atGate ? 1 : 0;
    }
    this.wasDone = this.goalsDone();
    this.fx.warmUp();
    deps.sound.ambience(deps.mood, Math.max(0, this.lastRatio));
  }

  /** สีจากโทเคน ถ้ากระดานขึ้นก่อน CSS จะยังว่าง ให้ลองใหม่ในเฟรมถัดไปจนกว่าจะครบ */
  private readPalette(): FxPalette {
    const css = getComputedStyle(this.root);
    let whole = true;
    const tok = (name: string): string => {
      const v = css.getPropertyValue(`--court-${name}`).trim();
      if (isColour(v)) return v;
      whole = false;
      return 'transparent';
    };
    const palette = {
      flame: tok('flame'),
      flameSoft: tok('flame-soft'),
      petal: tok('petal'),
      lotus: tok('lotus'),
      spark: tok('spark'),
      ink: tok('ink'),
      soft: tok('ink-soft'),
    };
    this.coloured = whole;
    return palette;
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.hold?.stop();
    this.hold = null;
    this.tasks = [];
    this.deps.sound.ambience(null);
    this.fx.destroy();
    this.glow.destroy();
  }

  update(part: Partial<StageDeps>): void {
    this.deps = { ...this.deps, ...part };
  }

  resize(cell: number): void {
    this.cell = cell;
    this.fx.resize(this.board.w, this.board.h, cell, this.root.clientWidth);
    this.glow.resize(cell);
    this.widths.clear();
    this.place(0);
    this.wake();
  }

  wake(): void {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (t: number): void => {
    // แท็บที่เพิ่งกลับมาไม่กระโดดเวลาทีเดียวยาว ๆ
    const real = Math.min(64, Math.max(0, t - this.last));
    this.last = t;
    let more = this.onFrame(performance.now());
    if (!this.coloured) {
      const palette = this.readPalette();
      if (this.coloured) {
        this.fx.recolour(palette);
        this.glow.paint(palette.flameSoft, palette.flame);
      }
      more = true;
    }
    if (this.hold) {
      more = true;
      this.breathe();
    }
    let dt = real;
    if (this.freeze > 0) {
      this.freeze -= real;
      dt = 0;
      more = true;
    } else if (this.hold && !this.deps.reduced && this.tasks.length === 0) dt = real * 0.35; // แสงที่ยังไหลอยู่ไม่ถูกหน่วง
    this.now += dt;
    if (this.tasks.length > 0) {
      more = true;
      // งานหนึ่งอาจเติมหรือล้างคิว จึงหยิบทีละชิ้น
      while (this.tasks.length > 0 && this.tasks[0].at <= this.now) this.tasks.shift()!.run();
      if (this.tasks.length === 0) this.settle(false);
    }
    if (this.place(dt)) more = true;
    if (this.glow.busy) {
      this.glow.tick(dt);
      more = true;
    }
    if (this.fx.busy) {
      this.fx.watch(real);
      this.fx.tick(dt);
      more = true;
    }
    this.raf = more ? requestAnimationFrame(this.frame) : 0;
  };

  private at(delay: number, run: () => void): void {
    const task = { at: this.now + delay, run };
    let i = this.tasks.length;
    while (i > 0 && this.tasks[i - 1].at > task.at) i -= 1;
    this.tasks.splice(i, 0, task);
  }

  /** ผู้เล่นไปต่อแล้ว: บีบภาพที่ค้างให้จบในเวลาที่กำหนด */
  private hurry(): void {
    if (this.tasks.length === 0) return;
    const left = this.tasks[this.tasks.length - 1].at - this.now;
    if (left <= T.backlog) return;
    for (const t of this.tasks) t.at = this.now + (t.at - this.now) * (T.backlog / left);
    this.nextStepAt = Math.min(this.nextStepAt, this.now + T.backlog);
  }

  // ---------------------------------------------------------------- เหตุการณ์

  /** ก้าว ตั้งโคม หรือหยุดนิ่ง ที่กติกายอมรับแล้ว */
  advance(move: Move): void {
    // กดปุ่มหยุดนิ่งแล้วเดินต่อเลย: ปล่อยแสงทันที ไม่ทิ้งผลที่ได้แล้ว
    const early = this.hold?.auto ? this.hold.done : null;
    this.cancelHold();
    this.hush();
    early?.();
    const prev = this.want;
    this.hurry();
    this.want = move;
    this.hero.el.classList.toggle('is-offer', this.hero.el.classList.contains('is-offer') && move.play.path.length === prev.play.path.length);
    const hasStep = move.events.some((e) => e.type === 'step');
    let base = 0;
    if (hasStep) {
      const at = Math.min(Math.max(this.now, this.nextStepAt), this.now + T.backlog - T.stepGap);
      this.nextStepAt = at + T.stepGap;
      base = at - this.now;
      this.follow(this.hero, move.play.path);
      if (this.buddy) this.follow(this.buddy, move.state.buddyPath);
    }
    this.drawRoute();
    this.markNext();
    this.showSpares(prev.play, false);
    this.perform(move.events, base, move.state);
    this.wake();
  }

  /** ปุ่ม "หยุดนิ่ง" ใต้กระดาน: หายใจเต็มวงให้ดูก่อน แล้วปล่อยแสง */
  breatheThen(move: Move, colour: string, heat: number, after: () => void): void {
    this.hurry();
    if (this.deps.reduced) {
      this.release(move, after);
      return;
    }
    this.startHold(colour, heat, () => this.release(move, after), 0, true);
  }

  /** ครบวงแล้ว ปล่อยแสง */
  release(move: Move, after: () => void): void {
    this.want = move;
    this.at(this.deps.reduced ? 0 : T.waveHush, after);
    if (this.board.cells[move.state.head] === 'U' && !move.state.blooms.has(move.state.head)) this.doze(move.state.head);
    this.perform(move.events, this.deps.reduced ? 0 : T.waveHush, move.state);
    this.wake();
  }

  /** หยุดบนบัวที่ยังตูม: ดอกไหวเบา ๆ แต่ยังไม่บาน */
  private doze(cell: number): void {
    const shut = this.pieces.get(cell)?.querySelector('.cb-bud-shut');
    if (this.deps.reduced || typeof shut?.animate !== 'function') return;
    shut.animate([{ rotate: '0deg' }, { rotate: '-7deg', offset: 0.25 }, { rotate: '5deg', offset: 0.6 }, { rotate: '0deg' }], { duration: 620, easing: 'ease-in-out' });
  }

  /** ลานบัวที่ให้แสงไปแล้ว ยังแผ่วงให้ดูอีกได้เสมอ แค่ไม่มีโคมใหม่ */
  echoWave(cell: number, r2: number): void {
    const c = centreOf(this.board.w, cell);
    this.at(T.waveHush, () => {
      this.fx.wave(c.x, c.y, Math.sqrt(r2));
      this.deps.sound.wave(r2);
    });
    this.wake();
  }

  /** วงแสงที่ตามหลังบัวบาน (ในการหยุดครั้งเดียวกัน) เล่นต่อเมื่อเห็นบัวบานแล้ว */
  private perform(events: readonly PlayEvent[], base: number, state: PlayState): void {
    let from = 0;
    let at = base;
    for (let i = 1; i < events.length; i += 1) {
      if (events[i].type !== 'wave' || events[i - 1].type === 'wave') continue;
      at = this.act(events.slice(from, i), at, state, false);
      from = i;
    }
    this.act(events.slice(from), at, state, true);
  }

  /** คืนเวลาที่บัวดอกสุดท้ายบานแล้ว */
  private act(events: readonly PlayEvent[], base: number, state: PlayState, last: boolean): number {
    const { sound } = this.deps;
    const w = this.board.w;
    const lights = events.filter((e) => e.type === 'light');
    const waves = events.filter((e) => e.type === 'wave');
    const boated = events.some((e) => e.type === 'boat');
    const at = (ms: number, run: () => void) => this.at(base + ms, run);
    for (const e of events) {
      switch (e.type) {
        case 'step':
          at(0, () => {
            this.lay(e.cell, true);
            // ลากเร็ว กลีบของช่องก่อนยังเด้งไม่จบ เห็นอยู่แล้ว ไม่ต้องเด้งซ้อน
            if (this.now - this.beatAt > 200) this.press(e.index - 1);
            this.beat = this.now - this.beatAt < T.beat ? this.beat + 1 : 0;
            this.beatAt = this.now;
            sound.step(this.beat);
            const c = centreOf(w, e.cell);
            this.fx.tread(c.x, c.y, this.beat);
          });
          break;
        case 'boat':
          at(60, () => {
            sound.boat();
            this.lay(e.to, true);
          });
          break;
        case 'buddy-step':
          at(20, () => this.lay(e.to, true));
          break;
        case 'buddy-wait':
          // ถึงซุ้มแล้วไม่ต้องอธิบาย
          if (this.toldWait || state.atGate) break;
          at(20, () => {
            if (this.toldWait) return;
            this.toldWait = true;
            this.say('ทางตัน เขารออยู่ตรงนี้', centreOf(w, e.cell), -1, T.tell);
            this.popUntil = performance.now() + T.tell;
          });
          break;
        case 'friend':
          at(70, () => {
            sound.friend(e.count);
            this.buzz(10);
            this.joinFriends(state);
            const c = centreOf(w, e.cell);
            this.fx.heart(c.x, c.y);
          });
          break;
        case 'basket':
          at(50, () => {
            sound.basket();
            this.pieces.get(e.cell)?.classList.add('is-taken');
            const c = centreOf(w, e.cell);
            this.fx.puff(c.x, c.y, 6, e.cell);
            this.say(`+${e.gained} กลีบ`, c);
          });
          break;
        case 'table': {
          const c = centreOf(w, e.cell);
          const fly = this.deps.reduced ? 0 : T.offer;
          at(60, () => this.fx.offer(this.hero.x, this.hero.y - 0.1, c.x, c.y - 0.28, fly));
          at(60 + fly, () => {
            sound.table(e.order);
            this.pieces.get(e.cell)?.classList.add('is-done');
            this.markTables(state);
            this.fx.ripple(c.x, c.y - 0.2, 0.7);
          });
          at(150 + fly, () => this.markOffer());
          break;
        }
        case 'wave': {
          const c = centreOf(w, e.cell);
          at(0, () => {
            sound.wave(e.r2, lights.length);
            this.buzz(25);
            this.fx.wave(c.x, c.y, Math.sqrt(e.r2));
            this.pieces.get(e.cell)?.classList.add('is-used');
            this.reach.classList.remove('is-on');
          });
          break;
        }
        case 'half-light':
          at(this.lightDelay(lights.length ? 1 : 0), () => {
            this.pieces.get(e.cell)?.classList.add('is-half');
            const c = centreOf(w, e.cell);
            this.fx.taper(c.x - 0.38, c.y - 0.18);
          });
          break;
        case 'secret': {
          const c = centreOf(w, e.cell);
          at(waves.length ? T.wave * 0.6 : 0, () => {
            sound.spark();
            this.buzz(15);
            this.fx.secret(c.x, c.y, w);
          });
          break;
        }
        case 'gate':
          break;
        default:
          break;
      }
    }
    // หมอกเปิดตามเท้า หรือไล่ตามขอบวงแสง
    for (const cell of this.mists.keys()) {
      if (state.fog.has(cell) || this.seen.has(cell)) continue;
      if (!last && waves.every((v) => dist2(this.board, v.cell, cell) > v.r2)) continue;
      const far = waves.length ? Math.min(...waves.map((v) => Math.sqrt(dist2(this.board, v.cell, cell)))) : 0;
      this.seen.add(cell);
      at(waves.length ? this.waveDelay(far, waves[0].r2) : 30, () => this.lift(cell));
    }
    const { end, when } = this.lightUp(lights, waves, base, boated ? T.boat : 0, last);
    const bloomed = this.unfold(events, base, when);
    if (events.some((e) => e.type === 'gate')) at(Math.max(110, Math.min(end, 320)), () => this.arrive(state));
    return bloomed;
  }

  /** บัวตูมบาน หลังโคมที่ทำให้บานติดให้เห็นแล้วเสมอ */
  private unfold(events: readonly PlayEvent[], base: number, when: ReadonlyMap<number, number>): number {
    let done = base;
    let after = 0;
    for (const e of events) {
      if (e.type !== 'bloom') continue;
      const ms = Math.max(after, (when.get(e.from) ?? 0) + (this.deps.reduced ? 120 : T.budHush));
      after = ms + T.chain;
      done = Math.max(done, base + ms + T.bloom);
      this.at(base + ms, () => {
        this.pieces.get(e.cell)?.classList.add('is-open');
        this.markReach();
        if (this.mists.has(e.cell) && !this.seen.has(e.cell)) return;
        const c = centreOf(this.board.w, e.cell);
        this.deps.sound.light(3, 0);
        this.deps.sound.light(5, 170);
        this.buzz(12);
        this.fx.unfold(c.x, c.y);
        // คนที่ยืนบนดอกถูกยกตัวเบา ๆ ให้เห็นดอกที่บานใต้เท้า
        const { head, buddyPath } = this.want.state;
        if (head === e.cell) this.jump(this.hero, 260);
        else if (this.buddy && buddyPath[buddyPath.length - 1] === e.cell) this.jump(this.buddy, 260);
      });
    }
    return done;
  }

  private lightDelay(wave: number): number {
    return 50 + wave * T.chain;
  }

  private waveDelay(far: number, r2: number): number {
    return this.deps.reduced ? far * T.chain : 30 + Math.min(1.25, far / (Math.sqrt(r2) + 0.45)) * T.wave;
  }

  /** จุดโคมเป็นทอด คืนเวลาที่ดวงสุดท้ายติด และเวลาของแต่ละดวง */
  private lightUp(
    lights: readonly Extract<PlayEvent, { type: 'light' }>[],
    waves: readonly Extract<PlayEvent, { type: 'wave' }>[],
    base: number,
    extra: number,
    last: boolean,
  ): { end: number; when: ReadonlyMap<number, number> } {
    const { sound } = this.deps;
    const { w } = this.board;
    let end = 0;
    let bigs = 0;
    const when = new Map<number, number>();
    const inWave = new Map<number, number>();
    const parent = new Map<number, number | undefined>();
    // เวลาที่แสงไปถึงแต่ละดวงจริง
    const reach = lights.map((e) => {
      let ms: number;
      // ดวงที่จุดดวงนี้: เพื่อนบ้านที่ติดก่อนในทอดเดียวกัน
      const from = neighbours(this.board, e.cell).find((n) => when.has(n) && lights.some((l) => l.cell === n && l.wave < e.wave));
      parent.set(e.cell, from);
      if (waves.length > 0) {
        const near = Math.min(...waves.map((v) => dist2(this.board, v.cell, e.cell)));
        ms = this.waveDelay(Math.sqrt(near), waves[0].r2);
        if (near > waves[0].r2 && from !== undefined) ms = Math.max(ms, when.get(from)! + T.chain);
      } else {
        const k = inWave.get(e.wave) ?? 0;
        inWave.set(e.wave, k + 1);
        ms = this.lightDelay(e.wave) + Math.min(3, k) * T.flurry;
      }
      when.set(e.cell, ms);
      return { e, ms };
    });
    // เรียงตามเวลาแล้วเว้นช่วงให้ติดทีละดวง: ได้ยินเป็นวลีไล่ขึ้น เห็นลำดับชัด และเครื่องช้าไม่ต้องจุดหลายดวงในเฟรมเดียว
    reach.sort((a, b) => a.ms - b.ms);
    let free = 0;
    reach.forEach(({ e, ms: due }, order) => {
      const from = parent.get(e.cell);
      let ms = Math.max(due + extra + bigs * T.bigHush, free);
      const big = this.board.cells[e.cell] === 'D';
      if (big) {
        this.at(base + ms, () => this.pieces.get(e.cell)?.classList.add('is-half', 'is-full'));
        ms += T.bigHush;
        bigs += 1;
      }
      free = ms + T.rung;
      when.set(e.cell, ms);
      end = Math.max(end, ms);
      const c = centreOf(w, e.cell);
      if (from !== undefined && !waves.length) {
        const f = centreOf(w, from);
        this.at(base + Math.max(0, ms - T.chain), () => this.fx.relay(f.x, f.y - 0.3, c.x, c.y - 0.3, T.chain));
      }
      this.at(base + ms, () => {
        if (big) sound.bigLight(0);
        else sound.light(order, 0);
        // คลื่นแสงสั่นไปแล้วหนึ่งครั้ง โคมในคลื่นไม่สั่นซ้ำเป็นรัว
        if (big) this.buzz(20);
        else if (order === 0 && !waves.length) this.buzz(10);
        this.showLit(e.cell, true);
        this.fx.ignite(c.x, c.y - (big ? 0.4 : 0.28), big, e.cell + order, order);
        this.setRatio(true);
      });
    });
    if (lights.length > 0 && last) {
      this.at(base + end + 160, () => {
        const done = this.goalsDone();
        // โคมครบทุกดวงคือช่วงที่ทั้งลานสว่าง ให้ลานตอบแม้ยังเหลือเพื่อนหรือโต๊ะ (ครบทุกโจทย์แล้วซุ้มเปิดด้วย)
        const whole = this.board.lamps.concat(this.want.play.spares).every((c) => this.litShown.has(c));
        if (whole || (done && !this.wasDone)) this.wholeCourt(waves[0]?.cell ?? lights[lights.length - 1].cell);
        this.wasDone = done;
        this.markGate();
      });
    }
    return { end, when };
  }

  /** กลีบที่วางไว้ใต้เท้าถูกตัวหมีบัง: เด้งให้เห็นตอนก้าวออก รู้สึกว่าปูทางไว้ข้างหลังจริง */
  private press(index: number): void {
    const el = this.petals.get(this.want.play.path[index]);
    if (this.deps.reduced || this.fx.light || typeof el?.animate !== 'function') return;
    el.animate([{ scale: '0.72', rotate: '-22deg' }, { scale: '1.24', rotate: '7deg', offset: 0.5 }, { scale: '1', rotate: '0deg' }], { duration: 230, delay: 40, easing: 'ease-out' });
  }

  /** ทั้งลานสว่าง: แสงอุ่นวาบเดียว แล้วโคมทุกดวงพองรับกันเบา ๆ ไล่ออกจากจุดที่ส่งแสง ครั้งเดียวแล้วสงบ */
  private wholeCourt(from: number): void {
    const { w, h } = this.board;
    this.fx.bloom(w, h);
    for (const cell of this.fx.light ? [] : this.litShown) {
      const c = centreOf(w, cell);
      this.fx.greet(c.x, c.y, this.board.cells[cell] === 'D', 120 + Math.sqrt(dist2(this.board, from, cell)) * 55);
    }
  }

  /** ถึงซุ้มแล้วลานทั้งลานตอบ: กลีบไหวย้อนไปตามทางที่ปูมา โคมลุกรับทีละดวงจากใกล้ไปไกล */
  private answer(): void {
    if (this.deps.reduced) return;
    const { path } = this.want.play;
    const n = path.length - 1;
    // ปล่อยทีละช่อง ไม่ตั้งรอไว้พร้อมกัน เครื่องช้าจะได้ไม่ต้องแยกชั้นภาพทั้งเส้นทาง
    for (let i = 1; i <= Math.min(n, this.fx.light ? 0 : T.answerSteps); i += 1) {
      const el = this.petals.get(path[n - i]);
      if (typeof el?.animate !== 'function') continue;
      this.at((i * T.answer) / T.answerSteps, () =>
        el.animate([{ scale: '1', translate: '0 0' }, { scale: '1.22', translate: '0 -14%', offset: 0.4 }, { scale: '1', translate: '0 0' }], { duration: 260, easing: 'ease-in-out' }),
      );
    }
    const { w, gate } = this.board;
    const far = (c: number) => Math.sqrt(dist2(this.board, gate, c));
    const most = Math.max(1, ...[...this.litShown].map(far));
    for (const cell of this.litShown) {
      const c = centreOf(w, cell);
      this.fx.greet(c.x, c.y, this.board.cells[cell] === 'D', (far(cell) / most) * T.answer);
    }
  }

  private arrive(state: PlayState): void {
    const { sound, level, reduced } = this.deps;
    if (!reduced) this.freeze = T.hitStop;
    this.buzz(30);
    const light = resultOf(level, state).light;
    if (light > 0) sound.finish(light as 1 | 2 | 3);
    const c = centreOf(this.board.w, this.board.gate);
    this.fx.arch(c.x, c.y);
    this.fx.rain(this.board.w, this.board.h);
    this.root.classList.add('is-home');
    this.jump(this.hero, 240);
    this.answer();
    this.at(T.wai, () => undefined);
  }

  /** เดินไม่ได้: ส่ายหัวอยู่กับที่ */
  blocked(dir: Pt): void {
    this.deps.sound.blocked();
    const { body } = this.hero;
    if (typeof body.animate !== 'function') return;
    const lean = this.deps.reduced ? 0 : 5;
    body.animate(
      [
        { translate: '0 0', rotate: '0deg' },
        { translate: `${dir.x * lean}px ${dir.y * lean}px`, rotate: lean ? '-7deg' : '0deg', offset: 0.25 },
        { translate: '0 0', rotate: lean ? '6deg' : '0deg', offset: 0.6 },
        { translate: '0 0', rotate: '0deg' },
      ],
      { duration: T.blocked, easing: 'ease-out' },
    );
  }

  /** บอกว่าติดที่ช่องไหน: กลีบที่ปูแล้ว โคม หรือโต๊ะที่ต้องไปก่อน ขยับให้เห็นตรงนั้นเลย */
  nudge(cell: number): void {
    const laid = this.want.state.laid.has(cell);
    const el = laid ? this.petals.get(cell) : this.pieces.get(cell);
    if (!el || el.classList.contains('in-mist') || typeof el.animate !== 'function') return;
    if (this.deps.reduced) el.animate([{ opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }], { duration: 240 });
    else el.animate([{ scale: '1' }, { scale: '1.22', offset: 0.35 }, { scale: '0.96', offset: 0.7 }, { scale: '1' }], { duration: 300, easing: 'ease-out' });
  }

  /** พื้นช่องที่ขวางอุ่นขึ้นวูบเดียว ใช้ได้กับทุกอย่างรวมถึงน้ำ และไม่ขยับ จึงใช้กับโหมดลดการเคลื่อนไหวด้วย */
  warm(cell: number): void {
    const el = this.tiles.get(cell);
    if (typeof el?.animate !== 'function') return;
    el.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.7)', offset: 0.3 }, { filter: 'brightness(1)' }], { duration: T.warm, easing: 'ease-out' });
  }

  /** ป้ายตรงที่นิ้วติด: เหนือจุดนั้น แถวบนสุดไม่มีที่เหนือนิ้วจึงลงมาใต้ทุกอย่าง (low) */
  tell(text: string, c: Pt, low: number): void {
    const y = c.y >= 1.35 ? c.y : Math.min(this.board.h + 0.45, low + 1.95);
    this.say(text, { x: c.x, y }, -1, T.wall);
  }

  /** จุดนี้อยู่บนตัวน้องหมีที่ยืนนิ่งอยู่ไหม (ตัวหมีเลยช่องของตัวเองได้ โดยเฉพาะข้างโต๊ะ) */
  heroUnder(p: Pt): boolean {
    const h = this.hero;
    const rest = this.stand(h.trail, h.trail.length - 1);
    if (h.cut >= 0 || Math.hypot(h.x - rest.x, h.y - rest.y) > 0.05) return false;
    return Math.abs(p.x - h.x) < 0.32 && p.y > h.y - 0.66 && p.y < h.y + 0.4;
  }

  /** แตะที่น้องหมี: ตอบรับเบา ๆ ให้รู้ว่าตัวนี้ลากได้ */
  greet(): void {
    this.jump(this.hero, 170);
    this.wake();
  }

  /** ถอย เริ่มใหม่ หรือสถานะจากภายนอก: จัดภาพไปหาผลใหม่ทันทีโดยภาพเก่าไม่ค้าง */
  rewind(play: PlayInput, state: PlayState, quiet = false): void {
    const old = this.want;
    this.popUntil = 0;
    this.tasks = [];
    this.nextStepAt = this.now;
    this.cancelHold();
    this.hush();
    this.want = { play, state };
    this.root.classList.remove('is-home');
    const back = play.path.length < old.play.path.length && play.path.every((c, i) => c === old.play.path[i]);
    this.retreat(this.hero, play.path, back);
    if (this.buddy) this.retreat(this.buddy, state.buddyPath, back);
    if (!quiet) this.deps.sound.undo();
    if (back) {
      const gone = old.play.path.slice(play.path.length);
      const c = centreOf(this.board.w, gone[gone.length - 1]);
      this.fx.puff(c.x, c.y, 4, gone.length);
    }
    this.settle(false, back ? old.play.path : undefined);
    this.wasDone = this.goalsDone();
    this.wake();
  }

  // ---------------------------------------------------------------- หยุดนิ่ง

  startHold(colour: string, heat: number, done: () => void, already: number, auto = false): void {
    this.cancelHold();
    this.hush();
    const h = this.hero;
    this.hold = { from: performance.now() - already, stop: this.deps.sound.holdStart((T.holdFull - already) / 1000), done, auto };
    this.fx.breath = { x: h.x, y: h.y, p: 0, colour, heat };
    this.shade.classList.add('is-on');
    this.wake();
  }

  cancelHold(): void {
    if (!this.hold) return;
    this.hold.stop();
    this.hold = null;
    this.endBreath();
  }

  private hush(): void {
    if (performance.now() < this.popUntil) return;
    this.pop.getAnimations?.().forEach((a) => a.cancel());
  }

  get holding(): boolean {
    return this.hold !== null;
  }

  private breathe(): void {
    const h = this.hold;
    const b = this.fx.breath;
    if (!h || !b) return;
    const k = (performance.now() - h.from) / T.holdFull;
    b.x = this.hero.x;
    b.y = this.hero.y;
    b.p = Math.min(1, k);
    if (k < 1) return;
    h.stop();
    this.hold = null;
    this.endBreath();
    h.done();
  }

  private endBreath(): void {
    this.fx.breath = null;
    this.shade.classList.remove('is-on');
    this.wake();
  }

  // ---------------------------------------------------------------- ตัวละคร

  private isBoat(trail: readonly number[], i: number): boolean {
    return i >= 0 && i + 1 < trail.length && this.board.pier.get(trail[i]) === trail[i + 1];
  }

  private isTable(cell: number): boolean {
    return '123'.includes(this.board.cells[cell]);
  }

  /** ที่ยืนจริงของช่องที่ i ในเส้นทาง: กลางช่อง ยกเว้นโต๊ะ ให้หยุดข้างโต๊ะฝั่งที่เดินมา */
  private stand(trail: readonly number[], i: number): Pt {
    const c = centreOf(this.board.w, trail[i]);
    if (i === 0 || !this.isTable(trail[i])) return c;
    const p = centreOf(this.board.w, trail[i - 1]);
    // มาจากด้านล่าง: ถอยอีกนิด หัวน้องหมีจะได้ไม่บังโต๊ะและของที่ถวาย
    return { x: c.x + (p.x - c.x) * BESIDE, y: c.y + (p.y - c.y) * (p.y > c.y ? 0.82 : BESIDE) };
  }

  private along(trail: readonly number[], s: number): Pt {
    const k = Math.max(0, Math.min(trail.length - 1, s));
    const i = Math.floor(k);
    const a = this.stand(trail, i);
    if (i + 1 >= trail.length) return a;
    const b = this.stand(trail, i + 1);
    const t = k - i;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    // ออกจากโต๊ะฝั่งตรงข้าม: เดินอ้อม ไม่เดินข้ามโต๊ะ
    if (i > 0 && this.isTable(trail[i]) && trail[i + 1] - trail[i] === trail[i] - trail[i - 1]) {
      const bow = Math.sin(t * Math.PI) * 0.6;
      if (Math.abs(b.x - a.x) > Math.abs(b.y - a.y)) p.y += bow;
      else p.x += p.x < this.board.w / 2 ? bow : -bow;
    }
    return p;
  }

  /** ตำแหน่งบนเส้นทางที่อยู่หลัง s เป็นระยะ gap จริงบนจอ (ข้างโต๊ะช่วงสั้นลง คนข้างหลังจึงไม่ชนกัน) */
  private behind(trail: readonly number[], s: number, gap: number): number {
    let k = Math.min(trail.length - 1, s);
    let left = gap;
    let p = this.along(trail, k);
    while (k > 0 && left > 0) {
      const n = Math.max(0, k - 0.1);
      const q = this.along(trail, n);
      const d = this.isBoat(trail, Math.floor(n)) ? k - n : Math.hypot(q.x - p.x, q.y - p.y);
      if (d >= left) return k - ((k - n) * left) / d;
      left -= d;
      k = n;
      p = q;
    }
    // เพิ่งขึ้นจากเรือ: คนข้างหลังรอที่ท่า ไม่ค้างกลางน้ำ
    return k;
  }

  /** ช่วงเรือของคนข้างหลัง: รอที่ท่าก่อน แล้วค่อยข้ามทีเดียว */
  private ferry(trail: readonly number[], k: number): number {
    const i = Math.floor(k);
    if (!this.isBoat(trail, i)) return k;
    const t = Math.max(0, Math.min(1, (k - i - 0.2) / 0.6));
    return i + t * t * (3 - 2 * t);
  }

  /** ยืนข้างโต๊ะแล้ว: พนมมือไหว้หน้าของที่ถวาย */
  private markOffer(): void {
    const { state } = this.want;
    this.hero.el.classList.toggle('is-offer', this.isTable(state.head) && !state.atGate);
  }

  private follow(a: Walker, trail: readonly number[]): void {
    const was = this.along(a.trail, a.s);
    a.trail = [...trail];
    if (a.cut >= 0) {
      a.s = Math.min(a.s, a.cut - 1);
      a.cut = -1;
    }
    a.s = Math.min(a.s, trail.length - 1);
    const is = this.along(a.trail, a.s);
    a.ex += was.x - is.x;
    a.ey += was.y - is.y;
  }

  private retreat(a: Walker, trail: readonly number[], back: boolean): void {
    if (back && trail.length < a.trail.length) a.cut = trail.length;
    else this.follow(a, trail);
  }

  private jump(a: Actor, ms: number = T.hop): void {
    if (this.deps.reduced) return;
    a.hopAt = this.now;
    a.hopMs = ms;
  }

  private joinFriends(state: PlayState): void {
    const onBuddy = new Set(state.buddyPath);
    const ranks = { hero: 0, buddy: 0 };
    for (const cell of state.friendCells) {
      const f = this.friends.find((o) => o.cell === cell);
      if (!f) continue;
      f.owner = this.buddy && onBuddy.has(cell) ? 'buddy' : 'hero';
      f.rank = ranks[f.owner];
      ranks[f.owner] += 1;
      if (!f.joined) {
        f.joined = true;
        f.el.classList.add('is-joined');
        this.jump(f);
        f.g = 0;
      }
    }
  }

  private advanceWalker(a: Walker, dt: number): boolean {
    const goal = (a.cut >= 0 ? a.cut : a.trail.length) - 1;
    const r = goal - a.s;
    const calm = this.deps.reduced;
    if (Math.abs(r) > 0.001) {
      if (calm) a.s = goal;
      else {
        const seg = r > 0 ? Math.floor(a.s + 1e-6) : Math.ceil(a.s - 1e-6) - 1;
        const tau = T.chase + Math.min(70, Math.max(0, Math.abs(r) - 1) * 9);
        let ds = Math.min(Math.abs(r), Math.max(Math.abs(r) * (1 - Math.exp(-dt / tau)), dt * 0.0035));
        if (this.isBoat(a.trail, seg)) ds = Math.min(ds, (dt / T.boat) * (r < 0 || r > 2.5 ? 2.4 : 1));
        else if (r > 0) {
          // หยุดที่ท่าก่อน แล้วค่อยลงเรือ ไม่พุ่งข้ามน้ำ
          for (let i = seg + 1; i <= a.s + ds; i += 1) if (this.isBoat(a.trail, i)) ds = Math.max(0.001, i - a.s);
        }
        a.s += Math.sign(r) * ds;
      }
    } else a.s = goal;
    if (a.cut >= 0 && a.s <= a.cut - 1 + 0.001) {
      a.trail = a.trail.slice(0, a.cut);
      a.cut = -1;
    }
    const damp = calm ? 0 : Math.exp(-dt / 55);
    a.ex *= damp;
    a.ey *= damp;
    return a.s !== goal || Math.abs(a.ex) + Math.abs(a.ey) > 0.002;
  }

  /** วางตัวละครทุกตัว คืน true ถ้ายังขยับอยู่ */
  private place(dt: number): boolean {
    let moving = this.advanceWalker(this.hero, dt);
    const h = this.hero;
    const hp = this.along(h.trail, h.s);
    if (this.put(h, hp.x + h.ex, hp.y + h.ey, dt)) moving = true;
    this.settled(h, this.want.state.atGate);
    if (this.buddy) this.settled(this.buddy, this.want.state.atGate);
    let sail: Pt | null = this.isBoat(h.trail, Math.floor(h.s)) && h.s % 1 > 0.001 ? h : null;
    if (this.buddy) {
      const b = this.buddy;
      if (this.advanceWalker(b, dt)) moving = true;
      const bp = this.along(b.trail, b.s);
      if (this.put(b, bp.x + b.ex, bp.y + b.ey, dt)) moving = true;
    }
    for (const f of this.friends) {
      const goal = f.joined ? 1 : 0;
      if (f.j !== goal) {
        const d = this.deps.reduced ? 1 : dt / (goal ? T.hop : 240);
        f.j = goal ? Math.min(1, f.j + d) : Math.max(0, f.j - d);
        moving = true;
      }
      const lead = f.owner === 'buddy' && this.buddy ? this.buddy : this.hero;
      const k = this.ferry(lead.trail, this.behind(lead.trail, lead.s, (f.rank + 1) * GAP));
      const line = this.along(lead.trail, k);
      const home = centreOf(this.board.w, f.cell);
      const e = 1 - (1 - f.j) ** 2;
      let x = home.x + (line.x + lead.ex - home.x) * e;
      let y = home.y + (line.y + lead.ey - home.y) * e;
      if (!sail && f.joined && this.isBoat(lead.trail, Math.floor(k)) && k % 1 > 0.001) sail = { x, y };
      // ถึงซุ้มแล้ว ขบวนแยกมายืนเป็นกลุ่ม ทีละคน
      const meet = f.joined && f.owner === 'hero' && this.want.state.atGate && h.cut < 0 && h.s > h.trail.length - 1.05;
      if (f.g !== (meet ? 1 : 0)) {
        if (this.deps.reduced) f.g = meet ? 1 : 0;
        else f.g = meet ? Math.min(1, f.g + dt / (T.gather + f.rank * 110)) : Math.max(0, f.g - dt / 200);
        moving = true;
      }
      if (f.g > 0) {
        const spot = this.spots[f.rank];
        const g = f.g * f.g * (3 - 2 * f.g);
        x += (spot.x - x) * g;
        y += (spot.y - y) * g;
      }
      if (this.put(f, x, y, dt)) moving = true;
      this.settled(f, f.g === 1);
      if (f.g === 1 && Math.abs(x - h.x) > 0.1) f.face = x < h.x ? 1 : -1;
    }
    if (this.boat) {
      this.boat.classList.toggle('is-on', sail !== null);
      if (sail) {
        this.boat.style.transform = `translate3d(${(sail.x * this.cell).toFixed(1)}px, ${(sail.y * this.cell).toFixed(1)}px, 0)`;
        this.boat.style.zIndex = String(Math.floor(sail.y + 0.02) * 10 + 14);
      }
    }
    if (this.hold && !this.deps.reduced) this.lungs = Math.min(1, this.fx.breath?.p ?? 0);
    else if (this.lungs > 0) {
      this.lungs = this.lungs < 0.02 ? 0 : this.lungs * Math.exp(-dt / 110);
      moving = true;
    }
    return moving;
  }

  /** ถึงที่ยืนรอบซุ้มแล้ว (class is-there เริ่มท่าไหว้) */
  private settled(a: Actor, on: boolean): void {
    if (a.there === on) return;
    a.there = on;
    a.el.classList.toggle('is-there', on);
  }

  private paint(a: Actor, slot: number, el: HTMLElement, value: string): void {
    if (a.shown[slot] === value) return;
    a.shown[slot] = value;
    el.style.transform = value;
  }

  private put(a: Actor, x: number, y: number, dt: number): boolean {
    const dx = x - a.x;
    const dy = y - a.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.0005) {
      a.walked += d;
      if (Math.abs(dx) > Math.abs(dy) * 0.6 && Math.abs(dx) > 0.004) a.face = dx > 0 ? 1 : -1;
    }
    a.x = x;
    a.y = y;
    const c = this.cell;
    this.paint(a, 0, a.el, `translate3d(${(x * c).toFixed(1)}px, ${(y * c).toFixed(1)}px, 0)`);
    // ใครยืนต่ำกว่าอยู่หน้า แม้อยู่แถวเดียวกัน (ของแถวถัดไปเริ่มที่ +24)
    const row = Math.floor(y + 0.02);
    const z = String(row * 10 + 15 + Math.max(0, Math.floor((y - row) * 8)));
    if (a.shown[3] !== z) a.el.style.zIndex = a.shown[3] = z;
    let hop = 0;
    let hopping = false;
    if (a.hopAt >= 0) {
      const k = (this.now - a.hopAt) / a.hopMs;
      if (k >= 1) a.hopAt = -1;
      else {
        hop = Math.sin(k * Math.PI);
        hopping = true;
      }
    }
    const walking = d > 0.002 && dt > 0;
    // หยุดเดิน: ย่อตัวรับน้ำหนักครั้งเดียวแล้วคืนตัว
    if (a.walking && !walking && dt > 0 && !this.deps.reduced) a.landAt = this.now;
    if (dt > 0) a.walking = walking;
    let land = 0;
    if (a.landAt >= 0) {
      const k = (this.now - a.landAt) / T.land;
      if (walking || k >= 1) a.landAt = -1;
      else land = Math.sin(k * Math.PI) * (1 - k);
    }
    const stride = Math.abs(Math.sin(a.walked * Math.PI * 1.5));
    const lift = this.deps.reduced ? 0 : hop * 0.32 + (walking ? stride * 0.055 : 0);
    const air = a === this.hero ? 0.055 * Math.sin((this.lungs * Math.PI) / 2) : 0;
    const sq = (hopping ? 1 + hop * 0.07 : walking ? 1 + (stride - 0.5) * 0.05 : 1 - land * 0.13) + air;
    this.paint(a, 1, a.body, `translate3d(0, ${(-lift * c).toFixed(1)}px, 0) scale(${(a.face * (2 - sq)).toFixed(3)}, ${sq.toFixed(3)})`);
    const frame = walking && !this.deps.reduced ? Math.floor(a.walked * 3) % 4 : 3;
    this.paint(a, 2, a.sheet, `translate3d(${-25 * frame}%, 0, 0)`);
    return hopping || walking || a.landAt >= 0;
  }

  // ---------------------------------------------------------------- จัดภาพให้ตรงสถานะ

  private lay(cell: number, on: boolean, delay = 0): void {
    const el = this.petals.get(cell);
    if (!el || el.classList.contains('is-laid') === on) return;
    el.style.transitionDelay = `${delay}ms`;
    el.classList.toggle('is-laid', on);
    this.tiles.get(cell)?.classList.toggle('is-laid', on);
    // ลานที่ไม่มีโคม: ทางที่ปูแล้วเป็นความอุ่นของลาน (ซุ้มมีแสงของตัวเอง)
    if (this.board.lamps.length === 0 && cell !== this.board.gate) this.glow.set(cell, on);
  }

  private lift(cell: number): void {
    this.mists.get(cell)?.classList.add('is-open');
    for (const map of [this.tiles, this.pieces, this.lamps]) map.get(cell)?.classList.remove('in-mist');
    for (const f of this.friends) if (f.cell === cell) f.el.classList.remove('in-mist');
    if (this.litShown.has(cell)) this.shine(cell);
  }

  private showLit(cell: number, on: boolean): void {
    if (on === this.litShown.has(cell)) return;
    if (on) this.litShown.add(cell);
    else this.litShown.delete(cell);
    this.lamps.get(cell)?.classList.toggle('is-lit', on);
    this.shine(cell);
  }

  /** แสงบนพื้นของโคมที่ติด โคมในหมอกก็ส่องทะลุออกมา ให้เห็นว่าไฟติดแล้วและอยู่ตรงไหน */
  private shine(cell: number): void {
    const on = this.litShown.has(cell);
    this.glow.set(cell, on);
    if (!this.mists.has(cell) || this.seen.has(cell)) return;
    this.mists.get(cell)?.classList.toggle('is-warm', on);
    this.lamps.get(cell)?.classList.toggle('in-mist', !on);
  }

  private showSpares(prev: PlayInput, quiet: boolean): void {
    const next = this.want.play.spares;
    for (const cell of prev.spares) if (!next.includes(cell)) this.spare(cell, false);
    for (const cell of next) if (!this.spareShown.has(cell)) this.spare(cell, true);
    if (!quiet && next.length !== prev.spares.length) {
      this.deps.sound.spare();
    }
    if (next.length < prev.spares.length) {
      for (const cell of [...this.litShown]) if (!this.want.state.lit.has(cell)) this.showLit(cell, false);
      for (const cell of this.board.buds) if (!this.want.state.blooms.has(cell)) this.pieces.get(cell)?.classList.remove('is-open', 'is-used');
      this.setRatio(false);
    }
  }

  private spare(cell: number, on: boolean): void {
    if (on) this.spareShown.add(cell);
    else {
      this.spareShown.delete(cell);
      this.showLit(cell, false);
    }
    this.lamps.get(cell)?.classList.toggle('is-set', on);
  }

  /** ทำให้ทุกอย่างบนจอตรงกับสถานะจริง (ไม่มีเสียง) wipe = เส้นทางเดิมที่กำลังถอย ใช้ไล่กลีบกลับ */
  private settle(first: boolean, wipe?: readonly number[]): void {
    const { play, state } = this.want;
    const n = wipe?.length ?? 0;
    const pace = Math.min(90, 400 / Math.max(1, n - play.path.length));
    for (const cell of this.petals.keys()) {
      const on = state.laid.has(cell);
      const i = wipe ? wipe.indexOf(cell) : -1;
      this.lay(cell, on, !on && i >= 0 && !this.deps.reduced ? (n - 1 - i) * pace : 0);
    }
    for (const cell of [...this.spareShown]) if (!play.spares.includes(cell)) this.spare(cell, false);
    for (const cell of play.spares) if (!this.spareShown.has(cell)) this.spare(cell, true);
    for (const cell of this.lamps.keys()) this.showLit(cell, state.lit.has(cell));
    for (const [cell, el] of this.pieces) {
      const ch = this.board.cells[cell];
      if (ch === 'D') {
        el.classList.toggle('is-half', state.half.has(cell) || state.lit.has(cell));
        el.classList.toggle('is-full', state.lit.has(cell));
      } else if (ch === 'B') el.classList.toggle('is-taken', state.laid.has(cell));
      else if (ch === 'O' || ch === 'U') {
        el.classList.toggle('is-used', state.waved.has(cell));
        if (ch === 'U') el.classList.toggle('is-open', state.blooms.has(cell));
      }
    }
    for (const cell of this.mists.keys()) {
      if (!state.fog.has(cell)) this.seen.add(cell);
      if (this.seen.has(cell)) this.lift(cell);
    }
    const there = new Set(state.friendCells);
    for (const f of this.friends) {
      if (f.joined && !there.has(f.cell)) {
        f.joined = false;
        f.el.classList.remove('is-joined');
      }
    }
    this.joinFriends(state);
    this.markTables(state);
    this.drawRoute();
    this.markNext();
    this.markGate();
    this.setRatio(false);
    this.publish();
    this.root.classList.toggle('is-home', state.atGate);
    this.markOffer();
    if (first) this.place(0);
  }

  private goalsDone(): boolean {
    const g = goalsOf(this.deps.level, this.want.state);
    const full = (c: { done: number; total: number }) => c.done >= c.total;
    // ลานปูกลีบ: ซุ้มเองเป็นช่องสุดท้าย
    const cover = g.cover.total === 0 || g.cover.done >= g.cover.total - 1;
    return full(g.lamps) && full(g.friends) && full(g.tables) && cover;
  }

  private markGate(): void {
    const open = this.goalsDone();
    this.pieces.get(this.board.gate)?.classList.toggle('is-ready', open);
    this.glow.set(this.board.gate, open);
  }

  private markTables(state: PlayState): void {
    for (const [cell, el] of this.pieces) {
      const n = Number(this.board.cells[cell]);
      if (!(n >= 1 && n <= 3)) continue;
      el.classList.toggle('is-done', n <= state.tablesDone);
      el.classList.toggle('is-next', n === state.tablesDone + 1);
    }
  }

  private markNext(): void {
    const { play, state } = this.want;
    const next = new Set(state.atGate ? [] : legalSteps(this.deps.level, play, this.deps.bonusPetals));
    for (const [cell, el] of this.tiles) {
      el.classList.toggle('is-next', next.has(cell));
      el.classList.toggle('can-spare', this.board.cells[cell] === '.' && !state.laid.has(cell) && !state.fog.has(cell) && !play.spares.includes(cell));
    }
    this.markReach();
  }

  /** ยืนบนลานบัว: บอกว่าแสงจะไปถึงไหน (บัวตูมรอให้บานบนจอก่อน) */
  private markReach(): void {
    const { play, state } = this.want;
    const shown = this.board.cells[state.head] === 'O' || !!this.pieces.get(state.head)?.classList.contains('is-open');
    const on = shown && isLotus(this.deps.level, state, state.head) && !play.stills.includes(play.path.length - 1);
    this.reach.classList.toggle('is-on', on);
    if (on) {
      const c = centreOf(this.board.w, state.head);
      const r = Math.sqrt(waveRadius2(state.friends)) + 0.45;
      this.reach.style.left = `calc(var(--c) * ${c.x - r})`;
      this.reach.style.top = `calc(var(--c) * ${c.y - r})`;
      this.reach.style.width = this.reach.style.height = `calc(var(--c) * ${r * 2})`;
    }
  }

  private drawRoute(): void {
    const { path } = this.want.play;
    let d = '';
    path.forEach((cell, i) => {
      const c = centreOf(this.board.w, cell);
      d += `${i === 0 || this.isBoat(path, i - 1) ? 'M' : 'L'}${c.x} ${c.y}`;
    });
    this.route.setAttribute('d', d);
  }

  /** ความสว่างของลานตามโคมที่ติดบนจอแล้ว (ลานปูกลีบที่ไม่มีโคมใช้พื้นที่ที่ปู) */
  private setRatio(lively: boolean): void {
    const { lamps, walkable } = this.board;
    const lit = lamps.filter((c) => this.litShown.has(c)).length;
    let ratio = lamps.length ? lit / lamps.length : 0;
    if (this.deps.level.kind === 'cover') {
      const laid = walkable.filter((c) => this.want.state.laid.has(c)).length / walkable.length;
      ratio = lamps.length ? (ratio + laid) / 2 : laid;
    }
    if (Math.abs(ratio - this.lastRatio) < 0.001) return;
    this.lastRatio = ratio;
    this.halo.style.opacity = (ratio * HALO).toFixed(3);
    this.deps.sound.ambience(this.deps.mood, ratio);
    // ระหว่างทอดไม่ต้องบอกข้างนอก ค่าจริงตั้งตอนคิวหมด
    if (!lively) this.publish();
  }

  private publish(): void {
    const v = Math.max(0, this.lastRatio).toFixed(3);
    if (v === this.varShown) return;
    this.varShown = v;
    this.root.style.setProperty('--court-lit', v);
    this.root.parentElement?.closest<HTMLElement>('.court')?.style.setProperty('--court-lit', v);
  }

  /** สั่นเฉพาะช่วงที่มีความหมาย: เพื่อน โคม บัวบาน แสงจิ๋ว คลื่นแสง ซุ้ม (ไม่สั่นทุกก้าว) ลดการเคลื่อนไหวหรือปิดเสียง = ไม่สั่น */
  private buzz(ms: number): void {
    if (!this.deps.reduced) this.deps.sound.buzz?.(ms);
  }

  /** คำสั้น ๆ ลอยเหนือช่อง */
  say(text: string, c: Pt = this.hero, heat = -1, ms: number = heat >= 0 ? 1700 : 950): void {
    const el = this.pop;
    this.popUntil = 0;
    el.textContent = text;
    el.dataset.heat = String(heat);
    // กันล้นขอบลานที่จอแคบ
    const half = ((this.widths.get(text) ?? el.offsetWidth) / 2 + 4) / this.cell;
    this.widths.set(text, (half * this.cell - 4) * 2);
    const x = Math.max(half, Math.min(this.board.w - half, c.x));
    el.style.left = `calc(var(--c) * ${x})`;
    el.style.top = `calc(var(--c) * ${Math.max(0.5, c.y - 0.95)})`;
    if (typeof el.animate !== 'function') return;
    el.getAnimations().forEach((a) => a.cancel());
    const shift = this.deps.reduced ? 0 : 1;
    el.animate(
      [
        { opacity: 0, transform: `translate(-50%, calc(-50% + ${8 * shift}px)) scale(${1 - 0.1 * shift})` },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 114 / ms },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.8 },
        { opacity: 0, transform: `translate(-50%, calc(-50% - ${8 * shift}px))` },
      ],
      { duration: ms, easing: 'ease-out' },
    );
  }
}
