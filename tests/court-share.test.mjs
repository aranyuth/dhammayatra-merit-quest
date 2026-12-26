import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';
import { judge } from '../src/game/engine/rules.ts';
import {
  MAKE_FROM_DAY, MIN_LAMPS, FEW_CHANGES, TEMPLATES, TOOLS, VEIL_FROM, advise, changesFrom, enrich, dayNeeded, findAnswer, flowersOn, lampCount, petalsFor, rowsOk, shortest, templatesOn, toLevel, tooEasy, toolsOn,
  troubleCell, withCell,
} from '../src/game/make/court.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** ลานพื้นฐาน: หยุดที่บัวแล้วโคมสองข้างติด อีกดวงติดตอนเดินผ่าน */
const ROWS = ['..G..', '.#.#.', 'L.O.L', '.#.#.', '...L.', '..S..'];
const PLAY = findAnswer(ROWS);
/** ผังต่างกันสี่แบบ จากลานพื้นฐานเดียวกัน */
const VARIANTS = [ROWS, withCell(ROWS, 0, '#'), withCell(ROWS, 4, '#'), withCell(ROWS, 25, '#'), withCell(ROWS, 29, '#'), withCell(withCell(ROWS, 0, '#'), 4, '#'), withCell(withCell(ROWS, 25, '#'), 29, '#')];
const other = (i) => ({ rows: VARIANTS[i], play: findAnswer(VARIANTS[i]) });
let slips = 0;
const newReceipt = () => `receipt-of-a-test-device-${(slips += 1)}`;

