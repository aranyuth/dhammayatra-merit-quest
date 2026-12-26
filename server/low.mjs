/** แผนกไหนมาน้อยกว่าปกติของตัวเอง (ป้าย "น้อยกว่าปกติ" ในหน้าผู้ดูแล) */

/** ค่ากลาง ต้องมีอย่างน้อย 3 วันจึงเรียกว่าปกติได้ */
export function usualOf(days) {
  if (days.length < 3) return null;
  const sorted = [...days].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** วันก่อน ๆ ที่ใช้เทียบ: 7 วันจึงเห็นแผนกที่หยุดสัปดาห์ละวัน */
export const LOW_DAYS = 7;
/** คนไม่ถึงนี้ของวันที่มามากที่สุด = วันที่แผนกไม่ได้มา */
const CAME = 0.3;
/** ต่ำกว่านี้ของปกติ = น้อยชัดเจน */
const ENOUGH = 0.7;
const SMALLEST = 15;
/** แผนกอื่นมาไม่ถึงครึ่งของปกติ = ทั้งงานเงียบ */
const QUIET = 0.5;

/** กฎเดียวกับ rhythm ด้านล่าง เปลี่ยนที่หนึ่งต้องเปลี่ยนอีกที่ (docs/v3/ADMIN_PLAN.md รอบ 5) */
export const LOW_RULE =
  'มาไม่ถึง 70% ของที่ควรมาแล้วเวลานี้ เทียบ 7 วันก่อน แผนกเล็กต้องขาดมากกว่า เช่น ควรมา 20 คน มาไม่เกิน 8\n' +
  'ไม่ขึ้นถ้าควรมาไม่ถึง 15 คน เคยมาไม่ถึง 3 วัน คนขึ้นลงมาก ไม่ใช่วันที่มา หรือทั้งงานเงียบ';

/** ขาดชัดเจน: เกิน 30% และเกินความแกว่งตามธรรมดาของจำนวนน้อย ๆ */
const farBelow = (n, expected) => n < expected * ENOUGH && expected - n > 2.5 * Math.sqrt(expected);

/**
 * days = จำนวนคนของแผนกในวันก่อน ๆ (เก่าไปใหม่) others = ของแผนกอื่นรวมกันในวันเดียวกัน now, othersNow = วันนี้
 * inRow = วันก่อน ๆ ติดกันทุกวันจนถึงเมื่อวาน
 * missing = แผนกที่มาวันเว้นวันชัดเจน วันนี้ถึงรอบ แต่ยังไม่มีใครมา
 * pattern: daily = มาทุกวัน, someDays = มาบางวัน, irregular = ขึ้นลงจนไม่มีค่าปกติ, null = ข้อมูลยังไม่พอ
 */
export function rhythm(days, others, now, othersNow, inRow = true) {
  const crowd = usualOf(others);
  /** ทั้งงานคึกคักแค่ไหนเทียบกับปกติ ไม่เกิน 1 */
  const level = (n) => (crowd ? Math.min(1, n / crowd) : 1);
  const seen = days.map((n, i) => ({ n, even: n / (level(others[i]) || 1), level: level(others[i]) })).filter((d) => d.level >= QUIET);
  const unknown = { usual: usualOf(days) === null ? null : Math.round(usualOf(days)), pattern: null, low: false, missing: false };
  if (seen.length < 3 || usualOf(days) === null) return unknown;

  const most = Math.max(...seen.map((d) => d.even));
  const came = seen.filter((d) => d.even > 0 && d.even >= most * CAME);
  const middle = usualOf(came.map((d) => d.even));
  // แผนกเล็กแกว่งเป็นเรื่องธรรมดา ไม่มีป้ายอยู่แล้ว
  if (most < SMALLEST || (middle !== null && middle < SMALLEST)) return unknown;
  if (middle === null) return { usual: null, pattern: null, low: false, missing: false };
  if (came.some((d) => farBelow(d.even, middle))) return { usual: null, pattern: 'irregular', low: false, missing: false };

  // ขาดติดกันมาจนถึงเมื่อวานหลังจากมาทุกวัน ยังนับว่าเป็นแผนกที่มาทุกวัน ป้ายจึงไม่หายในวันที่สอง
  const untilLast = seen.slice(0, seen.lastIndexOf(came.at(-1)) + 1);
  const pattern = untilLast.length === came.length ? 'daily' : 'someDays';
  const today = level(othersNow);
  const expected = middle * today;
  const low = Boolean(crowd) && today >= QUIET && expected >= SMALLEST && farBelow(now, expected) && (pattern === 'daily' || now >= expected * CAME);
  // บอกว่ายังไม่เห็นเฉพาะเมื่อสลับมาและไม่มาไม่ผิดเลยอย่างน้อย 6 วัน รอบแบบอื่นเห็นซ้ำไม่พอใน 7 วัน
  const turn = seen.map((d) => came.includes(d));
  const clear = inRow && seen.length === days.length && turn.length >= 6 && turn.every((x, i) => i === 0 || x !== turn[i - 1]);
  const missing = Boolean(crowd) && now === 0 && clear && !turn.at(-1) && today >= QUIET && expected >= SMALLEST;
  return { usual: Math.round(usualOf(came.map((d) => d.n))), pattern, low, missing };
}
