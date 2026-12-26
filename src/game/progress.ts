/**
 * ความคืบหน้า รางวัล และการปลดล็อกของลานแสง: ฟังก์ชันล้วน ใช้ร่วมกันทั้งหน้าเว็บและเซิร์ฟเวอร์
 * เซิร์ฟเวอร์เป็นผู้ตัดสินเสมอ หน้าเว็บใช้คำนวณล่วงหน้าเพื่อแสดงผลเท่านั้น
 */
import type { LevelDef, PlayInput, PlayResult, SideGoal, SideGoalKind } from './types.ts';
import { CHAPTERS, type ChapterDef } from './content/days.ts';
import { LEVELS } from './content/levels.ts';
import { CHECKIN_PETALS, judge } from './engine/rules.ts';

/** ดวงบุญต่อ 1 แสงใหม่ และต่อแสงจิ๋วที่พบ: วันละไม่เกิน 20 เท่าเพดานมินิเกมเดิม */
export const POINTS_PER_LIGHT = 2;
export const POINTS_PER_SPARK = 2;

export interface CourtRecord {
  levelId: string;
  light: 0 | 1 | 2 | 3;
  /** พบแสงจิ๋วของลานนี้แล้ว */
  spark: boolean;
  /** กลีบที่เหลือมากที่สุดในรอบที่ได้ 3 แสง ไม่นับกลีบแถม (-1 = ยังไม่เคยได้ 3 แสง) */
  petalsLeft: number;
  /** ทำโจทย์แถมของลานนี้ได้แล้ว (ไม่มี = เซิร์ฟเวอร์รุ่นก่อน นับเป็นยังไม่ได้) */
  side?: boolean;
}

export interface DayDeeds {
  checkin: boolean;
  /** ภารกิจจริงของวันที่ทำแล้ว 0-4 */
  missions: number;
}

/** GET /api/court/state */
export interface CourtState {
  /** เปิดเล่นได้ถึงวันที่เท่าไร 1-31 (วันที่ผ่านแล้วเล่นย้อนหลังได้เสมอ) */
  openThrough: number;
  /** เซิร์ฟเวอร์เปิดโหมดทดลอง (GAME_LAB=on) */
  lab: boolean;
  records: CourtRecord[];
  /** ความดีจริงของแต่ละวัน จากเช็กอินและภารกิจ (มีเฉพาะวันที่ทำแล้ว) */
  deeds: Record<number, DayDeeds>;
  /** แสงที่ทุกคนจุดในลานแสงรวมกัน (นับจากฐานข้อมูลจริง) */
  togetherLights: number;
  /** จำนวนเพื่อนร่วมทาง (ไม่นับตัวเอง) ที่ทำความดีจริงของแต่ละวัน มีเฉพาะวันที่มากกว่า 0 (ไม่มี = เซิร์ฟเวอร์รุ่นก่อน) */
  friendsByDay?: Record<number, number>;
  /** เพื่อนร่วมทางทั้งหมดที่ทำความดีจริงแล้ว นับคนละครั้งเดียว ไม่นับตัวเอง */
  friendsTotal?: number;
}

/** POST /api/court/clear */
export interface ClearRequest {
  volunteerId: string;
  levelId: string;
  play: PlayInput;
}

export interface ClearResponse {
  ok: true;
  record: CourtRecord;
  before: CourtRecord | null;
  /** ดวงบุญที่ได้ครั้งนี้ */
  earned: number;
  /** ดวงบุญรวมใหม่ */
  totalMerit: number;
  /** สวิตช์จากผู้จัดงาน ปิดลานแสงแล้วผลที่เดินจบก็ยังบันทึก */
  features?: import('../types.ts').GameStateResponse['features'];
}

const byId = new Map(LEVELS.map((l) => [l.id, l]));
export const levelById = (id: string): LevelDef | undefined => byId.get(id);
export const levelsOfDay = (day: number): LevelDef[] => LEVELS.filter((l) => l.day === day);
export const secretLevelOf = (chapter: ChapterDef): LevelDef => byId.get(`s${chapter.chapter}`)!;
export const FIRST_LEVEL = byId.get('t1')!;

