import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Compass,
  LogOut,
  Menu,
  MessageCircleHeart,
  MessageSquarePlus,
  ScrollText,
  ShieldCheck,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ApiError,
  claimMinigameReward,
  completeDailyMission,
  completeMission,
  fetchGameState,
  fetchNotifications,
  markNotificationsRead,
  submitCheckin,
  updateCustomAvatar,
  updateLargeTextPref,
  uploadCheckinPhoto,
} from './lib/api';
import { playChime } from './lib/sound';
import { createCourtSound } from './game/audio';
import { readGuestPlay, thaiDate } from './game/api';
import { CourtBoundary } from './game/CourtBoundary';
import {
  CourtHub, CourtLayers, CourtTodayCard, DeedSheet, FirstCourt, PledgeStrip, preloadCourt, preloadFirstCourt, retryParts, type CourtLayer,
} from './game/CourtLayers';
import { dayDef } from './game/content/days';
import { PLEDGE_WAIT_MS, pledgeDue, readPledge, writePledge, type Pledge } from './game/draft';
import { keepPromise, readPromises } from './game/hub/promises';
import { pickWalk } from './game/hub/walks';
import { levelById } from './game/progress';
import type { WalkIdea } from './game/contracts';
import { useBackLayer } from './game/useBackLayer';
import { useCourt } from './game/useCourt';
import { missionName, whole } from './game/screen/words';
import './game/court.css';
import './game/hub/chrome.css';
import type { GameStateResponse, JoyNotificationItem } from './types';
import { HoldDoor } from './components/HoldDoor';
import { isOrganiserDevice } from './lib/admin';
import { useFeatures } from './lib/features';
import { keepAdminFiles } from './sw/register';
import { thaiDayDate } from './lib/thaiDate';
import { AnnouncementBar } from './components/AnnouncementBar';
import { AvatarBadge } from './components/AvatarBadge';
import { OnboardingView } from './components/OnboardingView';
import { DailyStopFlowModal } from './components/DailyStopFlowModal';
import { AppLoadingScreen } from './components/AppLoadingScreen';
import { PetalBurstCanvas, type BurstTrigger } from './components/PetalBurstCanvas';
import { RankEmblem } from './components/RankEmblem';
import { MeritStar } from './components/MeritStar';
import { MeritFlyLayer } from './components/MeritFlyLayer';
import { RewardModal, type RewardCelebration } from './components/RewardModal';
import { RouteMapView } from './components/RouteMapView';
import { TeachingStrip } from './components/TeachingStrip';
import { FeedbackLink, FeedbackSheet } from './components/feedback/FeedbackSheet';
import { useFeedback } from './components/feedback/useFeedback';
import { LAST_TIER_KEY, readLastTier } from './components/rankBears';

// แท็บที่ไม่ได้เปิดตอนเข้าแอปโหลดแยกเมื่อกดเข้า (ลดขนาดไฟล์แรกบนเน็ตหน้างาน)
const AdminApp = lazy(() => import('./components/admin/AdminApp').then((m) => ({ default: m.AdminApp })));
const JoyBoardView = lazy(() => import('./components/JoyBoardView').then((m) => ({ default: m.JoyBoardView })));
const LeaderboardView = lazy(() =>
  import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView })),
);
const MeritCardView = lazy(() => import('./components/MeritCardView').then((m) => ({ default: m.MeritCardView })));
const MissionsView = lazy(() => import('./components/MissionsView').then((m) => ({ default: m.MissionsView })));
const LabBar = lazy(() => import('./game/hub/LabBar').then((m) => ({ default: m.LabBar })));
const RandomTeaching = lazy(() => import('./game/hub/TeachingSheet').then((m) => ({ default: m.RandomTeaching })));

function TabLoading() {
  return (
    <div role="status" aria-live="polite" className="py-16 flex flex-col items-center gap-2 text-sm font-bold text-ink-soft">
      <img src="/assets/game/merit-star.webp" alt="" aria-hidden="true" className="w-9 h-9 animate-star-spin" />
      กำลังโหลด...
    </div>
  );
}

/** จองที่ของการ์ดลานแสงระหว่างโหลด แผนที่จะได้ไม่กระโดด */
function CourtCardWaiting() {
  return <div aria-hidden="true" className="court court-card-wait" />;
}

type TabKey = 'map' | 'court' | 'missions' | 'card' | 'leaderboard' | 'joy';

/** ชื่อหน้าที่คนอ่านรู้จัก แนบไปกับเรื่องที่แจ้ง */
const SCREEN_NAME: Record<TabKey, string> = {
  map: 'เส้นทาง',
  court: 'ลานแสง',
  missions: 'ภารกิจ',
  card: 'การ์ดบุญ',
  leaderboard: 'แข่งขัน',
  joy: 'ความปลื้ม',
};

const STORAGE_KEY = 'dhammayatra_volunteer_id';
/** เครื่องนี้ผ่านลานแรกหรือเคยเข้าสู่ระบบแล้ว ไม่ต้องเริ่มที่ลานแรกอีก */
const INTRO_KEY = 'dhammayatra_court_intro_v1';
/** รอคำตอบว่าลานแสงเปิดอยู่ไหมได้นานเท่านี้ หลังจากนั้นให้เดินลานที่เปิดแล้วจนจบ */
const ASK_MS = 1500;
const isDemo = () => new URLSearchParams(window.location.search).get('demo') === '1';

function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_KEY) === '1' || readGuestPlay() !== null;
  } catch {
    return true;
  }
}

function markIntroSeen(): void {
  try {
    localStorage.setItem(INTRO_KEY, '1');
  } catch {
    // จำไม่ได้ก็เล่นลานแรกอีกครั้งได้
  }
}

const COURT_OPEN_KEY = 'dhammayatra_court_open_v1';
/** วันนี้คนนี้อยู่ที่ลานแสงตอนปิดแอปไหม: เปิดใหม่ในวันเดียวกันกลับไปที่เดิม วันใหม่เริ่มที่เส้นทาง */
const courtMark = (id: string | null) => `${id}|${thaiDate()}`;
function courtLeftOpen(): boolean {
  try {
    const id = localStorage.getItem(STORAGE_KEY);
    return !!id && localStorage.getItem(COURT_OPEN_KEY) === courtMark(id);
  } catch {
    return false;
  }
}

/** ?admin=1 เปิดหน้าผู้จัดงาน (?tab=admin เป็นลิงก์แบบเดิม) อีกทางคือกดค้างรูปโปรไฟล์ (ยังไม่เข้าระบบ: น้องหมีหรือตรา RBK) 5 วินาที */
const adminAsked = () => {
  const sp = new URLSearchParams(window.location.search);
  return sp.get('admin') === '1' || sp.get('tab') === 'admin';
};

