import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, DAYS } from '../src/game/content/days.ts';
import { LEVELS } from '../src/game/content/levels.ts';
import {
  BASKET_PETALS, boardOf, checkStep, goalsOf, hintFor, holdStill, judge, legalSteps, newPlay, resultOf, stateOf, step, straightTo, toggleSpare, undoOne, undoTo,
} from '../src/game/engine/rules.ts';
import { mirrorLevel, mirrorPlay } from '../src/game/engine/variants.ts';
import { greedyRate } from '../tools/game/players.mjs';
import { rng, solve } from '../tools/game/solver.mjs';
import { dayProgress, isOpen, lightFootOf, lightFootTarget, mergeRecord, nextWalk, sideGoalDone, sideGoalOf, sideGoalState } from '../src/game/progress.ts';
import { sideRates } from '../tools/game/players.mjs';

const make = (rows, extra = {}) => ({
  id: 'x', day: 1, slot: 1, kind: 'lamps', rows, petals: 20, solution: { path: [], stills: [], spares: [] }, ...extra,
});
const walk = (level, cells) =>
  cells.reduce((play, c) => {
    const { move, blocked } = step(level, play, c);
    assert.equal(blocked, null, `step to ${c}: ${blocked}`);
    return move.play;
  }, newPlay(level));

test('Walking beside a lamp lights it, and lamps standing together pass the light on', () => {
  const level = make(['...G', 'LLL.', '....', 'S...']);
  let play = newPlay(level);
  assert.equal(stateOf(level, play).lit.size, 0);
  const { move } = step(level, play, 8);
  const lights = move.events.filter((e) => e.type === 'light');
  assert.deepEqual(lights.map((e) => [e.cell, e.wave]), [[4, 0], [5, 1], [6, 2]]);
  play = move.play;
  assert.equal(checkStep(level, play, 12), 'petal-laid');
  assert.equal(checkStep(level, play, 4), 'blocked');
  assert.equal(stateOf(level, undoOne(level, play)).lit.size, 0);
});

test('A big lamp needs light from two ways', () => {
  const level = make(['..G', '.D.', 'S..']);
  const one = walk(level, [3]);
  assert.equal(stateOf(level, one).lit.size, 0);
  assert.equal(stateOf(level, one).half.has(4), true);
  assert.equal(stateOf(level, walk(level, [3, 0, 1])).lit.has(4), true);
});

test('Stillness on a lotus lights a ring, friends widen it, repeating adds nothing', () => {
  const level = make(['L...G', '#....', 'O....', 'SF...']);
  const at = walk(level, [10]);
  const alone = holdStill(level, at);
  assert.equal(alone.state.lit.has(0), true);
  assert.deepEqual(holdStill(level, alone.play).events, []);
  const far = make(['L#..G', '#....', '.O...', 'SF...']);
  const without = holdStill(far, walk(far, [10, 11]));
  assert.equal(without.state.lit.size, 0);
  const withFriend = holdStill(far, walk(far, [16, 11]));
  assert.equal(withFriend.state.lit.has(0), true);
});

test('Baskets, table order, boats, petals and the gate follow the rules', () => {
  const level = make(['1..G', 'P~~~', '~~~~', 'SPB2'].map((r) => r.replace('B2', 'B.')), { petals: 3 });
  const play = walk(level, [13]);
  assert.deepEqual(play.path, [12, 13, 4]);
  assert.equal(stateOf(level, play).petalsLeft, 2);
  const tables = make(['2.G', '1..', 'S..']);
  assert.equal(checkStep(tables, walk(tables, [7, 4, 1]), 0), 'table-order');
  assert.equal(stateOf(tables, walk(tables, [3, 0])).tablesDone, 2);
  const basket = make(['..G', '...', 'SB.'], { petals: 1 });
  assert.equal(stateOf(basket, walk(basket, [7])).petalsLeft, BASKET_PETALS);
  const poor = make(['..G', '...', 'S..'], { petals: 1 });
  assert.equal(checkStep(poor, walk(poor, [3]), 0), 'no-petals');
  assert.equal(checkStep(make(['G.', 'S.']), walk(make(['G.', 'S.']), [0]), 1), 'at-gate');
});

