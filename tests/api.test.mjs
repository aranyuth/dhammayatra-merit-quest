import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';
import { MINIGAME_SCORE_CAPS } from '../server/minigame-caps.mjs';
import { computeRank } from '../server/ranks.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function createTestContext(todayDate = '2026-12-17', extraOpts = {}) {
  const db = createLocalSqliteAdapter(':memory:');
  initializeDatabase(db, rootDir);
  const app = createApp(() => db, { getTodayDate: () => todayDate, ...extraOpts });
  return { db, app };
}

test('GET /api/health returns SQLite status with 31 seeded stops and 124 daily missions', async () => {
  const { db, app } = createTestContext();
  try {
    const res = await app.request('/api/health');
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.engine, 'sqlite');
    assert.equal(body.stopsCount, 31);
    assert.equal(body.dailyMissionsCount, 124);
  } finally {
    db.close();
  }
});

test('Volunteer auth, QR check-in, and duplicate prevention work end-to-end', async () => {
  const { db, app } = createTestContext();
  try {
    const enterRes = await app.request('/api/auth/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'น้องฟ้า',
        pinCode: '5678',
        teamName: 'ทีมคลองหลวง',
        avatarEmoji: '🪷',
      }),
    });
    assert.equal(enterRes.status, 201);
    const { volunteer } = await enterRes.json();

    // Check in via QR token
    const checkinRes = await app.request('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        volunteerId: volunteer.id,
        qrCodeToken: 'DY-STOP-01',
        note: 'มาวันแรก ปลื้มมากครับ',
      }),
    });
    assert.equal(checkinRes.status, 200);
    const checkinBody = await checkinRes.json();
    assert.equal(checkinBody.earnedPoints, 60);

    // Duplicate check-in on same stop returns 409
    const dupRes = await app.request('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        volunteerId: volunteer.id,
        qrCodeToken: 'DY-STOP-01',
      }),
    });
    assert.equal(dupRes.status, 409);
  } finally {
    db.close();
  }
});

