/**
 * ภาพแห่งแสง 5 ภาพ: ฟังก์ชันล้วน ได้จุดเดิมทุกครั้ง (GDD หัวข้อ 7)
 * จุดทอง = เส้นขอบของภาพ เรียงตามวัน วันละ 5 (เช็กอิน 1 + ภารกิจ 4) จุดทองที่ติดกันและสว่างทั้งคู่จะมีเส้นแสงเชื่อม
 * จุดเล็ก = วันละ 9 จากแสงในลาน โปรยกว้างกว่าตัวภาพ เล่นเกมอย่างเดียวจึงเห็นเป็นหมู่ดาว ไม่เห็นรูป
 * พิกัด 0-100 (กว้าง) x 0-92 (สูง)
 */
import { CHAPTERS } from '../content/days';

export const PICTURE_W = 100;
export const PICTURE_H = 92;
export const SMALL_PER_DAY = 9;
export const GOLD_PER_DAY = 5;
export const POINTS_PER_DAY = SMALL_PER_DAY + GOLD_PER_DAY + 1;

export type Tint = 'lotus' | 'petal' | 'flame' | 'flameSoft' | 'friend' | 'water' | 'glass';
type Pt = readonly [number, number];

export interface PicturePoint {
  x: number;
  y: number;
  kind: 'gold' | 'small' | 'spark';
  day: number;
  /** ลำดับของชนิดนี้ในวันนั้น เริ่มที่ 0 */
  n: number;
  /** จุดทอง: เส้นที่จุดนี้อยู่ · จุดเล็ก: พื้นที่ระบายสีที่จุดนี้ตกอยู่ (-1 = นอกภาพ) */
  stroke: number;
}

export interface PictureLink {
  from: number;
  to: number;
  line: readonly Pt[];
}

export interface PictureStroke {
  /** เส้นเต็ม ใช้ระบายพื้นเมื่อจุดทองของเส้นนี้ติดครบ */
  line: readonly Pt[];
  fill?: Tint;
  /** ความเข้มของพื้นเมื่อครบ */
  alpha: number;
  /** เลขจุด (ใน points) ของจุดทองบนเส้นนี้ */
  golds: readonly number[];
  /** ลายเพิ่มที่ปรากฏเมื่อเส้นนี้ครบ เช่น รัศมีของดวงตะวัน */
  accents: ReadonlyArray<{ line: readonly Pt[]; tint: Tint; fill?: boolean }>;
}

export interface Picture {
  points: readonly PicturePoint[];
  links: readonly PictureLink[];
  strokes: readonly PictureStroke[];
}

interface StrokeSpec {
  d: string;
  gold: number;
  fill?: Tint;
  alpha?: number;
  accents?: ReadonlyArray<{ d: string; tint: Tint; fill?: boolean }>;
}

