import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';
import { computeRank } from '../server/ranks.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TODAY = '2027-01-05';

async function setup(t, options = {}) {
  const db = createLocalSqliteAdapter(':memory:');
  t.after(() => db.close());
  initializeDatabase(db, rootDir);
  const app = createApp(() => db, { getTodayDate: () => TODAY, adminToken: 'owner-test', ...options });
  const get = async (url) => (await app.request(url)).json();
  const send = async (method, url, body, headers = {}) => {
    const res = await app.request(url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const search = async (q) => (await get(`/api/directory/search?q=${encodeURIComponent(q)}`)).items;
  const person = (where) => ({ ...db.raw.prepare(`SELECT rowid AS ref, * FROM member_directory WHERE ${where} LIMIT 1`).get() });
  return { db, app, get, send, search, person };
}

test('Directory search: long names, literal % and _, whole codes only, and no code or PIN in any answer', async (t) => {
  const s = await setup(t);
  s.db.raw.prepare("INSERT INTO member_directory (member_code, full_name, department, photo_path) VALUES ('991234567', 'ทดสอบชื่อยาวมากกว่าสิบหกตัวอักษรไทย Somchai', 'แผนกทดสอบ', 'vpeace/991234567.jpg')").run();
  const found = async (q) => (await s.search(q)).map((m) => m.fullName);
  const name = 'ทดสอบชื่อยาวมากกว่าสิบหกตัวอักษรไทย Somchai';
  for (const q of [name, 'ทดสอบชื่อยาว', 'SOMCHAI', 'แผนกทดสอบ', '991234567']) assert.deepEqual(await found(q), [name], q);
  // ค้นรหัสทีละส่วนไม่ได้ ไม่งั้นไล่เดาทีละตัวจนครบได้
  for (const q of ['99123456', '1234567', 'ทด%ยาว', 'ทดสอบ_ื่อ', '%%', 'ท', '_ _', ' ']) assert.deepEqual(await found(q), [], q);

  const [item] = await s.search(name);
  assert.deepEqual(Object.keys(item).sort(), ['avatarUrl', 'codeHint', 'department', 'fullName', 'level', 'meritCount', 'position', 'ref', 'status']);
  assert.equal(item.codeHint, '•••67');
  assert.equal(item.avatarUrl, `/api/avatar?ref=${item.ref}`);
});

test('One-tap sign-in by reference: creates, comes back to the same account, and never opens someone else', async (t) => {
  const s = await setup(t);
  const who = s.person("photo_path = ''");
  const enter = (directoryRef, displayName) => s.send('POST', '/api/auth/enter', { directoryRef, displayName, teamName: 'x' });
  const first = await enter(who.ref, who.full_name);
  assert.deepEqual([first.status, first.body.isNew], [201, true]);
  const row = s.db.raw.prepare('SELECT * FROM volunteers WHERE id = ?').get(first.body.volunteer.id);
  assert.deepEqual(
    [row.member_code, row.pin_code, row.display_name, row.team_name, row.registration_source],
    [who.member_code, who.member_code, who.full_name, who.department, 'vpeace_verified'],
  );
  const again = await enter(who.ref, who.full_name);
  assert.deepEqual([again.status, again.body.isNew, again.body.volunteer.id], [200, false, row.id]);
  // แอปรุ่นเก่าที่ยังเปิดค้างอยู่ส่งรหัสมา ก็เข้าบัญชีเดิม
  const older = await s.send('POST', '/api/auth/enter', { memberCode: who.member_code, displayName: who.full_name });
  assert.equal(older.body.volunteer.id, row.id);

  const people = s.db.raw.prepare('SELECT COUNT(*) AS n FROM volunteers').get().n;
  for (const [ref, name] of [[who.ref + 1, who.full_name], [who.ref, 'คนอื่น'], ['x', who.full_name], [0, who.full_name], [1.5, who.full_name], [who.ref, undefined]]) {
    assert.equal((await enter(ref, name)).status, 409, `${ref} ${name}`);
  }
  assert.equal(s.db.raw.prepare('SELECT COUNT(*) AS n FROM volunteers').get().n, people);
});

test('No public answer carries a member code, even when the V-PEACE photo is named after it', async (t) => {
  const s = await setup(t);
  s.db.raw.prepare("UPDATE member_directory SET photo_path = 'vpeace/' || member_code || '.jpg' WHERE member_code = '990000001'").run();
  const who = s.person("instr(photo_path, member_code) > 0");
  assert.ok(who.member_code);
  const [found] = await s.search(who.full_name);
  const { body: entered } = await s.send('POST', '/api/auth/enter', { directoryRef: found.ref, displayName: found.fullName });
  const id = entered.volunteer.id;
  const mate = (await s.send('POST', '/api/auth/enter', { displayName: 'เพื่อนร่วมทีม', pinCode: '1212', teamName: who.department })).body.volunteer.id;
  const day = s.db.raw.prepare('SELECT daily_code AS code FROM route_stops WHERE day_number = 5').get().code;
  assert.equal((await s.send('POST', '/api/checkin', { volunteerId: id, dailyCode: day })).status, 200);
  const post = await s.send('POST', '/api/joy-board/posts', { volunteerId: id, content: 'ดีใจที่ได้มารับบุญวันนี้' });
  assert.ok(post.status < 300, JSON.stringify(post.body));
  const postId = s.db.raw.prepare('SELECT id FROM joy_posts ORDER BY id DESC').get().id;
  await s.send('POST', `/api/joy-board/posts/${postId}/reply`, { volunteerId: id, content: 'สาธุ @เพื่อนร่วมทีม' });
  await s.send('POST', '/api/minigame/claim', { volunteerId: id, score: 10, maxCombo: 3 });

  const answers = { search: [found], entered };
  for (const viewer of [id, mate]) {
    for (const url of ['state', 'leaderboard', 'joy-board', 'notifications', 'minigame/leaderboard', 'court/state', 'court/share']) {
      answers[`${url} ${viewer}`] = await s.get(`/api/${url}?volunteerId=${viewer}`);
    }
  }
  const pin = s.db.raw.prepare('SELECT pin_code AS p FROM volunteers WHERE id = ?').get(id).p;
  for (const [url, body] of Object.entries(answers)) {
    const text = JSON.stringify(body);
    assert.ok(!text.includes(who.member_code) && !text.includes(pin), `${url} leaks the code`);
    assert.ok(!/memberCode|member_code|pin_code/.test(text), `${url} names a code field`);
  }
  assert.ok(answers[`leaderboard ${id}`].topIndividuals.some((v) => v.id === id));
  assert.ok(answers[`joy-board ${mate}`].posts.some((p) => p.volunteerId === id));

  // รูปยังเปิดได้ เซิร์ฟเวอร์แปลงลิงก์กลับเป็นไฟล์ของ V-PEACE เอง (ไม่ต่อเน็ตจริงในเทสต์)
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    asked.push(String(url));
    return new Response('x', { headers: { 'content-type': 'image/jpeg' } });
  });
  const stateAvatar = answers[`state ${id}`].volunteer.avatarUrl;
  assert.equal(stateAvatar, `/api/img/avatar/${id}?v=vpeace`);
  for (const url of [stateAvatar, found.avatarUrl]) assert.equal((await s.app.request(url)).status, 200);
  assert.deepEqual(asked, Array(2).fill(`https://www.v-peace.com/assets/img/profile/${who.photo_path}`));
  assert.equal((await s.app.request(`/api/img/avatar/${mate}?v=vpeace`)).status, 404);
  assert.equal((await s.app.request('/api/avatar?ref=99999999')).status, 404);
  assert.equal(asked.length, 2);
});

