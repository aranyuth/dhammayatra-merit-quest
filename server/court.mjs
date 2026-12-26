/**
 * ลานแสง (V3): สถานะและการบันทึกผล
 * หน้าเว็บส่งเฉพาะเส้นทางที่เดิน เซิร์ฟเวอร์เล่นซ้ำด้วยกติกาชุดเดียวกัน (src/game/engine/rules.ts) แล้วคิดผลเอง
 */
import { judgeSaved } from '../src/game/archive.ts';
import { bonusPetalsFor, isOpen, levelById, mergeRecord } from '../src/game/progress.ts';
import { loadFeatures } from './settings.mjs';

const LAST_DAY = 31;
const MAX_PATH = 64;
const MAX_SPARES = 2;
/** บัญชีตัวอย่าง บัญชีทดลอง และบัญชีที่ปิดแล้ว ไม่นับในยอดของทุกคน (ผลของเขาเองยังอยู่ครบ) */
const LEFT_OUT = "(SELECT id FROM volunteers WHERE registration_source = 'demo_seed' OR is_test = 1 OR disabled_at IS NOT NULL)";
/** ยอดความดีและยอดแสงของทุกคนอ่านทั้งตาราง (D1 คิดตามแถวที่อ่าน) จึงใช้ซ้ำได้ 10 นาทีต่อ 1 เครื่องเซิร์ฟเวอร์ */
const EVERYONE_TTL_MS = 10 * 60 * 1000;

const isIntList = (value, max) => Array.isArray(value) && value.length <= max && value.every(Number.isInteger);

/** คืนคำขอที่ตรวจรูปแบบแล้ว หรือ null */
function parseClear(body) {
  const volunteerId = typeof body?.volunteerId === 'string' ? body.volunteerId.trim() : '';
  const levelId = body?.levelId;
  const play = body?.play;
  if (!volunteerId || typeof levelId !== 'string' || !levelId) return null;
  if (!isIntList(play?.path, MAX_PATH) || play.path.length === 0) return null;
  if (!isIntList(play.stills, MAX_PATH) || !isIntList(play.spares, MAX_SPARES)) return null;
  return { volunteerId, levelId, play: { path: play.path, stills: play.stills, spares: play.spares } };
}

const toRecord = (row) => ({
  levelId: row.level_id,
  light: Number(row.light),
  spark: Boolean(row.spark),
  petalsLeft: Number(row.petals_left),
  side: Boolean(row.side),
});

async function findVolunteer(db, volunteerId) {
  return db.prepare(`SELECT id, id IN ${LEFT_OUT} AS left_out FROM volunteers WHERE id = ?`).bind(volunteerId).first();
}

const SELECT_RECORDS = `SELECT level_id, light, spark, petals_left,
  EXISTS (SELECT 1 FROM court_side s WHERE s.volunteer_id = court_progress.volunteer_id AND s.level_id = court_progress.level_id) AS side
  FROM court_progress`;

async function loadRecords(db, volunteerId) {
  const { results } = await db
    .prepare(`${SELECT_RECORDS} WHERE volunteer_id = ? ORDER BY level_id`)
    .bind(volunteerId)
    .all();
  return results.map(toRecord);
}

/** วันมากสุดที่ถึงแล้วตามปฏิทินไทย ก่อนเริ่มงานเปิดวันที่ 1 เป็นวันซ้อม (ไม่ขึ้นกับ DAY_LOCK) */
async function loadOpenThrough(db, todayDate) {
  const row = await db
    .prepare("SELECT MAX(day_number) AS day FROM route_stops WHERE unlock_date <> '' AND unlock_date <= ?")
    .bind(todayDate)
    .first();
  return Math.max(1, Math.min(LAST_DAY, Number(row?.day ?? 1)));
}

/** ความดีจริงของแต่ละวัน เฉพาะวันที่ทำแล้ว */
async function loadDeeds(db, volunteerId) {
  const [{ results: checkins }, { results: missions }] = await Promise.all([
    db
      .prepare(
        `SELECT rs.day_number AS day
         FROM daily_checkins dc JOIN route_stops rs ON rs.id = dc.stop_id
         WHERE dc.volunteer_id = ?`,
      )
      .bind(volunteerId)
      .all(),
    db
      .prepare(
        `SELECT rs.day_number AS day, COUNT(*) AS done
         FROM daily_mission_completions dmc
         JOIN daily_missions dm ON dm.id = dmc.daily_mission_id
         JOIN route_stops rs ON rs.id = dm.stop_id
         WHERE dmc.volunteer_id = ?
         GROUP BY rs.day_number`,
      )
      .bind(volunteerId)
      .all(),
  ]);
  const deeds = {};
  for (const row of checkins) deeds[Number(row.day)] = { checkin: true, missions: 0 };
  for (const row of missions) {
    const day = Number(row.day);
    deeds[day] = { checkin: deeds[day]?.checkin ?? false, missions: Number(row.done) };
  }
  return deeds;
}