test('The buddy mirrors left and right and waits when the way is closed', () => {
  const level = make(['..G..', '.....', 'S...T']);
  const s = stateOf(level, walk(level, [11, 6]));
  assert.deepEqual(s.buddyPath, [14, 13, 8]);
  const wall = make(['..G..', '...#.', 'S...T']);
  assert.deepEqual(stateOf(wall, walk(wall, [11, 6])).buddyPath, [14, 13]);
});

test('A spare lamp bridges two groups and can be taken back', () => {
  const level = make(['L.L.G', '.....', 'S....'], { spares: 1 });
  const placed = toggleSpare(level, newPlay(level), 1);
  assert.ok(placed);
  assert.equal(toggleSpare(level, placed.play, 3), null);
  let play = placed.play;
  for (const c of [5]) play = step(level, play, c).move.play;
  assert.equal(stateOf(level, play).lit.size, 3);
  assert.deepEqual(toggleSpare(level, placed.play, 1).play.spares, []);
});

test('Tap-to-walk goes in straight lines only and stops at obstacles', () => {
  const level = make(['..G.', '....', '.L..', 'S...']);
  assert.deepEqual(straightTo(level, newPlay(level), 4), [8, 4]);
  assert.deepEqual(straightTo(level, newPlay(level), 5), []);
  assert.deepEqual(straightTo(level, walk(level, [8]), 10), []);
});

test('Forged plays are refused', () => {
  const level = LEVELS.find((l) => l.id === 'd01-1');
  const b = boardOf(level);
  assert.equal(judge(level, { path: [b.start, b.gate], stills: [], spares: [] }).ok, false);
  assert.equal(judge(level, { ...level.solution, stills: [99] }).ok, false);
  assert.equal(judge(level, { ...level.solution, spares: [0] }).ok, false);
  assert.equal(judge(level, { path: [b.start], stills: [], spares: [] }).result.light, 0);
});

test('Every level is well formed, solvable for three lights, and following the hints solves it', () => {
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
  for (const level of LEVELS) {
    const res = judge(level, level.solution);
    assert.ok(res.ok && res.result.light === 3, level.id);
    const m = mirrorLevel(level);
    assert.equal(judge(m, m.solution).result.light, 3, `${level.id} mirrored`);
    assert.deepEqual(mirrorPlay(level.rows[0].length, m.solution), level.solution);
    let play = newPlay(level);
    const wrong = legalSteps(level, play).find((c) => c !== level.solution.path[1]);
    if (wrong !== undefined) play = step(level, play, wrong).move.play;
    for (let guard = 0; guard < 80; guard += 1) {
      const hint = hintFor(level, play);
      if (hint.type === 'done') break;
      if (hint.type === 'back') play = { ...play, path: play.path.slice(0, hint.index + 1), stills: play.stills.filter((i) => i <= hint.index) };
      if (hint.type === 'spare') play = toggleSpare(level, play, hint.cell).play;
      if (hint.type === 'still') play = holdStill(level, play).play;
      if (hint.type === 'walk') for (const c of hint.cells) if (!play.path.includes(c)) play = step(level, play, c).move.play;
    }
    assert.equal(resultOf(level, stateOf(level, play)).light, 3, `${level.id} by hints`);
  }
});

/** ทำตามใบ้หนึ่งครั้งเหมือนผู้เล่น */
const obey = (level, play, hint, bonus = 0) => {
  if (hint.type === 'back') return undoTo(level, play, hint.index);
  if (hint.type === 'spare') return toggleSpare(level, play, hint.cell, bonus).play;
  if (hint.type === 'still') return holdStill(level, play, bonus).play;
  let cur = play;
  for (const c of hint.cells) if (!cur.path.includes(c)) cur = step(level, cur, c, bonus).move.play;
  return cur;
};

/** ทางชนะอื่นที่ตัวแก้หาเอง ไม่ผ่านโค้ดของใบ้ */
const otherWins = (level) => {
  const found = new Map();
  const add = (play) => {
    if (play && String(play.path) !== String(level.solution.path)) found.set(String(play.path), play);
  };
  for (const cell of level.solution.path.slice(1, -1)) add(solve(level, { avoid: new Set([cell]), mode: 'count', cap: 1, maxNodes: 20000 }).found);
  add(solve(level, { mode: 'count', cap: 1, maxNodes: 20000 }).found);
  const m = solve(mirrorLevel(level), { mode: 'count', cap: 1, maxNodes: 20000 }).found;
  add(m && mirrorPlay(level.rows[0].length, m));
  return [...found.values()];
};

