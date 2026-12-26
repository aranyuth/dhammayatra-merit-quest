// คัดลอกภาพของเกมที่คลิปใช้ มาไว้ใน promo/public/game (ไม่ commit ซ้ำ)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)); const src = path.join(here, '..', 'public'); const out = path.join(here, 'public', 'game');
const tiers = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'conqueror'];
const days = ['newyear', 'welcome-lotus', 'lantern-lotus', 'welcome-songpinong', 'lantern-songpinong', 'sanghadana', 'welcome-bangpla', 'chitangme-yai', 'alms-bangpla', 'welcome-dhammakaya', 'alms-whiteroad', 'finale'];
const files = ['assets/merit-passport-map.jpg', 'assets/guide-bear-cheer.webp', 'assets/guide-bear-wai.webp', 'assets/guide-bear-cheer-conqueror.webp', 'assets/dhammayatra-monk-walk-sheet.png', 'assets/rbk-emblem.jpg',
  ...['lamp-stand-lit.png', 'lamp-stand-unlit.png', 'champion-ribbon.png', 'merit-star.webp', 'petal-marigold-1.webp', 'petal-marigold-3.webp', 'react-heart.webp', 'react-joy.webp', 'react-sadhu.webp', 'route-stone-marigold-done.webp', 'collect-burst-big.webp'].map((f) => 'assets/game/' + f),
  ...tiers.flatMap((t) => [`ranks/bear-${t}.webp`, `ranks/${t}.webp`]), ...days.map((d) => `landmarks/day-${d}.webp`)];
fs.mkdirSync(out, { recursive: true });
for (const f of files) fs.copyFileSync(path.join(src, f), path.join(out, path.basename(f)));
console.log(files.length, 'files');
