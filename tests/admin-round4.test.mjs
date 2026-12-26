/** รอบ 4: เลิกรวมบัญชี ย้อนการนำเข้า ประกาศ ลบภารกิจ สองคนแก้พร้อมกัน รหัสที่ปิดบัง 404 และสวิตช์ลานแสง */
import assert from 'node:assert/strict';
import test from 'node:test';
import { JOURNAL } from '../server/admin-merge.mjs';
import { setup } from './admin-setup.mjs';

const TRACES = ['admin_audit', 'account_merges', 'account_merge_data'];
/** ทุกแถวของทุกตาราง ยกเว้นบันทึกของการรวมเอง */
function dump(s) {
  const names = s.db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((r) => r.name);
  return Object.fromEntries(names.filter((n) => !TRACES.includes(n)).map((n) => [n, s.db.raw.prepare(`SELECT * FROM ${n}`).all().map((r) => JSON.stringify(r)).sort()]));
}

/** สองบัญชีที่มีของครบทุกชนิด ทั้งที่ซ้ำกันและไม่ซ้ำ */
async function twoAccounts(t) {
  const s = await setup(t);
  const run = (sql, ...args) => s.db.raw.prepare(sql).run(...args);
  const old = await s.member(s.codes()[0]);
  const kept = await s.enter('บัญชีที่เก็บ');
  const friend = await s.enter('เพื่อน');
  const earlier = await s.enter('รวมไปก่อนแล้ว');
  for (const day of [1, 2, 3]) await s.checkin(old, day);
  for (const day of [2, 3, 4]) await s.checkin(kept, day);
  const photo = (x) => `data:image/png;base64,${x.repeat(400)}`;
  run('UPDATE daily_checkins SET bonus_points = 50, bonus_photo_url = ? WHERE volunteer_id = ? AND stop_id = 2', photo('QUJD'), old);
  run('UPDATE daily_checkins SET bonus_points = 20, bonus_photo_url = ? WHERE volunteer_id = ? AND stop_id = 2', photo('WFla'), kept);
  run('UPDATE daily_checkins SET base_points = 77 WHERE volunteer_id = ? AND stop_id = 3', old);
  run('UPDATE volunteers SET custom_avatar_url = ? WHERE id = ?', photo('QVZB'), old);
  run("UPDATE volunteers SET merged_into = ?, disabled_at = '2027-01-01 00:00:00' WHERE id = ?", old, earlier);
  const missions = s.db.raw.prepare('SELECT id FROM daily_missions WHERE stop_id IN (1, 2) ORDER BY id').all().map((r) => r.id);
  for (const m of missions.slice(0, 5)) await s.play(`/api/daily-missions/${m}/complete`, { volunteerId: old, reflectionNote: 'ดี "มาก"\nบรรทัดสอง' });
  for (const m of missions.slice(4, 7)) await s.play(`/api/daily-missions/${m}/complete`, { volunteerId: kept });
  const track = s.one('SELECT id FROM missions WHERE level_order = 1').id;
  for (const id of [old, kept]) await s.play(`/api/missions/${track}/complete`, { volunteerId: id });
  await s.play('/api/minigame/claim', { volunteerId: old, score: 9 });
  await s.play('/api/minigame/claim', { volunteerId: kept, score: 4 });
  const post = (await s.play('/api/joy-board/posts', { volunteerId: friend, content: 'ปลื้มใจ' })).body.postId;
  for (const id of [old, kept]) await s.play(`/api/joy-board/posts/${post}/react`, { volunteerId: id, reactionKey: 'sadhu' });
  const own = (await s.play('/api/joy-board/posts', { volunteerId: old, content: 'โพสต์เก่า' })).body.postId;
  await s.play(`/api/joy-board/posts/${own}/reply`, { volunteerId: friend, content: 'สาธุ' });
  await s.play(`/api/joy-board/posts/${post}/reply`, { volunteerId: old, content: 'สาธุ' });
  run("INSERT INTO court_progress (volunteer_id, level_id, light, spark, petals_left, play_json) VALUES (?1, 'd01-1', 3, 0, 1, '{\"path\":[1]}'), (?1, 'd02-1', 2, 0, 0, 'a'), (?2, 'd01-1', 1, 1, 5, 'x')", old, kept);
  run("INSERT INTO court_side (volunteer_id, level_id) VALUES (?1, 'd01-1'), (?2, 'd01-1'), (?1, 'd02-1')", old, kept);
  const share = "INSERT INTO court_shares (id, author_id, given_on, from_day, board, petals, proof_json) VALUES (?, ?, ?, 5, '', 1, '{}')";
  for (const row of [['s1', old, '2027-01-05'], ['s2', kept, '2027-01-05'], ['s3', old, '2027-01-04'], ['s4', friend, '2027-01-04'], ['s5', friend, '2027-01-03']]) run(share, ...row);
  run("INSERT INTO court_share_walks (volunteer_id, share_id, drawn_on, status, sadhu) VALUES (?1, 's4', '2027-01-04', 'walked', 1), (?2, 's4', '2027-01-04', 'skipped', 0), (?1, 's5', '2027-01-03', 'drawn', 0)", old, kept);
  run("INSERT INTO court_share_traces (share_id, volunteer_id, trail, flower) VALUES ('s4', ?, '01', 'lotus')", old);
  run('INSERT INTO referrals (referrer_id, referred_id) VALUES (?1, ?2), (?2, ?3)', old, kept, friend);
  run("INSERT INTO feedback_reports (receipt_hash, area, kind, contact_id) VALUES ('h', 'app', 'wish', ?)", old);
  const merge = async (from = old, into = kept) => (await s.call('POST', `/api/admin/volunteers/${into}/merge`, { fromId: from, confirm: true })).body.undo;
  const undo = (id, body = { confirm: true }) => s.call('POST', `/api/admin/merges/${id}/undo`, body);
  return { s, run, old, kept, friend, post, merge, undo };
}

