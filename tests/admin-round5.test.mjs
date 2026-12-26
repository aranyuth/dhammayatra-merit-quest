/** รอบ 5: สวิตช์ลานแสงกับคนที่เดินอยู่ รหัสผู้ช่วยพิมพ์แบบไหนก็ได้ แผนกที่มาบางวัน ประกาศที่หยุดแล้ว และชื่อตรงตัวมาก่อน */
import assert from 'node:assert/strict';
import test from 'node:test';
import { levelsOfDay } from '../src/game/progress.ts';
import { helperCode, typedNumber } from '../src/lib/helperCode.ts';
import { OWNER, setup } from './admin-setup.mjs';

test('Courts off: a finished court is still recorded, and every answer says the courts are paused', async (t) => {
  const s = await setup(t);
  const id = await s.enter('คนเดิน');
  const visitor = async () => (await s.call('GET', '/api/features', undefined, null)).body;
  assert.equal((await visitor()).court.on, true);
  assert.equal((await s.get('/api/admin/dashboard')).body.attention.some((a) => /Off$/.test(a.kind)), false);
  const set = await s.call('PATCH', '/api/admin/settings', { court: { on: false } });
  assert.match(set.body.court.effect, /เดินต่อจนจบได้/);
  const off = { on: false, line: set.body.court.defaultLine };
  assert.deepEqual(await visitor(), { court: off, courtShare: off });

  const level = levelsOfDay(5)[0];
  const clear = await s.play('/api/court/clear', { volunteerId: id, levelId: level.id, play: level.solution });
  assert.deepEqual([clear.status, clear.body.record.light, clear.body.features.court], [200, 3, off]);
  assert.ok(clear.body.earned > 0);
  const state = (await s.call('GET', `/api/court/state?volunteerId=${id}`, undefined, null)).body;
  assert.deepEqual([state.features.court, state.records.length], [off, 1]);

  const kinds = async (token) => (await s.get('/api/admin/dashboard', token)).body.attention.filter((a) => /Off$/.test(a.kind)).map((a) => [a.kind, a.section]);
  assert.deepEqual(await kinds(), [['courtOff', 'board']]);
  assert.deepEqual(await kinds(await s.staff()), []); // ผู้ช่วยเปิดเองไม่ได้
  await s.call('PATCH', '/api/admin/settings', { court: { on: true }, courtShare: { on: false } });
  assert.deepEqual(await kinds(), [['shareOff', 'board']]);

  s.db.exec('DROP TABLE app_settings');
  assert.equal((await visitor()).court.on, true);
  assert.equal((await s.get('/api/admin/dashboard')).status, 200);
});

test('Helper codes: any case, spacing or dash gets in; the owner code stays exact', async (t) => {
  const s = await setup(t);
  const code = await s.staff();
  const bare = code.replaceAll('-', '');
  const me = async (token) => (await s.get('/api/admin/me', token)).status;
  for (const typed of [code, code.toLowerCase(), bare, bare.toLowerCase(), code.replaceAll('-', ' '), code.replaceAll('-', ' - '), code.slice(4), `${bare.slice(0, 9)}_${bare.slice(9)}`]) {
    assert.equal(await me(typed), 200, typed);
  }
  // แบบที่ส่งใน header ไม่ได้ หน้าจอแปลงก่อนด้วยฟังก์ชันเดียวกัน
  const thai = (x) => x.replace(/\d/g, (d) => '๐๑๒๓๔๕๖๗๘๙'[d]);
  for (const dash of ['–', '—', '‑', '−', '－', '\u00ad', '\u200b']) assert.equal(helperCode(code.replaceAll('-', dash)), code, dash);
  assert.equal(helperCode(thai(code)), code);
  assert.equal(helperCode(code.replace(/[A-Z0-9]/g, (x) => String.fromCharCode(x.charCodeAt(0) + 0xfee0))), code);
  for (const other of ['', OWNER, code.slice(0, -1), `${code}A`, 'รหัสผู้ช่วย']) assert.equal(helperCode(other), null, other);
  for (const [typed, n] of [['๑๒๐', 120], [' 1,200 ', 1200], ['0', 0], ['-5', null], ['1-5', null], ['1.5', null], ['', null]]) assert.equal(typedNumber(typed), n, typed);
  assert.equal(await me(`${code.slice(0, -1)}${code.endsWith('A') ? 'B' : 'A'}`), 401);
  for (const wrong of [OWNER.toUpperCase(), OWNER.replaceAll('-', ''), OWNER.replaceAll('-', ' ')]) assert.equal(await me(wrong), 401, wrong);
  assert.equal(await me(OWNER), 200);
  assert.equal(s.one("SELECT COUNT(*) AS n FROM admin_users WHERE last_used_at IS NOT NULL").n, 1);

  // รหัสหลักที่บังเอิญมีรูปแบบเดียวกันก็ยังต้องตรงทุกตัว
  const odd = 'RBK-aaaa-bbbb-cccc-dddd-eeee';
  const alike = await setup(t, { adminToken: odd });
  assert.deepEqual([(await alike.get('/api/admin/me', odd)).status, (await alike.get('/api/admin/me', odd.toUpperCase())).status], [200, 401]);
});