test('Duolingo-style mission sequential unlock prevents skipping Level 1 before Level 2', async () => {
  const { db, app } = createTestContext();
  try {
    const enterRes = await app.request('/api/auth/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'อาสาใหม่', pinCode: '9999', teamName: 'ทีมทดสอบ' }),
    });
    const { volunteer } = await enterRes.json();

    const stateRes = await app.request(`/api/state?volunteerId=${volunteer.id}`);
    const state = await stateRes.json();
    const kalyanamitra = state.tracks.find((t) => t.slug === 'kalyanamitra');
    assert.ok(kalyanamitra, 'Kalyanamitra track must exist');

    const lv1 = kalyanamitra.missions.find((m) => m.levelOrder === 1);
    const lv2 = kalyanamitra.missions.find((m) => m.levelOrder === 2);
    assert.equal(lv1.status, 'unlocked');
    assert.equal(lv2.status, 'locked');

    // Attempt to skip Lv.1 and complete Lv.2 (จับโทรโข่งพูด) -> must be 403
    const skipRes = await app.request(`/api/missions/${lv2.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, reflectionNote: 'ลองข้ามด่าน' }),
    });
    assert.equal(skipRes.status, 403);

    // Complete Lv.1 -> succeeds and unlocks Lv.2
    const doneLv1 = await app.request(`/api/missions/${lv1.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, reflectionNote: 'ยิ้มทักทายครบ 5 ท่านแล้ว' }),
    });
    assert.equal(doneLv1.status, 200);

    // Now Lv.2 must be unlocked and completable
    const doneLv2 = await app.request(`/api/missions/${lv2.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        volunteerId: volunteer.id,
        reflectionNote: 'จับโทรโข่งพูดสำเร็จ หายเขินเลย!',
        buddyName: 'พี่นก',
      }),
    });
    assert.equal(doneLv2.status, 200);
  } finally {
    db.close();
  }
});

test('Admin member list and Thai UTF-8 BOM CSV export work', async () => {
  // adminOpen = โหมดเครื่องนักพัฒนา (ADMIN_OPEN=on) เข้าหน้าผู้ดูแลได้โดยไม่มีรหัส
  const { db, app } = createTestContext('2026-12-17', { adminOpen: true });
  try {
    await db.prepare("INSERT INTO volunteers (id, display_name, pin_code) VALUES ('v-csv', 'พี่แก้ว', '1234')").run();
    const list = await (await app.request('/api/admin/volunteers')).json();
    assert.deepEqual(list.items.map((v) => v.displayName), ['พี่แก้ว']); // ไม่นับบัญชีตัวอย่าง

    const csvRes = await app.request('/api/admin/export?kind=members');
    assert.equal(csvRes.status, 200);
    const bytes = new Uint8Array(await csvRes.arrayBuffer());
    assert.deepEqual(Array.from(bytes.slice(0, 3)), [0xef, 0xbb, 0xbf], 'CSV bytes should start with UTF-8 BOM for Thai Excel');
    const csvText = new TextDecoder('utf-8').decode(bytes);
    assert.ok(csvText.includes('พี่แก้ว'));
  } finally {
    db.close();
  }
});

test('V-PEACE member directory search returns every record and supports 1-tap login with photo', async () => {
  // adminOpen = โหมดเครื่องนักพัฒนา (ADMIN_OPEN=on) เข้าหน้าผู้ดูแลได้โดยไม่มีรหัส
  const { db, app } = createTestContext('2026-12-17', { adminOpen: true });
  try {
    db.raw.prepare("UPDATE member_directory SET photo_path = 'sample.jpg' WHERE member_code = '990000001'").run();
    const searchRes = await app.request('/api/directory/search?q=' + encodeURIComponent('ทดลอง'));
    assert.equal(searchRes.status, 200);
    const body = await searchRes.json();
    for (const q of ['', 'ก', '%%', '_ _']) {
      const blank = await (await app.request('/api/directory/search?q=' + encodeURIComponent(q))).json();
      assert.deepEqual(blank.items, [], `no names without a real query: "${q}"`);
    }
    assert.equal(body.totalDirectory, 50);
    assert.ok(body.items.length > 0, 'Should match the sample names');
    const target = body.items.find((x) => x.fullName === db.raw.prepare("SELECT full_name AS n FROM member_directory WHERE member_code = '990000001'").get().n);
    assert.ok(target, 'Should find member #990000001');
    assert.ok(target.avatarUrl.startsWith('/api/avatar?p='), 'Should provide safe same-origin avatar proxy URL');

    // 1-tap sign-in using directory member
    const enterRes = await app.request('/api/auth/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: target.fullName,
        teamName: target.department,
        directoryRef: target.ref,
        memberLevel: target.level,
      }),
    });
    assert.equal(enterRes.status, 201);
    const { volunteer } = await enterRes.json();
    const stateRes = await app.request(`/api/state?volunteerId=${volunteer.id}`);
    const state = await stateRes.json();
    const savedCode = (id) => db.raw.prepare('SELECT member_code AS c FROM volunteers WHERE id = ?').get(id).c;
    assert.equal(savedCode(volunteer.id), '990000001');
    assert.equal(state.volunteer.avatarUrl, target.avatarUrl);
    assert.equal(state.volunteer.registrationSource, 'vpeace_verified');

    // Manual new registration with structured V-PEACE fields is strictly tagged self_registered
    const manualRes = await app.request('/api/auth/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName: 'สมชาย',
        lastName: 'ใจบุญ',
        nickname: 'ชาย',
        pinCode: '8888',
        teamName: 'แผนกรักษาระเบียบ',
        memberLevel: 'อาสาสมัคร',
        memberCode: 'FAKE99999', // spoofing fake code must NOT become vpeace_verified
      }),
    });
    assert.equal(manualRes.status, 201);
    const { volunteer: manualVol } = await manualRes.json();
    assert.equal(manualVol.registration_source, 'self_registered');
    assert.equal(manualVol.display_name, 'สมชาย ใจบุญ ชาย');
    assert.equal(manualVol.first_name, 'สมชาย');

    // Export only self_registered CSV contains structured firstName/lastName/nickname and NOT vpeace_verified
    const newCsvRes = await app.request('/api/admin/export?kind=members&filter=self');
    const newCsvText = new TextDecoder('utf-8').decode(await newCsvRes.arrayBuffer());
    assert.ok(newCsvText.includes('สมชาย,ใจบุญ,ชาย'));
    assert.ok(!newCsvText.includes('990000001'));

    // Reconcile/link self_registered user to an existing V-PEACE record
    const linkRes = await app.request(`/api/admin/volunteers/${manualVol.id}/link-vpeace`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberCode: '990000002' }),
    });
    assert.equal(linkRes.status, 200);
    const linkedState = await (await app.request(`/api/state?volunteerId=${manualVol.id}`)).json();
    assert.equal(linkedState.volunteer.registrationSource, 'vpeace_verified');
    assert.equal(savedCode(manualVol.id), '990000002');
  } finally {
    db.close();
  }
});

test('V2 31-day schedule unlocks all 31 days for check-ins and missions anytime', async () => {
  const { db, app } = createTestContext('2026-12-17');
  try {
    const enterRes = await app.request('/api/auth/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'น้องนิทดสอบ', pinCode: '4321', teamName: 'แผนกบุญสว่าง' }),
    });
    const { volunteer } = await enterRes.json();

    const state = await (await app.request(`/api/state?volunteerId=${volunteer.id}`)).json();
    assert.equal(state.routeStops.length, 31);
    assert.equal(state.stats.totalDailyMissions, 124);

    const day3 = state.routeStops.find((s) => s.dayNumber === 3);
    const day10 = state.routeStops.find((s) => s.dayNumber === 10);
    const day31 = state.routeStops.find((s) => s.dayNumber === 31);
    assert.equal(day3.isDateLocked, false);
    assert.equal(day10.isDateLocked, false);
    assert.equal(day31.isDateLocked, false);
    assert.equal(day10.dailyMissions.length, 4);
    assert.equal(day10.dailyMissions[0].status, 'unlocked');
    assert.equal(day31.dailyMissions[0].status, 'unlocked');

    // ป้ายวันพิเศษ: พระเดินธุดงค์ 4 วันต้อนรับพระ, โคมจุดไฟ 3 วันจุดประทีป
    const badgeDays = (badge) => state.routeStops.filter((s) => s.dayBadge === badge).map((s) => s.dayNumber);
    assert.deepEqual(badgeDays('monk-welcome'), [3, 10, 17, 24]);
    assert.deepEqual(badgeDays('lantern'), [5, 12, 31]);
    assert.equal(state.routeStops.find((s) => s.dayNumber === 1).dayBadge, '');

    // Check-in and daily mission on future-scheduled Day 10 succeed immediately
    const openCheckin = await app.request('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, dailyCode: 'DAY10' }),
    });
    assert.equal(openCheckin.status, 200);

    const openMission = await app.request(`/api/daily-missions/${day10.dailyMissions[0].id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, reflectionNote: 'เข้ากดทำภารกิจวันที่ 10 ได้ทันที' }),
    });
    assert.equal(openMission.status, 200);
  } finally {
    db.close();
  }
});

