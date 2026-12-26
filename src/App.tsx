import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Compass,
  LogOut,
  Menu,
  MessageCircleHeart,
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
import type { GameStateResponse, JoyNotificationItem } from './types';
import { AvatarBadge } from './components/AvatarBadge';
import { OnboardingView } from './components/OnboardingView';
import { AppLoadingScreen } from './components/AppLoadingScreen';
import { PetalBurstCanvas, type BurstTrigger } from './components/PetalBurstCanvas';
import { RankEmblem } from './components/RankEmblem';
import { MeritStar } from './components/MeritStar';
import { MeritFlyLayer } from './components/MeritFlyLayer';
import { RewardModal, type RewardCelebration } from './components/RewardModal';
import { RouteMapView } from './components/RouteMapView';
import { LAST_TIER_KEY } from './components/rankBears';

// แท็บที่ไม่ได้เปิดตอนเข้าแอปโหลดแยกเมื่อกดเข้า (ลดขนาดไฟล์แรกบนเน็ตหน้างาน)
const AdminView = lazy(() => import('./components/AdminView').then((m) => ({ default: m.AdminView })));
const JoyBoardView = lazy(() => import('./components/JoyBoardView').then((m) => ({ default: m.JoyBoardView })));
const LeaderboardView = lazy(() =>
  import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView })),
);
const MeritCardView = lazy(() => import('./components/MeritCardView').then((m) => ({ default: m.MeritCardView })));
const MissionsView = lazy(() => import('./components/MissionsView').then((m) => ({ default: m.MissionsView })));
const TeachingsView = lazy(() => import('./components/TeachingsView').then((m) => ({ default: m.TeachingsView })));

function TabLoading() {
  return (
    <div role="status" aria-live="polite" className="py-16 flex flex-col items-center gap-2 text-sm font-bold text-ink-soft">
      <img src="/assets/game/merit-star.webp" alt="" aria-hidden="true" className="w-9 h-9 animate-star-spin" />
      กำลังโหลด...
    </div>
  );
}

type TabKey = 'map' | 'missions' | 'card' | 'leaderboard' | 'joy' | 'teachings' | 'admin';

const STORAGE_KEY = 'dhammayatra_volunteer_id';

