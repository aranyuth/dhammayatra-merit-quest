import type {
  AdminSummaryResponse,
  DirectoryMember,
  GameStateResponse,
  LeaderboardResponse,
} from '../types';

/** ข้อผิดพลาดจาก API ที่รู้ HTTP status (เช่น 404 = ไม่พบอาสาสมัคร) แยกจากเน็ตหลุด */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  let data: { error?: string } | null = null;
  try {
    data = await res.json();
  } catch {
    // ตอบกลับไม่ใช่ JSON (เช่นหน้า 502 ของ proxy) ถือเป็นปัญหาการเชื่อมต่อ
    throw new ApiError('เกิดข้อผิดพลาดในการเชื่อมต่อ', res.status);
  }
  if (!res.ok) {
    throw new ApiError(data?.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อ', res.status);
  }
  return data as T;
}

export async function searchDirectory(params: { q?: string; level?: string; status?: string }) {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.level && params.level !== 'all') sp.set('level', params.level);
  if (params.status && params.status !== 'all') sp.set('status', params.status);
  const res = await fetch(`/api/directory/search?${sp.toString()}`);
  return parseJson<{ totalDirectory: number; items: DirectoryMember[] }>(res);
}

export async function enterVolunteer(payload: {
  displayName?: string;
  firstName?: string;
  lastName?: string;
  nickname?: string;
  pinCode?: string;
  teamName: string;
  avatarEmoji?: string;
  avatarUrl?: string;
  memberCode?: string;
  memberLevel?: string;
  refCode?: string;
}) {
  let savedRef = payload.refCode || '';
  if (!savedRef) {
    try {
      savedRef = localStorage.getItem('dhammayatra_ref_code_v1') || '';
    } catch {
      savedRef = '';
    }
  }
  const res = await fetch('/api/auth/enter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, refCode: savedRef || undefined }),
  });
  const data = await parseJson<{ volunteer: { id: string }; isNew: boolean }>(res);
  if (savedRef) {
    try {
      localStorage.removeItem('dhammayatra_ref_code_v1');
    } catch {
      // Ignore storage error
    }
  }
  return data;
}

export async function fetchGameState(volunteerId: string) {
  const res = await fetch(`/api/state?volunteerId=${encodeURIComponent(volunteerId)}`);
  return parseJson<GameStateResponse>(res);
}

export async function updateLargeTextPref(volunteerId: string, largeTextMode: boolean) {
  const res = await fetch('/api/preferences', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ volunteerId, largeTextMode }),
  });
  return parseJson<{ ok: boolean }>(res);
}

export async function updateCustomAvatar(volunteerId: string, customAvatarUrl: string) {
  const res = await fetch('/api/profile/avatar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ volunteerId, customAvatarUrl }),
  });
  return parseJson<{ ok: boolean; customAvatarUrl: string; avatarUrl: string }>(res);
}

export async function submitCheckin(payload: {
  volunteerId: string;
  stopId?: number;
  qrCodeToken?: string;
  dailyCode?: string;
  note?: string;
  bonusPhotoUrl?: string;
}) {
  const res = await fetch('/api/checkin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    ok: boolean;
    stopId: number;
    earnedPoints: number;
    basePoints: number;
    bonusPoints: number;
    streakDays?: number;
    streakBonusPoints?: number;
    streakMilestone?: number | null;
    stopTitle: string;
    landmarkName: string;
  }>(res);
}

export async function uploadCheckinPhoto(payload: {
  volunteerId: string;
  stopId: number;
  photoDataUrl: string;
}) {
  const res = await fetch('/api/checkin/photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    ok: boolean;
    earnedBonusPoints: number;
    totalBonusPoints: number;
    bonusPhotoUrl: string;
  }>(res);
}

export async function completeDailyMission(
  dailyMissionId: number,
  payload: { volunteerId: string; reflectionNote: string; buddyName: string },
) {
  const res = await fetch(`/api/daily-missions/${dailyMissionId}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    ok: boolean;
    stopId: number;
    earnedPoints: number;
    missionTitle: string;
    isBoss: boolean;
  }>(res);
}

export async function completeMission(
  missionId: number,
  payload: { volunteerId: string; reflectionNote: string; buddyName: string },
) {
  const res = await fetch(`/api/missions/${missionId}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    ok: boolean;
    earnedPoints: number;
    missionTitle: string;
    isBoss: boolean;
  }>(res);
}

export async function fetchLeaderboard(volunteerId?: string) {
  const q = volunteerId ? `?volunteerId=${encodeURIComponent(volunteerId)}` : '';
  const res = await fetch(`/api/leaderboard${q}`);
  return parseJson<LeaderboardResponse>(res);
}