test('V2 non-sequential daily missions work off-site, selfie bonus is idempotent (+50 once), and custom avatar preserves V-PEACE', async () => {
  const { db, app } = createTestContext('2026-12-17');
  try {
    db.raw.prepare("UPDATE member_directory SET photo_path = 'sample.jpg' WHERE member_code = '990000001'").run();
    const enterRes = await app.request('/api/auth/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberCode: '990000001', teamName: 'กองรักษาบรรยากาศ' }),
    });
    const { volunteer } = await enterRes.json();

    const state0 = await (await app.request(`/api/state?volunteerId=${volunteer.id}`)).json();
    const day3 = state0.routeStops.find((s) => s.dayNumber === 3);
    assert.equal(day3.dailyMissions.length, 4);

    // Off-site volunteer skips check-in and completes Boss mission (#4) directly (non-sequential)
    const bossMission = day3.dailyMissions.find((m) => m.sortOrder === 4);
    const completeRes = await app.request(`/api/daily-missions/${bossMission.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, reflectionNote: 'ชวนเพื่อนมานั่งสมาธิด้วยกัน 2 ท่าน' }),
    });
    assert.equal(completeRes.status, 200);
    const completeBody = await completeRes.json();
    assert.equal(completeBody.earnedPoints, 150);

    // Check in via dailyCode DAY03 (+80 base for จัดต้อนรับพระโลตัสแลนด์)
    const checkinRes = await app.request('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, dailyCode: 'DAY03' }),
    });
    assert.equal(checkinRes.status, 200);
    assert.equal((await checkinRes.json()).earnedPoints, 80);

    // Upload selfie photo -> +50 bonus awarded once
    const fakePhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';
    const photoRes1 = await app.request('/api/checkin/photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, stopId: day3.id, photoDataUrl: fakePhoto }),
    });
    assert.equal(photoRes1.status, 200);
    assert.equal((await photoRes1.json()).earnedBonusPoints, 50);

    // Re-upload photo -> 0 extra bonus points (idempotent)
    const photoRes2 = await app.request('/api/checkin/photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, stopId: day3.id, photoDataUrl: fakePhoto }),
    });
    assert.equal(photoRes2.status, 200);
    assert.equal((await photoRes2.json()).earnedBonusPoints, 0);

    // Update custom avatar without modifying member_directory
    const avatarRes = await app.request('/api/profile/avatar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, customAvatarUrl: fakePhoto }),
    });
    assert.equal(avatarRes.status, 200);

    const state1 = await (await app.request(`/api/state?volunteerId=${volunteer.id}`)).json();
    assert.equal(state1.rank.points, 280); // 150 + 80 + 50
    // Uploaded images travel as cacheable links, not base64 inside JSON
    const stateText1 = JSON.stringify(state1);
    assert.ok(!stateText1.includes('data:image/'));
    assert.match(state1.volunteer.avatarUrl, /^\/api\/img\/avatar\/[^?]+\?v=/);
    const avatarImg = await app.request(state1.volunteer.avatarUrl);
    assert.equal(avatarImg.status, 200);
    assert.equal(avatarImg.headers.get('content-type'), 'image/jpeg');
    assert.equal(Buffer.from(await avatarImg.arrayBuffer()).toString('base64'), fakePhoto.split(',')[1]);
    const selfieUrl = state1.routeStops.find((s) => s.id === day3.id).checkin.bonusPhotoUrl;
    assert.equal((await app.request(selfieUrl)).status, 200);
    assert.equal((await app.request(selfieUrl.replace(/volunteerId=[^&]+/, 'volunteerId=someone-else'))).status, 404);
    assert.ok(state1.volunteer.vpeaceAvatarUrl.startsWith('/api/avatar?p='));
    assert.equal(state1.stats.dailyMissionsCompleted, 1);
  } finally {
    db.close();
  }
});

test('V2 6-tier ranks and tournament leaderboard return Top 10 individuals, caller standing, and Top 5 departments', async () => {
  assert.equal(computeRank(0).tierKey, 'bronze');
  assert.equal(computeRank(500).tierKey, 'silver');
  assert.equal(computeRank(1500).tierKey, 'gold');
  assert.equal(computeRank(3000).tierKey, 'platinum');
  assert.equal(computeRank(5000).tierKey, 'diamond');
  assert.equal(computeRank(7500).tierKey, 'conqueror');

  const { db, app } = createTestContext('2026-12-17');
  try {
    const enterRes = await app.request('/api/auth/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'ใบชา', pinCode: '7777', teamName: 'แผนกบุญสว่าง' }),
    });
    const { volunteer } = await enterRes.json();

    await app.request('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, qrCodeToken: 'DY-STOP-05' }),
    });
    const state = await (await app.request(`/api/state?volunteerId=${volunteer.id}`)).json();
    const day5 = state.routeStops.find((s) => s.dayNumber === 5);
    // Complete Boss (+150) and Lv.3 (+110) -> total 80 + 150 + 110 = 340 > seed team 280
    await app.request(`/api/daily-missions/${day5.dailyMissions[3].id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, reflectionNote: 'ชวนเพื่อนมาช่วยงาน' }),
    });
    await app.request(`/api/daily-missions/${day5.dailyMissions[2].id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: volunteer.id, reflectionNote: 'เล่าธรรมะหลวงปู่' }),
    });

    // Pin check-in/completion timestamps to the test's simulated Bangkok date so the test is deterministic on any calendar day
    await db.prepare("UPDATE daily_checkins SET checked_in_at = '2026-12-17 05:00:00' WHERE volunteer_id = ?").bind(volunteer.id).run();
    await db.prepare("UPDATE daily_mission_completions SET completed_at = '2026-12-17 05:05:00' WHERE volunteer_id = ?").bind(volunteer.id).run();

    const lbRes = await app.request(`/api/leaderboard?volunteerId=${volunteer.id}`);
    assert.equal(lbRes.status, 200);
    const lb = await lbRes.json();
    assert.equal(lb.totalDays, 31);
    assert.ok(lb.topIndividuals.length > 0 && lb.topIndividuals.length <= 10);
    assert.ok(lb.topDepartments.length > 0 && lb.topDepartments.length <= 5);
    // Demo seed accounts (team "ทีมปทุมธานี 1" etc.) never appear in the department ranking
    assert.ok(lb.topDepartments.every((d) => !d.teamName.startsWith('ทีม')));
    assert.equal(lb.topDepartments[0].teamName, 'แผนกบุญสว่าง');
    assert.equal(lb.currentUser.id, volunteer.id);
    assert.equal(lb.dailyTopDepartment.teamName, 'แผนกบุญสว่าง');
    assert.equal(lb.dailyTopDepartment.todayPoints, 340);

    // Daily view ranks by today's points only (Bangkok date), not the running total
    assert.ok(lb.dailyIndividuals.every((v) => v.meritPoints > 0));
    assert.equal(lb.dailyIndividuals[0].position, 1);
    assert.equal(lb.currentUserDaily.id, volunteer.id);
    assert.equal(lb.currentUserDaily.meritPoints, 340);
    assert.equal(lb.dailyDepartments[0].teamName, 'แผนกบุญสว่าง');
    assert.equal(lb.dailyDepartments[0].totalMerit, 340);
    assert.ok(lb.dailyDepartments.every((d) => !d.teamName.startsWith('ทีม')));

    // Points earned on another day do not count toward today
    await db.prepare("UPDATE daily_checkins SET checked_in_at = '2026-12-10 05:00:00' WHERE volunteer_id = ?").bind(volunteer.id).run();
    await db.prepare("UPDATE daily_mission_completions SET completed_at = '2026-12-10 05:05:00' WHERE volunteer_id = ?").bind(volunteer.id).run();
    const lbOld = await (await app.request(`/api/leaderboard?volunteerId=${volunteer.id}`)).json();
    assert.equal(lbOld.currentUserDaily, null);
    assert.ok(lbOld.dailyIndividuals.every((v) => v.id !== volunteer.id));
    assert.equal(lbOld.currentUser.meritPoints, 340);
  } finally {
    db.close();
  }
});

test('Admin auth gate enforces ADMIN_TOKEN when configured (header only, never the URL)', async () => {
  const { db, app } = createTestContext('2026-12-17', { adminToken: 'test-owner-token' });
  try {
    // Missing token -> 401
    assert.equal((await app.request('/api/admin/dashboard')).status, 401);
    assert.equal((await app.request('/api/admin/board')).status, 401);
    assert.equal((await app.request('/api/admin/export?kind=members')).status, 401);

    // Wrong token -> 401
    const wrong = await app.request('/api/admin/dashboard', {
      headers: { 'x-admin-token': 'wrong-token' },
    });
    assert.equal(wrong.status, 401);

    // Correct header token -> 200
    const ok = await app.request('/api/admin/dashboard', {
      headers: { 'x-admin-token': 'test-owner-token' },
    });
    assert.equal(ok.status, 200);

    // A code in the URL is not accepted
    assert.equal((await app.request('/api/admin/export?kind=members&adminToken=test-owner-token')).status, 401);
  } finally {
    db.close();
  }
});

test('Per-person admin tokens: owner creates staff, staff is limited, revoke works, and actions are audited', async () => {
  const { db, app } = createTestContext('2026-12-17', { adminToken: 'test-owner-token' });
  const asToken = (token, init = {}) => ({
    ...init,
    headers: { ...(init.headers ?? {}), 'x-admin-token': token },
  });
  const json = (body) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const master = 'test-owner-token';

    const meMaster = await (await app.request('/api/admin/me', asToken(master))).json();
    assert.deepEqual(meMaster, { name: 'เจ้าของงาน (รหัสหลัก)', role: 'owner', isMaster: true });

    // Owner creates a staff admin; the plain token comes back once
    const createRes = await app.request(
      '/api/admin/users',
      asToken(master, { method: 'POST', ...json({ displayName: 'พี่นิ', role: 'staff' }) }),
    );
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.match(created.token, /^RBK-[A-Z2-9]{4}(-[A-Z2-9]{4}){4}$/);
    assert.equal(created.user.tokenHint, created.token.slice(-4));
    const staffToken = created.token;

    // Only the hash is stored, never the plain token
    const stored = db.raw.prepare('SELECT token_hash FROM admin_users WHERE id = ?').get(created.user.id);
    assert.notEqual(stored.token_hash, staffToken);
    assert.equal(stored.token_hash.length, 64);

    // Staff can read summary, export CSV, and moderate Joy Board
    const meStaff = await (await app.request('/api/admin/me', asToken(staffToken))).json();
    assert.deepEqual(meStaff, { name: 'พี่นิ', role: 'staff', isMaster: false });
    assert.equal((await app.request('/api/admin/dashboard', asToken(staffToken))).status, 200);
    assert.equal((await app.request('/api/admin/export?kind=members', asToken(staffToken))).status, 200);
    assert.equal((await app.request('/api/admin/board', asToken(staffToken))).status, 200);

    // Staff cannot manage admins, read the audit log, or edit missions
    assert.equal((await app.request('/api/admin/users', asToken(staffToken))).status, 403);
    assert.equal((await app.request('/api/admin/audit', asToken(staffToken))).status, 403);
    const staffMission = await app.request(
      '/api/admin/missions/daily/1',
      asToken(staffToken, {
        method: 'PATCH',
        ...json({ title: 'x' }),
      }),
    );
    assert.equal(staffMission.status, 403);

    // A second owner admin can manage admins too
    const owner2 = await (
      await app.request('/api/admin/users', asToken(master, { method: 'POST', ...json({ displayName: 'หัวหน้ากอง', role: 'owner' }) }))
    ).json();
    const listRes = await app.request('/api/admin/users', asToken(owner2.token));
    assert.equal(listRes.status, 200);
    const { users } = await listRes.json();
    assert.equal(users.length, 2);
    assert.ok(users.every((u) => !('token' in u) && !('tokenHash' in u) && !('token_hash' in u)));

    // An owner cannot revoke themself
    assert.equal(
      (await app.request(`/api/admin/users/${owner2.user.id}`, asToken(owner2.token, { method: 'DELETE' }))).status,
      400,
    );

    // Revoke the staff admin -> their token stops working
    const revokeRes = await app.request(`/api/admin/users/${created.user.id}`, asToken(owner2.token, { method: 'DELETE' }));
    assert.equal(revokeRes.status, 200);
    assert.equal((await app.request('/api/admin/dashboard', asToken(staffToken))).status, 401);

    // Audit log names who did what
    const audit = await (await app.request('/api/admin/audit', asToken(master))).json();
    const actions = audit.entries.map((e) => `${e.actorName}:${e.action}`);
    assert.ok(actions.includes('เจ้าของงาน (รหัสหลัก):admin_user.create'));
    assert.ok(actions.includes('พี่นิ:export.csv'));
    assert.ok(actions.includes('หัวหน้ากอง:admin_user.revoke'));
  } finally {
    db.close();
  }
});

test('Without a token the gate is closed except in open dev mode, adding admins needs ADMIN_TOKEN, and the gate stays locked if the master token is later removed', async () => {
  const { db, app } = createTestContext('2026-12-17', { adminOpen: true });
  try {
    const closed = await createApp(() => db, { adminOpen: false }).request('/api/admin/me');
    assert.equal(closed.status, 403);
    assert.equal((await closed.json()).setup, true);
    // ADMIN_OPEN=on, no master token and no admins: owner, but admins cannot be added
    const me = await (await app.request('/api/admin/me')).json();
    assert.equal(me.role, 'owner');
    const refused = await app.request('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'ผู้แอบตั้งตัวเอง', role: 'owner' }),
    });
    assert.equal(refused.status, 409);
    assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM admin_users').get().n, 0);

    // An admin added while ADMIN_TOKEN was set keeps the gate locked after the master token is gone
    const withMaster = createApp(() => db, { getTodayDate: () => '2026-12-17', adminToken: 'test-owner-token' });
    const created = await (
      await withMaster.request('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-token': 'test-owner-token' },
        body: JSON.stringify({ displayName: 'ผู้ดูแลคนแรก', role: 'staff' }),
      })
    ).json();
    assert.equal((await app.request('/api/admin/dashboard')).status, 401);
    assert.equal(
      (await app.request('/api/admin/dashboard', { headers: { 'x-admin-token': created.token } })).status,
      200,
    );
  } finally {
    db.close();
  }
});

test('Joy Board posts, reactions, replies, notifications, and author-only delete work end-to-end', async () => {
  const { db, app } = createTestContext();
  try {
    const u1 = (
      await (
        await app.request('/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName: 'ผู้โพสต์', pinCode: '1234', teamName: 'กองรักษาบรรยากาศ' }),
        })
      ).json()
    ).volunteer;
    const u2 = (
      await (
        await app.request('/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName: 'เพื่อนอนุโมทนา', pinCode: '5678', teamName: 'กองรักษาบรรยากาศ' }),
        })
      ).json()
    ).volunteer;

    // Create post
    const createRes = await app.request('/api/joy-board/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        volunteerId: u1.id,
        content: 'ปลื้มใจที่ได้ต้อนรับสาธุชนวันนี้ครับ',
        activityTitle: 'จุดที่ 1',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const postId = created.postId;
    assert.ok(postId);

    // React
    const reactRes = await app.request(`/api/joy-board/posts/${postId}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: u2.id, reactionKey: 'sadhu' }),
    });
    assert.equal(reactRes.status, 200);

    // Reply
    const replyRes = await app.request(`/api/joy-board/posts/${postId}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: u2.id, content: 'อนุโมทนาบุญด้วยครับ!' }),
    });
    assert.ok(replyRes.status === 200 || replyRes.status === 201);

    // Check notifications for author u1
    const notifRes = await app.request(`/api/notifications?volunteerId=${u1.id}`);
    assert.equal(notifRes.status, 200);
    const notifData = await notifRes.json();
    assert.ok(notifData.unreadCount >= 1);

    // Mark notifications read
    const readRes = await app.request('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: u1.id }),
    });
    assert.equal(readRes.status, 200);

    // Non-author cannot delete u1's post
    const forbidDel = await app.request(`/api/joy-board/posts/${postId}?volunteerId=${u2.id}`, {
      method: 'DELETE',
    });
    assert.equal(forbidDel.status, 403);

    // Author can delete own post
    const okDel = await app.request(`/api/joy-board/posts/${postId}?volunteerId=${u1.id}`, {
      method: 'DELETE',
    });
    assert.equal(okDel.status, 200);
  } finally {
    db.close();
  }
});

test('Mini-game claim is idempotent per day and leaderboard returns HTTP 200', async () => {
  const { db, app } = createTestContext();
  try {
    const u = (
      await (
        await app.request('/api/auth/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName: 'นักเก็บดาวเรือง', pinCode: '9090', teamName: 'ทีมปทุมธานี 1' }),
        })
      ).json()
    ).volunteer;

    const first = await app.request('/api/minigame/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: u.id, gameKey: 'marigold_catch', score: 42 }),
    });
    assert.equal(first.status, 200);
    const firstJson = await first.json();
    assert.ok(firstJson.earnedPoints > 0);

    const second = await app.request('/api/minigame/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volunteerId: u.id, gameKey: 'marigold_catch', score: 55 }),
    });
    assert.equal(second.status, 200);
    const secondJson = await second.json();
    assert.equal(secondJson.earnedPoints ?? 0, 0);

    const lb = await app.request(`/api/minigame/leaderboard?volunteerId=${u.id}`);
    assert.equal(lb.status, 200);
  } finally {
    db.close();
  }
});

test('Check-in codes stay on the server, a code is required, and the random-code migration is safe to rerun', async () => {
  const { db, app } = createTestContext();
  try {
    const post = (body) =>
      app.request('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    const enterRes = await app.request('/api/auth/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'น้องโค้ด', pinCode: '2468', teamName: 'แผนกบุญสว่าง', avatarEmoji: '🪷' }),
    });
    const { volunteer } = await enterRes.json();

    // /api/state must not leak QR tokens or daily codes to the phone
    const stateText = await (await app.request(`/api/state?volunteerId=${volunteer.id}`)).text();
    assert.ok(!stateText.includes('qrCodeToken'));
    assert.ok(!stateText.includes('dailyCode'));
    assert.ok(!stateText.includes('DY-STOP-'));
    const day1 = JSON.parse(stateText).routeStops.find((s) => s.dayNumber === 1);

    // Tapping without a code is rejected
    assert.equal((await post({ volunteerId: volunteer.id, stopId: day1.id })).status, 400);
    // Another day's code inside day 1's flow is rejected
    assert.equal((await post({ volunteerId: volunteer.id, stopId: day1.id, dailyCode: 'DAY02' })).status, 400);

    // Randomize codes; old guessable codes stop working
    const fs = await import('node:fs');
    const migration = fs.readFileSync(path.join(rootDir, 'db', 'migration-random-checkin-codes.sql'), 'utf-8');
    db.raw.exec(migration);
    const row1 = db.raw.prepare('SELECT qr_code_token, daily_code FROM route_stops WHERE day_number = 1').get();
    assert.match(row1.daily_code, /^[0-9A-F]{6}$/);
    assert.match(row1.qr_code_token, /^DY-[0-9A-F]{12}$/);
    assert.equal((await post({ volunteerId: volunteer.id, stopId: day1.id, dailyCode: 'DAY01' })).status, 404);

    // Rerunning the migration keeps already-random codes (printed signs stay valid)
    db.raw.exec(migration);
    const again = db.raw.prepare('SELECT qr_code_token, daily_code FROM route_stops WHERE day_number = 1').get();
    assert.deepEqual({ ...again }, { ...row1 });

    // The posted daily code works (lowercase too)
    const ok = await post({ volunteerId: volunteer.id, stopId: day1.id, dailyCode: row1.daily_code.toLowerCase() });
    assert.equal(ok.status, 200);
  } finally {
    db.close();
  }
});

test('DAY_LOCK=on locks future days (preview only) and keeps past days open for catch-up', async () => {
  const { db, app } = createTestContext('2027-01-03', { dayLock: true });
  try {
    const post = (url, body) =>
      app.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const { volunteer } = await (
      await post('/api/auth/enter', { displayName: 'น้องล็อก', pinCode: '1357', teamName: 'แผนกบุญสว่าง', avatarEmoji: '🪷' })
    ).json();

    const state = await (await app.request(`/api/state?volunteerId=${volunteer.id}`)).json();
    const byDay = (n) => state.routeStops.find((s) => s.dayNumber === n);
    assert.equal(byDay(3).isDateLocked, false);
    assert.equal(byDay(4).isDateLocked, true);
    assert.equal(byDay(4).status, 'locked');
    assert.equal(byDay(4).dailyMissions.length, 4); // preview still visible
    assert.equal(state.routeStops.filter((s) => s.isDateLocked).length, 28);

    // Future day: check-in and missions refused
    const futureCheckin = await post('/api/checkin', { volunteerId: volunteer.id, stopId: byDay(4).id, dailyCode: 'DAY04' });
    assert.equal(futureCheckin.status, 403);
    assert.match((await futureCheckin.json()).error, /4 ม\.ค\. 2570/);
    const futureMission = await post(`/api/daily-missions/${byDay(4).dailyMissions[0].id}/complete`, {
      volunteerId: volunteer.id,
      reflectionNote: 'ลองทำล่วงหน้า',
    });
    assert.equal(futureMission.status, 403);

    // Past day stays open (zero punishment)
    assert.equal((await post('/api/checkin', { volunteerId: volunteer.id, stopId: byDay(2).id, dailyCode: 'DAY02' })).status, 200);
    const pastMission = await post(`/api/daily-missions/${byDay(1).dailyMissions[0].id}/complete`, {
      volunteerId: volunteer.id,
      reflectionNote: 'ตามทำย้อนหลัง',
    });
    assert.equal(pastMission.status, 200);
  } finally {
    db.close();
  }
});

test('GET /api/teachings returns all 112 teachings, and re-running the seed keeps 112', async () => {
  const { db, app } = createTestContext();
  try {
    db.exec(fs.readFileSync(path.join(rootDir, 'db', 'seed-teachings.sql'), 'utf-8'));
    const res = await app.request('/api/teachings');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') ?? '', /max-age=3600/);
    const { teachings } = await res.json();
    assert.deepEqual(teachings.map((t) => t.id), Array.from({ length: 112 }, (_, i) => i + 1));
    for (const t of teachings) {
      assert.ok(t.title.trim(), `title ${t.id}`);
      assert.ok(t.body.trim(), `body ${t.id}`);
      assert.equal(typeof t.taughtOn, 'string');
    }
  } finally {
    db.close();
  }
});

test('Today stop follows the Bangkok calendar date even when an earlier day was missed', async () => {
  for (const dayLock of [true, false]) {
    let today = '2027-01-01';
    const { db, app } = createTestContext('', { dayLock, getTodayDate: () => today });
    try {
      const post = (url, body) =>
        app.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const { volunteer } = await (
        await post('/api/auth/enter', { displayName: 'ขาดวันที่สอง', pinCode: '2468', teamName: 'แผนกบุญสว่าง' })
      ).json();
      const load = async () => (await (await app.request(`/api/state?volunteerId=${volunteer.id}`)).json()).routeStops;
      const todayDays = (stops) => stops.filter((s) => s.isToday).map((s) => s.dayNumber);
      const checkin = async (n) =>
        assert.equal((await post('/api/checkin', { volunteerId: volunteer.id, dailyCode: `DAY${String(n).padStart(2, '0')}` })).status, 200);

      await checkin(1);
      today = '2027-01-03'; // day 2 was missed
      let stops = await load();
      assert.deepEqual(todayDays(stops), [3]);
      assert.equal(stops[2].status, 'current');
      assert.equal(stops[1].status, 'upcoming'); // still open for catch-up
      assert.equal(stops[1].isDateLocked, false);

      await checkin(3); // doing today keeps the marker on today
      stops = await load();
      assert.deepEqual(todayDays(stops), [3]);
      assert.equal(stops[2].status, 'completed');

      today = '2027-02-05'; // after the event: first day still open
      assert.deepEqual(todayDays(await load()), [2]);

      today = '2026-12-24'; // before the event
      stops = await load();
      assert.deepEqual(todayDays(stops), dayLock ? [] : [2]);
    } finally {
      db.close();
    }
  }
});

test('Bonus points count the same on the merit card, leaderboard, team total, admin list and CSV export', async () => {
  const today = '2027-01-03';
  const { db, app } = createTestContext(today, { adminOpen: true });
  try {
    const post = (url, body) =>
      app.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const get = async (url) => (await app.request(url)).json();
    const { volunteer } = await (
      await post('/api/auth/enter', { displayName: 'สะสมโบนัส', pinCode: '8642', teamName: 'แผนกบุญสว่าง' })
    ).json();
    const before = (await get(`/api/state?volunteerId=${volunteer.id}`)).coop.totalMerit;

    for (const n of [1, 2, 3]) {
      assert.equal((await post('/api/checkin', { volunteerId: volunteer.id, dailyCode: `DAY0${n}` })).status, 200);
    }
    assert.equal((await post('/api/minigame/claim', { volunteerId: volunteer.id, score: 10, maxCombo: 3 })).status, 200);
    await db.prepare("UPDATE daily_checkins SET checked_in_at = '2027-01-03 05:00:00' WHERE volunteer_id = ?").bind(volunteer.id).run();
    const bonus = Number(
      (await db.prepare('SELECT SUM(points) AS total FROM joy_reward_events WHERE volunteer_id = ?').bind(volunteer.id).first()).total,
    );
    assert.equal(bonus, 50); // 3-day streak +30, mini-game +20

    const state = await get(`/api/state?volunteerId=${volunteer.id}`);
    const total = state.rank.points;
    assert.equal(state.stats.todayPoints, total);
    assert.equal(state.coop.totalMerit - before, total);

    const lb = await get(`/api/leaderboard?volunteerId=${volunteer.id}`);
    assert.equal(lb.currentUser.meritPoints, total);
    assert.equal(lb.currentUserDaily.meritPoints, total);
    assert.equal(lb.topDepartments.find((d) => d.teamName === 'แผนกบุญสว่าง').totalMerit, total);
    assert.equal(lb.dailyTopDepartment.todayPoints, total);

    const admin = await get('/api/admin/volunteers');
    assert.equal(admin.items.find((v) => v.id === volunteer.id).merit, total);
    const csv = await (await app.request('/api/admin/export?kind=members')).text();
    assert.ok(csv.split('\n').find((line) => line.includes('สะสมโบนัส')).includes(String(total)));
  } finally {
    db.close();
  }
});

test('Mini-game: an untouched round earns and records nothing, and impossible scores are refused', async () => {
  for (const [today, cap] of [['2027-01-03', MINIGAME_SCORE_CAPS.marigold], ['2027-01-10', MINIGAME_SCORE_CAPS.lamps]]) {
    const { db, app } = createTestContext(today);
    try {
      const post = (url, body) =>
        app.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const { volunteer } = await (
        await post('/api/auth/enter', { displayName: 'เล่นพักมือ', pinCode: '1470', teamName: 'แผนกบุญสว่าง' })
      ).json();
      const claim = (score, maxCombo = 0) => post('/api/minigame/claim', { volunteerId: volunteer.id, score, maxCombo });
      const rows = () =>
        db.raw.prepare("SELECT (SELECT COUNT(*) FROM minigame_scores) + (SELECT COUNT(*) FROM joy_reward_events WHERE event_key LIKE 'minigame:%') AS n").get().n;

      for (const score of [0, -5, 'abc', null]) {
        const res = await claim(score);
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.deepEqual([body.earnedPoints, body.alreadyClaimed, body.myTodayBest], [0, false, null]);
      }
      assert.equal((await claim(cap + 1)).status, 422);
      assert.equal((await claim(999)).status, 422);
      assert.equal(rows(), 0);

      // The untouched round did not use up today's bonus, and the highest possible score is accepted
      const real = await (await claim(cap, 9999)).json();
      assert.deepEqual([real.earnedPoints, real.myTodayBest.score, real.myTodayBest.maxCombo], [20, cap, cap]);
      const after = await (await claim(0)).json();
      assert.deepEqual([after.earnedPoints, after.alreadyClaimed], [0, true]);
    } finally {
      db.close();
    }
  }
});

test('Check-in streak bonuses count only days that have arrived', async () => {
  let today = '2027-01-02';
  const { db, app } = createTestContext('', { getTodayDate: () => today });
  try {
    const post = (url, body) =>
      app.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const { volunteer } = await (
      await post('/api/auth/enter', { displayName: 'เช็กอินล่วงหน้า', pinCode: '3690', teamName: 'แผนกบุญสว่าง' })
    ).json();
    const checkin = async (day) =>
      (await post('/api/checkin', { volunteerId: volunteer.id, dailyCode: `DAY${String(day).padStart(2, '0')}` })).json();

    // DAY_LOCK off: seven days checked in on day 2 still count as a 2-day streak
    for (let day = 1; day <= 7; day += 1) {
      const body = await checkin(day);
      assert.equal(body.ok, true);
      assert.equal(body.streakBonusPoints, 0);
      assert.equal(body.streakDays, Math.min(day, 2));
    }
    // The days arrive: the bonuses come with the next check-in, once
    today = '2027-01-08';
    const later = await checkin(8);
    assert.deepEqual([later.streakDays, later.streakBonusPoints], [8, 130]);
    assert.equal((await checkin(9)).streakBonusPoints, 0);
  } finally {
    db.close();
  }
});