test('Undo a merge: every table is exactly as it was before', async (t) => {
  const { s, old, kept, merge, undo } = await twoAccounts(t);
  const before = dump(s);
  const made = await merge();
  assert.equal(made.until, '2027-01-06T03:00:00.000Z');
  const after = dump(s);
  for (const table of ['volunteers', 'daily_checkins', 'daily_mission_completions', 'joy_posts', 'joy_replies', 'joy_notifications', 'joy_reactions', 'joy_reward_events', 'minigame_scores', 'court_progress', 'court_side', 'court_shares', 'court_share_walks', 'court_share_traces', 'referrals', 'feedback_reports']) {
    if (table !== 'joy_reactions') assert.notDeepEqual(after[table], before[table], `ตัวอย่างไม่ได้ทดสอบ ${table}`);
  }
  const detail = (await s.get(`/api/admin/volunteers/${kept}`)).body.mergeUndo;
  assert.deepEqual([detail.id, detail.fromId, detail.until], [made.id, old, made.until]);
  assert.equal((await s.get(`/api/admin/volunteers/${kept}`, await s.staff())).body.mergeUndo, null);
  s.db.exec('DELETE FROM admin_users');
  const preview = await undo(made.id, { preview: true });
  assert.deepEqual([preview.status, preview.body.allowed, preview.body.reason, preview.body.from.id, preview.body.into.id], [200, true, '', old, kept]);
  assert.deepEqual(dump(s), after);
  for (const body of [{}, { preview: true, confirm: true }]) assert.equal((await undo(made.id, body)).status, 400);
  const done = await undo(made.id);
  assert.deepEqual([done.status, done.body.volunteer.id, done.body.from.id, done.body.from.disabled], [200, kept, old, false]);
  assert.deepEqual(dump(s), before);
  assert.equal(s.one('SELECT COUNT(*) AS n FROM account_merge_data').n, 0);
  assert.match((await undo(made.id)).body.error, /ไปแล้ว/);
  assert.equal((await s.get(`/api/admin/volunteers/${kept}`)).body.mergeUndo, null);
  // รวมใหม่แล้วเลิกอีกครั้งได้เหมือนเดิม
  assert.equal((await undo((await merge()).id)).status, 200);
  assert.deepEqual(dump(s), before);
});

