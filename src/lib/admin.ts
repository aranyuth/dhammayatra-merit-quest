/** API ของหน้าผู้จัดงาน (สัญญา: docs/v3/ADMIN_PLAN.md) รหัสส่งทาง header เท่านั้น ไม่เคยอยู่ใน URL */
import { ApiError, getAdminToken, setAdminToken, type AdminRole, type AdminMe, type AdminUserItem } from './api';
import { helperCode, typedCode, typedNumber } from './helperCode';

export { helperCode, typedCode, typedNumber };

export type { AdminMe, AdminRole, AdminUserItem };

export interface StopItem {
  id: number;
  day: number;
  title: string;
  landmark: string;
  description: string;
  unlockDate: string;
  meritPoints: number;
  checkins: number;
  hasCode: boolean;
  guessable: boolean;
  /** ป้ายของรหัสที่ใช้อยู่ (เฉพาะเจ้าของงาน) ส่งกลับตอนเปลี่ยนรหัส กดซ้ำจึงไม่ได้รหัสใหม่อีกตัว */
  codeTag?: string;
  /** เรื่องราวที่สมาชิกอ่าน ว่าง = ใช้ข้อความของวันนั้น */
  storyTitle: string;
  storySubtitle: string;
  storyBody: string;
  /** ส่งกลับตอนบันทึก เพื่อรู้ว่ามีคนอื่นแก้ช่องเดียวกันไปแล้วหรือยัง */
  version?: number;
}
export type StopPatch = Partial<Pick<StopItem, 'title' | 'landmark' | 'unlockDate' | 'description' | 'meritPoints' | 'storyTitle' | 'storySubtitle' | 'storyBody'>>;
export interface StopCode {
  dailyCode: string;
  qrToken: string;
}
export type AttentionSection = 'today' | 'stops' | 'members' | 'feedback' | 'board' | 'missions' | 'announcements' | 'admins';
export interface Person {
  id: string;
  displayName: string;
  team: string;
  avatarEmoji: string;
  avatarUrl: string;
}
export interface Dashboard {
  date: string;
  day: number;
  /** วันที่ของงานวันนี้ หรือ null เมื่ออยู่นอกช่วงงาน */
  today: number | null;
  phase: 'before' | 'during' | 'after';
  stop: { id: number; title: string; landmark: string; unlockDate: string };
  code: { value: string; qrToken: string; guessable: boolean } | null;
  hasCode: boolean;
  dayLock: boolean;
  figures: {
    members: number;
    newToday: number;
    verified: number;
    directory: number;
    checkedIn: number;
    tappedToday: number;
    missionsDone: number;
    missionsPossible: number;
    activeToday: number;
    /** เช็กอิน / สมาชิก (0-1) */
    checkedInShare: number;
  };
  /** ตัวเลขเดียวกันเมื่อ 24 ชั่วโมงก่อน หรือ null เมื่อเปิดดูวันอื่น */
  compare: { date: string; day: number; at: string; checkedIn: number; tappedToday: number; newToday: number; missionsDone: number } | null;
  byDay: { day: number; checkins: number; missions: number }[];
  /** เวลาที่สมาชิกเช็กอินเองในวันนั้น other = กดย้อนหลังหรือผู้จัดงานกดให้ returning = เคยเช็กอินก่อนวันนั้น (null = วันแรก) */
  arrivals: { hours: { hour: number; n: number }[]; other: number; returning: number | null };
  /** ทั้งงาน มีเฉพาะหลังวันสุดท้ายและไม่ได้เปิดดูวันใดวันหนึ่ง */
  summary: {
    /** มาอย่างน้อยหนึ่งวัน และมามากกว่าหนึ่งวัน */
    people: number;
    again: number;
    checkins: number;
    missions: number;
    days: number;
    perDay: number;
    fullest: { days: number[]; checkins: number } | null;
    departments: { name: string; members: number; came: number; share: number }[];
  } | null;
  departments: {
    name: string;
    members: number;
    checkedIn: number;
    merit: number;
    share: number;
    byDay: { day: number; checkedIn: number }[];
    /** เมื่อวานเวลานี้ และค่ากลางของวันก่อน ๆ เวลานี้ (null เมื่อเทียบไม่ได้) */
    yesterday: number | null;
    usual: number | null;
    /** มาทุกวัน มาบางวัน ขึ้นลงจนไม่มีค่าปกติ หรือยังไม่รู้ */
    pattern: 'daily' | 'someDays' | 'irregular' | null;
    /** มาวันเว้นวันชัดเจน วันนี้ถึงรอบ แต่ยังไม่มีใครมา */
    missing: boolean;
    /** น้อยกว่าปกติของแผนกเองชัดเจน */
    low: boolean;
  }[];
  /** กฎจริงของป้าย "น้อยกว่าปกติ" เป็นคำธรรมดา */
  lowRule: string;
  /** คนที่ทำครบทุกข้อของวัน: people มีครบทุกคนเมื่อ people.length === complete ไม่อย่างนั้นสุ่มมาบางส่วน */
  thanks: { missions: number; complete: number; people: Person[] };
  court: { playersToday: number; levelsToday: number; lightsTotal: number; sharedToday: number; walksToday: number };
  attention: { kind: string; count: number; text: string; section: AttentionSection }[];
}
export type MemberFilter = 'all' | 'verified' | 'self' | 'test' | 'disabled' | 'checkedInToday' | 'notCheckedInToday';
export type MemberSort = 'merit' | 'name' | 'newest' | 'days';
export interface MemberItem extends Person {
  memberCode: string;
  source: 'vpeace_verified' | 'self_registered' | 'demo_seed';
  days: number;
  missions: number;
  merit: number;
  isTest: boolean;
  disabled: boolean;
  createdAt: string;
}
export interface AuditEntry {
  id: number;
  actorName: string;
  actorRole: AdminRole;
  action: string;
  target: string;
  createdAt: string;
}
export interface MemberCheckin {
  day: number;
  at: string;
  method: 'qr' | 'daily_code' | 'tap' | 'organizer';
  addedBy: string | null;
  photoUrl: string;
  /** คนที่กำลังดูอยู่เอาออกได้ตอนนี้ */
  canRemove: boolean;
  /** ผู้ช่วยเลิกทำของตัวเองได้ถึงเวลานี้ */
  undoUntil: string | null;
}
export interface Removal {
  day: number;
  method: MemberCheckin['method'];
  allowed: boolean;
  /** เมื่อเอาออกไม่ได้: บอกว่าต้องขอใคร */
  reason: string;
  points: RemovedPoints;
  streaks: number[];
  undoUntil: string | null;
}
export interface RemovedPoints { checkin: number; photo: number; streak: number; total: number }
export interface GroupCheckin {
  id: string;
  displayName: string;
  status: 'added' | 'already' | 'disabled' | 'notFound';
  bonusPoints: number;
}
/** หนึ่งแถวของรายชื่อ V-PEACE ช่องที่ไม่มีหรือว่าง = คงค่าเดิมไว้ */
export interface ListRow {
  memberCode: string;
  fullName: string;
  position?: string;
  department?: string;
  level?: string;
  status?: string;
  meritCount?: string;
}
export type ImportCounts = Record<'new' | 'changed' | 'unchanged' | 'faulty' | 'missing', number>;
export interface ImportPreview {
  total: number;
  counts: ImportCounts;
  new: { memberCode: string; fullName: string; department: string }[];
  changed: { memberCode: string; fullName: string; changes: { field: string; from: string | number; to: string | number }[] }[];
  /** sameAs = แถวแรกที่ใช้รหัสเดียวกัน */
  faulty: { row: number; memberCode: string; fullName: string; reason: string; sameAs?: number }[];
}
export interface MemberDetail {
  volunteer: MemberItem & {
    firstName: string;
    lastName: string;
    nickname: string;
    level: string;
    formerName: string | null;
    mergedInto: string | null;
    /** มีรูปที่สมาชิกใส่เอง */
    ownPicture: boolean;
  };
  checkins: MemberCheckin[];
  missionsByDay: { day: number; done: number }[];
  posts: number;
  court: { levels: number; lights: number };
  history: AuditEntry[];
  /** การรวมบัญชีล่าสุดที่ยังแยกกลับได้ (เฉพาะเจ้าของงาน) */
  mergeUndo?: { id: string; fromId: string; fromName: string; at: string; by: string; until: string } | null;
}
export interface LinkPreview {
  member: { memberCode: string; fullName: string; department: string; level: string; avatarUrl: string };
  conflict: { id: string; displayName: string } | null;
}
export type MergeCounts = Record<'checkins' | 'missions' | 'posts' | 'replies' | 'reactions' | 'rewards' | 'games' | 'court' | 'courtShares', number>;
export interface MergePreview {
  from: { id: string; displayName: string; merit: number; days: number };
  into: { id: string; displayName: string; merit: number; days: number };
  moves: MergeCounts;
  skipped: MergeCounts;
  undoHours: number;
}
export interface UnmergePreview {
  allowed: boolean;
  reason: string;
  from: { id: string; displayName: string };
  into: { id: string; displayName: string };
}
export interface LastImport { id: string | number; at: string; by: string; new: number; changed: number; undoneAt: string | null }
export interface ImportUndo {
  removed: number;
  reverted: number;
  keptCount: number;
  kept: { memberCode: string; fullName: string; reason: string }[];
}
export interface Settings {
  court: { on: boolean; line: string; defaultLine: string; /** ปิดแล้วเกิดอะไร */ effect: string; changedBy: string | null; changedAt: string | null };
  courtShare: Settings['court'];
}
export type SwitchName = keyof Settings;
export interface MissionItem {
  id: number;
  order: number;
  title: string;
  description: string;
  guidanceTip: string;
  meritPoints: number;
  hidden: boolean;
  done: number;
  version?: number;
}
export interface Missions {
  daily: (MissionItem & { day: number })[];
  tracks: { id: number; title: string; missions: MissionItem[] }[];
}
export type MissionKind = 'daily' | 'track';
export type MissionDraft = Pick<MissionItem, 'title' | 'description' | 'guidanceTip' | 'meritPoints'>;
export type MissionPatch = Partial<Pick<MissionItem, 'title' | 'description' | 'guidanceTip' | 'meritPoints' | 'hidden'>>;
export interface BoardItem {
  id: number;
  kind: 'post' | 'reply';
  postId: number;
  volunteerId: string;
  displayName: string;
  team: string;
  activityTitle: string;
  content: string;
  imageUrl: string;
  /** รูปของโพสต์ที่ซ่อนไว้ เปิดได้เฉพาะผ่าน adminApi.picture */
  imageLocked?: boolean;
  hidden: boolean;
  createdAt: string;
  reactions: number;
  replies: number;
}
export interface CourtShareItem {
  id: string;
  day: number | null;
  rows: string[];
  walks: number;
  sadhus: number;
  hidden: boolean;
}
export type Tone = 'info' | 'important';
export interface Announcement {
  id: number;
  text: string;
  tone: Tone;
  startsAt: string | null;
  endsAt: string;
  createdBy: string;
  active: boolean;
  state?: 'scheduled' | 'running' | 'ended';
}
/** ประกาศที่มีคนหยุดก่อนหมดเวลา */
export type StoppedAnnouncement = Pick<Announcement, 'id' | 'text' | 'tone'> & { stoppedBy: string; stoppedAt: string };
export interface AnnouncementList { items: Announcement[]; stopped: StoppedAnnouncement[] }
export interface AnnouncementDraft { text: string; tone: Tone; startsAt?: string; endsAt: string }
export interface Paged<T> {
  total: number;
  page: number;
  pages: number;
  items: T[];
}

