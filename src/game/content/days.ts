/**
 * 31 วันของลานแสง: ชื่อ บรรยากาศ สิ่งใหม่ และคำชวนทำจริงของแต่ละวัน
 * ชื่องานและสถานที่อ้างจาก db/seed-v2-31days.sql คำสอนอ้างด้วยเลขบทใน db/seed-teachings.sql เท่านั้น ห้ามพิมพ์คำสอนซ้ำที่นี่
 */
import type { DayDef, DayElement } from '../types.ts';

export interface ChapterDef {
  chapter: 1 | 2 | 3 | 4 | 5;
  from: number;
  to: number;
  name: string;
  /** แสงจิ๋วที่ต้องพบในช่วงนี้ เพื่อเปิดลานลับ s{chapter} */
  sparksNeeded: number;
  /** ชื่อภาพแห่งแสง เผยเมื่อจุดได้ครึ่งภาพ */
  picture: string;
  /** เลขบทคำสอนของลานลับ */
  teachingId: number;
}

export const CHAPTERS: readonly ChapterDef[] = [
  { chapter: 1, from: 1, to: 7, name: 'ปีใหม่ & โลตัสแลนด์', sparksNeeded: 4, picture: 'ดอกบัวแรกแย้ม', teachingId: 73 },
  { chapter: 2, from: 8, to: 14, name: 'วัดสองพี่น้อง', sparksNeeded: 4, picture: 'โคมคู่พี่น้อง', teachingId: 59 },
  { chapter: 3, from: 15, to: 21, name: 'วัดตะเคียน · บางปลา · วันคุณยาย', sparksNeeded: 4, picture: 'เรือกลางสายน้ำ', teachingId: 49 },
  { chapter: 4, from: 22, to: 28, name: 'ตักบาตรบางปลา & เตรียมลานธรรม', sparksNeeded: 4, picture: 'บาตรแห่งการให้', teachingId: 92 },
  { chapter: 5, from: 29, to: 31, name: 'ถนนสีขาว & ชิตังเมลานธรรม', sparksNeeded: 2, picture: 'ตะวันเหนือถนนดอกไม้', teachingId: 78 },
];

