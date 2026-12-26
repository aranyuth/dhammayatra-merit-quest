/**
 * สร้างลานจากสูตรของแต่ละวัน แล้วคัดด้วยตัวแก้: ต้องแก้ได้ ไม่ง่ายเปล่า และสิ่งพิเศษของวันต้อง "จำเป็น" จริง
 * ใช้: node tools/game/generate.mjs <โฟลเดอร์ผลลัพธ์> <รหัสสูตร,...> [มิลลิวินาทีต่อลาน] [seed] [จำนวนแบบที่เก็บไว้ให้เลือก]
 * วันที่ใช้ลายเดียวสามลาน: ใส่รหัส motif:11 หรือ motif:25
 * ผลลัพธ์เป็น JSON ต่อลาน แล้วรวมเป็น src/game/content/levels.ts ด้วย tools/game/assemble.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { SIGHT_R2, WAVE_R2, boardOf, dist2, goalsOf, judge, momentsOf, legalSteps, newPlay, resultOf, stateOf, step, holdStill, neighbours } from '../../src/game/engine/rules.ts';
import { rng, solve } from './solver.mjs';
import { RECIPES } from './recipes.mjs';
import { bestWin, carefulPlay, greedyRate, leafRate } from './players.mjs';

const pick = (r, list) => list[Math.floor(r() * list.length)];
const int = (r, a, z) => a + Math.floor(r() * (z - a + 1));

/** วางผังตามสูตร คืน null ถ้าวางไม่ลง */
function layout(recipe, r) {
  const [w, h] = recipe.size;
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  const free = (x, y) => x >= 0 && x < w && y >= 0 && y < h && g[y][x] === '.';
  const put = (x, y, ch) => {
    if (!free(x, y)) return false;
    g[y][x] = ch;
    return true;
  };
  const mx = (x) => w - 1 - x;
  const has = recipe.has ?? {};
  const mirror = r() < (recipe.mirror ?? 0.8);
  const garden = recipe.water ? '~' : '#';

  // แม่น้ำกั้นกลางลาน: ข้ามได้ด้วยเรือเท่านั้น
  let river = -1;
  if (has.boats) {
    river = int(r, 2, h - 3);
    for (let x = 0; x < w; x += 1) g[river][x] = '~';
  }

  // จุดเริ่มอยู่แถวล่าง ซุ้มอยู่แถวบน
  const sx = has.buddy ? int(r, 0, Math.floor(w / 2) - 1) : int(r, 0, w - 1);
  g[h - 1][sx] = 'S';
  if (has.buddy) g[h - 1][mx(sx)] = 'T';
  const gx = int(r, 0, w - 1);
  g[0][gx] = 'G';

  if (has.boats) {
    for (const ch of ['P', 'Q'].slice(0, has.boats)) {
      const a = int(r, 0, w - 1);
      const z = int(r, 0, w - 1);
      if (!put(a, river + 1, ch) || !put(z, river - 1, ch)) return null;
    }
  }

  const place = (cells) => {
    if (!cells.every(([x, y]) => free(x, y))) return false;
    return true;
  };
  // แถวโคม
  const shapes = {
    1: [[[0, 0]]],
    2: [[[0, 0], [1, 0]], [[0, 0], [0, 1]]],
    3: [[[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 1]]],
    4: [[[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [0, 1], [0, 2], [1, 2]]],
  };
  for (const len of recipe.chains ?? []) {
    let ok = false;
    for (let t = 0; t < 14 && !ok; t += 1) {
      const shape = pick(r, shapes[len]);
      const ox = int(r, 0, w - 1);
      const oy = int(r, 1, h - 2);
      const cells = shape.map(([x, y]) => [x + ox, y + oy]);
      const twin = mirror ? cells.map(([x, y]) => [mx(x), y]) : [];
      const all = [...cells, ...twin].filter(([x, y], i, arr) => arr.findIndex(([a, b2]) => a === x && b2 === y) === i);
      if (!place(all)) continue;
      // ไม่ให้แถวโคมต่างชุดติดกันเอง
      if (all.some(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => 'LD'.includes(g[y + dy]?.[x + dx] ?? '#')))) continue;
      for (const [x, y] of all) g[y][x] = 'L';
      ok = true;
    }
    if (!ok) return null;
  }
  const scatter = (ch, count, twin = false) => {
    for (let i = 0; i < count; i += 1) {
      let ok = false;
      for (let t = 0; t < 20 && !ok; t += 1) {
        const x = int(r, 0, w - 1);
        const y = int(r, 0, h - 1);
        if (!free(x, y)) continue;
        if (twin && mirror && !free(mx(x), y)) continue;
        g[y][x] = ch;
        if (twin && mirror) g[y][mx(x)] = ch;
        ok = true;
      }
      if (!ok) return false;
    }
    return true;
  };
  if (!scatter('D', has.big ?? 0)) return null;
  if (!scatter('O', has.lotus ?? 0)) return null;
  if (recipe.island !== undefined && !island(g, w, h, recipe.island, garden, r)) return null;
  if (!scatter('F', has.friends ?? 0)) return null;
  if (!scatter('B', has.baskets ?? 0)) return null;
  for (let t = 1; t <= (has.tables ?? 0); t += 1) if (!scatter(String(t), 1)) return null;
  if (!scatter(garden, recipe.garden ?? 0, true)) return null;
  if (has.buddy) {
    // ลานของบัดดี้ต้องไม่ขังใครตั้งแต่ต้น
    if (!free(sx, h - 2) && !'OFB'.includes(g[h - 2][sx])) return null;
  }
  const rows = g.map((row) => row.join(''));
  const level = { id: recipe.id, day: recipe.day, slot: recipe.slot, kind: recipe.kind, rows, petals: 0, solution: { path: [], stills: [], spares: [] } };
  if (has.spares) level.spares = has.spares;
  if (has.mist) {
    // หมอกคลุมก้อนเดียวต่อเนื่อง ไม่บังจุดเริ่มกับซุ้ม
    const mw = Math.min(w, has.mist[0]);
    const mh = Math.min(h - 2, has.mist[1]);
    const x0 = int(r, 0, w - mw);
    const y0 = int(r, 1, h - 1 - mh);
    const mist = [];
    for (let y = y0; y < y0 + mh; y += 1) for (let x = x0; x < x0 + mw; x += 1) mist.push(y * w + x);
    level.mist = mist;
  }
  return level;
}

