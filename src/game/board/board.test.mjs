/** node --test src/game/board/board.test.mjs : นิ้วเร็วแค่ไหนก็ไม่ขาดช่อง และกลุ่มที่ซุ้มไม่บังโคม */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVELS } from '../content/levels.ts';
import { deadEnd, hintFor, nearHint, onward } from '../engine/hint.ts';
import { boardOf, holdStill, judge, legalSteps, neighbours, newPlay, step, toggleSpare, undoOne, undoTo } from '../engine/rules.ts';
import { Finger } from './finger.ts';
import { centreOf, gatherAt } from './geometry.ts';
import { glide } from './route.ts';

const find = (id) => LEVELS.find((l) => l.id === id);

test('ปัดเร็วตัดมุม: เดินครบทุกช่อง ติดกันทุกก้าว และถึงช่องใต้นิ้ว', () => {
  let tried = 0;
  for (const level of LEVELS) {
    const b = boardOf(level);
    const play = newPlay(level);
    for (let target = 0; target < b.cells.length; target += 1) {
      const line = glide(level, play, target, centreOf(b.w, b.start), centreOf(b.w, target));
      if (!line.length) continue;
      tried += 1;
      assert.equal(line.at(-1), target);
      let cur = play;
      for (const c of line) {
        const { move } = step(level, cur, c);
        assert.ok(move, `${level.id} ${target}`);
        cur = move.play;
      }
      const apart = Math.abs((target % b.w) - (b.start % b.w)) + Math.abs(Math.floor(target / b.w) - Math.floor(b.start / b.w));
      assert.equal(line.length, apart, 'ไม่อ้อม');
    }
  }
  assert.ok(tried > 1000);
});

test('มีโคมขวางตรง ๆ ไม่เลือกทางอ้อมแทนผู้เล่น', () => {
  const level = find('d01-2');
  const at = { path: [29, 28, 27], stills: [], spares: [] };
  assert.deepEqual(glide(level, at, 17, centreOf(5, 27), centreOf(5, 17)), []);
});

test('ลากกลับเข้าหาทางเดิม หยุดเพราะช่องถัดไปปูกลีบแล้ว ไม่ใช่นิ้วหลุด', () => {
  // ลานตรึงไว้ในเทสต์ (d01-3 รุ่นที่ผู้ตัดสินเล่น) ลานจริงแก้ได้โดยไม่กระทบกฎข้อนี้
  const rows = ['L#G.L', '#O..L', '...O.', '...##', '..#LL', '.S.##'];
  const level = { id: 'laid', day: 1, slot: 3, kind: 'lamps', petals: 14, rows, solution: { path: [26], stills: [], spares: [] } };
  const r = step(level, { path: [26, 21, 16, 11, 6, 7, 8, 13, 12], stills: [4, 7], spares: [] }, 7);
  assert.equal(r.blocked, 'petal-laid');
});

test('รอบซุ้มของทุกลาน เพื่อนอยู่ในลาน ห่างกันพอ และไม่บังแก้วโคม', () => {
  for (const level of LEVELS) {
    const b = boardOf(level);
    const n = Math.min(4, b.friends.length);
    if (!n) continue;
    const spots = gatherAt(b.w, b.h, b.cells, b.gate, n);
    assert.equal(spots.length, n);
    const g = centreOf(b.w, b.gate);
    spots.forEach((p, i) => {
      assert.ok(p.x > 0.3 && p.x < b.w - 0.3 && p.y > 0.4 && p.y < b.h - 0.3, level.id);
      for (const o of [g, ...spots.slice(0, i)]) assert.ok(Math.hypot(p.x - o.x, p.y - o.y) > 0.45, `${level.id} ชิดเกินไป`);
      for (const l of b.lamps) {
        const c = centreOf(b.w, l);
        const x = Math.min(p.x + 0.25, c.x + 0.28) - Math.max(p.x - 0.25, c.x - 0.28);
        const y = Math.min(p.y + 0.36, c.y) - Math.max(p.y - 0.48, c.y - 0.5);
        assert.ok(x <= 0 || y <= 0 || x * y < 0.05, `${level.id} บังโคม ${l} (${(x * y).toFixed(2)})`);
      }
    });
  }
});

