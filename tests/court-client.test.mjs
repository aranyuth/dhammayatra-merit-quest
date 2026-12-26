import test from 'node:test';
import assert from 'node:assert/strict';
import { claimGuestPlay, flushQueue, isStale, onQueue, postClear, readGuestPlay, saveGuestPlay } from '../src/game/api.ts';
import { RETRY_S, startCourier } from '../src/game/courier.ts';
import { pledgeDue, readDraft, readPledge, saveDraft, writePledge } from '../src/game/draft.ts';
import { createCourtSound } from '../src/game/audio.ts';
import { levelById } from '../src/game/progress.ts';

const store = new Map();
let storageBroken = false;
const guard = () => {
  if (storageBroken) throw new Error('blocked');
};
globalThis.localStorage = {
  getItem: (k) => (guard(), store.get(k) ?? null),
  setItem: (k, v) => (guard(), void store.set(k, String(v))),
  removeItem: (k) => (guard(), void store.delete(k)),
};

/** 'ok' | 'offline' | ตัวเลข status */
let net = 'ok';
const received = [];
globalThis.fetch = async (_url, init) => {
  if (net === 'offline') throw new TypeError('network');
  if (net !== 'ok') return { ok: false, status: net, json: async () => ({}) };
  const req = JSON.parse(init.body);
  received.push(req);
  const record = { levelId: req.levelId, light: 1, spark: false, petalsLeft: -1 };
  return { ok: true, status: 200, json: async () => ({ ok: true, record, before: null, earned: 2, totalMerit: 100 }) };
};

const QUEUE = 'dhammayatra_court_queue_v1';
const queue = () => JSON.parse(store.get(QUEUE) ?? '[]');
const level = levelById('d01-1');
const req = (volunteerId = 'v1') => ({ volunteerId, levelId: level.id, play: level.solution });

test('A successful clear returns the server answer and queues nothing', async () => {
  net = 'ok';
  const res = await postClear(req());
  assert.equal(res.earned, 2);
  assert.equal(res.queued, undefined);
  assert.equal(queue().length, 0);
});

test('Offline or 5xx queues the play, and it is sent when the network returns', async () => {
  net = 'offline';
  const res = await postClear(req('v2'));
  assert.equal(res.queued, true);
  assert.equal(res.earned, 0);
  assert.equal(res.record.light, 3);
  net = 503;
  await postClear({ ...req('v2'), levelId: 't1', play: levelById('t1').solution });
  assert.equal(queue().length, 2);
  assert.deepEqual(await flushQueue('v2'), { sent: [], left: 2 });

  net = 'ok';
  received.length = 0;
  const [a, b] = await Promise.all([flushQueue('v2'), flushQueue('v2')]);
  assert.equal(a.sent.length, 2);
  assert.equal(b, a);
  assert.equal(received.length, 2);
  assert.equal(queue().length, 0);
});

test('4xx is never queued, and a queued play that gets 422 is dropped', async () => {
  net = 422;
  await assert.rejects(postClear(req('v3')));
  assert.equal(queue().length, 0);
  net = 'offline';
  await postClear(req('v3'));
  net = 422;
  assert.deepEqual(await flushQueue('v3'), { sent: [], left: 0 });
  assert.equal(queue().length, 0);
});

test('The queue holds at most 40 plays and one volunteer does not flush another', async () => {
  store.set(QUEUE, JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ ...req(`old${i}`) }))));
  net = 'offline';
  await postClear(req('v4'));
  assert.equal(queue().length, 40);
  assert.equal(queue().at(-1).volunteerId, 'v4');
  net = 'ok';
  await flushQueue('v4');
  assert.equal(queue().length, 39);
  store.delete(QUEUE);
});

test('With storage blocked nothing throws and the play is still kept for this session', async () => {
  storageBroken = true;
  net = 'offline';
  const res = await postClear(req('v5'));
  assert.equal(res.queued, true);
  net = 'ok';
  assert.equal((await flushQueue('v5')).sent.length, 1);
  saveGuestPlay(level.solution);
  assert.deepEqual(readGuestPlay(), level.solution);
  storageBroken = false;
});

test('The guest play moves into the account once', async () => {
  saveGuestPlay(levelById('t1').solution);
  net = 'ok';
  received.length = 0;
  const res = await claimGuestPlay('v6');
  assert.equal(res.ok, true);
  assert.equal(received[0].levelId, 't1');
  assert.equal(readGuestPlay(), null);
  assert.equal(await claimGuestPlay('v6'), null);
});