test('Departments: the mark follows how each one comes, and the rule comes with the answer', async (t) => {
  const s = await setup(t);
  s.clock.today = '2027-01-07';
  s.clock.now = '2027-01-07T03:00:00.000Z';
  s.db.exec('DELETE FROM volunteers');
  const stops = s.db.raw.prepare('SELECT id, unlock_date AS date FROM route_stops ORDER BY day_number LIMIT 7').all();
  const teams = { 'หายไป': [61, 60, 62, 61, 60, 61, 6], 'วันเว้นวัน': [84, 0, 88, 0, 86, 0, 0], 'สลับกะ': [80, 30, 80, 30, 80, 30, 30], 'ไม่มาเลยวันนี้': [50, 50, 50, 50, 50, 50, 0], 'ปกติ': [200, 200, 200, 200, 200, 200, 190] };
  s.db.exec('BEGIN');
  Object.entries(teams).forEach(([team, counts], k) => {
    for (let i = 0; i < 200; i++) {
      s.db.raw.prepare("INSERT INTO volunteers (id, display_name, pin_code, team_name, registration_source, created_at) VALUES (?, ?, '1111', ?, 'vpeace_verified', '2026-12-20 00:00:00')").run(`${k}-${i}`, `${team} ${i}`, team);
      counts.forEach((n, d) => {
        if (i < n) s.db.raw.prepare("INSERT INTO daily_checkins (volunteer_id, stop_id, method, checked_in_at) VALUES (?, ?, 'qr', ?)").run(`${k}-${i}`, stops[d].id, `${stops[d].date} 01:00:00`);
      });
    }
  });
  s.db.exec('COMMIT');
  const d = (await s.get('/api/admin/dashboard')).body;
  assert.deepEqual(Object.fromEntries(d.departments.map((x) => [x.name, [x.pattern, x.usual, x.low]])), {
    'หายไป': ['daily', 61, true], 'วันเว้นวัน': ['someDays', 86, false], 'สลับกะ': ['irregular', null, false], 'ไม่มาเลยวันนี้': ['daily', 50, true], 'ปกติ': ['daily', 200, false],
  });
  assert.deepEqual(d.departments.filter((x) => x.missing).map((x) => x.name), ['วันเว้นวัน']);
  assert.match(d.lowRule, /70%/);
  assert.equal(d.lowRule.split('\n').length, 2);
  // ทั้งงานเงียบ: ไม่ทักใคร
  s.db.raw.prepare("DELETE FROM daily_checkins WHERE stop_id = ? AND CAST(substr(volunteer_id, 3) AS INTEGER) >= 5").run(stops[6].id);
  assert.ok((await s.get('/api/admin/dashboard')).body.departments.every((x) => !x.low));
});

