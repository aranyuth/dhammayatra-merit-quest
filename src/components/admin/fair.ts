/** กติกาของการขอบคุณและการเรียงแผนก: ไม่ตัดคนที่เท่ากันออก และแผนกเล็กมีโอกาสเท่าแผนกใหญ่ */
import type { Dashboard } from '../../lib/admin';
import { inHundred, longDate, num, percent } from './words.ts';

export type Dept = Dashboard['departments'][number];
/** แผนกที่สมาชิกน้อยกว่านี้ คนเดียวก็เปลี่ยนสัดส่วนไปมาก */
export const SMALL_TEAM = 20;
export const shortName = (name: string): string => name.replace(/^แผนก/, '');

/** ต้น ๆ ของรายการประมาณ n รายการ ถ้าที่ท้ายเท่ากันให้อยู่ด้วยกันทั้งหมด หรือไม่อยู่ทั้งหมดเมื่อมากเกินไป */
export function leaders<T>(rows: readonly T[], key: (row: T) => number, n = 3, most = 5): T[] {
  const sorted = rows.filter((r) => key(r) > 0).sort((a, b) => key(b) - key(a));
  if (sorted.length <= n) return sorted;
  const edge = key(sorted[n - 1]);
  const together = sorted.filter((r) => key(r) >= edge);
  return together.length <= most ? together : sorted.filter((r) => key(r) > edge);
}
export const byPeople = (rows: readonly Dept[]): Dept[] => leaders(rows, (d) => d.checkedIn);
/** เทียบด้วยตัวเลขที่แสดง เห็นเท่ากันก็คือเท่ากัน ช่วงเช้าที่ยังมาไม่ถึง 5% ยังไม่พูดถึงสัดส่วน */
const shown = (d: Dept) => inHundred(d.members > 0 ? d.checkedIn / d.members : 0);
export const byShare = (rows: readonly Dept[]): Dept[] =>
  leaders(rows.filter((d) => d.members >= SMALL_TEAM && d.share >= 0.05), shown);

export type Order = 'people' | 'share';
const byName = (a: Dept, b: Dept) => a.name.localeCompare(b.name, 'th');
export function orderDepts(rows: readonly Dept[], order: Order): Dept[] {
  const small = (d: Dept) => Number(d.members < SMALL_TEAM);
  return [...rows].sort((a, b) =>
    order === 'people'
      ? b.checkedIn - a.checkedIn || b.members - a.members || byName(a, b)
      : small(a) - small(b) || shown(b) - shown(a) || byName(a, b));
}

type Came = NonNullable<Dashboard['summary']>['departments'][number];
/** แผนกของทั้งงาน ใช้กติกาเดียวกับรายวัน: คน = มาอย่างน้อยหนึ่งวัน */
export const cameAsDepts = (rows: readonly Came[]): Dept[] =>
  rows.map((d) => ({ name: d.name, members: d.members, checkedIn: d.came, share: d.share, merit: 0, byDay: [], yesterday: null, usual: null, pattern: null, low: false, missing: false }));

/** ขอบคุณหลังจบงาน: ทุกคนที่มา ไม่เลือกชื่อ */
export function eventThankText(s: NonNullable<Dashboard['summary']>): string {
  const teams = cameAsDepts(s.departments);
  const line = (label: string, rows: Dept[], value: (t: Dept) => string) =>
    rows.length ? [`${label}: ${rows.map((t) => `${shortName(t.name)} ${value(t)}`).join(', ')}`] : [];
  return [
    `ขอบคุณอาสาสมัครธรรมยาตราทุกท่าน ตลอด ${s.days} วันของงาน`,
    `มาร่วมงาน ${num(s.people)} คน เช็กอินรวม ${num(s.checkins)} ครั้ง ทำภารกิจรวม ${num(s.missions)} ข้อ`,
    ...line('แผนกที่มากันหลายคน', byPeople(teams), (t) => `${num(t.checkedIn)} คน`),
    ...line('แผนกที่มาเป็นสัดส่วนมาก', byShare(teams), (t) => `${percent(t.share)} ของแผนก`),
    'ขออนุโมทนาบุญกับทุกท่าน',
  ].join('\n');
}

/** ข้อความขอบคุณสำหรับวางใน LINE: มีชื่อก็ต่อเมื่อใส่ได้ครบทุกคน */
export function thankText(d: Dashboard, until: string): string {
  const { missions, complete, people } = d.thanks;
  const line = (label: string, rows: Dept[], value: (t: Dept) => string) =>
    rows.length ? [`${label}: ${rows.map((t) => `${shortName(t.name)} ${value(t)}`).join(', ')}`] : [];
  return [
    `ขอบคุณอาสาสมัครวันที่ ${d.day} ${longDate(d.stop.unlockDate || d.date)}`,
    `มาเช็กอิน ${num(d.figures.checkedIn)} คน${until && ` (นับถึง ${until} น.)`}`,
    ...(missions > 0 && complete > 0 ? [`ทำภารกิจครบทุกข้อ ${num(complete)} คน`] : []),
    ...(people.length === complete ? people.map((p) => `• ${p.displayName}${p.team ? ` (${p.team})` : ''}`) : []),
    ...line('แผนกที่มากันหลายคน', byPeople(d.departments), (t) => `${num(t.checkedIn)} คน`),
    ...line('แผนกที่มาเป็นสัดส่วนมาก', byShare(d.departments), (t) => `${percent(t.share)} ของแผนก`),
    'ขออนุโมทนาบุญกับทุกท่าน',
  ].join('\n');
}
