import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server/app.mjs';
import { isGuessable } from '../server/admin.mjs';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';
import { OWNER, merit, rootDir, setup } from './admin-setup.mjs';

const NOBODY = { error: 'x' };

test('Gate: closed without a code, throttled per address, audited, and no code in the URL', async (t) => {
  const waits = [];
  const LONG = `${OWNER}-long-enough`;
  const s = await setup(t, { sleep: async (ms) => void waits.push(ms), adminToken: LONG });
  const from = (ip) => ({ 'cf-connecting-ip': ip });
  const me = (token, ip) => s.call('GET', '/api/admin/me', undefined, token, from(ip));
  const staff = await s.staff('ผู้ช่วย', LONG);
  assert.equal((await me(null, '1.1.1.1')).status, 401);
  for (let i = 0; i < 10; i += 1) {
    const wrong = await me(`wrong-${i}`, '1.1.1.1');
    assert.deepEqual([wrong.status, wrong.body.triesLeft], [401, 9 - i]);
  }
  const locked = await me('wrong-again', '1.1.1.1');
  assert.equal(locked.status, 429);
  assert.equal(Number(locked.headers.get('retry-after')), 900);
  assert.equal(locked.body.retryAfter, 900);
  // รหัสผิดถูกตรวจห่างกันอย่างน้อย 1 วินาที ส่งพร้อมกันก็ต่อคิวกัน เกินคิวถูกปัดกลับโดยไม่ตรวจ
  const burst = await Promise.all(Array.from({ length: 40 }, (_, i) => me(`wrong-burst-${i}`, '1.1.1.1')));
  assert.ok(burst.every((r) => r.status === 429));
  assert.deepEqual(waits, Array.from({ length: 25 }, (_, i) => (i + 1) * 1000));
  // คิวเต็มอยู่ รหัสหลักที่ยาวพอเข้าได้ทันที และไม่ล้างจำนวนครั้งที่คนอื่นใส่ผิด
  assert.equal((await me(LONG, '1.1.1.1')).status, 200);
  assert.equal(waits.length, 25);
  assert.equal(s.one('SELECT failures AS n FROM admin_login_failures').n, 36);
  assert.equal((await me(staff, '1.1.1.1')).status, 200); // รหัสสุ่มรายคนเดาไม่ได้ จึงไม่ติดร่างแห
  assert.equal((await me(LONG, '2.2.2.2')).status, 200);
  assert.equal(s.one("SELECT COUNT(*) AS n FROM admin_audit WHERE action = 'login.failed'").n, 10);
  assert.ok(!/wrong-|1\.1\.1\.1/.test(JSON.stringify(s.db.raw.prepare('SELECT * FROM admin_audit').all()) + JSON.stringify(s.db.raw.prepare('SELECT * FROM admin_login_failures').all())));
  assert.equal((await s.call('GET', `/api/admin/export?kind=members&adminToken=${LONG}`, undefined, null)).status, 401);

  assert.equal((await s.call('POST', '/api/admin/logout-check', {}, staff)).status, 200);
  assert.deepEqual(s.lastAudit(), { actor_name: 'ผู้ช่วย', actor_role: 'staff', action: 'logout', target: '' });

  const bare = createApp(() => s.db, {});
  s.db.exec('DELETE FROM admin_users');
  const res = await bare.request('/api/admin/dashboard', { headers: { 'x-admin-token': 'anything' } });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).setup, true);
  // บน Cloudflare (มี DB ผูกอยู่) ADMIN_OPEN ไม่มีผล
  process.env.ADMIN_OPEN = 'on';
  t.after(() => delete process.env.ADMIN_OPEN);
  assert.equal((await bare.request('/api/admin/me')).status, 200);
  assert.equal((await bare.request('/api/admin/me', {}, { DB: {} })).status, 403);
  // เครื่องอื่นในเครือข่ายเดียวกันก็ไม่ได้เข้าเปิดโล่ง
  const via = (remoteAddress) => bare.request('/api/admin/me', {}, { incoming: { socket: { remoteAddress } } });
  assert.equal((await via('192.168.1.20')).status, 403);
  assert.equal((await via('::ffff:127.0.0.1')).status, 200);
});

test('Staff can only do what the plan gives them', async (t) => {
  const s = await setup(t);
  const staff = await s.staff();
  const id = await s.enter('สมาชิกหนึ่ง');
  const allowed = ['/dashboard', '/thanks', '/stops', '/stops/5/code', '/stops/6/code', '/volunteers', `/volunteers/${id}`, '/missions', '/board', '/court-shares', '/announcements', '/export?kind=members', '/feedback', '/feedback.csv', '/me'];
  for (const url of allowed) assert.equal((await s.get(`/api/admin${url}`, staff)).status, 200, url);
  const denied = [
    ['PATCH', '/stops/5'], ['POST', '/stops/5/regenerate-code'], ['PATCH', `/volunteers/${id}`], ['POST', `/volunteers/${id}/reset-pin`],
    ['POST', '/missions/daily'], ['POST', '/directory/import'], ['POST', `/volunteers/${id}/link-preview`], ['POST', `/volunteers/${id}/link-vpeace`],
    ['DELETE', `/volunteers/${id}/link-vpeace`], ['POST', `/volunteers/${id}/merge`], ['PATCH', '/missions/daily/1'], ['POST', '/announcements'],
    ['DELETE', '/announcements/1'], ['GET', '/audit'], ['GET', '/users'], ['POST', '/users'], ['DELETE', '/users/1'], ['PATCH', '/announcements/1'], ['DELETE', '/missions/daily/1'], ['POST', '/merges/x/undo'],
    ['GET', '/directory/import'], ['POST', '/directory/import/undo'], ['GET', '/settings'], ['PATCH', '/settings'],
  ];
  for (const [method, url] of denied) assert.equal((await s.call(method, `/api/admin${url}`, method === 'GET' ? undefined : {}, staff)).status, 403, `${method} ${url}`);
  assert.equal((await s.get('/api/admin/stops/7/code', staff)).status, 403);
  assert.equal((await s.get('/api/admin/stops/7/code')).status, 200);
});