/** กระดานแบบตรงไปตรงมา: ถามทีละคนด้วย SQL ง่าย ๆ แล้วเรียงเอง ใช้เทียบกับแบบรวมกลุ่ม */
function plainBoard(db, volunteerId) {
  const all = (sql, ...args) => db.raw.prepare(sql).all(...args);
  const sum = (id, day) => {
    const on = (col) => (day ? `AND date(${col}, '+7 hours') = '${day}'` : '');
    const one = (sql) => Number(db.raw.prepare(sql).get(id).n ?? 0);
    return (
      one(`SELECT SUM(s.merit_points + COALESCE(c.bonus_points, 0)) AS n FROM daily_checkins c JOIN route_stops s ON s.id = c.stop_id WHERE c.volunteer_id = ? ${on('c.checked_in_at')}`) +
      one(`SELECT SUM(m.merit_points) AS n FROM mission_completions c JOIN missions m ON m.id = c.mission_id WHERE c.volunteer_id = ? ${on('c.completed_at')}`) +
      one(`SELECT SUM(m.merit_points) AS n FROM daily_mission_completions c JOIN daily_missions m ON m.id = c.daily_mission_id WHERE c.volunteer_id = ? ${on('c.completed_at')}`) +
      one(`SELECT SUM(points) AS n FROM joy_reward_events WHERE volunteer_id = ? ${day ? `AND reward_date = '${day}'` : ''}`)
    );
  };
  const people = all('SELECT * FROM volunteers WHERE is_test = 0 AND disabled_at IS NULL AND registration_source <> \'demo_seed\' ORDER BY created_at, rowid').map((v) => ({ v, total: sum(v.id), today: sum(v.id, TODAY) }));
  const ranked = [...people].sort((a, b) => b.total - a.total);
  const daily = ranked.filter((p) => p.today > 0).sort((a, b) => b.today - a.today);
  const card = (key) => (p, i) => ({
    position: i + 1,
    id: p.v.id,
    displayName: p.v.display_name,
    teamName: p.v.team_name,
    avatarEmoji: p.v.avatar_emoji,
    avatarUrl: p.v.custom_avatar_url.startsWith('data:') ? `/api/img/avatar/${p.v.id}` : p.v.custom_avatar_url || p.v.avatar_url,
    meritPoints: p[key],
    rank: computeRank(p.total),
  });
  const teams = (list, key) => {
    const totals = [];
    for (const p of list) {
      let team = totals.find((x) => x.teamName === p.v.team_name);
      if (!team) totals.push((team = { teamName: p.v.team_name, totalMerit: 0, memberCount: 0 }));
      team.totalMerit += p[key];
      team.memberCount += 1;
    }
    return totals.sort((a, b) => b.totalMerit - a.totalMerit).slice(0, 5).map((x, i) => ({ position: i + 1, ...x }));
  };
  const totals = ranked.map(card('total'));
  const dailies = daily.map(card('today'));
  const best = teams(daily, 'today').sort((a, b) => b.totalMerit - a.totalMerit || (a.teamName < b.teamName ? -1 : 1))[0];
  return {
    topIndividuals: totals.slice(0, 10),
    topDepartments: teams(ranked, 'total'),
    dailyIndividuals: dailies.slice(0, 10),
    dailyDepartments: teams(daily, 'today'),
    dailyTopDepartment: best ? { teamName: best.teamName, todayPoints: best.totalMerit } : null,
    currentUser: totals.find((p) => p.id === volunteerId) ?? null,
    currentUserDaily: dailies.find((p) => p.id === volunteerId) ?? null,
  };
}