/** รหัสไม่ถูกต้อง: ลองได้อีกกี่ครั้งก่อนระบบตรวจช้าลง และช้าอีกกี่วินาที */
export class WrongCode extends ApiError {
  constructor(message: string, status: number, readonly triesLeft: number | null, readonly retryAfter: number) {
    super(message, status);
  }
}
/** รหัสหมดอายุ ผิด หรือยังไม่ได้กรอก (429 = ยังไม่ได้ตรวจหรือให้รอ รหัสในเครื่องอาจยังถูกอยู่) */
export const isSignedOut = (err: unknown): boolean => err instanceof WrongCode && err.status === 401;
/** มีคนอื่นบันทึกช่องเดียวกันไปก่อน ยังไม่ได้บันทึกอะไร */
export class Clash extends ApiError {
  constructor(message: string, readonly version: number, readonly conflicts: { field: string; label: string; value: string | number | boolean; by: string; at: string }[]) {
    super(message, 409);
  }
}
/** มีประกาศข้อความเดียวกันในช่วงเวลานั้นแล้ว ส่ง confirm:true ถ้าตั้งใจ */
export class SameAnnouncement extends ApiError {
  constructor(message: string, readonly item: Pick<Announcement, 'id' | 'text' | 'startsAt' | 'endsAt' | 'state'>) {
    super(message, 409);
  }
}
/** ไม่ได้คำตอบ จึงไม่รู้ว่าระบบทำไปแล้วหรือยัง */
export class NoAnswer extends ApiError {
  constructor(message: string) {
    super(message, 0);
  }
}
/** เซิร์ฟเวอร์ยังไม่ได้ตั้งรหัสผู้จัดงาน */
export class SetupError extends ApiError {}