/**
 * ผังแบบวางลาย: โคม สวน และสระสมมาตรซ้ายขวา ส่วนเพื่อน โต๊ะ พาน จุดเริ่ม วางสลับข้างเพื่อให้ต้องเลือก
 * islands = แถวโคมหลังพุ่มไม้ (เดินไปแตะไม่ได้ ต้องหยุดนิ่ง) · chains = แถวโคมริมทาง · side = โคมในแนวตั้ง
 */
const SHAPES = {
  1: [[[0, 0]]],
  2: [[[0, 0], [1, 0]], [[0, 0], [0, 1]]],
  3: [[[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [1, 1]]],
  4: [[[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [0, 1], [0, 2], [1, 0]]],
  5: [[[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]]],
};

function stamped(recipe, r) {
  // bases: ผังตั้งต้นที่วาดเอง (วันที่ทั้งสามลานใช้ลายเดียวกัน) เหลือแค่วางจุดเริ่ม ซุ้ม และของในลาน
  const base = recipe.bases ? pick(r, recipe.bases) : null;
  const [w, h] = base ? [base[0].length, base.length] : recipe.sizes ? pick(r, recipe.sizes) : recipe.size;
  const has = recipe.has ?? {};
  const g = base ? base.map((row) => [...row]) : Array.from({ length: h }, () => Array(w).fill('.'));
  const at = (x, y) => g[y]?.[x];
  const mx = (x) => w - 1 - x;
  const sym = r() < (recipe.sym ?? 0.8);
  const garden = recipe.water ? '~' : '#';
  const around = (x, y) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
  let river = -1;
  if (has.boats && !base) {
    river = int(r, 2, h - 3);
    for (let x = 0; x < w; x += 1) g[river][x] = '~';
  }
  const sx = has.buddy ? int(r, 0, Math.floor(w / 2) - 1) : int(r, 0, w - 1);
  const gx = int(r, 0, w - 1);
  if (base && (at(sx, h - 1) !== '.' || at(gx, 0) !== '.')) return null;
  g[h - 1][sx] = 'S';
  if (has.buddy) g[h - 1][mx(sx)] = 'T';
  g[0][gx] = 'G';
  for (const ch of ['P', 'Q'].slice(0, base ? 0 : (has.boats ?? 0))) {
    for (const y of [river + 1, river - 1]) {
      const x = int(r, 0, w - 1);
      if (at(x, y) !== '.') return null;
      g[y][x] = ch;
    }
  }
  const group = (len, isle, nook = false) => {
    for (let t = 0; t < 16; t += 1) {
      const shape = pick(r, SHAPES[len]);
      const flip = r() < 0.5 ? 1 : -1;
      const ox = int(r, 0, w - 1);
      const oy = int(r, 0, h - 1);
      const one = shape.map(([x, y]) => [ox + x * flip, oy + y]);
      // แถวกลางลานสมมาตรในตัวเองอยู่แล้ว นอกนั้นวางคู่กระจก
      const twin = sym && !nook && !(isle && r() < 0.35) ? one.map(([x, y]) => [mx(x), y]) : [];
      const keys = new Set([...one, ...twin].map(([x, y]) => y * w + x));
      const cells = [...keys].map((k) => [k % w, Math.floor(k / w)]);
      if (one.some(([x, y]) => x < 0 || x >= w || y >= h) || !cells.every(([x, y]) => at(x, y) === '.')) continue;
      const ring = cells.flatMap(([x, y]) => around(x, y)).filter(([x, y]) => x >= 0 && x < w && y >= 0 && y < h && !keys.has(y * w + x));
      if (ring.some(([x, y]) => 'LD'.includes(at(x, y)))) continue;
      if (isle && !ring.every(([x, y]) => '.#~'.includes(at(x, y)))) continue;
      if (nook) {
        // ซอกตัน: เข้าไปแตะโคมได้แต่ออกไม่ได้ ต้องตั้งโคมในมือที่ปากซอกแทน
        const [dx, dy] = pick(r, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
        const [cx, cy] = pick(r, cells);
        const mouth = [cx + dx, cy + dy];
        const out = [cx + 2 * dx, cy + 2 * dy];
        if (keys.has(mouth[1] * w + mouth[0]) || at(...mouth) !== '.' || at(...out) !== '.') continue;
        const sides = around(...mouth).filter(([x, y]) => at(x, y) !== undefined && !keys.has(y * w + x) && !(x === out[0] && y === out[1]));
        if (!sides.every(([x, y]) => '.#~'.includes(at(x, y)))) continue;
        for (const [x, y] of cells) g[y][x] = 'L';
        for (const [x, y] of [...ring, ...sides]) if (at(x, y) === '.' && !(x === mouth[0] && y === mouth[1])) g[y][x] = garden;
        return cells;
      }
      for (const [x, y] of cells) g[y][x] = 'L';
      if (isle) for (const [x, y] of ring) if (at(x, y) === '.') g[y][x] = garden;
      return cells;
    }
    return null;
  };
  const isles = [];
  // ผังตั้งต้น: เกาะคือโคมที่ไม่มีช่องว่างติดกันเลย
  if (base) {
    const shut = g.flatMap((row, y) => row.flatMap((c, x) => (c === 'L' && !around(x, y).some(([a, b]) => base[b]?.[a] === '.') ? [[x, y]] : [])));
    if (shut.length) isles.push(shut);
  }
  for (const len of recipe.islands ?? []) {
    const cells = group(len, true);
    if (!cells) return null;
    isles.push(cells);
  }
  for (const len of recipe.nooks ?? []) if (!group(len, true, true)) return null;
  for (const len of recipe.chains ?? []) if (!group(len, false)) return null;
  if (recipe.bigIsle) {
    // โคมใหญ่หลังพุ่มไม้: ต้องได้แสงจากลานบัวสองแห่ง หรือจากวงแสงกับโคมข้าง ๆ
    const [x, y] = pick(r, isles[0]);
    g[y][x] = 'D';
  }
  if (recipe.bud && !placeBuds(g, recipe, isles, garden, r)) return null;
  const scatter = (ch, count) => {
    for (let i = 0; i < count; i += 1) {
      let ok = false;
      for (let t = 0; t < 30 && !ok; t += 1) {
        const x = int(r, 0, w - 1);
        const y = int(r, 0, h - 1);
        if (at(x, y) !== '.') continue;
        if (ch === garden && sym) {
          if (at(mx(x), y) !== '.') continue;
          g[y][mx(x)] = ch;
        }
        g[y][x] = ch;
        ok = true;
      }
      if (!ok) return false;
    }
    return true;
  };
  if (!scatter('D', has.big ?? 0) || !scatter('O', (has.lotus ?? 0) - (recipe.sealed && has.lotus ? 1 : 0))) return null;
  // วงแสงกว้างสุดต้องถึงเกาะทุกเกาะ ไม่งั้นไม่ต้องเสียเวลาแก้
  const lotus = g.flatMap((row, y) => row.flatMap((c, x) => ('OU'.includes(c) ? [[x, y]] : [])));
  const far = WAVE_R2[Math.min(has.friends ?? 0, 3)];
  if (isles.some((cells) => !cells.some(([x, y]) => lotus.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 <= far)))) return null;
  if (!scatter('F', has.friends ?? 0) || !scatter('B', has.baskets ?? 0)) return null;
  for (let t = 1; t <= (has.tables ?? 0); t += 1) if (!scatter(String(t), 1)) return null;
  if (!scatter(garden, int(r, 0, recipe.garden ?? 1))) return null;
  if (recipe.bud && !budsFit(g, recipe.bud)) return null;
  const flat = g.flat();
  if (flat.filter((c) => '#~'.includes(c)).length > (recipe.maxGarden ?? 0.34) * flat.length + (river >= 0 ? w : 0)) return null;
  // ห้ามมีพื้นที่ถูกขัง เดินไปไม่ถึงแล้วดูเหมือนลานเสีย
  const seen = new Set();
  const flood = [(h - 1) * w + sx];
  if (has.boats) for (let c = 0; c < flat.length; c += 1) if ('PQ'.includes(flat[c])) flood.push(c);
  while (flood.length) {
    const c = flood.pop();
    if (seen.has(c) || '#~LD'.includes(flat[c])) continue;
    seen.add(c);
    for (const [x, y] of around(c % w, Math.floor(c / w))) if (x >= 0 && x < w && y >= 0 && y < h) flood.push(y * w + x);
  }
  if (flat.some((c, i) => !'#~LD'.includes(c) && !seen.has(i))) return null;
  const level = { id: recipe.id, day: recipe.day, slot: recipe.slot, kind: recipe.kind, rows: g.map((row) => row.join('')), petals: 0, solution: { path: [], stills: [], spares: [] } };
  if (has.spares) level.spares = has.spares;
  if (has.mist) {
    const rows = Math.min(h - 2, has.mist[1]);
    const y0 = int(r, 1, h - 1 - rows);
    level.mist = Array.from({ length: rows * w }, (_, i) => y0 * w + i);
  }
  // วันที่หมอกคลุมทั้งลาน: เห็นแค่ตัวเองกับซุ้ม
  if (recipe.allMist) level.mist = flat.flatMap((c, i) => ('SGT'.includes(c) ? [] : [i]));
  return level;
}

/** บัวตูม: 'lamp' ติดโคมธรรมดา (แนะนำ) · 'big' ติดโคมใหญ่ (ต้องมีแสงอีกทางมาก่อน) · 'alone' ไม่ติดโคม (ต้องตั้งโคมในมือข้าง ๆ)
 * sealed: โคมใหญ่ข้างบัวเดินถึงได้จากดอกบัวเท่านั้น แสงอีกทางต้องมาจากลานบัวหรือบัวอีกดอก */
function placeBuds(g, recipe, isles, garden, r) {
  const h = g.length;
  const w = g[0].length;
  const far = WAVE_R2[Math.min(recipe.has?.friends ?? 0, 3)];
  let targets = isles.flat();
  const near = () => g.flatMap((row, y) => row.flatMap((c, x) => (c === '.' && targets.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 <= far) ? [[x, y]] : [])));
  for (let i = 0; i < (recipe.buds ?? 1); i += 1) {
    const spots = near();
    if (!spots.length) return false;
    const [x, y] = pick(r, spots);
    g[y][x] = 'U';
    if (recipe.bud === 'alone') continue;
    // โคมใหญ่ใต้บัวสูงบังดอก จึงวางได้แค่ข้างกับข้างบน
    const sides = [[x + 1, y], [x - 1, y], [x, y - 1]].filter(([a, b]) => g[b]?.[a] === '.' && b < h && a < w);
    if (!sides.length) return false;
    const [a, b] = pick(r, sides);
    g[b][a] = recipe.bud === 'big' ? 'D' : 'L';
    if (!recipe.sealed || i > 0) continue;
    for (const [m, n] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
      const c = g[n]?.[m];
      if (c === '.') g[n][m] = garden;
      else if (c !== undefined && !'#~U'.includes(c)) return false;
    }
    targets = [[a, b]];
  }
  if (!recipe.sealed || !recipe.has?.lotus) return true;
  const spots = near();
  if (!spots.length) return false;
  const [x, y] = pick(r, spots);
  g[y][x] = 'O';
  return true;
}

function budsFit(g, mode) {
  return g.every((row, y) => row.every((c, x) => {
    if (c !== 'U') return true;
    if (g[y + 1]?.[x] === 'D') return false;
    const by = [g[y - 1]?.[x], g[y + 1]?.[x], row[x - 1], row[x + 1]];
    if (mode === 'lamp') return by.includes('L');
    return !by.includes('L') && by.includes('D') === (mode === 'big');
  }));
}

/** โคมบนเกาะ: เดินไปแตะไม่ได้ ต้องหยุดนิ่งที่ลานบัว และต้องมีเพื่อนอย่างน้อย need คนวงแสงจึงถึง */
function island(g, w, h, need, garden, r) {
  const lotus = [];
  g.forEach((row, y) => row.forEach((ch, x) => ch === 'O' && lotus.push([x, y])));
  const near = need === 0 ? 0 : WAVE_R2[need - 1];
  const spots = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (g[y][x] !== '.') continue;
      const d = Math.min(...lotus.map(([a, b]) => (a - x) ** 2 + (b - y) ** 2));
      if (d <= near || d > WAVE_R2[need] || d < 2) continue;
      const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && a < w && b >= 0 && b < h);
      if (around.every(([a, b]) => '.#~'.includes(g[b][a]))) spots.push([x, y, around]);
    }
  }
  if (!spots.length) return false;
  // ชอบมุมและขอบ เพราะใช้สวนล้อมน้อย ลานไม่รก
  spots.sort((a, b) => a[2].length - b[2].length);
  const [x, y, around] = spots[Math.floor(r() * r() * spots.length)];
  g[y][x] = 'L';
  for (const [a, b] of around) if (g[b][a] === '.') g[b][a] = garden;
  return true;
}

