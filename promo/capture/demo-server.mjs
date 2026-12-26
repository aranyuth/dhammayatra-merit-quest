// เซิร์ฟเวอร์สาธิตสำหรับถ่ายคลิป: ฐานข้อมูลชั่วคราวแยก ชื่อผู้เล่นสมมติทั้งหมด ไม่แตะ data/dhammayatra.sqlite
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = (p) => import(pathToFileURL(path.join(root, p)).href);
export const TODAY = '2027-01-12';
export async function startDemo(port = 3977) {
  const { createApp } = await imp('server/app.mjs');
  const { createLocalSqliteAdapter, initializeDatabase } = await imp('server/db.mjs');
  const { serve } = await imp('node_modules/@hono/node-server/dist/index.mjs');
  const { serveStatic } = await imp('node_modules/@hono/node-server/dist/serve-static.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dy-promo-'));
  const db = createLocalSqliteAdapter(path.join(dir, 'demo.sqlite'));
  initializeDatabase(db, root);
  const q = db.raw;
  q.exec("DELETE FROM member_directory; DELETE FROM volunteers;");
  const teams = ['แผนกต้อนรับ', 'แผนกจัดดอกไม้', 'แผนกประทีป', 'แผนกจราจร'];
  const names = ['ใบบุญ', 'พี่ฟ้าใส', 'ลุงสมหวัง', 'น้องพิณ', 'ป้าดวงแก้ว', 'พี่ต้นข้าว', 'น้องแพรวา', 'พี่ภูผา', 'น้าบัวขาว', 'น้องธันวา'];
  const av = ['lotus', 'marigold', 'compass', 'lantern', 'star', 'lotus', 'marigold', 'compass', 'lantern', 'star'];
  const days = [11, 11, 11, 10, 10, 9, 9, 8, 7, 6];
  const stops = q.prepare('SELECT * FROM route_stops ORDER BY day_number').all();
  const mis = q.prepare('SELECT * FROM daily_missions ORDER BY stop_id, sort_order').all();
  names.forEach((n, i) => {
    q.prepare(`INSERT INTO volunteers (id, display_name, first_name, nickname, pin_code, team_name, avatar_emoji, avatar_url, registration_source, created_at)
      VALUES (?,?,?,?,?,?,?,?,'self_registered',?)`).run(`demo-${i}`, n, n, n, `${1000 + i}`, i < 4 ? teams[i % 2] : teams[i % 4], '🌼', `/avatars/${av[i]}.jpg`, `2027-01-01 01:0${i}:00`);
    for (const s of stops) {
      const d = s.day_number;
      const isToday = d === 12 && i > 0;
      if (d > days[i] && !isToday) continue;
      const at = `2027-01-${String(d).padStart(2, '0')} 0${1 + (i % 5)}:20:00`;
      q.prepare("INSERT INTO daily_checkins (volunteer_id, stop_id, note, method, checked_in_at) VALUES (?,?,'','qr',?)").run(`demo-${i}`, s.id, at);
      mis.filter((m) => m.stop_id === s.id).forEach((m, k) => {
        if ((d * 3 + i * 5 + k) % 7 < (i === 0 ? 0 : 2)) return;
        if (isToday && k > i % 3) return;
        q.prepare("INSERT INTO daily_mission_completions (volunteer_id, daily_mission_id, completed_at) VALUES (?,?,?)").run(`demo-${i}`, m.id, at);
      });
    }
  });
  q.exec('DELETE FROM joy_posts;');
  const posts = [
    [2, 'จุดประทีปวัดสองพี่น้อง', 'วันนี้จัดโคมประทีปกับทีมครบทุกแถว ตอนไฟติดพร้อมกัน ปลื้มจนยิ้มไม่หุบเลยครับ', '/landmarks/day-lantern-songpinong.webp', '2027-01-12 11:40:00'],
    [4, 'ต้อนรับพระธรรมยาตรา', 'ได้โปรยกลีบดาวเรืองต้อนรับคณะพระครั้งแรก ใจฟูมาก อนุโมทนากับทุกคนนะคะ', '/landmarks/day-welcome-songpinong.webp', '2027-01-12 10:05:00'],
    [6, 'ภารกิจประจำวัน', 'นั่งสมาธิก่อนเริ่มงานห้านาที ใจนิ่งขึ้นเยอะเลย ขอบคุณพี่ๆ ทุกคนครับ', '', '2027-01-12 08:30:00'],
  ];
  posts.forEach((p, k) => {
    const r = q.prepare('INSERT INTO joy_posts (volunteer_id, activity_title, content, image_url, created_at) VALUES (?,?,?,?,?)').run(`demo-${p[0]}`, p[1], p[2], p[3], p[4]);
    for (let j = 1; j < 9 - k * 2; j++) for (const key of ['sadhu', 'joy', 'heart']) if ((j + key.length) % 3 !== k) q.prepare('INSERT OR IGNORE INTO joy_reactions (post_id, volunteer_id, reaction_key) VALUES (?,?,?)').run(Number(r.lastInsertRowid), `demo-${j}`, key);
  });
  const app = createApp(() => db, { getTodayDate: () => TODAY });
  process.chdir(root);
  app.use('/*', serveStatic({ root: './dist' }));
  app.get('*', (c) => c.html(fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8')));
  const server = serve({ fetch: app.fetch, port });
  return { db: q, url: `http://127.0.0.1:${port}`, stop: () => { server.close(); server.closeAllConnections?.(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
