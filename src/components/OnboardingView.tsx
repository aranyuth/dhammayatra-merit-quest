/* Hallmark · pre-emit critique: P4 H5 E4 S4 R5 V4 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { HoldDoor } from './HoldDoor';
import { ArrowLeft, ArrowRight, ChevronRight, Gamepad2, ListChecks, QrCode, Search, Star, UserPlus, X } from 'lucide-react';
import { readGuestPlay } from '../game/api';
import { enterVolunteer, searchDirectory } from '../lib/api';
import { whole } from '../game/screen/words';
import { useBackLayer } from '../game/useBackLayer';
import type { DirectoryMember } from '../types';
import { PRESET_AVATAR_MAP, resolveAvatarBadgeSrc } from './AvatarBadge';
import { PetalBurstCanvas, type BurstTrigger } from './PetalBurstCanvas';

const AVATARS = ['🌸', '🏮', '✨', '🧭', '🌼'] as const;
const LEVEL_FILTERS = ['all', 'พระ', 'เจ้าหน้าที่', 'อาสาสมัคร'] as const;
const MANUAL_LEVELS = [
  { value: 'อาสาสมัคร', label: 'อาสาสมัคร', emoji: '🌼', icon: '/assets/role-volunteer.webp' },
  { value: 'เจ้าหน้าที่', label: 'เจ้าหน้าที่', emoji: '🏮', icon: '/assets/role-staff.webp' },
  { value: 'พระ', label: 'พระ', emoji: '🙏', icon: '/assets/role-monk.webp' },
] as const;

const GUIDE_POSES = {
  wai: '/assets/guide-bear-wai.webp',
  present: '/assets/guide-bear-present.webp',
  cheer: '/assets/guide-bear-cheer.webp',
} as const;

type Stage = 'title' | 'find' | 'register' | 'stamp';

interface EnteredPassport {
  id: string;
  name: string;
  team: string;
  level?: string;
  avatarUrl?: string;
}

const VPEACE_DEPARTMENTS = [
  'กองรักษาบรรยากาศ',
  'แผนกรักษาระเบียบ',
  'แผนกเพชรวิสุทธิ์',
  'แผนกแก้วตะวัน',
  'แผนกแก้วพิทักษ์',
  'แผนกเพชรกลางแก้ว',
  'แผนกบรรยากาศแก้ว',
  'แผนกบรรยากาศแก้ว2',
  'แผนกบรรยากาศแก้ว3',
  'แผนกแกล้วกล้าตะวัน',
  'แผนกเพชรสว่าง',
  'แผนกบุญสว่าง',
  'แผนกสุทธาโภชน์',
  'แผนก DMM',
  'แผนกรักษ์อาสา',
] as const;

const STATUS_BADGE: Record<string, { label: string; dot: string; cls: string }> = {
  active: { label: 'พร้อมเดินทาง', dot: 'bg-emerald-500', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  inactive: { label: 'พักชั่วคราว', dot: 'bg-amber-400', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  expired: { label: 'สมาชิกเดิม', dot: 'bg-slate-400', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
  other: { label: 'เพื่อนร่วมทาง', dot: 'bg-sky-400', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
};

const ROLE_RING_STYLE: Record<string, { ring: string; emoji: string }> = {
  พระ: {
    ring: 'bg-gradient-to-br from-[#FDE047] via-[#FCBD1E] to-[#D97706]',
    emoji: '🙏',
  },
  เจ้าหน้าที่: {
    ring: 'bg-gradient-to-br from-[#38BDF8] via-[#11A2FC] to-[#0284C7]',
    emoji: '🏮',
  },
  อาสาสมัคร: {
    ring: 'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#059669]',
    emoji: '🌼',
  },
};

function RoleAvatarBadge({
  avatarUrl,
  level,
  name,
  sizeClass = 'w-12 h-12 text-lg',
  badgeSizeClass = 'w-5 h-5 text-[0.75rem]',
}: {
  avatarUrl?: string;
  level?: string;
  name: string;
  sizeClass?: string;
  badgeSizeClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const role = ROLE_RING_STYLE[level ?? ''] ?? ROLE_RING_STYLE.อาสาสมัคร;
  const resolvedSrc = resolveAvatarBadgeSrc(avatarUrl, role.emoji);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  return (
    <div className={`relative shrink-0 ${sizeClass}`}>
      <div className={`w-full h-full rounded-full p-[2.5px] shadow-xs ${role.ring}`}>
        <div className="w-full h-full rounded-full border-2 border-white bg-[#F0F7FF] overflow-hidden flex items-center justify-center">
          {resolvedSrc && !imgFailed ? (
            <img
              src={resolvedSrc}
              alt={name}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <span>{role.emoji}</span>
          )}
        </div>
      </div>
      <span
        aria-hidden="true"
        className={`absolute -bottom-0.5 -right-0.5 ${badgeSizeClass} rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center leading-none`}
      >
        {role.emoji}
      </span>
    </div>
  );
}

/** น้องหมีขาว RBK (ตัวนำทาง · บรีฟน้องนิ ครั้งที่ 3) พูดในกล่องคำพูด (อ้างอิงฉากถามชื่อแบบ Township / Clash of Clans จาก GameFeelings) */
function GuideDialog({
  pose,
  children,
  monkClass = 'h-[150px]',
  tone = 'light',
  onHold,
}: {
  pose: keyof typeof GUIDE_POSES;
  children: ReactNode;
  monkClass?: string;
  tone?: 'light' | 'glass';
  /** กดน้องหมีค้างไว้: ทางเข้าลับของผู้จัดงาน */
  onHold?: () => void;
}) {
  const bear = (
    <img
      key={pose}
      src={GUIDE_POSES[pose]}
      alt="น้องหมีขาว RBK"
      className={`${monkClass} w-auto max-w-none shrink-0 -mb-1 drop-shadow-[0_6px_6px_rgba(23,32,51,0.18)] onb-guide-in`}
    />
  );
  return (
    <div className="flex items-end gap-1.5">
      {onHold ? <HoldDoor onOpen={onHold} className="shrink-0">{bear}</HoldDoor> : bear}
      <div
        className={`onb-bubble-in relative flex-1 min-w-0 mb-6 rounded-2xl border-2 border-[#172033] px-4 py-3 shadow-[0_3px_0_#172033] ${
          tone === 'glass' ? 'bg-white/95' : 'bg-white'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute -left-[9px] bottom-4 w-4 h-4 rotate-45 bg-white border-l-2 border-b-2 border-[#172033]"
        />
        <span className="relative inline-flex items-center rounded-full bg-[#FCBD1E] border border-[#172033] px-2 py-px text-[0.75rem] font-extrabold text-[#172033]">
          น้องหมีขาว RBK
        </span>
        <div className="relative mt-1 text-[1.0625rem] leading-snug font-bold text-[#172033]">{children}</div>
      </div>
    </div>
  );
}

function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`ขั้นที่ ${step} จาก ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 rounded-full border border-[#172033] transition-all duration-200 ${
            i + 1 === step ? 'w-7 bg-[#FCBD1E]' : i + 1 < step ? 'w-2.5 bg-[#11A2FC]' : 'w-2.5 bg-white'
          }`}
        />
      ))}
    </div>
  );
}

function BackButton({ onClick, label = 'ย้อนกลับ' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full bg-white border-2 border-[#172033] shadow-[0_2px_0_#172033] text-[#172033] active:translate-y-px active:shadow-[0_1px_0_#172033] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FCBD1E]/70 cursor-pointer"
    >
      <ArrowLeft className="w-5 h-5" />
    </button>
  );
}

/** พื้นหลังส่วนบนของหน้าค้นหา/ลงทะเบียน: ฉากเกาะลอยฟ้าเดียวกับหน้าเปิด จางลงเป็นฟ้าอ่อน */
function SkyBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden">
      <img
        src="/assets/onboarding-title-bg.jpg"
        alt=""
        className="w-full h-full object-cover object-[50%_18%] opacity-80"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#E0F2FE]/10 via-[#EAF6FF]/60 to-[#EAF6FF]" />
    </div>
  );
}

const inputCls =
  'w-full min-w-0 min-h-[48px] rounded-xl border-2 border-[#CBD5E1] bg-[#F8F9FC] px-3.5 py-2.5 text-base text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#11A2FC] focus:bg-white focus:ring-4 focus:ring-[#11A2FC]/15 aria-[invalid=true]:border-red-400';

interface OnboardingViewProps {
  /** to = 'court': เริ่มที่ลานแสงวันที่ 1 เลย ไม่ผ่านแผนที่ */
  onEntered: (volunteerId: string, to?: 'court' | 'sample') => void;
  /** เพิ่งเล่นลานแรกมา: ข้ามหน้าชื่อเกมไปหาชื่อเลย */
  initialStage?: 'title' | 'find';
  /** ทางเข้าลับของผู้จัดงาน: กดค้างตรา RBK */
  onAdmin: () => void;
}

export function OnboardingView({ onEntered, initialStage = 'title', onAdmin }: OnboardingViewProps) {
  const [stage, setStage] = useState<Stage>(initialStage);
  /** มีแสงจากลานแรกรอย้ายเข้าบัญชี */
  const [firstLight] = useState(() => readGuestPlay() !== null);
  const [regStep, setRegStep] = useState(1);
  const [entered, setEntered] = useState<EnteredPassport | null>(null);
  const [burst, setBurst] = useState<BurstTrigger | null>(null);
  const confirmPrimaryRef = useRef<HTMLButtonElement>(null);

  // Directory search state
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<(typeof LEVEL_FILTERS)[number]>('all');
  const [results, setResults] = useState<DirectoryMember[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchAgain, setSearchAgain] = useState(0);
  // รายชื่อเป็นข้อมูลของคนจริง: ยังไม่พิมพ์ครบ 2 ตัว ไม่ขอและไม่แสดงชื่อใคร
  const typed = query.trim();
  const canSearch = typed.length >= 2;
  const [selected, setSelected] = useState<DirectoryMember | null>(null);

  // Manual entry state aligned 1:1 with V-PEACE schema + live duplicate guard
  const [memberLevel, setMemberLevel] = useState<(typeof MANUAL_LEVELS)[number]['value']>('อาสาสมัคร');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [nickname, setNickname] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [teamName, setTeamName] = useState<string>(VPEACE_DEPARTMENTS[0]);
  const [avatarEmoji, setAvatarEmoji] = useState('🌼');
  const [possibleMatches, setPossibleMatches] = useState<DirectoryMember[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [stepError, setStepError] = useState('');

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [stage, regStep]);

  useEffect(() => {
    if (stage !== 'register') return;
    const probe = firstName.trim() || nickname.trim();
    if (probe.length < 2) {
      setPossibleMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await searchDirectory({ q: probe });
        if (active) setPossibleMatches(res.items.slice(0, 3));
      } catch {
        if (active) setPossibleMatches([]);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [firstName, nickname, stage]);

  useEffect(() => {
    if (stage !== 'find') return;
    setSearchFailed(false);
    if (!canSearch) {
      setResults([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchDirectory({ q: typed, level: levelFilter });
        if (!active) return;
        setResults(res.items);
      } catch {
        if (!active) return;
        setResults([]);
        setSearchFailed(true);
      } finally {
        if (active) setSearching(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [typed, canSearch, levelFilter, stage, searchAgain]);

  /** ถอยหนึ่งหน้า ใช้ทั้งปุ่มบนจอและปุ่มย้อนกลับของมือถือ (true = ยังมีหน้าให้ถอยต่อ) */
  function stageBack(): boolean {
    if (loading) return true;
    setStepError('');
    setError('');
    if (stage === 'find') {
      setStage('title');
      return false;
    }
    if (regStep > 1) setRegStep(regStep - 1);
    else setStage('find');
    return true;
  }
  useBackLayer(stage === 'find' || stage === 'register', stageBack);
  useBackLayer(selected !== null, () => {
    if (loading) return true;
    setSelected(null);
    return false;
  });

  // หน้าต่าง "ใช่คุณไหม": โฟกัสปุ่มหลัก + กด Esc เพื่อปิด
  useEffect(() => {
    if (!selected) return;
    confirmPrimaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, loading]);

  // ประทับตราแล้วโปรยกลีบดอกไม้ (ตรงจังหวะตรายางกดลง)
  useEffect(() => {
    if (stage !== 'stamp') return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const t = setTimeout(() => setBurst({ id: Date.now(), tier: 'medium' }), 1200);
    return () => clearTimeout(t);
  }, [stage]);

  function openPassport(p: EnteredPassport) {
    setEntered(p);
    setSelected(null);
    setStage('stamp');
  }

  async function handleDirectoryEnter() {
    if (!selected) return;
    setError('');
    setLoading(true);
    try {
      const fallbackEmoji = selected.level === 'พระ' ? '🙏' : selected.level === 'เจ้าหน้าที่' ? '🏮' : '🌼';
      const res = await enterVolunteer({
        displayName: selected.fullName,
        teamName: selected.department || 'กองรักษาบรรยากาศ',
        avatarEmoji: fallbackEmoji,
        directoryRef: selected.ref,
        memberLevel: selected.level,
      });
      openPassport({
        id: res.volunteer.id,
        name: selected.fullName,
        team: selected.department || 'กองรักษาบรรยากาศ',
        level: selected.level,
        avatarUrl: selected.avatarUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบได้');
    } finally {
      setLoading(false);
    }
  }

  async function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    if (regStep < 3) {
      goNextRegStep();
      return;
    }
    if (pinCode.trim().length < 4) {
      setStepError('กรอกเบอร์โทร 4 ตัวท้าย ไว้ใช้เข้าซ้ำครับ');
      return;
    }
    setError('');
    setStepError('');
    setLoading(true);
    try {
      const displayName = [firstName.trim(), lastName.trim(), nickname.trim()].filter(Boolean).join(' ');
      const res = await enterVolunteer({
        displayName,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        nickname: nickname.trim(),
        pinCode,
        teamName,
        avatarEmoji,
        memberLevel,
      });
      openPassport({
        id: res.volunteer.id,
        name: displayName,
        team: teamName,
        level: memberLevel,
        avatarUrl: PRESET_AVATAR_MAP[avatarEmoji]?.src,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบได้');
    } finally {
      setLoading(false);
    }
  }

  function goNextRegStep() {
    if (regStep === 2 && (!firstName.trim() || !lastName.trim() || !nickname.trim())) {
      setStepError('กรอกชื่อ นามสกุล และชื่อเล่นให้ครบก่อนนะครับ');
      return;
    }
    setStepError('');
    setRegStep((s) => Math.min(3, s + 1));
  }

  async function handleDemoLogin() {
    setError('');
    setLoading(true);
    try {
      const res = await enterVolunteer({
        displayName: 'พี่นก',
        pinCode: '1111',
        teamName: 'ทีมปทุมธานี 1',
        avatarEmoji: '🌸',
      });
      onEntered(res.volunteer.id, 'sample');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบได้');
    } finally {
      setLoading(false);
    }
  }

  const visibleResults = canSearch ? results : [];

  // ───────────────────────── 1. หน้าเปิดเกม ─────────────────────────
  if (stage === 'title') {
    return (
      <div className="relative min-h-[100dvh] overflow-hidden flex flex-col bg-[#7DD3FC]">
        <img
          src="/assets/onboarding-title-bg.jpg"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0B5A8E]/30 via-transparent via-40% to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-[#F0FDF4]/95 via-[#F0FDF4]/70 to-transparent"
        />

        <header className="relative z-10 w-full max-w-md mx-auto px-5 pt-[max(20px,env(safe-area-inset-top))] text-center flex flex-col items-center">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 border-2 border-[#172033] shadow-[0_2px_0_#172033] px-3 py-0.5 text-xs font-extrabold text-[#172033]">
            ภารกิจ 31 วัน · ม.ค. 2570
          </span>
          <HoldDoor onOpen={onAdmin} className="mt-3">
            <span className="block w-14 h-14 rounded-full bg-white border-[3px] border-[#172033] shadow-[0_3px_0_#172033] overflow-hidden p-0.5">
              <img src="/assets/rbk-emblem.jpg" alt="ตรา RBK VOLUNTEER" className="w-full h-full object-contain rounded-full" />
            </span>
          </HoldDoor>
          <h1 className="font-display mt-2 text-white leading-[1.05]">
            <span className="block text-[2.75rem] font-extrabold tracking-tight onb-title-text">ธรรมยาตรา</span>
            <span className="block text-[1.875rem] font-extrabold text-[#FCBD1E] onb-title-text">เควสต์</span>
          </h1>
          <p className="mt-2 inline-block rounded-full bg-[#172033]/55 px-3 py-1 text-sm font-semibold text-white">
            {whole('พาสปอร์ตสะสมวันรับบุญ')} · RBK VOLUNTEER
          </p>
        </header>

        <div className="flex-1 min-h-6" />

        <div className="relative z-10 w-full max-w-md mx-auto px-4 pb-[max(20px,env(safe-area-inset-bottom))]">
          <GuideDialog pose="wai" monkClass="h-[170px] onb-idle-bob" tone="glass" onHold={onAdmin}>
            สวัสดีครับ! มาออกเดินทางรับบุญ 31 วันไปด้วยกันนะครับ
          </GuideDialog>
          <button
            type="button"
            onClick={() => setStage('find')}
            className="rbk-btn rbk-btn-gold w-full py-4 mt-3 text-xl font-display focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
          >
            <span>เริ่มออกเดินทาง</span>
            <ArrowRight className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loading}
            className="mt-2 w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-sm font-bold text-[#0B4A7A] hover:bg-white/60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/40 disabled:opacity-60 cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4" />
            <span>{loading ? 'กำลังเปิดตัวอย่าง...' : 'ลองเล่นตัวอย่างก่อน'}</span>
          </button>
          {error && (
            <p role="alert" className="mt-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>
      </div>
    );
  }

  // ───────────────────────── 4. ประทับตราพาสปอร์ต ─────────────────────────
  if (stage === 'stamp' && entered) {
    const role = ROLE_RING_STYLE[entered.level ?? ''] ?? ROLE_RING_STYLE.อาสาสมัคร;
    const avatarSrc = resolveAvatarBadgeSrc(entered.avatarUrl, role.emoji);
    const shortName = entered.name.split(' ').slice(-1)[0] || entered.name;
    return (
      <div className="relative min-h-[100dvh] bg-[#EAF6FF] overflow-hidden">
        <PetalBurstCanvas trigger={burst} />
        <SkyBackdrop />
        <div className="relative w-full max-w-md mx-auto px-4 pt-[max(16px,env(safe-area-inset-top))] pb-8 flex flex-col">
          <GuideDialog pose="cheer" monkClass="h-[160px]">
            {entered.level === 'พระ'
              ? whole('นมัสการหลวงพี่ครับ! พาสปอร์ตบุญของหลวงพี่พร้อมแล้ว')
              : whole(`ยินดีต้อนรับ${shortName ? `คุณ${shortName}` : ''}ครับ! พาสปอร์ตบุญของคุณพร้อมแล้ว`)}
          </GuideDialog>

          <div className="relative mt-4 w-full aspect-[760/555] onb-passport-in" aria-label="พาสปอร์ตบุญของคุณ">
            <img src="/assets/passport-open.webp" alt="" aria-hidden="true" className="absolute inset-0 w-full h-full" />
            {/* รูปโปรไฟล์ในวงทองหน้าซ้าย (วัดจากภาพ 760×555: ศูนย์กลาง 150,170 รัศมีใน ~58) */}
            <div
              className="absolute rounded-full overflow-hidden bg-[#F0F7FF] flex items-center justify-center"
              style={{ left: '12.1%', top: '20.2%', width: '15.3%', aspectRatio: '1' }}
            >
              {avatarSrc ? (
                <img src={avatarSrc} alt="" className="w-full h-full object-cover object-top" />
              ) : (
                <span className="text-2xl">{role.emoji}</span>
              )}
            </div>
            <div className="absolute left-[13%] right-[54%] top-[47%] text-[#3B2F1E]">
              <div className="text-[0.75rem] font-bold tracking-wide text-[#8A6D3B]">{whole('ผู้ถือพาสปอร์ต')}</div>
              <div className="font-display text-[0.9375rem] font-extrabold leading-tight line-clamp-2">{entered.name}</div>
              <div className="mt-1 text-[0.75rem] font-semibold text-[#6B5536] line-clamp-1">{entered.team}</div>
              <div className="mt-2 text-[0.75rem] font-semibold text-[#6B5536]">31 วัน · ม.ค. 2570</div>
            </div>
            {/* ตราประทับหน้าขวา + ตรายางกดลง */}
            <div className="absolute left-[56%] top-[24%] w-[30%] aspect-square">
              <img src="/assets/passport-stamp.webp" alt="ตราประทับวันแรก" className="absolute inset-0 w-full h-full onb-stamp-mark" />
              <img
                src="/assets/passport-stamp-tool.webp"
                alt=""
                aria-hidden="true"
                className="absolute left-[8%] -top-[60%] w-[84%] onb-stamp-tool"
              />
            </div>
          </div>

          {/* แต่ละวันทำอะไร: ลานแสงก่อน แล้ว 3 ขั้นตามหน้าต่างของวัน (เช็กอิน → ภารกิจ → การ์ดสรุป) */}
          <section aria-labelledby="onb-daily-steps" className="mt-3 rounded-2xl bg-white/95 border-2 border-[#172033] shadow-[0_3px_0_#172033] p-3.5">
            <h2 id="onb-daily-steps" className="font-display text-base font-extrabold text-[#172033]">
              แต่ละวันทำอะไรบ้าง
            </h2>
            <ol className="mt-2 space-y-2">
              {[
                { Icon: null, text: 'เล่นลานแสงของวัน 3 ลาน' },
                { Icon: QrCode, text: 'ไปถึงจุดรับบุญ สแกน QR หรือกรอกโค้ดที่ป้ายหน้างาน' },
                { Icon: ListChecks, text: 'ทำภารกิจประจำวัน 4 อย่าง' },
                { Icon: Star, text: 'ดูการ์ดสรุปดวงบุญของวัน' },
              ].map(({ Icon, text }, i) => (
                <li key={text} className="flex items-center gap-2.5">
                  <span className="relative w-10 h-10 shrink-0 rounded-xl bg-[#FFFBEB] border-2 border-[#172033] flex items-center justify-center">
                    {Icon ? (
                      <Icon className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
                    ) : (
                      <img src="/assets/game/lamp-stand-lit.webp" alt="" className="h-8 w-auto" />
                    )}
                    <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[#11A2FC] text-white text-[0.75rem] font-extrabold flex items-center justify-center">
                      {i + 1}
                    </span>
                  </span>
                  <span className="text-[0.9375rem] font-semibold text-[#172033] leading-snug">{text}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2.5 pt-2.5 border-t border-[#E2E8F0] text-sm text-[#334155] leading-relaxed">
              ไม่ได้ไปหน้างานก็ทำภารกิจได้ ขาดวันไหนก็ตามทำย้อนหลังได้ ไม่มีบทลงโทษ
            </p>
          </section>

          <button
            type="button"
            onClick={() => onEntered(entered.id, 'court')}
            className="rbk-btn rbk-btn-gold w-full py-4 mt-4 text-lg font-display focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/50"
          >
            <span>เล่นลานแสงวันที่ 1</span>
            <ArrowRight className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() => onEntered(entered.id)}
            className="rbk-btn rbk-btn-white w-full min-h-12 mt-3 text-base font-display focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/50"
          >
            ไปที่แผนที่เส้นทาง
          </button>
        </div>
      </div>
    );
  }

  // ───────────────────────── 3. ลงทะเบียนใหม่ (3 ขั้น) ─────────────────────────
  if (stage === 'register') {
    const guideText =
      regStep === 1
        ? 'ยังไม่มีชื่อในระบบไม่เป็นไรครับ ก่อนอื่น คุณเป็นสมาชิกระดับไหนครับ?'
        : regStep === 2
          ? memberLevel === 'พระ'
            ? 'ขอทราบชื่อและฉายาด้วยครับ'
            : 'ชื่ออะไรดีครับ? กรอกชื่อจริงและชื่อเล่นได้เลย'
          : 'อีกนิดเดียวครับ เลือกแผนก และตั้งรหัสไว้เข้าซ้ำ';
    return (
      <div className="relative min-h-[100dvh] bg-[#EAF6FF]">
        <SkyBackdrop />
        <form
          onSubmit={handleManualSubmit}
          noValidate
          className="relative w-full max-w-md mx-auto px-4 pt-[max(12px,env(safe-area-inset-top))] pb-8"
        >
          <div className="flex items-center justify-between gap-3">
            <BackButton
              onClick={stageBack}
            />
            <StepDots step={regStep} total={3} />
            <span className="w-11 text-right text-xs font-extrabold text-[#334155]">{regStep}/3</span>
          </div>

          <div className="mt-2">
            <GuideDialog pose={regStep === 3 ? 'present' : 'wai'} monkClass="h-[132px]">
              {guideText}
            </GuideDialog>
          </div>

          <div key={regStep} className="rbk-card-hero mt-3 p-4 space-y-4 animate-tab-enter">
            {regStep === 1 && (
              <>
                <div role="radiogroup" aria-label="ระดับสมาชิก" className="grid grid-cols-3 gap-2.5">
                  {MANUAL_LEVELS.map((lv) => {
                    const on = memberLevel === lv.value;
                    return (
                      <button
                        key={lv.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => {
                          setMemberLevel(lv.value);
                          setAvatarEmoji(lv.emoji);
                        }}
                        className={`min-h-[120px] rounded-2xl border-2 p-2 flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/40 cursor-pointer ${
                          on
                            ? 'bg-[#FFFBEB] border-[#172033] shadow-[0_3px_0_#172033] -translate-y-0.5'
                            : 'bg-white border-[#CBD5E1] hover:border-[#11A2FC]'
                        }`}
                      >
                        <img src={lv.icon} alt="" className="w-16 h-16 object-contain" />
                        <span className="text-sm font-extrabold text-[#172033]">{lv.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#525D73] leading-relaxed">
                  ระบบจะติดป้าย “ลงทะเบียนใหม่” ไว้ให้เจ้าหน้าที่ตรวจและนำเข้า V-PEACE ภายหลัง
                </p>
              </>
            )}

            {regStep === 2 && (
              <>
                <div>
                  <label htmlFor="firstName" className="block text-sm font-bold text-[#172033] mb-1">
                    {memberLevel === 'พระ' ? 'ชื่อพระภิกษุ' : 'ชื่อจริง'}
                  </label>
                  <input
                    id="firstName"
                    maxLength={40}
                    type="text"
                    autoComplete="given-name"
                    placeholder={memberLevel === 'พระ' ? 'เช่น พระสมชาย' : 'เช่น กนกวรรณ'}
                    value={firstName}
                    aria-invalid={Boolean(stepError) && !firstName.trim()}
                    onChange={(e) => setFirstName(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="lastName" className="block text-sm font-bold text-[#172033] mb-1">
                    {memberLevel === 'พระ' ? 'ฉายา / นามสกุล' : 'นามสกุล'}
                  </label>
                  <input
                    id="lastName"
                    maxLength={40}
                    type="text"
                    autoComplete="family-name"
                    placeholder={memberLevel === 'พระ' ? 'เช่น ฐิตปุญฺโญ' : 'เช่น ใจดี'}
                    value={lastName}
                    aria-invalid={Boolean(stepError) && !lastName.trim()}
                    onChange={(e) => setLastName(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="nickname" className="block text-sm font-bold text-[#172033] mb-1">
                    ชื่อเล่น
                  </label>
                  <input
                    id="nickname"
                    maxLength={30}
                    type="text"
                    autoComplete="nickname"
                    placeholder="เช่น ลูกแก้ว, ฟ้า"
                    value={nickname}
                    aria-invalid={Boolean(stepError) && !nickname.trim()}
                    onChange={(e) => setNickname(e.target.value)}
                    className={inputCls}
                  />
                </div>

                {/* Smart Duplicate Guard against existing V-PEACE directory */}
                {possibleMatches.length > 0 && (
                  <div className="rounded-2xl bg-emerald-50/90 border-2 border-emerald-300 p-3 space-y-2 animate-pop">
                    <div className="text-sm font-extrabold text-emerald-900">
                      พบชื่อคล้ายกันในระบบเดิม ใช่ท่านนี้ไหมครับ?
                    </div>
                    {possibleMatches.map((m) => (
                      <button
                        key={m.ref}
                        type="button"
                        onClick={() => {
                          setQuery(m.fullName);
                          setStage('find');
                          setSelected(m);
                        }}
                        className="w-full min-h-[52px] text-left flex items-center gap-2.5 rounded-xl bg-white border-2 border-emerald-200 hover:border-emerald-500 p-2 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 cursor-pointer"
                      >
                        <RoleAvatarBadge
                          avatarUrl={m.avatarUrl}
                          level={m.level}
                          name={m.fullName}
                          sizeClass="w-10 h-10 text-base"
                          badgeSizeClass="w-4 h-4 text-[0.75rem]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-extrabold text-[#172033] truncate">{m.fullName}</div>
                          <div className="text-xs text-[#525D73] truncate">{m.department}</div>
                        </div>
                        <span className="shrink-0 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1">
                          ใช้ชื่อเดิม
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {regStep === 3 && (
              <>
                <div>
                  <label htmlFor="teamName" className="block text-sm font-bold text-[#172033] mb-1">
                    แผนกในกองรักษาบรรยากาศ
                  </label>
                  <select id="teamName" value={teamName} onChange={(e) => setTeamName(e.target.value)} className={inputCls}>
                    {VPEACE_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept === 'กองรักษาบรรยากาศ' ? 'กองรักษาบรรยากาศ (ยังไม่ระบุแผนก)' : dept}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pinCode" className="block text-sm font-bold text-[#172033] mb-1">
                    เบอร์โทร 4 ตัวท้าย (ไว้เข้าซ้ำ)
                  </label>
                  <input
                    id="pinCode"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="off"
                    minLength={4}
                    maxLength={6}
                    placeholder="เช่น 4567"
                    value={pinCode}
                    aria-invalid={Boolean(stepError) && pinCode.trim().length < 4}
                    onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                    className={`${inputCls} text-lg tracking-[0.3em]`}
                  />
                </div>
                <div>
                  <span className="block text-sm font-bold text-[#172033] mb-1.5">สัญลักษณ์ประจำตัว (แทนรูปโปรไฟล์)</span>
                  <div role="radiogroup" aria-label="สัญลักษณ์ประจำตัว" className="grid grid-cols-5 gap-2">
                    {AVATARS.map((emoji) => {
                      const preset = PRESET_AVATAR_MAP[emoji];
                      const on = avatarEmoji === emoji;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          aria-label={preset?.label ?? emoji}
                          onClick={() => setAvatarEmoji(emoji)}
                          className={`h-14 p-1 rounded-xl border-2 flex items-center justify-center transition-transform duration-100 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/40 cursor-pointer ${
                            on ? 'bg-[#FFFBEB] border-[#172033] shadow-[0_2px_0_#172033]' : 'bg-white border-[#CBD5E1] hover:border-[#11A2FC]'
                          }`}
                        >
                          {preset ? (
                            <img src={preset.src} alt="" className="w-10 h-10 object-contain rounded-lg" />
                          ) : (
                            <span className="text-xl">{emoji}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {(stepError || error) && (
              <p role="alert" className="text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {stepError || error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="rbk-btn rbk-btn-gold w-full py-3.5 text-lg font-display focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/50"
            >
              <span>{regStep < 3 ? 'ถัดไป' : loading ? 'กำลังเปิดพาสปอร์ต...' : 'รับพาสปอร์ตบุญ'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ───────────────────────── 2. น้องหมีขาวถามชื่อ + ค้นหา ─────────────────────────
  return (
    <div className="relative min-h-[100dvh] flex flex-col bg-[#EAF6FF]">
      <SkyBackdrop />
      <div className="relative flex-1 flex flex-col w-full max-w-md mx-auto px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(8px,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3">
          <BackButton onClick={stageBack} label="กลับหน้าแรก" />
          <span className="rounded-full bg-white/90 border border-[#172033]/20 px-3 py-1 text-xs font-bold text-[#334155]">
            ฐาน V-PEACE 7,577 ท่าน
          </span>
        </div>

        <div className="mt-2">
          <GuideDialog pose="present" monkClass="h-[140px]" onHold={onAdmin}>
            {initialStage === 'find' && firstLight && (
              <><span className="whitespace-nowrap">เก็บแสงแรกไว้ให้แล้ว</span>{' '}</>
            )}
            <span className="whitespace-nowrap">ค้นหาชื่อของคุณ</span><span className="whitespace-nowrap">ในรายชื่อ</span> <span className="whitespace-nowrap">V-PEACE ครับ</span> <span className="whitespace-nowrap">พิมพ์ชื่อจริง</span> <span className="whitespace-nowrap">ชื่อเล่น</span> <span className="whitespace-nowrap">หรือรหัสสมาชิกก็ได้</span>
          </GuideDialog>
        </div>

        <div className="rbk-card-hero mt-3 p-4 space-y-3">
          <div>
            <label htmlFor="memberSearch" className="block font-display text-lg font-extrabold text-ink">
              พิมพ์ชื่อของคุณ
            </label>
            <p id="memberSearchHint" className="text-base leading-snug text-ink-soft">
              แค่ 2 ตัวอักษรแรกก็พอ <span className="whitespace-nowrap">แล้วเลือกชื่อของคุณ</span>
            </p>
          </div>
          <div className="relative">
            <Search aria-hidden="true" className="w-5 h-5 text-rbk-sky-deep absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="memberSearch"
              type="search"
              autoComplete="off"
              enterKeyHint="search"
              aria-describedby="memberSearchHint"
              placeholder="ชื่อจริงหรือชื่อเล่น"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected(null);
              }}
              className="w-full min-h-[52px] rounded-2xl border-2 border-[#172033] bg-white pl-11 pr-12 py-3 text-lg text-[#172033] placeholder:text-[#94A3B8] shadow-[0_3px_0_#172033] focus:outline-none focus:ring-4 focus:ring-[#FCBD1E]/60 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                aria-label="ล้างคำค้นหา"
                onClick={() => {
                  setQuery('');
                  setSelected(null);
                }}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 inline-flex items-center justify-center rounded-full text-[#525D73] hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#11A2FC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {canSearch && <div className="grid grid-cols-2 min-[360px]:grid-cols-4 gap-1.5" role="group" aria-label="กรองตามระดับ">
            {LEVEL_FILTERS.map((lv) => (
              <button
                key={lv}
                type="button"
                aria-pressed={levelFilter === lv}
                onClick={() => setLevelFilter(lv)}
                className={`min-h-12 px-1 rounded-full text-[0.8125rem] font-extrabold border-2 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/40 cursor-pointer ${
                  levelFilter === lv
                    ? 'bg-rbk-sky text-ink border-ink shadow-[0_2px_0_#172033]'
                    : 'bg-white text-[#525D73] border-[#CBD5E1] hover:border-[#11A2FC]'
                }`}
              >
                {lv === 'all' ? 'ทุกระดับ' : lv}
              </button>
            ))}
          </div>}

          <p className="px-1 text-base font-bold text-ink-soft empty:hidden" aria-live="polite">
            {typed.length === 1
              ? 'พิมพ์อีก 1 ตัวอักษร'
              : canSearch && searching
                ? 'กำลังค้นหา...'
                : canSearch && !searchFailed && results.length > 0
                  ? results.length >= 20
                    ? 'พบหลายคน พิมพ์ต่ออีกนิดจะหาเจอง่ายขึ้น'
                    : `พบ ${results.length} คน แตะชื่อของคุณ`
                  : null}
          </p>

          <ul className="space-y-2 max-h-[44vh] overflow-y-auto pr-0.5 empty:hidden">
            {visibleResults.map((m) => {
              const badge = STATUS_BADGE[m.status] ?? STATUS_BADGE.other;
              return (
                <li key={m.ref}>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setSelected(m);
                    }}
                    className="w-full min-h-[68px] text-left flex items-center gap-3 rounded-2xl border-2 border-[#E2E8F0] bg-white p-2.5 shadow-[0_2px_0_rgba(23,32,51,0.08)] transition-all duration-150 hover:border-[#11A2FC] hover:bg-[#F0F7FF]/60 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/40 cursor-pointer"
                  >
                    <RoleAvatarBadge
                      avatarUrl={m.avatarUrl}
                      level={m.level}
                      name={m.fullName}
                      sizeClass="w-12 h-12 text-lg"
                      badgeSizeClass="w-5 h-5 text-[0.75rem]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-extrabold text-[#172033] leading-snug line-clamp-2 break-words">{m.fullName}</div>
                      <div className="text-xs text-[#525D73] truncate">
                        {m.department} · {m.level}
                        {m.position ? ` (${m.position})` : ''}
                      </div>
                      <span className={`mt-1 inline-flex items-center gap-1 text-[0.75rem] font-bold px-1.5 py-0.5 rounded-full border ${badge.cls}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                        {badge.label}
                      </span>
                    </div>
                    <span aria-hidden="true" className="shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-full bg-[#F0F7FF] text-[#0284C7]">
                      <ChevronRight className="w-5 h-5" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {searchFailed && (
            <div role="alert" className="text-center py-4 px-3 rounded-2xl bg-ground border-2 border-line">
              <p className="text-base font-extrabold text-ink">ยังค้นหาไม่ได้ ลองอีกครั้งเมื่อมีเน็ตนะครับ</p>
              <button type="button" onClick={() => setSearchAgain((n) => n + 1)} className="rbk-btn rbk-btn-white mt-2 min-h-12 px-5 text-base">
                ลองใหม่
              </button>
            </div>
          )}

          {!searching && !searchFailed && canSearch && results.length === 0 && (
            <div className="text-center py-5 px-3 rounded-2xl bg-[#F8F9FC] border-2 border-dashed border-[#CBD5E1]">
              <p role="status" className="text-base font-extrabold text-[#172033]">ไม่พบ “{typed}”</p>
              <p className="text-sm text-[#525D73] mt-1">ลองพิมพ์ชื่อเล่นหรือรหัสสมาชิกให้ครบทุกตัว หรือลงทะเบียนใหม่ด้านล่างได้เลยครับ</p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setError('');
            setStepError('');
            setRegStep(1);
            setStage('register');
          }}
          className="rbk-btn rbk-btn-white w-full py-3 mt-4 text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/40"
        >
          <UserPlus className="w-5 h-5 text-[#0284C7]" />
          <span>ยังไม่มีชื่อ? ลงทะเบียนใหม่</span>
        </button>

        {/* อยู่ล่างสุดและไม่มีกรอบ ให้ผู้เล่นมองผ่าน แต่ผู้จัดงานหาเจอ */}
        <div className="mt-auto pt-10 text-center">
          <button
            type="button"
            onClick={onAdmin}
            className="min-h-12 px-5 rounded-xl text-sm text-ink-soft underline decoration-ink-soft/40 underline-offset-4 hover:text-ink hover:decoration-ink active:translate-y-px focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky-deep/40 cursor-pointer"
          >
            สำหรับผู้จัดงาน
          </button>
        </div>
      </div>

      {/* หน้าต่าง "ใช่คุณไหม" */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#172033]/55 p-3 animate-tab-enter"
          onClick={() => !loading && setSelected(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl bg-white border-2 border-[#172033] shadow-[0_5px_0_#172033] px-5 pt-5 pb-[max(20px,env(safe-area-inset-bottom))] text-center animate-pop"
          >
            <h2 id="confirm-title" className="font-display text-xl font-extrabold text-[#172033]">
              ใช่คุณไหมครับ?
            </h2>
            <div className="mt-3 flex justify-center">
              <RoleAvatarBadge
                avatarUrl={selected.avatarUrl}
                level={selected.level}
                name={selected.fullName}
                sizeClass="w-24 h-24 text-4xl"
                badgeSizeClass="w-8 h-8 text-base"
              />
            </div>
            <div className="mt-3 font-display text-xl font-extrabold text-[#172033] break-words">{selected.fullName}</div>
            <div className="mt-0.5 text-sm text-[#525D73]">
              {selected.department} · {selected.level}
            </div>
            <div className="text-xs text-[#525D73]">รหัสสมาชิก {selected.codeHint}</div>

            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              ref={confirmPrimaryRef}
              type="button"
              onClick={handleDirectoryEnter}
              disabled={loading}
              className="rbk-btn rbk-btn-gold w-full py-3.5 mt-4 text-lg font-display focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/50"
            >
              <span>{loading ? 'กำลังเปิดพาสปอร์ต...' : 'ใช่ นี่ฉันเอง'}</span>
              {!loading && <ArrowRight className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setSelected(null)}
              disabled={loading}
              className="mt-2 w-full min-h-[48px] rounded-xl text-base font-bold text-[#525D73] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#11A2FC]/30 disabled:opacity-50 cursor-pointer"
            >
              ไม่ใช่ เลือกใหม่
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
