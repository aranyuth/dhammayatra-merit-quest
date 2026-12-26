import type { AuditEntry, MemberCheckin, MemberItem } from '../../lib/admin';
import { typedNumber } from '../../lib/helperCode.ts';

const ZONE = 'Asia/Bangkok';
/** วันที่ในปฏิทินไทย '2027-01-05' → Date ตอนเที่ยง จึงไม่คลาดวันไม่ว่าเครื่องตั้งเขตเวลาไหน */
const noon = (date: string) => new Date(`${date}T12:00:00+07:00`);

const format = (d: Date, options: Intl.DateTimeFormatOptions) =>
  Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('th-TH', { ...options, timeZone: ZONE });

/** 'วันอังคารที่ 5 มกราคม 2570' */
export const longDate = (date: string): string => {
  const d = noon(date);
  return `${format(d, { weekday: 'long' })}ที่ ${format(d, { day: 'numeric', month: 'long' })} ${format(d, { year: 'numeric' }).replace(/\D+/g, '')}`;
};
/** 'อ. 5 ม.ค.' */
export const shortDate = (date: string): string => {
  const d = noon(date);
  return `${format(d, { weekday: 'short' })} ${format(d, { day: 'numeric', month: 'short' })}`;
};
/** '5 ม.ค. 14:05' */
export const when = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: ZONE });
};
export const clock = (d: Date): string => d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: ZONE });
/** วันที่ปัจจุบันตามเวลาไทย 'YYYY-MM-DD' */
export const todayInThailand = (): string => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
export const addDays = (date: string, days: number): string => new Date(noon(date).getTime() + days * 86400_000).toISOString().slice(0, 10);

/** ชื่อฐานสมาชิกที่ไม่ขาดบรรทัดตรงขีด */
export const VPEACE = 'V-\u2060PEACE';
export const num = (n: number): string => n.toLocaleString('en-US');

/** ชื่อสถานที่ในฐานข้อมูลมีวันที่นำหน้า 'วันศุกร์ 1 ม.ค. — โลตัสแลนด์' */
export const place = (landmark: string): string => landmark.replace(/^.*? — /, '');

/** ชื่องานมาก่อน สถานที่แสดงเมื่อบอกอะไรเพิ่มจากชื่องาน */
export const whereOf = ({ title, landmark }: { title: string; landmark: string }): string => {
  const plain = (t: string) => t.replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  const where = place(landmark);
  return plain(title).includes(plain(where)) ? '' : where;
};

/** ส่วนที่แสดงเป็นร้อยละจำนวนเต็ม 100 หมายถึงครบทุกคนจริง ๆ จึงไม่ปัดขึ้นไปถึง */
export const inHundred = (share: number): number => (share > 0 && share < 0.01 ? 0.5 : share < 1 ? Math.min(99, Math.round(share * 100)) : Math.round(share * 100));
/** 0.314 → '31%' */
export const percent = (share: number): string => (share > 0 && share < 0.01 ? 'ไม่ถึง 1%' : `${inHundred(share)}%`);

export const POINTS_RANGE = 'ใส่ได้ 0 ถึง 500';
/** บอกเหตุผลที่บันทึกดวงบุญเท่านี้ไม่ได้ ว่าง = ใช้ได้ */
export const pointsProblem = (typed: string, least = 0): string => {
  const n = typedNumber(typed);
  if (n === null) return 'ใส่เป็นเลขจำนวนเต็ม 0 ถึง 500';
  if (n > 500) return 'ใส่ได้ไม่เกิน 500 ระบบจำกัดไว้กันพิมพ์เลขเกินโดยไม่ตั้งใจ เพราะดวงบุญที่ให้ไปแล้วเอาคืนไม่ได้';
  if (n < least) return `ต่ำกว่า ${least} ไม่ได้ เพราะมีคนได้ดวงบุญนี้ไปแล้ว`;
  return '';
};

export const SOURCE: Record<MemberItem['source'], string> = {
  vpeace_verified: 'ยืนยันกับ V-PEACE แล้ว',
  self_registered: 'สมัครเอง',
  demo_seed: 'บัญชีตัวอย่าง',
};

export const METHOD: Record<MemberCheckin['method'], string> = {
  qr: 'สแกน QR',
  daily_code: 'พิมพ์รหัส',
  tap: 'กดในแอป',
  organizer: 'ผู้จัดงานเช็กอินให้',
};

export const ROLE: Record<AuditEntry['actorRole'], string> = { owner: 'เจ้าของงาน', staff: 'ผู้ช่วย' };

