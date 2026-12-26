/* Hallmark · pre-emit critique: P5 H5 E4 S5 R5 V5 */
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ArrowRight, Pause, Play, X } from 'lucide-react';
import { guideBearSrc } from '../../components/rankBears';
import '../court.css';
import './hub.css';
import { CHAPTERS, chapterOf, dayDef } from '../content/days';
import type { CourtFinaleProps } from '../contracts';
import { deedTotal, friendFlags, LAST_DAY, lightTotal, litFlags, litOfDay, prefersReduced } from './model';
import { flatten, pictureOf, seeded } from './pictures';
import { drawBackdrop, drawGlow, drawPicture, fitCanvas, PICTURE_RATIO, readPalette } from './sky';
import { MoreBelow } from './MoreBelow';
import { TeachingText, useTeaching } from './TeachingSheet';

/** ผืนเดียวของทั้งเดือน: 5 ภาพเรียงขึ้นไปหาดวงตะวัน ทางเดินต่อเข้าถนนดอกไม้ของภาพสุดท้ายพอดี */
const WORLD = { w: 1000, h: 1400 };
const FRAMES = [
  { x: 30, y: 940, w: 430 },
  { x: 535, y: 915, w: 430 },
  { x: 550, y: 480, w: 410 },
  { x: 45, y: 480, w: 400 },
  { x: 260, y: 15, w: 480 },
];
const ROAD = flatten(
  'M 40 1350 C 200 1395 330 1330 500 1350 C 700 1375 1000 1400 985 1150 C 975 960 900 885 740 885 C 560 885 460 905 300 885 C 120 870 10 800 15 640 C 20 470 130 462 260 462 C 380 462 470 470 500 456',
);
const ROAD_LEN = (() => {
  const len = [0];
  for (let i = 1; i < ROAD.length; i += 1) len.push(len[i - 1] + Math.hypot(ROAD[i][0] - ROAD[i - 1][0], ROAD[i][1] - ROAD[i - 1][1]));
  return len;
})();
const roadAt = (s: number): { x: number; y: number } => {
  const want = Math.min(1, Math.max(0, s)) * ROAD_LEN[ROAD_LEN.length - 1];
  let i = 1;
  while (i < ROAD_LEN.length - 1 && ROAD_LEN[i] < want) i += 1;
  const t = (want - ROAD_LEN[i - 1]) / (ROAD_LEN[i] - ROAD_LEN[i - 1] || 1);
  return { x: ROAD[i - 1][0] + (ROAD[i][0] - ROAD[i - 1][0]) * t, y: ROAD[i - 1][1] + (ROAD[i][1] - ROAD[i - 1][1]) * t };
};
/** ช่วงของทางที่อยู่ใต้ภาพแต่ละช่วง */
const SPAN = [[0.02, 0.13], [0.18, 0.3], [0.45, 0.57], [0.61, 0.76], [0.9, 1]] as const;
const daySpot = (day: number): number => {
  const c = chapterOf(day);
  const [a, b] = SPAN[c.chapter - 1];
  return a + ((b - a) * (day - c.from)) / (c.to - c.from);
};

/** เวลาที่แสงถึงแต่ละวัน (มิลลิวินาทีของการกดค้าง): ครบทุกวันราว 17 วินาที เริ่มช้า กลางเดือนไหลลื่น สามวันสุดท้ายช้าลงอีกครั้ง */
const STEP_MS = 415;
const TAIL_MS = 900;
/** วันที่ไม่มีแสงผ่านไปเร็ว: คนที่เล่นไม่กี่วันไม่ต้องกดค้างรอทางมืด */
const timeline = (active: boolean[]): { arrive: number[]; run: number } => {
  const gap = Array.from({ length: LAST_DAY }, (_, i) => {
    const day = i + 1;
    const turn = day > 1 && chapterOf(day) !== chapterOf(day - 1) ? 0.9 : 0;
    return (active[i] ? (day <= 3 || day >= 29 ? 1.7 : 1) : 0.25) + turn;
  });
  let sum = 0;
  const arrive = gap.map((g) => (sum += g * STEP_MS));
  return { arrive, run: sum + TAIL_MS };
};
const REVEAL_MS = 3600;
/** หลังถอยกล้อง: เส้นทองของเราอยู่ลำพังครู่หนึ่ง แล้วเส้นของเพื่อนค่อย ๆ ลากมาต่อ */
const FRIENDS_AT = 1900 + 700;
const FRIENDS_MS = 1600;
const FLY = 640;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

const FRIENDS_LINE = 'ส่วนที่เหลือ เพื่อนร่วมทางช่วยกันจุด';