function without(level, chars, to) {
  const re = new RegExp(`[${chars}]`, 'g');
  return { ...level, rows: level.rows.map((row) => row.replace(re, to)) };
}

/** คนเล่นแบบเห็นอะไรใกล้ก็เก็บก่อน ไม่วางแผน: ยิ่งได้ครบบ่อย ลานยิ่งง่าย */
export function naive(level, trials, seed) {
  const r = rng(seed);
  let all = 0;
  let main = 0;
  for (let t = 0; t < trials; t += 1) {
    let play = { ...newPlay(level), spares: level.solution.spares };
    for (;;) {
      const options = legalSteps(level, play);
      if (options.length === 0) break;
      const base = stateOf(level, play);
      const gate = boardOf(level).gate;
      const scored = options.map((c) => {
        const { move } = step(level, play, c);
        const gain = move.state.lit.size - base.lit.size + 2 * (move.state.friends - base.friends) + 2 * (move.state.tablesDone - base.tablesDone);
        return { c, weight: c === gate ? 0.25 : 1 + 4 * Math.max(0, gain) };
      });
      let roll = r() * scored.reduce((s, o) => s + o.weight, 0);
      const choice = scored.find((o) => (roll -= o.weight) <= 0) ?? scored[scored.length - 1];
      play = step(level, play, choice.c).move.play;
      play = holdStill(level, play).play;
      if (play.path[play.path.length - 1] === gate) break;
    }
    const res = resultOf(level, stateOf(level, play));
    if (res.gate && res.main) main += 1;
    if (res.light === 3) all += 1;
  }
  return { all: all / trials, main: main / trials };
}