export const DAYS: readonly DayDef[] = [
  { day: 1, chapter: 1, kind: 'lamps', mood: 'dawn', name: 'แสงแรกของปี', twist: 'หยุดนิ่งที่ลานบัว แล้วแสงจะแผ่ออกไปเอง', introduces: 'lotus', teachingId: 1, deed: 'ส่งยิ้มและอนุโมทนาบุญกับคนใกล้ตัว 5 ท่าน', deedMission: 1 },
  { day: 2, chapter: 1, kind: 'place', mood: 'day', name: 'โคมในมือเรา', twist: 'มีโคมให้ตั้งเอง 1 ดวง วางตรงไหนให้แสงต่อกันได้', introduces: 'spare', teachingId: 3, deed: 'ช่วยจัดจุดรับบุญ แม้เพียงเรื่องเล็กน้อย', deedMission: 2 },
  { day: 3, chapter: 1, kind: 'cover', mood: 'dawn', name: 'ปูทางรับพระ', twist: 'วันนี้ไม่ได้แค่ไปถึง ต้องปูกลีบให้เต็มลาน', introduces: 'cover', teachingId: 31, deed: 'เล่าเรื่องการต้อนรับพระวันนี้ให้คนในบ้านฟัง', deedMission: 3 },
  { day: 4, chapter: 1, kind: 'place', mood: 'day', name: 'เพื่อนมาช่วย', twist: 'รับเพื่อนมาร่วมทาง วงแสงจะกว้างขึ้น', introduces: 'friend', teachingId: 71, deed: 'ทักทายเพื่อนอาสาที่ยังไม่รู้จักกันให้ครบ 5 ท่าน', deedMission: 1 },
  { day: 5, chapter: 1, kind: 'lamps', mood: 'night', name: 'สวนกว้างคืนประทีป', twist: 'ลานกว้าง กลีบเยอะ เดินได้หลายทาง แค่รับเพื่อนก่อนหยุดนิ่ง', shape: 'open', teachingId: 18, deed: 'เล่าเรื่องแสงประทีปคืนนี้ให้ใครสักคนฟัง', deedMission: 3 },
  { day: 6, chapter: 1, kind: 'tables', mood: 'dawn', name: 'โต๊ะหนึ่ง โต๊ะสอง', twist: 'แวะโต๊ะตามลำดับ 1 2 3 ก่อนไปที่ซุ้ม', introduces: 'tables', teachingId: 5, deed: 'ช่วยดูแลจุดรับบุญหรือส่งกำลังใจให้ทีมงาน', deedMission: 2 },
  { day: 7, chapter: 1, kind: 'still', mood: 'dusk', name: 'พักใจในลานจิ๋ว', twist: 'ลานเล็กนิดเดียว แวะพานดอกไม้ แล้วหยุดนิ่งให้ถูกที่', introduces: 'basket', shape: 'tiny', teachingId: 2, deed: 'ชวนคนใกล้ตัว 2 ท่านนั่งนิ่ง ๆ ด้วยกัน 5 นาที', deedMission: 4 },

  { day: 8, chapter: 2, kind: 'lamps', mood: 'day', name: 'เดินสองคน', twist: 'บัดดี้เดินสลับซ้ายขวากับคุณ ถ้าไปไม่ได้เขาจะรอ', introduces: 'buddy', teachingId: 91, deed: 'ทักทายและอนุโมทนากับเพื่อนอาสา 5 ท่าน', deedMission: 1 },
  { day: 9, chapter: 2, kind: 'place', mood: 'day', name: 'โคมใหญ่สองแรง', twist: 'โคมใหญ่ต้องได้แสงจากสองทางจึงจะติด', introduces: 'big-lamp', teachingId: 103, deed: 'จับคู่กับเพื่อน ช่วยเตรียมจุดประทีปหนึ่งอย่าง', deedMission: 2 },
  { day: 10, chapter: 2, kind: 'cover', mood: 'dawn', name: 'ปูสองแถว', twist: 'ปูกลีบพร้อมกันสองคน ดูทางของเพื่อนด้วย', teachingId: 36, deed: 'เล่าเรื่องวัดสองพี่น้องให้คนในบ้านฟัง', deedMission: 3 },
  { day: 11, chapter: 2, kind: 'place', mood: 'day', name: 'ลายเดียวสามลาน', twist: 'โคมลายเดิมทั้งสามลาน แต่มีของเพิ่มมาทีละอย่าง', shape: 'motif', teachingId: 42, deed: 'ช่วยเตรียมจุดประทีปในส่วนที่คุณถนัด', deedMission: 2 },
  { day: 12, chapter: 2, kind: 'lamps', mood: 'night', name: 'คืนประทีปสองพี่น้อง', twist: 'คุณกับบัดดี้ช่วยกันส่งแสงให้โคมใหญ่ครบสองทาง', teachingId: 58, deed: 'ชวนเพื่อนหรือคนในบ้าน 2 ท่านมาร่วมอนุโมทนา', deedMission: 4 },
  { day: 13, chapter: 2, kind: 'tables', mood: 'dawn', name: 'เช้าแห่งการให้', twist: 'โต๊ะอยู่ไกลกัน แวะพานดอกไม้ให้ถูกจังหวะ', teachingId: 52, deed: 'อนุโมทนาบุญกับคนที่มาตักบาตรวันนี้ 5 ท่าน', deedMission: 1 },
  { day: 14, chapter: 2, kind: 'still', mood: 'dusk', name: 'นิ่งส่งแสง', twist: 'ความนิ่งช่วยให้โคมใหญ่ได้แสงครบสองทาง', teachingId: 56, deed: 'ชวนเพื่อน 2 ท่านมานั่งสมาธิด้วยกัน 5 นาที', deedMission: 4 },

  { day: 15, chapter: 3, kind: 'still', mood: 'dawn', name: 'เช้าหมอกลง', twist: 'หมอกบังลานไว้ เดินเข้าใกล้หรือหยุดนิ่งแล้วจะเห็น', introduces: 'mist', teachingId: 34, deed: 'ชวนคนในบ้าน 2 ท่านนั่งนิ่ง ๆ รับเช้านี้ 5 นาที', deedMission: 4 },
  { day: 16, chapter: 3, kind: 'lamps', mood: 'dusk', name: 'เดินในหมอกเย็น', twist: 'หมอกคลุมทั้งลาน ค่อย ๆ เดินแล้วจะเห็นเอง ถอยกลับได้เสมอ', shape: 'veil', teachingId: 90, deed: 'เล่าเรื่องบุญวันนี้ให้ใครสักคนฟัง', deedMission: 3 },
  { day: 17, chapter: 3, kind: 'cover', mood: 'day', name: 'ข้ามฝั่งรับพระ', twist: 'มีสายน้ำกั้นลาน ปูให้เต็มทั้งสองฝั่ง', introduces: 'boat', teachingId: 70, deed: 'ทักทายคนที่มาต้อนรับพระด้วยกัน 5 ท่าน', deedMission: 1 },
  { day: 18, chapter: 3, kind: 'place', mood: 'day', name: 'โคมปลุกบัว', twist: 'บัวบางดอกยังตูมอยู่ จุดโคมข้าง ๆ ให้ติด แล้วบัวจะบาน', introduces: 'bud', teachingId: 68, deed: 'ช่วยเตรียมงานตักบาตรในส่วนที่ทำได้', deedMission: 2 },
  { day: 19, chapter: 3, kind: 'lamps', mood: 'night', name: 'วันระลึกคุณยาย', twist: 'เพื่อนที่มาด้วยทำให้วงแสงกว้างขึ้น จะแวะรับใครก่อนดี', teachingId: 25, deed: 'เล่าเรื่องวันระลึกคุณยายให้คนในบ้านฟัง', deedMission: 3 },
  { day: 20, chapter: 3, kind: 'still', mood: 'dusk', name: 'ลานจิ๋วริมน้ำ', twist: 'ลานเล็กมีน้ำกั้น แสงข้ามน้ำได้ ถ้าเราหยุดนิ่งถูกที่', shape: 'tiny', teachingId: 15, deed: 'วางโทรศัพท์ แล้วชวน 2 ท่านมานั่งพักใจด้วยกัน 5 นาที', deedMission: 4 },
  { day: 21, chapter: 3, kind: 'place', mood: 'day', name: 'โคมใหญ่ริมน้ำ', twist: 'ส่งแสงให้โคมใหญ่ครบสองทาง ก่อนลงเรือข้ามฝั่ง', teachingId: 48, deed: 'ช่วยเตรียมของสำหรับตักบาตรบางปลาพรุ่งนี้', deedMission: 2 },

  { day: 22, chapter: 4, kind: 'tables', mood: 'dawn', name: 'ตักบาตรสองฝั่ง', twist: 'โต๊ะอยู่คนละฝั่งน้ำ ลำดับโต๊ะบอกว่าควรลงเรือเมื่อไร', teachingId: 72, deed: 'อนุโมทนากับคนที่มาตักบาตร 5 ท่าน', deedMission: 1 },
  { day: 23, chapter: 4, kind: 'still', mood: 'dusk', name: 'โคมใหญ่ในหมอก', twist: 'หมอกคลุมทั้งลานอีกครั้ง หยุดนิ่งบนบัวช่วยเปิดหมอกและส่งแสง', shape: 'veil', teachingId: 83, deed: 'ชวนเพื่อน 2 ท่านหลับตานิ่ง ๆ ด้วยกัน 5 นาที', deedMission: 4 },
  { day: 24, chapter: 4, kind: 'cover', mood: 'day', name: 'ปูลานใหญ่รับพระ', twist: 'ปูให้เต็มและจุดโคมไปด้วย ลานสุดท้ายมีโคมเรียงสองข้างทาง', teachingId: 86, deed: 'เล่าเรื่องต้อนรับพระธรรมยาตราให้คนรู้จักฟัง', deedMission: 3 },
  { day: 25, chapter: 4, kind: 'place', mood: 'day', name: 'สะพานแสง', twist: 'โคมลายเดิมสามลาน แต่สะพานแสงอยู่คนละที่', shape: 'motif', teachingId: 9, deed: 'ช่วยจัดลานธรรมในส่วนที่คุณถนัด', deedMission: 2 },
  { day: 26, chapter: 4, kind: 'lamps', mood: 'day', name: 'ให้เพื่อนไปแทน', twist: 'บางครั้งบัดดี้ต้องเป็นคนไปถึงลานบัว', teachingId: 111, deed: 'ชวนเพื่อนใหม่ 2 ท่านมาร่วมบุญด้วยกัน', deedMission: 4 },
  { day: 27, chapter: 4, kind: 'place', mood: 'day', name: 'สวนกว้างลานธรรม', twist: 'ลานกว้าง คำตอบมีหลายทาง ลองหาทางของคุณเอง', shape: 'open', teachingId: 88, deed: 'ทักทายทีมงานที่เตรียมลานธรรม 5 ท่าน', deedMission: 1 },
  { day: 28, chapter: 4, kind: 'tables', mood: 'day', name: 'ซ้อมถนนสีขาว', twist: 'บางลานโต๊ะซ่อนในหมอก จำทางไว้ พรุ่งนี้ของจริง', teachingId: 104, deed: 'ช่วยเตรียมงานตักบาตรถนนสีขาว', deedMission: 2 },

  { day: 29, chapter: 5, kind: 'tables', mood: 'dawn', name: 'ถนนสีขาว', twist: 'แวะโต๊ะให้ครบตามลำดับ และรับเพื่อนไปส่งแสงด้วยกัน', teachingId: 105, deed: 'อนุโมทนากับผู้มาตักบาตรถนนสีขาว 5 ท่าน', deedMission: 1 },
  { day: 30, chapter: 5, kind: 'place', mood: 'dusk', name: 'คืนก่อนวันใหญ่', twist: 'จุดโคมคืนนี้ให้ครบทุกดวง พรุ่งนี้คือวันใหญ่ของเรา', teachingId: 97, deed: 'ช่วยเตรียมงานจุดประทีปลานธรรม', deedMission: 2 },
  { day: 31, chapter: 5, kind: 'lamps', mood: 'night', name: 'ชิตังเม', twist: 'ทุกอย่างที่เดินผ่านมา รวมกันในคืนเดียว', teachingId: 32, deed: 'ชวนคนที่คุณรัก 2 ท่านมาอนุโมทนาบุญทั้งเดือนด้วยกัน', deedMission: 4 },
];

