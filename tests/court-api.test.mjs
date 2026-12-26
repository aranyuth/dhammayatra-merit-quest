import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';
import { judgeSaved } from '../src/game/archive.ts';
import { LEVELS } from '../src/game/content/levels.ts';
import { OLD_LEVELS } from '../src/game/content/levels.old.ts';
import { boardOf, judge, legalSteps, newPlay, step, holdStill } from '../src/game/engine/rules.ts';
import { levelById, levelsOfDay, lightFootTarget, mergeRecord } from '../src/game/progress.ts';
import { carefulPlay } from '../tools/game/players.mjs';
import { rng } from '../tools/game/solver.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function setup(t, { today = '2027-01-05', ...options } = {}) {
  const clock = { today };
  const db = createLocalSqliteAdapter(':memory:');
  t.after(() => db.close());
  initializeDatabase(db, rootDir);
  const app = createApp(() => db, { getTodayDate: () => clock.today, gameLab: false, ...options });
  const post = (url, body) =>
    app.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const enter = async (displayName) =>
    (await (await post('/api/auth/enter', { displayName, pinCode: '1212', teamName: 'แผนกบุญสว่าง' })).json()).volunteer.id;
  const volunteerId = await enter('นักเดินลานแสง');
  const clear = (levelId, play, id = volunteerId) => post('/api/court/clear', { volunteerId: id, levelId, play });
  const state = async (query = '', id = volunteerId) => (await app.request(`/api/court/state?volunteerId=${id}${query}`)).json();
  return { db, app, clock, post, enter, volunteerId, clear, state };
}

/** ค้นหารอบที่ถึงซุ้มแต่ได้แสงเท่าที่ต้องการ (เดินจริงตามกติกา) */
function playWithLight(level, light) {
  const stack = [newPlay(level)];
  for (let guard = 0; stack.length > 0 && guard < 200_000; guard += 1) {
    const play = stack.pop();
    const { result } = judge(level, play);
    if (result.gate) {
      if (result.light === light) return play;
      continue;
    }
    for (const cell of legalSteps(level, play)) stack.push(step(level, play, cell).move.play);
  }
  throw new Error(`no ${light}-light play for ${level.id}`);
}

/** รอบที่หยุดนิ่งพบแสงจิ๋วแล้วหยุดส่งทันที */
function playToSpark(level) {
  const queue = [newPlay(level)];
  for (let guard = 0; queue.length > 0 && guard < 200_000; guard += 1) {
    const play = queue.shift();
    const still = holdStill(level, play);
    if (still.state.secretFound) return still.play;
    for (const cell of legalSteps(level, play)) queue.push(step(level, play, cell).move.play);
  }
  throw new Error(`no spark play for ${level.id}`);
}

const seedSparks = (db, volunteerId) => {
  const insert = db.raw.prepare('INSERT INTO court_progress (volunteer_id, level_id, light, spark) VALUES (?, ?, 0, 1)');
  for (const level of LEVELS) if (level.day > 0 && level.secret !== undefined) insert.run(volunteerId, level.id);
};

test('The sample answer of every level earns three lights through the API in lab mode', async (t) => {
  const { db, volunteerId, clear, state } = await setup(t, { today: '2026-12-25', gameLab: true });
  // 93 ลานประจำวัน + 5 ลานลับ + 1 ลานแรก + ลานเดินเล่นอย่างน้อย 160
  assert.ok(LEVELS.length >= 259, `only ${LEVELS.length} levels`);
  // โหมดทดลองเปิดครบ 31 วัน แต่ลานลับยังต้องพบแสงจิ๋วครบ
  assert.equal((await clear('s1', levelById('s1').solution)).status, 403);
  seedSparks(db, volunteerId);
  let earned = 0;
  for (const level of LEVELS) {
    const res = await clear(level.id, level.solution);
    assert.equal(res.status, 200, level.id);
    const body = await res.json();
    assert.equal(body.record.light, 3, level.id);
    assert.equal(body.record.petalsLeft, judge(level, level.solution).result.petalsLeft, level.id);
    if (level.day === 0 && !level.id.startsWith('s')) assert.equal(body.earned, 0, level.id);
    earned += body.earned;
  }
  assert.equal(earned, 31 * 20 + 5 * 6);
  const after = await state();
  assert.equal(after.records.length, LEVELS.length);
  assert.equal(after.togetherLights, LEVELS.length * 3);
});