const playAll = (sound) => {
  sound.setMuted(false);
  sound.ambience('dawn', 0.5);
  sound.step(3);
  sound.light(6, 90);
  sound.bigLight(0);
  sound.friend(2);
  sound.basket();
  sound.table(3);
  sound.boat();
  sound.spare();
  sound.undo();
  sound.blocked();
  const stop = sound.holdStart();
  stop();
  stop();
  sound.wave(13);
  sound.spark();
  sound.finish(3);
  sound.ambience(null);
  sound.setMuted(true);
};

test('Every court sound is safe to call without any AudioContext', () => {
  assert.doesNotThrow(() => playAll(createCourtSound()));
});

test('Playing 100 times in a row leaves no audio nodes behind, and nothing opens before a touch', () => {
  let live = 0;
  let contexts = 0;
  const playing = new Set();
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (extra) => {
    live += 1;
    return { connect() {}, disconnect: () => void (live -= 1), ...extra };
  };
  class FakeContext {
    constructor() {
      contexts += 1;
    }
    state = 'running';
    currentTime = 0;
    destination = {};
    createGain = () => node({ gain: param() });
    createDynamicsCompressor = () => node({ threshold: param(), ratio: param() });
    createOscillator = () => {
      const osc = node({ frequency: param(), start() {}, stop: () => void playing.add(osc) });
      return osc;
    };
  }
  const listeners = {};
  globalThis.window = { AudioContext: FakeContext, addEventListener: (name, fn) => (listeners[name] = fn) };
  const end = () => {
    playing.forEach((osc) => osc.onended?.());
    playing.clear();
  };

  const sound = createCourtSound();
  sound.step(1);
  assert.equal(contexts, 0);
  listeners.pointerdown();
  assert.equal(contexts, 1);

  const base = live;
  for (let i = 0; i < 100; i += 1) sound.light(i % 8, 0);
  assert.ok(live - base <= 80, `capped voices, got ${live - base} nodes`);
  end();
  assert.equal(live, base);
  for (let i = 0; i < 100; i += 1) {
    playAll(sound);
    end();
  }
  assert.equal(live, base);
  delete globalThis.window;
});

test('After a successful clear the waiting plays of the same volunteer are sent too', async () => {
  net = 'offline';
  await postClear(req('v7'));
  assert.equal(queue().length, 1);
  net = 'ok';
  received.length = 0;
  await postClear({ ...req('v7'), levelId: 't1', play: levelById('t1').solution });
  await flushQueue('v7');
  assert.deepEqual(received.map((r) => r.levelId).sort(), ['d01-1', 't1']);
  assert.equal(queue().length, 0);
});

test('Loaded state goes stale after a minute or when the Thai date changes', () => {
  const noon = Date.parse('2027-01-08T12:00:00+07:00');
  assert.equal(isStale(noon, noon + 59_000), false);
  assert.equal(isStale(noon, noon + 61_000), true);
  const late = Date.parse('2027-01-08T23:59:50+07:00');
  assert.equal(isStale(late, late + 5_000), false);
  assert.equal(isStale(late, late + 15_000), true);
  assert.equal(isStale(0, noon), true);
});

test('A half-played level comes back, and bad, old or finished drafts are ignored', () => {
  const DRAFT = 'dhammayatra_court_draft_v1';
  const now = Date.now();
  const t1 = levelById('t1');
  const half = { path: t1.solution.path.slice(0, 4), stills: [], spares: [] };
  saveDraft('v1', t1, false, half, now);
  assert.deepEqual(readDraft('v1', t1, false, 0, now + 1000), half);
  assert.equal(readDraft('v2', t1, false, 0, now), null);
  assert.equal(readDraft('v1', t1, true, 0, now), null);
  assert.equal(readDraft('v1', t1, false, 0, now + 49 * 3600_000), null);
  saveDraft('v1', t1, false, t1.solution, now);
  assert.equal(readDraft('v1', t1, false, 0, now), null);
  saveDraft('v1', t1, false, { path: [15, 3], stills: [], spares: [] }, now);
  assert.equal(readDraft('v1', t1, false, 0, now), null);
  for (const junk of ['{', '7', '[null,{"key":"v1:t1","at":1e15,"play":{"path":"x"}}]']) {
    store.set(DRAFT, junk);
    assert.equal(readDraft('v1', t1, false, 0, now), null);
  }
  store.delete(DRAFT);
  for (let i = 0; i < 7; i += 1) saveDraft(`p${i}`, t1, false, half, now + i);
  assert.equal(JSON.parse(store.get(DRAFT)).length, 5);
  assert.equal(readDraft('p1', t1, false, 0, now + 9), null);
  saveDraft('p6', t1, false, null, now);
  assert.equal(readDraft('p6', t1, false, 0, now), null);
  store.delete(DRAFT);
});