/** จำนวนคนที่ทำความดีจริงของแต่ละวัน (เช็กอินหรือภารกิจ คนละ 1 ต่อวัน) วันที่ 0 = จำนวนคนทั้งหมด ไม่ซ้ำกัน และแสงที่ทุกคนจุดรวมกัน */
async function loadEveryone(db) {
  const deeds = db.prepare(
    `WITH good AS (
       SELECT dc.volunteer_id AS person, rs.day_number AS day
       FROM daily_checkins dc JOIN route_stops rs ON rs.id = dc.stop_id
       UNION
       SELECT dmc.volunteer_id, rs.day_number
       FROM daily_mission_completions dmc
       JOIN daily_missions dm ON dm.id = dmc.daily_mission_id
       JOIN route_stops rs ON rs.id = dm.stop_id
     ),
     real_good AS (
       SELECT person, day FROM good
       WHERE person NOT IN ${LEFT_OUT}
     )
     SELECT day, COUNT(DISTINCT person) AS people FROM real_good GROUP BY day
     UNION ALL
     SELECT 0, COUNT(DISTINCT person) FROM real_good`,
  );
  const lights = db.prepare(`SELECT COALESCE(SUM(light), 0) AS total FROM court_progress WHERE volunteer_id NOT IN ${LEFT_OUT}`);
  const [{ results }, together] = await Promise.all([deeds.all(), lights.first()]);
  return { days: results.map((row) => [Number(row.day), Number(row.people)]), lights: Number(together?.total ?? 0) };
}

/**
 * หักตัวเองออกจากยอดของทุกคน ส่งแค่ตัวเลข ไม่มีชื่อ
 * ยอดที่จำไว้อาจเก่ากว่าความดีล่าสุดของเรา ผลจึงขาดได้ชั่วคราว แต่ไม่มีทางเกินจริง
 */
function friendsOf(everyone, deeds) {
  const friendsByDay = {};
  let friendsTotal = 0;
  const mine = Object.keys(deeds).length > 0 ? 1 : 0;
  for (const [day, people] of everyone) {
    if (day === 0) friendsTotal = Math.max(0, people - mine);
    else if (people > (deeds[day] ? 1 : 0)) friendsByDay[day] = people - (deeds[day] ? 1 : 0);
  }
  return { friendsByDay, friendsTotal };
}

/**
 * @param {import('hono').Hono} app
 * @param {{
 *   getDb: (c: any) => any,
 *   getTodayDate: () => string,
 *   gameLab: (c: any) => boolean,
 *   computeVolunteerMerit: (db: any, volunteerId: string) => Promise<number>,
 * }} deps
 */
