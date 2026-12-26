import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';
import { pageHeaders, parseHeaders } from '../server/headers.mjs';
import { merit, rootDir, setup } from './admin-setup.mjs';

const PNG = `data:image/png;base64,${'QUJD'.repeat(50)}`;
const read = (name) => fs.readFileSync(path.join(rootDir, 'db', name), 'utf-8');
const pointsOfDay = (s, day) => s.one('SELECT merit_points AS n FROM route_stops WHERE day_number = ?', day).n;

test('Removing a check-in says the exact points first, and takes only the streak rewards that no longer hold', async (t) => {
  const s = await setup(t);
  s.clock.today = '2027-01-09';
  const id = await s.enter('มาทุกวัน');
  for (let day = 1; day <= 8; day += 1) assert.equal((await s.checkin(id, day)).status, 200);
  await s.play('/api/checkin/photo', { volunteerId: id, stopId: s.one('SELECT id FROM route_stops WHERE day_number = 4').id, photoDataUrl: PNG });
  const url = (day) => `/api/admin/volunteers/${id}/checkins/${day}`;
  const start = await merit(s, id);

  // ออกวันแรก: วันที่ 2-8 ยังติดกัน 7 วัน
  const first = (await s.get(`${url(1)}/removal`)).body;
  assert.deepEqual(first, { day: 1, method: 'daily_code', allowed: true, reason: '', points: { checkin: pointsOfDay(s, 1), photo: 0, streak: 0, total: pointsOfDay(s, 1) }, streaks: [], undoUntil: null });
  assert.equal(await merit(s, id), start); // แค่ถาม ยังไม่เปลี่ยนอะไร

  // ออกวันที่ 4: เหลือ 3 กับ 4 วันติดกัน โบนัส 7 วันหาย โบนัส 3 วันอยู่
  const middle = (await s.get(`${url(4)}/removal`)).body;
  assert.deepEqual([middle.points, middle.streaks], [{ checkin: pointsOfDay(s, 4), photo: 50, streak: 100, total: pointsOfDay(s, 4) + 150 }, [7]]);
  const done = await s.call('DELETE', url(4), { reason: 'บันทึกผิดคน' });
  assert.deepEqual(done.body.removed, middle.points);
  assert.equal(await merit(s, id), start - middle.points.total);
  assert.equal(s.lastAudit().target, `${id} วันที่ 4 (daily_code) ${middle.points.total} ดวงบุญ: บันทึกผิดคน`);
  assert.deepEqual(s.db.raw.prepare("SELECT event_key AS k FROM joy_reward_events WHERE volunteer_id = ? AND event_key LIKE 'streak:%'").all(id).map((r) => r.k), ['streak:3']);

  // เช็กอินกลับมาเอง ได้โบนัสคืน
  assert.equal((await s.checkin(id, 4)).body.streakBonusPoints, 100);
  assert.equal((await s.get(`${url(20)}/removal`)).status, 404);
  assert.equal((await s.get(`/api/admin/volunteers/v-none/checkins/1/removal`)).status, 404);
});

test('A helper can undo a check-in they added themselves within ten minutes, and nothing else', async (t) => {
  const s = await setup(t);
  const [mine, other] = [await s.staff('พี่หนึ่ง'), await s.staff('พี่สอง')];
  await s.call('POST', '/api/admin/users', { displayName: 'หัวหน้าแก้ว', role: 'owner' });
  const id = await s.enter('คนถูกกดผิด');
  await s.checkin(id, 1);
  const add = () => s.call('POST', `/api/admin/volunteers/${id}/checkins`, { day: 2, reason: 'มือถือดับ' }, mine);
  await add();
  const at = (time) => s.db.raw.prepare("UPDATE daily_checkins SET checked_in_at = ? WHERE volunteer_id = ? AND method = 'organizer'").run(time, id);
  at('2027-01-05 02:55:00');
  const url = (day) => `/api/admin/volunteers/${id}/checkins/${day}`;
  const rows = async (token) => (await s.get(`/api/admin/volunteers/${id}`, token)).body.checkins.map((c) => [c.day, c.addedBy, c.canRemove, c.undoUntil]);
  assert.deepEqual(await rows(mine), [[1, null, false, null], [2, 'พี่หนึ่ง', true, '2027-01-05T03:05:00.000Z']]);
  assert.deepEqual((await rows(other)).map((r) => r[2]), [false, false]);
  assert.deepEqual((await rows()).map((r) => r[2]), [true, true]);

  for (const [token, day] of [[mine, 1], [other, 2]]) {
    const no = await s.call('DELETE', url(day), { reason: 'x' }, token);
    assert.equal(no.status, 403);
    assert.match(no.body.error, /หัวหน้าแก้ว/);
    const ask = (await s.get(`${url(day)}/removal`, token)).body;
    assert.deepEqual([ask.allowed, ask.reason], [false, no.body.error]);
  }
  at('2027-01-05 02:50:00'); // ครบ 10 นาทีพอดี
  assert.equal((await s.call('DELETE', url(2), { reason: 'x' }, mine)).status, 403);
  at('2027-01-05 02:50:01');
  assert.equal((await s.get(`${url(2)}/removal`, mine)).body.allowed, true);
  assert.equal((await s.call('DELETE', url(2), { reason: 'กดผิดคน' }, mine)).status, 200);
  assert.deepEqual([s.lastAudit().actor_name, s.lastAudit().action], ['พี่หนึ่ง', 'checkin.remove']);
  assert.deepEqual((await rows()).map((r) => r[0]), [1]);
});