/** ปัญหาที่ตัวไฟล์ ไม่ใช่ที่อินเทอร์เน็ต */
export class FileProblem extends Error {}
/** ข้อความสำหรับแสดงกับคน: เน็ตหลุดก็ต้องอ่านรู้เรื่อง */
export const sayError = (err: unknown): string =>
  (err instanceof ApiError || err instanceof FileProblem) && err.message ? err.message : 'ต่ออินเทอร์เน็ตไม่ได้ ตรวจสัญญาณแล้วลองอีกครั้ง';

/** รหัสมีแต่อังกฤษ ตัวเลข และเครื่องหมาย ตัวอักษรอื่นส่งไปกับ header ไม่ได้เลย จึงต้องบอกก่อนส่ง */
export const isTypable = (code: string): boolean => /^[\x20-\x7e]*$/.test(code);
export const HELPER_CODE_LENGTH = 20;
/** รหัสผู้ช่วยเท่าที่พิมพ์มา จัดให้อ่านง่าย พร้อมจำนวนตัว ใช้บอกข้างช่องกรอกเท่านั้น ไม่แก้สิ่งที่พิมพ์ รหัสแบบอื่น = null */
export function helperCodeSoFar(typed: string): { tidy: string; typed: number } | null {
  const rest = /^RBK([A-HJKMNP-Z2-9]{1,20})$/.exec(typedCode(typed).toUpperCase())?.[1];
  const tidy = helperCode(typed) ?? (rest && ['RBK', ...(rest.match(/.{1,4}/g) ?? [])].join('-'));
  return tidy ? { tidy, typed: tidy.replace(/-/g, '').length - 3 } : null;
}
export const SWITCH_KEYBOARD = 'รหัสไม่มีตัวอักษรไทย เปลี่ยนแป้นพิมพ์เป็นภาษาอังกฤษแล้วพิมพ์ใหม่';