test('A hint never sends a player back from their own winning route', () => {
  let routes = 0;
  for (const id of ['d05-2', 'd05-3', 'd12-3', 'd17-3', 'd31-1']) {
    const level = LEVELS.find((l) => l.id === id);
    for (const route of otherWins(level)) {
      routes += 1;
      let play = { ...newPlay(level), spares: route.spares };
      for (let i = 0; ; ) {
        if (route.stills.includes(i)) play = holdStill(level, play).play;
        assert.notEqual(hintFor(level, play).type, 'back', `${id} step ${i} of ${route.path}`);
        if (i === route.path.length - 1) break;
        play = step(level, play, route.path[i + 1]).move.play;
        i = play.path.length - 1;
      }
      assert.equal(hintFor(level, play).type, 'done');
    }
  }
  assert.ok(routes >= 5, `only ${routes} other routes`);
});

test('From anywhere a player can wander to, following the hints ends with three lights', () => {
  const rand = rng(7);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  for (let n = 0; n < 200; n += 1) {
    const level = LEVELS[(n * 7) % LEVELS.length];
    const bonus = n % 2 ? 3 : 0;
    let play = newPlay(level);
    for (let i = Math.floor(rand() * level.solution.path.length * 1.2); i > 0; i -= 1) {
      const open = legalSteps(level, play, bonus);
      if (open.length === 0) break;
      play = step(level, play, pick(open), bonus).move.play;
      if (rand() < 0.3) play = holdStill(level, play, bonus).play;
      if (level.spares && rand() < 0.3) play = toggleSpare(level, play, pick(boardOf(level).walkable), bonus)?.play ?? play;
    }
    const from = JSON.stringify(play);
    let hint = hintFor(level, play, bonus);
    for (let guard = 0; hint.type !== 'done'; guard += 1) {
      assert.ok(guard < 60, `${level.id} never ends from ${from}`);
      play = obey(level, play, hint, bonus);
      hint = hintFor(level, play, bonus);
    }
    assert.equal(judge(level, play, bonus).result.light, 3, `${level.id} from ${from}`);
  }
});

test('Going back costs no more than it must', () => {
  const level = make(['..G', '...', 'S..'], { kind: 'cover', petals: 8, solution: { path: [6, 7, 8, 5, 4, 3, 0, 1, 2], stills: [], spares: [] } });
  // เลี้ยวกลางลานแล้วตัดลานขาด แต่ก้าวแรกยังปูครบได้: 3 0 1 4 7 8 5 2
  const play = walk(level, [3, 4, 7]);
  assert.deepEqual(hintFor(level, play), { type: 'back', index: 1, why: 'more' });
  // โคมในมือตั้งผิดที่: บอกให้เก็บดวงนั้น ไม่ต้องถอย
  const wasted = make(['..L', '...', 'S.G'], { spares: 1, petals: 3, solution: { path: [6, 7, 8], stills: [], spares: [5] } });
  assert.deepEqual(hintFor(wasted, toggleSpare(wasted, newPlay(wasted), 0).play), { type: 'spare', cell: 0 });
});

test('31 days: three levels and one hidden spark each, one new thing at a time, seeded teachings only', () => {
  assert.equal(DAYS.length, 31);
  const introduced = DAYS.map((d) => d.introduces).filter(Boolean);
  assert.equal(new Set(introduced).size, introduced.length);
  for (const d of DAYS) {
    const levels = LEVELS.filter((l) => l.day === d.day);
    assert.equal(levels.length, 3, `day ${d.day}`);
    assert.equal(levels.filter((l) => l.secret !== undefined).length, 1, `day ${d.day} spark`);
    assert.ok(levels.every((l) => l.kind === d.kind), `day ${d.day} kind`);
    assert.ok([...d.name].length <= 22, d.name);
  }
  const ids = [...DAYS.map((d) => d.teachingId), ...CHAPTERS.map((c) => c.teachingId)];
  assert.equal(new Set(ids).size, 36);
  assert.ok(ids.every((id) => id >= 1 && id <= 112));
});

