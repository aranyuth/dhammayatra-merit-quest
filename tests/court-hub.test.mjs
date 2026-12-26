import test from 'node:test';
import assert from 'node:assert/strict';
import { groupAfter, ideaOf, pickWalk, walkGroups } from '../src/game/hub/walks.ts';
import { sideCount } from '../src/game/hub/sides.ts';
import { turnQuery } from '../src/game/screen/turn.ts';
import { keepPromise, readPromises } from '../src/game/hub/promises.ts';
import { noSparkText } from '../src/game/screen/spark.ts';
import { levelById, openWalks } from '../src/game/progress.ts';

const rec = (levelId, light = 3) => ({ levelId, light, spark: false, petalsLeft: -1 });
const lampOf = (records, day, idea) => walkGroups(records, day).find((g) => g.idea === idea)?.lamp;

test('stroll groups: only ideas already met, every open stroll in exactly one group', () => {
  for (const day of [1, 8, 17, 31]) {
    const groups = walkGroups([], day);
    assert.equal(groups.reduce((n, g) => n + g.total, 0), openWalks(day).length);
    assert.ok(groups.every((g) => g.total > 0 && g.walked === 0 && !g.lamp));
  }
  assert.ok(!walkGroups([], 16).some((g) => g.idea === 'boat' || g.idea === 'bud'));
  assert.ok(walkGroups([], 17).some((g) => g.idea === 'boat'));
});

test('a group lamp lights when every open stroll is walked, and new strolls never put it out', () => {
  const mine = openWalks(17).filter((l) => ideaOf(l) === 'boat').map((l) => rec(l.id, 1));
  assert.equal(lampOf(mine.slice(1), 17, 'boat'), false);
  assert.equal(lampOf(mine, 17, 'boat'), true);
  for (let day = 18; day <= 31; day += 1) assert.equal(lampOf(mine, day, 'boat'), true, `day ${day}`);
});

test('the chosen group stays chosen, the stroll just finished is not offered again at once', () => {
  let records = [];
  let last = null;
  const seen = new Set();
  const total = openWalks(9).filter((l) => ideaOf(l) === 'big-lamp').length;
  for (let i = 0; i < total; i += 1) {
    const { level, mirrored } = pickWalk(records, 9, 'big-lamp', last);
    assert.equal(ideaOf(level), 'big-lamp');
    assert.equal(mirrored, false);
    seen.add(level.id);
    records = [...records, rec(level.id)];
    last = level.id;
  }
  assert.equal(seen.size, total);
  const again = pickWalk(records, 9, 'big-lamp', last);
  assert.equal(again.mirrored, true);
  assert.notEqual(again.level.id, last);
  assert.ok(pickWalk([], 1, 'boat', null).level, 'an idea not open yet falls back to any stroll');
});

test('listening where nothing hides says so, and points to a level that can have one', () => {
  assert.match(noSparkText(levelById('d01-2'), false), /ไม่มีแสงจิ๋ว.*ลานอื่นของวันนี้/);
  assert.match(noSparkText(levelById('d01-2'), true), /พบแล้ว/);
  assert.match(noSparkText(levelById('w001'), false), /ลานเดินเล่นไม่มี/);
  assert.match(noSparkText(levelById('s1'), false), /ลานลับไม่มี/);
});

test('a promise is kept per person and survives broken storage', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) };
  keepPromise('a', 3);
  keepPromise('a', 5);
  keepPromise('a', 3);
  assert.deepEqual(readPromises('a').sort(), [3, 5]);
  assert.deepEqual(readPromises('b'), []);
  store.set('dhammayatra_court_promises_v1:b', '{"x":1}');
  assert.deepEqual(readPromises('b'), []);
  globalThis.localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  keepPromise('a', 9);
  assert.deepEqual(readPromises('a'), []);
});

test('a stroll tagged as thinking sits in its own group, wherever its pieces came from', () => {
  const stroll = openWalks(31)[0];
  assert.equal(ideaOf({ ...stroll, think: true }), 'think');
  assert.notEqual(ideaOf({ ...stroll, think: undefined }), 'think');
  const ideas = walkGroups([], 31).map((g) => g.idea);
  assert.ok(!ideas.includes('think') || ideas.at(-1) === 'think');
});

test('the group line counts the stroll just finished once, before and after it is saved', () => {
  const stroll = openWalks(9)[0];
  const before = groupAfter([], 9, stroll);
  assert.equal(before.walked, 1);
  assert.equal(groupAfter([rec(stroll.id, 2)], 9, stroll).walked, 1);
  assert.equal(before.idea, ideaOf(stroll));
});

test('extra goals are counted only once they can be seen', () => {
  const state = (records) => ({ records, openThrough: 31 });
  assert.deepEqual(sideCount(state([rec('d02-3', 2)])), { done: 0, waiting: null });
  assert.deepEqual(sideCount(state([rec('d04-2'), rec('d02-3')])), { done: 0, waiting: 2 });
  assert.deepEqual(sideCount(state([rec('d04-2'), { ...rec('d02-3'), side: true }])), { done: 1, waiting: 4 });
});

test('the phone is asked to turn only when a court cannot show every row sideways', () => {
  assert.match(turnQuery(6, false), /max-height: 295px/);
  assert.match(turnQuery(7, false), /max-height: 343px/);
  assert.match(turnQuery(8, true), /max-height: 447px/);
});
