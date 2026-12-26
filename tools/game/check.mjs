/**
 * ตรวจลานทุกลานด้วยตัวแก้: ใช้ก่อน commit ทุกครั้งที่แตะกติกาหรือข้อมูลลาน
 * node tools/game/check.mjs [รหัส,...]     ออกด้วยรหัส 1 ถ้ามีลานไหนไม่ผ่าน
 * ผ่าน = คำตอบตัวอย่างได้ 3 แสง, ไม่มีทางได้ครบด้วยการเดินตรงไปซุ้ม, เล่นไม่วางแผนได้ครบไม่บ่อยเกินเกณฑ์,
 *        สิ่งพิเศษของลานจำเป็นจริง, แสงจิ๋วไปถึงได้, ไม่ใช่ทางเดินราง (forced), ไม่ใช้สิ่งที่ยังไม่เปิดตัว
 * บัวตูม: เปลี่ยนเป็นพื้นแล้วต้องไม่ครบ และเปลี่ยนเป็นลานบัวแล้วทางชนะต้องมากขึ้นชัดเจน (ลำดับมีความหมาย) เว้นลานแนะนำลานแรก
 * ลานเดินเล่น: ได้ครบโดยไม่คิด 2-25%, forced ไม่เกิน 50%, ครึ่งหนึ่งขึ้นไปมีลานบัว, ไม่มีผังซ้ำแม้กลับซ้ายขวา
 * คนไม่วางแผน (ไปหาของที่ใกล้ที่สุดเสมอ หยุดนิ่งบนบัวทุกดอก): ลานที่ 3 ตั้งแต่วันที่ 8 ได้ 3 แสงไม่เกิน 20%
 * ก้าวเบา: เป็นทางที่สั้นที่สุดจริง และคนทั่วไปที่ได้ 3 แสงส่วนใหญ่ต้องไม่ได้มาเอง (วัดรวมต่อลำดับลาน)
 * คนรอบคอบ (วางแผนทีละไม่กี่ทาง): ถึงซุ้มเสมอในลานที่ 3 และลานที่ตั้งใจให้มีทางล่อ ทางแรกที่นึกออกยังไม่ครบ 3 แสง
 * โจทย์แถม: ทำได้จริง คำตอบที่สั้นที่สุดไม่ได้มาด้วย ต้องเปลี่ยนลำดับหรือทาง และคนไม่วางแผนแทบไม่ได้ (sides.mjs)
 * ลานประจำวัน: โครงโคมกับสวนต้องไม่ซ้ำกัน (เว้นวันลายเดียวสามลาน) ไม่มีของที่เดินไม่ถึง และวันที่มีรูปทรงพิเศษต้องเป็นอย่างที่บอก
 */
import { CHAPTERS, DAYS } from '../../src/game/content/days.ts';
import { LEVELS } from '../../src/game/content/levels.ts';
import { lightFootTarget } from '../../src/game/progress.ts';
import { boardOf, judge } from '../../src/game/engine/rules.ts';
import { ARCH_WAIT_DAY, archWaits, budGain, forcedShare, naive, sameBones, secretReachable, straightWins, uselessCells } from './generate.mjs';
import { bestWin, careful, greedyRate, leafRate } from './players.mjs';
import { DECOYS } from './recipes.mjs';
import { sideProblems } from './sides.mjs';
import { solve } from './solver.mjs';

