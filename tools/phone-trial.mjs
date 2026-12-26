// ลองเกมบนมือถือจริงผ่าน Wi-Fi เดียวกัน: npm run phone
// ใช้ฐานข้อมูลแยกและรายชื่อสมมติ (ไม่มีรายชื่อสมาชิกจริงออกไปในวง Wi-Fi) เปิดดูได้ครบ 31 วัน
// --keep เก็บข้อมูลที่เล่นไว้จากรอบก่อน · --no-build ใช้หน้าเว็บที่ build ไว้แล้ว · PORT เปลี่ยนพอร์ต
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const args = new Set(process.argv.slice(2));
const port = Number(process.env.PORT || 4300);
const dbPath = path.join(root, 'data', 'phone-trial.sqlite');

if (!args.has('--no-build') || !fs.existsSync('dist/index.html')) {
  console.log('กำลังเตรียมหน้าเว็บ...');
  const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--logLevel', 'error'], { stdio: 'inherit' });
  if (built.status !== 0) process.exit(built.status ?? 1);
}

if (!args.has('--keep')) for (const end of ['', '-wal', '-shm']) fs.rmSync(dbPath + end, { force: true });
const { createLocalSqliteAdapter, initializeDatabase } = await import('../server/db.mjs');
const db = createLocalSqliteAdapter(dbPath);
initializeDatabase(db, root);
if (!args.has('--keep') || !db.raw.prepare("SELECT 1 FROM member_directory WHERE member_code = '990000001'").get()) {
  const names = ['ทดลอง หนึ่ง', 'ทดลอง สอง', 'ทดลอง สาม', 'ทดลอง สี่', 'ทดลอง ห้า', 'ทดลอง หก', 'ทดลอง เจ็ด', 'ทดลอง แปด', 'ทดลอง เก้า', 'ทดลอง สิบ'];
  db.exec('DELETE FROM member_directory');
  const add = db.raw.prepare('INSERT INTO member_directory (member_code, full_name) VALUES (?, ?)');
  names.forEach((name, i) => add.run(String(990000001 + i), name));
  // ชื่อที่ลบไปต้องไม่เหลืออยู่ในไฟล์
  db.exec('VACUUM');
}
db.close();

const skip = /vEthernet|WSL|Docker|VMware|VirtualBox|Tailscale|^wt\d|Loopback/i;
const links = Object.entries(os.networkInterfaces())
  .filter(([name]) => !skip.test(name))
  .flatMap(([, list]) => list ?? [])
  .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
  .map((a) => `http://${a.address}:${port}`);

process.env.DB_PATH = dbPath;
process.env.PORT = String(port);
process.env.GAME_LAB = 'on';
process.env.ADMIN_OPEN = 'off';
process.env.ADMIN_TOKEN = randomBytes(12).toString('hex');
await import('../server/index.mjs');

const link = links[0];
if (!link) {
  console.log('ไม่พบ Wi-Fi ของเครื่องนี้ ต่อ Wi-Fi ก่อนแล้วเปิดใหม่');
} else {
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  const n = qr.getModuleCount();
  const dark = (r, c) => r >= 0 && c >= 0 && r < n && c < n && qr.isDark(r, c);
  let art = '';
  for (let r = -2; r < n + 2; r += 2) {
    for (let c = -2; c < n + 2; c += 1) art += dark(r, c) ? (dark(r + 1, c) ? ' ' : '▄') : dark(r + 1, c) ? '▀' : '█';
    art += '\n';
  }
  console.log(`\n${art}\nมือถือต้องต่อ Wi-Fi วงเดียวกับเครื่องนี้ แล้วสแกน หรือพิมพ์  ${link}`);
  if (links.length > 1) console.log(`ถ้าเปิดไม่ได้ ลอง  ${links.slice(1).join('  ')}`);
  console.log(`ชื่อสำหรับเข้าเล่น: พิมพ์ "ทดลอง" แล้วเลือกชื่อ\nหน้าผู้ดูแล: ${link}/?admin=1  รหัสของรอบนี้  ${process.env.ADMIN_TOKEN}`);
  console.log('สแกน QR ด้วยกล้องในเกมและเล่นตอนไม่มีเน็ตใช้ไม่ได้ผ่านลิงก์นี้ (ต้องเป็นเว็บ https)\nกด Ctrl+C เพื่อปิด');
}
