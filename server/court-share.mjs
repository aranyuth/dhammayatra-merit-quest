/**
 * จัดลานให้เพื่อน (V3): รับลานที่ผู้เล่นจัด แจกให้คนอื่นเดิน และนับจำนวนคนเดินกับสาธุจริง
 * - ไม่มีข้อความจากผู้เล่น ไม่มีดวงบุญ ไม่มีอันดับ
 * - ไม่บอกว่าใครจัดลานไหน: volunteerId เห็นได้ในกระดานรายชื่อ จึงถือว่าใครก็ถามแทนกันได้
 *   ผังและยอดของลานที่ให้ไปจึงเปิดด้วยใบรับที่เครื่องคนจัดสุ่มเองเท่านั้น (เก็บแต่ค่าแฮช) ไม่เปิดด้วย volunteerId
 */
import { loadFeatures } from './settings.mjs';
import { judge } from '../src/game/engine/rules.ts';
import {
  FLOWERS, GLOW_FROM, MAKE_FROM_DAY, MAKE_H, MAKE_W, VEIL_FROM, WALKS_PER_DAY, dayNeeded, petalsFor, rowsOk, toLevel, tooEasy, weigh,
} from '../src/game/make/court.ts';

const LAST_DAY = 31;
const MAX_PATH = 31;
/** ลานที่หยิบมาเลือกต่อครั้ง: มากพอให้คนที่มาพร้อมกันได้ลานต่างกัน */
const PICK_FROM = 48;

const isIntList = (value) => Array.isArray(value) && value.length <= MAX_PATH && value.every(Number.isInteger);
const parsePlay = (play) =>
  isIntList(play?.path) && play.path.length > 0 && isIntList(play.stills) ? { path: play.path, stills: play.stills, spares: [] } : null;
const RECEIPT = /^[A-Za-z0-9-]{20,64}$/;
/** คนหนึ่งให้ได้วันละลาน 28 วันในเดือน จึงมีใบรับไม่เกินเท่านี้ (และไม่เกินจำนวนตัวแปรต่อคำสั่งของ D1) */
const MAX_RECEIPTS = 40;
const CELLS = MAKE_W * MAKE_H;
const text = (value) => (typeof value === 'string' ? value.trim() : '');

const rowsOf = (board) => board.match(new RegExp(`.{${MAKE_W}}`, 'g'));

async function hashOf(receipt) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(receipt));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** ช่องที่เพื่อนเดินบ่อย 0-3 เทียบกับช่องที่บ่อยสุด ช่องที่เดินคนเดียวไม่บอก (S กับ G ทุกคนผ่านอยู่แล้ว ไม่นับ) */
function glowOf(board, t) {
  const n = Array.from({ length: CELLS }, (_, i) => ('SG'.includes(board[i]) ? 0 : Number(t[`c${i}`])));
  const top = Math.max(...n);
  return n.map((k) => (k < 2 ? 0 : Math.max(1, Math.round((3 * k) / top))));
}

/** หมอกคลุมทั้งลานเก็บไว้กับทางของคนจัด */
const readProof = (json) => {
  const { veil, ...solution } = JSON.parse(json);
  return { solution, veil: veil === true };
};

const weightOf = (row) => {
  const { solution, veil } = readProof(row.proof_json);
  return weigh(rowsOf(row.board), solution, veil);
};

/**
 * เลือกลานให้คละกัน: ลานที่คนเดินน้อยได้ก่อนเสมอ ในกลุ่มนั้นสลับลานสบายกับลานชวนคิด ผังเหมือนกันให้แค่ลานเดียว
 * had = จำนวนที่ได้ไปแล้ววันนี้ ลานถัดไปจึงสลับต่อจากเดิม
 */
