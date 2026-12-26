/** อ่านไฟล์รายชื่อในเบราว์เซอร์ทั้งหมด ไฟล์ไม่ถูกส่งไปที่ไหนก่อนกดยืนยัน */
import type { ListRow } from '../../lib/admin';

/** สิ่งที่ทำให้อ่านไฟล์ต่อไม่ได้ ว่าง = อ่านได้ */
export function fileProblem(bytes: ArrayBuffer): string {
  const b = new Uint8Array(bytes);
  if (b.length === 0) return 'ไฟล์นี้ว่างเปล่า';
  const starts = (...sign: number[]) => sign.every((x, i) => b[i] === x);
  // Excel ทั้งแบบใหม่ (zip) และแบบเก่า แม้เปลี่ยนนามสกุลเป็น .csv แล้ว
  if (starts(0x50, 0x4b, 3, 4) || starts(0xd0, 0xcf, 0x11, 0xe0)) return 'ข้างในไฟล์นี้ยังเป็น Excel เปิดด้วย Excel แล้วเลือก “บันทึกเป็น” ชนิด CSV ก่อน การเปลี่ยนชื่อไฟล์อย่างเดียวใช้ไม่ได้';
  if (starts(0xff, 0xfe)) return '';
  const odd = b.subarray(0, 65_536).filter((x) => x < 32 && x !== 9 && x !== 10 && x !== 13).length;
  return odd > 0 ? 'ไฟล์นี้ไม่ใช่ไฟล์ข้อความ จึงอ่านรายชื่อไม่ได้ ต้องเป็นไฟล์ CSV ที่บันทึกจาก Excel' : '';
}

/** เครื่องหมายคำพูดเปิดแล้วไม่ปิด: รายชื่อหลังจากนั้นจะถูกกลืนเป็นช่องเดียว */
export class OpenQuote extends Error {
  readonly line: number;
  constructor(line: number) {
    super(`แถว ${line} มีเครื่องหมาย " ที่เปิดแล้วไม่ได้ปิด รายชื่อหลังจากนั้นจึงอ่านไม่ได้ แก้ในไฟล์แล้วเลือกใหม่`);
    this.line = line;
  }
}

/** Excel ภาษาไทยบันทึก CSV เป็น TIS-620 (windows-874) ถ้าไม่ได้เลือก UTF-8 */
export function decode(bytes: ArrayBuffer): string {
  const b = new Uint8Array(bytes);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('windows-874').decode(b);
  }
}

const count = (text: string, ch: string) => text.split(ch).length - 1;

/** CSV ที่คั่นด้วย , ; หรือแท็บ ช่องในเครื่องหมายคำพูดมีจุลภาคและขึ้นบรรทัดใหม่ได้ */
export function parse(text: string): { line: number; cells: string[] }[] {
  const start = text.slice(0, 4000).split(/\r?\n/).find((l) => /[,;\t]/.test(l)) ?? '';
  const sep = [',', ';', '\t'].sort((a, b) => count(start, b) - count(start, a))[0];
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let from = 1;
  let opened = 1;
  const endCell = () => {
    // Excel เก็บเลขศูนย์นำหน้าด้วย ="0012"
    cells.push(cell.replace(/^="?(.*?)"?$/, '$1').trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (cells.some(Boolean)) rows.push({ line: from, cells });
    cells = [];
    from = line + 1;
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && (cell === '' || cell === '=')) {
      quoted = true;
      opened = line;
    }
    else if (ch === sep) endCell();
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
    if (ch === '\n') line += 1;
  }
  if (quoted) throw new OpenQuote(opened);
  endRow();
  return rows;
}

