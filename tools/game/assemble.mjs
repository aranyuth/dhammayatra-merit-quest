/**
 * รวมลานจากโฟลเดอร์ JSON เป็น src/game/content/levels.ts (31 วัน ลานลับ ลานแรก) และ levels.walk.ts (ลานเดินเล่น แบบย่อ)
 * ใช้: node tools/game/assemble.mjs <โฟลเดอร์ JSON>
 * ลานที่มีอยู่แล้วแต่ไม่มีไฟล์ JSON ใหม่จะคงของเดิมไว้ จึงสร้างใหม่ทีละลานได้
 */
import fs from 'node:fs';
import path from 'node:path';
import { judge } from '../../src/game/engine/rules.ts';
import { RECIPES } from './recipes.mjs';

const content = path.resolve(import.meta.dirname, '../../src/game/content');
const OUT = path.join(content, 'levels.ts');
const OUT_WALK = path.join(content, 'levels.walk.ts');
const dir = process.argv[2];
const old = Object.fromEntries((await import(`file://${OUT.replace(/\\/g, '/')}`)).LEVELS.map((l) => [l.id, l]));

/** ลานแรกเขียนมือ: ทุกทางไปซุ้มต้องผ่านแถวโคม ครั้งแรกจึงสำเร็จเสมอ */
const HAND = {
  t1: {
    id: 't1', day: 0, slot: 0, kind: 'lamps', petals: 10,
    rows: ['....G', '.LLL.', '.....', 'S....'],
    solution: { path: [15, 10, 11, 12, 13, 14, 9, 4], stills: [], spares: [] },
  },
};

/** ลานเดินเล่นที่ติดป้าย "ชวนคิด" (LevelDef.think): เดินตรงไปซุ้มหรือเดินแบบไม่วางแผนแล้วต้องไม่ผ่าน (check.mjs ตรวจ) เปิดแล้วอย่างน้อย 4 ลานภายในวันที่ 12 */
const THINK = ['w003', 'w004', 'w019', 'w039', 'w055', 'w101', 'w106', 'w119', 'w124', 'w128', 'w142', 'w159'];

const levels = RECIPES.map((recipe) => {
  const file = path.join(dir ?? '', `${recipe.id}.json`);
  const level = HAND[recipe.id] ?? (dir && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : old[recipe.id]);
  if (!level) throw new Error(`missing level ${recipe.id}`);
  const out = judge(level, level.solution);
  if (!out.ok || out.result.light !== 3) throw new Error(`${recipe.id}: solution does not score 3`);
  return recipe.from ? { ...level, from: recipe.from } : level;
});

const line = (l) => {
  const parts = [`id: '${l.id}'`, `day: ${l.day}`, `slot: ${l.slot}`, `kind: '${l.kind}'`, `petals: ${l.petals}`];
  if (l.from) parts.push(`from: ${l.from}`);
  if (l.spares) parts.push(`spares: ${l.spares}`);
  if (l.secret !== undefined) parts.push(`secret: ${l.secret}`);
  const s = l.solution;
  return [
    `  {`,
    `    ${parts.join(', ')},`,
    `    rows: [`,
    ...l.rows.map((r) => `      '${r}',`),
    `    ],`,
    ...(l.mist ? [`    mist: [${l.mist.join(', ')}],`] : []),
    `    solution: { path: [${s.path.join(', ')}], stills: [${s.stills.join(', ')}], spares: [${s.spares.join(', ')}] },`,
    `  },`,
  ].join('\n');
};

/** ลานเดินเล่นหนึ่งบรรทัด: from ชนิด กลีบ ผัง ทิศที่เดิน หยุดนิ่ง [sจำนวนโคม:ที่ตั้ง] [mช่องแรก+จำนวนช่องหมอก] [t ชวนคิด] */
const shortLine = (l) => {
  const w = l.rows[0].length;
  const cells = l.rows.join('');
  const p = l.solution.path;
  let dirs = '';
  for (let i = 1; i < p.length; i += 1) {
    dirs += { [-w]: 'U', 1: 'R', [w]: 'D', [-1]: 'L' }[p[i] - p[i - 1]];
    if ('PQ'.includes(cells[p[i]])) i += 1; // เรือพาไปท่าคู่เอง
  }
  const parts = [l.from, l.kind, l.petals, l.rows.join('/'), dirs, l.solution.stills.join(',') || '-'];
  if (l.spares) parts.push(`s${l.spares}:${l.solution.spares.join(',')}`);
  if (l.mist) {
    if (l.mist.some((c, i) => c !== l.mist[0] + i)) throw new Error(`${l.id}: mist must be whole rows`);
    parts.push(`m${l.mist[0]}+${l.mist.length}`);
  }
  if (THINK.includes(l.id)) parts.push('t');
  return `  '${parts.join(' ')}',`;
};