/** รอคำตอบนานแค่ไหน (ms) ช้าไม่ได้แปลว่าเสีย งานใหญ่บนสัญญาณอ่อนจึงรอได้นานกว่าการค้นหา */
const WAIT = { search: 20_000, read: 30_000, save: 45_000, big: 150_000 };
const LATE = 'ระบบยังไม่ตอบ สัญญาณอาจอ่อน ลองอีกครั้ง';
export const UNSURE = 'ยังไม่รู้ว่าบันทึกแล้วหรือยัง เพราะไม่ได้คำตอบกลับมา กดอีกครั้งได้ ระบบจะไม่ทำซ้ำ';
/** ตั้ง PIN ซ้ำได้ PIN ใหม่ทุกครั้ง จึงพูดคนละแบบ */
export const UNSURE_PIN = 'ยังไม่รู้ว่าตั้งแล้วหรือยัง เพราะไม่ได้คำตอบกลับมา กดอีกครั้งจะได้ PIN ชุดใหม่ ให้ใช้ชุดที่เห็นล่าสุด';
const MAYBE_DONE = 'ครั้งก่อนอาจสำเร็จไปแล้ว ปิดหน้าต่างนี้แล้วดูของล่าสุด';

/** คำสั่งที่ส่งไปแล้วไม่ได้คำตอบ ครั้งต่อไปบอกเซิร์ฟเวอร์ว่าเป็นการลองอีกครั้ง */
const unanswered = new Set<string>();
const watchers = new Set<() => void>();
/** บอกเมื่อของในระบบอาจเปลี่ยนไปแล้วโดยที่หน้านี้ไม่รู้ผล */
export function onMaybeChanged(tell: () => void): () => void {
  watchers.add(tell);
  return () => void watchers.delete(tell);
}
const maybeChanged = () => watchers.forEach((tell) => tell());

