import { Hono } from 'hono';
import {
  PEOPLE,
  currentAnnouncement,
  dateArgs,
  imageCols,
  onDate,
  ownImage,
  pointsSql,
  registerAdminRoutes,
} from './admin.mjs';
import { registerCourtRoutes } from './court.mjs';
import { registerCourtShareRoutes } from './court-share.mjs';
import { registerFeedbackRoutes } from './feedback.mjs';
import { minigameScoreCap } from './minigame-caps.mjs';
import { loadFeatures } from './settings.mjs';
import {
  SELFIE_BONUS_POINTS,
  TOTAL_TRIP_DAYS,
  computeCoopTarget,
  computeRank,
  getBangkokDateString,
} from './ranks.mjs';

function makeVolunteerId() {
  return `v-${crypto.randomUUID().slice(0, 8)}`;
}

// รูปที่ผู้ใช้อัปโหลดเก็บเป็น data URL ใน DB — ไม่ฝัง base64 ลง JSON แต่ส่งเป็นลิงก์ /api/img/... ที่แคชได้
function isDataImage(value) {
  return typeof value === 'string' && value.startsWith('data:image/');
}
function imageVersion(dataUrl) {
  return `${dataUrl.length.toString(36)}${dataUrl.slice(-10).replace(/[^A-Za-z0-9]/g, '')}`;
}
// รูปเก่าบางรูปใน V-PEACE ตั้งชื่อไฟล์ด้วยรหัสสมาชิก ลิงก์ที่ส่งให้หน้าเว็บจึงอ้างถึงคนแทนชื่อไฟล์
const CODE_PHOTO_RE = /^(\/api\/avatar\?p=)?vpeace(%2F|\/)\d+\./i;
function avatarSrc(volunteerId, customAvatarUrl, avatarUrl) {
  if (isDataImage(customAvatarUrl) && volunteerId) {
    return `/api/img/avatar/${encodeURIComponent(String(volunteerId))}?v=${imageVersion(customAvatarUrl)}`;
  }
  if (!customAvatarUrl && volunteerId && CODE_PHOTO_RE.test(String(avatarUrl))) {
    return `/api/img/avatar/${encodeURIComponent(String(volunteerId))}?v=vpeace`;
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

// บัญชีทดลอง บัญชีตัวอย่าง และบัญชีที่ปิดแล้ว ไม่อยู่ในกระดานและยอดรวมของทีม (แต้มของเขาเองยังอยู่ครบ)
const LEFT_OUT = "(SELECT id FROM volunteers WHERE is_test = 1 OR disabled_at IS NOT NULL OR registration_source = 'demo_seed')";

// แจ้งเตือนที่ยังเปิดดูได้ (ใช้กับ FROM joy_notifications n): โพสต์หรือคำตอบที่ถูกซ่อนหายไปด้วย คำตอบกับแจ้งเตือนบันทึกเวลาเดียวกัน
const NOTE_VISIBLE_SQL = `EXISTS (SELECT 1 FROM joy_posts p WHERE p.id = n.post_id AND p.hidden_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM joy_replies r WHERE r.post_id = n.post_id AND r.created_at = n.created_at AND r.hidden_at IS NOT NULL)`;

async function computeVolunteerMerit(db, volunteerId) {
  const [checkinRow, missionRow, dailyMissionRow, joyRewardRow] = await Promise.all([
    db
      .prepare(
        `SELECT COALESCE(SUM(COALESCE(dc.base_points, rs.merit_points) + COALESCE(dc.bonus_points, 0)), 0) AS total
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
        `SELECT COALESCE(SUM(COALESCE(dc.base_points, rs.merit_points) + COALESCE(dc.bonus_points, 0)), 0) AS total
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

// ยอดทั้งทีมของตารางที่ลงวัน: นับเป็นกลุ่มจาก index แล้วค่อยคูณแต้ม และหักบัญชีที่ไม่นับออก (เรียกทุกครั้งที่เปิดแอป จึงต้องเบา)
// fixed = แต้มที่จำไว้กับแถวนั้นแล้ว (ผู้ดูแลเปลี่ยนแต้มของวันทีหลัง) จึงไม่คูณแต้มปัจจุบัน
const teamSumSql = (table, column, source, bonus = '0', fixed = 'NULL') => `
  SELECT COALESCE(SUM((g.n - g.kept) * s.merit_points + g.bonus), 0) AS total, COALESCE(SUM(g.n), 0) AS cnt FROM (
    SELECT ${column} AS id, COUNT(*) AS n, COUNT(${fixed}) AS kept, SUM(${bonus} + COALESCE(${fixed}, 0)) AS bonus FROM ${table} GROUP BY ${column}
    UNION ALL
    SELECT ${column}, -COUNT(*), -COUNT(${fixed}), -SUM(${bonus} + COALESCE(${fixed}, 0)) FROM ${table} WHERE volunteer_id IN ${LEFT_OUT} GROUP BY ${column}
  ) g JOIN ${source} s ON s.id = g.id`;

async function computeTeamCoopSummary(db) {
  const [checkins, missions, dailyMissions, joyRewards, volunteers] = await Promise.all([
    db.prepare(teamSumSql('daily_checkins', 'stop_id', 'route_stops', 'COALESCE(bonus_points, 0)', 'base_points')).first(),
    db.prepare(teamSumSql('mission_completions', 'mission_id', 'missions')).first(),
    db.prepare(teamSumSql('daily_mission_completions', 'daily_mission_id', 'daily_missions')).first(),
    db
      .prepare(
        `SELECT (SELECT COALESCE(SUM(points), 0) FROM joy_reward_events)
              - (SELECT COALESCE(SUM(points), 0) FROM joy_reward_events WHERE volunteer_id IN ${LEFT_OUT}) AS total`,
      )
      .first(),
    db.prepare(`SELECT COUNT(*) AS cnt FROM volunteers WHERE id NOT IN ${LEFT_OUT}`).first(),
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
    db.prepare('SELECT * FROM missions WHERE hidden = 0 ORDER BY track_id ASC, level_order ASC').all(),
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
          'SELECT id, stop_id, note, method, bonus_photo_url, bonus_points, base_points, checked_in_at FROM daily_checkins WHERE volunteer_id = ?',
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
  const hiddenEarned = new Map();
  for (const dm of dailyMissions) {
    const sid = Number(dm.stop_id);
    if (dm.hidden) {
      // ภารกิจที่ถูกซ่อนไม่แสดงแล้ว แต่แต้มที่ได้ไปแล้วยังนับ
      if (completionMap.has(Number(dm.id))) hiddenEarned.set(sid, (hiddenEarned.get(sid) ?? 0) + Number(dm.merit_points));
      continue;
    }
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
    const checkinEarned = record ? Number(record.base_points ?? s.merit_points) + Number(record.bonus_points ?? 0) : 0;
    const dailyEarnedPoints = checkinEarned + dailyMissionEarned + (hiddenEarned.get(stopId) ?? 0);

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
         WHERE TRIM(mc.reflection_note) <> '' AND m.hidden = 0 AND v.id NOT IN ${LEFT_OUT}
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
         WHERE TRIM(dmc.reflection_note) <> '' AND dm.hidden = 0 AND v.id NOT IN ${LEFT_OUT}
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

const STREAKS = [
  { days: 3, points: 30 },
  { days: 7, points: 100 },
];
const REFERRAL_CAP = 10;
/** ชื่อและแผนกที่พิมพ์เอง (ยาวสุดในรายชื่อจริงคือ 40 และ 18) */
const MAX_NAME = 80;

/**
 * จำนวนวันที่เช็กอินติดกันยาวที่สุด นับเฉพาะวันที่ถึงแล้วจริง
 * (DAY_LOCK=off เช็กอินล่วงหน้าได้ แต่ยังไม่ได้โบนัสจนกว่าจะถึงวันนั้น)
 */
function longestRun(stops, checkedIds, todayDate) {
  let best = 0;
  let run = 0;
  for (const stop of stops) {
    if (String(stop.unlock_date ?? '') > todayDate) continue;
    run = checkedIds.has(Number(stop.id)) ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
}

/**
 * โบนัสหลังเช็กอิน (วันติดกัน ชวนเพื่อน) ใช้ทั้งผู้เล่นเช็กอินเองและผู้ดูแลเพิ่มให้หลายคนพร้อมกัน
 * ให้ครั้งเดียวต่อเรื่อง เรียกซ้ำไม่ได้เพิ่ม จำนวนคำสั่งเท่าเดิมไม่ว่ากี่คน
 */
async function awardCheckinBonuses(db, volunteerIds, todayDate) {
  const ids = JSON.stringify(volunteerIds);
  const [stops, checkins, pending] = (
    await db.batch([
      db.prepare('SELECT id, unlock_date FROM route_stops ORDER BY day_number'),
      db.prepare('SELECT volunteer_id, stop_id FROM daily_checkins WHERE volunteer_id IN (SELECT value FROM json_each(?))').bind(ids),
      db
        .prepare(
          `SELECT r.id, r.referrer_id, r.referred_id,
                  (SELECT COUNT(*) FROM referrals x WHERE x.referrer_id = r.referrer_id AND x.status = 'rewarded') AS rewarded
           FROM referrals r WHERE r.status = 'pending' AND r.referred_id IN (SELECT value FROM json_each(?)) ORDER BY r.id`,
        )
        .bind(ids),
    ])
  ).map((r) => r.results);

  const checkedBy = new Map(volunteerIds.map((id) => [id, new Set()]));
  for (const r of checkins) checkedBy.get(r.volunteer_id)?.add(Number(r.stop_id));
  const runs = new Map(volunteerIds.map((id) => [id, longestRun(stops, checkedBy.get(id), todayDate)]));

  const events = volunteerIds.flatMap((id) => STREAKS.filter((s) => runs.get(id) >= s.days).map((s) => [id, `streak:${s.days}`, s.points]));
  // เพื่อนที่ชวนมาเช็กอินครั้งแรก: คนชวน +30 (ไม่เกิน 10 คน) เพื่อน +20
  const rewarded = new Map(pending.map((r) => [r.referrer_id, Number(r.rewarded)]));
  for (const r of pending) {
    const soFar = rewarded.get(r.referrer_id);
    if (soFar < REFERRAL_CAP) events.push([r.referrer_id, `ref_out:${r.referred_id}`, 30]);
    rewarded.set(r.referrer_id, soFar + 1);
    events.push([r.referred_id, `ref_in:${r.referrer_id}`, 20]);
  }

  const given =
    events.length === 0
      ? []
      : (
          await db.batch([
            db
              .prepare(
                `INSERT OR IGNORE INTO joy_reward_events (volunteer_id, event_key, points, reward_date)
                 SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), ?2 FROM json_each(?1)
                 RETURNING volunteer_id, event_key, points`,
              )
              .bind(JSON.stringify(events), todayDate),
            db
              .prepare("UPDATE referrals SET status = 'rewarded', rewarded_at = datetime('now') WHERE id IN (SELECT value FROM json_each(?))")
              .bind(JSON.stringify(pending.map((r) => Number(r.id)))),
          ])
        )[0].results;

  return new Map(
    volunteerIds.map((id) => {
      const mine = given.filter((g) => g.volunteer_id === id);
      const sum = (prefix) => mine.filter((g) => g.event_key.startsWith(prefix)).reduce((n, g) => n + Number(g.points), 0);
      const milestones = mine.filter((g) => g.event_key.startsWith('streak:')).map((g) => Number(g.event_key.slice(7)));
      return [
        id,
        {
          streakDays: runs.get(id),
          streakBonusPoints: sum('streak:'),
          streakMilestone: milestones.length > 0 ? Math.max(...milestones) : null,
          referralBonusPoints: sum('ref_in:'),
        },
      ];
    }),
  );
}

/** โบนัสวันติดกันที่จะไม่เข้าเงื่อนไขแล้ว ถ้าเอาเช็กอินของจุดนี้ออก */
async function streaksLostWithout(db, volunteerId, stopId, todayDate) {
  const [stops, checkins, rewards] = (
    await db.batch([
      db.prepare('SELECT id, unlock_date FROM route_stops ORDER BY day_number'),
      db.prepare('SELECT stop_id FROM daily_checkins WHERE volunteer_id = ? AND stop_id <> ?').bind(volunteerId, stopId),
      db
        .prepare(`SELECT event_key, points FROM joy_reward_events WHERE volunteer_id = ? AND event_key IN (${STREAKS.map((s) => `'streak:${s.days}'`).join(', ')})`)
        .bind(volunteerId),
    ])
  ).map((r) => r.results);
  const left = longestRun(stops, new Set(checkins.map((r) => Number(r.stop_id))), todayDate);
  return rewards
    .map((r) => ({ days: Number(r.event_key.slice(7)), points: Number(r.points) }))
    .filter((r) => r.days > left)
    .sort((a, b) => a.days - b.days);
}

function toAvatarUrl(photoPath) {
  if (!photoPath) return '';
  return `/api/avatar?p=${encodeURIComponent(photoPath)}`;
}

const SAFE_AVATAR_RE = /^(upload|vpeace)\/[a-zA-Z0-9._-]+$/;

async function vpeacePhoto(c, photoPath) {
  if (!SAFE_AVATAR_RE.test(photoPath)) return c.json({ error: 'ไม่พบรูปภาพ' }, 404);
  const upstream = await fetch(`https://www.v-peace.com/assets/img/profile/${photoPath}`, {
    headers: { 'User-Agent': 'DhammayatraQuest/1.0' },
  });
  if (!upstream.ok) return c.body(null, 404);
  return new Response(upstream.body, {
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'image/jpeg',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}

/** ข้อมูลบัญชีที่ส่งกลับตอนเข้าใช้งาน: ไม่มีรหัสสมาชิก PIN หรือรูปที่ฝังใน DB */
const accountAnswer = (v) => ({
  id: v.id,
  display_name: v.display_name,
  first_name: v.first_name,
  team_name: v.team_name,
  avatar_emoji: v.avatar_emoji,
  registration_source: v.registration_source,
});

const ACCOUNT_CLOSED = 'บัญชีนี้ปิดแล้ว เข้าใหม่ด้วยชื่อของคุณ หรือถามทีมงานได้เลย';

export function createApp(getDb, options = {}) {
  const app = new Hono();
  const getTodayDate = options.getTodayDate ?? (() => getBangkokDateString());
  // แต้มของทุกคนสำหรับกระดาน ใช้ซ้ำได้ช่วงสั้น ๆ ต่อ 1 เครื่องเซิร์ฟเวอร์ (แต้มของคนที่เปิดดูอ่านใหม่ทุกครั้ง)
  const boardTtlMs = options.boardTtlMs ?? 30_000;
  let boardCache = null;

  // ล็อกวันในอนาคต: ตั้ง DAY_LOCK=on ใน env ของ Cloudflare Pages (หรือส่ง options.dayLock ตอนเทสต์)
  function isDayLockOn(c) {
    if (typeof options.dayLock === 'boolean') return options.dayLock;
    const raw =
      c?.env?.DAY_LOCK ?? (typeof process !== 'undefined' ? process.env?.DAY_LOCK : undefined) ?? '';
    return String(raw).trim().toLowerCase() === 'on';
  }
  // โหมดทดลองของลานแสง: เปิดด้วย GAME_LAB=on (npm run dev:lab) เท่านั้น ไม่ตั้งใน wrangler.toml
  function isGameLabOn(c) {
    if (typeof options.gameLab === 'boolean') return options.gameLab;
    const raw =
      c?.env?.GAME_LAB ?? (typeof process !== 'undefined' ? process.env?.GAME_LAB : undefined) ?? '';
    return String(raw).trim().toLowerCase() === 'on';
  }
  function lockedDayMessage(unlockDate) {
    return `จุดนี้เปิดให้เช็กอินและทำภารกิจวันที่ ${thaiShortDate(unlockDate)} อ่านเนื้อหาล่วงหน้าได้เลยครับ`;
  }

  // บัญชีที่ปิดแล้วบันทึกอะไรเพิ่มไม่ได้ (รวมถึงเครื่องที่ยังเปิดบัญชีเก่าค้างหลังรวมบัญชี) เปิดแอปใหม่แล้วเข้าด้วยชื่อเดิมได้เลย
  app.use('/api/*', async (c, next) => {
    if (c.req.method === 'POST' && !c.req.path.startsWith('/api/admin/')) {
      const body = await c.req.json().catch(() => null);
      if (typeof body?.volunteerId === 'string') {
        const row = await getDb(c).prepare('SELECT 1 AS yes FROM volunteers WHERE id = ? AND disabled_at IS NOT NULL').bind(body.volunteerId.trim()).first();
        if (row) return c.json({ error: ACCOUNT_CLOSED, accountClosed: true }, 403);
      }
    }
    await next();
    // ผู้ดูแลปิดบัญชี แก้ชื่อ หรือเพิ่มเช็กอิน: กระดานเห็นผลทันที
    if (c.req.method !== 'GET' && c.req.path.startsWith('/api/admin/')) boardCache = null;
    // ไฟล์หน้าเว็บได้ค่าชุดเต็มจาก public/_headers ซึ่ง Cloudflare ไม่ใส่ให้คำตอบของ API
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  });

  const { logAdminAction } = registerAdminRoutes(app, {
    getDb,
    getTodayDate,
    now: options.now ?? (() => new Date()),
    adminToken: options.adminToken,
    adminOpen: options.adminOpen,
    dayLock: isDayLockOn,
    toAvatarUrl,
    awardCheckins: awardCheckinBonuses,
    streaksLostWithout,
    checkinPhoto: (row, volunteerId) => ownImage(row, 'photo', `/api/img/checkin/${Number(row.id)}`).replace('?v=', `?volunteerId=${encodeURIComponent(volunteerId)}&v=`),
    imageAnswer: dataUrlResponse,
    sleep: options.sleep,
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
      .prepare('SELECT custom_avatar_url, avatar_url FROM volunteers WHERE id = ?')
      .bind(c.req.param('volunteerId'))
      .first();
    if (c.req.query('v') === 'vpeace') {
      return vpeacePhoto(c, decodeURIComponent(String(row?.avatar_url ?? '').replace('/api/avatar?p=', '')));
    }
    return dataUrlResponse(c, row?.custom_avatar_url, 'public, max-age=31536000, immutable');
  });

  app.get('/api/img/joy/:postId', async (c) => {
    const row = await getDb(c)
      .prepare('SELECT image_url, hidden_at FROM joy_posts WHERE id = ?')
      .bind(Number(c.req.param('postId')))
      .first();
    // รูปของโพสต์ที่ซ่อนไว้ ทีมงานเปิดจาก /api/admin/board/:id/image
    if (row?.hidden_at) return c.json({ error: 'ไม่พบรูปภาพ' }, 404);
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

  // สวิตช์ที่ผู้เล่นทุกคนเห็นเหมือนกัน อ่านแถวเดียวสองแถว ใช้ได้ก่อนเข้าสู่ระบบ
  app.get('/api/features', async (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(await loadFeatures(getDb(c)));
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
    const ref = Number(c.req.query('ref'));
    if (Number.isInteger(ref) && ref > 0) {
      const row = await getDb(c).prepare('SELECT photo_path FROM member_directory WHERE rowid = ?').bind(ref).first();
      return vpeacePhoto(c, String(row?.photo_path ?? ''));
    }
    const p = String(c.req.query('p') ?? '').trim();
    if (!SAFE_AVATAR_RE.test(p)) {
      return c.json({ error: 'Invalid avatar path' }, 400);
    }
    return vpeacePhoto(c, p);
  });

  app.get('/api/directory/search', async (c) => {
    const db = getDb(c);
    const q = String(c.req.query('q') ?? '').trim();
    const level = String(c.req.query('level') ?? '').trim();
    const status = String(c.req.query('status') ?? '').trim();
    // รายชื่อคนจริง: ต้องพิมพ์อย่างน้อย 2 ตัวอักษรก่อน (ไม่นับช่องว่างและ % _)
    if ([...q.replace(/[%_\s]/g, '')].length < 2) return c.json({ totalDirectory: 0, items: [] });

    const where = [];
    const params = [];

    if (q) {
      // instr แทน LIKE: D1 รับ LIKE ได้ไม่เกิน 50 ไบต์ (ชื่อไทยราว 16 ตัว)
      // รหัสต้องพิมพ์ครบจึงเจอ ค้นทีละส่วนได้จะไล่เดารหัสของคนอื่นได้
      where.push('(instr(lower(full_name), lower(?)) > 0 OR member_code = ? OR instr(lower(department), lower(?)) > 0 OR instr(lower(position), lower(?)) > 0)');
      params.push(q, q, q, q);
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
      SELECT rowid AS ref, member_code, full_name, position, department, level, status, merit_count, photo_path
      FROM member_directory
      ${whereSql}
      ORDER BY
        ${q ? "CASE WHEN lower(trim(replace(full_name, '  ', ' '))) = lower(?) OR member_code = ? THEN 0 ELSE 1 END," : ''}
        CASE status WHEN 'active' THEN 0 WHEN 'inactive' THEN 1 WHEN 'expired' THEN 2 ELSE 3 END ASC,
        CASE WHEN photo_path <> '' THEN 0 ELSE 1 END ASC,
        merit_count DESC
      LIMIT 20
    `;

    if (q) params.push(q.replace(/\s+/g, ' '), q);
    const stmt = db.prepare(sql);
    const queryResult = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();
    const totalRow = await db.prepare('SELECT COUNT(*) AS cnt FROM member_directory').first();

    return c.json({
      totalDirectory: Number(totalRow?.cnt ?? 0),
      items: queryResult.results.map((r) => ({
        ref: Number(r.ref),
        codeHint: `•••${String(r.member_code).slice(-2)}`,
        fullName: r.full_name,
        position: r.position,
        department: r.department,
        level: r.level,
        status: r.status,
        meritCount: Number(r.merit_count ?? 0),
        avatarUrl: CODE_PHOTO_RE.test(r.photo_path) ? `/api/avatar?ref=${Number(r.ref)}` : toAvatarUrl(r.photo_path || ''),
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
    if (body.directoryRef !== undefined && body.directoryRef !== null) {
      // เลขอ้างอิงใช้ระหว่างค้นหากับแตะชื่อเท่านั้น ชื่อต้องตรงด้วย เผื่อเพิ่งนำเข้ารายชื่อใหม่แล้วเลขเลื่อน
      const ref = Number(body.directoryRef);
      if (Number.isInteger(ref)) {
        dirRecord = await db
          .prepare('SELECT * FROM member_directory WHERE rowid = ? AND full_name = ?')
          .bind(ref, rawDisplayName)
          .first();
      }
      if (!dirRecord) return c.json({ error: 'รายชื่อเพิ่งปรับปรุง ลองค้นชื่อแล้วแตะอีกครั้งนะ' }, 409);
    } else if (rawMemberCode) {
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

    let existing = memberCode
      ? await db
          .prepare('SELECT * FROM volunteers WHERE member_code = ? OR (display_name = ? AND pin_code = ?) ORDER BY disabled_at IS NOT NULL LIMIT 1')
          .bind(memberCode, displayName, pinCode)
          .first()
      : await db
          // ชื่อเดิมก่อนผูก V-PEACE ยังเข้าได้ จะได้ไม่เผลอเปิดบัญชีใหม่
          .prepare(
            `SELECT * FROM volunteers WHERE pin_code = ?2 AND (display_name = ?1 OR former_name = ?1)
             ORDER BY disabled_at IS NOT NULL, display_name <> ?1 LIMIT 1`,
          )
          .bind(displayName, pinCode)
          .first();

    if (existing?.merged_into) {
      existing = await db.prepare('SELECT * FROM volunteers WHERE id = ?').bind(existing.merged_into).first();
    }
    if (existing?.disabled_at) return c.json({ error: 'บัญชีนี้ปิดอยู่ ถามทีมงานได้เลย' }, 403);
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
      return c.json({ volunteer: accountAnswer(fresh), isNew: false });
    }

    // จำกัดเฉพาะชื่อที่พิมพ์เองตอนเปิดบัญชีใหม่ เท่ากับที่ผู้จัดงานแก้ชื่อได้ ชื่อในรายชื่อและบัญชีเดิมไม่ถูกตัด
    if (!dirRecord) {
      const long = [
        ['ชื่อ', displayName, MAX_NAME],
        ['ชื่อจริง', firstName, MAX_NAME],
        ['นามสกุล', lastName, MAX_NAME],
        ['ชื่อเล่น', nickname, MAX_NAME],
        ['ชื่อแผนก', teamName, MAX_NAME],
        ['ประเภทสมาชิก', memberLevel, 40],
        ['รูปแทนตัว', avatarEmoji, 16],
      ].find(([, value, most]) => value.length > most);
      if (long) return c.json({ error: `${long[0]}ยาวเกินไป ขอไม่เกิน ${long[2]} ตัวอักษร` }, 400);
    }

    // ปุ่ม "ลองเล่นตัวอย่างก่อน" ใช้บัญชีเดียวกันทุกคน สร้างเมื่อกดครั้งแรก และไม่นับเป็นอาสาสมัคร
    const demo = displayName === 'พี่นก' && pinCode === '1111' && teamName === 'ทีมปทุมธานี 1' && !dirRecord;
    const id = demo ? 'seed-v1' : makeVolunteerId();
    await db
      .prepare(
        `INSERT OR IGNORE INTO volunteers (
           id, display_name, first_name, last_name, nickname,
           pin_code, team_name, avatar_emoji, avatar_url,
           member_code, member_level, registration_source, is_test
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        demo ? 'demo_seed' : registrationSource,
        demo ? 1 : 0,
      )
      .run();

    if (rawRefCode && rawRefCode !== id && !demo) {
      const referrer = await db.prepare('SELECT COALESCE(merged_into, id) AS id FROM volunteers WHERE id = ?').bind(rawRefCode).first();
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
    return c.json({ volunteer: accountAnswer(created), isNew: true }, 201);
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
    // 404 = แอปพากลับไปหน้าเข้าใช้งาน ซึ่งพาไปบัญชีที่รวมแล้วให้เอง
    if (volunteer.disabled_at) return c.json({ error: ACCOUNT_CLOSED, accountClosed: true }, 404);

    const todayDate = getTodayDate();
    const [announcement, features, meritPoints, todayPoints, routeStops, tracks, coop, recentBlessings, teamRows, todayTeamCheckins] =
      await Promise.all([
        currentAnnouncement(db, (options.now?.() ?? new Date()).toISOString()),
        loadFeatures(db),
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
             WHERE team_name = ? AND id NOT IN ${LEFT_OUT}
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
             WHERE v.team_name = ? AND v.id NOT IN ${LEFT_OUT} AND (date(dc.checked_in_at) = ? OR rs.unlock_date = ?)`,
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
      announcement,
      features,
      todayDate,
      currentDay,
      totalDays: routeStops.length || TOTAL_TRIP_DAYS,
      volunteer: {
        id: volunteer.id,
        displayName: volunteer.display_name,
        teamName: volunteer.team_name,
        avatarEmoji: volunteer.avatar_emoji,
        avatarUrl: resolveAvatarUrl(volunteer),
        vpeaceAvatarUrl: avatarSrc(volunteer.id, '', volunteer.avatar_url),
        customAvatarUrl: avatarSrc(volunteer.id, volunteer.custom_avatar_url, ''),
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

  // เดารหัสเช็กอิน: ผิดครบ 10 ครั้งใน 10 นาที เหลือลองได้ครั้งเดียวทุก 30 วินาที นับรายคน คนอื่นใน Wi-Fi เดียวกันไม่เกี่ยว
  const GUESS_TRIES = 10;
  const GUESS_WINDOW_MS = 10 * 60 * 1000;
  const GUESS_GAP_MS = 30 * 1000;
  const nowMs = () => (options.now?.() ?? new Date()).getTime();

  /** วินาทีที่ต้องรอ 0 = ลองได้เลย (จองรอบในคำสั่งเดียว ส่งพร้อมกันหลายคำขอก็ได้แค่รอบเดียว) */
  async function guessWait(db, volunteerId) {
    const at = nowMs();
    const row = await db.prepare('SELECT failures, window_start, last_at FROM checkin_guesses WHERE volunteer_id = ?').bind(volunteerId).first();
    if (!row || Number(row.failures) < GUESS_TRIES || Number(row.window_start) + GUESS_WINDOW_MS <= at) return 0;
    const mine = await db
      .prepare('UPDATE checkin_guesses SET last_at = ?1 WHERE volunteer_id = ?2 AND last_at <= ?3')
      .bind(at, volunteerId, at - GUESS_GAP_MS)
      .run();
    if (Number(mine.meta?.changes ?? 0) > 0) return 0;
    return Math.max(1, Math.ceil((Math.max(Number(row.last_at), at - GUESS_GAP_MS + 1) + GUESS_GAP_MS - at) / 1000));
  }
  const countGuess = (db, volunteerId) =>
    db
      .prepare(
        `INSERT INTO checkin_guesses (volunteer_id, failures, window_start, last_at) VALUES (?1, 1, ?2, ?2)
         ON CONFLICT (volunteer_id) DO UPDATE SET
           failures = CASE WHEN window_start <= ?3 THEN 1 ELSE failures + 1 END,
           window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END,
           last_at = ?2`,
      )
      .bind(volunteerId, nowMs(), nowMs() - GUESS_WINDOW_MS)
      .run();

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
    if (!(await db.prepare('SELECT 1 AS yes FROM volunteers WHERE id = ?').bind(volunteerId).first())) {
      return c.json({ error: 'ไม่พบข้อมูลอาสาสมัคร' }, 404);
    }
    const wait = await guessWait(db, volunteerId);
    if (wait > 0) {
      c.header('Retry-After', String(wait));
      return c.json({ error: `ลองมาหลายครั้งแล้ว พักสักครู่นะ อีก ${wait} วินาทีค่อยลองใหม่ หรือชวนทีมงานใกล้ ๆ มาช่วยดูได้เลย`, retryAfter: wait }, 429);
    }
    const stop = await db
      .prepare(
        "SELECT * FROM route_stops WHERE UPPER(qr_code_token) = ? OR (daily_code <> '' AND UPPER(daily_code) = ?)",
      )
      .bind(lookupCode, lookupCode)
      .first();

    if (!stop) {
      await countGuess(db, volunteerId);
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

    const { streakDays, streakBonusPoints, streakMilestone, referralBonusPoints } = (await awardCheckinBonuses(db, [volunteerId], todayDate)).get(volunteerId);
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
         WHERE dm.id = ? AND dm.hidden = 0`,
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

    const mission = await db.prepare('SELECT * FROM missions WHERE id = ? AND hidden = 0').bind(missionId).first();
    if (!mission) {
      return c.json({ error: 'ไม่พบภารกิจที่เลือก' }, 404);
    }

    if (Number(mission.level_order) > 1) {
      const prevMission = await db
        .prepare('SELECT id FROM missions WHERE track_id = ? AND level_order < ? AND hidden = 0 ORDER BY level_order DESC LIMIT 1')
        .bind(Number(mission.track_id), Number(mission.level_order))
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

  /** แต้มรวมและแต้มวันนี้ (เวลาไทย) ของทุกคนที่อยู่ในกระดาน รวมเป็นกลุ่มครั้งเดียว อ่านจาก index ไม่แตะรูป */
  async function loadBoard(db, todayDate) {
    if (boardCache?.todayDate === todayDate && Date.now() - boardCache.at < boardTtlMs) return boardCache;
    const [{ results: people }, { results: today }, { results: stops }] = await Promise.all([
      db
        .prepare(
          `SELECT v.rowid AS n, v.id, v.team_name, v.created_at, COALESCE(p.merit, 0) AS merit
           FROM ${PEOPLE} LEFT JOIN (${pointsSql()}) p ON p.volunteer_id = v.id
           WHERE v.is_test = 0 AND v.disabled_at IS NULL AND v.registration_source <> 'demo_seed'`,
        )
        .all(),
      db
        .prepare(
          `SELECT volunteer_id AS id, SUM(p) AS points FROM (
             SELECT volunteer_id, COALESCE(base_points, rs.merit_points) + COALESCE(bonus_points, 0) AS p
               FROM daily_checkins JOIN route_stops rs ON rs.id = stop_id WHERE ${onDate('checked_in_at')}
             UNION ALL
             SELECT volunteer_id, m.merit_points FROM mission_completions JOIN missions m ON m.id = mission_id WHERE ${onDate('completed_at')}
             UNION ALL
             SELECT volunteer_id, dm.merit_points FROM daily_mission_completions JOIN daily_missions dm ON dm.id = daily_mission_id WHERE ${onDate('completed_at')}
             UNION ALL
             SELECT volunteer_id, points FROM joy_reward_events WHERE reward_date = ?3
           ) GROUP BY volunteer_id`,
        )
        .bind(...dateArgs(todayDate))
        .all(),
      db.prepare('SELECT day_number, unlock_date FROM route_stops ORDER BY day_number ASC').all(),
    ]);
    const todayById = new Map(today.map((r) => [r.id, Number(r.points)]));
    boardCache = { at: Date.now(), todayDate, stops, people: people.map((v) => boardPerson(v, Number(v.merit), todayById.get(v.id))) };
    return boardCache;
  }

  /** today = undefined คือวันนี้ยังไม่ได้ทำอะไร */
  const boardPerson = (v, merit, today) => ({
    n: Number(v.n),
    id: v.id,
    team: v.team_name,
    createdAt: v.created_at,
    merit,
    today,
  });

  app.get('/api/leaderboard', async (c) => {
    const db = getDb(c);
    const volunteerId = String(c.req.query('volunteerId') ?? '').trim();
    const todayDate = getTodayDate();
    const board = await loadBoard(db, todayDate);
    const { stops } = board;
    let people = board.people;
    if (volunteerId) {
      const [me, merit, today] = await Promise.all([
        db
          .prepare(
            `SELECT rowid AS n, id, team_name, created_at,
                    is_test = 1 OR disabled_at IS NOT NULL OR registration_source = 'demo_seed' AS left_out
             FROM volunteers WHERE id = ?`,
          )
          .bind(volunteerId)
          .first(),
        computeVolunteerMerit(db, volunteerId),
        computeVolunteerTodayMerit(db, volunteerId, todayDate),
      ]);
      people = people.filter((v) => v.id !== volunteerId);
      if (me && !Number(me.left_out)) people.push(boardPerson(me, merit, today || undefined));
    }

    // แต้มมากก่อน เท่ากันให้คนที่มาก่อน
    const ranked = [...people].sort(
      (a, b) => b.merit - a.merit || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.n - b.n),
    );
    const place = new Map(ranked.map((v, idx) => [v.id, idx + 1]));
    // วันนี้: คนเดียวกัน เรียงตามแต้มที่ได้วันนี้ (ตรายศยังมาจากแต้มรวม)
    const dailyRanked = ranked.filter((v) => v.today > 0).sort((a, b) => b.today - a.today || place.get(a.id) - place.get(b.id));

    const topTeams = (list, points) => {
      const totals = new Map();
      for (const v of list) {
        const teamName = v.team || 'กองรักษาบรรยากาศ';
        const entry = totals.get(teamName) ?? { teamName, totalMerit: 0, memberCount: 0 };
        entry.totalMerit += v[points];
        entry.memberCount += 1;
        totals.set(teamName, entry);
      }
      return [...totals.values()]
        .sort((a, b) => b.totalMerit - a.totalMerit)
        .slice(0, 5)
        .map((d, idx) => ({ position: idx + 1, ...d }));
    };
    const topDepartments = topTeams(ranked, 'merit');
    const dailyDepartments = topTeams(dailyRanked, 'today');

    let dailyTop = null;
    const teamToday = new Map();
    for (const v of people) if (v.today !== undefined) teamToday.set(v.team, (teamToday.get(v.team) ?? 0) + v.today);
    for (const [teamName, todayPoints] of teamToday) {
      if (!dailyTop || todayPoints > dailyTop.todayPoints || (todayPoints === dailyTop.todayPoints && teamName < dailyTop.teamName)) {
        dailyTop = { teamName, todayPoints };
      }
    }
    if (!dailyTop && topDepartments[0]) dailyTop = { teamName: topDepartments[0].teamName, todayPoints: 0 };

    // ชื่อกับรูปอ่านเฉพาะคนที่จะแสดงจริง (ไม่เกิน 21 คน)
    const meIndex = volunteerId ? ranked.findIndex((v) => v.id === volunteerId) : -1;
    const meDailyIndex = volunteerId ? dailyRanked.findIndex((v) => v.id === volunteerId) : -1;
    const shown = [...new Set([...ranked.slice(0, 10), ...dailyRanked.slice(0, 10), ...ranked.slice(meIndex, meIndex + 1)].map((v) => v.id))];
    const { results: faces } = shown.length
      ? await db
          .prepare(
            `SELECT id, display_name, avatar_emoji, avatar_url, ${imageCols('custom_avatar_url', 'pic')}
             FROM volunteers WHERE id IN (${shown.map(() => '?').join(', ')})`,
          )
          .bind(...shown)
          .all()
      : { results: [] };
    const faceById = new Map(faces.map((f) => [f.id, f]));
    const card = (points) => (v, idx) => {
      const face = faceById.get(v.id) ?? {};
      return {
        position: idx + 1,
        id: v.id,
        displayName: face.display_name,
        teamName: v.team,
        avatarEmoji: face.avatar_emoji,
        avatarUrl: avatarSrc(v.id, ownImage(face, 'pic', `/api/img/avatar/${encodeURIComponent(v.id)}`), face.avatar_url),
        meritPoints: v[points],
        rank: computeRank(v.merit),
      };
    };
    const total = card('merit');
    const daily = card('today');

    const unlockedDays = stops.filter((s) => !s.unlock_date || todayDate >= s.unlock_date);
    const currentDay = unlockedDays.length > 0 ? Number(unlockedDays[unlockedDays.length - 1].day_number) : 1;

    return c.json({
      todayDate,
      currentDay,
      totalDays: stops.length || TOTAL_TRIP_DAYS,
      dailyTopDepartment: dailyTop,
      topIndividuals: ranked.slice(0, 10).map(total),
      topDepartments,
      dailyIndividuals: dailyRanked.slice(0, 10).map(daily),
      dailyDepartments,
      currentUserDaily: meDailyIndex >= 0 ? daily(dailyRanked[meDailyIndex], meDailyIndex) : null,
      currentUser: meIndex >= 0 ? total(ranked[meIndex], meIndex) : null,
    });
  });

  // === JOY BOARD (Community Blessings, Reactions, 1-Level Replies, @Tag Notifications) ===
  const JOY_DAILY_REWARD_CAP = 5;
  const JOY_ALLOWED_REACTIONS = ['sadhu', 'joy', 'heart'];

  async function findMentionedVolunteers(db, text, excludeVolunteerId) {
    if (!text || !text.includes('@')) return [];
    const { results: allVols } = await db
      .prepare("SELECT id, display_name, nickname FROM volunteers WHERE disabled_at IS NULL AND registration_source <> 'demo_seed'")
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
        "SELECT COUNT(*) AS cnt FROM joy_reward_events WHERE volunteer_id = ? AND reward_date = ? AND event_key NOT LIKE 'streak:%' AND event_key NOT LIKE 'minigame:%' AND event_key NOT LIKE 'court:%' AND event_key NOT LIKE 'ref_out:%' AND event_key NOT LIKE 'ref_in:%'",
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
             WHERE p.hidden_at IS NULL AND v.disabled_at IS NULL AND v.registration_source <> 'demo_seed'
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
             WHERE r.hidden_at IS NULL AND v.disabled_at IS NULL AND v.registration_source <> 'demo_seed'
             ORDER BY r.created_at ASC, r.id ASC`,
          )
          .all(),
        db
          .prepare(`SELECT id, display_name, team_name, avatar_emoji FROM volunteers WHERE id NOT IN ${LEFT_OUT} ORDER BY created_at ASC LIMIT 40`)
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
              `SELECT COUNT(*) AS cnt FROM joy_notifications n WHERE n.recipient_volunteer_id = ? AND n.is_read = 0 AND ${NOTE_VISIBLE_SQL}`,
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

    if (!(await db.prepare('SELECT 1 AS ok FROM joy_posts WHERE id = ? AND hidden_at IS NULL').bind(postId).first())) {
      return c.json({ error: 'ไม่พบโพสต์นี้' }, 404);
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
      db.prepare('SELECT id, volunteer_id FROM joy_posts WHERE id = ? AND hidden_at IS NULL').bind(postId).first(),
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
         FROM joy_notifications n
         WHERE recipient_volunteer_id = ? AND ${NOTE_VISIBLE_SQL}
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

  // === DAILY MINI-GAME REWARD (+20⭐ once per day, idempotent) + DAILY HIGH SCORES ===
  async function loadMinigameLeaderboard(db, todayDate, volunteerId = '') {
    const topRows = await db
      .prepare(
        `SELECT m.volunteer_id, m.best_score, m.max_combo, m.updated_at,
                v.display_name, v.avatar_emoji, v.avatar_url, v.custom_avatar_url
         FROM minigame_scores m
         JOIN volunteers v ON v.id = m.volunteer_id
         WHERE m.play_date = ? AND m.volunteer_id NOT IN ${LEFT_OUT}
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

    const todayDate = getTodayDate();
    const score = Math.max(0, Math.floor(Number(body.score) || 0));
    if (score > minigameScoreCap(todayDate)) {
      return c.json({ error: 'คะแนนนี้สูงเกินกว่าที่ทำได้ในหนึ่งรอบ จึงบันทึกไม่ได้' }, 422);
    }
    // ทุกครั้งที่แตะได้อย่างน้อย 1 แต้ม คอมโบจึงไม่มีทางเกินคะแนน
    const maxCombo = Math.max(0, Math.min(score, Math.floor(Number(body.maxCombo) || 0)));

    const prevLeaderRow = await db
      .prepare(
        `SELECT MAX(best_score) AS top_score FROM minigame_scores WHERE play_date = ? AND volunteer_id NOT IN ${LEFT_OUT}`,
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

    // รอบที่ไม่ได้แตะเลย (0 คะแนน) ไม่ได้โบนัสและไม่ใช้สิทธิ์ของวันนั้น
    const eventKey = `minigame:${todayDate}`;
    let earnedPoints = 0;
    let alreadyClaimed = false;
    if (score > 0) {
      const res = await db
        .prepare(
          `INSERT OR IGNORE INTO joy_reward_events (volunteer_id, event_key, points, reward_date)
           VALUES (?, ?, 20, ?)`,
        )
        .bind(volunteerId, eventKey, todayDate)
        .run();
      earnedPoints = Number(res.meta?.changes ?? 0) > 0 ? 20 : 0;
      alreadyClaimed = earnedPoints === 0;
    } else {
      alreadyClaimed = Boolean(
        await db
          .prepare('SELECT id FROM joy_reward_events WHERE volunteer_id = ? AND event_key = ?')
          .bind(volunteerId, eventKey)
          .first(),
      );
    }
    const totalMerit = await computeVolunteerMerit(db, volunteerId);
    const board = await loadMinigameLeaderboard(db, todayDate, volunteerId);
    return c.json({
      ok: true,
      earnedPoints,
      alreadyClaimed,
      rank: computeRank(totalMerit),
      isNewDailyBest,
      isNewGlobalDailyBest,
      ...board,
    });
  });

  registerCourtRoutes(app, { getDb, getTodayDate, gameLab: isGameLabOn, computeVolunteerMerit });
  registerCourtShareRoutes(app, { getDb, getTodayDate, gameLab: isGameLabOn });
  registerFeedbackRoutes(app, { getDb, getTodayDate, logAdminAction });

  // ท้ายสุดเสมอ: ที่อยู่ที่ไม่มีจริงตอบเป็น JSON (ของ /api/admin ผ่านด่านรหัสมาแล้ว)
  app.all('/api/*', (c) => c.json({ error: 'ไม่พบสิ่งที่ขอ ลองเปิดแอปใหม่อีกครั้ง' }, 404));

  return app;
}