test('Undo a merge: anything done by either account since then refuses the undo and changes nothing', async (t) => {
  const things = {
    'เช็กอินใหม่': ({ s, kept }) => s.checkin(kept, 5),
    'โพสต์ใหม่': ({ s, kept }) => s.play('/api/joy-board/posts', { volunteerId: kept, content: 'ใหม่' }),
    'อนุโมทนา': ({ s, kept, post }) => s.play(`/api/joy-board/posts/${post}/react`, { volunteerId: kept, reactionKey: 'joy' }),
    'แก้ชื่อ': ({ s, kept }) => s.call('PATCH', `/api/admin/volunteers/${kept}`, { displayName: 'ชื่อใหม่' }),
    'บัญชีเก่าเปลี่ยนรูป': ({ run, old }) => run("UPDATE volunteers SET custom_avatar_url = 'data:image/png;base64,AAAA' WHERE id = ?", old),
    'ลบโพสต์': ({ run, kept }) => run('DELETE FROM joy_posts WHERE volunteer_id = ?', kept),
    'ลานแสงดีขึ้น': ({ run, kept }) => run("UPDATE court_progress SET light = 3 WHERE volunteer_id = ? AND level_id = 'd02-1'", kept),
    'ผู้จัดงานเพิ่มเช็กอิน': ({ s, kept }) => s.call('POST', `/api/admin/volunteers/${kept}/checkins`, { day: 5, reason: 'ลืมกด' }),
  };
  for (const [name, act] of Object.entries(things)) {
    const all = await twoAccounts(t);
    const made = await all.merge();
    await act(all);
    const then = dump(all.s);
    const preview = (await all.undo(made.id, { preview: true })).body;
    assert.deepEqual([preview.allowed, /หลังจากรวมแล้ว/.test(preview.reason)], [false, true], name);
    const answer = await all.undo(made.id);
    assert.deepEqual([answer.status, answer.body.error], [409, preview.reason], name);
    assert.deepEqual(dump(all.s), then, name);
    assert.equal(all.s.one('SELECT undone_at AS n FROM account_merges').n, null, name);
  }
});

test('Undo a merge: a change between the check and the write rolls everything back', async (t) => {
  const { s, merge, undo } = await twoAccounts(t);
  const made = await merge();
  const then = dump(s);
  // มีบางอย่างทำให้คืนไม่ตรงระหว่างทาง: CHECK ต้องพาทั้งธุรกรรมย้อนกลับ
  s.db.exec("CREATE TRIGGER meddle AFTER INSERT ON referrals BEGIN UPDATE daily_checkins SET bonus_points = 0; END");
  const answer = await undo(made.id);
  assert.deepEqual([answer.status, answer.body.error], [409, 'คืนให้ตรงของเดิมทั้งหมดไม่ได้ จึงไม่ได้เปลี่ยนอะไร']);
  assert.deepEqual(dump(s), then);
  s.db.exec('DROP TRIGGER meddle');
  assert.equal((await undo(made.id)).status, 200);
});

test('Undo a merge: 24 hours, others can carry on, and merges in a chain come apart newest first', async (t) => {
  const { s, old, kept, merge, undo } = await twoAccounts(t);
  const start = dump(s);
  const first = await merge();
  const middle = dump(s);
  const third = await s.enter('บัญชีสาม');
  const withThird = dump(s);
  const second = await merge(kept, third); // PIN เดียวกันทั้งสองบัญชี
  assert.equal((await s.play('/api/auth/enter', { displayName: s.one('SELECT display_name AS n FROM volunteers WHERE id = ?', third).n, pinCode: '1212' })).body.volunteer.id, third);
  assert.equal((await undo(first.id)).status, 409);
  assert.equal((await undo(second.id)).status, 200);
  assert.deepEqual(dump(s), withThird);
  assert.equal((await undo(first.id)).status, 200);
  s.db.raw.prepare('DELETE FROM volunteers WHERE id = ?').run(third);
  assert.deepEqual(dump(s), start);
  assert.notDeepEqual(middle, start);

  const again = await merge();
  await s.checkin(await s.enter('คนอื่น'), 5); // คนอื่นใช้แอปต่อไม่เกี่ยว
  s.clock.now = '2027-01-06T02:59:59.000Z';
  assert.equal((await undo(again.id, { preview: true })).body.allowed, true);
  s.clock.now = '2027-01-06T03:00:00.000Z';
  assert.match((await undo(again.id)).body.error, /24 ชั่วโมง/);
  assert.equal((await s.get(`/api/admin/volunteers/${kept}`)).body.mergeUndo, null);
  assert.equal((await undo('none')).status, 404);
  assert.equal((await s.get(`/api/admin/volunteers/${old}`)).body.volunteer.mergedInto, kept);
});