interface Ask { method?: 'POST' | 'PATCH' | 'DELETE'; body?: object; signal?: AbortSignal; wait?: number; /** เปลี่ยนข้อมูลในระบบ */ saves?: boolean }
/** ส่งและอ่านคำตอบให้จบภายในเวลาที่กำหนด */
async function send<T>(path: string, { method, body, signal, wait = WAIT.read, saves = false }: Ask, open: (res: Response) => Promise<T>): Promise<T> {
  const what = `${method} ${path}`;
  const again = saves && unanswered.has(what);
  const stop = new AbortController();
  const quit = () => stop.abort();
  signal?.addEventListener('abort', quit);
  let timer = 0;
  const late = new Promise<never>((_, fail) => {
    timer = window.setTimeout(() => {
      fail(new NoAnswer(LATE));
      // การบันทึกที่อาจกำลังทำอยู่ไม่ถูกตัดกลางทาง แค่เลิกรอ
      if (!saves) quit();
    }, wait);
  });
  // ไม่มีสัญญาณตั้งแต่ก่อนส่ง = ยังไม่ได้ส่งแน่นอน
  const sent = navigator.onLine;
  try {
    const out = await Promise.race([request(path, { method, body: body && JSON.stringify(body), signal: stop.signal, headers: again ? { 'x-try-again': '1' } : undefined }).then(open), late]);
    unanswered.delete(what);
    return out;
  } catch (err) {
    if (!saves) throw err;
    const answered = err instanceof ApiError && !(err instanceof NoAnswer);
    if (!answered) {
      if (!sent) throw err;
      unanswered.add(what);
      maybeChanged();
      throw new NoAnswer(UNSURE);
    }
    unanswered.delete(what);
    if (again && [404, 409].includes(err.status) && !(err instanceof Clash || err instanceof SameAnnouncement)) {
      maybeChanged();
      throw new ApiError(`${err.message} ${MAYBE_DONE}`, err.status);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', quit);
  }
}

async function request(path: string, init: RequestInit): Promise<Response> {
  const token = getAdminToken();
  if (!isTypable(token)) throw new WrongCode(SWITCH_KEYBOARD, 401, null, 0);
  const headers = new Headers(init.headers);
  if (token) headers.set('x-admin-token', token);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(path.startsWith('/api/') ? path : `/api/admin${path}`, { ...init, headers });
  if (res.ok) return res;
  const body = (await res.json().catch(() => null)) as { error?: string; setup?: boolean; triesLeft?: number; retryAfter?: number; version?: number; conflicts?: Clash['conflicts']; duplicate?: SameAnnouncement['item'] } | null;
  // ตัวกลางตอบแทนเพราะเซิร์ฟเวอร์ไม่ตอบ: ไม่รู้ผลเหมือนกัน
  if (!body?.error && res.status >= 502) throw new NoAnswer(LATE);
  const text = body?.error || 'ระบบขัดข้องชั่วคราว ลองอีกครั้งในอีกสักครู่';
  if (res.status === 401 || res.status === 429) {
    throw new WrongCode(text, res.status, body?.triesLeft ?? null, body?.retryAfter ?? Number(res.headers.get('Retry-After') ?? 0));
  }
  if (body?.conflicts) throw new Clash(text, body.version ?? 0, body.conflicts);
  if (body?.duplicate) throw new SameAnnouncement(text, body.duplicate);
  throw body?.setup ? new SetupError(text, res.status) : new ApiError(text, res.status);
}

const json = <T>(res: Response) => res.json() as Promise<T>;
const get = <T>(path: string, signal?: AbortSignal): Promise<T> => send<T>(path, { signal }, json);
/** ถามโดยไม่เปลี่ยนอะไรในระบบ แต่มีสิ่งที่ไม่ควรอยู่ในที่อยู่ของคำขอ */
const ask = <T>(path: string, body: object, { signal, wait }: Pick<Ask, 'signal' | 'wait'> = {}): Promise<T> => send<T>(path, { method: 'POST', body, signal, wait }, json);
const write = <T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: object, wait = WAIT.save): Promise<T> => send<T>(path, { method, body, wait, saves: true }, json);

type Params = Record<string, string | number | null | undefined>;
const query = (params: Params): string => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v !== null && v !== undefined) sp.set(k, String(v));
  const q = sp.toString();
  return q ? `?${q}` : '';
};
const person = (id: string): string => `/volunteers/${encodeURIComponent(id)}`;

