/**
 * แจ้งเรื่อง / เสนอแนะ: ร่างที่ยังไม่ส่ง ใบรับของเรื่องที่ส่งแล้ว และการคุยกับเซิร์ฟเวอร์
 * ใบรับเป็นกุญแจลับที่เครื่องนี้สุ่มเอง มีไว้เปิดอ่านคำตอบ และกันส่งซ้ำเมื่อเน็ตหลุดกลางทาง
 */
import { AdminAuthError, ApiError, getAdminToken } from './api';

export type FeedbackArea = 'app' | 'activity';
export type FeedbackKind = 'broken' | 'hard' | 'wish' | 'new' | 'improve' | 'praise';
export type FeedbackStatus = 'received' | 'doing' | 'done' | 'later';
export type FeedbackStart = 'new' | 'mine' | 'crash';

export const AREA_LABEL: Record<FeedbackArea, string> = { app: 'แอปนี้', activity: 'กิจกรรม อสม.' };
export const AREA_KINDS: Record<FeedbackArea, FeedbackKind[]> = {
  app: ['broken', 'hard', 'wish'],
  activity: ['new', 'improve', 'praise'],
};
export const KIND_LABEL: Record<FeedbackKind, string> = {
  broken: 'ใช้ไม่ได้ / มีปัญหา',
  hard: 'ใช้ยาก',
  wish: 'อยากให้มี',
  new: 'เสนอกิจกรรมใหม่',
  improve: 'อยากให้ปรับปรุง',
  praise: 'ชื่นชม / ขอบคุณ',
};
export const STATUS_LABEL: Record<FeedbackStatus, string> = {
  received: 'รับเรื่องแล้ว',
  doing: 'กำลังดูแล',
  done: 'เรียบร้อยแล้ว',
  later: 'เก็บไว้พิจารณา',
};
export const MAX_TEXT = 1000;

export interface FeedbackContext {
  screen: string;
  day: string;
  version: string;
  size: string;
  browser: string;
}

export interface FeedbackDraft {
  area: FeedbackArea | null;
  kind: FeedbackKind | null;
  text: string;
  /** undefined = ยังไม่ได้เลือก ใช้วันนี้, null = ไม่ระบุวัน */
  day?: number | null;
  contact: boolean;
  attach: boolean;
  receipt: string;
  /** เนื้อเรื่องของครั้งล่าสุดที่ลองส่ง: เหมือนเดิมใช้ใบรับเดิม แก้แล้วใช้ใบใหม่ */
  tried?: string;
}

export interface MyFeedback {
  receipt: string;
  area: FeedbackArea;
  kind: FeedbackKind;
  text: string;
  day: number | null;
  status: FeedbackStatus;
  reply: string;
  repliedAt: string | null;
  createdAt: string;
  contact: boolean;
  /** คำตอบที่เจ้าของเครื่องยังไม่เคยเปิดดู */
  fresh: boolean;
}

interface Receipt {
  r: string;
  owner: string;
  at: number;
  seen?: string;
}

const DEVICE_KEY = 'dhammayatra_feedback_device_v1';
const RECEIPTS_KEY = 'dhammayatra_feedback_receipts_v1';
const draftKey = (owner: string) => `dhammayatra_feedback_draft_v1:${owner}`;
const KEEP = 30;
const DAY_MS = 86_400_000;

