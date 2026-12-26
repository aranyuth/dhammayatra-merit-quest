import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronRight, Flame, Lock, Navigation, Sparkles, X } from 'lucide-react';
import type {
  BlessingItem,
  RankInfo,
  RouteStop,
  VolunteerProfile,
} from '../types';
import { DailyStopFlowModal } from './DailyStopFlowModal';
import { bangkokToday, type MinigameId } from '../lib/minigames';
import { MiniGameModal } from './MiniGameModal';
import { useBackLayer } from '../game/useBackLayer';
import { thaiDateRange, thaiDayDate, thaiShortDate } from '../lib/thaiDate';
import { AvatarBadge } from './AvatarBadge';
import { MeritStar } from './MeritStar';
import { MinigameEntryCard } from './MinigameEntryCard';
import { GuideBear } from './GuideBear';
import { GUIDE_BEAR_ART, walkSheetSrc } from './rankBears';

/** กล่องบุญบนเส้นทาง (ภาพบรีฟข้อ 5.1): วันที่ -> ระดับกล่อง เปิดเมื่อเช็กอินวันนั้นแล้ว */
const MERIT_BOX_DAYS: Record<number, 1 | 2 | 3> = { 7: 1, 15: 2, 31: 3 };

interface RouteMapViewProps {
  stops: RouteStop[];
  volunteer: VolunteerProfile;
  rank: RankInfo;
  recentBlessings: BlessingItem[];
  muted: boolean;
  onCheckin: (payload: {
    stopId?: number;
    qrCodeToken?: string;
    dailyCode?: string;
    note?: string;
  }) => Promise<void>;
  onUploadPhoto: (stopId: number, photoDataUrl: string) => Promise<void>;
  onCompleteDailyMission: (
    dailyMissionId: number,
    payload: { reflectionNote: string; buddyName: string },
  ) => Promise<void>;
  onCelebrateStep4: () => void;
  onClaimMinigame: (result: { score: number; maxCombo: number }) => Promise<{
    earnedPoints: number;
    alreadyClaimed: boolean;
    isNewDailyBest: boolean;
    isNewGlobalDailyBest: boolean;
    todayLeader: import('../lib/api').MinigameLeaderEntry | null;
    myTodayBest: { score: number; maxCombo: number } | null;
  }>;
  onOpenJoyBoard?: () => void;
  /** การ์ดลานแสงวันนี้ อยู่บนสุดก่อนแผนที่ */
  topCard?: ReactNode;
}

