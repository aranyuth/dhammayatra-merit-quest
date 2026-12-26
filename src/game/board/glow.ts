/**
 * แสงบนพื้นลานทั้งหมดบน canvas เดียวใต้ตัวละคร: ความอุ่นรายช่อง (ไล่ตามระยะถึงไฟดวงใกล้สุด) แล้วทับด้วยแสงโคม
 * วาดใหม่เฉพาะเฟรมที่มีดวงกำลังติดหรือดับ แสงนุ่มจึงใช้ความละเอียดต่ำได้โดยไม่เห็นความต่าง
 */
import type { CellChar } from '../types';
import { fade } from './fx';

/** ต้นไฟแต่ละแบบ: warm = ความอุ่นสูงสุดที่ให้พื้น reach = ไกลกี่ช่องจึงหมด pool = มีวงแสงของตัวเอง */
const KIND = {
  lamp: { warm: 1, reach: 3.1, pool: true },
  big: { warm: 1, reach: 4.2, pool: true },
  gate: { warm: 1, reach: 2.7, pool: true },
  /** ซุ้มของลานที่ไม่มีโคม เป็นไฟดวงเดียวของลานจึงส่องไกลกว่า */
  sun: { warm: 1, reach: 6.5, pool: true },
  /** ทางที่ปูแล้วในลานที่ไม่มีโคม */
  petal: { warm: 0.36, reach: 1.9, pool: false },
} as const;

/** ความทึบของสีอุ่นบนช่องที่ชิดไฟ */
const WARMTH = 0.6;

interface Source {
  kind: keyof typeof KIND;
  x: number;
  y: number;
  /** ความอุ่นที่ให้แต่ละช่องเมื่อสว่างเต็ม */
  heat: Float32Array;
  on: boolean;
  /** 0 ดับ 1 สว่างเต็ม */
  v: number;
}

const DENSITY = 0.75;
const SPRITE = 128;