export type Field = keyof ListRow | 'lastName';
export const FIELDS: readonly { key: Field; name: string; must?: true; hint?: string }[] = [
  { key: 'memberCode', name: 'รหัสสมาชิก', must: true },
  { key: 'fullName', name: 'ชื่อ', must: true, hint: 'ชื่อเต็ม หรือเฉพาะชื่อต้น' },
  { key: 'lastName', name: 'นามสกุล', hint: 'เมื่อแยกจากช่องชื่อ' },
  { key: 'department', name: 'แผนก' },
  { key: 'position', name: 'ตำแหน่ง' },
  { key: 'level', name: 'ประเภทสมาชิก' },
  { key: 'status', name: 'สถานะ' },
  { key: 'meritCount', name: 'จำนวนบุญ' },
];
const KNOWN: Record<Field, RegExp> = {
  memberCode: /^(รหัส(สมาชิก|vpeace)?|เลข(ที่)?สมาชิก|membercode|memberid|code|id)$/,
  fullName: /^(ชื่อ|ชื่อ(เต็ม|สกุล|นามสกุล|และนามสกุล|จริง|สมาชิก)|fullname|name|firstname)$/,
  lastName: /^(นามสกุล|สกุล|lastname|surname)$/,
  department: /^(แผนก|กอง|สังกัด|หน่วยงาน|department|dept|team)$/,
  position: /^(ตำแหน่ง|หน้าที่|position|role)$/,
  level: /^(ประเภท(สมาชิก)?|ระดับ(สมาชิก)?|level|type)$/,
  status: /^(สถานะ(ภาพ)?|status)$/,
  meritCount: /^(จำนวนบุญ|บุญ|จำนวนครั้ง|meritcount|merit)$/,
};
/** คอลัมน์ของแต่ละช่อง -1 = ไม่มีในไฟล์ */
export type Mapping = Record<Field, number>;
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** หาแถวหัวตารางใน 10 แถวแรก และจับคู่คอลัมน์จากชื่อหัวตาราง ไม่มีแถวไหนเหมือนหัวตารางเลย head = -1 */
export function recognise(rows: { cells: string[] }[]): { head: number; map: Mapping } {
  const read = (cells: string[]) => Object.fromEntries(FIELDS.map(({ key }) => [key, cells.findIndex((c) => KNOWN[key].test(plain(c)))])) as Mapping;
  const score = (m: Mapping) => Object.values(m).filter((i) => i >= 0).length;
  const maps = rows.slice(0, 10).map((r) => read(r.cells));
  const best = maps.reduce((top, m, i) => (score(m) > score(maps[top]) ? i : top), 0);
  return { head: score(maps[best]) > 0 ? best : -1, map: maps[best] };
}

const STATUS: [RegExp, string][] = [
  [/^(active|ใช้งาน|ปกติ|เป็นสมาชิก)$/, 'active'],
  [/^(expired|หมดอายุ)$/, 'expired'],
  [/^(inactive|ไม่ใช้งาน|พัก|ลาออก)$/, 'inactive'],
];
export function toRows(rows: { cells: string[] }[], map: Mapping): ListRow[] {
  return rows.map(({ cells }) => {
    const of = (k: Field) => (map[k] >= 0 ? (cells[map[k]] ?? '').replace(/\s+/g, ' ').trim() : '');
    const row: ListRow = { memberCode: of('memberCode').replace(/^#/, ''), fullName: [of('fullName'), of('lastName')].filter(Boolean).join(' ') };
    for (const k of ['department', 'position', 'level'] as const) if (of(k)) row[k] = of(k);
    const status = of('status');
    if (status) row.status = STATUS.find(([re]) => re.test(plain(status)))?.[1] ?? 'other';
    const merit = of('meritCount').replace(/,/g, '');
    if (merit) row.meritCount = merit;
    return row;
  });
}

/** ตัวอย่างที่เปิดด้วย Excel แล้วพิมพ์ทับได้เลย */
export const SAMPLE = `\uFEFF${[
  ['รหัสสมาชิก', 'ชื่อ', 'นามสกุล', 'แผนก', 'ตำแหน่ง', 'สถานะ'],
  ['900000001', 'ตัวอย่างหนึ่ง', 'ลบแถวนี้ก่อนใช้', 'แผนกตัวอย่าง', 'สมาชิก', 'active'],
  ['900000002', 'ตัวอย่างสอง', 'ลบแถวนี้ก่อนใช้', 'แผนกตัวอย่าง', '', 'active'],
].map((r) => r.join(',')).join('\r\n')}\r\n`;
