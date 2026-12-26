/**
 * แจ้งเรื่อง / เสนอแนะ: ผู้ใช้แจ้งเรื่องแอปและกิจกรรม อสม. ทีมงานอ่าน เปลี่ยนสถานะ และตอบ
 * - แอปนี้ไม่มีระบบเข้าสู่ระบบ และ volunteerId เห็นได้ในกระดานรายชื่อ จึงใช้อ่านเรื่องไม่ได้เลย
 *   ต้องมี "ใบรับ" (สุ่ม 256 บิตจากเครื่องผู้แจ้ง) เซิร์ฟเวอร์เก็บแค่ hash
 * - ใบรับเป็นกุญแจกันส่งซ้ำด้วย ส่งใบเดิมกี่ครั้งก็ได้เรื่องเดียว
 * - ไม่มีดวงบุญ และไม่เขียนข้อความของผู้แจ้งลง log หรือ admin_audit
 */
import { escapeCsvCell } from './ranks.mjs';

const KINDS = { app: ['broken', 'hard', 'wish'], activity: ['new', 'improve', 'praise'] };
const STATUSES = ['received', 'doing', 'done', 'later'];
/** ข้อมูลประกอบที่รับได้มีแค่นี้ อย่างอื่นที่ส่งมาถูกทิ้ง */
const CONTEXT_KEYS = ['screen', 'day', 'version', 'size', 'browser'];

const LAST_DAY = 31;
const MAX_TEXT = 1000;
const MAX_REQUEST = 24_000;
const PER_DEVICE = 8;
const PER_NAME = 8;
const MAX_RECEIPTS = 30;
const PAGE = 20;
const MAX_EXPORT = 5000;

const RECEIPT_RE = /^[0-9a-f]{64}$/;
const DEVICE_RE = /^[0-9a-f-]{32,64}$/;

const AREA_LABEL = { app: 'แอปนี้', activity: 'กิจกรรม อสม.' };
const KIND_LABEL = {
  broken: 'ใช้ไม่ได้ / มีปัญหา',
  hard: 'ใช้ยาก',
  wish: 'อยากให้มี',
  new: 'เสนอกิจกรรมใหม่',
  improve: 'อยากให้ปรับปรุง',
  praise: 'ชื่นชม / ขอบคุณ',
};
const STATUS_LABEL = { received: 'รับเรื่องแล้ว', doing: 'กำลังดูแล', done: 'เรียบร้อยแล้ว', later: 'เก็บไว้พิจารณา' };

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** ตัดอักขระควบคุมออก เหลือขึ้นบรรทัดใหม่ */
const clean = (value) =>
  typeof value === 'string'
    ? value
        .replace(/\r\n?/g, '\n')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .trim()
    : '';

const isDay = (value) => Number.isInteger(value) && value >= 1 && value <= LAST_DAY;

/** SQLite เก็บเวลา UTC แบบไม่มีเขตเวลา ส่งออกให้ชัดว่าเป็น UTC */
const iso = (value) => (value ? `${String(value).replace(' ', 'T')}Z` : null);

function readContext(value) {
  if (!value || typeof value !== 'object') return '';
  const kept = {};
  for (const key of CONTEXT_KEYS) {
    const text = clean(String(value[key] ?? '')).slice(0, 80);
    if (text) kept[key] = text;
  }
  return Object.keys(kept).length > 0 ? JSON.stringify(kept) : '';
}

/** กันสูตรในโปรแกรมตาราง: ช่องที่ขึ้นต้นด้วยเครื่องหมายสูตรถูกเติม ' ไว้หน้า */
export function csvText(value) {
  const text = String(value ?? '');
  return escapeCsvCell(/^\s*[=+\-@＝＋－＠|%]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text);
}

