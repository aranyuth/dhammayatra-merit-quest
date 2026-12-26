/**
 * โจทย์แถม: เป้าหมายที่สองบนลานเดิม สำหรับคนที่ได้ 3 แสงแล้ว
 * node tools/game/sides.mjs [รหัส,...]          ดูตัวเลือกของแต่ละลานพร้อมตัวเลข
 * node tools/game/sides.mjs --write             เขียน src/game/content/sides.ts ใหม่จากตาราง PICKS
 * check.mjs ใช้ sideProblems() ตรวจทุกข้อที่อยู่ในเกม
 */
import fs from 'node:fs';
import path from 'node:path';
import { LEVELS } from '../../src/game/content/levels.ts';
import { holdStill, judge, newPlay, stateOf, step } from '../../src/game/engine/rules.ts';
import { carefulPlay, sideRates } from './players.mjs';
import { rng, solve } from './solver.mjs';

/** โจทย์แถมต้องไม่ใช่ของที่ได้มาเอง: คนไม่วางแผนได้ไม่เกินเท่านี้ต่อรอบ คนทั่วไปที่ได้ 3 แสงได้ไม่เกินเท่านี้ */
export const SIDE_GREEDY_MAX = 0.1;
export const SIDE_ORDINARY_MAX = 0.25;
/** ทางที่ได้ 3 แสงทั้งหมดต้องตรงโจทย์เป็นส่วนน้อย และทางแรกที่คนรอบคอบคิดออกต้องไม่ตรง */
export const SIDE_SHARE_MAX = 0.25;
/** ลานเล็กที่ไม่มีโจทย์อื่นให้เลือก ทางที่คนรอบคอบเดินตรงโจทย์อยู่แล้ว (ทำก่อนเห็นโจทย์ไม่นับ เห็นแล้วเดินซ้ำก็ได้) */
const SIDE_KNOWN = { 'd07-3': true };
const BUTTERFLY = ['rest', 'greet', 'wait', 'early', 'last'];

/** ลาน -> ชนิดและช่อง คัดด้วยมือจากตัวเลือกที่ผ่านเกณฑ์ */
export const PICKS = {
  'd01-2': ['wait', 18],
  'd02-3': ['rest', 10],
  'd03-2': ['wait', 18],
  'd04-2': ['rest', 18],
  'd04-3': ['greet', 22],
  'd05-3': ['wait', 23],
  'd06-2': ['greet', 22],
  'd07-3': ['rest', 18],
  'd08-3': ['greet', 11],
  'd09-3': ['greet', 6],
  'd10-1': ['last', 1],
  'd11-3': ['greet', 24],
  'd12-3': ['wait', 16],
  'd13-1': ['rest', 17],
  'd14-3': ['greet', 21],
  'd15-3': ['wait', 1],
  'd16-3': ['rest', 14],
  'd17-3': ['last', 6],
  'd18-2': ['greet', 29],
  'd19-2': ['wait', 17],
  'd19-3': ['greet', 30],
  'd20-1': ['greet', 10],
  'd21-3': ['rest', 8],
  'd22-3': ['wait', 6],
  'd23-2': ['greet', 10],
  'd23-3': ['rest', 8],
  'd24-3': ['early', 26],
  'd25-2': ['greet', 35],
  'd26-1': ['rest', 19],
  'd27-3': ['wait', 11],
  'd28-2': ['rest', 20],
  'd28-3': ['wait', 3],
  'd29-2': ['rest', 17],
  'd29-3': ['wait', 23],
  'd30-3': ['greet', 31],
  'd31-2': ['wait', 0],
  'd31-3': ['greet', 42],
};

const meets = (level, play) => judge(level, play).result?.side === true;

/** ทางที่ได้ 3 แสง (ไม่เกิน cap) พร้อมกลีบที่เหลือ */
export function winsOf(level, cap = 3000) {
  const wins = [];
  solve(level, {
    mode: 'count', cap, maxNodes: 300000,
    onFound: (play) => wins.push({ play, left: judge(level, play).result.petalsLeft, laid: stateOf(level, play).laid }),
  });
  return wins;
}