// ---------------------------------------------------------------- นิ้ว
/** ลากจริงผ่าน Finger ด้วยกติกาจริง คืนเส้นทางและสิ่งที่ตอบ */
function drag(level, pts, play = newPlay(level)) {
  const b = boardOf(level);
  const out = { play, blocked: 0, undos: 0, said: [] };
  const host = {
    level,
    bonus: () => 0,
    play: () => out.play,
    walk: (c) => {
      const { move } = step(level, out.play, c);
      if (move) out.play = move.play;
      else {
        out.blocked += 1;
        out.said.push(c);
      }
      return !!move;
    },
    back: (p) => {
      out.undos += 1;
      out.play = p;
    },
    refuse: (c) => {
      out.blocked += 1;
      out.said.push(c);
    },
    bump: (c) => out.said.push(c),
  };
  const cell = Math.max(0, Math.min(b.w - 1, Math.floor(pts[0].x))) + Math.max(0, Math.min(b.h - 1, Math.floor(pts[0].y))) * b.w;
  const f = new Finger(host, pts[0], cell, false);
  for (const p of pts.slice(1)) f.move(p);
  return out;
}

/** ลานโล่ง 7x7 เริ่มที่ช่อง s */
function field(s, put = {}) {
  const cells = Array(49).fill('.');
  cells[0] = 'G';
  cells[s] = 'S';
  for (const [c, ch] of Object.entries(put)) cells[c] = ch;
  return { id: `t${s}`, day: 0, slot: 1, kind: 'lamps', petals: 60, rows: Array.from({ length: 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7).join('')), solution: { path: [s], stills: [], spares: [] } };
}
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));

test('ลากตรงคร่อมรอยต่อ 0-60% ทุกทิศ ช้าเร็ว และมือสั่น 10 px: เดินครบ 4 ก้าว ไม่มีก้าวเกิน', () => {
  for (const [dx, dy, s] of [[1, 0, 22], [-1, 0, 26], [0, 1, 17], [0, -1, 38]]) {
    const c = centreOf(7, s);
    const want = [0, 1, 2, 3, 4].map((k) => s + k * (dx + dy * 7));
    for (const tile of [48, 62, 75]) for (const off of [-0.6, -0.42, -0.2, 0, 0.3, 0.5, 0.6]) for (const px of [3, 14, 45]) for (const shake of [0, 6, 10]) for (const ph of [0, 1.6, 3.1, 4.7]) {
      const n = Math.ceil((4 * tile) / px);
      const pts = Array.from({ length: n + 1 }, (_, i) => {
        const d = (4 * i) / n;
        const o = off + (shake / tile) * Math.sin(ph + d * 3);
        return dx ? { x: c.x + dx * d, y: c.y + o } : { x: c.x + o, y: c.y + dy * d };
      });
      assert.deepEqual(drag(field(s), pts).play.path, want, `${dx},${dy} ช่อง ${tile} เยื้อง ${off} ก้าว ${px}px สั่น ${shake}`);
    }
  }
});

test('ลากต่ำกว่าหมีเกือบครึ่งช่องตลอดทาง ทุกลานได้ทางเดิมทุกโค้ง', () => {
  let n = 0;
  for (const level of LEVELS) {
    const { w, pier } = boardOf(level);
    const { path } = level.solution;
    if (level.spares || pier.size > 0) continue;
    n += 1;
    for (const [ox, oy] of [[0, 0], [0, 0.45], [0, 0.6], [0.3, 0.3]]) {
      const pts = path.slice(1).flatMap((c, i) => line(centreOf(w, path[i]), centreOf(w, c), 9)).map((p) => ({ x: p.x + ox, y: p.y + oy }));
      assert.deepEqual(drag(level, pts).play.path, path, `${level.id} เยื้อง ${ox},${oy}`);
    }
  }
  assert.ok(n > 100);
});

test('ทแยง: ผ่านมุมที่นิ้วเอนไป ถ้าปิดใช้อีกมุม ปิดทั้งคู่ตอบ ไม่เงียบ', () => {
  const s = 24;
  const c = centreOf(7, s);
  const to = (x, y) => line(c, { x: c.x + x, y: c.y + y }, 14);
  const lean = (x, y) => [...line(c, { x: c.x + x * 0.5, y: c.y + y * 0.5 }, 7), ...line({ x: c.x + x * 0.5, y: c.y + y * 0.5 }, { x: c.x + 1, y: c.y + 1 }, 9)];
  assert.deepEqual(drag(field(s), lean(1.15, 0.85)).play.path, [24, 25, 32], 'เอนขวา');
  assert.deepEqual(drag(field(s), lean(0.85, 1.15)).play.path, [24, 31, 32], 'เอนลง');
  const shutRight = drag(field(s, { 25: '#' }), lean(1.1, 0.9));
  assert.deepEqual([shutRight.play.path, shutRight.blocked], [[24, 31, 32], 0], 'ขวาปิด อ้อมลง ไม่ตุบ');
  for (const walls of [{ 25: '#', 31: '#' }, { 32: '#' }, { 25: 'L', 31: 'L', 32: 'L' }]) {
    const r = drag(field(s, walls), to(1, 1));
    assert.deepEqual([r.play.path, r.blocked], [[24], 1], JSON.stringify(walls));
  }
});