/** เวลาในฐานข้อมูลเป็น UTC (มี T หรือไม่มีก็ได้) ไฟล์ที่ส่งออกใช้เวลาไทย */
export function thaiTime(value) {
  const text = String(value ?? '').replace(' ', 'T');
  const at = new Date(text.endsWith('Z') ? text : `${text}Z`);
  return Number.isNaN(at.getTime()) ? '' : new Date(at.getTime() + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
}

/**
 * @param {import('hono').Hono} app
 * @param {{ getDb: (c: any) => any, getTodayDate: () => string, logAdminAction: (c: any, action: string, target?: string) => Promise<void> }} deps
 */
export function registerFeedbackRoutes(app, { getDb, getTodayDate, logAdminAction }) {
  /** ฐานข้อมูลสะดุด: ตอบกลาง ๆ และ log แค่ชนิดของปัญหา ไม่มีข้อความของผู้แจ้ง */
  const guard = (handler) => async (c) => {
    try {
      return await handler(c);
    } catch (err) {
      console.error('feedback:', c.req.method, err?.name ?? 'Error');
      return c.json({ error: 'ระบบขัดข้องชั่วคราว ลองอีกครั้งนะ' }, 500);
    }
  };

  async function readBody(c) {
    const raw = await c.req.text();
    if (raw.length > MAX_REQUEST) return null;
    try {
      const body = JSON.parse(raw);
      return body && typeof body === 'object' ? body : null;
    } catch {
      return null;
    }
  }

  /** นับเพิ่มหนึ่งถ้ายังไม่เต็ม ตรวจและนับในคำสั่งเดียว ส่งพร้อมกันหลายครั้งก็ไม่เกิน */
  async function take(db, day, key, max) {
    const res = await db
      .prepare(
        `INSERT INTO feedback_quota (day, key_hash, sent) VALUES (?1, ?2, 1)
         ON CONFLICT (day, key_hash) DO UPDATE SET sent = sent + 1 WHERE sent < ?3`,
      )
      .bind(day, key, max)
      .run();
    return Number(res.meta?.changes ?? 0) > 0;
  }
  const giveBack = (db, day, key) =>
    db.prepare('UPDATE feedback_quota SET sent = sent - 1 WHERE day = ? AND key_hash = ? AND sent > 0').bind(day, key).run();

  app.post(
    '/api/feedback',
    guard(async (c) => {
      const body = await readBody(c);
      const receipt = body?.receipt;
      const device = body?.device;
      if (typeof receipt !== 'string' || !RECEIPT_RE.test(receipt) || typeof device !== 'string' || !DEVICE_RE.test(device)) {
        return c.json({ error: 'ส่งเรื่องไม่สำเร็จ ลองอีกครั้งนะ' }, 400);
      }
      if (!Object.hasOwn(KINDS, body.area) || !KINDS[body.area].includes(body.kind)) {
        return c.json({ error: 'เลือกก่อนว่าเป็นเรื่องอะไร' }, 400);
      }
      const text = clean(body.text);
      if (!text && body.kind !== 'praise') return c.json({ error: 'เล่าให้ทีมงานฟังสักนิดนะ' }, 400);
      if (text.length > MAX_TEXT) return c.json({ error: `ข้อความยาวเกินไป ขอไม่เกิน ${MAX_TEXT} ตัวอักษร` }, 400);

      const db = getDb(c);
      const receiptHash = await sha256Hex(receipt);
      const known = await db.prepare('SELECT 1 AS yes FROM feedback_reports WHERE receipt_hash = ?').bind(receiptHash).first();
      if (known) return c.json({ ok: true });

      // ชื่อถูกใช้เฉพาะตอนผู้แจ้งขอให้ติดต่อกลับ
      let contactId = null;
      if (body.contactId !== undefined && body.contactId !== null) {
        const row =
          typeof body.contactId === 'string'
            ? await db.prepare('SELECT id FROM volunteers WHERE id = ?').bind(body.contactId).first()
            : null;
        if (!row) return c.json({ error: 'ไม่พบชื่อของคุณ ลองปิด "ให้ทีมงานติดต่อกลับ" แล้วส่งอีกครั้ง' }, 404);
        contactId = row.id;
      }

      const today = getTodayDate();
      await db.prepare('DELETE FROM feedback_quota WHERE day < ?').bind(today).run();
      const deviceKey = await sha256Hex(`${today}|device|${device}`);
      const nameKey = contactId ? await sha256Hex(`${today}|name|${contactId}`) : null;
      if (!(await take(db, today, deviceKey, PER_DEVICE))) {
        return c.json({ error: 'วันนี้ส่งมาหลายเรื่องแล้ว ขอบคุณมาก พรุ่งนี้ส่งเรื่องนี้ได้อีก' }, 429);
      }
      if (nameKey && !(await take(db, today, nameKey, PER_NAME))) {
        await giveBack(db, today, deviceKey);
        return c.json({ error: 'วันนี้ส่งแบบให้ติดต่อกลับครบแล้ว ปิด "ให้ทีมงานติดต่อกลับ" แล้วส่งได้เลย' }, 429);
      }

      const saved = await db
        .prepare(
          `INSERT OR IGNORE INTO feedback_reports (receipt_hash, area, kind, body, day_number, context_json, contact_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          receiptHash,
          body.area,
          body.kind,
          text,
          body.area === 'activity' && isDay(body.day) ? body.day : null,
          body.area === 'app' ? readContext(body.context) : '',
          contactId,
        )
        .run();
      if (Number(saved.meta?.changes ?? 0) === 0) {
        // อีกคำขอของใบรับเดียวกันถึงก่อน
        await giveBack(db, today, deviceKey);
        if (nameKey) await giveBack(db, today, nameKey);
      }
      return c.json({ ok: true });
    }),
  );

  /** เรื่องของเครื่องนี้: ส่งใบรับมาในเนื้อคำขอ ไม่อยู่ใน URL ใบที่ไม่รู้จักถูกข้ามเฉย ๆ */
  app.post(
    '/api/feedback/mine',
    guard(async (c) => {
      const body = await readBody(c);
      if (!Array.isArray(body?.receipts)) return c.json({ error: 'เปิดเรื่องที่เคยแจ้งไม่สำเร็จ' }, 400);
      const receipts = body.receipts.filter((r) => typeof r === 'string' && RECEIPT_RE.test(r)).slice(0, MAX_RECEIPTS);
      if (receipts.length === 0) return c.json({ items: [] });
      const hashes = await Promise.all(receipts.map(sha256Hex));
      const { results } = await getDb(c)
        .prepare(
          `SELECT receipt_hash, area, kind, body, day_number, status, reply, replied_at, created_at, contact_id IS NOT NULL AS contact
           FROM feedback_reports WHERE receipt_hash IN (${hashes.map(() => '?').join(',')}) ORDER BY id DESC`,
        )
        .bind(...hashes)
        .all();
      return c.json({
        items: results.map((r) => ({
          receipt: receipts[hashes.indexOf(r.receipt_hash)],
          area: r.area,
          kind: r.kind,
          text: r.body,
          day: r.day_number === null ? null : Number(r.day_number),
          status: r.status,
          reply: r.reply,
          repliedAt: iso(r.replied_at),
          createdAt: iso(r.created_at),
          contact: Boolean(r.contact),
        })),
      });
    }),
  );

  // === ฝั่งทีมงาน (ผ่านด่านรหัสผู้จัดงานใน app.mjs แล้ว ทั้ง owner และ staff) ===

  const ADMIN_SELECT = `
    SELECT f.id, f.area, f.kind, f.body, f.day_number, f.context_json, f.status, f.reply, f.replied_at,
           f.internal_note, f.same_as, f.read_at, f.created_at,
           f.contact_id IS NOT NULL AS contact, v.display_name, v.team_name,
           (SELECT COUNT(*) FROM feedback_reports d WHERE d.same_as = f.id) AS same_count
    FROM feedback_reports f LEFT JOIN volunteers v ON v.id = f.contact_id`;

  const toItem = (r) => ({
    id: Number(r.id),
    area: r.area,
    kind: r.kind,
    text: r.body,
    day: r.day_number === null ? null : Number(r.day_number),
    context: r.context_json ? JSON.parse(r.context_json) : null,
    contact: r.contact ? { name: r.display_name ?? '', team: r.team_name ?? '' } : null,
    status: r.status,
    reply: r.reply,
    repliedAt: iso(r.replied_at),
    note: r.internal_note,
    sameAs: r.same_as === null ? null : Number(r.same_as),
    sameCount: Number(r.same_count),
    unread: r.read_at === null,
    createdAt: iso(r.created_at),
  });

  function filters(c) {
    const where = [];
    const args = [];
    const area = c.req.query('area');
    const status = c.req.query('status');
    if (Object.hasOwn(KINDS, area ?? '')) {
      where.push('f.area = ?');
      args.push(area);
    }
    if (STATUSES.includes(status)) {
      where.push('f.status = ?');
      args.push(status);
    }
    return { where, args };
  }
  const whereSql = (where) => (where.length > 0 ? `WHERE ${where.join(' AND ')}` : '');

  app.get(
    '/api/admin/feedback',
    guard(async (c) => {
      const db = getDb(c);
      const { where, args } = filters(c);
      const before = Number(c.req.query('before'));
      if (Number.isInteger(before) && before > 0) {
        where.push('f.id < ?');
        args.push(before);
      }
      const [{ results }, unread] = await Promise.all([
        db.prepare(`${ADMIN_SELECT} ${whereSql(where)} ORDER BY f.id DESC LIMIT ?`).bind(...args, PAGE + 1).all(),
        db.prepare('SELECT COUNT(*) AS cnt FROM feedback_reports WHERE read_at IS NULL').first(),
      ]);
      return c.json({
        items: results.slice(0, PAGE).map(toItem),
        more: results.length > PAGE,
        unread: Number(unread?.cnt ?? 0),
      });
    }),
  );

  app.get(
    '/api/admin/feedback.csv',
    guard(async (c) => {
      const { where, args } = filters(c);
      const { results } = await getDb(c)
        .prepare(`${ADMIN_SELECT} ${whereSql(where)} ORDER BY f.id DESC LIMIT ?`)
        .bind(...args, MAX_EXPORT)
        .all();
      const head = ['เลขที่', 'วันที่แจ้ง (เวลาไทย)', 'เรื่องของ', 'ประเภท', 'วันของกิจกรรม', 'ข้อความ', 'สถานะ', 'คำตอบ', 'บันทึกภายใน (ผู้แจ้งไม่เห็น)', 'เรื่องเดียวกับเลขที่', 'ขอให้ติดต่อกลับ', 'แผนก', 'ข้อมูลประกอบ'];
      const lines = results.map((r) =>
        [
          r.id, thaiTime(r.created_at), AREA_LABEL[r.area], KIND_LABEL[r.kind], r.day_number, r.body, STATUS_LABEL[r.status], r.reply, r.internal_note, r.same_as, r.display_name, r.team_name,
          r.context_json ? Object.entries(JSON.parse(r.context_json)).map(([k, v]) => `${k}: ${v}`).join(' | ') : '',
        ]
          .map(csvText)
          .join(','),
      );
      await logAdminAction(c, 'feedback.export', `${results.length} แถว`);
      return new Response(`\uFEFF${[head.map(csvText).join(','), ...lines].join('\r\n')}`, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="dhammayatra-feedback.csv"',
          'Cache-Control': 'no-store',
        },
      });
    }),
  );

  /** แก้เฉพาะช่องที่ส่งมา ผู้ดูแลสองคนเปิดเรื่องเดียวกันจึงไม่ทับช่องที่ตัวเองไม่ได้แก้ */
  app.patch(
    '/api/admin/feedback/:id',
    guard(async (c) => {
      const db = getDb(c);
      const id = Number(c.req.param('id'));
      const body = await readBody(c);
      if (!Number.isInteger(id) || id < 1 || !body) return c.json({ error: 'ข้อมูลที่ส่งมาไม่ถูกต้อง' }, 400);
      const load = () => db.prepare(`${ADMIN_SELECT} WHERE f.id = ?`).bind(id).first();
      const row = await load();
      if (!row) return c.json({ error: 'ไม่พบเรื่องนี้' }, 404);

      const sets = [];
      const args = [];
      const logs = [];
      if (body.status !== undefined) {
        if (!STATUSES.includes(body.status)) return c.json({ error: 'สถานะไม่ถูกต้อง' }, 400);
        if (body.status !== row.status) {
          sets.push('status = ?');
          args.push(body.status);
          logs.push(['feedback.status', `#${id} ${STATUS_LABEL[row.status]} → ${STATUS_LABEL[body.status]}`]);
        }
      }
      for (const [key, column, action] of [
        ['reply', 'reply', 'feedback.reply'],
        ['note', 'internal_note', 'feedback.note'],
      ]) {
        if (body[key] === undefined) continue;
        if (typeof body[key] !== 'string') return c.json({ error: 'ข้อมูลที่ส่งมาไม่ถูกต้อง' }, 400);
        const text = clean(body[key]);
        if (text.length > MAX_TEXT) return c.json({ error: `ข้อความยาวเกินไป ขอไม่เกิน ${MAX_TEXT} ตัวอักษร` }, 400);
        if (text === row[column]) continue;
        sets.push(`${column} = ?`);
        args.push(text);
        if (key === 'reply') sets.push(text ? "replied_at = strftime('%Y-%m-%d %H:%M:%f', 'now')" : 'replied_at = NULL');
        logs.push([action, `#${id}`]);
      }
      let root = null;
      if (body.sameAs !== undefined) {
        if (body.sameAs !== null) {
          const target = Number.isInteger(body.sameAs)
            ? await db.prepare('SELECT id, same_as FROM feedback_reports WHERE id = ?').bind(body.sameAs).first()
            : null;
          if (!target) return c.json({ error: 'ไม่พบเลขที่เรื่องนั้น' }, 404);
          // ชี้ไปที่เรื่องหลักเสมอ ไม่ต่อกันเป็นทอด
          root = Number(target.same_as ?? target.id);
          if (root === id) return c.json({ error: 'เรื่องนี้เป็นเรื่องหลักของเลขที่นั้นอยู่แล้ว' }, 409);
        }
        if (root !== (row.same_as === null ? null : Number(row.same_as))) {
          sets.push('same_as = ?');
          args.push(root);
          logs.push(['feedback.same', root ? `#${id} = #${root}` : `#${id}`]);
        }
      }
      if (row.read_at === null) sets.push("read_at = datetime('now')");

      if (sets.length > 0) {
        await db.prepare(`UPDATE feedback_reports SET ${sets.join(', ')} WHERE id = ?`).bind(...args, id).run();
        if (root) await db.prepare('UPDATE feedback_reports SET same_as = ? WHERE same_as = ?').bind(root, id).run();
      }
      for (const [action, target] of logs) await logAdminAction(c, action, target);
      return c.json({ item: toItem(await load()) });
    }),
  );
}
