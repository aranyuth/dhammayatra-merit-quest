import { Hono } from 'hono';
import {
  SELFIE_BONUS_POINTS,
  TOTAL_TRIP_DAYS,
  computeCoopTarget,
  computeRank,
  escapeCsvCell,
  getBangkokDateString,
} from './ranks.mjs';

function makeVolunteerId() {
  return `v-${crypto.randomUUID().slice(0, 8)}`;
}

// รหัสผู้ดูแลรายคน: สุ่ม 128 บิต แสดงเป็นกลุ่มตัวอักษรอ่านง่าย (ตัด 0/O/1/I/L ที่สับสน) เช่น RBK-7KQ2-M9XA-...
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

// รูปที่ผู้ใช้อัปโหลดเก็บเป็น data URL ใน DB — ไม่ฝัง base64 ลง JSON แต่ส่งเป็นลิงก์ /api/img/... ที่แคชได้
function isDataImage(value) {
  return typeof value === 'string' && value.startsWith('data:image/');
}
function imageVersion(dataUrl) {
  return `${dataUrl.length.toString(36)}${dataUrl.slice(-10).replace(/[^A-Za-z0-9]/g, '')}`;
}
function avatarSrc(volunteerId, customAvatarUrl, avatarUrl) {
  if (isDataImage(customAvatarUrl) && volunteerId) {
    return `/api/img/avatar/${encodeURIComponent(String(volunteerId))}?v=${imageVersion(customAvatarUrl)}`;
  }
  return customAvatarUrl || avatarUrl || '';
}
function joyImageSrc(postId, imageUrl) {
  if (isDataImage(imageUrl)) return `/api/img/joy/${Number(postId)}?v=${imageVersion(imageUrl)}`;
  return imageUrl || '';
}
function checkinPhotoSrc(checkinId, volunteerId, photoUrl) {
  if (isDataImage(photoUrl)) {
    return `/api/img/checkin/${Number(checkinId)}?volunteerId=${encodeURIComponent(volunteerId)}&v=${imageVersion(photoUrl)}`;
  }
  return photoUrl || '';
}

