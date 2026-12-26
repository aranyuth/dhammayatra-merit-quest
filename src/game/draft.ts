/**
 * สิ่งที่ผู้เล่นค้างไว้ในเครื่องนี้: ลานที่เล่นค้าง และความดีที่ตั้งใจจะไปทำ
 * แยกตามคน (หลายคนใช้เครื่องเดียวกันได้) อ่านไม่ได้หรือข้อมูลเสียถือว่าไม่มี ห้ามทำให้หน้าเล่นล้ม
 */
import { thaiDate } from './api.ts';
import { judge } from './engine/rules.ts';
import type { LevelDef, PlayInput } from './types.ts';

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // เก็บไม่ได้ก็ยังเล่นต่อได้
  }
}

/* ---------- ลานที่เล่นค้าง ---------- */

const DRAFT_KEY = 'dhammayatra_court_draft_v1';
const DRAFT_MAX = 5;
const DRAFT_LIFE_MS = 48 * 3600_000;

interface Draft {
  /** คน:ลาน (ลานกลับซ้ายขวานับแยก) */
  key: string;
  play: PlayInput;
  at: number;
}

const draftKey = (volunteerId: string, level: LevelDef, mirrored: boolean) => `${volunteerId}:${level.id}${mirrored ? ':m' : ''}`;

const cells = (v: unknown): v is number[] => Array.isArray(v) && v.length <= 80 && v.every((n) => Number.isInteger(n) && n >= 0);

function drafts(now: number): Draft[] {
  const list = read(DRAFT_KEY);
  if (!Array.isArray(list)) return [];
  return list.filter((d): d is Draft => typeof d?.key === 'string' && typeof d.at === 'number' && now - d.at < DRAFT_LIFE_MS && !!d.play);
}

/** เส้นทางที่ค้างไว้ คืน null ถ้าไม่มี หมดอายุ หรือลานนั้นเปลี่ยนไปจนเดินตามเดิมไม่ได้แล้ว */
export function readDraft(volunteerId: string, level: LevelDef, mirrored: boolean, bonusPetals: number, now = Date.now()): PlayInput | null {
  const key = draftKey(volunteerId, level, mirrored);
  const play = drafts(now).find((d) => d.key === key)?.play;
  if (!play || !cells(play.path) || !cells(play.stills) || !cells(play.spares)) return null;
  const clean = { path: play.path, stills: play.stills, spares: play.spares };
  try {
    const judged = judge(level, clean, bonusPetals);
    return judged.ok && !judged.result.gate ? clean : null;
  } catch {
    return null;
  }
}

/** play = null ลบทิ้ง (เริ่มใหม่ หรือถึงซุ้มแล้ว) */
export function saveDraft(volunteerId: string, level: LevelDef, mirrored: boolean, play: PlayInput | null, now = Date.now()): void {
  const key = draftKey(volunteerId, level, mirrored);
  const old = drafts(now);
  const rest = old.filter((d) => d.key !== key);
  if (!play && rest.length === old.length) return;
  if (play) rest.push({ key, play, at: now });
  write(DRAFT_KEY, rest.length ? rest.slice(-DRAFT_MAX) : null);
}

/* ---------- ความดีที่ตั้งใจไว้ ---------- */

const pledgeKey = (volunteerId: string) => `dhammayatra_court_pledge_v1:${volunteerId}`;
/** เว้นช่วงให้ได้ไปทำก่อน แล้วค่อยถาม */
export const PLEDGE_WAIT_MS = 30 * 60_000;

export interface Pledge {
  day: number;
  /** sort_order ของภารกิจ */
  order: number;
  at: number;
  /** กด "ยังก่อน" แล้ว: ไม่ถามอีกในวันนี้ (วันตามเวลาไทย) */
  quietOn?: string;
}

export function readPledge(volunteerId: string): Pledge | null {
  const p = read(pledgeKey(volunteerId)) as Pledge | null;
  return p && Number.isInteger(p.day) && p.day >= 1 && p.day <= 31 && Number.isInteger(p.order) && typeof p.at === 'number' ? p : null;
}

export const writePledge = (volunteerId: string, pledge: Pledge | null): void => write(pledgeKey(volunteerId), pledge);

/** ถึงเวลาถามเบา ๆ หรือยัง */
export const pledgeDue = (p: Pledge, now = Date.now()): boolean => now - p.at >= PLEDGE_WAIT_MS && p.quietOn !== thaiDate(now);
