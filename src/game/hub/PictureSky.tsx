/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V5 */
import { useEffect, useRef } from 'react';
import type { ChapterDef } from '../content/days';
import type { CourtSound } from '../contracts';
import type { CourtState } from '../progress';
import { dayDone, friendFlags, isLit, litFlags, pictureProgress, prefersReduced, readSeen, writeSeen } from './model';
import { pictureOf } from './pictures';
import { drawBackdrop, drawPicture, fitCanvas, PICTURE_RATIO, readPalette } from './sky';

interface PictureSkyProps {
  state: CourtState;
  chapter: ChapterDef;
  day: number;
  sound?: CourtSound;
  /** ใครเป็นเจ้าของภาพ ไม่ต้องใส่เมื่อ still */
  volunteerId?: string;
  /** ภาพเล็กในการ์ด: ภาพนิ่ง ไม่เล่นจุดใหม่ ไม่นับว่าเห็นแล้ว */
  still?: boolean;
  label: string;
  className?: string;
}

const POP = 620;
const DRAW = 1400;
const RIPPLE_SPEED = 0.34;

export function PictureSky({ state, chapter, day, sound, volunteerId = '', still = false, label, className }: PictureSkyProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  /** เวลาเริ่มติดของแต่ละจุด (จุดใหม่) และเวลาที่จุดของวันที่เลือกกะพริบ */
  const births = useRef(new Map<number, number>());
  /** วันที่เพิ่งครบ: เวลาที่เส้นของวันนั้นเริ่มขึ้นบนภาพ */
  const drawnAt = useRef(new Map<number, number>());
  const pulseAt = useRef(-1e9);
  const ripple = useRef<{ x: number; y: number; at: number } | null>(null);
  const live = useRef({ state, chapter, day });
  live.current = { state, chapter, day };
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    pulseAt.current = performance.now();
    redraw.current();
  }, [day]);

  // จุดที่เพิ่งได้มาตั้งแต่ครั้งล่าสุด ค่อย ๆ ติดทีละดวง
  useEffect(() => {
    births.current.clear();
    drawnAt.current.clear();
    if (still) {
      redraw.current();
      return;
    }
    const seen = readSeen(volunteerId);
    const lit = litFlags(state, chapter.chapter);
    const none = { small: 0, gold: 0, spark: 0 };
    const fresh = pictureOf(chapter.chapter)
      .points.map((p, i) => ({ p, i }))
      .filter(({ p, i }) => lit[i] && !isLit(p, seen[p.day] ?? none));
    const timers: number[] = [];
    if (fresh.length > 0 && !prefersReduced()) {
      const gap = Math.min(130, 2600 / fresh.length);
      const start = performance.now() + 450;
      fresh.forEach(({ i }, k) => births.current.set(i, start + k * gap));
      for (const { p, i } of fresh) if (dayDone(state, p.day)) drawnAt.current.set(p.day, births.current.get(i)! + POP);
      const notes = fresh.filter(({ p }) => p.kind !== 'small').slice(0, 7);
      notes.forEach(({ i }, k) => timers.push(window.setTimeout(() => sound?.light(k, 0), births.current.get(i)! - performance.now())));
    }
    timers.push(window.setTimeout(() => writeSeen(volunteerId, state, chapter), 600));
    redraw.current();
    return () => timers.forEach(clearTimeout);
  }, [state, chapter, still, sound, volunteerId]);

  useEffect(() => {
    const canvas = ref.current!;
    const pal = readPalette(canvas);
    const quiet = still || prefersReduced();
    let raf = 0;
    let visible = false;
    let last = 0;

    const paint = (now: number) => {
      const { state: st, chapter: ch, day: selected } = live.current;
      const { ctx, w, h } = fitCanvas(canvas);
      if (w === 0) return;
      ctx.clearRect(0, 0, w, h);
      const t = quiet ? 0 : now;
      drawBackdrop(ctx, pal, w, h, 11 + ch.chapter, t, !still);
      // หน้าหลัก: ภาพอยู่ขวา ชื่อภาพอยู่ซ้าย
      // เว้นบรรทัดชื่อช่วงด้านบน สูงตามขนาดตัวอักษรของผู้ใช้
      const top = still ? 0 : 6 + 1.35 * parseFloat(getComputedStyle(document.documentElement).fontSize);
      const width = Math.min(w * (still ? 0.86 : 0.54), (still ? h * 0.94 : h - top - 8) / PICTURE_RATIO);
      const x0 = still ? (w - width) / 2 : w - width - Math.max(10, (w * 0.5 - width) / 2);
      const y0 = (h + top - (still ? 0 : 8) - width * PICTURE_RATIO) / 2;
      const lit = litFlags(st, ch.chapter);
      const points = pictureOf(ch.chapter).points;
      const { clarity } = pictureProgress(st, ch);
      // วันที่ครบสามลาน เส้นช่วงของวันนั้นขึ้นทันที ส่วนที่เหลือเป็นเค้าโครงจาง ๆ ตั้งแต่ราววันที่สองของช่วง
      const outline = (d: number) => {
        if (!dayDone(st, d)) return clarity === null ? 0 : 0.24 + 0.2 * clarity;
        const full = d === selected ? 0.9 : 0.6 + 0.25 * (clarity ?? 0);
        const at = quiet ? undefined : drawnAt.current.get(d);
        if (at === undefined) return full;
        const a = Math.min(1, Math.max(0, (now - at) / DRAW));
        return a < 0.4 ? a / 0.4 : 1 - (1 - full) * ((a - 0.4) / 0.6);
      };
      const lent = ch.to < st.openThrough ? friendFlags(st, ch.chapter) : null;
      const pulse = (now - pulseAt.current) / 900;
      const wave = ripple.current;
      drawPicture(ctx, pal, ch.chapter, x0, y0, width, (i) => {
        if (!lit[i]) return 0;
        if (quiet) return 1;
        const born = births.current.get(i);
        if (born !== undefined) {
          const a = (now - born) / POP;
          if (a <= 0) return 0;
          if (a < 1) return a < 0.35 ? (a / 0.35) * 2.1 : 2.1 - 1.1 * ((a - 0.35) / 0.65);
        }
        let v = 1;
        if (points[i].day === selected && pulse > 0 && pulse < 1) v += 0.75 * Math.sin(pulse * Math.PI);
        if (wave) {
          const far = Math.hypot(x0 + (points[i].x * width) / 100 - wave.x, y0 + (points[i].y * width) / 100 - wave.y);
          const off = Math.abs(far - (now - wave.at) * RIPPLE_SPEED);
          if (off < 26) v += 0.9 * (1 - off / 26);
        }
        return v;
      }, t, {
        friend: lent ? (i) => (lent[i] ? 1 : 0) : undefined,
        ghost: outline,
        today: selected,
      });
    };
    redraw.current = () => paint(performance.now());

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      // ช่วงที่ไม่มีอะไรเพิ่งติด 20 ภาพต่อวินาทีก็พอ ประหยัดแบตเตอรี่
      const busy = now - pulseAt.current < 1000 || (ripple.current && now - ripple.current.at < 1400) || [...births.current.values()].some((b) => now < b + POP) || [...drawnAt.current.values()].some((b) => now < b + DRAW);
      if (!busy && now - last < 50) return;
      last = now;
      paint(now);
    };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting === visible) return;
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible && !quiet) raf = requestAnimationFrame(loop);
    });
    io.observe(canvas);
    const ro = new ResizeObserver(() => paint(performance.now()));
    ro.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [still]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className={className}
      onClick={
        still
          ? undefined
          : (e) => {
              const box = e.currentTarget.getBoundingClientRect();
              ripple.current = { x: e.clientX - box.left, y: e.clientY - box.top, at: performance.now() };
            }
      }
    />
  );
}
