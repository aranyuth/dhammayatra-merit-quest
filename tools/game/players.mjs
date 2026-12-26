/**
 * ผู้เล่นจำลองสามแบบ ใช้วัดลานเท่านั้น เล่นด้วยกติกาจริงใน rules.ts
 * greedyRate  : ไม่วางแผนเลย ไปหาสิ่งที่ยังไม่ครบที่ใกล้ที่สุดเสมอ หยุดนิ่งบนลานบัวทุกแห่ง (สุ่มเฉพาะตอนระยะเท่ากัน)
 * careful     : คนรอบคอบ มองล่วงหน้าสองเป้า ไม่เดินจนถึงซุ้มไม่ได้ ไม่ทิ้งโคมให้ไปไม่ถึง แต่ไม่ได้ไล่ทุกทาง
 * ordinary    : ผู้เล่นทั่วไป ชอบของใกล้แต่ไม่เสมอไป เดินตรงไปหาเป้า ติดแล้วเริ่มใหม่ จนได้ 3 แสง
 */
import { WAVE_R2, boardOf, dist2, holdStill, judge, legalSteps, neighbours, newPlay, resultOf, stateOf, step } from '../../src/game/engine/rules.ts';
import { rng, solve, trimStills } from './solver.mjs';

const pick = (r, list) => list[Math.floor(r() * list.length)];

/** โคมในมือแบบไม่คิด: ตั้งตรงช่องว่างที่แตะโคมมากที่สุด */
function easySpares(level, r) {
  const b = boardOf(level);
  const on = [];
  const lampLike = (c) => 'LD'.includes(b.cells[c]) || on.includes(c);
  for (let i = 0; i < (level.spares ?? 0); i += 1) {
    const free = b.cells.flatMap((c, x) => (c === '.' && !on.includes(x) && !level.mist?.includes(x) ? [x] : []));
    const score = (c) => neighbours(b, c).filter(lampLike).length;
    const best = Math.max(...free.map(score));
    on.push(pick(r, free.filter((c) => score(c) === best)));
  }
  return on;
}

/** ระยะเดินจากหัวแถว (ไม่ผ่านซุ้ม กลีบที่ปูแล้ว หรือโต๊ะที่ยังไม่ถึงคิว) */
function walkFrom(level, b, state, spares) {
  const head = state.head;
  const d = new Map([[head, 0]]);
  const from = new Map();
  const q = [head];
  for (let i = 0; i < q.length; i += 1) {
    const c = q[i];
    if (c === b.gate) continue;
    for (const m of neighbours(b, c)) {
      const ch = b.cells[m];
      if (d.has(m) || '#~LD'.includes(ch) || spares.includes(m) || state.laid.has(m)) continue;
      if ('123'.includes(ch) && Number(ch) !== state.tablesDone + 1) continue;
      d.set(m, d.get(c) + 1);
      from.set(m, c);
      const pier = b.pier.get(m);
      if (pier !== undefined && !state.laid.has(pier) && !d.has(pier)) {
        d.set(pier, d.get(m));
        from.set(pier, c);
        q.push(pier);
        continue; // ขึ้นท่าแล้วเรือพาไปเลย
      }
      q.push(m);
    }
  }
  return { d, from };
}

/** สิ่งที่ยังทำไม่ครบซึ่งมองเห็น: ข้างโคมที่ยังไม่ติด เพื่อน พาน โต๊ะที่ถึงคิว ลานบัวที่ยังไม่ได้หยุด ช่องที่ยังไม่ปู */
function wishes(level, b, state, spares) {
  const out = [];
  const lamps = [...b.lamps, ...spares].filter((c) => !state.lit.has(c) && !state.fog.has(c));
  b.cells.forEach((ch, c) => {
    if (state.laid.has(c) || c === b.gate || '#~LD'.includes(ch) || spares.includes(c)) return;
    const seen = !state.fog.has(c);
    if (level.kind === 'cover') out.push(c);
    else if (neighbours(b, c).some((n) => lamps.includes(n))) out.push(c);
    else if (seen && 'FB'.includes(ch)) out.push(c);
    else if (seen && Number(ch) === state.tablesDone + 1) out.push(c);
    else if (seen && (ch === 'O' || ch === 'U') && lamps.length > 0) out.push(c);
  });
  return out;
}

