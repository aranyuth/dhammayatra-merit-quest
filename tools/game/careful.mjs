/** คนรอบคอบชนะรอบแรกบ่อยแค่ไหน ทีละลาน: node tools/game/careful.mjs [d14-3,d2 ...] (ไม่ใส่ = ลานที่ 3 ทุกวัน) */
import { LEVELS } from '../../src/game/content/levels.ts';
import { lightFootTarget } from '../../src/game/progress.ts';
import { careful } from './players.mjs';

const only = process.argv[2]?.split(',');
const pct = (v) => `${Math.round(v * 100)}%`.padStart(4);
const sum = { win: 0, leaf: 0, n: 0 };
for (const level of LEVELS) {
  if (only ? !only.some((p) => level.id.startsWith(p)) : level.slot !== 3) continue;
  const c = careful(level, lightFootTarget(level));
  console.log(`${level.id}  3 lights ${pct(c.win)}  fewest petals ${pct(c.leaf)}  arch ${pct(c.gate)}  lights ${c.lights.toFixed(1)}`);
  sum.win += c.win;
  sum.leaf += c.leaf;
  sum.n += 1;
}
console.log(`mean of ${sum.n}: 3 lights ${pct(sum.win / sum.n)}  fewest petals ${pct(sum.leaf / sum.n)}`);