/** แปลงเส้นทางแบบ M L C Z (พิกัดสัมบูรณ์) เป็นจุดถี่ ๆ */
export function flatten(d: string): Pt[] {
  const out: Pt[] = [];
  const re = /([MLCZ])([^MLCZ]*)/g;
  for (let m = re.exec(d); m; m = re.exec(d)) {
    const v = (m[2].match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (m[1] === 'Z') out.push(out[0]);
    else if (m[1] === 'C') {
      for (let i = 0; i + 5 < v.length; i += 6) {
        const [x0, y0] = out[out.length - 1];
        for (let s = 1; s <= 18; s += 1) {
          const t = s / 18;
          const u = 1 - t;
          const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
          out.push([k[0] * x0 + k[1] * v[i] + k[2] * v[i + 2] + k[3] * v[i + 4], k[0] * y0 + k[1] * v[i + 1] + k[2] * v[i + 3] + k[3] * v[i + 5]]);
        }
      }
    } else for (let i = 0; i + 1 < v.length; i += 2) out.push([v[i], v[i + 1]]);
  }
  return out;
}

/** ย่อ/กลับ/เลื่อนเส้นทาง: ใช้วาดสองข้างที่เหมือนกันจากเส้นเดียว */
const place = (d: string, sx: number, sy: number, dx: number, dy: number) => {
  let i = 0;
  return d.replace(/-?\d*\.?\d+/g, (n) => {
    i += 1;
    return String(Math.round((i % 2 === 1 ? Number(n) * sx + dx : Number(n) * sy + dy) * 100) / 100);
  });
};
const mirror = (d: string) => place(d, -1, 1, 100, 0);
const circle = (cx: number, cy: number, rx: number, ry = rx) => {
  const kx = rx * 0.5523;
  const ky = ry * 0.5523;
  return `M ${cx} ${cy - ry} C ${cx + kx} ${cy - ry} ${cx + rx} ${cy - ky} ${cx + rx} ${cy} C ${cx + rx} ${cy + ky} ${cx + kx} ${cy + ry} ${cx} ${cy + ry} C ${cx - kx} ${cy + ry} ${cx - rx} ${cy + ky} ${cx - rx} ${cy} C ${cx - rx} ${cy - ky} ${cx - kx} ${cy - ry} ${cx} ${cy - ry} Z`;
};

// 1. ดอกบัวแรกแย้ม
const LOTUS_IN = 'M 39 40 C 36 32 30 26 24 23 C 19 44 28 64 47 72';
const LOTUS_OUT = 'M 22 40 C 17 38 10 37 4 39 C 9 59 26 74 48 75';
const lotus: StrokeSpec[] = [
  { d: 'M 50 8 C 63 23 69 48 50 72 C 31 48 37 23 50 8 Z', gold: 9, fill: 'lotus', alpha: 0.85, accents: [{ d: 'M 50 26 C 52 38 52 50 50 64', tint: 'lotus' }] },
  { d: LOTUS_IN, gold: 6, fill: 'lotus', alpha: 0.62, accents: [{ d: 'M 28 34 C 28 48 34 58 43 66', tint: 'lotus' }] },
  { d: mirror(LOTUS_IN), gold: 6, fill: 'lotus', alpha: 0.62, accents: [{ d: mirror('M 28 34 C 28 48 34 58 43 66'), tint: 'lotus' }] },
  { d: LOTUS_OUT, gold: 5, fill: 'lotus', alpha: 0.44 },
  { d: mirror(LOTUS_OUT), gold: 5, fill: 'lotus', alpha: 0.44 },
  { d: 'M 14 83 C 26 77 38 88 50 83 C 62 78 74 89 86 83', gold: 4, accents: [{ d: 'M 30 90 C 40 86 52 93 70 89', tint: 'water' }] },
];

// 2. โคมคู่พี่น้อง: โป๊ะแก้วบนขาตั้งไม้
const GLOBE = 'M -7 0 C -8 8 -15 11 -15 20 C -15 28 -9 32 -5 33 L 5 33 C 9 32 15 28 15 20 C 15 11 8 8 7 0 Z';
const STAND = 'M -6 35 C 0 38 -5 43 -4 50 L -5 57 L 5 57 L 4 50 C 5 43 0 38 6 35 Z';
const BASE = 'M -14 61 C -14 57 14 57 14 61 C 14 65 -14 65 -14 61 Z';
const FLAME = 'M 0 9 C 6 16 4 21 0 21 C -4 21 -6 16 0 9 Z';
const lamp = (s: number, x: number, y: number, globe: number): StrokeSpec[] => {
  const at = (d: string) => place(d, s, s, x, y);
  return [
    { d: at(GLOBE), gold: globe, fill: 'glass', alpha: 0.32, accents: [{ d: at('M -15 21 C -8 25 8 25 15 21'), tint: 'glass' }] },
    { d: at(FLAME), gold: 2, fill: 'flame', alpha: 1, accents: [{ d: at('M -2.4 32 L -2.4 23 L 2.4 23 L 2.4 32 Z'), tint: 'flameSoft', fill: true }] },
    { d: at(STAND), gold: 4, fill: 'petal', alpha: 0.68 },
    { d: at(BASE), gold: 3, fill: 'petal', alpha: 0.68 },
  ];
};
const lamps: StrokeSpec[] = [...lamp(1.26, 31, 6, 9), ...lamp(1, 73, 22, 8)];

// 3. เรือกลางสายน้ำ: เรือไม้หัวงอน มีประทุนและถ่อ
const boat: StrokeSpec[] = [
  { d: 'M 4 40 C 14 56 32 60 50 60 C 68 60 86 56 96 36 C 94 60 81 73 66 74 L 34 74 C 20 73 8 61 4 40 Z', gold: 12, fill: 'petal', alpha: 0.62, accents: [{ d: 'M 14 60 C 32 67 68 67 87 59', tint: 'flameSoft' }, { d: 'M 78 57 L 92 14', tint: 'flameSoft' }] },
  { d: 'M 26 57 C 27 30 37 30 48 30 C 60 30 70 30 71 58', gold: 6, fill: 'friend', alpha: 0.42, accents: [{ d: 'M 36 59 C 36 42 37 34 41 30', tint: 'friend' }, { d: 'M 48.5 60 L 48.5 30', tint: 'friend' }, { d: 'M 61 59 C 61 42 60 34 56 30', tint: 'friend' }, { d: 'M 27 45 C 40 43 58 43 70 45', tint: 'friend' }] },
  { d: 'M 2 78 C 12 71 20 85 32 78 C 44 71 54 85 66 78 C 78 71 88 85 98 78', gold: 7 },
  { d: 'M 12 87 C 24 80 34 93 48 87 C 60 81 72 93 86 86', gold: 5 },
  { d: circle(20, 14, 8), gold: 5, fill: 'flameSoft', alpha: 0.8 },
];

// 4. บาตรแห่งการให้: บาตรเปิดฝา ข้าวพูน และดอกบัวตูมหนึ่งดอก
const grains = [[31, 34], [38, 31], [45, 34], [55, 34], [62, 31], [69, 34], [36, 37], [50, 38], [64, 37], [41, 26], [59, 26]].map(([x, y], i) => ({
  d: i % 2 ? `M ${x} ${y} L ${x + 2} ${y - 1}` : `M ${x} ${y} L ${x + 2} ${y + 1}`,
  tint: 'glass' as const,
}));
const bowl: StrokeSpec[] = [
  { d: 'M 14 42 C 14 68 28 84 44 84 L 56 84 C 72 84 86 68 86 42 C 80 50 20 50 14 42 Z', gold: 12, fill: 'petal', alpha: 0.66, accents: [{ d: 'M 21 56 C 24 67 30 74 37 78', tint: 'flameSoft' }] },
  { d: circle(50, 41, 36, 7.5), gold: 8, fill: 'flame', alpha: 0.34 },
  { d: 'M 20 40 C 22 31 29 32 33 28 C 38 22 43 25 48 22 C 55 20 60 23 66 28 C 72 31 78 32 80 40', gold: 7, fill: 'glass', alpha: 0.7, accents: grains },
  { d: 'M 34 87 C 42 91 58 91 66 87', gold: 3 },
  { d: 'M 50 1 C 57 7 59 15 50 22 C 41 15 43 7 50 1 Z', gold: 5, fill: 'lotus', alpha: 0.9, accents: [{ d: 'M 42 10 C 36 15 42 22 50 23', tint: 'lotus' }, { d: 'M 58 10 C 64 15 58 22 50 23', tint: 'lotus' }] },
];

// 5. ตะวันเหนือถนนดอกไม้ (3 วัน = 15 จุดทอง)
const rays = Array.from({ length: 9 }, (_, i) => {
  const a = Math.PI * (1.02 + (i * 0.96) / 8);
  const r = i % 2 ? 36 : 41;
  const p = (k: number) => `${(50 + Math.cos(a) * k).toFixed(1)} ${(46 + Math.sin(a) * k).toFixed(1)}`;
  return { d: `M ${p(27)} L ${p(r)}`, tint: 'flameSoft' as const };
});
/** ดอกไม้บนถนน: ใกล้ใหญ่ ไกลเล็ก */
const blossoms = [[50, 52, 0.7], [46.5, 58, 0.9], [54, 59, 0.9], [50, 65, 1.2], [41, 68, 1.3], [59, 69, 1.3], [34, 78, 1.7], [48, 76, 1.7], [64, 79, 1.8], [25, 87, 2.1], [41, 87, 2.2], [57, 88, 2.2], [74, 88, 2.1]].flatMap(([x, y, r]) => [
  ...[0, 1, 2, 3, 4].map((i) => ({
    d: circle(Math.round((x + Math.cos(i * 1.257) * r) * 100) / 100, Math.round((y + Math.sin(i * 1.257) * r * 0.8) * 100) / 100, r * 0.62),
    tint: 'petal' as const,
    fill: true,
  })),
  { d: circle(x, y, r * 0.5), tint: 'flameSoft' as const, fill: true },
]);
const road: StrokeSpec[] = [
  { d: 'M 28 46 C 28 16 72 16 72 46', gold: 5, fill: 'flame', alpha: 0.72, accents: rays },
  { d: 'M 2 48 C 20 44 34 46 46 46 L 54 46 C 66 46 80 44 98 48', gold: 4 },
  { d: 'M 46 47 C 40 62 30 76 12 91', gold: 3 },
  { d: 'M 54 47 C 60 62 70 76 88 91', gold: 3, accents: blossoms },
];

const SPECS: Record<number, StrokeSpec[]> = { 1: lotus, 2: lamps, 3: boat, 4: bowl, 5: road };
/** พื้นที่ถนนไม่มีเส้นปิด ใช้เฉพาะลงสีกลีบบนถนนของภาพที่ 5 */
const ROAD_AREA = flatten('M 46 47 C 40 62 30 76 12 91 L 88 91 C 70 76 60 62 54 47 Z');

function sample(line: readonly Pt[], count: number, closed: boolean): { at: Pt[]; parts: Pt[][] } {
  const len = [0];
  for (let i = 1; i < line.length; i += 1) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = len[len.length - 1];
  const steps = closed ? count : count - 1;
  const pointAt = (s: number): Pt => {
    let i = 1;
    while (i < len.length - 1 && len[i] < s) i += 1;
    const t = len[i] === len[i - 1] ? 0 : (s - len[i - 1]) / (len[i] - len[i - 1]);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
  };
  const at = Array.from({ length: count }, (_, i) => pointAt((total * i) / steps));
  const parts = Array.from({ length: steps }, (_, i) => {
    const a = (total * i) / steps;
    const b = (total * (i + 1)) / steps;
    return [pointAt(a), ...line.filter((_p, k) => len[k] > a && len[k] < b), pointAt(b)];
  });
  return { at, parts };
}

function inside(poly: readonly Pt[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** ตัวสุ่มที่ได้ลำดับเดิมทุกครั้งจากเลขตั้งต้น */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build(chapter: number): Picture {
  const def = CHAPTERS[chapter - 1];
  const days = def.to - def.from + 1;
  const points: PicturePoint[] = [];
  const links: PictureLink[] = [];
  const strokes: PictureStroke[] = [];

  SPECS[chapter].forEach((spec, stroke) => {
    const line = flatten(spec.d);
    const closed = spec.d.trim().endsWith('Z');
    const { at, parts } = sample(line, spec.gold, closed);
    const first = points.length;
    at.forEach(([x, y]) => {
      const i = points.length;
      points.push({ x, y, kind: 'gold', day: def.from + Math.floor(i / GOLD_PER_DAY), n: i % GOLD_PER_DAY, stroke });
    });
    parts.forEach((part, i) => links.push({ from: first + i, to: first + ((i + 1) % spec.gold), line: part }));
    strokes.push({
      line,
      fill: spec.fill,
      alpha: spec.alpha ?? 0,
      golds: at.map((_, i) => first + i),
      accents: (spec.accents ?? []).map((a) => ({ line: flatten(a.d), tint: a.tint, fill: a.fill })),
    });
  });

  // จุดเล็ก: เลือกตัวที่ห่างเพื่อนที่สุดจากหลายตัวเลือก จึงโปรยสม่ำเสมอแต่ไม่เป็นแถว
  const rand = seeded(chapter * 7919);
  const regionOf = (x: number, y: number) => {
    const s = strokes.findIndex((k) => k.fill && inside(k.line, x, y));
    return s < 0 && chapter === 5 && inside(ROAD_AREA, x, y) ? 2 : s;
  };
  const scatter: Array<{ x: number; y: number; stroke: number }> = [];
  const count = days * SMALL_PER_DAY;
  for (let i = 0; i < count; i += 1) {
    const wantInside = i % 5 < 3;
    let best = { x: 50, y: 46, stroke: -1 };
    let bestGap = -1;
    for (let tries = 0, kept = 0; kept < 14 && tries < 400; tries += 1) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const x = 50 + Math.cos(a) * r * 46;
      const y = 47 + Math.sin(a) * r * 42;
      const region = regionOf(x, y);
      if (wantInside && region < 0) continue;
      kept += 1;
      const gap = Math.min(...scatter.map((p) => Math.hypot(p.x - x, p.y - y)), ...points.map((p) => Math.hypot(p.x - x, p.y - y) * 1.5), 99);
      if (gap > bestGap) {
        bestGap = gap;
        best = { x, y, stroke: region };
      }
    }
    scatter.push(best);
  }
  for (let i = scatter.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [scatter[i], scatter[j]] = [scatter[j], scatter[i]];
  }
  scatter.forEach((p, i) => points.push({ ...p, kind: 'small', day: def.from + Math.floor(i / SMALL_PER_DAY), n: i % SMALL_PER_DAY }));

  // แสงจิ๋ว: ลอยอยู่ด้านนอกของช่วงเส้นที่วันนั้นจุด
  for (let d = 0; d < days; d += 1) {
    const mid = points[d * GOLD_PER_DAY + 2];
    const dx = mid.x - 50;
    const dy = mid.y - 46;
    const far = Math.hypot(dx, dy) || 1;
    points.push({
      x: Math.min(97, Math.max(3, mid.x + (dx / far) * 9)),
      y: Math.min(90, Math.max(3, mid.y + (dy / far) * 9)),
      kind: 'spark',
      day: def.from + d,
      n: 0,
      stroke: -1,
    });
  }
  return { points, links, strokes };
}

const cache = new Map<number, Picture>();

export function pictureOf(chapter: number): Picture {
  let p = cache.get(chapter);
  if (!p) {
    p = build(chapter);
    cache.set(chapter, p);
  }
  return p;
}

export const picturePoints = (chapter: number): readonly PicturePoint[] => pictureOf(chapter).points;
