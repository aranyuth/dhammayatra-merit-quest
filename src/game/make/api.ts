/** คุยกับเซิร์ฟเวอร์เรื่องลานจากเพื่อน และของที่เก็บในเครื่อง (ร่างลาน ผลเดินที่ยังส่งไม่ถึง) */
import type { PlayInput } from '../types';
import { FLOWERS, MAKE_H, MAKE_W, type Flower, type FlowerCount } from './court';

export interface ShareState {
  open: boolean;
  /** ลานจากเพื่อนที่เดินได้ตอนนี้ 0-3 */
  waiting: number;
  /** ยังไม่มีใครให้ลานเลย */
  none: boolean;
  /** เจ้าของงานพักการให้ลานไว้: ข้อความที่แสดงแทน */
  paused?: string;
}

/** ลานที่ให้ไปแล้ว เปิดดูได้จากเครื่องที่ใช้จัดเท่านั้น (มีใบรับ) */
export interface GivenCourt {
  receipt: string;
  /** ให้ไปวันนี้ */
  today: boolean;
  rows: string[];
  veil: boolean;
  walks: number;
  sadhus: number;
  flowers: FlowerCount;
  /** ช่องที่เพื่อนเดินบ่อย 0-3 (null = ยังเดินไม่ครบ 3 คน) */
  glow: number[] | null;
  /** ทีมงานพักลานนี้ไว้ */
  hidden: boolean;
  /** ที่เพิ่มขึ้นตั้งแต่เปิดดูครั้งก่อน */
  fresh: { walks: number; sadhus: number; flowers: number };
}

export interface FriendCourtData {
  id: string;
  rows: string[];
  petals: number;
  veil: boolean;
  solution: PlayInput;
}

const TIMEOUT_MS = 10_000;
const signal = () => (typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(TIMEOUT_MS) : undefined);

/** status 0 = ติดต่อเซิร์ฟเวอร์ไม่ได้ (ลองใหม่ได้) */
export class ShareError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(url: string, body?: unknown): Promise<T> {
  let res: Response;
  let data: (T & { error?: string }) | null;
  try {
    res = await fetch(url, body === undefined
      ? { signal: signal() }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: signal() });
    data = await res.json();
  } catch {
    throw new ShareError(0, 'ยังติดต่อไม่ได้ ลองอีกครั้งนะ');
  }
  if (!res.ok || !data) throw new ShareError(res.status >= 500 ? 0 : res.status, data?.error ?? 'ยังทำไม่สำเร็จ ลองอีกครั้งนะ');
  return data;
}

export const fetchShare = (volunteerId: string, labDay?: number) =>
  call<ShareState>(`/api/court/share?volunteerId=${encodeURIComponent(volunteerId)}${labDay ? `&labDay=${labDay}` : ''}`);
export const drawCourts = (volunteerId: string, labDay?: number) =>
  call<{ courts: FriendCourtData[] }>('/api/court/share/draw', { volunteerId, labDay }).then((r) => r.courts);
export const skipCourt = (volunteerId: string, courtId: string) => call<{ ok: true }>('/api/court/share/skip', { volunteerId, courtId });

/* ---------- เก็บในเครื่อง แยกตามคน ---------- */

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
    // เก็บไม่ได้ก็ยังจัดลานต่อได้
  }
}

export interface MakeDraft {
  rows: string[];
  /** หมอกคลุมทั้งลาน */
  veil: boolean;
  /** ทางที่คนจัดเดินเองได้ครบแล้ว (แก้ลานเมื่อไรต้องเดินใหม่) */
  proof: PlayInput | null;
  /** ใบรับที่เคยส่งไปแล้วแต่ไม่ได้คำตอบ ส่งซ้ำใบเดิมจึงไม่กลายเป็นสองลาน */
  receipt?: string;
}

const draftKey = (volunteerId: string) => `dhammayatra_make_draft_v1:${volunteerId}`;

export function readMakeDraft(volunteerId: string): MakeDraft | null {
  const d = read(draftKey(volunteerId)) as Partial<MakeDraft> | null;
  if (!Array.isArray(d?.rows) || d.rows.length !== MAKE_H) return null;
  if (!d.rows.every((r) => typeof r === 'string' && new RegExp(`^[.#~LOFBDUTP123SG]{${MAKE_W}}$`).test(r))) return null;
  const cells = d.rows.join('');
  if (cells.split('S').length !== 2 || cells.split('G').length !== 2) return null;
  return { rows: d.rows, veil: d.veil === true, ...(typeof d.receipt === 'string' ? { receipt: d.receipt } : {}), proof: d.proof && Array.isArray(d.proof.path) && Array.isArray(d.proof.stills) ? d.proof : null };
}

export const saveMakeDraft = (volunteerId: string, draft: MakeDraft | null): void => write(draftKey(volunteerId), draft);

/* ---------- ใบรับของลานที่ให้ไป และยอดที่เห็นแล้ว ---------- */

interface Slip {
  receipt: string;
  seen: { walks: number; sadhus: number; flowers: number };
}

const SLIPS_MAX = 40;
const slipKey = (volunteerId: string) => `dhammayatra_make_receipts_v1:${volunteerId}`;
const readSlips = (volunteerId: string): Slip[] => {
  const list = read(slipKey(volunteerId));
  return Array.isArray(list) ? list.filter((x): x is Slip => !!x && typeof x.receipt === 'string' && !!x.seen) : [];
};
const writeSlips = (volunteerId: string, list: Slip[]) => write(slipKey(volunteerId), list.length ? list.slice(-SLIPS_MAX) : null);
const newReceipt = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
const flowerTotal = (count: FlowerCount) => FLOWERS.reduce((n, f) => n + count[f], 0);

