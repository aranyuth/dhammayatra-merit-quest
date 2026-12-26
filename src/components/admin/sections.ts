import { CalendarDays, ClipboardList, Home, Inbox, Megaphone, MessageCircleHeart, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import type { AttentionSection } from '../../lib/admin';

export type SectionId = AttentionSection;
export interface Section {
  id: SectionId;
  name: string;
  /** สิ่งที่ทำได้ในหน้านั้น แสดงในเมนู */
  about: string;
  icon: LucideIcon;
  ownerOnly?: true;
}
export const SECTIONS: readonly Section[] = [
  { id: 'today', name: 'วันนี้', about: 'ตัวเลขและเรื่องที่ต้องทำ', icon: Home },
  { id: 'stops', name: 'วันและรหัส', about: 'QR ของแต่ละวัน', icon: CalendarDays },
  { id: 'members', name: 'สมาชิก', about: 'ค้นหาและเช็กอินให้', icon: Users },
  { id: 'feedback', name: 'เรื่องแจ้ง', about: 'อ่านและตอบผู้ใช้', icon: Inbox },
  { id: 'board', name: 'บอร์ดและลาน', about: 'ดูแลโพสต์ เปิดปิดลานแสง', icon: MessageCircleHeart },
  { id: 'missions', name: 'ภารกิจ', about: 'แก้ข้อความหรือซ่อน', icon: ClipboardList, ownerOnly: true },
  { id: 'announcements', name: 'ประกาศ', about: 'บอกข่าวถึงทุกคน', icon: Megaphone, ownerOnly: true },
  { id: 'admins', name: 'ผู้ดูแล', about: 'ผู้ช่วยและบันทึกการทำงาน', icon: ShieldCheck, ownerOnly: true },
];
export const sectionsFor = (owner: boolean): Section[] => SECTIONS.filter((s) => owner || !s.ownerOnly);