function fillCrowd(db, people = 160) {
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const run = (sql, ...args) => db.raw.prepare(sql).run(...args);
  const ids = (sql) => db.raw.prepare(sql).all().map((r) => r.id);
  const stops = ids('SELECT id FROM route_stops WHERE day_number <= 6');
  const daily = ids('SELECT id FROM daily_missions LIMIT 16');
  const tracks = ids('SELECT id FROM missions LIMIT 12');
  // เวลาคร่อมเที่ยงคืนไทย (17:00 UTC) ทั้งสองด้านของวันนี้
  const at = () => `2027-01-0${3 + Math.floor(rnd() * 3)} ${['16:59:59', '17:00:00', '03:00:00'][Math.floor(rnd() * 3)]}`;
  for (let i = 0; i < people; i += 1) {
    const id = `m-${i}`;
    run(
      `INSERT INTO volunteers (id, display_name, pin_code, team_name, avatar_url, custom_avatar_url, registration_source, created_at, is_test, disabled_at)
       VALUES (?, ?, '1234', ?, ?, ?, ?, ?, ?, ?)`,
      id, `คนที่ ${i}`, `แผนก ${i % 9}`, i % 3 ? '/api/avatar?p=upload%2Fa.jpg' : '', i % 5 ? '' : `data:image/png;base64,${'QUJD'.repeat(i + 3)}`,
      i % 11 ? 'self_registered' : 'demo_seed', `2027-01-01 0${i % 4}:00:00`, i % 13 === 5 ? 1 : 0, i % 17 === 6 ? '2027-01-02 00:00:00' : null,
    );
    if (i % 10 === 0) continue; // คนที่ยังไม่มีแต้ม
    for (const x of stops) if (rnd() < 0.5) run("INSERT INTO daily_checkins (volunteer_id, stop_id, method, bonus_points, checked_in_at) VALUES (?, ?, 'qr', ?, ?)", id, x, rnd() < 0.3 ? 50 : 0, at());
    for (const x of daily) if (rnd() < 0.3) run('INSERT INTO daily_mission_completions (volunteer_id, daily_mission_id, completed_at) VALUES (?, ?, ?)', id, x, at());
    for (const x of tracks) if (rnd() < 0.2) run('INSERT INTO mission_completions (volunteer_id, mission_id, completed_at) VALUES (?, ?, ?)', id, x, at());
    if (rnd() < 0.5) run('INSERT INTO joy_reward_events (volunteer_id, event_key, points, reward_date) VALUES (?, ?, 20, ?)', id, 'minigame:x', rnd() < 0.5 ? TODAY : '2027-01-04');
  }
}

