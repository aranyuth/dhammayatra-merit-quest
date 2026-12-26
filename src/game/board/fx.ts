/** แสงและกลีบโปรยทั้งหมดบน canvas เดียว วาดเฉพาะเมื่อมีอะไรขยับ (DPR ไม่เกิน 2) */
import { BIG_LAMP, LAMP } from './geometry';
import { LAMP_LIT } from './pieces';
import { T } from './timing';

export interface FxPalette {
  flame: string;
  flameSoft: string;
  petal: string;
  lotus: string;
  spark: string;
  ink: string;
  soft: string;
}

interface Item {
  age: number;
  life: number;
  delay: number;
  draw: (g: CanvasRenderingContext2D, k: number) => void;
}

/** วงหายใจที่กำลังเต็ม (0-1) */
export interface Breath {
  x: number;
  y: number;
  p: number;
  colour: string;
  /** 0 เงียบ 1 อุ่น 2 อุ่นมาก */
  heat: number;
}

/** แสงฟุ้งไม่ต้องคมเท่าจอ (งบใน GDD คือไม่เกิน 2) */
const MAX_DPR = 1.5;
/** เฟรมช้าติดกันกี่ครั้งจึงลดความละเอียดของแสง */
const SLOW_FRAMES = 5;
let sharpness = MAX_DPR;

const load = (src: string) => {
  const img = new Image();
  img.src = src;
  return img;
};

/** สีที่ canvas รับได้แน่ */
export const isColour = (v: string): boolean => v.trim() !== '' && (typeof CSS === 'undefined' || CSS.supports('color', v.trim()));