type Phase = 'hold' | 'reveal' | 'end';

export function CourtFinale({ state, tier, sound, onDone, onClose }: CourtFinaleProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLHeadingElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('hold');
  const [day, setDay] = useState(0);
  const [holding, setHolding] = useState(false);
  const [auto, setAuto] = useState(false);
  const [round, setRound] = useState(0);
  /** เส้นของเพื่อนเริ่มลากแล้ว */
  const [joined, setJoined] = useState(false);
  const running = phase === 'hold' && (holding || auto);
  const runRef = useRef(running);
  runRef.current = running;
  const { teaching, failed } = useTeaching(dayDef(LAST_DAY).teachingId);

  const flags = useMemo(() => CHAPTERS.map((c) => litFlags(state, c.chapter)), [state]);
  const active = useMemo(
    () => Array.from({ length: LAST_DAY }, (_, i) => {
      const l = litOfDay(state, i + 1);
      return l.small + l.gold + l.spark > 0;
    }),
    [state],
  );
  const { arrive, run } = useMemo(() => timeline(active), [active]);
  const lent = useMemo(() => CHAPTERS.map((c) => friendFlags(state, c.chapter)), [state]);
  const goldCount = useMemo(() => CHAPTERS.map((c) => pictureOf(c.chapter).points.filter((p) => p.kind === 'gold').length), []);
  const hasLent = lent.some((f) => f.some(Boolean));
  const revealMs = hasLent ? FRIENDS_AT + FRIENDS_MS + 900 : REVEAL_MS;
  const friends = state.friendsTotal ?? 0;
  const mine = lightTotal(state);
  const deeds = deedTotal(state);

  // เสียง: นิ่งขณะกดค้าง กลับมาเมื่อปล่อย
  useEffect(() => (running ? sound.holdStart() : undefined), [running, sound]);
  useEffect(() => {
    sound.ambience('night', 0);
    return () => sound.ambience(null);
  }, [sound]);

  // แป้นพิมพ์: กด Space ค้าง ใช้ได้ทุกจุดยกเว้นตอนโฟกัสอยู่ที่ปุ่มอื่น
  useEffect(() => {
    if (phase !== 'hold') return;
    const mineKey = (e: KeyboardEvent) => e.code === 'Space' && !(e.target as HTMLElement).closest?.('button:not(.fin-pad)');
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (!mineKey(e)) return;
      e.preventDefault();
      if (!e.repeat) setHolding(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (mineKey(e)) e.preventDefault();
      setHolding(false);
    };
    const release = () => setHolding(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, [phase, onClose]);

  useEffect(() => {
    if (phase !== 'end') return;
    endRef.current?.focus({ preventScroll: true });
    fresh.current = { at: performance.now(), touched: false };
  }, [phase]);

  // นิ้วที่กดค้างมาจากฉากก่อน พอยกขึ้นตรงปุ่มจะกลายเป็นคลิก: นับเฉพาะการแตะที่เริ่มใหม่บนแผ่นนี้
  const fresh = useRef({ at: 0, touched: false });
  const guardClick = (e: MouseEvent) => {
    const byKey = e.detail === 0;
    if (performance.now() - fresh.current.at >= 600 && (byKey || fresh.current.touched)) return;
    e.preventDefault();
    e.stopPropagation();
  };

  // วงวาดหลัก: เวลาเดินเฉพาะตอนนิ่ง ปล่อยแล้วแสงรอ
  useEffect(() => {
    const canvas = canvasRef.current!;
    const pal = readPalette(canvas);
    const quiet = prefersReduced();
    const lamp = new Image();
    lamp.src = '/assets/game/lamp-stand-lit.webp';
    const petal = new Image();
    petal.src = '/assets/game/petal-marigold-3.webp';

    const rand = seeded(311);
    const others = Array.from({ length: Math.min(620, Math.max(0, state.togetherLights - mine)) }, () => ({
      x: -260 + rand() * (WORLD.w + 520),
      y: -420 + rand() * (WORLD.h + 1300),
      r: 0.7 + rand() * 1.3,
      warm: rand() < 0.45,
    }));

    let raf = 0;
    let prev = performance.now();
    let clock = 0;
    let speed = 0;
    let arrived = 0;
    let revealAt = 0;
    let ended = false;
    let together = false;
    let mid = 0;
    /** เวลาจริงที่จุดของแต่ละวันเริ่มบินออกจากดวงแสง */
    const lift = new Float64Array(LAST_DAY + 1).fill(Infinity);
    let cam: { x: number; y: number; k: number } | null = null;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(250, now - prev);
      prev = now;
      const { ctx, w, h } = fitCanvas(canvas);
      if (!w || !h) return;

      // --- เวลา ---
      const want = runRef.current ? 1 : 0;
      speed += (want - speed) * (1 - Math.exp(-dt / 130));
      if (speed < 0.01 && !want) speed = 0;
      if (!revealAt) clock = Math.min(run, clock + dt * speed);
      while (arrived < LAST_DAY && clock >= arrive[arrived]) {
        arrived += 1;
        lift[arrived] = now;
        const c = chapterOf(arrived);
        if (active[arrived - 1]) sound.light(arrived - c.from, 0);
        else if (arrived % 3 === 0) sound.step(arrived);
        if (arrived === c.to) sound.bigLight(260);
        sound.ambience('night', arrived / LAST_DAY);
        // วันที่ไม่มีแสง ผ่านไปเงียบ ๆ ไม่เอ่ยชื่อ
        if (active[arrived - 1]) setDay(arrived);
      }
      if (ringRef.current) ringRef.current.style.strokeDashoffset = String(1 - clock / run);
      if (!revealAt && clock >= run) {
        revealAt = now;
        setPhase('reveal');
        sound.wave(13);
        sound.finish(3);
      }
      const since = revealAt ? now - revealAt : 0;
      if (hasLent && !together && since > FRIENDS_AT) {
        together = true;
        setJoined(true);
        sound.wave(13);
      }
      if (revealAt && !ended && since > revealMs) {
        ended = true;
        setPhase('end');
      }

      // --- ตำแหน่งดวงแสงบนทาง ---
      const n = arrived;
      const t0 = n === 0 ? 0 : arrive[n - 1];
      const t1 = n >= LAST_DAY ? run : arrive[n];
      const s0 = n === 0 ? 0 : daySpot(n);
      const s1 = n >= LAST_DAY ? 1 : daySpot(n + 1);
      const s = s0 + (s1 - s0) * ease(clamp((clock - t0) / (t1 - t0 || 1)));
      const orb = roadAt(s);

      // --- กล้อง: ตามแสงไปใกล้ ๆ แล้วถอยออกให้เห็นทั้งเดือน ---
      const settle = ended ? ease(clamp((since - revealMs) / 1100)) : 0;
      // ก่อนถอยกล้อง ภาพอยู่เหนือแผงกดค้างเสมอ ไม่ว่าจอเตี้ยหรืออักษรใหญ่
      const stageH = h - (hudRef.current?.offsetHeight ?? h * 0.4) + 28;
      const viewH = revealAt ? h * (1 - 0.54 * settle) : stageH;
      const whole = { x: WORLD.w / 2, y: WORLD.h / 2, k: Math.min((w * 0.96) / WORLD.w, (viewH * 0.94) / WORLD.h) };
      let goal = whole;
      if (!revealAt && !quiet) {
        const f = FRAMES[chapterOf(Math.max(1, n)).chapter - 1];
        const k = Math.min(w / 500, stageH / 540);
        const cx = f.x + f.w / 2;
        const cy = f.y + (f.w * PICTURE_RATIO) / 2;
        goal = { x: cx + (orb.x - cx) * 0.3, y: cy + (orb.y - cy) * 0.3 + 40, k };
      }
      if (!cam) cam = { ...goal };
      else {
        const a = quiet ? 1 : 1 - Math.exp(-dt / (revealAt ? 620 : 420));
        cam.x += (goal.x - cam.x) * a;
        cam.y += (goal.y - cam.y) * a;
        cam.k *= (goal.k / cam.k) ** a;
      }
      const k = cam.k;
      mid += ((revealAt ? viewH / 2 : stageH * 0.52) - mid) * (mid ? 1 - Math.exp(-dt / 500) : 1);
      const midY = quiet ? viewH / 2 : mid;
      const X = (x: number) => w / 2 + (x - cam!.x) * k;
      const Y = (y: number) => midY + (y - cam!.y) * k;

      ctx.fillStyle = pal.ground;
      ctx.globalAlpha = 1;
      ctx.fillRect(0, 0, w, h);
      drawBackdrop(ctx, pal, w, h, 31, quiet ? 0 : now);

      // แสงของทุกคน: ปรากฏเป็นวงออกจากกลางผืนตอนถอยกล้อง
      const waveR = revealAt ? ((since - 500) / 2400) * 1500 : -1;
      if (revealAt) {
        for (let i = 0; i < others.length; i += 1) {
          const o = others[i];
          const a = quiet ? clamp(since / 900) : clamp((waveR - Math.hypot(o.x - 500, o.y - 700)) / 160);
          if (a <= 0) continue;
          drawGlow(ctx, o.warm ? pal.flameSoft : pal.ink, X(o.x), Y(o.y), 5.5 * o.r, a * (0.62 + 0.2 * Math.sin(now / 800 + i)));
        }
        if (!quiet && waveR > 0 && waveR < 1500) {
          ctx.globalAlpha = 0.5 * (1 - waveR / 1500);
          ctx.strokeStyle = pal.flameSoft;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(X(500), Y(700), waveR * k, 0, 7);
          ctx.stroke();
        }
      }

      // กลีบที่ปูไปตามทางที่แสงผ่าน
      const total = ROAD_LEN[ROAD_LEN.length - 1];
      const size = Math.max(3.4, 21 * k);
      for (let d = 0, i = 0; d <= s * total; d += 25, i += 1) {
        const p = roadAt(d / total);
        const x = X(p.x);
        const y = Y(p.y + (i % 2 ? 7 : -7));
        if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
        ctx.globalAlpha = 0.92 * clamp((s * total - d) / 40 + 0.2);
        if (petal.complete && petal.naturalWidth) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(i * 2.4);
          ctx.drawImage(petal, -size / 2, -size / 2, size, size * (petal.naturalHeight / petal.naturalWidth));
          ctx.restore();
        }
      }

      // ภาพทั้งห้า: จุดของแต่ละวันบินจากดวงแสงไปเข้าที่
      CHAPTERS.forEach((c, ci) => {
        if (lift[c.from] === Infinity) return;
        const f = FRAMES[ci];
        const points = pictureOf(c.chapter).points;
        drawPicture(ctx, pal, c.chapter, X(f.x), Y(f.y), f.w * k, (i) => {
          if (!flags[ci][i]) return 0;
          const p = points[i];
          const order = p.kind === 'gold' ? p.n : p.kind === 'small' ? 5 + p.n : 14;
          const a = (now - lift[p.day] - order * 34) / FLY;
          if (quiet) return clamp((now - lift[p.day]) / 260);
          if (a < 1) return 0;
          let v = 1 + 1.1 * Math.max(0, 1 - (a - 1) * 1.6);
          if (waveR > 0) v += 0.9 * clamp(1 - Math.abs(Math.hypot(f.x + p.x * 4.2 - 500, f.y + p.y * 4.2 - 700) - waveR) / 110);
          return v;
        }, quiet ? 0 : now, together ? {
          // ลากตามเส้นขอบจากวันแรกของช่วงไปวันสุดท้าย
          friend: (i) => (lent[ci][i] ? (quiet ? clamp((since - FRIENDS_AT) / 400) : clamp(((since - FRIENDS_AT) / FRIENDS_MS - (0.75 * i) / goldCount[ci]) / 0.25)) : 0),
        } : undefined);
        if (quiet) return;
        points.forEach((p, i) => {
          if (!flags[ci][i]) return;
          const order = p.kind === 'gold' ? p.n : p.kind === 'small' ? 5 + p.n : 14;
          const a = (now - lift[p.day] - order * 34) / FLY;
          if (a <= 0 || a >= 1) return;
          const from = roadAt(daySpot(p.day));
          const to = { x: f.x + (p.x * f.w) / 100, y: f.y + (p.y * f.w) / 100 };
          const color = p.kind === 'gold' ? pal.flame : p.kind === 'spark' ? pal.spark : pal.ink;
          for (let tail = 0; tail < 4; tail += 1) {
            const q = ease(clamp(a - tail * 0.05));
            const bend = Math.sin(q * Math.PI) * (i % 2 ? 46 : -46);
            drawGlow(ctx, color, X(from.x + (to.x - from.x) * q + bend), Y(from.y - 40 + (to.y - from.y + 40) * q), 9 - tail * 1.6, 0.95 - tail * 0.22);
          }
        });
      });

      // โคมประทีปของวันที่มีแสง ตั้งอยู่ข้างทาง
      if (lamp.complete && lamp.naturalWidth) {
        for (let d = 1; d <= arrived; d += 1) {
          if (!active[d - 1]) continue;
          const p = roadAt(daySpot(d));
          const a = clamp((now - lift[d]) / 260);
          const lh = Math.max(15, 74 * k) * (quiet ? 1 : 1 + 0.14 * Math.sin(a * Math.PI));
          const x = X(p.x);
          const y = Y(p.y) - 2;
          drawGlow(ctx, pal.flame, x, y - lh * 0.74, lh * 0.9, a * 0.75);
          ctx.globalAlpha = a;
          ctx.drawImage(lamp, x - (lh * 0.49) / 2, y - lh, lh * 0.49, lh);
        }
      }

      if (!revealAt) {
        const beat = quiet ? 1 : 1 + 0.12 * Math.sin(now / 420);
        const y = Y(orb.y) - 16;
        drawGlow(ctx, pal.flame, X(orb.x), y, 52 * beat, 0.8);
        drawGlow(ctx, pal.ink, X(orb.x), y, 17 * beat, 1);
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [state, sound, active, arrive, run, flags, lent, hasLent, goldCount, revealMs, mine, round]);

  const replay = useCallback(() => {
    setPhase('hold');
    setDay(0);
    setJoined(false);
    setAuto(true);
    setRound((r) => r + 1);
  }, []);

  const chapterName = day > 0 ? chapterOf(day).name : '';
  const shown = day > 0 ? dayDef(day) : null;

  return (
    <div className="court fin" data-phase={phase} data-run={running} role="dialog" aria-modal="true" aria-label="ค่ำคืนวันที่ 31">
      <canvas ref={canvasRef} aria-hidden="true" onPointerDown={() => phase === 'hold' && setHolding(true)} onContextMenu={(e) => e.preventDefault()} />
      <button type="button" className="hub-icon-btn fin-close" aria-label="ปิด" onClick={onClose}>
        <X aria-hidden="true" />
      </button>
      <p className="sr-only" aria-live="polite">
        {phase === 'hold' ? chapterName && `แสงเดินถึง ${chapterName}` : joined ? FRIENDS_LINE : 'แสงของคุณมาถึงคืนสุดท้ายแล้ว'}
      </p>
      <div className="fin-hud" ref={hudRef}>
        <div className="fin-day">
          {shown ? (
            <>
              <small>วันที่ {day}</small>
              <strong key={day}>{shown.name}</strong>
            </>
          ) : (
            <strong>แสงทุกดวงรออยู่ตรงนี้</strong>
          )}
        </div>
        <button
          type="button"
          className="fin-pad"
          aria-label="กดค้างให้แสงเดิน"
          aria-pressed={running}
          onPointerDown={() => setHolding(true)}
          onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => e.detail === 0 && setAuto((v) => !v)}
        >
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="48" />
            <circle ref={ringRef} cx="50" cy="50" r="48" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
          </svg>
          <img src={guideBearSrc('wai', tier)} alt="" draggable={false} />
        </button>
        <div className="fin-side">
          <p className="fin-hint">{running || phase !== 'hold' ? 'นิ่งไว้ แสงกำลังเดิน' : day > 0 ? 'แสงรออยู่ กดค้างต่อเมื่อพร้อม' : 'หยุดนิ่ง กดค้างไว้ แล้วแสงจะเดินจากวันแรก'}</p>
          <button type="button" className="hub-ghost-btn" aria-pressed={auto} onClick={() => setAuto((v) => !v)}>
            {auto ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            {auto ? 'พักแสงไว้ก่อน' : 'ให้แสงเดินเอง'}
          </button>
        </div>
      </div>
      {phase === 'reveal' && joined && (
        <p className="fin-friends" aria-hidden="true">
          {FRIENDS_LINE}
        </p>
      )}
      {phase === 'end' && (
        <>
        <div ref={pageRef} className="fin-end" onPointerDownCapture={() => (fresh.current.touched = true)} onClickCapture={guardClick}>
          <h2 ref={endRef} tabIndex={-1}>
            {dayDef(LAST_DAY).name}
          </h2>
          <dl>
            <div><dt>แสงที่คุณจุด</dt><dd>{mine.toLocaleString('th-TH')}</dd></div>
            {deeds > 0 && <div><dt>ความดีจริงที่ทำ</dt><dd>{deeds.toLocaleString('th-TH')}</dd></div>}
            {friends > 0 && <div><dt>เพื่อนที่ทำความดีด้วยกัน</dt><dd>{friends.toLocaleString('th-TH')}</dd></div>}
            <div><dt>แสงที่ทุกคนจุดรวมกัน</dt><dd>{state.togetherLights.toLocaleString('th-TH')}</dd></div>
          </dl>
          <div className="fin-actions">
            <button type="button" className="rbk-btn rbk-btn-gold hub-btn" onClick={onDone}>
              ไปเขียนความปลื้ม <ArrowRight aria-hidden="true" />
            </button>
          </div>
          {teaching && !failed && (
            <div className="fin-teach">
              <TeachingText teaching={teaching} />
            </div>
          )}
          <div className="fin-actions">
            <button type="button" className="hub-ghost-btn" onClick={replay}>
              <Play aria-hidden="true" /> ดูแสงเดินอีกครั้ง
            </button>
          </div>
        </div>
        <MoreBelow box={pageRef} />
        </>
      )}
    </div>
  );
}
