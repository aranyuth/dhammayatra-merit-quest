// ภาพนิ่งตรวจงาน: node stills.mjs ชื่อแผ่น วินาที,วินาที,...
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
import { bundle } from '@remotion/bundler'; import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import { exe } from './capture/look.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)); const [name, list, cols = '3'] = process.argv.slice(2); const ts = list.split(',').map(Number);
const dir = path.join(here, 'out', 'stills'); fs.mkdirSync(dir, { recursive: true });
const serveUrl = await bundle({ entryPoint: path.join(here, 'src/index.ts'), publicDir: path.join(here, 'public') });
const browser = await openBrowser('chrome', { browserExecutable: exe }); const composition = await selectComposition({ serveUrl, id: process.env.COMP ?? 'Trailer', browserExecutable: exe, puppeteerInstance: browser });
const files = ts.map((_, i) => path.join(dir, `${name}_${String(i).padStart(2, '0')}.jpg`)); let i = 0;
await Promise.all([0, 1, 2, 3].map(async () => { while (i < ts.length) { const k = i++; await renderStill({ serveUrl, composition, frame: Math.min(1799, Math.round(ts[k] * 30)), output: files[k], imageFormat: 'jpeg', jpegQuality: 85, scale: 0.5, puppeteerInstance: browser, onBrowserLog: (l) => l.type === 'error' && console.log(l.text.slice(0, 200)) }); } }));
await browser.close({ silent: true }); fs.rmSync(serveUrl, { recursive: true, force: true });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(dir, `${name}_%02d.jpg`), '-frames:v', '1', '-vf', `scale=${process.env.TILE ?? 640}:-1,tile=${cols}x${Math.ceil(ts.length / cols)}:padding=4`, path.join(dir, `${name}.jpg`)]); console.log('ok', name); process.exit(0);
