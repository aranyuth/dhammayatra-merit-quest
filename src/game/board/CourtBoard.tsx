/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V4 */
/**
 * กระดานลานแสง: วาดลาน รับนิ้ว/แป้นพิมพ์ และส่งต่อเหตุการณ์ให้ Stage เล่นภาพและเสียง
 * ผู้ครอบต้องให้ความสูงที่แน่นอน (เช่น flex: 1; min-height: 0) กระดานจะขยายเต็มที่ว่าง แต่ช่องไม่เล็กกว่า 48 px
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKey, type PointerEvent as ReactPointer } from 'react';
import type { RankTierKey } from '../../types';
import { guideBearSrc, walkSheetSrc } from '../../components/rankBears';
import type { BoardAction, CourtBoardProps } from '../contracts';
import { WAVE_R2, boardOf, checkStep, dist2, holdStill, isLotus, neighbours, stateOf, step, straightTo, toggleSpare, undoOne, undoTo, waveRadius2, type Hint, type Move } from '../engine/rules';
import { deadEnd } from '../engine/hint';
import type { LevelDef, PlayInput, StepBlock } from '../types';
import { EDGE, FAR, Finger, type FingerHost } from './finger';
import { cellAt, centreOf, type Pt } from './geometry';
import { BoatArt, HandArt, HatArt, HeartArt, LampArt, MistArt, Piece } from './pieces';
import { Stage } from './stage';
import { T } from './timing';
import '../court.css';
import './board.css';

export { GATE_SHOW_MS } from './timing';

const MIN_CELL = 48;
const PAD = 16;
const TRAY = 56;
/** กันโคมแถวบนสุดชนแถบด้านบน */
const HEADROOM = 0.3;
const TIERS: readonly RankTierKey[] = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'conqueror'];
const HEAT_WORD = ['เงียบ', 'อุ่น', 'อุ่นมาก'] as const;
/** ลานที่ไม่มีให้หา ต้องไม่ใช้คำเดียวกับ "ยังไกล" (กล่องข้อความบอกเหตุผลเต็มแค่ครั้งแรก) */
const NO_SPARK = 'ไม่มีแสงจิ๋ว';
/** นิ้วไปต่อแต่หมีไปไม่ได้: บอกว่าอะไรขวาง และทำอะไรต่อได้ */
const WALL_WORD: Record<string, string> = { L: 'อ้อมโคมไปนะ', D: 'อ้อมโคมไปนะ', '#': 'อ้อมพุ่มไม้ไปนะ', '~': 'ตรงนี้เป็นน้ำ อ้อมไปนะ' };
/** ป้ายเดิมที่เดิมไม่ขึ้นซ้ำภายในเวลานี้ */
const WALL_AGAIN_MS = 2500;

const vars = (o: Record<string, string | number>) => o as CSSProperties;

function describe(level: LevelDef): string {
  const b = boardOf(level);
  const n = (chars: string) => b.cells.filter((c) => chars.includes(c)).length;
  const parts = [`ลานกว้าง ${b.w} ช่อง สูง ${b.h} ช่อง`];
  if (n('L')) parts.push(`โคม ${n('L')} ดวง`);
  if (n('D')) parts.push(`โคมใหญ่ ${n('D')} ดวง`);
  if (n('O')) parts.push(`ลานบัว ${n('O')} แห่ง`);
  if (n('U')) parts.push(`บัวตูม ${n('U')} ดอก จะบานเมื่อโคมข้าง ๆ ติด`);
  if (n('F')) parts.push(`เพื่อน ${n('F')} คน`);
  if (b.buddyStart >= 0) parts.push('มีบัดดี้สวมงอบเดินไปด้วย');
  if (b.tables) parts.push(`โต๊ะ ${b.tables} โต๊ะ`);
  if (n('B')) parts.push(`พานกลีบ ${n('B')} พาน`);
  if (b.pier.size) parts.push('มีเรือข้ามฝั่ง');
  if (level.mist?.length) parts.push('มีหมอกบัง');
  return `${parts.join(' ')} ลากน้องหมีไปที่ซุ้มดอกไม้ ใช้ลูกศรเดิน กดเว้นวรรคค้างเพื่อหยุดนิ่ง กด U เพื่อถอย`;
}

function Bear({ role, tier, home }: { role: 'hero' | 'buddy' | 'friend'; tier: RankTierKey; home?: number }) {
  return (
    <div className={`cb-actor${home !== undefined ? ' cb-friend' : ''}`} data-role={role} data-home={home}>
      <span className="cb-foot" />
      <div className="cb-body">
        <div className="cb-frame">
          <img className="cb-sheet" src={walkSheetSrc(tier)} alt="" draggable={false} />
        </div>
        <img className="cb-wai" src={guideBearSrc('wai', tier)} alt="" draggable={false} />
        {role === 'buddy' && <HatArt />}
      </div>
      {role === 'friend' && <HeartArt />}
    </div>
  );
}