export const adminApi = {
  me: () => get<AdminMe>('/me'),
  signOut: () => ask<{ ok: true }>('/logout-check', {}, { wait: 5_000 }),
  dashboard: (day: number | null, signal?: AbortSignal) => get<Dashboard>(`/dashboard${query({ day })}`, signal),
  thanks: (day: number, signal?: AbortSignal) => get<{ day: number; people: Pick<Person, 'id' | 'displayName' | 'team'>[] }>(`/thanks${query({ day })}`, signal),

  stops: (signal?: AbortSignal) => get<{ stops: StopItem[] }>('/stops', signal),
  stopCode: (id: number) => get<StopCode>(`/stops/${id}/code`),
  editStop: (id: number, patch: StopPatch, version?: number) =>
    write<{ stop: StopItem }>('PATCH', `/stops/${id}`, { ...patch, version }),
  /** already = รหัสเปลี่ยนไปก่อนแล้วจากที่หน้านี้เห็น (ครั้งก่อนที่ไม่ได้คำตอบ หรืออีกคน) ได้รหัสล่าสุดกลับมา */
  newCode: ({ id, codeTag }: Pick<StopItem, 'id' | 'codeTag'>) =>
    write<StopCode & { codeTag: string; already: boolean }>('POST', `/stops/${id}/regenerate-code`, { confirm: true, tag: codeTag }),

  /** คำค้นอาจเป็นรหัสสมาชิก จึงไม่อยู่ใน URL */
  members: (p: { q?: string; page?: number; filter?: MemberFilter; sort?: MemberSort; day?: number | null }, signal?: AbortSignal) =>
    ask<Paged<MemberItem>>('/volunteers/search', p, { signal, wait: WAIT.search }),
  member: (id: string, signal?: AbortSignal) => get<MemberDetail>(person(id), signal),
  editMember: (id: string, patch: { displayName?: string; teamName?: string; isTest?: boolean; disabled?: boolean }) =>
    write<{ volunteer: MemberDetail['volunteer'] }>('PATCH', person(id), patch),
  resetPin: (id: string) =>
    write<{ pin: string }>('POST', `${person(id)}/reset-pin`, { confirm: true }).catch((err: unknown) => {
      throw err instanceof NoAnswer ? new NoAnswer(UNSURE_PIN) : err;
    }),
  addCheckin: (id: string, day: number, reason: string) =>
    write<{ checkins: MemberCheckin[]; bonusPoints: number }>('POST', `${person(id)}/checkins`, { day, reason }),
  removal: (id: string, day: number, signal?: AbortSignal) => get<Removal>(`${person(id)}/checkins/${day}/removal`, signal),
  removeCheckin: (id: string, day: number, reason: string) =>
    write<{ checkins: MemberCheckin[]; removed: RemovedPoints }>('DELETE', `${person(id)}/checkins/${day}`, { reason }),
  removePhoto: (id: string, day: number) => write<{ checkins: MemberCheckin[] }>('DELETE', `${person(id)}/checkins/${day}/photo`),
  removePicture: (id: string) => write<{ volunteer: MemberDetail['volunteer'] }>('DELETE', `${person(id)}/avatar`),
  /** ไม่เกิน 50 คนต่อครั้ง */
  checkinGroup: (ids: string[], day: number, reason: string) =>
    write<{ day: number; added: number; results: GroupCheckin[] }>('POST', '/checkins', { ids, day, reason }),
  previewList: (rows: ListRow[]) => ask<ImportPreview>('/directory/import', { rows, preview: true }, { wait: WAIT.big }),
  importList: (rows: ListRow[]) => write<{ applied: number; counts: ImportCounts; importId: LastImport['id'] | null }>('POST', '/directory/import', { rows, confirm: true }, WAIT.big),
  lastImport: (signal?: AbortSignal) => get<{ last: LastImport | null }>('/directory/import', signal),
  previewImportUndo: (id: LastImport['id'], signal?: AbortSignal) => ask<ImportUndo>('/directory/import/undo', { id, preview: true }, { signal, wait: WAIT.big }),
  undoImport: (id: LastImport['id']) => write<ImportUndo>('POST', '/directory/import/undo', { id, confirm: true }, WAIT.big),
  linkPreview: (id: string, memberCode: string) => ask<LinkPreview>(`${person(id)}/link-preview`, { memberCode }),
  link: (id: string, memberCode: string) => write<{ volunteer: MemberDetail['volunteer'] }>('POST', `${person(id)}/link-vpeace`, { memberCode }),
  unlink: (id: string) => write<{ volunteer: MemberDetail['volunteer'] }>('DELETE', `${person(id)}/link-vpeace`),
  mergePreview: (id: string, fromId: string) => ask<MergePreview>(`${person(id)}/merge`, { fromId, preview: true }),
  merge: (id: string, fromId: string) =>
    write<{ volunteer: MemberDetail['volunteer']; undo: { id: string; until: string } | null }>('POST', `${person(id)}/merge`, { fromId, confirm: true }, WAIT.big),
  unmergePreview: (id: string, signal?: AbortSignal) => ask<UnmergePreview>(`/merges/${encodeURIComponent(id)}/undo`, { preview: true }, { signal }),
  unmerge: (id: string) => write<{ volunteer: MemberItem; from: MemberItem }>('POST', `/merges/${encodeURIComponent(id)}/undo`, { confirm: true }, WAIT.big),

  missions: (signal?: AbortSignal) => get<Missions>('/missions', signal),
  editMission: (kind: MissionKind, id: number, patch: MissionPatch, version?: number) =>
    write<{ mission: MissionItem }>('PATCH', `/missions/${kind}/${id}`, { ...patch, version }),
  removeMission: (kind: MissionKind, id: number) => write<{ ok: true }>('DELETE', `/missions/${kind}/${id}`, { confirm: true }),

  addMission: (kind: MissionKind, where: number, draft: MissionDraft) =>
    write<{ mission: MissionItem }>('POST', `/missions/${kind}`, { ...draft, [kind === 'daily' ? 'day' : 'trackId']: where }),

  board: (p: { filter?: 'all' | 'image' | 'hidden'; page?: number }, signal?: AbortSignal) => get<Paged<BoardItem>>(`/board${query(p)}`, signal),
  hideBoard: (kind: BoardItem['kind'], id: number, hidden: boolean) => write<{ item: BoardItem }>('PATCH', `/board/${kind}/${id}`, { hidden }),
  /** รูปที่ต้องใช้รหัสเปิด คืนที่อยู่ชั่วคราว ใช้เสร็จแล้วต้องคืน */
  picture: async (url: string, signal?: AbortSignal) => URL.createObjectURL(await send(url.replace(/^\/api\/admin/, ''), { signal }, (res) => res.blob())),
  courtShares: (p: { day?: number | null; page?: number }, signal?: AbortSignal) => get<Paged<CourtShareItem>>(`/court-shares${query(p)}`, signal),
  hideCourt: (id: string, hidden: boolean) => write<{ item: CourtShareItem }>('PATCH', `/court-shares/${encodeURIComponent(id)}`, { hidden }),

  announcements: (signal?: AbortSignal) => get<AnnouncementList>('/announcements', signal),
  announce: (a: AnnouncementDraft & { confirm?: boolean }) => write<AnnouncementList & { id?: number }>('POST', '/announcements', a),
  editAnnouncement: (id: number, a: Partial<AnnouncementDraft> & { confirm?: boolean }) => write<AnnouncementList & { id: number }>('PATCH', `/announcements/${id}`, a),
  stopAnnouncement: (id: number) => write<AnnouncementList>('DELETE', `/announcements/${id}`),

  settings: (signal?: AbortSignal) => get<Settings>('/settings', signal),
  /** ผู้ช่วยดูได้ว่าเปิดหรือปิดอยู่ */
  courtOpen: async (signal?: AbortSignal) => (await get<{ court?: { on: boolean } }>('/api/features', signal)).court?.on !== false,
  setSwitch: (name: SwitchName, value: { on?: boolean; line?: string }) => write<Settings>('PATCH', '/settings', { [name]: value }),

  helpers: (signal?: AbortSignal) => get<{ users: AdminUserItem[] }>('/users', signal),
  addHelper: (displayName: string, role: AdminRole) =>
    write<{ user: { id: number; displayName: string; role: AdminRole; tokenHint: string }; token: string }>('POST', '/users', { displayName, role }),
  removeHelper: (id: number) => write<{ ok: true }>('DELETE', `/users/${id}`),
  audit: (p: { page?: number; actor?: string; action?: string }, signal?: AbortSignal) =>
    get<{ total: number; page: number; pages: number; entries: AuditEntry[]; actors: string[]; actions: string[] }>(`/audit${query(p)}`, signal),
};