test('Checking in several people: one reason, one batch, a result for each, bonuses as if done one by one', async (t) => {
  const s = await setup(t);
  const staff = await s.staff();
  const [a, b, closed, friend] = [await s.enter('หนึ่ง'), await s.enter('สอง'), await s.enter('ปิดแล้ว'), await s.enter('เพื่อนชวนมา')];
  for (const day of [3, 4]) await s.checkin(a, day);
  await s.checkin(b, 5);
  await s.call('PATCH', `/api/admin/volunteers/${closed}`, { disabled: true });
  s.db.raw.prepare('INSERT INTO referrals (referrer_id, referred_id) VALUES (?, ?)').run(b, friend);
  const before = await merit(s, b);
  const send = (body) => s.call('POST', '/api/admin/checkins', body, staff);
  const res = await send({ ids: [a, b, closed, 'v-none', friend, a], day: 5, reason: 'เน็ตล่มที่ประตู' });
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.day, res.body.added], [5, 2]);
  assert.deepEqual(res.body.results, [
    { id: a, displayName: 'หนึ่ง', status: 'added', bonusPoints: 30 },
    { id: b, displayName: 'สอง', status: 'already', bonusPoints: 0 },
    { id: closed, displayName: 'ปิดแล้ว', status: 'disabled', bonusPoints: 0 },
    { id: 'v-none', displayName: '', status: 'notFound', bonusPoints: 0 },
    { id: friend, displayName: 'เพื่อนชวนมา', status: 'added', bonusPoints: 20 },
  ]);
  assert.equal(await merit(s, b), before + 30); // คนชวนได้ด้วย
  const logs = s.db.raw.prepare("SELECT target FROM admin_audit WHERE action = 'checkin.add' ORDER BY id").all().map((r) => r.target);
  assert.deepEqual(logs.sort(), [a, friend].map((id) => `${id} วันที่ 5: เน็ตล่มที่ประตู`).sort());
  assert.equal((await send({ ids: [a, friend], day: 5, reason: 'อีกครั้ง' })).body.added, 0);
  assert.equal(await merit(s, b), before + 30);

  const many = Array.from({ length: 50 }, (_, i) => `m-${i}`);
  for (const id of many) s.db.raw.prepare("INSERT INTO volunteers (id, display_name, pin_code) VALUES (?, ?, '1')").run(id, id);
  assert.equal((await send({ ids: many, day: 5, reason: 'ทั้งแผนก' })).body.added, 50);
  for (const body of [{ ids: [...many, 'x'], day: 4, reason: 'x' }, { ids: [], day: 4, reason: 'x' }, { ids: [1], day: 4, reason: 'x' }, { day: 4, reason: 'x' }, { ids: [a], day: 40, reason: 'x' }, { ids: [a], day: 4 }]) {
    assert.equal((await send(body)).status, 400);
  }
});

