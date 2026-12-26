/** รอบ 7: ส่งแล้วไม่ได้คำตอบ กดอีกครั้งต้องไม่เกิดซ้ำ ชื่อที่พิมพ์เองยาวได้แค่ไหน และคำค้นที่ไม่อยู่ใน URL */
import test from 'node:test';
import assert from 'node:assert/strict';
import { merit, setup } from './admin-setup.mjs';

const AGAIN = { 'x-try-again': '1' };

test('A new code asked for twice is made once, and a deliberate second change still works', async (t) => {
  const s = await setup(t);
  const list = async (token) => (await s.get('/api/admin/stops', token)).body.stops;
  const [stop] = await list();
  assert.match(stop.codeTag, /^[0-9a-f]{16}$/);
  assert.equal((await list(await s.staff()))[0].codeTag, undefined);
  const renew = async (tag) => (await s.call('POST', `/api/admin/stops/${stop.id}/regenerate-code`, { confirm: true, tag })).body;
  const made = () => s.one("SELECT COUNT(*) AS n FROM admin_audit WHERE action = 'stop.new_code'").n;
  const first = await renew(stop.codeTag);
  const repeat = await renew(stop.codeTag);
  assert.deepEqual([first.already, repeat.already, made()], [false, true, 1]);
  assert.deepEqual([repeat.dailyCode, repeat.qrToken, repeat.codeTag], [first.dailyCode, first.qrToken, first.codeTag]);
  const both = await Promise.all([renew(first.codeTag), renew(first.codeTag)]);
  assert.equal(both[0].qrToken, both[1].qrToken);
  assert.equal(made(), 2);
  assert.notEqual(both[0].qrToken, first.qrToken);
  // แผ่นที่พิมพ์ไว้ก่อนเปลี่ยนใช้ไม่ได้ แผ่นใหม่ใช้ได้
  const id = await s.enter('คนถือแผ่น');
  const scan = (dailyCode) => s.play('/api/checkin', { volunteerId: id, stopId: stop.id, dailyCode });
  assert.ok((await scan(first.dailyCode)).status >= 400);
  const qr = (qrCodeToken) => s.play('/api/checkin', { volunteerId: id, qrCodeToken });
  assert.equal((await qr(first.qrToken)).status, 404);
  assert.equal((await qr(both[0].qrToken)).status, 200);
});

test('A helper made twice because the answer was lost is one person with one working code', async (t) => {
  const s = await setup(t);
  const add = async (headers) => (await s.call('POST', '/api/admin/users', { displayName: 'น้องฟ้า', role: 'staff' }, undefined, headers)).body;
  const lost = await add();
  const got = await add(AGAIN);
  assert.equal(got.user.id, lost.user.id);
  assert.equal((await s.get('/api/admin/me', lost.token)).status, 401);
  assert.equal((await s.get('/api/admin/me', got.token)).status, 200);
  // ใช้รหัสแล้ว หรือไม่ได้บอกว่าเป็นการลองอีกครั้ง = คนใหม่จริง
  assert.notEqual((await add(AGAIN)).user.id, got.user.id);
  assert.equal(s.one('SELECT COUNT(*) AS n FROM admin_users').n, 2);
  await add();
  assert.equal(s.one('SELECT COUNT(*) AS n FROM admin_users').n, 3);
});

test('Announcements: sending, editing and stopping again after a lost answer changes nothing more', async (t) => {
  const s = await setup(t);
  const live = () => s.db.raw.prepare('SELECT id, body FROM announcements WHERE removed_at IS NULL ORDER BY id').all().map((r) => r.body);
  const send = (body, headers) => s.call('POST', '/api/admin/announcements', { tone: 'info', endsAt: '2027-01-05T09:00:00.000Z', ...body }, undefined, headers);
  await send({ text: 'รวมพลบ่ายสอง' });
  await send({ text: 'รวมพลบ่ายสอง', confirm: true });
  const again = await send({ text: 'รวมพลบ่ายสอง', confirm: true, endsAt: '2027-01-05T09:01:00.000Z' }, AGAIN);
  assert.equal(again.status, 200);
  assert.equal(live().length, 2);
  // ข้อความหรือเวลาจบต่างไป เป็นอีกเรื่อง
  assert.equal((await send({ text: 'รวมพลบ่ายสอง', confirm: true, endsAt: '2027-01-06T09:00:00.000Z' }, AGAIN)).status, 201);
  assert.equal(live().length, 3);
  const id = again.body.id;
  const edit = (headers) => s.call('PATCH', `/api/admin/announcements/${id}`, { text: 'ย้ายเป็นบ่ายสาม' }, undefined, headers);
  const moved = (await edit()).body.id;
  const repeat = await edit(AGAIN);
  assert.deepEqual([repeat.status, repeat.body.id], [200, moved]);
  assert.equal((await edit()).status, 404);
  assert.equal(live().filter((x) => x === 'ย้ายเป็นบ่ายสาม').length, 1);
  const stop = (headers) => s.call('DELETE', `/api/admin/announcements/${moved}`, undefined, undefined, headers);
  assert.deepEqual([(await stop()).status, (await stop(AGAIN)).status, (await stop()).status], [200, 200, 404]);
  assert.equal(s.one('SELECT COUNT(*) AS n FROM announcement_stops').n, 1);
});