/** เดินตรงไปซุ้ม (ทางสั้นสุด หยุดนิ่งทุกบัวที่ผ่าน) แล้วได้ 3 แสงหรือไม่ โคมในมือถือว่าตั้งถูกที่แล้ว */
export function straightWins(level, extra = 0) {
  const b = boardOf(level);
  const far = new Map([[b.gate, 0]]);
  for (const c of far.keys()) {
    for (const n of [...neighbours(b, c), ...(b.pier.has(c) ? [b.pier.get(c)] : [])]) {
      if (!far.has(n) && !'#~LD'.includes(b.cells[n])) far.set(n, far.get(c) + 1);
    }
  }
  let budget = 4000;
  const walk = (play, left) => {
    for (const c of legalSteps(level, play)) {
      if (c === b.gate ? left < 1 : (far.get(c) ?? 99) > left - 1) continue;
      if ((budget -= 1) < 0) return false;
      const next = holdStill(level, step(level, play, c).move.play).play;
      if (c === b.gate) {
        if (judge(level, next).result.light === 3) return true;
      } else if (walk(next, left - 1)) return true;
    }
    return false;
  };
  return walk({ ...newPlay(level), spares: level.solution.spares }, far.get(b.start) + extra);
}

/** โคมที่ติดพร้อมกันมากที่สุดในจังหวะเดียวของคำตอบ = ช่วงเวลา "ว้าว" ของลาน */
export function biggestChain(level) {
  let play = { ...newPlay(level), spares: level.solution.spares };
  let best = 0;
  const { path: p, stills } = level.solution;
  let i = 1;
  const run = (events) => {
    best = Math.max(best, events.filter((e) => e.type === 'light').length);
  };
  if (stills.includes(0)) {
    const m = holdStill(level, play);
    run(m.events);
    play = m.play;
  }
  while (i < p.length) {
    const { move } = step(level, play, p[i]);
    run(move.events);
    play = move.play;
    i = play.path.length;
    if (stills.includes(i - 1)) {
      const m = holdStill(level, play);
      run(m.events);
      play = m.play;
    }
  }
  return best;
}

/** สัดส่วนก้าวของคำตอบที่มีทางเดินให้เลือกทางเดียว: สูง = เดินตามราง ไม่ได้คิด */
export function forcedShare(level, play = level.solution) {
  let cur = { ...newPlay(level), spares: play.spares };
  let steps = 0;
  let forced = 0;
  while (cur.path.length < play.path.length) {
    steps += 1;
    if (legalSteps(level, cur).length === 1) forced += 1;
    cur = step(level, cur, play.path[cur.path.length]).move.play;
  }
  return steps ? forced / steps : 0;
}

/** โคมที่ติดจากการหยุดนิ่งครั้งเดียวมากที่สุดในคำตอบ */
export function biggestWave(level) {
  let best = 0;
  for (const i of level.solution.stills) {
    const play = { path: level.solution.path.slice(0, i + 1), stills: level.solution.stills.filter((s) => s < i), spares: level.solution.spares };
    best = Math.max(best, holdStill(level, play).events.filter((e) => e.type === 'light').length);
  }
  return best;
}

const biggestWaveOf = (level, solution) => biggestWave({ ...level, solution });