function choose(list, room, had, volunteerId) {
  const seen = new Set();
  const pool = list
    .sort((a, b) => Number(a.walks) - Number(b.walks) || mix(volunteerId + a.id) - mix(volunteerId + b.id))
    .filter((s) => !seen.has(s.board) && seen.add(s.board));
  if (pool.length <= room) return pool.sort((a, b) => a.weight - b.weight);
  const near = pool.filter((s) => Number(s.walks) <= Number(pool[room - 1].walks)).sort((a, b) => a.weight - b.weight);
  const half = Math.floor(near.length / 2);
  const fresh = (a, b) => Number(a.walks) - Number(b.walks) || mix(volunteerId + a.id) - mix(volunteerId + b.id);
  const sides = [near.slice(0, half).sort(fresh), near.slice(half).sort(fresh)];
  const picks = [];
  for (let i = had; picks.length < room; i += 1) {
    const next = sides[i % 2].shift() ?? sides[(i + 1) % 2].shift();
    if (!next) break;
    picks.push(next);
  }
  return picks;
}

/** ลำดับคงที่ต่อคู่ (คน, ลาน): คนละคนได้เรียงต่างกัน โดยไม่ต้องสุ่ม */
function mix(a) {
  let h = 2166136261;
  for (let i = 0; i < a.length; i += 1) h = Math.imul(h ^ a.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * @param {import('hono').Hono} app
 * @param {{ getDb: (c: any) => any, getTodayDate: () => string, gameLab: (c: any) => boolean }} deps
 */
export function registerCourtShareRoutes(app, { getDb, getTodayDate, gameLab }) {
  const findVolunteer = (db, id) => db.prepare('SELECT id FROM volunteers WHERE id = ?').bind(id).first();

  /** วันที่ถึงแล้ว: โหมดทดลองใช้วันที่เลือกดู (ไม่เลือก = เปิดครบ) */
  async function openDay(c, db, labDay) {
    if (gameLab(c)) {
      const day = Number(labDay);
      return Number.isInteger(day) && day >= 1 && day <= LAST_DAY ? day : LAST_DAY;
    }
    const row = await db
      .prepare("SELECT MAX(day_number) AS day FROM route_stops WHERE unlock_date <> '' AND unlock_date <= ?")
      .bind(getTodayDate())
      .first();
    return Math.max(1, Math.min(LAST_DAY, Number(row?.day ?? 1)));
  }

  /**
   * ลานที่คนนี้ยังไม่ได้เดินหรือข้าม เรียงจากคนเดินน้อยที่สุด
   * ผังที่เหมือนลานที่ตัวเองจัดหรือเคยเดินแล้วก็ไม่นับ (หลายคนเริ่มจากแบบเดียวกัน ผังจึงซ้ำกันได้)
   */
  const unseen = async (db, volunteerId, day, limit) =>
    (
      await db
        .prepare(
          `SELECT s.id, s.walks, s.board, s.proof_json FROM court_shares s
           WHERE s.hidden = 0 AND s.author_id <> ? AND s.from_day <= ?
             AND NOT EXISTS (
               SELECT 1 FROM court_share_walks w
               WHERE w.volunteer_id = ? AND w.share_id = s.id AND (w.status <> 'drawn' OR w.drawn_on = ?))
             AND NOT EXISTS (
               SELECT 1 FROM court_share_walks w JOIN court_shares o ON o.id = w.share_id
               WHERE w.volunteer_id = ? AND (w.status <> 'drawn' OR w.drawn_on = ?) AND o.board = s.board)
             AND NOT EXISTS (SELECT 1 FROM court_shares o WHERE o.author_id = ? AND o.board = s.board)
           ORDER BY s.walks, s.created_at LIMIT ?`,
        )
        .bind(volunteerId, day, volunteerId, getTodayDate(), volunteerId, getTodayDate(), volunteerId, limit)
        .all()
    ).results;

  /** ลานที่ได้รับวันนี้ทั้งหมด รวมที่เดินหรือข้ามแล้ว (ไม่เกิน 3) */
  const drawnToday = async (db, volunteerId) =>
    (
      await db
        .prepare(
          `SELECT s.id, s.board, s.petals, s.proof_json, s.hidden, w.status
           FROM court_share_walks w JOIN court_shares s ON s.id = w.share_id
           WHERE w.volunteer_id = ? AND w.drawn_on = ? ORDER BY w.created_at, w.share_id`,
        )
        .bind(volunteerId, getTodayDate())
        .all()
    ).results;

  const stillToWalk = (rows) => rows.filter((r) => r.status === 'drawn' && !Number(r.hidden));

  /** นับใหม่จากรายการจริงทุกครั้ง ยอดจึงไม่คลาดแม้คำขอก่อนหน้าขาดกลางทาง */
  const recount = (db, courtId) =>
    db
      .prepare(
        `UPDATE court_shares SET
           walks = (SELECT COUNT(*) FROM court_share_walks WHERE share_id = ?1 AND status = 'walked'),
           sadhus = (SELECT COUNT(*) FROM court_share_walks WHERE share_id = ?1 AND status = 'walked' AND sadhu = 1)
         WHERE id = ?1`,
      )
      .bind(courtId)
      .run();

  /** เจ้าของงานปิดการให้ลานไว้: ให้และรับลานใหม่ไม่ได้ ลานที่รับไปแล้วเดินและฝากดอกไม้ได้ตามเดิม */
  async function pausedLine(db) {
    const { courtShare } = await loadFeatures(db);
    return courtShare.on ? null : courtShare.line;
  }

  const NOT_YOURS = { error: 'ไม่พบลานนี้ในลานที่คุณได้รับ' };

  app.get('/api/court/share', async (c) => {
    const db = getDb(c);
    const volunteerId = text(c.req.query('volunteerId'));
    if (!volunteerId) return c.json({ error: 'กรุณาเข้าสู่ระบบก่อน' }, 400);
    if (!(await findVolunteer(db, volunteerId))) return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    const paused = await pausedLine(db);
    if (paused) return c.json({ open: false, waiting: 0, none: false, paused });
    const [day, drawn] = await Promise.all([openDay(c, db, c.req.query('labDay')), drawnToday(db, volunteerId)]);
    const open = day >= MAKE_FROM_DAY;
    const room = WALKS_PER_DAY - drawn.length;
    const more = open && room > 0 ? new Set((await unseen(db, volunteerId, day, PICK_FROM)).map((s) => s.board)).size : 0;
    const waiting = open ? stillToWalk(drawn).length + Math.min(room, more) : 0;
    // ยังไม่มีใครให้ลานเลย: ชวนเป็นคนแรก (ไม่สร้างลานปลอม)
    const none = waiting + drawn.length === 0 && !(await db.prepare('SELECT 1 AS yes FROM court_shares WHERE hidden = 0 LIMIT 1').first());
    return c.json({ open, waiting, none });
  });

  app.post('/api/court/share', async (c) => {
    const body = await c.req.json().catch(() => null);
    const volunteerId = text(body?.volunteerId);
    const play = parsePlay(body?.play);
    const receipt = text(body?.receipt);
    if (!volunteerId || !play || !RECEIPT.test(receipt)) return c.json({ error: 'ข้อมูลที่ส่งมาไม่ครบหรือไม่ถูกต้อง' }, 400);
    const db = getDb(c);
    if (!(await findVolunteer(db, volunteerId))) return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    const paused = await pausedLine(db);
    if (paused) {
      // ลานเข้าไปแล้วแต่คำตอบหายกลางทาง: ตอบว่าสำเร็จ ใบรับในเครื่องคนจัดจึงไม่ถูกทิ้ง
      const given = await db
        .prepare('SELECT 1 AS yes FROM court_share_receipts r JOIN court_shares s ON s.id = r.share_id WHERE r.receipt_hash = ? AND s.author_id = ?')
        .bind(await hashOf(receipt), volunteerId)
        .first();
      return given ? c.json({ ok: true }) : c.json({ error: paused, reason: 'paused' }, 403);
    }
    const day = await openDay(c, db, body.labDay);
    if (day < MAKE_FROM_DAY) return c.json({ error: `เริ่มจัดลานให้เพื่อนได้ตั้งแต่วันที่ ${MAKE_FROM_DAY}` }, 403);
    if (!rowsOk(body.rows, day)) return c.json({ error: 'ลานนี้ยังจัดไม่ถูกต้อง ลองจัดใหม่อีกครั้ง', reason: 'rows' }, 422);
    const veil = body.veil === true;
    if (veil && day < VEIL_FROM) return c.json({ error: 'ลานนี้ยังจัดไม่ถูกต้อง ลองจัดใหม่อีกครั้ง', reason: 'rows' }, 422);
    const petals = petalsFor(body.rows, play, veil);
    if (petals === null) return c.json({ error: 'ลองเดินลานนี้ให้โคมติดครบก่อน แล้วค่อยให้เพื่อน', reason: 'proof' }, 422);

    if (tooEasy(body.rows)) {
      return c.json({ error: 'ลานนี้เดินตรงไปก็ได้ครบเลย เติมของอีกสักชิ้น เพื่อนจะได้คิดเพลินขึ้น', reason: 'easy' }, 422);
    }

    const id = crypto.randomUUID();
    const hash = await hashOf(receipt);
    const board = body.rows.join('');
    // UNIQUE (คน, วัน) กันการให้เกินวันละลานแม้ส่งพร้อมกันสองเครื่อง ใบรับเก็บเมื่อลานเข้าจริงเท่านั้น
    const [saved] = await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO court_shares (id, author_id, given_on, from_day, board, petals, proof_json)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, volunteerId, getTodayDate(), dayNeeded(body.rows, veil), board, petals, JSON.stringify(veil ? { ...play, veil } : play)),
      db.prepare('INSERT OR IGNORE INTO court_share_receipts (receipt_hash, share_id) SELECT ?, id FROM court_shares WHERE id = ?').bind(hash, id),
    ]);
    if (Number(saved.meta?.changes ?? 0) > 0) return c.json({ ok: true });
    // คำตอบรอบก่อนหายกลางทาง แล้วเครื่องเดิมส่งลานเดิมซ้ำ = ให้สำเร็จไปแล้ว
    const same = await db
      .prepare('SELECT 1 AS yes FROM court_share_receipts r JOIN court_shares s ON s.id = r.share_id WHERE r.receipt_hash = ? AND s.author_id = ? AND s.board = ?')
      .bind(hash, volunteerId, board)
      .first();
    if (same) return c.json({ ok: true });
    return c.json({ error: 'วันนี้ให้ลานไปแล้ว ลานนี้เก็บไว้ให้พรุ่งนี้ได้', reason: 'today' }, 409);
  });

  /** ลานที่ให้ไป เปิดด้วยใบรับ: ไม่มีรหัสลาน ไม่มีรหัสคนเดิน ทางเดินบอกเป็นภาพรวมเมื่อเดินครบ 3 คน */
  app.post('/api/court/share/mine', async (c) => {
    const body = await c.req.json().catch(() => null);
    const receipts = body?.receipts;
    if (!Array.isArray(receipts) || receipts.length > MAX_RECEIPTS || !receipts.every((r) => typeof r === 'string' && RECEIPT.test(r))) {
      return c.json({ error: 'ข้อมูลที่ส่งมาไม่ครบหรือไม่ถูกต้อง' }, 400);
    }
    if (receipts.length === 0) return c.json({ courts: [] });
    const db = getDb(c);
    const hashes = await Promise.all(receipts.map(hashOf));
    const marks = hashes.map(() => '?').join(',');
    const heat = Array.from({ length: CELLS }, (_, i) => `SUM(substr(t.trail, ${i + 1}, 1) = '1') AS c${i}`).join(', ');
    const kinds = FLOWERS.map((f) => `SUM(t.flower = '${f}') AS ${f}`).join(', ');
    const [shares, traces] = await Promise.all([
      db
        .prepare(
          `SELECT r.receipt_hash AS hash, s.id, s.given_on, s.board, s.proof_json, s.walks, s.sadhus, s.hidden
           FROM court_share_receipts r JOIN court_shares s ON s.id = r.share_id WHERE r.receipt_hash IN (${marks})`,
        )
        .bind(...hashes)
        .all(),
      db
        .prepare(
          `SELECT t.share_id AS id, COUNT(*) AS n, ${kinds}, ${heat}
           FROM court_share_receipts r JOIN court_share_traces t ON t.share_id = r.share_id
           WHERE r.receipt_hash IN (${marks}) GROUP BY t.share_id`,
        )
        .bind(...hashes)
        .all(),
    ]);
    const traceOf = new Map(traces.results.map((t) => [t.id, t]));
    const today = getTodayDate();
    const courts = shares.results
      .sort((a, b) => (a.given_on < b.given_on ? 1 : -1))
      .map((s) => {
        const t = traceOf.get(s.id);
        const rows = rowsOf(s.board);
        return {
          receipt: receipts[hashes.indexOf(s.hash)],
          today: s.given_on === today,
          rows,
          veil: readProof(s.proof_json).veil,
          walks: Number(s.walks),
          sadhus: Number(s.sadhus),
          flowers: Object.fromEntries(FLOWERS.map((f) => [f, Number(t?.[f] ?? 0)])),
          glow: t && Number(t.n) >= GLOW_FROM ? glowOf(s.board, t) : null,
          hidden: Boolean(Number(s.hidden)),
        };
      });
    return c.json({ courts });
  });

  /** รับลานของวันนี้: เรียกซ้ำได้ลานชุดเดิม ลานที่ค้างจากวันก่อนกลับมาให้เลือกใหม่ */
  app.post('/api/court/share/draw', async (c) => {
    const body = await c.req.json().catch(() => null);
    const volunteerId = text(body?.volunteerId);
    if (!volunteerId) return c.json({ error: 'กรุณาเข้าสู่ระบบก่อน' }, 400);
    const db = getDb(c);
    if (!(await findVolunteer(db, volunteerId))) return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    const paused = await pausedLine(db);
    if (paused) return c.json({ error: paused, reason: 'paused' }, 403);
    const day = await openDay(c, db, body.labDay);
    if (day < MAKE_FROM_DAY) return c.json({ error: `เดินลานของเพื่อนได้ตั้งแต่วันที่ ${MAKE_FROM_DAY}` }, 403);

    const today = getTodayDate();
    let drawn = await drawnToday(db, volunteerId);
    const room = WALKS_PER_DAY - drawn.length;
    if (room > 0) {
      const list = (await unseen(db, volunteerId, day, PICK_FROM)).map((row) => ({ ...row, weight: weightOf(row) }));
      const picks = choose(list, room, drawn.length, volunteerId);
      for (const { id } of picks) {
        // เงื่อนไขจำนวนอยู่ในคำสั่งเดียวกัน เปิดสองหน้าพร้อมกันก็ไม่เกินวันละ 3 ลาน
        await db
          .prepare(
            `INSERT INTO court_share_walks (volunteer_id, share_id, drawn_on)
             SELECT ?1, ?2, ?3
             WHERE (SELECT COUNT(*) FROM court_share_walks WHERE volunteer_id = ?1 AND drawn_on = ?3) < ?4
             ON CONFLICT (volunteer_id, share_id) DO UPDATE SET drawn_on = excluded.drawn_on WHERE status = 'drawn'`,
          )
          .bind(volunteerId, id, today, WALKS_PER_DAY)
          .run();
      }
      if (picks.length > 0) drawn = await drawnToday(db, volunteerId);
    }
    return c.json({
      // ลานสบายมาก่อนเสมอ
      courts: stillToWalk(drawn).sort((a, b) => weightOf(a) - weightOf(b)).map((r) => ({
        id: r.id,
        rows: rowsOf(r.board),
        petals: Number(r.petals),
        ...readProof(r.proof_json),
      })),
    });
  });

  /** ลานที่คนนี้ได้รับจริงเท่านั้น: ลานของตัวเอง ลานที่ถูกซ่อน และลานที่ไม่ได้รับ ตอบเหมือนกันหมด */
  async function received(c, body) {
    const volunteerId = text(body?.volunteerId);
    const courtId = text(body?.courtId);
    if (!volunteerId || !courtId) return null;
    return getDb(c)
      .prepare(
        `SELECT s.id, s.board, s.petals, w.status, w.volunteer_id
         FROM court_share_walks w JOIN court_shares s ON s.id = w.share_id
         WHERE w.volunteer_id = ? AND w.share_id = ? AND s.hidden = 0`,
      )
      .bind(volunteerId, courtId)
      .first();
  }

  const setWalk = (db, row, sql) =>
    db.prepare(`UPDATE court_share_walks SET ${sql} WHERE volunteer_id = ? AND share_id = ?`).bind(row.volunteer_id, row.id).run();

  app.post('/api/court/share/walk', async (c) => {
    const body = await c.req.json().catch(() => null);
    const play = parsePlay(body?.play);
    if (!play) return c.json({ error: 'ข้อมูลที่ส่งมาไม่ครบหรือไม่ถูกต้อง' }, 400);
    const row = await received(c, body);
    if (!row) return c.json(NOT_YOURS, 404);
    const judged = judge(toLevel(row.id, rowsOf(row.board), Number(row.petals)), play);
    if (!judged.ok) return c.json({ error: 'เส้นทางนี้เดินไม่ได้ตามกติกาของลาน', reason: judged.reason }, 422);
    if (!judged.result.gate) return c.json({ error: 'ยังไม่ถึงซุ้มดอกไม้', reason: 'gate' }, 422);
    const db = getDb(c);
    await setWalk(db, row, "status = 'walked'");
    const trod = new Set(play.path);
    await db
      .prepare(
        `INSERT INTO court_share_traces (share_id, volunteer_id, trail) VALUES (?, ?, ?)
         ON CONFLICT (share_id, volunteer_id) DO UPDATE SET trail = excluded.trail`,
      )
      .bind(row.id, row.volunteer_id, Array.from({ length: CELLS }, (_, i) => (trod.has(i) ? '1' : '0')).join(''))
      .run();
    await recount(db, row.id);
    return c.json({ ok: true, light: judged.result.light });
  });

  app.post('/api/court/share/sadhu', async (c) => {
    const body = await c.req.json().catch(() => null);
    const flower = body?.flower ?? null;
    if (flower !== null && !FLOWERS.includes(flower)) return c.json({ error: 'ข้อมูลที่ส่งมาไม่ครบหรือไม่ถูกต้อง' }, 400);
    const row = await received(c, body);
    if (!row) return c.json(NOT_YOURS, 404);
    if (row.status !== 'walked') return c.json({ error: 'เดินลานนี้ให้ถึงซุ้มก่อนนะ', reason: 'walk' }, 409);
    const db = getDb(c);
    await setWalk(db, row, 'sadhu = 1');
    // คนละหนึ่งดอกต่อลาน ดอกแรกอยู่ตลอด
    if (flower) {
      await db
        .prepare("UPDATE court_share_traces SET flower = ? WHERE share_id = ? AND volunteer_id = ? AND flower = ''")
        .bind(flower, row.id, row.volunteer_id)
        .run();
    }
    await recount(db, row.id);
    return c.json({ ok: true });
  });

  app.post('/api/court/share/skip', async (c) => {
    const row = await received(c, await c.req.json().catch(() => null));
    if (!row) return c.json(NOT_YOURS, 404);
    if (row.status === 'drawn') await setWalk(getDb(c), row, "status = 'skipped'");
    return c.json({ ok: true });
  });
}
