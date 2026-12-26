import test from 'node:test';
import assert from 'node:assert/strict';
import { fullDays, leafOf, marksOfDay } from '../src/game/hub/marks.ts';
import { levelsOfDay, lightFootTarget } from '../src/game/progress.ts';

const best = (level, more = {}) => ({ levelId: level.id, light: 3, spark: false, petalsLeft: Number.isFinite(lightFootTarget(level)) ? lightFootTarget(level) : 0, side: !!level.side, ...more });

test('A day with no court at three lights shows no replay marks', () => {
  assert.equal(marksOfDay({ records: [] }, 1), null);
  assert.equal(marksOfDay({ records: [best(levelsOfDay(1)[0], { light: 2, side: false })] }, 1), null);
});

test('The day is complete only with every light, the spark, every light step and every butterfly', () => {
  for (const day of [1, 3, 15, 30]) {
    const all = levelsOfDay(day).map((l, i) => best(l, { spark: i === 0 }));
    const m = marksOfDay({ records: all }, day);
    assert.equal(m.full, true, `day ${day}`);
    assert.equal(m.again, null);
    assert.equal(fullDays({ records: all, openThrough: 31 }), 1);
    assert.equal(marksOfDay({ records: all.map((r) => ({ ...r, spark: false })) }, day).full, false);
  }
});

test('The one replay it suggests follows court order, butterfly before a lighter walk in the same court; petal courts never ask for a lighter walk', () => {
  const [a, b, c] = levelsOfDay(1);
  assert.ok(b.side);
  assert.deepEqual(marksOfDay({ records: [best(a), best(b, { side: false, petalsLeft: 0 }), best(c, { petalsLeft: 0 })] }, 1).again, { level: b, why: 'side' });
  assert.deepEqual(marksOfDay({ records: [best(a, { petalsLeft: 0 }), best(b), best(c)] }, 1).again, { level: a, why: 'leaf' });
  const cover = levelsOfDay(3)[0];
  assert.equal(leafOf(cover, best(cover)), null);
  assert.equal(marksOfDay({ records: [best(cover)] }, 3).leaf.total, 0);
});