/** ของนิ่งทั้งหมดของลาน วาดครั้งเดียว Stage สลับคลาสเอง (ห้ามใส่ className ที่เปลี่ยนตามสถานะที่นี่) */
const Scene = memo(function Scene({ level, tier }: { level: LevelDef; tier: RankTierKey }) {
  const b = boardOf(level);
  const mist = new Set(level.mist ?? []);
  const others = TIERS.filter((t) => t !== tier);
  const pos = (cell: number) => vars({ '--x': cell % b.w, '--y': Math.floor(cell / b.w) });
  const fog = (cell: number) => (mist.has(cell) ? ' in-mist' : '');
  const canHoldLamp = (level.spares ?? 0) > 0;
  const tile = (c: string, i: number) => {
    const water = c === '~';
    const x = i % b.w;
    const join = water
      ? (x + 1 < b.w && b.cells[i + 1] === '~' ? 'r' : '') + (x > 0 && b.cells[i - 1] === '~' ? 'l' : '') + (b.cells[i + b.w] === '~' ? 'd' : '') + (b.cells[i - b.w] === '~' ? 'u' : '')
      : '';
    const kind = water ? 'water' : c === '#' ? 'garden' : c === 'L' || c === 'D' ? 'plinth' : c === 'P' || c === 'Q' ? 'pier' : 'path';
    return (
      <span
        key={i}
        className={`cb-tile${fog(i)}`}
        data-cell={i}
        data-kind={kind}
        data-alt={(x + Math.floor(i / b.w)) % 2}
        data-join={join}
        data-cover={level.kind === 'cover' && kind === 'path' && c !== 'G' ? '' : undefined}
        style={pos(i)}
      />
    );
  };

  return (
    <>
      <div className="cb-halo" />
      <div className="cb-base" />
      <div className="cb-floor">{b.cells.map(tile)}</div>
      <canvas className="cb-glow" />
      <span className="cb-reach" />
      <svg className="cb-route" viewBox={`0 0 ${b.w} ${b.h}`} aria-hidden="true">
        <path className="cb-route-line" />
      </svg>
      {b.walkable.map((i) => (
        <img
          key={i}
          className="cb-petal"
          data-cell={i}
          src="/assets/game/petal-marigold-3.webp"
          alt=""
          draggable={false}
          style={{ ...pos(i), ...vars({ '--turn': `${(i * 137) % 360}deg` }) }}
        />
      ))}
      {b.cells.map((c, i) => {
        if ('.~SFT'.includes(c) && !(c === '.' && canHoldLamp)) return null;
        const lamp = c === 'L' || c === 'D';
        const spare = c === '.';
        const flat = c === 'O' || c === 'U' || c === 'P' || c === 'Q';
        return (
          <div
            key={i}
            className={`cb-piece${lamp || spare ? ' cb-lamp' : ''}${fog(i)}`}
            data-cell={i}
            data-ch={spare ? 'spare' : c}
            style={{ ...pos(i), zIndex: flat ? 1 : Math.floor(i / b.w) * 10 + 14 }}
          >
            {spare ? <LampArt /> : <Piece ch={c} cell={i} />}
          </div>
        );
      })}
      {b.pier.size > 0 && (
        <div className="cb-boat">
          <BoatArt />
        </div>
      )}
      {b.friends.map((i, k) => (
        <Bear key={i} role="friend" home={i} tier={others[(k + (b.buddyStart >= 0 ? 1 : 0)) % others.length]} />
      ))}
      {b.buddyStart >= 0 && <Bear role="buddy" tier={others[0]} />}
      <Bear role="hero" tier={tier} />
      {[...mist].map((i) => (
        <div key={i} className="cb-mist" data-cell={i} data-garden={b.cells[i] === '#' || undefined} style={pos(i)}>
          <MistArt v={i} />
        </div>
      ))}
      <div className="cb-shade" />
      <canvas className="cb-fx" />
      <span className="cb-pop" aria-hidden="true" />
    </>
  );
});

interface Peek {
  cell: number;
  /** เพื่อนที่มีแล้ว และจำนวนที่เส้นประสมมติให้ (เท่ากัน = ไม่มีเพื่อนให้รับเพิ่มแล้ว) */
  now: number;
  more: number;
  /** บัวยังตูม: โคม (หรือพื้นว่างที่ตั้งโคมในมือได้) ที่จะทำให้บาน null = แผ่แสงได้แล้ว */
  keys: readonly number[] | null;
}

/** แตะดูลานบัวจากไกล: เส้นทึบ = แสงไปถึงตอนนี้ เส้นประ = ถ้ามีเพื่อนเพิ่ม พร้อมวงรอบโคมที่ไปถึง */
function PeekLayer({ level, spares, fog, peek }: { level: LevelDef; spares: readonly number[]; fog: ReadonlySet<number>; peek: Peek }) {
  const b = boardOf(level);
  const c = centreOf(b.w, peek.cell);
  const near = waveRadius2(peek.now);
  const far = waveRadius2(peek.more);
  const edge = (r2: number) => Math.sqrt(r2) + 0.45;
  const asleep = peek.keys !== null;
  const lamps = asleep ? [] : [...b.lamps, ...spares].filter((l) => !fog.has(l) && dist2(b, peek.cell, l) <= far);
  // ป้ายเส้นประอยู่ใต้วง ถ้าลานหมดก่อนให้ย้ายขึ้นบน
  const below = c.y + edge(far);
  const tagY = below <= b.h ? below : c.y - edge(far) >= 0 ? c.y - edge(far) : b.h - c.y > c.y ? b.h - 0.2 : 0.2;
  return (
    <>
      <svg className="cb-hint cb-peek" viewBox={`0 0 ${b.w} ${b.h}`} aria-hidden="true">
        {far > near && <circle cx={c.x} cy={c.y} r={edge(far)} className="cb-peek-more" />}
        <circle cx={c.x} cy={c.y} r={edge(near)} className={`cb-peek-now${asleep ? ' is-asleep' : ''}`} />
        {peek.keys?.map((l) => {
          const p = centreOf(b.w, l);
          return <circle key={l} cx={p.x} cy={p.y} r="0.44" className={`cb-peek-key${b.cells[l] === '.' && !spares.includes(l) ? ' is-spare' : ''}`} />;
        })}
        {lamps.map((l) => {
          const p = centreOf(b.w, l);
          return <circle key={l} cx={p.x} cy={p.y} r="0.42" className={dist2(b, peek.cell, l) <= near ? 'cb-peek-lamp' : 'cb-peek-lamp is-more'} />;
        })}
      </svg>
      {far > near && (
        <span className="cb-peek-tag" style={vars({ '--x': Math.max(1, Math.min(b.w - 1, c.x)), '--y': tagY })}>
          เพื่อน {peek.more} คน
        </span>
      )}
    </>
  );
}

