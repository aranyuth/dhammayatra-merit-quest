/**
 * คุยกับเซิร์ฟเวอร์ของลานแสง รวมคิวออฟไลน์และผลของผู้เล่นก่อนเข้าสู่ระบบ
 * ห้ามให้ผลของผู้เล่นหาย: ส่งไม่สำเร็จ (เน็ตหลุดหรือเซิร์ฟเวอร์ขัดข้อง) ต้องเก็บลงเครื่องและส่งใหม่เอง
 */
import {
  bonusPetalsFor,
  levelById,
  mergeRecord,
  recordOf,
  type ClearRequest,
  type ClearResponse,
  type CourtRecord,
  type CourtState,
} from './progress.ts';
import { CHECKIN_PETALS, judge } from './engine/rules.ts';
import type { PlayInput } from './types.ts';

/** queued = ยังไม่ถึงเซิร์ฟเวอร์: record คำนวณในเครื่อง, earned = 0, totalMerit เป็นค่าล่าสุดที่รู้ (0 ถ้าไม่รู้) */
export type ClearResult = ClearResponse & { queued?: boolean };

const GUEST_KEY = 'dhammayatra_court_guest_v1';
const QUEUE_KEY = 'dhammayatra_court_queue_v1';
const QUEUE_MAX = 40;
const TIMEOUT_MS = 10_000;

/* ---------- ที่เก็บในเครื่อง (สำรองในหน่วยความจำเมื่อใช้ไม่ได้) ---------- */

const memory = new Map<string, string>();

function readKey(key: string): string | null {
  const held = memory.get(key);
  if (held !== undefined) return held;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    // โหมดส่วนตัวหรือพื้นที่เต็ม: จำไว้ในหน้านี้ก่อน
    memory.set(key, value ?? '');
  }
}

/* ---------- เวลา ---------- */

/** วันที่ตามเวลาไทย YYYY-MM-DD */
export const thaiDate = (at = Date.now()): string => new Date(at).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });

const FRESH_MS = 60_000;
/** ข้อมูลที่โหลดไว้เก่าไปแล้วไหม: เกินหนึ่งนาที หรือข้ามวันแล้ว */
export const isStale = (loadedAt: number, now = Date.now()): boolean => now - loadedAt > FRESH_MS || thaiDate(loadedAt) !== thaiDate(now);

/* ---------- สิ่งที่รู้ล่าสุดจากเซิร์ฟเวอร์ ใช้คำนวณตอนออฟไลน์ ---------- */

interface Known {
  state?: CourtState;
  records: Map<string, CourtRecord>;
  totalMerit: number;
}

const known = new Map<string, Known>();

function knownOf(volunteerId: string): Known {
  let k = known.get(volunteerId);
  if (!k) {
    k = { records: new Map(), totalMerit: 0 };
    known.set(volunteerId, k);
  }
  return k;
}

export async function fetchCourtState(volunteerId: string, labDay?: number): Promise<CourtState> {
  const lab = labDay ? `&labDay=${labDay}` : '';
  const res = await fetch(`/api/court/state?volunteerId=${encodeURIComponent(volunteerId)}${lab}`);
  if (!res.ok) throw new Error('โหลดลานแสงไม่สำเร็จ');
  const state = (await res.json()) as CourtState;
  const k = knownOf(volunteerId);
  k.state = state;
  k.records = new Map((state.records ?? []).map((r) => [r.levelId, r]));
  return state;
}

/* ---------- ส่งผล ---------- */

type Sent = { kind: 'ok'; res: ClearResponse } | { kind: 'retry' } | { kind: 'rejected'; status: number };

