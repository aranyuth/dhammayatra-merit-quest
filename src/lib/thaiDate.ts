const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** '2027-01-04' → '4 ม.ค. 2570' (ไม่ใส่ปีเมื่อ withYear=false) */
export function thaiShortDate(isoDate: string, withYear = true): string {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return withYear ? `${d} ${THAI_MONTHS_SHORT[m - 1]} ${y + 543}` : `${d} ${THAI_MONTHS_SHORT[m - 1]}`;
}

const THAI_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

/** '2027-01-04' → 'วันจันทร์ 4 ม.ค.' ชื่อสถานที่ในฐานข้อมูลไม่มีวันที่ ทุกหน้าสร้างจาก unlockDate */
export function thaiDayDate(isoDate: string): string {
  const at = new Date(`${isoDate}T00:00:00Z`);
  return Number.isNaN(at.getTime()) ? '' : `วัน${THAI_DAYS[at.getUTCDay()]} ${thaiShortDate(isoDate, false)}`;
}

/** ช่วงวันของหลายจุด: '1–7 ม.ค.' หรือ '29 ม.ค. – 2 ก.พ.' */
export function thaiDateRange(dates: string[]): string {
  const sorted = dates.filter(Boolean).sort();
  if (sorted.length === 0) return '';
  const [first, last] = [sorted[0], sorted[sorted.length - 1]];
  const [from, to] = [thaiShortDate(first, false), thaiShortDate(last, false)];
  if (from === to) return from;
  return first.slice(0, 7) === last.slice(0, 7) ? `${Number(first.slice(8))}–${to}` : `${from} – ${to}`;
}