const swapBud = (level, ch) => ({ ...level, rows: level.rows.map((row) => row.replace(/U/g, ch)) });

/** ถ้าบัวตูมเป็นลานบัวธรรมดา ทางชนะจะมากขึ้นกี่เท่า: 1 = ลำดับไม่มีความหมาย */
export function budGain(level, enough = 1.5) {
  const now = solve(level, { mode: 'count', cap: 200, maxNodes: 300000 }).count;
  const cap = Math.ceil(now * Math.max(enough, 6));
  return solve(swapBud(level, 'O'), { mode: 'count', cap, maxNodes: 600000 }).count / Math.max(1, now);
}

/** การหยุดครั้งเดียวที่วงแสงปลุกบัวใต้อีกคน แล้วบัวดอกนั้นแผ่ต่อ */
export function wavesChain(level, solution = level.solution) {
  return solution.stills.some((i) => {
    const play = { path: solution.path.slice(0, i + 1), stills: solution.stills.filter((s) => s < i), spares: solution.spares };
    const types = holdStill(level, play).events.map((e) => e.type);
    const bloom = types.indexOf('bloom');
    return bloom > types.indexOf('wave') && types.indexOf('wave') >= 0 && types.indexOf('wave', bloom) > 0;
  });
}

/** ท่า "ซุ้มกั้นบัดดี้ไว้ให้เขารอ" ใช้ได้ตั้งแต่วันนี้ */
export const ARCH_WAIT_DAY = 26;

/** จำนวนครั้งที่บัดดี้หยุดเพราะช่องถัดไปคือซุ้ม (ท่านี้ต้องสอนก่อน ใช้ในวันที่ 26) */
export function archWaits(source, play = source.solution) {
  const level = { ...source, petals: 99 };
  const b = boardOf(level);
  let n = 0;
  for (let i = 1; i < play.path.length; i += 1) {
    const before = stateOf(level, { path: play.path.slice(0, i), stills: [], spares: play.spares }).buddyPath.at(-1);
    const dx = (play.path[i] % b.w) - (play.path[i - 1] % b.w);
    const dy = Math.floor(play.path[i] / b.w) - Math.floor(play.path[i - 1] / b.w);
    const x = (before % b.w) - dx;
    const y = Math.floor(before / b.w) + dy;
    if (x >= 0 && x < b.w && y >= 0 && y * b.w + x === b.gate) n += 1;
  }
  return n;
}