const only = process.argv[2]?.split(',');
const limit = { 0: 0.4, 1: 0.8, 2: 0.4, 3: 0.12 };
const forcedLimit = { 0: 0.65, 1: 0.75, 2: 0.65, 3: 0.65 };
/** วันที่แต่ละสิ่งเปิดตัว อ่านจาก days.ts */
const since = Object.fromEntries(DAYS.filter((d) => d.introduces).map((d) => [d.introduces, d.day]));
const ELEMENT = { O: 'lotus', U: 'bud', F: 'friend', B: 'basket', D: 'big-lamp', T: 'buddy', P: 'boat', Q: 'boat', '~': 'boat', 1: 'tables' };
const elementsOf = (level) => {
  const out = new Set([...level.rows.join('')].map((c) => ELEMENT[c]).filter(Boolean));
  if (level.spares) out.add('spare');
  if (level.mist) out.add('mist');
  if (level.kind === 'cover') out.add('cover');
  return out;
};
/** ลานแนะนำบัวตูม: โคมธรรมดาข้างบัว ก้าวขึ้นไปก็บาน */
const FIRST_BUD = 'd18-1';
const BUD_GAIN = 1.5;
/** คนไม่วางแผนได้ 3 แสงในลานที่ 3 ได้ไม่เกินเท่านี้ ตั้งแต่วันที่ GREEDY_DAY */
const GREEDY_DAY = 8;
const GREEDY_MAX = 0.2;
/** ก้าวเบา: เกณฑ์ต่อลาน และค่าเฉลี่ยต่อลำดับลาน */
const LEAF_MAX = 0.75;
const LEAF_AVERAGE = 0.5;
/** ลานที่ผู้ตรวจชมเรื่องกับดักลำดับ เก็บผังไว้ทั้งที่ทางแรกมักสั้นที่สุด */
const KEPT = new Set(['d12-2', 'd31-2']);
const SAME_BONES = 0.6;
const shapeOf = Object.fromEntries(DAYS.map((d) => [d.day, d.shape]));
const SHAPE = {
  open: (l) => l.rows.join('').length >= 36 && lightFootTarget(l) >= 8,
  tiny: (l) => l.rows.join('').length <= 30,
  veil: (l) => l.mist?.length >= l.rows.join('').length - 3,
  motif: () => true,
};
/** สิ่งของช่วงนั้น: ที่เปิดตัวในช่วงเดียวกัน ส่วนช่วงที่ไม่มีของใหม่นับทุกอย่างตั้งแต่ช่วงที่ 2 */
const currentAt = (day) => {
  const chapter = CHAPTERS.find((c) => day >= c.from && day <= c.to);
  const fresh = DAYS.filter((d) => d.introduces && d.day >= chapter.from && d.day <= day).map((d) => d.introduces);
  return new Set(chapter.chapter > 3 ? DAYS.filter((d) => d.introduces && d.day >= 8).map((d) => d.introduces) : fresh);
};
const lotusDays = new Set();
const leaves = { 1: [], 2: [], 3: [], w: [] };
const wins = { 1: [], 2: [], 3: [], w: [] };
const greedy = { 1: [], 2: [], 3: [] };
const boards = new Map();
let bad = 0;
const rates = { 1: [], 2: [], 3: [] };