test('Pictures: an organiser or helper can clear a member picture and a check-in photo, points stay', async (t) => {
  const s = await setup(t);
  const staff = await s.staff();
  const id = await s.member(s.codes()[0]);
  const url = `/api/admin/volunteers/${id}`;
  const detail = async () => (await s.get(url, staff)).body;
  const vpeace = (await detail()).volunteer.avatarUrl;
  assert.equal((await detail()).volunteer.ownPicture, false);
  assert.equal((await s.call('DELETE', `${url}/avatar`, {}, staff)).status, 404);
  await s.play('/api/profile/avatar', { volunteerId: id, customAvatarUrl: PNG });
  await s.checkin(id, 5);
  await s.play('/api/checkin/photo', { volunteerId: id, stopId: s.one('SELECT id FROM route_stops WHERE day_number = 5').id, photoDataUrl: PNG });
  const points = await merit(s, id);
  const full = await detail();
  assert.equal(full.volunteer.ownPicture, true);
  assert.ok(!JSON.stringify(full).includes('base64'));
  assert.equal((await s.app.request(full.checkins[0].photoUrl)).headers.get('content-type'), 'image/png');

  const cleared = await s.call('DELETE', `${url}/avatar`, { reason: 'ไม่ใช่รูปคน' }, staff);
  assert.deepEqual([cleared.body.volunteer.avatarUrl, cleared.body.volunteer.ownPicture], [vpeace, false]);
  assert.deepEqual([s.lastAudit().action, s.lastAudit().target.endsWith(': ไม่ใช่รูปคน')], ['volunteer.clear_picture', true]);
  const photo = await s.call('DELETE', `${url}/checkins/5/photo`, {}, staff);
  assert.deepEqual([photo.body.checkins[0].day, photo.body.checkins[0].photoUrl], [5, '']);
  assert.equal((await s.app.request(full.checkins[0].photoUrl)).status, 404);
  assert.equal(await merit(s, id), points);
  assert.equal(s.lastAudit().action, 'checkin.clear_photo');
  assert.equal((await s.call('DELETE', `${url}/checkins/5/photo`, {}, staff)).status, 404);
});

test('Days: new points count from now on, earned points stay everywhere, and the story can be edited', async (t) => {
  const s = await setup(t);
  const [early, late] = [await s.enter('มาก่อน', 'แผนกเดียว'), await s.enter('มาทีหลัง', 'แผนกเดียว')];
  const old = pointsOfDay(s, 5);
  await s.checkin(early, 5);
  s.db.exec("UPDATE daily_checkins SET checked_in_at = '2027-01-05 02:00:00'");
  const id = s.one('SELECT id FROM route_stops WHERE day_number = 5').id;
  const patch = (body) => s.call('PATCH', `/api/admin/stops/${id}`, body);
  const everywhere = async (who) => {
    const state = await s.state(who);
    const board = (await s.get(`/api/leaderboard?volunteerId=${who}`)).body;
    assert.deepEqual([state.stats.todayPoints, board.currentUser.meritPoints, board.currentUserDaily.meritPoints, await merit(s, who), state.routeStops[4].dailyEarnedPoints], Array(5).fill(state.rank.points));
    return state;
  };
  for (const points of [old - 30, old + 20]) {
    assert.equal((await patch({ meritPoints: points })).body.stop.meritPoints, points);
    assert.equal((await everywhere(early)).rank.points, old);
  }
  assert.equal(s.lastAudit().target, `วันที่ 5: ดวงบุญ ${old - 30} → ${old + 20}`);
  assert.equal((await s.checkin(late, 5)).body.basePoints, old + 20);
  s.db.exec("UPDATE daily_checkins SET checked_in_at = '2027-01-05 02:00:00'");
  assert.equal((await everywhere(late)).rank.points, old + 20);
  assert.equal((await s.state(early)).coop.totalMerit, 2 * old + 20);
  assert.equal((await s.get(`/api/admin/volunteers/${early}/checkins/5/removal`)).body.points.total, old);
  // รวมบัญชี: แต้มที่มากกว่าของวันเดียวกันตามมา
  assert.equal((await s.call('POST', `/api/admin/volunteers/${early}/merge`, { fromId: late, confirm: true })).status, 200);
  assert.equal(await merit(s, early), old + 20);

  const story = { storyTitle: 'เรื่องใหม่', storySubtitle: '', storyBody: 'บรรทัดแรก\r\nบรรทัดสอง\u0007' };
  assert.deepEqual((({ storyTitle, storySubtitle, storyBody }) => [storyTitle, storySubtitle, storyBody])((await patch(story)).body.stop), ['เรื่องใหม่', '', 'บรรทัดแรก\nบรรทัดสอง']);
  const shown = (await s.state(early)).routeStops[4];
  assert.deepEqual([shown.story.title, shown.story.subtitle, shown.story.body], ['เรื่องใหม่', shown.landmarkName, 'บรรทัดแรก\nบรรทัดสอง']);
  for (const body of [{ meritPoints: 501 }, { meritPoints: -1 }, { meritPoints: '5' }, { meritPoints: 1.5 }, { storyTitle: 'ก'.repeat(121) }, { storyBody: 7 }]) assert.equal((await patch(body)).status, 400);
  assert.match((await patch({ meritPoints: 501 })).body.error, /0 ถึง 500/);
});