test('Check-ins added again give no second points, and can still be undone from the answer', async (t) => {
  const s = await setup(t);
  const [a, b, c] = [await s.enter('หนึ่ง'), await s.enter('สอง'), await s.enter('สาม')];
  await s.checkin(c, 5);
  const group = async (headers) => (await s.call('POST', '/api/admin/checkins', { ids: [a, b, c], day: 5, reason: 'ลืมสแกน' }, undefined, headers)).body;
  await group();
  const points = [await merit(s, a), await merit(s, b), await merit(s, c)];
  const repeat = await group(AGAIN);
  assert.deepEqual(repeat.results.map((r) => r.status), ['added', 'added', 'already']);
  assert.deepEqual((await group()).results.map((r) => r.status), ['already', 'already', 'already']);
  assert.deepEqual([await merit(s, a), await merit(s, b), await merit(s, c)], points);
  const one = (headers) => s.call('POST', `/api/admin/volunteers/${a}/checkins`, { day: 4, reason: 'ลืมสแกน' }, undefined, headers);
  assert.deepEqual([(await one()).status, (await one(AGAIN)).status, (await one()).status], [200, 200, 409]);
  const other = await s.staff('คนอื่น');
  // ของที่คนอื่นเพิ่งเพิ่ม ไม่ใช่ของเรา
  assert.equal((await s.call('POST', `/api/admin/volunteers/${a}/checkins`, { day: 4, reason: 'ลืมสแกน' }, other, AGAIN)).status, 409);
});

test('An import whose answer was lost answers the same result, with its undo', async (t) => {
  const s = await setup(t);
  const rows = [{ memberCode: '800000001', fullName: 'ทดสอบ หนึ่ง' }, { memberCode: '800000002', fullName: 'ทดสอบ สอง' }];
  const send = async (headers) => (await s.call('POST', '/api/admin/directory/import', { rows, confirm: true }, undefined, headers)).body;
  const first = await send();
  const repeat = await send(AGAIN);
  assert.deepEqual([repeat.applied, repeat.importId], [first.applied, first.importId]);
  assert.equal((await send()).importId, null);
  assert.equal(s.one('SELECT COUNT(*) AS n FROM directory_imports').n, 1);
  assert.equal((await s.call('POST', '/api/admin/directory/import/undo', { id: repeat.importId, confirm: true })).body.removed, 2);
  assert.equal((await send(AGAIN)).applied, 2); // ยกเลิกไปแล้ว นำเข้าอีกครั้งคือครั้งใหม่
});

test('Saving the same answer to a report twice keeps the first time and writes one line', async (t) => {
  const s = await setup(t);
  assert.equal((await s.play('/api/feedback', { area: 'app', kind: 'hard', text: 'ตัวเล็ก', receipt: 'a'.repeat(64), device: 'b'.repeat(32), day: null, context: null, contactId: null })).status < 300, true);
  const id = s.one('SELECT id FROM feedback_reports').id;
  const save = async () => (await s.call('PATCH', `/api/admin/feedback/${id}`, { reply: 'แก้แล้ว', status: 'done' })).body.item;
  const first = await save();
  await new Promise((done) => setTimeout(done, 15));
  assert.equal((await save()).repliedAt, first.repliedAt);
  assert.equal(s.one("SELECT COUNT(*) AS n FROM admin_audit WHERE action = 'feedback.reply'").n, 1);
});

test('Typed names and departments have a limit; the list and existing accounts keep theirs', async (t) => {
  const s = await setup(t);
  const enter = (body) => s.call('POST', '/api/auth/enter', { pinCode: '1212', teamName: 'แผนกทดสอบ', ...body }, null);
  const long = 'ก'.repeat(81);
  for (const body of [{ displayName: long }, { displayName: 'สั้น', teamName: long }, { firstName: 'ก'.repeat(40), lastName: 'ข'.repeat(40), nickname: 'ค' }, { displayName: 'สั้น', nickname: long }, { displayName: 'สั้น', memberLevel: long }]) {
    const res = await enter(body);
    assert.equal(res.status, 400);
    assert.match(res.body.error, /ยาวเกินไป ขอไม่เกิน (80|40) ตัวอักษร/);
  }
  assert.equal(s.one('SELECT COUNT(*) AS n FROM volunteers').n, 0);
  assert.equal((await enter({ displayName: 'ก'.repeat(80), teamName: 'ข'.repeat(80) })).body.volunteer.team_name.length, 80);
  // บัญชีและรายชื่อที่ยาวกว่านี้อยู่แล้วยังเข้าได้ ไม่ถูกตัด
  s.db.raw.prepare("INSERT INTO volunteers (id, display_name, pin_code, team_name) VALUES ('old', ?, '1212', 'x')").run(long);
  assert.equal((await enter({ displayName: long })).body.volunteer.id, 'old');
  s.db.raw.prepare("INSERT INTO member_directory (member_code, full_name, department) VALUES ('800000009', ?, ?)").run('ข'.repeat(100), 'ค'.repeat(100));
  const listed = (await enter({ memberCode: '800000009' })).body.volunteer;
  assert.deepEqual([listed.display_name.length, listed.team_name.length], [100, 100]);
});

test('The member search takes its text in the body only', async (t) => {
  const s = await setup(t);
  const id = await s.member(s.codes()[0]);
  assert.equal((await s.get(`/api/admin/volunteers?q=${s.codes()[0]}`)).status, 400);
  assert.deepEqual((await s.find(s.codes()[0], { page: 1, sort: 'name', filter: 'verified' })).items.map((x) => x.id), [id]);
  assert.equal((await s.find('', {}, await s.staff())).total, 1);
  assert.equal((await s.find('x', { filter: 'constructor' })).error, 'ตัวกรองหรือการเรียงไม่ถูกต้อง');
});