/** ใบ้: เส้นเรืองแสงตามช่องที่ควรเดิน หรือวงชี้ช่องเดียว */
function HintLayer({ level, play, hint }: { level: LevelDef; play: PlayInput; hint: Hint }) {
  const b = boardOf(level);
  if (hint.type === 'done') return null;
  const at = (cell: number) => centreOf(b.w, cell);
  const arrow = (c: Pt) =>
    `M${c.x + 0.16} ${c.y - 0.14}H${c.x - 0.06}A0.15 0.15 0 0 0 ${c.x - 0.06} ${c.y + 0.16}H${c.x + 0.1}M${c.x + 0.02} ${c.y - 0.26}L${c.x - 0.1} ${c.y - 0.14}L${c.x + 0.02} ${c.y - 0.02}`;
  const spot = (cell: number, kind: string) => {
    const c = at(cell);
    return <circle cx={c.x} cy={c.y} r="0.43" className={`cb-hint-spot is-${kind}`} />;
  };
  if (hint.type === 'walk') {
    const cells = [play.path[play.path.length - 1], ...hint.cells];
    let d = '';
    cells.forEach((cell, i) => {
      const c = at(cell);
      const boat = i > 0 && b.pier.get(cells[i - 1]) === cell && !neighbours(b, cells[i - 1]).includes(cell);
      d += `${i === 0 || boat ? 'M' : 'L'}${c.x} ${c.y}`;
    });
    return (
      <svg className="cb-hint" viewBox={`0 0 ${b.w} ${b.h}`} aria-hidden="true">
        <path d={d} className="cb-hint-glow" />
        <path d={d} className="cb-hint-line" />
        {spot(cells[cells.length - 1], 'walk')}
      </svg>
    );
  }
  if (hint.type === 'back') {
    const from = play.path.slice(hint.index);
    const d = from.map((cell, i) => `${i === 0 ? 'M' : 'L'}${at(cell).x} ${at(cell).y}`).join('');
    const c = at(play.path[hint.index]);
    return (
      <svg className="cb-hint" viewBox={`0 0 ${b.w} ${b.h}`} aria-hidden="true">
        <path d={d} className="cb-hint-back" />
        {spot(play.path[hint.index], 'back')}
        <path d={arrow(c)} className="cb-hint-arrow" />
      </svg>
    );
  }
  // โคมในมือที่ตั้งไว้แล้ว = ให้แตะเก็บคืน ไม่ใช่ตั้งเพิ่ม
  const takeBack = hint.type === 'spare' && play.spares.includes(hint.cell);
  return (
    <>
      <svg className="cb-hint" viewBox={`0 0 ${b.w} ${b.h}`} aria-hidden="true">
        {spot(hint.cell, hint.type)}
        {takeBack && <path d={arrow({ x: at(hint.cell).x + 0.3, y: at(hint.cell).y - 0.3 })} className="cb-hint-take" />}
      </svg>
      {hint.type === 'spare' && !takeBack && (
        <div className="cb-piece cb-lamp is-set is-ghost" data-ch="spare" style={vars({ '--x': hint.cell % b.w, '--y': Math.floor(hint.cell / b.w), zIndex: 90 })}>
          <LampArt />
        </div>
      )}
    </>
  );
}

/** นิ้วผีของตัวสอน วิ่งตามช่อง หรือกดค้างถ้ามีช่องเดียว */
function CoachHand({ w, cells, cell }: { w: number; cells: readonly number[]; cell: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = cells.join(',');
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    const spots = key.split(',').map((c) => centreOf(w, Number(c)));
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const to = (p: Pt, k: number) => `translate3d(${(p.x * cell).toFixed(1)}px, ${(p.y * cell).toFixed(1)}px, 0) scale(${k})`;
    if (calm) {
      el.style.transform = to(spots[spots.length - 1], 1);
      return;
    }
    const first = spots[0];
    const end = spots[spots.length - 1];
    const frames: Keyframe[] =
      spots.length === 1
        ? [
            { transform: to(first, 1.15), opacity: 0 },
            { transform: to(first, 1), opacity: 1, offset: 0.18 },
            { transform: to(first, 0.9), opacity: 1, offset: 0.3 },
            { transform: to(first, 0.9), opacity: 1, offset: 0.8 },
            { transform: to(first, 1.15), opacity: 0 },
          ]
        : [
            { transform: to(first, 1.15), opacity: 0 },
            { transform: to(first, 0.95), opacity: 1, offset: 0.12 },
            ...spots.slice(1).map((p, i) => ({ transform: to(p, 0.95), opacity: 1, offset: 0.12 + (0.7 * (i + 1)) / (spots.length - 1) })),
            { transform: to(end, 1.15), opacity: 0 },
          ];
    // ชี้ของชิ้นเดียวสี่รอบแล้วพัก ไม่บังของที่ชี้ ส่วนมือที่ลากนำทางวนจนกว่าจะเดินตาม
    const run = el.animate(frames, spots.length === 1 ? { duration: 2200, iterations: 4, fill: 'forwards' } : { duration: 900 + spots.length * 260, iterations: Infinity });
    return () => run.cancel();
  }, [key, w, cell]);
  return (
    <div ref={ref} className="cb-hand" aria-hidden="true">
      <HandArt />
    </div>
  );
}

function useReduced(): boolean {
  const [on, setOn] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setOn(q.matches);
    q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, []);
  return on;
}

interface Drag {
  id: number;
  finger: Finger;
  /** จุดและเวลาที่นิ้วเริ่มไม่ขยับ */
  rest: Pt;
  restAt: number;
  held: boolean;
  /** นิ้วนี้ใช้ดูระยะของลานบัวไปแล้ว ยกขึ้นไม่นับเป็นแตะเดิน */
  peeked: boolean;
}

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const starts = (long: readonly number[], short: readonly number[]) => short.every((v, i) => v === long[i]);

