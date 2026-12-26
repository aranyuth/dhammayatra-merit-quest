import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  History,
  Image as ImageIcon,
  Link2,
  MessageCircleHeart,
  PlusCircle,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  AdminAuthError,
  adminDeleteJoyPost,
  adminDeleteJoyReply,
  createAdminMission,
  createAdminUser,
  fetchAdminAudit,
  fetchAdminJoyBoard,
  fetchAdminMe,
  fetchAdminSummary,
  fetchAdminUsers,
  getAdminExportUrl,
  linkVolunteerToVpeace,
  revokeAdminUser,
  setAdminToken,
  type AdminAuditEntry,
  type AdminJoyBoardResponse,
  type AdminMe,
  type AdminRole,
  type AdminUserItem,
} from '../lib/api';
import type { AdminSummaryResponse, RegistrationSource } from '../types';
import { AvatarBadge } from './AvatarBadge';

const SOURCE_BADGE: Record<RegistrationSource, { label: string; cls: string }> = {
  vpeace_verified: {
    label: 'V-PEACE เดิม',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  self_registered: {
    label: 'ลงทะเบียนใหม่ · รอนำเข้า V-PEACE',
    cls: 'bg-amber-50 text-amber-900 border-amber-300',
  },
  demo_seed: {
    label: 'ตัวอย่างระบบ',
    cls: 'bg-stone-100 text-stone-600 border-stone-200',
  },
};

const ADMIN_ROLE_LABEL: Record<AdminRole, string> = {
  owner: 'เจ้าของงาน',
  staff: 'ผู้ช่วยดูแล',
};

const AUDIT_ACTION_LABEL: Record<string, string> = {
  'admin_user.create': 'เพิ่มผู้ดูแล',
  'admin_user.revoke': 'ถอนสิทธิ์ผู้ดูแล',
  'volunteer.link_vpeace': 'ผูก V-PEACE',
  'mission.create': 'เพิ่มภารกิจ',
  'export.csv': 'ส่งออก CSV',
  'joy_post.delete': 'ลบโพสต์บอร์ด',
  'joy_reply.delete': 'ลบคำตอบบอร์ด',
};

function formatThaiDateTime(iso: string | null | undefined): string {
  if (!iso) return 'ยังไม่เคยใช้งาน';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminView({ onDataChanged }: { onDataChanged: () => void }) {
  const [summary, setSummary] = useState<AdminSummaryResponse | null>(null);
  const [adminMe, setAdminMe] = useState<AdminMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [adminTab, setAdminTab] = useState<'volunteers' | 'qr' | 'mission' | 'joy' | 'admins'>('volunteers');
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [copiedToken, setCopiedToken] = useState('');
  const [copiedLinkToken, setCopiedLinkToken] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'vpeace_verified' | 'self_registered'>('all');
  const [volunteerQuery, setVolunteerQuery] = useState('');
  const [qrQuery, setQrQuery] = useState('');

  // Reconcile / Link new volunteer to official V-PEACE ID
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [linkCode, setLinkCode] = useState('');
  const [linkFeedback, setLinkFeedback] = useState('');

  const [trackId, setTrackId] = useState<number>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [guidanceTip, setGuidanceTip] = useState('');
  const [meritPoints, setMeritPoints] = useState(90);
  const [isBoss, setIsBoss] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Joy Board Moderation State
  const [joyBoard, setJoyBoard] = useState<AdminJoyBoardResponse | null>(null);
  const [joyLoading, setJoyLoading] = useState(false);
  const [joyQuery, setJoyQuery] = useState('');
  const [joyFilter, setJoyFilter] = useState<'all' | 'photo' | 'replies'>('all');
  const [expandedPostId, setExpandedPostId] = useState<number | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<number | null>(null);
  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState<number | null>(null);
  const [deletingKey, setDeletingKey] = useState('');
  const [joyFeedback, setJoyFeedback] = useState('');

  // Admin Users & Audit State (owner only)
  const [adminUsers, setAdminUsers] = useState<AdminUserItem[]>([]);
  const [adminAudit, setAdminAudit] = useState<AdminAuditEntry[]>([]);
  const [adminsLoading, setAdminsLoading] = useState(false);
  const [adminsError, setAdminsError] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('staff');
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [createdTokenInfo, setCreatedTokenInfo] = useState<{
    displayName: string;
    role: AdminRole;
    token: string;
  } | null>(null);
  const [copiedNewToken, setCopiedNewToken] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<number | null>(null);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  function showToast(text: string, tone: 'ok' | 'err' = 'ok') {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2400);
  }

  function handleAuthExpired(message = '') {
    setAuthRequired(true);
    setSummary(null);
    setAdminMe(null);
    setCreatedTokenInfo(null);
    if (message) setAuthError(message);
  }

  async function loadAdminUsersAndAudit() {
    setAdminsLoading(true);
    setAdminsError('');
    try {
      const [usersRes, auditRes] = await Promise.all([
        fetchAdminUsers(),
        fetchAdminAudit(50),
      ]);
      setAdminUsers(usersRes.users);
      setAdminAudit(auditRes.entries);
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
        return;
      }
      setAdminsError(err instanceof Error ? err.message : 'โหลดข้อมูลผู้ดูแลไม่สำเร็จ');
    } finally {
      setAdminsLoading(false);
    }
  }

  async function loadSummary() {
    setLoading(true);
    setAuthError('');
    try {
      const [data, me] = await Promise.all([fetchAdminSummary(), fetchAdminMe()]);
      setAuthRequired(false);
      setSummary(data);
      setAdminMe(me);
      if (me.role === 'staff') {
        setAdminTab((prev) => (prev === 'mission' || prev === 'admins' ? 'volunteers' : prev));
      }
      if (data.tracks.length > 0) {
        setTrackId((prev) => prev || data.tracks[0].id);
      }
      if (me.role === 'owner') {
        void loadAdminUsersAndAudit();
      }
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlockSubmit(e: FormEvent) {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    setAdminToken(passcodeInput.trim());
    setAuthError('');
    try {
      const [data, me] = await Promise.all([fetchAdminSummary(), fetchAdminMe()]);
      setAuthRequired(false);
      setSummary(data);
      setAdminMe(me);
      setPasscodeInput('');
      if (me.role === 'staff') {
        setAdminTab((prev) => (prev === 'mission' || prev === 'admins' ? 'volunteers' : prev));
      }
      if (data.tracks.length > 0) {
        setTrackId((prev) => prev || data.tracks[0].id);
      }
      void loadJoyModeration();
      if (me.role === 'owner') {
        void loadAdminUsersAndAudit();
      }
    } catch (err) {
      if (err instanceof AdminAuthError) {
        setAdminToken('');
        handleAuthExpired('รหัสผู้จัดงานไม่ถูกต้อง กรุณาลองใหม่');
      } else {
        setAuthError(err instanceof Error ? err.message : 'เชื่อมต่อไม่สำเร็จ');
      }
    }
  }

  async function loadJoyModeration() {
    setJoyLoading(true);
    try {
      const data = await fetchAdminJoyBoard();
      setJoyBoard(data);
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
      }
      // Keep UI usable even if joy board fails to load
    } finally {
      setJoyLoading(false);
    }
  }

  useEffect(() => {
    void loadSummary();
    void loadJoyModeration();
  }, []);

  async function handleCreateAdminUser(e: FormEvent) {
    e.preventDefault();
    const displayName = newAdminName.trim();
    if (!displayName) return;
    setCreatingAdmin(true);
    setAdminsError('');
    try {
      const res = await createAdminUser({ displayName, role: newAdminRole });
      setCreatedTokenInfo({
        displayName: res.user.displayName,
        role: res.user.role,
        token: res.token,
      });
      setCopiedNewToken(false);
      setNewAdminName('');
      setNewAdminRole('staff');
      showToast(`เพิ่มผู้ดูแล "${res.user.displayName}" สำเร็จ`);
      await loadAdminUsersAndAudit();
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : 'เพิ่มผู้ดูแลไม่สำเร็จ';
      setAdminsError(msg);
      showToast(msg, 'err');
    } finally {
      setCreatingAdmin(false);
    }
  }

  async function handleRevokeAdminUser(userId: number) {
    setRevokingId(userId);
    setAdminsError('');
    try {
      await revokeAdminUser(userId);
      setConfirmRevokeId(null);
      showToast('ถอนสิทธิ์ผู้ดูแลเรียบร้อยแล้ว');
      await loadAdminUsersAndAudit();
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : 'ถอนสิทธิ์ไม่สำเร็จ';
      setAdminsError(msg);
      showToast(msg, 'err');
    } finally {
      setRevokingId(null);
    }
  }

  async function copyNewAdminToken() {
    if (!createdTokenInfo) return;
    try {
      await navigator.clipboard.writeText(createdTokenInfo.token);
      setCopiedNewToken(true);
      showToast('คัดลอกรหัสผู้ดูแลแล้ว กรุณาเก็บไว้ให้ปลอดภัย');
      window.setTimeout(() => setCopiedNewToken(false), 2000);
    } catch {
      showToast('คัดลอกไม่สำเร็จ กรุณาเลือกข้อความเพื่อคัดลอกเอง', 'err');
    }
  }

  async function handleAdminDeletePost(postId: number) {
    setDeletingKey(`post:${postId}`);
    setJoyFeedback('');
    try {
      await adminDeleteJoyPost(postId);
      setConfirmDeletePostId(null);
      if (expandedPostId === postId) setExpandedPostId(null);
      setJoyFeedback('ลบโพสต์เรียบร้อยแล้ว');
      showToast('ลบโพสต์บอร์ดความปลื้มเรียบร้อย');
      await loadJoyModeration();
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : 'ลบโพสต์ไม่สำเร็จ';
      setJoyFeedback(msg);
      showToast(msg, 'err');
    } finally {
      setDeletingKey('');
    }
  }

  async function handleAdminDeleteReply(replyId: number) {
    setDeletingKey(`reply:${replyId}`);
    setJoyFeedback('');
    try {
      await adminDeleteJoyReply(replyId);
      setConfirmDeleteReplyId(null);
      setJoyFeedback('ลบคำตอบกลับเรียบร้อยแล้ว');
      showToast('ลบคำตอบกลับเรียบร้อย');
      await loadJoyModeration();
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : 'ลบคำตอบกลับไม่สำเร็จ';
      setJoyFeedback(msg);
      showToast(msg, 'err');
    } finally {
      setDeletingKey('');
    }
  }

  async function handleLinkSubmit(e: FormEvent, volunteerId: string) {
    e.preventDefault();
    setLinkFeedback('');
    try {
      const res = await linkVolunteerToVpeace(volunteerId, linkCode);
      setLinkingId(null);
      setLinkCode('');
      const msg = `ผูกข้อมูลกับ V-PEACE #${res.memberCode} (${res.fullName}) เรียบร้อยแล้ว`;
      setLinkFeedback(msg);
      showToast(msg);
      await loadSummary();
      onDataChanged();
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : 'ผูกรหัสไม่สำเร็จ';
      setLinkFeedback(msg);
      showToast(msg, 'err');
    }
  }

  async function handleAddMission(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      await createAdminMission({ trackId, title, description, guidanceTip, meritPoints, isBoss });
      setTitle('');
      setDescription('');
      setGuidanceTip('');
      setIsBoss(false);
      const msg = 'เพิ่มภารกิจใหม่ลง SQLite เรียบร้อย! อสม. ทุกคนจะเห็นด่านใหม่ทันที';
      setFeedback(msg);
      showToast('เพิ่มภารกิจใหม่สำเร็จแล้ว');
      await loadSummary();
      onDataChanged();
    } catch (err) {
      if (err instanceof AdminAuthError) {
        handleAuthExpired();
        return;
      }
      const msg = err instanceof Error ? err.message : 'เพิ่มภารกิจไม่สำเร็จ';
      setFeedback(msg);
      showToast(msg, 'err');
    } finally {
      setSaving(false);
    }
  }

  async function copyToken(token: string) {
    await navigator.clipboard.writeText(token);
    setCopiedToken(token);
    showToast(`คัดลอกรหัส ${token} แล้ว`);
    setTimeout(() => setCopiedToken(''), 1800);
  }

  async function copyQrLink(token: string) {
    const url = `${window.location.origin}/?qr=${encodeURIComponent(token)}`;
    await navigator.clipboard.writeText(url);
    setCopiedLinkToken(token);
    showToast('คัดลอกลิงก์เช็กอินเต็มแล้ว');
    setTimeout(() => setCopiedLinkToken(''), 1800);
  }

  if (authRequired) {
    return (
      <form
        onSubmit={handleUnlockSubmit}
        className="bg-white rounded-3xl border-2 border-[#172033] shadow-[0_5px_0_#172033] p-6 space-y-4 text-center"
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#E0F2FE] border-2 border-[#172033] flex items-center justify-center text-2xl">
          🔐
        </div>
        <div>
          <h2 className="font-display text-lg font-extrabold text-[#172033]">ยืนยันรหัสผู้จัดงาน</h2>
          <p className="text-xs text-[#525D73] mt-1">
            กรอก Admin Token เพื่อดูข้อมูลอาสาสมัคร ส่งออก CSV และจัดการบอร์ดความปลื้ม
          </p>
        </div>
        <input
          type="password"
          required
          autoComplete="off"
          placeholder="กรอกรหัสผู้จัดงาน (ADMIN_TOKEN)"
          value={passcodeInput}
          onChange={(e) => setPasscodeInput(e.target.value)}
          className="w-full rounded-2xl border-2 border-[#CBD5E1] bg-[#F8F9FC] px-4 py-3 text-sm text-center font-bold focus:outline-none focus:border-[#11A2FC] focus:bg-white"
        />
        {authError && (
          <p className="text-xs font-bold text-[#C50E44] bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {authError}
          </p>
        )}
        <button type="submit" className="rbk-btn rbk-btn-sky w-full text-sm py-3">
          ปลดล็อกศูนย์ผู้จัดงาน →
        </button>
      </form>
    );
  }

  if (loading || !summary) {
    return (
      <div className="bg-white rounded-3xl border-2 border-[#CBD5E1] shadow-[0_4px_0_#DCE5F0] p-6 text-center text-sm font-semibold text-[#525D73]">
        กำลังโหลดข้อมูลผู้จัดงานจาก SQLite...
      </div>
    );
  }

  const vq = volunteerQuery.trim().toLowerCase();
  const filteredVolunteers = summary.volunteers.filter((v) => {
    if (sourceFilter !== 'all' && v.registrationSource !== sourceFilter) return false;
    if (!vq) return true;
    return (
      v.displayName.toLowerCase().includes(vq) ||
      v.teamName.toLowerCase().includes(vq) ||
      (v.memberCode ?? '').toLowerCase().includes(vq)
    );
  });

  const qq = qrQuery.trim().toLowerCase();
  const filteredStops = summary.stops.filter((s) => {
    if (!qq) return true;
    return (
      s.landmark_name.toLowerCase().includes(qq) ||
      s.qr_code_token.toLowerCase().includes(qq) ||
      String(s.day_number).includes(qq)
    );
  });

  const isOwner = adminMe?.role === 'owner';
  const adminTabs = isOwner
    ? ([
        ['volunteers', 'รายชื่อ', summary.volunteers.length],
        ['qr', 'QR จุด', summary.stops.length],
        ['mission', 'ภารกิจ', null],
        ['joy', 'บอร์ด', joyBoard?.stats.totalPosts ?? 0],
        ['admins', 'ผู้ดูแล', adminUsers.filter((u) => !u.revokedAt).length || null],
      ] as const)
    : ([
        ['volunteers', 'รายชื่อ', summary.volunteers.length],
        ['qr', 'QR จุด', summary.stops.length],
        ['joy', 'บอร์ด', joyBoard?.stats.totalPosts ?? 0],
      ] as const);

  const vpeaceCount = summary.sourceCounts?.vpeaceVerified ?? 0;
  const newCount = summary.sourceCounts?.selfRegistered ?? 0;
  const refTotal = summary.referralStats?.total ?? 0;
  const refRewarded = summary.referralStats?.rewarded ?? 0;
  const miniPlayers = summary.minigameToday?.players ?? 0;
  const miniTop = summary.minigameToday?.topScore ?? 0;

  return (
    <div className="space-y-4">
      {/* Floating Admin Toast */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,360px)] pointer-events-none">
          <div
            className={`rounded-2xl border-2 px-3.5 py-2.5 text-xs font-extrabold shadow-lg text-center animate-toast-enter ${
              toast.tone === 'err'
                ? 'bg-rose-50 border-rose-300 text-rose-800'
                : 'bg-[#172033] border-[#FDE047] text-[#FFFBEB]'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* RBK 4U v2 Header Card with 2.5D Scenic Banner + Dual CSV Exports */}
      <section className="bg-white rounded-3xl border-2 border-[#CBD5E1] shadow-[0_4px_0_#DCE5F0] overflow-hidden animate-podium-enter">
        <div className="relative h-[96px] overflow-hidden select-none">
          <img
            src="/assets/admin-banner.jpg"
            alt="ฉากเต็นท์กองอำนวยการอาสาสมัครธรรมยาตรา"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white/88 via-white/55 to-transparent pointer-events-none" />
          <div className="relative z-10 h-full px-4 flex flex-col justify-center">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-white/95 border border-sky-200 px-2.5 py-0.5 text-[10px] font-extrabold text-[#2B3BBA] shadow-xs">
                RBK ADMIN CENTER
              </span>
              {adminMe && (
                <span
                  className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold border shadow-xs ${
                    adminMe.role === 'owner'
                      ? 'bg-amber-50/95 border-amber-300 text-amber-900'
                      : 'bg-sky-50/95 border-sky-300 text-sky-900'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[180px]">
                    {ADMIN_ROLE_LABEL[adminMe.role]} · {adminMe.name}
                  </span>
                </span>
              )}
            </div>
            <h2 className="font-display text-lg font-extrabold text-[#172033] leading-snug mt-1">
              ศูนย์ผู้จัดงาน (SQLite Admin)
            </h2>
            <p className="text-[11px] font-semibold text-[#525D73] truncate">
              {isOwner
                ? 'จัดการข้อมูล V-PEACE · QR · ภารกิจ · บอร์ด · ผู้ดูแล'
                : 'ดูสรุป · ส่งออก CSV · ดูแลบอร์ดความปลื้ม'}
            </p>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#ECFDF5] border-2 border-emerald-200 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>ยืนยันจาก V-PEACE เดิม</span>
              </div>
              <div className="font-num text-2xl font-extrabold text-emerald-800 mt-1">
                {vpeaceCount}
              </div>
              <div className="text-[10px] text-emerald-700">
                จากฐานข้อมูล {(summary.directoryCount ?? 0).toLocaleString()} รายชื่อ
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFFBEB] border-2 border-amber-200 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span>ลงทะเบียนใหม่ (รอตรวจ)</span>
              </div>
              <div className="font-num text-2xl font-extrabold text-amber-800 mt-1">
                {newCount}
              </div>
              <div className="text-[10px] text-amber-800">ยังไม่มีรหัสใน V-PEACE</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-[#F0F7FF] border border-sky-200 p-2.5 text-center">
              <div className="font-num text-lg font-extrabold text-[#172033]">
                {summary.coop.totalVolunteers}
              </div>
              <div className="text-[11px] font-semibold text-[#525D73]">ผู้เล่นทั้งหมด</div>
            </div>
            <div className="rounded-2xl bg-[#F0F7FF] border border-sky-200 p-2.5 text-center">
              <div className="font-num text-lg font-extrabold text-[#059669]">
                {summary.coop.totalCheckins}
              </div>
              <div className="text-[11px] font-semibold text-[#525D73]">ครั้งเช็กอิน</div>
            </div>
            <div className="rounded-2xl bg-[#F0F7FF] border border-sky-200 p-2.5 text-center">
              <div className="font-num text-lg font-extrabold text-[#2B3BBA]">
                {summary.coop.totalMissionsCompleted}
              </div>
              <div className="text-[11px] font-semibold text-[#525D73]">ภารกิจสำเร็จ</div>
            </div>
          </div>

          {/* Referral & Today's Mini-Game Overview */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-[#525D73] truncate">
                  🤝 ชวนเพื่อน (Referral)
                </div>
                <div className="font-num text-xs font-extrabold text-[#2B3BBA]">
                  สำเร็จ {refRewarded} / {refTotal}
                </div>
              </div>
            </div>
            <div className="rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-[#525D73] truncate">
                  🌼 มินิเกมวันนี้
                </div>
                <div className="font-num text-xs font-extrabold text-amber-700">
                  {miniPlayers} ท่าน · สูงสุด {miniTop}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={getAdminExportUrl()}
              className="rbk-btn rbk-btn-jade text-xs px-3 py-2.5 no-underline"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Export ทั้งหมด</span>
            </a>
            <a
              href={getAdminExportUrl('self_registered')}
              className="rbk-btn rbk-btn-gold text-xs px-3 py-2.5 no-underline"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Export เฉพาะคนใหม่</span>
            </a>
          </div>
        </div>
      </section>

      {/* Segmented Sub-Tab Bar (role-based: 5 tabs for owner, 3 for staff) */}
      <div
        style={{ animationDelay: '70ms' }}
        className={`grid ${isOwner ? 'grid-cols-5' : 'grid-cols-3'} gap-1 p-1 rounded-2xl bg-white border-2 border-[#172033] shadow-[0_3px_0_#172033] animate-podium-enter`}
      >
        {adminTabs.map(([key, label, count]) => {
          const active = adminTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setAdminTab(key);
                if (key === 'admins' && isOwner) {
                  void loadAdminUsersAndAudit();
                }
              }}
              className={`min-h-[44px] rounded-xl px-1 text-[11px] font-extrabold transition-all cursor-pointer flex flex-col items-center justify-center leading-tight ${
                active
                  ? 'bg-gradient-to-b from-[#38BDF8] to-[#11A2FC] text-ink border-2 border-[#172033] shadow-[0_2px_0_#172033]'
                  : 'text-[#525D73] hover:text-[#172033]'
              }`}
            >
              <span className="truncate max-w-full">{label}</span>
              {count !== null && (
                <span className={`text-[9px] font-num ${active ? 'text-sky-100' : 'text-[#64748B]'}`}>
                  ({count})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Volunteer Table with Search + Source Filter & Link-to-VPEACE */}
      {adminTab === 'volunteers' && (
      <section
        style={{ animationDelay: '140ms' }}
        className="bg-white rounded-3xl border-2 border-[#CBD5E1] p-4 shadow-[0_4px_0_#DCE5F0] animate-podium-enter space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-extrabold text-[#172033]">รายชื่อและสถานะฐานข้อมูล</h3>
          </div>
          <span className="text-[11px] font-num font-bold text-[#525D73]">
            พบ {filteredVolunteers.length} ท่าน
          </span>
        </div>

        {/* Search Box */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={volunteerQuery}
            onChange={(e) => setVolunteerQuery(e.target.value)}
            placeholder="ค้นหาชื่อ, ทีม หรือรหัส V-PEACE..."
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9FC] pl-8 pr-8 py-2 text-xs focus:outline-none focus:border-sky-400 focus:bg-white"
          />
          {volunteerQuery && (
            <button
              type="button"
              aria-label="ล้างคำค้นหารายชื่อ"
              onClick={() => setVolunteerQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              ['all', `ทั้งหมด (${summary.volunteers.length})`],
              ['vpeace_verified', `V-PEACE เดิม (${vpeaceCount})`],
              ['self_registered', `ลงทะเบียนใหม่ (${newCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSourceFilter(key)}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                sourceFilter === key
                  ? 'bg-[#172033] text-white border-[#172033]'
                  : 'bg-[#F8F9FC] text-[#525D73] border-[#CBD5E1] hover:border-amber-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {linkFeedback && (
          <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            {linkFeedback}
          </p>
        )}

        <div className="space-y-2">
          {filteredVolunteers.map((v) => {
            const src = v.registrationSource ?? 'self_registered';
            const badge = SOURCE_BADGE[src];
            return (
              <div
                key={v.id}
                className="rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] px-3.5 py-2.5 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <AvatarBadge
                      avatarUrl={v.avatarUrl}
                      avatarEmoji={v.avatarEmoji}
                      name={v.displayName}
                      sizeClass="w-10 h-10 text-base shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[#172033] truncate">
                        {v.displayName}
                      </div>
                      <div className="text-[11px] text-[#525D73] truncate">
                        {v.teamName} · {v.rankTitle}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                          {src === 'vpeace_verified' && v.memberCode
                            ? `✓ V-PEACE #${v.memberCode}`
                            : badge.label}
                        </span>
                        {isOwner && src === 'self_registered' && (
                          <button
                            type="button"
                            onClick={() => {
                              setLinkingId(linkingId === v.id ? null : v.id);
                              setLinkCode('');
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 border border-sky-200 rounded-full px-2 py-0.5 cursor-pointer"
                          >
                            <Link2 className="w-3 h-3" />
                            <span>ผูกรหัส V-PEACE</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-auto">
                    <div className="text-sm font-extrabold text-amber-700">{v.meritPoints} แต้ม</div>
                    <div className="text-[11px] text-[#525D73]">
                      {v.daysCount} จุด · {v.missionsCount} ภารกิจ
                    </div>
                  </div>
                </div>

                {isOwner && linkingId === v.id && (
                  <form
                    onSubmit={(e) => handleLinkSubmit(e, v.id)}
                    className="flex items-center gap-2 pt-2 border-t border-[#CBD5E1]"
                  >
                    <input
                      type="text"
                      required
                      placeholder="ใส่รหัสสมาชิก V-PEACE เช่น 990000001"
                      value={linkCode}
                      onChange={(e) => setLinkCode(e.target.value)}
                      className="flex-1 min-w-0 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="submit"
                      className="shrink-0 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3 py-1.5 cursor-pointer"
                    >
                      ยืนยันผูกชื่อ
                    </button>
                  </form>
                )}
              </div>
            );
          })}

          {filteredVolunteers.length === 0 && (
            <p className="text-center text-xs text-[#64748B] py-4">ไม่มีรายชื่อในหมวดนี้</p>
          )}
        </div>
      </section>
      )}

      {/* TAB 2: QR Tokens for Route Stops (Search + Dual Copy Code & Full Link) */}
      {adminTab === 'qr' && (
      <section
        style={{ animationDelay: '140ms' }}
        className="bg-white rounded-3xl border-2 border-[#CBD5E1] p-4 shadow-[0_4px_0_#DCE5F0] animate-podium-enter space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-4 h-4 text-amber-600 shrink-0" />
            <h3 className="text-sm font-extrabold text-[#172033] truncate">
              รหัส QR ประจำจุด (สำหรับทำป้ายหน้างาน)
            </h3>
          </div>
          <span className="text-[11px] font-num font-bold text-[#525D73] shrink-0">
            {filteredStops.length}/{summary.stops.length}
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={qrQuery}
            onChange={(e) => setQrQuery(e.target.value)}
            placeholder="ค้นหาเลขวัน, ชื่ออนุสรณ์สถาน หรือรหัส QR..."
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9FC] pl-8 pr-8 py-2 text-xs focus:outline-none focus:border-sky-400 focus:bg-white"
          />
          {qrQuery && (
            <button
              type="button"
              aria-label="ล้างคำค้นหา QR"
              onClick={() => setQrQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-2">
          {filteredStops.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#172033] truncate">
                  จุดที่ {s.day_number}: {s.landmark_name}
                </div>
                <div className="text-[11px] font-mono text-amber-800">
                  QR: {s.qr_code_token}
                  {s.daily_code ? ` · โค้ดป้าย: ${s.daily_code}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void copyToken(s.qr_code_token)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:border-amber-400 text-[#172033] cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedToken === s.qr_code_token ? 'คัดลอกแล้ว' : 'รหัส'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void copyQrLink(s.qr_code_token)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-[#E0F2FE] border border-sky-300 hover:bg-sky-200 text-[#2B3BBA] cursor-pointer"
                >
                  <Link2 className="w-3 h-3" />
                  <span>{copiedLinkToken === s.qr_code_token ? 'คัดลอกแล้ว' : 'ลิงก์'}</span>
                </button>
              </div>
            </div>
          ))}
          {filteredStops.length === 0 && (
            <p className="text-center text-xs text-[#64748B] py-4">ไม่พบจุดเช็กอินที่ตรงกับคำค้นหา</p>
          )}
        </div>
      </section>
      )}

      {/* TAB 3: Data-Driven Add Mission Form (owner only) */}
      {isOwner && adminTab === 'mission' && (
      <form
        onSubmit={handleAddMission}
        style={{ animationDelay: '140ms' }}
        className="bg-white rounded-3xl border-2 border-[#CBD5E1] p-4 shadow-[0_4px_0_#DCE5F0] animate-podium-enter space-y-3"
      >
        <div className="flex items-center gap-2">
          <PlusCircle className="w-4 h-4 text-amber-600" />
          <h3 className="text-sm font-extrabold text-[#172033]">เพิ่มภารกิจใหม่ (Data-Driven)</h3>
        </div>

        <select
          value={trackId}
          onChange={(e) => setTrackId(Number(e.target.value))}
          className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9FC] px-3 py-2.5 text-sm font-semibold"
        >
          {summary.tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>

        <input
          type="text"
          required
          placeholder="ชื่อภารกิจ เช่น นำสวดมนต์บทธัมมจักกัปปวัตตนสูตร"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9FC]/60 px-3.5 py-2.5 text-sm"
        />

        <textarea
          rows={2}
          required
          placeholder="คำอธิบายภารกิจ"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9FC]/60 px-3.5 py-2.5 text-sm"
        />

        <input
          type="text"
          placeholder="เคล็ดลับแนะนำมือใหม่ (Optional)"
          value={guidanceTip}
          onChange={(e) => setGuidanceTip(e.target.value)}
          className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9FC]/60 px-3.5 py-2.5 text-sm"
        />

        <div className="flex items-center justify-between gap-3">
          <label className="text-xs font-semibold text-[#525D73] flex items-center gap-2">
            <span>ดวงบุญ:</span>
            <input
              type="number"
              min={10}
              max={500}
              step={10}
              value={meritPoints}
              onChange={(e) => setMeritPoints(Number(e.target.value))}
              className="w-20 rounded-lg border border-[#CBD5E1] px-2 py-1 text-sm font-bold text-[#172033]"
            />
          </label>
          <label className="text-xs font-semibold text-[#525D73] flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isBoss}
              onChange={(e) => setIsBoss(e.target.checked)}
              className="rounded"
            />
            <span>เป็นด่าน BOSS</span>
          </label>
        </div>

        {feedback && (
          <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
            {feedback}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full rbk-btn rbk-btn-sky text-sm py-3 px-4"
        >
          {saving ? 'กำลังบันทึก...' : 'เพิ่มภารกิจเข้าผังทันที'}
        </button>
      </form>
      )}

      {/* TAB 4: Joy Board Moderation Panel */}
      {adminTab === 'joy' && (
      <section
        style={{ animationDelay: '140ms' }}
        className="bg-white rounded-3xl border-2 border-[#CBD5E1] p-4 shadow-[0_4px_0_#DCE5F0] animate-podium-enter space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MessageCircleHeart className="w-4 h-4 text-rose-500 shrink-0" />
            <h3 className="text-sm font-extrabold text-[#172033] truncate">
              จัดการโพสต์บอร์ดความปลื้ม
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadJoyModeration()}
            disabled={joyLoading}
            className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-[#F8F9FC] hover:border-amber-300 px-2.5 py-1.5 text-[11px] font-bold text-[#525D73] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${joyLoading ? 'animate-spin' : ''}`} />
            <span>รีเฟรช</span>
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] p-2 text-center">
            <div className="text-base font-extrabold text-[#172033]">
              {joyBoard?.stats.totalPosts ?? 0}
            </div>
            <div className="text-[10px] text-[#525D73]">โพสต์ทั้งหมด</div>
          </div>
          <div className="rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] p-2 text-center">
            <div className="text-base font-extrabold text-sky-700">
              {joyBoard?.stats.totalReplies ?? 0}
            </div>
            <div className="text-[10px] text-[#525D73]">คำตอบกลับ</div>
          </div>
          <div className="rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] p-2 text-center">
            <div className="text-base font-extrabold text-rose-600">
              {joyBoard?.stats.totalReactions ?? 0}
            </div>
            <div className="text-[10px] text-[#525D73]">กำลังใจรวม</div>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={joyQuery}
            onChange={(e) => setJoyQuery(e.target.value)}
            placeholder="ค้นหาชื่อ, ทีม, กิจกรรม หรือข้อความ..."
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9FC] pl-8 pr-8 py-2 text-xs focus:outline-none focus:border-amber-400 focus:bg-white"
          />
          {joyQuery && (
            <button
              type="button"
              aria-label="ล้างคำค้นหา"
              onClick={() => setJoyQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              ['all', 'ทั้งหมด'],
              ['photo', 'มีรูปภาพ'],
              ['replies', 'มีคำตอบ'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setJoyFilter(key)}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                joyFilter === key
                  ? 'bg-[#172033] text-white border-[#172033]'
                  : 'bg-[#F8F9FC] text-[#525D73] border-[#CBD5E1] hover:border-amber-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {joyFeedback && (
          <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            {joyFeedback}
          </p>
        )}

        {/* Post List */}
        {(() => {
          const q = joyQuery.trim().toLowerCase();
          const posts = (joyBoard?.posts ?? []).filter((p) => {
            if (joyFilter === 'photo' && !p.imageUrl) return false;
            if (joyFilter === 'replies' && p.replies.length === 0) return false;
            if (!q) return true;
            return (
              p.displayName.toLowerCase().includes(q) ||
              p.teamName.toLowerCase().includes(q) ||
              p.activityTitle.toLowerCase().includes(q) ||
              p.content.toLowerCase().includes(q)
            );
          });

          if (joyLoading && !joyBoard) {
            return (
              <p className="text-center text-xs text-[#64748B] py-4">
                กำลังโหลดโพสต์บอร์ดความปลื้ม...
              </p>
            );
          }

          if (posts.length === 0) {
            return (
              <p className="text-center text-xs text-[#64748B] py-4">
                ไม่พบโพสต์ที่ตรงกับเงื่อนไข
              </p>
            );
          }

          return (
            <div className="space-y-2.5">
              {posts.map((post) => {
                const isExpanded = expandedPostId === post.id;
                const isConfirming = confirmDeletePostId === post.id;
                const formattedDate = new Date(post.createdAt).toLocaleString('th-TH', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={post.id}
                    className="rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <AvatarBadge
                          avatarUrl={post.avatarUrl}
                          avatarEmoji={post.avatarEmoji}
                          name={post.displayName}
                          sizeClass="w-8 h-8 text-sm shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-[#172033] truncate">
                            {post.displayName}
                          </div>
                          <div className="text-[10px] text-[#525D73] truncate">
                            {post.teamName} · {formattedDate}
                          </div>
                        </div>
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={deletingKey === `post:${post.id}`}
                            onClick={() => void handleAdminDeletePost(post.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            {deletingKey === `post:${post.id}` ? 'กำลังลบ...' : 'ยืนยันลบ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePostId(null)}
                            className="px-2 py-1 rounded-lg bg-white border border-[#CBD5E1] text-[#525D73] text-[10px] font-bold cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePostId(post.id)}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[10px] font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>ลบโพสต์</span>
                        </button>
                      )}
                    </div>

                    {post.activityTitle && (
                      <div className="inline-block rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        {post.activityTitle}
                      </div>
                    )}

                    <p className="text-xs text-[#172033] whitespace-pre-wrap break-words leading-relaxed">
                      {post.content}
                    </p>

                    {post.imageUrl && (
                      <div className="rounded-xl overflow-hidden border border-[#CBD5E1] bg-white">
                        <img
                          src={post.imageUrl}
                          alt="รูปประกอบโพสต์"
                          className="max-h-40 w-full object-cover block"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#CBD5E1]/70">
                      <div className="flex items-center gap-2.5 text-[10px] font-bold text-[#525D73]">
                        <span>❤️ {post.reactionCount} กำลังใจ</span>
                        {post.imageUrl && (
                          <span className="inline-flex items-center gap-0.5 text-amber-800">
                            <ImageIcon className="w-3 h-3" />
                            มีรูป
                          </span>
                        )}
                      </div>

                      {post.replies.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                          className="text-[11px] font-bold text-sky-700 hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'ซ่อนคำตอบ' : `ดูคำตอบ (${post.replies.length})`}
                        </button>
                      )}
                    </div>

                    {isExpanded && post.replies.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[#CBD5E1]/70">
                        {post.replies.map((reply) => {
                          const confirmingReply = confirmDeleteReplyId === reply.id;
                          return (
                            <div
                              key={reply.id}
                              className="rounded-xl bg-white border border-[#CBD5E1] px-2.5 py-2 flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-extrabold text-[#172033] truncate">
                                  {reply.displayName}{' '}
                                  <span className="font-normal text-[#64748B]">
                                    · {reply.teamName}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#475569] mt-0.5 break-words">
                                  {reply.content}
                                </p>
                              </div>
                              {confirmingReply ? (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={deletingKey === `reply:${reply.id}`}
                                    onClick={() => void handleAdminDeleteReply(reply.id)}
                                    className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    ยืนยัน
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteReplyId(null)}
                                    className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[#525D73] text-[10px] font-bold cursor-pointer"
                                  >
                                    ยกเลิก
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReplyId(reply.id)}
                                  className="shrink-0 text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                                >
                                  ลบ
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </section>
      )}
      {/* TAB 5: Admin Users & Audit Log (owner only) */}
      {isOwner && adminTab === 'admins' && (
      <section
        style={{ animationDelay: '140ms' }}
        className="space-y-4 animate-podium-enter"
      >
        {/* One-time Created Token Banner (state only, never persisted to storage) */}
        {createdTokenInfo && (
          <div className="bg-[#FFFBEB] rounded-3xl border-2 border-[#172033] shadow-[0_4px_0_#172033] p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-amber-200 border-2 border-[#172033] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#172033]" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold text-[#172033]">
                  สร้างรหัสผู้ดูแลสำเร็จ (แสดงครั้งเดียว)
                </h3>
                <p className="text-xs font-semibold text-amber-900 mt-0.5">
                  {createdTokenInfo.displayName} · {ADMIN_ROLE_LABEL[createdTokenInfo.role]}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border-2 border-amber-300 px-3 py-2.5 font-mono text-sm font-extrabold text-[#172033] break-all select-all text-center">
              {createdTokenInfo.token}
            </div>

            <p className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 leading-relaxed">
              คำเตือน: กรุณาคัดลอกและส่งต่อให้ผู้ดูแลทันที หากปิดกล่องนี้แล้วจะไม่สามารถกลับมาดูรหัสเต็มได้อีก
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void copyNewAdminToken()}
                className="rbk-btn rbk-btn-sky min-h-[44px] text-xs px-3 py-2.5"
              >
                <Copy className="w-4 h-4 shrink-0" />
                <span>{copiedNewToken ? 'คัดลอกแล้ว' : 'คัดลอกรหัส'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCreatedTokenInfo(null)}
                className="min-h-[44px] rounded-2xl bg-white border-2 border-[#CBD5E1] hover:border-[#172033] text-xs font-extrabold text-[#172033] px-3 py-2.5 cursor-pointer"
              >
                ปิดกล่องนี้
              </button>
            </div>
          </div>
        )}

        {/* Add New Admin Form */}
        <form
          onSubmit={handleCreateAdminUser}
          className="bg-white rounded-3xl border-2 border-[#CBD5E1] p-4 shadow-[0_4px_0_#DCE5F0] space-y-3"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#2B3BBA] shrink-0" />
            <h3 className="text-sm font-extrabold text-[#172033]">เพิ่มผู้ดูแลรายคน</h3>
          </div>

          <input
            type="text"
            required
            placeholder="ชื่อผู้ดูแล เช่น พี่สมชาย (ทีมทะเบียน)"
            value={newAdminName}
            onChange={(e) => setNewAdminName(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8F9FC] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#11A2FC] focus:bg-white"
          />

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#525D73]">บทบาทสิทธิ์การใช้งาน</div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['staff', 'ผู้ช่วยดูแล', 'ดูสรุป · CSV · บอร์ด'],
                  ['owner', 'เจ้าของงาน', 'จัดการได้ทุกอย่าง'],
                ] as const
              ).map(([roleKey, label, hint]) => {
                const selected = newAdminRole === roleKey;
                return (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => setNewAdminRole(roleKey)}
                    className={`min-h-[44px] rounded-2xl border-2 px-2.5 py-2 text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#E0F2FE] border-[#11A2FC] text-[#172033]'
                        : 'bg-[#F8F9FC] border-[#CBD5E1] text-[#525D73]'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{label}</div>
                    <div className="text-[10px] font-semibold opacity-80">{hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {adminsError && (
            <p className="text-xs font-bold text-[#C50E44] bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 break-words">
              {adminsError}
            </p>
          )}

          <button
            type="submit"
            disabled={creatingAdmin}
            className="w-full rbk-btn rbk-btn-sky min-h-[44px] text-sm py-3 px-4"
          >
            {creatingAdmin ? 'กำลังสร้างรหัส...' : 'สร้างรหัสผู้ดูแลใหม่'}
          </button>
        </form>

        {/* Admin Users List */}
        <div className="bg-white rounded-3xl border-2 border-[#CBD5E1] p-4 shadow-[0_4px_0_#DCE5F0] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="w-4 h-4 text-[#2B3BBA] shrink-0" />
              <h3 className="text-sm font-extrabold text-[#172033] truncate">
                รายการผู้ดูแล ({adminUsers.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void loadAdminUsersAndAudit()}
              disabled={adminsLoading}
              className="shrink-0 min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-[#F8F9FC] hover:border-sky-300 px-3 py-1.5 text-[11px] font-bold text-[#525D73] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${adminsLoading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
          </div>

          {adminsLoading && adminUsers.length === 0 ? (
            <p className="text-center text-xs text-[#64748B] py-4">กำลังโหลดรายการผู้ดูแล...</p>
          ) : adminUsers.length === 0 ? (
            <p className="text-center text-xs text-[#64748B] py-4">
              ยังไม่มีผู้ดูแลรายคน (ตอนนี้ใช้รหัสหลัก ADMIN_TOKEN)
            </p>
          ) : (
            <div className="space-y-2">
              {adminUsers.map((u) => {
                const revoked = Boolean(u.revokedAt);
                const confirming = confirmRevokeId === u.id;
                return (
                  <div
                    key={u.id}
                    className={`rounded-2xl border p-3 space-y-2 ${
                      revoked
                        ? 'bg-stone-50 border-stone-200 opacity-75'
                        : 'bg-[#F8F9FC] border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-sm font-extrabold text-[#172033] break-words">
                          {u.displayName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              u.role === 'owner'
                                ? 'bg-amber-50 text-amber-900 border-amber-200'
                                : 'bg-sky-50 text-sky-900 border-sky-200'
                            }`}
                          >
                            {ADMIN_ROLE_LABEL[u.role]}
                          </span>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white border border-[#CBD5E1] text-[#172033]">
                            ••••{u.tokenHint}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              revoked
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {revoked ? 'ถูกถอนสิทธิ์' : 'ใช้งาน'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-[#525D73]">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>ใช้ล่าสุด: {formatThaiDateTime(u.lastUsedAt)}</span>
                        </div>
                      </div>

                      {!revoked && (
                        confirming ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={revokingId === u.id}
                              onClick={() => void handleRevokeAdminUser(u.id)}
                              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              {revokingId === u.id ? 'กำลังถอน...' : 'ยืนยันถอน'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeId(null)}
                              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] text-[#525D73] text-[11px] font-bold cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeId(u.id)}
                            className="shrink-0 min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-bold cursor-pointer"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>ถอนสิทธิ์</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Audit Log */}
        <div className="bg-white rounded-3xl border-2 border-[#CBD5E1] p-4 shadow-[0_4px_0_#DCE5F0] space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#2B3BBA] shrink-0" />
            <h3 className="text-sm font-extrabold text-[#172033]">บันทึกการกระทำล่าสุด</h3>
          </div>

          {adminAudit.length === 0 ? (
            <p className="text-center text-xs text-[#64748B] py-4">ยังไม่มีบันทึกการกระทำ</p>
          ) : (
            <div className="space-y-2">
              {adminAudit.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-[#F8F9FC] border border-[#CBD5E1] px-3 py-2.5 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-extrabold text-[#172033]">
                      {entry.actorName}
                    </span>
                    <span className="text-[10px] text-[#64748B] font-num">
                      {formatThaiDateTime(entry.createdAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-full bg-[#E0F2FE] border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-[#2B3BBA]">
                      {AUDIT_ACTION_LABEL[entry.action] ?? entry.action}
                    </span>
                    {entry.target && (
                      <span className="text-[#525D73] break-words">{entry.target}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      )}
    </div>
  );
}