const main = levels.filter((l) => !l.id.startsWith('w'));
const walk = levels.filter((l) => l.id.startsWith('w'));
walk.forEach((l, i) => {
  if (l.id !== `w${String(i + 1).padStart(3, '0')}`) throw new Error(`${l.id} out of order`);
});

fs.writeFileSync(
  OUT,
  `/**\n * ข้อมูลลานทั้งหมด สร้างด้วย tools/game/generate.mjs แล้วคัดด้วยตัวแก้และด้วยตา แก้ด้วยมือได้\n * แก้แล้วต้องรัน: node tools/game/check.mjs และ npm test\n * ลานเดินเล่น (w) อยู่ใน levels.walk.ts\n */\nimport type { LevelDef } from '../types.ts';\nimport { WALK_LEVELS } from './levels.walk.ts';\nimport { SIDES } from './sides.ts';\n\nconst COURTS: readonly LevelDef[] = [\n${main.map(line).join('\n')}\n  ...WALK_LEVELS,\n];\n\nexport const LEVELS: readonly LevelDef[] = COURTS.map((l) => (SIDES[l.id] ? { ...l, side: SIDES[l.id] } : l));\n`,
);
fs.writeFileSync(
  OUT_WALK,
  `/**
 * ลานเดินเล่น w001-w${walk.length}: เก็บแบบย่อบรรทัดละลานเพื่อให้แอปเบา สร้างด้วย tools/game/assemble.mjs
 * from ชนิด กลีบ ผัง(คั่นแถวด้วย /) ทิศที่เดินของคำตอบ ลำดับที่หยุดนิ่ง [sจำนวนโคมในมือ:ช่องที่ตั้ง] [mช่องแรก+จำนวนช่องหมอก] [t ชวนคิด]
 * ห้ามสลับลำดับ เพราะรหัสลานมาจากลำดับบรรทัด และความคืบหน้าของผู้เล่นอ้างรหัสนี้
 */
import type { LevelDef, LevelKind } from '../types.ts';

const nums = (text: string): number[] => (text && text !== '-' ? text.split(',').map(Number) : []);

function unpack(line: string, i: number): LevelDef {
  const [from, kind, petals, plan, dirs, stills, ...more] = line.split(' ');
  const rows = plan.split('/');
  const w = rows[0].length;
  const cells = rows.join('');
  const path = [cells.indexOf('S')];
  for (const d of dirs) {
    const cell = path[path.length - 1] + { U: -w, R: 1, D: w, L: -1 }[d as 'U' | 'R' | 'D' | 'L'];
    path.push(cell);
    // ขึ้นเรือแล้วไปโผล่ที่ท่าคู่
    if ('PQ'.includes(cells[cell])) path.push(cells.indexOf(cells[cell]) === cell ? cells.lastIndexOf(cells[cell]) : cells.indexOf(cells[cell]));
  }
  const level: LevelDef = {
    id: \`w\${String(i + 1).padStart(3, '0')}\`, day: 0, slot: 0, kind: kind as LevelKind, rows, petals: Number(petals), from: Number(from),
    solution: { path, stills: nums(stills), spares: [] },
  };
  for (const part of more) {
    if (part[0] === 's') {
      const [count, at] = part.slice(1).split(':');
      level.spares = Number(count);
      level.solution.spares = nums(at);
    } else if (part === 't') {
      level.think = true;
    } else {
      const [first, size] = part.slice(1).split('+').map(Number);
      level.mist = Array.from({ length: size }, (_, k) => first + k);
    }
  }
  return level;
}

const LINES: readonly string[] = [
${walk.map(shortLine).join('\n')}
];

export const WALK_LEVELS: readonly LevelDef[] = LINES.map(unpack);
`,
);
console.log(`${main.length} + ${walk.length} levels -> ${content}`);