/** เล่นหนึ่งรอบ far = ชอบของใกล้แค่ไหน (0 = ใกล้ที่สุดเสมอ) */
function attempt(level, r, far, spares, lampsFirst = false) {
  const b = boardOf(level);
  let play = { ...newPlay(level), spares };
  for (;;) {
    const state = stateOf(level, play);
    if (state.atGate) break;
    const options = legalSteps(level, play);
    if (options.length === 0) break;
    const { d, from } = walkFrom(level, b, state, spares);
    let goals = wishes(level, b, state, spares).filter((c) => d.has(c));
    if (lampsFirst) {
      const light = goals.filter((c) => !'FB123'.includes(b.cells[c]));
      if (light.length > 0) goals = light;
    }
    if (goals.length === 0) goals = d.has(b.gate) ? [b.gate] : [...d.keys()].filter((c) => c !== state.head);
    if (goals.length === 0) break;
    let goal;
    if (far === 0) {
      const near = Math.min(...goals.map((c) => d.get(c)));
      goal = pick(r, goals.filter((c) => d.get(c) === near));
    } else {
      const near = Math.min(...goals.map((c) => d.get(c)));
      const weight = goals.map((c) => Math.exp((near - d.get(c)) / far));
      let roll = r() * weight.reduce((s, w) => s + w, 0);
      goal = goals.find((_, i) => (roll -= weight[i]) <= 0) ?? goals[0];
    }
    // เดินตามทางสั้นที่สุดทางหนึ่งจนถึงเป้า
    const way = [];
    for (let c = goal; c !== state.head; c = from.get(c)) way.unshift(c);
    let ok = true;
    for (const c of way) {
      const cell = legalSteps(level, play).includes(c) ? c : b.pier.get(c);
      if (cell === undefined || !legalSteps(level, play).includes(cell)) {
        ok = false;
        break;
      }
      play = step(level, play, cell).move.play;
      const head = play.path.at(-1);
      if (head !== b.gate) play = holdStill(level, play).play;
      if (head !== c) break;
    }
    if (!ok) break;
  }
  return { play, result: resultOf(level, stateOf(level, play)) };
}

/** สัดส่วนรอบที่คนไม่วางแผนได้ 3 แสง: เก็บทุกอย่างที่ใกล้ หรือสนใจโคมก่อนอย่างอื่น แบบไหนได้มากกว่าใช้แบบนั้น */
export function greedyRate(level, trials = 40, seed = 5) {
  const r = rng(seed);
  const wins = [false, true].map((lampsFirst) => {
    let win = 0;
    for (let t = 0; t < trials; t += 1) if (attempt(level, r, 0, easySpares(level, r), lampsFirst).result.light === 3) win += 1;
    return win;
  });
  return Math.max(...wins) / trials;
}

/**
 * ผู้เล่นทั่วไป: first = โอกาสที่รอบแรกได้ 3 แสง, tries = ต้องลองเฉลี่ยกี่รอบ,
 * leaf = ในรอบที่ได้ 3 แสง ได้ "ก้าวเบา" กี่ส่วน (null = แทบไม่เคยได้ 3 แสงเอง)
 */
export function ordinary(level, target, trials = 400, seed = 9) {
  const r = rng(seed);
  let win = 0;
  let leaf = 0;
  for (let t = 0; t < trials; t += 1) {
    const { play, result } = attempt(level, r, 1.5, level.solution.spares);
    if (result.light !== 3) continue;
    win += 1;
    if (judge(level, play).result.petalsLeft >= target) leaf += 1;
  }
  return { win: win / trials, leaf: win >= 3 ? leaf / win : null };
}

/** ทางที่ได้ 3 แสงทั้งหมดในงบ (ไม่เกิน cap): ทางที่เหลือกลีบมากสุด และสัดส่วนของทางที่เหลือเท่านั้น */
export function bestWin(level, cap = 400, maxNodes = 200000) {
  let best = null;
  let most = -1;
  let same = 0;
  const { count, aborted } = solve(level, {
    mode: 'count', cap, maxNodes,
    onFound: (play) => {
      const left = judge(level, play).result.petalsLeft;
      if (left === most) same += 1;
      if (left > most) [best, most, same] = [play, left, 1];
    },
  });
  return { best: best && trimStills(level, best, 3), left: most, count, aborted, share: count ? same / count : 0 };
}

/** โอกาสที่คนได้ 3 แสงแล้วได้ "ก้าวเบา" ด้วย: ลานที่คนทั่วไปแทบไม่ผ่านเอง ใช้สัดส่วนของทางชนะทั้งหมดแทน */
export function leafRate(level, target, trials = 200) {
  const { win, leaf } = ordinary(level, target, trials);
  return { win, leaf: leaf ?? bestWin(level).share };
}