for (const level of LEVELS) {
  if (only && !only.some((p) => level.id.startsWith(p))) continue;
  const problems = [];
  const b = boardOf(level);
  const width = level.rows[0].length;
  if (level.rows.some((r) => r.length !== width) || width > 6 || level.rows.length > 8) problems.push('size');
  if (b.start < 0 || b.gate < 0) problems.push('no start or gate');
  const sol = judge(level, level.solution);
  if (!sol.ok || sol.result.light !== 3) problems.push(`solution ${sol.ok ? sol.result.light : sol.reason}`);
  if (level.solution.stills.includes(level.solution.path.length - 1)) problems.push('answer stands still after the gate');
  if (level.id !== 't1') {
    const walk = level.id.startsWith('w');
    const rate = naive(level, walk ? 200 : 60, 11);
    const forced = forcedShare(level);
    if (forced > (walk ? 0.5 : forcedLimit[level.slot])) problems.push(`corridor: ${Math.round(forced * 100)}% forced steps`);
    const day = level.day || level.from;
    if (day) for (const e of elementsOf(level)) if (since[e] > day) problems.push(`${e} before day ${since[e]}`);
    if (day && day < ARCH_WAIT_DAY && b.buddyStart >= 0 && archWaits(level) > 0) problems.push('answer needs the arch to stop the buddy');
    if (walk) {
      if (rate.all < 0.02 || rate.all > 0.25) problems.push(`careless win ${rate.all.toFixed(3)}`);
      const key = [level.rows.join('/'), level.rows.map((r) => [...r].reverse().join('')).join('/')].sort()[0];
      if (boards.has(key)) problems.push(`same board as ${boards.get(key)}`);
      boards.set(key, level.id);
    }
    if (uselessCells(level).length) problems.push(`nobody can use cell ${uselessCells(level)}`);
    if (level.slot) rates[level.slot].push(rate.all);
    if (level.slot) {
      const g = greedyRate(level);
      greedy[level.slot].push(g);
      if (level.slot === 3 && day >= GREEDY_DAY && g > GREEDY_MAX) problems.push(`greedy player wins ${g.toFixed(2)}`);
      const shape = shapeOf[day];
      if (shape && !SHAPE[shape](level)) problems.push(`not a ${shape} court`);
    }
    let ease = 0;
    if (level.kind !== 'cover' && (level.slot || walk)) {
      const target = lightFootTarget(level);
      const top = bestWin(level);
      if (top.left > target) problems.push(`light step target ${target} but ${top.left} can be left`);
      const people = leafRate(level, target);
      ease = people.win;
      leaves[level.slot || 'w'].push(people.leaf);
      wins[level.slot || 'w'].push(people.win);
      if (level.slot && people.leaf > LEAF_MAX && !KEPT.has(level.id)) problems.push(`light step comes by itself ${people.leaf.toFixed(2)}`);
    }
    // ลานอุ่นเครื่อง: คนเดินไม่คิดยังได้บ้าง หรือคนทั่วไปได้ตั้งแต่รอบแรกเกินครึ่ง
    if (level.slot === 1 && ease < 0.5 && Math.max(rate.all, level.kind === 'cover' ? rate.main : 0) < 0.08) problems.push(`warm-up too hard ${rate.all.toFixed(2)}`);
    if (rate.all > limit[level.slot]) problems.push(`too easy ${rate.all.toFixed(2)}`);
    if (level.spares) {
      const res = solve({ ...level, spares: level.spares - 1 }, { mode: 'count', cap: 1, maxNodes: 200000 });
      if (res.count > 0) problems.push('spare lamp not needed');
    }
    for (const [ch, name] of [['O', 'stillness'], ['U', 'bud']]) {
      if (!b.cells.includes(ch) || level.kind === 'cover') continue;
      const res = solve({ ...level, rows: level.rows.map((r) => r.replaceAll(ch, '.')) }, { mode: 'count', cap: 1, maxNodes: 200000 });
      if (res.count > 0) problems.push(`${name} not needed`);
      else if (level.day) lotusDays.add(level.day);
    }
    if (b.buds.length && level.id !== FIRST_BUD) {
      const gain = budGain(level);
      if (gain < BUD_GAIN) problems.push(`bud could be a plain lotus (x${gain.toFixed(1)} wins)`);
    }
    if (b.buds.some((c) => b.cells[c + b.w] === 'D')) problems.push('big lamp hides the bud above it');
  }
  if (level.slot === 3 && level.kind !== 'cover') {
    // คนรอบคอบถึงซุ้มเสมอ และลานที่ตั้งใจให้มีทางล่อ (ROUND4) ทางแรกที่นึกออกต้องยังไม่ครบ
    const c = careful(level, 0);
    if (c.gate < 0.95) problems.push(`careful player misses the arch ${c.gate.toFixed(2)}`);
    if (DECOYS.includes(level.id) && c.win > 0.15) problems.push(`the first idea wins ${c.win.toFixed(2)}`);
  }
  problems.push(...sideProblems(level));
  if (level.secret !== undefined) {
    if (!secretReachable(level, level.secret)) problems.push('secret unreachable');
  }
  if (problems.length) {
    bad += 1;
    console.log(`${level.id}: ${problems.join(', ')}`);
  }
}

/** คำในประโยคประจำวัน (twist) ต้องมีจริงในทุกลานของวันนั้น เพราะขึ้นหัวทุกลาน ยกเว้นขึ้นต้นว่า "บางลาน" มีลานเดียวก็พอ */
const TWIST = [
  [/บัดดี้/, (c) => c.includes('T')],
  [/โคมใหญ่/, (c) => c.includes('D')],
  [/ตั้งโคม|โคมให้ตั้ง|โคมในมือ/, (c, l) => l.spares > 0],
  [/ตูม|ปลุก/, (c) => c.includes('U')],
  [/บัว|นิ่ง/, (c) => /[OU]/.test(c)],
  [/(?<!สะ)พาน/, (c) => c.includes('B')],
  [/โต๊ะ/, (c) => c.includes('1')],
  [/เรือ/, (c) => c.includes('P')],
  [/น้ำ/, (c) => c.includes('~')],
  [/หมอก/, (c, l) => Boolean(l.mist)],
  [/เพื่อน/, (c) => /[FT]/.test(c)],
  [/โคม/, (c, l) => /[LD]/.test(c) || l.spares > 0],
  [/ปู/, (c, l) => l.kind === 'cover'],
];
for (const d of DAYS) {
  const courts = LEVELS.filter((l) => l.day === d.day);
  for (const [word, has] of TWIST) {
    if (!word.test(d.twist)) continue;
    const without = courts.filter((l) => !has(l.rows.join(''), l));
    if (without.length > (d.twist.startsWith('บางลาน') ? courts.length - 1 : 0)) {
      bad += 1;
      console.log(`day ${d.day}: the daily line says ${word.source}, not on ${without.map((l) => l.id).join(', ')}`);
    }
  }
}