test('Malformed requests get 400, unknown people and levels 404', async (t) => {
  const { post, clear, volunteerId, app } = await setup(t);
  const good = levelById('d01-1').solution;
  assert.equal((await post('/api/court/clear', 'not json')).status, 400);
  assert.equal((await post('/api/court/clear', 'null')).status, 400);
  assert.equal((await post('/api/court/clear', { levelId: 'd01-1', play: good })).status, 400);
  assert.equal((await post('/api/court/clear', { volunteerId, levelId: 7, play: good })).status, 400);
  for (const play of [
    undefined,
    { path: good.path },
    { ...good, path: [] },
    { ...good, path: 'abc' },
    { ...good, path: [1.5] },
    { ...good, path: ['1'] },
    { ...good, path: Array(65).fill(0) },
    { ...good, stills: Array(65).fill(0) },
    { ...good, spares: [1, 2, 3] },
  ]) {
    assert.equal((await clear('d01-1', play)).status, 400, JSON.stringify(play));
  }
  assert.equal((await clear('d01-1', good, 'v-nobody')).status, 404);
  assert.equal((await clear('d99-1', good)).status, 404);
  assert.equal((await clear('__proto__', good)).status, 404);
  assert.equal((await app.request('/api/court/state')).status, 400);
  assert.equal((await app.request('/api/court/state?volunteerId=v-nobody')).status, 404);
});

test('Forged paths and unfinished rounds get 422 and leave nothing behind', async (t) => {
  const { db, clear } = await setup(t);
  const level = levelById('d01-1');
  const { start, gate } = boardOf(level);
  for (const play of [
    { path: [start, gate], stills: [], spares: [] },
    { ...level.solution, path: level.solution.path.slice(1) },
    { ...level.solution, stills: [63] },
    { ...level.solution, spares: [level.solution.path[1]] },
    { path: [start, -1], stills: [], spares: [] },
    { path: [start], stills: [], spares: [] },
  ]) {
    assert.equal((await clear(level.id, play)).status, 422, JSON.stringify(play));
  }
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_progress').get().n, 0);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM joy_reward_events WHERE event_key LIKE 'court:%'").get().n, 0);
});

test('Days open with the Thai calendar whatever DAY_LOCK says, and labDay does nothing when the lab is off', async (t) => {
  for (const dayLock of [true, false]) {
    const { clock, clear, state } = await setup(t, { dayLock });
    assert.deepEqual(await state('&labDay=31'), { openThrough: 5, lab: false, records: [], deeds: {}, togetherLights: 0, features: { court: { on: true, line: '' }, courtShare: { on: true, line: '' } }, friendsByDay: {}, friendsTotal: 0 });
    assert.equal((await clear('d06-1', levelById('d06-1').solution)).status, 403);
    assert.equal((await clear('d05-1', levelById('d05-1').solution)).status, 200);
    assert.equal((await clear('d01-1', levelById('d01-1').solution)).status, 200);
    clock.today = '2026-12-25'; // ก่อนเริ่มงาน: วันซ้อม
    assert.equal((await state()).openThrough, 1);
    assert.equal((await clear('d02-1', levelById('d02-1').solution)).status, 403);
    clock.today = '2027-03-01'; // หลังจบงาน
    assert.equal((await state()).openThrough, 31);
  }
});

test('The lab picks a day for the state only, and ignores nonsense days', async (t) => {
  const { state } = await setup(t, { gameLab: true });
  assert.equal((await state('&labDay=20')).openThrough, 20);
  assert.equal((await state()).lab, true);
  for (const bad of ['', '&labDay=0', '&labDay=32', '&labDay=2.5', '&labDay=x']) assert.equal((await state(bad)).openThrough, 5, bad);
});

