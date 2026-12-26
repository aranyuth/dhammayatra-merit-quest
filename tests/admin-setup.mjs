import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OWNER = 'owner-test-token';

/** ข้อจำกัดของ Cloudflare D1 ที่ node:sqlite ไม่เตือน */
function likeD1(db) {
  const check = (sql, args) => {
    assert.ok(args.length <= 100, `ตัวแปรเกิน 100: ${sql.slice(0, 80)}`);
    for (const a of args) assert.ok(a === null || ['string', 'number'].includes(typeof a), `ผูกค่า ${typeof a} ไม่ได้: ${sql.slice(0, 80)}`);
    assert.ok(!/\bLIKE \?/.test(sql) || args.every((a) => Buffer.byteLength(String(a)) <= 50), `LIKE ยาวเกิน: ${sql.slice(0, 80)}`);
    // UNION เกิน 5 ท่อนในระดับวงเล็บเดียวกัน
    const depth = [1];
    for (const token of sql.match(/\(|\)|\bUNION\b/g) ?? []) {
      if (token === '(') depth.push(1);
      else if (token === ')') depth.pop();
      else assert.ok((depth[depth.length - 1] += 1) <= 5, `UNION เกิน 5: ${sql.slice(0, 80)}`);
    }
  };
  return {
    ...db,
    prepare(sql) {
      assert.ok(!/\b(BEGIN|COMMIT|PRAGMA|ATTACH)\b/.test(sql));
      const stmt = db.prepare(sql);
      return { ...stmt, bind: (...args) => (check(sql, args), stmt.bind(...args)) };
    },
  };
}

export async function setup(t, options = {}) {
  const clock = { today: '2027-01-05', now: '2027-01-05T03:00:00.000Z' };
  const db = createLocalSqliteAdapter(':memory:');
  t.after(() => db.close());
  initializeDatabase(db, rootDir);
  const app = createApp(() => likeD1(db), { getTodayDate: () => clock.today, now: () => new Date(clock.now), adminToken: OWNER, ...options });
  const call = async (method, url, body, token = OWNER, headers = {}) => {
    const res = await app.request(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { 'x-admin-token': token } : {}), ...headers },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, body: res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null };
  };
  const enter = async (displayName, teamName = 'แผนกทดสอบ', pinCode = '1212') =>
    (await call('POST', '/api/auth/enter', { displayName, pinCode, teamName }, null)).body.volunteer.id;
  const member = async (code) => (await call('POST', '/api/auth/enter', { memberCode: code }, null)).body.volunteer.id;
  const pad = (day) => String(day).padStart(2, '0');
  return {
    db, app, clock, call, enter, member,
    get: (url, token) => call('GET', url, undefined, token),
    find: async (q, more = {}, token = OWNER) => (await call('POST', '/api/admin/volunteers/search', { q, ...more }, token)).body,
    play: (url, body) => call('POST', url, body, null),
    checkin: (volunteerId, day) => call('POST', '/api/checkin', { volunteerId, dailyCode: `DAY${pad(day)}` }, null),
    state: async (id) => (await call('GET', `/api/state?volunteerId=${id}`, undefined, null)).body,
    staff: async (displayName = 'ผู้ช่วย', owner = OWNER) => (await call('POST', '/api/admin/users', { displayName, role: 'staff' }, owner)).body.token,
    one: (sql, ...args) => db.raw.prepare(sql).get(...args),
    codes: () => db.raw.prepare('SELECT member_code AS c FROM member_directory ORDER BY member_code LIMIT 6').all().map((r) => r.c),
    lastAudit: () => ({ ...db.raw.prepare('SELECT actor_name, actor_role, action, target FROM admin_audit ORDER BY id DESC LIMIT 1').get() }),
  };
}

export const merit = async (s, id) => (await s.get(`/api/admin/volunteers/${id}`)).body.volunteer.merit;
