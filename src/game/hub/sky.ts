/** วาดภาพแห่งแสงบน canvas: ใช้ร่วมกันทั้งหน้าหลักและฉากวันที่ 31 สีอ่านจากโทเคนใน court.css เท่านั้น */
import { PICTURE_H, PICTURE_W, pictureOf, seeded, type Tint } from './pictures';

export type Palette = Record<Tint | 'ink' | 'inkSoft' | 'spark' | 'ground' | 'surface' | 'line', string>;

const TOKENS: Record<keyof Palette, string> = {
  lotus: '--court-lotus',
  petal: '--court-petal',
  flame: '--court-flame',
  flameSoft: '--court-flame-soft',
  friend: '--court-friend',
  water: '--court-water',
  glass: '--court-ink',
  ink: '--court-ink',
  inkSoft: '--court-ink-soft',
  spark: '--court-spark',
  ground: '--court-ground',
  surface: '--court-surface-high',
  line: '--court-line',
};

export function readPalette(el: Element): Palette {
  const css = getComputedStyle(el);
  return Object.fromEntries(Object.entries(TOKENS).map(([k, v]) => [k, css.getPropertyValue(v).trim()])) as Palette;
}

/** แผ่นแสงฟุ้งต่อสี วาดครั้งเดียวแล้วใช้ซ้ำ (เร็วกว่า shadowBlur มาก) */
const glows = new Map<string, HTMLCanvasElement>();
function glowOf(color: string): HTMLCanvasElement {
  let c = glows.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    r.addColorStop(0, color);
    r.addColorStop(1, 'transparent');
    // ไล่จางเร็วกลางวง: วาดซ้อนสามขนาด
    for (const [scale, alpha] of [[1, 0.28], [0.55, 0.5], [0.22, 1]] as const) {
      g.globalAlpha = alpha;
      g.setTransform(scale, 0, 0, scale, 48 - 48 * scale, 48 - 48 * scale);
      g.fillStyle = r;
      g.fillRect(0, 0, 96, 96);
    }
    glows.set(color, c);
  }
  return c;
}

export function drawGlow(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, radius: number, alpha: number): void {
  if (alpha <= 0.004) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glowOf(color), x - radius, y - radius, radius * 2, radius * 2);
}

/** ดาวสี่แฉก: รูปทรงของแสงจิ๋วและจุดทองดวงแรกของวัน แยกจากจุดเล็กได้โดยไม่ต้องดูสี */
export function drawStar(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, alpha: number): void {
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const k = i % 2 ? r * 0.26 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}

/** ดาวพื้นหลังจาง ๆ ให้ท้องฟ้าไม่ว่าง ไม่เกี่ยวกับความคืบหน้า */
export function drawBackdrop(ctx: CanvasRenderingContext2D, pal: Palette, w: number, h: number, seed: number, t: number, veil = true): void {
  // ม่านแสงจาง ๆ กลางฟ้า ให้ที่ว่างของภาพดูลึก ไม่ใช่พื้นเปล่า
  if (veil) {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.55);
    g.addColorStop(0, pal.surface);
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  const rand = seeded(seed);
  const n = Math.round((w * h) / 1500);
  ctx.fillStyle = pal.inkSoft;
  for (let i = 0; i < n; i += 1) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.4 + rand() * 0.6;
    ctx.globalAlpha = (0.16 + rand() * 0.34) * (0.75 + 0.25 * Math.sin(t / 1700 + i));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const trace = (ctx: CanvasRenderingContext2D, line: ReadonlyArray<readonly [number, number]>, k: number, x0: number, y0: number) => {
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x0 + x * k, y0 + y * k) : ctx.moveTo(x0 + x * k, y0 + y * k)));
};
const smooth = (v: number) => v * v * (3 - 2 * v);

/** สิ่งที่วาดเพิ่มจากจุดของผู้เล่นเอง */
export interface PictureExtra {
  /** ความชัดของจุดทองที่เพื่อนร่วมทางช่วยต่อ 0-1 */
  friend?: (index: number) => number;
  /** วันที่เลือกอยู่: จุดเล็กของวันนั้นใหญ่และสว่างกว่าเพื่อน */
  today?: number;
  /** ความชัด 0-1 ของเค้าโครงช่วงที่เป็นของวันนั้น */
  ghost?: (day: number) => number;
}
/** เส้นของเพื่อนอ่อนกว่าเส้นที่เราทำเอง */
const FRIEND_ALPHA = 0.45;

/**
 * วาด 1 ภาพลงในกรอบ (x0,y0) กว้าง width (สูง = width * 0.92)
 * level(i) = ความสว่างของจุดที่ i ตั้งแต่ 0 ถึง 1 (เกิน 1 ชั่วคราวได้ตอนเพิ่งติด)
 */