test('Codes: only near days on the dashboard, views are audited without the code, new codes replace old ones', async (t) => {
  const s = await setup(t);
  const id = await s.enter('คนสแกน');
  const near = (await s.get('/api/admin/dashboard')).body;
  assert.deepEqual(near.code, { value: 'DAY05', qrToken: 'DY-STOP-05', guessable: true });
  assert.ok((await s.get('/api/admin/dashboard?day=6')).body.code);
  const far = (await s.get('/api/admin/dashboard?day=7')).body;
  assert.deepEqual([far.code, far.hasCode], [null, true]);
  assert.deepEqual((await s.get('/api/admin/stops/5/code')).body, { dailyCode: 'DAY05', qrToken: 'DY-STOP-05' });

  assert.equal((await s.call('POST', '/api/admin/stops/5/regenerate-code', {})).status, 400);
  const made = (await s.call('POST', '/api/admin/stops/5/regenerate-code', { confirm: true })).body;
  assert.match(made.dailyCode, /^[0-9A-F]{6}$/);
  assert.match(made.qrToken, /^DY-[0-9A-F]{12}$/);
  assert.equal((await s.checkin(id, 5)).status, 404);
  assert.equal((await s.play('/api/checkin', { volunteerId: id, dailyCode: made.dailyCode })).status, 200);

  const list = (await s.get('/api/admin/stops')).body.stops;
  assert.equal(list.length, 31);
  assert.deepEqual([list[4].guessable, list[4].hasCode, list[4].checkins, list[5].guessable], [false, true, 1, true]);
  const leaks = [JSON.stringify(await s.state(id)), JSON.stringify(list), JSON.stringify(s.db.raw.prepare('SELECT * FROM admin_audit').all())];
  for (const text of leaks) assert.ok(!new RegExp(`${made.dailyCode}|${made.qrToken}|DAY0|DY-STOP`).test(text));
  assert.equal(s.one("SELECT COUNT(*) AS n FROM admin_audit WHERE action = 'stop.code_view'").n, 1);
  for (const code of ['DAY01', 'DY-STOP-9', '12345', 'AAAAAA', '012345']) assert.ok(isGuessable(code), code);
  for (const code of ['', '3FA91C', made.qrToken]) assert.ok(!isGuessable(code), code);
});

test('Editing a day: shown to players, bad input refused, two days cannot share a date', async (t) => {
  const s = await setup(t);
  const id = await s.enter('คนดูวัน');
  const res = await s.call('PATCH', '/api/admin/stops/5', { title: ' ชื่อใหม่ ', landmark: 'ลานใหม่' });
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.stop.title, res.body.stop.landmark, res.body.stop.day], ['ชื่อใหม่', 'ลานใหม่', 5]);
  assert.equal((await s.state(id)).routeStops[4].title, 'ชื่อใหม่');
  for (const body of [{ title: '' }, { title: 'ก'.repeat(121) }, { unlockDate: '2027-02-30' }, { unlockDate: 5 }, 'not json', '[]']) {
    assert.equal((await s.call('PATCH', '/api/admin/stops/5', body)).status, 400, JSON.stringify(body).slice(0, 40));
  }
  assert.equal((await s.call('PATCH', '/api/admin/stops/5', { unlockDate: '2027-01-06' })).status, 409);
  assert.equal((await s.call('PATCH', '/api/admin/stops/99', { title: 'x' })).status, 404);
  assert.equal((await s.call('PATCH', '/api/admin/stops/abc', { title: 'x' })).status, 404);
  assert.equal((await s.call('PATCH', '/api/admin/stops/31', { unlockDate: '2027-02-01' })).body.stop.unlockDate, '2027-02-01');
});

test('Dashboard, members and exports equal independent SQL, and leave out test, demo and disabled accounts', async (t) => {
  const s = await setup(t);
  const [c1, c2, c3] = s.codes();
  const [a, b, dept] = [await s.member(c1), await s.member(c2), await s.member(c3)];
  const self = await s.enter('คนลงเอง', 'แผนกใหม่');
  const tester = await s.enter('บัญชีลอง');
  const closed = await s.enter('บัญชีปิด');
  const everyone = [a, b, dept, self, tester, closed];
  s.db.raw.prepare(`UPDATE volunteers SET created_at = '2027-01-04 17:30:00' WHERE id IN (${everyone.map(() => '?')})`).run(...everyone);
  s.db.raw.prepare("UPDATE volunteers SET created_at = '2027-01-04 16:30:00' WHERE id = ?").run(b); // วันที่ 4 ตามเวลาไทย
  const missions = s.db.raw.prepare('SELECT id FROM daily_missions WHERE stop_id = 5 ORDER BY sort_order').all().map((r) => r.id);
  for (const id of everyone) {
    assert.equal((await s.checkin(id, 5)).status, 200);
    await s.play(`/api/daily-missions/${missions[0]}/complete`, { volunteerId: id });
  }
  await s.checkin(a, 4);
  await s.play(`/api/daily-missions/${missions[1]}/complete`, { volunteerId: a });
  await s.play('/api/minigame/claim', { volunteerId: a, score: 5 });
  s.db.exec("UPDATE daily_checkins SET checked_in_at = '2027-01-05 02:00:00'; UPDATE daily_mission_completions SET completed_at = '2027-01-05 16:59:59'");
  s.db.raw.prepare("UPDATE daily_checkins SET checked_in_at = '2027-01-05 17:00:00' WHERE volunteer_id = ?").run(dept); // วันที่ 6 ตามเวลาไทย
  s.db.raw.prepare("INSERT INTO court_progress (volunteer_id, level_id, light, updated_at) VALUES (?, 'd01-1', 3, '2027-01-05 03:00:00'), (?, 'd01-1', 2, '2027-01-05 03:00:00')").run(a, tester);
  assert.equal((await s.call('PATCH', `/api/admin/volunteers/${tester}`, { isTest: true })).body.volunteer.isTest, true);
  assert.equal((await s.call('PATCH', `/api/admin/volunteers/${closed}`, { disabled: true })).body.volunteer.disabled, true);

  const d = (await s.get('/api/admin/dashboard')).body;
  assert.deepEqual([d.date, d.day, d.today, d.stop.unlockDate, d.dayLock], ['2027-01-05', 5, 5, '2027-01-05', false]);
  assert.deepEqual(d.figures, {
    members: 4, newToday: 3, verified: 3, directory: s.one('SELECT COUNT(*) AS n FROM member_directory').n,
    checkedIn: 4, checkedInShare: 1, tappedToday: 4, missionsDone: 5, missionsPossible: 16, activeToday: 4,
  });
  assert.deepEqual(d.byDay.length, 31);
  assert.deepEqual([d.byDay[3], d.byDay[4]], [{ day: 4, checkins: 1, missions: 0 }, { day: 5, checkins: 4, missions: 5 }]);
  assert.deepEqual(d.court, { playersToday: 1, levelsToday: 1, lightsTotal: 3, sharedToday: 0, walksToday: 0 });
  assert.equal(d.departments.reduce((n, x) => n + x.members, 0), 3);
  assert.equal(d.departments.reduce((n, x) => n + x.checkedIn, 0), 3);
  const points = (id) =>
    s.one(
      `SELECT (SELECT COALESCE(SUM(r.merit_points + d.bonus_points), 0) FROM daily_checkins d, route_stops r WHERE r.id = d.stop_id AND d.volunteer_id = ?1)
            + (SELECT COALESCE(SUM(m.merit_points), 0) FROM daily_mission_completions x, daily_missions m WHERE m.id = x.daily_mission_id AND x.volunteer_id = ?1)
            + (SELECT COALESCE(SUM(points), 0) FROM joy_reward_events WHERE volunteer_id = ?1) AS n`,
      id,
    ).n;
  assert.equal(d.departments.reduce((n, x) => n + x.merit, 0), points(a) + points(b) + points(dept));
  assert.equal((await s.get('/api/admin/dashboard?day=4')).body.date, '2027-01-04');
  assert.equal((await s.get('/api/admin/dashboard?day=4')).body.figures.newToday, 1);
  for (const day of ['0', '32', 'x']) assert.equal((await s.get(`/api/admin/dashboard?day=${day}`)).status, 400);
  // นอกช่วงงาน
  s.clock.today = '2026-12-25';
  const early = (await s.get('/api/admin/dashboard')).body;
  assert.deepEqual([early.date, early.day, early.today, early.code], ['2026-12-25', 1, null, null]);
  s.clock.today = '2027-02-09';
  assert.equal((await s.get('/api/admin/dashboard')).body.day, 31);
  s.clock.today = '2027-01-05';

  const list = async (query) => (await s.get(`/api/admin/volunteers?${query}`)).body;
  const all = await list('');
  assert.deepEqual([all.total, all.page, all.pages], [4, 1, 1]);
  for (const item of all.items) assert.equal(item.merit, points(item.id), item.displayName);
  assert.equal(all.items[0].id, a);
  assert.deepEqual([all.items[0].days, all.items[0].missions], [2, 2]);
  assert.match(all.items[0].createdAt, /^2027-01-04T17:30:00Z$/);
  assert.deepEqual((await list('filter=self')).items.map((x) => x.id), [self]);
  assert.equal((await list('filter=verified')).total, 3);
  assert.ok((await list('filter=test')).items.some((x) => x.id === tester && x.isTest));
  assert.deepEqual((await list('filter=disabled')).items.map((x) => x.id), [closed]);
  assert.equal((await list('filter=checkedInToday')).total, 4);
  assert.equal((await list('filter=checkedInToday&day=4')).total, 1);
  assert.equal((await list('filter=notCheckedInToday&day=4')).total, 3);
  assert.deepEqual((await s.find(`#${c2}`)).items.map((x) => x.id), [b]);
  assert.equal((await s.find('คนลง')).total, 1);
  assert.equal((await s.find('ชื่อยาวมากที่ไม่มีใครใช้จริงเลยสักคนเดียว%_')).total, 0);
  assert.equal((await s.find('%')).total, 0); // % ไม่ใช่ตัวแทนอะไรก็ได้
  for (const sort of ['merit', 'name', 'newest', 'days']) assert.equal((await list(`sort=${sort}&page=99`)).items.length, 4, sort);
  assert.equal((await s.get('/api/admin/volunteers?filter=constructor')).status, 400);
  assert.equal((await s.get('/api/admin/volunteers?sort=x')).status, 400);

  const csv = async (query) => (await s.get(`/api/admin/export?${query}`)).text.split('\r\n');
  assert.equal((await csv('kind=members')).length, 5);
  assert.equal((await csv('kind=members&filter=self')).length, 2);
  assert.equal((await csv('kind=day&day=5')).length, 5);
  assert.ok((await csv('kind=day&day=5')).some((line) => line.includes('2027-01-05 09:00')));
  assert.equal((await csv('kind=departments')).length, d.departments.length + 1);
  assert.equal((await s.get('/api/admin/export?kind=x')).status, 400);
  assert.equal((await s.get('/api/admin/export?kind=day&day=77')).status, 400);

  // ฝั่งผู้เล่น: กระดานและยอดทีมไม่มีบัญชีลองและบัญชีที่ปิด
  const board = await s.get(`/api/leaderboard?volunteerId=${tester}`);
  assert.ok(!board.text.includes(tester) && !board.text.includes(closed) && board.text.includes(a));
  assert.equal(board.body.currentUser, null);
  assert.equal((await s.state(a)).coop.totalMerit, [a, b, dept, self].reduce((n, id) => n + points(id), 0));
});

