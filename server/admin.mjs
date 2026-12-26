/**
 * หน้าผู้ดูแล (V3): ด่านรหัส สรุปของวัน วันและรหัส สมาชิก ภารกิจ บอร์ด ลานจากเพื่อน ประกาศ ส่งออก และบันทึก
 * สัญญา API อยู่ใน docs/v3/ADMIN_PLAN.md
 * - ใช้ได้ทั้ง node:sqlite และ Cloudflare D1: คำสั่งละไม่เกิน 100 ตัวแปร, UNION ไม่เกิน 5 ท่อน, ไม่ใช้ LIKE กับคำค้น (D1 จำกัด 50 ไบต์)
 * - ยอดทุกตัวไม่นับบัญชีทดลอง บัญชีตัวอย่าง และบัญชีที่ปิดแล้ว
 * - รหัสเช็กอิน PIN และข้อความของผู้แจ้ง ไม่ถูกเขียนลง log หรือ admin_audit
 */
import { matchedRoutes } from 'hono/route';
import { MAKE_W } from '../src/game/make/court.ts';
import { helperCode, typedCode, typedNumber } from '../src/lib/helperCode.ts';
import { registerMergeRoutes } from './admin-merge.mjs';
import { csvText, thaiTime } from './feedback.mjs';
import { LOW_DAYS, LOW_RULE, rhythm } from './low.mjs';
import { computeRank } from './ranks.mjs';
import { SWITCHES, loadFeatures, loadSwitches } from './settings.mjs';

const LAST_DAY = 31;
const PAGE = 50;
const BOARD_PAGE = 30;
const MAX_REQUEST = 24_000;
/** รหัสหลักยาวเท่านี้ไล่เดาไม่ได้ จึงตรวจทันทีไม่ต้องต่อคิว */
const LONG_MASTER = 20;
const LOGIN_TRIES = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
/** ผิดเกินกำหนดแล้ว: ตรวจรหัสจากที่อยู่นั้นได้วินาทีละหนึ่งครั้ง ต่อคิวได้ไม่เกินนี้ */
const LOGIN_GAP_MS = 1000;
const LOGIN_QUEUE_MS = 25_000;
const UNDO_MS = 10 * 60 * 1000;
const MAX_TOGETHER = 50;
const MAX_IMPORT = 10_000;
const MAX_IMPORT_TEXT = 6_000_000;
const IMPORT_CHUNK = 1000;
const IMPORT_SHOWN = 100;
/** ค่าก่อนและหลังของแถวที่นำเข้า ต่อหนึ่งแถวใน D1 (จำกัด 2 MB) */
const UNDO_CHUNK = 500;
const MAX_DAY_MISSIONS = 8;
const DEFAULT_TEAM = 'กองรักษาบรรยากาศ';

/** staff ทำได้เฉพาะรายการนี้ ที่เหลือเป็นของ owner */
const STAFF_ALLOWED = [
  'GET /api/admin/me',
  'POST /api/admin/logout-check',
  'GET /api/admin/dashboard',
  'GET /api/admin/thanks',
  'GET /api/admin/stops',
  'GET /api/admin/stops/:id/code',
  'GET /api/admin/volunteers',
  'POST /api/admin/volunteers/search',
  'GET /api/admin/volunteers/:id',
  'POST /api/admin/volunteers/:id/checkins',
  'GET /api/admin/volunteers/:id/checkins/:day/removal',
  // ผู้ช่วยเอาออกได้เฉพาะที่ตัวเองเพิ่มภายใน 10 นาที ตรวจในตัวรายการเอง
  'DELETE /api/admin/volunteers/:id/checkins/:day',
  'DELETE /api/admin/volunteers/:id/checkins/:day/photo',
  'DELETE /api/admin/volunteers/:id/avatar',
  'POST /api/admin/checkins',
  'GET /api/admin/missions',
  'GET /api/admin/board',
  'GET /api/admin/board/:id/image',
  'PATCH /api/admin/board/:kind/:id',
  'GET /api/admin/court-shares',
  'PATCH /api/admin/court-shares/:id',
  'GET /api/admin/announcements',
  'GET /api/admin/export',
  'GET /api/admin/feedback',
  'GET /api/admin/feedback.csv',
  'PATCH /api/admin/feedback/:id',
].map((rule) => new RegExp(`^${rule.replace(/[.]/g, '\\.').replace(/:\w+/g, '[^/]+')}$`));

// รหัสผู้ดูแลรายคน: สุ่ม 20 ตัว แสดงเป็นกลุ่มอ่านง่าย (ตัด 0/O/1/I/L ที่สับสน) เช่น RBK-7KQ2-M9XA-...
const ADMIN_TOKEN_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function makeAdminToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const chars = Array.from(bytes, (b) => ADMIN_TOKEN_ALPHABET[b % ADMIN_TOKEN_ALPHABET.length]).join('');
  return `RBK-${chars.match(/.{1,4}/g).join('-')}`;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const num = (value) => Number(value ?? 0);
const rows = (result) => result.results ?? [];
const posInt = (value) => (/^\d{1,9}$/.test(String(value ?? '')) && Number(value) > 0 ? Number(value) : null);

/** บรรทัดเดียว ไม่มีอักขระควบคุม */
const oneLine = (value) =>
  typeof value === 'string'
    ? value
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/ {2,}/g, ' ')
        .trim()
    : '';
/** หลายบรรทัดได้ ไม่มีอักขระควบคุมอื่น */
const manyLines = (value) =>
  typeof value === 'string' ? value.replace(/\r\n?/g, '\n').split('\n').map(oneLine).join('\n').replace(/\n{3,}/g, '\n\n').trim() : '';

/** ฐานข้อมูลเก็บเวลา UTC สองแบบ (มี T กับไม่มี) ส่งออกเป็น ISO UTC แบบเดียว */
const iso = (value) => {
  if (!value) return null;
  const text = String(value).replace(' ', 'T');
  return text.endsWith('Z') ? text : `${text}Z`;
};

/** เวลาที่ไม่บอกเขต ถือเป็นเวลาไทย */
function parseTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(value)) return null;
  const at = new Date(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}+07:00`);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

const isDate = (value) =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value;
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** ช่วงกว้าง (?1, ?2) ให้ใช้ index ได้ แล้วค่อยเทียบวันไทยให้ตรง (?3) */
export const onDate = (column) => `${column} >= ?1 AND ${column} < ?2 AND date(${column}, '+7 hours') = ?3`;
export const dateArgs = (date) => [addDays(date, -1), addDays(date, 1), date];

/** รหัสที่เดาได้: แบบเดิม DAY01 / DY-STOP-01 สั้นกว่า 6 ตัว ตัวซ้ำล้วน หรือไล่เรียง */
export function isGuessable(code) {
  const text = String(code ?? '').trim().toUpperCase();
  return text !== '' && (text.length < 6 || /^DAY/.test(text) || /^DY-STOP/.test(text) || /^(.)\1+$/.test(text) || '0123456789ABCDEF'.includes(text));
}
const stopGuessable = (s) => isGuessable(s.daily_code) || isGuessable(s.qr_code_token);

const NORMAL = "v.is_test = 0 AND v.disabled_at IS NULL AND v.registration_source <> 'demo_seed'";
const LEFT_OUT = "(SELECT id FROM volunteers WHERE is_test = 1 OR disabled_at IS NOT NULL OR registration_source = 'demo_seed')";
const COUNTED = `volunteer_id NOT IN ${LEFT_OUT}`;
/** รายชื่อทั้งตารางต้องอ่านจาก index เท่านั้น แถวจริงมีรูปโปรไฟล์ติดมาด้วย */
export const PEOPLE = 'volunteers v INDEXED BY idx_volunteers_people';

/** นับทั้งตารางจาก index แล้วหักบัญชีที่ไม่นับออก เร็วกว่าถามทุกแถวว่านับไหม */
const countBy = (table, column) => `
  SELECT id, SUM(n) AS n FROM (
    SELECT ${column} AS id, COUNT(*) AS n FROM ${table} GROUP BY ${column}
    UNION ALL SELECT ${column}, -COUNT(*) FROM ${table} WHERE volunteer_id IN ${LEFT_OUT} GROUP BY ${column}
  ) GROUP BY id`;

/** ดวงบุญต่อคน ชุดเดียวกับการ์ดบุญของผู้เล่น (นับภารกิจที่ถูกซ่อนด้วย แต้มที่ได้แล้วไม่หาย) */
export const pointsSql = (who = '1') => `
  SELECT volunteer_id, SUM(p) AS merit FROM (
    SELECT volunteer_id, SUM(COALESCE(base_points, rs.merit_points) + COALESCE(bonus_points, 0)) AS p
      FROM daily_checkins JOIN route_stops rs ON rs.id = stop_id WHERE ${who} GROUP BY volunteer_id
    UNION ALL
    SELECT volunteer_id, SUM(m.merit_points) FROM mission_completions JOIN missions m ON m.id = mission_id WHERE ${who} GROUP BY volunteer_id
    UNION ALL
    SELECT volunteer_id, SUM(dm.merit_points) FROM daily_mission_completions JOIN daily_missions dm ON dm.id = daily_mission_id WHERE ${who} GROUP BY volunteer_id
    UNION ALL
    SELECT volunteer_id, SUM(points) FROM joy_reward_events WHERE ${who} GROUP BY volunteer_id
  ) GROUP BY volunteer_id`;

/** สรุปทั้งงานหลังวันสุดท้าย นับจากวันที่มีคนมาจริงเท่านั้น ไม่เทียบกับงานอื่น */
function eventSummary(byDay, { people, again }, departments) {
  const checkins = byDay.reduce((n, d) => n + d.checkins, 0);
  const most = Math.max(0, ...byDay.map((d) => d.checkins));
  return {
    people: num(people),
    again: num(again),
    checkins,
    missions: byDay.reduce((n, d) => n + d.missions, 0),
    days: byDay.length,
    perDay: byDay.length ? Math.round(checkins / byDay.length) : 0,
    fullest: most > 0 ? { days: byDay.filter((d) => d.checkins === most).map((d) => d.day), checkins: most } : null,
    departments,
  };
}

/** คนที่ต้องขอบคุณไม่เกินนี้ ส่งไปครบทุกคน */
const THANK_EVERYONE = 20;
const thai = new Intl.Collator('th', { numeric: true });
/** สลับลำดับแบบเดิมทุกครั้งที่ key เดิม หน้าจึงไม่กระพริบเมื่อโหลดใหม่ และไม่มีใครได้อยู่หน้าเสมอ */
function shuffled(list, key) {
  const order = (id) => {
    let h = 2166136261;
    for (const ch of `${key} ${id}`) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    return Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  };
  return list.map((r) => [order(r.id), r]).sort((a, b) => a[0] - b[0]).map(([, r]) => r);
}

/** รูปที่เก็บใน DB ยาวหลายแสนตัวอักษร ดึงแค่ความยาวกับท้ายมาทำลิงก์ (แบบเดียวกับ imageVersion ใน app.mjs) */
export const imageCols = (column, as) => `
  substr(${column}, 1, 11) = 'data:image/' AS ${as}_own, length(${column}) AS ${as}_len, substr(${column}, -10) AS ${as}_tail,
  CASE WHEN substr(${column}, 1, 11) = 'data:image/' THEN '' ELSE ${column} END AS ${as}_url`;
export const ownImage = (r, as, path) =>
  num(r[`${as}_own`]) ? `${path}?v=${num(r[`${as}_len`]).toString(36)}${String(r[`${as}_tail`]).replace(/[^A-Za-z0-9]/g, '')}` : r[`${as}_url`] || '';
const avatarOf = (r) => ownImage(r, 'pic', `/api/img/avatar/${encodeURIComponent(r.id)}`) || r.avatar_url || '';

const csvFile = (name, head, lines) =>
  new Response(`\uFEFF${[head, ...lines].map((cells) => cells.map(csvText).join(',')).join('\r\n')}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}.csv"`,
      'Cache-Control': 'no-store',
    },
  });

/** ประกาศที่ผู้เล่นเห็นตอนนี้: เรื่องสำคัญก่อน แล้วเรื่องล่าสุด */
export async function currentAnnouncement(db, nowIso) {
  const row = await db
    .prepare(
      `SELECT id, body, tone FROM announcements
       WHERE removed_at IS NULL AND starts_at <= ?1 AND ends_at > ?1
       ORDER BY tone = 'important' DESC, id DESC LIMIT 1`,
    )
    .bind(nowIso)
    .first();
  return row ? { id: num(row.id), text: row.body, tone: row.tone } : null;
}

/**
 * @param {import('hono').Hono} app
 * @param {{
 *   getDb: (c: any) => any,
 *   getTodayDate: () => string,
 *   now: () => Date,
 *   adminToken?: string,
 *   adminOpen?: boolean,
 *   dayLock: (c: any) => boolean,
 *   toAvatarUrl: (photoPath: string) => string,
 *   awardCheckins: (db: any, volunteerIds: string[], todayDate: string) => Promise<Map<string, { streakBonusPoints: number, referralBonusPoints: number }>>,
 *   streaksLostWithout: (db: any, volunteerId: string, stopId: number, todayDate: string) => Promise<{ days: number, points: number }[]>,
 *   checkinPhoto: (row: any, volunteerId: string) => string,
 *   imageAnswer: (c: any, dataUrl: string, cacheControl: string) => Response,
 *   sleep?: (ms: number) => Promise<void>,
 * }} deps
 */