test('The merge record knows every column and every table that points at a person', async (t) => {
  const s = await setup(t);
  const columns = (table) => s.db.raw.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  for (const j of JOURNAL.filter((x) => x.whole)) assert.deepEqual([...j.columns].sort(), columns(j.table).sort(), j.table);
  const known = new Set(JOURNAL.map((j) => j.table));
  for (const { name } of s.db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) {
    const points = s.db.raw.prepare(`PRAGMA foreign_key_list(${name})`).all().some((f) => f.table === 'volunteers');
    if (points) assert.ok(known.has(name), `ตาราง ${name} ยังไม่ถูกย้ายหรือจดตอนรวมบัญชี`);
  }
});

test('Undo the last import: untouched rows go back, changed or used ones stay and are named', async (t) => {
  const s = await setup(t);
  const directory = () => s.db.raw.prepare('SELECT * FROM member_directory ORDER BY member_code').all().map((r) => ({ ...r }));
  const before = directory();
  const [a, b, c] = before;
  const send = (body, url = '') => s.call('POST', `/api/admin/directory/import${url}`, body);
  const last = async () => (await s.get('/api/admin/directory/import')).body.last;
  assert.equal(await last(), null);
  const rows = [
    { memberCode: a.member_code, fullName: `${a.full_name} "ใหม่"`, meritCount: 5 },
    { memberCode: b.member_code, fullName: b.full_name, department: 'แผนกใหม่' },
    { memberCode: '900000001', fullName: 'คนใหม่หนึ่ง' },
    { memberCode: '900000002', fullName: 'คนใหม่สอง' },
    { memberCode: '900000003', fullName: 'คนใหม่สาม' },
    { memberCode: c.member_code, fullName: c.full_name },
  ];
  const first = (await send({ rows, confirm: true })).body;
  assert.deepEqual([first.applied, (await last()).id, (await last()).new, (await last()).changed], [5, first.importId, 3, 2]);
  const after = directory();
  const look = await send({ id: first.importId, preview: true }, '/undo');
  assert.deepEqual(look.body, { removed: 3, reverted: 2, keptCount: 0, kept: [] });
  assert.deepEqual(directory(), after);
  assert.deepEqual((await send({ id: first.importId, confirm: true }, '/undo')).body, look.body);
  assert.deepEqual(directory(), before);
  assert.ok((await last()).undoneAt);
  assert.equal((await send({ id: first.importId, confirm: true }, '/undo')).status, 409);

  const second = (await send({ rows, confirm: true })).body;
  assert.equal((await send({ id: first.importId, confirm: true }, '/undo')).status, 409);
  await s.member('900000001');
  s.db.exec("UPDATE member_directory SET level = 'พี่เลี้ยง' WHERE member_code = '900000002'");
  s.db.raw.prepare("UPDATE member_directory SET department = 'แก้อีกที' WHERE member_code = ?").run(b.member_code);
  const partly = (await send({ id: second.importId, preview: true }, '/undo')).body;
  assert.deepEqual([partly.removed, partly.reverted, partly.keptCount], [1, 1, 3]);
  assert.deepEqual(partly.kept.map((k) => [k.memberCode, k.reason]).sort(), [
    [b.member_code, 'มีการแก้หลังจากนำเข้า'], ['900000001', 'มีบัญชีใช้รหัสนี้แล้ว'], ['900000002', 'มีการแก้หลังจากนำเข้า'],
  ].sort());
  assert.deepEqual((await send({ id: second.importId, confirm: true }, '/undo')).body, partly);
  const now = new Map(directory().map((r) => [r.member_code, r]));
  assert.deepEqual(now.get(a.member_code), a);
  assert.equal(now.get(b.member_code).department, 'แก้อีกที');
  assert.deepEqual([now.has('900000001'), now.has('900000002'), now.has('900000003')], [true, true, false]);
  // ไม่มีอะไรเปลี่ยน = ไม่มีครั้งใหม่ให้ย้อน
  assert.equal((await send({ rows: [{ memberCode: c.member_code, fullName: c.full_name }], confirm: true })).body.importId, null);
  for (const body of [{ id: 1 }, { confirm: true }, { id: 1, preview: true, confirm: true }]) assert.equal((await send(body, '/undo')).status, 400);
});