function judgeLevel(level, recipe, r) {
  const has = recipe.has ?? {};
  const [minSteps, maxSteps] = recipe.steps;
  const board = boardOf(level);
  if (level.kind === 'cover') {
    const steps = board.walkable.length - 1 - (has.boats ?? 0) - (has.buddy ? 1 : 0);
    if (steps < minSteps) return null;
    const plays = [];
    const full = solve(level, { petals: steps, mode: 'count', cap: 60, maxNodes: 60000, onFound: (p) => plays.push(p) });
    if (!full.found || full.aborted || full.count < (recipe.minCount ?? 1)) return null;
    if (recipe.noArch) {
      // คำตอบต้องไม่พึ่งการที่ซุ้มกั้นบัดดี้ไว้
      const clean = plays.find((p) => archWaits(level, p) === 0);
      if (!clean) return null;
      full.found = { ...clean, stills: [] };
    }
    level.petals = has.buddy ? full.found.path.length - 1 + 2 : steps;
    level.solution = full.found;
    if (full.count > (recipe.maxCount ?? 60)) return null;
    const rate = naive(level, 80, 7);
    if (rate.main < (recipe.minNaive ?? 0) || rate.all > (recipe.maxNaive ?? 1) || rate.all < (recipe.minAll ?? 0)) return null;
    if (forcedShare(level) > (recipe.maxForced ?? 1)) return null;
    const chain = biggestChain(level);
    if (board.lamps.length && goalsOf(level, stateOf(level, level.solution)).lamps.done < board.lamps.length) return null;
    return { score: 10 - Math.abs(rate.main - (recipe.target ?? 0.1)) * 8 + chain * 0.2 + r() * 0.5, rate, chain, count: full.count, min: steps };
  }

  const min = solve(level, { petals: maxSteps, mode: 'min', maxNodes: recipe.nodes ?? 60000 });
  if (!min.found || min.aborted || min.minPetals < minSteps) return null;
  const budget = min.minPetals + (recipe.slack ?? 0);
  level.petals = budget;
  if (biggestWaveOf(level, min.found) < (recipe.minWave ?? 0)) return null;
  if (recipe.maxForced !== undefined && forcedShare(level, min.found) > recipe.maxForced) return null;
  // พานกลีบคืนกลีบเข้ามือระหว่างทาง งบจึงหมายถึงกลีบตั้งต้น
  level.solution = min.found;
  const decoy = recipe.decoy ? decoyOf(level) : null;
  if (recipe.decoy && (!decoy || decoy.need > recipe.decoy)) return null;

  if (recipe.idea && !IDEAS[recipe.idea].first(level, min.found)) return null;

  const impossible = (variant, need = 3) => {
    const res = solve({ ...variant, petals: budget }, { petals: budget, mode: 'count', cap: 1, need, maxNodes: 60000 });
    return !res.aborted && res.count === 0;
  };
  if (has.lotus && !impossible(without(level, 'O', '.'))) return null;
  if (recipe.bud) {
    const buds = board.buds.map((c) => ({ ...level, rows: level.rows.map((row, y) => [...row].map((ch, x) => (y * board.w + x === c ? '.' : ch)).join('')) }));
    if (!buds.every((v) => impossible(v))) return null;
    if (recipe.waves && !wavesChain(level)) return null;
    if (recipe.bud !== 'lamp' && budGain(level) < (recipe.gain ?? 1.8)) return null;
  }
  if (has.spares && !impossible({ ...level, spares: has.spares - 1 })) return null;
  if (has.baskets && !impossible(without(level, 'B', '.'))) return null;
  if (has.buddy && !impossible({ ...level, rows: level.rows.map((row) => row.replace('T', '#')) })) return null;
  if (has.friends && (has.lotus || recipe.bud) && recipe.friendsMatter) {
    // ไม่มีเพื่อนแล้ววงแสงต้องไปไม่ถึง
    if (!impossible(without(level, 'F', '.'))) return null;
  }

  const paths = [];
  const plays = [];
  const many = solve(level, { onFound: (p) => { paths.push(p.path); plays.push(p); }, petals: budget, mode: 'count', cap: recipe.maxCount === Infinity ? 400 : (recipe.maxCount ?? 40) + 1, maxNodes: recipe.nodes ?? 60000 });
  if ((many.aborted && recipe.maxCount !== Infinity) || many.count > (recipe.maxCount ?? 40)) return null;
  if (many.count < (recipe.minCount ?? 1)) return null;
  if (recipe.idea && !IDEAS[recipe.idea].all(level, plays)) return null;
  if (decoy) {
    // ทางล่อต้องแยกจากคำตอบตั้งแต่ต้น แก้แค่ปลายทางไม่ได้
    const own = carefulPlay(level, rng(1), 2).path;
    decoy.shared = Math.max(...paths.map((p) => p.findIndex((c, i) => c !== own[i]))) / own.length;
    if (decoy.shared > (recipe.shared ?? 0.55)) return null;
  }
  if (recipe.arch) {
    // ทุกคำตอบต้องใช้ท่า "ซุ้มกั้นบัดดี้ไว้ให้เขารอ"
    let skipped = false;
    solve(level, { petals: budget, mode: 'count', cap: 60, maxNodes: 60000, onFound: (p) => { skipped ||= archWaits(level, p) === 0; } });
    if (skipped) return null;
  }
  if (has.buddy && (recipe.day || recipe.from) < ARCH_WAIT_DAY && archWaits(level) > 0) return null;
  // คนไม่วางแผนต้องไม่ผ่านง่าย (ลานที่ 3) และทางที่เดินไปเองครั้งแรกต้องไม่ใช่ทางสั้นที่สุดเสมอ (ก้าวเบา)
  if (recipe.maxGreedy !== undefined && greedyRate(level, 20) > recipe.maxGreedy) return null;
  let people = { win: 0, leaf: 0 };
  if (recipe.maxLeaf !== undefined) {
    if (has.baskets) {
      const top = bestWin(level);
      if (top.best) level.solution = top.best;
    }
    people = leafRate(level, resultOf(level, stateOf(level, level.solution)).petalsLeft, 80);
    if (people.leaf > recipe.maxLeaf || people.win < (recipe.minWin ?? 0)) return null;
  }
  const rate = naive(level, recipe.trials ?? 60, 7);
  if (rate.all > (recipe.maxNaive ?? 0.35) || rate.all < (recipe.minNaive ?? 0)) return null;
  const chain = biggestChain(level);
  if (chain < (recipe.minChain ?? 2)) return null;
  if (uselessCells(level).length) return null;
  // ช่องที่ไม่มีใครได้ใช้ทำให้ลานดูโล่ง
  const used = new Set(level.solution.path);
  for (const c of level.solution.path) for (const n of neighbours(board, c)) used.add(n);
  const spread = used.size / board.cells.length;
  const wave = biggestWave(level);
  return { score: chain * 1.2 + Math.min(wave, 5) * (recipe.waveWeight ?? 0.8) - forcedShare(level) * 3 + spread * 4 - Math.abs(rate.all - (recipe.target ?? 0.1)) * 10 + (rate.main - rate.all) * 2 - Math.log2(many.count) * (recipe.open ? -0.4 : 0.25) - people.leaf * 3 + (decoy ? Math.log2(decoy.need) * 1.5 + people.win * 6 : 0) + r() * 0.5, rate, chain, count: many.count, min: min.minPetals, people, decoy };
}

/** ทางแรกที่คนรอบคอบนึกออก (หลายแบบ) */
const firstIdeas = (level) => [1, 2, 3].map((width) => carefulPlay(level, rng(width), width));
const lampsBy = (level, play) => {
  // โคมบังคับที่ติดจากการหยุดนิ่ง และจากการเดินผ่าน
  const out = { still: 0, step: 0 };
  let lit = 0;
  for (const m of momentsOf(level, play) ?? []) {
    out[m.by === 'still' ? 'still' : 'step'] += m.lit - lit;
    lit = m.lit;
  }
  return out;
};

/**
 * ความคิดหลักของลาน (recipe.idea) ลานละหนึ่งข้อ อ่านออกจากผังก่อนเดิน
 * first = ด่านแรกบนคำตอบสั้นที่สุด (ถูก), all = ต้องจริงกับทุกคำตอบ
 */
const IDEAS = {
  /** บัวดอกเดียวอยู่ใกล้ แต่ต้องอ้อมไปรับเพื่อนให้ครบก่อนจึงค่อยเข้าไปนิ่ง */
  gather: {
    first: (level) => firstIdeas(level).every((p) => {
      const b = boardOf(level);
      const i = p.path.findIndex((c) => b.cells[c] === 'O');
      return i > 0 && p.path.slice(0, i).filter((c) => b.cells[c] === 'F').length < b.friends.length;
    }),
    all: (level, plays) => plays.every((p) => {
      const b = boardOf(level);
      const i = p.path.findIndex((c, k) => b.cells[c] === 'O' && p.stills.includes(k));
      return i > 0 && p.path.slice(0, i).filter((c) => b.cells[c] === 'F').length === b.friends.length;
    }),
  },
  /** โคมทุกแถวเดินไปแตะเองได้ แต่นิ่งที่เดียววงแสงถึงหมด เดินแตะทีละแถวกลีบไม่พอ */
  afar: {
    first: (level, best) => {
      const by = lampsBy(level, best);
      return by.still >= 3 && by.still > by.step && firstIdeas(level).every((p) => judge(level, p).result.light < 3 && lampsBy(level, p).step > by.step);
    },
    all: () => true,
  },
  /** เรือสองลำ ลำที่ใกล้พาไปถึงซุ้มได้ แต่ต้องเริ่มจากอีกลำ */
  ferry: {
    first: (level, best) => {
      const b = boardOf(level);
      const boat = (p) => b.cells[p.path.find((c) => b.pier.has(c))];
      return firstIdeas(level).every((p) => boat(p) && boat(p) !== boat(best));
    },
    all: (level, plays) => {
      const b = boardOf(level);
      return new Set(plays.map((p) => b.cells[p.path.find((c) => b.pier.has(c))])).size === 1;
    },
  },
};