export function registerAdminRoutes(app, deps) {
  const { getDb, getTodayDate, now, dayLock, toAvatarUrl, awardCheckins, streaksLostWithout, checkinPhoto, imageAnswer } = deps;
  const sleep = deps.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
  const fromEnv = (name) => (typeof process !== 'undefined' ? process.env?.[name] : undefined) || '';
  const masterTokenOf = (c) => String(deps.adminToken || c.env?.ADMIN_TOKEN || fromEnv('ADMIN_TOKEN')).trim();
  /** เปิดโดยไม่มีรหัสได้เฉพาะเครื่องนักพัฒนา (server/dev.mjs) บน Cloudflare ไม่มีทางเปิด */
  const openLocally = (c) => {
    if (deps.adminOpen !== undefined) return deps.adminOpen;
    // เซิร์ฟเวอร์เครื่องนักพัฒนาฟังทุกเครือข่าย เครื่องอื่นใน Wi-Fi เดียวกันต้องใส่รหัสเสมอ
    const from = c.env?.incoming?.socket?.remoteAddress ?? '127.0.0.1';
    return !c.env?.DB && /^(::1|(::ffff:)?127\.)/.test(from) && fromEnv('ADMIN_OPEN').toLowerCase() === 'on';
  };

  const fail = (c, status, error, extra = {}) => c.json({ error, ...extra }, status);
  const guard = (handler) => async (c) => {
    try {
      return await handler(c, getDb(c));
    } catch (err) {
      // เฉพาะชนิดของปัญหา ข้อความจากฐานข้อมูลอาจมีข้อมูลของคน
      console.error('admin:', c.req.method, c.req.routePath, err?.name ?? 'Error');
      return fail(c, 500, 'ระบบขัดข้องชั่วคราว ลองอีกครั้งนะ');
    }
  };
  async function readBody(c, limit = MAX_REQUEST) {
    const raw = await c.req.text();
    if (raw.length > limit) return null;
    try {
      const body = JSON.parse(raw);
      return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
    } catch {
      return null;
    }
  }
  const BAD = 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
  /** หน้าผู้จัดงานส่งมาเมื่อครั้งก่อนของคำสั่งเดียวกันไม่ได้คำตอบ จึงไม่รู้ว่าทำไปแล้วหรือยัง: ถ้าทำแล้วให้ตอบของเดิม ไม่ทำซ้ำ */
  const again = (c) => c.req.header('x-try-again') === '1';
  /** ของที่เพิ่งทำในครั้งก่อนที่ไม่ได้คำตอบ ไม่เก่ากว่านี้ */
  const JUST_NOW = "datetime('now', '-15 minutes')";
  const MAX_POINTS = 500;
  const BAD_POINTS = `ดวงบุญต้องเป็นจำนวนเต็ม 0 ถึง ${MAX_POINTS} ไม่เกินนี้เพื่อให้ทุกวันและทุกภารกิจยังมีความหมายใกล้เคียงกัน`;

  // === ด่านรหัส ===

  const audit = (c, action, target = '', actor = c.get('admin')) =>
    getDb(c)
      .prepare('INSERT INTO admin_audit (actor_name, actor_role, action, target) VALUES (?, ?, ?, ?)')
      .bind(actor.name, actor.role, action, String(target).slice(0, 200));
  async function logAdminAction(c, action, target = '') {
    if (c.get('admin')) await audit(c, action, target).run();
  }

  /** ที่อยู่ของผู้เรียก: Cloudflare เป็นคนใส่ cf-connecting-ip ให้เอง (IPv6 นับทั้งวง /64) */
  function addressKey(c) {
    const ip = c.req.header('cf-connecting-ip') || c.env?.incoming?.socket?.remoteAddress || 'local';
    return sha256Hex(`admin-login|${ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip}`);
  }

  /** จองรอบตรวจของที่อยู่ที่ใส่ผิดเกินกำหนด: ห่างกันอย่างน้อย 1 วินาที จองในคำสั่งเดียวจึงยิงพร้อมกันก็ไม่เร็วขึ้น null = คิวเต็ม */
  async function waitTurn(db, key) {
    const at = now().getTime();
    const row = await db
      .prepare('UPDATE admin_login_failures SET next_at = MAX(next_at, ?1) + ?2 WHERE address_hash = ?3 AND next_at <= ?1 + ?4 RETURNING next_at')
      .bind(at, LOGIN_GAP_MS, key, LOGIN_QUEUE_MS)
      .first();
    if (!row) return false;
    const wait = num(row.next_at) - LOGIN_GAP_MS - at;
    if (wait > 0) await sleep(wait);
    return true;
  }

  async function countFailure(c, db, key) {
    const at = now().getTime();
    const row = await db
      .prepare(
        `INSERT INTO admin_login_failures (address_hash, failures, window_start) VALUES (?1, 1, ?2)
         ON CONFLICT (address_hash) DO UPDATE SET
           failures = CASE WHEN window_start <= ?3 THEN 1 ELSE failures + 1 END,
           window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END
         RETURNING failures, window_start`,
      )
      .bind(key, at, at - LOGIN_WINDOW_MS)
      .first();
    // บันทึกเฉพาะครั้งแรก ๆ คนที่ไล่เดาทั้งวันจะได้ไม่ทำให้สมุดบันทึกเต็ม
    if (num(row.failures) <= LOGIN_TRIES) {
      await db.batch([
        db.prepare('DELETE FROM admin_login_failures WHERE window_start < ?').bind(at - 86_400_000),
        audit(c, 'login.failed', `เครือข่าย ${key.slice(0, 8)}`, { name: '(ไม่ทราบชื่อ)', role: 'none' }),
      ]);
      return { triesLeft: LOGIN_TRIES - num(row.failures) };
    }
    return { wait: Math.max(1, Math.ceil((num(row.window_start) + LOGIN_WINDOW_MS - at) / 1000)) };
  }

  /**
   * รหัสหลัก: รหัสยาวที่ถูกเข้าได้ทันทีเสมอ ไม่ว่าที่อยู่นั้นเคยใส่ผิดกี่ครั้ง (หน้างานใช้ Wi-Fi เดียวกัน)
   * รหัสสั้นต่อคิวเหมือนรหัสที่ผิด ถ้าให้แซงได้ การยิงเดาพร้อมกันหลายรหัสก็ไม่ถูกหน่วงเลย
   * เข้าได้แล้วไม่ล้างจำนวนครั้งที่คนอื่นใส่ผิด ไล่เดาจากที่อยู่เดียวได้ไม่เกินวันละราว 86,400 ครั้ง
   */
  async function checkMaster(c, db, hash, master) {
    const right = Boolean(master) && timingSafeEqualHex(hash, await sha256Hex(master));
    const owner = { actor: { id: null, name: 'เจ้าของงาน (รหัสหลัก)', role: 'owner' } };
    if (right && master.length >= LONG_MASTER) return owner;
    const key = await addressKey(c);
    const seen = await db.prepare('SELECT failures, window_start FROM admin_login_failures WHERE address_hash = ?').bind(key).first();
    const slow = seen && num(seen.failures) >= LOGIN_TRIES && num(seen.window_start) + LOGIN_WINDOW_MS > now().getTime();
    if (slow && !(await waitTurn(db, key))) return { busy: true, wait: LOGIN_QUEUE_MS / 1000 };
    return right ? owner : countFailure(c, db, key);
  }

  async function findActor(c, db) {
    // รับรหัสจาก header เท่านั้น รหัสใน URL จะไปค้างในประวัติและ log
    const supplied = (c.req.header('x-admin-token') || '').trim();
    const master = masterTokenOf(c);
    const hash = supplied ? await sha256Hex(supplied) : '';
    if (supplied) {
      const row = await db
        .prepare(
          `SELECT id, display_name, role, last_used_at IS NULL OR last_used_at < datetime('now', '-5 minutes') AS stale
           FROM admin_users WHERE token_hash = ? AND revoked_at IS NULL`,
        )
        // รหัสผู้ช่วยพิมพ์ตัวเล็กหรือไม่ใส่ขีดก็ได้ รหัสหลักต้องตรงทุกตัว
        .bind(await sha256Hex(helperCode(supplied) ?? supplied))
        .first();
      if (row) {
        if (num(row.stale)) await db.prepare("UPDATE admin_users SET last_used_at = datetime('now') WHERE id = ?").bind(row.id).run();
        return { actor: { id: num(row.id), name: row.display_name, role: row.role } };
      }
    }
    if (master || (await db.prepare('SELECT 1 AS yes FROM admin_users WHERE revoked_at IS NULL LIMIT 1').first())) {
      return supplied ? checkMaster(c, db, hash, master) : {};
    }
    return openLocally(c) ? { actor: { id: null, name: 'โหมดพัฒนา (ยังไม่ตั้งรหัส)', role: 'owner' } } : { setup: true };
  }

  app.use('/api/admin/*', async (c, next) => {
    let found;
    try {
      found = await findActor(c, getDb(c));
    } catch (err) {
      console.error('admin: gate', err?.name ?? 'Error');
      return fail(c, 500, 'ระบบขัดข้องชั่วคราว ลองอีกครั้งนะ');
    }
    if (found.wait) {
      c.header('Retry-After', String(found.wait));
      const text = found.busy
        ? 'มีคนลองรหัสจากเครือข่ายนี้พร้อมกันหลายครั้ง รอสักครู่แล้วลองใหม่'
        : `รหัสไม่ถูกต้อง ใส่ผิดหลายครั้งแล้ว อีก ${Math.ceil(found.wait / 60)} นาทีนี้จะตรวจช้าลง ถ้ามีรหัสที่ถูกใส่ได้เลย`;
      return fail(c, 429, text, { retryAfter: found.wait });
    }
    if (found.setup) {
      return fail(c, 403, 'หน้าผู้ดูแลยังปิดอยู่ ให้ผู้ดูแลเซิร์ฟเวอร์ตั้งรหัสหลัก ADMIN_TOKEN ก่อน แล้วใช้รหัสนั้นเข้าหน้านี้', { setup: true });
    }
    if (found.triesLeft !== undefined) return fail(c, 401, 'รหัสไม่ถูกต้อง ลองดูอีกครั้งนะ', { triesLeft: found.triesLeft });
    if (!found.actor) return fail(c, 401, 'ต้องใส่รหัสผู้จัดงานที่ถูกต้องก่อน');
    // ที่อยู่ที่ไม่มีอยู่จริงปล่อยผ่านไปได้คำตอบ 404 ท้าย app.mjs
    const known = matchedRoutes(c).some((r) => r.method !== 'ALL' && r.path.startsWith('/api/'));
    if (known && found.actor.role !== 'owner' && !STAFF_ALLOWED.some((rule) => rule.test(`${c.req.method} ${c.req.path}`))) {
      return fail(c, 403, 'รหัสนี้เป็นสิทธิ์ผู้ช่วยดูแล ทำรายการนี้ไม่ได้ ต้องใช้สิทธิ์เจ้าของงาน');
    }
    c.set('admin', found.actor);
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.get('/api/admin/me', (c) => {
    const actor = c.get('admin');
    return c.json({ name: actor.name, role: actor.role, isMaster: actor.id === null });
  });

  app.post(
    '/api/admin/logout-check',
    guard(async (c) => {
      await logAdminAction(c, 'logout');
      return c.json({ ok: true });
    }),
  );

  // === ผู้ดูแลรายคน ===

  app.get(
    '/api/admin/users',
    guard(async (c, db) => {
      const { results } = await db
        .prepare(
          `SELECT id, display_name, role, token_hint, created_by, created_at, last_used_at, revoked_at
           FROM admin_users ORDER BY revoked_at IS NOT NULL, created_at DESC, id DESC`,
        )
        .all();
      return c.json({
        users: results.map((r) => ({
          id: num(r.id),
          displayName: r.display_name,
          role: r.role,
          tokenHint: r.token_hint,
          createdBy: r.created_by,
          createdAt: iso(r.created_at),
          lastUsedAt: iso(r.last_used_at),
          revokedAt: iso(r.revoked_at),
        })),
      });
    }),
  );

  app.post(
    '/api/admin/users',
    guard(async (c, db) => {
      // ต้องตั้งรหัสหลักก่อน ไม่งั้นในโหมดเปิด ใครก็ตั้งตัวเองเป็นผู้ดูแลแล้วล็อกเจ้าของงานออกได้
      if (!masterTokenOf(c)) return fail(c, 409, 'ต้องตั้งรหัสหลัก ADMIN_TOKEN บนเซิร์ฟเวอร์ก่อน จึงจะเพิ่มผู้ดูแลรายคนได้');
      const body = await readBody(c);
      if (!body) return fail(c, 400, BAD);
      const displayName = oneLine(body.displayName).slice(0, 80);
      const role = body.role === 'owner' ? 'owner' : 'staff';
      if (!displayName) return fail(c, 400, 'กรุณาระบุชื่อผู้ดูแล');
      const token = makeAdminToken();
      const tokenHint = token.slice(-4);
      // ครั้งก่อนอาจสร้างไปแล้วแต่รหัสหายกลางทาง ไม่มีใครเคยเห็นรหัสนั้น จึงออกรหัสใหม่ให้คนเดิม ไม่เพิ่มอีกคน
      const unseen =
        again(c) &&
        (await db
          .prepare(`SELECT id FROM admin_users WHERE display_name = ? AND role = ? AND created_by = ? AND last_used_at IS NULL AND revoked_at IS NULL AND created_at > ${JUST_NOW} ORDER BY id DESC LIMIT 1`)
          .bind(displayName, role, c.get('admin').name)
          .first());
      if (unseen) {
        await db.prepare('UPDATE admin_users SET token_hash = ?, token_hint = ? WHERE id = ?').bind(await sha256Hex(token), tokenHint, unseen.id).run();
        return c.json({ user: { id: num(unseen.id), displayName, role, tokenHint }, token }, 201);
      }
      const [saved] = await db.batch([
        db
          .prepare('INSERT INTO admin_users (display_name, role, token_hash, token_hint, created_by) VALUES (?, ?, ?, ?, ?)')
          .bind(displayName, role, await sha256Hex(token), tokenHint, c.get('admin').name),
        audit(c, 'admin_user.create', `${displayName} (${role})`),
      ]);
      // รหัสจริงส่งกลับครั้งเดียวตรงนี้ ฐานข้อมูลเก็บแค่ hash
      return c.json({ user: { id: num(saved.meta.last_row_id), displayName, role, tokenHint }, token }, 201);
    }),
  );

  app.delete(
    '/api/admin/users/:id',
    guard(async (c, db) => {
      const id = posInt(c.req.param('id'));
      if (!id) return fail(c, 400, 'รหัสผู้ดูแลไม่ถูกต้อง');
      if (c.get('admin').id === id) return fail(c, 400, 'ถอนสิทธิ์ตัวเองไม่ได้ ให้เจ้าของงานคนอื่นเป็นผู้ถอน');
      const existing = await db.prepare('SELECT display_name, revoked_at FROM admin_users WHERE id = ?').bind(id).first();
      if (!existing) return fail(c, 404, 'ไม่พบผู้ดูแลที่ต้องการถอนสิทธิ์');
      if (!existing.revoked_at) {
        await db.batch([
          db.prepare("UPDATE admin_users SET revoked_at = datetime('now') WHERE id = ?").bind(id),
          audit(c, 'admin_user.revoke', existing.display_name),
        ]);
      }
      return c.json({ ok: true });
    }),
  );

  const toAudit = (r) => ({
    id: num(r.id),
    actorName: r.actor_name,
    actorRole: r.actor_role,
    action: r.action,
    target: r.target,
    createdAt: iso(r.created_at),
  });

  /** หน้าที่ขอเกินจำนวนจริงได้หน้าสุดท้าย */
  function paging(c, total, size, asked = c.req.query('page')) {
    const pages = Math.max(1, Math.ceil(total / size));
    const page = Math.min(posInt(asked) ?? 1, pages);
    return { total, page, pages, offset: (page - 1) * size };
  }

  app.get(
    '/api/admin/audit',
    guard(async (c, db) => {
      const where = [];
      const args = [];
      for (const [key, column] of [['actor', 'actor_name'], ['action', 'action']]) {
        const value = c.req.query(key);
        if (!value) continue;
        where.push(`${column} = ?`);
        args.push(value);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const [count, actors, actions] = await db.batch([
        db.prepare(`SELECT COUNT(*) AS n FROM admin_audit ${whereSql}`).bind(...args),
        db.prepare('SELECT DISTINCT actor_name AS value FROM admin_audit ORDER BY 1'),
        db.prepare('SELECT DISTINCT action AS value FROM admin_audit ORDER BY 1'),
      ]);
      const { total, page, pages, offset } = paging(c, num(rows(count)[0].n), PAGE);
      const { results } = await db
        .prepare(`SELECT id, actor_name, actor_role, action, target, created_at FROM admin_audit ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
        .bind(...args, PAGE, offset)
        .all();
      return c.json({
        total,
        page,
        pages,
        entries: results.map(toAudit),
        actors: rows(actors).map((r) => r.value),
        actions: rows(actions).map((r) => r.value),
      });
    }),
  );

  // === วันและรหัส ===

  const loadStops = async (db) => rows(await db.prepare('SELECT * FROM route_stops ORDER BY day_number').all());
  const loadStop = (db, id) => (id ? db.prepare('SELECT * FROM route_stops WHERE id = ?').bind(id).first() : null);

  /** วันนี้ของงาน: ก่อนเริ่ม = วันแรก หลังจบ = วันสุดท้าย */
  function todayStop(stops, today) {
    const exact = stops.find((s) => s.unlock_date === today);
    const passed = stops.filter((s) => s.unlock_date && s.unlock_date <= today);
    return { stop: exact ?? passed.at(-1) ?? stops[0] ?? null, exact: Boolean(exact) };
  }
  const isNear = (stop, today) => stop.unlock_date === today || stop.unlock_date === addDays(today, 1);

  // === สองคนแก้เรื่องเดียวกัน ===

  /** ครั้งที่แก้ล่าสุดของวัน (stop) หรือภารกิจ (daily, track) ที่ยังไม่เคยแก้ = 0 */
  const VERSIONS_SQL = 'SELECT kind, item_id, MAX(version) AS version FROM item_edits GROUP BY kind, item_id';
  const versionsOf = (list, kind) => {
    const map = new Map(list.filter((r) => r.kind === kind).map((r) => [num(r.item_id), num(r.version)]));
    return (id) => map.get(num(id)) ?? 0;
  };

  /**
   * แถวปัจจุบันกับประวัติการแก้ อ่านในธุรกรรมเดียวกัน
   * clash(ช่องที่กำลังจะเปลี่ยน) = คำตอบ 409 ถ้ามีคนแก้ช่องเดียวกันหลังจากที่ผู้ส่งเปิดหน้านี้ (body.version)
   */
  async function openEdit(c, db, body, kind, table, id) {
    if (body.version !== undefined && !(Number.isInteger(body.version) && body.version >= 0)) return { bad: true };
    const [found, edits] = await db.batch([
      db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id ?? 0),
      db.prepare('SELECT version, fields, actor_name, created_at FROM item_edits WHERE kind = ? AND item_id = ? ORDER BY version DESC').bind(kind, id ?? 0),
    ]);
    const history = rows(edits).map((r) => ({ ...r, version: num(r.version), fields: JSON.parse(r.fields) }));
    const version = history[0]?.version ?? 0;
    return {
      row: rows(found)[0] ?? null,
      version,
      clash(mine) {
        if (body.version === undefined) return null;
        const conflicts = mine.flatMap(({ field, label, value }) => {
          const theirs = history.find((e) => e.version > body.version && e.fields.includes(field));
          return theirs ? [{ field, label, value, by: theirs.actor_name, at: iso(theirs.created_at) }] : [];
        });
        if (conflicts.length === 0) return null;
        const who = [...new Set(conflicts.map((x) => x.by))].join(', ');
        return fail(c, 409, `${who} เพิ่งแก้${conflicts.map((x) => x.label).join(', ')}ไปก่อน ดูของล่าสุดแล้วเลือกว่าจะใช้แบบไหน`, { version, conflicts });
      },
      /** สองคนบันทึกพร้อมกันได้เลขเดียวกันไม่ได้ (PRIMARY KEY) คนหลังจึงต้องอ่านใหม่ */
      log: (mine) =>
        db
          .prepare('INSERT INTO item_edits (kind, item_id, version, fields, actor_name) VALUES (?, ?, ?, ?, ?)')
          .bind(kind, id, version + 1, JSON.stringify(mine.map((m) => m.field)), c.get('admin').name),
    };
  }

  /** ทำซ้ำเมื่อมีคนบันทึกแทรกพอดี (attempt คืน null) */
  async function untilSaved(c, attempt) {
    for (let i = 0; i < 4; i += 1) {
      const answer = await attempt();
      if (answer) return answer;
    }
    return fail(c, 409, 'มีหลายคนกำลังแก้พร้อมกัน ลองบันทึกอีกครั้งนะ');
  }

  const toStop = (s, checkins, version) => ({
    id: num(s.id),
    version,
    day: num(s.day_number),
    title: s.title,
    landmark: s.landmark_name,
    description: s.description,
    unlockDate: s.unlock_date || '',
    meritPoints: num(s.merit_points),
    storyTitle: s.story_title,
    storySubtitle: s.story_subtitle,
    storyBody: s.story_body,
    checkins,
    hasCode: Boolean(s.daily_code),
    guessable: stopGuessable(s),
  });

  app.get(
    '/api/admin/stops',
    guard(async (c, db) => {
      const [stops, counts, edits] = await db.batch([
        db.prepare('SELECT * FROM route_stops ORDER BY day_number'),
        db.prepare(countBy('daily_checkins', 'stop_id')),
        db.prepare(VERSIONS_SQL),
      ]);
      const versionOf = versionsOf(rows(edits), 'stop');
      const byStop = new Map(rows(counts).map((r) => [num(r.id), num(r.n)]));
      const list = rows(stops).map(async (s) => ({ ...toStop(s, byStop.get(num(s.id)) ?? 0, versionOf(s.id)), ...(c.get('admin').role === 'owner' && { codeTag: await codeTag(s) }) }));
      return c.json({ stops: await Promise.all(list) });
    }),
  );

  /** ป้ายของรหัสที่ใช้อยู่ ไม่ใช่ตัวรหัส ส่งกลับมาตอนเปลี่ยน เพื่อรู้ว่ายังเป็นรหัสที่ผู้ส่งเห็นอยู่ */
  const codeTag = async (stop) => (await sha256Hex(`${stop.id} ${stop.qr_code_token}`)).slice(0, 16);

  app.get(
    '/api/admin/stops/:id/code',
    guard(async (c, db) => {
      const stop = await loadStop(db, posInt(c.req.param('id')));
      if (!stop) return fail(c, 404, 'ไม่พบวันนี้ในกำหนดการ');
      if (c.get('admin').role !== 'owner' && !isNear(stop, getTodayDate())) {
        return fail(c, 403, 'ผู้ช่วยดูแลเปิดรหัสได้เฉพาะของวันนี้และพรุ่งนี้');
      }
      await logAdminAction(c, 'stop.code_view', `วันที่ ${num(stop.day_number)}`);
      return c.json({ dailyCode: stop.daily_code, qrToken: stop.qr_code_token });
    }),
  );

  app.patch(
    '/api/admin/stops/:id',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (!body) return fail(c, 400, BAD);
      return untilSaved(c, () => editStop(c, db, body));
    }),
  );

  async function editStop(c, db, body) {
    const edit = await openEdit(c, db, body, 'stop', 'route_stops', posInt(c.req.param('id')));
    const stop = edit.row;
    if (edit.bad) return fail(c, 400, BAD);
    if (!stop) return fail(c, 404, 'ไม่พบวันนี้ในกำหนดการ');
    const sets = [];
    const args = [];
    const changed = [];
    const mine = [];
    for (const [key, column, label, max] of [
      ['title', 'title', 'ชื่องาน', 120],
      ['landmark', 'landmark_name', 'สถานที่', 160],
      ['description', 'description', 'รายละเอียด', 1000],
    ]) {
      if (body[key] === undefined) continue;
      const text = oneLine(body[key]);
      if (!text || text.length > max) return fail(c, 400, `${label}ต้องไม่ว่าง และไม่เกิน ${max} ตัวอักษร`);
      if (text === stop[column]) continue;
      mine.push({ field: key, label, value: stop[column] });
      sets.push(`${column} = ?`);
      args.push(text);
      changed.push(label);
    }
    if (body.unlockDate !== undefined && body.unlockDate !== stop.unlock_date) {
      if (!isDate(body.unlockDate)) return fail(c, 400, 'วันที่ไม่ถูกต้อง');
      const taken = await db.prepare('SELECT day_number FROM route_stops WHERE unlock_date = ? AND id <> ?').bind(body.unlockDate, stop.id).first();
      if (taken) return fail(c, 409, `วันที่นี้เป็นของวันที่ ${num(taken.day_number)} อยู่แล้ว`);
      mine.push({ field: 'unlockDate', label: 'วันที่', value: stop.unlock_date || '' });
      sets.push('unlock_date = ?');
      args.push(body.unlockDate);
      changed.push(`วันที่ ${stop.unlock_date || '-'} → ${body.unlockDate}`);
    }
    // เรื่องราวว่างได้: ผู้เล่นเห็นชื่อ สถานที่ และรายละเอียดของวันแทน
    for (const [key, column, label, max, tidy] of [
      ['storyTitle', 'story_title', 'หัวเรื่องราว', 120, oneLine],
      ['storySubtitle', 'story_subtitle', 'หัวรองของเรื่องราว', 160, oneLine],
      ['storyBody', 'story_body', 'เนื้อเรื่อง', 2000, manyLines],
    ]) {
      if (body[key] === undefined) continue;
      if (typeof body[key] !== 'string') return fail(c, 400, BAD);
      const text = tidy(body[key]);
      if (text.length > max) return fail(c, 400, `${label}ต้องไม่เกิน ${max.toLocaleString('en-US')} ตัวอักษร`);
      if (text === stop[column]) continue;
      mine.push({ field: key, label, value: stop[column] });
      sets.push(`${column} = ?`);
      args.push(text);
      changed.push(label);
    }
    const before = num(stop.merit_points);
    const freeze = [];
    if (body.meritPoints !== undefined && body.meritPoints !== before) {
      if (!Number.isInteger(body.meritPoints) || body.meritPoints < 0 || body.meritPoints > MAX_POINTS) return fail(c, 400, BAD_POINTS);
      mine.push({ field: 'meritPoints', label: 'ดวงบุญ', value: before });
      // คนที่เช็กอินไปแล้วเก็บแต้มเดิมไว้กับแถวของตัวเอง แต้มใหม่มีผลกับเช็กอินต่อจากนี้
      freeze.push(
        db
          .prepare('UPDATE daily_checkins SET base_points = (SELECT merit_points FROM route_stops WHERE id = ?1) WHERE stop_id = ?1 AND base_points IS NULL')
          .bind(stop.id),
      );
      sets.push('merit_points = ?');
      args.push(body.meritPoints);
      changed.push(`ดวงบุญ ${before} → ${body.meritPoints}`);
    }
    const clash = edit.clash(mine);
    if (clash) return clash;
    if (sets.length > 0) {
      const saved = await batchUnlessTaken(db, [
        edit.log(mine),
        ...freeze,
        db.prepare(`UPDATE route_stops SET ${sets.join(', ')} WHERE id = ?`).bind(...args, stop.id),
        audit(c, 'stop.edit', `วันที่ ${num(stop.day_number)}: ${changed.join(', ')}`),
      ]);
      if (!saved) return null;
    }
    const count = await db.prepare(`SELECT COUNT(*) AS n FROM daily_checkins WHERE stop_id = ? AND ${COUNTED}`).bind(stop.id).first();
    return c.json({ stop: toStop(await loadStop(db, stop.id), num(count.n), edit.version + (sets.length > 0 ? 1 : 0)) });
  }

  /** สุ่มแบบเดียวกับ db/migration-random-checkin-codes.sql */
  app.post(
    '/api/admin/stops/:id/regenerate-code',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (body?.confirm !== true) return fail(c, 400, 'ต้องยืนยันก่อน เพราะป้ายที่พิมพ์ไว้แล้วจะใช้ไม่ได้');
      const stop = await loadStop(db, posInt(c.req.param('id')));
      if (!stop) return fail(c, 404, 'ไม่พบวันนี้ในกำหนดการ');
      const actor = c.get('admin');
      // รหัสเปลี่ยนไปแล้วจากที่ผู้ส่งเห็น (ครั้งก่อนที่ไม่ได้คำตอบ หรืออีกคน): ตอบรหัสล่าสุด ไม่เปลี่ยนซ้ำจนแผ่นที่เพิ่งพิมพ์ใช้ไม่ได้
      let changed = body.tag === undefined || body.tag === (await codeTag(stop));
      if (changed) {
        const same = 'id = ? AND qr_code_token = ?';
        const [, saved] = await db.batch([
          db
            .prepare(`INSERT INTO admin_audit (actor_name, actor_role, action, target) SELECT ?, ?, 'stop.new_code', ? FROM route_stops WHERE ${same}`)
            .bind(actor.name, actor.role, `วันที่ ${num(stop.day_number)}`, stop.id, stop.qr_code_token),
          db
            .prepare(`UPDATE route_stops SET daily_code = upper(hex(randomblob(3))), qr_code_token = 'DY-' || upper(hex(randomblob(6))) WHERE ${same} RETURNING id`)
            .bind(stop.id, stop.qr_code_token),
        ]);
        changed = rows(saved).length > 0;
      }
      const fresh = await loadStop(db, stop.id);
      return c.json({ dailyCode: fresh.daily_code, qrToken: fresh.qr_code_token, codeTag: await codeTag(fresh), already: !changed });
    }),
  );

  // === วันนี้ ===

  /** ทุกการบันทึกที่ลงวันเวลา ยกเว้นโบนัสชวนเพื่อน (ref_out) ที่เกิดจากการกระทำของคนอื่น */
  const ACTIVE_SQL = `
    SELECT COUNT(DISTINCT volunteer_id) AS n FROM (
      SELECT * FROM (
        SELECT volunteer_id FROM daily_checkins WHERE ${onDate('checked_in_at')}
        UNION ALL SELECT volunteer_id FROM daily_mission_completions WHERE ${onDate('completed_at')}
        UNION ALL SELECT volunteer_id FROM mission_completions WHERE ${onDate('completed_at')}
        UNION ALL SELECT volunteer_id FROM joy_reward_events WHERE reward_date = ?3 AND event_key NOT LIKE 'ref_out:%'
        UNION ALL SELECT id FROM volunteers INDEXED BY idx_volunteers_created WHERE ${onDate('created_at')})
      UNION ALL SELECT * FROM (
        SELECT volunteer_id FROM joy_posts WHERE ${onDate('created_at')}
        UNION ALL SELECT volunteer_id FROM joy_replies WHERE ${onDate('created_at')}
        UNION ALL SELECT volunteer_id FROM joy_reactions WHERE ${onDate('created_at')}
        UNION ALL SELECT volunteer_id FROM minigame_scores WHERE play_date = ?3)
      UNION ALL SELECT * FROM (
        SELECT volunteer_id FROM court_progress WHERE ${onDate('updated_at')}
        UNION ALL SELECT author_id FROM court_shares WHERE given_on = ?3
        UNION ALL SELECT volunteer_id FROM court_share_walks WHERE drawn_on = ?3)
    ) WHERE ${COUNTED}`;

  /** คนที่ทำภารกิจของจุดนั้นครบทุกข้อ (?1 = จุด) ข้อที่ซ่อนไม่นับ */
  const COMPLETE_SQL = `
    SELECT v.id, v.display_name, v.team_name
    FROM (SELECT volunteer_id FROM daily_mission_completions
          WHERE daily_mission_id IN (SELECT id FROM daily_missions WHERE stop_id = ?1 AND hidden = 0)
          GROUP BY volunteer_id
          HAVING COUNT(DISTINCT daily_mission_id) = (SELECT COUNT(*) FROM daily_missions WHERE stop_id = ?1 AND hidden = 0)) c
    CROSS JOIN volunteers v INDEXED BY idx_volunteers_people ON v.id = c.volunteer_id
    WHERE ${NORMAL}`;

  /** แผนกของสมาชิกที่ยืนยันแล้ว: คน เช็กอินที่จุดนั้น และดวงบุญรวม */
  const DEPARTMENTS_SQL = `
    SELECT v.team_name AS name, COUNT(*) AS members, SUM(v.id IN (SELECT volunteer_id FROM daily_checkins WHERE stop_id = ?)) AS checked_in,
           COALESCE(SUM(p.merit), 0) AS merit
    FROM ${PEOPLE} LEFT JOIN (${pointsSql()}) p ON p.volunteer_id = v.id
    WHERE ${NORMAL} AND v.registration_source = 'vpeace_verified'
    GROUP BY v.team_name ORDER BY checked_in DESC, members DESC, name`;
  const toDepartment = (r) => ({ name: r.name || DEFAULT_TEAM, members: num(r.members), checkedIn: num(r.checked_in), merit: num(r.merit) });

  /** เช็กอินของแผนกแต่ละวัน (เฉพาะสมาชิกที่ยืนยันแล้ว) */
  const DEPARTMENT_DAYS_SQL = `
    SELECT v.team_name AS name, dc.stop_id, COUNT(*) AS n
    FROM daily_checkins dc CROSS JOIN volunteers v INDEXED BY idx_volunteers_people ON v.id = dc.volunteer_id
    WHERE dc.stop_id IN (SELECT value FROM json_each(?)) AND ${NORMAL} AND v.registration_source = 'vpeace_verified'
    GROUP BY v.team_name, dc.stop_id`;

  /** เช็กอินของแผนกในวันก่อน ๆ เฉพาะที่เข้ามาไม่เกินเวลานี้ของวันนั้น (?1 จุด, ?2 ย้อนถึงวัน, ?3 เวลาไทยตอนนี้) */
  const DEPARTMENT_EARLY_SQL = `
    SELECT v.team_name AS name, dc.stop_id, COUNT(*) AS n
    FROM daily_checkins dc INDEXED BY idx_checkins_by_time
      CROSS JOIN route_stops rs ON rs.id = dc.stop_id
      CROSS JOIN volunteers v INDEXED BY idx_volunteers_people ON v.id = dc.volunteer_id
    WHERE dc.checked_in_at >= ?2 AND dc.stop_id IN (SELECT value FROM json_each(?1))
      AND datetime(dc.checked_in_at) <= datetime(rs.unlock_date || ' ' || ?3, '-7 hours')
      AND ${NORMAL} AND v.registration_source = 'vpeace_verified'
    GROUP BY v.team_name, dc.stop_id`;

  /** ช่วงเวลาที่คนมาเช็กอินเองในวันนั้น (?4 = จุด) ที่กดย้อนหลังหรือผู้จัดงานกดให้ไม่ใช่เวลาที่มาถึง จึงไม่อยู่ในนี้ */
  const HOURS_SQL = `
    SELECT CAST(strftime('%H', checked_in_at, '+7 hours') AS INTEGER) AS hour, COUNT(*) AS n
    FROM daily_checkins INDEXED BY idx_checkins_by_time
    WHERE ${onDate('checked_in_at')} AND stop_id = ?4 AND COALESCE(method, '') <> 'organizer' AND ${COUNTED}
    GROUP BY hour ORDER BY hour`;
  /** คนของจุดนี้ (?1) ที่เคยใช้แอปเช็กอินมาก่อนเที่ยงคืนของวันนั้น (?2 เวลา UTC) */
  const RETURNING_SQL = `
    SELECT COUNT(*) AS n FROM daily_checkins INDEXED BY idx_checkins_by_stop
    WHERE stop_id = ?1 AND ${COUNTED}
      AND volunteer_id IN (SELECT volunteer_id FROM daily_checkins INDEXED BY idx_checkins_by_time WHERE checked_in_at < ?2)`;
  /** ทั้งงาน: กี่คนที่มาอย่างน้อยหนึ่งวัน และกี่คนมามากกว่าหนึ่งวัน */
  const EVENT_PEOPLE_SQL = `
    SELECT COUNT(*) AS people, COALESCE(SUM(n > 1), 0) AS again FROM (
      SELECT volunteer_id, COUNT(*) AS n FROM daily_checkins INDEXED BY idx_checkins_by_person WHERE ${COUNTED} GROUP BY volunteer_id)`;
  const EVENT_DEPARTMENTS_SQL = `
    SELECT v.team_name AS name, COUNT(*) AS members, SUM(v.id IN (SELECT volunteer_id FROM daily_checkins)) AS came
    FROM ${PEOPLE} WHERE ${NORMAL} AND v.registration_source = 'vpeace_verified'
    GROUP BY v.team_name ORDER BY came DESC, members DESC, name`;

  /** ตัวเลขของเมื่อวาน ณ เวลาเดียวกันนี้: ยอดรวมของจุดนั้นหักส่วนที่เข้ามาหลังจากเวลานั้น */
  const compareQueries = (db, stop, date, at) => [
    db.prepare(`SELECT COUNT(*) AS n FROM daily_checkins INDEXED BY idx_checkins_by_time WHERE checked_in_at > ? AND stop_id = ? AND ${COUNTED}`).bind(at, stop.id),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM daily_mission_completions INDEXED BY idx_daily_done_time
         WHERE completed_at > ? AND daily_mission_id IN (SELECT id FROM daily_missions WHERE stop_id = ? AND hidden = 0) AND ${COUNTED}`,
      )
      .bind(at, stop.id),
    db.prepare(`SELECT COUNT(*) AS n FROM daily_checkins WHERE ${onDate('checked_in_at')} AND checked_in_at <= ?4 AND ${COUNTED}`).bind(...dateArgs(date), at),
    db
      .prepare(`SELECT COUNT(*) AS n FROM volunteers INDEXED BY idx_volunteers_created WHERE ${onDate('created_at')} AND created_at <= ?4 AND id NOT IN ${LEFT_OUT}`)
      .bind(...dateArgs(date), at),
  ];

  app.get(
    '/api/admin/dashboard',
    guard(async (c, db) => {
      const today = getTodayDate();
      const owner = c.get('admin').role === 'owner';
      const asked = c.req.query('day');
      const stops = await loadStops(db);
      const current = todayStop(stops, today);
      const stop = asked ? stops.find((s) => num(s.day_number) === posInt(asked)) : current.stop;
      if (!stop) return asked ? fail(c, 400, `เลือกวันที่ 1 ถึง ${LAST_DAY}`) : fail(c, 404, 'ยังไม่มีกำหนดการ');
      const date = asked && isDate(stop.unlock_date) ? stop.unlock_date : today;
      const span = dateArgs(date);
      const previous = current.exact && stop === current.stop ? stops.find((s) => s.unlock_date === addDays(today, -1)) : null;
      const at = new Date(now().getTime() - 86_400_000).toISOString().slice(0, 19);
      const week = stops.filter((s) => num(s.day_number) <= num(stop.day_number)).slice(-7);
      // วันนี้ยังไม่จบ จึงเทียบแผนกกับวันก่อน ๆ ที่เวลาเดียวกัน
      const before = current.exact && stop === current.stop ? stops.filter((s) => s.unlock_date && s.unlock_date < today).slice(-LOW_DAYS) : [];
      const clock = new Date(now().getTime() + 7 * 3_600_000).toISOString().slice(11, 19);

      const dated = stops.map((s) => s.unlock_date).filter(Boolean);
      const phase = dated.every((d) => d > today) ? 'before' : dated.every((d) => d < today) ? 'after' : 'during';
      const wholeEvent = phase === 'after' && !asked;
      const stopDate = isDate(stop.unlock_date) ? stop.unlock_date : date;

      const [people, directory, checkins, done, missions, tapped, active, departments, complete, played, lights, shared, walked, unread, images, doubles, failed, teamDays, teamEarly, hours, returning, ...extra] = (
        await db.batch([
          db
            .prepare(
              `SELECT COUNT(*) AS members, COALESCE(SUM(v.registration_source = 'vpeace_verified'), 0) AS verified,
                      COALESCE(SUM(${onDate('v.created_at')}), 0) AS fresh
               FROM ${PEOPLE} WHERE ${NORMAL}`,
            )
            .bind(...span),
          db.prepare('SELECT COUNT(*) AS n FROM member_directory'),
          db.prepare(countBy('daily_checkins', 'stop_id')),
          db.prepare(countBy('daily_mission_completions', 'daily_mission_id')),
          db.prepare('SELECT id, stop_id FROM daily_missions WHERE hidden = 0'),
          db.prepare(`SELECT COUNT(*) AS n FROM daily_checkins WHERE ${onDate('checked_in_at')} AND ${COUNTED}`).bind(...span),
          db.prepare(ACTIVE_SQL).bind(...span),
          db.prepare(DEPARTMENTS_SQL).bind(stop.id),
          db.prepare(COMPLETE_SQL).bind(stop.id),
          db
            .prepare(`SELECT COUNT(DISTINCT volunteer_id) AS players, COUNT(*) AS levels FROM court_progress WHERE ${onDate('updated_at')} AND ${COUNTED}`)
            .bind(...span),
          db.prepare(`SELECT (SELECT COALESCE(SUM(light), 0) FROM court_progress) - (SELECT COALESCE(SUM(light), 0) FROM court_progress WHERE volunteer_id IN ${LEFT_OUT}) AS n`),
          db.prepare(`SELECT COUNT(*) AS n FROM court_shares WHERE given_on = ? AND author_id NOT IN ${LEFT_OUT}`).bind(date),
          db.prepare(`SELECT COUNT(*) AS n FROM court_share_walks WHERE drawn_on = ? AND status = 'walked' AND ${COUNTED}`).bind(date),
          db.prepare('SELECT COUNT(*) AS n FROM feedback_reports WHERE read_at IS NULL'),
          db.prepare(`SELECT COUNT(*) AS n FROM joy_posts WHERE ${onDate('created_at')} AND image_url <> '' AND hidden_at IS NULL`).bind(...span),
          db.prepare(
            `SELECT COUNT(*) AS n FROM (SELECT v.member_code FROM ${PEOPLE}
             WHERE v.member_code <> '' AND v.disabled_at IS NULL GROUP BY v.member_code HAVING COUNT(*) > 1)`,
          ),
          db.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE created_at >= datetime('now', '-1 day') AND action = 'login.failed'"),
          db.prepare(DEPARTMENT_DAYS_SQL).bind(JSON.stringify(week.map((s) => num(s.id)))),
          db.prepare(DEPARTMENT_EARLY_SQL).bind(JSON.stringify(before.map((s) => num(s.id))), addDays(today, -8), clock),
          db.prepare(HOURS_SQL).bind(...dateArgs(stopDate), stop.id),
          db.prepare(RETURNING_SQL).bind(stop.id, `${addDays(stopDate, -1)} 17:00:00`),
          ...(wholeEvent ? [db.prepare(EVENT_PEOPLE_SQL), db.prepare(EVENT_DEPARTMENTS_SQL)] : []),
          ...(previous ? compareQueries(db, previous, addDays(today, -1), at.replace('T', ' ')) : []),
        ])
      ).map(rows);

      const earlier = previous ? extra : [];
      const stopOf = new Map(missions.map((m) => [num(m.id), num(m.stop_id)]));
      const checkinsAt = new Map(checkins.map((r) => [num(r.id), num(r.n)]));
      const doneAt = new Map();
      for (const r of done) {
        const at = stopOf.get(num(r.id));
        if (at !== undefined) doneAt.set(at, (doneAt.get(at) ?? 0) + num(r.n));
      }
      const stopId = num(stop.id);
      const checkedIn = checkinsAt.get(stopId) ?? 0;
      const stopMissions = missions.filter((m) => num(m.stop_id) === stopId).length;
      const thanked = stopMissions > 0 ? complete : [];
      // คนน้อยแสดงครบทุกคน คนมากสุ่มมาให้เห็นบางส่วน ไม่ตัดตามลำดับ
      const shown = thanked.length <= THANK_EVERYONE ? thanked.sort((a, b) => thai.compare(a.display_name, b.display_name)) : shuffled(thanked, `${date} ${stopId}`).slice(0, 5);
      const faces = await loadPeople(db, shown.map((r) => r.id));

      const teamDay = new Map(teamDays.map((r) => [`${num(r.stop_id)} ${r.name}`, num(r.n)]));
      const early = new Map(teamEarly.map((r) => [`${num(r.stop_id)} ${r.name}`, num(r.n)]));
      const earlyDays = (names) => before.map((s) => names.reduce((n, name) => n + (early.get(`${num(s.id)} ${name}`) ?? 0), 0));
      const names = departments.map((r) => r.name);
      const inRow = before.every((s, i) => s.unlock_date === addDays(today, i - before.length));
      const everyone = { now: departments.reduce((n, r) => n + num(r.checked_in), 0), days: earlyDays(names) };
      const { court: courtSwitch, courtShare: shareSwitch } = await loadFeatures(db);
      const share = (part, whole) => (whole > 0 ? Math.round((part / whole) * 10_000) / 10_000 : 0);
      const byDay = stops.map((s) => ({ day: num(s.day_number), checkins: checkinsAt.get(num(s.id)) ?? 0, missions: doneAt.get(num(s.id)) ?? 0 }));
      const arrived = hours.map((r) => ({ hour: num(r.hour), n: num(r.n) }));

      const upcoming = stops.filter((s) => !s.unlock_date || s.unlock_date >= today);
      const attention = [
        ['courtOff', courtSwitch.on ? 0 : 1, 'ลานแสงปิดอยู่ ผู้เล่นเริ่มลานใหม่ไม่ได้', 'board', true],
        ['shareOff', courtSwitch.on && !shareSwitch.on ? 1 : 0, 'การให้ลานกับเพื่อนปิดอยู่', 'board', true],
        ['feedback', num(unread[0].n), 'เรื่องแจ้งที่ยังไม่ได้อ่าน', 'feedback'],
        ['noCode', upcoming.filter((s) => !s.daily_code).length, 'วันที่ยังไม่มีรหัสเช็กอิน', 'stops', true],
        ['guessable', upcoming.filter(stopGuessable).length, 'วันที่รหัสเช็กอินเดาง่าย', 'stops', true],
        ['newImages', num(images[0].n), 'โพสต์ใหม่ที่มีรูป', 'board'],
        ['duplicateLink', num(doubles[0].n), 'รหัส V-PEACE ที่ผูกไว้มากกว่าหนึ่งบัญชี', 'members', true],
        ['shortMaster', masterTokenOf(c) && masterTokenOf(c).length < LONG_MASTER ? 1 : 0, `รหัสหลักสั้นกว่า ${LONG_MASTER} ตัว ตั้งให้ยาวขึ้นจะปลอดภัยกว่า และเข้าได้ทันทีเสมอ`, 'admins', true],
        ['loginFailed', num(failed[0].n), 'ครั้งที่ใส่รหัสผู้ดูแลผิด (24 ชม.)', 'admins', true],
      ]
        // ช่องสุดท้าย: เจ้าของงานเท่านั้นที่ทำได้ ผู้ช่วยจึงไม่เห็น
        .filter(([, count, , , ownerOnly]) => count > 0 && (owner || !ownerOnly))
        .map(([kind, count, text, section]) => ({ kind, count, text, section }));

      return c.json({
        date,
        phase,
        day: num(stop.day_number),
        today: current.exact ? num(current.stop.day_number) : null,
        stop: { id: stopId, title: stop.title, landmark: stop.landmark_name, unlockDate: stop.unlock_date || '' },
        // รหัสของวันอื่นต้องเปิดผ่าน /stops/:id/code ซึ่งบันทึกว่าใครเปิดดู
        code: stop.daily_code && isNear(stop, today) ? { value: stop.daily_code, qrToken: stop.qr_code_token, guessable: stopGuessable(stop) } : null,
        hasCode: Boolean(stop.daily_code),
        dayLock: dayLock(c),
        figures: {
          members: num(people[0].members),
          newToday: num(people[0].fresh),
          verified: num(people[0].verified),
          directory: num(directory[0].n),
          checkedIn,
          checkedInShare: share(checkedIn, num(people[0].members)),
          tappedToday: num(tapped[0].n),
          missionsDone: doneAt.get(stopId) ?? 0,
          missionsPossible: checkedIn * stopMissions,
          activeToday: num(active[0].n),
        },
        byDay,
        arrivals: {
          hours: arrived,
          other: checkedIn - arrived.reduce((n, h) => n + h.n, 0),
          returning: stop === stops[0] ? null : num(returning[0].n),
        },
        summary: wholeEvent ? eventSummary(byDay, extra[0][0], extra[1].map((r) => ({ name: r.name || DEFAULT_TEAM, members: num(r.members), came: num(r.came), share: share(num(r.came), num(r.members)) }))) : null,
        compare: previous
          ? {
              date: addDays(today, -1),
              day: num(previous.day_number),
              at: `${at}Z`,
              checkedIn: (checkinsAt.get(num(previous.id)) ?? 0) - num(earlier[0][0].n),
              missionsDone: (doneAt.get(num(previous.id)) ?? 0) - num(earlier[1][0].n),
              tappedToday: num(earlier[2][0].n),
              newToday: num(earlier[3][0].n),
            }
          : null,
        departments: departments.map((r) => {
          const d = toDepartment(r);
          const days = earlyDays([r.name]);
          return {
            ...d,
            yesterday: previous ? days.at(-1) : null,
            ...rhythm(days, everyone.days.map((n, i) => n - days[i]), d.checkedIn, everyone.now - d.checkedIn, inRow),
            share: share(d.checkedIn, d.members),
            byDay: week.map((s) => ({ day: num(s.day_number), checkedIn: teamDay.get(`${num(s.id)} ${r.name}`) ?? 0 })),
          };
        }),
        lowRule: LOW_RULE,
        thanks: {
          missions: stopMissions,
          complete: thanked.length,
          people: shown.flatMap((r) => {
            const p = faces.get(r.id);
            return p ? [{ id: p.id, displayName: p.display_name, team: p.team_name, avatarEmoji: p.avatar_emoji, avatarUrl: avatarOf(p) }] : [];
          }),
        },
        court: {
          playersToday: num(played[0].players),
          levelsToday: num(played[0].levels),
          lightsTotal: num(lights[0].n),
          sharedToday: num(shared[0].n),
          walksToday: num(walked[0].n),
        },
        attention,
      });
    }),
  );

  /** ทุกคนที่ทำครบทุกข้อของวัน เรียงตามแผนกและชื่อ ไม่ใช่อันดับ */
  app.get(
    '/api/admin/thanks',
    guard(async (c, db) => {
      const stops = await loadStops(db);
      const asked = c.req.query('day');
      const stop = asked ? stops.find((s) => num(s.day_number) === posInt(asked)) : todayStop(stops, getTodayDate()).stop;
      if (!stop) return fail(c, 400, `เลือกวันที่ 1 ถึง ${LAST_DAY}`);
      const people = rows(await db.prepare(COMPLETE_SQL).bind(stop.id).all()).map((r) => ({ id: r.id, displayName: r.display_name, team: r.team_name || DEFAULT_TEAM }));
      people.sort((a, b) => thai.compare(a.team, b.team) || thai.compare(a.displayName, b.displayName));
      return c.json({ day: num(stop.day_number), people });
    }),
  );

  // === สมาชิก ===

  const marks = (list) => list.map((_, i) => `?${i + 1}`).join(', ');

  async function loadPeople(db, ids) {
    if (ids.length === 0) return new Map();
    const { results } = await db
      .prepare(
        `SELECT v.id, v.display_name, v.first_name, v.last_name, v.nickname, v.team_name, v.avatar_emoji, v.avatar_url, ${imageCols('v.custom_avatar_url', 'pic')},
                v.member_code, v.member_level, v.registration_source, v.created_at, v.is_test, v.disabled_at, v.former_name, v.former_team, v.merged_into
         FROM volunteers v WHERE v.id IN (${marks(ids)})`,
      )
      .bind(...ids)
      .all();
    return new Map(results.map((r) => [r.id, r]));
  }

  /** รายการพร้อมยอด เรียงตาม ids */
  async function loadItems(db, ids) {
    if (ids.length === 0) return [];
    const who = `volunteer_id IN (${marks(ids)})`;
    const [people, counts] = await Promise.all([
      loadPeople(db, ids),
      db.batch(
        [
          `SELECT volunteer_id AS id, COUNT(*) AS n FROM daily_checkins WHERE ${who} GROUP BY volunteer_id`,
          `SELECT volunteer_id AS id, COUNT(*) AS n FROM daily_mission_completions WHERE ${who} GROUP BY volunteer_id`,
          `SELECT volunteer_id AS id, COUNT(*) AS n FROM mission_completions WHERE ${who} GROUP BY volunteer_id`,
          `SELECT volunteer_id AS id, merit AS n FROM (${pointsSql(who)})`,
        ].map((sql) => db.prepare(sql).bind(...ids)),
      ),
    ]);
    const [days, daily, track, merit] = counts.map((r) => new Map(rows(r).map((x) => [x.id, num(x.n)])));
    return ids.flatMap((id) => {
      const p = people.get(id);
      if (!p) return [];
      return [
        {
          id,
          displayName: p.display_name,
          team: p.team_name,
          avatarEmoji: p.avatar_emoji,
          avatarUrl: avatarOf(p),
          memberCode: p.member_code || '',
          source: p.registration_source,
          days: days.get(id) ?? 0,
          missions: (daily.get(id) ?? 0) + (track.get(id) ?? 0),
          merit: merit.get(id) ?? 0,
          isTest: Boolean(p.is_test),
          disabled: Boolean(p.disabled_at),
          createdAt: iso(p.created_at),
          row: p,
        },
      ];
    });
  }
  /** ผู้ช่วยเห็นรหัสสมาชิกแบบปิดบัง รหัสเต็มใช้เข้าบัญชีของคนอื่นได้ */
  const isOwner = (c) => c.get('admin').role === 'owner';
  const maskCode = (code) => (code ? `•••${code.slice(-2)}` : '');
  const forViewer = (c, item) => (isOwner(c) ? item : { ...item, memberCode: maskCode(item.memberCode) });
  const historyFor = (c, r) => (isOwner(c) ? toAudit(r) : { ...toAudit(r), target: r.target.replace(/#(\d{3,})/g, (_, code) => maskCode(code)) });
  const publicItem = ({ row: _row, ...item }) => item;
  const withDetail = ({ row, ...item }) => ({
    ...item,
    firstName: row.first_name,
    lastName: row.last_name,
    nickname: row.nickname,
    level: row.member_level,
    formerName: row.former_name || '',
    mergedInto: row.merged_into || '',
    ownPicture: Boolean(num(row.pic_own) || row.pic_url),
  });
  const loadPerson = async (db, id) => (await loadPeople(db, [id])).get(id) ?? null;
  const personAnswer = async (c, db, id) => c.json({ volunteer: forViewer(c, withDetail((await loadItems(db, [id]))[0])) });
  const NO_PERSON = 'ไม่พบสมาชิกคนนี้';

  const FILTERS = {
    all: NORMAL,
    verified: `${NORMAL} AND v.registration_source = 'vpeace_verified'`,
    self: `${NORMAL} AND v.registration_source = 'self_registered'`,
    test: "v.disabled_at IS NULL AND (v.is_test = 1 OR v.registration_source = 'demo_seed')",
    disabled: 'v.disabled_at IS NOT NULL',
    checkedInToday: `${NORMAL} AND v.id IN (SELECT volunteer_id FROM daily_checkins WHERE stop_id = ?)`,
    notCheckedInToday: `${NORMAL} AND v.id NOT IN (SELECT volunteer_id FROM daily_checkins WHERE stop_id = ?)`,
  };
  /** ชื่อที่เว้นวรรคครั้งเดียว (รายชื่อเดิมบางคนเว้นสองครั้ง) */
  const PLAIN_NAME = "trim(replace(replace(v.display_name, '  ', ' '), '  ', ' '))";
  const SORTS = {
    merit: [`LEFT JOIN (${pointsSql()}) s ON s.volunteer_id = v.id`, 'COALESCE(s.merit, 0) DESC, v.display_name, v.id'],
    days: ['LEFT JOIN (SELECT volunteer_id, COUNT(*) AS days FROM daily_checkins GROUP BY volunteer_id) s ON s.volunteer_id = v.id', 'COALESCE(s.days, 0) DESC, v.display_name, v.id'],
    name: ['', 'v.display_name, v.id'],
    newest: ['', 'v.created_at DESC, v.id'],
  };

  /** คำค้นอาจเป็นรหัสสมาชิก จึงรับทาง POST เท่านั้น ที่อยู่ของคำขอถูกเก็บในบันทึกของเซิร์ฟเวอร์ */
  app.get(
    '/api/admin/volunteers',
    guard(async (c, db) => (c.req.query('q') === undefined ? listMembers(c, db, c.req.query()) : fail(c, 400, 'ค้นหาไม่ได้ ปิดหน้านี้แล้วเปิดใหม่อีกครั้ง'))),
  );
  app.post(
    '/api/admin/volunteers/search',
    guard(async (c, db) => {
      const body = await readBody(c);
      return body ? listMembers(c, db, body) : fail(c, 400, BAD);
    }),
  );
  async function listMembers(c, db, ask) {
    const filter = ask.filter || 'all';
    const sort = ask.sort || 'merit';
    if (!Object.hasOwn(FILTERS, filter) || !Object.hasOwn(SORTS, sort)) return fail(c, 400, 'ตัวกรองหรือการเรียงไม่ถูกต้อง');
    const args = [];
    let where = FILTERS[filter];
    if (filter.endsWith('heckedInToday')) {
      const stops = await loadStops(db);
      const stop = ask.day ? stops.find((s) => num(s.day_number) === posInt(ask.day)) : todayStop(stops, getTodayDate()).stop;
      if (!stop) return fail(c, 400, `เลือกวันที่ 1 ถึง ${LAST_DAY}`);
      args.push(stop.id);
    }
    const q = oneLine(ask.q).replace(/^#/, '').toLowerCase().slice(0, 80);
    const code = typedCode(q) || q;
    if (q) {
      where += ` AND (instr(lower(${PLAIN_NAME}), ?) > 0 OR instr(lower(v.nickname), ?) > 0 OR instr(lower(v.team_name), ?) > 0 OR ${
        // ผู้ช่วยต้องพิมพ์รหัสครบทั้งตัว ค้นทีละส่วนจะเดาเลขที่ปิดไว้ได้
        isOwner(c) ? 'instr(lower(v.member_code), ?) > 0' : 'lower(v.member_code) = ?'
      })`;
      args.push(q, q, q, code);
    }
    // ชื่อหรือรหัสที่ตรงพอดีก่อนเสมอ แล้วชื่อเล่น ชื่อต้นหรือนามสกุลที่ตรงทั้งคำ และชื่อที่ขึ้นต้นด้วยคำนั้น
    const nearest = q
      ? `CASE WHEN lower(${PLAIN_NAME}) = ? OR lower(v.member_code) = ? THEN 0 WHEN lower(trim(v.nickname)) = ? THEN 1
           WHEN instr(' ' || lower(${PLAIN_NAME}) || ' ', ' ' || ? || ' ') > 0 THEN 2
           WHEN instr(lower(${PLAIN_NAME}), ?) = 1 OR instr(lower(v.nickname), ?) = 1 THEN 3 ELSE 4 END, `
      : '';
    const count = await db.prepare(`SELECT COUNT(*) AS n FROM ${PEOPLE} WHERE ${where}`).bind(...args).first();
    const { total, page, pages, offset } = paging(c, num(count.n), PAGE, ask.page);
    const [join, order] = SORTS[sort];
    const { results } = await db
      .prepare(`SELECT v.id FROM ${PEOPLE} ${join} WHERE ${where} ORDER BY ${nearest}${order} LIMIT ? OFFSET ?`)
      .bind(...args, ...(q ? [q, code, q, q, q, q] : []), PAGE, offset)
      .all();
    return c.json({ total, page, pages, items: (await loadItems(db, results.map((r) => r.id))).map((item) => forViewer(c, publicItem(item))) });
  }

  /** ผู้ช่วยแก้ที่ตัวเองเพิ่งกดผิดได้ ถึงเวลานี้ (ISO) null = ไม่ใช่ของที่ตัวเองเพิ่ม */
  const undoUntil = (actor, r) =>
    actor.role !== 'owner' && r.method === 'organizer' && r.added_by_id !== null && num(r.added_by_id) === actor.id
      ? new Date(Date.parse(iso(r.checked_in_at)) + UNDO_MS).toISOString()
      : null;
  const mayRemove = (actor, r) => actor.role === 'owner' || (undoUntil(actor, r) ?? '') > now().toISOString();

  async function loadCheckins(c, db, id) {
    const actor = c.get('admin');
    const { results } = await db
      .prepare(
        `SELECT dc.id, rs.day_number AS day, dc.checked_in_at, dc.method, dc.added_by, dc.added_by_id, ${imageCols('dc.bonus_photo_url', 'photo')}
         FROM daily_checkins dc JOIN route_stops rs ON rs.id = dc.stop_id
         WHERE dc.volunteer_id = ? ORDER BY rs.day_number`,
      )
      .bind(id)
      .all();
    return results.map((r) => ({
      day: num(r.day),
      at: iso(r.checked_in_at),
      method: r.method,
      addedBy: r.added_by || null,
      photoUrl: checkinPhoto(r, id),
      canRemove: mayRemove(actor, r),
      undoUntil: undoUntil(actor, r),
    }));
  }

  app.get(
    '/api/admin/volunteers/:id',
    guard(async (c, db) => {
      const id = c.req.param('id');
      const [item] = await loadItems(db, [id]);
      if (!item) return fail(c, 404, NO_PERSON);
      const [checkins, [missions, posts, court, history]] = await Promise.all([
        loadCheckins(c, db, id),
        db.batch([
          db
            .prepare(
              `SELECT rs.day_number AS day, COUNT(*) AS done FROM daily_mission_completions dmc
               JOIN daily_missions dm ON dm.id = dmc.daily_mission_id JOIN route_stops rs ON rs.id = dm.stop_id
               WHERE dmc.volunteer_id = ? GROUP BY rs.day_number ORDER BY rs.day_number`,
            )
            .bind(id),
          db.prepare('SELECT COUNT(*) AS n FROM joy_posts WHERE volunteer_id = ?').bind(id),
          db.prepare('SELECT COUNT(*) AS levels, COALESCE(SUM(light), 0) AS lights FROM court_progress WHERE volunteer_id = ?').bind(id),
          // บันทึกของสมาชิกขึ้นต้นด้วย "<id> " เสมอ ('!' คืออักษรถัดจากช่องว่าง)
          db.prepare('SELECT * FROM admin_audit WHERE target >= ? AND target < ? ORDER BY id DESC LIMIT 50').bind(`${id} `, `${id}!`),
        ]),
      ]);
      return c.json({
        volunteer: forViewer(c, withDetail(item)),
        mergeUndo: isOwner(c) ? await lastMerge(db, id) : null,
        checkins,
        missionsByDay: rows(missions).map((r) => ({ day: num(r.day), done: num(r.done) })),
        posts: num(rows(posts)[0].n),
        court: { levels: num(rows(court)[0].levels), lights: num(rows(court)[0].lights) },
        history: rows(history).map((r) => historyFor(c, r)),
      });
    }),
  );

  /** ชื่อกับ PIN ซ้ำกับบัญชีอื่น (UNIQUE) เป็นเรื่องที่ผู้ดูแลแก้ได้ ไม่ใช่ระบบขัดข้อง */
  async function batchUnlessTaken(db, statements) {
    try {
      await db.batch(statements);
      return true;
    } catch (err) {
      if (/UNIQUE/i.test(`${err?.message ?? ''} ${err?.cause?.message ?? ''}`)) return false;
      throw err;
    }
  }
  const NAME_TAKEN = 'มีอีกบัญชีใช้ชื่อและรหัส PIN เดียวกันอยู่ ลองรวมสองบัญชีแทน';

  app.patch(
    '/api/admin/volunteers/:id',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (!body) return fail(c, 400, BAD);
      const id = c.req.param('id');
      const person = await loadPerson(db, id);
      if (!person) return fail(c, 404, NO_PERSON);
      const sets = [];
      const args = [];
      const logs = [];
      for (const [key, column, label] of [
        ['displayName', 'display_name', 'ชื่อ'],
        ['teamName', 'team_name', 'แผนก'],
      ]) {
        if (body[key] === undefined) continue;
        const text = oneLine(body[key]);
        if (!text || text.length > 80) return fail(c, 400, `${label}ต้องไม่ว่าง และไม่เกิน 80 ตัวอักษร`);
        if (text === person[column]) continue;
        sets.push(`${column} = ?`);
        args.push(text);
        logs.push(['volunteer.edit', `${label}: ${person[column]} → ${text}`]);
      }
      for (const key of ['isTest', 'disabled']) {
        if (body[key] !== undefined && typeof body[key] !== 'boolean') return fail(c, 400, BAD);
      }
      if (body.isTest !== undefined && body.isTest !== Boolean(person.is_test)) {
        sets.push('is_test = ?');
        args.push(body.isTest ? 1 : 0);
        logs.push([body.isTest ? 'volunteer.test_on' : 'volunteer.test_off', person.display_name]);
      }
      if (body.disabled !== undefined && body.disabled !== Boolean(person.disabled_at)) {
        if (!body.disabled && person.merged_into) return fail(c, 409, 'บัญชีนี้รวมเข้ากับอีกบัญชีแล้ว เปิดกลับไม่ได้');
        sets.push(body.disabled ? "disabled_at = datetime('now')" : 'disabled_at = NULL');
        logs.push([body.disabled ? 'volunteer.disable' : 'volunteer.enable', person.display_name]);
      }
      if (sets.length > 0) {
        const saved = await batchUnlessTaken(db, [
          db.prepare(`UPDATE volunteers SET ${sets.join(', ')} WHERE id = ?`).bind(...args, id),
          ...logs.map(([action, text]) => audit(c, action, `${id} ${text}`)),
        ]);
        if (!saved) return fail(c, 409, NAME_TAKEN);
      }
      return personAnswer(c, db, id);
    }),
  );

  app.post(
    '/api/admin/volunteers/:id/reset-pin',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (body?.confirm !== true) return fail(c, 400, 'ต้องยืนยันก่อน เพราะรหัส PIN เดิมจะใช้ไม่ได้');
      const id = c.req.param('id');
      const person = await loadPerson(db, id);
      if (!person) return fail(c, 404, NO_PERSON);
      if (person.disabled_at) return fail(c, 409, 'บัญชีนี้ปิดอยู่ เปิดบัญชีก่อนแล้วค่อยตั้งรหัสใหม่');
      if (person.member_code) return fail(c, 409, 'สมาชิกที่ผูก V-PEACE แล้วเข้าใช้ด้วยการเลือกชื่อตัวเอง ไม่ต้องใช้ PIN');
      const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10_000).padStart(4, '0');
      const saved = await batchUnlessTaken(db, [
        db.prepare('UPDATE volunteers SET pin_code = ? WHERE id = ?').bind(pin, id),
        audit(c, 'volunteer.reset_pin', `${id} ${person.display_name}`),
      ]);
      if (!saved) return fail(c, 409, 'รหัสที่สุ่มได้ซ้ำกับอีกบัญชีชื่อเดียวกัน กดอีกครั้งนะ');
      return c.json({ pin });
    }),
  );

  const reasonOf = (body) => {
    const reason = oneLine(body?.reason);
    return reason && reason.length <= 120 ? reason : null;
  };
  const NEED_REASON = 'บอกเหตุผลสั้น ๆ ด้วย (ไม่เกิน 120 ตัวอักษร)';
  const stopOfDay = (db, day) => (Number.isInteger(day) ? db.prepare('SELECT * FROM route_stops WHERE day_number = ?').bind(day).first() : null);

  const NOT_YET = 'วันนั้นยังมาไม่ถึง รอถึงวันก่อนแล้วค่อยเช็กอินให้';
  const isAhead = (stop) => Boolean(stop.unlock_date) && stop.unlock_date > getTodayDate();

  /**
   * เช็กอินให้หลายคนในครั้งเดียว ตรวจและบันทึกในคำสั่งเดียวกัน กดสองครั้งพร้อมกันก็ได้คนละบรรทัดเดียว
   * คืนโบนัสของคนที่เพิ่งได้เช็กอินจริง
   */
  async function addCheckins(c, db, ids, stop, reason) {
    const actor = c.get('admin');
    const [, saved] = await db.batch([
      db
        .prepare(
          `INSERT INTO admin_audit (actor_name, actor_role, action, target)
           SELECT ?1, ?2, 'checkin.add', substr(v.id || ?3, 1, 200) FROM json_each(?4) j JOIN volunteers v ON v.id = j.value
           WHERE v.disabled_at IS NULL AND NOT EXISTS (SELECT 1 FROM daily_checkins dc WHERE dc.volunteer_id = v.id AND dc.stop_id = ?5)`,
        )
        .bind(actor.name, actor.role, ` วันที่ ${num(stop.day_number)}: ${reason}`, JSON.stringify(ids), stop.id),
      db
        .prepare(
          `INSERT OR IGNORE INTO daily_checkins (volunteer_id, stop_id, method, added_by, added_by_id)
           SELECT v.id, ?1, 'organizer', ?2, ?3 FROM json_each(?4) j JOIN volunteers v ON v.id = j.value WHERE v.disabled_at IS NULL
           RETURNING volunteer_id`,
        )
        .bind(stop.id, actor.name, actor.id, JSON.stringify(ids)),
    ]);
    const added = rows(saved).map((r) => r.volunteer_id);
    // ครั้งก่อนอาจเช็กอินไปแล้วแต่คำตอบหายกลางทาง: นับเป็นของครั้งนี้ จะได้เลิกทำได้ และได้รางวัลที่อาจยังไม่ทันได้ (รางวัลไม่ซ้ำ)
    if (again(c)) {
      const { results } = await db
        .prepare(
          `SELECT volunteer_id FROM daily_checkins WHERE stop_id = ? AND method = 'organizer' AND added_by = ? AND checked_in_at > datetime('now', '-5 minutes')
           AND volunteer_id IN (SELECT value FROM json_each(?))`,
        )
        .bind(stop.id, actor.name, JSON.stringify(ids))
        .all();
      for (const r of results) if (!added.includes(r.volunteer_id)) added.push(r.volunteer_id);
    }
    const bonuses = added.length > 0 ? await awardCheckins(db, added, getTodayDate()) : new Map();
    return new Map([...bonuses].map(([id, b]) => [id, b.streakBonusPoints + b.referralBonusPoints]));
  }

  app.post(
    '/api/admin/volunteers/:id/checkins',
    guard(async (c, db) => {
      const body = await readBody(c);
      const id = c.req.param('id');
      const stop = await stopOfDay(db, body?.day);
      if (!stop) return fail(c, 400, `เลือกวันที่ 1 ถึง ${LAST_DAY}`);
      const reason = reasonOf(body);
      if (!reason) return fail(c, 400, NEED_REASON);
      const person = await loadPerson(db, id);
      if (!person) return fail(c, 404, NO_PERSON);
      if (person.disabled_at) return fail(c, 409, 'บัญชีนี้ปิดอยู่ จึงเพิ่มเช็กอินไม่ได้');
      if (isAhead(stop)) return fail(c, 400, NOT_YET);
      const added = await addCheckins(c, db, [id], stop, reason);
      if (!added.has(id)) return fail(c, 409, `เช็กอินวันที่ ${num(stop.day_number)} มีอยู่แล้ว`);
      return c.json({ checkins: await loadCheckins(c, db, id), bonusPoints: added.get(id) });
    }),
  );

  app.post(
    '/api/admin/checkins',
    guard(async (c, db) => {
      const body = await readBody(c);
      const ids = Array.isArray(body?.ids) && body.ids.every((id) => typeof id === 'string' && id && id.length <= 80) ? [...new Set(body.ids)] : [];
      if (ids.length === 0 || ids.length > MAX_TOGETHER) return fail(c, 400, `เลือกได้ครั้งละ 1 ถึง ${MAX_TOGETHER} คน`);
      const stop = await stopOfDay(db, body.day);
      if (!stop) return fail(c, 400, `เลือกวันที่ 1 ถึง ${LAST_DAY}`);
      const reason = reasonOf(body);
      if (!reason) return fail(c, 400, NEED_REASON);
      if (isAhead(stop)) return fail(c, 400, NOT_YET);
      const added = await addCheckins(c, db, ids, stop, reason);
      const people = await loadPeople(db, ids);
      return c.json({
        day: num(stop.day_number),
        added: added.size,
        results: ids.map((id) => {
          const p = people.get(id);
          const status = !p ? 'notFound' : added.has(id) ? 'added' : p.disabled_at ? 'disabled' : 'already';
          return { id, displayName: p?.display_name ?? '', status, bonusPoints: added.get(id) ?? 0 };
        }),
      });
    }),
  );

  /** แถวเช็กอินของวันนั้น พร้อมแต้มที่จะหายไปถ้าเอาออก */
  async function findRemoval(c, db) {
    const id = c.req.param('id');
    const stop = await stopOfDay(db, posInt(c.req.param('day')));
    const row =
      stop &&
      (await db
        .prepare(
          `SELECT method, checked_in_at, added_by_id, COALESCE(base_points, ?1) AS base, COALESCE(bonus_points, 0) AS bonus, bonus_photo_url <> '' AS has_photo
           FROM daily_checkins WHERE volunteer_id = ?2 AND stop_id = ?3`,
        )
        .bind(num(stop.merit_points), id, stop.id)
        .first());
    if (!row) return null;
    const streaks = await streaksLostWithout(db, id, num(stop.id), getTodayDate());
    const points = { checkin: num(row.base), photo: num(row.bonus), streak: streaks.reduce((n, s) => n + s.points, 0) };
    return { id, stop, row, streaks: streaks.map((s) => s.days), points: { ...points, total: points.checkin + points.photo + points.streak } };
  }
  const NO_CHECKIN = 'ไม่พบเช็กอินของวันนั้น';

  /** ข้อความบอกผู้ช่วยว่าให้ขอใคร */
  async function askOwner(db) {
    const { results } = await db.prepare("SELECT display_name FROM admin_users WHERE role = 'owner' AND revoked_at IS NULL ORDER BY id LIMIT 3").all();
    const who = results.length > 0 ? `เจ้าของงาน (${results.map((r) => r.display_name).join(', ')})` : 'เจ้าของงาน';
    return `ผู้ช่วยเอาออกได้เฉพาะเช็กอินที่ตัวเองเพิ่มให้ภายใน 10 นาที เรื่องนี้ขอให้${who}ช่วยได้เลย`;
  }

  app.get(
    '/api/admin/volunteers/:id/checkins/:day/removal',
    guard(async (c, db) => {
      const found = await findRemoval(c, db);
      if (!found) return fail(c, 404, NO_CHECKIN);
      const allowed = mayRemove(c.get('admin'), found.row);
      return c.json({
        day: num(found.stop.day_number),
        method: found.row.method,
        allowed,
        reason: allowed ? '' : await askOwner(db),
        points: found.points,
        streaks: found.streaks,
        undoUntil: undoUntil(c.get('admin'), found.row),
      });
    }),
  );

  app.delete(
    '/api/admin/volunteers/:id/checkins/:day',
    guard(async (c, db) => {
      const reason = reasonOf(await readBody(c));
      if (!reason) return fail(c, 400, NEED_REASON);
      const found = await findRemoval(c, db);
      if (!found) return fail(c, 404, NO_CHECKIN);
      if (!mayRemove(c.get('admin'), found.row)) return fail(c, 403, await askOwner(db));
      const { id, stop, row, streaks, points } = found;
      await db.batch([
        db.prepare('DELETE FROM daily_checkins WHERE volunteer_id = ? AND stop_id = ?').bind(id, stop.id),
        db
          .prepare("DELETE FROM joy_reward_events WHERE volunteer_id = ? AND event_key IN (SELECT 'streak:' || value FROM json_each(?))")
          .bind(id, JSON.stringify(streaks)),
        audit(c, 'checkin.remove', `${id} วันที่ ${num(stop.day_number)} (${row.method}) ${points.total} ดวงบุญ: ${reason}`),
      ]);
      return c.json({ checkins: await loadCheckins(c, db, id), removed: points });
    }),
  );

  // === รูปที่ไม่เหมาะ ===

  const noteOf = (body) => {
    const reason = oneLine(body?.reason).slice(0, 120);
    return reason ? `: ${reason}` : '';
  };

  app.delete(
    '/api/admin/volunteers/:id/avatar',
    guard(async (c, db) => {
      const id = c.req.param('id');
      const note = noteOf(await readBody(c));
      const person = await loadPerson(db, id);
      if (!person) return fail(c, 404, NO_PERSON);
      if (!num(person.pic_own) && !person.pic_url) return fail(c, 404, 'สมาชิกคนนี้ไม่ได้ใช้รูปของตัวเอง');
      await db.batch([
        db.prepare("UPDATE volunteers SET custom_avatar_url = '' WHERE id = ?").bind(id),
        audit(c, 'volunteer.clear_picture', `${id} ${person.display_name}${note}`),
      ]);
      return personAnswer(c, db, id);
    }),
  );

  app.delete(
    '/api/admin/volunteers/:id/checkins/:day/photo',
    guard(async (c, db) => {
      const note = noteOf(await readBody(c));
      const found = await findRemoval(c, db);
      if (!found) return fail(c, 404, NO_CHECKIN);
      if (!num(found.row.has_photo)) return fail(c, 404, 'เช็กอินนี้ไม่มีรูป');
      // แต้มโบนัสรูปยังอยู่: แนบรูปใหม่ได้โดยไม่ได้แต้มซ้ำ
      await db.batch([
        db.prepare("UPDATE daily_checkins SET bonus_photo_url = '' WHERE volunteer_id = ? AND stop_id = ?").bind(found.id, found.stop.id),
        audit(c, 'checkin.clear_photo', `${found.id} วันที่ ${num(found.stop.day_number)}${note}`),
      ]);
      return c.json({ checkins: await loadCheckins(c, db, found.id) });
    }),
  );

  // === ผูก V-PEACE ===

  const codeOf = (value) => (typeof value === 'string' ? typedCode(value) : '');
  async function findLink(db, id, memberCode) {
    const [person, member, conflict] = await Promise.all([
      loadPerson(db, id),
      memberCode ? db.prepare('SELECT * FROM member_directory WHERE member_code = ?').bind(memberCode).first() : null,
      memberCode ? db.prepare('SELECT id, display_name FROM volunteers WHERE member_code = ? AND id <> ?').bind(memberCode, id).first() : null,
    ]);
    return { person, member, conflict: conflict ? { id: conflict.id, displayName: conflict.display_name } : null };
  }
  const noMember = (code) => `ไม่พบรหัสสมาชิก #${code.slice(0, 20)} ในรายชื่อ V-PEACE`;

  // POST: รหัสสมาชิกไม่อยู่ใน URL จึงไม่ค้างในบันทึกของเซิร์ฟเวอร์
  app.post(
    '/api/admin/volunteers/:id/link-preview',
    guard(async (c, db) => {
      const code = codeOf((await readBody(c))?.memberCode);
      if (!code) return fail(c, 400, 'ใส่รหัสสมาชิก V-PEACE ก่อน');
      const { person, member, conflict } = await findLink(db, c.req.param('id'), code);
      if (!person) return fail(c, 404, NO_PERSON);
      if (!member) return fail(c, 404, noMember(code));
      return c.json({
        member: {
          memberCode: member.member_code,
          fullName: member.full_name,
          department: member.department || DEFAULT_TEAM,
          level: member.level,
          avatarUrl: toAvatarUrl(member.photo_path || ''),
        },
        conflict,
      });
    }),
  );

  app.post(
    '/api/admin/volunteers/:id/link-vpeace',
    guard(async (c, db) => {
      const id = c.req.param('id');
      const code = codeOf((await readBody(c))?.memberCode);
      if (!code) return fail(c, 400, 'ใส่รหัสสมาชิก V-PEACE ก่อน');
      const { person, member, conflict } = await findLink(db, id, code);
      if (!person) return fail(c, 404, NO_PERSON);
      if (!member) return fail(c, 404, noMember(code));
      if (person.disabled_at) return fail(c, 409, 'บัญชีนี้ปิดอยู่ จึงผูกไม่ได้');
      if (conflict) return fail(c, 409, `รหัสนี้ผูกกับ "${conflict.displayName}" อยู่แล้ว ถ้าเป็นคนเดียวกันให้รวมสองบัญชี`, { conflict });
      if (person.member_code === member.member_code) return personAnswer(c, db, id);
      if (person.member_code) return fail(c, 409, `บัญชีนี้ผูกกับ #${person.member_code} อยู่ ยกเลิกการผูกเดิมก่อน`);
      const saved = await batchUnlessTaken(db, [
        // เงื่อนไขซ้ำในคำสั่ง: สองคนกดผูกรหัสเดียวกันพร้อมกัน มีแค่คนเดียวที่ได้
        db
          .prepare(
            `UPDATE volunteers SET former_name = display_name, former_team = team_name, display_name = ?1, team_name = ?2,
               member_code = ?3, member_level = ?4, avatar_url = ?5, registration_source = 'vpeace_verified'
             WHERE id = ?6 AND member_code = '' AND NOT EXISTS (SELECT 1 FROM volunteers o WHERE o.member_code = ?3)`,
          )
          .bind(member.full_name, member.department || DEFAULT_TEAM, member.member_code, member.level || 'อาสาสมัคร', toAvatarUrl(member.photo_path || ''), id),
        audit(c, 'volunteer.link_vpeace', `${id} ${person.display_name} → #${member.member_code} ${member.full_name}`),
      ]);
      if (!saved) return fail(c, 409, NAME_TAKEN);
      if ((await loadPerson(db, id)).member_code !== member.member_code) return fail(c, 409, 'มีคนผูกรหัสนี้ไปก่อนพอดี ลองเปิดหน้านี้ใหม่');
      return personAnswer(c, db, id);
    }),
  );

  app.delete(
    '/api/admin/volunteers/:id/link-vpeace',
    guard(async (c, db) => {
      const id = c.req.param('id');
      const person = await loadPerson(db, id);
      if (!person) return fail(c, 404, NO_PERSON);
      if (!person.member_code) return fail(c, 409, 'บัญชีนี้ยังไม่ได้ผูกกับ V-PEACE');
      if (!person.former_name) return fail(c, 409, 'บัญชีนี้เข้ามาจากรายชื่อ V-PEACE โดยตรง จึงไม่มีชื่อเดิมให้ย้อนกลับ');
      const saved = await batchUnlessTaken(db, [
        db
          .prepare(
            `UPDATE volunteers SET display_name = former_name, team_name = COALESCE(former_team, team_name), former_name = NULL, former_team = NULL,
               member_code = '', member_level = 'อาสาสมัคร', avatar_url = '', registration_source = 'self_registered'
             WHERE id = ? AND former_name IS NOT NULL`,
          )
          .bind(id),
        audit(c, 'volunteer.unlink_vpeace', `${id} ${person.display_name} #${person.member_code} → ${person.former_name}`),
      ]);
      if (!saved) return fail(c, 409, NAME_TAKEN);
      return personAnswer(c, db, id);
    }),
  );

  // === นำเข้ารายชื่อ V-PEACE ===

  const DIRECTORY_FIELDS = [
    ['fullName', 'full_name', 'ชื่อ', 120],
    ['position', 'position', 'ตำแหน่ง', 80],
    ['department', 'department', 'แผนก', 80],
    ['level', 'level', 'ระดับ', 40],
  ];
  const NEW_MEMBER = { position: '', department: DEFAULT_TEAM, level: 'อาสาสมัคร', status: 'other', merit_count: 0 };
  const DIRECTORY_COLUMNS = ['full_name', 'position', 'department', 'level', 'status', 'merit_count'];
  const directoryValues = (r) => DIRECTORY_COLUMNS.map((k) => (k === 'merit_count' ? num(r[k]) : r[k]));
  const cell = (value) => (typeof value === 'number' ? String(value) : oneLine(value));

  /** อ่านหนึ่งแถวของไฟล์: ช่องที่ว่างไม่อยู่ในผล จึงคงค่าเดิมไว้ */
  function readMember(raw, seen) {
    if (!raw || typeof raw !== 'object') return { reason: 'อ่านแถวนี้ไม่ได้' };
    const code = codeOf(cell(raw.memberCode));
    if (!code) return { reason: 'ไม่มีรหัสสมาชิก' };
    if (!/^\d{9}$/.test(code)) return { reason: 'รหัสสมาชิกต้องเป็นเลข 9 หลัก ถ้าไฟล์แปลงเลขเอง ให้ตั้งช่องรหัสเป็นข้อความ' };
    if (seen.has(code)) return { reason: 'รหัสซ้ำกับแถวก่อนหน้า', sameAs: seen.get(code) };
    const values = {};
    for (const [key, column, label, max] of DIRECTORY_FIELDS) {
      const text = cell(raw[key]);
      if (text.length > max) return { reason: `${label}ยาวเกิน ${max} ตัวอักษร` };
      if (text) values[column] = text;
    }
    if (!values.full_name) return { reason: 'ไม่มีชื่อ' };
    const status = cell(raw.status).toLowerCase();
    if (status && !['active', 'inactive', 'expired', 'other'].includes(status)) return { reason: 'สถานะต้องเป็น active, inactive, expired หรือ other' };
    if (status) values.status = status;
    const merit = cell(raw.meritCount);
    if (merit && typedNumber(merit) === null) return { reason: 'จำนวนบุญต้องเป็นตัวเลข' };
    if (merit) values.merit_count = typedNumber(merit);
    return { code, values };
  }
  const DIRECTORY_KEYS = { full_name: 'fullName', position: 'position', department: 'department', level: 'level', status: 'status', merit_count: 'meritCount' };

  app.post(
    '/api/admin/directory/import',
    guard(async (c, db) => {
      const body = await readBody(c, MAX_IMPORT_TEXT);
      const list = body?.rows;
      if (!Array.isArray(list) || list.length === 0) return fail(c, 400, 'ไม่พบรายชื่อในไฟล์');
      if (list.length > MAX_IMPORT) return fail(c, 400, `นำเข้าได้ครั้งละไม่เกิน ${MAX_IMPORT.toLocaleString('en-US')} แถว`);
      if ((body.preview === true) === (body.confirm === true)) return fail(c, 400, 'ดูตัวอย่างก่อน แล้วค่อยยืนยันนำเข้า');

      const { results: current } = await db.prepare('SELECT member_code, full_name, position, department, level, status, merit_count FROM member_directory').all();
      const byCode = new Map(current.map((r) => [r.member_code, r]));
      const seen = new Map();
      const fresh = [];
      const changed = [];
      const faulty = [];
      const writes = [];
      let unchanged = 0;
      list.forEach((raw, i) => {
        const { reason, sameAs, code, values } = readMember(raw, seen);
        if (reason) {
          faulty.push({ row: i + 1, memberCode: cell(raw?.memberCode).slice(0, 30), fullName: cell(raw?.fullName).slice(0, 80), reason, sameAs });
          return;
        }
        seen.set(code, i + 1);
        const old = byCode.get(code);
        if (!old) {
          const row = { ...NEW_MEMBER, ...values, member_code: code };
          writes.push(row);
          fresh.push({ memberCode: code, fullName: row.full_name, department: row.department });
          return;
        }
        const changes = Object.keys(values)
          .filter((k) => (k === 'merit_count' ? num(old[k]) : old[k]) !== values[k])
          .map((k) => ({ field: DIRECTORY_KEYS[k], from: k === 'merit_count' ? num(old[k]) : old[k], to: values[k] }));
        if (changes.length === 0) {
          unchanged += 1;
          return;
        }
        writes.push({ ...old, ...values, merit_count: values.merit_count ?? num(old.merit_count) });
        changed.push({ memberCode: code, fullName: values.full_name, changes });
      });
      const known = [...seen.keys()].filter((code) => byCode.has(code)).length;
      const counts = { new: fresh.length, changed: changed.length, unchanged, faulty: faulty.length, missing: byCode.size - known };

      if (body.preview === true) {
        const some = (rowsToShow) => rowsToShow.slice(0, IMPORT_SHOWN);
        return c.json({ total: list.length, counts, new: some(fresh), changed: some(changed), faulty: some(faulty) });
      }
      let importId = null;
      if (writes.length > 0) {
        const at = now().toISOString();
        // จดค่าก่อนและหลังของแถวที่เปลี่ยน ไว้ย้อนครั้งล่าสุด
        const kept = writes.map((row) => ({ code: row.member_code, before: byCode.has(row.member_code) ? directoryValues(byCode.get(row.member_code)) : null, after: directoryValues(row) }));
        const statements = [
          db.prepare('DELETE FROM directory_import_rows'),
          db.prepare('INSERT INTO directory_imports (actor_name, new_count, changed_count, created_at) VALUES (?, ?, ?, ?)').bind(c.get('admin').name, counts.new, counts.changed, at),
        ];
        for (let i = 0; i < kept.length; i += UNDO_CHUNK) {
          statements.push(
            db.prepare('INSERT INTO directory_import_rows (import_id, part, data) SELECT MAX(id), ?, ? FROM directory_imports').bind(i / UNDO_CHUNK, JSON.stringify(kept.slice(i, i + UNDO_CHUNK))),
          );
        }
        for (let i = 0; i < writes.length; i += IMPORT_CHUNK) {
          statements.push(
            db
              .prepare(
                `INSERT INTO member_directory (member_code, full_name, position, department, level, status, merit_count)
                 SELECT json_extract(value, '$.member_code'), json_extract(value, '$.full_name'), json_extract(value, '$.position'),
                        json_extract(value, '$.department'), json_extract(value, '$.level'), json_extract(value, '$.status'), json_extract(value, '$.merit_count')
                 FROM json_each(?) WHERE true
                 ON CONFLICT (member_code) DO UPDATE SET full_name = excluded.full_name, position = excluded.position, department = excluded.department,
                   level = excluded.level, status = excluded.status, merit_count = excluded.merit_count`,
              )
              .bind(JSON.stringify(writes.slice(i, i + IMPORT_CHUNK))),
          );
        }
        const saved = await db.batch([...statements, audit(c, 'directory.import', `ใหม่ ${counts.new} แก้ ${counts.changed} ข้าม ${counts.faulty} แถว`)]);
        importId = num(saved[1].meta.last_row_id);
      } else if (again(c)) {
        // ครั้งก่อนนำเข้าไปแล้วแต่คำตอบหายกลางทาง: บอกผลของครั้งนั้น จะได้ยกเลิกได้
        const last = await lastImport(db);
        if (last && !last.undone_at && last.actor_name === c.get('admin').name && now().getTime() - Date.parse(last.created_at) < 15 * 60_000) {
          return c.json({ applied: num(last.new_count) + num(last.changed_count), counts, importId: num(last.id) });
        }
      }
      return c.json({ applied: writes.length, counts, importId });
    }),
  );

  const lastImport = (db) => db.prepare('SELECT * FROM directory_imports ORDER BY id DESC LIMIT 1').first();

  app.get(
    '/api/admin/directory/import',
    guard(async (c, db) => {
      const r = await lastImport(db);
      return c.json({
        last: r ? { id: num(r.id), at: r.created_at, by: r.actor_name, new: num(r.new_count), changed: num(r.changed_count), undoneAt: r.undone_at } : null,
      });
    }),
  );

  app.post(
    '/api/admin/directory/import/undo',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (!Number.isInteger(body?.id) || (body.preview === true) === (body.confirm === true)) return fail(c, 400, 'ดูตัวอย่างก่อน แล้วค่อยยืนยันยกเลิกการนำเข้า');
      const last = await lastImport(db);
      if (!last || num(last.id) !== body.id) return fail(c, 409, 'ยกเลิกได้เฉพาะการนำเข้าครั้งล่าสุด เปิดหน้านี้ใหม่แล้วลองอีกครั้ง');
      if (last.undone_at) return fail(c, 409, 'ยกเลิกการนำเข้าครั้งนี้ไปแล้ว');
      const look = [
        db.prepare('SELECT data FROM directory_import_rows WHERE import_id = ? ORDER BY part').bind(body.id),
        db.prepare(`SELECT member_code, ${DIRECTORY_COLUMNS.join(', ')}, photo_path FROM member_directory`),
        db.prepare("SELECT DISTINCT member_code FROM volunteers WHERE member_code <> ''"),
      ];
      // แถวที่ยังเหมือนตอนนำเข้าเท่านั้น ตรวจซ้ำในคำสั่งเดียวกับที่เปลี่ยน
      const NOW = `json_array(${DIRECTORY_COLUMNS.map((k) => `member_directory.${k}`).join(', ')})`;
      const SAVED = 'directory_import_rows r, json_each(r.data) j';
      const undo = [
        db
          .prepare(
            `DELETE FROM member_directory WHERE photo_path = '' AND (member_code, ${NOW}) IN (
               SELECT json_extract(j.value, '$.code'), json_extract(j.value, '$.after') FROM ${SAVED}
               WHERE r.import_id = ? AND json_type(j.value, '$.before') = 'null')
             AND NOT EXISTS (SELECT 1 FROM volunteers v WHERE v.member_code = member_directory.member_code)`,
          )
          .bind(body.id),
        db
          .prepare(
            `UPDATE member_directory SET ${DIRECTORY_COLUMNS.map((k, i) => `${k} = json_extract(j.value, '$.before[${i}]')`).join(', ')}
             FROM ${SAVED}
             WHERE r.import_id = ? AND json_type(j.value, '$.before') = 'array'
               AND member_directory.member_code = json_extract(j.value, '$.code') AND ${NOW} = json_extract(j.value, '$.after')`,
          )
          .bind(body.id),
        db.prepare('UPDATE directory_imports SET undone_at = ? WHERE id = ?').bind(now().toISOString(), body.id),
        audit(c, 'directory.import_undo', `ครั้งที่ ${body.id}: ใหม่ ${num(last.new_count)} แก้ ${num(last.changed_count)}`),
      ];
      const [parts, current, linked] = (await db.batch(body.confirm === true ? [...look, ...undo] : look)).slice(0, 3).map(rows);
      const byCode = new Map(current.map((r) => [r.member_code, r]));
      const used = new Set(linked.map((r) => r.member_code));
      const kept = [];
      let removed = 0;
      let reverted = 0;
      for (const { code, before, after } of parts.flatMap((p) => JSON.parse(p.data))) {
        const row = byCode.get(code);
        const untouched = row && JSON.stringify(directoryValues(row)) === JSON.stringify(after) && (before || !row.photo_path);
        const reason = !row ? 'ไม่มีแถวนี้แล้ว' : !untouched ? 'มีการแก้หลังจากนำเข้า' : !before && used.has(code) ? 'มีบัญชีใช้รหัสนี้แล้ว' : '';
        if (reason) kept.push({ memberCode: code, fullName: row?.full_name ?? after[0], reason });
        else if (before) reverted += 1;
        else removed += 1;
      }
      return c.json({ removed, reverted, keptCount: kept.length, kept: kept.slice(0, IMPORT_SHOWN) });
    }),
  );

  // === รวมสองบัญชีของคนเดียวกัน ===

  const { lastMerge } = registerMergeRoutes(app, {
    guard, fail, readBody, audit, now, loadPeople, loadItems, batchUnlessTaken, BAD, NO_PERSON, NAME_TAKEN,
    toItem: async (db, id) => withDetail((await loadItems(db, [id]))[0]),
  });

  // === ภารกิจ ===

  const MISSION_TABLES = {
    daily: ['daily_missions', 'daily_mission_completions', 'daily_mission_id'],
    track: ['missions', 'mission_completions', 'mission_id'],
  };
  const toMission = (r, done, version = 0) => ({
    id: num(r.id),
    version,
    order: num(r.sort_order ?? r.level_order),
    title: r.title,
    description: r.description,
    guidanceTip: r.guidance_tip,
    meritPoints: num(r.merit_points),
    hidden: Boolean(r.hidden),
    done,
  });

  app.get(
    '/api/admin/missions',
    guard(async (c, db) => {
      const [daily, tracks, missions, dailyDone, trackDone, edits] = (
        await db.batch([
          db.prepare('SELECT dm.*, rs.day_number FROM daily_missions dm JOIN route_stops rs ON rs.id = dm.stop_id ORDER BY rs.day_number, dm.sort_order'),
          db.prepare('SELECT id, title FROM mission_tracks ORDER BY sort_order'),
          db.prepare('SELECT * FROM missions ORDER BY track_id, level_order'),
          db.prepare(countBy('daily_mission_completions', 'daily_mission_id')),
          db.prepare(countBy('mission_completions', 'mission_id')),
          db.prepare(VERSIONS_SQL),
        ])
      ).map(rows);
      const [dailyVersion, trackVersion] = ['daily', 'track'].map((kind) => versionsOf(edits, kind));
      const [doneDaily, doneTrack] = [dailyDone, trackDone].map((list) => new Map(list.map((r) => [num(r.id), num(r.n)])));
      return c.json({
        daily: daily.map((r) => ({ day: num(r.day_number), ...toMission(r, doneDaily.get(num(r.id)) ?? 0, dailyVersion(r.id)) })),
        tracks: tracks.map((t) => ({
          id: num(t.id),
          title: t.title,
          missions: missions.filter((m) => num(m.track_id) === num(t.id)).map((m) => toMission(m, doneTrack.get(num(m.id)) ?? 0, trackVersion(m.id))),
        })),
      });
    }),
  );

  const MISSION_TEXTS = [
    ['title', 'title', 'ชื่อภารกิจ', 120],
    ['description', 'description', 'รายละเอียด', 600],
    ['guidanceTip', 'guidance_tip', 'คำแนะนำ', 600],
  ];

  app.post(
    '/api/admin/missions/:kind',
    guard(async (c, db) => {
      const kind = c.req.param('kind');
      const body = await readBody(c);
      if (!Object.hasOwn(MISSION_TABLES, kind) || !body) return fail(c, 400, BAD);
      const daily = kind === 'daily';
      const texts = [];
      for (const [key, , label, max] of MISSION_TEXTS) {
        const text = oneLine(body[key]);
        if (!text || text.length > max) return fail(c, 400, `${label}ต้องไม่ว่าง และไม่เกิน ${max} ตัวอักษร`);
        texts.push(text);
      }
      if (!Number.isInteger(body.meritPoints) || body.meritPoints < 0 || body.meritPoints > MAX_POINTS) return fail(c, 400, BAD_POINTS);
      const home = daily
        ? await stopOfDay(db, body.day)
        : Number.isInteger(body.trackId) && (await db.prepare('SELECT id, title FROM mission_tracks WHERE id = ?').bind(body.trackId).first());
      if (!home) return fail(c, 400, daily ? `เลือกวันที่ 1 ถึง ${LAST_DAY}` : 'เลือกสายของภารกิจก่อน');
      const [table] = MISSION_TABLES[kind];
      const [owner, order] = daily ? ['stop_id', 'sort_order'] : ['track_id', 'level_order'];
      const twin = await db.prepare(`SELECT 1 AS yes FROM ${table} WHERE ${owner} = ? AND title = ?`).bind(home.id, texts[0]).first();
      if (twin) return fail(c, 409, 'มีภารกิจชื่อนี้อยู่แล้ว');
      // ลำดับถัดไปและจำนวนต่อวันตรวจในคำสั่งเดียวกับที่เพิ่ม
      const row = await db
        .prepare(
          `INSERT INTO ${table} (${owner}, ${order}, title, description, guidance_tip, merit_points)
           SELECT ?1, COALESCE(MAX(${order}), 0) + 1, ?2, ?3, ?4, ?5 FROM ${table} WHERE ${owner} = ?1 HAVING COUNT(*) < ?6
           RETURNING *`,
        )
        .bind(home.id, ...texts, body.meritPoints, daily ? MAX_DAY_MISSIONS : 100)
        .first();
      if (!row) return fail(c, 409, daily ? `วันหนึ่งมีได้ไม่เกิน ${MAX_DAY_MISSIONS} ภารกิจ แก้หรือเลิกซ่อนภารกิจเดิมแทนได้` : 'สายนี้มีภารกิจเต็มแล้ว');
      const where = daily ? `วันที่ ${num(home.day_number)}` : home.title;
      await logAdminAction(c, 'mission.create', `${kind} ${num(row.id)} ${where}: ${texts[0]}`);
      return c.json({ mission: { ...(daily ? { day: num(home.day_number) } : {}), ...toMission(row, 0) } }, 201);
    }),
  );

  app.patch(
    '/api/admin/missions/:kind/:id',
    guard(async (c, db) => {
      const kind = c.req.param('kind');
      const id = posInt(c.req.param('id'));
      const body = await readBody(c);
      if (!Object.hasOwn(MISSION_TABLES, kind) || !body) return fail(c, 400, BAD);
      return untilSaved(c, () => editMission(c, db, body, kind, id));
    }),
  );

  async function editMission(c, db, body, kind, id) {
    const [table, doneTable, doneColumn] = MISSION_TABLES[kind];
    const load = () => db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();
    const edit = await openEdit(c, db, body, kind, table, id);
    if (edit.bad) return fail(c, 400, BAD);
    const mission = edit.row;
    const mine = [];
    if (!mission) return fail(c, 404, 'ไม่พบภารกิจนี้');
    const sets = [];
    const args = [];
    const changed = [];
    for (const [key, column, label, max] of MISSION_TEXTS) {
      if (body[key] === undefined) continue;
      const text = oneLine(body[key]);
      if (!text || text.length > max) return fail(c, 400, `${label}ต้องไม่ว่าง และไม่เกิน ${max} ตัวอักษร`);
      if (text === mission[column]) continue;
      mine.push({ field: key, label, value: mission[column] });
      sets.push(`${column} = ?`);
      args.push(text);
      changed.push(label);
    }
    const before = num(mission.merit_points);
    if (body.meritPoints !== undefined && body.meritPoints !== before) {
      if (!Number.isInteger(body.meritPoints) || body.meritPoints < 0 || body.meritPoints > MAX_POINTS) return fail(c, 400, BAD_POINTS);
      // ดวงบุญคิดจากค่าปัจจุบันของภารกิจ ลดแล้วคนที่ทำไปแล้วจะเสียแต้ม
      if (body.meritPoints < before && (await db.prepare(`SELECT 1 AS yes FROM ${doneTable} WHERE ${doneColumn} = ? LIMIT 1`).bind(id).first())) {
        return fail(c, 409, 'มีคนทำภารกิจนี้แล้ว จึงลดดวงบุญไม่ได้ เพิ่มได้อย่างเดียว');
      }
      mine.push({ field: 'meritPoints', label: 'ดวงบุญ', value: before });
      sets.push('merit_points = ?');
      args.push(body.meritPoints);
      changed.push(`ดวงบุญ ${before} → ${body.meritPoints}`);
    }
    if (body.hidden !== undefined) {
      if (typeof body.hidden !== 'boolean') return fail(c, 400, BAD);
      if (body.hidden !== Boolean(mission.hidden)) {
        mine.push({ field: 'hidden', label: 'การซ่อน', value: Boolean(mission.hidden) });
        sets.push('hidden = ?');
        args.push(body.hidden ? 1 : 0);
        changed.push(body.hidden ? 'ซ่อน' : 'เลิกซ่อน');
      }
    }
    const clash = edit.clash(mine);
    if (clash) return clash;
    if (sets.length > 0) {
      const saved = await batchUnlessTaken(db, [
        edit.log(mine),
        db.prepare(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`).bind(...args, id),
        audit(c, 'mission.edit', `${kind} ${id} ${mission.title.slice(0, 60)}: ${changed.join(', ')}`),
      ]);
      if (!saved) return null;
    }
    const [fresh, done, stop] = await Promise.all([
      load(),
      db.prepare(`SELECT COUNT(*) AS n FROM ${doneTable} WHERE ${doneColumn} = ? AND ${COUNTED}`).bind(id).first(),
      kind === 'daily' ? loadStop(db, num(mission.stop_id)) : null,
    ]);
    return c.json({ mission: { ...(stop ? { day: num(stop.day_number) } : {}), ...toMission(fresh, num(done.n), edit.version + (sets.length > 0 ? 1 : 0)) } });
  }

  app.delete(
    '/api/admin/missions/:kind/:id',
    guard(async (c, db) => {
      const kind = c.req.param('kind');
      const id = posInt(c.req.param('id'));
      const body = await readBody(c);
      if (!Object.hasOwn(MISSION_TABLES, kind) || body?.confirm !== true) return fail(c, 400, 'ต้องยืนยันก่อนลบภารกิจ');
      const [table, doneTable, doneColumn] = MISSION_TABLES[kind];
      const mission = id ? await db.prepare(`SELECT title FROM ${table} WHERE id = ?`).bind(id).first() : null;
      if (!mission) return fail(c, 404, 'ไม่พบภารกิจนี้');
      // ตรวจว่ายังไม่มีใครทำในคำสั่งเดียวกับที่ลบ ลบแล้วผลของคนที่ทำจะหายตาม
      const gone = await db.prepare(`DELETE FROM ${table} WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM ${doneTable} WHERE ${doneColumn} = ?1)`).bind(id).run();
      if (num(gone.meta.changes) === 0) {
        const done = await db.prepare(`SELECT COUNT(*) AS n FROM ${doneTable} WHERE ${doneColumn} = ?`).bind(id).first();
        return fail(c, 409, 'มีคนทำภารกิจนี้แล้ว จึงลบไม่ได้ ซ่อนไว้แทนได้ ผลของทุกคนยังอยู่ครบ', { done: num(done.n) });
      }
      await logAdminAction(c, 'mission.delete', `${kind} ${id} ${mission.title}`);
      return c.json({ ok: true });
    }),
  );

  // === บอร์ดและลานจากเพื่อน ===

  const POST_KEYS = "SELECT 'post' AS kind, id, created_at FROM joy_posts";
  const REPLY_KEYS = "SELECT 'reply' AS kind, id, created_at FROM joy_replies";
  const BOARD_KEYS = {
    all: `${POST_KEYS} UNION ALL ${REPLY_KEYS}`,
    image: `${POST_KEYS} WHERE image_url <> ''`,
    hidden: `${POST_KEYS} WHERE hidden_at IS NOT NULL UNION ALL ${REPLY_KEYS} WHERE hidden_at IS NOT NULL`,
  };

  async function loadBoard(db, keys) {
    const ids = { post: [], reply: [] };
    for (const k of keys) ids[k.kind].push(num(k.id));
    const none = [];
    const [posts, replies] = await Promise.all([
      ids.post.length === 0
        ? none
        : db
            .prepare(
              `SELECT p.id AS item_id, p.id AS post_id, p.activity_title, p.content, p.created_at, p.hidden_at, ${imageCols('p.image_url', 'img')},
                      v.id, v.display_name, v.team_name,
                      (SELECT COUNT(*) FROM joy_reactions r WHERE r.post_id = p.id) AS reactions,
                      (SELECT COUNT(*) FROM joy_replies r WHERE r.post_id = p.id) AS replies
               FROM joy_posts p JOIN volunteers v ON v.id = p.volunteer_id WHERE p.id IN (${marks(ids.post)})`,
            )
            .bind(...ids.post)
            .all()
            .then(rows),
      ids.reply.length === 0
        ? none
        : db
            .prepare(
              `SELECT r.id AS item_id, r.post_id, '' AS activity_title, r.content, r.created_at, r.hidden_at, v.id, v.display_name, v.team_name
               FROM joy_replies r JOIN volunteers v ON v.id = r.volunteer_id WHERE r.id IN (${marks(ids.reply)})`,
            )
            .bind(...ids.reply)
            .all()
            .then(rows),
    ]);
    const found = new Map([...posts.map((r) => [`post${num(r.item_id)}`, r]), ...replies.map((r) => [`reply${num(r.item_id)}`, r])]);
    return keys.flatMap(({ kind, id }) => {
      const r = found.get(`${kind}${num(id)}`);
      if (!r) return [];
      return [
        {
          id: num(id),
          kind,
          postId: num(r.post_id),
          volunteerId: r.id,
          displayName: r.display_name,
          team: r.team_name,
          activityTitle: r.activity_title || '',
          content: r.content,
          // รูปของโพสต์ที่ซ่อนเปิดได้เฉพาะคำขอที่มีรหัสผู้ดูแลใน header
          imageUrl: ownImage(r, 'img', r.hidden_at ? `/api/admin/board/${num(r.post_id)}/image` : `/api/img/joy/${num(r.post_id)}`),
          imageLocked: Boolean(r.hidden_at && num(r.img_own)),
          hidden: Boolean(r.hidden_at),
          createdAt: iso(r.created_at),
          reactions: num(r.reactions),
          replies: num(r.replies),
        },
      ];
    });
  }

  app.get(
    '/api/admin/board',
    guard(async (c, db) => {
      const filter = c.req.query('filter') || 'all';
      if (!Object.hasOwn(BOARD_KEYS, filter)) return fail(c, 400, 'ตัวกรองไม่ถูกต้อง');
      const count = await db.prepare(`SELECT COUNT(*) AS n FROM (${BOARD_KEYS[filter]})`).first();
      const { total, page, pages, offset } = paging(c, num(count.n), BOARD_PAGE);
      const { results } = await db.prepare(`${BOARD_KEYS[filter]} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`).bind(BOARD_PAGE, offset).all();
      return c.json({ total, page, pages, items: await loadBoard(db, results) });
    }),
  );

  app.get(
    '/api/admin/board/:id/image',
    guard(async (c, db) => {
      const id = posInt(c.req.param('id'));
      const row = id && (await db.prepare('SELECT image_url FROM joy_posts WHERE id = ?').bind(id).first());
      return imageAnswer(c, row?.image_url, 'no-store');
    }),
  );

  /** บอกว่าเป็นของใคร โพสต์ไหน โดยไม่คัดลอกข้อความในโพสต์ */
  const boardName = (item) =>
    item.kind === 'post'
      ? `โพสต์ #${item.id} "${item.activityTitle.slice(0, 40)}" ของ ${item.displayName.slice(0, 60)}`
      : `คำตอบ #${item.id} ในโพสต์ #${item.postId} ของ ${item.displayName.slice(0, 60)}`;

  app.patch(
    '/api/admin/board/:kind/:id',
    guard(async (c, db) => {
      const kind = c.req.param('kind');
      const id = posInt(c.req.param('id'));
      const body = await readBody(c);
      const table = { post: 'joy_posts', reply: 'joy_replies' }[kind];
      const reason = oneLine(body?.reason);
      if (!table || typeof body?.hidden !== 'boolean' || reason.length > 120) return fail(c, 400, BAD);
      const [item] = id ? await loadBoard(db, [{ kind, id }]) : [];
      if (!item) return fail(c, 404, kind === 'post' ? 'ไม่พบโพสต์นี้' : 'ไม่พบคำตอบนี้');
      if (item.hidden !== body.hidden) {
        await db.batch([
          db.prepare(`UPDATE ${table} SET hidden_at = ${body.hidden ? "datetime('now')" : 'NULL'} WHERE id = ?`).bind(id),
          audit(c, `${kind}.${body.hidden ? 'hide' : 'show'}`, `${boardName(item)}${reason ? `: ${reason}` : ''}`),
        ]);
      }
      return c.json({ item: (await loadBoard(db, [{ kind, id }]))[0] });
    }),
  );

  const SHARE_SELECT = `SELECT s.id, rs.day_number AS day, s.board, s.walks, s.sadhus, s.hidden
    FROM court_shares s LEFT JOIN route_stops rs ON rs.unlock_date = s.given_on AND rs.unlock_date <> ''`;
  /** ไม่มีชื่อหรือรหัสของผู้จัด: ทีมงานดูแลลาน ไม่ใช่ตัวคน */
  const toShare = (r) => ({
    id: r.id,
    day: r.day === null ? null : num(r.day),
    rows: r.board.match(new RegExp(`.{${MAKE_W}}`, 'g')),
    walks: num(r.walks),
    sadhus: num(r.sadhus),
    hidden: Boolean(r.hidden),
  });

  app.get(
    '/api/admin/court-shares',
    guard(async (c, db) => {
      const asked = c.req.query('day');
      const stop = asked ? await stopOfDay(db, posInt(asked)) : null;
      if (asked && !stop) return fail(c, 400, `เลือกวันที่ 1 ถึง ${LAST_DAY}`);
      const [where, args] = stop ? ['WHERE s.given_on = ?', [stop.unlock_date]] : ['', []];
      const count = await db.prepare(`SELECT COUNT(*) AS n FROM court_shares s ${where}`).bind(...args).first();
      const { total, page, pages, offset } = paging(c, num(count.n), BOARD_PAGE);
      const { results } = await db.prepare(`${SHARE_SELECT} ${where} ORDER BY s.given_on DESC, s.id LIMIT ? OFFSET ?`).bind(...args, BOARD_PAGE, offset).all();
      return c.json({ total, page, pages, items: results.map(toShare) });
    }),
  );

  app.patch(
    '/api/admin/court-shares/:id',
    guard(async (c, db) => {
      const id = c.req.param('id');
      const body = await readBody(c);
      if (typeof body?.hidden !== 'boolean') return fail(c, 400, BAD);
      const load = () => db.prepare(`${SHARE_SELECT} WHERE s.id = ?`).bind(id).first();
      const row = await load();
      if (!row) return fail(c, 404, 'ไม่พบลานนี้');
      if (Boolean(row.hidden) !== body.hidden) {
        await db.batch([
          db.prepare('UPDATE court_shares SET hidden = ? WHERE id = ?').bind(body.hidden ? 1 : 0, id),
          audit(c, body.hidden ? 'court_share.hide' : 'court_share.show', `ลาน ${id}`),
        ]);
      }
      return c.json({ item: toShare(await load()) });
    }),
  );

  // === ประกาศ ===

  const announcementState = (r, at) => (r.ends_at <= at ? 'ended' : r.starts_at > at ? 'scheduled' : 'running');

  /** ตรวจข้อความและเวลา คืน { error } หรือค่าที่พร้อมบันทึก */
  function readAnnouncement({ text: raw, tone, startsAt: from, endsAt: until }) {
    const text = oneLine(raw);
    if (!text || text.length > 160) return { error: 'ข้อความประกาศต้องไม่ว่าง และไม่เกิน 160 ตัวอักษร' };
    if (!['info', 'important'].includes(tone)) return { error: 'เลือกแบบของประกาศก่อน' };
    const at = now().toISOString();
    const startsAt = from ? parseTime(from) : at;
    const endsAt = parseTime(until);
    if (!startsAt || !endsAt) return { error: 'เวลาเริ่มหรือเวลาจบไม่ถูกต้อง' };
    if (endsAt <= startsAt || endsAt <= at) return { error: 'เวลาจบต้องอยู่หลังเวลาเริ่ม และยังมาไม่ถึง' };
    return { text, tone, startsAt, endsAt, at };
  }

  /** ประกาศข้อความเดียวกันที่ขึ้นทับช่วงเวลากัน: ถามก่อน ยืนยันแล้วทำได้ */
  async function sameAnnouncement(c, db, item, exceptId, confirmed) {
    const twin =
      !confirmed &&
      (await db
        .prepare('SELECT * FROM announcements WHERE removed_at IS NULL AND body = ? AND starts_at < ? AND ends_at > ? AND ends_at > ? AND id <> ? ORDER BY id DESC LIMIT 1')
        .bind(item.text, item.endsAt, item.startsAt, item.at, exceptId)
        .first());
    if (!twin) return null;
    const state = announcementState(twin, item.at);
    return fail(c, 409, `ข้อความเดียวกันนี้${state === 'running' ? 'กำลังขึ้นอยู่' : 'ตั้งเวลาไว้แล้ว'} ยืนยันถ้าต้องการลงซ้ำ`, {
      duplicate: { id: num(twin.id), text: twin.body, startsAt: twin.starts_at, endsAt: twin.ends_at, state },
    });
  }
  const addAnnouncement = (c, db, item) =>
    db
      .prepare('INSERT INTO announcements (body, tone, starts_at, ends_at, created_by) VALUES (?, ?, ?, ?, ?)')
      .bind(item.text, item.tone, item.startsAt, item.endsAt, c.get('admin').name);

  /** ประกาศเดียวกันที่คนนี้เพิ่งส่ง (ครั้งก่อนไม่ได้คำตอบ) เวลาจบต่างได้เท่าที่กดช้ากว่ากัน */
  const justAnnounced = async (c, db, { text, tone, endsAt }) => {
    const row = await db
      .prepare(`SELECT id, ends_at FROM announcements WHERE removed_at IS NULL AND body = ? AND tone = ? AND created_by = ? AND created_at > ${JUST_NOW} ORDER BY id DESC LIMIT 1`)
      .bind(text, tone, c.get('admin').name)
      .first();
    return row && Math.abs(Date.parse(row.ends_at) - Date.parse(endsAt)) < 15 * 60_000 ? num(row.id) : 0;
  };

  async function announcements(db) {
    const at = now().toISOString();
    const [live, stopped] = await db.batch([
      db.prepare('SELECT * FROM announcements WHERE removed_at IS NULL ORDER BY id DESC LIMIT 50'),
      db.prepare(
        `SELECT a.*, s.stopped_by, s.stopped_at FROM announcement_stops s JOIN announcements a ON a.id = s.announcement_id
         ORDER BY s.stopped_at DESC, a.id DESC LIMIT 30`,
      ),
    ]);
    const base = (r) => ({ id: num(r.id), text: r.body, tone: r.tone, startsAt: r.starts_at, endsAt: r.ends_at, createdBy: r.created_by });
    return {
      stopped: rows(stopped).map((r) => ({ ...base(r), state: 'stopped', stoppedBy: r.stopped_by, stoppedAt: r.stopped_at })),
      items: rows(live).map((r) => ({
        ...base(r),
        state: announcementState(r, at),
        active: r.starts_at <= at && r.ends_at > at,
      })),
    };
  }

  app.get('/api/admin/announcements', guard(async (c, db) => c.json(await announcements(db))));

  app.post(
    '/api/admin/announcements',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (!body) return fail(c, 400, BAD);
      const item = readAnnouncement(body);
      if (item.error) return fail(c, 400, item.error);
      const sent = again(c) && (await justAnnounced(c, db, item));
      if (sent) return c.json({ ...(await announcements(db)), id: sent });
      const twin = await sameAnnouncement(c, db, item, 0, body.confirm === true);
      if (twin) return twin;
      await db.batch([addAnnouncement(c, db, item), audit(c, 'announcement.create', item.text)]);
      return c.json(await announcements(db), 201);
    }),
  );

  app.patch(
    '/api/admin/announcements/:id',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (!body) return fail(c, 400, BAD);
      const id = posInt(c.req.param('id'));
      const old = id && (await db.prepare('SELECT * FROM announcements WHERE id = ?').bind(id).first());
      const row = old && !old.removed_at ? old : null;
      if (!row && old && again(c)) {
        const sent = await justAnnounced(c, db, { text: oneLine(body.text ?? old.body), tone: body.tone ?? old.tone, endsAt: body.endsAt ?? old.ends_at });
        if (sent) return c.json({ ...(await announcements(db)), id: sent });
      }
      if (!row) return fail(c, 404, 'ไม่พบประกาศนี้');
      const item = readAnnouncement({ text: body.text ?? row.body, tone: body.tone ?? row.tone, startsAt: body.startsAt ?? row.starts_at, endsAt: body.endsAt ?? row.ends_at });
      if (item.error) return fail(c, 400, item.error);
      const twin = await sameAnnouncement(c, db, item, id, body.confirm === true);
      if (twin) return twin;
      const changed = [
        ['ข้อความ', item.text !== row.body],
        ['แบบ', item.tone !== row.tone],
        ['เวลาเริ่ม', item.startsAt !== row.starts_at],
        ['เวลาจบ', item.endsAt !== row.ends_at],
      ].flatMap(([label, yes]) => (yes ? [label] : []));
      if (changed.length === 0) return c.json({ ...(await announcements(db)), id });
      const log = audit(c, 'announcement.edit', `${item.text}: ${changed.join(', ')}`);
      // ผู้เล่นที่ปิดประกาศไปแล้วจำด้วยเลขประกาศ ข้อความใหม่จึงต้องเป็นเลขใหม่
      if (item.text !== row.body && row.starts_at <= item.at) {
        const [saved] = await db.batch([addAnnouncement(c, db, item), db.prepare("UPDATE announcements SET removed_at = datetime('now') WHERE id = ?").bind(id), log]);
        return c.json({ ...(await announcements(db)), id: num(saved.meta.last_row_id) });
      }
      await db.batch([
        db.prepare('UPDATE announcements SET body = ?, tone = ?, starts_at = ?, ends_at = ? WHERE id = ?').bind(item.text, item.tone, item.startsAt, item.endsAt, id),
        log,
      ]);
      return c.json({ ...(await announcements(db)), id });
    }),
  );

  app.delete(
    '/api/admin/announcements/:id',
    guard(async (c, db) => {
      const id = posInt(c.req.param('id'));
      const row = id && (await db.prepare('SELECT body, ends_at, removed_at FROM announcements WHERE id = ?').bind(id).first());
      if (row?.removed_at && again(c)) return c.json(await announcements(db));
      if (!row || row.removed_at) return fail(c, 404, 'ไม่พบประกาศนี้');
      const at = now().toISOString();
      await db.batch([
        db.prepare("UPDATE announcements SET removed_at = datetime('now') WHERE id = ?").bind(id),
        // ที่หมดเวลาไปเองแล้วเป็นการเอาออกจากรายการ ไม่ใช่การหยุด
        ...(row.ends_at > at
          ? [db.prepare('INSERT OR IGNORE INTO announcement_stops (announcement_id, stopped_by, stopped_at) VALUES (?, ?, ?)').bind(id, c.get('admin').name, at)]
          : []),
        audit(c, 'announcement.remove', row.body),
      ]);
      return c.json(await announcements(db));
    }),
  );

  // === สวิตช์ลานแสง ===

  app.get('/api/admin/settings', guard(async (c, db) => c.json(await loadSwitches(db))));

  app.patch(
    '/api/admin/settings',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (!body || Object.keys(body).length === 0 || !Object.keys(body).every((key) => Object.hasOwn(SWITCHES, key))) return fail(c, 400, BAD);
      const current = await loadSwitches(db);
      const statements = [];
      for (const [key, wanted] of Object.entries(body)) {
        const old = current[key];
        const on = wanted?.on ?? old.on;
        const line = wanted?.line === undefined ? old.line : oneLine(wanted.line);
        if (typeof on !== 'boolean' || (wanted?.line !== undefined && typeof wanted.line !== 'string')) return fail(c, 400, BAD);
        if (line.length > 160) return fail(c, 400, 'ข้อความถึงผู้เล่นต้องไม่เกิน 160 ตัวอักษร');
        if (on === old.on && line === old.line) continue;
        const what = [on === old.on ? '' : on ? 'เปิด' : 'ปิด', line === old.line ? '' : `ข้อความ "${line || SWITCHES[key].line}"`].filter(Boolean).join(', ');
        statements.push(
          db
            .prepare(
              `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
               ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
            )
            .bind(key, JSON.stringify({ on, line }), c.get('admin').name, now().toISOString()),
          audit(c, 'settings.edit', `${SWITCHES[key].name}: ${what}`),
        );
      }
      if (statements.length > 0) await db.batch(statements);
      return c.json(await loadSwitches(db));
    }),
  );

  // === ส่งออก ===

  const SOURCE_LABEL = { vpeace_verified: 'ระบบ V-PEACE เดิม (ยืนยันแล้ว)', self_registered: 'ลงทะเบียนใหม่ (รอนำเข้า V-PEACE)' };
  const METHOD_LABEL = { qr: 'สแกน QR', daily_code: 'กรอกรหัส', tap: 'กดเช็กอิน', organizer: 'ผู้ดูแลเพิ่มให้' };

  app.get(
    '/api/admin/export',
    guard(async (c, db) => {
      const kind = c.req.query('kind');
      const codeCell = (code) => (isOwner(c) ? `#${code}` : maskCode(code));
      let stop = null;
      if (kind === 'day' || kind === 'departments') {
        const asked = c.req.query('day');
        stop = asked ? await stopOfDay(db, posInt(asked)) : todayStop(await loadStops(db), getTodayDate()).stop;
        if (!stop) return fail(c, 400, `เลือกวันที่ 1 ถึง ${LAST_DAY}`);
      }
      const day = stop ? num(stop.day_number) : 0;
      let name;
      let head;
      let lines;
      if (kind === 'members') {
        const filter = c.req.query('filter') || 'all';
        if (!['all', 'self', 'verified'].includes(filter)) return fail(c, 400, 'ตัวกรองไม่ถูกต้อง');
        const [people, days, daily, track, merit] = (
          await db.batch([
            db.prepare(
              `SELECT v.id, v.display_name, v.first_name, v.last_name, v.nickname, v.team_name, v.member_code, v.member_level, v.registration_source
               FROM volunteers v WHERE ${FILTERS[filter]} ORDER BY v.registration_source, v.team_name, v.display_name`,
            ),
            db.prepare('SELECT volunteer_id AS id, COUNT(*) AS n FROM daily_checkins GROUP BY volunteer_id'),
            db.prepare('SELECT volunteer_id AS id, COUNT(*) AS n FROM daily_mission_completions GROUP BY volunteer_id'),
            db.prepare('SELECT volunteer_id AS id, COUNT(*) AS n FROM mission_completions GROUP BY volunteer_id'),
            db.prepare(`SELECT volunteer_id AS id, merit AS n FROM (${pointsSql()})`),
          ])
        ).map(rows);
        const of = (list) => {
          const map = new Map(list.map((r) => [r.id, num(r.n)]));
          return (id) => map.get(id) ?? 0;
        };
        const [daysOf, dailyOf, trackOf, meritOf] = [days, daily, track, merit].map(of);
        name = `members${filter === 'all' ? '' : `-${filter}`}`;
        head = ['รหัสสมาชิก V-PEACE', 'สถานะฐานข้อมูล', 'ชื่อจริง', 'นามสกุล/ฉายา', 'ชื่อเล่น', 'ชื่อเต็มแสดงผล', 'แผนก', 'ระดับ', 'จำนวนวันที่เช็กอิน', 'จำนวนภารกิจที่ผ่าน', 'ดวงบุญรวม', 'ยศอาสา'];
        lines = people.map((p) => [
          p.member_code ? codeCell(p.member_code) : '(ยังไม่มีรหัส)', SOURCE_LABEL[p.registration_source] ?? SOURCE_LABEL.self_registered,
          p.first_name, p.last_name, p.nickname, p.display_name, p.team_name, p.member_level,
          daysOf(p.id), dailyOf(p.id) + trackOf(p.id), meritOf(p.id), computeRank(meritOf(p.id)).title,
        ]);
      } else if (kind === 'day') {
        const { results } = await db
          .prepare(
            `SELECT v.display_name, v.team_name, v.member_code, dc.method, dc.checked_in_at, COALESCE(d.n, 0) AS done
             FROM daily_checkins dc JOIN volunteers v ON v.id = dc.volunteer_id
             LEFT JOIN (SELECT volunteer_id, COUNT(*) AS n FROM daily_mission_completions
                        WHERE daily_mission_id IN (SELECT id FROM daily_missions WHERE stop_id = ?1) GROUP BY volunteer_id) d ON d.volunteer_id = dc.volunteer_id
             WHERE dc.stop_id = ?1 AND ${NORMAL} ORDER BY v.team_name, v.display_name`,
          )
          .bind(stop.id)
          .all();
        name = `day-${day}`;
        head = ['วันที่', 'ชื่อ', 'แผนก', 'รหัสสมาชิก V-PEACE', 'วิธีเช็กอิน', 'เวลาที่กดเช็กอิน (เวลาไทย)', 'ภารกิจของวันนี้ที่ทำแล้ว'];
        lines = results.map((r) => [day, r.display_name, r.team_name, r.member_code ? codeCell(r.member_code) : '', METHOD_LABEL[r.method] ?? r.method, thaiTime(r.checked_in_at), num(r.done)]);
      } else if (kind === 'departments') {
        const { results } = await db.prepare(DEPARTMENTS_SQL).bind(stop.id).all();
        name = `departments-day-${day}`;
        head = ['แผนก', 'สมาชิกที่ยืนยันแล้ว', `เช็กอินวันที่ ${day}`, 'ดวงบุญรวมถึงตอนนี้'];
        lines = results.map(toDepartment).map((d) => [d.name, d.members, d.checkedIn, d.merit]);
      } else {
        return fail(c, 400, 'เลือกไฟล์ที่จะส่งออกก่อน');
      }
      await logAdminAction(c, 'export.csv', `${name} (${lines.length} แถว)`);
      return csvFile(`dhammayatra-${name}`, head, lines);
    }),
  );

  return { logAdminAction };
}
