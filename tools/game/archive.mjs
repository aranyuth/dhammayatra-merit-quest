/**
 * เก็บผังที่กำลังจะถูกแทนไว้ใน src/game/content/levels.old.ts เพื่อให้ผลที่เล่นบนผังเก่า (เช่นค้างส่งตอนไม่มีเน็ต) ยังนับได้
 * ใช้หลังเปลี่ยนลาน: node tools/game/archive.mjs <commit ก่อนเปลี่ยน>   เทียบทุกลานกับตอนนั้น แล้วต่อท้ายเฉพาะที่ผังหรือโจทย์แถมต่างไป
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LEVELS } from '../../src/game/content/levels.ts';

const root = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(root, 'src/game/content/levels.old.ts');
const commit = process.argv[2];
if (!commit) throw new Error('usage: node tools/game/archive.mjs <commit>');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'court-old-'));
for (const f of ['levels.ts', 'levels.walk.ts', 'sides.ts']) {
  fs.writeFileSync(path.join(tmp, f), execFileSync('git', ['show', `${commit}:src/game/content/${f}`], { cwd: root, maxBuffer: 1e8 }));
}
const before = (await import(`file://${path.join(tmp, 'levels.ts').replace(/\\/g, '/')}`)).LEVELS;
fs.rmSync(tmp, { recursive: true });
const kept = fs.existsSync(OUT) ? [...(await import(`file://${OUT.replace(/\\/g, '/')}`)).OLD_LEVELS] : [];
const now = new Map(LEVELS.map((l) => [l.id, l]));
const face = (l) => JSON.stringify([l.kind, l.rows, l.petals, l.spares ?? 0, l.mist ?? [], l.secret ?? -1]);
/** โจทย์แถมที่ตัดออกหรือเปลี่ยนก็ต้องเก็บ เพราะคนอาจทำไว้แล้วแต่ยังไม่ได้ส่ง */
const goal = (l) => (l.side ? `${l.side.kind}${l.side.cell ?? ''}` : '');
const same = (a, l) => face(a) === face(l) && (!l.side || goal(a) === goal(l));
for (const l of before) {
  const cur = now.get(l.id);
  if (same(cur, l) || kept.some((k) => k.id === l.id && same(k, l))) continue;
  kept.push(l);
}
kept.sort((a, b) => (a.id < b.id ? -1 : 1));
fs.writeFileSync(
  OUT,
  `/** ผังรุ่นก่อนของลานที่เปลี่ยนไป สร้างด้วย tools/game/archive.mjs ห้ามลบ: ผลที่ค้างส่งจากรุ่นก่อนตรวจกับผังนี้ (เซิร์ฟเวอร์เท่านั้น) */\nimport type { LevelDef } from '../types.ts';\n\nexport const OLD_LEVELS: readonly LevelDef[] = [\n${kept.map((l) => `  ${JSON.stringify(l)},`).join('\n')}\n];\n`,
);
console.log(`${kept.length} old courts kept`);