test('Day texts carry no date, new or migrated, and words an organiser wrote stay', (t) => {
  const texts = (db) => db.raw.prepare('SELECT day_number, landmark_name, description, story_subtitle, story_body FROM route_stops ORDER BY day_number').all().map((r) => ({ ...r }));
  const open = () => {
    const db = createLocalSqliteAdapter(':memory:');
    t.after(() => db.close());
    initializeDatabase(db, rootDir);
    return db;
  };
  const fresh = open();
  const clean = texts(fresh);
  assert.equal(clean.length, 31);
  for (const r of clean) {
    assert.ok(!/\d+ ม\.ค\./.test(r.landmark_name + r.description + r.story_subtitle), `วันที่ ${r.day_number}`);
    assert.ok(!/\d+ มกราคม/.test(r.story_body), `วันที่ ${r.day_number}`);
    assert.ok(r.landmark_name && r.description && r.story_subtitle && r.story_body);
  }
  // ฐานข้อมูลเดิม: ใส่ข้อความแบบเดิมกลับเข้าไปทุกวัน แล้วรัน migration สองรอบ
  const days = ['ศุกร์', 'เสาร์', 'อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี'];
  const short = ['ศ.', 'ส.', 'อา.', 'จ.', 'อ.', 'พ.', 'พฤ.'];
  const old = open();
  for (const r of clean) {
    const n = r.day_number;
    const w = new Date(Date.UTC(2027, 0, n)).getUTCDay();
    const at = (w + 2) % 7; // 0 = ศุกร์
    old.raw.prepare('UPDATE route_stops SET landmark_name = ?, description = ?, story_subtitle = ? WHERE day_number = ?').run(`วัน${days[at]} ${n} ม.ค. — ${r.landmark_name}`, `${short[at]} ${n} ม.ค. 2570 · ${r.description}`, `${n} ม.ค. 2570 / ${r.story_subtitle}`, n);
  }
  old.raw.prepare("UPDATE route_stops SET story_body = 'วันศุกร์ที่ 1 มกราคม 2570 ' || story_body WHERE day_number = 1").run();
  old.raw.prepare("UPDATE route_stops SET story_body = 'วันอังคารที่ 19 มกราคม 2570 ' || story_body WHERE day_number = 19").run();
  old.raw.prepare("UPDATE route_stops SET landmark_name = 'ลานใหม่ พบกัน 9 ม.ค. — เช้า', description = 'เลื่อนจาก 8 ม.ค. 2570 · มาเช้า' WHERE day_number = 8").run();
  const again = read('migration-admin3.sql').replace(/^ALTER TABLE .*$/gm, '');
  old.exec(again);
  const once = texts(old);
  old.exec(again);
  assert.deepEqual(texts(old), once);
  assert.deepEqual(once[7], { ...clean[7], landmark_name: 'ลานใหม่ พบกัน 9 ม.ค. — เช้า', description: 'เลื่อนจาก 8 ม.ค. 2570 · มาเช้า' });
  assert.deepEqual(once.filter((r) => r.day_number !== 8), clean.filter((r) => r.day_number !== 8));
});

