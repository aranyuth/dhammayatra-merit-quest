/** เรขาคณิตของนิ้วบนตาราง: หน่วยเป็นช่อง ไม่แตะ DOM */
export interface Pt {
  x: number;
  y: number;
}

export function cellAt(w: number, h: number, p: Pt, inset = 0): number {
  const x = Math.floor(p.x);
  const y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= w || y >= h) return -1;
  const fx = p.x - x;
  const fy = p.y - y;
  if (fx < inset || fx > 1 - inset || fy < inset || fy > 1 - inset) return -1;
  return y * w + x;
}

export const centreOf = (w: number, cell: number): Pt => ({ x: (cell % w) + 0.5, y: Math.floor(cell / w) + 0.5 });

/** ขนาดโคมเทียบกับช่อง (ตรงกับ .cb-lamp ใน board.css) โคมเล็กอยู่ในช่องของตัวเองพอดี โคมที่เรียงแนวตั้งจึงไม่บังไฟกัน */
export const LAMP = { w: 0.56, h: 1, foot: 0.04 } as const;
export const BIG_LAMP = { w: 0.64, h: 1.14, foot: 0.04 } as const;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const box = (x: number, y: number, half: number, up: number, down: number): Box => ({ x0: x - half, x1: x + half, y0: y - up, y1: y + down });

/** ที่ยืนของเพื่อนรอบซุ้ม: ซ้าย ขวา แล้วหน้ากลาง ขยับเองเมื่อติดขอบลาน โดยไม่บังแก้วโคมและไม่บังหน้าใคร */
export function gatherAt(w: number, h: number, cells: readonly string[], gate: number, count: number): Pt[] {
  const g = centreOf(w, gate);
  const keep: [Box, number][] = [[box(g.x, g.y, 0.27, 0.68, -0.05), 40], [box(g.x, g.y, 0.24, 0.05, 0.3), 5]];
  cells.forEach((ch, i) => {
    const c = centreOf(w, i);
    if (Math.abs(c.x - g.x) > 2.5 || Math.abs(c.y - g.y) > 2.5) return;
    if (ch === 'L') keep.push([box(c.x, c.y, 0.28, 0.5, 0), 60], [box(c.x, c.y, 0.2, 0, 0.46), 8]);
    else if (ch === 'D') keep.push([box(c.x, c.y, 0.36, 0.8, -0.14), 60], [box(c.x, c.y, 0.26, 0.14, 0.46), 12]);
    else if ('123B'.includes(ch)) keep.push([box(c.x, c.y, 0.45, 0.3, 0.45), 6]);
  });
  const side = g.x < 1 ? 1 : -1;
  // ซุ้มชิดขอบเหลือที่ข้างเดียว: ยืนโค้งลงมาแทนการเรียงซ้ายขวา
  const wish =
    g.x < 1 || g.x > w - 1
      ? [{ x: 0.66 * side, y: 0.26 }, { x: 0, y: 0.86 }, { x: 0.68 * side, y: 1.02 }]
      : [{ x: 0.64, y: 0.3 }, { x: -0.64, y: 0.3 }, { x: 0, y: 0.84 }];
  const out: Pt[] = [];
  for (let k = 0; k < count; k += 1) {
    const want = wish[k % wish.length];
    let best = { x: g.x, y: g.y };
    let least = Infinity;
    for (let y = -1; y <= 1.3; y += 0.1) {
      for (let x = -1.3; x <= 1.3; x += 0.1) {
        const p = { x: g.x + x, y: g.y + y };
        if (p.x < 0.32 || p.x > w - 0.32 || p.y < 0.45 || p.y > h - 0.36) continue;
        const body = box(p.x, p.y, 0.25, 0.48, 0.36);
        const face = box(p.x, p.y, 0.23, 0.48, -0.1);
        let cost = (x - want.x) ** 2 + (y - want.y) ** 2;
        for (const [zone, weight] of keep) cost += overlap(body, zone) * weight;
        for (const o of out) {
          const other = box(o.x, o.y, 0.23, 0.48, -0.1);
          cost += overlap(p.y >= o.y ? body : face, p.y >= o.y ? other : box(o.x, o.y, 0.25, 0.48, 0.36)) * 40;
          // เท้าตรงกันเป๊ะดูเป็นแถวทหาร เว้นระยะตัวไว้เสมอ
          cost += overlap(body, box(o.x, o.y, 0.25, 0.48, 0.36)) * 3;
        }
        if (cost < least) {
          least = cost;
          best = p;
        }
      }
    }
    out.push(best);
  }
  return out;
}
