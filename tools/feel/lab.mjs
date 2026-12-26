/**
 * หน้าทดลองสำหรับวัดความรู้สึกของกระดาน: ลานเดียวเต็มจอ ไม่มีบัญชี ไม่ต่อเซิร์ฟเวอร์
 *   node tools/feel/lab.mjs build <โฟลเดอร์โปรเจกต์> <โฟลเดอร์ปลายทาง>   สร้างหน้า (เทียบสองรุ่นได้ด้วยการ build คนละโฟลเดอร์)
 *   node tools/feel/lab.mjs serve <โฟลเดอร์แม่ของปลายทาง> [port]        เปิดที่ http://127.0.0.1:<port>/<ชื่อปลายทาง>/?level=d31-3
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PAGE = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import '/src/index.css';
import { CourtScreen } from '/src/game/screen/CourtScreen.tsx';
import { createCourtSound } from '/src/game/audio.ts';
import { LEVELS } from '/src/game/content/levels.ts';
const q = new URLSearchParams(location.search);
const sound = createCourtSound();
const muted = !q.get('loud');
sound.setMuted(muted);
window.__sound = sound; window.__create = createCourtSound; window.__levels = LEVELS;
if (q.get('large')) document.documentElement.classList.add('large-text-mode');
const level = LEVELS.find((l) => l.id === q.get('level'));
const none = () => {};
if (level) createRoot(document.getElementById('root')).render(React.createElement(CourtScreen, { level, volunteerId: q.get('guest') ? null : 1, state: null, tier: 'bronze', sound, muted, onToggleMute: none, largeText: !!q.get('large'), onClose: none, onCleared: none, next: null, onDeed: null }));
window.__ready = true;
`;

const [mode, a, b] = process.argv.slice(2);
if (mode === 'build') {
  const root = path.resolve(a);
  const out = path.resolve(b);
  const { build } = await import('vite');
  const react = (await import('@vitejs/plugin-react')).default;
  const tailwind = (await import('@tailwindcss/vite')).default;
  const lab = { name: 'lab', resolveId: (i) => (i.endsWith('virtual-lab') ? '\0virtual-lab' : null), load: (i) => (i === '\0virtual-lab' ? PAGE : null) };
  await build({
    root, configFile: false, logLevel: 'warn', base: './', plugins: [react(), tailwind(), lab],
    build: { outDir: out, emptyOutDir: true, copyPublicDir: false, cssCodeSplit: false, rollupOptions: { input: 'virtual-lab', output: { entryFileNames: 'lab.js', assetFileNames: 'files/[name][extname]', inlineDynamicImports: true } } },
  });
  const name = path.basename(out);
  const css = fs.existsSync(`${out}/files`) ? fs.readdirSync(`${out}/files`).filter((f) => f.endsWith('.css')) : [];
  fs.writeFileSync(`${out}/index.html`, `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${css.map((f) => `<link rel="stylesheet" href="/${name}/files/${f}">`).join('')}</head><body><div id="root"></div><script type="module" src="/${name}/lab.js"></script></body></html>`);
  console.log('built', out);
} else if (mode === 'serve') {
  const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  const dirs = [path.resolve(a), path.resolve(import.meta.dirname, '../../public')];
  http
    .createServer((req, res) => {
      const url = decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html');
      for (const dir of dirs) {
        const file = path.join(dir, url);
        if (!file.startsWith(dir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
        res.setHeader('content-type', type[path.extname(file)] ?? 'application/octet-stream');
        return fs.createReadStream(file).pipe(res);
      }
      res.statusCode = 404;
      return res.end();
    })
    .listen(Number(b ?? 4271), '127.0.0.1', () => console.log('serving, pid', process.pid));
} else console.log('build <root> <out> | serve <dir> [port]');