/** ให้ลาน: เก็บใบรับลงเครื่องก่อนส่ง คำตอบหายกลางทางก็ยังตามดูลานได้ */
export async function giveCourt(volunteerId: string, draft: MakeDraft, labDay?: number): Promise<void> {
  const receipt = draft.receipt ?? newReceipt();
  saveMakeDraft(volunteerId, { ...draft, receipt });
  const others = readSlips(volunteerId).filter((x) => x.receipt !== receipt);
  writeSlips(volunteerId, [...others, { receipt, seen: { walks: 0, sadhus: 0, flowers: 0 } }]);
  try {
    await call('/api/court/share', { volunteerId, rows: draft.rows, veil: draft.veil, play: draft.proof, receipt, labDay });
  } catch (e) {
    if (e instanceof ShareError && e.status !== 0) {
      writeSlips(volunteerId, others);
      saveMakeDraft(volunteerId, { ...draft, receipt: undefined });
    }
    throw e;
  }
}

/** ลานที่ให้ไปจากเครื่องนี้ ใหม่สุดก่อน พร้อมจำนวนที่เพิ่มจากครั้งก่อน */
export async function fetchGiven(volunteerId: string): Promise<GivenCourt[]> {
  const slips = readSlips(volunteerId);
  if (slips.length === 0) return [];
  const { courts } = await call<{ courts: Omit<GivenCourt, 'fresh'>[] }>('/api/court/share/mine', { receipts: slips.map((x) => x.receipt) });
  // ใบที่เซิร์ฟเวอร์ไม่รู้จักคือครั้งที่ส่งไม่ถึง เก็บไว้แค่ใบของร่างที่ยังรอส่ง
  const waiting = readMakeDraft(volunteerId)?.receipt;
  writeSlips(volunteerId, slips.filter((x) => x.receipt === waiting || courts.some((c) => c.receipt === x.receipt)));
  return courts.map((c) => {
    const seen = slips.find((x) => x.receipt === c.receipt)!.seen;
    const more = (now: number, was: number) => Math.max(0, now - was);
    return { ...c, fresh: { walks: more(c.walks, seen.walks), sadhus: more(c.sadhus, seen.sadhus), flowers: more(flowerTotal(c.flowers), seen.flowers) } };
  });
}

/** เปิดดูแล้ว: ครั้งหน้าบอกเฉพาะที่เพิ่มจากตอนนี้ */
export function markSeen(volunteerId: string, courts: readonly GivenCourt[]): void {
  writeSlips(volunteerId, readSlips(volunteerId).map((x) => {
    const c = courts.find((k) => k.receipt === x.receipt);
    return c ? { ...x, seen: { walks: c.walks, sadhus: c.sadhus, flowers: flowerTotal(c.flowers) } } : x;
  }));
}

export { flowerTotal };

/* ---------- ผลเดิน: เก็บลงเครื่องก่อนส่งเสมอ เน็ตหลุดก็ไม่หาย ---------- */

interface Walk {
  volunteerId: string;
  courtId: string;
  play: PlayInput;
  sadhu: boolean;
  flower?: Flower;
}

const WALKS_KEY = 'dhammayatra_make_walks_v1';
const WALKS_MAX = 20;

const readWalks = (): Walk[] => {
  const list = read(WALKS_KEY);
  return Array.isArray(list) ? list.filter((w): w is Walk => !!w && typeof w.volunteerId === 'string' && typeof w.courtId === 'string' && !!w.play) : [];
};
const same = (a: Walk, b: Walk) => a.volunteerId === b.volunteerId && a.courtId === b.courtId;
const writeWalks = (list: Walk[]) => write(WALKS_KEY, list.length ? list.slice(-WALKS_MAX) : null);

export function keepWalk(walk: Walk): void {
  writeWalks([...readWalks().filter((w) => !same(w, walk)), walk]);
}

/** ลานที่เดินแล้วแต่ยังส่งไม่ถึง (เซิร์ฟเวอร์ยังนับว่ารออยู่) */
export const unsentWalks = (volunteerId: string): number => readWalks().filter((w) => w.volunteerId === volunteerId).length;

let sending: Promise<void> = Promise.resolve();

/** ส่งทุกอย่างที่ค้างของคนนี้ตามลำดับ ทีละรอบ: ถูกปฏิเสธ (เช่นลานถูกซ่อน) เอาออก ติดต่อไม่ได้เก็บไว้ก่อน */
export function sendWalks(volunteerId: string): Promise<void> {
  sending = sending.then(async () => {
    for (const w of readWalks().filter((x) => x.volunteerId === volunteerId)) {
      try {
        await call('/api/court/share/walk', { volunteerId, courtId: w.courtId, play: w.play });
        if (w.sadhu) await call('/api/court/share/sadhu', { volunteerId, courtId: w.courtId, flower: w.flower });
      } catch (e) {
        if (!(e instanceof ShareError) || e.status === 0 || e.status === 408 || e.status === 429) return;
      }
      // ระหว่างส่งอาจกดสาธุหรือฝากดอกไม้เพิ่ม รายการที่เปลี่ยนแล้วเก็บไว้ส่งรอบถัดไป
      writeWalks(readWalks().filter((x) => !same(x, w) || x.sadhu !== w.sadhu || x.flower !== w.flower));
    }
  });
  return sending;
}