/** หน้าผู้จัดงานอยู่คนละเปลือกกับเกม ข้อมูลผู้เล่นจึงไม่โหลดระหว่างจัดงาน */
export function App() {
  const [admin, setAdmin] = useState(adminAsked);
  useEffect(() => {
    const read = () => setAdmin(adminAsked());
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  useEffect(() => {
    if (admin) keepAdminFiles();
  }, [admin]);
  const turn = (on: boolean) => {
    window.history.pushState({}, '', on ? '?admin=1' : window.location.pathname);
    setAdmin(on);
    window.scrollTo({ top: 0 });
  };
  if (!admin) return <PlayerApp onAdmin={() => turn(true)} />;
  return (
    <Suspense fallback={<TabLoading />}>
      <AdminApp onExit={() => turn(false)} />
    </Suspense>
  );
}

function PlayerApp({ onAdmin }: { onAdmin: () => void }) {
  const [volunteerId, setVolunteerId] = useState<string | null>(() => {
    if (isDemo()) return 'seed-v1';
    return localStorage.getItem(STORAGE_KEY);
  });
  const [state, setState] = useState<GameStateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  /** โหลดข้อมูลตอนเปิดแอปไม่สำเร็จเพราะเน็ต/เซิร์ฟเวอร์ (ไม่ใช่ไม่พบผู้ใช้): ยังล็อกอินอยู่ ให้กดลองใหม่ */
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState<TabKey>(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (
      t === 'map' ||
      t === 'court' ||
      t === 'missions' ||
      t === 'card' ||
      t === 'leaderboard' ||
      t === 'joy'
    ) {
      return t;
    }
    return courtLeftOpen() ? 'court' : 'map';
  });
  useEffect(() => {
    try {
      if (tab === 'court' && volunteerId && !isDemo()) localStorage.setItem(COURT_OPEN_KEY, courtMark(volunteerId));
      else localStorage.removeItem(COURT_OPEN_KEY);
    } catch {
      // จำไม่ได้ก็เริ่มที่เส้นทาง
    }
  }, [tab, volunteerId]);
  /** ลิงก์เดิม ?tab=teachings ยังเปิดคำสอนให้ */
  const [teachingOpen, setTeachingOpen] = useState(() => new URLSearchParams(window.location.search).get('tab') === 'teachings');
  const [muted, setMuted] = useState(false);
  const [burst, setBurst] = useState<BurstTrigger | null>(null);
  const [toast, setToast] = useState<string>('');
  const [reward, setReward] = useState<RewardCelebration | null>(null);

  // Notifications, HUD Menu & Joy Board Jump State
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<JoyNotificationItem[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [focusPostId, setFocusPostId] = useState<number | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);

  // ดาวบุญบินเข้าตัวนับ: เมื่อดวงบุญเพิ่ม ตัวเลขบนแถบหัวจะรอจนดาวบินมาถึงแล้วค่อยนับขึ้น
  const pointsTargetRef = useRef<HTMLSpanElement | null>(null);
  const lastPointsRef = useRef<{ id: string; points: number } | null>(null);
  const pendingGainRef = useRef(0);
  const [shownPoints, setShownPoints] = useState<number | null>(null);
  const [meritFly, setMeritFly] = useState<{ id: number; amount: number; from: number; to: number } | null>(null);
  const [counterBump, setCounterBump] = useState(0);
  const [avatarFrame, setAvatarFrame] = useState<string>(() => {
    try {
      return localStorage.getItem('dhammayatra_avatar_frame_v1') || 'compass';
    } catch {
      return 'compass';
    }
  });

  function handleSelectFrame(frameKey: string) {
    setAvatarFrame(frameKey);
    try {
      localStorage.setItem('dhammayatra_avatar_frame_v1', frameKey);
    } catch {
      // Ignore storage errors
    }
    playChime('small', muted);
  }

  useEffect(() => {
    try {
      const refParam = new URLSearchParams(window.location.search).get('ref')?.trim();
      if (refParam) {
        localStorage.setItem('dhammayatra_ref_code_v1', refParam);
      }
    } catch {
      // Ignore URL/storage errors
    }
  }, []);

  const loadState = useCallback(async (id: string): Promise<GameStateResponse | null> => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const data = await fetchGameState(id);
      setState(data);
      try {
        localStorage.setItem(LAST_TIER_KEY, data.rank.tierKey);
      } catch {
        // โหมดส่วนตัวบางเบราว์เซอร์เขียนไม่ได้ ไม่เป็นไร หน้าโหลดใช้ชุดพื้นฐาน
      }
      return data;
    } catch (err) {
      // ออกจากระบบเฉพาะตอนเซิร์ฟเวอร์ตอบว่าไม่พบอาสาสมัครคนนี้ (404)
      // เน็ตหลุด/เซิร์ฟเวอร์ล่มชั่วคราว: เก็บการล็อกอินไว้ ข้อมูลเดิมบนจอ (ถ้ามี) ยังอยู่
      if (err instanceof ApiError && err.status === 404) {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(LAST_TIER_KEY);
        setVolunteerId(null);
        setState(null);
      } else {
        setLoadFailed(true);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // ลานแสง
  const [courtSound] = useState(createCourtSound);
  useEffect(() => courtSound.setMuted(muted), [courtSound, muted]);
  const [intro, setIntro] = useState(() => !volunteerId && !introSeen());
  const [fromIntro, setFromIntro] = useState(() => !volunteerId && readGuestPlay() !== null);
  const [layer, setLayer] = useState<CourtLayer | null>(null);
  const layerRef = useRef(layer);
  layerRef.current = layer;
  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const walkRef = useRef<{ idea: WalkIdea | null; last: string | null }>({ idea: null, last: null });
  const deedDoneRef = useRef(false);
  const roundRef = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  /** เลื่อนยศจากลานแสง: รอให้ออกจากลานก่อนแล้วค่อยฉลอง */
  const [pendingRank, setPendingRank] = useState<RewardCelebration | null>(null);

  const refreshMerit = useCallback(async () => {
    const before = stateRef.current;
    if (!volunteerId) return;
    const after = await loadState(volunteerId);
    if (!before || !after || before.volunteer.id !== after.volunteer.id) return;
    if (after.rank.tierKey === before.rank.tierKey || after.rank.points <= before.rank.points) return;
    setPendingRank({
      tagLabel: 'เลื่อนยศใหม่!',
      tagTone: 'gold',
      title: `${after.rank.titleEn} · ${after.rank.title}`,
      points: after.rank.points - before.rank.points,
      iconEmoji: '',
      rankTier: after.rank.tierKey,
      highlights: [
        'จุดแสงที่ลานแสงสำเร็จ',
        `สะสมรวม ${after.rank.points.toLocaleString()} ดวงบุญ`,
        'ปลดล็อกตราเกียรติยศและชุดน้องหมีใหม่บนการ์ดบุญแล้ว',
      ],
      primaryLabel: 'ดูการ์ดบุญของฉัน',
      primaryAction: 'card',
      secondaryLabel: 'อนุโมทนาต่อ',
    });
  }, [loadState, volunteerId]);

  const court = useCourt(volunteerId, { onSynced: () => void refreshMerit(), demo: isDemo(), busy: layer !== null });
  const loadCourt = court.load;
  const { courtOff, learn, ask } = useFeatures(state?.features);
  useEffect(() => {
    if (volunteerId && tab === 'court') void ask();
  }, [ask, tab, volunteerId]);
  // คนใหม่ที่มาตอนลานแสงปิดอยู่ ไม่เริ่มที่ลานแรก (ไม่จำว่าเคยเห็น เปิดเมื่อไรจึงได้เดิน)
  const [introReady, setIntroReady] = useState(false);
  useEffect(() => {
    if (!intro || introReady) return;
    let waiting = true;
    const ready = () => {
      if (waiting) setIntroReady(true);
      waiting = false;
    };
    const t = window.setTimeout(ready, ASK_MS);
    void ask().then((off) => {
      if (off && waiting) setIntro(false);
      else ready();
    });
    return () => {
      waiting = false;
      window.clearTimeout(t);
    };
  }, [ask, intro, introReady]);

  // เปิดแอปค้างข้ามคืน: วันใหม่มาถึงแล้ว หน้าลานแสงเลื่อนไปวันใหม่เอง
  const openThrough = court.state?.openThrough ?? null;
  const openWas = useRef<number | null>(null);
  useEffect(() => {
    if (openThrough === null) return;
    if (openWas.current !== null && openThrough > openWas.current) setPickedDay(null);
    openWas.current = openThrough;
  }, [openThrough]);

  // ความดีที่ตั้งใจไว้: ทำแล้วเอาออก ยังไม่ทำก็ถามเบา ๆ หลังผ่านไปสักพัก
  const [pledge, setPledgeState] = useState<Pledge | null>(null);
  const [, setPledgeTick] = useState(0);
  useEffect(() => setPledgeState(volunteerId ? readPledge(volunteerId) : null), [volunteerId]);
  const setPledge = useCallback(
    (next: Pledge | null) => {
      if (volunteerId) writePledge(volunteerId, next);
      setPledgeState(next);
    },
    [volunteerId],
  );
  const missionOf = (day: number, order: number) =>
    state?.routeStops.find((s) => s.dayNumber === day)?.dailyMissions.find((m) => m.sortOrder === order);
  const pledged = pledge ? missionOf(pledge.day, pledge.order) : undefined;
  const pledgeKept = pledged?.status === 'completed';
  useEffect(() => {
    if (pledgeKept) setPledge(null);
  }, [pledgeKept, setPledge]);
  useEffect(() => {
    const left = pledge ? pledge.at + PLEDGE_WAIT_MS - Date.now() : 0;
    if (left <= 0) return;
    const t = window.setTimeout(() => setPledgeTick((n) => n + 1), left + 50);
    return () => window.clearTimeout(t);
  }, [pledge]);

  const retryCourt = () => {
    retryParts();
    void loadCourt();
  };

  const closeLayer = useCallback(() => {
    // กลับจากภารกิจจริง: โหลดใหม่ตอนนี้ จุดทองจึงค่อยๆ ติดให้เห็นบนภาพ
    if (layerRef.current?.kind === 'deed') {
      if (deedDoneRef.current) window.scrollTo({ top: 0 });
      deedDoneRef.current = false;
      void loadCourt();
    } else {
      window.scrollTo({ top: 0 });
    }
    courtSound.ambience(null);
    setLayer(null);
  }, [courtSound, loadCourt]);
  // เข้ามาด้วย "ลองเล่นตัวอย่างก่อน": ย้อนกลับจากชั้นล่างสุดคือกลับหน้าแรก
  const [sample, setSample] = useState(false);
  useBackLayer(sample && Boolean(volunteerId), handleSignOut);
  useBackLayer(Boolean(layer), closeLayer);

  // แจ้งเรื่อง / เสนอแนะ
  const feedback = useFeedback(volunteerId ?? '');
  useBackLayer(feedback.start !== null, feedback.close);
  useBackLayer(reward !== null, () => setReward(null));
  useBackLayer(notifOpen || menuOpen, () => {
    setNotifOpen(false);
    setMenuOpen(false);
  });

  const finishIntro = useCallback(() => {
    markIntroSeen();
    courtSound.ambience(null);
    setFromIntro(true);
    setIntro(false);
  }, [courtSound]);
  useBackLayer(intro, finishIntro);

  useEffect(() => {
    if (intro) preloadFirstCourt();
    if (!volunteerId) return;
    markIntroSeen();
    const t = window.setTimeout(preloadCourt, 1800);
    return () => window.clearTimeout(t);
  }, [intro, volunteerId]);

  function playLevel(levelId: string, mirrored = false) {
    const closed = () => {
      closeLayer();
      openTab('court');
    };
    if (courtOff) {
      closed();
      return;
    }
    roundRef.current += 1;
    const round = roundRef.current;
    const at = Date.now();
    void ask().then((off) => {
      const now = layerRef.current;
      if (off && Date.now() - at < ASK_MS && now?.kind === 'level' && now.round === round) closed();
    });
    // จบลานแล้วกลับมาที่ภาพแห่งแสงเสมอ ไม่ว่าเริ่มเล่นจากหน้าไหน
    setTab('court');
    const day = levelById(levelId)?.day;
    if (day) setPickedDay(day);
    setLayer({ kind: 'level', levelId, mirrored, round: roundRef.current });
  }

  function playWalk(idea?: WalkIdea | null) {
    if (!court.state) return;
    // ไม่ระบุ = "เดินต่อ" ในกลุ่มที่เลือกไว้
    if (idea !== undefined) walkRef.current.idea = idea;
    const walk = pickWalk(court.state.records, court.state.openThrough, walkRef.current.idea, walkRef.current.last);
    walkRef.current.last = walk.level.id;
    playLevel(walk.level.id, walk.mirrored);
  }

  const closeTeaching = useCallback(() => setTeachingOpen(false), []);

  function openTab(key: TabKey) {
    setTab(key);
    window.scrollTo({ top: 0 });
  }

  const loadNotifications = useCallback(async (id: string) => {
    try {
      const res = await fetchNotifications(id);
      setNotifications(res.items);
      setUnreadNotifs(res.unreadCount);
    } catch {
      // Ignore transient notification fetch errors
    }
  }, []);

  useEffect(() => {
    if (volunteerId) {
      void loadState(volunteerId);
      void loadNotifications(volunteerId);
    }
  }, [volunteerId, loadState, loadNotifications]);

  useEffect(() => {
    if (!notifOpen && !menuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [notifOpen, menuOpen]);

  const currentPoints = state?.rank.points ?? null;
  const currentVolunteerId = state?.volunteer.id ?? null;
  useEffect(() => {
    if (currentPoints === null || currentVolunteerId === null) return;
    const last = lastPointsRef.current;
    lastPointsRef.current = { id: currentVolunteerId, points: currentPoints };
    if (!last || last.id !== currentVolunteerId || currentPoints < last.points) {
      pendingGainRef.current = 0;
      setShownPoints(currentPoints);
      return;
    }
    if (currentPoints > last.points) {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        setShownPoints(currentPoints);
        return;
      }
      pendingGainRef.current += currentPoints - last.points;
    }
  }, [currentPoints, currentVolunteerId]);

  // เริ่มบินเมื่อไม่มีหน้าต่างรางวัลบังอยู่ (ถ้ามี รอจนปิดก่อน)
  useEffect(() => {
    if (reward || layer || pendingRank || meritFly || pendingGainRef.current <= 0 || currentPoints === null) return;
    const amount = pendingGainRef.current;
    pendingGainRef.current = 0;
    setMeritFly({ id: Date.now(), amount, from: currentPoints - amount, to: currentPoints });
  }, [reward, layer, pendingRank, meritFly, currentPoints]);

  function countUpShownPoints(from: number, to: number) {
    const start = performance.now();
    const dur = 650;
    const step = (now: number) => {
      // rAF ให้เวลาเริ่มเฟรม ซึ่งอาจก่อน start เล็กน้อย จึงต้องกันค่าติดลบ
      const t = Math.max(0, Math.min(1, (now - start) / dur));
      const eased = 1 - Math.pow(1 - t, 3);
      setShownPoints(Math.round(from + (to - from) * eased));
      if (t < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }

  function celebrate(message: string, tier: 'medium' | 'large') {
    playChime(tier, muted);
    setBurst({ id: Date.now(), tier });
    if (message) {
      setToast(message);
      setTimeout(() => setToast(''), 4200);
    }
  }

  const [bannerText, setBannerText] = useState<string>('');

  function showRewardModal(nextReward: RewardCelebration, tier: 'medium' | 'large') {
    playChime(tier, muted);
    setBurst({ id: Date.now(), tier });
    if (tier === 'large') {
      setBannerText(nextReward.tagLabel || 'อนุโมทนาสาธุ!');
      window.setTimeout(() => setBannerText(''), 1600);
    }
    setReward(nextReward);
  }

  useEffect(() => {
    if (!pendingRank || layer || reward) return;
    setPendingRank(null);
    showRewardModal(pendingRank, 'large');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRank, layer, reward]);

  // โหมดอักษรใหญ่ใส่ที่ <html> ด้วย เบราว์เซอร์เก่าที่ไม่มี :has จึงขยายเหมือนกัน
  const largeText = Boolean(volunteerId && state?.volunteer.largeTextMode);
  useEffect(() => {
    document.documentElement.classList.toggle('large-text-mode', largeText);
    return () => document.documentElement.classList.remove('large-text-mode');
  }, [largeText]);

  function handleEntered(id: string, to?: 'court' | 'sample') {
    setSample(to === 'sample');
    localStorage.setItem(STORAGE_KEY, id);
    setVolunteerId(id);
    if (to === 'court') {
      setTab('court');
      setPickedDay(1);
      window.scrollTo({ top: 0 });
    }
    playChime('small', muted);
  }

  function handleSignOut() {
    setSample(false);
    setFromIntro(false);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LAST_TIER_KEY);
    setVolunteerId(null);
    setState(null);
    setNotifications([]);
    setUnreadNotifs(0);
    setNotifOpen(false);
    setMenuOpen(false);
    setReward(null);
    setPendingRank(null);
    setLayer(null);
    setPickedDay(null);
    openWas.current = null;
    setTab('map');
  }

  async function handleOpenNotification(item: JoyNotificationItem) {
    if (!state) return;
    setNotifOpen(false);
    setFocusPostId(item.postId);
    setTab('joy');
    if (!item.isRead) {
      try {
        await markNotificationsRead({ volunteerId: state.volunteer.id, notificationId: item.id });
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
        );
        setUnreadNotifs((c) => Math.max(0, c - 1));
      } catch {
        // Ignore
      }
    }
  }

  async function handleMarkAllRead() {
    if (!state) return;
    try {
      await markNotificationsRead({ volunteerId: state.volunteer.id });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifs(0);
    } catch {
      // Ignore
    }
  }

  async function handleToggleLargeText() {
    if (!state) return;
    const next = !state.volunteer.largeTextMode;
    setState({ ...state, volunteer: { ...state.volunteer, largeTextMode: next } });
    await updateLargeTextPref(state.volunteer.id, next);
  }

  /** ทำบุญจริงแล้ว ลานของวันได้กลีบเพิ่มและมีจุดทอง (เปิดจากลานแสงจะโหลดตอนปิดหน้าต่างแทน) */
  function syncDeeds() {
    if (layerRef.current?.kind === 'deed') deedDoneRef.current = true;
    else void loadCourt();
  }

  async function handleCheckin(payload: {
    stopId?: number;
    qrCodeToken?: string;
    dailyCode?: string;
    note?: string;
  }) {
    if (!state) return;
    const prevTier = state.rank.tierKey;
    const res = await submitCheckin({ volunteerId: state.volunteer.id, ...payload });
    const nextState = await loadState(state.volunteer.id);
    syncDeeds();
    const rankedUp = Boolean(nextState && nextState.rank.tierKey !== prevTier);

    const arrived = nextState?.routeStops.find((s) => s.id === res.stopId);
    const arrivedOn = arrived?.unlockDate ? ` ${thaiDayDate(arrived.unlockDate)}` : '';

    const streakBonusLine =
      res.streakBonusPoints && res.streakBonusPoints > 0 && res.streakMilestone
        ? [`🔥 โบนัสเช็กอินต่อเนื่อง ${res.streakMilestone} วันติด (+${res.streakBonusPoints} ดวงบุญ)`]
        : [];

    showRewardModal(
      rankedUp && nextState
        ? {
            tagLabel: 'เลื่อนยศใหม่!',
            tagTone: 'gold',
            title: `${nextState.rank.titleEn} · ${nextState.rank.title}`,
            points: res.earnedPoints,
            iconEmoji: '🏆',
            rankTier: nextState.rank.tierKey,
            highlights: [
              `เช็กอิน ${res.landmarkName} สำเร็จ`,
              ...streakBonusLine,
              `สะสมรวม ${nextState.rank.points.toLocaleString()} ดวงบุญ`,
              'ปลดล็อกตราเกียรติยศและชุดน้องหมีใหม่บนการ์ดบุญแล้ว',
            ],
            primaryLabel: 'ดูการ์ดบุญของฉัน',
            primaryAction: 'card',
            secondaryLabel: 'อนุโมทนาต่อ',
          }
        : {
            tagLabel:
              res.streakBonusPoints && res.streakBonusPoints > 0 && res.streakMilestone
                ? `ต่อเนื่อง ${res.streakMilestone} วัน!`
                : 'เช็กอินสำเร็จ',
            tagTone: res.streakBonusPoints && res.streakBonusPoints > 0 ? 'gold' : 'emerald',
            title: res.landmarkName,
            points: res.earnedPoints,
            iconEmoji: res.streakBonusPoints && res.streakBonusPoints > 0 ? '🔥' : '🧭',
            highlights: [
              `บันทึกการมาถึงจุดธรรมยาตรา${arrivedOn} เรียบร้อย`,
              ...streakBonusLine,
              ...(nextState
                ? [`ดวงบุญสะสมรวม ${nextState.rank.points.toLocaleString()} ดวงบุญ`]
                : []),
            ],
            primaryLabel: 'อนุโมทนาต่อ',
            primaryAction: 'close',
          },
      rankedUp || (res.streakBonusPoints && res.streakBonusPoints > 0) ? 'large' : 'medium',
    );
  }

  async function handleUploadPhoto(stopId: number, photoDataUrl: string) {
    if (!state) return;
    const prevTier = state.rank.tierKey;
    const res = await uploadCheckinPhoto({ volunteerId: state.volunteer.id, stopId, photoDataUrl });
    const nextState = await loadState(state.volunteer.id);
    if (res.earnedBonusPoints > 0) {
      const rankedUp = Boolean(nextState && nextState.rank.tierKey !== prevTier);
      showRewardModal(
        {
          tagLabel: rankedUp ? 'เลื่อนยศใหม่!' : 'โบนัสภาพประทับใจ',
          tagTone: 'gold',
          title: rankedUp && nextState ? nextState.rank.title : 'แนบรูปเช็กอินสำเร็จ',
          points: res.earnedBonusPoints,
          iconEmoji: '📸',
          rankTier: rankedUp && nextState ? nextState.rank.tierKey : undefined,
          highlights: [
            'บันทึกภาพความทรงจำของจุดนี้เรียบร้อย',
            'รับโบนัสพิเศษจากภารกิจถ่ายภาพครั้งแรก',
            ...(nextState
              ? [`ดวงบุญสะสมรวม ${nextState.rank.points.toLocaleString()} ดวงบุญ`]
              : []),
          ],
          primaryLabel: rankedUp ? 'ดูการ์ดบุญของฉัน' : 'อนุโมทนาต่อ',
          primaryAction: rankedUp ? 'card' : 'close',
          secondaryLabel: rankedUp ? 'ปิดหน้าต่าง' : undefined,
        },
        rankedUp ? 'large' : 'medium',
      );
    } else {
      celebrate('อัปเดตรูปเช็กอินเรียบร้อยแล้ว', 'medium');
    }
  }

  async function handleCompleteDailyMission(
    dailyMissionId: number,
    payload: { reflectionNote: string; buddyName: string },
  ) {
    if (!state) return;
    const prevTier = state.rank.tierKey;
    const res = await completeDailyMission(dailyMissionId, {
      volunteerId: state.volunteer.id,
      ...payload,
    });
    const nextState = await loadState(state.volunteer.id);
    syncDeeds();
    const rankedUp = Boolean(nextState && nextState.rank.tierKey !== prevTier);

    // ภารกิจแต่ละข้อ: ข้อความสั้นด้านบน + กลีบดอกไม้ ไม่เปิดป๊อปอัปซ้อนบนหน้าต่างของวัน
    // ป๊อปอัปใหญ่เก็บไว้ตอนเลื่อนยศ ส่วนทำครบทั้งวันหน้าต่างของวันจะพาไปการ์ดสรุปเอง
    if (!rankedUp) {
      const dayStop = nextState?.routeStops.find((s) => s.dailyMissions.some((m) => m.id === dailyMissionId));
      const progress = dayStop ? ` (${dayStop.dailyMissionsCompletedCount}/${dayStop.dailyMissionsTotalCount})` : '';
      celebrate(
        `${res.isBoss ? '👑 ' : ''}+${res.earnedPoints} ดวงบุญ · พิชิต "${whole(missionName(res.missionTitle))}" แล้ว${progress}`,
        'medium',
      );
      return;
    }

    showRewardModal(
      {
        tagLabel: rankedUp ? 'เลื่อนยศใหม่!' : res.isBoss ? 'ภารกิจใหญ่' : 'ภารกิจประจำวัน',
        tagTone: rankedUp || res.isBoss ? 'gold' : 'sky',
        title:
          rankedUp && nextState
            ? `${nextState.rank.titleEn} · ${nextState.rank.title}`
            : res.missionTitle,
        points: res.earnedPoints,
        iconEmoji: res.isBoss ? '👑' : '✨',
        rankTier: rankedUp && nextState ? nextState.rank.tierKey : undefined,
        highlights: [
          `พิชิตภารกิจ "${whole(missionName(res.missionTitle))}" สำเร็จ`,
          ...(nextState
            ? [`ดวงบุญสะสมรวม ${nextState.rank.points.toLocaleString()} ดวงบุญ`]
            : []),
          ...(rankedUp ? ['ปลดล็อกตราเกียรติยศและชุดน้องหมีใหม่บนการ์ดบุญแล้ว'] : ['ก้าวต่อไปบนเส้นทางธรรมยาตรา']),
        ],
        primaryLabel: rankedUp || res.isBoss ? 'ดูการ์ดบุญของฉัน' : 'อนุโมทนาต่อ',
        primaryAction: rankedUp || res.isBoss ? 'card' : 'close',
        secondaryLabel: rankedUp || res.isBoss ? 'ทำภารกิจต่อ' : undefined,
      },
      rankedUp || res.isBoss ? 'large' : 'medium',
    );
  }

  async function handleCompleteMission(
    missionId: number,
    payload: { reflectionNote: string; buddyName: string },
  ) {
    if (!state) return;
    const prevTier = state.rank.tierKey;
    const res = await completeMission(missionId, { volunteerId: state.volunteer.id, ...payload });
    const nextState = await loadState(state.volunteer.id);
    const rankedUp = Boolean(nextState && nextState.rank.tierKey !== prevTier);

    showRewardModal(
      {
        tagLabel: rankedUp ? 'เลื่อนยศใหม่!' : res.isBoss ? 'ภารกิจใหญ่' : 'ภารกิจสำเร็จ',
        tagTone: rankedUp ? 'gold' : res.isBoss ? 'crimson' : 'emerald',
        title:
          rankedUp && nextState
            ? `${nextState.rank.titleEn} · ${nextState.rank.title}`
            : res.missionTitle,
        points: res.earnedPoints,
        iconEmoji: res.isBoss ? '🏅' : '🌟',
        rankTier: rankedUp && nextState ? nextState.rank.tierKey : undefined,
        highlights: [
          `ปลดล็อกด่าน "${res.missionTitle}" เรียบร้อย`,
          ...(nextState
            ? [`ดวงบุญสะสมรวม ${nextState.rank.points.toLocaleString()} ดวงบุญ`]
            : []),
          ...(rankedUp ? ['อัปเกรดตราประจำตัวบนการ์ดบุญแล้ว'] : ['พร้อมลุยภารกิจขั้นถัดไปได้เลย']),
        ],
        primaryLabel: rankedUp || res.isBoss ? 'ดูการ์ดบุญของฉัน' : 'อนุโมทนาต่อ',
        primaryAction: rankedUp || res.isBoss ? 'card' : 'close',
        secondaryLabel: rankedUp || res.isBoss ? 'ทำภารกิจต่อ' : undefined,
      },
      rankedUp || res.isBoss ? 'large' : 'medium',
    );
  }

  async function handleUpdateAvatar(customAvatarUrl: string) {
    if (!state) return;
    await updateCustomAvatar(state.volunteer.id, customAvatarUrl);
    await loadState(state.volunteer.id);
    playChime('small', muted);
  }

  async function handleClaimMinigame(result: { score: number; maxCombo: number }) {
    if (!state) {
      return {
        earnedPoints: 0,
        alreadyClaimed: true,
        isNewDailyBest: false,
        isNewGlobalDailyBest: false,
        todayLeader: null,
        myTodayBest: null,
      };
    }
    const prevTier = state.rank.tierKey;
    const res = await claimMinigameReward({ volunteerId: state.volunteer.id, ...result });
    if (res.earnedPoints > 0) {
      const nextState = await loadState(state.volunteer.id);
      const rankedUp = Boolean(nextState && nextState.rank.tierKey !== prevTier);
      // หน้าจบมินิเกมโชว์คะแนน คอมโบ อันดับ และโบนัส +20 ครบแล้ว
      // ป็อปอัปฉลองจึงเด้งเฉพาะตอนเลื่อนยศ ไม่ให้บังหน้าผลของรอบนั้น
      if (rankedUp) showRewardModal(
        {
          tagLabel: rankedUp ? 'เลื่อนยศใหม่!' : 'โบนัสมินิเกมรายวัน',
          tagTone: 'gold',
          title: rankedUp && nextState ? nextState.rank.title : 'เก็บกลีบดาวเรืองสำเร็จ!',
          points: res.earnedPoints,
          iconEmoji: '🌼',
          rankTier: rankedUp && nextState ? nextState.rank.tierKey : undefined,
          highlights: [
            `ทำได้ ${result.score} คะแนน (คอมโบสูงสุด x${result.maxCombo})`,
            ...(res.isNewGlobalDailyBest
              ? ['ขึ้นแท่นอันดับ 1 ประจำวันนี้!']
              : res.isNewDailyBest
                ? ['ทำลายสถิติสูงสุดของตัวเองวันนี้!']
                : []),
            'รับโบนัสดวงบุญประจำวันเรียบร้อยแล้ว',
            ...(nextState ? [`ดวงบุญสะสมรวม ${nextState.rank.points.toLocaleString()} ดวงบุญ`] : []),
          ],
          primaryLabel: rankedUp ? 'ดูการ์ดบุญของฉัน' : 'อนุโมทนาต่อ',
          primaryAction: rankedUp ? 'card' : 'close',
        },
        'large',
      );
    }
    return {
      earnedPoints: res.earnedPoints,
      alreadyClaimed: res.alreadyClaimed,
      isNewDailyBest: res.isNewDailyBest,
      isNewGlobalDailyBest: res.isNewGlobalDailyBest,
      todayLeader: res.todayLeader,
      myTodayBest: res.myTodayBest,
    };
  }

  const feedbackSheet = feedback.start && (
    <FeedbackSheet
      start={feedback.start}
      person={state ? { id: state.volunteer.id, name: state.volunteer.displayName, team: state.volunteer.teamName } : null}
      // ชื่อจุดขึ้นต้นด้วยวันและวันที่ ซึ่งบอกไว้แล้วในรายการ
      days={(state?.routeStops ?? []).map((s) => ({ day: s.dayNumber, name: s.landmarkName }))}
      today={state?.routeStops.find((s) => s.unlockDate === state.todayDate)?.dayNumber ?? null}
      screen={layer || intro ? 'ลานแสง' : SCREEN_NAME[tab]}
      dusk={feedback.start === 'crash' || tab === 'court'}
      onSeen={feedback.seen}
      onClose={feedback.close}
    />
  );

  if (!volunteerId && intro && !introReady) {
    return (
      <div role="status" className="court court-pause court-pause-full">
        <img src="/assets/game/lamp-stand-lit.webp" alt="" width={82} height={167} className="court-pause-lamp" />
        <p>กำลังเปิดลาน</p>
      </div>
    );
  }
  if (!volunteerId && intro) {
    return (
      <>
      <FirstCourt
        tier={readLastTier() ?? 'bronze'}
        sound={courtSound}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onDone={finishIntro}
      />
      {feedbackSheet}
      </>
    );
  }

  if (!volunteerId) {
    return <OnboardingView onEntered={handleEntered} onAdmin={onAdmin} initialStage={fromIntro ? 'find' : 'title'} />;
  }

  if (!state && (loading || loadFailed)) {
    return (
      <AppLoadingScreen
        failed={loadFailed && !loading}
        onRetry={() => {
          if (volunteerId) {
            void loadState(volunteerId);
            void loadNotifications(volunteerId);
          }
        }}
      />
    );
  }

  if (!state) {
    return <OnboardingView onEntered={handleEntered} onAdmin={onAdmin} />;
  }
  const myLights = court.state?.records.reduce((n, r) => n + r.light, 0) ?? 0;

  const navItems: Array<{ key: TabKey; label: string; icon: typeof Compass; badge?: number }> = [
    { key: 'map', label: 'เส้นทาง', icon: Compass },
    { key: 'card', label: 'การ์ดบุญ', icon: Award },
    { key: 'court', label: 'ลานแสง', icon: Compass },
    { key: 'leaderboard', label: 'แข่งขัน', icon: Trophy },
    { key: 'joy', label: 'ความปลื้ม', icon: MessageCircleHeart, badge: unreadNotifs },
  ];

  const deedStop = layer?.kind === 'deed' ? state.routeStops.find((s) => s.dayNumber === layer.day) : undefined;
  const courtDay = pickedDay ?? court.state?.openThrough ?? 1;
  const deedMission = layer?.kind === 'deed' ? missionOf(layer.day, layer.order) : undefined;
  /** บันทึกความดีข้อเดียวผ่านทางเดิมของภารกิจ (ทำไว้แล้วจากอีกเครื่องก็นับว่าทำแล้ว) */
  const keepDeed = async (missionId: number) => {
    try {
      await handleCompleteDailyMission(missionId, { reflectionNote: '', buddyName: '' });
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 409)) throw err;
      await loadState(state.volunteer.id);
      syncDeeds();
    }
  };
  const openDeed = (day: number, order: number) => {
    if (!missionOf(day, order)) return;
    courtSound.ambience(null);
    setTab('court');
    setPickedDay(day);
    setLayer({ kind: 'deed', day, order });
  };

  return (
    <div data-dusk={tab === 'court' || undefined} className={`app-shell min-h-screen pb-28 ${state.volunteer.largeTextMode ? 'large-text-mode' : ''}`}>
      <PetalBurstCanvas trigger={burst} />

      {/* ชั้นเต็มจอเปิดอยู่: ทั้งหน้าข้างหลังกดไม่ได้ โฟกัสไม่ได้ */}
      <div inert={layer !== null || feedback.start !== null}>
      {/* RBK 4U Sky HUD Sticky Header (mobile-optimized 360-390px: Bell + ก+ + Menu) */}
      <header className="chrome-head sticky top-0 z-30 bg-gradient-to-b from-[#38BDF8] to-rbk-sky border-b-2 border-[#172033] shadow-[0_3px_0_rgba(23,32,51,0.12)]">
        <div
          ref={headerRef}
          className="relative max-w-md mx-auto px-3 py-2.5 flex items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <HoldDoor onOpen={onAdmin} className="shrink-0">
              <AvatarBadge
                avatarUrl={state.volunteer.avatarUrl}
                avatarEmoji={state.volunteer.avatarEmoji}
                name={state.volunteer.displayName}
                sizeClass="w-10 h-10 text-lg shrink-0"
                rankTier={state.rank.tierKey}
                avatarFrame={avatarFrame}
              />
            </HoldDoor>
            <div className="min-w-0 flex-1">
              <div className="chrome-name font-display text-[0.9375rem] leading-snug font-extrabold text-ink truncate">
                {state.volunteer.displayName}
              </div>
              {/* ช่องแต้มแบบเกม: ตราแรงค์ | ดาว + ดวงบุญ (ตัวเลขเด้งตอนดวงบุญบินเข้า) */}
              <div className="chrome-pill mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full bg-white/95 border border-ink/25 pl-0.5 pr-2 py-px text-[0.75rem] font-bold text-ink shadow-[0_1px_0_rgba(23,32,51,0.2)]">
                <RankEmblem tierKey={state.rank.tierKey} className="w-4 h-4 shrink-0" />
                {/* จอแคบมาก (< 360px) เหลือตราแรงค์ ไม่ตัดชื่อแรงค์เป็น "B…" */}
                <span className="hidden min-[360px]:inline truncate">{state.rank.titleEn}</span>
                <i aria-hidden="true" className="hidden min-[360px]:block h-3 w-px shrink-0 bg-ink/20" />
                <span
                  ref={pointsTargetRef}
                  key={counterBump}
                  className={`inline-flex shrink-0 items-center gap-0.5 font-num font-extrabold ${counterBump ? 'animate-counter-bump' : ''}`}
                >
                  <MeritStar />
                  {(meritFly ? shownPoints ?? meritFly.from : shownPoints ?? state.rank.points).toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Notification Bell */}
            <button
              type="button"
              aria-label="การแจ้งเตือน"
              aria-expanded={notifOpen}
              onClick={() => {
                const next = !notifOpen;
                setNotifOpen(next);
                setMenuOpen(false);
                if (next) void loadNotifications(state.volunteer.id);
              }}
              className={`chrome-btn relative min-w-11 min-[360px]:min-w-12 min-h-12 flex items-center justify-center rounded-xl border-2 border-[#172033] shadow-[0_2px_0_#172033] active:translate-y-0.5 cursor-pointer transition-colors ${
                notifOpen ? 'bg-amber-100 text-[#172033]' : 'bg-white/95 text-[#172033] hover:bg-amber-50'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E42422] border-2 border-white text-white text-[0.75rem] font-num font-extrabold flex items-center justify-center leading-none">
                  {unreadNotifs > 9 ? '9+' : unreadNotifs}
                </span>
              )}
            </button>

            {/* Senior-friendly large text toggle (1-tap) */}
            <button
              type="button"
              aria-label="สลับโหมดอักษรใหญ่"
              aria-pressed={state.volunteer.largeTextMode}
              onClick={handleToggleLargeText}
              title="สลับโหมดอักษรใหญ่สำหรับผู้สูงอายุ"
              className={`chrome-btn min-w-11 min-[360px]:min-w-12 min-h-12 px-1.5 rounded-xl border-2 border-[#172033] shadow-[0_2px_0_#172033] text-xs font-extrabold transition-transform duration-100 active:translate-y-0.5 cursor-pointer ${
                state.volunteer.largeTextMode
                  ? 'bg-[#172033] text-white'
                  : 'bg-white text-[#2B3BBA] hover:bg-sky-50'
              }`}
            >
              ก+
            </button>

            {/* Compact Menu (Sound / Admin / Sign Out) */}
            <button
              type="button"
              aria-label={feedback.fresh ? 'เมนูเพิ่มเติม มีคำตอบใหม่จากทีมงาน' : 'เมนูเพิ่มเติม'}
              data-feedback-home
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((o) => !o);
                setNotifOpen(false);
              }}
              className={`chrome-btn relative min-w-11 min-[360px]:min-w-12 min-h-12 flex items-center justify-center rounded-xl border-2 border-[#172033] shadow-[0_2px_0_#172033] active:translate-y-0.5 cursor-pointer transition-colors ${
                menuOpen
                  ? 'bg-[#172033] text-[#FCBD1E]'
                  : 'bg-white/95 text-[#172033] hover:bg-sky-50'
              }`}
            >
              <Menu className="w-4 h-4" />
              {feedback.fresh && (
                <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-rbk-jade border-2 border-ink" />
              )}
            </button>
          </div>

          {/* Notification Dropdown (anchored to header so it never overflows left on 360px) */}
          {notifOpen && (
            <div className="absolute left-3 right-3 sm:left-auto sm:w-[320px] top-full mt-2 z-50 rounded-2xl bg-white border-2 border-[#172033] shadow-[0_6px_0_rgba(23,32,51,0.18)] overflow-hidden animate-pop">
              <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#FFFBEB] to-[#F0F9FF] border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#172033]">
                  🔔 แจ้งเตือนความปลื้ม
                </span>
                {unreadNotifs > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="text-[0.75rem] font-extrabold text-[#2B3BBA] hover:underline cursor-pointer"
                  >
                    อ่านทั้งหมด
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#64748B]">
                    ยังไม่มีการแจ้งเตือนใหม่
                  </div>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleOpenNotification(item)}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-sky-50 transition-colors cursor-pointer ${
                        item.isRead ? 'bg-white' : 'bg-amber-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#172033] truncate">
                          {item.kind === 'tag' ? '🏷️' : '💬'} {item.actorName}{' '}
                          {item.kind === 'tag' ? 'แท็กถึงคุณ' : 'ตอบกลับโพสต์'}
                        </span>
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-[#E42422] shrink-0" />
                        )}
                      </div>
                      <p className="text-[0.75rem] text-[#475569] mt-0.5 line-clamp-2">
                        “{item.previewText}”
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Compact HUD Menu Dropdown */}
          {menuOpen && (
            <div className="absolute right-3 top-full mt-2 z-50 w-[232px] rounded-2xl bg-white border-2 border-[#172033] shadow-[0_6px_0_rgba(23,32,51,0.18)] overflow-hidden animate-pop">
              <div className="px-3.5 py-2 bg-gradient-to-r from-[#FFFBEB] to-[#F0F9FF] border-b border-slate-200">
                <span className="text-[0.75rem] font-extrabold text-[#525D73]">
                  การตั้งค่า & บัญชี
                </span>
              </div>
              <div className="p-1.5 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setTeachingOpen(true);
                  }}
                  className="w-full min-h-12 flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-sm font-extrabold text-ink hover:bg-sky-50 active:scale-[0.99] cursor-pointer"
                >
                  <ScrollText className="w-4 h-4 shrink-0 text-rbk-sky-deep" />
                  <span>คำสอนหลวงปู่</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    feedback.open(feedback.fresh ? 'mine' : 'new');
                  }}
                  className="w-full min-h-12 flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-sm font-extrabold text-ink hover:bg-sky-50 active:scale-[0.99] cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4 shrink-0 text-rbk-sky-deep" />
                  <span className="min-w-0 flex-1">
                    แจ้งเรื่อง / เสนอแนะ
                    {feedback.fresh && <span className="block text-xs font-bold text-rbk-jade-ink">ทีมงานตอบแล้ว</span>}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs font-extrabold text-[#172033] hover:bg-sky-50 active:scale-[0.99] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    {muted ? (
                      <VolumeX className="w-4 h-4 text-[#64748B]" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-[#0284C7]" />
                    )}
                    <span>เสียงเอฟเฟกต์</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[0.75rem] font-extrabold border ${
                      muted
                        ? 'bg-slate-100 text-[#64748B] border-slate-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {muted ? 'ปิดอยู่' : 'เปิดอยู่'}
                  </span>
                </button>

                {isOrganiserDevice() && (
                  <button
                    type="button"
                    onClick={onAdmin}
                    className="w-full min-h-12 flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-sm font-extrabold text-ink hover:bg-sky-50 active:scale-[0.99] cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0 text-rbk-sky-deep" />
                    <span>หน้าผู้จัดงาน</span>
                  </button>
                )}

                <div className="my-0.5 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-xs font-extrabold text-[#E42422] hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>สลับบัญชี / ออกจากระบบ</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Full-Width Celebration Banner (Retro Bowl-inspired milestone sweep) */}
      {bannerText && (
        <div
          aria-live="polite"
          className="fixed inset-x-0 top-1/2 z-[75] pointer-events-none px-0"
        >
          <div className="w-full bg-gradient-to-r from-[#B45309] via-[#FDE047] to-[#B45309] border-y-4 border-[#172033] shadow-[0_8px_28px_rgba(252,189,30,0.55)] py-3 text-center animate-banner-sweep">
            <div className="font-display text-lg sm:text-xl font-extrabold tracking-wide text-[#172033] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
              ✨ {bannerText} ✨
            </div>
          </div>
        </div>
      )}

      {/* Wholesome Friendly Toast (Switch Sports-inspired slide-bounce) */}
      {toast && (
        <div className="fixed top-[72px] inset-x-0 z-[65] px-3.5 pointer-events-none">
          <div className="max-w-sm mx-auto rounded-2xl bg-gradient-to-r from-[#FFFDF8] via-[#FFFFFF] to-[#FFFBEB] text-[#172033] px-3.5 py-2.5 shadow-[0_5px_0_rgba(23,32,51,0.16)] border-2 border-[#172033] animate-toast-enter flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-b from-[#FDE047] to-[#FCBD1E] border-2 border-[#172033] flex items-center justify-center text-base shrink-0">
              <MeritStar label="" className="w-6 h-6" />
            </span>
            <span className="text-xs sm:text-sm font-extrabold leading-snug">{toast}</span>
          </div>
        </div>
      )}

      {court.state?.lab && (
        <div className="max-w-md mx-auto px-4 py-3">
          <Suspense fallback={null}>
            <LabBar
              day={court.labDay ?? court.state.openThrough}
              onDay={(day) => {
                setPickedDay(null);
                court.pickLabDay(day);
              }}
            />
          </Suspense>
        </div>
      )}

      {/* Main Content */}
      <main tabIndex={-1} className="max-w-md mx-auto px-4 pt-4 outline-none">
        {tab !== 'court' && state.announcement && (
          <div className="mb-4 empty:hidden"><AnnouncementBar item={state.announcement} dismissible /></div>
        )}
        <div key={tab} className="animate-tab-enter">
        <Suspense fallback={<TabLoading />}>
        {tab === 'map' && (
          <>
          <RouteMapView
            topCard={<>
              {courtOff ? null : court.state ? (
                <CourtBoundary label="ลองอีกครั้ง" onReset={retryCourt}>
                  <Suspense fallback={<CourtCardWaiting />}>
                    <CourtTodayCard state={court.state} onPlay={playLevel} onHub={() => openTab('court')} />
                  </Suspense>
                </CourtBoundary>
              ) : court.failed ? null : (
                <CourtCardWaiting />
              )}
              <TeachingStrip onOpen={() => setTeachingOpen(true)} />
            </>}
            stops={state.routeStops}
            volunteer={state.volunteer}
            rank={state.rank}
            recentBlessings={state.recentBlessings}
            muted={muted}
            onCheckin={handleCheckin}
            onUploadPhoto={handleUploadPhoto}
            onCompleteDailyMission={handleCompleteDailyMission}
            onCelebrateStep4={() => celebrate('', 'large')}
            onClaimMinigame={handleClaimMinigame}
            onOpenJoyBoard={() => {
              playChime('small', muted);
              setTab('joy');
            }}
          />
          {/* ภารกิจประจำวันอยู่ท้ายหน้านี้ */}
          <FeedbackLink onOpen={() => feedback.open('new')} />
          </>
        )}
        {/* ระหว่างเล่นลานเอาหน้านี้ออก กลับมาแล้วจุดใหม่จึงค่อยๆ ติดให้เห็น */}
        {tab === 'court' && courtOff && !layer && (
          <section aria-label="ลานแสง" className="court court-pause">
            <img src="/assets/game/lamp-stand-lit.webp" alt="" width={82} height={167} />
            <p role="status">{courtOff}</p>
            {myLights > 0 && <p>{whole(`แสงของคุณ ${myLights} ดวง`)}</p>}
            <button type="button" onClick={() => openTab('map')} className="rbk-btn rbk-btn-gold">
              ไปหน้าเส้นทาง
            </button>
          </section>
        )}
        {tab === 'court' && !courtOff && court.state && (!layer || layer.kind === 'deed') && (
          <CourtBoundary label="เปิดลานแสงอีกครั้ง" onReset={retryCourt}>
            {pledge && pledged && !pledgeKept && pledgeDue(pledge) && (
              <PledgeStrip
                deed={dayDef(pledge.day).deed}
                onDone={() => keepDeed(pledged.id)}
                onLater={() => setPledge({ ...pledge, quietOn: thaiDate() })}
              />
            )}
            <CourtHub
              state={court.state}
              volunteerId={state.volunteer.id}
              tier={state.rank.tierKey}
              largeText={largeText}
              sound={courtSound}
              day={courtDay}
              onDay={setPickedDay}
              onPlay={playLevel}
              onWalk={playWalk}
              onDeed={openDeed}
              deedDone={(day) => missionOf(day, dayDef(day).deedMission)?.status === 'completed'}
              onFinale={() => setLayer({ kind: 'finale' })}
            />
          </CourtBoundary>
        )}
        {tab === 'court' && !courtOff && !court.state && !court.failed && <TabLoading />}
        {tab === 'court' && !courtOff && court.failed && (
          <div role="alert" className="py-16 flex flex-col items-center gap-3 text-center">
            <p className="text-base font-bold text-ink">เปิดลานแสงไม่สำเร็จ ลองอีกครั้งนะครับ</p>
            <button type="button" onClick={() => void court.load()} className="rbk-btn rbk-btn-gold min-h-12 px-6 text-base">
              ลองใหม่
            </button>
          </div>
        )}
        {tab === 'missions' && (
          <>
            <MissionsView tracks={state.tracks} onCompleteMission={handleCompleteMission} />
            <FeedbackLink onOpen={() => feedback.open('new')} />
          </>
        )}
        {tab === 'card' && (
          <MeritCardView
            state={state}
            onUpdateAvatar={handleUpdateAvatar}
            selectedFrame={avatarFrame}
            onSelectFrame={handleSelectFrame}
            onGoToMap={() => setTab('map')}
          />
        )}
        {tab === 'leaderboard' && (
          <LeaderboardView
            volunteerId={state.volunteer.id}
            todayCheckedIn={state.routeStops.some((s) => s.unlockDate === state.todayDate && s.status === 'completed')}
            onGoToMap={() => setTab('map')}
          />
        )}
        {tab === 'joy' && (
          <JoyBoardView
            volunteer={state.volunteer}
            buddyDuo={state.buddyDuo}
            referral={state.referral}
            highlightPostId={focusPostId}
            onClearHighlight={() => setFocusPostId(null)}
            onPointsEarned={(msg) => {
              celebrate(msg, 'medium');
              void loadState(state.volunteer.id);
              void loadNotifications(state.volunteer.id);
            }}
            onUnreadChange={(count) => setUnreadNotifs(count)}
          />
        )}
        </Suspense>
        </div>
      </main>

      {/* Symmetric RBK 4U Bottom Navigation */}
      <nav className="chrome-nav fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t-2 border-[#CBD5E1] shadow-[0_-4px_16px_rgba(17,162,252,0.08)]">
        <div className="max-w-md mx-auto grid grid-cols-5 gap-1 px-2 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  playChime('small', muted);
                  if (item.key === 'court') setPickedDay(null);
                  openTab(item.key);
                }}
                aria-current={active ? 'page' : undefined}
                className={`chrome-tab w-full min-h-[54px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition-all cursor-pointer ${
                  active ? 'text-[#2B3BBA] font-extrabold' : 'text-[#525D73] font-semibold hover:text-[#172033]'
                }`}
              >
                {item.key === 'court' ? (
                  <span className="court-nav-slot"><span className={`court court-nav-lamp${active ? ' is-active' : ''}`}>
                    <img src="/assets/game/lamp-stand-lit.webp" alt="" width={204} height={416} draggable={false} />
                  </span></span>
                ) : (
                <span
                  className={`chrome-tab-icon relative w-9 h-8 rounded-xl flex items-center justify-center transition-all ${
                    active
                      ? 'bg-gradient-to-b from-[#38BDF8] to-[#11A2FC] text-ink border-2 border-[#172033] shadow-[0_2px_0_#172033] -translate-y-0.5'
                      : 'bg-[#F8F9FC] border border-[#CBD5E1] text-[#525D73]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#E42422] border-2 border-white" />
                  ) : null}
                </span>
                )}
                <span className="text-[0.75rem] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
      </div>

      {teachingOpen && (
        <Suspense fallback={null}>
          <RandomTeaching largeText={largeText} onClose={closeTeaching} />
        </Suspense>
      )}

      {layer && layer.kind !== 'deed' && court.state && (
        <CourtLayers
          layer={layer}
          volunteerId={state.volunteer.id}
          state={court.state}
          tier={state.rank.tierKey}
          sound={courtSound}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          largeText={largeText}
          onClose={closeLayer}
          onCleared={(res) => {
            court.addRecord(res.record);
            learn(res.features);
            if (res.queued) return;
            void refreshMerit();
            void court.flush();
          }}
          onPlay={playLevel}
          onWalk={playWalk}
          walkIdea={walkRef.current.idea}
          onFinale={() => setLayer({ kind: 'finale' })}
          onDeed={openDeed}
          onJoy={() => {
            closeLayer();
            openTab('joy');
          }}
        />
      )}

      {layer?.kind === 'deed' && !layer.all && deedMission && (
        <DeedSheet
          day={layer.day}
          mission={deedMission}
          promised={(pledge?.day === layer.day && pledge.order === layer.order) || (layer.order === dayDef(layer.day).deedMission && readPromises(state.volunteer.id).includes(layer.day))}
          onPromise={() => {
            setPledge({ day: layer.day, order: layer.order, at: Date.now() });
            if (volunteerId && layer.order === dayDef(layer.day).deedMission) keepPromise(volunteerId, layer.day);
            closeLayer();
            setToast('ตั้งใจไว้แล้ว ทำเสร็จเมื่อไรกลับมาจุดเส้นทองได้เลย');
            window.setTimeout(() => setToast(''), 4200);
          }}
          onDone={async () => {
            await keepDeed(deedMission.id);
            closeLayer();
          }}
          onAll={() => setLayer({ ...layer, all: true })}
          onClose={closeLayer}
        />
      )}

      {layer?.kind === 'deed' && layer.all && deedStop && (
        <DailyStopFlowModal
          key={deedStop.id}
          stop={deedStop}
          volunteer={state.volunteer}
          rank={state.rank}
          focusMission={layer.order}
          backTo={{ short: 'ลานแสง', long: 'กลับไปลานแสง' }}
          onClose={closeLayer}
          onCheckin={handleCheckin}
          onUploadPhoto={handleUploadPhoto}
          onCompleteDailyMission={handleCompleteDailyMission}
          onCelebrateStep4={() => celebrate('', 'large')}
        />
      )}

      {/* Juicy 2.5D Reward Modal — mounted last with z-[60] so it always sits on top */}
      {meritFly && (
        <MeritFlyLayer
          key={meritFly.id}
          amount={meritFly.amount}
          targetRef={pointsTargetRef}
          onArrive={() => {
            setCounterBump((n) => n + 1);
            countUpShownPoints(meritFly.from, meritFly.to);
          }}
          onDone={() => setMeritFly(null)}
        />
      )}

      {reward && (
        <RewardModal
          reward={reward}
          onPrimary={() => {
            const action = reward.primaryAction;
            setReward(null);
            if (action === 'card') {
              if (layer) closeLayer();
              openTab('card');
            }
          }}
          onClose={() => setReward(null)}
        />
      )}

      {feedbackSheet}
    </div>
  );
}