function resolveAvatarUrl(row) {
  return avatarSrc(row.volunteer_id ?? row.id, row.custom_avatar_url, row.avatar_url);
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_HTTPS_URL_RE = /^https:\/\/[^\s]+$/;
const MAX_IMAGE_DATA_LENGTH = 360_000;

function isValidUploadedImage(value) {
  if (!value) return true;
  if (value.length > MAX_IMAGE_DATA_LENGTH) return false;
  return SAFE_DATA_IMAGE_RE.test(value) || SAFE_HTTPS_URL_RE.test(value);
}

// ดวงบุญสะสมต่อคน (ใช้กับ FROM volunteers v): เช็กอิน + ภารกิจ + ภารกิจรายวัน + โบนัส (ติดกัน/มินิเกม/ความปลื้ม/ชวนเพื่อน)
// กระดานแข่งขัน หน้าแอดมิน และไฟล์ส่งออกใช้ชุดเดียวกัน ให้ตรงกับการ์ดบุญ (computeVolunteerMerit)
const VOLUNTEER_MERIT_SQL = `(
  COALESCE((SELECT SUM(rs.merit_points + COALESCE(dc.bonus_points, 0))
            FROM daily_checkins dc JOIN route_stops rs ON rs.id = dc.stop_id
            WHERE dc.volunteer_id = v.id), 0)
  + COALESCE((SELECT SUM(m.merit_points)
              FROM mission_completions mc JOIN missions m ON m.id = mc.mission_id
              WHERE mc.volunteer_id = v.id), 0)
  + COALESCE((SELECT SUM(dm.merit_points)
              FROM daily_mission_completions dmc JOIN daily_missions dm ON dm.id = dmc.daily_mission_id
              WHERE dmc.volunteer_id = v.id), 0)
  + COALESCE((SELECT SUM(jr.points) FROM joy_reward_events jr WHERE jr.volunteer_id = v.id), 0)
)`;

async function computeVolunteerMerit(db, volunteerId) {
  const [checkinRow, missionRow, dailyMissionRow, joyRewardRow] = await Promise.all([
    db
      .prepare(
        `SELECT COALESCE(SUM(rs.merit_points + COALESCE(dc.bonus_points, 0)), 0) AS total
         FROM daily_checkins dc
         JOIN route_stops rs ON rs.id = dc.stop_id
         WHERE dc.volunteer_id = ?`,
      )
      .bind(volunteerId)
      .first(),
    db
      .prepare(
        `SELECT COALESCE(SUM(m.merit_points), 0) AS total
         FROM mission_completions mc
         JOIN missions m ON m.id = mc.mission_id
         WHERE mc.volunteer_id = ?`,
      )
      .bind(volunteerId)
      .first(),
    db
      .prepare(
        `SELECT COALESCE(SUM(dm.merit_points), 0) AS total
         FROM daily_mission_completions dmc
         JOIN daily_missions dm ON dm.id = dmc.daily_mission_id
         WHERE dmc.volunteer_id = ?`,
      )
      .bind(volunteerId)
      .first(),
    db
      .prepare('SELECT COALESCE(SUM(points), 0) AS total FROM joy_reward_events WHERE volunteer_id = ?')
      .bind(volunteerId)
      .first()
      .catch(() => ({ total: 0 })),
  ]);

  return (
    Number(checkinRow?.total ?? 0) +
    Number(missionRow?.total ?? 0) +
    Number(dailyMissionRow?.total ?? 0) +
    Number(joyRewardRow?.total ?? 0)
  );
}

async function computeVolunteerTodayMerit(db, volunteerId, todayDate) {
  const [checkinRow, missionRow, dailyMissionRow, joyRewardRow] = await Promise.all([
    db
      .prepare(
        `SELECT COALESCE(SUM(rs.merit_points + COALESCE(dc.bonus_points, 0)), 0) AS total
         FROM daily_checkins dc
         JOIN route_stops rs ON rs.id = dc.stop_id
         WHERE dc.volunteer_id = ? AND date(dc.checked_in_at, '+7 hours') = ?`,
      )
      .bind(volunteerId, todayDate)
      .first(),
    db
      .prepare(
        `SELECT COALESCE(SUM(m.merit_points), 0) AS total
         FROM mission_completions mc
         JOIN missions m ON m.id = mc.mission_id
         WHERE mc.volunteer_id = ? AND date(mc.completed_at, '+7 hours') = ?`,
      )
      .bind(volunteerId, todayDate)
      .first(),
    db
      .prepare(
        `SELECT COALESCE(SUM(dm.merit_points), 0) AS total
         FROM daily_mission_completions dmc
         JOIN daily_missions dm ON dm.id = dmc.daily_mission_id
         WHERE dmc.volunteer_id = ? AND date(dmc.completed_at, '+7 hours') = ?`,
      )
      .bind(volunteerId, todayDate)
      .first(),
    db
      .prepare('SELECT COALESCE(SUM(points), 0) AS total FROM joy_reward_events WHERE volunteer_id = ? AND reward_date = ?')
      .bind(volunteerId, todayDate)
      .first(),
  ]);

  return (
    Number(checkinRow?.total ?? 0) +
    Number(missionRow?.total ?? 0) +
    Number(dailyMissionRow?.total ?? 0) +
    Number(joyRewardRow?.total ?? 0)
  );
}

async function computeTeamCoopSummary(db) {
  const [checkins, missions, dailyMissions, joyRewards, volunteers] = await Promise.all([
    db
      .prepare(
        `SELECT COALESCE(SUM(rs.merit_points + COALESCE(dc.bonus_points, 0)), 0) AS total, COUNT(*) AS cnt
         FROM daily_checkins dc
         JOIN route_stops rs ON rs.id = dc.stop_id`,
      )
      .first(),
    db
      .prepare(
        `SELECT COALESCE(SUM(m.merit_points), 0) AS total, COUNT(*) AS cnt
         FROM mission_completions mc
         JOIN missions m ON m.id = mc.mission_id`,
      )
      .first(),
    db
      .prepare(
        `SELECT COALESCE(SUM(dm.merit_points), 0) AS total, COUNT(*) AS cnt
         FROM daily_mission_completions dmc
         JOIN daily_missions dm ON dm.id = dmc.daily_mission_id`,
      )
      .first(),
    db.prepare('SELECT COALESCE(SUM(points), 0) AS total FROM joy_reward_events').first(),
    db.prepare('SELECT COUNT(*) AS cnt FROM volunteers').first(),
  ]);

  const totalMerit =
    Number(checkins?.total ?? 0) +
    Number(missions?.total ?? 0) +
    Number(dailyMissions?.total ?? 0) +
    Number(joyRewards?.total ?? 0);
  const targetMerit = computeCoopTarget(totalMerit);
  const progressPct = Math.min(100, Math.round((totalMerit / targetMerit) * 100));

  return {
    totalMerit,
    targetMerit,
    progressPct,
    totalVolunteers: Number(volunteers?.cnt ?? 0),
    totalCheckins: Number(checkins?.cnt ?? 0),
    totalMissionsCompleted: Number(missions?.cnt ?? 0) + Number(dailyMissions?.cnt ?? 0),
  };
}

async function buildMissionTracksState(db, volunteerId) {
  const [{ results: tracks }, { results: missions }, { results: completions }] = await Promise.all([
    db.prepare('SELECT * FROM mission_tracks ORDER BY sort_order ASC').all(),
    db.prepare('SELECT * FROM missions ORDER BY track_id ASC, level_order ASC').all(),
    db
      .prepare(
        'SELECT mission_id, reflection_note, buddy_name, completed_at FROM mission_completions WHERE volunteer_id = ?',
      )
      .bind(volunteerId)
      .all(),
  ]);

  const completedMap = new Map(completions.map((c) => [Number(c.mission_id), c]));

  return tracks.map((track) => {
    const trackMissions = missions.filter((m) => Number(m.track_id) === Number(track.id));
    let previousCompleted = true;

    const nodes = trackMissions.map((m) => {
      const completion = completedMap.get(Number(m.id)) ?? null;
      const status = completion ? 'completed' : previousCompleted ? 'unlocked' : 'locked';
      previousCompleted = Boolean(completion);
      return {
        id: Number(m.id),
        trackId: Number(m.track_id),
        levelOrder: Number(m.level_order),
        title: m.title,
        description: m.description,
        guidanceTip: m.guidance_tip,
        meritPoints: Number(m.merit_points),
        isBoss: Boolean(m.is_boss),
        status,
        completion: completion
          ? {
              reflectionNote: completion.reflection_note,
              buddyName: completion.buddy_name,
              completedAt: completion.completed_at,
            }
          : null,
      };
    });

    const completedCount = nodes.filter((n) => n.status === 'completed').length;
    return {
      id: Number(track.id),
      slug: track.slug,
      title: track.title,
      subtitle: track.subtitle,
      colorToken: track.color_token,
      icon: track.icon,
      completedCount,
      totalCount: nodes.length,
      missions: nodes,
    };
  });
}

const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function thaiShortDate(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y || !m || !d) return String(isoDate);
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${y + 543}`;
}

async function buildRouteStopsState(db, volunteerId, todayDate, dayLock = false) {
  const [{ results: stops }, { results: checkins }, { results: dailyMissions }, { results: dailyCompletions }] =
    await Promise.all([
      db.prepare('SELECT * FROM route_stops ORDER BY day_number ASC').all(),
      db
        .prepare(
          'SELECT id, stop_id, note, method, bonus_photo_url, bonus_points, checked_in_at FROM daily_checkins WHERE volunteer_id = ?',
        )
        .bind(volunteerId)
        .all(),
      db.prepare('SELECT * FROM daily_missions ORDER BY stop_id ASC, sort_order ASC').all(),
      db
        .prepare(
          'SELECT daily_mission_id, reflection_note, buddy_name, completed_at FROM daily_mission_completions WHERE volunteer_id = ?',
        )
        .bind(volunteerId)
        .all(),
    ]);

  const checkinMap = new Map(checkins.map((c) => [Number(c.stop_id), c]));
  const completionMap = new Map(dailyCompletions.map((c) => [Number(c.daily_mission_id), c]));

  const missionsByStop = new Map();
  for (const dm of dailyMissions) {
    const sid = Number(dm.stop_id);
    if (!missionsByStop.has(sid)) missionsByStop.set(sid, []);
    missionsByStop.get(sid).push(dm);
  }

  const nodes = stops.map((s) => {
    const stopId = Number(s.id);
    const record = checkinMap.get(stopId) ?? null;
    // DAY_LOCK=on: วันที่ยังไม่ถึง (ตามเวลาไทย) ล็อกไว้ อ่านเนื้อหาล่วงหน้าได้แต่เช็กอิน/ทำภารกิจไม่ได้
    // วันที่ผ่านไปแล้วยังตามทำย้อนหลังได้เสมอ (ไม่มีบทลงโทษ) / DAY_LOCK=off: เปิดครบทุกวัน
    const isDateLocked = Boolean(dayLock && s.unlock_date && String(s.unlock_date) > todayDate);

    const stopMissionsRaw = missionsByStop.get(stopId) ?? [];
    const dailyMissionNodes = stopMissionsRaw.map((dm) => {
      const comp = completionMap.get(Number(dm.id)) ?? null;
      const missionStatus = comp ? 'completed' : isDateLocked ? 'locked' : 'unlocked';
      return {
        id: Number(dm.id),
        stopId,
        sortOrder: Number(dm.sort_order),
        title: dm.title,
        description: dm.description,
        guidanceTip: dm.guidance_tip,
        meritPoints: Number(dm.merit_points),
        isBoss: Boolean(dm.is_boss),
        status: missionStatus,
        completion: comp
          ? {
              reflectionNote: comp.reflection_note,
              buddyName: comp.buddy_name,
              completedAt: comp.completed_at,
            }
          : null,
      };
    });

    const dailyCompletedCount = dailyMissionNodes.filter((m) => m.status === 'completed').length;
    const dailyMissionEarned = dailyMissionNodes
      .filter((m) => m.status === 'completed')
      .reduce((sum, m) => sum + m.meritPoints, 0);
    const checkinEarned = record ? Number(s.merit_points) + Number(record.bonus_points ?? 0) : 0;
    const dailyEarnedPoints = checkinEarned + dailyMissionEarned;

    const isDone = Boolean(record) || (dailyMissionNodes.length > 0 && dailyCompletedCount === dailyMissionNodes.length);
    let status = 'upcoming';
    if (isDateLocked) {
      status = 'locked';
    } else if (isDone) {
      status = 'completed';
    }

    return {
      id: stopId,
      dayNumber: Number(s.day_number),
      title: s.title,
      landmarkName: s.landmark_name,
      description: s.description,
      meritPoints: Number(s.merit_points),
      xOffset: Number(s.x_offset),
      unlockDate: s.unlock_date || '',
      dayType: s.day_type || 'event',
      dayBadge: s.day_badge === 'monk-welcome' || s.day_badge === 'lantern' ? s.day_badge : '',
      isDateLocked,
      story: {
        title: s.story_title || s.title,
        subtitle: s.story_subtitle || s.landmark_name,
        body: s.story_body || s.description,
        imageUrl: s.story_image_url || s.cover_image_url || `/landmarks/stop-${Math.min(7, Number(s.day_number))}.webp`,
      },
      coverImageUrl: s.cover_image_url || `/landmarks/stop-${Math.min(7, Number(s.day_number))}.webp`,
      status,
      checkin: record
        ? {
            note: record.note,
            method: record.method,
            bonusPhotoUrl: checkinPhotoSrc(record.id, volunteerId, record.bonus_photo_url),
            bonusPoints: Number(record.bonus_points ?? 0),
            checkedInAt: record.checked_in_at,
          }
        : null,
      dailyMissions: dailyMissionNodes,
      dailyMissionsCompletedCount: dailyCompletedCount,
      dailyMissionsTotalCount: dailyMissionNodes.length,
      dailyEarnedPoints,
    };
  });

  // จุดวันนี้ = วันตามปฏิทินไทย แม้มีวันก่อนหน้าที่ขาดไป (ยังตามทำย้อนหลังได้)
  // นอกช่วงงาน (ก่อนวันแรก/หลังวันสุดท้าย) ชี้วันแรกที่ยังไม่ได้ทำ
  const openNodes = nodes.filter((n) => !n.isDateLocked);
  const todayNode =
    nodes.find((n) => n.unlockDate === todayDate) ??
    openNodes.find((n) => n.status !== 'completed') ??
    openNodes[openNodes.length - 1] ??
    null;

  return nodes.map((n) => {
    const isToday = n === todayNode;
    return { ...n, isToday, status: isToday && n.status === 'upcoming' ? 'current' : n.status };
  });
}

async function fetchRecentBlessings(db) {
  const [{ results: trackResults }, { results: dailyResults }] = await Promise.all([
    db
      .prepare(
        `SELECT v.id AS volunteer_id, v.display_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url, v.team_name,
                m.title AS activity_title, mc.reflection_note AS note, mc.completed_at AS created_at
         FROM mission_completions mc
         JOIN volunteers v ON v.id = mc.volunteer_id
         JOIN missions m ON m.id = mc.mission_id
         WHERE TRIM(mc.reflection_note) <> ''
         ORDER BY mc.completed_at DESC
         LIMIT 6`,
      )
      .all(),
    db
      .prepare(
        `SELECT v.id AS volunteer_id, v.display_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url, v.team_name,
                dm.title AS activity_title, dmc.reflection_note AS note, dmc.completed_at AS created_at
         FROM daily_mission_completions dmc
         JOIN volunteers v ON v.id = dmc.volunteer_id
         JOIN daily_missions dm ON dm.id = dmc.daily_mission_id
         WHERE TRIM(dmc.reflection_note) <> ''
         ORDER BY dmc.completed_at DESC
         LIMIT 6`,
      )
      .all(),
  ]);

  return [...dailyResults, ...trackResults]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 6)
    .map((r) => ({
      displayName: r.display_name,
      avatarEmoji: r.avatar_emoji,
      avatarUrl: resolveAvatarUrl(r),
      teamName: r.team_name,
      activityTitle: r.activity_title,
      note: r.note,
      createdAt: r.created_at,
    }));
}

function toAvatarUrl(photoPath) {
  if (!photoPath) return '';
  return `/api/avatar?p=${encodeURIComponent(photoPath)}`;
}

const SAFE_AVATAR_RE = /^(upload|vpeace)\/[a-zA-Z0-9._-]+$/;

export function createApp(getDb, options = {}) {
  const app = new Hono();
  const getTodayDate = options.getTodayDate ?? (() => getBangkokDateString());

  // ล็อกวันในอนาคต: ตั้ง DAY_LOCK=on ใน env ของ Cloudflare Pages (หรือส่ง options.dayLock ตอนเทสต์)
  function isDayLockOn(c) {
    if (typeof options.dayLock === 'boolean') return options.dayLock;
    const raw =
      c?.env?.DAY_LOCK ?? (typeof process !== 'undefined' ? process.env?.DAY_LOCK : undefined) ?? '';
    return String(raw).trim().toLowerCase() === 'on';
  }
  function lockedDayMessage(unlockDate) {
    return `จุดนี้เปิดให้เช็กอินและทำภารกิจวันที่ ${thaiShortDate(unlockDate)} อ่านเนื้อหาล่วงหน้าได้เลยครับ`;
  }

  // === ADMIN AUTH: รหัสหลัก ADMIN_TOKEN (owner) + รหัสรายคนในตาราง admin_users (owner/staff) ===
  // staff: ดูสรุป ส่งออก CSV และดูแล Joy Board / owner: ทำได้ทุกอย่าง รวมถึงจัดการผู้ดูแล
  // ถ้ายังไม่ตั้ง ADMIN_TOKEN และยังไม่มีผู้ดูแลในตาราง จะเปิดให้เข้าได้ (โหมดพัฒนาในเครื่อง)
  const STAFF_ALLOWED = [
    'GET /api/admin/me',
    'GET /api/admin/summary',
    'GET /api/admin/export.csv',
    'GET /api/admin/joy-board',
    'DELETE /api/admin/joy-board/posts/:id',
    'DELETE /api/admin/joy-board/replies/:id',
  ];

  function routeKey(c) {
    const p = c.req.path.replace(/\/\d+$/, '/:id');
    return `${c.req.method} ${p}`;
  }

  function getMasterAdminToken(c) {
    return (
      options.adminToken ||
      c.env?.ADMIN_TOKEN ||
      (typeof process !== 'undefined' ? process.env?.ADMIN_TOKEN : '') ||
      ''
    );
  }

  app.use('/api/admin/*', async (c, next) => {
    const db = getDb(c);
    const masterToken = getMasterAdminToken(c);
    const headerToken = c.req.header('x-admin-token') || '';
    const queryToken = c.req.path === '/api/admin/export.csv' ? c.req.query('adminToken') || '' : '';
    const supplied = (headerToken || queryToken).trim();

    let actor = null;
    if (supplied) {
      const suppliedHash = await sha256Hex(supplied);
      if (masterToken && timingSafeEqualHex(suppliedHash, await sha256Hex(masterToken))) {
        actor = { id: null, name: 'เจ้าของงาน (รหัสหลัก)', role: 'owner' };
      } else {
        const row = await db
          .prepare('SELECT id, display_name, role FROM admin_users WHERE token_hash = ? AND revoked_at IS NULL')
          .bind(suppliedHash)
          .first();
        if (row) {
          actor = { id: Number(row.id), name: row.display_name, role: row.role };
          await db
            .prepare("UPDATE admin_users SET last_used_at = datetime('now') WHERE id = ?")
            .bind(row.id)
            .run();
        }
      }
    }

    if (!actor) {
      const activeRow = await db
        .prepare('SELECT COUNT(*) AS cnt FROM admin_users WHERE revoked_at IS NULL')
        .first();
      const hasAdmins = Number(activeRow?.cnt ?? 0) > 0;
      if (masterToken || hasAdmins) {
        return c.json({ error: 'ต้องยืนยันรหัสผู้จัดงาน (Admin Token) ก่อนเข้าถึงข้อมูล' }, 401);
      }
      actor = { id: null, name: 'โหมดพัฒนา (ยังไม่ตั้งรหัส)', role: 'owner' };
    }

    if (actor.role !== 'owner' && !STAFF_ALLOWED.includes(routeKey(c))) {
      return c.json({ error: 'รหัสนี้เป็นสิทธิ์ผู้ช่วยดูแล (staff) ทำรายการนี้ไม่ได้ ต้องใช้สิทธิ์เจ้าของงาน' }, 403);
    }

    c.set('admin', actor);
    return next();
  });

  async function logAdminAction(c, action, target = '') {
    const actor = c.get('admin');
    if (!actor) return;
    await getDb(c)
      .prepare('INSERT INTO admin_audit (actor_name, actor_role, action, target) VALUES (?, ?, ?, ?)')
      .bind(actor.name, actor.role, action, String(target).slice(0, 200))
      .run();
  }

  app.get('/api/admin/me', (c) => {
    const actor = c.get('admin');
    return c.json({ name: actor.name, role: actor.role, isMaster: actor.id === null });
  });

  app.get('/api/admin/users', async (c) => {
    const { results } = await getDb(c)
      .prepare(
        `SELECT id, display_name, role, token_hint, created_by, created_at, last_used_at, revoked_at
         FROM admin_users ORDER BY revoked_at IS NOT NULL, created_at DESC, id DESC`,
      )
      .all();
    return c.json({
      users: results.map((r) => ({
        id: Number(r.id),
        displayName: r.display_name,
        role: r.role,
        tokenHint: r.token_hint,
        createdBy: r.created_by,
        createdAt: r.created_at,
        lastUsedAt: r.last_used_at,
        revokedAt: r.revoked_at,
      })),
    });
  });

  app.post('/api/admin/users', async (c) => {
    // ต้องตั้งรหัสหลักก่อน ไม่งั้นในโหมดเปิด ใครก็ตั้งตัวเองเป็นผู้ดูแลแล้วล็อกเจ้าของงานออกได้
    if (!getMasterAdminToken(c)) {
      return c.json(
        { error: 'ต้องตั้งรหัสหลัก ADMIN_TOKEN บนเซิร์ฟเวอร์ก่อน จึงจะเพิ่มผู้ดูแลรายคนได้' },
        409,
      );
    }
    const body = await c.req.json().catch(() => ({}));
    const displayName = String(body.displayName ?? '').trim().slice(0, 80);
    const role = body.role === 'owner' ? 'owner' : 'staff';
    if (!displayName) {
      return c.json({ error: 'กรุณาระบุชื่อผู้ดูแล' }, 400);
    }
    const token = makeAdminToken();
    const tokenHint = token.slice(-4);
    const result = await getDb(c)
      .prepare('INSERT INTO admin_users (display_name, role, token_hash, token_hint, created_by) VALUES (?, ?, ?, ?, ?)')
      .bind(displayName, role, await sha256Hex(token), tokenHint, c.get('admin').name)
      .run();
    await logAdminAction(c, 'admin_user.create', `${displayName} (${role})`);
    // รหัสจริงส่งกลับครั้งเดียวตรงนี้ ฐานข้อมูลเก็บแค่ hash
    return c.json({ user: { id: result.meta.last_row_id, displayName, role, tokenHint }, token }, 201);
  });

  app.delete('/api/admin/users/:id', async (c) => {
    const db = getDb(c);
    const userId = Number(c.req.param('id'));
    if (!Number.isFinite(userId)) {
      return c.json({ error: 'รหัสผู้ดูแลไม่ถูกต้อง' }, 400);
    }
    const actor = c.get('admin');
    if (actor.id === userId) {
      return c.json({ error: 'ถอนสิทธิ์ตัวเองไม่ได้ ให้เจ้าของงานคนอื่นเป็นผู้ถอน' }, 400);
    }
    const existing = await db
      .prepare('SELECT id, display_name, revoked_at FROM admin_users WHERE id = ?')
      .bind(userId)
      .first();
    if (!existing) {
      return c.json({ error: 'ไม่พบผู้ดูแลที่ต้องการถอนสิทธิ์' }, 404);
    }
    if (!existing.revoked_at) {
      await db.prepare("UPDATE admin_users SET revoked_at = datetime('now') WHERE id = ?").bind(userId).run();
      await logAdminAction(c, 'admin_user.revoke', existing.display_name);
    }
    return c.json({ ok: true });
  });

  app.get('/api/admin/audit', async (c) => {
    const limit = Math.max(1, Math.min(500, Number(c.req.query('limit') ?? 100) || 100));
    const { results } = await getDb(c)
      .prepare(
        'SELECT id, actor_name, actor_role, action, target, created_at FROM admin_audit ORDER BY id DESC LIMIT ?',
      )
      .bind(limit)
      .all();
    return c.json({
      entries: results.map((r) => ({
        id: Number(r.id),
        actorName: r.actor_name,
        actorRole: r.actor_role,
        action: r.action,
        target: r.target,
        createdAt: r.created_at,
      })),
    });
  });

  // === รูปที่ผู้ใช้อัปโหลด (data URL ใน DB) ส่งเป็นไฟล์ภาพจริง แคชได้ด้วย ?v= ===
  function dataUrlResponse(c, dataUrl, cacheControl) {
    const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) return c.json({ error: 'ไม่พบรูปภาพ' }, 404);
    const raw = atob(m[2]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return new Response(bytes, {
      headers: {
        'Content-Type': `image/${m[1] === 'jpg' ? 'jpeg' : m[1]}`,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  app.get('/api/img/avatar/:volunteerId', async (c) => {
    const row = await getDb(c)
      .prepare('SELECT custom_avatar_url FROM volunteers WHERE id = ?')
      .bind(c.req.param('volunteerId'))
      .first();
    return dataUrlResponse(c, row?.custom_avatar_url, 'public, max-age=31536000, immutable');
  });

  app.get('/api/img/joy/:postId', async (c) => {
    const row = await getDb(c)
      .prepare('SELECT image_url FROM joy_posts WHERE id = ?')
      .bind(Number(c.req.param('postId')))
      .first();
    return dataUrlResponse(c, row?.image_url, 'public, max-age=31536000, immutable');
  });

  // รูปเซลฟี่เช็กอินดูได้เฉพาะเจ้าของ (ระดับเดียวกับ /api/state)
  app.get('/api/img/checkin/:checkinId', async (c) => {
    const row = await getDb(c)
      .prepare('SELECT bonus_photo_url FROM daily_checkins WHERE id = ? AND volunteer_id = ?')
      .bind(Number(c.req.param('checkinId')), String(c.req.query('volunteerId') ?? ''))
      .first();
    return dataUrlResponse(c, row?.bonus_photo_url, 'private, max-age=31536000, immutable');
  });

  app.get('/api/health', async (c) => {
    const db = getDb(c);
    const [stopsRow, dirRow, dmRow] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS stops FROM route_stops').first(),
      db.prepare('SELECT COUNT(*) AS total FROM member_directory').first(),
      db.prepare('SELECT COUNT(*) AS total FROM daily_missions').first(),
    ]);
    return c.json({
      ok: true,
      engine: 'sqlite',
      stopsCount: Number(stopsRow?.stops ?? 0),
      dailyMissionsCount: Number(dmRow?.total ?? 0),
      directoryCount: Number(dirRow?.total ?? 0),
    });
  });

  // คำสอนหลวงปู่ทั้งชุด (ฝั่งแอปสุ่มเองเพื่อไม่ให้ได้บทซ้ำจนกว่าจะครบ) เนื้อหาเปลี่ยนน้อยจึงแคชได้ 1 ชม.
  app.get('/api/teachings', async (c) => {
    const { results } = await getDb(c)
      .prepare('SELECT id, title, body, taught_on AS taughtOn FROM teachings ORDER BY id')
      .all();
    c.header('Cache-Control', 'public, max-age=3600');
    return c.json({ teachings: results });
  });

  app.get('/api/avatar', async (c) => {
    const p = String(c.req.query('p') ?? '').trim();
    if (!SAFE_AVATAR_RE.test(p)) {
      return c.json({ error: 'Invalid avatar path' }, 400);
    }
    const upstream = await fetch(`https://www.v-peace.com/assets/img/profile/${p}`, {
      headers: { 'User-Agent': 'DhammayatraQuest/1.0' },
    });
    if (!upstream.ok) {
      return c.body(null, 404);
    }
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    return new Response(upstream.body, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  });

  app.get('/api/directory/search', async (c) => {
    const db = getDb(c);
    const q = String(c.req.query('q') ?? '').trim();
    const level = String(c.req.query('level') ?? '').trim();
    const status = String(c.req.query('status') ?? '').trim();

    const where = [];
    const params = [];

    if (q) {
      const pattern = `%${q}%`;
      where.push('(full_name LIKE ? OR member_code LIKE ? OR department LIKE ? OR position LIKE ?)');
      params.push(pattern, pattern, pattern, pattern);
    }
    if (level && level !== 'all') {
      where.push('level = ?');
      params.push(level);
    }
    if (status && status !== 'all') {
      where.push('status = ?');
      params.push(status);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const sql = `
      SELECT member_code, full_name, position, department, level, status, merit_count, photo_path
      FROM member_directory
      ${whereSql}
      ORDER BY
        CASE status WHEN 'active' THEN 0 WHEN 'inactive' THEN 1 WHEN 'expired' THEN 2 ELSE 3 END ASC,
        CASE WHEN photo_path <> '' THEN 0 ELSE 1 END ASC,
        merit_count DESC
      LIMIT 20
    `;

    const stmt = db.prepare(sql);
    const queryResult = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();
    const totalRow = await db.prepare('SELECT COUNT(*) AS cnt FROM member_directory').first();

    return c.json({
      totalDirectory: Number(totalRow?.cnt ?? 0),
      items: queryResult.results.map((r) => ({
        memberCode: r.member_code,
        fullName: r.full_name,
        position: r.position,
        department: r.department,
        level: r.level,
        status: r.status,
        meritCount: Number(r.merit_count ?? 0),
        photoPath: r.photo_path || '',
        avatarUrl: toAvatarUrl(r.photo_path || ''),
      })),
    });
  });

  app.post('/api/auth/enter', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const rawMemberCode = String(body.memberCode ?? '').trim();
    const rawRefCode = String(body.refCode ?? '').trim();
    const firstName = String(body.firstName ?? '').trim();
    const lastName = String(body.lastName ?? '').trim();
    const nickname = String(body.nickname ?? '').trim();
    const combinedFromParts = [firstName, lastName, nickname].filter(Boolean).join(' ').trim();
    const rawDisplayName = String(body.displayName ?? '').trim() || combinedFromParts;
    const rawPin = String(body.pinCode ?? rawMemberCode ?? '').trim();
    const rawTeamName = String(body.teamName ?? 'กองรักษาบรรยากาศ').trim() || 'กองรักษาบรรยากาศ';
    const avatarEmoji = String(body.avatarEmoji ?? '🌼').trim() || '🌼';

    let dirRecord = null;
    if (rawMemberCode) {
      dirRecord = await db
        .prepare('SELECT * FROM member_directory WHERE member_code = ?')
        .bind(rawMemberCode)
        .first();
    }

    const registrationSource = dirRecord ? 'vpeace_verified' : 'self_registered';
    const memberCode = dirRecord ? dirRecord.member_code : '';
    const displayName = dirRecord ? dirRecord.full_name : rawDisplayName;
    const teamName = dirRecord ? dirRecord.department || 'กองรักษาบรรยากาศ' : rawTeamName;
    const memberLevel = dirRecord ? dirRecord.level || 'อาสาสมัคร' : String(body.memberLevel ?? 'อาสาสมัคร');
    const avatarUrl = dirRecord ? toAvatarUrl(dirRecord.photo_path || '') : '';
    const pinCode = dirRecord
      ? memberCode.length >= 4
        ? memberCode
        : `VP${memberCode.padStart(4, '0')}`
      : rawPin;

    if (!displayName || pinCode.length < 4) {
      return c.json({ error: 'กรุณาเลือกรายชื่อ หรือกรอกชื่อจริง/ชื่อเล่น และรหัส 4 หลัก' }, 400);
    }

    const existing = memberCode
      ? await db
          .prepare('SELECT * FROM volunteers WHERE member_code = ? OR (display_name = ? AND pin_code = ?)')
          .bind(memberCode, displayName, pinCode)
          .first()
      : await db
          .prepare('SELECT * FROM volunteers WHERE display_name = ? AND pin_code = ?')
          .bind(displayName, pinCode)
          .first();

    if (existing) {
      if (dirRecord && existing.registration_source !== 'vpeace_verified') {
        await db
          .prepare(
            `UPDATE volunteers
             SET member_code = ?, avatar_url = ?, team_name = ?, member_level = ?, registration_source = 'vpeace_verified'
             WHERE id = ?`,
          )
          .bind(memberCode, avatarUrl, teamName, memberLevel, existing.id)
          .run();
      }
      const fresh = await db.prepare('SELECT * FROM volunteers WHERE id = ?').bind(existing.id).first();
      return c.json({ volunteer: fresh, isNew: false });
    }

    const id = makeVolunteerId();
    await db
      .prepare(
        `INSERT INTO volunteers (
           id, display_name, first_name, last_name, nickname,
           pin_code, team_name, avatar_emoji, avatar_url,
           member_code, member_level, registration_source
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        displayName,
        dirRecord ? '' : firstName,
        dirRecord ? '' : lastName,
        dirRecord ? '' : nickname,
        pinCode,
        teamName,
        avatarEmoji,
        avatarUrl,
        memberCode,
        memberLevel,
        registrationSource,
      )
      .run();

    if (rawRefCode && rawRefCode !== id) {
      const referrer = await db.prepare('SELECT id FROM volunteers WHERE id = ?').bind(rawRefCode).first();
      if (referrer) {
        await db
          .prepare(
            `INSERT OR IGNORE INTO referrals (referrer_id, referred_id, status, referrer_points, referred_points)
             VALUES (?, ?, 'pending', 30, 20)`,
          )
          .bind(referrer.id, id)
          .run();
      }
    }

    const created = await db.prepare('SELECT * FROM volunteers WHERE id = ?').bind(id).first();
    return c.json({ volunteer: created, isNew: true }, 201);
  });

  app.get('/api/state', async (c) => {
    const db = getDb(c);
    const volunteerId = c.req.query('volunteerId');
    if (!volunteerId) {
      return c.json({ error: 'กรุณาระบุ volunteerId' }, 400);
    }

    const volunteer = await db.prepare('SELECT * FROM volunteers WHERE id = ?').bind(volunteerId).first();
    if (!volunteer) {
      return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    }

    const todayDate = getTodayDate();
    const [meritPoints, todayPoints, routeStops, tracks, coop, recentBlessings, teamRows, todayTeamCheckins] =
      await Promise.all([
        computeVolunteerMerit(db, volunteerId),
        computeVolunteerTodayMerit(db, volunteerId, todayDate),
        buildRouteStopsState(db, volunteerId, todayDate, isDayLockOn(c)),
        buildMissionTracksState(db, volunteerId),
        computeTeamCoopSummary(db),
        fetchRecentBlessings(db),
        db
          .prepare(
            `SELECT id, display_name, avatar_emoji, avatar_url, custom_avatar_url
             FROM volunteers
             WHERE team_name = ?
             ORDER BY created_at DESC
             LIMIT 12`,
          )
          .bind(volunteer.team_name)
          .all(),
        db
          .prepare(
            `SELECT DISTINCT dc.volunteer_id
             FROM daily_checkins dc
             JOIN volunteers v ON v.id = dc.volunteer_id
             LEFT JOIN route_stops rs ON rs.id = dc.stop_id
             WHERE v.team_name = ? AND (date(dc.checked_in_at) = ? OR rs.unlock_date = ?)`,
          )
          .bind(volunteer.team_name, todayDate, todayDate)
          .all(),
      ]);

    const checkedTodaySet = new Set((todayTeamCheckins.results ?? []).map((r) => String(r.volunteer_id)));
    const otherTeammates = (teamRows.results ?? []).filter((r) => String(r.id) !== String(volunteerId));
    const checkedOther = otherTeammates.find((r) => checkedTodaySet.has(String(r.id)));
    const featuredRow = checkedOther ?? otherTeammates[0] ?? null;

    const buddyDuo = {
      teamName: String(volunteer.team_name || 'ทีมอาสาสมัคร'),
      checkedInTodayCount: checkedTodaySet.size,
      totalTeamMembers: Math.max((teamRows.results ?? []).length, 1),
      featuredBuddy: featuredRow
        ? {
            volunteerId: String(featuredRow.id),
            displayName: String(featuredRow.display_name || 'เพื่อนร่วมบุญ'),
            avatarEmoji: String(featuredRow.avatar_emoji || '🙏'),
            avatarUrl: resolveAvatarUrl(featuredRow),
            checkedInToday: checkedTodaySet.has(String(featuredRow.id)),
          }
        : null,
      teammatesPreview: otherTeammates.slice(0, 3).map((r) => ({
        volunteerId: String(r.id),
        displayName: String(r.display_name || 'เพื่อนร่วมบุญ'),
        avatarEmoji: String(r.avatar_emoji || '🙏'),
        avatarUrl: resolveAvatarUrl(r),
      })),
    };

    const unlockedStops = routeStops.filter((s) => !s.isDateLocked);
    const currentDay = unlockedStops.length > 0 ? unlockedStops[unlockedStops.length - 1].dayNumber : 1;
    const dailyMissionsCompleted = routeStops.reduce((sum, s) => sum + s.dailyMissionsCompletedCount, 0);
    const totalDailyMissions = routeStops.reduce((sum, s) => sum + s.dailyMissionsTotalCount, 0);

    return c.json({
      todayDate,
      currentDay,
      totalDays: routeStops.length || TOTAL_TRIP_DAYS,
      volunteer: {
        id: volunteer.id,
        displayName: volunteer.display_name,
        teamName: volunteer.team_name,
        avatarEmoji: volunteer.avatar_emoji,
        avatarUrl: resolveAvatarUrl(volunteer),
        vpeaceAvatarUrl: volunteer.avatar_url || '',
        customAvatarUrl: avatarSrc(volunteer.id, volunteer.custom_avatar_url, ''),
        memberCode: volunteer.member_code || '',
        memberLevel: volunteer.member_level || 'อาสาสมัคร',
        registrationSource: volunteer.registration_source || 'self_registered',
        largeTextMode: Boolean(volunteer.large_text_mode),
      },
      rank: computeRank(meritPoints),
      stats: {
        daysCheckedIn: routeStops.filter((s) => s.checkin !== null).length,
        totalStops: routeStops.length,
        missionsCompleted: tracks.reduce((sum, t) => sum + t.completedCount, 0),
        totalMissions: tracks.reduce((sum, t) => sum + t.totalCount, 0),
        dailyMissionsCompleted,
        totalDailyMissions,
        todayPoints,
      },
      routeStops,
      tracks,
      coop,
      buddyDuo,
      referral: await (async () => {
        const counts = await db
          .prepare(
            `SELECT
               SUM(CASE WHEN status = 'rewarded' THEN 1 ELSE 0 END) AS rewarded_cnt,
               SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_cnt
             FROM referrals
             WHERE referrer_id = ?`,
          )
          .bind(volunteerId)
          .first();
        return {
          rewardedCount: Number(counts?.rewarded_cnt ?? 0),
          pendingCount: Number(counts?.pending_cnt ?? 0),
          maxRewarded: 10,
          referrerBonus: 30,
          friendBonus: 20,
        };
      })(),
      recentBlessings,
    });
  });

  app.post('/api/preferences', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '');
    const largeTextMode = body.largeTextMode ? 1 : 0;

    if (!volunteerId) {
      return c.json({ error: 'กรุณาระบุ volunteerId' }, 400);
    }

    await db
      .prepare('UPDATE volunteers SET large_text_mode = ? WHERE id = ?')
      .bind(largeTextMode, volunteerId)
      .run();

    return c.json({ ok: true, largeTextMode: Boolean(largeTextMode) });
  });

  app.post('/api/profile/avatar', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '').trim();
    const customAvatarUrl = String(body.customAvatarUrl ?? '').trim();

    if (!volunteerId) {
      return c.json({ error: 'กรุณาระบุ volunteerId' }, 400);
    }
    if (!isValidUploadedImage(customAvatarUrl)) {
      return c.json({ error: 'ไฟล์รูปโปรไฟล์ไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด' }, 400);
    }

    const volunteer = await db.prepare('SELECT * FROM volunteers WHERE id = ?').bind(volunteerId).first();
    if (!volunteer) {
      return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    }

    await db
      .prepare('UPDATE volunteers SET custom_avatar_url = ? WHERE id = ?')
      .bind(customAvatarUrl, volunteerId)
      .run();

    const updated = { ...volunteer, custom_avatar_url: customAvatarUrl };
    return c.json({
      ok: true,
      customAvatarUrl,
      avatarUrl: resolveAvatarUrl(updated),
    });
  });

  app.post('/api/checkin', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '');
    const note = String(body.note ?? '').trim().slice(0, 200);
    const qrToken = String(body.qrCodeToken ?? '').trim().toUpperCase();
    const dailyCode = String(body.dailyCode ?? '').trim().toUpperCase();
    const stopIdInput = body.stopId ? Number(body.stopId) : null;
    const bonusPhotoUrl = String(body.bonusPhotoUrl ?? '').trim();

    if (!volunteerId) {
      return c.json({ error: 'กรุณาเข้าสู่ระบบก่อนเช็กอิน' }, 400);
    }
    if (bonusPhotoUrl && !isValidUploadedImage(bonusPhotoUrl)) {
      return c.json({ error: 'ไฟล์รูปภาพที่แนบไม่ถูกต้องหรือใหญ่เกินกำหนด' }, 400);
    }

    // เช็กอินต้องใช้รหัส QR หรือโค้ดประจำวันที่ติดไว้หน้างานเท่านั้น
    // (ไม่ส่งรหัสไปที่มือถือผู้ใช้ และไม่รับเช็กอินด้วยเลขจุดอย่างเดียว)
    const lookupCode = qrToken || dailyCode;
    if (!lookupCode) {
      return c.json({ error: 'กรุณาสแกน QR หรือกรอกโค้ดประจำวันที่หน้างาน' }, 400);
    }
    const stop = await db
      .prepare(
        "SELECT * FROM route_stops WHERE UPPER(qr_code_token) = ? OR (daily_code <> '' AND UPPER(daily_code) = ?)",
      )
      .bind(lookupCode, lookupCode)
      .first();

    if (!stop) {
      return c.json({ error: 'ไม่พบรหัสจุดเช็กอิน กรุณาตรวจสอบรหัส QR หรือโค้ดประจำวันอีกครั้ง' }, 404);
    }
    if (stopIdInput && Number(stop.id) !== stopIdInput) {
      return c.json(
        { error: `โค้ดนี้เป็นของวันที่ ${Number(stop.day_number)} กรุณาใช้โค้ดที่ติดไว้ของจุดวันนี้` },
        400,
      );
    }

    const todayDate = getTodayDate();
    if (isDayLockOn(c) && stop.unlock_date && String(stop.unlock_date) > todayDate) {
      return c.json({ error: lockedDayMessage(stop.unlock_date), dateLocked: true }, 403);
    }

    const already = await db
      .prepare('SELECT id FROM daily_checkins WHERE volunteer_id = ? AND stop_id = ?')
      .bind(volunteerId, Number(stop.id))
      .first();

    if (already) {
      return c.json({ error: `คุณเช็กอินจุด "${stop.landmark_name}" เรียบร้อยแล้ว`, alreadyCheckedIn: true }, 409);
    }

    const method = qrToken ? 'qr' : 'daily_code';
    const bonusPoints = bonusPhotoUrl ? SELFIE_BONUS_POINTS : 0;

    await db
      .prepare(
        `INSERT INTO daily_checkins (volunteer_id, stop_id, note, method, bonus_photo_url, bonus_points)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(volunteerId, Number(stop.id), note, method, bonusPhotoUrl, bonusPoints)
      .run();

    // Compute consecutive check-in streak & award Adopt Me milestone bonuses once (3 days +30, 7 days +100)
    const [{ results: allStops }, { results: myCheckins }] = await Promise.all([
      db
        .prepare('SELECT id, day_number, unlock_date FROM route_stops ORDER BY day_number ASC')
        .all(),
      db.prepare('SELECT stop_id FROM daily_checkins WHERE volunteer_id = ?').bind(volunteerId).all(),
    ]);
    const checkedIds = new Set(myCheckins.map((r) => Number(r.stop_id)));
    // คำนวณสตรีคสูงสุดจากวันที่เช็กอินต่อเนื่องกัน (รองรับกรณีเปิดให้เข้าทำได้ครบทั้ง 31 วัน)
    let streakDays = 0;
    let currentRun = 0;
    for (let i = 0; i < allStops.length; i++) {
      if (checkedIds.has(Number(allStops[i].id))) {
        currentRun += 1;
        if (currentRun > streakDays) streakDays = currentRun;
      } else {
        currentRun = 0;
      }
    }

    let streakBonusPoints = 0;
    let streakMilestone = null;
    for (const milestone of [
      { days: 3, points: 30 },
      { days: 7, points: 100 },
    ]) {
      if (streakDays >= milestone.days) {
        const resBonus = await db
          .prepare(
            `INSERT OR IGNORE INTO joy_reward_events (volunteer_id, event_key, points, reward_date)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(volunteerId, `streak:${milestone.days}`, milestone.points, todayDate)
          .run();
        if (Number(resBonus.meta?.changes ?? 0) > 0) {
          streakBonusPoints += milestone.points;
          streakMilestone = milestone.days;
        }
      }
    }

    // Award Win-Win referral bonus on the invited friend's first check-in (referrer +30 cap 10, friend +20)
    let referralBonusPoints = 0;
    const pendingRef = await db
      .prepare("SELECT * FROM referrals WHERE referred_id = ? AND status = 'pending'")
      .bind(volunteerId)
      .first();
    if (pendingRef) {
      const refCountRow = await db
        .prepare("SELECT COUNT(*) AS cnt FROM referrals WHERE referrer_id = ? AND status = 'rewarded'")
        .bind(pendingRef.referrer_id)
        .first();
      const rewardedSoFar = Number(refCountRow?.cnt ?? 0);

      if (rewardedSoFar < 10) {
        await db
          .prepare(
            `INSERT OR IGNORE INTO joy_reward_events (volunteer_id, event_key, points, reward_date)
             VALUES (?, ?, 30, ?)`,
          )
          .bind(pendingRef.referrer_id, `ref_out:${volunteerId}`, todayDate)
          .run();
      }
      const friendRes = await db
        .prepare(
          `INSERT OR IGNORE INTO joy_reward_events (volunteer_id, event_key, points, reward_date)
           VALUES (?, ?, 20, ?)`,
        )
        .bind(volunteerId, `ref_in:${pendingRef.referrer_id}`, todayDate)
        .run();
      if (Number(friendRes.meta?.changes ?? 0) > 0) {
        referralBonusPoints = 20;
      }
      await db
        .prepare("UPDATE referrals SET status = 'rewarded', rewarded_at = datetime('now') WHERE id = ?")
        .bind(pendingRef.id)
        .run();
    }

    const totalMerit = await computeVolunteerMerit(db, volunteerId);
    return c.json({
      ok: true,
      stopId: Number(stop.id),
      earnedPoints: Number(stop.merit_points) + bonusPoints + streakBonusPoints + referralBonusPoints,
      basePoints: Number(stop.merit_points),
      bonusPoints,
      streakDays,
      streakBonusPoints,
      streakMilestone,
      referralBonusPoints,
      stopTitle: stop.title,
      landmarkName: stop.landmark_name,
      rank: computeRank(totalMerit),
    });
  });

  app.post('/api/checkin/photo', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '').trim();
    const stopId = Number(body.stopId);
    const photoDataUrl = String(body.photoDataUrl ?? '').trim();

    if (!volunteerId || !Number.isFinite(stopId)) {
      return c.json({ error: 'ข้อมูลจุดเช็กอินไม่ถูกต้อง' }, 400);
    }
    if (!photoDataUrl || !isValidUploadedImage(photoDataUrl)) {
      return c.json({ error: 'กรุณาแนบรูปภาพที่ถูกต้อง (ขนาดไม่เกิน 250 KB)' }, 400);
    }

    const checkin = await db
      .prepare('SELECT id, bonus_points FROM daily_checkins WHERE volunteer_id = ? AND stop_id = ?')
      .bind(volunteerId, stopId)
      .first();

    if (!checkin) {
      return c.json({ error: 'กรุณาเช็กอินจุดนี้ก่อนแนบรูปภาพครับ' }, 400);
    }

    const alreadyAwarded = Number(checkin.bonus_points ?? 0) > 0;
    const earnedBonusPoints = alreadyAwarded ? 0 : SELFIE_BONUS_POINTS;

    await db
      .prepare('UPDATE daily_checkins SET bonus_photo_url = ?, bonus_points = ? WHERE id = ?')
      .bind(photoDataUrl, SELFIE_BONUS_POINTS, Number(checkin.id))
      .run();

    const totalMerit = await computeVolunteerMerit(db, volunteerId);
    return c.json({
      ok: true,
      earnedBonusPoints,
      totalBonusPoints: SELFIE_BONUS_POINTS,
      bonusPhotoUrl: photoDataUrl,
      rank: computeRank(totalMerit),
    });
  });

  app.post('/api/daily-missions/:id/complete', async (c) => {
    const db = getDb(c);
    const dailyMissionId = Number(c.req.param('id'));
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '');
    const reflectionNote = String(body.reflectionNote ?? '').trim().slice(0, 280);
    const buddyName = String(body.buddyName ?? '').trim().slice(0, 60);

    if (!volunteerId || !Number.isFinite(dailyMissionId)) {
      return c.json({ error: 'ข้อมูลภารกิจประจำวันไม่ถูกต้อง' }, 400);
    }

    const mission = await db
      .prepare(
        `SELECT dm.*, rs.unlock_date, rs.day_number
         FROM daily_missions dm
         JOIN route_stops rs ON rs.id = dm.stop_id
         WHERE dm.id = ?`,
      )
      .bind(dailyMissionId)
      .first();

    if (!mission) {
      return c.json({ error: 'ไม่พบภารกิจประจำวันที่เลือก' }, 404);
    }

    const todayDate = getTodayDate();
    if (isDayLockOn(c) && mission.unlock_date && String(mission.unlock_date) > todayDate) {
      return c.json({ error: lockedDayMessage(mission.unlock_date), dateLocked: true }, 403);
    }

    const exists = await db
      .prepare(
        'SELECT id FROM daily_mission_completions WHERE volunteer_id = ? AND daily_mission_id = ?',
      )
      .bind(volunteerId, dailyMissionId)
      .first();

    if (exists) {
      return c.json({ error: 'คุณพิชิตภารกิจนี้แล้ว อนุโมทนาบุญครับ!', alreadyCompleted: true }, 409);
    }

    await db
      .prepare(
        `INSERT INTO daily_mission_completions (volunteer_id, daily_mission_id, reflection_note, buddy_name)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(volunteerId, dailyMissionId, reflectionNote, buddyName)
      .run();

    const totalMerit = await computeVolunteerMerit(db, volunteerId);
    return c.json({
      ok: true,
      stopId: Number(mission.stop_id),
      earnedPoints: Number(mission.merit_points),
      missionTitle: mission.title,
      isBoss: Boolean(mission.is_boss),
      rank: computeRank(totalMerit),
    });
  });

  app.post('/api/missions/:id/complete', async (c) => {
    const db = getDb(c);
    const missionId = Number(c.req.param('id'));
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '');
    const reflectionNote = String(body.reflectionNote ?? '').trim().slice(0, 280);
    const buddyName = String(body.buddyName ?? '').trim().slice(0, 60);

    if (!volunteerId || !Number.isFinite(missionId)) {
      return c.json({ error: 'ข้อมูลภารกิจไม่ถูกต้อง' }, 400);
    }

    const mission = await db.prepare('SELECT * FROM missions WHERE id = ?').bind(missionId).first();
    if (!mission) {
      return c.json({ error: 'ไม่พบภารกิจที่เลือก' }, 404);
    }

    if (Number(mission.level_order) > 1) {
      const prevMission = await db
        .prepare('SELECT id FROM missions WHERE track_id = ? AND level_order = ?')
        .bind(Number(mission.track_id), Number(mission.level_order) - 1)
        .first();

      if (prevMission) {
        const prevDone = await db
          .prepare('SELECT id FROM mission_completions WHERE volunteer_id = ? AND mission_id = ?')
          .bind(volunteerId, Number(prevMission.id))
          .first();

        if (!prevDone) {
          return c.json({ error: 'กรุณาพิชิตภารกิจขั้นก่อนหน้าเพื่อปลดล็อกด่านนี้ก่อนนะครับ' }, 403);
        }
      }
    }

    const exists = await db
      .prepare('SELECT id FROM mission_completions WHERE volunteer_id = ? AND mission_id = ?')
      .bind(volunteerId, missionId)
      .first();

    if (exists) {
      return c.json({ error: 'คุณพิชิตภารกิจนี้แล้ว อนุโมทนาบุญครับ!', alreadyCompleted: true }, 409);
    }

    await db
      .prepare(
        `INSERT INTO mission_completions (volunteer_id, mission_id, reflection_note, buddy_name)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(volunteerId, missionId, reflectionNote, buddyName)
      .run();

    const totalMerit = await computeVolunteerMerit(db, volunteerId);
    return c.json({
      ok: true,
      earnedPoints: Number(mission.merit_points),
      missionTitle: mission.title,
      isBoss: Boolean(mission.is_boss),
      rank: computeRank(totalMerit),
    });
  });

  app.get('/api/leaderboard', async (c) => {
    const db = getDb(c);
    const volunteerId = String(c.req.query('volunteerId') ?? '').trim();
    const todayDate = getTodayDate();

    const [{ results: allVolunteers }, { results: dailyDeptRows }, { results: stops }, { results: todayRows }] = await Promise.all([
      db
        .prepare(
          `SELECT v.id, v.display_name, v.team_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url, v.created_at,
                  v.registration_source,
                  ${VOLUNTEER_MERIT_SQL} AS merit_points
           FROM volunteers v
           ORDER BY merit_points DESC, v.created_at ASC`,
        )
        .all(),
      db
        .prepare(
          `SELECT team_name, SUM(pts) AS today_points
           FROM (
             SELECT v.team_name, COALESCE(SUM(rs.merit_points + COALESCE(dc.bonus_points, 0)), 0) AS pts
             FROM daily_checkins dc
             JOIN volunteers v ON v.id = dc.volunteer_id
             JOIN route_stops rs ON rs.id = dc.stop_id
             WHERE date(dc.checked_in_at, '+7 hours') = ?
               AND COALESCE(v.registration_source, '') <> 'demo_seed'
             GROUP BY v.team_name
             UNION ALL
             SELECT v.team_name, COALESCE(SUM(m.merit_points), 0) AS pts
             FROM mission_completions mc
             JOIN volunteers v ON v.id = mc.volunteer_id
             JOIN missions m ON m.id = mc.mission_id
             WHERE date(mc.completed_at, '+7 hours') = ?
               AND COALESCE(v.registration_source, '') <> 'demo_seed'
             GROUP BY v.team_name
             UNION ALL
             SELECT v.team_name, COALESCE(SUM(dm.merit_points), 0) AS pts
             FROM daily_mission_completions dmc
             JOIN volunteers v ON v.id = dmc.volunteer_id
             JOIN daily_missions dm ON dm.id = dmc.daily_mission_id
             WHERE date(dmc.completed_at, '+7 hours') = ?
               AND COALESCE(v.registration_source, '') <> 'demo_seed'
             GROUP BY v.team_name
             UNION ALL
             SELECT v.team_name, COALESCE(SUM(jr.points), 0) AS pts
             FROM joy_reward_events jr
             JOIN volunteers v ON v.id = jr.volunteer_id
             WHERE jr.reward_date = ?
               AND COALESCE(v.registration_source, '') <> 'demo_seed'
             GROUP BY v.team_name
           )
           GROUP BY team_name
           ORDER BY today_points DESC
           LIMIT 1`,
        )
        .bind(todayDate, todayDate, todayDate, todayDate)
        .all(),
      db.prepare('SELECT day_number, unlock_date FROM route_stops ORDER BY day_number ASC').all(),
      // ดวงบุญที่ได้ "วันนี้" (เวลาไทย) ต่อคน: เช็กอิน + ภารกิจ + ภารกิจรายวัน + โบนัส
      db
        .prepare(
          `SELECT volunteer_id, SUM(pts) AS today_points
           FROM (
             SELECT dc.volunteer_id, rs.merit_points + COALESCE(dc.bonus_points, 0) AS pts
             FROM daily_checkins dc JOIN route_stops rs ON rs.id = dc.stop_id
             WHERE date(dc.checked_in_at, '+7 hours') = ?
             UNION ALL
             SELECT mc.volunteer_id, m.merit_points AS pts
             FROM mission_completions mc JOIN missions m ON m.id = mc.mission_id
             WHERE date(mc.completed_at, '+7 hours') = ?
             UNION ALL
             SELECT dmc.volunteer_id, dm.merit_points AS pts
             FROM daily_mission_completions dmc JOIN daily_missions dm ON dm.id = dmc.daily_mission_id
             WHERE date(dmc.completed_at, '+7 hours') = ?
             UNION ALL
             SELECT jr.volunteer_id, jr.points AS pts
             FROM joy_reward_events jr
             WHERE jr.reward_date = ?
           )
           GROUP BY volunteer_id
           HAVING SUM(pts) > 0`,
        )
        .bind(todayDate, todayDate, todayDate, todayDate)
        .all(),
    ]);

    const rankedIndividuals = allVolunteers.map((v, idx) => {
      const pts = Number(v.merit_points ?? 0);
      return {
        position: idx + 1,
        id: v.id,
        displayName: v.display_name,
        teamName: v.team_name,
        avatarEmoji: v.avatar_emoji,
        avatarUrl: resolveAvatarUrl(v),
        meritPoints: pts,
        rank: computeRank(pts),
        isDemo: v.registration_source === 'demo_seed',
      };
    });

    // Department ranking counts real RBK departments only: demo accounts
    // (registration_source = demo_seed, e.g. "ทีมปทุมธานี 1") stay out of it.
    const deptTotals = new Map();
    for (const v of rankedIndividuals) {
      if (v.isDemo) continue;
      const key = v.teamName || 'กองรักษาบรรยากาศ';
      const entry = deptTotals.get(key) ?? { teamName: key, totalMerit: 0, memberCount: 0 };
      entry.totalMerit += v.meritPoints;
      entry.memberCount += 1;
      deptTotals.set(key, entry);
    }

    const topDepartments = [...deptTotals.values()]
      .sort((a, b) => b.totalMerit - a.totalMerit)
      .slice(0, 5)
      .map((d, idx) => ({
        position: idx + 1,
        ...d,
      }));

    // Daily view: same people, ranked by points earned today only (rank emblem still from the total).
    const todayById = new Map(todayRows.map((r) => [r.volunteer_id, Number(r.today_points ?? 0)]));
    const dailyRanked = rankedIndividuals
      .filter((v) => (todayById.get(v.id) ?? 0) > 0)
      .map((v) => ({ ...v, meritPoints: todayById.get(v.id) ?? 0 }))
      .sort((a, b) => b.meritPoints - a.meritPoints || a.position - b.position)
      .map((v, idx) => ({ ...v, position: idx + 1 }));

    const dailyDeptTotals = new Map();
    for (const v of dailyRanked) {
      if (v.isDemo) continue;
      const key = v.teamName || 'กองรักษาบรรยากาศ';
      const entry = dailyDeptTotals.get(key) ?? { teamName: key, totalMerit: 0, memberCount: 0 };
      entry.totalMerit += v.meritPoints;
      entry.memberCount += 1;
      dailyDeptTotals.set(key, entry);
    }
    const dailyDepartments = [...dailyDeptTotals.values()]
      .sort((a, b) => b.totalMerit - a.totalMerit)
      .slice(0, 5)
      .map((d, idx) => ({ position: idx + 1, ...d }));

    const stripDemo = (v) => {
      if (!v) return null;
      const { isDemo: _isDemo, ...rest } = v;
      return rest;
    };

    const dailyTop = dailyDeptRows[0]
      ? { teamName: dailyDeptRows[0].team_name, todayPoints: Number(dailyDeptRows[0].today_points ?? 0) }
      : topDepartments[0]
        ? { teamName: topDepartments[0].teamName, todayPoints: 0 }
        : null;

    const unlockedDays = stops.filter((s) => !s.unlock_date || todayDate >= s.unlock_date);
    const currentDay = unlockedDays.length > 0 ? Number(unlockedDays[unlockedDays.length - 1].day_number) : 1;

    return c.json({
      todayDate,
      currentDay,
      totalDays: stops.length || TOTAL_TRIP_DAYS,
      dailyTopDepartment: dailyTop,
      topIndividuals: rankedIndividuals.slice(0, 10).map(({ isDemo: _isDemo, ...v }) => v),
      topDepartments,
      dailyIndividuals: dailyRanked.slice(0, 10).map(stripDemo),
      dailyDepartments,
      currentUserDaily: volunteerId ? stripDemo(dailyRanked.find((v) => v.id === volunteerId)) : null,
      currentUser: (() => {
        const me = volunteerId ? rankedIndividuals.find((v) => v.id === volunteerId) : null;
        if (!me) return null;
        const { isDemo: _isDemo, ...rest } = me;
        return rest;
      })(),
    });
  });

  app.get('/api/admin/summary', async (c) => {
    const db = getDb(c);
    const todayDate = getTodayDate();
    const [coop, { results: volunteers }, { results: stops }, { results: tracks }, dirRow, refRow, miniRow] =
      await Promise.all([
        computeTeamCoopSummary(db),
        db
          .prepare(
            `SELECT v.id, v.display_name, v.team_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url,
                    v.member_code, v.member_level, v.registration_source, v.created_at,
                    (SELECT COUNT(*) FROM daily_checkins dc WHERE dc.volunteer_id = v.id) AS days_count,
                    (SELECT COUNT(*) FROM mission_completions mc WHERE mc.volunteer_id = v.id)
                    + (SELECT COUNT(*) FROM daily_mission_completions dmc WHERE dmc.volunteer_id = v.id) AS missions_count,
                    ${VOLUNTEER_MERIT_SQL} AS merit_points
             FROM volunteers v
             ORDER BY merit_points DESC, v.created_at ASC`,
          )
          .all(),
        db
          .prepare(
            'SELECT id, day_number, title, landmark_name, qr_code_token, daily_code, unlock_date, merit_points FROM route_stops ORDER BY day_number ASC',
          )
          .all(),
        db.prepare('SELECT id, slug, title FROM mission_tracks ORDER BY sort_order ASC').all(),
        db.prepare('SELECT COUNT(*) AS cnt FROM member_directory').first(),
        db
          .prepare(
            `SELECT COUNT(*) AS total,
                    SUM(CASE WHEN status = 'rewarded' THEN 1 ELSE 0 END) AS rewarded
             FROM referrals`,
          )
          .first()
          .catch(() => null),
        db
          .prepare(
            `SELECT COUNT(*) AS players,
                    COALESCE(MAX(best_score), 0) AS top_score
             FROM minigame_scores
             WHERE play_date = ?`,
          )
          .bind(todayDate)
          .first()
          .catch(() => null),
      ]);

    const mapped = volunteers.map((v) => ({
      id: v.id,
      displayName: v.display_name,
      teamName: v.team_name,
      avatarEmoji: v.avatar_emoji,
      avatarUrl: resolveAvatarUrl(v),
      memberCode: v.member_code || '',
      memberLevel: v.member_level || 'อาสาสมัคร',
      registrationSource: v.registration_source || 'self_registered',
      daysCount: Number(v.days_count),
      missionsCount: Number(v.missions_count),
      meritPoints: Number(v.merit_points),
      rankTitle: computeRank(Number(v.merit_points)).title,
    }));

    const sourceCounts = {
      vpeaceVerified: mapped.filter((v) => v.registrationSource === 'vpeace_verified').length,
      selfRegistered: mapped.filter((v) => v.registrationSource === 'self_registered').length,
      demoSeed: mapped.filter((v) => v.registrationSource === 'demo_seed').length,
    };

    return c.json({
      coop,
      directoryCount: Number(dirRow?.cnt ?? 0),
      sourceCounts,
      referralStats: {
        total: Number(refRow?.total ?? 0),
        rewarded: Number(refRow?.rewarded ?? 0),
      },
      minigameToday: {
        players: Number(miniRow?.players ?? 0),
        topScore: Number(miniRow?.top_score ?? 0),
      },
      volunteers: mapped,
      stops,
      tracks,
    });
  });

  app.post('/api/admin/volunteers/:id/link-vpeace', async (c) => {
    const db = getDb(c);
    const volunteerId = c.req.param('id');
    const body = await c.req.json();
    const memberCode = String(body.memberCode ?? '').trim().replace(/^#/, '');

    if (!memberCode) {
      return c.json({ error: 'กรุณาระบุรหัสสมาชิก V-PEACE' }, 400);
    }

    const dirRecord = await db
      .prepare('SELECT * FROM member_directory WHERE member_code = ?')
      .bind(memberCode)
      .first();

    if (!dirRecord) {
      return c.json({ error: `ไม่พบรหัสสมาชิก #${memberCode} ในฐานข้อมูล V-PEACE เดิม` }, 404);
    }

    await db
      .prepare(
        `UPDATE volunteers
         SET display_name = ?, team_name = ?, member_code = ?, member_level = ?,
             avatar_url = ?, registration_source = 'vpeace_verified'
         WHERE id = ?`,
      )
      .bind(
        dirRecord.full_name,
        dirRecord.department || 'กองรักษาบรรยากาศ',
        dirRecord.member_code,
        dirRecord.level || 'อาสาสมัคร',
        toAvatarUrl(dirRecord.photo_path || ''),
        volunteerId,
      )
      .run();

    await logAdminAction(c, 'volunteer.link_vpeace', `${volunteerId} -> #${dirRecord.member_code}`);
    return c.json({ ok: true, memberCode: dirRecord.member_code, fullName: dirRecord.full_name });
  });

  app.post('/api/admin/missions', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const trackId = Number(body.trackId);
    const title = String(body.title ?? '').trim();
    const description = String(body.description ?? '').trim();
    const guidanceTip = String(body.guidanceTip ?? 'ตั้งใจทำด้วยรอยยิ้มและใจที่ผ่องใส').trim();
    const meritPoints = Math.max(10, Math.min(500, Number(body.meritPoints ?? 80)));
    const isBoss = body.isBoss ? 1 : 0;

    if (!Number.isFinite(trackId) || !title || !description) {
      return c.json({ error: 'กรุณากรอกสายทักษะ ชื่อภารกิจ และรายละเอียดให้ครบ' }, 400);
    }

    const maxRow = await db
      .prepare('SELECT COALESCE(MAX(level_order), 0) AS max_order FROM missions WHERE track_id = ?')
      .bind(trackId)
      .first();

    const nextOrder = Number(maxRow?.max_order ?? 0) + 1;
    const result = await db
      .prepare(
        `INSERT INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(trackId, nextOrder, title, description, guidanceTip, meritPoints, isBoss)
      .run();

    await logAdminAction(c, 'mission.create', `${title} (track ${trackId})`);
    return c.json({ ok: true, missionId: result.meta.last_row_id, levelOrder: nextOrder }, 201);
  });

  app.get('/api/admin/export.csv', async (c) => {
    const db = getDb(c);
    const sourceFilter = String(c.req.query('source') ?? 'all').trim();
    const allowedSources = ['vpeace_verified', 'self_registered', 'demo_seed'];
    const hasFilter = allowedSources.includes(sourceFilter);

    const sql = `
      SELECT v.display_name, v.first_name, v.last_name, v.nickname,
             v.team_name, v.member_code, v.member_level, v.registration_source,
             (SELECT COUNT(*) FROM daily_checkins dc WHERE dc.volunteer_id = v.id) AS days_count,
             (SELECT COUNT(*) FROM mission_completions mc WHERE mc.volunteer_id = v.id)
             + (SELECT COUNT(*) FROM daily_mission_completions dmc WHERE dmc.volunteer_id = v.id) AS missions_count,
             ${VOLUNTEER_MERIT_SQL} AS merit_points
      FROM volunteers v
      ${hasFilter ? 'WHERE v.registration_source = ?' : ''}
      ORDER BY v.registration_source ASC, merit_points DESC
    `;

    const stmt = db.prepare(sql);
    const { results } = hasFilter ? await stmt.bind(sourceFilter).all() : await stmt.all();

    const sourceLabelMap = {
      vpeace_verified: 'ระบบ V-PEACE เดิม (ยืนยันแล้ว)',
      self_registered: 'ลงทะเบียนใหม่ (รอนำเข้า V-PEACE)',
      demo_seed: 'ข้อมูลตัวอย่าง',
    };

    const header = [
      'รหัสสมาชิก V-PEACE',
      'สถานะฐานข้อมูล',
      'ชื่อจริง',
      'นามสกุล/ฉายา',
      'ชื่อเล่น',
      'ชื่อเต็มแสดงผล',
      'แผนก',
      'ระดับ',
      'จำนวนจุดเช็กอิน',
      'จำนวนภารกิจที่ผ่าน',
      'ดวงบุญรวม',
      'ยศอาสา',
    ];
    const lines = [header.map(escapeCsvCell).join(',')];

    for (const row of results) {
      const pts = Number(row.merit_points);
      const srcLabel = sourceLabelMap[row.registration_source] || 'ลงทะเบียนใหม่ (รอนำเข้า V-PEACE)';
      lines.push(
        [
          row.member_code ? `#${row.member_code}` : '(ยังไม่มีรหัส)',
          srcLabel,
          row.first_name || '',
          row.last_name || '',
          row.nickname || '',
          row.display_name,
          row.team_name,
          row.member_level || 'อาสาสมัคร',
          row.days_count,
          row.missions_count,
          pts,
          computeRank(pts).title,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }

    const fileSuffix = hasFilter ? `-${sourceFilter}` : '';
    const csvWithBom = `\uFEFF${lines.join('\r\n')}`;
    await logAdminAction(c, 'export.csv', `${sourceFilter} (${results.length} แถว)`);
    return new Response(csvWithBom, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="dhammayatra-volunteers${fileSuffix}.csv"`,
      },
    });
  });

  // === JOY BOARD (Community Blessings, Reactions, 1-Level Replies, @Tag Notifications) ===
  const JOY_DAILY_REWARD_CAP = 5;
  const JOY_ALLOWED_REACTIONS = ['sadhu', 'joy', 'heart'];

  async function findMentionedVolunteers(db, text, excludeVolunteerId) {
    if (!text || !text.includes('@')) return [];
    const { results: allVols } = await db
      .prepare('SELECT id, display_name, nickname FROM volunteers')
      .all();
    const matched = new Map();
    const lowerText = text.toLowerCase();
    for (const v of allVols) {
      if (v.id === excludeVolunteerId) continue;
      const fullName = String(v.display_name || '').trim();
      const firstToken = fullName.split(/\s+/)[0] || '';
      const nick = String(v.nickname || '').trim();
      const candidates = [fullName, firstToken, nick].filter((s) => s.length >= 2);
      if (candidates.some((name) => lowerText.includes(`@${name.toLowerCase()}`))) {
        matched.set(v.id, v);
      }
    }
    return [...matched.values()];
  }

  async function countTodayJoyRewards(db, volunteerId, todayDate) {
    const row = await db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM joy_reward_events WHERE volunteer_id = ? AND reward_date = ? AND event_key NOT LIKE 'streak:%' AND event_key NOT LIKE 'minigame:%' AND event_key NOT LIKE 'ref_out:%' AND event_key NOT LIKE 'ref_in:%'",
      )
      .bind(volunteerId, todayDate)
      .first();
    return Number(row?.cnt ?? 0);
  }

  async function tryAwardJoyBonus(db, volunteerId, eventKey, todayDate) {
    const beforeCount = await countTodayJoyRewards(db, volunteerId, todayDate);
    if (beforeCount >= JOY_DAILY_REWARD_CAP) {
      return { earnedPoints: 0, dailyRewardCount: beforeCount };
    }
    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO joy_reward_events (volunteer_id, event_key, points, reward_date)
         VALUES (?, ?, 5, ?)`,
      )
      .bind(volunteerId, eventKey, todayDate)
      .run();
    const earnedPoints = Number(res.meta?.changes ?? 0) > 0 ? 5 : 0;
    return {
      earnedPoints,
      dailyRewardCount: beforeCount + (earnedPoints > 0 ? 1 : 0),
    };
  }

  app.get('/api/joy-board', async (c) => {
    const db = getDb(c);
    const volunteerId = String(c.req.query('volunteerId') ?? '').trim();
    const filter = String(c.req.query('filter') ?? 'all').trim();
    const todayDate = getTodayDate();

    const viewer = volunteerId
      ? await db
          .prepare('SELECT id, display_name, nickname, team_name FROM volunteers WHERE id = ?')
          .bind(volunteerId)
          .first()
      : null;

    const [{ results: rawPosts }, { results: rawReactions }, { results: rawReplies }, { results: rawVols }] =
      await Promise.all([
        db
          .prepare(
            `SELECT p.id, p.volunteer_id, p.activity_title, p.content, p.image_url, p.created_at,
                    v.display_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url, v.team_name
             FROM joy_posts p
             JOIN volunteers v ON v.id = p.volunteer_id
             ORDER BY p.created_at DESC, p.id DESC
             LIMIT 60`,
          )
          .all(),
        db.prepare('SELECT post_id, volunteer_id, reaction_key FROM joy_reactions').all(),
        db
          .prepare(
            `SELECT r.id, r.post_id, r.volunteer_id, r.content, r.created_at,
                    v.display_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url, v.team_name
             FROM joy_replies r
             JOIN volunteers v ON v.id = r.volunteer_id
             ORDER BY r.created_at ASC, r.id ASC`,
          )
          .all(),
        db
          .prepare('SELECT id, display_name, team_name, avatar_emoji FROM volunteers ORDER BY created_at ASC LIMIT 40')
          .all(),
      ]);

    const reactByPost = new Map();
    for (const r of rawReactions) {
      const pid = Number(r.post_id);
      if (!reactByPost.has(pid)) reactByPost.set(pid, []);
      reactByPost.get(pid).push(r);
    }

    const repliesByPost = new Map();
    for (const r of rawReplies) {
      const pid = Number(r.post_id);
      if (!repliesByPost.has(pid)) repliesByPost.set(pid, []);
      repliesByPost.get(pid).push({
        id: Number(r.id),
        postId: pid,
        volunteerId: r.volunteer_id,
        displayName: r.display_name,
        avatarEmoji: r.avatar_emoji,
        avatarUrl: resolveAvatarUrl(r),
        teamName: r.team_name,
        content: r.content,
        createdAt: r.created_at,
      });
    }

    const viewerName = String(viewer?.display_name ?? '').trim().toLowerCase();
    const viewerFirst = viewerName.split(/\s+/)[0] || '';
    const viewerNick = String(viewer?.nickname ?? '').trim().toLowerCase();
    const viewerTeam = String(viewer?.team_name ?? '').trim();

    const mappedPosts = rawPosts.map((p) => {
      const pid = Number(p.id);
      const list = reactByPost.get(pid) ?? [];
      const reactions = {
        sadhu: { count: 0, active: false },
        joy: { count: 0, active: false },
        heart: { count: 0, active: false },
      };
      for (const item of list) {
        const key = item.reaction_key;
        if (reactions[key]) {
          reactions[key].count += 1;
          if (volunteerId && item.volunteer_id === volunteerId) {
            reactions[key].active = true;
          }
        }
      }
      const totalReactions = reactions.sadhu.count + reactions.joy.count + reactions.heart.count;
      const lowerBody = String(p.content ?? '').toLowerCase();
      const postReplies = repliesByPost.get(pid) ?? [];
      const replyBodies = postReplies.map((rr) => rr.content.toLowerCase()).join(' ');
      const mentionTokens = [viewerName, viewerFirst, viewerNick].filter((s) => s.length >= 2);
      const tagsMe = mentionTokens.some(
        (tok) => lowerBody.includes(`@${tok}`) || replyBodies.includes(`@${tok}`),
      );
      return {
        id: pid,
        volunteerId: p.volunteer_id,
        displayName: p.display_name,
        avatarEmoji: p.avatar_emoji,
        avatarUrl: resolveAvatarUrl(p),
        teamName: p.team_name,
        activityTitle: p.activity_title,
        content: p.content,
        imageUrl: joyImageSrc(p.id, p.image_url),
        createdAt: p.created_at,
        isMyTeam: Boolean(viewerTeam && p.team_name === viewerTeam),
        tagsMe,
        reactions,
        totalReactions,
        replies: postReplies,
      };
    });

    const filteredPosts = mappedPosts.filter((p) => {
      if (filter === 'team') return p.isMyTeam;
      if (filter === 'tagged') return p.tagsMe;
      return true;
    });

    // เรื่องราวประทับใจ: เลือกจากโพสต์ที่มีคนให้กำลังใจแล้ว และมีเนื้อหาอย่างน้อย 8 ตัวอักษร
    // (ข้ามโพสต์สั้นแบบ "ดีๆ" หรือกดลองระบบ) ไม่มีโพสต์เข้าเกณฑ์ก็ไม่แสดงการ์ด
    const spotlightCandidates = mappedPosts.filter(
      (p) => p.totalReactions > 0 && Array.from(String(p.content || '').trim()).length >= 8,
    );
    const spotlight =
      spotlightCandidates.length > 0
        ? [...spotlightCandidates].sort((a, b) => b.totalReactions - a.totalReactions)[0]
        : null;

    const [dailyRewardCount, unreadRow] = volunteerId
      ? await Promise.all([
          countTodayJoyRewards(db, volunteerId, todayDate),
          db
            .prepare(
              'SELECT COUNT(*) AS cnt FROM joy_notifications WHERE recipient_volunteer_id = ? AND is_read = 0',
            )
            .bind(volunteerId)
            .first(),
        ])
      : [0, { cnt: 0 }];

    return c.json({
      posts: filteredPosts,
      spotlight,
      dailyRewardCount,
      dailyRewardCap: JOY_DAILY_REWARD_CAP,
      tagSuggestions: rawVols.map((v) => ({
        id: v.id,
        displayName: v.display_name,
        teamName: v.team_name,
        avatarEmoji: v.avatar_emoji,
      })),
      unreadNotifications: Number(unreadRow?.cnt ?? 0),
    });
  });

  app.post('/api/joy-board/posts', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '').trim();
    const content = String(body.content ?? '').trim();
    const activityTitle = String(body.activityTitle ?? 'บันทึกความปลื้มประจำวัน').trim() || 'บันทึกความปลื้มประจำวัน';
    const imageDataUrl = String(body.imageDataUrl ?? '').trim();

    if (!volunteerId || !content) {
      return c.json({ error: 'กรุณาพิมพ์ข้อความความปลื้มก่อนโพสต์' }, 400);
    }
    if (imageDataUrl && !isValidUploadedImage(imageDataUrl)) {
      return c.json({ error: 'ไฟล์รูปภาพไม่ถูกต้องหรือมีขนาดใหญ่เกิน 250 KB' }, 400);
    }

    const author = await db
      .prepare('SELECT id, display_name FROM volunteers WHERE id = ?')
      .bind(volunteerId)
      .first();
    if (!author) {
      return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    }

    const res = await db
      .prepare(
        `INSERT INTO joy_posts (volunteer_id, activity_title, content, image_url, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(
        volunteerId,
        activityTitle.slice(0, 80),
        content.slice(0, 600),
        imageDataUrl,
        new Date().toISOString(),
      )
      .run();

    const postId = Number(res.meta.last_row_id);
    const mentioned = await findMentionedVolunteers(db, content, volunteerId);
    for (const m of mentioned) {
      await db
        .prepare(
          `INSERT INTO joy_notifications (recipient_volunteer_id, actor_name, post_id, kind, preview_text, is_read, created_at)
           VALUES (?, ?, ?, 'tag', ?, 0, ?)`,
        )
        .bind(m.id, author.display_name, postId, content.slice(0, 120), new Date().toISOString())
        .run();
    }

    return c.json({ ok: true, postId, taggedCount: mentioned.length }, 201);
  });

  app.delete('/api/joy-board/posts/:id', async (c) => {
    const db = getDb(c);
    const postId = Number(c.req.param('id'));
    const volunteerId = String(c.req.query('volunteerId') ?? '').trim();
    if (!Number.isFinite(postId) || !volunteerId) {
      return c.json({ error: 'ข้อมูลไม่ถูกต้อง' }, 400);
    }

    const post = await db
      .prepare('SELECT id, volunteer_id FROM joy_posts WHERE id = ?')
      .bind(postId)
      .first();
    if (!post) {
      return c.json({ error: 'ไม่พบโพสต์ที่ต้องการลบ' }, 404);
    }
    if (post.volunteer_id !== volunteerId) {
      return c.json({ error: 'สามารถลบได้เฉพาะโพสต์ของตนเองเท่านั้น' }, 403);
    }

    await db.prepare('DELETE FROM joy_posts WHERE id = ?').bind(postId).run();
    return c.json({ ok: true });
  });

  app.post('/api/joy-board/posts/:id/react', async (c) => {
    const db = getDb(c);
    const postId = Number(c.req.param('id'));
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '').trim();
    const reactionKey = String(body.reactionKey ?? '').trim();

    if (!Number.isFinite(postId) || !volunteerId || !JOY_ALLOWED_REACTIONS.includes(reactionKey)) {
      return c.json({ error: 'ข้อมูลไม่ถูกต้อง' }, 400);
    }

    const existing = await db
      .prepare(
        'SELECT 1 AS ok FROM joy_reactions WHERE post_id = ? AND volunteer_id = ? AND reaction_key = ?',
      )
      .bind(postId, volunteerId, reactionKey)
      .first();

    const todayDate = getTodayDate();
    if (existing) {
      await db
        .prepare('DELETE FROM joy_reactions WHERE post_id = ? AND volunteer_id = ? AND reaction_key = ?')
        .bind(postId, volunteerId, reactionKey)
        .run();
      const count = await countTodayJoyRewards(db, volunteerId, todayDate);
      return c.json({
        ok: true,
        active: false,
        earnedPoints: 0,
        dailyRewardCount: count,
        dailyRewardCap: JOY_DAILY_REWARD_CAP,
      });
    }

    await db
      .prepare(
        'INSERT OR IGNORE INTO joy_reactions (post_id, volunteer_id, reaction_key) VALUES (?, ?, ?)',
      )
      .bind(postId, volunteerId, reactionKey)
      .run();

    const bonus = await tryAwardJoyBonus(db, volunteerId, `react:${postId}:${todayDate}`, todayDate);
    return c.json({
      ok: true,
      active: true,
      earnedPoints: bonus.earnedPoints,
      dailyRewardCount: bonus.dailyRewardCount,
      dailyRewardCap: JOY_DAILY_REWARD_CAP,
    });
  });

  app.post('/api/joy-board/posts/:id/reply', async (c) => {
    const db = getDb(c);
    const postId = Number(c.req.param('id'));
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '').trim();
    const content = String(body.content ?? '').trim();

    if (!Number.isFinite(postId) || !volunteerId || !content) {
      return c.json({ error: 'กรุณาพิมพ์ข้อความตอบกลับก่อนส่ง' }, 400);
    }

    const [author, post] = await Promise.all([
      db.prepare('SELECT id, display_name FROM volunteers WHERE id = ?').bind(volunteerId).first(),
      db.prepare('SELECT id, volunteer_id FROM joy_posts WHERE id = ?').bind(postId).first(),
    ]);
    if (!author || !post) {
      return c.json({ error: 'ไม่พบโพสต์หรือข้อมูลอาสาสมัคร' }, 404);
    }

    const nowIso = new Date().toISOString();
    const res = await db
      .prepare(
        'INSERT INTO joy_replies (post_id, volunteer_id, content, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(postId, volunteerId, content.slice(0, 400), nowIso)
      .run();

    const notifiedIds = new Set();
    if (post.volunteer_id !== volunteerId) {
      await db
        .prepare(
          `INSERT INTO joy_notifications (recipient_volunteer_id, actor_name, post_id, kind, preview_text, is_read, created_at)
           VALUES (?, ?, ?, 'reply', ?, 0, ?)`,
        )
        .bind(post.volunteer_id, author.display_name, postId, content.slice(0, 120), nowIso)
        .run();
      notifiedIds.add(post.volunteer_id);
    }

    const mentioned = await findMentionedVolunteers(db, content, volunteerId);
    for (const m of mentioned) {
      if (notifiedIds.has(m.id)) continue;
      await db
        .prepare(
          `INSERT INTO joy_notifications (recipient_volunteer_id, actor_name, post_id, kind, preview_text, is_read, created_at)
           VALUES (?, ?, ?, 'tag', ?, 0, ?)`,
        )
        .bind(m.id, author.display_name, postId, content.slice(0, 120), nowIso)
        .run();
      notifiedIds.add(m.id);
    }

    const todayDate = getTodayDate();
    const bonus = await tryAwardJoyBonus(db, volunteerId, `reply:${postId}:${todayDate}`, todayDate);
    return c.json(
      {
        ok: true,
        replyId: Number(res.meta.last_row_id),
        earnedPoints: bonus.earnedPoints,
        dailyRewardCount: bonus.dailyRewardCount,
        dailyRewardCap: JOY_DAILY_REWARD_CAP,
        taggedCount: mentioned.length,
      },
      201,
    );
  });

  app.get('/api/notifications', async (c) => {
    const db = getDb(c);
    const volunteerId = String(c.req.query('volunteerId') ?? '').trim();
    if (!volunteerId) {
      return c.json({ unreadCount: 0, items: [] });
    }
    const { results } = await db
      .prepare(
        `SELECT id, post_id, actor_name, kind, preview_text, is_read, created_at
         FROM joy_notifications
         WHERE recipient_volunteer_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT 25`,
      )
      .bind(volunteerId)
      .all();

    const items = results.map((r) => ({
      id: Number(r.id),
      postId: Number(r.post_id),
      actorName: r.actor_name,
      kind: r.kind === 'reply' ? 'reply' : 'tag',
      previewText: r.preview_text,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at,
    }));

    return c.json({
      unreadCount: items.filter((i) => !i.isRead).length,
      items,
    });
  });

  app.post('/api/notifications/read', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '').trim();
    const notificationId = body.notificationId ? Number(body.notificationId) : null;
    if (!volunteerId) {
      return c.json({ ok: false }, 400);
    }
    if (notificationId && Number.isFinite(notificationId)) {
      await db
        .prepare('UPDATE joy_notifications SET is_read = 1 WHERE id = ? AND recipient_volunteer_id = ?')
        .bind(notificationId, volunteerId)
        .run();
    } else {
      await db
        .prepare('UPDATE joy_notifications SET is_read = 1 WHERE recipient_volunteer_id = ?')
        .bind(volunteerId)
        .run();
    }
    return c.json({ ok: true });
  });

  // === ADMIN JOY BOARD MODERATION ===
  app.get('/api/admin/joy-board', async (c) => {
    const db = getDb(c);
    const [{ results: rawPosts }, { results: rawReplies }, { results: rawReactions }] =
      await Promise.all([
        db
          .prepare(
            `SELECT p.id, p.volunteer_id, p.activity_title, p.content, p.image_url, p.created_at,
                    v.display_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url, v.team_name
             FROM joy_posts p
             JOIN volunteers v ON v.id = p.volunteer_id
             ORDER BY p.created_at DESC, p.id DESC
             LIMIT 100`,
          )
          .all(),
        db
          .prepare(
            `SELECT r.id, r.post_id, r.volunteer_id, r.content, r.created_at,
                    v.display_name, v.team_name
             FROM joy_replies r
             JOIN volunteers v ON v.id = r.volunteer_id
             ORDER BY r.created_at ASC, r.id ASC`,
          )
          .all(),
        db.prepare('SELECT post_id, COUNT(*) AS cnt FROM joy_reactions GROUP BY post_id').all(),
      ]);

    const reactCountMap = new Map();
    let totalReactions = 0;
    for (const r of rawReactions) {
      const cnt = Number(r.cnt ?? 0);
      reactCountMap.set(Number(r.post_id), cnt);
      totalReactions += cnt;
    }

    const repliesByPost = new Map();
    for (const r of rawReplies) {
      const pid = Number(r.post_id);
      if (!repliesByPost.has(pid)) repliesByPost.set(pid, []);
      repliesByPost.get(pid).push({
        id: Number(r.id),
        postId: pid,
        volunteerId: r.volunteer_id,
        displayName: r.display_name,
        teamName: r.team_name,
        content: r.content,
        createdAt: r.created_at,
      });
    }

    const posts = rawPosts.map((p) => {
      const pid = Number(p.id);
      const replies = repliesByPost.get(pid) ?? [];
      return {
        id: pid,
        volunteerId: p.volunteer_id,
        displayName: p.display_name,
        teamName: p.team_name,
        avatarEmoji: p.avatar_emoji,
        avatarUrl: resolveAvatarUrl(p),
        activityTitle: p.activity_title || '',
        content: p.content,
        imageUrl: joyImageSrc(p.id, p.image_url),
        createdAt: p.created_at,
        reactionCount: reactCountMap.get(pid) ?? 0,
        replies,
      };
    });

    return c.json({
      stats: {
        totalPosts: posts.length,
        totalReplies: rawReplies.length,
        totalReactions,
      },
      posts,
    });
  });

  app.delete('/api/admin/joy-board/posts/:id', async (c) => {
    const db = getDb(c);
    const postId = Number(c.req.param('id'));
    if (!Number.isFinite(postId)) {
      return c.json({ error: 'รหัสโพสต์ไม่ถูกต้อง' }, 400);
    }
    const existing = await db.prepare('SELECT id FROM joy_posts WHERE id = ?').bind(postId).first();
    if (!existing) {
      return c.json({ error: 'ไม่พบโพสต์ที่ต้องการลบ' }, 404);
    }
    await db.prepare('DELETE FROM joy_posts WHERE id = ?').bind(postId).run();
    await logAdminAction(c, 'joy_post.delete', `post ${postId}`);
    return c.json({ ok: true });
  });

  app.delete('/api/admin/joy-board/replies/:id', async (c) => {
    const db = getDb(c);
    const replyId = Number(c.req.param('id'));
    if (!Number.isFinite(replyId)) {
      return c.json({ error: 'รหัสคำตอบไม่ถูกต้อง' }, 400);
    }
    const existing = await db
      .prepare('SELECT id FROM joy_replies WHERE id = ?')
      .bind(replyId)
      .first();
    if (!existing) {
      return c.json({ error: 'ไม่พบคำตอบที่ต้องการลบ' }, 404);
    }
    await db.prepare('DELETE FROM joy_replies WHERE id = ?').bind(replyId).run();
    await logAdminAction(c, 'joy_reply.delete', `reply ${replyId}`);
    return c.json({ ok: true });
  });

  // === DAILY MINI-GAME REWARD (+20⭐ once per day, idempotent) + DAILY HIGH SCORES ===
  async function loadMinigameLeaderboard(db, todayDate, volunteerId = '') {
    const topRows = await db
      .prepare(
        `SELECT m.volunteer_id, m.best_score, m.max_combo, m.updated_at,
                v.display_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url
         FROM minigame_scores m
         JOIN volunteers v ON v.id = m.volunteer_id
         WHERE m.play_date = ?
         ORDER BY m.best_score DESC, m.max_combo DESC, m.updated_at ASC
         LIMIT 5`,
      )
      .bind(todayDate)
      .all();

    const dailyTop = (topRows.results ?? []).map((row, idx) => ({
      rank: idx + 1,
      volunteerId: String(row.volunteer_id),
      displayName: String(row.display_name || 'อาสาสมัคร'),
      avatarEmoji: String(row.avatar_emoji || '🙏'),
      avatarUrl: resolveAvatarUrl(row),
      score: Number(row.best_score ?? 0),
      maxCombo: Number(row.max_combo ?? 0),
    }));

    let myTodayBest = null;
    if (volunteerId) {
      const mine = await db
        .prepare(
          'SELECT best_score, max_combo FROM minigame_scores WHERE volunteer_id = ? AND play_date = ?',
        )
        .bind(volunteerId, todayDate)
        .first();
      if (mine) {
        myTodayBest = {
          score: Number(mine.best_score ?? 0),
          maxCombo: Number(mine.max_combo ?? 0),
        };
      }
    }

    return {
      todayDate,
      dailyTop,
      todayLeader: dailyTop[0] ?? null,
      myTodayBest,
    };
  }

  app.get('/api/minigame/leaderboard', async (c) => {
    const db = getDb(c);
    const volunteerId = String(c.req.query('volunteerId') ?? '').trim();
    const todayDate = getTodayDate();
    const board = await loadMinigameLeaderboard(db, todayDate, volunteerId);
    return c.json(board);
  });

  app.post('/api/minigame/claim', async (c) => {
    const db = getDb(c);
    const body = await c.req.json();
    const volunteerId = String(body.volunteerId ?? '').trim();
    if (!volunteerId) {
      return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 400);
    }
    const volunteer = await db
      .prepare('SELECT id FROM volunteers WHERE id = ?')
      .bind(volunteerId)
      .first();
    if (!volunteer) {
      return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    }

    const score = Math.max(0, Math.min(999, Math.floor(Number(body.score) || 0)));
    const maxCombo = Math.max(0, Math.min(999, Math.floor(Number(body.maxCombo) || 0)));
    const todayDate = getTodayDate();

    const prevLeaderRow = await db
      .prepare(
        'SELECT MAX(best_score) AS top_score FROM minigame_scores WHERE play_date = ?',
      )
      .bind(todayDate)
      .first();
    const prevGlobalTopScore = Number(prevLeaderRow?.top_score ?? 0);

    const prevMineRow = await db
      .prepare(
        'SELECT best_score FROM minigame_scores WHERE volunteer_id = ? AND play_date = ?',
      )
      .bind(volunteerId, todayDate)
      .first();
    const prevMyBest = Number(prevMineRow?.best_score ?? 0);

    const isNewDailyBest = score > 0 && score > prevMyBest;
    const isNewGlobalDailyBest = score > 0 && score > prevGlobalTopScore;

    if (score > 0) {
      await db
        .prepare(
          `INSERT INTO minigame_scores (volunteer_id, play_date, best_score, max_combo, updated_at)
           VALUES (?, ?, ?, ?, datetime('now'))
           ON CONFLICT(volunteer_id, play_date) DO UPDATE SET
             best_score = CASE WHEN excluded.best_score > minigame_scores.best_score THEN excluded.best_score ELSE minigame_scores.best_score END,
             max_combo = CASE
               WHEN excluded.best_score > minigame_scores.best_score THEN excluded.max_combo
               WHEN excluded.best_score = minigame_scores.best_score AND excluded.max_combo > minigame_scores.max_combo THEN excluded.max_combo
               ELSE minigame_scores.max_combo
             END,
             updated_at = CASE WHEN excluded.best_score > minigame_scores.best_score THEN datetime('now') ELSE minigame_scores.updated_at END`,
        )
        .bind(volunteerId, todayDate, score, maxCombo)
        .run();
    }

    const eventKey = `minigame:${todayDate}`;
    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO joy_reward_events (volunteer_id, event_key, points, reward_date)
         VALUES (?, ?, 20, ?)`,
      )
      .bind(volunteerId, eventKey, todayDate)
      .run();

    const earnedPoints = Number(res.meta?.changes ?? 0) > 0 ? 20 : 0;
    const totalMerit = await computeVolunteerMerit(db, volunteerId);
    const board = await loadMinigameLeaderboard(db, todayDate, volunteerId);
    return c.json({
      ok: true,
      earnedPoints,
      alreadyClaimed: earnedPoints === 0,
      rank: computeRank(totalMerit),
      isNewDailyBest,
      isNewGlobalDailyBest,
      ...board,
    });
  });

  return app;
}