test('Undo an import of ten thousand rows', async (t) => {
  const s = await setup(t);
  const count = () => s.one('SELECT COUNT(*) AS n FROM member_directory').n;
  const before = count();
  const rows = Array.from({ length: 10_000 }, (_, i) => ({ memberCode: String(910_000_000 + i), fullName: `สมาชิกทดสอบ ${'ก'.repeat(100)}${i}`.slice(0, 120), department: 'ข'.repeat(80), position: 'ค'.repeat(80) }));
  const { importId } = (await s.call('POST', '/api/admin/directory/import', { rows, confirm: true })).body;
  assert.ok(s.one('SELECT MAX(length(CAST(data AS BLOB))) AS n FROM directory_import_rows').n < 1_900_000); // D1: 2 MB ต่อแถว
  assert.equal((await s.call('POST', '/api/admin/directory/import/undo', { id: importId, confirm: true })).body.removed, 10_000);
  assert.equal(count(), before);
});

test('Announcements: scheduled, edited, and a repeat asks first', async (t) => {
  const s = await setup(t);
  const id = await s.enter('คนอ่าน');
  const base = '/api/admin/announcements';
  const add = (body) => s.call('POST', base, { tone: 'info', endsAt: '2027-01-05T20:00', ...body });
  const edit = (n, body) => s.call('PATCH', `${base}/${n}`, body);
  const shown = async () => (await s.state(id)).announcement;
  const first = (await add({ text: 'พบกันที่ลาน' })).body.items[0];
  assert.equal(first.state, 'running');
  const twin = await add({ text: 'พบกันที่ลาน' });
  assert.deepEqual([twin.status, twin.body.duplicate.id, twin.body.duplicate.state], [409, first.id, 'running']);
  assert.equal((await add({ text: 'พบกันที่ลาน', startsAt: '2027-01-05T20:00', endsAt: '2027-01-05T21:00' })).status, 201); // เวลาไม่ทับกัน
  assert.equal((await add({ text: 'พบกันที่ลาน', confirm: true })).status, 201);

  const later = (await add({ text: 'พรุ่งนี้ฝนตก', startsAt: '2027-01-06T08:00', endsAt: '2027-01-06T09:00' })).body.items[0];
  assert.equal(later.state, 'scheduled');
  const same = await edit(later.id, { text: 'พรุ่งนี้พกร่ม', startsAt: '2027-01-06T07:00' });
  assert.deepEqual([same.status, same.body.id], [200, later.id]);
  assert.deepEqual([same.body.items[0].text, same.body.items[0].startsAt], ['พรุ่งนี้พกร่ม', '2027-01-06T00:00:00.000Z']);
  assert.equal(s.lastAudit().action, 'announcement.edit');

  // แก้ข้อความที่ขึ้นแล้ว = เลขใหม่ คนที่ปิดไปแล้วจึงเห็น
  const running = (await shown()).id;
  const fresh = await edit(running, { text: 'ย้ายไปลานใหม่', tone: 'important' });
  assert.notEqual(fresh.body.id, running);
  assert.deepEqual(await shown(), { id: fresh.body.id, text: 'ย้ายไปลานใหม่', tone: 'important' });
  assert.ok(!fresh.body.items.some((x) => x.id === running));
  const longer = await edit(fresh.body.id, { endsAt: '2027-01-05T22:00' });
  assert.equal(longer.body.id, fresh.body.id);
  assert.equal((await edit(fresh.body.id, { text: 'พบกันที่ลาน' })).status, 409);
  for (const body of [{ text: '' }, { tone: 'x' }, { endsAt: '2027-01-05T09:00' }, { startsAt: '2027-01-05T23:00' }]) assert.equal((await edit(fresh.body.id, body)).status, 400);
  s.clock.now = '2027-01-05T16:00:00.000Z';
  assert.equal((await s.get(base)).body.items.find((x) => x.id === fresh.body.id).state, 'ended');
  assert.equal((await edit(fresh.body.id, { text: 'ขึ้นอีกครั้ง' })).status, 400);
  assert.equal((await edit(9999, { text: 'x' })).status, 404);
});