async function send(req: ClearRequest): Promise<Sent> {
  try {
    const res = await fetch('/api/court/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(TIMEOUT_MS) : undefined,
    });
    // 408 และ 429 เป็นเรื่องชั่วคราว ส่งใหม่ได้
    if (res.status >= 500 || res.status === 408 || res.status === 429) return { kind: 'retry' };
    if (!res.ok) {
      // 4xx ที่ไม่ใช่ JSON มาจากด่านกลางทาง ไม่ใช่คำตัดสินของเรา เก็บผลไว้ส่งใหม่
      const ours = await res.json().then(() => true, () => false);
      return ours ? { kind: 'rejected', status: res.status } : { kind: 'retry' };
    }
    const body = (await res.json()) as ClearResponse;
    // หน้า login ของ Wi-Fi สาธารณะตอบ 200 ได้ ต้องเป็นคำตอบจริงจึงนับว่าถึง
    if (body?.ok !== true) return { kind: 'retry' };
    const k = knownOf(req.volunteerId);
    k.records.set(body.record.levelId, body.record);
    k.totalMerit = body.totalMerit;
    return { kind: 'ok', res: body };
  } catch {
    return { kind: 'retry' };
  }
}

/** ผลที่คิดในเครื่องด้วยกติกาชุดเดียวกับเซิร์ฟเวอร์ (null = เส้นทางนี้ผิดกติกา) */
function localResult(req: ClearRequest): ClearResult | null {
  const level = levelById(req.levelId);
  if (!level) return null;
  const k = knownOf(req.volunteerId);
  let bonus = k.state ? bonusPetalsFor(level, k.state.deeds) : 0;
  let judged = judge(level, req.play, bonus);
  // ยังไม่รู้ว่าเช็กอินหรือยัง: ลองคิดแบบมีกลีบแถม เซิร์ฟเวอร์เป็นผู้ตัดสินตอนส่งจริง
  if (!judged.ok && level.day > 0 && bonus === 0) {
    bonus = CHECKIN_PETALS;
    judged = judge(level, req.play, bonus);
  }
  if (!judged.ok) return null;
  const before = k.records.get(level.id) ?? recordOf(k.state?.records ?? [], level.id) ?? null;
  const { record } = mergeRecord(level, before, judged.result, bonus);
  k.records.set(level.id, record);
  return { ok: true, record, before, earned: 0, totalMerit: k.totalMerit, queued: true };
}

/* ---------- คิว ---------- */

function readQueue(): ClearRequest[] {
  try {
    const list: unknown = JSON.parse(readKey(QUEUE_KEY) || '[]');
    if (!Array.isArray(list)) return [];
    return list.filter((q): q is ClearRequest => !!q && typeof q.volunteerId === 'string' && typeof q.levelId === 'string' && !!q.play);
  } catch {
    return [];
  }
}

const writeQueue = (list: ClearRequest[]) => writeKey(QUEUE_KEY, list.length ? JSON.stringify(list) : null);

/** สิ่งที่เกิดกับคิว: เก็บเพิ่ม, รายการหนึ่งถึงแล้ว (res) หรือถูกปฏิเสธ (null), ส่งจบหนึ่งรอบ */
export type QueueEvent =
  | { type: 'queued'; volunteerId: string }
  | { type: 'answered'; volunteerId: string; req: ClearRequest; res: ClearResponse | null }
  | { type: 'flushed'; volunteerId: string; sent: number; left: number };

const listeners = new Set<(e: QueueEvent) => void>();