export function App() {
  const [volunteerId, setVolunteerId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      return 'seed-v1';
    }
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
      t === 'missions' ||
      t === 'card' ||
      t === 'leaderboard' ||
      t === 'joy' ||
      t === 'teachings' ||
      t === 'admin'
    ) {
      return t;
    }
    return 'map';
  });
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
    if (reward || meritFly || pendingGainRef.current <= 0 || currentPoints === null) return;
    const amount = pendingGainRef.current;
    pendingGainRef.current = 0;
    setMeritFly({ id: Date.now(), amount, from: currentPoints - amount, to: currentPoints });
  }, [reward, meritFly, currentPoints]);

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

  function handleEntered(id: string) {
    localStorage.setItem(STORAGE_KEY, id);
    setVolunteerId(id);
    playChime('small', muted);
  }

  function handleSignOut() {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LAST_TIER_KEY);
    setVolunteerId(null);
    setState(null);
    setNotifications([]);
    setUnreadNotifs(0);
    setNotifOpen(false);
    setMenuOpen(false);
    setReward(null);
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
    const rankedUp = Boolean(nextState && nextState.rank.tierKey !== prevTier);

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
                ? `STREAK ${res.streakMilestone} วัน!`
                : 'เช็กอินสำเร็จ',
            tagTone: res.streakBonusPoints && res.streakBonusPoints > 0 ? 'gold' : 'emerald',
            title: res.landmarkName,
            points: res.earnedPoints,
            iconEmoji: res.streakBonusPoints && res.streakBonusPoints > 0 ? '🔥' : '🧭',
            highlights: [
              'บันทึกการมาถึงจุดธรรมยาตราเรียบร้อย',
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
    const rankedUp = Boolean(nextState && nextState.rank.tierKey !== prevTier);

    // ภารกิจแต่ละข้อ: ข้อความสั้นด้านบน + กลีบดอกไม้ ไม่เปิดป๊อปอัปซ้อนบนหน้าต่างของวัน
    // ป๊อปอัปใหญ่เก็บไว้ตอนเลื่อนยศ ส่วนทำครบทั้งวันหน้าต่างของวันจะพาไปการ์ดสรุปเอง
    if (!rankedUp) {
      const dayStop = nextState?.routeStops.find((s) => s.dailyMissions.some((m) => m.id === dailyMissionId));
      const progress = dayStop ? ` (${dayStop.dailyMissionsCompletedCount}/${dayStop.dailyMissionsTotalCount})` : '';
      celebrate(
        `${res.isBoss ? '👑 ' : ''}+${res.earnedPoints} ดวงบุญ · พิชิต "${res.missionTitle}" แล้ว${progress}`,
        'medium',
      );
      return;
    }

    showRewardModal(
      {
        tagLabel: rankedUp ? 'เลื่อนยศใหม่!' : res.isBoss ? 'BOSS MISSION' : 'ภารกิจประจำวัน',
        tagTone: rankedUp || res.isBoss ? 'gold' : 'sky',
        title:
          rankedUp && nextState
            ? `${nextState.rank.titleEn} · ${nextState.rank.title}`
            : res.missionTitle,
        points: res.earnedPoints,
        iconEmoji: res.isBoss ? '👑' : '✨',
        rankTier: rankedUp && nextState ? nextState.rank.tierKey : undefined,
        highlights: [
          `พิชิตภารกิจ "${res.missionTitle}" สำเร็จ`,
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
        tagLabel: rankedUp ? 'เลื่อนยศใหม่!' : res.isBoss ? 'BOSS MISSION' : 'ภารกิจสำเร็จ',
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

  if (!volunteerId) {
    return <OnboardingView onEntered={handleEntered} />;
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
    return <OnboardingView onEntered={handleEntered} />;
  }

  const navItems: Array<{ key: TabKey; label: string; icon: typeof Compass; badge?: number }> = [
    { key: 'map', label: 'เส้นทาง', icon: Compass },
    { key: 'card', label: 'การ์ดบุญ', icon: Award },
    { key: 'leaderboard', label: 'แข่งขัน', icon: Trophy },
    { key: 'joy', label: 'ความปลื้ม', icon: MessageCircleHeart, badge: unreadNotifs },
    { key: 'teachings', label: 'คำสอน', icon: ScrollText },
  ];

  return (
    <div className={`min-h-screen pb-28 ${state.volunteer.largeTextMode ? 'large-text-mode' : ''}`}>
      <PetalBurstCanvas trigger={burst} />

      {/* RBK 4U Sky HUD Sticky Header (mobile-optimized 360-390px: Bell + ก+ + Menu) */}
      <header className="sticky top-0 z-30 bg-gradient-to-b from-[#38BDF8] to-rbk-sky border-b-2 border-[#172033] shadow-[0_3px_0_rgba(23,32,51,0.12)]">
        <div
          ref={headerRef}
          className="relative max-w-md mx-auto px-3 py-2.5 flex items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <AvatarBadge
              avatarUrl={state.volunteer.avatarUrl}
              avatarEmoji={state.volunteer.avatarEmoji}
              name={state.volunteer.displayName}
              sizeClass="w-10 h-10 text-lg shrink-0"
              rankTier={state.rank.tierKey}
              avatarFrame={avatarFrame}
            />
            <div className="min-w-0 flex-1">
              <div className="font-display text-[15px] leading-tight font-extrabold text-ink truncate">
                {state.volunteer.displayName}
              </div>
              {/* ช่องแต้มแบบเกม: ตราแรงค์ | ดาว + ดวงบุญ (ตัวเลขเด้งตอนดวงบุญบินเข้า) */}
              <div className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full bg-white/95 border border-ink/25 pl-0.5 pr-2 py-px text-[11px] font-bold text-ink shadow-[0_1px_0_rgba(23,32,51,0.2)]">
                <RankEmblem tierKey={state.rank.tierKey} className="w-4 h-4 shrink-0" />
                {/* จอแคบมาก (< 360px) เหลือตราแรงค์ ไม่ตัดชื่อแรงค์เป็น "B…" */}
                <span className="hidden min-[360px]:inline truncate">{state.rank.titleEn}</span>
                <span aria-hidden="true" className="hidden min-[360px]:block h-3 w-px shrink-0 bg-ink/20" />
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
              className={`relative min-w-11 min-h-11 flex items-center justify-center rounded-xl border-2 border-[#172033] shadow-[0_2px_0_#172033] active:translate-y-0.5 cursor-pointer transition-colors ${
                notifOpen ? 'bg-amber-100 text-[#172033]' : 'bg-white/95 text-[#172033] hover:bg-amber-50'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E42422] border-2 border-white text-white text-[10px] font-num font-extrabold flex items-center justify-center leading-none">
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
              className={`min-w-11 min-h-11 px-1.5 rounded-xl border-2 border-[#172033] shadow-[0_2px_0_#172033] text-xs font-extrabold transition-transform duration-100 active:translate-y-0.5 cursor-pointer ${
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
              aria-label="เมนูเพิ่มเติม"
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((o) => !o);
                setNotifOpen(false);
              }}
              className={`relative min-w-11 min-h-11 flex items-center justify-center rounded-xl border-2 border-[#172033] shadow-[0_2px_0_#172033] active:translate-y-0.5 cursor-pointer transition-colors ${
                tab === 'admin' || menuOpen
                  ? 'bg-[#172033] text-[#FCBD1E]'
                  : 'bg-white/95 text-[#172033] hover:bg-sky-50'
              }`}
            >
              <Menu className="w-4 h-4" />
              {tab === 'admin' && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#FCBD1E] border-2 border-[#172033]" />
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
                    className="text-[11px] font-extrabold text-[#2B3BBA] hover:underline cursor-pointer"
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
                      <p className="text-[11px] text-[#475569] mt-0.5 line-clamp-2">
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
                <span className="text-[11px] font-extrabold text-[#525D73]">
                  การตั้งค่า & บัญชี
                </span>
              </div>
              <div className="p-1.5 flex flex-col gap-1">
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
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      muted
                        ? 'bg-slate-100 text-[#64748B] border-slate-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {muted ? 'ปิดอยู่' : 'เปิดอยู่'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playChime('small', muted);
                    setTab('admin');
                    setMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs font-extrabold cursor-pointer transition-colors ${
                    tab === 'admin'
                      ? 'bg-[#172033] text-[#FCBD1E]'
                      : 'text-[#172033] hover:bg-sky-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>หน้าผู้จัดงาน (Admin)</span>
                  </span>
                  {tab === 'admin' && (
                    <span className="text-[10px] font-extrabold opacity-90">เปิดอยู่</span>
                  )}
                </button>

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

      {/* Main Content */}
      <main className="max-w-md mx-auto px-4 pt-4">
        <div key={tab} className="animate-tab-enter">
        <Suspense fallback={<TabLoading />}>
        {tab === 'map' && (
          <RouteMapView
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
        )}
        {tab === 'missions' && (
          <MissionsView tracks={state.tracks} onCompleteMission={handleCompleteMission} />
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
        {/* mode="text" = กลับไปใช้คำสอนแบบตัวหนังสือ */}
        {tab === 'teachings' && <TeachingsView mode="image" />}
        {tab === 'admin' && <AdminView onDataChanged={() => void loadState(state.volunteer.id)} />}
        </Suspense>
        </div>
      </main>

      {/* Symmetric RBK 4U Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t-2 border-[#CBD5E1] shadow-[0_-4px_16px_rgba(17,162,252,0.08)]">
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
                  setTab(item.key);
                }}
                className={`w-full min-h-[54px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition-all cursor-pointer ${
                  active ? 'text-[#2B3BBA] font-extrabold' : 'text-[#525D73] font-semibold hover:text-[#172033]'
                }`}
              >
                <span
                  className={`relative w-9 h-8 rounded-xl flex items-center justify-center transition-all ${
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
                <span className="text-[11px] leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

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
              setTab('card');
            }
          }}
          onClose={() => setReward(null)}
        />
      )}
    </div>
  );
}