test('Missions: delete only what nobody has done, and it stays deleted', async (t) => {
  const s = await setup(t);
  const id = await s.enter('คนทำ');
  const [done, free] = s.db.raw.prepare('SELECT id FROM daily_missions WHERE stop_id = 5 ORDER BY id LIMIT 2').all().map((r) => r.id);
  await s.play(`/api/daily-missions/${done}/complete`, { volunteerId: id });
  const remove = (kind, n, body = { confirm: true }) => s.call('DELETE', `/api/admin/missions/${kind}/${n}`, body);
  assert.equal((await remove('daily', free, {})).status, 400);
  const refused = await remove('daily', done);
  assert.deepEqual([refused.status, refused.body.done], [409, 1]);
  const before = (await s.state(id)).routeStops[4].dailyMissions.length;
  assert.deepEqual((await remove('daily', free)).body, { ok: true });
  assert.equal(s.lastAudit().action, 'mission.delete');
  assert.equal((await s.state(id)).routeStops[4].dailyMissions.length, before - 1);
  assert.equal((await remove('daily', free)).status, 404);
  assert.equal((await remove('x', done)).status, 400);
});

test('Two people editing: the same field answers 409 with their value, different fields are both kept', async (t) => {
  const s = await setup(t);
  const other = (await s.call('POST', '/api/admin/users', { displayName: 'พี่นก', role: 'owner' })).body.token;
  const stop = async () => (await s.get('/api/admin/stops')).body.stops[4];
  const opened = await stop();
  assert.equal(opened.version, 0);
  const url = `/api/admin/stops/${opened.id}`;
  const theirs = await s.call('PATCH', url, { title: 'ชื่อของพี่นก', version: 0 }, other);
  assert.deepEqual([theirs.status, theirs.body.stop.version], [200, 1]);
  const mine = await s.call('PATCH', url, { title: 'ชื่อของฉัน', landmark: 'ที่ใหม่', version: 0 });
  assert.equal(mine.status, 409);
  assert.deepEqual([mine.body.version, mine.body.conflicts.map(({ at, ...x }) => (assert.ok(at), x))], [1, [{ field: 'title', label: 'ชื่องาน', value: 'ชื่อของพี่นก', by: 'พี่นก' }]]);
  assert.equal((await stop()).landmark, opened.landmark);
  const apart = await s.call('PATCH', url, { landmark: 'ที่ใหม่', version: 0 });
  assert.deepEqual([apart.status, apart.body.stop.title, apart.body.stop.landmark, apart.body.stop.version], [200, 'ชื่อของพี่นก', 'ที่ใหม่', 2]);
  assert.equal((await s.call('PATCH', url, { title: 'ชื่อของพี่นก', version: 0 })).status, 200); // ค่าเดียวกัน ไม่ใช่เรื่องขัดกัน
  assert.equal((await s.call('PATCH', url, { title: 'ชื่อของฉัน', version: 2 })).status, 200);
  assert.equal((await s.call('PATCH', url, { title: 'ไม่ส่งเลข' })).status, 200);
  assert.equal((await s.call('PATCH', url, { title: 'x', version: 'a' })).status, 400);

  for (const kind of ['daily', 'track']) {
    const list = (await s.get('/api/admin/missions')).body;
    const m = kind === 'daily' ? list.daily[0] : list.tracks[0].missions[0];
    const at = `/api/admin/missions/${kind}/${m.id}`;
    await s.call('PATCH', at, { hidden: true, version: m.version }, other);
    const clash = await s.call('PATCH', at, { hidden: true, title: 'ใหม่', version: 0 });
    assert.equal(clash.status, 200);
    await s.call('PATCH', at, { title: 'ของพี่นก' }, other);
    const late = await s.call('PATCH', at, { title: 'ของฉัน', version: clash.body.mission.version });
    assert.deepEqual([late.status, late.body.conflicts[0].value], [409, 'ของพี่นก']);
  }

  // บันทึกพร้อมกันจริง: คนละช่องอยู่ครบทั้งคู่ ช่องเดียวกันมีคนเดียวที่ได้
  const { version } = await stop();
  const both = await Promise.all([s.call('PATCH', url, { title: 'พร้อมกัน', version }), s.call('PATCH', url, { description: 'พร้อมกัน', version }, other)]);
  assert.deepEqual(both.map((r) => r.status), [200, 200]);
  assert.deepEqual([(await stop()).title, (await stop()).description], ['พร้อมกัน', 'พร้อมกัน']);
  const v2 = (await stop()).version;
  const race = await Promise.all(['ก', 'ข'].map((x) => s.call('PATCH', url, { title: `แข่ง ${x}`, version: v2 })));
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
});