export function onQueue(fn: (e: QueueEvent) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

const tell = (e: QueueEvent) => [...listeners].forEach((fn) => fn(e));

/** เก็บทุกรอบ (เซิร์ฟเวอร์รวมค่าที่ดีที่สุดเอง) ซ้ำกันทุกตัวอักษรเก็บครั้งเดียว เต็มแล้วทิ้งรายการเก่าสุด */
function enqueue(req: ClearRequest): void {
  const text = JSON.stringify(req);
  const list = readQueue().filter((q) => JSON.stringify(q) !== text);
  list.push(req);
  writeQueue(list.slice(-QUEUE_MAX));
  tell({ type: 'queued', volunteerId: req.volunteerId });
}

function dequeue(req: ClearRequest): void {
  const text = JSON.stringify(req);
  writeQueue(readQueue().filter((q) => JSON.stringify(q) !== text));
}

/** เซิร์ฟเวอร์ใช้ผังลานรุ่นใหม่กว่าหน้านี้ ส่งซ้ำก็ไม่ผ่าน ต้องโหลดเกมใหม่ */
export class RefusedError extends Error {}

export async function postClear(req: ClearRequest): Promise<ClearResult> {
  const sent = await send(req);
  if (sent.kind === 'ok') {
    // เน็ตกลับมาแล้ว ส่งของที่ค้างตามไปด้วย
    if (readQueue().some((q) => q.volunteerId === req.volunteerId)) void flushQueue(req.volunteerId);
    return sent.res;
  }
  if (sent.kind === 'retry') {
    const local = localResult(req);
    if (local) {
      enqueue(req);
      return local;
    }
  }
  if (sent.kind === 'rejected' && sent.status === 422) throw new RefusedError('ลานนี้ปรับใหม่แล้ว');
  throw new Error('บันทึกผลไม่สำเร็จ');
}

export interface FlushResult {
  sent: ClearResponse[];
  left: number;
}

const flushing = new Map<string, Promise<FlushResult>>();

const queueOf = (volunteerId: string) => readQueue().filter((q) => q.volunteerId === volunteerId);

/** หลายแท็บใช้คิวเดียวกัน: ส่งทีละแท็บ แท็บที่ไม่ได้คิวกลับไปรอรอบหน้า */
async function oneTab(volunteerId: string, work: () => Promise<ClearResponse[]>): Promise<ClearResponse[]> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return work();
  try {
    return await locks.request(`${QUEUE_KEY}:${volunteerId}`, { ifAvailable: true }, (lock) => (lock ? work() : []));
  } catch {
    return work();
  }
}

/** ส่งผลที่ค้างของคนนี้ตามลำดับ: สำเร็จหรือถูกปฏิเสธ (4xx) เอาออก, ยังติดต่อไม่ได้หยุดไว้ก่อน */
export function flushQueue(volunteerId: string): Promise<FlushResult> {
  const running = flushing.get(volunteerId);
  if (running) return running;
  const work = async () => {
    const sent: ClearResponse[] = [];
    for (const req of queueOf(volunteerId)) {
      const result = await send(req);
      if (result.kind === 'retry') break;
      const res = result.kind === 'ok' ? result.res : null;
      if (res) sent.push(res);
      dequeue(req);
      tell({ type: 'answered', volunteerId, req, res });
    }
    return sent;
  };
  const job = (queueOf(volunteerId).length ? oneTab(volunteerId, work) : Promise.resolve([])).then((sent) => {
    flushing.delete(volunteerId);
    const left = queueOf(volunteerId).length;
    tell({ type: 'flushed', volunteerId, sent: sent.length, left });
    return { sent, left };
  });
  flushing.set(volunteerId, job);
  return job;
}

/* ---------- ผลของลานแรกก่อนเข้าสู่ระบบ ---------- */

export function saveGuestPlay(play: PlayInput): void {
  writeKey(GUEST_KEY, JSON.stringify(play));
}

export function readGuestPlay(): PlayInput | null {
  try {
    const raw = readKey(GUEST_KEY);
    return raw ? (JSON.parse(raw) as PlayInput) : null;
  } catch {
    return null;
  }
}

/** ย้ายผล t1 เข้าบัญชีหลังเข้าสู่ระบบ คืน null ถ้าไม่มีผล หรือบันทึกไม่ได้ */
export async function claimGuestPlay(volunteerId: string): Promise<ClearResult | null> {
  const play = readGuestPlay();
  if (!play) return null;
  const req: ClearRequest = { volunteerId, levelId: 't1', play };
  const sent = await send(req);
  if (sent.kind === 'ok') {
    writeKey(GUEST_KEY, null);
    return sent.res;
  }
  if (sent.kind === 'retry') {
    const local = localResult(req);
    if (local) enqueue(req);
    writeKey(GUEST_KEY, null);
    return local;
  }
  // เส้นทางเสีย (400/422) ทิ้งได้ ส่วน 404 ฯลฯ เก็บไว้ลองกับบัญชีถัดไป
  if (sent.status === 400 || sent.status === 422) writeKey(GUEST_KEY, null);
  return null;
}