test('Nothing a player earned ever goes down, and a day never pays more than 20', () => {
  const day = LEVELS.filter((l) => l.day === 5);
  let paid = 0;
  const records = day.map((level) => {
    const best = { ...judge(level, level.solution).result, secretFound: true };
    const first = mergeRecord(level, null, { ...best, light: 1, main: false, extra: false }, 0);
    const second = mergeRecord(level, first.record, best, 0);
    const third = mergeRecord(level, second.record, { ...best, light: 1, secretFound: false }, 0);
    assert.equal(third.awards.length, 0);
    assert.equal(third.record.light, 3);
    paid += [...first.awards, ...second.awards].filter((a) => !a.key.endsWith(':spark')).reduce((s, a) => s + a.points, 0);
    return third.record;
  });
  assert.equal(paid + 2, 20);
  assert.equal(dayProgress(records, 5).light, 9);
});

test('Days open with the calendar, secret levels with sparks, strolls when their elements are known', () => {
  const by = (id) => LEVELS.find((l) => l.id === id);
  assert.equal(isOpen(by('d05-1'), 4, []), false);
  assert.equal(isOpen(by('d05-1'), 5, []), true);
  const sparks = LEVELS.filter((l) => l.day >= 1 && l.day <= 7 && l.secret !== undefined).slice(0, 4).map((l) => ({ levelId: l.id, light: 1, spark: true, petalsLeft: -1 }));
  assert.equal(isOpen(by('s1'), 7, sparks.slice(1)), false);
  assert.equal(isOpen(by('s1'), 7, sparks), true);
  assert.equal(nextWalk([], 1, 0).level.from, 1);
  assert.equal(nextWalk([], 20, 0).level.from, 20, 'the newest strolls come first');
  const done = LEVELS.filter((l) => l.id.startsWith('w')).map((l) => ({ levelId: l.id, light: 3, spark: false, petalsLeft: 0 }));
  assert.equal(nextWalk(done, 31, 0).mirrored, true);
});

test('A lighter way is only promised where one exists', () => {
  for (const level of LEVELS) {
    const { result } = judge(level, level.solution);
    assert.notEqual(lightFootOf(level, result, 0), 'more', `${level.id}: the shortest answer has no lighter way`);
    const longer = { light: 3, petalsLeft: result.petalsLeft - 1 };
    assert.equal(lightFootOf(level, longer, 0), level.kind === 'cover' ? null : 'more', level.id);
    assert.notEqual(lightFootOf(level, { light: 3, petalsLeft: result.petalsLeft + 3 }, 3), 'more', `${level.id}: check-in petals change nothing`);
    assert.equal(lightFootOf(level, { ...longer, light: 2 }, 0), null);
  }
});

test('The light step is a goal of its own: the sample answer earns it, a longer three-light walk does not', () => {
  let missed = 0;
  for (const level of LEVELS.filter((l) => l.day)) {
    const target = lightFootTarget(level);
    if (level.kind === 'cover') {
      assert.equal(target, Infinity, `${level.id}: every full cover has the same length`);
      continue;
    }
    assert.equal(judge(level, level.solution).result.petalsLeft, target, level.id);
    let longer = false;
    solve(level, { mode: 'count', cap: 400, maxNodes: 60000, onFound: (play) => { longer ||= judge(level, play).result.petalsLeft < target; } });
    if (longer) missed += 1;
  }
  // เกือบทุกลานมีทางที่ได้ 3 แสงแต่ยาวกว่า ก้าวเบาจึงไม่ได้มาเอง
  assert.ok(missed >= 75, `only ${missed} levels have a longer way to three lights`);
});

test('From day 8 the third court needs a plan: always taking the nearest thing rarely wins', () => {
  for (const level of LEVELS.filter((l) => l.day >= 8 && l.slot === 3)) assert.ok(greedyRate(level, 20) <= 0.25, level.id);
});

test('About one day in four has its own shape, and says so before it is opened', () => {
  const shaped = DAYS.filter((d) => d.shape);
  assert.ok(shaped.length >= 7 && shaped.length <= 9, `${shaped.length} shaped days`);
  const word = { open: 'ลานกว้าง', tiny: 'ลานเล็ก', motif: 'โคมลายเดิม', veil: 'หมอกคลุมทั้งลาน' };
  for (const d of shaped) assert.ok(d.twist.startsWith(word[d.shape]), `day ${d.day}`);
});

