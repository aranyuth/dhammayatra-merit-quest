import { chromium } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDemo } from './demo-server.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const base = path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium_headless_shell-1255');
const find = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { const r = find(p); if (r) return r; } else if (/headless.shell\.exe$/i.test(f.name)) return p; } };
export const exe = find(base);
if (process.argv[1].endsWith('look.mjs')) {
  const demo = await startDemo(3978);
  const out = path.join(here, 'tmp'); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ executablePath: exe });
  await Promise.all(['map', 'card', 'leaderboard', 'joy', 'missions'].map(async (t) => {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await p.clock.setFixedTime(new Date('2027-01-12T18:30:00+07:00'));
    await p.addInitScript(() => localStorage.setItem('dhammayatra_volunteer_id', 'demo-0'));
    p.on('pageerror', (e) => console.log(t, 'ERR', e.message));
    await p.goto(`${demo.url}/?tab=${t}`); await p.waitForTimeout(2500);
    await p.screenshot({ path: `${out}/${t}.png` });
    console.log(t, await p.evaluate(() => [document.documentElement.scrollHeight, [...document.querySelectorAll('button')].map((x) => (x.getAttribute('aria-label') || x.innerText).slice(0, 40).replace(/\n/g, ' ')).slice(0, 26).join(' | ')]));
  }));
  await b.close(); demo.stop(); process.exit(0);
}