test('Leaderboard equals a plain per-person count for every viewer', async (t) => {
  const s = await setup(t);
  fillCrowd(s.db);
  const noVersion = (body) => JSON.parse(JSON.stringify(body).replace(/(\/api\/img\/avatar\/[^"?]+)\?v=[^"]+/g, '$1'));
  let today = 0;
  for (let i = -1; i < 160; i += 1) {
    const id = i < 0 ? '' : `m-${i}`;
    const { todayDate, currentDay, totalDays, ...board } = noVersion(await s.get(`/api/leaderboard?volunteerId=${id}`));
    assert.deepEqual([todayDate, currentDay, totalDays], [TODAY, 5, 31]);
    assert.deepEqual(board, plainBoard(s.db, id), id);
    today += board.currentUserDaily ? 1 : 0;
  }
  assert.ok(today > 20 && today < 160);
});

test('Leaderboard reuse: my own points are always fresh, others within 30 seconds, an admin change at once', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-05T05:00:00Z') });
  const s = await setup(t);
  const enter = async (displayName) => (await s.send('POST', '/api/auth/enter', { displayName, pinCode: '1212', teamName: 'แผนกทดสอบ' })).body.volunteer.id;
  const [me, friend] = [await enter('ฉันเอง'), await enter('เพื่อน')];
  const board = (id) => s.get(`/api/leaderboard?volunteerId=${id}`);
  const team = (b) => b.topDepartments.find((d) => d.teamName === 'แผนกทดสอบ')?.totalMerit;
  const shown = (b, id) => b.topIndividuals.find((v) => v.id === id)?.meritPoints;
  assert.equal((await board(me)).currentUser.meritPoints, 0);
  const code = s.db.raw.prepare('SELECT daily_code AS code, merit_points AS p FROM route_stops WHERE day_number = 5').get();
  for (const volunteerId of [me, friend]) assert.equal((await s.send('POST', '/api/checkin', { volunteerId, dailyCode: code.code })).status, 200);

  s.db.raw.exec("UPDATE daily_checkins SET checked_in_at = '2027-01-05 05:00:00'"); // SQLite ใช้นาฬิกาจริง ไม่ใช่นาฬิกาจำลอง

  const mine = await board(me);
  const state = await s.get(`/api/state?volunteerId=${me}`);
  assert.equal(mine.currentUser.meritPoints, state.rank.points);
  assert.ok(mine.currentUser.meritPoints >= code.p);
  assert.equal(mine.currentUserDaily.meritPoints, state.stats.todayPoints);
  assert.equal(team(mine), state.rank.points); // แต้มของเพื่อนยังไม่ขึ้น แต่ยอดแผนกตรงกับรายชื่อที่เห็น
  t.mock.timers.tick(30_000);
  assert.ok(shown(await board(me), friend) >= code.p);

  const patch = await s.send('PATCH', `/api/admin/volunteers/${friend}`, { disabled: true }, { 'x-admin-token': 'owner-test' });
  assert.equal(patch.status, 200);
  const after = await board(me);
  assert.equal(shown(after, friend), undefined);
  assert.equal(team(after), state.rank.points);
  assert.equal((await board(friend)).currentUser, null);
});

test('Shared court totals leave out test, closed and sample accounts, and are counted once then reused', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-05T05:00:00Z') });
  const s = await setup(t);
  const run = (sql, ...args) => s.db.raw.prepare(sql).run(...args);
  const stop = s.db.raw.prepare('SELECT id FROM route_stops WHERE day_number = 2').get().id;
  const add = (id, light, extra = {}) => {
    run("INSERT INTO volunteers (id, display_name, pin_code, registration_source, is_test, disabled_at) VALUES (?, ?, '1234', ?, ?, ?)", id, id, extra.source ?? 'self_registered', extra.test ?? 0, extra.closed ?? null);
    run('INSERT INTO court_progress (volunteer_id, level_id, light) VALUES (?, ?, ?)', id, 'd01-1', light);
    run("INSERT INTO daily_checkins (volunteer_id, stop_id, method) VALUES (?, ?, 'qr')", id, stop);
  };
  add('real-1', 3);
  add('real-2', 2);
  add('trial', 3, { test: 1 });
  add('closed', 3, { closed: '2027-01-02 00:00:00' });
  add('sample', 3, { source: 'demo_seed' });
  const court = async (id) => {
    const { togetherLights, friendsByDay, friendsTotal } = await s.get(`/api/court/state?volunteerId=${id}`);
    return { togetherLights, friendsByDay, friendsTotal };
  };
  assert.deepEqual(await court('real-1'), { togetherLights: 5, friendsByDay: { 2: 1 }, friendsTotal: 1 });
  // บัญชีทดลองไม่อยู่ในยอดอยู่แล้ว จึงเห็นคนจริงครบ 2 คน
  assert.deepEqual(await court('trial'), { togetherLights: 5, friendsByDay: { 2: 2 }, friendsTotal: 2 });
  add('real-3', 1);
  assert.equal((await court('real-1')).togetherLights, 5);
  t.mock.timers.tick(10 * 60_000 + 1);
  assert.deepEqual(await court('real-1'), { togetherLights: 6, friendsByDay: { 2: 2 }, friendsTotal: 2 });
});