test('A promise is asked about after 30 minutes, and stays quiet for the rest of the day', () => {
  const at = Date.parse('2027-01-08T09:00:00+07:00');
  const pledge = { day: 8, order: 1, at };
  writePledge('v1', pledge);
  assert.deepEqual(readPledge('v1'), pledge);
  assert.equal(readPledge('v2'), null);
  assert.equal(pledgeDue(pledge, at + 29 * 60_000), false);
  assert.equal(pledgeDue(pledge, at + 30 * 60_000), true);
  const quiet = { ...pledge, quietOn: '2027-01-08' };
  assert.equal(pledgeDue(quiet, at + 3600_000), false);
  assert.equal(pledgeDue(quiet, at + 24 * 3600_000), true);
  writePledge('v1', null);
  assert.equal(readPledge('v1'), null);
});

/* ---------- เหตุผลของแสง การหาแสงจิ๋ว และคำบนจอ ---------- */

const { reasonsOf } = await import('../src/game/screen/reasons.ts');
const { hear, heatAt, narrowed, sparkText, distanceToSpark } = await import('../src/game/screen/spark.ts');
const { missionName, whole } = await import('../src/game/screen/words.ts');
const rules = await import('../src/game/engine/rules.ts');
const { LEVELS: ALL_LEVELS } = await import('../src/game/content/levels.ts');

test('แผ่นผล: จำนวนแสงบนเหตุผลตรงกับที่กติกานับ และไม่มีสองข้อที่ติดพร้อมกันเสมอ', () => {
  for (const level of ALL_LEVELS) {
    const start = rules.stateOf(level, rules.newPlay(level), 0);
    const end = rules.stateOf(level, level.solution, 0);
    for (const state of [start, end]) {
      const result = { ...rules.resultOf(level, state), gate: true };
      const light = 1 + (result.main ? 1 : 0) + (result.extra ? 1 : 0);
      const rows = reasonsOf(level, rules.goalsOf(level, state), result);
      assert.equal(rows.reduce((n, r) => n + r.lights, 0), 3, level.id);
      assert.equal(rows.reduce((n, r) => n + (r.won ? r.lights : 0), 0), light, level.id);
      assert.equal(new Set(rows.map((r) => r.text)).size, rows.length, level.id);
    }
    const asksThird = level.kind === 'cover' || level.rows.join('').includes('F');
    assert.equal(reasonsOf(level, rules.goalsOf(level, end), rules.resultOf(level, end)).length, asksThird ? 3 : 2, level.id);
  }
});

test('แสงจิ๋ว: คำบอกทิศตรงกับที่ซ่อนจริงทุกลาน และแคบลงเรื่อย ๆ', () => {
  for (const level of ALL_LEVELS.filter((l) => l.secret !== undefined)) {
    const w = level.rows[0].length;
    const row = Math.floor(level.secret / w);
    const mid = (level.rows.length - 1) / 2;
    assert.match(narrowed(level, 2), row < mid ? /ครึ่งบน/ : row > mid ? /ครึ่งล่าง/ : /แถวกลาง/, level.id);
    assert.ok(narrowed(level, 3).startsWith(narrowed(level, 2)), level.id);
    assert.ok(narrowed(level, 4).startsWith(`อยู่แถวที่ ${row + 1} จากบน`), level.id);
    assert.equal(narrowed(level, 9), narrowed(level, 4));
    const found = { ...rules.stateOf(level, rules.newPlay(level), 0), secretFound: true };
    assert.equal(distanceToSpark(level, found), null);
  }
});

test('แสงจิ๋ว: ใกล้ขึ้น ไกลออกไป และหยุดซ้ำที่เดิมไม่นับเพิ่ม', () => {
  const level = ALL_LEVELS.find((l) => l.id === 'd01-1');
  let heard = hear([], { cell: 1, d: 25 });
  assert.match(sparkText(level, heard), /^เงียบ/);
  heard = hear(heard, { cell: 1, d: 25 });
  assert.equal(heard.length, 1);
  heard = hear(heard, { cell: 6, d: 10 });
  assert.match(sparkText(level, heard), /^ใกล้ขึ้นแล้ว/);
  heard = hear(heard, { cell: 2, d: 20 });
  assert.match(sparkText(level, heard), /^ไกลออกไป/);
  assert.deepEqual([8, 9, 18, 19].map(heatAt), [3, 2, 2, 1]);
});