test('GAME_LAB=on in the server environment turns the lab on, anything else leaves it off', async (t) => {
  const { app, volunteerId } = await setup(t, { gameLab: undefined });
  const labWith = async (env) => (await (await app.request(`/api/court/state?volunteerId=${volunteerId}`, {}, env)).json()).lab;
  assert.equal(await labWith({ GAME_LAB: 'on' }), true);
  assert.equal(await labWith({ GAME_LAB: 'off' }), false);
  // เว็บจริงคือทุกส่วนก่อน [env.preview...]: ห้ามมีโหมดทดลอง และลิงก์ทดลองห้ามใช้ฐานข้อมูลจริง
  const config = fs.readFileSync(path.join(rootDir, 'wrangler.toml'), 'utf-8');
  const at = config.search(/^\[+env\./m);
  assert.ok(at > 0);
  const [live, preview] = [config.slice(0, at), config.slice(at)];
  assert.ok(!/GAME_LAB/.test(live));
  assert.ok(!/env\.production/.test(preview));
  const ids = (text) => [...text.matchAll(/^database_id\s*=\s*"([^"]+)"/gm)].map((m) => m[1]);
  assert.equal(ids(live).length, 1);
  assert.equal(ids(preview).length, 1);
  assert.notEqual(ids(live)[0], ids(preview)[0]);
});

test('Only new lights pay: 1 then 3 lights pays the difference, repeats and worse rounds pay nothing', async (t) => {
  const { clear, state, app, volunteerId } = await setup(t);
  const level = levelById('d05-2');
  const one = await (await clear(level.id, playWithLight(level, 1))).json();
  assert.deepEqual([one.before, one.record.light, one.record.petalsLeft, one.earned, one.totalMerit], [null, 1, -1, 2, 2]);
  const best = await (await clear(level.id, level.solution)).json();
  assert.deepEqual([best.before.light, best.record.light, best.earned, best.totalMerit], [1, 3, 4, 6]);
  const again = await (await clear(level.id, level.solution)).json();
  assert.deepEqual([again.record, again.earned, again.totalMerit], [best.record, 0, 6]);
  const worse = await (await clear(level.id, playWithLight(level, 1))).json();
  assert.deepEqual([worse.record, worse.earned], [best.record, 0]);
  assert.deepEqual((await state()).records, [best.record]);
  // การ์ดบุญรวมดวงบุญเดียวกัน
  assert.equal((await (await app.request(`/api/state?volunteerId=${volunteerId}`)).json()).rank.points, 6);
});

test('Two phones sending the same win at once are paid once', async (t) => {
  const { clear } = await setup(t);
  const { solution } = levelById('d01-1');
  const bodies = await Promise.all([1, 2, 3].map(async () => (await clear('d01-1', solution)).json()));
  assert.equal(bodies.reduce((sum, b) => sum + b.earned, 0), 6);
  assert.ok(bodies.every((b) => b.record.light === 3));
});

test('A result saved without its merit (cut connection) is topped up on the next send', async (t) => {
  const { db, clear } = await setup(t);
  await clear('d01-1', levelById('d01-1').solution);
  db.raw.prepare("DELETE FROM joy_reward_events WHERE event_key = 'court:d01-1:2'").run();
  assert.equal((await (await clear('d01-1', levelById('d01-1').solution)).json()).earned, 2);
});

test('A full day pays exactly 20, spark included, and leaves the Joy Board bonus of the day alone', async (t) => {
  const { app, post, clear, volunteerId, enter } = await setup(t);
  let earned = 0;
  for (const level of levelsOfDay(5)) {
    if (level.secret !== undefined) {
      const spark = await (await clear(level.id, playToSpark(level))).json();
      assert.deepEqual([spark.record.light, spark.record.spark, spark.earned], [0, true, 2]);
      earned += spark.earned;
    }
    for (let round = 0; round < 2; round += 1) earned += (await (await clear(level.id, level.solution)).json()).earned;
  }
  assert.equal(earned, 20);

  const friend = await enter('เพื่อนร่วมบุญ');
  const { postId } = await (await post('/api/joy-board/posts', { volunteerId: friend, content: 'วันนี้ปลื้มใจมากค่ะ' })).json();
  const board = await (await app.request(`/api/joy-board?volunteerId=${volunteerId}`)).json();
  assert.equal(board.dailyRewardCount, 0);
  const reply = await (await post(`/api/joy-board/posts/${postId}/reply`, { volunteerId, content: 'อนุโมทนาบุญด้วยนะครับ' })).json();
  assert.equal(reply.earnedPoints, 5);
});

test('Extra petals work only on the day that was really checked in, and never count toward light-foot', async (t) => {
  const { post, clear, state, volunteerId } = await setup(t);
  // ลานที่เดินเกินกลีบปกติได้ไม่เกิน 3 ก้าว
  const longWalk = (level) => {
    const stack = [newPlay(level)];
    for (let guard = 0; stack.length > 0 && guard < 400_000; guard += 1) {
      const play = stack.pop();
      const res = judge(level, play, 3);
      if (res.result.gate) {
        if (!judge(level, play, 0).ok) return play;
        continue;
      }
      for (const cell of legalSteps(level, play, 3)) stack.push(step(level, play, cell, 3).move.play);
    }
    return null;
  };
  const found = [1, 2, 3, 4, 5].flatMap(levelsOfDay).map((level) => ({ level, play: longWalk(level) })).find((x) => x.play);
  assert.ok(found);
  const { level, play } = found;
  const other = level.day === 1 ? 2 : 1;
  const checkin = async (day) =>
    assert.equal((await post('/api/checkin', { volunteerId, dailyCode: `DAY0${day}` })).status, 200);

  assert.equal((await clear(level.id, play)).status, 422);
  await checkin(other);
  assert.equal((await clear(level.id, play)).status, 422);
  await checkin(level.day);
  assert.equal((await clear(level.id, play)).status, 200);
  const best = await (await clear(level.id, level.solution)).json();
  assert.equal(best.record.petalsLeft, judge(level, level.solution).result.petalsLeft);
  assert.deepEqual((await state()).deeds, {
    [level.day]: { checkin: true, missions: 0 },
    [other]: { checkin: true, missions: 0 },
  });
});

test('State shows real deeds per day and everyone\'s lights, and never a check-in code', async (t) => {
  const { db, app, post, enter, volunteerId, clear, state } = await setup(t);
  const stops = (await (await app.request(`/api/state?volunteerId=${volunteerId}`)).json()).routeStops;
  for (const order of [0, 1]) {
    await post(`/api/daily-missions/${stops[2].dailyMissions[order].id}/complete`, { volunteerId, reflectionNote: 'ทำแล้วปลื้มใจ' });
  }
  await clear('d01-1', levelById('d01-1').solution);
  const friend = await enter('อีกคน');
  await clear('t1', levelById('t1').solution, friend);
  const body = await state();
  assert.deepEqual(body.deeds, { 3: { checkin: false, missions: 2 } });
  assert.equal(body.togetherLights, 6);
  assert.deepEqual(body.records.map((r) => r.levelId), ['d01-1']);

  const text = JSON.stringify(body) + (await (await clear('d01-1', levelById('d01-1').solution)).text());
  for (const { qr_code_token: qr, daily_code: code } of db.raw.prepare('SELECT qr_code_token, daily_code FROM route_stops').all()) {
    assert.ok(!text.includes(qr) && !text.includes(code));
  }
});

test('friendsByDay counts other people once per day, never the player, and only as numbers', async (t) => {
  const { db, app, post, enter, volunteerId, state } = await setup(t);
  // แอปใหม่ = ยอดรวมที่จำไว้ว่างเปล่า
  const fresh = async (id = volunteerId) => {
    const again = createApp(() => db, { getTodayDate: () => '2027-01-05', gameLab: false });
    return (await again.request(`/api/court/state?volunteerId=${id}`)).json();
  };
  const stops = (await (await app.request(`/api/state?volunteerId=${volunteerId}`)).json()).routeStops;
  const mission = (day, order, id) => post(`/api/daily-missions/${stops[day - 1].dailyMissions[order].id}/complete`, { volunteerId: id, reflectionNote: 'ทำแล้วปลื้มใจ' });
  const checkin = (day, id) => post('/api/checkin', { volunteerId: id, dailyCode: `DAY0${day}` });

  await checkin(1, volunteerId);
  await mission(2, 0, volunteerId);
  const alone = await fresh();
  assert.deepEqual([alone.friendsByDay, alone.friendsTotal], [{}, 0]);

  const [a, b] = [await enter('เพื่อนเดินทางหนึ่ง'), await enter('เพื่อนเดินทางสอง')];
  await checkin(1, a);
  await mission(1, 0, a); // เช็กอินและภารกิจวันเดียวกัน นับ 1 คน
  await mission(1, 1, a);
  await mission(3, 0, a);
  await mission(3, 0, b);
  const mine = await fresh();
  assert.deepEqual([mine.friendsByDay, mine.friendsTotal], [{ 1: 1, 3: 2 }, 2]);
  const theirs = await fresh(a);
  assert.deepEqual([theirs.friendsByDay, theirs.friendsTotal], [{ 1: 1, 2: 1, 3: 1 }, 2]);
  assert.ok(!/เพื่อนเดินทาง/.test(JSON.stringify(mine)) && !JSON.stringify(mine).includes(a));

  // ยอดรวมอ่านครั้งเดียวแล้วใช้ร่วมกันทุกคน ความดีใหม่ของตัวเองไม่ถูกนับเป็นของเพื่อน
  let scans = 0;
  const counting = { ...db, prepare: (sql) => ((scans += /WITH good/.test(sql) ? 1 : 0), db.prepare(sql)) };
  const shared = createApp(() => counting, { getTodayDate: () => '2027-01-05', gameLab: false });
  const ask = async (id) => (await shared.request(`/api/court/state?volunteerId=${id}`)).json();
  await ask(b);
  await mission(4, 0, volunteerId);
  assert.deepEqual((await ask(volunteerId)).friendsByDay, { 1: 1, 3: 2 });
  assert.equal(scans, 1);
  assert.equal((await state()).records.length, 0);
});

test('migration-court.sql is safe to rerun, keeps data, and matches schema.sql', async (t) => {
  const { db, clear, state } = await setup(t);
  await clear('d01-1', levelById('d01-1').solution);
  const migration = fs.readFileSync(path.join(rootDir, 'db', 'migration-court.sql'), 'utf-8').replaceAll('\r\n', '\n');
  db.exec(migration);
  db.exec(migration);
  assert.equal((await state()).records.length, 1);
  assert.ok(fs.readFileSync(path.join(rootDir, 'db', 'schema.sql'), 'utf-8').replaceAll('\r\n', '\n').includes(migration.trim()));

  // ฐานข้อมูลเดิมที่ยังไม่มีตาราง: migration อย่างเดียวก็พอ
  db.exec('DROP TABLE court_progress');
  db.exec(migration);
  assert.equal((await clear('d01-1', levelById('d01-1').solution)).status, 200);
});

test('A side goal is judged from the walk, kept for good, and pays nothing', async (t) => {
  const { db, clear, state } = await setup(t);
  const level = levelsOfDay(5).find((l) => l.side);
  const plain = await (await clear(level.id, level.solution)).json();
  assert.deepEqual([plain.record.light, plain.record.side, plain.earned], [3, false, 6]);
  // คำอ้างจากหน้าเว็บไม่มีผล
  await clear(level.id, { ...level.solution, side: true });
  assert.equal((await state()).records[0].side, false);

  const done = await (await clear(level.id, level.side.play)).json();
  assert.deepEqual([done.record.light, done.record.side, done.earned, done.totalMerit], [3, true, 0, 6]);
  const later = await (await clear(level.id, level.solution)).json();
  assert.deepEqual([later.record.side, later.record.petalsLeft], [true, plain.record.petalsLeft]);
  assert.equal((await state()).records[0].side, true);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_side').get().n, 1);
});

test('A side goal met before it was offered does not count, and the offer simply waits', async (t) => {
  const { db, clear, state } = await setup(t);
  const level = levelsOfDay(5).find((l) => l.side);
  const first = await (await clear(level.id, level.side.play)).json();
  assert.deepEqual([first.record.light, first.record.side], [3, false]);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_side').get().n, 0);
  assert.equal((await (await clear(level.id, level.side.play)).json()).record.side, true);
  assert.equal((await state()).records[0].side, true);
});

test('Every earlier layout of a court stays valid: queued plays still earn, saved lights and marks stay', async (t) => {
  assert.ok(OLD_LEVELS.length >= 10);
  for (const old of OLD_LEVELS) {
    const now = levelById(old.id);
    assert.ok(now, old.id);
    const res = judgeSaved(now, old.solution);
    assert.ok(res.ok && res.result.light === 3, `${old.id}: an old three-light walk must still give three`);
    // เครื่องหมายก้าวเบาเทียบกลีบที่เหลือกับเป้า ผังใหม่ต้องไม่ขอมากกว่าเดิม
    assert.ok(lightFootTarget(now) <= lightFootTarget(old), `${old.id}: light-step target went up`);
    const saved = { levelId: old.id, light: 3, spark: true, petalsLeft: 5, side: true };
    for (const play of [now.solution, newPlay(now)]) {
      const { record } = mergeRecord(now, saved, judge(now, play).result, 0);
      assert.deepEqual([record.light, record.spark, record.side, record.petalsLeft >= 5], [3, true, true, true], old.id);
    }
  }
  // รอบที่ถึงซุ้มแต่ไม่ครบ ลานไหนคนรอบคอบได้ครบเสมอก็ส่งคำตอบซ้ำแทน
  const fewer = (l) => [1, 2, 3, 4, 5, 6].map((n) => carefulPlay(l, rng(n), 1)).find((p) => judge(l, p).result.light in { 1: 1, 2: 1 }) ?? l.solution;
  // จำลองคิวออฟไลน์: เดินบนผังเก่า ส่งมาหลังลานเปลี่ยน
  const { clear, state } = await setup(t, { today: '2027-01-31' });
  const seen = new Set();
  for (const old of OLD_LEVELS) {
    if (seen.has(old.id)) continue;
    seen.add(old.id);
    const res = await clear(old.id, old.solution);
    assert.equal(res.status, 200, old.id);
    assert.equal((await res.json()).record.light, 3, old.id);
    // รอบที่แย่กว่าบนผังใหม่ไม่ลบของเดิม
    const less = await clear(old.id, fewer(levelById(old.id)));
    assert.equal((await less.json()).record.light, 3, old.id);
  }
  assert.equal((await state()).records.length, seen.size);
});

test('migration-court-extra.sql is safe to rerun, keeps data, and matches schema.sql', async (t) => {
  const { db, clear } = await setup(t);
  const level = levelsOfDay(5).find((l) => l.side);
  await clear(level.id, level.solution);
  await clear(level.id, level.side.play);
  const migration = fs.readFileSync(path.join(rootDir, 'db', 'migration-court-extra.sql'), 'utf-8').replaceAll('\r\n', '\n');
  db.exec(migration);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM court_side').get().n, 1);
  assert.ok(fs.readFileSync(path.join(rootDir, 'db', 'schema.sql'), 'utf-8').replaceAll('\r\n', '\n').includes(migration.trim()));
});