const ADMIN_TOKEN_KEY = 'dhammayatra_admin_token';

export class AdminAuthError extends Error {
  constructor(message = 'ต้องกรอกรหัสผู้จัดงานก่อนเข้าถึง') {
    super(message);
    this.name = 'AdminAuthError';
  }
}

export function getAdminToken(): string {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setAdminToken(token: string) {
  try {
    if (token.trim()) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token.trim());
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function adminHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getAdminToken();
  return token ? { ...extra, 'x-admin-token': token } : extra;
}

export function getAdminExportUrl(source?: 'self_registered'): string {
  const sp = new URLSearchParams();
  if (source) sp.set('source', source);
  const token = getAdminToken();
  if (token) sp.set('adminToken', token);
  const q = sp.toString();
  return `/api/admin/export.csv${q ? `?${q}` : ''}`;
}

async function parseAdminJson<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    throw new AdminAuthError();
  }
  return parseJson<T>(res);
}

export async function fetchAdminSummary() {
  const res = await fetch('/api/admin/summary', { headers: adminHeaders() });
  return parseAdminJson<AdminSummaryResponse>(res);
}

export async function linkVolunteerToVpeace(volunteerId: string, memberCode: string) {
  const res = await fetch(`/api/admin/volunteers/${encodeURIComponent(volunteerId)}/link-vpeace`, {
    method: 'POST',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ memberCode }),
  });
  return parseAdminJson<{ ok: boolean; memberCode: string; fullName: string }>(res);
}