test('CSV cells cannot run as formulas, and the file starts with a BOM', async (t) => {
  const s = await setup(t);
  await s.enter('=HYPERLINK("http://x")', '+แผนก');
  const res = await s.app.request('/api/admin/export?kind=members', { headers: { 'x-admin-token': OWNER } });
  const bytes = new Uint8Array(await res.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.includes(`"'=HYPERLINK(""http://x"")"`) && text.includes(",'+แผนก,"));
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('Organiser check-ins: own method, reason audited, bonuses once, owner can take them back', async (t) => {
  const s = await setup(t);
  const staff = await s.staff('พี่ช่วย');
  const id = await s.enter('ลืมสแกน');
  const add = (body, token = staff) => s.call('POST', `/api/admin/volunteers/${id}/checkins`, body, token);
  for (const body of [{ day: 1 }, { day: 1, reason: ' ' }, { day: 0, reason: 'x' }, { day: '1', reason: 'x' }, { day: 1.5, reason: 'x' }, 'zz']) assert.equal((await add(body)).status, 400);
  assert.equal((await s.call('POST', '/api/admin/volunteers/v-none/checkins', { day: 1, reason: 'x' })).status, 404);
  const bonuses = [];
  for (const day of [1, 2, 3]) bonuses.push((await add({ day, reason: `มือถือเสีย ${day}` })).body.bonusPoints);
  assert.deepEqual(bonuses, [0, 0, 30]);
  const again = await add({ day: 3, reason: 'กดซ้ำ' });
  assert.equal(again.status, 409);
  assert.ok(!s.one("SELECT 1 AS yes FROM admin_audit WHERE target LIKE '%กดซ้ำ%'"));
  assert.deepEqual(s.lastAudit(), { actor_name: 'พี่ช่วย', actor_role: 'staff', action: 'checkin.add', target: `${id} วันที่ 3: มือถือเสีย 3` });

  const base = s.one('SELECT SUM(merit_points) AS n FROM route_stops WHERE day_number <= 3').n;
  assert.equal(await merit(s, id), base + 30); // ครบ 3 วันติดกัน ได้โบนัสครั้งเดียว
  assert.equal((await s.checkin(id, 3)).status, 409);
  assert.equal(await merit(s, id), base + 30);
  const detail = (await s.get(`/api/admin/volunteers/${id}`)).body;
  assert.deepEqual(detail.checkins.map((x) => [x.day, x.method]), [[1, 'organizer'], [2, 'organizer'], [3, 'organizer']]);
  assert.ok(detail.checkins.every((x) => /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(x.at)));
  assert.equal(detail.history.length, 3);

  assert.equal((await s.call('DELETE', `/api/admin/volunteers/${id}/checkins/3`, {})).status, 400);
  assert.equal((await s.call('DELETE', `/api/admin/volunteers/${id}/checkins/9`, { reason: 'x' })).status, 404);
  assert.equal((await s.call('DELETE', `/api/admin/volunteers/${id}/checkins/3`, { reason: 'ใส่ผิดคน' })).body.checkins.length, 2);
  assert.equal(await merit(s, id), s.one('SELECT SUM(merit_points) AS n FROM route_stops WHERE day_number <= 2').n); // โบนัสติดกัน 3 วันไปด้วย
  await add({ day: 3, reason: 'ใส่กลับ' });
  assert.equal(await merit(s, id), base + 30);

  // วันที่ยังไม่มา เพิ่มให้ไม่ได้ ไม่ว่า DAY_LOCK จะเปิดหรือปิด
  assert.equal((await add({ day: 6, reason: 'x' })).status, 400);
  assert.equal((await s.call('POST', '/api/admin/checkins', { ids: [id], day: 6, reason: 'x' }, staff)).status, 400);
});

test('Member edits: rename, team, PIN reset, disable and re-enable', async (t) => {
  const s = await setup(t);
  const id = await s.enter('ชื่อผิด');
  await s.enter('ชื่อชน');
  const patch = (body) => s.call('PATCH', `/api/admin/volunteers/${id}`, body);
  assert.equal((await patch({ displayName: 'ชื่อถูก', teamName: 'แผนกถูก' })).body.volunteer.displayName, 'ชื่อถูก');
  assert.equal((await patch({ displayName: 'ชื่อชน' })).status, 409);
  for (const body of [{ displayName: '' }, { teamName: 'ก'.repeat(81) }, { disabled: 'yes' }, { isTest: 1 }, '{']) assert.equal((await patch(body)).status, 400);
  assert.equal((await s.call('PATCH', '/api/admin/volunteers/v-none', { isTest: true })).status, 404);
  assert.equal((await s.get('/api/admin/volunteers/v-none')).status, 404);

  const reset = (who, body) => s.call('POST', `/api/admin/volunteers/${who}/reset-pin`, body);
  assert.equal((await reset(id, {})).status, 400);
  const { pin } = (await reset(id, { confirm: true })).body;
  assert.match(pin, /^\d{4}$/);
  assert.equal((await s.play('/api/auth/enter', { displayName: 'ชื่อถูก', pinCode: pin })).body.volunteer.id, id);
  assert.ok(!s.db.raw.prepare('SELECT target FROM admin_audit').all().some((r) => r.target.replace(id, '').includes(pin)));
  assert.equal((await reset(await s.member(s.codes()[0]), { confirm: true })).status, 409);

  await s.checkin(id, 1);
  const before = await merit(s, id);
  await patch({ disabled: true });
  assert.equal((await s.call('GET', `/api/state?volunteerId=${id}`, undefined, null)).status, 404);
  const write = await s.checkin(id, 2);
  assert.deepEqual([write.status, write.body.accountClosed], [403, true]);
  assert.equal((await s.play('/api/auth/enter', { displayName: 'ชื่อถูก', pinCode: pin })).status, 403);
  assert.equal((await reset(id, { confirm: true })).status, 409);
  await patch({ disabled: false });
  assert.equal(await merit(s, id), before);
  assert.equal((await s.state(id)).rank.points, before);
});

test('V-PEACE link: preview, faults, one account per code, and undo gives the old name back', async (t) => {
  const s = await setup(t);
  const [code, other] = s.codes();
  const id = await s.enter('ชื่อเล่นเดิม', 'แผนกเดิม');
  const link = (who, body) => s.call('POST', `/api/admin/volunteers/${who}/link-vpeace`, body);
  const look = (who, memberCode) => s.call('POST', `/api/admin/volunteers/${who}/link-preview`, { memberCode });
  const preview = (await look(id, `#${code}`)).body;
  assert.equal(preview.member.memberCode, code);
  assert.equal(preview.conflict, null);
  assert.equal((await look(id, 'nope')).status, 404);
  assert.equal((await look(id, undefined)).status, 400);
  assert.equal((await s.get(`/api/admin/volunteers/${id}/link-preview?memberCode=${code}`)).status, 404); // รหัสไม่อยู่ใน URL
  // เว้นวรรค ขีด และเลขไทย ใช้ได้ทั้งตอนผูกและตอนค้นหา
  const thai = (text) => text.replace(/\d/g, (d) => String.fromCharCode(0x0e50 + Number(d)));
  for (const typed of [` ${code.slice(0, 3)} ${code.slice(3)}`, `${code.slice(0, 2)}-${code.slice(2)}`, thai(code)]) assert.equal((await look(id, typed)).body.member.memberCode, code, typed);
  assert.equal((await link(id, {})).status, 400);
  assert.equal((await link(id, 'bad')).status, 400);
  assert.equal((await link(id, { memberCode: 'nope' })).status, 404);
  assert.equal((await link('v-none', { memberCode: code })).status, 404);
  assert.equal((await s.call('DELETE', `/api/admin/volunteers/${id}/link-vpeace`)).status, 409);

  const linked = (await link(id, { memberCode: `#${code}` })).body.volunteer;
  assert.deepEqual([linked.displayName, linked.source, linked.formerName], [preview.member.fullName, 'vpeace_verified', 'ชื่อเล่นเดิม']);
  for (const q of [code, thai(code), `${code.slice(0, 3)} ${code.slice(3)}`]) assert.deepEqual((await s.find(q)).items.map((v) => v.id), [id], q);
  assert.equal((await link(id, { memberCode: code })).status, 200); // กดซ้ำ ชื่อเดิมไม่หาย
  assert.equal((await link(id, { memberCode: other })).status, 409);
  const second = await s.enter('อีกคน');
  const clash = await link(second, { memberCode: code });
  assert.deepEqual([clash.status, clash.body.conflict.id], [409, id]);
  assert.equal((await look(second, code)).body.conflict.id, id);
  // ชื่อเดิมกับ PIN เดิมยังเข้าบัญชีเดิม
  assert.equal((await s.play('/api/auth/enter', { displayName: 'ชื่อเล่นเดิม', pinCode: '1212' })).body.volunteer.id, id);

  const undone = (await s.call('DELETE', `/api/admin/volunteers/${id}/link-vpeace`)).body.volunteer;
  assert.deepEqual([undone.displayName, undone.team, undone.memberCode, undone.source, undone.formerName], ['ชื่อเล่นเดิม', 'แผนกเดิม', '', 'self_registered', '']);
  assert.equal((await s.call('DELETE', `/api/admin/volunteers/${await s.member(other)}/link-vpeace`)).status, 409);
});

test('Merge: preview changes nothing, points are the union, the emptied account is closed and still opens the right one', async (t) => {
  const s = await setup(t);
  const [code] = s.codes();
  const old = await s.enter('บัญชีเก่า');
  const kept = await s.member(code);
  const friend = await s.enter('เพื่อนร่วมทาง');
  const missions = s.db.raw.prepare('SELECT id FROM daily_missions WHERE stop_id IN (1, 2) ORDER BY id').all().map((r) => r.id);
  for (const day of [1, 2]) await s.checkin(old, day);
  for (const day of [2, 3]) await s.checkin(kept, day);
  s.db.raw.prepare("UPDATE daily_checkins SET bonus_points = 50, bonus_photo_url = 'https://x/y.webp' WHERE volunteer_id = ? AND stop_id = 2").run(old);
  for (const m of missions.slice(0, 5)) await s.play(`/api/daily-missions/${m}/complete`, { volunteerId: old });
  for (const m of missions.slice(4, 6)) await s.play(`/api/daily-missions/${m}/complete`, { volunteerId: kept });
  const track = s.one('SELECT id FROM missions WHERE level_order = 1').id;
  for (const id of [old, kept]) await s.play(`/api/missions/${track}/complete`, { volunteerId: id });
  await s.play('/api/minigame/claim', { volunteerId: old, score: 9 });
  await s.play('/api/minigame/claim', { volunteerId: kept, score: 4 });
  const post = (await s.play('/api/joy-board/posts', { volunteerId: friend, content: 'ปลื้มใจมาก' })).body.postId;
  for (const id of [old, kept]) await s.play(`/api/joy-board/posts/${post}/react`, { volunteerId: id, reactionKey: 'sadhu' });
  await s.play('/api/joy-board/posts', { volunteerId: old, content: 'โพสต์ของบัญชีเก่า' });
  await s.play(`/api/joy-board/posts/${post}/reply`, { volunteerId: old, content: 'สาธุ' });
  s.db.raw
    .prepare("INSERT INTO court_progress (volunteer_id, level_id, light, spark, petals_left, play_json) VALUES (?1, 'd01-1', 3, 0, 1, 'best'), (?1, 'd02-1', 2, 0, 0, 'a'), (?2, 'd01-1', 1, 1, 5, 'x')")
    .run(old, kept);
  s.db.raw.prepare("INSERT INTO court_shares (id, author_id, given_on, from_day, board, petals, proof_json) VALUES ('s1', ?, '2027-01-05', 5, '', 1, '{}')").run(old);
  s.db.raw.prepare("INSERT INTO court_shares (id, author_id, given_on, from_day, board, petals, proof_json) VALUES ('s2', ?, '2027-01-05', 5, '', 1, '{}')").run(friend);
  s.db.raw.prepare("INSERT INTO court_share_traces (share_id, volunteer_id, trail, flower) VALUES ('s2', ?, '0', 'lotus')").run(old);
  s.db.raw.prepare("INSERT INTO court_side (volunteer_id, level_id) VALUES (?, 'd01-3')").run(old);
  s.db.raw.prepare('INSERT INTO referrals (referrer_id, referred_id) VALUES (?, ?)').run(old, kept);
  s.db.raw.prepare("INSERT INTO feedback_reports (receipt_hash, area, kind, contact_id) VALUES ('h', 'app', 'wish', ?)").run(old);

  // สหภาพของสิ่งที่ทำ คิดแยกจากโค้ด
  const union = s.one(
    `SELECT (SELECT SUM(merit_points) FROM route_stops WHERE id IN (SELECT stop_id FROM daily_checkins WHERE volunteer_id IN (?1, ?2))) + 50
          + (SELECT SUM(merit_points) FROM daily_missions WHERE id IN (SELECT daily_mission_id FROM daily_mission_completions WHERE volunteer_id IN (?1, ?2)))
          + (SELECT merit_points FROM missions WHERE id = ?3)
          + (SELECT SUM(points) FROM (SELECT DISTINCT event_key, points FROM joy_reward_events WHERE volunteer_id IN (?1, ?2))) AS n`,
    old, kept, track,
  ).n;
  const merge = (into, body) => s.call('POST', `/api/admin/volunteers/${into}/merge`, body);
  const dump = () => JSON.stringify(['daily_checkins', 'volunteers', 'joy_reward_events', 'court_progress', 'admin_audit'].map((x) => s.db.raw.prepare(`SELECT * FROM ${x}`).all()));
  const before = dump();
  const preview = (await merge(kept, { fromId: old, preview: true })).body;
  assert.equal(dump(), before);
  assert.deepEqual(preview.moves, { checkins: 1, missions: 4, posts: 1, replies: 1, reactions: 0, rewards: 1, games: 0, court: 1, courtShares: 1 });
  assert.deepEqual(preview.skipped, { checkins: 1, missions: 2, posts: 0, replies: 0, reactions: 1, rewards: 2, games: 1, court: 1, courtShares: 0 });
  assert.equal(preview.from.id, old);

  assert.equal((await merge(kept, {})).status, 400);
  assert.equal((await merge(kept, { fromId: kept })).status, 400);
  assert.equal((await merge(kept, { fromId: 'v-none', confirm: true })).status, 404);
  for (const body of [{}, { preview: true, confirm: true }]) assert.equal((await merge(kept, { fromId: old, ...body })).status, 400);
  assert.equal(dump(), before);
  const done = await merge(kept, { fromId: old, confirm: true });
  assert.equal(done.status, 200);
  assert.equal(done.body.volunteer.merit, union);
  assert.ok(union >= preview.into.merit && union >= preview.from.merit);
  assert.deepEqual([done.body.volunteer.days, done.body.volunteer.memberCode], [3, code]);
  assert.deepEqual({ ...s.one("SELECT light, spark, petals_left, play_json FROM court_progress WHERE volunteer_id = ? AND level_id = 'd01-1'", kept) }, { light: 3, spark: 1, petals_left: 5, play_json: 'best' });
  assert.equal(s.one('SELECT best_score AS n FROM minigame_scores WHERE volunteer_id = ?', kept).n, 9);
  assert.equal(s.one("SELECT author_id AS n FROM court_shares WHERE id = 's1'").n, kept);
  assert.equal(s.one('SELECT contact_id AS n FROM feedback_reports').n, kept);
  assert.equal(s.one('SELECT volunteer_id AS n FROM court_share_traces').n, kept);
  assert.equal(s.one('SELECT volunteer_id AS n FROM court_side').n, kept);
  assert.equal(s.one('SELECT COUNT(*) AS n FROM referrals').n, 0);

  const closed = (await s.get(`/api/admin/volunteers/${old}`)).body.volunteer;
  assert.deepEqual([closed.disabled, closed.mergedInto], [true, kept]);
  assert.equal((await merge(kept, { fromId: old, confirm: true })).status, 409);
  assert.equal((await s.call('PATCH', `/api/admin/volunteers/${old}`, { disabled: false })).status, 409);
  assert.equal((await s.play('/api/auth/enter', { displayName: 'บัญชีเก่า', pinCode: '1212' })).body.volunteer.id, kept);
  assert.equal((await s.get(`/api/admin/volunteers/${kept}`)).body.history[0].action, 'volunteer.merge');

  // รวมเข้าบัญชีที่ยังไม่ผูก: V-PEACE ตามไปด้วย และรหัสไม่ค้างที่บัญชีที่ปิด
  const third = await s.enter('บัญชีสาม');
  const moved = (await merge(third, { fromId: kept, confirm: true })).body.volunteer;
  assert.deepEqual([moved.memberCode, moved.source, moved.formerName, moved.merit], [code, 'vpeace_verified', 'บัญชีสาม', union]);
  assert.equal(await s.member(code), third);
  assert.equal((await s.play('/api/auth/enter', { displayName: 'บัญชีเก่า', pinCode: '1212' })).body.volunteer.id, third);
  const tester = await s.enter('ทดลอง');
  await s.call('PATCH', `/api/admin/volunteers/${tester}`, { isTest: true });
  assert.equal((await merge(third, { fromId: tester, confirm: true })).status, 409);
});

test('A merge that fails half way leaves both accounts untouched', async (t) => {
  const s = await setup(t);
  const [a, b] = [await s.enter('หนึ่ง'), await s.enter('สอง')];
  await s.checkin(a, 1);
  s.db.exec("CREATE TRIGGER stop_it BEFORE UPDATE OF merged_into ON volunteers BEGIN SELECT RAISE(ABORT, 'x'); END");
  const real = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args.join(' '));
  try {
    assert.equal((await s.call('POST', `/api/admin/volunteers/${b}/merge`, { fromId: a, confirm: true })).status, 500);
  } finally {
    console.error = real;
  }
  assert.ok(logged.length > 0 && !logged.join().includes('หนึ่ง'));
  assert.equal(s.one('SELECT volunteer_id AS v FROM daily_checkins WHERE volunteer_id IN (?, ?)', a, b).v, a);
});

test('Hidden missions disappear for players, earned points stay, and points cannot be lowered once earned', async (t) => {
  const s = await setup(t);
  const id = await s.enter('ทำภารกิจ');
  const [first, second] = s.db.raw.prepare('SELECT id FROM daily_missions WHERE stop_id = 5 ORDER BY sort_order LIMIT 2').all().map((r) => r.id);
  const track = s.db.raw.prepare('SELECT id FROM missions WHERE track_id = 1 ORDER BY level_order LIMIT 3').all().map((r) => r.id);
  await s.play(`/api/daily-missions/${first}/complete`, { volunteerId: id });
  await s.play(`/api/missions/${track[0]}/complete`, { volunteerId: id });
  const before = await s.state(id);
  const patch = (kind, who, body) => s.call('PATCH', `/api/admin/missions/${kind}/${who}`, body);
  const res = await patch('daily', first, { hidden: true });
  assert.deepEqual([res.body.mission.hidden, res.body.mission.done, res.body.mission.day], [true, 1, 5]);
  await patch('track', track[1], { hidden: true });

  const after = await s.state(id);
  assert.equal(after.rank.points, before.rank.points);
  assert.equal(after.coop.totalMerit, before.coop.totalMerit);
  assert.equal(after.routeStops[4].dailyEarnedPoints, before.routeStops[4].dailyEarnedPoints);
  assert.equal(after.routeStops[4].dailyMissions.length, 3);
  assert.ok(!after.routeStops[4].dailyMissions.some((m) => m.id === first));
  // ภารกิจที่ซ่อนไม่ขวางขั้นถัดไป
  const nodes = after.tracks.find((x) => x.id === 1).missions;
  assert.deepEqual([nodes[1].id, nodes[1].status], [track[2], 'unlocked']);
  assert.equal((await s.play(`/api/missions/${track[1]}/complete`, { volunteerId: id })).status, 404);
  assert.equal((await s.play(`/api/missions/${track[2]}/complete`, { volunteerId: id })).status, 200);
  assert.equal((await s.play(`/api/daily-missions/${first}/complete`, { volunteerId: await s.enter('มาทีหลัง') })).status, 404);

  const points = res.body.mission.meritPoints;
  assert.equal((await patch('daily', first, { meritPoints: points - 10 })).status, 409);
  assert.equal((await patch('daily', first, { meritPoints: points + 10 })).body.mission.meritPoints, points + 10);
  assert.equal((await patch('daily', second, { meritPoints: 10, title: 'ชื่อใหม่', guidanceTip: 'ยิ้มไว้' })).body.mission.title, 'ชื่อใหม่');
  for (const body of [{ meritPoints: 501 }, { meritPoints: -1 }, { meritPoints: '50' }, { title: '' }, { hidden: 1 }, '!']) assert.equal((await patch('daily', second, body)).status, 400);
  assert.equal((await patch('other', second, { hidden: true })).status, 400);
  assert.equal((await patch('constructor', second, { hidden: true })).status, 400);
  assert.equal((await patch('daily', 99999, { hidden: true })).status, 404);
  const list = (await s.get('/api/admin/missions')).body;
  assert.equal(list.daily.length, 124);
  assert.ok(list.tracks[0].missions.length >= 3 && list.daily.find((m) => m.id === first).hidden);
  await patch('daily', first, { hidden: false });
  assert.equal((await s.state(id)).routeStops[4].dailyMissions.length, 4);
});

test('Hidden posts and replies disappear for players with their pictures and notices, and can come back', async (t) => {
  const s = await setup(t);
  const staff = await s.staff();
  const [author, friend] = [await s.enter('คนโพสต์'), await s.enter('คนตอบ')];
  const image = `data:image/png;base64,${'QUJD'.repeat(50)}`;
  const post = (await s.play('/api/joy-board/posts', { volunteerId: author, content: 'รูปวันนี้', imageDataUrl: image })).body.postId;
  await s.play('/api/joy-board/posts', { volunteerId: author, content: 'ไม่มีรูป' });
  const reply = (await s.play(`/api/joy-board/posts/${post}/reply`, { volunteerId: friend, content: 'คำตอบไม่เหมาะ' })).body.replyId;
  const points = await merit(s, friend);
  const board = async (query = '') => (await s.get(`/api/admin/board${query}`, staff)).body;
  const start = s.one('SELECT (SELECT COUNT(*) FROM joy_posts) + (SELECT COUNT(*) FROM joy_replies) AS n').n;
  assert.equal((await board()).total, start);
  const [pictured] = (await board('?filter=image')).items;
  assert.deepEqual([pictured.id, pictured.kind, pictured.replies], [post, 'post', 1]);
  assert.ok((await board()).items.every((x) => !('image_url' in x) && !JSON.stringify(x).includes('base64')));

  const hide = (kind, id, body) => s.call('PATCH', `/api/admin/board/${kind}/${id}`, body, staff);
  const playerView = async () => (await s.call('GET', `/api/joy-board?volunteerId=${author}`, undefined, null)).text;
  const notices = async () => (await s.call('GET', `/api/notifications?volunteerId=${author}`, undefined, null)).body;
  assert.equal((await notices()).items.length, 1);
  assert.equal((await hide('reply', reply, { hidden: true, reason: 'ไม่สุภาพ' })).body.item.hidden, true);
  assert.ok(!(await playerView()).includes('คำตอบไม่เหมาะ'));
  assert.equal((await notices()).items.length, 0);
  assert.equal(s.lastAudit().target, `คำตอบ #${reply} ในโพสต์ #${post} ของ คนตอบ: ไม่สุภาพ`);

  assert.equal((await hide('post', post, { hidden: true })).status, 200);
  assert.match(s.lastAudit().target, new RegExp(`^โพสต์ #${post} ".*" ของ คนโพสต์$`));
  assert.ok(!(await playerView()).includes('รูปวันนี้'));
  assert.equal((await s.call('GET', `/api/img/joy/${post}`, undefined, null)).status, 404);
  assert.equal((await s.app.request(pictured.imageUrl)).status, 404); // ลิงก์ที่เคยได้ไปก่อนซ่อนก็เปิดไม่ได้
  const [locked] = (await board('?filter=hidden')).items.filter((x) => x.kind === 'post');
  assert.deepEqual([pictured.imageLocked, locked.imageLocked], [false, true]);
  assert.equal((await s.app.request(locked.imageUrl)).status, 401);
  const seen = await s.app.request(locked.imageUrl, { headers: { 'x-admin-token': staff } });
  assert.deepEqual([seen.status, seen.headers.get('content-type'), seen.headers.get('cache-control')], [200, 'image/png', 'no-store']);
  assert.equal((await s.play(`/api/joy-board/posts/${post}/react`, { volunteerId: friend, reactionKey: 'joy' })).status, 404);
  assert.equal((await s.play(`/api/joy-board/posts/${post}/reply`, { volunteerId: friend, content: 'x' })).status, 404);
  assert.equal(await merit(s, friend), points);
  assert.equal((await board('?filter=hidden')).total, 2);
  await hide('post', post, { hidden: false });
  assert.ok((await playerView()).includes('รูปวันนี้'));

  for (const [kind, id, body, status] of [['post', post, {}, 400], ['x', post, { hidden: true }, 400], ['post', 9999, { hidden: true }, 404], ['reply', 'a', { hidden: true }, 404]]) {
    assert.equal((await hide(kind, id, body)).status, status);
  }
  assert.equal((await s.get('/api/admin/board?filter=x')).status, 400);
});

test('Shared courts: no author anywhere, hide and show', async (t) => {
  const s = await setup(t);
  const author = await s.enter('คนจัดลานลับ');
  const width = Number((await import('../src/game/make/court.ts')).MAKE_W);
  s.db.raw.prepare("INSERT INTO court_shares (id, author_id, given_on, from_day, board, petals, proof_json) VALUES ('court-1', ?, '2027-01-05', 5, ?, 1, '{}')").run(author, '.'.repeat(width * 3));
  const list = await s.get('/api/admin/court-shares?day=5');
  assert.deepEqual(list.body.items, [{ id: 'court-1', day: 5, rows: Array(3).fill('.'.repeat(width)), walks: 0, sadhus: 0, hidden: false }]);
  assert.equal((await s.get('/api/admin/court-shares?day=6')).body.total, 0);
  assert.equal((await s.get('/api/admin/court-shares?day=x')).status, 400);
  const hidden = await s.call('PATCH', '/api/admin/court-shares/court-1', { hidden: true });
  assert.equal(hidden.body.item.hidden, true);
  const audit = await s.get('/api/admin/audit');
  for (const text of [list.text, hidden.text, audit.text]) assert.ok(!text.includes(author) && !text.includes('คนจัดลานลับ'));
  assert.equal((await s.call('PATCH', '/api/admin/court-shares/court-1', { hidden: 'x' })).status, 400);
  assert.equal((await s.call('PATCH', '/api/admin/court-shares/none', { hidden: true })).status, 404);
});

test('Announcements: validated, shown only while they run, important first, removable', async (t) => {
  const s = await setup(t);
  const id = await s.enter('คนอ่านประกาศ');
  const post = (body) => s.call('POST', '/api/admin/announcements', body);
  const shown = async () => (await s.state(id)).announcement;
  assert.equal(await shown(), null);
  const ok = { text: 'พรุ่งนี้นัดหกโมงเช้า', tone: 'info', endsAt: '2027-01-05T12:00' }; // ไม่บอกเขต = เวลาไทย
  for (const extra of [{ text: '' }, { text: 'ก'.repeat(161) }, { tone: 'loud' }, { endsAt: undefined }, { endsAt: '2027-01-05' }, { endsAt: '2027-01-05T02:00:00Z' }, { startsAt: '2027-01-06T00:00:00Z' }, { startsAt: 'x' }]) {
    assert.equal((await post({ ...ok, ...extra })).status, 400, JSON.stringify(extra).slice(0, 60));
  }
  const made = await post(ok);
  assert.equal(made.status, 201);
  assert.deepEqual([made.body.items[0].endsAt, made.body.items[0].active], ['2027-01-05T05:00:00.000Z', true]);
  assert.deepEqual(await shown(), { id: made.body.items[0].id, text: ok.text, tone: 'info' });
  await post({ ...ok, text: 'งดจัดกิจกรรมช่วงบ่าย', tone: 'important', endsAt: '2027-01-05T11:00:00+07:00' });
  await post({ ...ok, text: 'ยังไม่ถึงเวลา', tone: 'important', startsAt: '2027-01-05T04:30:00Z' });
  assert.equal((await shown()).text, 'งดจัดกิจกรรมช่วงบ่าย');
  s.clock.now = '2027-01-05T04:00:00.000Z';
  assert.equal((await shown()).text, ok.text);
  s.clock.now = '2027-01-05T05:00:00.000Z';
  assert.equal(await shown(), null);
  const { items } = (await s.get('/api/admin/announcements')).body;
  assert.equal((await s.call('DELETE', `/api/admin/announcements/${items[0].id}`)).body.items.length, 2);
  assert.equal((await s.call('DELETE', `/api/admin/announcements/${items[0].id}`)).status, 404);
});

test('Audit: pages, filters, ISO times', async (t) => {
  const s = await setup(t);
  const staff = await s.staff('พี่บันทึก');
  for (let i = 0; i < 55; i += 1) await s.call('POST', '/api/admin/logout-check', {}, staff);
  const first = (await s.get('/api/admin/audit')).body;
  assert.deepEqual([first.total, first.page, first.pages, first.entries.length], [56, 1, 2, 50]);
  assert.equal((await s.get('/api/admin/audit?page=2')).body.entries.length, 6);
  assert.equal((await s.get(`/api/admin/audit?action=logout&actor=${encodeURIComponent('พี่บันทึก')}`)).body.total, 55);
  assert.equal((await s.get('/api/admin/audit?action=nope')).body.total, 0);
  assert.ok(first.actions.includes('logout') && first.actors.includes('พี่บันทึก'));
  assert.match(first.entries[0].createdAt, /^\d{4}-\d\d-\d\dT[\d:]+Z$/);
  assert.ok((await s.get('/api/admin/users')).body.users.every((u) => /Z$/.test(u.createdAt)));
});

test('Attention list points at what needs doing', async (t) => {
  const s = await setup(t);
  const id = await s.enter('คนแจ้ง');
  await s.enter('อีกคน');
  s.db.exec("INSERT INTO feedback_reports (receipt_hash, area, kind) VALUES ('h', 'app', 'wish')");
  s.db.exec("UPDATE route_stops SET daily_code = '' WHERE day_number = 9");
  s.db.exec("UPDATE volunteers SET member_code = 'X1' WHERE id IN (SELECT id FROM volunteers LIMIT 2)");
  s.db.raw.prepare("INSERT INTO joy_posts (volunteer_id, content, image_url, created_at) VALUES (?, 'x', 'https://x/a.webp', '2027-01-05T01:00:00.000Z')").run(id);
  await s.get('/api/admin/me', 'wrong');
  const kinds = async (token) => Object.fromEntries((await s.get('/api/admin/dashboard', token)).body.attention.map((a) => [a.kind, [a.count, a.section]]));
  assert.deepEqual(await kinds(), {
    feedback: [1, 'feedback'], noCode: [1, 'stops'], guessable: [27, 'stops'], newImages: [1, 'board'], duplicateLink: [1, 'members'], shortMaster: [1, 'admins'], loginFailed: [1, 'admins'],
  });
  const helper = await kinds(await s.staff());
  assert.deepEqual(helper, { feedback: [1, 'feedback'], newImages: [1, 'board'] }); // ผู้ช่วยเห็นเฉพาะเรื่องที่ตัวเองทำได้
});

test('migration-admin2, 3 and 4 together match schema.sql, keep data, and a second run changes nothing', () => {
  const read = (name) => fs.readFileSync(path.join(rootDir, 'db', name), 'utf-8').replace(/\r\n/g, '\n');
  const [first, second, fourth] = ['migration-admin2.sql', 'migration-admin3.sql', 'migration-admin4.sql'].map(read);
  const added = [...(first + second).matchAll(/ALTER TABLE (\w+) ADD COLUMN (\w+) (.+);/g)].map(([, table, column, type]) => ({ table, column, type }));
  assert.equal(added.length, 13);
  // schema.sql ก่อนงานนี้ = ตัดตาราง index และคอลัมน์ที่ migration เพิ่มออก
  let old = read('schema.sql').split('-- ประกาศถึงผู้เล่นทุกคน')[0].replace(/ -- .*$/gm, '');
  for (const { column, type } of added) old = old.replace(new RegExp(`,?\\n  ${column} ${type}(?=,?\\n)`, 'g'), (m) => (m.startsWith(',') ? '' : ''));
  old = old.replace(/,(\s*,)+/g, ',').replace(/,(\s*\n\))/g, '$1');
  const shape = (db) => ({
    columns: db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({ name }) => [
      name,
      db.prepare(`PRAGMA table_info(${name})`).all().map((c) => `${c.name} ${c.type} ${c.notnull} ${c.dflt_value} ${c.pk}`).sort(),
    ]),
    indexes: db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name").all().map((r) => ({ ...r })),
  });
  const migrated = new DatabaseSync(':memory:');
  migrated.exec(old);
  for (const { table, column } of added.filter((x) => x.table !== 'admin_login_failures')) assert.ok(!migrated.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column), `${table}.${column}`);
  migrated.exec("INSERT INTO volunteers (id, display_name, pin_code) VALUES ('v1', 'ยังอยู่', '1234')");
  migrated.exec(first);
  migrated.exec(second);
  migrated.exec(fourth);
  const fresh = new DatabaseSync(':memory:');
  fresh.exec(read('schema.sql'));
  assert.deepEqual(shape(migrated), shape(fresh));

  migrated.exec("UPDATE volunteers SET is_test = 1 WHERE id = 'v1'");
  const before = shape(migrated);
  migrated.exec(fourth);
  for (const migration of [first, second]) assert.throws(() => migrated.exec(migration), /duplicate column/);
  assert.deepEqual(shape(migrated), before);
  assert.deepEqual({ ...migrated.prepare('SELECT display_name, is_test FROM volunteers').get() }, { display_name: 'ยังอยู่', is_test: 1 });
  migrated.close();
  fresh.close();
});

