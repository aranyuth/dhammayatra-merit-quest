/**
 * สัญญาระหว่างแพ็กเกจของ V3: props ของคอมโพเนนต์และหน้าตาของชุดเสียง
 * แพ็กเกจหนึ่งเปลี่ยนไฟล์นี้เองไม่ได้ ถ้าจำเป็นให้เขียนไว้ในรายงาน แล้วให้แพ็กเกจ INT เป็นคนแก้
 */
import type { RankTierKey } from '../types';
import type { ClearResult } from './api';
import type { Hint, Move } from './engine/rules';
import type { CourtState } from './progress';
import type { DayElement, DayMood, LevelDef, PlayInput, StepBlock } from './types';

/** กลุ่มของลานเดินเล่น: สิ่งที่ใหม่ที่สุดในลาน หรือลานที่ติดป้ายชวนคิด */
export type WalkIdea = DayElement | 'think';

export type BoardAction = 'step' | 'still' | 'spare' | 'undo';

/** กระดาน: วาดลาน รับนิ้ว เล่นภาพและเสียงของทุกเหตุการณ์ในลาน ไม่รู้จักคะแนน เซิร์ฟเวอร์ หรือวันที่ */
export interface CourtBoardProps {
  level: LevelDef;
  mood: DayMood;
  play: PlayInput;
  bonusPetals: number;
  tier: RankTierKey;
  sound: CourtSound;
  /** ใบ้ที่กำลังแสดง: กระดานวาดทางเรืองแสงหรือวงชี้ช่องให้ */
  hint: Hint | null;
  /** ช่องที่ตัวสอนกำลังชี้ (นิ้วผีวิ่งตามช่องเหล่านี้) */
  coachCells?: readonly number[];
  /** ระหว่างแสดงผลจบลาน กระดานไม่รับนิ้ว */
  locked: boolean;
  largeText: boolean;
  onPlay: (move: Move, action: BoardAction) => void;
  onBlocked: (reason: StepBlock, cell: number) => void;
}

/** หน้าจอเล่น 1 ลาน: เป้าหมาย กลีบ ปุ่มถอย/ใบ้ ตัวสอน แผ่นผล และคำชวนทำจริง */
export interface CourtScreenProps {
  level: LevelDef;
  /** ลานเดินเล่นรอบสองที่กลับซ้ายขวา */
  mirrored?: boolean;
  /** null = ยังไม่เข้าสู่ระบบ (เล่นได้เฉพาะ t1 เก็บผลไว้ในเครื่อง) */
  volunteerId: string | null;
  state: CourtState | null;
  tier: RankTierKey;
  sound: CourtSound;
  muted: boolean;
  onToggleMute: () => void;
  largeText: boolean;
  onClose: () => void;
  /**
   * บันทึกผลสำเร็จ (หรือเข้าคิวรอส่ง) ให้แอปอัปเดตดวงบุญและ CourtState
   * queued = true: ยังไม่ถึงเซิร์ฟเวอร์ ใช้ได้เฉพาะ record ห้ามเอา totalMerit ไปทับดวงบุญ
   */
  onCleared: (res: ClearResult) => void;
  /** ลานถัดไปของวัน, ลานเดินเล่นถัดไป หรือ null ถ้าไม่มี */
  next: {
    label: string;
    go: () => void;
    /** ปุ่มนี้พาไปฉากวันที่ 31 */
    finale?: boolean;
    /** ทางเลือกที่สองใต้ปุ่มหลัก: ซองเพิ่งเปิดได้แต่วันที่ 31 ยังมีลานมืดอยู่ หรือลานเดินเล่นแบบเดียวกันอีกลาน */
    also?: { label: string; go: () => void };
  } | null;
  /** เปิดภารกิจจริงของวัน */
  onDeed: ((day: number, missionOrder: number) => void) | null;
}

