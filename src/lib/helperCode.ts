/** สิ่งที่พิมพ์หรือวางมา อ่านแบบเดียวกันทุกช่อง ใช้ทั้งหน้าจอและเซิร์ฟเวอร์ */

/** เลขไทยและตัวเต็มความกว้างเป็นตัวธรรมดา ไม่มีช่องว่างหรืออักขระที่มองไม่เห็น */
const plain = (typed: string): string =>
  typed.normalize('NFKC').replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).replace(/[\s\p{Cf}]/gu, '');

/** รหัสทุกแบบ: ไม่สนช่องว่าง ขีดทุกชนิด และ # นำหน้า */
export const typedCode = (typed: string): string => plain(typed).replace(/[_\u2212\p{Pd}]/gu, '').replace(/^#/, '');

/** จำนวน: รับลูกน้ำและช่องว่างด้วย ไม่ตัดขีด เพราะ -5 ต้องไม่กลายเป็น 5 null = ไม่ใช่จำนวนเต็มตั้งแต่ศูนย์ */
export const typedNumber = (typed: string): number | null => {
  const text = plain(typed).replace(/,/g, '');
  return /^\d{1,9}$/.test(text) ? Number(text) : null;
};

/** รหัสผู้ช่วย (RBK-XXXX-...) ที่พิมพ์มาแบบไหนก็ได้: ตัวเล็ก เว้นวรรค ไม่ใส่ขีด ขีดยาว หรือเลขไทย ใช้ทั้งหน้าจอและเซิร์ฟเวอร์ */

/** คืนรหัสแบบมาตรฐาน null = ไม่ใช่รูปแบบรหัสผู้ช่วย (อาจเป็นรหัสหลัก ซึ่งต้องตรงทุกตัว) */
export function helperCode(typed: string): string | null {
  const body = /^(?:RBK)?([A-HJKMNP-Z2-9]{20})$/.exec(typedCode(typed).toUpperCase())?.[1];
  return body ? `RBK-${body.match(/.{4}/g)!.join('-')}` : null;
}
