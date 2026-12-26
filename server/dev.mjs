import { spawn } from 'node:child_process';

const api = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit' });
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