/** ตัดการหยุดนิ่งที่ไม่จำเป็นออก โดยยังได้ทั้ง 3 แสงและโจทย์แถม */
function trim(level, play) {
  let cur = play;
  for (const i of play.stills) {
    const next = { ...cur, stills: cur.stills.filter((s) => s !== i) };
    if (meets(level, next)) cur = next;
  }
  return cur;
}

/** ลำดับเหตุการณ์จริงของรอบ: โคมไหนติดเมื่อไรและติดจากอะไร รับใคร แวะอะไร ตั้งโคมตรงไหน (ทางเดินต่างกันแต่ลำดับเดิม = ความคิดเดิม) */
function ideaOf(level, play) {
  let cur = { ...newPlay(level), spares: play.spares };
  const lit = new Set(stateOf(level, cur).lit);
  const out = [`s${[...play.spares].sort((x, y) => x - y)}`];
  const note = (by, move) => {
    cur = move.play;
    for (const e of move.events) if (['friend', 'basket', 'table', 'boat'].includes(e.type)) out.push(e.type + (e.cell ?? e.from));
    const fresh = [...move.state.lit].filter((c) => !lit.has(c)).sort((x, y) => x - y);
    fresh.forEach((c) => lit.add(c));
    if (fresh.length) out.push(by + fresh);
  };
  for (;;) {
    const i = cur.path.length;
    if (play.stills.includes(i - 1)) note('still', holdStill(level, cur));
    if (i >= play.path.length) return out.join(' ');
    note('step', step(level, cur, play.path[i]).move);
  }
}

/** ทางใหม่ต้องต่างจากคำตอบที่สั้นที่สุดทุกทางอย่างน้อยเท่านี้ ถ้าลำดับเหตุการณ์ยังเหมือนเดิม */
const NEW_CELLS = 4;

/**
 * สัดส่วนทางชนะที่ตรงโจทย์ และรอบตัวอย่างที่สั้นที่สุด
 * null = ไม่มีทาง, คำตอบตัวอย่างหรือคำตอบที่สั้นที่สุดตรงโจทย์อยู่แล้ว, หรือแค่เลี่ยงออกข้างทางนิดเดียวก็ได้
 */
export function weigh(level, goal, wins) {
  const l = { ...level, side: goal };
  if (meets(l, level.solution)) return null;
  const ok = wins.filter((w) => meets(l, w.play));
  if (!ok.length) return null;
  const best = ok.reduce((a, w) => (w.left > a.left ? w : a));
  let fresh = true;
  let cells = null;
  if (level.kind !== 'cover') {
    const top = Math.max(...wins.map((w) => w.left));
    if (best.left >= top) return null;
    const shortest = wins.filter((w) => w.left === top);
    const ideas = new Set(shortest.map((w) => (w.idea ??= ideaOf(level, w.play))));
    fresh = ok.every((w) => !ideas.has((w.idea ??= ideaOf(level, w.play))));
    cells = Math.min(...ok.map((w) => Math.min(...shortest.map((s) => [...w.laid].filter((c) => !s.laid.has(c)).length))));
    if (!fresh && cells < NEW_CELLS) return null;
  }
  return { ways: ok.length, share: ok.length / wins.length, left: best.left, fresh, cells, play: trim(l, best.play) };
}

export function optionsOf(level) {
  const wins = winsOf(level);
  const cells = level.rows.join('');
  const goals = ['still-first', 'still-last'].map((kind) => ({ kind }));
  [...cells].forEach((ch, cell) => {
    if (ch !== '.' || cell === level.secret) return;
    for (const kind of level.kind !== 'cover' ? BUTTERFLY : level.rows.join('').includes('L') ? ['wait', 'early', 'last'] : ['last']) goals.push({ kind, cell });
  });
  return goals
    .flatMap((goal) => {
      const w = weigh(level, goal, wins);
      return w ? [{ ...goal, ...w, total: wins.length }] : [];
    })
    .sort((a, b) => b.fresh - a.fresh || b.cells - a.cells || a.share - b.share);
}