test('A local database from before this change opens, and organiser edits survive a restart', (t) => {
  const db = createLocalSqliteAdapter(':memory:');
  t.after(() => db.close());
  initializeDatabase(db, rootDir);
  db.exec("INSERT INTO volunteers (id, display_name, pin_code) VALUES ('v1', 'ยังอยู่', '1234')");
  db.exec("UPDATE route_stops SET title = 'แก้แล้ว', daily_code = 'ABC123' WHERE day_number = 5; UPDATE daily_missions SET merit_points = 77 WHERE id = 1");
  db.exec('DROP INDEX idx_volunteers_people; DROP INDEX idx_volunteers_left_out; ALTER TABLE volunteers DROP COLUMN is_test');
  initializeDatabase(db, rootDir);
  assert.deepEqual({ ...db.raw.prepare('SELECT title, daily_code FROM route_stops WHERE day_number = 5').get() }, { title: 'แก้แล้ว', daily_code: 'ABC123' });
  assert.equal(db.raw.prepare('SELECT merit_points AS n FROM daily_missions WHERE id = 1').get().n, 77);
  assert.equal(db.raw.prepare('SELECT SUM(is_test) AS n FROM volunteers').get().n, 0);
});

test('Heavy lists read indexes, never whole member rows with pictures', async (t) => {
  const s = await setup(t);
  const seen = [];
  const spy = { ...s.db, prepare: (sql) => (seen.push(sql), s.db.prepare(sql)) };
  const app = createApp(() => spy, { getTodayDate: () => '2027-01-05', adminToken: OWNER });
  for (const url of ['dashboard', 'volunteers', 'volunteers?sort=name', 'volunteers?filter=notCheckedInToday&sort=days', 'stops', 'missions']) {
    assert.equal((await app.request(`/api/admin/${url}`, { headers: { 'x-admin-token': OWNER } })).status, 200);
  }
  for (const sql of seen.filter((x) => /^\s*SELECT/.test(x) && !x.includes('FROM admin_'))) {
    const plan = s.db.raw.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail);
    for (const step of plan) {
      assert.ok(!/CORRELATED/.test(step), sql.slice(0, 200));
      if (/^SCAN (v|volunteers)\b/.test(step)) assert.match(step, /idx_volunteers_(people|left_out)/, sql.slice(0, 200));
    }
  }
});

test('A database error answers in Thai without details', async (t) => {
  const s = await setup(t);
  s.db.exec('DROP TABLE announcements');
  const real = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args.join(' '));
  try {
    const res = await s.get('/api/admin/announcements');
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { ...NOBODY, error: 'ระบบขัดข้องชั่วคราว ลองอีกครั้งนะ' });
  } finally {
    console.error = real;
  }
  assert.ok(!logged.join().includes('announcements WHERE'));
});