export class Glow {
  private g: CanvasRenderingContext2D | null;
  private lamps = new Map<number, Source>();
  private floor: Float32Array;
  private c = 48;
  private margin = 0;
  private w = 0;
  private h = 0;
  private dirty = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private cols: number,
    private rows: number,
    private cells: readonly CellChar[],
    private reduced: boolean,
    hot: string,
    warm: string,
  ) {
    this.g = canvas.getContext('2d');
    this.floor = new Float32Array(cells.length);
    this.paint(hot, warm);
  }

  private pool!: HTMLCanvasElement;
  private tip!: HTMLCanvasElement;
  private tile!: HTMLCanvasElement;

  /** ทำลูกแสงจากสีโทเคน เรียกซ้ำได้เมื่อโทเคนมาช้า */
  paint(hot: string, warm: string): void {
    this.pool = this.sprite([
      [0, fade(hot, 0.78)],
      [0.42, fade(warm, 0.4)],
      [1, fade(warm, 0)],
    ]);
    this.tip = this.sprite([
      [0, fade(hot, 0.85)],
      [0.5, fade(warm, 0.34)],
      [1, fade(warm, 0)],
    ]);
    this.tile = this.slab(warm);
    this.dirty = true;
  }

  private sprite(stops: [number, string][]): HTMLCanvasElement {
    const s = document.createElement('canvas');
    s.width = s.height = SPRITE;
    const g = s.getContext('2d');
    if (g) {
      const r = SPRITE / 2;
      const grad = g.createRadialGradient(r, r, 0, r, r, r);
      for (const [at, colour] of stops) grad.addColorStop(at, colour);
      g.fillStyle = grad;
      g.fillRect(0, 0, SPRITE, SPRITE);
    }
    return s;
  }

  /** ช่องพื้นมุมมนสีอุ่น 1 ช่อง ใช้ซ้ำทุกช่องด้วยความทึบต่างกัน */
  private slab(colour: string): HTMLCanvasElement {
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    const g = s.getContext('2d');
    if (g) {
      g.fillStyle = g.strokeStyle = fade(colour, 1);
      g.lineJoin = 'round';
      g.lineWidth = 20;
      g.fillRect(12, 12, 40, 40);
      g.strokeRect(12, 12, 40, 40);
    }
    return s;
  }

  private heatFrom(cell: number, kind: Source['kind']): Float32Array {
    const { warm, reach } = KIND[kind];
    const { cols } = this;
    return Float32Array.from(this.cells, (ch, i) => {
      if (ch === '~') return 0; // น้ำยังเป็นสีน้ำ
      const d = Math.hypot((i % cols) - (cell % cols), Math.floor(i / cols) - Math.floor(cell / cols));
      return warm * Math.max(0, 1 - Math.max(0, d - 0.7) / reach) ** 1.5 * (ch === '#' ? 0.55 : 1);
    });
  }

  resize(cell: number): void {
    this.c = cell;
    this.margin = cell * (this.cells.includes('D') ? 1.75 : 1.05);
    this.w = this.cols * cell + this.margin * 2;
    this.h = this.rows * cell + this.margin * 2;
    const { canvas } = this;
    canvas.width = Math.round(this.w * DENSITY);
    canvas.height = Math.round(this.h * DENSITY);
    canvas.style.width = `${this.w}px`;
    canvas.style.height = `${this.h}px`;
    canvas.style.left = canvas.style.top = `${-this.margin}px`;
    this.g?.setTransform(DENSITY, 0, 0, DENSITY, this.margin * DENSITY, this.margin * DENSITY);
    this.dirty = true;
  }

  /** คืนหน่วยความจำของภาพทันที ไม่รอ GC (มือถือแรมน้อย) */
  destroy(): void {
    for (const s of [this.canvas, this.pool, this.tip, this.tile]) s.width = s.height = 0;
    this.lamps.clear();
    this.g = null;
  }

  set(cell: number, on: boolean): void {
    let l = this.lamps.get(cell);
    if (!l) {
      if (!on) return;
      const ch = this.cells[cell];
      const lamps = this.cells.includes('L') || this.cells.includes('D');
      const kind = ch === 'D' ? 'big' : ch === 'G' ? (lamps ? 'gate' : 'sun') : lamps ? 'lamp' : 'petal';
      l = { kind, x: (cell % this.cols) + 0.5, y: Math.floor(cell / this.cols), heat: this.heatFrom(cell, kind), on, v: 0 };
      this.lamps.set(cell, l);
    }
    if (l.on === on && l.v === (on ? 1 : 0)) return;
    l.on = on;
    this.dirty = true;
  }

  get busy(): boolean {
    return this.dirty;
  }

  tick(dt: number): void {
    const { g, c } = this;
    if (!g || !this.dirty) return;
    this.dirty = false;
    g.clearRect(-this.margin, -this.margin, this.w, this.h);
    const { floor } = this;
    floor.fill(0);
    for (const [cell, l] of this.lamps) {
      const goal = l.on ? 1 : 0;
      if (l.v !== goal) {
        const d = dt / (this.reduced ? 120 : l.kind === 'lamp' ? 260 : 340);
        l.v = l.on ? Math.min(1, l.v + d) : Math.max(0, l.v - d);
        if (l.v !== goal) this.dirty = true;
        if (!l.on && l.v === 0) {
          this.lamps.delete(cell);
          continue;
        }
      }
      const e = 1 - (1 - l.v) ** 3;
      for (let i = 0; i < floor.length; i += 1) floor[i] = Math.max(floor[i], l.heat[i] * e);
    }
    for (let i = 0; i < floor.length; i += 1) {
      if (floor[i] < 0.01) continue;
      g.globalAlpha = floor[i] * WARMTH;
      g.drawImage(this.tile, (i % this.cols) * c + 1.5, Math.floor(i / this.cols) * c + 1.5, c - 3, c - 3);
    }
    for (const l of this.lamps.values()) {
      if (!KIND[l.kind].pool) continue;
      const e = 1 - (1 - l.v) ** 3;
      const s = this.reduced ? 1 : 0.3 + 0.7 * e;
      const big = l.kind === 'big';
      const gate = l.kind === 'gate' || l.kind === 'sun';
      const w = c * (big ? 4.4 : gate ? 3.6 : 3) * s;
      const h = c * (big ? 4 : gate ? 2.6 : 2.7) * s;
      const r = c * (big ? 1.7 : 1.15);
      g.globalAlpha = e * (big ? 0.85 : 0.72);
      g.drawImage(this.pool, l.x * c - w / 2, (l.y + (gate ? 0.8 : 0.62)) * c - h / 2, w, h);
      if (gate) continue;
      g.globalAlpha = e * 0.8;
      g.drawImage(this.tip, l.x * c - r / 2, (l.y + (big ? 0.12 : 0.24)) * c - r / 2, r, r);
    }
    g.globalAlpha = 1;
  }
}