test('Helpers never see or guess a whole member code', async (t) => {
  const s = await setup(t);
  const [code, second] = s.codes();
  const id = await s.enter('ชื่อเดิม');
  assert.equal((await s.call('POST', `/api/admin/volunteers/${id}/link-vpeace`, { memberCode: code })).status, 200);
  await s.member(second);
  const staff = await s.staff();
  const search = async (q, token) => (await s.find(q, {}, token)).total;
  const urls = ['/api/admin/volunteers', `/api/admin/volunteers/${id}`];
  for (const url of urls) {
    const { text } = await s.get(url, staff);
    assert.ok(!text.includes(code) && !text.includes(second), url);
    assert.ok(text.includes(`•••${code.slice(-2)}`), url);
    assert.ok((await s.get(url)).text.includes(code), url);
  }
  assert.deepEqual([await search(code, staff), await search(`#${code}`, staff), await search(code.slice(0, 8), staff), await search(code.slice(-3), staff)], [1, 1, 0, 0]);
  assert.ok((await search(code.slice(0, 8))) >= 1);
});

test('Unknown addresses answer JSON: 404 with a code, 401 without', async (t) => {
  const s = await setup(t);
  const staff = await s.staff();
  for (const [method, url] of [['GET', '/api/admin/nothing'], ['POST', '/api/admin/nothing/here'], ['DELETE', '/api/admin/dashboard']]) {
    for (const token of [undefined, staff]) {
      const res = await s.call(method, url, method === 'GET' ? undefined : {}, token);
      assert.deepEqual([res.status, typeof res.body.error], [404, 'string'], url);
    }
    assert.equal((await s.call(method, url, undefined, null)).status, 401);
  }
  assert.equal((await s.call('GET', '/api/nothing', undefined, null)).body.error.length > 0, true);
});

test('Court switches: off with a kind line, nothing earned is lost, and a missed migration leaves all on', async (t) => {
  const s = await setup(t);
  const id = await s.enter('คนเดิน');
  const url = '/api/admin/settings';
  const ON = { court: { on: true, line: '' }, courtShare: { on: true, line: '' } };
  const features = async () => (await s.state(id)).features;
  assert.deepEqual(await features(), ON);
  s.db.raw.prepare("INSERT INTO court_progress (volunteer_id, level_id, light) VALUES (?, 'd01-1', 2)").run(id);
  const open = (await s.call('GET', `/api/court/share?volunteerId=${id}`, undefined, null)).body;
  assert.equal(open.open, true);
  const share = await s.call('PATCH', url, { courtShare: { on: false } });
  assert.deepEqual([share.body.courtShare.on, share.body.courtShare.changedAt], [false, '2027-01-05T03:00:00.000Z']);
  assert.equal(s.lastAudit().action, 'settings.edit');
  const closed = (await features()).courtShare;
  assert.deepEqual([closed.on, closed.line, (await features()).court.on], [false, share.body.courtShare.defaultLine, true]);
  const draw = await s.play('/api/court/share/draw', { volunteerId: id });
  assert.deepEqual([draw.status, draw.body.error], [403, closed.line]);
  assert.equal((await s.call('GET', `/api/court/share?volunteerId=${id}`, undefined, null)).body.open, false);

  await s.call('PATCH', url, { court: { on: false, line: '  พักซ่อมลาน \n กลับมาเย็นนี้ ' }, courtShare: { on: true } });
  assert.deepEqual(await features(), { court: { on: false, line: 'พักซ่อมลาน กลับมาเย็นนี้' }, courtShare: { on: false, line: 'พักซ่อมลาน กลับมาเย็นนี้' } });
  const court = (await s.call('GET', `/api/court/state?volunteerId=${id}`, undefined, null)).body;
  assert.equal(court.records[0].light, 2);
  for (const body of [{}, { x: { on: true } }, { court: { on: 'no' } }, { court: { line: 5 } }, { court: { line: 'ก'.repeat(161) } }]) assert.equal((await s.call('PATCH', url, body)).status, 400);
  await s.call('PATCH', url, { court: { on: true, line: '' } });
  assert.deepEqual(await features(), ON);

  s.db.exec('DROP TABLE app_settings');
  assert.deepEqual(await features(), ON);
  assert.equal((await s.call('GET', `/api/court/share?volunteerId=${id}`, undefined, null)).body.open, true);
});
