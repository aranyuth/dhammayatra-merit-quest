/** นิ้วที่กระโดดข้ามช่องในเหตุการณ์เดียว (ปัดเร็ว หรือเครื่องสะดุด) ให้เดินต่อกันครบทุกช่อง */
import { boardOf, stateOf, step } from '../engine/rules.ts';
import type { LevelDef, PlayInput } from '../types.ts';
import { centreOf, type Pt } from './geometry.ts';

/** ระยะจากจุดถึงเส้นที่นิ้วลาก */
function off(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
}

/**
 * ทางจากหัวแถวถึง target ที่ใกล้เส้นของนิ้วที่สุด เดินเข้าหาอย่างเดียว ไม่อ้อมย้อน
 * คืน [] เมื่อต้องอ้อมสิ่งกีดขวาง (ให้ผู้เล่นเลือกทางเอง) หรือมีเรือ/โต๊ะคั่น (ให้เดินทีละช่องตามปกติ)
 */
export function glide(level: LevelDef, play: PlayInput, target: number, from: Pt, to: Pt, bonusPetals = 0): number[] {
  const b = boardOf(level);
  const head = play.path[play.path.length - 1];
  const at = (c: number) => ({ x: c % b.w, y: Math.floor(c / b.w) });
  const s = at(head);
  const e = at(target);
  const sx = Math.sign(e.x - s.x);
  const sy = Math.sign(e.y - s.y);
  if (head === target || head === b.gate) return [];
  const { laid } = stateOf(level, play, bonusPetals);
  const open = (c: number) => !laid.has(c) && (c === target ? 'OUFBSTG.' : 'OUFBST.').includes(b.cells[c]);
  const best = new Map<number, { cost: number; prev: number }>([[head, { cost: 0, prev: -1 }]]);
  for (let y = s.y; ; y += sy) {
    for (let x = s.x; ; x += sx) {
      const c = y * b.w + x;
      if (c !== head && open(c)) {
        const back = [x !== s.x ? c - sx : -1, y !== s.y ? c - sy * b.w : -1].filter((p) => best.has(p));
        const prev = back.sort((m, n) => best.get(m)!.cost - best.get(n)!.cost)[0];
        if (prev !== undefined) best.set(c, { cost: best.get(prev)!.cost + off(centreOf(b.w, c), from, to), prev });
      }
      if (x === e.x) break;
    }
    if (y === e.y) break;
  }
  if (!best.has(target)) return [];
  const out: number[] = [];
  for (let c = target; c !== head; c = best.get(c)!.prev) out.unshift(c);
  let cur = play;
  for (const c of out) {
    const { move } = step(level, cur, c, bonusPetals);
    if (!move) return [];
    cur = move.play;
  }
  return out;
}