export const recordOf = (records: readonly CourtRecord[], levelId: string): CourtRecord | undefined =>
  records.find((r) => r.levelId === levelId);

export function sparksInChapter(records: readonly CourtRecord[], chapter: ChapterDef): number {
  return records.filter((r) => r.spark && (byId.get(r.levelId)?.day ?? 0) >= chapter.from && (byId.get(r.levelId)?.day ?? 0) <= chapter.to).length;
}

export function isOpen(level: LevelDef, openThrough: number, records: readonly CourtRecord[]): boolean {
  if (level.id === 't1') return true;
  if (level.day > 0) return level.day <= openThrough;
  if (level.id.startsWith('w')) return (level.from ?? 31) <= openThrough;
  const chapter = CHAPTERS.find((c) => level.id === `s${c.chapter}`);
  return !!chapter && chapter.from <= openThrough && sparksInChapter(records, chapter) >= chapter.sparksNeeded;
}

/** กลีบแถมจากการเช็กอินจริงของวันนั้น */
export const bonusPetalsFor = (level: LevelDef, deeds: Record<number, DayDeeds>): number =>
  level.day > 0 && deeds[level.day]?.checkin ? CHECKIN_PETALS : 0;

export interface Award {
  key: string;
  points: number;
}

/** รวมผลใหม่กับของเดิม: เก็บค่าที่ดีที่สุดแยกกันทุกช่อง ไม่มีอะไรลดลง */
export function mergeRecord(
  level: LevelDef,
  before: CourtRecord | null | undefined,
  result: PlayResult,
  bonusPetals: number,
): { record: CourtRecord; awards: Award[] } {
  const oldLight = before?.light ?? 0;
  const net = result.light === 3 ? Math.max(0, result.petalsLeft - bonusPetals) : -1;
  const record: CourtRecord = {
    levelId: level.id,
    light: Math.max(oldLight, result.light) as CourtRecord['light'],
    spark: (before?.spark ?? false) || result.secretFound,
    petalsLeft: Math.max(before?.petalsLeft ?? -1, net),
    // นับเมื่อได้เห็นโจทย์แล้วเท่านั้น (เคยได้ 3 แสงก่อนรอบนี้) ถ้าทางแรกตรงโจทย์พอดี โจทย์ยังรออยู่ให้ลองตอนรู้ตัว
    // ไม่มีดวงบุญ จึงไม่อยู่ใน awards
    side: (before?.side ?? false) || (oldLight === 3 && (result.side ?? false)),
  };
  const awards: Award[] = [];
  const paid = level.day > 0 || level.id.startsWith('s');
  if (paid) {
    for (let n = oldLight + 1; n <= record.light; n += 1) awards.push({ key: `court:${level.id}:${n}`, points: POINTS_PER_LIGHT });
    if (record.spark && !before?.spark) awards.push({ key: `court:${level.id}:spark`, points: POINTS_PER_SPARK });
  }
  return { record, awards };
}

/**
 * กลีบที่เหลือของคำตอบที่สั้นที่สุด: ได้เท่านี้หรือมากกว่า = เครื่องหมาย "ก้าวเบา"
 * ลานปูกลีบต้องเดินครบทุกช่องอยู่แล้ว ทางสั้นจึงไม่มีความหมาย (Infinity = ลานนี้ไม่มีเครื่องหมาย)
 */
export function lightFootTarget(level: LevelDef): number {
  if (level.kind === 'cover') return Infinity;
  const res = judge(level, level.solution);
  return res.ok ? res.result.petalsLeft : 0;
}

/** null = ลานนี้ไม่มีเรื่องก้าวเบา (ปูกลีบ) หรือยังไม่ได้ 3 แสง · 'more' = มีทางที่ได้ 3 แสงและใช้กลีบน้อยกว่านี้จริง */
export function lightFootOf(level: LevelDef, result: { light: number; petalsLeft: number }, bonusPetals: number): 'done' | 'more' | null {
  const target = lightFootTarget(level);
  if (result.light < 3 || !Number.isFinite(target)) return null;
  return result.petalsLeft - bonusPetals >= target ? 'done' : 'more';
}