test('Doing the day\'s deed completes the mission it points to', () => {
  // แม่แบบภารกิจใน db/seed-v2-31days.sql: 1 ทักทายหรืออนุโมทนา 5 ท่าน, 2 ช่วยงานจุด, 3 เล่าเรื่อง, 4 ชวนอย่างน้อย 2 ท่าน
  const fits = { 1: /(ทักทาย|อนุโมทนา).*5 ท่าน/, 2: /ช่วย/, 3: /^เล่าเรื่อง/, 4: /ชวน.*2 ท่าน/ };
  for (const d of DAYS) assert.match(d.deed, fits[d.deedMission], `day ${d.day}`);
});

test('A day\'s teaser names only things its courts have', () => {
  const word = { บัวตูม: 'U', ปลุกบัว: 'U', โต๊ะ: '1', พานดอกไม้: 'B', บัดดี้: 'T', โคมใหญ่: 'D', เรือ: 'P', รับเพื่อน: 'F' };
  for (const d of DAYS) {
    const rows = LEVELS.filter((l) => l.day === d.day).map((l) => l.rows.join(''));
    for (const [w, ch] of Object.entries(word)) if (d.twist.includes(w)) assert.ok(rows.at(-1).includes(ch) || rows.filter((r) => r.includes(ch)).length > 1, `day ${d.day}: ${w}`);
  }
});

test('Side goals: open while they can still be met, broken once missed, and undo opens them again', () => {
  // โคมสองดวงมีทางผ่านตรงกลาง (ช่อง 5) และลานบัวอยู่ข้างล่างหนึ่งช่อง (ช่อง 9)
  const court = (side) => ({
    id: 'side', day: 0, slot: 0, kind: 'lamps', petals: 20,
    rows: ['...G', 'L.L.', '.O..', '....', 'S...'],
    solution: { path: [16], stills: [], spares: [] }, side,
  });
  const at = (side, path, stills = []) => sideGoalState(court(side), { path, stills, spares: [] });
  const middle = [16, 17, 13, 9, 5]; // ก้าวที่ช่อง 5 โคมติดทั้งสองดวง
  assert.equal(at({ kind: 'rest', cell: 9 }, [16, 17, 13]), 'open');
  assert.equal(at({ kind: 'rest', cell: 9 }, middle), 'broken');
  assert.equal(at({ kind: 'rest', cell: 12 }, [...middle, 1, 2, 3]), 'met');
  assert.equal(at({ kind: 'greet', cell: 9 }, middle), 'met');
  assert.equal(at({ kind: 'greet', cell: 12 }, [...middle, 1, 2, 3]), 'broken');
  assert.equal(at({ kind: 'wait', cell: 5 }, middle), 'broken');
  assert.equal(at({ kind: 'wait', cell: 1 }, middle), 'open');
  assert.equal(at({ kind: 'wait', cell: 1 }, [...middle, 1]), 'met');
  assert.equal(at({ kind: 'early', cell: 13 }, [16, 17]), 'open');
  assert.equal(at({ kind: 'early', cell: 13 }, middle), 'met');
  assert.equal(at({ kind: 'early', cell: 1 }, [...middle, 1]), 'broken');
  assert.equal(at({ kind: 'last', cell: 2 }, middle), 'open');
  assert.equal(at({ kind: 'last', cell: 2 }, [...middle, 1, 2, 3]), 'met');
  assert.equal(at({ kind: 'last', cell: 1 }, [...middle, 1, 2]), 'broken');
  for (const kind of ['still-first', 'still-last']) {
    assert.equal(at({ kind }, [16, 17, 13, 9]), 'open');
    assert.equal(at({ kind }, [16, 17, 13, 9], [3]), 'met');
  }
  assert.equal(at({ kind: 'still-first' }, middle), 'broken');
  assert.equal(at({ kind: 'still-last' }, middle), 'broken');
  assert.equal(at(undefined, middle), null);
});