/** ยืนบนบัวเมื่อไรก็หยุดนิ่งทุกครั้ง (คนรอบคอบไม่เดินผ่านบัวเฉย ๆ) */
const isLotus = (b, c) => b.cells[c] === 'O' || b.cells[c] === 'U';

/** เดินไปถึงเป้าตามทางสั้นที่สุด คืน null ถ้าระหว่างทางมีอะไรมาขวาง (เช่นกลีบของบัดดี้) */
function walkTo(level, b, play, state, from, goal) {
  const path = [...play.path];
  const stills = [...play.stills];
  const way = [];
  for (let c = goal; c !== state.head; c = from.get(c)) way.unshift(c);
  let steps = 0;
  for (const c of way) {
    if (!neighbours(b, path.at(-1)).includes(c)) path.push(b.pier.get(c)); // ขึ้นเรือที่ท่าคู่ก่อน
    path.push(c);
    steps += 1;
  }
  const first = play.path.length;
  if (b.buddyStart >= 0) for (let i = first; i < path.length; i += 1) if (path[i] !== b.gate) stills.push(i);
  if (b.buddyStart < 0) for (let i = first; i < path.length; i += 1) if (isLotus(b, path[i])) stills.push(i);
  const next = { ...play, path, stills };
  const res = judge(level, next);
  return res.ok ? { play: next, state: stateOf(level, next), steps } : null;
}

/** ตำแหน่งนี้ดีแค่ไหนในสายตาคนรอบคอบ */
function look(level, b, state, spares) {
  const { d, from } = walkFrom(level, b, state, spares);
  const home = state.atGate ? 0 : (d.get(b.gate) ?? 99);
  const lamps = b.lamps.filter((c) => !state.lit.has(c));
  let far = 0;
  if (!state.atGate) {
    const lotus = [...d.keys()].filter((c) => isLotus(b, c));
    const r2 = WAVE_R2[Math.min(b.friends.length, WAVE_R2.length - 1)];
    for (const l of lamps) {
      const row = [l];
      for (let i = 0; i < row.length; i += 1) for (const n of neighbours(b, row[i])) if (lamps.includes(n) && !row.includes(n)) row.push(n);
      if (!row.some((c) => neighbours(b, c).some((n) => d.has(n)) || lotus.some((o) => dist2(b, o, c) <= r2))) far += 1;
    }
  } else far = lamps.length;
  const good = 3 * state.lit.size + state.half.size + 3 * state.friends + 3 * state.tablesDone;
  return { d, from, score: good - 2 * far - (home > state.petalsLeft ? 100 : 0) };
}

/** ลานปูกลีบ: มองล่วงหน้าทีละก้าว หลีกมุมที่ปูแล้วจะเข้าไปไม่ได้อีก */
function carefulCover(level, r) {
  const b = boardOf(level);
  let play = { ...newPlay(level), spares: [] };
  const grow = (p, c) => {
    const pier = b.pier.get(c);
    const path = [...p.path, c, ...(pier !== undefined ? [pier] : [])];
    return { ...p, path };
  };
  const worth = (state) => {
    if (state.atGate) return -50 * state.uncovered;
    const { d } = walkFrom(level, b, state, []);
    let cut = 0;
    let ends = 0;
    for (const c of b.walkable) {
      if (state.laid.has(c) || c === b.gate) continue;
      if (!d.has(c) && b.buddyStart < 0) cut += 1;
      const open = neighbours(b, c).filter((n) => n === state.head || (d.has(n) && !state.laid.has(n))).length;
      if (open < 2) ends += 1;
    }
    return -3 * cut - 2 * Math.max(0, ends - 1) - (d.has(b.gate) ? 0 : 50);
  };
  const best = (p, state, depth) => {
    if (depth === 0 || state.atGate) return worth(state);
    let top = -Infinity;
    for (const c of legalSteps(level, p)) {
      const q = grow(p, c);
      top = Math.max(top, best(q, stateOf(level, q), depth - 1));
    }
    return top === -Infinity ? -100 : top;
  };
  for (;;) {
    const state = stateOf(level, play);
    if (state.atGate) break;
    const options = legalSteps(level, play).map((c) => {
      const q = grow(play, c);
      return { q, v: best(q, stateOf(level, q), 2) + r() };
    });
    if (options.length === 0) break;
    play = options.reduce((a, o) => (o.v > a.v ? o : a)).q;
  }
  return play;
}