export const dayDef = (day: number): DayDef => DAYS[day - 1];
export const chapterOf = (day: number): ChapterDef => CHAPTERS.find((c) => day >= c.from && day <= c.to) ?? CHAPTERS[0];

/** สอนสิ่งใหม่ด้วยประโยคเดียว ขึ้นตอนเจอครั้งแรกเท่านั้น (ข้อความไม่เกิน 2 บรรทัดที่จอ 320) */
export const COACH: Readonly<Record<DayElement, string>> = {
  path: 'ลากนิ้วจากน้องหมีไปที่ซุ้มดอกไม้',
  chain: 'โคมที่ตั้งติดกันจะรับไฟต่อกันเอง',
  lotus: 'ยืนบนลานบัว กดค้างที่น้องหมี หรือแตะปุ่มหยุดนิ่ง',
  friend: 'เดินผ่านเพื่อน แล้วเขาจะร่วมทาง วงแสงจะกว้างขึ้น',
  basket: 'พานดอกไม้ให้กลีบเพิ่ม 3 กลีบ',
  'big-lamp': 'โคมใหญ่ต้องได้แสงจากสองทาง',
  spare: 'แตะพื้นว่างเพื่อตั้งโคมในมือ แตะอีกครั้งเพื่อเก็บ',
  cover: 'ปูกลีบให้เต็มทุกช่อง แล้วจบที่ซุ้ม',
  boat: 'เดินขึ้นท่าเรือ เรือจะพาไปอีกฝั่ง',
  tables: 'แวะโต๊ะตามลำดับเลข',
  mist: 'หมอกจะเปิดเมื่อเดินเข้าใกล้หรือหยุดนิ่ง',
  buddy: 'บัดดี้เดินพร้อมคุณ แต่สลับซ้ายขวา',
  bud: 'บัวตูมจะบานเมื่อโคมข้าง ๆ ติด',
};