/** ลาน "ชวนคิด": เดินตรงหรือเดินไม่วางแผนต้องไม่ผ่าน และวันที่ 12 มีให้เลือกแล้วอย่างน้อย 4 ลาน */
const think = LEVELS.filter((l) => l.think);
for (const level of think) {
  const [free, near] = [naive(level, 200, 5).all, greedyRate(level)];
  if (straightWins(level) || free > 0.1 || near > 0.1) {
    bad += 1;
    console.log(`${level.id}: tagged to think about, yet an unplanned walk wins (free ${free.toFixed(2)}, greedy ${near.toFixed(2)})`);
  }
}
if (think.filter((l) => l.from <= 12).length < 4) {
  bad += 1;
  console.log('fewer than 4 courts to think about by day 12');
}

const avg = (l) => (l.length ? (l.reduce((a, v) => a + v, 0) / l.length).toFixed(2) : '-');
console.log(`careless-player full marks: slot1 ${avg(rates[1])}  slot2 ${avg(rates[2])}  slot3 ${avg(rates[3])}`);
for (const slot of [1, 2, 3, 'w']) {
  console.log(`${slot === 'w' ? 'strolls' : `slot ${slot} `}: ordinary player gets three lights in one go ${avg(wins[slot])}, and then the light step too ${avg(leaves[slot])}${slot === 'w' ? '' : `; greedy player ${avg(greedy[slot])}`}`);
  if (!only && slot !== 'w' && Number(avg(leaves[slot])) > LEAF_AVERAGE) {
    bad += 1;
    console.log(`slot ${slot}: the light step comes by itself too often`);
  }
}
if (!only) {
  const daily = LEVELS.filter((l) => l.day);
  daily.forEach((a, i) => {
    for (const b of daily.slice(i + 1)) {
      const same = a.day === b.day && shapeOf[a.day] === 'motif' ? 0 : sameBones(a.rows, b.rows);
      if (same >= SAME_BONES) {
        bad += 1;
        console.log(`${a.id} and ${b.id} share a layout (${Math.round(same * 100)}%)`);
      }
    }
  });
  const none = DAYS.filter((d) => !lotusDays.has(d.day)).map((d) => d.day);
  console.log(`stillness required on ${lotusDays.size} of ${DAYS.length} days (none on ${none.join(', ') || '-'})`);
  const walks = LEVELS.filter((l) => l.id.startsWith('w'));
  console.log(`strolls open per day: ${DAYS.map((d) => walks.filter((l) => l.from <= d.day).length).join(' ')}`);
  for (const d of DAYS.slice(1)) {
    const fresh = walks.filter((l) => l.from === d.day);
    const now = currentAt(d.day);
    const share = fresh.filter((l) => [...elementsOf(l)].some((e) => now.has(e))).length;
    const plain = fresh.filter((l) => [...elementsOf(l)].every((e) => e === 'lotus')).length;
    if (share * 2 < fresh.length || (d.day >= 8 && plain > 0)) {
      bad += 1;
      console.log(`day ${d.day}: only ${share} of ${fresh.length} new strolls use this week's elements, ${plain} are lotus only`);
    }
  }
  const still = walks.filter((l) => l.rows.join('').match(/[OU]/)).length;
  console.log(`strolls: ${walks.length}, with a lotus ${still}`);
  if (walks.length < 160 || still * 2 < walks.length || walks.filter((l) => l.from === 1).length < 12) {
    bad += 1;
    console.log('stroll set is too small or has too few lotus courts');
  }
}
console.log(bad ? `${bad} level(s) need work` : 'all levels pass');
process.exitCode = bad ? 1 : 0;
