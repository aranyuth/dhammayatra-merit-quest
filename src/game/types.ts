/**
 * ลานแสง (V3) — สัญญากลางของชนิดข้อมูล ทุกแพ็กเกจ (กติกา, ด่าน, กระดานเล่น, หน้าหลัก, เซิร์ฟเวอร์) ใช้ไฟล์นี้ร่วมกัน
 * ไฟล์ใน src/game/ ที่เซิร์ฟเวอร์นำเข้า ต้องใช้เฉพาะไวยากรณ์ที่ลบชนิดทิ้งได้ (ไม่มี enum / namespace / parameter property)
 * และเขียน import พร้อมนามสกุล .ts เพราะ Node 24 รันไฟล์ .ts ตรง ๆ
 * กติกาและตัวเลขทั้งหมดอธิบายไว้ใน docs/v3/GDD.md หัวข้อ 4
 */

/**
 * ตัวอักษรในแถวของลาน (แถวแรก = ด้านบนของจอ)
 * .  พื้นลาน เดินได้
 * #  สวน/ต้นไม้ เดินไม่ได้ แสงผ่านได้
 * ~  น้ำ เดินไม่ได้ แสงผ่านได้
 * L  โคมประทีป เดินทับไม่ได้ ติดเมื่อได้แสง 1 ทาง
 * D  โคมใหญ่ ติดเมื่อได้แสง 2 ทาง
 * O  ลานบัว: หยุดนิ่งที่นี่แล้วแสงแผ่ออกเป็นวง
 * U  บัวตูม: เดินได้เหมือนพื้น บานเป็นลานบัวเต็มตัวเมื่อโคมข้าง ๆ (4 ทิศ) ติด
 * F  เพื่อน: เดินผ่านแล้วมาร่วมขบวน (วงแสงกว้างขึ้น)
 * B  พานกลีบดอกไม้: ได้กลีบเพิ่ม
 * 1 2 3  โต๊ะที่ต้องไปตามลำดับ
 * P Q  ท่าเรือ (ตัวอักษรเดียวกัน 2 ช่อง = คู่ท่า)
 * S  จุดเริ่ม   G  ซุ้มดอกไม้ (ปลายทาง)   T  จุดเริ่มของบัดดี้
 */
export type CellChar =
  | '.' | '#' | '~' | 'L' | 'D' | 'O' | 'U' | 'F' | 'B' | '1' | '2' | '3' | 'P' | 'Q' | 'S' | 'G' | 'T';

/** ชนิดของลาน ผูกกับงานจริงของวันนั้นเป็นหลัก (ตาราง 31 วันใน GDD หัวข้อ 6) */
export type LevelKind =
  | 'lamps' // วันจุดประทีป: แถวโคมยาว ต่อไฟเป็นทอด ๆ
  | 'place' // วันเตรียมงาน: มีโคมในมือให้ตั้งเอง
  | 'cover' // วันต้อนรับพระ: ปูกลีบให้เต็มลาน
  | 'tables' // วันตักบาตร: ไปทีละโต๊ะตามลำดับ
  | 'still'; // วันพักใจ: กลีบน้อย ใช้ความนิ่งแทนการเดิน

export interface LevelDef {
  /** 'd05-2' = วันที่ 5 ลานที่ 2, 's1' = ลานลับของช่วงที่ 1, 'w012' = ลานเดินเล่น, 't1' = ลานแรกก่อนเข้าสู่ระบบ */
  id: string;
  /** 1-31 (ลานลับ/เดินเล่น/ลานแรก = 0) */
  day: number;
  /** ลำดับในวัน 1-3 */
  slot: number;
  kind: LevelKind;
  /** ทุกแถวยาวเท่ากัน กว้างไม่เกิน 6 สูงไม่เกิน 8 */
  rows: readonly string[];
  /** กลีบดอกไม้ในพาน = จำนวนก้าวสูงสุด */
  petals: number;
  /** โคมในมือที่ตั้งเองได้ (ลานชนิด place) */
  spares?: number;
  /** ช่องที่มีหมอกคลุม เห็นเมื่อคนเดินหรือวงแสงเข้าใกล้ */
  mist?: readonly number[];
  /** ช่องที่ซ่อนแสงจิ๋ว (ไม่เกินหนึ่งลานต่อวัน) */
  secret?: number;
  /** ลานเดินเล่น: เปิดให้เล่นตั้งแต่วันที่เท่าไร (เมื่อสิ่งในลานเปิดตัวครบแล้ว) */
  from?: number;
  /** คำตอบตัวอย่างที่ได้ครบ 3 แสง ใช้กับปุ่มช่วยใบ้และเทส */
  solution: PlayInput;
  /** โจทย์แถม: เป้าหมายที่สองบนลานเดิม ขึ้นให้เห็นหลังได้ 3 แสงแล้วเท่านั้น (ไม่มี = ลานนี้ไม่มีโจทย์แถม) */
  side?: SideGoal;
  /** ลานเดินเล่นที่ชวนคิดกว่าลานอื่น หน้าเลือกลานใช้ติดป้าย "ชวนคิด" (ไม่มีรางวัลเพิ่ม ไม่ล็อกอะไร) */
  think?: boolean;
}