/** เบราว์เซอร์ที่ไม่ให้เก็บข้อมูล: จำไว้เท่าที่แอปยังเปิดอยู่ */
const memory = new Map<string, string>();
function read(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}
function write(key: string, value: string | null): void {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // อยู่ในหน่วยความจำแล้ว
  }
}
function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(read(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function secret(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function deviceId(): string {
  const known = read(DEVICE_KEY);
  if (known && /^[0-9a-f]{32}$/.test(known)) return known;
  const made = secret(16);
  write(DEVICE_KEY, made);
  return made;
}

export const emptyDraft = (): FeedbackDraft => ({ area: null, kind: null, text: '', contact: false, attach: true, receipt: secret(32) });

export function readDraft(owner: string): FeedbackDraft {
  const saved = readJson<FeedbackDraft>(draftKey(owner));
  return saved && typeof saved.text === 'string' && typeof saved.receipt === 'string' ? saved : emptyDraft();
}
export const saveDraft = (owner: string, draft: FeedbackDraft): void => write(draftKey(owner), JSON.stringify(draft));

const receipts = (): Receipt[] => {
  const list = readJson<Receipt[]>(RECEIPTS_KEY);
  return Array.isArray(list) ? list.filter((x) => typeof x?.r === 'string') : [];
};
/** เรื่องของบัญชีนี้ และเรื่องที่แจ้งก่อนเข้าสู่ระบบ เครื่องที่ใช้ร่วมกันจึงไม่เห็นเรื่องของอีกคน */
const mineOnly = (owner: string) => (x: Receipt) => x.owner === owner || x.owner === '';
function keepReceipt(r: string, owner: string): void {
  const list = receipts();
  if (list.some((x) => x.r === r)) return;
  const others = list.filter((x) => x.owner !== owner);
  write(RECEIPTS_KEY, JSON.stringify([...others, ...list.filter((x) => x.owner === owner).slice(1 - KEEP), { r, owner, at: Date.now() }]));
}
const dropReceipt = (r: string) => write(RECEIPTS_KEY, JSON.stringify(receipts().filter((x) => x.r !== r)));

async function call<T>(url: string, init: RequestInit): Promise<T> {
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), 20_000);
  try {
    const res = await fetch(url, { ...init, signal: stop.signal });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok || !data) throw new ApiError(data?.error ?? '', res.ok ? 502 : res.status);
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}
const post = <T,>(url: string, body: unknown) =>
  call<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** ส่งเรื่อง: สำเร็จแล้วล้างร่าง ไม่สำเร็จร่างยังอยู่และส่งซ้ำได้โดยไม่เกิดเรื่องซ้ำ */
export async function sendFeedback(
  owner: string,
  draft: FeedbackDraft,
  extra: { day: number | null; context: FeedbackContext | null },
): Promise<void> {
  const report = {
    area: draft.area,
    kind: draft.kind,
    text: draft.text.trim(),
    day: draft.area === 'activity' ? extra.day : null,
    context: draft.area === 'app' && draft.attach ? extra.context : null,
    contactId: draft.contact && owner ? owner : null,
  };
  // ข้อมูลประกอบไม่นับว่าแก้เรื่อง (หมุนจอแล้วกดส่งใหม่ยังเป็นเรื่องเดิม)
  const tried = JSON.stringify({ ...report, context: report.context !== null });
  const receipt = draft.tried !== undefined && draft.tried !== tried ? secret(32) : draft.receipt;
  saveDraft(owner, { ...draft, receipt, tried });
  // เก็บใบรับก่อนส่ง: ถ้าส่งถึงแต่คำตอบหายกลางทาง เรื่องยังตามดูได้
  keepReceipt(receipt, owner);
  try {
    await post('/api/feedback', { ...report, receipt, device: deviceId() });
  } catch (err) {
    if (err instanceof ApiError && err.status >= 400 && err.status < 500) dropReceipt(receipt);
    throw err;
  }
  if (readDraft(owner).receipt === receipt && readDraft(owner).text === draft.text) write(draftKey(owner), null);
}

export async function fetchMyFeedback(owner: string): Promise<MyFeedback[]> {
  const mine = receipts().filter(mineOnly(owner)).slice(-KEEP);
  if (mine.length === 0) return [];
  const { items } = await post<{ items: Array<Omit<MyFeedback, 'fresh'>> }>('/api/feedback/mine', { receipts: mine.map((x) => x.r) });
  const found = new Set(items.map((x) => x.receipt));
  const lost = new Set(mine.filter((x) => !found.has(x.r) && Date.now() - x.at > DAY_MS).map((x) => x.r));
  if (lost.size > 0) write(RECEIPTS_KEY, JSON.stringify(receipts().filter((x) => !lost.has(x.r))));
  return items.map((x) => ({ ...x, fresh: Boolean(x.repliedAt) && mine.find((m) => m.r === x.receipt)?.seen !== x.repliedAt }));
}

export function markSeen(items: MyFeedback[]): void {
  const at = new Map(items.filter((x) => x.repliedAt).map((x) => [x.receipt, x.repliedAt as string]));
  write(RECEIPTS_KEY, JSON.stringify(receipts().map((x) => (at.has(x.r) ? { ...x, seen: at.get(x.r) } : x))));
}

/** รุ่นและยี่ห้อเบราว์เซอร์แบบย่อ พอให้ทีมงานลองทำตามได้ */
function browserName(ua: string): string {
  const app =
    /\b(Line)\/(\d+)/.exec(ua) ?? /(FBAN|FBAV)/.exec(ua) ?? /(Edg|SamsungBrowser|CriOS|FxiOS|Firefox|Chrome)\w*\/(\d+)/.exec(ua) ?? /Version\/(\d+).*(Safari)/.exec(ua);
  const names: Record<string, string> = { Line: 'LINE', FBAN: 'Facebook', FBAV: 'Facebook', Edg: 'Edge', SamsungBrowser: 'Samsung Internet', CriOS: 'Chrome', FxiOS: 'Firefox' };
  const name = !app ? 'เบราว์เซอร์อื่น' : app[2] === 'Safari' ? `Safari ${app[1]}` : `${names[app[1]] ?? app[1]} ${app[2] ?? ''}`.trim();
  const os = /Android (\d+)/.exec(ua);
  const ios = /(?:iPhone|CPU) OS (\d+)/.exec(ua);
  const on = os ? `Android ${os[1]}` : ios ? `iOS ${ios[1]}` : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : '';
  return on ? `${name} บน ${on}` : name;
}

export function readContext(screen: string, day: number | null): FeedbackContext {
  // ไฟล์หลักของแอปมีรหัสของแต่ละรุ่นอยู่ในชื่อ
  const build = /index-([\w-]+)\.js/.exec(document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '');
  return {
    screen,
    day: day ? `วันที่ ${day}` : '',
    version: build?.[1] ?? '',
    size: `${window.innerWidth}x${window.innerHeight}`,
    browser: browserName(navigator.userAgent),
  };
}

const OPEN_EVENT = 'dhammayatra:feedback';
/** เปิดแผ่นแจ้งเรื่องจากที่ที่ไม่ได้รับ props จากแอป เช่น หน้าตอนลานสะดุด */
export const askFeedback = (start: FeedbackStart): void => void window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: start }));
export function onAskFeedback(open: (start: FeedbackStart) => void): () => void {
  const listen = (e: Event) => open((e as CustomEvent<FeedbackStart>).detail);
  window.addEventListener(OPEN_EVENT, listen);
  return () => window.removeEventListener(OPEN_EVENT, listen);
}

