/** ค่าที่หน้าหลักคำนวณจาก CourtState: ฟังก์ชันล้วน ไม่มีกติกาเกมที่นี่ */
import { CHAPTERS, dayDef, type ChapterDef } from '../content/days';
import type { WalkIdea } from '../contracts';
import { dayProgress, levelsOfDay, recordOf, type CourtState } from '../progress';
import type { DayElement, LevelDef, LevelKind } from '../types';
import { GOLD_PER_DAY, pictureOf, POINTS_PER_DAY, type PicturePoint } from './pictures';

export const LAST_DAY = 31;

export interface DayLit {
  small: number;
  gold: number;
  spark: number;
}

export function litOfDay(state: CourtState, day: number): DayLit {
  const p = dayProgress(state.records, day);
  const deeds = state.deeds[day];
  return { small: p.light, gold: (deeds?.checkin ? 1 : 0) + Math.min(4, deeds?.missions ?? 0), spark: p.spark ? 1 : 0 };
}

export const isLit = (p: PicturePoint, lit: DayLit): boolean => p.n < lit[p.kind];

/** ผ่านครบทั้งสามลานของวัน (ลานละอย่างน้อย 1 แสง) */
export const dayDone = (state: CourtState, day: number): boolean => levelsOfDay(day).every((l) => (recordOf(state.records, l.id)?.light ?? 0) > 0);

/** จุดทองที่เรายังไม่มี แต่วันนั้นมีเพื่อนร่วมทางทำความดีจริง (นับจากฐานข้อมูล ไม่มีเพื่อน = ไม่มีจุด) */
export const friendFlags = (state: CourtState, chapter: number): boolean[] =>
  pictureOf(chapter).points.map((p) => p.kind === 'gold' && !isLit(p, litOfDay(state, p.day)) && (state.friendsByDay?.[p.day] ?? 0) > 0);

export interface PictureProgress {
  /** จุดของเราเองที่ติดแล้ว ทุกชนิด */
  lit: number;
  gold: number;
  /** รูปชัดพอจะบอกชื่อ: เส้นทองถึงครึ่ง */
  named: boolean;
  /** เห็นเค้าโครงแล้ว แต่เส้นทองยังไม่ถึงครึ่ง จึงยังไม่บอกชื่อ */
  hinted: boolean;
  /** ความชัดของเค้าโครง: เริ่มเห็นเมื่อติดราวหนึ่งในหก แล้วค่อย ๆ ถึง 1 เมื่อครบทุกจุด (null = ยังไม่เห็น) */
  clarity: number | null;
  /** ติดแล้วไม่ถึง 15%: ท้องฟ้ายังโล่ง */
  bare: boolean;
  /** ช่วงที่ผ่านไปแล้วมีเส้นของเพื่อนร่วมทางช่วยต่อ */
  friends: boolean;
}

/** สองวันแรกของช่วงก็พอให้เห็นว่าเป็นรูปอะไรสักอย่าง */
const SKETCH_FROM = 0.16;

export function pictureProgress(state: CourtState, chapter: ChapterDef): PictureProgress {
  let lit = 0;
  let gold = 0;
  for (let d = chapter.from; d <= chapter.to; d += 1) {
    const l = litOfDay(state, d);
    lit += l.small + l.gold + l.spark;
    gold += l.gold;
  }
  const days = chapter.to - chapter.from + 1;
  const total = days * POINTS_PER_DAY;
  const shared = chapter.to < state.openThrough ? friendFlags(state, chapter.chapter).filter(Boolean).length : 0;
  // เส้นของเพื่อนที่วาดอยู่ก็ทำให้เห็นรูปชัดเหมือนกัน
  const named = (gold + shared) * 2 >= days * GOLD_PER_DAY;
  const share = lit / total;
  const clarity = share >= SKETCH_FROM ? (share - SKETCH_FROM) / (1 - SKETCH_FROM) : null;
  return { lit, gold, named, hinted: !named && clarity !== null, clarity, bare: shared === 0 && lit < total * 0.15, friends: shared > 0 };
}

export const litFlags = (state: CourtState, chapter: number): boolean[] =>
  pictureOf(chapter).points.map((p) => isLit(p, litOfDay(state, p.day)));

export const lightTotal = (state: CourtState): number => state.records.reduce((s, r) => s + r.light, 0);
export const deedTotal = (state: CourtState): number =>
  Object.values(state.deeds).reduce((s, d) => s + (d.checkin ? 1 : 0) + d.missions, 0);

/** ลานที่ควรเล่นต่อของวัน: ที่ยังไม่เคยเล่นก่อน แล้วจึงที่ยังไม่ครบ 3 แสง (null = ครบแล้ว) */
export function nextOfDay(state: CourtState, day: number): LevelDef | null {
  const levels = levelsOfDay(day);
  const light = (l: LevelDef) => recordOf(state.records, l.id)?.light ?? 0;
  return levels.find((l) => light(l) === 0) ?? levels.find((l) => light(l) < 3) ?? null;
}