test('ชื่อภารกิจ: ไม่บอกวันซ้ำ และคำไม่ถูกตัดกลาง', () => {
  assert.equal(missionName('ยิ้มทักทายและอนุโมทนาบุญ 5 ท่าน (วันที่ 1)'), 'ยิ้มทักทายและอนุโมทนาบุญ 5 ท่าน');
  assert.equal(missionName('ภารกิจประจำจุด: บูชาข้าวพระ, กิจกรรมปีใหม่'), 'บูชาข้าวพระ, กิจกรรมปีใหม่');
  assert.equal(missionName('ด่านบอสวันที่ 31: กัลยาณมิตรนำบุญ'), 'กัลยาณมิตรนำบุญ');
  assert.equal(whole('กับ 5 ท่าน'), 'กับ 5\u00a0ท่าน');
  assert.equal(whole('พาสปอร์ตบุญ'), 'พาส\u2060ปอร์ต\u2060บุญ');
  assert.equal(whole('พาสปอร์ตบุญ').replaceAll('\u2060', ''), 'พาสปอร์ตบุญ');
});

/* ---------- คนส่งของ ---------- */

const tick = async () => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};

test('The courier sends a queued play by itself, waits longer after each failure, and stops when the queue is empty', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const realFetch = globalThis.fetch;
  let tries = 0;
  globalThis.fetch = (...a) => ((tries += 1), realFetch(...a));
  const courier = startCourier('v8');
  const seen = [];
  const off = onQueue((e) => seen.push(e.type === 'answered' ? [e.req.levelId, !!e.res] : e.type));
  try {
    net = 'offline';
    await postClear(req('v8'));
    assert.equal(tries, 1);
    // เร็วสุดที่จะลองคือ 4 วินาทีลบส่วนเหลื่อม แล้วห่างขึ้นทุกครั้ง
    t.mock.timers.tick(3_000);
    await tick();
    assert.equal(tries, 1);
    for (const [i, s] of [...RETRY_S, 60].entries()) {
      t.mock.timers.tick(s * 1200);
      await tick();
      assert.equal(tries, i + 2);
    }
    assert.equal(queue().length, 1);
    // เซิร์ฟเวอร์กลับมาโดยไม่มีเหตุการณ์ online เลย
    net = 'ok';
    t.mock.timers.tick(72_000);
    await tick();
    assert.equal(queue().length, 0);
    assert.deepEqual(seen.at(-2), ['d01-1', true]);
    assert.equal(seen.at(-1), 'flushed');
    const done = tries;
    t.mock.timers.tick(600_000);
    await tick();
    assert.equal(tries, done);
  } finally {
    off();
    courier.stop();
    globalThis.fetch = realFetch;
  }
});

test('Poking the courier many times at once sends each play once, and a play queued meanwhile is not lost', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const realFetch = globalThis.fetch;
  const courier = startCourier('v9');
  try {
    net = 'offline';
    await postClear(req('v9'));
    net = 'ok';
    received.length = 0;
    let open;
    const gate = new Promise((r) => (open = r));
    globalThis.fetch = async (...a) => {
      await gate;
      return realFetch(...a);
    };
    courier.poke();
    courier.poke();
    courier.poke();
    await tick();
    globalThis.fetch = async () => {
      throw new TypeError('network');
    };
    await postClear({ ...req('v9'), levelId: 't1', play: levelById('t1').solution });
    globalThis.fetch = realFetch;
    open();
    await tick();
    assert.deepEqual(received.map((r) => r.levelId), ['d01-1']);
    assert.deepEqual(queue().map((q) => q.levelId), ['t1']);
    t.mock.timers.tick(5_000);
    await tick();
    assert.deepEqual(received.map((r) => r.levelId), ['d01-1', 't1']);
    assert.equal(queue().length, 0);
  } finally {
    courier.stop();
    globalThis.fetch = realFetch;
  }
});

test('A 4xx page from something in between keeps the play, our own 4xx drops it', async () => {
  const realFetch = globalThis.fetch;
  net = 'offline';
  await postClear(req('v10'));
  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => JSON.parse('<html>') });
  assert.deepEqual(await flushQueue('v10'), { sent: [], left: 1 });
  globalThis.fetch = realFetch;
  net = 403;
  assert.deepEqual(await flushQueue('v10'), { sent: [], left: 0 });
});