export function registerCourtRoutes(app, { getDb, getTodayDate, gameLab, computeVolunteerMerit }) {
  // เก็บเฉพาะค่าที่อ่านเสร็จแล้ว: Workers ห้ามรอ promise ข้ามคำขอ
  let everyone = null;
  const everyoneNow = async (db) => {
    if (!everyone || Date.now() - everyone.at > EVERYONE_TTL_MS) everyone = { at: Date.now(), ...(await loadEveryone(db)) };
    return everyone;
  };

  app.get('/api/court/state', async (c) => {
    const db = getDb(c);
    const volunteerId = String(c.req.query('volunteerId') ?? '').trim();
    if (!volunteerId) return c.json({ error: 'กรุณาเข้าสู่ระบบก่อนเข้าลานแสง' }, 400);
    const me = await findVolunteer(db, volunteerId);
    if (!me) return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);

    const lab = gameLab(c);
    const [calendarDay, records, deeds, people, features] = await Promise.all([
      loadOpenThrough(db, getTodayDate()),
      loadRecords(db, volunteerId),
      loadDeeds(db, volunteerId),
      everyoneNow(db),
      loadFeatures(db),
    ]);
    const labDay = lab ? Number(c.req.query('labDay')) : NaN;
    const labDayValid = Number.isInteger(labDay) && labDay >= 1 && labDay <= LAST_DAY;
    return c.json({
      openThrough: labDayValid ? labDay : calendarDay,
      lab,
      records,
      deeds,
      togetherLights: people.lights,
      features,
      // บัญชีที่ไม่อยู่ในยอด ไม่ต้องหักตัวเองออก
      ...friendsOf(people.days, Number(me.left_out) ? {} : deeds),
    });
  });

  app.post('/api/court/clear', async (c) => {
    const req = parseClear(await c.req.json().catch(() => null));
    if (!req) return c.json({ error: 'ข้อมูลที่ส่งมาไม่ครบหรือไม่ถูกต้อง' }, 400);
    const { volunteerId, levelId, play } = req;

    const db = getDb(c);
    const me = await findVolunteer(db, volunteerId);
    if (!me) return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    const level = levelById(levelId);
    if (!level) return c.json({ error: 'ไม่พบลานนี้' }, 404);

    const todayDate = getTodayDate();
    // โหมดทดลองเปิดครบทุกวัน แต่ลานลับยังต้องพบแสงจิ๋วครบเหมือนจริง
    const [openThrough, records, checkin] = await Promise.all([
      gameLab(c) ? LAST_DAY : loadOpenThrough(db, todayDate),
      loadRecords(db, volunteerId),
      db
        .prepare(
          `SELECT dc.id FROM daily_checkins dc JOIN route_stops rs ON rs.id = dc.stop_id
           WHERE dc.volunteer_id = ? AND rs.day_number = ?`,
        )
        .bind(volunteerId, level.day)
        .first(),
    ]);
    if (!isOpen(level, openThrough, records)) return c.json({ error: 'ลานนี้ยังไม่เปิด แวะลานที่เปิดแล้วก่อนนะ' }, 403);

    const bonusPetals = bonusPetalsFor(level, checkin ? { [level.day]: { checkin: true, missions: 0 } } : {});
    const judged = judgeSaved(level, play, bonusPetals);
    if (!judged.ok) return c.json({ error: 'เส้นทางนี้เดินไม่ได้ตามกติกาของลาน', reason: judged.reason }, 422);
    if (judged.result.light === 0 && !judged.result.secretFound) {
      return c.json({ error: 'ยังไม่ถึงซุ้มดอกไม้ จึงยังไม่มีผลให้บันทึก', reason: 'nothing' }, 422);
    }

    const before = records.find((r) => r.levelId === level.id) ?? null;
    const merged = mergeRecord(level, before, judged.result, bonusPetals).record;
    // MAX ในฐานข้อมูล: สองเครื่องส่งพร้อมกัน ค่าที่ดีที่สุดของทั้งคู่ยังอยู่
    await db
      .prepare(
        `INSERT INTO court_progress (volunteer_id, level_id, light, spark, petals_left, play_json)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(volunteer_id, level_id) DO UPDATE SET
           play_json = CASE
             WHEN excluded.light > court_progress.light OR excluded.petals_left > court_progress.petals_left
             THEN excluded.play_json ELSE court_progress.play_json END,
           light = MAX(court_progress.light, excluded.light),
           spark = MAX(court_progress.spark, excluded.spark),
           petals_left = MAX(court_progress.petals_left, excluded.petals_left),
           updated_at = datetime('now')`,
      )
      .bind(volunteerId, level.id, merged.light, merged.spark ? 1 : 0, merged.petalsLeft, JSON.stringify(play))
      .run();
    if (merged.side && judged.result.side) {
      await db
        .prepare('INSERT OR IGNORE INTO court_side (volunteer_id, level_id, play_json) VALUES (?, ?, ?)')
        .bind(volunteerId, level.id, JSON.stringify(play))
        .run();
    }
    const record = toRecord(
      await db
        .prepare(`${SELECT_RECORDS} WHERE volunteer_id = ? AND level_id = ?`)
        .bind(volunteerId, level.id)
        .first(),
    );
    // แสงที่เพิ่งจุดเข้ายอดรวมที่จำไว้เลย ไม่ต้องรอนับใหม่ทั้งตาราง
    if (everyone && !Number(me.left_out)) everyone.lights += Math.max(0, record.light - (before?.light ?? 0));

    // ไล่ทุกคีย์ตั้งแต่แสงแรก (เหมือนไม่เคยมีผลมาก่อน) แล้วให้ UNIQUE กันซ้ำ:
    // ครั้งก่อนบันทึกผลแล้วแต่ให้ดวงบุญไม่ครบ ส่งซ้ำก็ได้ส่วนที่ขาด
    const { awards } = mergeRecord(level, null, { ...judged.result, light: record.light, secretFound: record.spark }, bonusPetals);
    let earned = 0;
    for (const award of awards) {
      const res = await db
        .prepare('INSERT OR IGNORE INTO joy_reward_events (volunteer_id, event_key, points, reward_date) VALUES (?, ?, ?, ?)')
        .bind(volunteerId, award.key, award.points, todayDate)
        .run();
      if (Number(res.meta?.changes ?? 0) > 0) earned += award.points;
    }

    // ปิดลานแสงแล้วก็ยังบันทึก: คนที่เดินจบไม่เสียผล แม้เดินตอนออฟไลน์แล้วส่งมาทีหลัง แอปรู้จาก features ว่าไม่ให้เริ่มลานใหม่
    return c.json({ ok: true, record, before, earned, totalMerit: await computeVolunteerMerit(db, volunteerId), features: await loadFeatures(db) });
  });
}
