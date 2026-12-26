// ยอดที่ควรได้คิดจากแถวดิบด้วย JS ในไฟล์นี้เอง ไม่ใช้คำสั่งของเซิร์ฟเวอร์ แล้วเทียบทีละชิ้นที่ผู้จัดงานเห็น:
// ช่องตัวเลข กราฟ รายการแผนก ตาราง และการ์ดขอบคุณ
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { build } from 'esbuild';
import { LOW_RULE, rhythm, usualOf } from '../server/low.mjs';
import { OpenQuote, fileProblem, parse, recognise } from '../src/components/admin/csv.ts';
import { byPeople, byShare, eventThankText, leaders, orderDepts, thankText } from '../src/components/admin/fair.ts';
import { percent } from '../src/components/admin/words.ts';
import { rootDir, setup } from './admin-setup.mjs';

const DAY = 5; // ตอนนี้ = 5 ม.ค. 10:00 ไทย
const TEAMS = [['แผนกใหญ่', 90], ['แผนกกลาง', 60], ['แผนกน้อย', 24], ['แผนกจิ๋ว', 2]];
const num = (n) => n.toLocaleString('en-US');

/** งานจำลองคงที่ ทุกครั้งได้เหมือนเดิม */
async function event(t, { doneAll = 1 } = {}) {
  const s = await setup(t);
  const run = (sql, ...args) => s.db.raw.prepare(sql).run(...args);
  const all = (sql, ...args) => s.db.raw.prepare(sql).all(...args);
  let r = 11;
  const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
  run('DELETE FROM volunteers');
  const stops = all('SELECT id, day_number AS day, unlock_date AS date FROM route_stops ORDER BY day_number');
  const missions = all('SELECT id, stop_id AS stop FROM daily_missions ORDER BY id');
  const hiddenOne = missions.filter((m) => m.stop === stops[DAY - 1].id).at(-1).id;
  run('UPDATE daily_missions SET hidden = 1 WHERE id = ?', hiddenOne);
  let n = 0;
  s.db.exec('BEGIN');
  for (const [team, size] of [...TEAMS, ['คนลงเอง', 10], ['แผนกใหญ่', 6]]) {
    const kind = team === 'คนลงเอง' ? 'self_registered' : 'vpeace_verified';
    const leftOut = n >= 186; // หกคนท้าย: ทดสอบ ปิด และตัวอย่าง ห้ามเข้าไปในยอดใดเลย
    for (let i = 0; i < size; i++, n++) {
      const id = `x${String(n).padStart(4, '0')}`;
      run(
        'INSERT INTO volunteers (id, display_name, pin_code, team_name, registration_source, is_test, disabled_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id, `คน ${n}`, '1111', team, leftOut && i % 3 === 2 ? 'demo_seed' : kind, leftOut && i % 3 === 0 ? 1 : 0, leftOut && i % 3 === 1 ? '2027-01-01 00:00:00' : null, '2026-12-20 00:00:00',
      );
      for (const stop of stops.slice(0, DAY)) {
        // แผนกกลางวันนี้มาน้อยผิดปกติ แผนกอื่นมาพอ ๆ กับทุกวัน
        const today = stop.day === DAY;
        if (!leftOut && rnd() > (today && team === 'แผนกกลาง' ? 0.12 : 0.7)) continue;
        const hour = today ? rnd() * 3 - 0.1 : rnd() * 9 - 3; // UTC ของวันนั้น ถึงตอนนี้คือ 3 น.
        const at = new Date(Date.parse(`${stop.date}T00:00:00Z`) + hour * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
        run("INSERT INTO daily_checkins (volunteer_id, stop_id, method, checked_in_at) VALUES (?, ?, 'qr', ?)", id, stop.id, at);
        const whole = rnd() < doneAll * 0.3 || leftOut;
        for (const m of missions.filter((x) => x.stop === stop.id)) {
          if (whole ? m.id !== hiddenOne : rnd() < 0.4 && m.id !== missions.find((x) => x.stop === stop.id).id) run('INSERT INTO daily_mission_completions (volunteer_id, daily_mission_id, completed_at) VALUES (?, ?, ?)', id, m.id, at);
        }
      }
    }
  }
  s.db.exec('COMMIT');

  // ==== ยอดที่ควรได้ ====
  const people = all('SELECT id, display_name AS name, team_name AS team, registration_source AS source, is_test AS test, disabled_at AS off FROM volunteers')
    .filter((p) => !p.test && !p.off && p.source !== 'demo_seed');
  const counted = new Map(people.map((p) => [p.id, p]));
  const checkins = all('SELECT volunteer_id AS who, stop_id AS stop, checked_in_at AS at FROM daily_checkins').filter((c) => counted.has(c.who));
  const seenMissions = missions.filter((m) => m.id !== hiddenOne);
  const done = all('SELECT volunteer_id AS who, daily_mission_id AS mission FROM daily_mission_completions').filter((c) => counted.has(c.who) && c.mission !== hiddenOne);
  const at = (stop, list = checkins) => list.filter((c) => c.stop === stop.id);
  const missionStop = new Map(seenMissions.map((m) => [m.id, m.stop]));
  const today = stops[DAY - 1];
  const verified = people.filter((p) => p.source === 'vpeace_verified');
  const inTeam = (list, team) => list.filter((c) => counted.get(c.who).team === team && counted.get(c.who).source === 'vpeace_verified').length;
  const byNow = (stop) => at(stop).filter((c) => Date.parse(`${c.at.replace(' ', 'T')}Z`) <= Date.parse(`${stop.date}T03:00:00Z`));
  const todaysMissions = seenMissions.filter((m) => m.stop === today.id);
  const complete = people.filter((p) => todaysMissions.every((m) => done.some((d) => d.who === p.id && d.mission === m.id)));
  const want = {
    members: people.length,
    checkedIn: at(today).length,
    missionsDone: done.filter((d) => missionStop.get(d.mission) === today.id).length,
    missionsPossible: at(today).length * todaysMissions.length,
    byDay: stops.map((s) => ({ day: s.day, checkins: at(s).length, missions: done.filter((d) => missionStop.get(d.mission) === s.id).length })),
    yesterday: byNow(stops[DAY - 2]).length,
    teams: TEAMS.map(([name]) => {
      const members = verified.filter((p) => p.team === name).length;
      const prior = stops.slice(0, DAY - 1).map((s) => inTeam(byNow(s), name));
      const [, a, b] = [...prior].sort((x, y) => x - y);
      return {
        name, members, checkedIn: inTeam(at(today), name), byDay: stops.slice(0, DAY).map((s) => ({ day: s.day, checkedIn: inTeam(at(s), name) })),
        yesterday: prior.at(-1), usual: Math.round((a + b) / 2),
      };
    }),
    complete: complete.map((p) => p.id).sort(),
    // เวลาไทย เฉพาะที่กดในวันนั้นเอง
    hours: at(today).reduce((sum, c) => {
      const thai = new Date(Date.parse(`${c.at.replace(' ', 'T')}Z`) + 7 * 3_600_000).toISOString();
      if (thai.slice(0, 10) === today.date) sum[Number(thai.slice(11, 13))] = (sum[Number(thai.slice(11, 13))] ?? 0) + 1;
      return sum;
    }, {}),
    returning: at(today).filter((c) => checkins.some((x) => x.who === c.who && Date.parse(`${x.at.replace(' ', 'T')}Z`) < Date.parse(`${today.date}T00:00:00+07:00`))).length,
    event: {
      people: new Set(checkins.map((c) => c.who)).size,
      again: people.filter((p) => checkins.filter((c) => c.who === p.id).length > 1).length,
      checkins: checkins.length,
      perDay: Math.round(checkins.length / stops.length),
      came: TEAMS.map(([name]) => [name, verified.filter((p) => p.team === name && checkins.some((c) => c.who === p.id)).length]),
    },
  };
  return { s, want };
}

/** แปลงหน้าจอจริงเป็น HTML โดยไม่ต้องมีเบราว์เซอร์ */
let screen;
async function render(what, dash) {
  screen ??= build({
    stdin: {
      contents: `
        import { renderToStaticMarkup } from 'react-dom/server.edge';
        import { createElement as h } from 'react';
        import { AdminContext } from './src/components/admin/kit';
        import { Body, Thanks } from './src/components/admin/TodaySection';
        import { DayTable } from './src/components/admin/charts';
        const nothing = () => {};
        const admin = { me: { name: 'ก', role: 'owner', isMaster: false }, owner: true, say: nothing, signedOut: nothing, switchTo: nothing, go: nothing };
        const parts = {
          today: (d) => h(Body, { d, browsing: false, at: new Date('2027-01-05T03:00:00Z'), loading: false, onReload: nothing, onDay: nothing }),
          table: (d) => h(DayTable, { byDay: d.byDay, today: d.today }),
          thanks: (d) => h(Thanks, { d, until: '10:00' }),
        };
        export default (what, d) => renderToStaticMarkup(h(AdminContext.Provider, { value: admin }, parts[what](d)));`,
      resolveDir: rootDir, loader: 'tsx',
    },
    absWorkingDir: path.resolve(rootDir), bundle: true, write: false, format: 'esm', platform: 'browser', jsx: 'automatic', logLevel: 'silent',
    loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
  }).then((out) => import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`));
  return (await screen).default(what, dash);
}
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const section = (html, start) => {
  const from = html.indexOf(start);
  assert.ok(from >= 0, start);
  return html.slice(html.indexOf('>', from) + 1, html.indexOf('</section>', from));
};

test('Known totals: tile, chart, department list and table all equal the raw rows', async (t) => {
  const { s, want } = await event(t);
  const d = (await s.get('/api/admin/dashboard')).body;
  assert.ok(want.checkedIn > 50 && want.complete.length > 20, 'ข้อมูลจำลองต้องมากพอ');
  for (const key of ['members', 'checkedIn', 'missionsDone', 'missionsPossible']) assert.equal(d.figures[key], want[key], key);
  assert.deepEqual(d.byDay, want.byDay);
  assert.equal(d.compare.checkedIn, want.yesterday);
  const teams = new Map(d.departments.map((x) => [x.name, x]));
  assert.equal(teams.size, TEAMS.length);
  for (const { name, ...team } of want.teams) {
    for (const [key, value] of Object.entries(team)) assert.deepEqual(teams.get(name)[key], value, `${name} ${key}`);
  }
  // แผนกกลางมาน้อยกว่าปกติของตัวเอง ที่เหลือไม่ถูกทัก
  assert.deepEqual(d.departments.filter((x) => x.low).map((x) => x.name), ['แผนกกลาง']);

  const html = await render('today', d);
  const tile = plain(section(html, 'aria-label="ตัวเลขของวัน"'));
  assert.ok(tile.startsWith(`เช็กอินแล้ว ${Math.round((want.checkedIn / want.members) * 100)}% ของสมาชิก ${num(want.checkedIn)} เมื่อวานเวลานี้ ${num(want.yesterday)} ภารกิจสำเร็จ จาก ${num(want.missionsPossible)} ข้อ ${num(want.missionsDone)}`), tile);
  const bars = [...html.matchAll(/data-day="(\d+)"[^>]*aria-label="([^"]+)"/g)].map(([, day, label]) => [Number(day), label]);
  assert.deepEqual(bars, want.byDay.map((x) => [x.day, `วันที่ ${x.day}${x.day === DAY ? ' ยังไม่จบวัน' : ''} ${x.day > DAY ? 'ยังไม่ถึง' : `${num(x.checkins)} คน`}`]));
  // วันนี้วันเดียวที่วาดเป็นวันที่ยังไม่จบ
  assert.equal(html.match(/data-now="true"/g).length, 1);
  const list = [...section(html, 'class="adm-depts"').matchAll(/<button[^>]*>(.*?)<\/button>/g)].map(([, row]) => plain(row));
  for (const { name, checkedIn, members } of want.teams) {
    const row = list.find((x) => x.startsWith(`${name.replace('แผนก', '')} `));
    assert.ok(row.includes(`${Math.round((checkedIn / members) * 100)}% จาก ${members} คน`) && row.includes(` ${checkedIn} คน`), row);
  }
  const table = [...(await render('table', d)).matchAll(/<tr><th scope="row">(.*?)<\/th><td>(.*?)<\/td><td>(.*?)<\/td>/g)].map(([, day, a, b]) => [parseInt(day, 10), a, b]);
  assert.deepEqual(table, want.byDay.map((x) => [x.day, num(x.checkins), num(x.missions)]));
});

test('Thanks: the whole group leads, nobody is picked out, and small groups get every name', async (t) => {
  const { s, want } = await event(t);
  const d = (await s.get('/api/admin/dashboard')).body;
  assert.equal(d.thanks.complete, want.complete.length);
  assert.equal(d.thanks.people.length, 5);
  assert.ok(d.thanks.people.every((p) => want.complete.includes(p.id) && !('points' in p)));
  assert.deepEqual((await s.get('/api/admin/dashboard')).body.thanks, d.thanks); // โหลดใหม่แล้วไม่สลับหน้า
  const all = (await s.get(`/api/admin/thanks?day=${DAY}`)).body;
  assert.deepEqual(all.people.map((p) => p.id).sort(), want.complete);
  assert.deepEqual((await s.get('/api/admin/thanks', await s.staff())).body, all);
  assert.equal((await s.get('/api/admin/thanks?day=32')).status, 400);
  assert.ok(plain(await render('thanks', d)).includes(`${want.complete.length} คน ทำครบทุกข้อ`.replace(' คน ', ' คน')));
  const text = thankText(d, '10:00');
  assert.ok(text.includes(`มาเช็กอิน ${want.checkedIn} คน (นับถึง 10:00 น.)`) && text.includes(`ครบทุกข้อ ${want.complete.length} คน`));
  assert.ok(!text.includes('•') && !d.thanks.people.some((p) => text.includes(p.displayName)));

  const few = await event(t, { doneAll: 0.2 });
  const small = (await few.s.get('/api/admin/dashboard')).body;
  assert.ok(few.want.complete.length > 0 && few.want.complete.length <= 20);
  assert.deepEqual(small.thanks.people.map((p) => p.id).sort(), few.want.complete);
  assert.equal(thankText(small, '').match(/^• /gm).length, few.want.complete.length);

  // ซ่อนภารกิจหมดแล้ว ไม่มีใคร "ทำครบทุกข้อ"
  s.db.exec(`UPDATE daily_missions SET hidden = 1 WHERE stop_id = (SELECT id FROM route_stops WHERE day_number = ${DAY})`);
  assert.deepEqual((await s.get('/api/admin/dashboard')).body.thanks, { missions: 0, complete: 0, people: [] });
});

test('Arrivals by Thai hour, people who came back, and the whole event afterwards equal the raw rows', async (t) => {
  const { s, want } = await event(t);
  const d = (await s.get('/api/admin/dashboard')).body;
  assert.deepEqual(Object.fromEntries(d.arrivals.hours.map((h) => [h.hour, h.n])), want.hours);
  assert.equal(d.arrivals.other, want.checkedIn - Object.values(want.hours).reduce((a, b) => a + b, 0));
  assert.equal(d.arrivals.returning, want.returning);
  assert.equal(d.summary, null);
  assert.equal((await s.get('/api/admin/dashboard?day=1')).body.arrivals.returning, null);
  // ผู้จัดงานกดให้ ไม่ใช่เวลาที่คนมาถึง
  s.db.exec(`UPDATE daily_checkins SET method = 'organizer' WHERE stop_id = (SELECT id FROM route_stops WHERE day_number = ${DAY})`);
  assert.deepEqual((await s.get('/api/admin/dashboard')).body.arrivals, { hours: [], other: want.checkedIn, returning: want.returning });

  Object.assign(s.clock, { today: '2027-02-05', now: '2027-02-05T03:00:00.000Z' });
  const after = (await s.get('/api/admin/dashboard')).body;
  const { departments, ...sum } = after.summary;
  const most = Math.max(...want.byDay.map((x) => x.checkins));
  assert.deepEqual(sum, {
    people: want.event.people, again: want.event.again, checkins: want.event.checkins, perDay: want.event.perDay, days: 31,
    missions: want.byDay.reduce((n, x) => n + x.missions, 0), fullest: { checkins: most, days: want.byDay.filter((x) => x.checkins === most).map((x) => x.day) },
  });
  assert.deepEqual(new Map(departments.map((x) => [x.name, x.came])), new Map(want.event.came.toSorted((a, b) => b[1] - a[1])));
  assert.equal((await s.get('/api/admin/dashboard?day=5')).body.summary, null);
  const html = await render('today', after);
  assert.ok(html.includes('สรุปตลอด 31 วัน') && html.includes('ตัวเลขทั้งงาน') && !html.includes('แสดง QR') && !html.includes('เมื่อวานเวลานี้'));
  assert.ok(plain(html).includes(`คนที่มาร่วมงาน มามากกว่า 1 วัน ${num(want.event.again)} คน ${num(want.event.people)}`));
  assert.ok(eventThankText(after.summary).includes(`มาร่วมงาน ${num(want.event.people)} คน เช็กอินรวม ${num(want.event.checkins)} ครั้ง`));
});

test('A list file that cannot be read says why instead of passing silently', () => {
  const bytes = (...x) => new Uint8Array(x.flatMap((v) => (typeof v === 'string' ? [...new TextEncoder().encode(v)] : [v]))).buffer;
  assert.match(fileProblem(bytes('PK', 3, 4, 'xl/workbook')), /Excel/);
  assert.match(fileProblem(bytes(0x89, 'PNG', 0, 0, 1)), /ไม่ใช่ไฟล์ข้อความ/);
  assert.match(fileProblem(bytes()), /ว่าง/);
  assert.equal(fileProblem(bytes('รหัส,ชื่อ\r\n1,ก\t')), '');
  assert.throws(() => parse('รหัส,ชื่อ\n1,ก\n2,"ข\n3,ค\n4,ง'), (err) => err instanceof OpenQuote && err.line === 3);
  assert.equal(parse('รหัส,ชื่อ\n1,"ก ""เล็ก"" ข"')[1].cells[1], 'ก "เล็ก" ข');
  assert.equal(recognise(parse('12345,สมชาย ใจดี\n12346,สมหญิง ใจดี')).head, -1);
  assert.equal(recognise(parse('รายชื่อปี 2570,\nรหัสสมาชิก,ชื่อ\n1,ก')).head, 1);
});

test('Fair rules: ties stay together, one person never wins for a small team, low needs real evidence', () => {
  const team = (name, members, checkedIn) => ({ name, members, checkedIn, share: checkedIn / members });
  assert.deepEqual(leaders([5, 4, 3, 3, 1], (x) => x), [5, 4, 3, 3]);
  assert.deepEqual(leaders([5, 4, 3, 3, 3, 3], (x) => x), [5, 4]);
  assert.deepEqual(leaders([1, 1, 1, 1, 1, 1], (x) => x), []);
  assert.deepEqual(leaders([2, 0], (x) => x), [2]);
  const rows = [team('ใหญ่', 1000, 490), team('ยี่สิบ', 20, 10), team('สองคน', 2, 2), team('สิบห้า', 24, 15), team('ว่าง', 50, 0)];
  assert.deepEqual(byPeople(rows).map((x) => x.name), ['ใหญ่', 'สิบห้า', 'ยี่สิบ']);
  assert.deepEqual(byShare(rows).map((x) => x.name), ['สิบห้า', 'ยี่สิบ', 'ใหญ่']);
  // ครบทุกคนไม่แพ้แผนกใหญ่ที่ขาดหนึ่งคน และ 100% หมายถึงครบจริง
  const nearly = [team('เกือบครบ', 1352, 1351), team('ครบ', 607, 607), team('ก', 100, 50), team('ข', 200, 101), team('ค', 300, 90)];
  assert.deepEqual(byShare(nearly).map((x) => x.name), ['ครบ', 'เกือบครบ', 'ข']);
  assert.deepEqual(orderDepts(nearly, 'share').map((x) => x.name).slice(0, 2), ['ครบ', 'เกือบครบ']);
  assert.deepEqual([percent(1351 / 1352), percent(1), percent(0.004), percent(0)], ['99%', '100%', 'ไม่ถึง 1%', '0%']);
  // เห็นเลขเดียวกันก็คือเสมอ: อยู่ด้วยกันทั้งหมด
  assert.equal(byShare([team('ก', 1000, 501), team('ข', 1000, 499), team('ค', 100, 50), team('ง', 200, 100)]).length, 4);
  assert.deepEqual(byShare([team('เช้าอยู่', 1000, 9)]), []);
  assert.deepEqual(orderDepts(rows, 'share').map((x) => x.name), ['สิบห้า', 'ยี่สิบ', 'ใหญ่', 'ว่าง', 'สองคน']);

  assert.equal(usualOf([10, 20]), null);
  assert.equal(usualOf([30, 10, 20]), 20);
  assert.equal(usualOf([10, 20, 30, 40]), 25);
  const low = (days, now, { others = days.map(() => 900), othersNow = 900 } = {}) => {
    const r = rhythm(days, others, now, othersNow);
    return [r.pattern, r.usual, r.low];
  };
  // มาทุกวันแล้วหาย
  assert.deepEqual(low([60, 63, 58, 61, 62, 61], 6), ['daily', 61, true]);
  assert.deepEqual(low([60, 63, 58, 61, 62, 61], 0), ['daily', 61, true]);
  assert.deepEqual(low([60, 63, 58, 61, 0], 0), ['daily', 61, true]); // หายวันที่สองติดกัน ป้ายยังอยู่
  assert.deepEqual(low([100, 100, 100], 75), ['daily', 100, false]);
  // มาวันเว้นวัน และแผนกที่หยุดสัปดาห์ละวัน
  for (const now of [0, 5, 84]) assert.deepEqual(low([84, 0, 88, 0, 86, 0], now), ['someDays', 86, false], String(now));
  assert.deepEqual(low([0, 84, 1, 88, 0, 86], 0), ['someDays', 86, false]);
  assert.deepEqual(low([84, 0, 88, 0, 86, 0], 40), ['someDays', 86, true]); // มาแล้วแต่น้อยกว่าทุกวันที่มา
  assert.deepEqual(low([0, 80, 82, 79, 81, 80, 83], 0), ['someDays', 81, false]);
  assert.deepEqual(low([84, 0, 88, 0], 0), [null, null, false]); // มาแค่สองวัน ยังไม่รู้
  // วันนี้ถึงรอบแต่ยังไม่มีใครมา: บอกเฉพาะวันเว้นวันที่ไม่ผิดเลย
  const missing = (days, now = 0, others = 900, inRow = true) => rhythm(days, days.map(() => 900), now, others, inRow).missing;
  assert.equal(missing([84, 0, 88, 0, 86, 0]), true);
  assert.equal(missing([0, 84, 0, 88, 0, 86, 0]), true);
  assert.equal(missing([84, 0, 88, 0, 86, 0], 3), false);
  assert.equal(missing([84, 0, 88, 0, 86, 0], 0, 300), false); // ทั้งงานเงียบ
  assert.equal(missing([84, 0, 88, 0, 86, 0], 0, 900, false), false); // วันไม่ติดกัน
  for (const days of [[0, 84, 0, 88, 0, 86], [84, 0, 88, 0], [84, 88, 0, 86, 85, 0], [84, 0, 88, 88, 0, 86, 0], [84, 88, 86, 85, 84, 88, 0], [16, 0, 9, 0, 8, 0]]) assert.equal(missing(days), false, String(days));
  // ตัวอย่างในข้อความกฎต้องตรงกับที่คิดจริง
  assert.deepEqual([8, 9].map((n) => low([20, 20, 20], n)[2]), [true, false]);
  assert.match(LOW_RULE, /ควรมา 20 คน มาไม่เกิน 8/);
  // สลับกะ คนไม่เท่ากัน: ไม่มีค่าปกติ
  for (const now of [0, 40, 80]) assert.deepEqual(low([80, 40, 80, 40, 80, 40], now), ['irregular', null, false], String(now));
  // ทั้งงานเงียบ และวันก่อนที่ทั้งงานเงียบไม่ทำให้แผนกดูขึ้นลง
  assert.equal(low([100, 100, 100], 10, { othersNow: 100 })[2], false);
  assert.equal(low([100, 100, 100], 55, { othersNow: 540 })[2], false);
  assert.equal(low([100, 100, 100], 20, { othersNow: 540 })[2], true);
  assert.deepEqual(low([100, 60, 100, 10, 100], 20, { others: [900, 540, 900, 100, 900] }), ['daily', 100, true]);
  // ยังบอกไม่ได้: แผนกเล็ก วันน้อย ไม่มีแผนกอื่นให้เทียบ
  assert.equal(low([14, 14, 14], 0)[2], false);
  assert.deepEqual(low([100, 100], 0), [null, null, false]);
  assert.equal(low([100, 100, 100], 0, { others: [0, 0, 0], othersNow: 0 })[2], false);
});

test('Every phase of the event draws honestly', async (t) => {
  const s = await setup(t);
  const at = async (today, now, query = '') => {
    Object.assign(s.clock, { today, now });
    const d = (await s.get(`/api/admin/dashboard${query}`)).body;
    return { d, html: await render('today', d) };
  };
  const empty = await at('2026-12-28', '2026-12-28T03:00:00.000Z');
  assert.equal(empty.d.phase, 'before');
  assert.ok(empty.html.includes('วันเริ่มงาน') && empty.html.includes('ยังไม่มีใครเช็กอิน'));
  for (const code of s.codes()) await s.checkin(await s.member(code), 1);
  s.db.exec("UPDATE daily_checkins SET checked_in_at = '2027-01-01 00:50:00'");
  const first = await at('2027-01-01', '2027-01-01T01:00:00.000Z'); // วันแรก 08:00
  assert.deepEqual([first.d.compare, first.d.departments[0].usual, first.d.departments.some((x) => x.low)], [null, null, false]);
  assert.ok(!first.html.includes('เมื่อวานเวลานี้') && !first.html.includes('class="adm-spark"'));
  assert.equal(first.html.match(/data-now/g).length, 1);
  for (const [today, query] of [['2027-01-05', '?day=1'], ['2027-02-05', '']]) {
    const past = await at(today, `${today}T03:00:00.000Z`, query);
    assert.ok(past.d.departments.every((x) => x.usual === null && x.yesterday === null && !x.low));
    assert.equal(past.d.compare, null);
  }
  assert.ok(!(await at('2027-02-05', '2027-02-05T03:00:00.000Z')).html.includes('data-now'));
});