/** แท็บ "ลานแสง": ภาพแห่งแสง แถบวัน สามลานของวัน ลานลับ เดินเล่น สมุดแสงจิ๋ว */
export interface CourtHubProps {
  state: CourtState;
  /** เจ้าของหน้า ใช้แยกความจำว่าใครเห็นจุดไหนติดแล้ว (หลายคนใช้เครื่องเดียวกัน) */
  volunteerId: string;
  /** ยศปัจจุบัน น้องหมีบนลานที่จัดให้เพื่อนใส่ชุดตามยศ */
  tier?: RankTierKey;
  largeText: boolean;
  sound: CourtSound;
  /** วันที่เลือกอยู่ */
  day: number;
  onDay: (day: number) => void;
  onPlay: (levelId: string) => void;
  /** idea = เดินเฉพาะกลุ่มนี้ต่อไปเรื่อย ๆ · null = กลุ่มไหนก็ได้ · ไม่ส่ง = ตามที่เลือกไว้ล่าสุด */
  onWalk: (idea?: WalkIdea | null) => void;
  onDeed: (day: number, missionOrder: number) => void;
  /** ความดีข้อที่ชวนของวันนั้นบันทึกแล้ว (ไม่ส่ง = ดูจากจำนวนภารกิจ) */
  deedDone?: (day: number) => boolean;
  onFinale: () => void;
  /** เลิกใช้: คำสอนอ่านได้ในสมุดแสงจิ๋วเฉพาะที่พบแล้ว */
  onAllTeachings?: () => void;
}

/** การ์ดเล็กบนสุดของแท็บเส้นทาง: "ลานแสงวันนี้" กดแล้วเข้าเล่นทันที */
export interface CourtTodayCardProps {
  state: CourtState;
  onPlay: (levelId: string) => void;
  onHub: () => void;
}

/** ฉากจบวันที่ 31: กดค้างเพื่อจุดโคมทุกดวงที่สะสมมาทั้งเดือน */
export interface CourtFinaleProps {
  state: CourtState;
  /** น้องหมีในฉากใส่ชุดตามยศของผู้เล่น */
  tier: RankTierKey;
  largeText: boolean;
  sound: CourtSound;
  /** ไปเขียนความปลื้ม */
  onDone: () => void;
  /** ออกโดยไม่ไปหน้าเขียนความปลื้ม */
  onClose: () => void;
}

/** แถบโหมดทดลอง แสดงเฉพาะเมื่อ CourtState.lab เป็น true */
export interface LabBarProps {
  day: number;
  onDay: (day: number) => void;
}

/** ชุดเสียงสังเคราะห์ด้วย WebAudio ทุกฟังก์ชันเรียกได้เสมอ แม้ปิดเสียงหรือเบราว์เซอร์ไม่รองรับ */
export interface CourtSound {
  setMuted: (muted: boolean) => void;
  /** แผ่นเสียงพื้นหลังของลาน หนาขึ้นตามสัดส่วนโคมที่ติด 0-1 (null = หยุด) */
  ambience: (mood: DayMood | null, litRatio?: number) => void;
  /** index = จังหวะก้าวต่อเนื่อง เริ่ม 0 */
  step: (index: number) => void;
  /** โคมติด: order = ลำดับดวงในทอดเดียวกัน ไล่โน้ตขึ้นทีละขั้น; delayMs = หน่วงให้ตรงกับภาพ */
  light: (order: number, delayMs: number) => void;
  bigLight: (delayMs: number) => void;
  friend: (count: number) => void;
  basket: () => void;
  table: (order: number) => void;
  boat: () => void;
  spare: () => void;
  undo: () => void;
  blocked: () => void;
  /** เริ่มวงหายใจ คืนฟังก์ชันหยุดเมื่อปล่อยนิ้ว; seconds = เวลาที่เหลือจนครบวง (เสียงไล่ขึ้นตามนี้) */
  holdStart: (seconds?: number) => () => void;
  /** lamps = จำนวนโคมที่คลื่นนี้จะจุด (มีแล้วโคมเป็นคนเล่นทำนองเอง คลื่นไม่เล่นซ้อน) */
  wave: (r2: number, lamps?: number) => void;
  spark: () => void;
  /** จบลาน: ทำนองตามจำนวนแสง */
  finish: (light: 1 | 2 | 3) => void;
  /** สั่นเบา ๆ (ms) ไม่สั่นเมื่อปิดเสียงหรือเครื่องไม่รองรับ ห้ามให้อะไรขึ้นกับการสั่น เพราะ iPhone ไม่มี */
  buzz?: (ms: number) => void;
}