/** ดาวน์โหลดผ่าน header แล้วบันทึกเป็นไฟล์ รหัสจึงไม่ติดไปกับลิงก์ */
export async function downloadExport(p: { kind: 'members' | 'day' | 'departments'; day?: number | null; filter?: 'self' | 'verified' }): Promise<string> {
  return send(`/export${query(p)}`, { wait: WAIT.big }, async (res) => {
    const name =
      /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `dhammayatra-${p.kind}${p.day ? `-day${p.day}` : ''}.csv`;
    saveFile(await res.blob(), name);
    return name;
  });
}
export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// === QR ของวันนี้ ใช้ต่อได้เมื่อสัญญาณหลุด ===
const QR_KEY = 'dhammayatra_admin_qr_v1';
export interface KeptQr {
  stop: { id: number; day: number; title: string; landmark: string; unlockDate: string };
  code: StopCode;
  /** เวลาที่โหลดมา (ms) */
  at: number;
}
const bangkokToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** เก็บเฉพาะของวันนี้ อยู่ในแท็บนี้จนออกจากระบบหรือปิดแท็บ */
export function keepQr({ id, day, title, landmark, unlockDate }: KeptQr['stop'], code: StopCode): void {
  if (unlockDate !== bangkokToday()) return;
  try {
    sessionStorage.setItem(QR_KEY, JSON.stringify({ stop: { id, day, title, landmark, unlockDate }, code, at: Date.now() } satisfies KeptQr));
  } catch {
    // เก็บไม่ได้ก็โหลดใหม่ทุกครั้ง
  }
}
export function keptQr(): KeptQr | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(QR_KEY) ?? 'null') as KeptQr | null;
    return kept?.stop.unlockDate === bangkokToday() ? kept : null;
  } catch {
    return null;
  }
}