export function drawPicture(
  ctx: CanvasRenderingContext2D,
  pal: Palette,
  chapter: number,
  x0: number,
  y0: number,
  width: number,
  level: (index: number) => number,
  t: number,
  extra: PictureExtra = {},
): void {
  const pic = pictureOf(chapter);
  const k = width / PICTURE_W;
  const dot = Math.max(0.95, width / 250);
  const cap = (i: number) => Math.min(1, level(i));
  const lent = (i: number) => (extra.friend ? Math.min(1, extra.friend(i)) : 0);
  const full = pic.strokes.map((s) => smooth(Math.min(...s.golds.map(cap))));
  /** ความเข้มของพื้นสี: ครบด้วยตัวเอง = เต็ม ครบเพราะมีเพื่อนช่วย = 45% */
  const paint = pic.strokes.map((s, i) => Math.max(full[i], extra.friend ? FRIEND_ALPHA * smooth(Math.min(...s.golds.map((g) => Math.max(cap(g), lent(g))))) : 0));
  const allGold = Math.min(...full);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // พื้นสีของส่วนที่เส้นทองครบแล้ว: ทาทีละชั้นจากหลังไปหน้า
  for (let i = pic.strokes.length - 1; i >= 0; i -= 1) {
    const s = pic.strokes[i];
    if (paint[i] <= 0) continue;
    if (s.fill) {
      const ys = s.line.map((p) => p[1]);
      const g = ctx.createLinearGradient(0, y0 + Math.min(...ys) * k, 0, y0 + Math.max(...ys) * k);
      g.addColorStop(0, pal[s.fill]);
      g.addColorStop(1, pal.surface);
      trace(ctx, s.line, k, x0, y0);
      ctx.globalAlpha = paint[i] * s.alpha;
      ctx.fillStyle = g;
      ctx.fill();
    }
    for (const a of s.accents) {
      trace(ctx, a.line, k, x0, y0);
      ctx.globalAlpha = paint[i] * (a.fill ? 0.9 : 0.6);
      if (a.fill) {
        ctx.fillStyle = pal[a.tint];
        ctx.fill();
      } else {
        ctx.strokeStyle = pal[a.tint];
        ctx.lineWidth = dot * 1.3;
        ctx.stroke();
      }
    }
  }

  // เส้นแสงระหว่างจุดทองที่ติดกัน
  for (const l of pic.links) {
    const a = Math.min(cap(l.from), cap(l.to));
    if (a <= 0) {
      const f = Math.min(Math.max(cap(l.from), lent(l.from)), Math.max(cap(l.to), lent(l.to)));
      const ghost = extra.ghost ? Math.min(extra.ghost(pic.points[l.from].day), extra.ghost(pic.points[l.to].day)) : 0;
      if (f <= 0 && ghost <= 0) continue;
      trace(ctx, l.line, k, x0, y0);
      ctx.strokeStyle = f > 0 ? pal.friend : pal.ink;
      ctx.globalAlpha = f > 0 ? f * FRIEND_ALPHA * 0.3 : ghost * 0.2;
      ctx.lineWidth = dot * 6;
      ctx.stroke();
      ctx.globalAlpha = f > 0 ? f * FRIEND_ALPHA : ghost;
      ctx.lineWidth = dot * 1.5;
      ctx.stroke();
      continue;
    }
    trace(ctx, l.line, k, x0, y0);
    ctx.strokeStyle = pal.flame;
    ctx.globalAlpha = a * 0.16;
    ctx.lineWidth = dot * 7;
    ctx.stroke();
    ctx.strokeStyle = pal.flameSoft;
    ctx.globalAlpha = a * (0.62 + 0.28 * allGold);
    ctx.lineWidth = dot * 1.5;
    ctx.stroke();
  }

  pic.points.forEach((p, i) => {
    const v = level(i);
    const x = x0 + p.x * k;
    const y = y0 + p.y * k;
    if (v <= 0) {
      const f = lent(i);
      if (f <= 0) return;
      drawGlow(ctx, pal.friend, x, y, dot * 9, f * FRIEND_ALPHA);
      ctx.globalAlpha = Math.min(1, f * FRIEND_ALPHA * 1.4);
      ctx.fillStyle = pal.friend;
      ctx.beginPath();
      ctx.arc(x, y, dot * 1.7, 0, 7);
      ctx.fill();
      return;
    }
    const pop = Math.max(1, v);
    const twinkle = 0.86 + 0.14 * Math.sin(t / 900 + i * 2.3);
    const a = Math.min(1, v) * twinkle;
    if (p.kind === 'gold') {
      drawGlow(ctx, pal.flame, x, y, dot * 13 * pop, a * 0.8);
      ctx.globalAlpha = Math.min(1, v);
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.arc(x, y, dot * 2.4 * pop, 0, 7);
      ctx.fill();
      if (p.n === 0) drawStar(ctx, pal.flameSoft, x, y, dot * 8 * pop, a * 0.8);
    } else if (p.kind === 'small') {
      const s = p.stroke >= 0 ? pic.strokes[p.stroke] : null;
      const tinted = s && full[p.stroke] > 0.5 ? pal[chapter === 5 && p.stroke === 2 ? 'petal' : (s.fill ?? 'petal')] : pal.inkSoft;
      const near = p.day === extra.today ? 1.45 : 1;
      drawGlow(ctx, near > 1 && tinted === pal.inkSoft ? pal.ink : tinted, x, y, dot * 8 * pop * near, a * 0.7);
      ctx.globalAlpha = a * 0.95;
      ctx.fillStyle = tinted === pal.inkSoft ? pal.ink : tinted;
      ctx.beginPath();
      ctx.arc(x, y, dot * (chapter === 5 && tinted === pal.petal ? 2.2 : 1.6) * pop * near, 0, 7);
      ctx.fill();
    } else {
      drawGlow(ctx, pal.spark, x, y, dot * 11 * pop, a * 0.75);
      drawStar(ctx, pal.spark, x, y, dot * 6.5 * pop, a);
    }
  });
  ctx.restore();
}

export const PICTURE_RATIO = PICTURE_H / PICTURE_W;

/** ตั้งขนาด canvas ตามจอ จำกัดความละเอียดที่ 2 เท่า */
export function fitCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const W = Math.round(w * dpr);
  const H = Math.round(h * dpr);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}