test('ทแยงข้างซุ้มหรือท่าเรือ ไม่ก้าวเข้าไปเอง', () => {
  const s = 24;
  const c = centreOf(7, s);
  const pts = line(c, { x: c.x + 1.02, y: c.y + 0.9 }, 14);
  const level = field(s, { 0: '.', 25: 'G' });
  assert.deepEqual(drag(level, pts).play.path, [24, 31, 32]);
});

test('ลากทแยงกลับ = ถอย ไม่ปูกลีบเพิ่ม', () => {
  const level = field(24);
  const play = [25, 32].reduce((p, c) => step(level, p, c).move.play, newPlay(level));
  const a = centreOf(7, 32);
  assert.deepEqual(drag(level, line(a, { x: a.x - 1, y: a.y - 1 }, 14), play).play.path, [24]);
});

// ---------------------------------------------------------------- ลากแล้วไปต่อไม่ได้
test('นิ้วชนอะไรก็ตอบ: โคม พุ่ม น้ำ ขอบลาน มุมลาน และตอบครั้งเดียวต่อที่', () => {
  const s = 24;
  const c = centreOf(7, s);
  for (const wall of ['L', 'D', '#', '~']) assert.deepEqual(drag(field(s, { 25: wall }), line(c, { x: c.x + 1.6, y: c.y }, 40)).said, [25], wall);
  for (const [at, dx, dy] of [[27, 1.6, 0], [45, 0, 1.6], [48, 1.2, 1.2]]) {
    const a = centreOf(7, at);
    assert.deepEqual(drag(field(at), line(a, { x: a.x + dx, y: a.y + dy }, 40)).said, [-1], `ขอบ ${at}`);
  }
});

test('ลากเยื้องต่ำอยู่ริมลาน ไม่ถูกทักว่าสุดลาน', () => {
  const a = centreOf(7, 43);
  for (const low of [0.3, 0.6, 0.95]) assert.deepEqual(drag(field(43), line({ x: a.x, y: a.y + low }, { x: a.x + 4, y: a.y + low }, 60)).said, [], `ต่ำ ${low}`);
});

test('ทางอ้อมเดียวถึงช่องใต้นิ้ว: เดินให้ มีสองทาง: ไม่เลือกแทน', () => {
  const s = 24;
  const c = centreOf(7, s);
  const pts = line(c, { x: c.x + 2, y: c.y + 2 }, 40);
  assert.deepEqual(drag(field(s, { 32: 'L', 25: 'L' }), pts).play.path, [24, 31, 38, 39, 40]);
  assert.deepEqual(drag(field(s, { 32: 'L' }), pts).play.path, [24]);
});

test('ทุกลาน ลากแปดทิศ 2.8 ช่องจากจุดเริ่ม: เดินหรือตอบ ไม่เงียบเลย', () => {
  for (const level of LEVELS) {
    const { w } = boardOf(level);
    const p = newPlay(level);
    const c = centreOf(w, p.path[0]);
    for (let a = 0; a < 8; a += 1) {
      const r = drag(level, line(c, { x: c.x + 2.8 * Math.cos((a * Math.PI) / 4), y: c.y + 2.8 * Math.sin((a * Math.PI) / 4) }, 40));
      assert.ok(r.play.path.length > 1 || r.said.length > 0, `${level.id} ทิศ ${a}`);
    }
  }
});

test('ใบ้แรกอยู่ติดหมี: หนึ่งถึงสองก้าวแรกของทางจริง และไม่ตัดกลางเรือ', () => {
  for (const level of LEVELS) {
    let play = newPlay(level);
    for (let n = 0; n < 40; n += 1) {
      const full = hintFor(level, play);
      const near = nearHint(level, full);
      if (full.type !== 'walk') {
        assert.equal(near, null);
        break;
      }
      assert.ok(near.cells.length >= 1 && near.cells.length <= 3 && near.cells.every((c, i) => c === full.cells[i]), level.id);
      const b = boardOf(level);
      assert.ok(neighbours(b, play.path.at(-1)).includes(near.cells[0]), `${level.id} ก้าวแรกติดหมี`);
      // เดินตามใบ้ได้จริงทีละก้าว
      for (const c of near.cells) if (play.path.at(-1) !== c) play = step(level, play, c).move.play;
    }
  }
});