/** หนึ่งรอบของคนรอบคอบ: ถือไว้ในใจทีละ width ทาง ต่อทีละเป้า (ทางสั้นที่สุดเท่านั้น) แล้วเดินทางแรกที่ครบ */
export function carefulPlay(level, r, width = 3) {
  if (level.kind === 'cover') return carefulCover(level, r);
  const b = boardOf(level);
  const { spares } = level.solution; // ถือว่าตั้งโคมในมือถูกที่แล้ว วัดเฉพาะทางเดิน
  const need = b.lamps.length;
  const full = (s) => b.lamps.every((c) => s.lit.has(c)) && s.friends === b.friends.length && s.tablesDone === b.tables;
  const start = { ...newPlay(level), spares };
  let mind = [{ play: start, state: stateOf(level, start), steps: 0 }];
  let home = null; // ทางที่ถึงซุ้มแล้วได้แสงมากสุดเท่าที่นึกออก
  for (let round = 0; round < need + b.friends.length + b.tables + 6 && mind.length > 0; round += 1) {
    const next = [];
    const known = new Set();
    for (const at of mind) {
      const seen = look(level, b, at.state, spares);
      if (seen.d.has(b.gate)) {
        const end = walkTo(level, b, at.play, at.state, seen.from, b.gate);
        if (end) {
          const light = resultOf(level, end.state).light;
          const v = 1000 * light + 3 * end.state.lit.size - 0.5 * (at.steps + end.steps) + r();
          if (!home || v > home.v) home = { v, light, play: end.play };
        }
      }
      if (full(at.state)) continue;
      const goals = wishes(level, b, at.state, spares)
        .filter((c) => seen.d.has(c))
        .sort((x, y) => seen.d.get(x) - seen.d.get(y))
        .slice(0, 12);
      for (const c of goals) {
        const one = walkTo(level, b, at.play, at.state, seen.from, c);
        if (!one || one.state.atGate) continue;
        const key = `${one.state.head}|${[...one.state.lit].sort()}|${one.state.friends}|${one.state.tablesDone}`;
        if (known.has(key)) continue;
        known.add(key);
        const steps = at.steps + one.steps;
        const v = look(level, b, one.state, spares).score - 0.5 * steps + 0.8 * r();
        if (v > -50) next.push({ ...one, steps, v });
      }
    }
    if (home?.light === 3) break;
    mind = next.sort((x, y) => y.v - x.v).slice(0, width);
  }
  return home?.play ?? start;
}

/**
 * คนรอบคอบเล่นรอบแรก: win = ได้ 3 แสง, leaf = ได้ 3 แสงด้วยกลีบน้อยที่สุด, gate = ถึงซุ้ม
 * lights = จำนวนแสงเฉลี่ย (ทางที่เห็นแรกพาไปถึงไหน)
 */
export function careful(level, target, width = 3, trials = 40, seed = 31) {
  const r = rng(seed);
  const out = { win: 0, leaf: 0, gate: 0, lights: 0 };
  for (let t = 0; t < trials; t += 1) {
    const { result } = judge(level, carefulPlay(level, r, width));
    if (result.gate) out.gate += 1;
    out.lights += result.light;
    if (result.light !== 3) continue;
    out.win += 1;
    if (result.petalsLeft >= target) out.leaf += 1;
  }
  for (const k of Object.keys(out)) out[k] /= trials;
  return out;
}

/**
 * โจทย์แถมมาเองบ่อยแค่ไหน: greedy = ต่อรอบของคนไม่วางแผน, ordinary = ต่อรอบที่คนทั่วไปได้ 3 แสง (0 ถ้าแทบไม่ได้ 3 แสงเอง)
 */
export function sideRates(level, trials = 300, seed = 21) {
  const r = rng(seed);
  const met = (play) => judge(level, play).result?.side === true;
  let greedy = 0;
  let win = 0;
  let ordinary = 0;
  for (let t = 0; t < trials; t += 1) {
    if (met(attempt(level, r, 0, easySpares(level, r), t % 2 === 0).play)) greedy += 1;
    const { play, result } = attempt(level, r, 1.5, level.solution.spares);
    if (result.light !== 3) continue;
    win += 1;
    if (met(play)) ordinary += 1;
  }
  return { greedy: greedy / trials, ordinary: win >= 3 ? ordinary / win : 0 };
}