/** ประโยคของโจทย์แถม: หนึ่งบรรทัด อ่านแล้วทำได้เลย */
export const SIDE_GOAL_TEXT: Record<SideGoalKind, string> = {
  rest: 'ผีเสื้อกำลังพัก ลองเดินอ้อมให้หน่อย',
  greet: 'แวะทักผีเสื้อระหว่างทาง',
  wait: 'โคมติดครบแล้ว ค่อยแวะหาผีเสื้อ',
  early: 'ทักผีเสื้อก่อนจุดโคมดวงแรก',
  last: 'เข้าซุ้มจากช่องที่ผีเสื้อเกาะ',
  'still-first': 'ให้แสงแรกมาจากการหยุดนิ่ง',
  'still-last': 'ให้โคมดวงสุดท้ายติดตอนหยุดนิ่ง',
};

export interface SideGoalView {
  kind: SideGoalKind;
  text: string;
  /** ช่องที่ผีเสื้อเกาะ (undefined = โจทย์นี้ไม่มีผีเสื้อ) */
  cell?: number;
  done: boolean;
}

/** โจทย์แถมที่ให้ผู้เล่นเห็นตอนนี้ คืน null ถ้าลานนี้ไม่มี หรือยังไม่ได้ 3 แสง */
export function sideGoalOf(level: LevelDef, record: CourtRecord | null | undefined): SideGoalView | null {
  const goal: SideGoal | undefined = level.side;
  if (!goal || record?.light !== 3) return null;
  return { kind: goal.kind, text: SIDE_GOAL_TEXT[goal.kind], cell: goal.cell, done: record.side ?? false };
}

/** รอบนี้ทำโจทย์แถมได้จริง: ได้ครบ 3 แสงและตรงเงื่อนไขในรอบเดียวกัน */
export function sideGoalDone(level: LevelDef, play: PlayInput, bonusPetals = 0): boolean {
  const res = judge(level, play, bonusPetals);
  return res.ok && res.result.side === true;
}

/** ระหว่างเล่น: open ยังทำได้ · met ทำแล้ว (ไปให้ถึงซุ้มครบ 3 แสงต่อ) · broken พลาดแล้ว ถอยได้ */
export { sideGoalState } from './engine/rules.ts';

export interface DayProgress {
  light: number;
  /** เต็ม 9 */
  total: number;
  spark: boolean;
}

export function dayProgress(records: readonly CourtRecord[], day: number): DayProgress {
  const levels = levelsOfDay(day);
  const mine = levels.map((l) => recordOf(records, l.id));
  return {
    light: mine.reduce((s, r) => s + (r?.light ?? 0), 0),
    total: levels.length * 3,
    spark: mine.some((r) => r?.spark),
  };
}

/** ลานเดินเล่นที่เปิดแล้ว ลานที่เพิ่งเปิดมาก่อน จะได้เจอของใหม่ของช่วงนี้ ไม่ใช่ลานวันแรก ๆ */
export const openWalks = (openThrough: number): LevelDef[] =>
  LEVELS.filter((l) => l.id.startsWith('w') && (l.from ?? 31) <= openThrough).sort((a, b) => (b.from ?? 0) - (a.from ?? 0));

/** ลานเดินเล่นลานถัดไป: ลานที่ยังไม่เคยได้ 3 แสงก่อน ครบแล้ววนใหม่แบบกลับซ้ายขวา */
export function nextWalk(records: readonly CourtRecord[], openThrough: number, played: number): { level: LevelDef; mirrored: boolean } {
  const open = openWalks(openThrough);
  const fresh = open.filter((l) => (recordOf(records, l.id)?.light ?? 0) < 3);
  if (fresh.length > 0) return { level: fresh[played % fresh.length], mirrored: false };
  return { level: open[played % open.length], mirrored: true };
}