export const finaleReady = (state: CourtState): boolean =>
  state.openThrough >= LAST_DAY && levelsOfDay(LAST_DAY).some((l) => (recordOf(state.records, l.id)?.light ?? 0) > 0);

export interface BookSlot {
  key: string;
  day: number;
  chapter: number;
  secret: boolean;
  found: boolean;
  teachingId: number;
}

/** สมุดแสงจิ๋ว 36 ช่อง: 31 วัน และลานลับ 1 ลานต่อช่วง */
export function bookSlots(state: CourtState): BookSlot[] {
  return CHAPTERS.flatMap((c) => [
    ...Array.from({ length: c.to - c.from + 1 }, (_, i): BookSlot => {
      const day = c.from + i;
      return { key: `d${day}`, day, chapter: c.chapter, secret: false, found: dayProgress(state.records, day).spark, teachingId: dayDef(day).teachingId };
    }),
    {
      key: `s${c.chapter}`,
      day: 0,
      chapter: c.chapter,
      secret: true,
      found: (recordOf(state.records, `s${c.chapter}`)?.light ?? 0) > 0,
      teachingId: c.teachingId,
    },
  ]);
}

/** ครึ่งแรกของประโยค ตัดที่ช่องว่างใกล้กลาง ถ้าไม่มีให้ตัดที่ขอบคำ */
export function firstHalf(text: string): string {
  const spaces = [...text.matchAll(/ /g)].map((m) => m.index).filter((i) => i > text.length * 0.25 && i < text.length * 0.65);
  if (spaces.length > 0) return `${text.slice(0, spaces[spaces.length - 1])} …`;
  const half = text.length * 0.5;
  if (typeof Intl.Segmenter !== 'function') return '…';
  let cut = 0;
  for (const s of new Intl.Segmenter('th', { granularity: 'word' }).segment(text)) if (s.index <= half) cut = s.index;
  return `${text.slice(0, cut).trim()} …`;
}

export const ELEMENT_NAME: Record<DayElement, string> = {
  path: 'ทางเดิน',
  chain: 'โคมต่อกัน',
  lotus: 'ลานบัว',
  friend: 'เพื่อนร่วมทาง',
  basket: 'พานดอกไม้',
  'big-lamp': 'โคมใหญ่',
  spare: 'โคมในมือ',
  cover: 'ปูกลีบเต็มลาน',
  boat: 'เรือข้ามฝั่ง',
  tables: 'โต๊ะบุญ',
  mist: 'หมอก',
  buddy: 'บัดดี้',
  bud: 'บัวตูม',
};

export const WALK_NAME: Record<WalkIdea, string> = { ...ELEMENT_NAME, think: 'ชวนคิด' };

export const KIND_SHAPE: Record<LevelKind, DayElement> = { lamps: 'chain', place: 'spare', cover: 'cover', tables: 'tables', still: 'lotus' };

const seenKey = (volunteerId: string) => `dhammayatra_court_hub_seen_v1:${volunteerId}`;

const photoKey = (volunteerId: string) => `dhammayatra_court_photo_seen_v1:${volunteerId}`;

function readMap<T>(key: string): Record<number, T> {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? '{}') as Record<number, T>) ?? {};
  } catch {
    return {};
  }
}

/** จำนวนจุดต่อวันที่เคยเห็นติดแล้ว ใช้หาว่าจุดไหนเพิ่งได้มาตั้งแต่ครั้งล่าสุด */
export const readSeen = (volunteerId: string): Record<number, DayLit> => readMap(seenKey(volunteerId));

/** ภาพถ่ายของวัน: ส่วนที่เคยเห็นสว่างแล้ว เก็บเป็นบิตต่อลาน (1, 2, 4) */
export const readPhotoSeen = (volunteerId: string, day: number): number => Number(readMap<number>(photoKey(volunteerId))[day]) || 0;

export function writePhotoSeen(volunteerId: string, day: number, parts: number): void {
  try {
    localStorage.setItem(photoKey(volunteerId), JSON.stringify({ ...readMap<number>(photoKey(volunteerId)), [day]: parts }));
  } catch {
    /* โหมดส่วนตัว: แค่เห็นภาพค่อย ๆ สว่างซ้ำครั้งหน้า */
  }
}

export function writeSeen(volunteerId: string, state: CourtState, chapter: ChapterDef): void {
  try {
    const seen = readSeen(volunteerId);
    for (let d = chapter.from; d <= chapter.to; d += 1) seen[d] = litOfDay(state, d);
    localStorage.setItem(seenKey(volunteerId), JSON.stringify(seen));
  } catch {
    /* โหมดส่วนตัว: แค่เล่นภาพติดซ้ำครั้งหน้า */
  }
}

export const prefersReduced = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