const ACTIONS: Record<string, string> = {
  'admin_user.create': 'เพิ่มผู้ช่วย',
  'admin_user.revoke': 'ยกเลิกสิทธิ์ผู้ช่วย',
  'feedback.status': 'เปลี่ยนสถานะเรื่องแจ้ง',
  'feedback.reply': 'ตอบเรื่องแจ้ง',
  'feedback.note': 'แก้บันทึกภายใน',
  'feedback.same': 'จัดเรื่องซ้ำ',
  'feedback.export': 'ดาวน์โหลดเรื่องแจ้ง',
  'announcement.create': 'ส่งประกาศ',
  'announcement.edit': 'แก้ประกาศ',
  'announcement.remove': 'เลิกแสดงประกาศ',
  'checkin.add': 'เช็กอินให้สมาชิก',
  'checkin.remove': 'เอาเช็กอินออก',
  'checkin.clear_photo': 'เอารูปเช็กอินออก',
  'directory.import': 'นำเข้ารายชื่อ V-PEACE',
  'directory.import_undo': 'ยกเลิกการนำเข้ารายชื่อ',
  'court_share.hide': 'ซ่อนลานจากเพื่อน',
  'court_share.show': 'แสดงลานจากเพื่อน',
  'post.hide': 'ซ่อนโพสต์',
  'post.show': 'แสดงโพสต์',
  'reply.hide': 'ซ่อนคำตอบ',
  'reply.show': 'แสดงคำตอบ',
  'joy_post.delete': 'ลบโพสต์',
  'joy_reply.delete': 'ลบคำตอบ',
  'login.failed': 'ใส่รหัสผิด',
  logout: 'ออกจากระบบ',
  'mission.create': 'เพิ่มภารกิจ',
  'mission.edit': 'แก้ภารกิจ',
  'mission.delete': 'ลบภารกิจ',
  'settings.edit': 'เปิดหรือปิดลานแสง',
  'mission.hide': 'ซ่อนภารกิจ',
  'mission.show': 'แสดงภารกิจ',
  'stop.edit': 'แก้ข้อมูลวัน',
  'stop.new_code': 'เปลี่ยนรหัสเช็กอิน',
  'stop.code_view': 'เปิดดูรหัสเช็กอิน',
  'export.csv': 'ดาวน์โหลดข้อมูล',
  'volunteer.clear_picture': 'เอารูปโปรไฟล์ออก',
  'volunteer.edit': 'แก้ชื่อหรือแผนก',
  'volunteer.disable': 'ปิดบัญชี',
  'volunteer.enable': 'เปิดบัญชี',
  'volunteer.link_vpeace': 'ยืนยันกับ V-PEACE',
  'volunteer.unlink_vpeace': 'เลิกผูกกับ V-PEACE',
  'volunteer.merge': 'รวมบัญชีซ้ำ',
  'volunteer.merged_away': 'ถูกรวมเข้าบัญชีอื่น',
  'volunteer.unmerge': 'แยกบัญชีที่รวมไว้กลับ',
  'volunteer.unmerged': 'ถูกแยกกลับเป็นบัญชีเดิม',
  'volunteer.reset_pin': 'ตั้ง PIN ใหม่',
  'volunteer.test_on': 'ตั้งเป็นบัญชีทดสอบ',
  'volunteer.test_off': 'เลิกเป็นบัญชีทดสอบ',
};
export const actionName = (action: string): string => ACTIONS[action] ?? action;

/** บันทึกเรื่องสมาชิกขึ้นต้นด้วยรหัสบัญชี ซึ่งคนอ่านไม่รู้จัก แยกออกมาทำเป็นปุ่มเปิดหน้าสมาชิกแทน */
export function auditTarget({ action, target }: AuditEntry): { memberId: string; text: string } {
  if (!/^(volunteer|checkin)\./.test(action)) {
    const text = target
      .replace(/^(post|reply) \d+:? ?/, '')
      .replace(/^ลาน \S+$/, '')
      .replace(/^(daily|track) \d+ /, '')
      .replace(/ \((owner|staff)\)$/, (_, role: 'owner' | 'staff') => ` (${ROLE[role]})`)
      .replace(/^members(-\w+)?/, 'รายชื่อสมาชิก')
      .replace(/^departments-day-/, 'สรุปแผนก วันที่ ')
      .replace(/^day-/, 'รายงานวันที่ ');
    return { memberId: '', text };
  }
  const [memberId, ...rest] = target.split(' ');
  return { memberId, text: rest.join(' ').replace(/ \(v-[\w-]+\)/g, '').replace(/\((qr|daily_code|tap|organizer)\)/, (_, how: MemberCheckin['method']) => `(${METHOD[how]})`) };
}
