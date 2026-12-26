import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';
import { csvText } from '../server/feedback.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OWNER = 'owner-test-token';
const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

async function setup(t) {
  const clock = { today: '2027-01-05' };
  const db = createLocalSqliteAdapter(':memory:');
  t.after(() => db.close());
  initializeDatabase(db, rootDir);
  const app = createApp(() => db, { getTodayDate: () => clock.today, adminToken: OWNER });
  const send = async (url, body, headers = {}, method = 'POST') => {
    const res = await app.request(url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const device = hex(16);
  const report = (extra = {}) => ({ receipt: hex(32), device, area: 'app', kind: 'broken', text: 'ปุ่มเช็กอินกดไม่ได้', ...extra });
  const admin = async (url, token = OWNER) => {
    const res = await app.request(url, { headers: { 'x-admin-token': token } });
    return { status: res.status, body: await res.json() };
  };
  return {
    db, app, clock, device, report, admin,
    tell: (body) => send('/api/feedback', body),
    mine: async (...receipts) => (await send('/api/feedback/mine', { receipts })).body.items,
    patch: (id, body, token = OWNER) => send(`/api/admin/feedback/${id}`, body, { 'x-admin-token': token }, 'PATCH'),
    staff: async () => (await send('/api/admin/users', { displayName: 'ผู้ช่วยทดสอบ', role: 'staff' }, { 'x-admin-token': OWNER })).body.token,
    enter: async (displayName) => (await send('/api/auth/enter', { displayName, pinCode: '1212', teamName: 'แผนกทดสอบ' })).body.volunteer.id,
    count: () => Number(db.raw.prepare('SELECT COUNT(*) AS n FROM feedback_reports').get().n),
  };
}

test('Feedback refuses incomplete, unknown and oversized reports without saving them', async (t) => {
  const { tell, report, count, app, mine } = await setup(t);
  const bad = [
    {}, 'not json', '[]', 'null',
    report({ receipt: 'short' }), report({ receipt: undefined }), report({ device: 'x' }),
    report({ area: 'other' }), report({ area: 'constructor' }), report({ kind: 'praise' }), report({ area: 'activity', kind: 'broken' }),
    report({ text: '   \n ' }), report({ text: 42 }), report({ text: 'ก'.repeat(1001) }), report({ text: 'ก'.repeat(30_000) }),
  ];
  for (const body of bad) assert.equal((await tell(body)).status, 400, JSON.stringify(body).slice(0, 80));
  assert.equal((await tell(report({ contactId: 'v-nobody' }))).status, 404);
  assert.equal(count(), 0);

  // คำชมไม่ต้องเขียนก็ได้ และข้อความยาวพอดีขอบส่งได้
  const praise = report({ area: 'activity', kind: 'praise', text: '', day: 7 });
  assert.equal((await tell(praise)).status, 200);
  assert.equal((await mine(praise.receipt))[0].day, 7);
  assert.equal((await tell(report({ text: 'ก'.repeat(1000) }))).status, 200);
  // วันนอกช่วงงานถูกทิ้ง ไม่ทำให้เรื่องหาย
  const odd = report({ area: 'activity', kind: 'new', day: 99 });
  await tell(odd);
  assert.equal((await mine(odd.receipt))[0].day, null);
  assert.equal((await app.request('/api/feedback')).status, 404, 'there is no public list');
});

test('The same receipt never makes two reports, and does not use up the day', async (t) => {
  const { tell, report, count, db } = await setup(t);
  const one = report();
  const replies = await Promise.all(Array.from({ length: 12 }, () => tell(one)));
  assert.ok(replies.every((r) => r.status === 200));
  assert.equal(count(), 1);
  assert.equal(Number(db.raw.prepare('SELECT sent FROM feedback_quota').get().sent), 1);
});

test('A device sends 8 a day, a name 8 a day, and a new day starts again', async (t) => {
  const { tell, report, count, clock, enter, db } = await setup(t);
  const all = await Promise.all(Array.from({ length: 11 }, () => tell(report())));
  assert.equal(all.filter((r) => r.status === 200).length, 8);
  assert.equal(all.filter((r) => r.status === 429).length, 3);
  assert.equal(count(), 8);
  const kept = db.raw.prepare('SELECT receipt_hash FROM feedback_reports').get();
  assert.ok(kept);

  clock.today = '2027-01-06';
  assert.equal((await tell(report())).status, 200);
  assert.equal(Number(db.raw.prepare("SELECT COUNT(*) AS n FROM feedback_quota WHERE day = '2027-01-05'").get().n), 0, 'old counters are gone');

  // ใช้ชื่อคนอื่นส่งจนเต็มก็ปิดปากเจ้าของชื่อไม่ได้: ส่งแบบไม่ลงชื่อยังได้
  const id = await enter('ผู้แจ้ง ทดสอบ');
  for (let i = 0; i < 8; i += 1) assert.equal((await tell(report({ device: hex(16), contactId: id }))).status, 200);
  const mineToo = report({ device: hex(16), contactId: id });
  assert.equal((await tell(mineToo)).status, 429);
  assert.equal((await tell({ ...mineToo, contactId: null })).status, 200);
});

test('Only the receipt opens a report: not a volunteer id, a report number, or another receipt', async (t) => {
  const { tell, report, mine, enter, app, db } = await setup(t);
  const id = await enter('เจ้าของเรื่อง ทดสอบ');
  const a = report({ contactId: id, text: 'เรื่องของเอ' });
  const b = report({ text: 'เรื่องของบี' });
  await tell(a);
  await tell(b);
  assert.deepEqual((await mine(a.receipt)).map((x) => x.text), ['เรื่องของเอ']);
  assert.deepEqual(await mine(hex(32), id, '1', "' OR 1=1 --"), []);
  assert.deepEqual(await mine(db.raw.prepare('SELECT receipt_hash FROM feedback_reports').get().receipt_hash), [], 'the stored hash is not a key');
  for (const body of [{ volunteerId: id }, { receipts: id }, {}]) {
    const res = await app.request('/api/feedback/mine', { method: 'POST', body: JSON.stringify(body) });
    assert.equal(res.status, 400);
  }
  const stored = JSON.stringify(['feedback_reports', 'feedback_quota'].map((name) => db.raw.prepare(`SELECT * FROM ${name}`).all()));
  assert.ok(!stored.includes(a.receipt) && !stored.includes(a.device), 'secrets are stored as hashes only');
});

test('Organisers see a name only when it was offered, and only the allowed context', async (t) => {
  const { tell, report, admin, enter, db } = await setup(t);
  const id = await enter('ผู้ลงชื่อ ทดสอบ');
  await tell(report({ volunteerId: id, context: { screen: 'ลานแสง', size: '390x844', location: '13.7,100.5', volunteerId: id } }));
  await tell(report({ contactId: id, context: null }));
  await tell(report({ area: 'activity', kind: 'new', context: { screen: 'x' } }));
  const { body } = await admin('/api/admin/feedback');
  const [activity, named, quiet] = body.items;
  assert.equal(quiet.contact, null);
  assert.ok(!JSON.stringify(quiet).includes(id) && !JSON.stringify(quiet).includes('ผู้ลงชื่อ'));
  assert.deepEqual(quiet.context, { screen: 'ลานแสง', size: '390x844' });
  assert.deepEqual(named.contact, { name: 'ผู้ลงชื่อ ทดสอบ', team: 'แผนกทดสอบ' });
  assert.equal(named.context, null);
  assert.equal(activity.context, null);
  assert.equal(body.unread, 3);
  const row = db.raw.prepare('SELECT * FROM feedback_reports WHERE id = 1').get();
  assert.ok(!Object.values(row).includes(id), 'the unsigned row holds no trace of the volunteer');
});

test('Status and reply reach the user; the internal note, number and contact identity never do', async (t) => {
  const { tell, report, mine, patch, enter, admin, db } = await setup(t);
  const id = await enter('คนรอคำตอบ ทดสอบ');
  const a = report({ contactId: id });
  await tell(a);
  const res = await patch(1, { status: 'doing', reply: 'กำลังแก้ให้', note: 'ความลับทีมงาน' });
  assert.equal(res.status, 200);
  assert.equal(res.body.item.note, 'ความลับทีมงาน');
  assert.equal(res.body.item.unread, false);
  const [seen] = await mine(a.receipt);
  assert.deepEqual(Object.keys(seen).sort(), ['area', 'contact', 'createdAt', 'day', 'kind', 'receipt', 'repliedAt', 'reply', 'status', 'text']);
  assert.equal(seen.status, 'doing');
  assert.equal(seen.reply, 'กำลังแก้ให้');
  assert.equal(seen.contact, true);
  assert.ok(seen.repliedAt && !Number.isNaN(Date.parse(seen.repliedAt)));
  assert.ok(!JSON.stringify(seen).includes('ความลับ') && !JSON.stringify(seen).includes(id) && !JSON.stringify(seen).includes('คนรอคำตอบ'));

  // บันทึกภายในอย่างเดียวไม่ทำให้ผู้แจ้งเห็นว่ามีคำตอบใหม่
  await patch(1, { note: 'แก้โน้ต' });
  assert.equal((await mine(a.receipt))[0].repliedAt, seen.repliedAt);

  const { entries } = (await admin('/api/admin/audit')).body;
  assert.ok(entries.some((e) => e.action === 'feedback.status' && e.target === '#1 รับเรื่องแล้ว → กำลังดูแล'));
  assert.ok(!/ปุ่มเช็กอิน|กำลังแก้ให้|ความลับ|แก้โน้ต/.test(JSON.stringify(entries)), 'audit holds no report text');

  for (const [body, status] of [[{ status: 'gone' }, 400], [{ reply: 5 }, 400], [{ note: 'ก'.repeat(1001) }, 400], ['nope', 400], [{ sameAs: 99 }, 404], [{ sameAs: 1 }, 409]]) {
    assert.equal((await patch(1, body)).status, status);
  }
  assert.equal((await patch(77, {})).status, 404);

  // ลบบัญชีแล้วเรื่องยังอยู่แต่ไม่มีชื่อ
  db.raw.prepare('DELETE FROM volunteers WHERE id = ?').run(id);
  assert.equal((await admin('/api/admin/feedback')).body.items[0].contact, null);
});

test('Staff handle reports; strangers and revoked tokens cannot; owner-only pages stay closed', async (t) => {
  const { tell, report, admin, patch, staff, app } = await setup(t);
  await tell(report());
  const token = await staff();
  assert.equal((await admin('/api/admin/feedback', token)).status, 200);
  assert.equal((await patch(1, { status: 'done' }, token)).status, 200);
  assert.equal((await app.request('/api/admin/feedback.csv', { headers: { 'x-admin-token': token } })).status, 200);
  assert.equal((await admin('/api/admin/audit', token)).status, 403);
  assert.equal((await admin('/api/admin/users', token)).status, 403);
  for (const wrong of ['', 'guess']) {
    assert.equal((await admin('/api/admin/feedback', wrong)).status, 401);
    assert.equal((await patch(1, { status: 'later' }, wrong)).status, 401);
  }
  assert.equal((await app.request(`/api/admin/feedback.csv?adminToken=${OWNER}`)).status, 401, 'no token in the address');
});

test('The list is newest first, filtered, paged, and groups repeats under one main report', async (t) => {
  const { tell, report, admin, patch, db } = await setup(t);
  for (let i = 0; i < 25; i += 1) {
    await tell(report({ device: hex(16), text: `เรื่องที่ ${i + 1}`, ...(i % 5 === 0 ? { area: 'activity', kind: 'improve' } : {}) }));
  }
  const first = (await admin('/api/admin/feedback')).body;
  assert.equal(first.items.length, 20);
  assert.equal(first.more, true);
  assert.equal(first.items[0].id, 25);
  const rest = (await admin(`/api/admin/feedback?before=${first.items.at(-1).id}`)).body;
  assert.deepEqual(rest.items.map((x) => x.id), [5, 4, 3, 2, 1]);
  assert.equal(rest.more, false);
  assert.equal((await admin('/api/admin/feedback?area=activity')).body.items.length, 5);
  await patch(2, { status: 'later' });
  assert.deepEqual((await admin('/api/admin/feedback?area=app&status=later')).body.items.map((x) => x.id), [2]);
  assert.equal((await admin("/api/admin/feedback?area='&status=x&before=-1")).body.items.length, 20, 'unknown filters are ignored');

  // 3 → 4 แล้ว 4 → 5: ทุกเรื่องชี้ไปเรื่องหลักเดียว
  await patch(3, { sameAs: 4 });
  await patch(4, { sameAs: 5 });
  assert.equal((await patch(7, { sameAs: 3 })).body.item.sameAs, 5);
  const main = (await admin('/api/admin/feedback?before=6')).body.items;
  assert.equal(main.find((x) => x.id === 5).sameCount, 3);
  assert.equal(main.find((x) => x.id === 3).sameAs, 5);
  assert.equal((await patch(3, { sameAs: null })).body.item.sameAs, null);

  const plan = (sql) => db.raw.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail).join('; ');
  assert.match(plan("SELECT id FROM feedback_reports WHERE area = 'app' AND status = 'done' AND id < 9 ORDER BY id DESC LIMIT 21"), /idx_feedback_area/);
  assert.match(plan("SELECT id FROM feedback_reports WHERE status = 'done' ORDER BY id DESC LIMIT 21"), /idx_feedback_status/);
  assert.match(plan('SELECT COUNT(*) FROM feedback_reports WHERE read_at IS NULL'), /idx_feedback_unread/);
});

test('CSV cells cannot run as formulas', async (t) => {
  for (const text of ['=1+1', '+1', '-1', '@SUM(A1)', '  =1', '\t=1', '\n=1', '＝1', '|cmd']) assert.match(csvText(text), /^"?'/, JSON.stringify(text));
  assert.equal(csvText('สวัสดี'), 'สวัสดี');
  const { tell, report, app, patch } = await setup(t);
  await tell(report({ text: '=HYPERLINK("http://x","กด")\nบรรทัดสอง' }));
  await patch(1, { reply: '+ขอบคุณ' });
  const res = await app.request('/api/admin/feedback.csv', { headers: { 'x-admin-token': OWNER } });
  const csv = await res.text();
  assert.ok(csv.includes('"\'=HYPERLINK(""http://x"",""กด"")\nบรรทัดสอง"'));
  assert.ok(csv.includes(",'+ขอบคุณ,"));
});

test('Reporting gives no merit, and a database error leaks neither SQL nor the text', async (t) => {
  const { tell, report, db, enter } = await setup(t);
  const id = await enter('ไม่หวังแต้ม ทดสอบ');
  const rewards = () => Number(db.raw.prepare('SELECT COUNT(*) AS n FROM joy_reward_events').get().n);
  const before = rewards();
  await tell(report({ contactId: id }));
  assert.equal(rewards(), before);

  db.exec('DROP TABLE feedback_reports');
  const logged = [];
  const real = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  try {
    const res = await tell(report({ text: 'ข้อความลับ' }));
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { error: 'ระบบขัดข้องชั่วคราว ลองอีกครั้งนะ' });
  } finally {
    console.error = real;
  }
  assert.ok(logged.length > 0 && !/ข้อความลับ|SELECT|feedback_reports/.test(logged.join('\n')));
});

test('The migration matches schema.sql and can run again without losing reports', () => {
  const read = (name) => fs.readFileSync(path.join(rootDir, 'db', name), 'utf-8').replace(/\r\n/g, '\n');
  const shape = (...files) => {
    const db = new DatabaseSync(':memory:');
    for (const sql of files) db.exec(sql);
    const rows = db.prepare("SELECT name, sql FROM sqlite_master WHERE name LIKE '%feedback%' AND sql IS NOT NULL ORDER BY name").all().map((r) => ({ ...r }));
    db.close();
    return rows;
  };
  const migration = read('migration-feedback.sql');
  assert.equal(shape(migration).length, 7);
  assert.deepEqual(shape(migration), shape(read('schema.sql')));

  const db = new DatabaseSync(':memory:');
  db.exec(read('schema.sql'));
  db.exec("INSERT INTO feedback_reports (receipt_hash, area, kind, body) VALUES ('h', 'app', 'wish', 'ยังอยู่')");
  db.exec(migration);
  db.exec(migration);
  assert.equal(db.prepare('SELECT body FROM feedback_reports').get().body, 'ยังอยู่');
  db.close();
});