/** โทเคนเป็น hex แปลงเป็น rgba เอง เพราะ canvas รุ่นเก่ายังไม่รู้จัก color-mix */
export const fade = (hex: string, a: number): string => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (m) return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})`;
  // addColorStop โยน error ถ้าสีว่างหรืออ่านไม่ออก (เช่น CSS ยังไม่มา) ใสไว้ก่อนดีกว่าจอว่าง
  return isColour(hex) ? hex : 'rgba(0, 0, 0, 0)';
};

/** canvas ล้นลานออกไปกี่ช่อง และจางหายในกี่ช่องสุดท้าย */
const BLEED = 1.75;
const FADE = 1.5;

const easeOut = (k: number) => 1 - (1 - k) ** 3;

export class Fx {
  private g: CanvasRenderingContext2D | null;
  private items: Item[] = [];
  private glows = new Map<string, HTMLCanvasElement>();
  private burstImg = load('/assets/game/collect-burst.webp');
  private bigImg = load('/assets/game/collect-burst-big.webp');
  private petalImg = load('/assets/game/petal-marigold-3.webp');
  private heartImg = load('/assets/game/react-heart.webp');
  private litImg = load(LAMP_LIT);
  private c = 48;
  private mx = 0;
  private my = 0;
  /** ขอบ canvas ที่ยังอยู่กลางจอ: แสงดวงใหญ่ต้องจางก่อนถึง */
  private rims: { x: number; y: number; w: number; h: number; dx: number; dy: number }[] = [];
  private w = 0;
  private h = 0;
  private dirty = false;
  breath: Breath | null = null;
  constructor(
    private canvas: HTMLCanvasElement,
    public palette: FxPalette,
    private reduced: boolean,
  ) {
    this.g = canvas.getContext('2d');
  }

  private slow = 0;
  private size: [number, number, number, number] = [1, 1, 48, 0];

  /** เครื่องช้าได้แสงที่หยาบลงนิดเดียวแทนภาพกระตุก และจำไว้ใช้กับลานต่อไป */
  watch(frameMs: number): void {
    if (sharpness <= 1) return;
    this.slow = frameMs > 25 ? this.slow + 1 : Math.max(0, this.slow - 0.25);
    if (this.slow < SLOW_FRAMES) return;
    sharpness = 1;
    this.resize(...this.size);
  }

  /** เครื่องที่เคยวัดได้ว่าช้า: งดภาพเสริมที่ต้องแยกชั้นภาพเพิ่ม */
  get light(): boolean {
    return sharpness <= 1;
  }

  /** room = ความกว้างของเวที: canvas ไปถึงขอบจอด้านข้าง ส่วนบนล่างเลยลานออกไปแล้วจางหาย */
  resize(cols: number, rows: number, cell: number, room: number): void {
    this.size = [cols, rows, cell, room];
    const side = Math.max(0, (room - cols * cell) / 2);
    this.c = cell;
    this.mx = Math.min(side, cell * BLEED);
    this.my = cell * BLEED;
    this.w = cols * cell + this.mx * 2;
    this.h = rows * cell + this.my * 2;
    // พื้นที่ใหญ่ขึ้นแต่จำนวนพิกเซลไม่เกินตอนที่ขอบกว้างครึ่งช่อง
    const budget = ((cols + 1) * (rows + 1) * cell * cell) / (this.w * this.h);
    const dpr = Math.min(sharpness, window.devicePixelRatio || 1) * Math.min(1, Math.sqrt(budget));
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.canvas.style.left = `${-this.mx}px`;
    this.canvas.style.top = `${-this.my}px`;
    this.g?.setTransform(dpr, 0, 0, dpr, this.mx * dpr, this.my * dpr);
    this.rims = [];
    this.rim(-this.mx, -this.my, this.w, cell * FADE, 0, 1);
    this.rim(-this.mx, this.h - this.my - cell * FADE, this.w, cell * FADE, 0, -1);
    if (side > this.mx + 1) {
      this.rim(-this.mx, -this.my, cell * FADE, this.h, 1, 0);
      this.rim(this.w - this.mx - cell * FADE, -this.my, cell * FADE, this.h, -1, 0);
    }
    this.dirty = true;
  }

  private rim(x: number, y: number, w: number, h: number, dx: number, dy: number): void {
    this.rims.push({ x, y, w, h, dx, dy });
  }

  /** ลบขอบนอกลานให้จาง เรียกหลังวาดแสงดวงใหญ่ */
  private soften(g: CanvasRenderingContext2D): void {
    g.globalCompositeOperation = 'destination-out';
    for (const r of this.rims) {
      const s = this.sprite(`rim${r.dx},${r.dy}`, 64, (p) => {
        const ink = p.createLinearGradient(r.dx < 0 ? 64 : 0, r.dy < 0 ? 64 : 0, r.dx > 0 ? 64 : 0, r.dy > 0 ? 64 : 0);
        ink.addColorStop(0, 'rgba(0, 0, 0, 1)');
        ink.addColorStop(1, 'rgba(0, 0, 0, 0)');
        return ink;
      });
      g.drawImage(s, r.x, r.y, r.w, r.h);
    }
    g.globalCompositeOperation = 'source-over';
  }

  /**
   * วาดทุกภาพและทุกแบบเส้นจาง ๆ หนึ่งครั้งก่อนเริ่มเล่น: การ์ดจอเตรียมวิธีวาดแต่ละแบบครั้งแรกนาน 100-400 ms
   * ถ้าไม่ทำตรงนี้ ภาพจะค้างพอดีตอนคลื่นแสงแรกออกจากลานบัว
   */
  warmUp(): void {
    const imgs = [this.burstImg, this.bigImg, this.petalImg, this.heartImg, this.litImg];
    void Promise.allSettled(imgs.map((i) => i.decode())).then(() => {
      const g = this.g;
      if (!g || this.busy) return;
      const { flame, flameSoft, lotus, ink } = this.palette;
      const c = this.c;
      const faint = 0.004;
      g.globalAlpha = faint;
      for (const i of imgs) {
        const art = this.art(i);
        if (art) g.drawImage(art, 0, 0, c, c);
      }
      for (const colour of [flame, flameSoft, lotus, ink]) g.drawImage(this.glow(colour), 0, 0, 8, 8);
      g.globalAlpha = 1;
      if (!this.reduced) {
        this.leaf(g, c, c, c * 0.2, 1, faint);
        this.tongue(g, c, c, c * 0.5, c * 0.1, faint);
        this.oval(g, c, c, c * 0.5, c * 0.05, faint);
        g.globalAlpha = faint;
        g.drawImage(this.lotusHalo(), 0, 0, c, c);
        g.globalAlpha = 1;
      }
      g.globalAlpha = faint;
      g.drawImage(this.waveDisc(), 0, 0, c, c);
      g.globalAlpha = 1;
      this.ring(g, c, c, c * 0.6, c * 0.07, lotus, faint);
      this.ring(g, c, c, c * 0.6, c * 0.07, lotus, faint, 0.4);
      this.soften(g);
      this.dirty = true;
    });
  }

  get busy(): boolean {
    return this.items.length > 0 || this.breath !== null || this.dirty;
  }

  /** โทเคนมาช้ากว่ากระดาน: เปลี่ยนสีแล้วทิ้งลูกแสงที่ทำจากสีเก่า */
  recolour(palette: FxPalette): void {
    this.palette = palette;
    this.glows.clear();
    this.dirty = true;
  }

  destroy(): void {
    this.items = [];
    this.breath = null;
    for (const s of [this.canvas, ...this.glows.values()]) s.width = s.height = 0;
    this.glows.clear();
    this.g = null;
  }

  clear(): void {
    this.items = [];
    this.breath = null;
    this.dirty = true;
  }

  private add(life: number, delay: number, draw: Item['draw']): void {
    this.items.push({ age: 0, life, delay, draw });
  }

  /** ภาพ gradient ทำไว้ครั้งเดียวแล้ววาดซ้ำ จะได้ไม่สร้าง gradient ทุกเฟรม */
  private sprite(key: string, size: number, fill: (g: CanvasRenderingContext2D) => CanvasGradient): HTMLCanvasElement {
    const hit = this.glows.get(key);
    if (hit) return hit;
    const s = document.createElement('canvas');
    s.width = s.height = size;
    const g = s.getContext('2d');
    if (g) {
      g.fillStyle = fill(g);
      g.fillRect(0, 0, size, size);
    }
    this.glows.set(key, s);
    return s;
  }

  /** ภาพที่ถอดรหัสไว้แล้ว วาดขนาดไหนก็ไม่ต้องถอดซ้ำกลางเกม (null = ยังโหลดไม่เสร็จ) */
  private art(img: HTMLImageElement): HTMLCanvasElement | null {
    if (!img.complete || !img.naturalWidth) return null;
    const hit = this.glows.get(img.src);
    if (hit) return hit;
    const s = document.createElement('canvas');
    s.width = img.naturalWidth;
    s.height = img.naturalHeight;
    s.getContext('2d')?.drawImage(img, 0, 0);
    this.glows.set(img.src, s);
    return s;
  }

  private radial(key: string, size: number, stops: readonly (readonly [number, string])[]): HTMLCanvasElement {
    return this.sprite(key, size, (g) => {
      const r = size / 2;
      const grad = g.createRadialGradient(r, r, 0, r, r, r);
      for (const [at, colour] of stops) grad.addColorStop(at, colour);
      return grad;
    });
  }

  /** ลูกแสงนุ่ม 1 สี */
  private glow(colour: string): HTMLCanvasElement {
    return this.radial(colour, 64, [
      [0, fade(colour, 1)],
      [0.35, fade(colour, 0.45)],
      [1, fade(colour, 0)],
    ]);
  }

  /** พื้นของคลื่นแสง: กลางจาง ขอบหน้าสว่าง */
  private waveDisc(): HTMLCanvasElement {
    const { flameSoft, lotus } = this.palette;
    return this.radial('wave', 256, [
      [0.35, fade(flameSoft, 0.16)],
      [0.82, fade(lotus, 0.26)],
      [0.985, fade(flameSoft, 0.62)],
      [1, fade(flameSoft, 0)],
    ]);
  }

  /** แสงล้อมดอกบัวที่บาน ตรงกลางโปร่ง กลีบที่กำลังคลี่จึงยังเห็นชัด */
  private lotusHalo(): HTMLCanvasElement {
    const { flameSoft, lotus } = this.palette;
    return this.radial('halo', 128, [
      [0.18, fade(lotus, 0)],
      [0.52, fade(lotus, 0.62)],
      [0.69, fade(flameSoft, 0.28)],
      [1, fade(lotus, 0)],
    ]);
  }

  private orb(g: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number, a: number): void {
    if (a <= 0 || r <= 0) return;
    g.globalAlpha = Math.min(1, a);
    g.drawImage(this.glow(colour), x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  }

  /** เปลวพองรับไฟ วาดเฉพาะส่วนแก้วทับโคมจริง (x กลางช่อง, y ขอบบนช่อง) */
  private swell(x: number, y: number, big: boolean): void {
    const c = this.c;
    const img = this.litImg;
    const size = big ? BIG_LAMP : LAMP;
    const h = c * size.h;
    const w = c * size.w;
    // พองรับไฟ แล้วยุบกลับเบา ๆ หนึ่งครั้ง
    this.add(380, 0, (g, k) => {
      const art = this.art(img);
      if (!art) return;
      const s = 1 + 0.2 * Math.exp(-3.6 * k) * Math.sin(Math.PI * Math.min(1, k * 4.5) * 0.5) * Math.cos(k * 7.5);
      const top = (y + 1 - size.foot) * c - h;
      const mid = top + h * 0.25;
      g.drawImage(art, 0, 0, art.width, art.height * 0.45, x * c - (w * s) / 2, mid - h * 0.25 * s, w * s, h * 0.45 * s);
    });
  }

  /** โคมติด: ประกายแผ่ + สะเก็ดไฟลอยขึ้น (x, y เป็นหน่วยช่อง) */
  ignite(x: number, y: number, big: boolean, seed: number, order = 0): void {
    if (this.reduced) return;
    const c = this.c;
    // ทอดยิ่งยาว ดวงท้ายยิ่งสว่าง ไล่ขึ้นไปพร้อมโน้ต
    const rise = 1 + Math.min(6, order) * 0.05;
    this.swell(x, y + (big ? 0.4 : 0.28) - 0.5, big);
    this.flick(x, y, big ? 1.5 : 1);
    this.ripple(x, y + (big ? 0.9 : 0.68), (big ? 1.15 : 0.72) * rise, 420);
    const size = c * (big ? 2.7 : 1.5) * rise;
    const img = big ? this.bigImg : this.burstImg;
    this.add(big ? 460 : 300, 0, (g, k) => {
      const s = size * (0.45 + 0.65 * easeOut(k));
      g.globalAlpha = (1 - k) * 0.95;
      const art = this.art(img);
      if (art) g.drawImage(art, x * c - s / 2, y * c - s / 2, s, s);
      g.globalAlpha = 1;
      this.orb(g, this.palette.flameSoft, x * c, y * c, s * 0.42, (1 - k) * 0.9);
    });
    const n = big ? 9 : 4;
    for (let i = 0; i < n; i += 1) {
      const a = ((seed * 1.7 + i * 2.4) % 6.283) - 3.14;
      const reach = c * (0.3 + ((seed + i * 7) % 5) * 0.09) * (big ? 1.6 : 1);
      this.add(520 + ((seed + i) % 4) * 60, 30, (g, k) => {
        const e = easeOut(k);
        this.orb(g, this.palette.flame, (x * c) + Math.cos(a) * reach * e, y * c - c * 0.55 * e + Math.sin(a) * reach * 0.35 * e, c * 0.075 * (1 - k * 0.5), 1 - k);
      });
    }
  }

  /** โคมที่ติดอยู่แล้วลุกรับผู้มาถึง (x, y กลางช่อง) */
  greet(x: number, y: number, big: boolean, delay: number): void {
    if (this.reduced) return;
    const c = this.c;
    const top = (y - (big ? 0.4 : 0.28)) * c;
    this.add(520, delay, (g, k) => this.orb(g, this.palette.flameSoft, x * c, top - c * 0.1 * k, c * (big ? 0.95 : 0.6) * (0.6 + 0.4 * easeOut(k)), Math.sin(Math.PI * Math.sqrt(k)) * 0.8));
  }

  /** เชิงเทียนข้างหนึ่งของโคมใหญ่ติด */
  taper(x: number, y: number): void {
    if (this.reduced) return;
    const c = this.c;
    this.add(360, 0, (g, k) => this.orb(g, this.palette.flameSoft, x * c, y * c, c * (0.2 + 0.25 * easeOut(k)), 1 - k));
  }

  /** ลิ้นไฟแลบขึ้นจากไส้เทียนครั้งเดียวแล้วสงบ */
  private flick(x: number, y: number, k0: number): void {
    const c = this.c;
    this.add(340, 0, (g, k) => {
      const up = Math.sin(Math.PI * Math.min(1, k * 1.15)) * k0;
      const px = x * c;
      const base = (y + 0.1 * k0) * c;
      const tip = base - c * (0.16 + 0.42 * up);
      const w = c * 0.085 * k0 * (1 - k * 0.5);
      this.tongue(g, px, base, base - tip, w, 1 - k * k);
    });
  }

  private tongue(g: CanvasRenderingContext2D, x: number, y: number, h: number, w: number, a: number): void {
    g.globalAlpha = Math.max(0, a);
    g.fillStyle = this.palette.flameSoft;
    g.beginPath();
    g.moveTo(x, y - h);
    g.quadraticCurveTo(x + w * 1.7, y - w * 1.6, x, y);
    g.quadraticCurveTo(x - w * 1.7, y - w * 1.6, x, y - h);
    g.fill();
    g.globalAlpha = 1;
  }

  /** วงแสงแบนบนพื้น แผ่ครั้งเดียว */
  ripple(x: number, y: number, reach: number, life = 340): void {
    if (this.reduced) return;
    const c = this.c;
    this.add(life, 0, (g, k) => {
      this.oval(g, x * c, y * c, c * reach * (0.35 + 0.65 * easeOut(k)), c * 0.055 * (1 - k * 0.7), (1 - k) * 0.7);
    });
  }

  private oval(g: CanvasRenderingContext2D, x: number, y: number, r: number, width: number, a: number): void {
    g.globalAlpha = a;
    g.strokeStyle = this.palette.flameSoft;
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.42, 0, 0, 6.2832);
    g.stroke();
    g.globalAlpha = 1;
  }

  /** วางกลีบหนึ่งช่อง: กลีบเล็กกระเด้งข้างเท้า เดินต่อเนื่องยิ่งสูงขึ้น ทุกก้าวที่สี่มีวงแสงบนพื้น */
  tread(x: number, y: number, beat: number): void {
    if (this.reduced) return;
    const c = this.c;
    const lift = Math.min(8, beat);
    const n = 1 + Math.min(2, lift >> 1);
    for (let i = 0; i < n; i += 1) {
      const side = (beat + i) % 2 ? 1 : -1;
      const far = 0.24 + i * 0.09;
      this.add(300 + lift * 16, i * 30, (g, k) => {
        const hop = Math.sin(Math.PI * k) * (0.16 + lift * 0.035);
        this.leaf(g, (x + side * far * (0.5 + k * 0.7)) * c, (y + 0.2 - hop) * c, c * 0.15, beat + i * 2 + side * k * 3, k > 0.6 ? (1 - k) / 0.4 : 1);
      });
    }
    if (beat % 4 === 3) this.ripple(x, y + 0.24, 0.5 + lift * 0.02, 300);
  }

  /** ถวาย: พวงกลีบลอยจากมือไปวางบนโต๊ะ */
  offer(x0: number, y0: number, x1: number, y1: number, ms: number): void {
    if (this.reduced) return;
    const c = this.c;
    for (let i = 0; i < 3; i += 1) {
      const dx = (i - 1) * 0.15;
      this.add(ms, i * 18, (g, k) => {
        const x = x0 + (x1 + dx - x0) * k;
        const y = y0 + (y1 - y0) * k - Math.sin(Math.PI * k) * 0.3;
        this.leaf(g, x * c, y * c, c * 0.22, i * 2 + k * 2, Math.min(1, k * 5));
      });
    }
  }

  /** ถึงซุ้ม: แสงอุ่นเปิดออกจากช่องซุ้ม กลีบพุ่งขึ้นจากยอดแล้วโค้งลงสองข้าง */
  arch(x: number, y: number): void {
    if (this.reduced) return;
    const c = this.c;
    this.add(900, 0, (g, k) => {
      this.orb(g, this.palette.flameSoft, x * c, (y - 0.1) * c, c * (0.7 + 1.5 * easeOut(k)), Math.sin(Math.PI * Math.sqrt(k)) * 0.75);
      this.soften(g);
    });
    this.ripple(x, y + 0.34, 1.7, 620);
    for (let i = 0; i < 12; i += 1) {
      const side = i % 2 ? 1 : -1;
      const wide = 0.35 + ((i * 0.618) % 1) * 1.25;
      const high = 0.45 + ((i * 0.37) % 1) * 0.45;
      this.add(760 + i * 22, i * 14, (g, k) => {
        this.leaf(g, (x + side * wide * easeOut(k)) * c, (y - 0.55 - high * Math.sin(Math.PI * Math.min(1, k * 1.2)) + 1.1 * k * k) * c, c * 0.23, i + side * k * 5, k > 0.7 ? (1 - k) / 0.3 : 1);
      });
    }
  }

  /** บัวตูมบาน: แสงนุ่มสีบัวพองขึ้นแล้วจาง ละอองลอยขึ้นช้า ๆ */
  unfold(x: number, y: number): void {
    if (this.reduced) return;
    const c = this.c;
    this.add(1100, 0, (g, k) => {
      const swell = easeOut(Math.min(1, k * 1.7));
      const a = k < 0.22 ? k / 0.22 : 1 - (k - 0.22) / 0.78;
      const r = c * (0.55 + 0.85 * swell);
      g.globalAlpha = Math.max(0, a);
      g.drawImage(this.lotusHalo(), x * c - r, y * c - r, r * 2, r * 2);
      g.globalAlpha = 1;
      this.ring(g, x * c, (y + 0.05) * c, c * (0.42 + 0.5 * swell), c * 0.04 * (1 - k), this.palette.lotus, a * 0.9);
    });
    for (let i = 0; i < 7; i += 1) {
      const side = ((i * 0.618) % 1) * 2 - 1;
      this.add(900 + (i % 3) * 160, 180 + i * 45, (g, k) => {
        const e = easeOut(k);
        const px = (x + side * (0.2 + 0.32 * e) + Math.sin(k * 5 + i) * 0.04) * c;
        this.orb(g, i % 2 ? this.palette.lotus : this.palette.flameSoft, px, (y - 0.05 - (0.55 + ((i * 0.37) % 1) * 0.5) * e) * c, c * 0.11, Math.sin(Math.PI * Math.min(1, k * 1.1)) * 0.95);
      });
    }
  }

  /** สายไฟวิ่งจากดวงหนึ่งไปอีกดวง ให้เห็นว่าแสง "ส่งต่อ" กัน */
  relay(x0: number, y0: number, x1: number, y1: number, ms: number): void {
    if (this.reduced) return;
    const c = this.c;
    this.add(ms + 120, 0, (g, k) => {
      const head = Math.min(1, (k * (ms + 120)) / ms);
      for (let i = 0; i < 7; i += 1) {
        const p = head - i * 0.11;
        if (p < 0) break;
        const x = x0 + (x1 - x0) * p;
        const y = y0 + (y1 - y0) * p - Math.sin(p * Math.PI) * 0.22;
        this.orb(g, i < 2 ? this.palette.flameSoft : this.palette.flame, x * c, y * c, c * (0.17 - i * 0.016), (1 - i / 8) * (k > 0.8 ? (1 - k) * 5 : 1));
      }
    });
  }

  /** คลื่นแสงจากลานบัว ขอบหน้าไปถึงรัศมีจริงพอดีเมื่อจบ */
  wave(x: number, y: number, radius: number): void {
    const c = this.c;
    const R = (radius + 0.45) * c;
    if (this.reduced) {
      this.add(420, 0, (g, k) => {
        const a = k < 0.28 ? k / 0.28 : k > 0.7 ? (1 - k) / 0.3 : 1;
        this.ring(g, x * c, y * c, R, c * 0.07, this.palette.lotus, a * 0.9);
        this.soften(g);
      });
      return;
    }
    this.add(T.wave + 260, 0, (g, k) => {
      const ms = k * (T.wave + 260);
      const p = Math.min(1, ms / T.wave);
      const r = Math.max(1, R * (1 - (1 - p) ** 1.7));
      const out = ms > T.wave ? 1 - (ms - T.wave) / 260 : 1;
      g.globalAlpha = Math.max(0, out);
      g.drawImage(this.waveDisc(), x * c - r, y * c - r, r * 2, r * 2);
      g.globalAlpha = 1;
      this.ring(g, x * c, y * c, r, c * 0.075, this.palette.ink, out * 0.95);
      this.ring(g, x * c, y * c, r * 0.8, c * 0.05, this.palette.lotus, out * 0.8);
      this.ring(g, x * c, y * c, r * 0.58, c * 0.03, this.palette.lotus, out * 0.5);
      // ลมหายใจที่เก็บไว้ปล่อยออกจากตัว แล้วเม็ดแสงวิ่งไปกับขอบคลื่น
      this.orb(g, this.palette.flameSoft, x * c, y * c, c * (0.8 + p), (1 - p) * 0.9);
      const grains = Math.round(8 + radius * 3);
      for (let i = 0; i < grains; i += 1) {
        const a = (i / grains) * 6.2832 + (i % 3) * 0.12;
        const at = r * (0.97 - (i % 3) * 0.07);
        this.orb(g, i % 2 ? this.palette.flameSoft : this.palette.ink, x * c + Math.cos(a) * at, y * c + Math.sin(a) * at, c * (0.09 + (i % 3) * 0.025), out);
      }
      this.soften(g);
    });
  }

  private ring(g: CanvasRenderingContext2D, x: number, y: number, r: number, width: number, colour: string, a: number, turn = 1): void {
    if (a <= 0 || r <= 0) return;
    g.globalAlpha = Math.min(1, a);
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * turn);
    g.stroke();
    g.globalAlpha = 1;
  }

  heart(x: number, y: number): void {
    if (this.reduced) return;
    const c = this.c;
    this.add(720, 40, (g, k) => {
      const s = c * 0.36 * (k < 0.25 ? 0.5 + k * 2.4 : 1.1 - (k - 0.25) * 0.15);
      g.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
      const art = this.art(this.heartImg);
      if (art) g.drawImage(art, x * c - s / 2, (y - 0.75 - easeOut(k) * 0.45) * c - s / 2, s, s);
      g.globalAlpha = 1;
    });
  }

  /** กลีบปลิวจากจุดหนึ่ง (พาน / ถอย) */
  puff(x: number, y: number, n: number, seed: number): void {
    if (this.reduced) return;
    const c = this.c;
    for (let i = 0; i < n; i += 1) {
      const a = seed + (i * 6.283) / n;
      this.add(420, 0, (g, k) => {
        const e = easeOut(k);
        this.leaf(g, (x + Math.cos(a) * 0.55 * e) * c, (y + Math.sin(a) * 0.4 * e - 0.35 * e + 0.4 * k * k) * c, c * 0.2, a + k * 3, 1 - k);
      });
    }
  }

  private leaf(g: CanvasRenderingContext2D, x: number, y: number, s: number, turn: number, a: number): void {
    const art = this.art(this.petalImg);
    if (!art) return;
    g.save();
    g.globalAlpha = Math.max(0, Math.min(1, a));
    g.translate(x, y);
    g.rotate(turn);
    g.drawImage(art, 30, 26, 38, 32, -s / 2, -s / 2, s, s * 0.84);
    g.restore();
  }

  /** กลีบโปรยทั้งลานตอนถึงซุ้ม */
  rain(cols: number, rows: number): void {
    if (this.reduced) return;
    const c = this.c;
    for (let i = 0; i < 34; i += 1) {
      const x0 = ((i * 0.618) % 1) * cols;
      const drop = rows * (0.55 + ((i * 0.37) % 1) * 0.5);
      const spin = i % 2 ? 1 : -1;
      this.add(1250 + ((i * 97) % 500), (i * 53) % 480, (g, k) => {
        const x = x0 + Math.sin(k * 5 + i) * 0.35;
        this.leaf(g, x * c, (k * drop - 0.4) * c, c * 0.24, i + spin * k * 5, k > 0.75 ? (1 - k) * 4 : Math.min(1, k * 8));
      });
    }
  }

  /** แสงจิ๋วลอยขึ้นช้า ๆ แล้วไปเข้าสมุดที่มุมบนขวา */
  secret(x: number, y: number, cols: number): void {
    const c = this.c;
    if (this.reduced) {
      this.add(900, 0, (g, k) => this.orb(g, this.palette.spark, x * c, y * c, c * 0.6, k < 0.2 ? k * 5 : 1 - k));
      return;
    }
    const at = (k: number): [number, number] => {
      const lift = Math.min(1, k / 0.45);
      const fly = Math.max(0, (k - 0.4) / 0.6) ** 2;
      const px = x + Math.sin(k * 9) * 0.12 * (1 - fly);
      const py = y - easeOut(lift) * 0.9;
      return [px + (cols - 0.1 - px) * fly, py + (-0.3 - py) * fly];
    };
    this.add(T.spark + 500, 0, (g, k) => {
      for (let i = 9; i >= 0; i -= 1) {
        const p = k - i * 0.022;
        if (p < 0) continue;
        const [px, py] = at(p);
        this.orb(g, this.palette.spark, px * c, py * c, c * (i === 0 ? 0.42 : 0.2 - i * 0.012), (i === 0 ? 1 : 0.5 - i * 0.04) * Math.min(1, k * 6));
      }
      const [hx, hy] = at(k);
      this.orb(g, this.palette.ink, hx * c, hy * c, c * 0.13, 1);
    });
  }

  /** ทั้งลานสว่างวาบอุ่น ๆ เมื่อโคมติดครบ */
  bloom(cols: number, rows: number): void {
    if (this.reduced) return;
    const c = this.c;
    this.add(700, 0, (g, k) => {
      const r = Math.max(cols, rows) * c * (0.5 + 0.5 * easeOut(k));
      this.orb(g, this.palette.flameSoft, (cols / 2) * c, (rows / 2) * c, r, Math.sin(Math.PI * Math.min(1, k * 1.05)) * 0.42);
      this.soften(g);
    });
  }

  tick(dt: number): void {
    const g = this.g;
    if (!g || !this.busy) return;
    g.clearRect(-this.mx, -this.my, this.w, this.h);
    this.dirty = false;
    const keep: Item[] = [];
    for (const it of this.items) {
      if (it.delay > 0) {
        it.delay -= dt;
        keep.push(it);
        continue;
      }
      it.age += dt;
      if (it.age >= it.life) continue;
      it.draw(g, it.age / it.life);
      keep.push(it);
    }
    this.items = keep;
    const b = this.breath;
    if (b) {
      const c = this.c;
      const x = b.x * c;
      const y = b.y * c;
      const p = Math.min(1, b.p);
      const r = c * (0.62 + 0.2 * Math.sin((p * Math.PI) / 2));
      this.orb(g, b.colour, x, y, r * (1.25 + 0.35 * p), 0.18 + 0.42 * p);
      this.ring(g, x, y, r, c * 0.1, this.palette.soft, 0.35);
      this.ring(g, x, y, r, c * 0.1, b.colour, 1, p);
      // เม็ดแสงรอบตัวค่อย ๆ รวมเข้ามา เต็มวงเมื่อไรก็พร้อมปล่อย
      if (!this.reduced) {
        const near = p * p * (3 - 2 * p);
        for (let i = 0; i < 9; i += 1) {
          const a = (i / 9) * 6.2832 + near * 1.5;
          const far = r + c * (0.95 + (i % 3) * 0.16) * (1 - near);
          this.orb(g, i % 3 ? b.colour : this.palette.soft, x + Math.cos(a) * far, y + Math.sin(a) * far, c * (0.07 + 0.05 * near), Math.min(1, p * 4) * (0.45 + 0.55 * near));
        }
      }
      if (b.heat > 0) this.ring(g, x, y, r + c * 0.13, c * 0.045 * b.heat, this.palette.flame, p * 0.9, 1);
    }
    if (!this.items.length && !b) this.dirty = true; // ล้างอีกหนึ่งเฟรมให้สะอาด
    if (this.dirty && !this.items.length && !b) {
      g.clearRect(-this.mx, -this.my, this.w, this.h);
      this.dirty = false;
    }
  }
}