/**
 * ลานที่มีทางล่อ: คนรอบคอบที่ถือไว้ในใจไม่เกิน 3 ทางถึงซุ้มเสมอ โคมติดเกินครึ่ง ได้หยุดนิ่งส่งแสงอย่างน้อยครั้งหนึ่ง แต่ยังไม่ได้ 3 แสง
 * แวะเพื่อนและโต๊ะครบแล้วด้วย คืนจำนวนทางที่ต้องเทียบกันจึงจะเห็นคำตอบ หรือ null ถ้าไม่มีทางล่อ (ทางแรกได้ครบเลย หรือไปไม่ถึงซุ้ม)
 */
export function decoyOf(level) {
  const b = boardOf(level);
  for (const width of [1, 2, 3]) {
    for (let seed = 1; seed <= 3; seed += 1) {
      const play = carefulPlay(level, rng(seed), width);
      const { result } = judge(level, play);
      const glow = stateOf(level, play).lit;
      const lit = b.lamps.filter((c) => glow.has(c)).length;
      const end = stateOf(level, play);
      if (!result.gate || result.light === 3 || lit * 2 <= b.lamps.length || play.stills.length === 0) return null;
      if (end.friends < b.friends.length || end.tablesDone < b.tables) return null; // ของที่เห็นชัดต้องแวะครบแล้ว ที่ขาดคือแสง
    }
  }
  for (const need of [4, 6, 8, 12, 16]) if (judge(level, carefulPlay(level, rng(1), need)).result.light === 3) return { need };
  return { need: 99 };
}

/** มีทางเดินถึงช่องนั้นภายในกลีบที่มี (นับเรือ ไม่นับลำดับโต๊ะ) */
function reachable(level, b, target) {
  const d = new Map([[b.start, 0]]);
  const q = [b.start];
  for (let i = 0; i < q.length; i += 1) {
    const c = q[i];
    if (c === target) return d.get(c) <= level.petals;
    const x = c % b.w;
    for (const m of [c - b.w, c + b.w, x > 0 ? c - 1 : -1, x < b.w - 1 ? c + 1 : -1]) {
      if (m < 0 || m >= b.cells.length || d.has(m) || '#~LDTG'.includes(b.cells[m])) continue;
      d.set(m, d.get(c) + 1);
      q.push(m);
      const p = b.pier.get(m);
      if (p !== undefined && !d.has(p)) {
        d.set(p, d.get(m));
        q.push(p);
      }
    }
  }
  return false;
}

/** สิ่งของที่วางไว้แต่ไม่มีใครเดินไปถึง หรือบัวที่แสงไปไม่ถึงโคมดวงไหนเลย */
export function uselessCells(level) {
  const b = boardOf(level);
  const far = WAVE_R2[Math.min(b.friends.length, WAVE_R2.length - 1)];
  const roomy = { ...level, petals: 99 };
  return b.cells.flatMap((c, i) => {
    if ('OUFB123P'.includes(c) && !reachable(roomy, b, i) && b.buddyStart < 0) return [i];
    return 'OU'.includes(c) && !level.spares && !b.lamps.some((l) => dist2(b, i, l) <= far) ? [i] : [];
  });
}

/** มีช่องที่เดินไปหยุดนิ่งแล้วเห็นแสงจิ๋วได้ */
export function secretReachable(level, secret) {
  const b = boardOf(level);
  return b.walkable.some((c) => c !== b.gate && dist2(b, c, secret) <= SIGHT_R2 && reachable(level, b, c));
}

function pickSecret(level, r) {
  const b = boardOf(level);
  const onPath = new Set(level.solution.path);
  // ซ่อนในสวนหรือพื้นที่คำตอบไม่ผ่าน ห่างจากเส้นทางหลักอย่างน้อย 2 ช่อง ถ้ามี
  const all = b.cells.flatMap((c, i) => ('#~.'.includes(c) && !onPath.has(i) && i !== b.start ? [i] : []));
  const far = (min) => all.filter((i) => level.solution.path.every((p) => {
    const dx = Math.abs((p % b.w) - (i % b.w));
    const dy = Math.abs(Math.floor(p / b.w) - Math.floor(i / b.w));
    return Math.max(dx, dy) >= min;
  }));
  const list = far(2).length ? far(2) : all;
  const start = b.start;
  const ok = list.filter((i) => {
    const dx = Math.abs((start % b.w) - (i % b.w));
    const dy = Math.abs(Math.floor(start / b.w) - Math.floor(i / b.w));
    return Math.max(dx, dy) >= 2 && secretReachable(level, i);
  });
  return ok.length ? pick(r, ok) : undefined;
}

/**
 * โครงของลาน (โคมและสวน) เหมือนกันแค่ไหน 0-1: วางซ้อนกันทุกตำแหน่งที่เลื่อนได้ไม่เกิน 1 ช่อง นับแบบกลับซ้ายขวาด้วย
 * นับเฉพาะช่องที่มีอะไรอยู่ เพราะพื้นว่างเหมือนกันทุกลาน จุดเริ่ม ซุ้ม และเพื่อนย้ายที่ก็ยังเป็นลานเดิม
 */
export function sameBones(a, b) {
  const bones = (rows) => rows.flatMap((row, y) => [...row].flatMap((c, x) => ('LD#'.includes(c) ? [[x, y, c === 'D' ? 'L' : c]] : [])));
  const one = bones(a);
  let best = 0;
  for (const rows of [b, b.map((row) => [...row].reverse().join(''))]) {
    const two = bones(rows);
    if (one.length < 4 || two.length < 4) return 0; // แทบไม่มีโครง เทียบไม่ได้
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const at = new Set(two.map(([x, y, c]) => `${x + dx},${y + dy},${c}`));
        const same = one.filter((v) => at.has(v.join())).length;
        best = Math.max(best, same / (one.length + two.length - same));
      }
    }
  }
  return best;
}

