// อัดหน้าจอจากเกมจริงทีละเฟรม (30 fps) ด้วยนาฬิกาจำลอง: node capture/record.mjs [ชื่อคลิป ...]
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exe } from './look.mjs'; import { startDemo } from './demo-server.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)); const pub = path.join(here, '..', 'public', 'clips'); fs.mkdirSync(pub, { recursive: true });
const ease = (x) => (x = Math.min(1, Math.max(0, x)), x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const ramp = (f, a, b, from, to) => from + (to - from) * ease((f - a) / (b - a));
const scrollTo = (p, y) => p.evaluate((v) => window.scrollTo(0, v), y);
const topOf = (p, src, off = 200) => p.evaluate(([s, o]) => { const r = new RegExp(s); const e = [...document.querySelectorAll('button,h2,h3,article,section')].find((x) => r.test(x.getAttribute('aria-label') || '') || (x.tagName !== 'SECTION' && r.test(x.innerText))); return e ? e.getBoundingClientRect().top + scrollY - o : 0; }, [src, off]);
const hit = (p, src) => p.evaluate((s) => { const r = new RegExp(s); const e = [...document.querySelectorAll('button')].reverse().find((x) => !x.disabled && (r.test(x.getAttribute('aria-label') || '') || r.test(x.innerText))); if (!e) return false; const b = e.getBoundingClientRect(); window.__tap?.(b.left + b.width / 2, b.top + b.height / 2); e.click(); return true; }, src);
const code12 = (d) => d.db.prepare('SELECT daily_code c FROM route_stops WHERE day_number = 12').get().c;
const open12 = async (p) => { await hit(p, '^วันที่ 12'); await p.waitForTimeout(500); };
const CLIPS = {
  map: { tab: 'map', n: 170, async pre(p, c) { c.y0 = await topOf(p, '^วันที่ 9', 330); c.y1 = await topOf(p, '^วันที่ 12', 330); await scrollTo(p, 0); },
    async at(f, p, c) { if (f < 40) await scrollTo(p, ramp(f, 6, 40, 0, c.y0)); else await scrollTo(p, ramp(f, 40, 125, c.y0, c.y1)); if (f === 150) await hit(p, '^วันที่ 12'); } },
  checkin: { tab: 'map', n: 210, async pre(p, c, d) { c.code = code12(d); await open12(p); await hit(p, 'ถัดไป: เช็กอิน'); },
    async at(f, p, c) { const i = (f - 12) / 5; if (Number.isInteger(i) && i >= 1 && i <= c.code.length) await p.getByLabel('โค้ดประจำวันจากป้ายหน้างาน').fill(c.code.slice(0, i)); if (f === 56) await hit(p, '^ยืนยัน$'); } },
  missions: { tab: 'map', n: 230, prep(d) { const at = '2027-01-12 02:00:00'; const s = d.db.prepare('SELECT id FROM route_stops WHERE day_number=12').get().id; d.db.prepare("INSERT INTO daily_checkins (volunteer_id, stop_id, note, method, checked_in_at) VALUES ('demo-0',?,'','qr',?)").run(s, at); for (const m of d.db.prepare('SELECT id FROM daily_missions WHERE stop_id=? AND is_boss=0').all(s)) d.db.prepare("INSERT INTO daily_mission_completions (volunteer_id, daily_mission_id, completed_at) VALUES ('demo-0',?,?)").run(m.id, at); },
    async pre(p) { await open12(p); for (let i = 0; i < 3 && !(await p.getByText('ภารกิจประจำวันที่ 12').count()); i++) { await hit(p, 'ถัดไป: เช็กอิน|ไปทำภารกิจ'); await p.waitForTimeout(400); } },
    async at(f, p) { if (f === 14) await hit(p, 'ด่านบอสวันที่ 12'); if (f === 24) await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /ยืนยันพิชิต/.test(x.innerText)); b?.scrollIntoView({ block: 'center' }); }); if (f === 46) await hit(p, 'ยืนยันพิชิตภารกิจ'); if (f === 120) await hit(p, 'อนุโมทนาต่อ'); if (f === 135) await hit(p, 'ดูการ์ดสรุป'); } },
  lamps: { tab: 'map', n: 260, async pre(p, c, d) { await hit(p, 'เล่นมินิเกม'); await p.waitForTimeout(900); await hit(p, '^เริ่มเล่น'); await p.clock.runFor(2050); },
    async at(f, p) { if (f > 14 && f % 9 === 0) await p.evaluate(() => { const e = [...document.querySelectorAll('.lamp-court button')].find((x) => x.getAttribute('aria-disabled') === 'false'); if (!e) return; const b = e.getBoundingClientRect(); window.__tap(b.left + b.width / 2, b.top + b.height * .35); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }); } },
  card: { tab: 'card', n: 120, async pre() {}, async at(f, p) { if (f > 45) await scrollTo(p, ramp(f, 45, 100, 0, 560)); } },
  leaderboard: { tab: 'leaderboard', n: 120, async pre() {}, async at(f, p) { await scrollTo(p, ramp(f, 14, 100, 60, 760)); } },
  joy: { tab: 'joy', n: 130, async pre(p, c) { c.y = await topOf(p, '^สาธุ', 560); await scrollTo(p, c.y - 260); }, async at(f, p, c) { await scrollTo(p, ramp(f, 4, 40, c.y - 260, c.y)); const k = { 52: '^สาธุ', 74: '^ปลื้ม', 96: '^กำลังใจ' }[f]; if (k) await p.evaluate((s) => { const e = [...document.querySelectorAll('button')].find((x) => new RegExp(s).test(x.innerText.trim()) && /\d/.test(x.innerText)); if (!e) return; const b = e.getBoundingClientRect(); window.__tap(b.left + b.width / 2, b.top + b.height / 2); e.click(); }, k); } },
};
async function rec(name, port) {
  const c = CLIPS[name], t0 = Date.now(), dir = path.join(here, 'tmp', name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const demo = await startDemo(port); c.prep?.(demo);
  const b = await chromium.launch({ executablePath: exe });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => console.log(name, 'pageerror', e.message.slice(0, 120)));
    const T = Date.parse('2027-01-12T18:30:00+07:00'); await p.clock.install({ time: T });
    await p.addInitScript(() => { localStorage.setItem('dhammayatra_volunteer_id', 'demo-0'); let s = 11; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      window.__tap = (x, y) => { const e = document.createElement('div'); e.style.cssText = `position:fixed;left:${x - 34}px;top:${y - 34}px;width:68px;height:68px;border-radius:50%;background:rgba(255,255,255,.55);border:4px solid #FCBD1E;z-index:99999;pointer-events:none`; document.body.append(e); e.animate([{ transform: 'scale(.35)', opacity: 1 }, { transform: 'scale(1.15)', opacity: 0 }], { duration: 420, fill: 'forwards' }); };
      window.__adv = (ms) => { for (const a of document.getAnimations()) { if (a.__t === undefined) { a.pause(); a.__t = Number(a.currentTime) || 0; } a.__t += ms; const end = a.effect.getComputedTiming().endTime; if (a.__t >= end) { try { a.finish(); } catch {} } else a.currentTime = a.__t; } }; });
    await p.goto(`${demo.url}/?tab=${c.tab}`); await p.waitForTimeout(1500); await p.evaluate(() => document.fonts.ready); await p.clock.pauseAt(T + 20000);
    const ctx = {}; await c.pre(p, ctx, demo);
    for (let i = 0; i < 12; i++) { await p.clock.runFor(33); await p.evaluate(() => window.__adv(33)); }
    for (let f = 0; f < c.n; f++) { await c.at(f, p, ctx); await p.clock.runFor(f % 3 === 2 ? 34 : 33); await p.evaluate(() => window.__adv(33.34)); await p.screenshot({ path: path.join(dir, String(f).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 93 }); }
  } finally { await b.close(); demo.stop(); }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', path.join(dir, '%04d.jpg'), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-g', '6', '-pix_fmt', 'yuv420p', path.join(pub, `${name}.mp4`)]);
  console.log(name, 'ok', ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
const [name] = process.argv.slice(2); await rec(name, 3990 + Object.keys(CLIPS).indexOf(name)); process.exit(0);
