const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** '2027-01-04' → '4 ม.ค. 2570' (ไม่ใส่ปีเมื่อ withYear=false) */
export function thaiShortDate(isoDate: string, withYear = true): string {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return withYear ? `${d} ${THAI_MONTHS_SHORT[m - 1]} ${y + 543}` : `${d} ${THAI_MONTHS_SHORT[m - 1]}`;
}