export function CourtBoard(props: CourtBoardProps) {
  const { mood, play, bonusPetals, tier, sound, hint, coachCells, locked, largeText } = props;
  // ลานกลับซ้ายขวาสร้าง object ใหม่ได้ทุกครั้งที่วาด ใช้ตัวเดิมถ้าเนื้อในเท่ากัน
  const levelRef = useRef(props.level);
  if (levelRef.current !== props.level && (levelRef.current.id !== props.level.id || !same(levelRef.current.rows.join('').split('').map((c) => c.charCodeAt(0)), props.level.rows.join('').split('').map((c) => c.charCodeAt(0))))) {
    levelRef.current = props.level;
  }
  const level = levelRef.current;
  const board = boardOf(level);
  const reduced = useReduced();

  const root = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const trayBtn = useRef<HTMLButtonElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef(props);
  latest.current = props;
  /** สถานะล่าสุดที่นิ้วทำไปแล้ว เดินนำ props ได้ภายในเฟรมเดียว */
  const live = useRef(play);
  const pending = useRef<PlayInput[]>([]);
  const drag = useRef<Drag | null>(null);
  /** ระหว่างลาก ลานต้องอยู่ใต้นิ้วที่เดิม ถึงแถบข้อความรอบ ๆ จะสูงขึ้นหรือหายไป */
  const pin = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const refit = useRef<() => void>(() => undefined);
  const spaceDown = useRef(false);
  const staged = useRef<LevelDef | null>(null);
  const [cell, setCell] = useState(MIN_CELL);
  const [armed, setArmed] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const [word, setWord] = useState('');
  const [peek, setPeek] = useState<Peek | null>(null);
  const peekNow = useRef<Peek | null>(null);
  const peekTimer = useRef(0);

  const spares = level.spares ?? 0;
  const left = spares - play.spares.length;
  const tray = spares > 0 ? TRAY : 0;

  // ---------------------------------------------------------------- ขนาด
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => {
      if (pin.current) {
        keepUnderFinger();
        return;
      }
      const byW = (el.clientWidth - PAD) / board.w;
      const byH = (el.clientHeight - tray - 14) / (board.h + HEADROOM);
      setCell(Math.max(MIN_CELL, Math.floor(Math.min(byW, byH) * 2) / 2));
    };
    refit.current = fit;
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, tray]);

  /** หน้าจอรอบ ๆ ขยับระหว่างลาก: เลื่อนลานกลับมาที่เดิมก่อนวาด */
  function keepUnderFinger(): DOMRect {
    const el = plate.current!;
    const p = pin.current;
    const r = el.getBoundingClientRect();
    if (!p || Math.abs(p.x - r.left) + Math.abs(p.y - r.top) < 0.25) return r;
    p.dx += p.x - r.left;
    p.dy += p.y - r.top;
    el.style.transform = `translate(${p.dx.toFixed(2)}px, ${p.dy.toFixed(2)}px)`;
    return el.getBoundingClientRect();
  }
  function startDrag(d: Drag) {
    const el = plate.current!;
    el.getAnimations?.().forEach((a) => a.finish());
    const r = el.getBoundingClientRect();
    pin.current = { x: r.left, y: r.top, dx: 0, dy: 0 };
    drag.current = d;
    // บัวที่ไหวอยู่ตลอดหยุดรอระหว่างลาก ทุกเฟรมเป็นของนิ้วและตัวหมี
    if (root.current) root.current.dataset.drag = '';
    // ลากใหม่ = ลองใหม่ ต้องได้คำตอบใหม่ แม้ชนที่เดิม
    lastWall.current.cell = -9;
  }
  /** จบการลากทุกแบบผ่านที่นี่: ลานกลับเข้าที่และปรับขนาดที่ค้างไว้ */
  function endDrag() {
    drag.current = null;
    delete root.current?.dataset.drag;
    const p = pin.current;
    const el = plate.current;
    if (!p || !el) return;
    pin.current = null;
    el.style.transform = '';
    refit.current();
    if (Math.abs(p.dx) + Math.abs(p.dy) > 1 && !reduced && typeof el.animate === 'function') {
      el.animate([{ translate: `${p.dx}px ${p.dy}px` }, { translate: '0 0' }], { duration: 180, easing: 'ease-out' });
    }
  }

  // ---------------------------------------------------------------- เวที
  useLayoutEffect(() => {
    if (!root.current) return;
    const p = latest.current;
    // ยศของผู้เล่นมาถึงช้ากว่าลานได้ (เข้าลานแรกหลังเปิดแอป): เปลี่ยนชุดหมี แต่นิ้วที่ลากอยู่และก้าวล่าสุดต้องไม่หลุด
    if (staged.current !== level) {
      staged.current = level;
      live.current = p.play;
      pending.current = [];
      endDrag();
      setArmed(false);
    }
    const s = new Stage(root.current, { level, mood: p.mood, bonusPetals: p.bonusPetals, sound: p.sound, reduced }, { play: live.current, state: stateOf(level, live.current, p.bonusPetals) });
    s.onFrame = watchRest;
    stage.current = s;
    return () => {
      s.destroy();
      stage.current = null;
    };
    // tier อยู่ในนี้เพราะเปลี่ยนชุดหมีแล้วต้องผูก element ใหม่
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, tier, reduced]);

  useLayoutEffect(() => {
    stage.current?.resize(cell);
  }, [cell, level, tier, reduced]);

  useLayoutEffect(() => {
    stage.current?.update({ sound, mood, bonusPetals });
  }, [sound, mood, bonusPetals]);

  // ---------------------------------------------------------------- ดูระยะลานบัวก่อนเดิน
  const endPeek = () => {
    if (!peekNow.current) return;
    window.clearTimeout(peekTimer.current);
    peekNow.current = null;
    setPeek(null);
  };
  const keepPeek = () => {
    window.clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(endPeek, T.peek);
  };
  /** สิ่งที่จะทำให้บัวตูมบาน: โคมข้าง ๆ ถ้าไม่มีแต่ลานนี้ให้โคมในมือ = พื้นว่างข้าง ๆ */
  function keysOf(c: number, state: Move['state']): number[] {
    const beside = neighbours(board, c).filter((n) => !state.fog.has(n));
    const lamps = beside.filter((n) => 'LD'.includes(board.cells[n]) || live.current.spares.includes(n));
    if (lamps.length > 0 || spares === 0) return lamps;
    return beside.filter((n) => board.cells[n] === '.' && !state.laid.has(n));
  }
  /** แตะซ้ำที่เดิม = เส้นประนับเพื่อนเพิ่มทีละคนแล้ววนกลับ คืน false ถ้าไม่ใช่ลานบัวที่มองเห็น */
  function lookAt(c: number): boolean {
    if (board.cells[c] !== 'O' && board.cells[c] !== 'U') return false;
    const state = stateOf(level, live.current, latest.current.bonusPetals);
    if (state.fog.has(c)) return false;
    const most = Math.max(state.friends, Math.min(WAVE_R2.length - 1, board.friends.length));
    const old = peekNow.current;
    const open = isLotus(level, state, c);
    const first = open ? Math.min(most, state.friends + 1) : state.friends;
    const more = old?.cell === c && old.more < most ? old.more + 1 : first;
    const next = { cell: c, now: state.friends, more, keys: open ? null : keysOf(c, state) };
    peekNow.current = next;
    setPeek(next);
    keepPeek();
    const text = !open ? 'โคมข้าง ๆ ติดแล้วบัวจะบาน' : `${state.friends > 0 ? `มีเพื่อน ${state.friends} คน ` : board.friends.length > 0 ? 'ยังไม่มีเพื่อน ' : ''}แสงไปถึงตรงนี้`;
    // วางคำบนแถวที่บังโคมน้อยที่สุด: เหนือดอกบัว ใต้ดอกบัว หรือบนดอกบัวเอง
    const at = centreOf(board.w, c);
    const hides = (dy: number) => board.lamps.filter((l) => Math.floor(l / board.w) === Math.floor(at.y) + dy && Math.abs((l % board.w) + 0.5 - at.x) < 3).length;
    const row = [-1, 1, 0].reduce((best, dy) => (at.y + dy < board.h && hides(dy) < hides(best) ? dy : best));
    stage.current?.say(text, { x: at.x, y: at.y + (row + 1) * 0.95 }, -1, T.peek);
    setWord(more > state.friends ? `${text} เส้นประคือเพื่อน ${more} คน` : text);
    return true;
  }
  useEffect(() => {
    endPeek();
    return () => window.clearTimeout(peekTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, play, locked]);

  // ---------------------------------------------------------------- สถานะจากภายนอก (ปุ่มถอย ใบ้ เริ่มใหม่ ปุ่มหยุดนิ่ง)
  useLayoutEffect(() => {
    const s = stage.current;
    if (!s || play === live.current) {
      if (play === live.current) pending.current = [];
      return;
    }
    const mine = pending.current.indexOf(play);
    if (mine >= 0) {
      pending.current.splice(0, mine + 1);
      return;
    }
    pending.current = [];
    const old = live.current;
    live.current = play;
    drag.current?.finger.drop();
    const sameSpares = same(old.spares, play.spares);
    if (sameSpares && same(old.path, play.path) && play.stills.length === old.stills.length + 1 && starts(play.stills, old.stills)) {
      const move = holdStill(level, old, bonusPetals);
      if (same(move.play.stills, play.stills)) {
        const heat = heatOf(move);
        s.breatheThen({ ...move, play }, ringColour(old), heat, () => sayHeat(move, heat));
        return;
      }
    }
    if (sameSpares && play.path.length > old.path.length && starts(play.path, old.path) && same(old.stills, play.stills)) {
      let cur = old;
      while (cur.path.length < play.path.length) {
        const r = step(level, cur, play.path[cur.path.length], bonusPetals);
        if (!r.move) break;
        cur = r.move.play;
        s.advance(cur.path.length >= play.path.length ? { ...r.move, play } : r.move);
      }
      if (cur.path.length === play.path.length) return;
    }
    const changed = [...play.spares.filter((c) => !old.spares.includes(c)), ...old.spares.filter((c) => !play.spares.includes(c))];
    if (changed.length === 1 && same(old.path, play.path) && same(old.stills, play.stills)) {
      const move = toggleSpare(level, old, changed[0], bonusPetals);
      if (move) {
        s.advance({ ...move, play });
        return;
      }
    }
    s.rewind(play, stateOf(level, play, bonusPetals));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);

  useEffect(() => {
    if (!locked) return;
    endDrag();
    spaceDown.current = false;
    stage.current?.cancelHold();
    setArmed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  useEffect(() => {
    if (left <= 0) setArmed(false);
  }, [left]);

  // ---------------------------------------------------------------- คำสั่ง
  const head = () => live.current.path[live.current.path.length - 1];

  function commit(move: Move, action: BoardAction, show = true) {
    endPeek();
    live.current = move.play;
    pending.current.push(move.play);
    if (show) stage.current?.advance(move);
    latest.current.onPlay(move, action);
  }

  const lastWall = useRef({ cell: -9, at: 0 });
  /** ป้ายสั้น ๆ ตรงที่นิ้วติด และพื้นช่องนั้นอุ่นขึ้นวูบหนึ่ง */
  function tellWall(cell: number, reason: StepBlock | 'far', dir: Pt) {
    const now = performance.now();
    if (lastWall.current.cell === cell && now - lastWall.current.at < WALL_AGAIN_MS) return;
    lastWall.current = { cell, at: now };
    const from = centreOf(board.w, head());
    const hidden = cell >= 0 && stateOf(level, live.current, latest.current.bonusPetals).fog.has(cell);
    // ถูกตัดขาดจากซุ้มแล้ว: ห้ามชวนอ้อม เพราะไม่มีทางอ้อม
    const end = cell === EDGE || reason === 'far' ? null : deadEnd(level, live.current, latest.current.bonusPetals);
    const text =
      end ? ('lamp' in end ? 'เก็บโคมที่ตั้งไว้ก่อนนะ' : 'ทางขาดแล้ว ถอยก่อนนะ')
      : reason === 'far' ? 'ลากจากน้องหมีทีละช่องนะ'
      : cell === EDGE ? 'สุดลานแล้ว'
      : reason === 'petal-laid' ? 'ปูกลีบแล้ว อ้อมไปนะ'
      : reason === 'no-petals' ? 'กลีบหมดแล้ว'
      : hidden && board.cells[cell] !== '#' ? 'ไปทางนี้ไม่ได้ อ้อมไปนะ'
      : live.current.spares.includes(cell) ? WALL_WORD.L
      : WALL_WORD[board.cells[cell]] ?? 'ลองอ้อมไปอีกทาง';
    if (cell >= 0) stage.current?.warm(cell);
    // นิ้วบังช่องที่ขวางอยู่: ป้ายจึงอยู่เหนือทั้งนิ้ว ช่องนั้น และน้องหมี
    const spot = cell >= 0 ? centreOf(board.w, cell) : { x: from.x + dir.x, y: from.y + dir.y };
    const tip = drag.current?.finger.last ?? from;
    stage.current?.tell(text, { x: spot.x, y: Math.min(spot.y, tip.y, from.y) }, Math.max(from.y, tip.y));
    // กลีบหมด/ปูแล้ว หน้าจอประกาศเองอยู่แล้ว
    if (reason !== 'petal-laid' && reason !== 'no-petals') setWord(text);
  }

  /** นิ้วเลยไปแล้วแต่ไม่มีก้าวให้เดินตาม */
  function bump(cell: number, dir: Pt) {
    stage.current?.blocked(dir);
    if (cell >= 0) stage.current?.nudge(cell);
    const laid = cell >= 0 && live.current.path.includes(cell);
    tellWall(cell, cell === FAR ? 'far' : laid ? 'petal-laid' : 'blocked', dir);
  }

  function walk(to: number): boolean {
    const from = head();
    const r = step(level, live.current, to, latest.current.bonusPetals);
    if (r.move) {
      commit(r.move, 'step');
      return true;
    }
    if (r.blocked !== 'at-gate') {
      const a = centreOf(board.w, from);
      const b = centreOf(board.w, to);
      stage.current?.blocked({ x: Math.sign(b.x - a.x), y: Math.sign(b.y - a.y) });
      stage.current?.nudge(r.blocked === 'table-order' ? board.cells.indexOf(String(stateOf(level, live.current, latest.current.bonusPetals).tablesDone + 1) as (typeof board.cells)[number]) : to);
      if (r.blocked === 'table-order') stage.current?.say('โต๊ะก่อนหน้าก่อนนะ');
      else tellWall(to, r.blocked, { x: Math.sign(b.x - a.x), y: Math.sign(b.y - a.y) });
    }
    latest.current.onBlocked(r.blocked, to);
    return false;
  }

  /** ช่องทแยงที่ผ่านมุมไหนก็ไปไม่ถึง: ตอบเหมือนก้าวที่ไปไม่ได้ ไม่เงียบ */
  function refuse(to: number, via: number) {
    const bonus = latest.current.bonusPetals;
    const one = step(level, live.current, via, bonus);
    const reason = one.move ? checkStep(level, one.move.play, to, bonus) : one.blocked;
    const a = centreOf(board.w, head());
    const b = centreOf(board.w, to);
    stage.current?.blocked({ x: Math.sign(b.x - a.x) * 0.7, y: Math.sign(b.y - a.y) * 0.7 });
    stage.current?.nudge(to);
    tellWall(to, reason ?? 'blocked', { x: 0, y: 0 });
    latest.current.onBlocked(reason ?? 'blocked', to);
  }

  function back(next: PlayInput) {
    if (next.path.length === live.current.path.length && next.stills.length === live.current.stills.length) return;
    const state = stateOf(level, next, latest.current.bonusPetals);
    endPeek();
    live.current = next;
    pending.current.push(next);
    stage.current?.rewind(next, state);
    latest.current.onPlay({ play: next, state, events: [] }, 'undo');
  }

  /** แตะพื้นโดยยังไม่หยิบโคม: บอกให้หยิบก่อน นิ้วที่พลาดจะได้ไม่ตั้งโคมให้เอง */
  function askTray(c: number) {
    const text = 'แตะโคมในมือก่อนนะ';
    const at = centreOf(board.w, c);
    stage.current?.tell(text, at, at.y);
    setWord(text);
    if (!reduced) trayBtn.current?.animate?.([{ scale: 1 }, { scale: 1.07 }, { scale: 1 }], { duration: 320, iterations: 2, easing: 'ease-out' });
  }

  function lampAt(c: number): boolean {
    const move = toggleSpare(level, live.current, c, latest.current.bonusPetals);
    if (!move) return false;
    commit(move, 'spare');
    return true;
  }

  const ringColour = (p: PlayInput) => {
    const css = stage.current?.fx.palette;
    if (!css) return '';
    return isLotus(level, stateOf(level, p, latest.current.bonusPetals), p.path[p.path.length - 1]) ? css.lotus : css.soft;
  };

  /** ความอุ่นของแสงจิ๋วรอบหัวแถว (หรือบัดดี้) 0 เงียบ 1 อุ่น 2 อุ่นมาก */
  function heatOf(m: { play: PlayInput; state: Move['state'] }): number {
    if (level.secret === undefined) return 0;
    const spots = [m.state.head];
    const mate = m.state.buddyPath[m.state.buddyPath.length - 1];
    if (mate !== undefined) spots.push(mate);
    const d = Math.min(...spots.map((c) => dist2(board, c, level.secret!)));
    return d <= 8 ? 2 : d <= 18 ? 1 : 0;
  }

  function sayHeat(move: Move, heat: number, casual = false) {
    if (move.events.some((e) => e.type === 'secret')) {
      stage.current?.say('พบแสงจิ๋วแล้ว', undefined, 3);
      setWord('พบแสงจิ๋วแล้ว');
      return;
    }
    // พบไปแล้ว หรือวงแสงกำลังแผ่และไม่มีอะไรอุ่น: ไม่พูดแทรก
    if (move.state.secretFound || (heat === 0 && (casual || move.events.length > 0))) return;
    const text = heat === 0 && board.cells[move.state.head] === 'U' && !move.state.blooms.has(move.state.head) ? 'รอโคมข้าง ๆ ติดก่อน' : level.secret === undefined ? NO_SPARK : HEAT_WORD[heat];
    stage.current?.say(text, undefined, heat);
    setWord(text);
  }

  function beginHold(already: number) {
    const s = stage.current;
    if (!s || latest.current.locked) return;
    const p = live.current;
    const heat = heatOf({ play: p, state: stateOf(level, p, latest.current.bonusPetals) });
    setWord('');
    s.startHold(ringColour(p), heat, () => {
      // นิ้วที่ลากมาแล้วหยุดคิดเฉย ๆ ไม่ต้องได้ยินคำว่า เงียบ ทุกครั้ง
      const casual = !!drag.current?.finger.moved;
      if (drag.current) drag.current.held = true;
      const move = holdStill(level, live.current, latest.current.bonusPetals);
      const fresh = move.play !== live.current;
      if (fresh) {
        live.current = move.play;
        pending.current.push(move.play);
        s.release(move, () => sayHeat(move, heat, casual));
        latest.current.onPlay(move, 'still');
      } else {
        const cellNow = head();
        if (isLotus(level, move.state, cellNow)) s.echoWave(cellNow, waveRadius2(move.state.friends));
        sayHeat(move, heat, casual);
      }
    }, already);
  }

  // ---------------------------------------------------------------- นิ้ว
  const toPt = useCallback((e: { clientX: number; clientY: number }, r: DOMRect = plate.current!.getBoundingClientRect()): Pt => {
    return { x: ((e.clientX - r.left) / r.width) * board.w, y: ((e.clientY - r.top) / r.height) * board.h };
  }, [board]);

  /** เรียกทุกเฟรมระหว่างนิ้วแตะ: ครบ 350 ms โดยไม่ขยับ = เริ่มวงหายใจ */
  const watchRest = (now: number): boolean => {
    const d = drag.current;
    if (!d) return false;
    const f = d.finger;
    if (!f.engaged && !f.moved && !d.peeked && !latest.current.locked && now - d.restAt >= T.peekDelay) d.peeked = lookAt(f.origin);
    if (d.held || !f.engaged || stage.current?.holding || latest.current.locked) return true;
    if (now - d.restAt < T.holdDelay) return true;
    if (f.atHead()) beginHold(now - d.restAt);
    return true;
  };

  /** นิ้วเรียกผ่าน ref เสมอ: ลานวาดใหม่กลางการลากก็ยังใช้คำสั่งชุดล่าสุด */
  const acts = useRef({ walk, back, refuse, bump });
  acts.current = { walk, back, refuse, bump };
  const host = useMemo<FingerHost>(
    () => ({
      level,
      bonus: () => latest.current.bonusPetals,
      play: () => live.current,
      walk: (c) => acts.current.walk(c),
      back: (p) => acts.current.back(p),
      refuse: (c, via) => acts.current.refuse(c, via),
      bump: (c, dir) => acts.current.bump(c, dir),
    }),
    [level],
  );

  function onDown(e: ReactPointer<HTMLDivElement>) {
    // นิ้วที่สองไม่นับ แต่ถ้านิ้วแรกหายไปโดยไม่บอก (ไม่มี pointerup) นิ้วใหม่ต้องเริ่มได้
    if (locked || (drag.current && !e.isPrimary) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const at = toPt(e);
    // เลยขอบลานเล็กน้อยก็นับ: หัวน้องหมีแถวบนสุด และนิ้วที่ลากต่ำกว่าแถวล่างสุด
    const edge = (v: number, n: number) => (v < 0 && v > -0.35 ? 0 : v >= n && v < n + 0.35 ? n - 0.001 : v);
    const c = cellAt(board.w, board.h, { x: edge(at.x, board.w), y: edge(at.y, board.h) });
    if (c < 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // pointer จำลองไม่มีให้จับ
    }
    if (armed) {
      if (lampAt(c)) setCursor(-1);
      else stage.current?.say('ตั้งโคมบนพื้นว่างนะ', centreOf(board.w, c));
      return;
    }
    const h = head();
    const onBear = c !== h && !!stage.current?.heroUnder(at);
    startDrag({ id: e.pointerId, finger: new Finger(host, at, onBear ? h : c, onBear), rest: at, restAt: performance.now(), held: false, peeked: false });
    stage.current?.wake();
  }

  function onMove(e: PointerEvent) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || locked) return;
    const list = e.getCoalescedEvents?.() ?? [];
    const r = keepUnderFinger();
    for (const p of list.length ? list : [e]) {
      const pt = toPt(p, r);
      if (Math.hypot(pt.x - d.rest.x, pt.y - d.rest.y) > Math.max(0.16, 9 / cell)) {
        d.rest = pt;
        d.restAt = performance.now();
        d.held = false;
        if (stage.current?.holding) stage.current.cancelHold();
      }
      d.finger.move(pt);
    }
    // หัวแถวเปลี่ยนเมื่อไร นับเวลานิ่งใหม่
    stage.current?.wake();
  }

  function tap(c: number) {
    const p = live.current;
    if (c === head()) {
      stage.current?.greet();
      return;
    }
    const i = p.path.indexOf(c);
    if (i >= 0) {
      back(undoTo(level, p, i));
      return;
    }
    if (p.spares.includes(c)) {
      lampAt(c);
      return;
    }
    const line = straightTo(level, p, c, bonusPetals);
    if (line.length) {
      for (const next of line) if (!walk(next)) break;
      return;
    }
    if (neighbours(board, head()).includes(c)) {
      walk(c);
      return;
    }
    if (lookAt(c)) return;
    if (left > 0 && toggleSpare(level, p, c, bonusPetals)) {
      askTray(c);
      return;
    }
    stage.current?.greet();
  }

  function onUp(e: PointerEvent) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const wasHolding = stage.current?.holding;
    stage.current?.cancelHold();
    if (!locked && !d.held && !d.peeked && e.type === 'pointerup') d.finger.release();
    endDrag();
    const { origin } = d.finger;
    const moved = !d.finger.tapped;
    if (d.peeked && !moved) {
      keepPeek();
      return;
    }
    if (!locked && !moved && !d.held && !wasHolding && e.type === 'pointerup') tap(origin);
  }

  // ฟังที่ window: ลานวาดใหม่ หรือการจับนิ้วหลุดกลางคัน การลากก็ไม่ขาด จบเมื่อยกนิ้วจริงเท่านั้น
  const finger = useRef({ onMove, onUp });
  finger.current = { onMove, onUp };
  useEffect(() => {
    const move = (e: PointerEvent) => finger.current.onMove(e);
    const up = (e: PointerEvent) => finger.current.onUp(e);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, []);

  // กระดานรับนิ้วเองทั้งหมด: ถ้าปล่อยให้เบราว์เซอร์แปลการลากเป็นการปัด การยกนิ้วทั้งที่ยังไหลจะทำให้มันกลืน click ของปุ่มถัดไป
  useEffect(() => {
    const el = plate.current;
    if (!el) return;
    const own = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchmove', own, { passive: false });
    return () => el.removeEventListener('touchmove', own);
  }, []);

  // ---------------------------------------------------------------- โคมในมือ: แตะเพื่อเลือก หรือลากจากถาดลงลาน
  const lift = useRef<{ id: number; x: number; y: number; far: boolean; cell: number } | null>(null);

  function ghostTo(e: ReactPointer<HTMLElement>) {
    const g = ghost.current;
    const l = lift.current;
    if (!g || !l) return;
    // โคมลอยเหนือนิ้วเล็กน้อย นิ้วจึงไม่บังช่องที่จะวาง
    const p = toPt({ clientX: e.clientX, clientY: e.clientY - cell * 0.45 });
    const c = cellAt(board.w, board.h, p);
    l.cell = c >= 0 && toggleSpare(level, live.current, c, bonusPetals) && !live.current.spares.includes(c) ? c : -1;
    g.style.setProperty('--x', String(l.cell >= 0 ? l.cell % board.w : p.x - 0.5));
    g.style.setProperty('--y', String(l.cell >= 0 ? Math.floor(l.cell / board.w) : p.y - 0.5));
    g.classList.add('is-on');
    g.classList.toggle('is-ok', l.cell >= 0);
  }

  const trayDown = (e: ReactPointer<HTMLButtonElement>) => {
    if (locked || left <= 0) return;
    lift.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false, cell: -1 };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // pointer จำลองไม่มีให้จับ
    }
  };
  const trayMove = (e: ReactPointer<HTMLButtonElement>) => {
    const l = lift.current;
    if (!l || l.id !== e.pointerId) return;
    if (!l.far && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 12) return;
    if (!l.far) setArmed(true);
    l.far = true;
    ghostTo(e);
  };
  const trayUp = (e: ReactPointer<HTMLButtonElement>) => {
    const l = lift.current;
    if (!l || l.id !== e.pointerId) return;
    ghost.current?.classList.remove('is-on', 'is-ok');
    if (!l.far) {
      lift.current = null;
      return; // onClick จัดการ
    }
    if (e.type === 'pointerup' && l.cell >= 0) lampAt(l.cell);
    setArmed(false);
    // กัน click ที่ตามมาหลังลาก
    window.setTimeout(() => {
      lift.current = null;
    }, 0);
  };
  const trayClick = () => {
    if (lift.current?.far) return;
    setArmed((v) => !v);
    setCursor(-1);
  };

  // ---------------------------------------------------------------- แป้นพิมพ์
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const focus = document.activeElement;
    const mine = !!root.current?.contains(focus);
    if (e.type === 'keyup') {
      if (e.code === 'Space' && spaceDown.current) {
        spaceDown.current = false;
        stage.current?.cancelHold();
      }
      return;
    }
    if (locked || e.ctrlKey || e.metaKey || e.altKey || (!mine && focus && focus !== document.body)) return;
    const onButton = focus instanceof HTMLButtonElement;
    const dir = { ArrowUp: -board.w, ArrowDown: board.w, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (dir !== undefined) {
      e.preventDefault();
      const from = armed && cursor >= 0 ? cursor : head();
      const x = from % board.w;
      if ((dir === -1 && x === 0) || (dir === 1 && x === board.w - 1) || from + dir < 0 || from + dir >= board.cells.length) {
        if (!armed) bump(EDGE, { x: Math.sign(dir % board.w), y: dir % board.w === 0 ? Math.sign(dir) : 0 });
        return;
      }
      const to = from + dir;
      if (armed) {
        setCursor(to);
        return;
      }
      if (spaceDown.current) return;
      const { path } = live.current;
      if (path.length > 1 && to === path[path.length - 2]) back(undoOne(level, live.current));
      else walk(to);
      return;
    }
    if (armed && cursor >= 0 && (e.key === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      if (!e.repeat && !lampAt(cursor)) stage.current?.say('ตั้งโคมบนพื้นว่างนะ', centreOf(board.w, cursor));
      return;
    }
    if (e.key === 'Escape' && armed) {
      e.stopPropagation();
      setArmed(false);
      return;
    }
    if (e.code === 'Space' && !onButton) {
      e.preventDefault();
      if (e.repeat || spaceDown.current) return;
      spaceDown.current = true;
      beginHold(0);
      return;
    }
    if (e.code === 'KeyU' && !e.repeat) back(undoOne(level, live.current));
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', f);
    window.addEventListener('keyup', f);
    return () => {
      window.removeEventListener('keydown', f);
      window.removeEventListener('keyup', f);
    };
  }, []);

  const label = useMemo(() => describe(level), [level]);
  const stopSpace = (e: ReactKey) => {
    if (armed && cursor >= 0 && e.code === 'Space') e.preventDefault();
  };

  return (
    <div
      ref={root}
      className={`court court-board${armed ? ' is-armed' : ''}${locked ? ' is-locked' : ''}${largeText ? ' is-large' : ''}${reduced ? ' is-calm' : ''}`}
      data-mood={mood}
      style={vars({ '--c': `${cell}px`, '--w': board.w, '--h': board.h, minHeight: board.h * MIN_CELL + 8 + tray })}
    >
      <div
        ref={plate}
        className="cb-plate"
        role="application"
        aria-label={label}
        tabIndex={0}
        onPointerDown={onDown}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Scene key={`${level.id}${level.rows[0]}${tier}`} level={level} tier={tier} />
        {peek && <PeekLayer level={level} spares={play.spares} fog={stateOf(level, play, bonusPetals).fog} peek={peek} />}
        {hint && <HintLayer level={level} play={play} hint={hint} />}
        {coachCells && coachCells.length > 0 && <CoachHand w={board.w} cells={coachCells} cell={cell} />}
        {armed && cursor >= 0 && <span className="cb-cursor" style={vars({ '--x': cursor % board.w, '--y': Math.floor(cursor / board.w) })} />}
        {spares > 0 && (
          <div ref={ghost} className="cb-piece cb-lamp is-set cb-drag" data-ch="spare">
            <LampArt />
          </div>
        )}
      </div>
      {spares > 0 && (
        <button
          ref={trayBtn}
          type="button"
          className="cb-tray"
          aria-pressed={armed}
          disabled={left <= 0 || locked}
          onPointerDown={trayDown}
          onPointerMove={trayMove}
          onPointerUp={trayUp}
          onPointerCancel={trayUp}
          onClick={trayClick}
          onKeyDown={stopSpace}
        >
          <span className="cb-tray-lamps" aria-hidden="true">
            {Array.from({ length: spares }, (_, i) => (
              <img key={i} src="/assets/game/lamp-stand-unlit.webp" alt="" data-used={i >= left ? '' : undefined} draggable={false} />
            ))}
          </span>
          <span className="cb-tray-text">{left <= 0 ? 'ตั้งโคมครบแล้ว' : armed ? 'แตะพื้นที่จะตั้งโคม' : `โคมในมือ ${left}\u00a0ดวง`}</span>
        </button>
      )}
      <span className="cb-sr" aria-live="polite">
        {word}
      </span>
    </div>
  );
}
