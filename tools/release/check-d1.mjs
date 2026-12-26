/**
 * ซ้อมอัปเดตฐานข้อมูลจริงบนสำเนาในหน่วยความจำ ก่อนแตะของจริง (ไม่ต่ออินเทอร์เน็ต ไม่แก้ไฟล์ใด และไม่พิมพ์ชื่อใคร)
 *   node --no-warnings tools/release/check-d1.mjs backups/<ไฟล์ที่ได้จาก wrangler d1 export>.sql
 * ไฟล์จากก่อนอัปเดต: รัน migration ทั้งเจ็ดบนสำเนาแล้วเทียบกับโครงสร้างรุ่นใหม่ · ไฟล์จากหลังอัปเดต: เทียบอย่างเดียว
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createLocalSqliteAdapter, initializeDatabase } from '../../server/db.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const MIGRATIONS = ['court', 'court-share', 'court-extra', 'feedback', 'admin2', 'admin3', 'admin4'];
/** จำนวนแถวต้องเท่าเดิมทุกตาราง และผลรวมนี้ต้องไม่ขยับ */
const SUMS = {
  'แต้มโบนัสเช็กอิน': 'SELECT COALESCE(SUM(bonus_points), 0) AS n FROM daily_checkins',
  'แต้มพิเศษ': 'SELECT COALESCE(SUM(points), 0) AS n FROM joy_reward_events',
};

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.log('บอกไฟล์สำรองด้วย เช่น node --no-warnings tools/release/check-d1.mjs backups/before.sql');
  process.exit(2);
}
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = OFF;');
db.exec(fs.readFileSync(file, 'utf8'));

const names = (d, type) => d.prepare("SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' ORDER BY name").all(type).map((r) => r.name);
const counts = () => Object.fromEntries(names(db, 'table').map((t) => [t, db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n]));
const sums = () => Object.fromEntries(Object.entries(SUMS).map(([k, q]) => [k, db.prepare(q).get().n]));
const problems = [];

const before = counts();
const sumBefore = sums();
const done = new Set(names(db, 'table'));
if (done.has('court_progress') !== done.has('account_merges')) problems.push('ไฟล์นี้มาจากฐานข้อมูลที่อัปเดตไปแล้วบางส่วน ดูหัวข้อ "ค้างกลางทาง" ใน docs/v3/RELEASE.md');
else if (!done.has('court_progress')) {
  for (const name of MIGRATIONS) {
    const t = performance.now();
    try {
      db.exec(fs.readFileSync(path.join(root, 'db', `migration-${name}.sql`), 'utf8'));
      console.log(`ผ่าน  migration-${name} (${Math.round(performance.now() - t)} ms)`);
    } catch (e) {
      problems.push(`migration-${name}: ${e.message}`);
      break;
    }
  }
  const after = counts();
  for (const [t, n] of Object.entries(before)) if (after[t] !== n) problems.push(`จำนวนแถวของ ${t} เปลี่ยนจาก ${n} เป็น ${after[t]}`);
  const sumAfter = sums();
  for (const [k, n] of Object.entries(sumBefore)) if (sumAfter[k] !== n) problems.push(`${k} เปลี่ยนจาก ${n} เป็น ${sumAfter[k]}`);
} else console.log('ฐานข้อมูลนี้อัปเดตแล้ว เทียบโครงสร้างอย่างเดียว');

const fresh = createLocalSqliteAdapter(':memory:');
initializeDatabase(fresh, root);
for (const type of ['table', 'index']) {
  const have = new Set(names(db, type));
  for (const n of names(fresh.raw, type)) if (!have.has(n)) problems.push(`ขาด ${type} ${n}`);
}
const columns = (d, t) => d.prepare(`PRAGMA table_info("${t}")`).all().map((c) => `${c.name} ${c.type}`);
for (const t of names(fresh.raw, 'table')) {
  const have = new Set(columns(db, t));
  if (have.size) for (const c of columns(fresh.raw, t)) if (!have.has(c)) problems.push(`ตาราง ${t} ขาดคอลัมน์ ${c}`);
}
const n = (q) => db.prepare(q).get().n;
if (n('SELECT COUNT(*) AS n FROM route_stops') !== 31) problems.push('จำนวนวันไม่ใช่ 31');
if (n('SELECT COUNT(*) AS n FROM daily_missions') !== 124) problems.push('จำนวนภารกิจรายวันไม่ใช่ 124');

console.log(`คน ${before.volunteers} · เช็กอิน ${before.daily_checkins} · ภารกิจที่ทำ ${before.daily_mission_completions} · โพสต์ ${before.joy_posts}`);
if (problems.length) {
  console.log(`\nหยุดก่อน พบ ${problems.length} เรื่อง:`);
  for (const p of problems) console.log(`- ${p}`);
  process.exit(1);
}
console.log('\nพร้อม: โครงสร้างครบ ข้อมูลเดิมอยู่ครบทุกแถว');