test('Dashboard compares with yesterday at the same time, and shows shares and seven days per department', async (t) => {
  const s = await setup(t);
  const codes = s.codes();
  const ids = [await s.member(codes[0]), await s.member(codes[1]), await s.member(codes[2])];
  const self = await s.enter('ไม่ได้ยืนยัน');
  const tester = await s.enter('คนลอง');
  await s.call('PATCH', `/api/admin/volunteers/${tester}`, { isTest: true });
  const run = (sql, ...args) => s.db.raw.prepare(sql).run(...args);
  const stop = (day) => s.one('SELECT id FROM route_stops WHERE day_number = ?', day).id;
  const put = (who, day, at) => run("INSERT INTO daily_checkins (volunteer_id, stop_id, method, checked_in_at) VALUES (?, ?, 'qr', ?)", who, stop(day), at);
  // ตอนนี้ = 5 ม.ค. 10:00 ไทย (03:00 UTC)
  put(ids[0], 4, '2027-01-04 02:59:59');
  put(ids[1], 4, '2027-01-04 03:00:00');
  put(self, 4, '2027-01-04 03:00:01'); // หลังเวลาเดียวกันของเมื่อวาน
  put(tester, 4, '2027-01-04 01:00:00');
  put(ids[2], 3, '2027-01-04 01:00:00'); // ย้อนหลัง: กดเมื่อวานแต่เป็นวันที่ 3
  put(ids[0], 5, '2027-01-05 02:00:00');
  const mission = s.one('SELECT id FROM daily_missions WHERE stop_id = ? LIMIT 1', stop(4)).id;
  for (const [who, at] of [[ids[0], '2027-01-04 02:00:00'], [ids[1], '2027-01-04 09:00:00'], [tester, '2027-01-04 02:00:00']]) run('INSERT INTO daily_mission_completions (volunteer_id, daily_mission_id, completed_at) VALUES (?, ?, ?)', who, mission, at);
  run("UPDATE volunteers SET created_at = '2027-01-01 00:00:00'");
  run("UPDATE volunteers SET created_at = '2027-01-04 02:00:00' WHERE id IN (?, ?)", ids[0], tester);
  run("UPDATE volunteers SET created_at = '2027-01-04 05:00:00' WHERE id = ?", ids[1]);

  const d = (await s.get('/api/admin/dashboard')).body;
  assert.deepEqual(d.compare, { date: '2027-01-04', day: 4, at: '2027-01-04T03:00:00Z', checkedIn: 2, missionsDone: 1, tappedToday: 3, newToday: 1 });
  assert.equal(d.phase, 'during');
  assert.equal(d.figures.checkedInShare, 0.25);
  const sum = (key) => d.departments.reduce((n, x) => n + key(x), 0);
  assert.ok(d.departments.every((x) => x.share === Math.round((x.checkedIn / x.members) * 1e4) / 1e4));
  assert.ok(d.departments.every((x) => x.byDay.map((y) => y.day).join() === '1,2,3,4,5' && x.byDay.at(-1).checkedIn === x.checkedIn));
  assert.deepEqual([1, 2, 3, 4, 5].map((day) => sum((x) => x.byDay[day - 1].checkedIn)), [0, 0, 1, 2, 1]);

  const other = (await s.get('/api/admin/dashboard?day=20')).body;
  assert.equal(other.compare, null);
  assert.deepEqual(other.departments[0].byDay.map((y) => y.day), [14, 15, 16, 17, 18, 19, 20]);
  for (const [today, phase] of [['2027-01-01', 'during'], ['2026-12-25', 'before'], ['2027-02-01', 'after']]) {
    s.clock.today = today;
    const x = (await s.get('/api/admin/dashboard')).body;
    assert.deepEqual([x.phase, x.compare], [phase, null]);
  }
});