// ---------------------------------------------------------------- ลากสั้น ทางตัน และใบ้โจทย์แถม
/** ลากจากกลางหมีไปทาง (dx,dy) แล้วยก */
function flick(level, dx, dy, play = newPlay(level)) {
  const b = boardOf(level);
  const said = [];
  const cur = { play };
  const c = centreOf(b.w, play.path.at(-1));
  const host = {
    level, bonus: () => 0, play: () => cur.play, back: (p) => (cur.play = p), refuse: (x) => said.push(x), bump: (x) => said.push(x),
    walk: (x) => {
      const { move } = step(level, cur.play, x);
      if (move) cur.play = move.play;
      else said.push(x);
      return !!move;
    },
  };
  const f = new Finger(host, c, play.path.at(-1), false);
  for (let i = 1; i <= 8; i += 1) f.move({ x: c.x + (dx * i) / 8, y: c.y + (dy * i) / 8 });
  f.release();
  return { said, play: cur.play };
}

test('ก้าวแรกลากเข้าโคมหรือพุ่มไม้ที่ติดหมี สั้นหรือยาว: ตอบครั้งเดียวทุกลาน', () => {
  let tried = 0;
  for (const level of LEVELS) {
    const b = boardOf(level);
    for (const t of neighbours(b, b.start)) {
      if (!'LD#~'.includes(b.cells[t])) continue;
      const dx = Math.sign((t % b.w) - (b.start % b.w));
      const dy = Math.sign(Math.floor(t / b.w) - Math.floor(b.start / b.w));
      for (const len of [0.35, 0.5, 0.7, 0.9, 1, 1.3]) {
        tried += 1;
        assert.deepEqual(flick(level, dx * len, dy * len).said, [t], `${level.id} ${len}`);
      }
    }
  }
  assert.ok(tried > 100);
  // มือสั่นนิดเดียวไม่ใช่การลาก และลากสั้นไปช่องว่างหรือช่องที่เพิ่งเดินมาไม่ถูกบอกว่าตัน
  const level = field(24, { 17: 'L' });
  assert.deepEqual(flick(level, 0, -0.2).said, []);
  assert.deepEqual(flick(level, 0.5, 0).said, []);
  assert.deepEqual(flick(level, -0.5, 0, step(level, newPlay(level), 25).move.play).said, []);
});

const seeded = (n) => () => (n = (n * 48271) % 2147483647) / 2147483647;
/** เดินมั่ว ๆ ไม่เข้าซุ้ม */
function wander(level, rand, steps) {
  const pick = (a) => a[Math.floor(rand() * a.length)];
  let play = newPlay(level);
  for (let i = 0; i < steps; i += 1) {
    const open = legalSteps(level, play).filter((c) => c !== boardOf(level).gate);
    if (!open.length) break;
    play = step(level, play, pick(open)).move.play;
    if (rand() < 0.3) play = holdStill(level, play).play;
    if (level.spares && rand() < 0.3) play = toggleSpare(level, play, pick(boardOf(level).walkable))?.play ?? play;
  }
  return play;
}
function obey(level, play, hint) {
  if (hint.type === 'back') return undoTo(level, play, hint.index);
  if (hint.type === 'spare') return toggleSpare(level, play, hint.cell).play;
  if (hint.type === 'still') return holdStill(level, play).play;
  return hint.cells.reduce((p, c) => (p.path.includes(c) ? p : step(level, p, c).move.play), play);
}

test('โหมดโจทย์แถม: ทำตามใบ้จากจุดเริ่ม และจากทางผิดหลายก้าว จบด้วย 3 แสงและได้โจทย์ ทุกลานที่มีโจทย์', () => {
  const rand = seeded(11);
  let backs = 0;
  let courts = 0;
  for (const level of LEVELS.filter((l) => l.side)) {
    courts += 1;
    for (const n of [0, 3, 5, 8, 12]) {
      let play = wander(level, rand, n);
      const from = JSON.stringify(play);
      for (let guard = 0; ; guard += 1) {
        assert.ok(guard < 60, `${level.id} ไม่จบจาก ${from}`);
        const hint = hintFor(level, play, 0, true);
        if (hint.type === 'done') break;
        if (hint.type === 'back') {
          backs += 1;
          assert.equal(hint.why, 'goal');
          assert.ok(hint.index < play.path.length - 1);
        }
        play = obey(level, play, hint);
      }
      const { result } = judge(level, play);
      assert.deepEqual([result.light, result.side], [3, true], `${level.id} จาก ${from}`);
    }
  }
  assert.ok(courts > 20 && backs > 10);
});