// === ตัวเลขของวันนี้ที่โหลดได้ล่าสุด ===
let lastDay: { who: string; data: Dashboard; at: number } | null = null;
/** จำไว้จนออกจากระบบหรือปิดแท็บ กลับมาหน้านี้ตอนไม่มีสัญญาณยังเห็นตัวเลขเดิมพร้อมเวลา */
export const keepDay = (who: string, data: Dashboard, at: number): void => void (lastDay = { who, data, at });
export const keptDay = (who: string): { data: Dashboard; at: number } | null =>
  lastDay?.who === who && lastDay.data.date === bangkokToday() ? lastDay : null;

// === เครื่องนี้เป็นของผู้จัดงานหรือไม่ ===
const DEVICE_KEY = 'dhammayatra_admin_device_v1';
const KEEP_KEY = 'dhammayatra_admin_keep_v1';

/** เมนู "หน้าผู้จัดงาน" แสดงเฉพาะเครื่องที่เคยเข้าด้วยรหัส (หายไปเมื่อออกจากระบบ) */
export function isOrganiserDevice(): boolean {
  try {
    return localStorage.getItem(DEVICE_KEY) === '1' || getAdminToken() !== '';
  } catch {
    return false;
  }
}

/** เปิดแอปใหม่บนเครื่องที่เลือก "จำรหัสไว้" */
export function restoreToken(): void {
  try {
    const kept = localStorage.getItem(KEEP_KEY);
    if (kept && !getAdminToken()) setAdminToken(kept);
  } catch {
    // จำไม่ได้ก็กรอกรหัสใหม่
  }
}

export const isTokenKept = (): boolean => {
  try {
    return localStorage.getItem(KEEP_KEY) !== null;
  } catch {
    return false;
  }
};

export function rememberToken(token: string, keep: boolean): void {
  setAdminToken(token);
  try {
    localStorage.setItem(DEVICE_KEY, '1');
    if (keep) localStorage.setItem(KEEP_KEY, token);
    else localStorage.removeItem(KEEP_KEY);
  } catch {
    // โหมดส่วนตัว: อยู่ได้จนปิดแท็บ
  }
}

export function forgetToken(wholeDevice: boolean): void {
  setAdminToken('');
  lastDay = null;
  unanswered.clear();
  try {
    sessionStorage.removeItem(QR_KEY);
    localStorage.removeItem(KEEP_KEY);
    if (wholeDevice) localStorage.removeItem(DEVICE_KEY);
  } catch {
    // ไม่มีอะไรให้ลบ
  }
}
