/** พิมพ์ตาราง 31 วันเป็น Markdown จากข้อมูลจริง (ใช้อัปเดต GDD หัวข้อ 6): node tools/game/table.mjs */
import { DAYS } from '../../src/game/content/days.ts';
import { LEVELS } from '../../src/game/content/levels.ts';
import { judge } from '../../src/game/engine/rules.ts';
import { biggestChain, naive } from './generate.mjs';

const MOOD = { dawn: 'รุ่งเช้า', day: 'กลางวัน', dusk: 'เย็น', night: 'กลางคืน' };
const KIND = { lamps: 'จุดโคม', place: 'ตั้งโคม', cover: 'ปูกลีบ', tables: 'โต๊ะบุญ', still: 'นิ่ง' };
const PART = [['O', 'บัว'], ['U', 'บัวตูม'], ['F', 'เพื่อน'], ['B', 'พาน'], ['D', 'โคมใหญ่'], ['1', 'โต๊ะ'], ['P', 'เรือ'], ['T', 'บัดดี้']];

console.log('| วัน | ลาน (ชนิด · บรรยากาศ) | วันนี้เล่นต่างอย่างไร | สิ่งที่อยู่ในลาน | กลีบ 1/2/3 | ทอดยาวสุด | เดินไม่คิดได้ครบ | แสงจิ๋ว | บทที่ | คำชวน |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
for (const d of DAYS) {
  const levels = LEVELS.filter((l) => l.day === d.day);
  const all = levels.flatMap((l) => l.rows).join('');
  const parts = PART.filter(([ch]) => all.includes(ch)).map(([, name]) => name);
  if (levels.some((l) => l.spares)) parts.push('โคมในมือ');
  if (levels.some((l) => l.mist)) parts.push('หมอก');
  const naives = levels.map((l) => `${Math.round(naive(l, 60, 11).all * 100)}%`);
  const chains = levels.map((l) => biggestChain(l));
  const spark = levels.find((l) => l.secret !== undefined);
  if (levels.some((l) => judge(l, l.solution).result.light !== 3)) throw new Error(`day ${d.day}`);
  console.log(
    `| ${d.day} | ${d.introduces ? '**ใหม่** ' : ''}${d.name} (${KIND[d.kind]} · ${MOOD[d.mood]}) | ${d.twist} | ${parts.join(' ') || 'กลีบ'} | ${levels.map((l) => l.petals).join('/')} | ${Math.max(...chains)} | ${naives.join('/')} | ลาน ${spark.slot} | ${d.teachingId} | ภารกิจ ${d.deedMission} |`,
  );
}