test('V-PEACE list: preview changes nothing, apply keeps everyone and skips faulty rows', async (t) => {
  const s = await setup(t);
  const url = '/api/admin/directory/import';
  const [code, second] = s.codes();
  const snapshot = () => JSON.stringify(s.db.raw.prepare('SELECT * FROM member_directory ORDER BY member_code').all());
  const before = snapshot();
  const total = JSON.parse(before).length;
  const old = { ...s.one('SELECT * FROM member_directory WHERE member_code = ?', code) };
  const rows = [
    { memberCode: `#${code}`, fullName: 'ชื่อใหม่ จริง', department: '', meritCount: '1,234' },
    { memberCode: Number(second), fullName: s.one('SELECT full_name AS n FROM member_directory WHERE member_code = ?', second).n },
    { memberCode: '999000111', fullName: 'คนใหม่ ทดสอบ', department: 'แผนกใหม่', status: 'Active' },
    { memberCode: '4.9E+08', fullName: 'เลขเพี้ยน' },
    { memberCode: '999000111', fullName: 'ซ้ำ' },
    { memberCode: '999000222' },
    { memberCode: '', fullName: 'ไม่มีรหัส' },
    { memberCode: '999000333', fullName: 'สถานะแปลก', status: 'ok' },
    null,
    { memberCode: 'abc', fullName: 'รหัสไม่ใช่เลข' },
    { memberCode: '12345678', fullName: 'รหัสสั้นไป' },
  ];
  const preview = (await s.call('POST', url, { rows, preview: true })).body;
  assert.deepEqual(preview.counts, { new: 1, changed: 1, unchanged: 1, faulty: 8, missing: total - 2 });
  assert.deepEqual(preview.new, [{ memberCode: '999000111', fullName: 'คนใหม่ ทดสอบ', department: 'แผนกใหม่' }]);
  assert.deepEqual(preview.changed[0].changes, [{ field: 'fullName', from: old.full_name, to: 'ชื่อใหม่ จริง' }, { field: 'meritCount', from: old.merit_count, to: 1234 }]);
  assert.deepEqual(preview.faulty.map((f) => f.row), [4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual([preview.faulty[1].reason, preview.faulty[1].sameAs], ['รหัสซ้ำกับแถวก่อนหน้า', 3]);
  assert.equal(snapshot(), before);

  for (const body of [{ rows }, { rows, preview: true, confirm: true }, { rows: [], confirm: true }, { confirm: true }, { rows: Array(10_001).fill(rows[0]), preview: true }]) assert.equal((await s.call('POST', url, body)).status, 400);
  const applied = (await s.call('POST', url, { rows, confirm: true })).body;
  assert.deepEqual([applied.applied, applied.counts], [2, preview.counts]);
  assert.equal(s.lastAudit().target, 'ใหม่ 1 แก้ 1 ข้าม 8 แถว');
  assert.deepEqual({ ...s.one('SELECT * FROM member_directory WHERE member_code = ?', code) }, { ...old, full_name: 'ชื่อใหม่ จริง', merit_count: 1234 });
  assert.deepEqual({ ...s.one("SELECT * FROM member_directory WHERE member_code = '999000111'") }, {
    member_code: '999000111', full_name: 'คนใหม่ ทดสอบ', position: '', department: 'แผนกใหม่', level: 'อาสาสมัคร', status: 'active', merit_count: 0, photo_path: '',
  });
  assert.equal(s.one('SELECT COUNT(*) AS n FROM member_directory').n, total + 1);
  assert.equal((await s.call('POST', url, { rows, confirm: true })).body.applied, 0); // ไฟล์เดิมอีกครั้งไม่เปลี่ยนอะไร

  const big = Array.from({ length: 10_000 }, (_, i) => ({ memberCode: String(700_000_000 + i), fullName: `อาสาสมัคร ชื่อยาวพอประมาณ ${i}`, department: 'แผนกรักษาระเบียบ' }));
  assert.equal((await s.call('POST', url, { rows: big, confirm: true })).body.applied, 10_000);
  assert.equal(s.one('SELECT COUNT(*) AS n FROM member_directory').n, total + 10_001);
});

test('Creating missions: last in its day or track, same limits, players can do them at once', async (t) => {
  const s = await setup(t);
  const text = { title: 'ช่วยเก็บเก้าอี้', description: 'ช่วยกันเก็บหลังจบพิธี', guidanceTip: 'ถามทีมงานว่าเก็บตรงไหน', meritPoints: 40 };
  const add = (kind, body) => s.call('POST', `/api/admin/missions/${kind}`, body);
  const made = await add('daily', { ...text, day: 5 });
  assert.equal(made.status, 201);
  const { id, ...mission } = made.body.mission;
  assert.deepEqual(mission, { day: 5, version: 0, order: 5, ...text, hidden: false, done: 0 });
  assert.deepEqual(s.lastAudit().target, `daily ${id} วันที่ 5: ช่วยเก็บเก้าอี้`);
  const player = await s.enter('คนช่วย');
  assert.equal((await s.state(player)).routeStops[4].dailyMissions.at(-1).title, text.title);
  assert.equal((await s.play(`/api/daily-missions/${id}/complete`, { volunteerId: player })).body.earnedPoints, 40);
  assert.equal((await add('daily', { ...text, day: 5 })).status, 409);
  for (const n of [6, 7, 8]) assert.equal((await add('daily', { ...text, title: `งาน ${n}`, day: 5 })).status, 201);
  assert.match((await add('daily', { ...text, title: 'งาน 9', day: 5 })).body.error, /8 ภารกิจ/);

  const track = (await s.get('/api/admin/missions')).body.tracks[0];
  const inTrack = (await add('track', { ...text, trackId: track.id })).body.mission;
  assert.equal(inTrack.order, track.missions.at(-1).order + 1);
  assert.ok(!('day' in inTrack));
  for (const [kind, body] of [['daily', { ...text }], ['daily', { ...text, day: 32 }], ['track', { ...text, trackId: 99 }], ['track', text], ['daily', { ...text, day: 6, meritPoints: 501 }], ['daily', { ...text, day: 6, title: '' }], ['x', { ...text, day: 6 }]]) {
    assert.equal((await add(kind, body)).status, 400);
  }
});

test('Sample people: none in a new database, hidden without deleting in an old one', async (t) => {
  const s = await setup(t);
  assert.equal(s.one("SELECT (SELECT COUNT(*) FROM volunteers) + (SELECT COUNT(*) FROM joy_posts) + (SELECT COUNT(*) FROM daily_checkins) + (SELECT COUNT(*) FROM mission_completions) AS n").n, 0);
  const real = await s.enter('คนจริง');
  s.db.exec("INSERT INTO volunteers (id, display_name, pin_code, team_name, registration_source) VALUES ('seed-v9', 'คนตัวอย่าง', '1111', 'ทีมตัวอย่าง', 'demo_seed')");
  s.db.exec("INSERT INTO daily_checkins (volunteer_id, stop_id, note) VALUES ('seed-v9', 1, 'x'); INSERT INTO joy_posts (volunteer_id, content) VALUES ('seed-v9', 'โพสต์ตัวอย่าง')");
  s.db.raw.prepare('INSERT INTO joy_posts (volunteer_id, content) VALUES (?, ?)').run(real, 'โพสต์จริง');
  s.db.exec("INSERT INTO joy_replies (post_id, volunteer_id, content) VALUES (2, 'seed-v9', 'คำตอบตัวอย่าง')");
  const seen = async () => (await Promise.all(['/api/leaderboard', `/api/joy-board?volunteerId=${real}`, `/api/state?volunteerId=${real}`].map((u) => s.call('GET', u, undefined, null)))).map((r) => r.text).join();
  const check = async () => {
    const text = await seen();
    assert.ok(!text.includes('ตัวอย่าง'));
    assert.ok(text.includes('โพสต์จริง'));
  };
  await check();
  initializeDatabase(s.db, rootDir);
  await check();
  assert.deepEqual({ ...s.one("SELECT is_test, (SELECT COUNT(*) FROM joy_posts) AS posts, (SELECT COUNT(*) FROM joy_posts WHERE hidden_at IS NOT NULL) AS hidden, (SELECT COUNT(*) FROM daily_checkins) AS days FROM volunteers WHERE id = 'seed-v9'") }, { is_test: 1, posts: 2, hidden: 1, days: 1 });
});

test('The try-it button opens one shared trial account that counts nowhere', async (t) => {
  const s = await setup(t);
  const real = await s.enter('คนจริง');
  await s.checkin(real, 5);
  const tryIt = () => s.play('/api/auth/enter', { displayName: 'พี่นก', pinCode: '1111', teamName: 'ทีมปทุมธานี 1', avatarEmoji: '🌸', refCode: real });
  const ids = [(await tryIt()).body.volunteer.id, (await tryIt()).body.volunteer.id];
  assert.deepEqual(ids, ['seed-v1', 'seed-v1']);
  assert.equal((await s.checkin('seed-v1', 5)).status, 200);
  const { figures } = (await s.get('/api/admin/dashboard')).body;
  assert.deepEqual([figures.members, figures.checkedIn], [1, 1]);
  assert.ok(!(await s.get('/api/leaderboard')).text.includes('พี่นก'));
  assert.equal(s.one('SELECT COUNT(*) AS n FROM referrals').n, 0);
});

test('Member search puts the exact name first; helpers export masked codes; report times are Thai', async (t) => {
  const s = await setup(t);
  const staff = await s.staff();
  const code = s.codes()[0];
  const [part, start, exact] = [await s.enter('พี่บุญมา'), await s.enter('บุญมากมี'), await s.enter('บุญมา')];
  await s.checkin(part, 5);
  const found = await s.find('บุญมา');
  assert.deepEqual(found.items.map((x) => x.id), [exact, start, part]);
  const verified = await s.member(code);
  await s.checkin(verified, 5);
  assert.equal((await s.find(code)).items[0].id, verified);
  for (const kind of ['members', 'day&day=5']) {
    assert.ok((await s.get(`/api/admin/export?kind=${kind}`)).text.includes(`#${code}`));
    const masked = (await s.get(`/api/admin/export?kind=${kind}`, staff)).text;
    assert.ok(!masked.includes(code) && masked.includes(`•••${code.slice(-2)}`));
  }
  s.db.exec("INSERT INTO feedback_reports (receipt_hash, area, kind, body, created_at) VALUES ('h', 'app', 'wish', 'x', '2027-01-04 18:30:00')");
  const csv = (await s.get('/api/admin/feedback.csv')).text;
  assert.ok(csv.includes('วันที่แจ้ง (เวลาไทย)') && csv.includes('2027-01-05 01:30') && !csv.includes('UTC'));
});

test('Guessing check-in codes slows down one volunteer, not the shared Wi-Fi', async (t) => {
  const s = await setup(t);
  const [guesser, neighbour] = [await s.enter('ลองหลายครั้ง'), await s.enter('ข้างกัน')];
  const guess = (code = 'NOPE99') => s.play('/api/checkin', { volunteerId: guesser, dailyCode: code });
  for (let i = 0; i < 10; i += 1) assert.equal((await guess()).status, 404);
  const slow = await guess('DAY05');
  assert.deepEqual([slow.status, slow.body.retryAfter, slow.headers.get('retry-after')], [429, 30, '30']);
  assert.match(slow.body.error, /พักสักครู่นะ/);
  assert.equal((await s.checkin(neighbour, 5)).status, 200);
  s.clock.now = '2027-01-05T03:00:20.000Z';
  assert.equal((await guess()).body.retryAfter, 10);
  s.clock.now = '2027-01-05T03:00:30.000Z';
  const together = await Promise.all([guess(), guess(), guess()]);
  assert.deepEqual(together.map((r) => r.status).sort(), [404, 429, 429]); // ได้ลองทีละครั้ง
  s.clock.now = '2027-01-05T03:01:00.000Z';
  assert.equal((await guess('DAY05')).status, 200);
  s.clock.now = '2027-01-05T03:10:00.000Z';
  for (let i = 0; i < 3; i += 1) assert.equal((await guess()).status, 404); // ครบ 10 นาที กลับเป็นปกติ
  assert.equal((await s.play('/api/checkin', { volunteerId: 'v-none', dailyCode: 'DAY05' })).status, 404);
});

test('Security headers: one list for Cloudflare and the local server, and on every API answer', async (t) => {
  const file = path.join(rootDir, 'public', '_headers');
  const rules = parseHeaders(fs.readFileSync(file, 'utf-8'));
  const all = Object.fromEntries(rules.find((r) => r.path === '/*').headers);
  assert.match(all['Content-Security-Policy'], /script-src 'self';/);
  assert.match(all['Permissions-Policy'], /camera=\(self\)/);
  const middleware = pageHeaders(file);
  const at = async (p) => {
    const out = {};
    await middleware({ req: { path: p }, header: (k, v) => (out[k] = v) }, async () => {});
    return out;
  };
  assert.deepEqual(await at('/'), all);
  assert.deepEqual(Object.keys(await at('/teachings/v1/a.webp')).sort(), [...Object.keys(all), 'Cache-Control'].sort());
  assert.deepEqual(await at('/api/health'), {});
  const s = await setup(t);
  for (const url of ['/api/health', '/api/admin/me', '/api/admin/export?kind=members', '/api/img/avatar/x']) {
    const { headers } = await s.get(url);
    assert.deepEqual([headers.get('x-content-type-options'), headers.get('x-frame-options')], ['nosniff', 'DENY'], url);
  }
});