/** ลานเดียวกันถ้าต่างกันไม่กี่ช่อง นับแบบกลับซ้ายขวาด้วย */
export function likeness(a, b) {
  if (a.length !== b.length || a[0].length !== b[0].length) return 0;
  const flip = b.map((row) => [...row].reverse().join(''));
  const same = (z) => a.reduce((n, row, y) => n + [...row].filter((c, x) => c === z[y][x]).length, 0);
  return Math.max(same(b), same(flip)) / (a.length * a[0].length);
}

/** คืนผังที่ดีที่สุดไม่เกิน keep แบบ ที่หน้าตาต่างกันจริง ให้คนเลือกขั้นสุดท้าย */
function make(recipe, ms, seed, keep) {
  const r = rng(seed);
  const until = Date.now() + ms * (recipe.time ?? 1);
  const best = [];
  let tried = 0;
  let good = 0;
  while (Date.now() < until) {
    const level = (recipe.stamp ? stamped : layout)(recipe, r);
    if (!level) continue;
    tried += 1;
    const verdict = judgeLevel(level, recipe, r);
    if (!verdict) continue;
    good += 1;
    const twin = best.findIndex((x) => likeness(x.level.rows, level.rows) > (recipe.kind === 'cover' ? 0.88 : 0.72));
    if (twin >= 0) {
      if (best[twin].verdict.score < verdict.score) best[twin] = { level, verdict };
    } else best.push({ level, verdict });
    best.sort((a, b) => b.verdict.score - a.verdict.score);
    best.length = Math.min(best.length, keep);
  }
  if (recipe.secret) {
    for (const { level } of best) {
      const s = pickSecret(level, r);
      if (s !== undefined) level.secret = s;
    }
  }
  return { tried, good, best };
}

/** วันที่สามลานใช้ลายโคมเดียวกัน: เริ่มจากลายจำนวนมาก แล้วกรองทีละขั้นจากขั้นที่ยากก่อน เหลือลายที่ผ่านครบทั้งสามลาน */
function motif(day, ms, seed, keep) {
  const r = rng(seed);
  const steps = [2, 3, 1].map((n) => RECIPES.find((x) => x.day === day && x.slot === n));
  let bases = [];
  while (bases.length < 900) {
    const plan = stamped(steps[2].motif, r);
    if (plan) bases.push(plan.rows.map((row) => row.replace(/[^L#]/g, '.')));
  }
  const found = [];
  for (const recipe of steps) {
    const hit = new Map();
    for (const until = Date.now() + ms / 3; Date.now() < until; ) {
      const base = pick(r, bases);
      const level = stamped({ ...recipe, bases: [base] }, r);
      const verdict = level && judgeLevel(level, recipe, r);
      if (verdict && !(hit.get(base)?.verdict.score >= verdict.score)) hit.set(base, { level, verdict });
    }
    console.log(`${recipe.id}  ${hit.size} of ${bases.length} layouts pass`);
    if (!hit.size) return [];
    bases = [...hit.keys()];
    found.push(hit);
  }
  return bases
    .map((base) => found.map((hit) => hit.get(base)).toSorted((a, b) => a.level.slot - b.level.slot))
    .sort((a, b) => b.reduce((n, x) => n + x.verdict.score, 0) - a.reduce((n, x) => n + x.verdict.score, 0))
    .slice(0, keep)
    .map((set) => {
      const own = set.find(({ level }) => steps.find((x) => x.id === level.id).secret);
      if (own) own.level.secret = pickSecret(own.level, r);
      return set;
    });
}

if (process.argv[1] && process.argv[1].endsWith('generate.mjs')) {
  const [, , outDir, ids, msText = '2500', seedText = '20270101', keepText = '1'] = process.argv;
  fs.mkdirSync(outDir, { recursive: true });
  const wanted = ids.split(',');
  for (const word of wanted.filter((w) => w.startsWith('motif:'))) {
    const day = Number(word.slice(6));
    motif(day, Number(msText), Number(seedText), Number(keepText)).forEach((set, i) => {
      for (const { level, verdict: v } of set) {
        fs.writeFileSync(path.join(outDir, `${level.id}${i ? `.${i}` : ''}.json`), JSON.stringify(level));
        console.log(`${level.id} #${i} petals=${level.petals} sols=${v.count} naive=${v.rate.all.toFixed(2)} win=${v.people.win.toFixed(2)} leaf=${v.people.leaf.toFixed(2)}`);
        if (process.env.SHOW) console.log(level.rows.map((row) => `    ${row}`).join('\n'));
      }
    });
  }
  const list = RECIPES.filter((x) => wanted.some((w) => x.id === w || x.id.startsWith(`${w}-`) || (w.length === 1 && x.id.startsWith(w))));
  for (const recipe of list) {
    let h = Number(seedText);
    for (const ch of recipe.id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
    const out = make(recipe, Number(msText), h, Number(keepText));
    console.log(`${recipe.id}  ok=${out.good}/${out.tried}${out.best.length ? '' : '  NONE'}`);
    out.best.forEach(({ level, verdict: v }, i) => {
      fs.writeFileSync(path.join(outDir, `${recipe.id}${i ? `.${i}` : ''}.json`), JSON.stringify(level));
      console.log(`   #${i} ${v.decoy ? `need=${v.decoy.need} shared=${v.decoy.shared.toFixed(2)} ` : ''}min=${v.min} petals=${level.petals} sols=${v.count} naive=${v.rate.all.toFixed(2)}/${v.rate.main.toFixed(2)} chain=${v.chain} win=${(v.people?.win ?? 0).toFixed(2)} leaf=${(v.people?.leaf ?? 0).toFixed(2)} forced=${forcedShare(level).toFixed(2)}`);
      if (process.env.SHOW) console.log(level.rows.map((row) => `    ${row}`).join('\n'));
    });
  }
}