/**
 * ชนิดของโจทย์แถม ทุกข้อต้องได้ครบ 3 แสงในรอบเดียวกันด้วย
 * rest        ผีเสื้อหลับอยู่ที่ช่อง cell: ไปให้ถึงโดยไม่ปูกลีบและไม่ตั้งโคมในมือทับช่องนั้น (บัดดี้ด้วย)
 * greet       แวะทักผีเสื้อที่ช่อง cell (บัดดี้แวะแทนได้)
 * wait        ให้ผีเสื้อที่ช่อง cell พักก่อน: โคมบังคับติดครบแล้วจึงเดินเข้าช่องนั้น และต้องเข้า
 * early       แวะทักผีเสื้อที่ช่อง cell ก่อนโคมดวงแรกติด
 * last        เข้าซุ้มจากช่องที่ผีเสื้อเกาะ (ช่องสุดท้ายก่อนถึงซุ้ม)
 * still-first แสงแรกของรอบมาจากการหยุดนิ่ง
 * still-last  โคมบังคับดวงสุดท้ายติดตอนหยุดนิ่ง
 */
export type SideGoalKind = 'rest' | 'greet' | 'wait' | 'early' | 'last' | 'still-first' | 'still-last';

export interface SideGoal {
  kind: SideGoalKind;
  /** ช่องที่ผีเสื้อเกาะ มีเฉพาะ rest, greet, wait, early, last */
  cell?: number;
  /** รอบตัวอย่างที่ทำได้จริง (ตัวตรวจด่านเล่นซ้ำทุกครั้ง) */
  play: PlayInput;
}

/** open = ยังทำได้ · met = ทำแล้ว · broken = รอบนี้พลาดแล้ว ถอยกลับไปก่อนจุดที่พลาดได้ */
export type SideGoalState = 'open' | 'met' | 'broken';

/** สิ่งที่ผู้เล่นทำ = ข้อมูลเดียวที่ส่งให้เซิร์ฟเวอร์ ผลทุกอย่างคำนวณใหม่จากตรงนี้ */
export interface PlayInput {
  /** ช่องที่เดินผ่านตามลำดับ เริ่มที่ S (ขึ้นเรือ = ใส่ทั้งสองท่าเรียงกัน) */
  path: number[];
  /** ลำดับใน path ที่ผู้เล่นหยุดนิ่งจนครบวง */
  stills: number[];
  /** ช่องที่ตั้งโคมในมือ */
  spares: number[];
}

export type StepBlock =
  | 'off-board'
  | 'not-adjacent'
  | 'blocked' // สวน น้ำ โคม
  | 'petal-laid' // ปูกลีบไปแล้ว ไม่เดินทับ
  | 'table-order' // ยังไม่ถึงคิวโต๊ะนี้
  | 'no-petals'
  | 'at-gate';

/** เหตุการณ์ของก้าวล่าสุด ให้ภาพและเสียงเล่นตาม (เรียงตามลำดับที่ควรเล่น) */
export type PlayEvent =
  | { type: 'step'; cell: number; index: number }
  | { type: 'boat'; from: number; to: number }
  | { type: 'buddy-step'; from: number; to: number }
  | { type: 'buddy-wait'; cell: number }
  | { type: 'friend'; cell: number; count: number }
  | { type: 'basket'; cell: number; gained: number }
  | { type: 'table'; cell: number; order: number }
  | { type: 'wave'; cell: number; r2: number }
  /** wave = ลำดับทอด 0 ติดจากต้นทาง 1 ติดต่อจากดวงแรก ... ใช้หน่วงเวลาและไล่โน้ต */
  | { type: 'light'; cell: number; wave: number }
  /** บัวตูมบาน เพราะโคม from ที่อยู่ติดกันเพิ่งติด */
  | { type: 'bloom'; cell: number; from: number }
  /** โคมใหญ่ได้แสงทางแรกแล้ว */
  | { type: 'half-light'; cell: number }
  | { type: 'secret'; cell: number }
  | { type: 'gate'; cell: number };