/** ไล่ทุกทางด้วยกติกาจริง ไม่ผ่านโค้ดของใบ้ (โยน null เมื่อเกินงบ) */
function anyWay(level, play, ok, budget, passing = false) {
  if (--budget.left < 0) throw null;
  if (play.path.at(-1) === boardOf(level).gate) return ok(judge(level, play).result);
  const held = holdStill(level, play).play;
  return (passing ? [held, play] : [held]).some((p) => legalSteps(level, p).some((c) => anyWay(level, step(level, p, c).move.play, ok, budget, passing)));
}

test('ทางตัน: บอกเฉพาะเมื่อไม่มีทางจริง และจำนวนก้าวที่ให้ถอยน้อยที่สุด', () => {
  const rand = seeded(5);
  let cut = 0;
  let open = 0;
  let far = 0;
  for (let n = 0; n < 900; n += 1) {
    const level = LEVELS[(n * 7) % LEVELS.length];
    const play = wander(level, rand, Math.floor(rand() * level.solution.path.length * 1.2));
    const end = deadEnd(level, play);
    try {
      const real = (p) => anyWay(level, p, () => true, { left: 800 });
      assert.equal(!end, real(play), `${level.id} ${JSON.stringify(play)}`);
      if (!end) open += 1;
      else if ('back' in end) {
        cut += 1;
        let p = play;
        for (let k = 1; k <= end.back; k += 1) {
          p = undoOne(level, p);
          assert.equal(real(p), k === end.back, `${level.id} ถอย ${k}/${end.back} ${JSON.stringify(play)}`);
        }
        // ใบ้ตรงกับข้อความ: ถอยแค่จุดล่าสุดที่มีทางไปซุ้ม ไม่ไกลกว่านั้น
        const hint = hintFor(level, play);
        if (hint.type === 'back') {
          // มีโคมในมือตั้งอยู่: เก็บโคมแทนการถอยบางก้าวได้ จึงถอยสั้นกว่าได้อีก
          const at = undoTo(level, play, hint.index).path.length;
          assert.ok(play.spares.length ? at >= p.path.length : at === p.path.length, `${level.id} ถอยไกลเกิน ${JSON.stringify(play)}`);
          far += 1;
        }
      }
    } catch (e) {
      if (e !== null) throw e;
    }
  }
  assert.ok(cut > 100 && open > 100 && far > 20, `${cut} ${open} ${far}`);
});

test('โคมติดครบแต่ถูกตัดขาดจากซุ้ม: ถอยก้าวเดียว ไม่กลับไปจุดเริ่ม และทาง 3 แสงเป็นทางเลือก', () => {
  // d08-3 รุ่นที่ผู้ตัดสินเล่น ตรึงไว้ในเทสต์
  const rows = ['....G.', '.O....', 'LL..LL', '....O#', '..F.#L', '....#L', '.S..T#'];
  const level = { id: 'cut', day: 8, slot: 3, kind: 'lamps', petals: 15, rows, solution: { path: [37, 31, 25, 26, 20, 14, 8, 7, 1, 2, 3, 4], stills: [6, 8], spares: [] } };
  let play = newPlay(level);
  for (const c of [36, 30, 24, 18, 19, 20, 21, 22]) {
    play = step(level, play, c).move.play;
    if (c === 22) play = holdStill(level, play).play;
  }
  assert.deepEqual(deadEnd(level, play), { back: 1 });
  const first = hintFor(level, play);
  assert.deepEqual(first, { type: 'back', index: 7 });
  const at = undoTo(level, play, first.index);
  const more = hintFor(level, at);
  assert.deepEqual([more.type, more.why], ['back', 'more']);
  // เดินมาทางที่โคมครบได้แต่พลาดเพื่อน: หลังพ้นทางตันมีทางไปซุ้มให้เดินต่อทันที
  const lone = { ...level, rows: ['..G', '...', 'FS.'], petals: 9, solution: { path: [7, 6, 3, 0, 1, 2], stills: [], spares: [] } };
  const past = newPlay(lone).path.at(-1) === 7 && step(lone, newPlay(lone), 8).move.play;
  const route = onward(lone, past);
  assert.deepEqual([route.type, route.less], ['walk', true]);
});