export async function createAdminMission(payload: {
  trackId: number;
  title: string;
  description: string;
  guidanceTip: string;
  meritPoints: number;
  isBoss: boolean;
}) {
  const res = await fetch('/api/admin/missions', {
    method: 'POST',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseAdminJson<{ ok: boolean; missionId: number; levelOrder: number }>(res);
}

export interface AdminJoyReplyItem {
  id: number;
  postId: number;
  volunteerId: string;
  displayName: string;
  teamName: string;
  content: string;
  createdAt: string;
}

export interface AdminJoyPostItem {
  id: number;
  volunteerId: string;
  displayName: string;
  teamName: string;
  avatarEmoji: string;
  avatarUrl?: string;
  activityTitle: string;
  content: string;
  imageUrl: string;
  createdAt: string;
  reactionCount: number;
  replies: AdminJoyReplyItem[];
}

export interface AdminJoyBoardResponse {
  stats: {
    totalPosts: number;
    totalReplies: number;
    totalReactions: number;
  };
  posts: AdminJoyPostItem[];
}

export async function fetchAdminJoyBoard() {
  const res = await fetch('/api/admin/joy-board', { headers: adminHeaders() });
  return parseAdminJson<AdminJoyBoardResponse>(res);
}

export async function adminDeleteJoyPost(postId: number) {
  const res = await fetch(`/api/admin/joy-board/posts/${postId}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  return parseAdminJson<{ ok: boolean }>(res);
}

export async function adminDeleteJoyReply(replyId: number) {
  const res = await fetch(`/api/admin/joy-board/replies/${replyId}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  return parseAdminJson<{ ok: boolean }>(res);
}

// === ผู้ดูแลรายคน (owner/staff) + บันทึกการกระทำ ===
// staff: ดูสรุป ส่งออก CSV และดูแล Joy Board เท่านั้น (เรียก API อื่นจะได้ 403 พร้อมข้อความภาษาไทย)
// owner: ทำได้ทุกอย่าง รวมถึงเพิ่ม/ถอนผู้ดูแล และดูบันทึกการกระทำ
export type AdminRole = 'owner' | 'staff';

export interface AdminMe {
  name: string;
  role: AdminRole;
  /** true เมื่อเข้าด้วยรหัสหลัก ADMIN_TOKEN (หรือโหมดพัฒนาที่ยังไม่ตั้งรหัส) */
  isMaster: boolean;
}

export interface AdminUserItem {
  id: number;
  displayName: string;
  role: AdminRole;
  /** 4 ตัวท้ายของรหัส ไว้ให้ผู้ดูแลจำได้ว่าถือรหัสไหน */
  tokenHint: string;
  createdBy: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface AdminAuditEntry {
  id: number;
  actorName: string;
  actorRole: AdminRole;
  action: string;
  target: string;
  createdAt: string;
}

export async function fetchAdminMe() {
  const res = await fetch('/api/admin/me', { headers: adminHeaders() });
  return parseAdminJson<AdminMe>(res);
}

export async function fetchAdminUsers() {
  const res = await fetch('/api/admin/users', { headers: adminHeaders() });
  return parseAdminJson<{ users: AdminUserItem[] }>(res);
}

/** คืนรหัสจริง (`token`) ครั้งเดียว ต้องแสดงให้เจ้าของงานคัดลอกทันที ระบบเก็บแค่ hash */
export async function createAdminUser(payload: { displayName: string; role: AdminRole }) {
  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseAdminJson<{
    user: { id: number; displayName: string; role: AdminRole; tokenHint: string };
    token: string;
  }>(res);
}

export async function revokeAdminUser(userId: number) {
  const res = await fetch(`/api/admin/users/${userId}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  return parseAdminJson<{ ok: boolean }>(res);
}

export async function fetchAdminAudit(limit = 100) {
  const res = await fetch(`/api/admin/audit?limit=${limit}`, { headers: adminHeaders() });
  return parseAdminJson<{ entries: AdminAuditEntry[] }>(res);
}

export async function fetchJoyBoard(volunteerId: string, filter: 'all' | 'team' | 'tagged' = 'all') {
  const res = await fetch(
    `/api/joy-board?volunteerId=${encodeURIComponent(volunteerId)}&filter=${encodeURIComponent(filter)}`,
  );
  return parseJson<import('../types').JoyBoardResponse>(res);
}

export async function createJoyPost(payload: {
  volunteerId: string;
  content: string;
  activityTitle?: string;
  imageDataUrl?: string;
}) {
  const res = await fetch('/api/joy-board/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ ok: boolean; postId: number; taggedCount: number }>(res);
}

export async function deleteJoyPost(postId: number, volunteerId: string) {
  const res = await fetch(
    `/api/joy-board/posts/${postId}?volunteerId=${encodeURIComponent(volunteerId)}`,
    { method: 'DELETE' },
  );
  return parseJson<{ ok: boolean }>(res);
}

export async function toggleJoyReaction(
  postId: number,
  payload: { volunteerId: string; reactionKey: import('../types').JoyReactionKey },
) {
  const res = await fetch(`/api/joy-board/posts/${postId}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    ok: boolean;
    active: boolean;
    earnedPoints: number;
    dailyRewardCount: number;
    dailyRewardCap: number;
  }>(res);
}

export async function createJoyReply(
  postId: number,
  payload: { volunteerId: string; content: string },
) {
  const res = await fetch(`/api/joy-board/posts/${postId}/reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    ok: boolean;
    replyId: number;
    earnedPoints: number;
    dailyRewardCount: number;
    dailyRewardCap: number;
    taggedCount: number;
  }>(res);
}

export async function fetchNotifications(volunteerId: string) {
  const res = await fetch(`/api/notifications?volunteerId=${encodeURIComponent(volunteerId)}`);
  return parseJson<{
    unreadCount: number;
    items: import('../types').JoyNotificationItem[];
  }>(res);
}

export async function markNotificationsRead(payload: {
  volunteerId: string;
  notificationId?: number;
}) {
  const res = await fetch('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ ok: boolean }>(res);
}

export interface MinigameLeaderEntry {
  rank: number;
  volunteerId: string;
  displayName: string;
  avatarEmoji: string;
  avatarUrl: string;
  score: number;
  maxCombo: number;
}

export interface MinigameLeaderboardResponse {
  todayDate: string;
  dailyTop: MinigameLeaderEntry[];
  todayLeader: MinigameLeaderEntry | null;
  myTodayBest: { score: number; maxCombo: number } | null;
}

export async function fetchMinigameLeaderboard(volunteerId?: string) {
  const qs = volunteerId ? `?volunteerId=${encodeURIComponent(volunteerId)}` : '';
  const res = await fetch(`/api/minigame/leaderboard${qs}`);
  return parseJson<MinigameLeaderboardResponse>(res);
}

export async function claimMinigameReward(payload: {
  volunteerId: string;
  score: number;
  maxCombo: number;
}) {
  const res = await fetch('/api/minigame/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<
    {
      ok: boolean;
      earnedPoints: number;
      alreadyClaimed: boolean;
      rank: import('../types').RankInfo;
      isNewDailyBest: boolean;
      isNewGlobalDailyBest: boolean;
    } & MinigameLeaderboardResponse
  >(res);
}

export interface Teaching {
  id: number;
  title: string;
  body: string;
  /** วันที่แสดงธรรมตามการ์ดต้นฉบับ ว่าง = การ์ดไม่ได้ระบุ */
  taughtOn: string;
}

export async function fetchTeachings() {
  const res = await fetch('/api/teachings');
  return parseJson<{ teachings: Teaching[] }>(res);
}