export function RouteMapView({
  stops,
  volunteer,
  rank,
  recentBlessings,
  muted,
  onCheckin,
  onUploadPhoto,
  onCompleteDailyMission,
  onCelebrateStep4,
  onClaimMinigame,
  onOpenJoyBoard,
  topCard,
}: RouteMapViewProps) {
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'unlocked' | 'locked'>('all');
  const initialQr = new URLSearchParams(window.location.search).get('qr') ?? '';
  const [qrModalOpen, setQrModalOpen] = useState(Boolean(initialQr));
  const [openMiniGame, setOpenMiniGame] = useState<MinigameId | null>(null);
  const [miniGameRefresh, setMiniGameRefresh] = useState(0);
  const closeMiniGame = () => {
    setOpenMiniGame(null);
    setMiniGameRefresh((n) => n + 1);
  };
  useBackLayer(openMiniGame !== null, closeMiniGame);
  useBackLayer(qrModalOpen, () => setQrModalOpen(false));
  const [qrInput, setQrInput] = useState(initialQr.toUpperCase());
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Lightweight 2.5D Scroll Parallax refs (zero React re-renders during scroll)
  const mapSectionRef = useRef<HTMLElement | null>(null);
  const parallaxFarRef = useRef<HTMLDivElement | null>(null);
  const parallaxMidRef = useRef<HTMLDivElement | null>(null);
  const parallaxNearRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    const updateParallax = () => {
      rafId = 0;
      const section = mapSectionRef.current;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      // Gentle offset clamped so layers never drift out of frame
      const rawOffset = -rect.top;
      const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
      const farY = clamp(rawOffset * 0.08, -24, 42);
      const midY = clamp(rawOffset * 0.16, -38, 72);
      const nearY = clamp(rawOffset * 0.24, -48, 96);

      if (parallaxFarRef.current) {
        parallaxFarRef.current.style.transform = `translate3d(0, ${farY.toFixed(1)}px, 0)`;
      }
      if (parallaxMidRef.current) {
        parallaxMidRef.current.style.transform = `translate3d(0, ${midY.toFixed(1)}px, 0)`;
      }
      if (parallaxNearRef.current) {
        parallaxNearRef.current.style.transform = `translate3d(0, ${nearY.toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateParallax);
      }
    };

    updateParallax();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const selectedStop = selectedStopId !== null ? stops.find((s) => s.id === selectedStopId) ?? null : null;

  const unlockedCount = stops.filter((s) => !s.isDateLocked).length;
  const lockedCount = stops.filter((s) => s.isDateLocked).length;

  const checkedInCount = stops.filter((s) => Boolean(s.checkin)).length;
  // จำนวนวันที่เช็กอินติดกัน นับย้อนจากวันล่าสุดที่เช็กอิน (ตรงกับโบนัส 3 วัน / 7 วันที่เซิร์ฟเวอร์ให้)
  const streak = (() => {
    let last = -1;
    stops.forEach((s, i) => {
      if (s.checkin) last = i;
    });
    let run = 0;
    for (let i = last; i >= 0 && stops[i].checkin; i--) run += 1;
    return run;
  })();

  // ก่อนเริ่มงาน (ทุกวันยังล็อก): นับถอยหลังถึงวันแรก ตามเวลาไทย
  const prelaunchDaysLeft = (() => {
    if (stops.length === 0 || !stops.every((s) => s.isDateLocked) || !stops[0].unlockDate) return null;
    const todayBkk = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const diff = (Date.parse(stops[0].unlockDate) - Date.parse(todayBkk)) / 86400000;
    return Math.max(0, Math.round(diff));
  })();

  // ก่อนวันงาน จุดแรกเป็นที่ซ้อม ยังไม่ใช่ "วันนี้" ของงาน
  const practice = stops.length > 0 && Boolean(stops[0].unlockDate) && bangkokToday() < stops[0].unlockDate;
  const jumpLabel = practice ? 'ดูจุดแรก' : 'ไปจุดวันนี้';

  const visibleStops = stops.filter((s) => {
    if (filterMode === 'unlocked') return !s.isDateLocked;
    if (filterMode === 'locked') return s.isDateLocked;
    return true;
  });

  const CHAPTER_DEFS = [
    { key: 'w1', label: 'ช่วงที่ 1', subtitle: 'ปีใหม่ & โลตัสแลนด์', start: 1, end: 7 },
    { key: 'w2', label: 'ช่วงที่ 2', subtitle: 'วัดสองพี่น้อง', start: 8, end: 14 },
    { key: 'w3', label: 'ช่วงที่ 3', subtitle: 'วัดตะเคียน · บางปลา · วันคุณยาย', start: 15, end: 21 },
    { key: 'w4', label: 'ช่วงที่ 4', subtitle: 'ตักบาตรบางปลา & เตรียมลานธรรม', start: 22, end: 28 },
    { key: 'w5', label: 'ช่วงที่ 5', subtitle: 'ถนนสีขาว & ชิตังเมลานธรรม', start: 29, end: 99 },
  ];

  const currentStop = stops.find((s) => s.isToday) ?? stops[0] ?? null;

  const activeChapterKey =
    (currentStop
      ? CHAPTER_DEFS.find((ch) => currentStop.dayNumber >= ch.start && currentStop.dayNumber <= ch.end)?.key
      : null) ?? 'w1';

  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>(() => ({
    [activeChapterKey]: true,
  }));

  function toggleChapter(key: string) {
    setExpandedChapters((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  // ไปจุดวันนี้: เลื่อนให้เห็นว่าอยู่ตรงไหนบนเส้นทาง แล้วเปิดขั้นตอนของวันให้เลย (ไม่ต้องแตะซ้ำ)
  function handleJumpToToday() {
    setFilterMode('all');
    setExpandedChapters((prev) => ({ ...prev, [activeChapterKey]: true }));
    if (currentStop) {
      const stopId = currentStop.id;
      if (showFirstTimeGuide) dismissFirstTimeGuide();
      window.setTimeout(() => {
        const el = document.getElementById(`route-stop-${stopId}`);
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        el?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        window.setTimeout(() => setSelectedStopId(stopId), reduceMotion ? 0 : 450);
      }, 60);
    }
  }

  // First-time Township-style Coach Mark (hidden once dismissed or after first check-in)
  const GUIDE_KEY = 'dhammayatra_guide_seen_v1';
  const hasAnyCheckin = stops.some((s) => s.status === 'completed');
  const [guideDismissed, setGuideDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUIDE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const showFirstTimeGuide = !guideDismissed && !hasAnyCheckin && Boolean(currentStop);

  function dismissFirstTimeGuide() {
    setGuideDismissed(true);
    try {
      localStorage.setItem(GUIDE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }

  async function handleQrSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onCheckin({ qrCodeToken: qrInput.trim(), note });
      setQrModalOpen(false);
      setQrInput('');
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'รหัสจุดเช็กอินไม่ถูกต้อง');
    } finally {
      setSubmitting(false);
    }
  }

  // พรีวิวบนหน้าเส้นทางข้ามข้อความสั้นกว่า 2 ตัวอักษร (เช่นกดลองระบบ) บอร์ดเต็มยังแสดงครบ
  const blessingPreview = recentBlessings.filter((b) => Array.from(b.note.trim()).length >= 2).slice(0, 4);

  return (
    <div className="space-y-5">
      {topCard}
      {/* กล่องผู้ช่วยครั้งแรก: น้องหมีไกด์ (ตัวเดียวกับหน้าแนะนำ) ยืนล้นขอบ หางกล่องชี้ลงไปที่ปุ่ม "ไปจุดวันนี้" ทางขวา */}
      {showFirstTimeGuide && (
        <div className="relative z-20 mt-1 mb-1 animate-tab-enter">
          <div
            role="note"
            aria-label="ผู้ช่วยพาสปอร์ตบุญ"
            className="relative rounded-3xl bg-rbk-gold-soft border-2 border-ink shadow-[0_4px_0_var(--rbk-ink)] pr-2.5 pt-2.5 pb-3.5 min-h-[112px]"
            // ผ้าคลุมหรือปีกของแรงค์สูงยื่นออกขวา จึงเว้นซ้ายตามความกว้างจริง (ชุดพื้นฐาน 84px)
            style={{
              paddingLeft: Math.max(84, Math.round(8 + (GUIDE_BEAR_ART[rank.tierKey].w - GUIDE_BEAR_ART[rank.tierKey].left) * (104 / 720) + 8)),
            }}
          >
            <GuideBear
              pose="present"
              tier={rank.tierKey}
              height={104}
              className="absolute left-2 bottom-1 drop-shadow-[0_3px_0_rgba(23,32,51,0.18)]"
            />
            <div className="flex items-start justify-between gap-2">
              <span className="mt-1 inline-block px-2 py-0.5 rounded-full bg-rbk-gold border border-ink/20 text-ink text-[0.75rem] font-extrabold">
                ผู้ช่วยพาสปอร์ตบุญ
              </span>
              <button
                type="button"
                onClick={dismissFirstTimeGuide}
                className="shrink-0 min-h-11 px-3.5 rounded-full bg-rbk-navy text-white text-xs font-extrabold border-2 border-ink shadow-[0_2px_0_var(--rbk-ink)] hover:brightness-110 active:translate-y-0.5 active:shadow-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 cursor-pointer"
              >
                เข้าใจแล้ว
              </button>
            </div>
            <p className="text-xs font-bold text-ink leading-relaxed mt-1">
              เริ่มก้าวแรกกันครับ! แตะปุ่มสีเหลือง{' '}
              <strong className="text-amber-800">“{jumpLabel}”</strong> หรือวงกลมที่น้องหมียืนอยู่ด้านล่าง
              เพื่อเช็กอินและรับดวงบุญแรกได้เลย
            </p>
            {/* หางกล่องคำพูด ชี้ลงไปที่ปุ่มสีเหลืองทางขวาของหัวแผนที่ */}
            <span
              aria-hidden="true"
              className="absolute -bottom-[11px] right-[58px] w-5 h-5 rotate-45 bg-rbk-gold-soft border-r-2 border-b-2 border-ink shadow-[3px_3px_0_var(--rbk-ink)]"
            />
          </div>
        </div>
      )}

      {/* 31-Day Winding Pilgrimage Route Map (2.5D Scroll Parallax + Ambient Clouds & Petals) */}
      <section
        ref={mapSectionRef}
        className="rounded-3xl bg-gradient-to-b from-[#F0F9FF] via-[#FFFFFF] to-[#FFFDF5] border-2 border-[#CBD5E1] shadow-[0_5px_0_#DCE5F0] relative overflow-hidden"
      >
        {/* Layer 1: Far Sky Radiance & Drifting Clouds (0.08x scroll speed) */}
        <div
          ref={parallaxFarRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden z-0 will-change-transform"
        >
          <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-[120%] h-44 rounded-full bg-gradient-to-b from-[#BAE6FD]/45 via-[#E0F2FE]/25 to-transparent blur-2xl" />
          <div className="absolute top-28 -left-10 w-36 h-12 rounded-full bg-white/75 blur-md animate-cloud-drift" />
          <div
            className="absolute top-[52%] -right-8 w-44 h-14 rounded-full bg-sky-100/75 blur-md animate-cloud-drift"
            style={{ animationDelay: '-11s' }}
          />
          <span
            className="absolute top-24 left-[14%] w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#FDE047] to-[#F59E0B] opacity-70 animate-petal-drift"
            style={{ animationDelay: '0s' }}
          />
          <span
            className="absolute top-32 left-[76%] w-2 h-2 rounded-full bg-gradient-to-br from-[#FEF08A] to-[#F59E0B] opacity-60 animate-petal-drift"
            style={{ animationDelay: '-3.2s' }}
          />
          <span
            className="absolute top-48 left-[32%] w-2 h-2 rounded-full bg-gradient-to-br from-[#FECDD3] to-[#FB7185] opacity-60 animate-petal-drift"
            style={{ animationDelay: '-6.4s' }}
          />
          <span
            className="absolute top-40 left-[88%] w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#FDE047] to-[#D97706] opacity-55 animate-petal-drift"
            style={{ animationDelay: '-4.8s' }}
          />
        </div>

        {/* Layer 2: Mid Distant Hills & Subtle Golden Chedi Silhouette (0.16x scroll speed) */}
        <div
          ref={parallaxMidRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-16 bottom-0 z-0 will-change-transform opacity-65"
        >
          {/* Soft Distant Dhammakaya-style Tiered Chedi Dome Silhouette */}
          <svg
            viewBox="0 0 360 180"
            className="w-full h-44 absolute top-14 left-0 text-amber-200/45"
            preserveAspectRatio="xMidYMin slice"
          >
            <ellipse cx="180" cy="112" rx="88" ry="18" fill="#FEF3C7" opacity="0.65" />
            <ellipse cx="180" cy="100" rx="68" ry="15" fill="#FDE68A" opacity="0.45" />
            <path d="M132 96 Q180 28 228 96 Z" fill="#FDE68A" opacity="0.52" />
            <rect x="177" y="42" width="6" height="14" rx="3" fill="#FCD34D" opacity="0.55" />
            <path d="M0 132 Q95 92 180 120 T360 112 L360 180 L0 180 Z" fill="#E0F2FE" opacity="0.7" />
            <path d="M0 148 Q110 116 215 142 T360 130 L360 180 L0 180 Z" fill="#DCFCE7" opacity="0.52" />
          </svg>
        </div>

        {/* Layer 3: Near Soft Edge Foliage & Marigold Buds (0.24x scroll speed) */}
        <div
          ref={parallaxNearRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 will-change-transform opacity-75"
        >
          {/* Left & Right edge framing leaves / golden marigold dots */}
          <svg viewBox="0 0 80 140" className="absolute top-[22%] -left-3 w-16 h-28">
            <ellipse cx="16" cy="52" rx="22" ry="11" transform="rotate(-24 16 52)" fill="#BBF7D0" opacity="0.65" />
            <ellipse cx="12" cy="76" rx="20" ry="10" transform="rotate(14 12 76)" fill="#86EFAC" opacity="0.5" />
            <circle cx="24" cy="48" r="5" fill="#FDE047" opacity="0.78" />
            <circle cx="16" cy="64" r="3.5" fill="#F59E0B" opacity="0.65" />
          </svg>
          <svg viewBox="0 0 80 140" className="absolute top-[42%] -right-3 w-16 h-28">
            <ellipse cx="64" cy="52" rx="22" ry="11" transform="rotate(24 64 52)" fill="#BBF7D0" opacity="0.65" />
            <ellipse cx="68" cy="76" rx="20" ry="10" transform="rotate(-14 68 76)" fill="#86EFAC" opacity="0.5" />
            <circle cx="56" cy="48" r="5" fill="#FDE047" opacity="0.78" />
            <circle cx="64" cy="64" r="3.5" fill="#F59E0B" opacity="0.65" />
          </svg>
          <svg viewBox="0 0 80 140" className="absolute top-[70%] -left-3 w-16 h-28">
            <ellipse cx="14" cy="60" rx="22" ry="11" transform="rotate(-18 14 60)" fill="#BAE6FD" opacity="0.55" />
            <ellipse cx="10" cy="84" rx="20" ry="10" transform="rotate(20 10 84)" fill="#BBF7D0" opacity="0.5" />
            <circle cx="22" cy="58" r="4.5" fill="#FDE047" opacity="0.72" />
          </svg>
        </div>

        {/* Compact Map Header (บรีฟน้องนิ ข้อ 10: หัวแผนที่เล็กลง + ย้ายข้อความโบนัสต่อเนื่องมาไว้ข้างปุ่มไปจุดวันนี้) */}
        <div className="relative z-10 bg-gradient-to-r from-[#F0F9FF] via-[#E0F2FE] to-[#FFFFFF] border-b border-sky-200/80 px-3.5 pt-3 pb-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold text-rbk-navy leading-snug truncate">
                เส้นทางธรรมยาตรา {stops.length} วัน
              </h2>
              <p className="text-[0.75rem] font-bold text-ink-soft">
                เช็กอินแล้ว{' '}
                <strong className="font-num text-rbk-jade-deep">
                  {checkedInCount}/{stops.length}
                </strong>{' '}
                วัน
              </p>
            </div>
            {currentStop && (
              <span className="relative shrink-0 inline-flex">
                {/* วงแสงรอบปุ่มตอนกล่องผู้ช่วยเปิด: บอกว่าต้องกดตรงนี้ (หยุดเมื่อกด "เข้าใจแล้ว") */}
                {showFirstTimeGuide && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 rounded-full border-[3px] border-rbk-gold motion-safe:animate-ping"
                  />
                )}
                <button
                  type="button"
                  onClick={handleJumpToToday}
                  className="relative inline-flex items-center gap-1 min-h-[44px] px-3.5 rounded-full bg-gradient-to-b from-[#FDE047] to-rbk-gold border-2 border-ink text-ink text-xs font-extrabold shadow-[0_2px_0_var(--rbk-ink)] active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rbk-navy cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{jumpLabel}</span>
                </button>
              </span>
            )}
          </div>

          {prelaunchDaysLeft !== null && (
            <div className="rounded-2xl bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7] border-2 border-[#FCBD1E] px-3 py-2 text-xs font-bold text-[#172033] leading-relaxed">
              ⏳ เริ่มออกเดินทาง {thaiShortDate(stops[0].unlockDate)}
              {prelaunchDaysLeft > 0 ? ` · อีก ${prelaunchDaysLeft} วัน` : ''}
              <span className="block font-medium text-[#525D73]">
                ระหว่างนี้แตะแต่ละจุดเพื่ออ่านเรื่องราวและดูภารกิจล่วงหน้าได้เลยครับ
              </span>
            </div>
          )}

          {/* โบนัสเช็กอินติดกัน: หลอด 7 ช่อง มีกล่องบุญที่วันที่ 3 (+30) และ 7 (+100) ไม่มีข้อความเรื่องขาดวัน */}
          <div className="rounded-2xl bg-white/85 border border-amber-200 px-2.5 pt-2 pb-1.5">
            <div className="flex items-center justify-between gap-2 text-[0.75rem] font-bold">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                  streak > 0 ? 'bg-gradient-to-b from-[#FDE047] to-rbk-gold border-ink text-ink' : 'bg-rbk-gold-soft border-amber-300 text-amber-900'
                }`}
              >
                <Flame className={`w-3 h-3 ${streak > 0 ? 'text-rbk-crimson' : 'text-amber-500'}`} aria-hidden="true" />
                <span>{streak > 0 ? `ติดกัน ${streak} วัน` : 'เริ่มได้ทุกวัน'}</span>
              </span>
              <span className="text-ink-soft truncate">โบนัสเช็กอินติดกัน</span>
            </div>
            <ol
              className="mt-1.5 grid grid-cols-7 gap-1"
              aria-label={`เช็กอินติดกัน ${streak} จาก 7 วัน โบนัสวันที่ 3 ได้ 30 ดวงบุญ วันที่ 7 ได้ 100 ดวงบุญ`}
            >
              {Array.from({ length: 7 }, (_, d) => {
                const day = d + 1;
                const filled = streak >= day;
                const bonus = day === 3 ? { pts: 30, box: 1 } : day === 7 ? { pts: 100, box: 2 } : null;
                return (
                  <li key={day} className="flex flex-col items-center min-w-0" aria-hidden="true">
                    <span
                      className={`block w-full h-2 rounded-full border ${
                        filled ? 'bg-gradient-to-r from-[#FDE047] to-rbk-gold border-amber-500' : 'bg-ground border-line'
                      }`}
                    />
                    {bonus ? (
                      <span className="mt-0.5 flex flex-col items-center leading-none">
                        <img
                          src={`/assets/game/merit-box-${bonus.box}-${filled ? 'open' : 'closed'}.webp`}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className={`w-7 h-7 object-contain ${filled ? '' : 'opacity-90'}`}
                        />
                        <span className={`text-[0.75rem] font-num font-extrabold whitespace-nowrap ${filled ? 'text-rbk-jade-deep' : 'text-amber-900'}`}>
                          {filled ? '✓ ' : ''}+{bonus.pts}<MeritStar />
                        </span>
                      </span>
                    ) : (
                      <span className="mt-0.5 text-[0.75rem] font-num font-bold text-ink-soft/70">{day}</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          {lockedCount > 0 && (
            <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white/80 border border-sky-200">
              {(
                [
                  ['all', `ทั้งหมด`],
                  ['unlocked', `เปิดแล้ว ${unlockedCount}`],
                  ['locked', `ยังไม่ถึง ${lockedCount}`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filterMode === key}
                  onClick={() => setFilterMode(key)}
                  className={`min-h-[44px] rounded-xl text-xs font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2B3BBA] cursor-pointer ${
                    filterMode === key ? 'bg-[#2B3BBA] text-white' : 'text-[#475569] hover:bg-sky-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 4 Collapsible Week/Chapter Accordions with S-Curve Inside Each Chapter */}
        <div className="p-3 bg-gradient-to-b from-[#F8FCFF] via-[#FFFFFF] to-[#F8FAFC] space-y-2.5">
          {CHAPTER_DEFS.map((chapter) => {
            const chapterStops = visibleStops.filter(
              (s) => s.dayNumber >= chapter.start && s.dayNumber <= chapter.end,
            );
            if (chapterStops.length === 0) return null;

            const allInChapter = stops.filter(
              (s) => s.dayNumber >= chapter.start && s.dayNumber <= chapter.end,
            );
            const doneCount = allInChapter.filter((s) => s.status === 'completed').length;
            const totalInChapter = allInChapter.length;
            const allLocked = allInChapter.every((s) => s.isDateLocked);
            const isAllDone = totalInChapter > 0 && doneCount === totalInChapter;
            const isActiveChapter = chapter.key === activeChapterKey;
            const isOpen = filterMode !== 'all' || Boolean(expandedChapters[chapter.key]);

            const badgeCls = isAllDone
              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
              : isActiveChapter
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : allLocked
                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                  : 'bg-sky-50 text-rbk-navy border-sky-200';

            const chapterStart = allInChapter[0]?.unlockDate;
            const badgeText = isAllDone
              ? `สำเร็จ ${doneCount}/${totalInChapter}`
              : isActiveChapter
                ? `กำลังเดินอยู่ · ${doneCount}/${totalInChapter}`
                : allLocked
                  ? chapterStart
                    ? `เริ่ม ${thaiShortDate(chapterStart)}`
                    : 'ยังไม่ถึงวัน'
                  : `${doneCount}/${totalInChapter} วัน`;
            const chapterPct = totalInChapter > 0 ? Math.round((doneCount / totalInChapter) * 100) : 0;

            return (
              <div
                key={chapter.key}
                className={`rounded-2xl border-2 overflow-hidden transition-colors ${
                  isActiveChapter
                    ? 'border-amber-300 bg-[#FFFDF7]'
                    : isAllDone
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleChapter(chapter.key)}
                  aria-expanded={isOpen}
                  className="w-full pl-2.5 pr-3.5 py-3 flex items-center justify-between gap-2.5 text-left hover:bg-sky-50/40 transition-colors cursor-pointer"
                >
                  {/* ตราประจำช่วง: ช่วงที่ยังไม่ถึงวันเป็นเงาจาง, ช่วงที่ครบแล้วมีเครื่องหมายถูก */}
                  <span className="relative shrink-0 w-10 h-10 min-[360px]:w-12 min-[360px]:h-12">
                    <img
                      src={`/assets/chapters/chapter-${chapter.key.slice(1)}.webp`}
                      alt=""
                      width={144}
                      height={144}
                      loading="lazy"
                      className={`w-full h-full drop-shadow-[0_2px_0_rgba(23,32,51,0.18)] ${
                        allLocked && !isAllDone ? 'grayscale-[0.75] opacity-70' : ''
                      }`}
                    />
                    {isAllDone && (
                      <span className="absolute -right-0.5 -bottom-0.5 w-5 h-5 rounded-full bg-rbk-jade-deep border-2 border-white text-white flex items-center justify-center">
                        <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* ตัดบรรทัดเฉพาะที่ " · " ไม่ให้ "ม.ค." หลุดไปบรรทัดใหม่ตัวเดียวบนจอแคบ */}
                      <span className="font-display text-sm font-extrabold text-ink">
                        {[chapter.label, thaiDateRange(allInChapter.map((s) => s.unlockDate))].filter(Boolean).map((part, i) => (
                          <span key={part} className="whitespace-nowrap">
                            {i > 0 && ' · '}
                            {part}
                          </span>
                        ))}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[0.75rem] font-extrabold px-2 py-0.5 rounded-full border ${badgeCls}`}
                      >
                        {allLocked && !isAllDone && <Lock className="w-3 h-3" aria-hidden="true" />}
                        {badgeText}
                      </span>
                    </div>
                    <div className="text-[0.75rem] font-medium text-ink-soft mt-0.5">
                      {chapter.subtitle}
                    </div>
                    {/* หลอดความคืบหน้าของช่วง (ช่วงที่ยังไม่ถึงวันไม่แสดง ใช้ป้ายวันเริ่มแทน) */}
                    {!allLocked && (
                      <div
                        className="mt-1.5 h-1.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden"
                        role="progressbar"
                        aria-label={`ความคืบหน้า ${chapter.label}`}
                        aria-valuemin={0}
                        aria-valuemax={totalInChapter}
                        aria-valuenow={doneCount}
                      >
                        <div
                          className={`h-full rounded-full ${isAllDone ? 'bg-rbk-jade' : 'bg-gradient-to-r from-[#FDE047] to-rbk-gold'}`}
                          style={{ width: `${chapterPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                  <ChevronDown
                    aria-hidden="true"
                    className={`w-5 h-5 shrink-0 text-ink-soft transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isOpen && (
                  <div className="px-2 pb-5 pt-2 border-t border-slate-200/70 bg-gradient-to-b from-[#F8FCFF] via-[#FFFFFF] to-[#F8FAFC] flex flex-col items-center">
                    {chapterStops.map((stop, idx) => {
                      const isCompleted = stop.status === 'completed';
                      // ทำวันนี้ครบแล้วน้องหมียังอยู่ที่วันนี้ (สีสำเร็จมาก่อนสีจุดวันนี้)
                      const isCurrent = stop.isToday && !stop.isDateLocked;
                      const isLocked = stop.isDateLocked;
                      const prevStop = idx > 0 ? chapterStops[idx - 1] : null;
                      const currX = Math.max(85, Math.min(275, 180 + stop.xOffset));
                      const prevX = prevStop ? Math.max(85, Math.min(275, 180 + prevStop.xOffset)) : 180;
                      const midY = 22;
                      const roadColor = isLocked ? '#CBD5E1' : isCompleted ? '#6EE7B7' : '#7DD3FC';

                      const labelCardClass = isLocked
                        ? 'bg-slate-50/95 border-slate-200 text-[#64748B]'
                        : isCompleted
                          ? 'bg-emerald-50/90 border-emerald-200 shadow-[0_3px_0_#A7F3D0]'
                          : isCurrent
                            ? 'bg-amber-50/95 border-amber-300 shadow-[0_3px_0_#FDE68A]'
                            : 'bg-white border-sky-200 shadow-[0_3px_0_#BAE6FD]';

                      const nodePedestalClass = isLocked
                        ? 'border-white ring-2 ring-[#CBD5E1] shadow-[0_6px_0_#CBD5E1] opacity-85'
                        : isCompleted
                          ? 'border-white ring-[3px] ring-[#10B981] shadow-[0_6px_0_#047857]'
                          : isCurrent
                            ? 'border-white ring-[3px] ring-[#F59E0B] shadow-[0_6px_0_#B45309] animate-active-node'
                            : 'border-white ring-[3px] ring-[#38BDF8] shadow-[0_6px_0_#0284C7] hover:ring-[#2B3BBA]';

                      const isHere = currentStop?.id === stop.id;
                      const boxTier = MERIT_BOX_DAYS[stop.dayNumber];
                      // หมุดยื่นขึ้นไปเหนือวงกลม ถ้าเป็นวันแรกของช่วง (ไม่มีถนนด้านบน) ต้องเว้นที่ให้
                      const needsPinRoom = isHere && !prevStop;
                      const totalMissions = stop.dailyMissionsTotalCount || 0;
                      const doneMissions = stop.dailyMissionsCompletedCount || 0;
                      // เช็กอินแล้วแต่ภารกิจยังไม่ครบ = "เช็กอินแล้ว" ยังไม่ใช่ "ครบทั้งวัน" (เครื่องหมายถูกตัวใหญ่เก็บไว้ตอนครบ)
                      const isDayFull = totalMissions > 0 ? doneMissions >= totalMissions : isCompleted;
                      const isCheckedInOnly = isCompleted && !isDayFull;
                      // ครบทั้งวัน = วงทอง + ดาวทองติดขอบ (เช็กอินแล้วยังเป็นวงเขียว เครื่องหมายถูกกลางวงเหมือนกัน)
                      const isGoldDay = isCompleted && isDayFull;
                      const pedestalClass = isGoldDay
                        ? 'border-white ring-[4px] ring-rbk-gold shadow-[0_6px_0_#B45309,0_0_14px_rgba(252,189,30,0.7)]'
                        : nodePedestalClass;
                      const badgeLabel =
                        stop.dayBadge === 'monk-welcome' ? 'วันต้อนรับพระ' : stop.dayBadge === 'lantern' ? 'วันจุดประทีป' : '';
                      // หมุด "จุดวันนี้" เป็นน้องหมีเดินฝั่งใน พระวันต้อนรับพระอยู่ฝั่งนอก จึงแสดงพร้อมกันได้
                      const showMonkBadge = stop.dayBadge === 'monk-welcome';

                      return (
                        <div
                          key={stop.id}
                          id={`route-stop-${stop.id}`}
                          className={`w-full flex flex-col items-center ${needsPinRoom ? 'pt-12' : ''}`}
                        >
                {/* Smooth S-Curve Road Connector (never cuts through text cards) */}
                {prevStop && (() => {
                  const roadPathD = `M ${prevX} 0 C ${prevX} ${midY}, ${currX} ${midY}, ${currX} 44`;
                  const isPrevDone = prevStop.status === 'completed';
                  const dashCls = isPrevDone
                    ? 'animate-path-flow-done'
                    : isLocked
                      ? 'animate-path-flow-slow'
                      : 'animate-path-flow';
                  return (
                    <svg
                      viewBox="0 0 360 44"
                      className="w-full max-w-[360px] h-11 overflow-visible pointer-events-none select-none -my-0.5"
                      aria-hidden="true"
                    >
                      <path
                        d={roadPathD}
                        fill="none"
                        stroke={roadColor}
                        strokeWidth="12"
                        strokeLinecap="round"
                        opacity={isPrevDone ? 0.85 : isLocked ? 0.45 : 0.65}
                      />
                      <path
                        d={roadPathD}
                        fill="none"
                        stroke={isPrevDone ? '#FEF9C3' : '#FFFFFF'}
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray="6 8"
                        className={dashCls}
                        opacity={isLocked ? 0.65 : 1}
                      />
                      {!isLocked && (
                        <circle
                          r="3.2"
                          fill={isPrevDone ? '#FDE047' : '#FFFFFF'}
                          opacity="0.92"
                        >
                          <animateMotion
                            dur={isPrevDone ? '2.2s' : '3s'}
                            repeatCount="indefinite"
                            path={roadPathD}
                          />
                        </circle>
                      )}
                    </svg>
                  );
                })()}

                <div
                  className="relative z-10 flex flex-col items-center"
                  style={{ transform: `translateX(${stop.xOffset}px)` }}
                >
                  {/* หินของวันนี้ลอยขึ้นลงช้า ๆ (เงาใต้หินหดตามจังหวะ) ให้รู้ทันทีว่าต้องไปวันไหน */}
                  <div className={`relative ${isCurrent ? 'animate-island-float' : ''}`}>
                    {/* แท่นเกาะลอยดอกดาวเรืองใต้วงกลมของแต่ละวัน (ภาพจาก a4d92ce): วงกลมรูปสถานที่ตั้งอยู่บนผิวหิน */}
                    {/* เงาบนพื้นใต้เกาะลอย ให้แท่นดูลอยอยู่กลางอากาศ */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 top-[140px] w-[70px] h-[10px] rounded-[50%] bg-ink/15 blur-[3px] ${
                        isLocked ? 'opacity-50' : ''
                      } ${isCurrent ? 'animate-island-shadow' : ''}`}
                    />
                    <img
                      src={`/assets/game/route-stone-marigold${isCompleted ? '-done' : ''}.webp`}
                      alt=""
                      aria-hidden="true"
                      width={100}
                      height={83}
                      loading="lazy"
                      draggable={false}
                      className={`pointer-events-none select-none absolute left-1/2 -translate-x-1/2 top-[54px] w-[100px] h-[83px] max-w-none ${
                        isLocked ? 'grayscale opacity-60' : ''
                      }`}
                    />

                    {/* Soft pulsing halo for current day */}
                    {isCurrent && (
                      <span
                        aria-hidden="true"
                        className="absolute -inset-2.5 rounded-full bg-amber-300/35 animate-pulse pointer-events-none"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedStopId(stop.id)}
                      aria-label={`วันที่ ${stop.dayNumber} ${thaiDayDate(stop.unlockDate)} ${stop.landmarkName}${badgeLabel ? ` · ${badgeLabel}` : ''}${isHere ? ' (คุณอยู่ตรงนี้)' : ''}${
                        isDayFull && isCompleted ? ' · ครบทั้งวัน' : isCheckedInOnly ? ` · เช็กอินแล้ว ภารกิจ ${doneMissions}/${totalMissions}` : ''
                      }${
                        boxTier ? (isCompleted ? ' · เปิดกล่องบุญแล้ว' : ' · มีกล่องบุญ') : ''
                      }`}
                      className={`group relative w-[92px] h-[92px] rounded-full overflow-hidden flex flex-col items-center justify-center border-4 transition-transform duration-150 active:translate-y-1 cursor-pointer ${pedestalClass}`}
                    >
                      <img
                        src={stop.coverImageUrl}
                        alt={stop.landmarkName}
                        loading="lazy"
                        className={`absolute inset-0 w-full h-full object-cover scale-105 transition-transform duration-300 group-hover:scale-110 ${
                          isLocked
                            ? 'grayscale opacity-50'
                            : isCompleted
                              ? 'opacity-95'
                              : isCurrent
                                ? 'opacity-95'
                                : 'opacity-80 saturate-90'
                        }`}
                      />

                      <span
                        aria-hidden="true"
                        className={`absolute inset-0 ${
                          isLocked
                            ? 'bg-slate-200/72'
                            : isCompleted
                              ? 'bg-emerald-950/42'
                              : isCurrent
                                ? 'bg-amber-950/42'
                                : 'bg-sky-950/28'
                        }`}
                      />

                      <div className="relative z-10 flex flex-col items-center justify-center">
                        {isLocked ? (
                          <>
                            <Lock className="w-5 h-5 text-slate-700" />
                            <span className="text-[0.75rem] font-extrabold mt-0.5 text-slate-800">
                              วันที่ {stop.dayNumber}
                            </span>
                          </>
                        ) : isCompleted ? (
                          <>
                            <Check className="w-7 h-7 stroke-[3] text-white drop-shadow-sm" />
                            <span className="text-[0.75rem] font-extrabold mt-0.5 text-white drop-shadow-sm">
                              วันที่ {stop.dayNumber}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-[0.75rem] font-bold uppercase text-white/95 [text-shadow:0_1px_3px_rgba(0,0,0,0.65)]">
                              วันที่
                            </span>
                            <span className="text-2xl font-display font-extrabold leading-none text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.75)]">
                              {stop.dayNumber}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    {/* ดาวทองติดขอบวง: ทำครบทั้งวันแล้ว */}
                    {isGoldDay && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-1 -left-2 z-20 w-8 h-8 rounded-full bg-rbk-gold-soft border-2 border-rbk-gold shadow-[0_2px_0_#B45309] flex items-center justify-center"
                      >
                        <MeritStar label="" className="w-6 h-6" />
                      </span>
                    )}

                    {/* Points or Lock Date Badge */}
                    <span
                      className={`pointer-events-none absolute -top-1.5 -right-2.5 z-20 text-[0.75rem] font-extrabold px-2 py-0.5 rounded-full border-2 border-white shadow-sm ${
                        isLocked
                          ? 'bg-slate-200 text-slate-700'
                          : isGoldDay
                            ? 'bg-rbk-gold text-ink'
                            : isCompleted
                              ? 'bg-rbk-jade-ink text-white'
                              : 'bg-[#FCBD1E] text-[#172033]'
                      }`}
                    >
                      {isLocked ? thaiShortDate(stop.unlockDate, false) : `+${stop.meritPoints}`}
                    </span>

                    {/* หมุด "คุณอยู่ตรงนี้" (ภาพบรีฟข้อ 5.3): รูปโปรไฟล์อยู่หลังช่องกลมของหมุด */}
                    {isHere && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none select-none absolute left-1/2 -translate-x-1/2 -top-[52px] z-30 w-[72px] h-[90px] animate-pin-bob"
                      >
                        <span className="absolute left-1/2 top-[34.7px] -translate-x-1/2 -translate-y-1/2">
                          <AvatarBadge
                            avatarUrl={volunteer.avatarUrl}
                            avatarEmoji={volunteer.avatarEmoji}
                            name={volunteer.displayName}
                            sizeClass="w-[31px] h-[31px] text-base"
                          />
                        </span>
                        <img
                          src="/assets/game/you-are-here.webp"
                          alt=""
                          width={72}
                          height={90}
                          className="relative block w-full h-full"
                          draggable={false}
                        />
                      </div>
                    )}

                    {/* กล่องบุญวันที่ 7 / 15 / 31 (ภาพบรีฟข้อ 5.1) อยู่ฝั่งตรงข้ามกับพระเดินธุดงค์ */}
                    {boxTier && (
                      <img
                        src={`/assets/game/merit-box-${boxTier}-${isCompleted ? 'open' : 'closed'}.webp`}
                        alt=""
                        aria-hidden="true"
                        width={46}
                        height={46}
                        loading="lazy"
                        draggable={false}
                        className={`pointer-events-none select-none absolute top-1/2 -translate-y-1/2 z-20 w-[46px] h-[46px] ${
                          stop.xOffset <= 0 ? 'right-[calc(100%-6px)]' : 'left-[calc(100%-6px)]'
                        } ${isLocked ? 'opacity-70 saturate-50' : isCompleted ? 'drop-shadow-[0_0_10px_rgba(252,189,30,0.75)]' : ''}`}
                      />
                    )}

                    {/* วันจุดประทีป 5 / 12 / 31: โคมตั้งแบบเล็กจุดไฟที่มุมซ้ายบนของวงกลม มีประกายรอบโคม (บรีฟน้องนิ ครั้งที่ 3, ภาพข้อ 7.8) */}
                    {stop.dayBadge === 'lantern' && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none select-none absolute -left-9 -top-9 z-20 w-[44px] h-[60px]"
                      >
                        <span className="absolute inset-1 rounded-full bg-amber-300/50 blur-md animate-calm-pulse" />
                        <img
                          src="/assets/game/lamp-small-lit.webp"
                          alt=""
                          width={44}
                          height={60}
                          loading="lazy"
                          draggable={false}
                          className={`relative block w-full h-full drop-shadow-[0_0_8px_rgba(251,191,36,0.85)] ${
                            isLocked ? 'opacity-75 saturate-50' : ''
                          }`}
                        />
                        <Sparkles className="absolute -top-1 -right-2 w-3.5 h-3.5 text-amber-400 animate-sparkle-float" />
                        <Sparkles
                          className="absolute bottom-1 -left-2 w-3 h-3 text-amber-300 animate-sparkle-float"
                          style={{ animationDelay: '1.4s' }}
                        />
                      </span>
                    )}

                    {/* วันต้อนรับพระ 3 / 10 / 17 / 24: พระเดินธุดงค์อยู่ฝั่งนอกของวงกลม (ฝั่งในเป็นที่ของหมุดจุดวันนี้) */}
                    {showMonkBadge && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none select-none absolute top-1/2 -translate-y-1/2 z-20 flex flex-col items-center ${
                          stop.xOffset <= 0 ? 'right-[calc(100%-2px)]' : 'left-[calc(100%-2px)]'
                        } ${isLocked ? 'opacity-75 saturate-50' : ''}`}
                      >
                        <div
                          className={`w-[50px] h-[50px] overflow-hidden drop-shadow-[0_4px_6px_rgba(15,23,42,0.12)] ${
                            stop.xOffset <= 0 ? '' : '-scale-x-100'
                          }`}
                        >
                          <img
                            src="/assets/dhammayatra-monk-walk-sheet.png?v=dhammakaya"
                            alt=""
                            loading="lazy"
                            className="h-full w-[400%] max-w-none block select-none animate-monk-sprite"
                            draggable={false}
                          />
                        </div>
                        <span className="animate-monk-shadow -mt-1 w-8 h-1.5 rounded-full bg-slate-900/30 blur-[2px]" />
                      </div>
                    )}

                    {/* ป้ายวันต้อนรับพระ / วันจุดประทีป (วันงาน จึงไม่ชนกับป้ายวันเตรียมงาน) */}
                    {badgeLabel && (
                      <span
                        className={`pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 text-[0.75rem] font-extrabold px-2 py-0.5 rounded-full border whitespace-nowrap shadow-xs ${
                          stop.dayBadge === 'lantern'
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-orange-100 text-orange-900 border-orange-300'
                        }`}
                      >
                        {badgeLabel}
                      </span>
                    )}

                    {/* Prep Day Tag */}
                    {stop.dayType === 'prep' && (
                      <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 text-[0.75rem] font-extrabold px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 border border-violet-300 whitespace-nowrap shadow-xs">
                        วันเตรียมงาน
                      </span>
                    )}

                    {/* น้องหมีขาว RBK เดินอยู่ข้างจุดวันนี้ (บรีฟน้องนิ ครั้งที่ 3 ข้อ 8.2) */}
                    {isCurrent && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none select-none absolute top-1/2 -translate-y-1/2 z-20 flex flex-col items-center ${
                          stop.xOffset <= 0
                            ? 'left-[calc(100%+6px)] sm:left-[calc(100%+12px)]'
                            : 'right-[calc(100%+6px)] sm:right-[calc(100%+12px)]'
                        }`}
                      >
                        <div className="relative flex flex-col items-center">
                          <div className="w-[54px] h-[54px] sm:w-[68px] sm:h-[68px] overflow-hidden drop-shadow-[0_4px_6px_rgba(15,23,42,0.12)]">
                            <img
                              src={walkSheetSrc(rank.tierKey)}
                              alt="น้องหมีขาว RBK กำลังเดิน"
                              className="h-full w-[400%] max-w-none block select-none animate-monk-sprite"
                              draggable={false}
                            />
                          </div>
                          <span
                            aria-hidden="true"
                            className="animate-monk-shadow -mt-1 w-8 sm:w-10 h-1.5 rounded-full bg-slate-900/35 blur-[2px]"
                          />
                        </div>
                        <span className="mt-1 px-2 py-0.5 rounded-full bg-[#FFFBEB] border border-amber-300 text-[0.75rem] font-extrabold text-amber-900 shadow-xs whitespace-nowrap">
                          {practice ? 'ซ้อมก่อนวันงาน' : 'จุดวันนี้'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Compact Status-Tinted Label Card + 4 Mission Dots */}
                  <button
                    type="button"
                    onClick={() => setSelectedStopId(stop.id)}
                    className={`relative mt-[60px] text-center w-full rounded-2xl border transition-transform duration-150 active:scale-[0.98] cursor-pointer ${
                      isHere ? 'max-w-[218px] px-3 py-2' : 'max-w-[190px] px-2.5 py-1.5'
                    } ${labelCardClass}`}
                  >
                    <div className="text-[0.75rem] font-bold text-ink-soft leading-tight">{thaiDayDate(stop.unlockDate)}</div>
                    <div className="text-xs font-extrabold text-ink leading-snug line-clamp-2">
                      {stop.landmarkName}
                    </div>
                    {/* การ์ดย่อ: แสดงชื่อกิจกรรมเฉพาะจุดที่คุณอยู่ตอนนี้ วันอื่นกดดูรายละเอียดได้ */}
                    {isHere && stop.title !== stop.landmarkName && <div className="text-[0.75rem] text-ink-soft mt-0.5 line-clamp-1">{stop.title}</div>}
                    {boxTier && (
                      <div className="mt-1 text-[0.75rem] font-extrabold text-amber-900">
                        {isCompleted ? 'เปิดกล่องบุญแล้ว' : 'กล่องบุญ · เปิดเมื่อเช็กอินวันนี้'}
                      </div>
                    )}
                    {totalMissions > 0 && (
                      <div className={`${isHere ? 'mt-1.5' : 'mt-1'} inline-flex items-center gap-1.5 bg-white/85 border border-slate-200/80 px-2.5 py-0.5 rounded-full`}>
                        <span className="flex items-center gap-1" aria-hidden="true">
                          {Array.from({ length: totalMissions }).map((_, dIdx) => (
                            <span
                              key={dIdx}
                              className={`w-2 h-2 rounded-full ${
                                dIdx < doneMissions
                                  ? 'bg-[#10B981]'
                                  : isCurrent
                                    ? 'bg-amber-200'
                                    : 'bg-slate-200'
                              }`}
                            />
                          ))}
                        </span>
                        <span className="text-[0.75rem] font-num font-bold text-[#475569]">
                          {doneMissions}/{totalMissions}
                        </span>
                      </div>
                    )}
                  </button>
                </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ทางเข้ามินิเกม (อยู่เหนือบอร์ดความปลื้มตามบรีฟน้องนิรอบ 2) */}
      <MinigameEntryCard
        volunteerId={volunteer.id}
        refreshKey={miniGameRefresh}
        onOpen={setOpenMiniGame}
      />

      {/* บันทึกความปลื้มจากเพื่อน: พรีวิว 4 รายการ (บรีฟน้องนิรอบ 2) แบบกรอบคำพูดของเพื่อนแต่ละคน */}
      {blessingPreview.length > 0 && (
        <section
          aria-labelledby="joy-feed-title"
          className="rounded-3xl bg-white border-2 border-amber-200/90 shadow-[0_4px_0_#FDE68A] overflow-hidden"
        >
          <div className="relative bg-gradient-to-r from-[#FFFBEB] via-[#FFF1F2] to-white border-b border-amber-200/70 pl-4 pr-20 py-3 flex items-center gap-2.5 min-h-[64px]">
            <img
              src="/assets/game/react-joy.webp"
              alt=""
              width={96}
              height={96}
              decoding="async"
              className="w-10 h-10 shrink-0 object-contain drop-shadow-[0_2px_0_rgba(180,83,9,0.25)]"
            />
            <div className="min-w-0">
              <h3 id="joy-feed-title" className="font-display text-sm font-extrabold text-ink">
                บันทึกความปลื้มจากเพื่อน อสม.
              </h3>
              <p className="text-[0.75rem] font-medium text-ink-soft">แบ่งปันกำลังใจและเรื่องราวดีๆ จากหน้างานจริง</p>
            </div>
            {/* น้องหมีไกด์โผล่มุมขวา ตัวเดียวกับหน้าแนะนำ */}
            {/* ปีกของแรงค์สูงยื่นขวาเกินกรอบ ขยับตัวหมีเข้ามาไม่ให้ปลายปีกโดนขอบการ์ดตัด */}
            <GuideBear
              pose="cheer"
              tier={rank.tierKey}
              height={76}
              loading="lazy"
              className="absolute -bottom-3"
              style={{
                right:
                  8 +
                  Math.max(
                    0,
                    Math.round(
                      (GUIDE_BEAR_ART[rank.tierKey].w - 461 - GUIDE_BEAR_ART[rank.tierKey].left) * (76 / 720),
                    ) - 4,
                  ),
              }}
            />
          </div>

          <ul className="p-3 min-[360px]:p-4 space-y-3 bg-gradient-to-b from-white to-[#FFFDF7]">
            {blessingPreview.map((item, idx) => (
              <li key={`${item.displayName}-${item.createdAt}-${idx}`} className="flex items-start gap-2.5">
                <AvatarBadge
                  avatarUrl={item.avatarUrl}
                  avatarEmoji={item.avatarEmoji}
                  name={item.displayName}
                  sizeClass="w-9 h-9 text-base"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs truncate">
                    <span className="font-extrabold text-ink">{item.displayName}</span>
                    <span className="font-medium text-ink-soft"> · {item.teamName}</span>
                  </p>
                  {/* กรอบคำพูด มีหางชี้ไปที่รูปผู้เขียน */}
                  <div className="relative mt-1 rounded-2xl rounded-tl-md bg-amber-50 border border-amber-200 px-3 py-1.5 shadow-[0_2px_0_#FEF3C7]">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[5px] top-2 w-2.5 h-2.5 rotate-45 bg-amber-50 border-l border-b border-amber-200"
                    />
                    <p className="relative text-sm text-ink leading-relaxed break-words">{item.note}</p>
                  </div>
                  <p className="mt-1 text-[0.75rem] font-bold text-amber-800 truncate">{item.activityTitle}</p>
                </div>
              </li>
            ))}
          </ul>
          {onOpenJoyBoard && (
            <div className="px-3 min-[360px]:px-4 pb-4 bg-[#FFFDF7]">
              <button
                type="button"
                onClick={onOpenJoyBoard}
                className="w-full min-h-11 inline-flex items-center justify-center gap-1 rounded-2xl bg-rbk-gold-soft hover:bg-amber-100 border-2 border-amber-300 text-sm font-extrabold text-rbk-navy shadow-[0_3px_0_#FCD34D] active:translate-y-0.5 active:shadow-[0_1px_0_#FCD34D] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 transition-all cursor-pointer"
              >
                <span>เปิดบอร์ดความปลื้มทั้งหมด</span>
                <ChevronRight className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* 4-Step Daily Stop Flow Modal */}
      {selectedStop && (
        <DailyStopFlowModal
          stop={selectedStop}
          volunteer={volunteer}
          rank={rank}
          onClose={() => setSelectedStopId(null)}
          onCheckin={onCheckin}
          onUploadPhoto={onUploadPhoto}
          onCompleteDailyMission={onCompleteDailyMission}
          onCelebrateStep4={onCelebrateStep4}
        />
      )}

      {/* มินิเกมประจำช่วง (การ์ดทางเข้าเป็นคนเลือกเกมตามวันที่) */}
      {openMiniGame && (
        <MiniGameModal
          game={openMiniGame}
          volunteerId={volunteer.id}
          muted={muted}
          onClose={closeMiniGame}
          onClaimReward={onClaimMinigame}
        />
      )}

      {/* Quick QR / Daily Code Modal (Matches Doop Screen 07 Overlay) */}
      {qrModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#172033]/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={handleQrSubmit}
            className="w-full max-w-md bg-white rounded-3xl border-2 border-[#172033] shadow-[0_6px_0_#172033] p-5 animate-pop space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold text-[#2B3BBA]">
                📷 กรอกรหัส QR / โค้ดประจำจุด
              </h3>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setQrModalOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#F8F9FC] border border-[#CBD5E1] text-[#172033] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#525D73] leading-relaxed">
              ตรวจรหัสจากป้ายหน้าจุดรับบุญ แล้วกดยืนยันเพื่อเช็กอินรับดวงบุญ
            </p>
            <input
              type="text"
              required
              placeholder="รหัสจากป้ายหน้าจุดรับบุญ"
              aria-label="รหัส QR หรือโค้ดประจำวันจากป้ายหน้างาน"
              autoComplete="off"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value.toUpperCase())}
              className="w-full rounded-2xl border-2 border-[#11A2FC] bg-[#F0F7FF] px-4 py-3 text-center text-base font-mono font-extrabold text-[#2B3BBA] uppercase tracking-wider focus:outline-none focus:border-[#2B3BBA] focus:bg-white"
            />
            <input
              type="text"
              placeholder="บันทึกความปลื้มสั้นๆ (ไม่บังคับ)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8F9FC] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#11A2FC] focus:bg-white"
            />
            {error && <p className="text-xs font-bold text-[#C50E44] bg-red-50 border border-red-200 rounded-xl p-2.5">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="rbk-btn rbk-btn-crimson w-full text-base py-3.5 px-4"
            >
              {submitting ? 'กำลังตรวจรหัส...' : 'ยืนยันเช็กอิน →'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