test('Every side goal is real: hidden until three lights, met by its own walk, never by the sample answer or by chance', () => {
  const goals = LEVELS.filter((l) => l.side);
  assert.ok(goals.length > 0);
  for (const l of goals) {
    const three = { levelId: l.id, light: 3, spark: false, petalsLeft: 0 };
    assert.equal(sideGoalOf(l, undefined), null);
    assert.equal(sideGoalOf(l, { ...three, light: 2 }), null);
    const view = sideGoalOf(l, three);
    assert.ok(view.text.length <= 40 && !view.done, l.id);
    assert.equal(sideGoalDone(l, l.side.play), true, l.id);
    assert.equal(sideGoalDone(l, l.solution), false, l.id);
    assert.ok(sideRates(l, 60).greedy <= 0.1, l.id);
    // ไม่มีดวงบุญ และรอบต่อไปที่ไม่ตรงโจทย์ไม่ลบของเดิม
    // ทำได้ก่อนเห็นโจทย์ไม่นับ และไม่เสียอะไร
    assert.equal(mergeRecord(l, null, judge(l, l.side.play).result, 0).record.side, false);
    assert.equal(mergeRecord(l, { ...three, light: 2 }, judge(l, l.side.play).result, 0).record.side, false);
    const before = mergeRecord(l, null, judge(l, l.solution).result, 0).record;
    const { record, awards } = mergeRecord(l, before, judge(l, l.side.play).result, 0);
    assert.deepEqual([record.side, awards.filter((a) => !a.key.endsWith(':spark'))], [true, []]);
    assert.equal(mergeRecord(l, record, judge(l, l.solution).result, 0).record.side, true);
    assert.equal(sideGoalOf(l, record).done, true);
  }
});

test('Goals count what the player can see', () => {
  const level = LEVELS.find((l) => l.id === 'd03-1');
  const g = goalsOf(level, stateOf(level, newPlay(level)));
  assert.equal(g.cover.done, 1);
  assert.equal(g.cover.total, boardOf(level).walkable.length);
});

// ---------------------------------------------------------------- บัวตูม (U)

/** เดินแล้วคืนก้าวสุดท้ายพร้อมเหตุการณ์ */
const last = (level, cells) => step(level, walk(level, cells.slice(0, -1)), cells.at(-1)).move;
const types = (move) => move.events.map((e) => e.type);

test('A closed bud is floor: it can be walked, clears mist and finds sparks, but sends no light', () => {
  const level = make(['L#..G', '#....', 'UD...', '.....', 'S....'], { mist: [6], secret: 6 });
  const at = walk(level, [15, 10]);
  assert.equal(stateOf(level, at).blooms.size, 0);
  assert.equal(stateOf(level, at).fog.size, 0);
  const still = holdStill(level, at);
  assert.deepEqual(types(still), ['secret']);
  assert.equal(still.state.lit.size, 0);
  assert.equal(still.state.waved.size, 0);
  assert.equal(checkStep(level, undoOne(level, at), 10), null);
});

test('A bud opens however the lamp beside it was lit, and undo closes it', () => {
  // เดินผ่านข้างโคม แม้เดินผ่านบัวไปแล้ว
  const passed = make(['..G', 'UD.', 'S..']);
  const late = last(passed, [3, 0, 1]);
  assert.deepEqual(late.events.slice(-2), [{ type: 'light', cell: 4, wave: 0 }, { type: 'bloom', cell: 3, from: 4 }]);
  assert.deepEqual([...late.state.blooms], [3]);
  assert.equal(stateOf(passed, undoOne(passed, late.play)).blooms.size, 0);
  // ทอด: บัวบานเพราะดวงที่อยู่ติดกัน ไม่ใช่ดวงแรก
  const relay = make(['LLLU', '...G', 'S...']);
  assert.deepEqual(last(relay, [4]).events.at(-1), { type: 'bloom', cell: 3, from: 2 });
  // วงแสง
  const near = make(['UL.G', '##..', '.O..', 'S...']);
  assert.deepEqual(types(holdStill(near, walk(near, [13, 9]))), ['wave', 'light', 'bloom']);
  // โคมในมือ ทั้งตั้งและเก็บ
  const hand = make(['..G', 'U..', 'S..'], { spares: 1 });
  const set = toggleSpare(hand, walk(hand, [3]), 4);
  assert.deepEqual(types(set), ['light', 'bloom']);
  assert.equal(toggleSpare(hand, set.play, 4).state.blooms.size, 0);
});