/** ทางที่ได้ 3 แสงซึ่งคนรอบคอบคิดออกก่อน ตรงโจทย์อยู่แล้วกี่ส่วน (ยิ่งดูหลายทางพร้อมกันยิ่งใกล้คนเก่ง) */
export function ownWay(level) {
  const plays = level.kind === 'cover' ? [1, 2, 3, 4, 5, 6].map((s) => carefulPlay(level, rng(s))) : [2, 4, 8, 16, 32].flatMap((w) => [1, 2].map((s) => carefulPlay(level, rng(s), w)));
  const won = plays.map((p) => judge(level, p).result).filter((x) => x.light === 3);
  return won.length ? won.filter((x) => x.side).length / won.length : 0;
}

/** ข้อบกพร่องของโจทย์แถมที่อยู่ในเกม ([] = ผ่าน) */
export function sideProblems(level) {
  const { side } = level;
  if (!side) return [];
  const out = [];
  const butterfly = BUTTERFLY.includes(side.kind);
  if (butterfly !== (side.cell !== undefined)) out.push('side goal cell');
  if (butterfly && level.rows.join('')[side.cell] !== '.') out.push('butterfly is not on plain ground');
  if (!meets(level, side.play)) out.push('side goal answer does not work');
  const w = weigh(level, side, winsOf(level));
  const cover = level.kind === 'cover'; // ลานปูกลีบมีคำตอบไม่กี่ทาง สัดส่วนจึงหยาบ
  if (w && w.share > (cover ? 0.4 : SIDE_SHARE_MAX)) out.push(`too many winning ways meet the side goal ${w.share.toFixed(2)}`);
  if (!SIDE_KNOWN[level.id] && ownWay(level) > (cover ? 0.5 : 0)) out.push(`a careful player meets the side goal unasked ${ownWay(level).toFixed(2)}`);
  if (!w) out.push('side goal comes with a shortest answer or is only a small detour');
  const { greedy, ordinary } = sideRates(level);
  if (greedy > SIDE_GREEDY_MAX) out.push(`greedy player meets the side goal ${greedy.toFixed(2)}`);
  if (!SIDE_KNOWN[level.id] && ordinary > SIDE_ORDINARY_MAX) out.push(`side goal comes by itself ${ordinary.toFixed(2)}`);
  return out;
}

const list = (a) => `[${a.join(', ')}]`;

function write() {
  const lines = Object.entries(PICKS).map(([id, [kind, cell]]) => {
    const level = LEVELS.find((l) => l.id === id);
    const w = weigh(level, { kind, cell }, winsOf(level));
    if (!w) throw new Error(`${id}: ${kind} ${cell ?? ''} does not work`);
    const at = cell === undefined ? '' : `cell: ${cell}, `;
    return `  '${id}': { kind: '${kind}', ${at}play: { path: ${list(w.play.path)}, stills: ${list(w.play.stills)}, spares: ${list(w.play.spares)} } },`;
  });
  fs.writeFileSync(
    path.resolve(import.meta.dirname, '../../src/game/content/sides.ts'),
    `/** โจทย์แถมของแต่ละลาน สร้างด้วย node tools/game/sides.mjs --write จากตาราง PICKS ในไฟล์นั้น */\nimport type { SideGoal } from '../types.ts';\n\nexport const SIDES: Readonly<Record<string, SideGoal>> = {\n${lines.join('\n')}\n};\n`,
  );
  console.log(`wrote ${lines.length} side goals`);
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  const arg = process.argv[2];
  if (arg === '--write') write();
  else
    for (const level of LEVELS.filter((l) => l.day && (!arg || arg.split(',').some((p) => l.id.startsWith(p))))) {
      const options = optionsOf(level)
        .slice(0, 60)
        .map((o) => ({ ...o, ...sideRates({ ...level, side: o }, 120) }))
        .filter((o) => o.greedy <= SIDE_GREEDY_MAX && o.ordinary <= SIDE_ORDINARY_MAX);
      console.log(`${level.id} ${level.kind} ${options[0]?.total ?? 0} wins`);
      for (const o of options) {
        console.log(`   ${o.kind} ${o.cell ?? ''}  ways ${o.ways} (${o.share.toFixed(2)})  left ${o.left}  ${o.fresh ? 'new idea' : ''} new cells ${o.cells}  greedy ${o.greedy.toFixed(2)}  ordinary ${o.ordinary.toFixed(2)}`);
      }
    }
}
