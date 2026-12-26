import test from 'node:test';
import assert from 'node:assert/strict';
import { minigameForDate, bangkokToday, MINIGAMES } from '../src/lib/minigames.ts';
import { CALL_MS, LAMP_COUNT, MAX_CALLING, lightLamp, litCount, newCourt, stepCourt } from '../src/lib/lampCourt.ts';

const calling = (court) => court.flatMap((lamp, i) => (lamp.kind === 'calling' ? [i] : []));

test('Mini-game changes by date: marigold until 7 Jan, lamps from 8 Jan 2027', () => {
  assert.equal(minigameForDate('2026-12-23'), 'marigold');
  assert.equal(minigameForDate('2027-01-01'), 'marigold');
  assert.equal(minigameForDate('2027-01-07'), 'marigold');
  assert.equal(minigameForDate('2027-01-08'), 'lamps');
  assert.equal(minigameForDate('2027-01-14'), 'lamps');
  assert.equal(minigameForDate('2027-01-31'), 'lamps');
  assert.equal(bangkokToday(Date.parse('2027-01-07T16:59:59Z')), '2027-01-07');
  assert.equal(bangkokToday(Date.parse('2027-01-07T17:00:00Z')), '2027-01-08');
});

test('Each mini-game keeps its own best score, and the first game keeps its existing key', () => {
  const keys = Object.values(MINIGAMES).map((game) => game.bestScoreKey);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(MINIGAMES.marigold.bestScoreKey, 'dhammayatra_minigame_best_v1');
});

test('Lamp court: two lamps call at once, only calling lamps light, a full court can always be completed', () => {
  let { court, missed } = stepCourt(newCourt(), 0);
  assert.equal(missed, false);
  assert.equal(calling(court).length, MAX_CALLING);

  const idleIndex = court.findIndex((lamp) => lamp.kind === 'idle');
  assert.equal(lightLamp(court, idleIndex), null);

  let now = 0;
  for (let taps = 1; taps <= LAMP_COUNT; taps += 1) {
    const [target] = calling(court);
    court = lightLamp(court, target);
    assert.equal(lightLamp(court, target), null);
    assert.equal(litCount(court), taps);
    now += 100;
    court = stepCourt(court, now).court;
  }
  assert.equal(litCount(court), LAMP_COUNT);
  assert.equal(stepCourt(court, now + CALL_MS * 2).court, court);
});

test('Lamp court: an expired call moves to other lamps and never puts out a lit lamp', () => {
  let { court } = stepCourt(newCourt(), 0);
  const [first, second] = calling(court);
  court = lightLamp(court, first);
  const next = stepCourt(court, CALL_MS);
  assert.equal(next.missed, true);
  assert.equal(next.court[first].kind, 'lit');
  assert.equal(next.court[second].kind, 'idle');
  assert.equal(calling(next.court).length, MAX_CALLING);

  // เหลือดวงเดียว: หมดเวลาแล้วต้องเรียกดวงเดิมซ้ำ ไม่ค้าง
  const almost = newCourt().map((_, i) => (i === 0 ? { kind: 'calling', until: 10 } : { kind: 'lit' }));
  const again = stepCourt(almost, 10);
  assert.deepEqual(calling(again.court), [0]);
});