async function setup(t, { today = '2027-01-05', ...options } = {}) {
  const clock = { today };
  const db = createLocalSqliteAdapter(':memory:');
  t.after(() => db.close());
  initializeDatabase(db, rootDir);
  const app = createApp(() => db, { getTodayDate: () => clock.today, gameLab: false, ...options });
  const send = async (url, body) => {
    const res = await app.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const enter = async (displayName) => (await send('/api/auth/enter', { displayName, pinCode: '1212', teamName: 'แผนกทดสอบ' })).body.volunteer.id;
  const api = {
    give: async (id, extra = {}) => {
      const receipt = newReceipt();
      return { receipt, ...(await send('/api/court/share', { volunteerId: id, rows: ROWS, play: PLAY, receipt, ...extra })) };
    },
    mine: async (...receipts) => (await send('/api/court/share/mine', { receipts })).body.courts,
    draw: (id, extra = {}) => send('/api/court/share/draw', { volunteerId: id, ...extra }),
    walk: (id, courtId, play = PLAY) => send('/api/court/share/walk', { volunteerId: id, courtId, play }),
    sadhu: (id, courtId, flower) => send('/api/court/share/sadhu', { volunteerId: id, courtId, flower }),
    skip: (id, courtId) => send('/api/court/share/skip', { volunteerId: id, courtId }),
    state: async (id, query = '') => (await app.request(`/api/court/share?volunteerId=${id}${query}`)).json(),
  };
  return { db, app, clock, enter, ...api };
}

const people = async (enter, n, tag) => {
  const ids = [];
  for (let i = 0; i < n; i += 1) ids.push(await enter(`${tag} ${i}`));
  return ids;
};

test('Templates are half prepared, solvable, never trivial, and open with their pieces', () => {
  for (const { name, rows, veil } of TEMPLATES) {
    assert.ok(findAnswer(rows), name);
    assert.ok(!tooEasy(rows), `${name} is too easy`);
    assert.ok(lampCount(rows) < MIN_LAMPS, `${name} leaves nothing to place`);
    assert.ok(!rowsOk(rows, 31), `${name} could be given untouched`);
    // วางโคมตรงช่องที่แนะนำดวงเดียว ก็เป็นลานที่ให้เพื่อนได้
    const tip = advise(rows);
    assert.equal(tip?.ch, 'L', name);
    let next = rows;
    for (let i = lampCount(rows); i < MIN_LAMPS; i += 1) next = withCell(next, advise(next).cell, 'L');
    assert.ok(rowsOk(next, dayNeeded(rows, veil)) && findAnswer(next) && !tooEasy(next), name);
  }
  assert.equal(templatesOn(MAKE_FROM_DAY).length, 4);
  assert.equal(templatesOn(31).length, TEMPLATES.length);
});

test('Tools arrive on the day they are taught', () => {
  assert.equal(toolsOn(3).length, 0);
  assert.equal(toolsOn(4).map((x) => x.ch).join(''), 'L#OF');
  assert.equal(toolsOn(31).length, TOOLS.length);
  for (const tool of TOOLS.slice(4)) {
    assert.ok(!toolsOn(tool.from - 1).includes(tool) && toolsOn(tool.from).includes(tool), tool.name);
  }
});

test('Budget is the smallest that fits the author walk plus two, baskets included', () => {
  const petals = petalsFor(ROWS, PLAY);
  assert.equal(petals, PLAY.path.length - 1 + 2);
  // เดินผ่านพานได้กลีบเพิ่ม งบตั้งต้นจึงน้อยลง และทางของคนจัดยังเดินได้เสมอ
  const withBasket = withCell(ROWS, 22, 'B');
  const proof = findAnswer(withBasket);
  const budget = petalsFor(withBasket, proof);
  assert.ok(budget < proof.path.length - 1 + 2);
  assert.ok(judge(toLevel('x', withBasket, budget - 2), proof).ok);
  assert.ok(!judge(toLevel('x', withBasket, budget - 3), proof).ok);
});

test('Kind warnings: a straight walk is too easy, an unreachable lamp is pointed out', () => {
  assert.equal(tooEasy(['..G..', '.L.L.', '.....', '.L...', '.....', '..S..']), true);
  assert.equal(tooEasy(ROWS), false);
  const walled = ['#L#.G', '##...', '..L..', '..L..', '.....', 'S....'];
  assert.equal(findAnswer(walled), null);
  assert.equal(troubleCell(walled), 1);
});

test('One piece of advice turns a straight walk into a real court', () => {
  const plain = ['..G..', '.L.L.', '.....', '.L...', '.....', '..S..'];
  const tip = advise(plain);
  const next = withCell(plain, tip.cell, tip.ch);
  assert.ok(rowsOk(next, MAKE_FROM_DAY) && !tooEasy(next) && findAnswer(next));
  assert.equal(advise(plain, () => true), null, 'an old phone may run out of time');
});

test('Boat, tables, buddy, water: rules of the board, and the answer finder crosses by boat', () => {
  const boat = ['..P.G', '~~L~~', '..L..', '.#O#.', 'P...L', '..S..'];
  assert.ok(rowsOk(boat, 17) && !rowsOk(boat, 16));
  assert.ok(findAnswer(boat).path.includes(20) && !tooEasy(boat));
  assert.ok(!rowsOk(withCell(boat, 20, '.'), 31), 'one pier alone');
  // ลงเรือตรงไปซุ้มก็ครบ ยังนับว่าง่ายเกินไป
  assert.ok(tooEasy(['LP.G.', '~~~L~', '~~~~~', '.....', '.LP..', '..S..']));
  const base = ['..G..', '#...#', '....L', '.L#..', 'L....', '..S..'];
  const one = withCell(base, 10, '1');
  const two = withCell(one, 0, '1');
  assert.deepEqual([one[2][0], two[0][0]], ['1', '2'], 'tables number themselves');
  assert.equal(withCell(two, 10, '.')[0][0], '1', 'and close the gap');
  assert.ok(rowsOk(two, 6) && !rowsOk(two, 5));
  assert.ok(!rowsOk([two[0].replace('2', '3'), ...two.slice(1)], 31), 'no table 2');
  assert.ok(!rowsOk(withCell(withCell(ROWS, 0, 'T'), 4, 'T'), 31), 'one buddy');
});

test('The straight walk that wins cannot be given, by the server too', async (t) => {
  const { db, enter, give } = await setup(t);
  const a = await enter('ผู้จัด');
  const rows = ['..G..', '.L.L.', '.....', '.L...', '.....', '..S..'];
  const res = await give(a, { rows, play: findAnswer(rows) });
  assert.deepEqual([res.status, res.body.reason], [422, 'easy']);
  assert.match(res.body.error, /เติมของอีกสักชิ้น/);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_shares').get().n, 0);
});

test('A gives, B walks, says sadhu and leaves a flower; A sees it by receipt and nobody earns merit', async (t) => {
  const { db, enter, give, mine, draw, walk, sadhu, state } = await setup(t);
  const [a, b, c, d] = await people(enter, 4, 'คนเดิน');
  assert.deepEqual(await state(b), { open: true, waiting: 0, none: true });
  const { status, receipt } = await give(a);
  assert.equal(status, 200);
  assert.deepEqual(await state(b), { open: true, waiting: 1, none: false });
  assert.equal((await state(a)).waiting, 0, 'own court is never offered');
  const none = { marigold: 0, lotus: 0, jasmine: 0 };
  assert.deepEqual(await mine(receipt), [{ receipt, today: true, rows: ROWS, veil: false, walks: 0, sadhus: 0, flowers: none, glow: null, hidden: false }]);

  const { courts } = (await draw(b)).body;
  assert.equal(courts.length, 1);
  assert.deepEqual(courts[0].rows, ROWS);
  assert.equal(courts[0].petals, petalsFor(ROWS, PLAY));
  const id = courts[0].id;
  assert.equal((await sadhu(b, id, 'lotus')).status, 409, 'walk first');
  assert.equal((await walk(b, id)).body.light, 3);
  assert.equal((await state(b)).waiting, 0, 'a walked court leaves the count');
  for (const flower of ['สวัสดี', 'rose', 1, '']) assert.equal((await sadhu(b, id, flower)).status, 400);
  for (const flower of [undefined, 'lotus', 'jasmine']) {
    assert.equal((await walk(b, id)).status, 200);
    assert.equal((await sadhu(b, id, flower)).status, 200);
  }
  const [seen] = await mine(receipt);
  assert.deepEqual([seen.walks, seen.sadhus, seen.flowers, seen.glow], [1, 1, { ...none, lotus: 1 }, null], 'repeats count once, the first flower stays');

  // แสงบนทางขึ้นเมื่อเดินครบสามคน ช่องที่เดินคนเดียวไม่บอก
  await draw(c);
  await walk(c, id);
  assert.equal((await mine(receipt))[0].glow, null, 'two is not enough');
  await draw(d);
  assert.equal((await walk(d, id, { path: [27, 26, 21, 22, 17, 12, 7, 2], stills: [] })).status, 200);
  const [{ glow, walks }] = await mine(receipt);
  assert.equal(walks, 3);
  assert.deepEqual(glow.flatMap((n, i) => (n ? [i] : [])), [7, 12, 17, 22]);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM joy_reward_events').get().n, 0);
});

test('Receipts: only the device that gave can open them, and a lost answer can be sent again', async (t) => {
  const { db, app, enter, give, mine } = await setup(t);
  const [a, b] = await people(enter, 2, 'คน');
  const { receipt } = await give(a);
  assert.ok(!JSON.stringify(db.raw.prepare('SELECT * FROM court_share_receipts').all()).includes(receipt), 'only the hash is kept');
  assert.equal((await give(a, { receipt })).status, 200, 'same device, same court');
  assert.equal((await give(a, { receipt, ...other(1) })).status, 409);
  assert.equal((await give(a)).status, 409);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_shares').get().n, 1);
  assert.equal((await give(b, { receipt: 'short' })).status, 400);
  // ใบรับของคนอื่นใช้ซ้ำไม่ได้ และไม่เปลี่ยนเจ้าของ
  await give(b, { receipt, ...other(1) });
  assert.deepEqual((await mine(receipt)).map((x) => x.rows), [ROWS]);
  assert.deepEqual(await mine(newReceipt()), []);
  assert.deepEqual(await mine(), []);
  const ask = async (body) => (await app.request('/api/court/share/mine', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status;
  assert.deepEqual([await ask({}), await ask({ receipts: [1] }), await ask({ receipts: Array(41).fill(receipt) }), await ask({ receipts: ["' OR 1=1 --                "] })], [400, 400, 400, 400]);
  db.exec('UPDATE court_shares SET hidden = 1');
  assert.equal((await mine(receipt))[0].hidden, true);
});

test('One court a day, also when two devices send together; tomorrow opens again', async (t) => {
  const { db, clock, enter, give, mine } = await setup(t);
  const a = await enter('ผู้จัด');
  const both = await Promise.all([give(a), give(a)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal(both.find((r) => r.status === 409).body.reason, 'today');
  clock.today = '2027-01-06';
  const first = both.find((r) => r.status === 200).receipt;
  assert.equal((await mine(first))[0].today, false);
  const second = await give(a);
  assert.equal(second.status, 200);
  assert.deepEqual((await mine(first, second.receipt)).map((x) => x.today), [true, false], 'newest first');
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_share_receipts').get().n, 2);
});

test('At most three courts a day, fewest walks first, the same set on every draw', async (t) => {
  const { db, clock, enter, give, draw, walk, skip, state } = await setup(t);
  const authors = await people(enter, 6, 'ผู้จัด');
  for (const [i, id] of authors.entries()) await give(id, other(i));
  db.exec("UPDATE court_shares SET walks = 5 WHERE author_id IN (SELECT author_id FROM court_shares ORDER BY id LIMIT 3)");
  const b = await enter('คนเดิน');
  const [one, two] = await Promise.all([draw(b), draw(b)]);
  assert.ok(one.body.courts.length <= 3 && two.body.courts.length <= 3);
  const ids = (await draw(b)).body.courts.map((x) => x.id);
  assert.equal(ids.length, 3);
  const walks = db.raw.prepare('SELECT id, walks FROM court_shares').all();
  assert.ok(ids.every((id) => walks.find((w) => w.id === id).walks === 0), 'least walked first');

  await walk(b, ids[0]);
  await skip(b, ids[1]);
  assert.deepEqual((await draw(b)).body.courts.map((x) => x.id), [ids[2]]);
  assert.equal((await state(b)).waiting, 1);
  assert.equal(db.raw.prepare('SELECT walks FROM court_shares WHERE id = ?').get(ids[1]).walks, 0, 'a skip is not a walk');

  // วันรุ่งขึ้น: ที่ค้างไว้กลับมาได้ ที่เดินหรือข้ามแล้วไม่กลับมา
  clock.today = '2027-01-06';
  const next = (await draw(b)).body.courts.map((x) => x.id);
  assert.equal(next.length, 3);
  assert.ok(next.includes(ids[2]) && !next.includes(ids[0]) && !next.includes(ids[1]));
});

test('Received courts: no copy of a board walked before or made by yourself, and easy ones mixed with hard ones', async (t) => {
  const { clock, enter, give, draw, walk, state } = await setup(t);
  const [a, b, c, ...more] = await people(enter, 11, 'คน');
  await give(a);
  await give(b);
  assert.equal((await state(a)).waiting, 0, 'someone else made the same court');
  let [court] = (await draw(c)).body.courts;
  assert.equal((await state(c)).waiting, 1, 'twins count once');
  await walk(c, court.id);
  assert.deepEqual([(await state(c)).waiting, (await draw(c)).body.courts.length], [0, 0], 'the twin is not offered again');

  clock.today = '2027-01-06';
  const hard = withCell(TEMPLATES[2].rows, 6, 'L');
  for (const [i, id] of more.entries()) {
    const rows = i < 4 ? VARIANTS[i + 1] : withCell(hard, [0, 4, 24, 29][i - 4], '#');
    assert.equal((await give(id, { rows, play: findAnswer(rows) })).status, 200);
  }
  const got = (await draw(c)).body.courts;
  assert.equal(got.length, 3);
  const friends = got.filter((x) => x.rows.join('').includes('F')).length;
  assert.ok(friends >= 1 && friends <= 2, 'both kinds');
  assert.ok(!got[0].rows.join('').includes('F'), 'the easy one comes first');
});

test('Bad courts and bad proofs are refused', async (t) => {
  const { db, enter, give } = await setup(t);
  const a = await enter('ผู้จัด');
  const bad = async (extra, status, reason) => {
    const res = await give(a, extra);
    assert.equal(res.status, status, JSON.stringify(extra).slice(0, 90));
    if (reason) assert.equal(res.body.reason, reason);
  };
  await bad({ rows: ROWS.slice(1) }, 422, 'rows');
  await bad({ rows: ROWS.map((r) => `${r}.`) }, 422, 'rows');
  await bad({ rows: ROWS.join('') }, 422, 'rows');
  await bad({ rows: [1, 2, 3, 4, 5, 6] }, 422, 'rows');
  await bad({ rows: withCell(ROWS, 29, 'S') }, 422, 'rows');
  await bad({ rows: withCell(ROWS, 2, '.') }, 422, 'rows');
  await bad({ rows: withCell(ROWS, 23, '.') }, 422, 'rows');
  for (const ch of ['~', 'T', 'P', '1', 'Q', 'X', '<']) await bad({ rows: withCell(ROWS, 0, ch) }, 422, 'rows');
  await bad({ rows: ['LLGLL', 'LLLLL', 'L...L', '.....', '.....', '..S..'] }, 422, 'rows');
  await bad({ play: { path: [27, 2], stills: [], spares: [] } }, 422, 'proof');
  await bad({ play: { ...PLAY, path: PLAY.path.slice(0, -1) } }, 422, 'proof');
  await bad({ play: { ...PLAY, stills: [] } }, 422, 'proof');
  await bad({ play: { path: Array(200).fill(27), stills: [] } }, 400);
  await bad({ play: { path: ['27'], stills: [] } }, 400);
  await bad({ play: null }, 400);
  await bad({ volunteerId: 'ไม่มีคนนี้' }, 404);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_shares').get().n, 0);
});

test('Day palette: closed before day 4, a new tool only on its day, walkers get only what they know', async (t) => {
  const { clock, enter, give, draw, state } = await setup(t, { today: '2027-01-03' });
  const [a, b] = await people(enter, 2, 'คน');
  assert.equal((await state(a)).open, false);
  assert.equal((await give(a)).status, 403);
  assert.equal((await draw(a)).status, 403);
  const basket = TOOLS.find((x) => x.ch === 'B').from;
  const rows = withCell(ROWS, 22, 'B');
  const play = findAnswer(rows);
  const dateOf = (day) => `2027-01-${String(day).padStart(2, '0')}`;
  clock.today = dateOf(basket - 1);
  // labDay ใช้ได้เฉพาะโหมดทดลอง
  assert.equal((await give(a, { rows, play, labDay: 31 })).status, 422);
  clock.today = dateOf(basket);
  assert.equal((await give(a, { rows, play })).status, 200);
  assert.equal((await draw(b)).body.courts.length, 1);
});

test('A misty court needs its day, keeps its mist and gives a few more petals', async (t) => {
  const { clock, enter, give, draw, mine } = await setup(t, { today: `2027-01-${VEIL_FROM - 1}` });
  const [a, b] = await people(enter, 2, 'คน');
  assert.equal((await give(a, { veil: true })).status, 422);
  clock.today = `2027-01-${VEIL_FROM}`;
  const { status, receipt } = await give(a, { veil: true });
  assert.equal(status, 200);
  const [court] = (await draw(b)).body.courts;
  assert.equal(court.veil, true);
  assert.equal(court.petals, petalsFor(ROWS, PLAY) + 4);
  assert.deepEqual(court.solution, PLAY);
  assert.equal((await mine(receipt))[0].veil, true);
});

test('Flowers keep their place when more arrive', () => {
  const few = flowersOn(ROWS, { marigold: 1, lotus: 1, jasmine: 0 });
  const many = flowersOn(ROWS, { marigold: 2, lotus: 3, jasmine: 400 });
  assert.equal(few.size, 2);
  for (const [cell, kind] of few) assert.equal(many.get(cell), kind);
  assert.ok([...many.keys()].every((c) => ROWS.join('')[c] === '.'));
});

test('Lab mode follows the day being previewed', async (t) => {
  const { enter, give, draw, state } = await setup(t, { today: '2026-12-25', gameLab: true });
  const [a, b] = await people(enter, 2, 'คน');
  assert.equal((await state(a, '&labDay=3')).open, false);
  const rows = withCell(ROWS, 22, 'B');
  assert.equal((await give(a, { rows, play: findAnswer(rows), labDay: 5 })).status, 422);
  assert.equal((await give(a, { rows, play: findAnswer(rows), labDay: 9 })).status, 200);
  assert.equal((await draw(b, { labDay: 5 })).body.courts.length, 0);
  assert.equal((await draw(b, { labDay: 9 })).body.courts.length, 1);
});

test('Walks are replayed: illegal paths, unfinished walks and over-budget walks do not count', async (t) => {
  const { enter, give, mine, draw, walk } = await setup(t);
  const [a, b] = await people(enter, 2, 'คน');
  const { receipt } = await give(a);
  const [court] = (await draw(b)).body.courts;
  assert.equal((await walk(b, court.id, { path: [27, 2], stills: [] })).status, 422);
  assert.equal((await walk(b, court.id, { path: [27, 22], stills: [] })).body.reason, 'gate');
  const wander = { path: [27, 26, 25, 20, 21, 22, 17, 12, 7, 2], stills: [] };
  assert.ok(wander.path.length - 1 > court.petals);
  assert.equal((await walk(b, court.id, wander)).body.reason, 'no-petals');
  assert.equal((await walk(b, court.id, { path: 'x' })).status, 400);
  assert.equal((await mine(receipt))[0].walks, 0);
  // ถึงซุ้มแต่โคมไม่ครบก็นับว่าเดินแล้ว
  assert.equal((await walk(b, court.id, { path: [27, 22, 17, 12, 7, 2], stills: [] })).status, 200);
  assert.equal((await mine(receipt))[0].walks, 1);
});

test('Nobody can tell who made or walked a court', async (t) => {
  const { db, app, enter, give, mine, draw, walk, sadhu, skip } = await setup(t);
  const [a, b, c] = await people(enter, 3, 'บุคคลลับ');
  const about = async (v) => JSON.stringify(await (await app.request(`/api/court/share?volunteerId=${v}`)).json());
  const { receipt } = await give(a);
  const drawn = (await draw(b)).body;
  assert.deepEqual(Object.keys(drawn.courts[0]).sort(), ['id', 'petals', 'rows', 'solution', 'veil']);
  const id = drawn.courts[0].id;
  assert.match(id, /^[0-9a-f-]{36}$/);
  // คนเดินถามยอดของทุกคนก่อนและหลังเดินได้ ถ้ายอดใครขยับก็รู้ว่าใครจัด
  const before = await about(a);
  const replies = [
    drawn,
    (await walk(b, id)).body,
    (await sadhu(b, id, 'jasmine')).body,
    // ใครก็ส่ง volunteerId ของ A มาได้ คำตอบจึงต้องไม่มีรหัสหรือผังของลาน
    await (await app.request(`/api/court/share?volunteerId=${a}`)).json(),
  ];
  assert.ok(!JSON.stringify(replies).includes(a));
  assert.ok(!JSON.stringify(replies).includes('บุคคลลับ'));
  assert.ok(!JSON.stringify(replies[3]).includes(id));
  assert.equal(await about(a), before);
  const opened = JSON.stringify(await mine(receipt));
  for (const secret of [a, b, id, 'บุคคลลับ']) assert.ok(!opened.includes(secret));
  // เจ้าของลานกับคนที่ไม่ได้รับลานนี้ ได้คำตอบเดียวกันทุกทาง
  for (const act of [walk, sadhu, skip]) {
    const own = await act(a, id);
    const other = await act(c, id);
    const none = await act(c, 'no-such-court');
    assert.equal(own.status, 404);
    assert.deepEqual(own, other);
    assert.deepEqual(own, none);
  }
  assert.equal(db.raw.prepare('SELECT walks FROM court_shares').get().walks, 1);
});

test('A hidden court disappears at once, also for someone who already received it', async (t) => {
  const { db, enter, give, draw, walk, state } = await setup(t);
  const [a, b, c] = await people(enter, 3, 'คน');
  await give(a);
  const [court] = (await draw(b)).body.courts;
  db.exec('UPDATE court_shares SET hidden = 1');
  assert.equal((await draw(b)).body.courts.length, 0);
  assert.equal((await draw(c)).body.courts.length, 0);
  assert.equal((await state(b)).waiting, 0);
  assert.equal((await walk(b, court.id)).status, 404);
});

test('The migration matches schema.sql, runs twice, and the pick uses its index', async (t) => {
  const { db, enter, give } = await setup(t);
  const sql = fs.readFileSync(path.join(rootDir, 'db', 'migration-court-share.sql'), 'utf-8').replace(/\r\n/g, '\n');
  assert.ok(fs.readFileSync(path.join(rootDir, 'db', 'schema.sql'), 'utf-8').replace(/\r\n/g, '\n').includes(sql.trim()));
  await give(await enter('ผู้จัด'));
  db.exec(sql);
  db.exec(sql);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_shares').get().n, 1);
  const plan = db.raw
    .prepare(
      `EXPLAIN QUERY PLAN SELECT s.id FROM court_shares s WHERE s.hidden = 0 AND s.author_id <> 'a' AND s.from_day <= 9
       AND NOT EXISTS (SELECT 1 FROM court_share_walks w WHERE w.volunteer_id = 'a' AND w.share_id = s.id AND w.status <> 'drawn')
       AND NOT EXISTS (SELECT 1 FROM court_share_walks w JOIN court_shares o ON o.id = w.share_id WHERE w.volunteer_id = 'a' AND w.status <> 'drawn' AND o.board = s.board)
       AND NOT EXISTS (SELECT 1 FROM court_shares o WHERE o.author_id = 'a' AND o.board = s.board)
       ORDER BY s.walks, s.created_at LIMIT 24`,
    )
    .all()
    .map((r) => r.detail)
    .join(' | ');
  assert.match(plan, /idx_court_shares_pick/);
  assert.doesNotMatch(plan, /TEMP B-TREE|SCAN/);
});

test('Giving paused by the organiser: nothing new, but a court already in keeps its receipt, stays readable and can be walked', async (t) => {
  const { db, enter, give, mine, draw, walk, state } = await setup(t);
  const [a, b, c] = [await enter('คนให้'), await enter('คนเดิน'), await enter('คนมาทีหลัง')];
  const { receipt } = await give(a);
  const [court] = (await draw(b)).body.courts;
  db.exec("INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES ('courtShare', '{\"on\":false,\"line\":\"พักก่อนนะ\"}', 'x', 'x')");
  assert.deepEqual([(await give(a, { receipt })).status, (await give(c)).status, (await give(c)).body.error], [200, 403, 'พักก่อนนะ']);
  assert.equal((await mine(receipt)).length, 1);
  assert.equal((await walk(b, court.id)).status, 200);
  assert.deepEqual(await state(c), { open: false, waiting: 0, none: false, paused: 'พักก่อนนะ' });
  assert.equal((await mine(receipt))[0].walks, 1);
});

test('a court still close to its template gets one piece that makes the walk longer, and it still works', () => {
  const [{ rows }] = TEMPLATES;
  const near = withCell(rows, advise(rows).cell, 'L');
  assert.ok(changesFrom(rows) === 0 && changesFrom(near) <= FEW_CHANGES);
  const tip = enrich(near);
  assert.ok(tip);
  const next = withCell(near, tip.cell, tip.ch);
  assert.ok(rowsOk(next, MAKE_FROM_DAY) && !tooEasy(next));
  const effort = (play) => play.path.length + 3 * play.stills.length;
  assert.ok(effort(findAnswer(next)) > effort(findAnswer(near)));
  // หมดเวลาค้นก็ให้ลานได้ตามเดิม
  assert.equal(enrich(near, () => true), null);
  // จัดเองมามากแล้ว ไม่ชวนเพิ่ม
  assert.equal(enrich(withCell(withCell(next, 0, '#'), 24, '#')), null);
});