export interface PlayState {
  /** ช่องที่ไฟติดแล้ว (โคม L, D และโคมในมือ) */
  lit: ReadonlySet<number>;
  /** โคมใหญ่ที่ได้แสงแล้ว 1 ทาง */
  half: ReadonlySet<number>;
  /** บัวตูมที่บานแล้ว */
  blooms: ReadonlySet<number>;
  /** ลานบัวและบัวที่บานแล้ว ซึ่งเคยแผ่วงแสง */
  waved: ReadonlySet<number>;
  /** ช่องที่ปูกลีบแล้ว (ผู้เล่นและบัดดี้) */
  laid: ReadonlySet<number>;
  head: number;
  buddyPath: readonly number[];
  petalsLeft: number;
  friends: number;
  friendCells: readonly number[];
  tablesDone: number;
  /** ช่องที่ยังมีหมอก */
  fog: ReadonlySet<number>;
  secretFound: boolean;
  atGate: boolean;
  /** รัศมีวงแสง (กำลังสอง) ถ้าหยุดที่ลานบัวตอนนี้ */
  waveR2: number;
  /** ช่องพื้นที่ยังไม่ได้ปูกลีบ (ใช้กับลานชนิด cover) */
  uncovered: number;
}

export interface GoalCount {
  done: number;
  total: number;
}

export interface PlayGoals {
  /** โคมบังคับทั้งหมดบนลาน (ไม่นับโคมในมือ) */
  lamps: GoalCount;
  friends: GoalCount;
  tables: GoalCount;
  cover: GoalCount;
}

/** ผลของลาน: 3 แสง แต่ละข้อนับแยกกัน แต่ต้องถึงซุ้มก่อนจึงบันทึกได้ */
export interface PlayResult {
  gate: boolean;
  main: boolean;
  extra: boolean;
  /** 0-3 (0 = ยังไม่ถึงซุ้ม) */
  light: 0 | 1 | 2 | 3;
  petalsLeft: number;
  secretFound: boolean;
  /** ทำโจทย์แถมได้ในรอบที่ได้ 3 แสง (มีเฉพาะผลจาก judge) */
  side?: boolean;
}

/** สีและแสงของลาน ตามช่วงเวลาของงานจริง */
export type DayMood = 'dawn' | 'day' | 'dusk' | 'night';

export type DayElement =
  | 'path' | 'chain' | 'lotus' | 'friend' | 'basket' | 'big-lamp' | 'spare' | 'cover' | 'boat' | 'tables' | 'mist' | 'buddy' | 'bud';

/** วันที่รูปทรงต่างจากวันปกติ: สวนกว้างหลายคำตอบ · ลานจิ๋ว · ลายเดียวสามลาน · หมอกคลุมทั้งลาน */
export type DayShape = 'open' | 'tiny' | 'motif' | 'veil';

export interface DayDef {
  day: number;
  chapter: 1 | 2 | 3 | 4 | 5;
  kind: LevelKind;
  mood: DayMood;
  /** ชื่อสั้นของลานวันนี้ (ไม่เกิน 22 ตัวอักษร) */
  name: string;
  /** ประโยคเดียวบอกว่าวันนี้เล่นต่างจากเมื่อวานอย่างไร */
  twist: string;
  /** สิ่งใหม่ที่เปิดตัววันนี้ (ถ้ามี) */
  introduces?: DayElement;
  /** รูปทรงของวัน (ไม่มี = อุ่นเครื่อง คิด ไขใจ ตามปกติ) */
  shape?: DayShape;
  /** เลขบทใน db/seed-teachings.sql ที่ได้เมื่อพบแสงจิ๋ว */
  teachingId: number;
  /** คำชวน "ส่งแสงออกนอกจอ" ของวันนั้น (คำชวนทำดี ไม่ใช่ข้อเท็จจริงหรือคำสอน) */
  deed: string;
  /** ภารกิจจริงของวันที่คำชวนนี้พาไป = sort_order ใน daily_missions (1 ทักทาย 2 ช่วยจุดรับบุญ 3 เล่าเรื่อง 4 ชวนเพื่อน/นั่งสมาธิ) */
  deedMission: 1 | 2 | 3 | 4;
}