test('A bloomed bud is a lotus: friends widen it and each lamp gets its light once', () => {
  const rows = ['L#..G', '#....', '.UL..', 'F....', 'S....'];
  const level = make(rows);
  const alone = holdStill(level, walk(level, [21, 16, 11]));
  assert.equal(alone.state.waveR2, 4);
  assert.equal(alone.state.lit.has(0), false);
  const joined = holdStill(level, walk(level, [15, 16, 11]));
  assert.deepEqual(joined.events[0], { type: 'wave', cell: 11, r2: 5 });
  assert.equal(joined.state.lit.has(0), true);
  assert.deepEqual([...joined.state.waved], [11]);
  assert.deepEqual(holdStill(level, joined.play).events, []);
  // บัดดี้ยืนรอบนบัวเดิม: วงที่สองไม่นับเป็นแสงทางที่สองของโคมใหญ่
  const big = make(['G.#D#', '...#.', '...UL', '.S.T.']);
  const first = holdStill(big, walk(big, [11]));
  assert.deepEqual([...first.state.waved], [13]);
  assert.equal(first.state.half.has(3), true);
  const again = holdStill(big, step(big, first.play, 6).move.play);
  assert.deepEqual(types(again), ['wave']);
  assert.equal(again.state.lit.has(3), false);
});

test('One stillness carries on: a wave that opens the bud under the buddy makes that bud answer', () => {
  const level = make(['G.D..', '.OU.L', '.ST..']);
  const move = holdStill(level, walk(level, [6]));
  assert.deepEqual(move.events.map((e) => [e.type, e.cell]), [['wave', 6], ['light', 2], ['bloom', 7], ['wave', 7], ['light', 9]]);
});

test('A lamp set beside a bud where the player already stood still wakes that stillness', () => {
  const level = make(['.L..G', '.#...', 'SU...', '.....'], { spares: 1 });
  const still = holdStill(level, walk(level, [11]));
  assert.deepEqual(still.events, []);
  const set = toggleSpare(level, still.play, 12);
  assert.deepEqual(set.events.map((e) => [e.type, e.cell]), [['light', 12], ['bloom', 11], ['wave', 11], ['light', 1]]);
  const back = toggleSpare(level, set.play, 12);
  assert.deepEqual([back.state.lit.size, back.state.blooms.size, back.state.waved.size], [0, 0, 0]);
});

/** ลานบัวตูมสำหรับเทส: ถ้าเป็นลานบัวธรรมดาจะมีทางชนะมากกว่านี้หลายเท่า ความยากคือลำดับ */
const BUD_LEVELS = [
  make(['##D..', 'L#U..', '#....', '.S.G.', '.L...'], { id: 'bud-order', kind: 'still', petals: 14, solution: { path: [16, 17, 22, 23, 24, 19, 14, 9, 4, 3, 8, 7, 12, 13, 18], stills: [11], spares: [] } }),
  make(['L#D..', '#.U..', '.GF..', '.....', 'S...F', '.....'], { id: 'bud-friend', kind: 'still', petals: 14, solution: { path: [20, 21, 22, 23, 24, 19, 14, 9, 4, 3, 8, 7, 12, 11], stills: [11], spares: [] } }),
  make(['###..', '....S', 'L#U..', '....L', '.#G#.'], { id: 'bud-spare', kind: 'place', petals: 12, spares: 1, solution: { path: [9, 14, 13, 12, 17, 22], stills: [3], spares: [7] } }),
];

test('Bud levels: light first, then stillness; the same walk without the light fails', () => {
  for (const level of BUD_LEVELS) {
    const good = judge(level, JSON.parse(JSON.stringify(level.solution)));
    assert.equal(good.ok && good.result.light, 3, level.id);
    const mirrored = mirrorLevel(level);
    assert.equal(judge(mirrored, mirrored.solution).result.light, 3, `${level.id} mirrored`);
    assert.equal(judge(level, { ...level.solution, stills: [] }).result.main, false, `${level.id} needs stillness`);
    const floor = { ...level, rows: level.rows.map((r) => r.replace('U', '.')) };
    assert.equal(judge(floor, level.solution).result.main, false, `${level.id} needs the bud`);
  }
  const [order] = BUD_LEVELS;
  // ไปหยุดที่บัวก่อนโคมใหญ่ได้แสงทางที่สอง: บัวยังหลับ
  const early = holdStill(order, walk(order, [17, 12, 7]));
  assert.deepEqual(early.events, []);
  assert.equal(hintFor(order, early.play).type, 'back');
  assert.equal(judge({ ...BUD_LEVELS[2], spares: 0 }, { ...BUD_LEVELS[2].solution, spares: [] }).result.main, false);
});

