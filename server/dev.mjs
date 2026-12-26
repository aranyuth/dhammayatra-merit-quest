import { spawn } from 'node:child_process';

// --lab (npm run dev:lab): เปิดโหมดทดลองของลานแสง เลือกดูล่วงหน้าได้ทั้ง 31 วัน
// ADMIN_OPEN: เครื่องนักพัฒนาเข้าหน้าผู้ดูแลได้โดยไม่ต้องตั้งรหัส (ตั้ง ADMIN_OPEN=off ก่อนรันเพื่อลองแบบปิด)
const env = { ADMIN_OPEN: 'on', ...process.env, ...(process.argv.includes('--lab') ? { GAME_LAB: 'on' } : {}) };

const api = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit', env });
const web = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'dev:web'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

function shutdown() {
  api.kill();
  web.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