// === ฝั่งทีมงาน ===

export interface AdminFeedback {
  id: number;
  area: FeedbackArea;
  kind: FeedbackKind;
  text: string;
  day: number | null;
  context: Partial<FeedbackContext> | null;
  contact: { name: string; team: string } | null;
  status: FeedbackStatus;
  reply: string;
  repliedAt: string | null;
  note: string;
  sameAs: number | null;
  sameCount: number;
  unread: boolean;
  createdAt: string;
}
export interface FeedbackFilter {
  area: FeedbackArea | '';
  status: FeedbackStatus | '';
}
export type FeedbackPatch = Partial<Pick<AdminFeedback, 'status' | 'reply' | 'note' | 'sameAs'>>;

const headers = (extra: Record<string, string> = {}) => {
  const token = getAdminToken();
  // header ใส่ได้แค่ตัวอังกฤษ รหัสที่มีตัวอื่นผิดแน่นอน ไม่ใช่เรื่องอินเทอร์เน็ต
  if (/[^\x20-\x7e]/.test(token)) throw new AdminAuthError();
  return token ? { ...extra, 'x-admin-token': token } : extra;
};
const query = (filter: FeedbackFilter, before?: number) => {
  const sp = new URLSearchParams();
  if (filter.area) sp.set('area', filter.area);
  if (filter.status) sp.set('status', filter.status);
  if (before) sp.set('before', String(before));
  const q = sp.toString();
  return q ? `?${q}` : '';
};
async function asAdmin<T>(run: Promise<T>): Promise<T> {
  try {
    return await run;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) throw new AdminAuthError();
    throw err;
  }
}

export const fetchAdminFeedback = async (filter: FeedbackFilter, before?: number) =>
  asAdmin(call<{ items: AdminFeedback[]; more: boolean; unread: number }>(`/api/admin/feedback${query(filter, before)}`, { headers: headers() }));

export const updateAdminFeedback = async (id: number, patch: FeedbackPatch) =>
  asAdmin(
    call<{ item: AdminFeedback }>(`/api/admin/feedback/${id}`, {
      method: 'PATCH',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(patch),
    }),
  );

/** ดาวน์โหลดผ่าน header รหัสผู้จัดงานจึงไม่ไปอยู่ใน URL */
export async function downloadFeedbackCsv(filter: FeedbackFilter): Promise<void> {
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), 120_000);
  const file = await fetch(`/api/admin/feedback.csv${query(filter)}`, { headers: headers(), signal: stop.signal })
    .then((res) => {
      if (res.status === 401) throw new AdminAuthError();
      if (!res.ok) throw new ApiError('', res.status);
      return res.blob();
    })
    .finally(() => window.clearTimeout(timer));
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'dhammayatra-feedback.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