test('Stopped announcements stay in their own list, with who and when, for helpers too', async (t) => {
  const s = await setup(t);
  const url = '/api/admin/announcements';
  const add = async (text, more = {}) => (await s.call('POST', url, { text, tone: 'info', endsAt: '2027-01-05T20:00', ...more })).body.items[0].id;
  const [first, later, over, edited] = [await add('หยุดกลางทาง'), await add('ยังไม่ขึ้น', { startsAt: '2027-01-05T19:00' }), await add('หมดเวลาเอง', { endsAt: '2027-01-05T10:30' }), await add('จะแก้')];
  await s.call('PATCH', `${url}/${edited}`, { text: 'แก้แล้ว' });
  s.clock.now = '2027-01-05T04:00:00.000Z';
  const mate = (await s.call('POST', '/api/admin/users', { displayName: 'พี่นก', role: 'owner' })).body.token;
  assert.equal((await s.call('DELETE', `${url}/${first}`, undefined, mate)).body.stopped[0].stoppedBy, 'พี่นก');
  s.clock.now = '2027-01-05T04:01:00.000Z';
  for (const id of [later, over]) assert.equal((await s.call('DELETE', `${url}/${id}`)).status, 200);
  const seen = (await s.get(url, await s.staff())).body;
  assert.deepEqual(seen.items.map((x) => x.text), ['แก้แล้ว']);
  assert.deepEqual(seen.stopped.map((x) => [x.id, x.text, x.state, x.stoppedBy, x.stoppedAt]), [
    [later, 'ยังไม่ขึ้น', 'stopped', 'เจ้าของงาน (รหัสหลัก)', '2027-01-05T04:01:00.000Z'],
    [first, 'หยุดกลางทาง', 'stopped', 'พี่นก', '2027-01-05T04:00:00.000Z'],
  ]);
  assert.equal((await s.call('DELETE', `${url}/${first}`)).status, 404);
});

test('Search: the exact name first, whatever the points, in the member list and in the sign-in list', async (t) => {
  const s = await setup(t);
  s.db.exec('DELETE FROM volunteers');
  const add = (id, name, nickname = '') => s.db.raw.prepare("INSERT INTO volunteers (id, display_name, nickname, pin_code, team_name) VALUES (?, ?, ?, '1111', 'ก')").run(id, name, nickname);
  add('rest', 'พี่บุญมาก');
  add('starts', 'บุญมาลี ใจดี');
  add('word', 'บุญมา  ใจดี');
  add('nick', 'สมชาย', 'บุญมา');
  add('exact', 'บุญมา');
  // ยิ่งตรงน้อยยิ่งดวงบุญมาก ลำดับจึงไม่ได้มาจากดวงบุญ
  [['rest', 400], ['starts', 300], ['word', 200], ['nick', 100]].forEach(([id, n]) => s.db.raw.prepare("INSERT INTO joy_reward_events (volunteer_id, event_key, points, reward_date) VALUES (?, 'x', ?, '2027-01-05')").run(id, n));
  const find = async (q, more) => (await s.find(q, more)).items.map((x) => x.id);
  for (const sort of ['merit', 'name', 'newest', 'days']) assert.deepEqual(await find('บุญมา', { sort }), ['exact', 'nick', 'word', 'starts', 'rest'], sort);
  assert.deepEqual(await find('บุญมา ใจดี'), ['word']);
  assert.deepEqual((await find('ใจดี')).slice(0, 1), ['starts']);

  s.db.exec("INSERT INTO member_directory (member_code, full_name, status, merit_count) VALUES ('800000001', 'ทดสอบตรง', 'expired', 0), ('800000002', 'ทดสอบตรงกว่า', 'active', 99)");
  const names = (await s.call('GET', `/api/directory/search?q=${encodeURIComponent('ทดสอบตรง')}`, undefined, null)).body.items.map((x) => x.fullName);
  assert.deepEqual(names, ['ทดสอบตรง', 'ทดสอบตรงกว่า']);
});