test('Hints on bud levels reach three lights from anywhere, and "go back" is only said when it is true', () => {
  const rand = rng(18);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  // ค้นทุกทางด้วยกติกาจริงเท่านั้น
  const canWin = (level, play) => {
    const r = judge(level, play).result;
    if (r.gate) return r.light === 3;
    const next = holdStill(level, play).play;
    return legalSteps(level, next).some((c) => canWin(level, step(level, next, c).move.play));
  };
  let backs = 0;
  for (let n = 0; n < 120; n += 1) {
    const level = BUD_LEVELS[n % BUD_LEVELS.length];
    let play = newPlay(level);
    for (let i = Math.floor(rand() * level.solution.path.length); i > 0; i -= 1) {
      const open = legalSteps(level, play);
      if (open.length === 0) break;
      play = step(level, play, pick(open)).move.play;
      if (rand() < 0.4) play = holdStill(level, play).play;
      if (level.spares && rand() < 0.3) play = toggleSpare(level, play, pick(boardOf(level).walkable))?.play ?? play;
    }
    const from = JSON.stringify(play);
    let hint = hintFor(level, play);
    if (hint.type === 'back' && !level.spares && backs < 15) {
      backs += 1;
      assert.equal(canWin(level, play), false, `${level.id} sent back from a winnable ${from}`);
    }
    for (let guard = 0; hint.type !== 'done'; guard += 1) {
      assert.ok(guard < 60, `${level.id} never ends from ${from}`);
      play = obey(level, play, hint);
      hint = hintFor(level, play);
    }
    assert.equal(judge(level, play).result.light, 3, `${level.id} from ${from}`);
  }
  assert.ok(backs > 0);
});

test('A hint never asks for stillness after the gate, where the court is already over', () => {
  // บัดดี้ยืนบนลานบัวตอนเราถึงซุ้ม คำตอบตัวอย่างหยุดช้าไปหนึ่งก้าว
  const level = make(['G..#L', '.#.##', '.L.LO', '.L.L.', '.....', '.S.T.'], { petals: 12, solution: { path: [26, 21, 20, 15, 10, 5, 0], stills: [6], spares: [] } });
  let play = newPlay(level);
  for (let guard = 0; guard < 30; guard += 1) {
    const hint = hintFor(level, play);
    if (hint.type === 'done') break;
    play = obey(level, play, hint);
  }
  assert.equal(play.stills.includes(play.path.length - 1), false);
  assert.equal(judge(level, play).result.light, 3);
});

test('No sample answer stands still after the gate', () => {
  for (const level of LEVELS) assert.equal(level.solution.stills.includes(level.solution.path.length - 1), false, level.id);
});

test('The bud arrives on day 18, gently, and then matters in every court that has one', () => {
  const withBud = LEVELS.filter((l) => boardOf(l).buds.length > 0);
  const since = DAYS.find((d) => d.introduces === 'bud').day;
  assert.equal(since, 18);
  assert.ok(withBud.every((l) => (l.day || l.from) >= since));
  const days = withBud.filter((l) => l.day);
  assert.deepEqual(days.filter((l) => l.day === since).map((l) => l.slot), [1, 2, 3]);
  assert.ok(days.length >= 9 && days.some((l) => l.day === 31), `${days.length} bud courts`);
  assert.ok(withBud.length - days.length >= 10, 'strolls with a bud');
  for (const level of withBud) {
    const floor = { ...level, rows: level.rows.map((r) => r.replace(/U/g, '.')) };
    assert.equal(judge(floor, level.solution).result.main, false, `${level.id} needs the bud`);
  }
  // ลานแรก: ก้าวขึ้นบัวก็บานเอง ไม่มีทางผิดลำดับ
  const gentle = days[0];
  for (const c of boardOf(gentle).buds) assert.ok([-1, 1, -gentle.rows[0].length, gentle.rows[0].length].some((d) => boardOf(gentle).cells[c + d] === 'L'));
});

test('Day 31: one stillness wakes the bud under the buddy, who answers with light of his own', () => {
  const level = LEVELS.find((l) => l.id === 'd31-2');
  const { path, stills, spares } = level.solution;
  const chained = stills.some((i) => {
    const events = holdStill(level, { path: path.slice(0, i + 1), stills: stills.filter((s) => s < i), spares }).events;
    const bloom = events.findIndex((e) => e.type === 'bloom');
    return events[0]?.type === 'wave' && bloom > 0 && events.slice(bloom).some((e) => e.type === 'wave' && boardOf(level).cells[e.cell] === 'U');
  });
  assert.ok(chained);
});
