/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Crown, Loader2, Play, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { fetchMinigameLeaderboard, type MinigameLeaderEntry } from '../lib/api';
import { MINIGAMES, type MinigameId } from '../lib/minigames';
import { playComboChime } from '../lib/sound';
import { MeritStar } from './MeritStar';
import { LampField } from './minigames/LampField';
import { MarigoldField } from './minigames/MarigoldField';
import type { MinigameFieldProps, MinigameHit } from './minigames/fieldTypes';

interface PopEffect {
  id: number;
  x: number;
  y: number;
  label: string;
  special: boolean;
  tier: 0 | 1 | 2 | 3;
}

interface Flyer {
  id: number;
  x: number; // px inside the modal box
  y: number;
  dx: number;
  dy: number;
  src: string;
}

const ASSET = '/assets/game';
const FIELDS: Record<MinigameId, ComponentType<MinigameFieldProps>> = {
  marigold: MarigoldField,
  lamps: LampField,
};

/** Combo tiers: 5 / 10 / 20 taps in a row get a bigger visual response. */
function comboTier(combo: number): 0 | 1 | 2 | 3 {
  if (combo >= 20) return 3;
  if (combo >= 10) return 2;
  if (combo >= 5) return 1;
  return 0;
}

interface MiniGameModalProps {
  game: MinigameId;
  volunteerId: string;
  muted: boolean;
  onClose: () => void;
  onClaimReward: (result: { score: number; maxCombo: number }) => Promise<{
    earnedPoints: number;
    alreadyClaimed: boolean;
    isNewDailyBest: boolean;
    isNewGlobalDailyBest: boolean;
    todayLeader: MinigameLeaderEntry | null;
    myTodayBest: { score: number; maxCombo: number } | null;
  }>;
}

const GAME_DURATION_SEC = 30;

/** โครงกลางของมินิเกมทุกช่วง: เวลา คะแนน คอมโบ หน้าเริ่ม หน้าจบ และโบนัสรายวัน (สนามเล่นอยู่ใน minigames/) */
export function MiniGameModal({
  game,
  volunteerId,
  muted,
  onClose,
  onClaimReward,
}: MiniGameModalProps) {
  const info = MINIGAMES[game];
  const Field = FIELDS[game];
  const [phase, setPhase] = useState<'ready' | 'countdown' | 'playing' | 'done'>('ready');
  const [countdown, setCountdown] = useState(3);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION_SEC);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(info.bestScoreKey) || 0);
    } catch {
      return 0;
    }
  });
  const [todayLeader, setTodayLeader] = useState<MinigameLeaderEntry | null>(null);
  const [myTodayBest, setMyTodayBest] = useState<{ score: number; maxCombo: number } | null>(null);
  const [pops, setPops] = useState<PopEffect[]>([]);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [bestBefore, setBestBefore] = useState(0);
  const [shownScore, setShownScore] = useState(0);
  const [rewardStatus, setRewardStatus] = useState<{
    loading: boolean;
    earnedPoints: number;
    alreadyClaimed: boolean;
    isNewDailyBest?: boolean;
    isNewGlobalDailyBest?: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetchMinigameLeaderboard(volunteerId)
      .then((res) => {
        if (!active) return;
        setTodayLeader(res.todayLeader);
        setMyTodayBest(res.myTodayBest);
      })
      .catch(() => {
        // Ignore leaderboard load failure
      });
    return () => {
      active = false;
    };
  }, [volunteerId]);

  const nextIdRef = useRef(1);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const startTimeRef = useRef(0);
  const finishedRef = useRef(false);
  const onClaimRewardRef = useRef(onClaimReward);
  onClaimRewardRef.current = onClaimReward;
  const boxRef = useRef<HTMLDivElement>(null);
  const scoreBoxRef = useRef<HTMLDivElement>(null);

  function startGame() {
    scoreRef.current = 0;
    comboRef.current = 0;
    maxComboRef.current = 0;
    finishedRef.current = false;
    startTimeRef.current = performance.now();
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setTimeLeft(GAME_DURATION_SEC);
    setPops([]);
    setFlyers([]);
    setBestBefore(bestScore);
    setRewardStatus(null);
    setCountdown(3);
    setPhase('countdown');
  }

  // นับ 3-2-1 ก่อนเริ่ม ให้ผู้เล่นตั้งตัว (นาฬิกา 30 วินาทีเริ่มเดินหลังนับจบ)
  useEffect(() => {
    if (phase !== 'countdown') return;
    const t = window.setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
      } else {
        startTimeRef.current = performance.now();
        setPhase('playing');
      }
    }, 700);
    return () => window.clearTimeout(t);
  }, [phase, countdown]);

  // หน้าจบเกม: นับคะแนนขึ้นจาก 0 ราว 0.7 วินาที (ลดการเคลื่อนไหว = โชว์ทันที)
  useEffect(() => {
    if (phase !== 'done') return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || score <= 0) {
      setShownScore(score);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 700);
      setShownScore(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    setShownScore(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, score]);

  useEffect(() => {
    if (phase !== 'playing') return;

    let rafId = 0;

    function finishRound() {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setPhase('done');
      const finalScore = scoreRef.current;
      const finalMaxCombo = maxComboRef.current;
      // แตะไม่ได้เลย: ไม่มีรางวัล ไม่ส่งคะแนน แค่ชวนลองใหม่
      if (finalScore === 0) return;

      setBestScore((prev) => {
        const nextBest = Math.max(prev, finalScore);
        try {
          localStorage.setItem(info.bestScoreKey, String(nextBest));
        } catch {
          // Ignore storage error
        }
        return nextBest;
      });

      setRewardStatus({ loading: true, earnedPoints: 0, alreadyClaimed: false });
      void onClaimRewardRef.current({ score: finalScore, maxCombo: finalMaxCombo })
        .then((res) => {
          setTodayLeader(res.todayLeader);
          setMyTodayBest(res.myTodayBest);
          setRewardStatus({
            loading: false,
            earnedPoints: res.earnedPoints,
            alreadyClaimed: res.alreadyClaimed,
            isNewDailyBest: res.isNewDailyBest,
            isNewGlobalDailyBest: res.isNewGlobalDailyBest,
          });
        })
        .catch(() => {
          setRewardStatus({ loading: false, earnedPoints: 0, alreadyClaimed: true });
        });
    }

    function tick(now: number) {
      const elapsed = (now - startTimeRef.current) / 1000;
      const remaining = Math.max(0, GAME_DURATION_SEC - elapsed);
      setTimeLeft(Math.ceil(remaining));

      if (remaining <= 0) {
        finishRound();
        return;
      }

      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, info.bestScoreKey]);

  function addPop(pop: Omit<PopEffect, 'id'>) {
    const popId = nextIdRef.current++;
    setPops((prev) => [...prev.slice(-8), { id: popId, ...pop }]);
    window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== popId));
    }, 720);
  }

  function handleMiss() {
    if (comboRef.current === 0) return;
    comboRef.current = 0;
    setCombo(0);
  }

  function handleBonus({ x, y, points }: { x: number; y: number; points: number }) {
    if (finishedRef.current) return;
    scoreRef.current += points;
    setScore(scoreRef.current);
    addPop({ x, y, label: `+${points}`, special: true, tier: 3 });
  }

  function handleHit({ x: hitX, y: hitY, el, points, special, flySrc }: MinigameHit) {
    if (finishedRef.current) return;
    const nextCombo = comboRef.current + 1;
    comboRef.current = nextCombo;
    setCombo(nextCombo);
    if (nextCombo > maxComboRef.current) {
      maxComboRef.current = nextCombo;
      setMaxCombo(nextCombo);
    }

    const comboBonus = nextCombo >= 5 ? 1 : 0;
    const gained = points + comboBonus;
    scoreRef.current += gained;
    setScore(scoreRef.current);

    playComboChime(nextCombo, special, muted);

    addPop({
      x: hitX,
      y: hitY,
      label: `+${gained}${nextCombo >= 3 ? ` · x${nextCombo}` : ''}`,
      special,
      tier: comboTier(nextCombo),
    });

    // A small petal flies from the tapped item into the score box.
    const box = boxRef.current?.getBoundingClientRect();
    const target = scoreBoxRef.current?.getBoundingClientRect();
    const from = el.getBoundingClientRect();
    if (box && target) {
      const x = from.left + from.width / 2 - box.left;
      const y = from.top + from.height / 2 - box.top;
      const flyId = nextIdRef.current++;
      setFlyers((prev) => [
        ...prev.slice(-6),
        {
          id: flyId,
          x,
          y,
          dx: target.left + target.width / 2 - box.left - x,
          dy: target.top + target.height / 2 - box.top - y,
          src: flySrc,
        },
      ]);
      window.setTimeout(() => {
        setFlyers((prev) => prev.filter((f) => f.id !== flyId));
      }, 580);
    }
  }

  return (
    <div className="fixed inset-0 z-[55] bg-[#172033]/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3">
      <div ref={boxRef} className="relative w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#1E293B] via-[#172033] to-[#0F172A] border-2 border-[#FDE047] shadow-[0_8px_0_rgba(15,23,42,0.9)] overflow-hidden animate-pop">
        {/* Top Bar */}
        <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-4 pb-2.5">
          <div>
            <div className="font-display text-base font-extrabold text-[#FFFBEB] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#FDE047]" />
              {info.title}
            </div>
            <div className="text-[0.75rem] font-semibold text-amber-200/90">
              จบ 30 วินาที รับโบนัส +20<MeritStar /> วันละ 1 ครั้ง
            </div>
          </div>
          <button
            type="button"
            aria-label="ปิดมินิเกม"
            onClick={onClose}
            className="w-11 h-11 -mr-1.5 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 border border-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FDE047]/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live HUD Strip (ซ่อนตอนหน้าเริ่มและหน้าจบ ซึ่งมีคะแนนตัวใหญ่ของตัวเองแล้ว) */}
        {(phase === 'countdown' || phase === 'playing') && (
        <div className="px-4 pb-2.5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/10 border border-white/15 py-1.5">
            <div className="text-[0.75rem] text-slate-300 font-bold">เวลา</div>
            <div
              className={`font-num text-sm font-extrabold ${
                timeLeft <= 5 && phase === 'playing' ? 'text-[#FB7185]' : 'text-[#FDE047]'
              }`}
            >
              {timeLeft} วิ
            </div>
          </div>
          <div ref={scoreBoxRef} className="rounded-xl bg-white/10 border border-white/15 py-1.5">
            <div className="text-[0.75rem] text-slate-300 font-bold">คะแนน</div>
            <div key={score} className={`font-num text-sm font-extrabold text-white ${score > 0 ? 'mg-bump' : ''}`}>
              {score}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 py-1.5">
            <div className="text-[0.75rem] text-slate-300 font-bold">คอมโบ</div>
            <div
              key={comboTier(combo)}
              className={`font-num text-sm font-extrabold ${
                comboTier(combo) >= 2 ? 'text-[#FDE047]' : 'text-emerald-300'
              } ${comboTier(combo) > 0 ? 'mg-bump' : ''}`}
            >
              {combo > 0 ? `x${combo}` : '-'}
            </div>
          </div>
        </div>
        )}

        {/* Interactive Play Area */}
        <div
          className={`relative mx-4 mb-4 ${phase === 'ready' ? 'h-[386px]' : phase === 'done' ? 'min-h-[386px]' : 'h-[330px]'} rounded-2xl border-2 border-amber-300/40 bg-[#1E293B] bg-cover bg-center overflow-hidden select-none touch-manipulation`}
          style={{ backgroundImage: `url(${ASSET}/minigame-bg.webp)` }}
        >
          {/* Dim the sky on ready/done so text stays readable */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 transition-colors duration-300 ${
              phase === 'playing' ? 'bg-[#0F172A]/10' : 'bg-[#0F172A]/70'
            }`}
          />

          {phase === 'ready' && (
            <div className="relative z-10 h-full flex flex-col items-center justify-center gap-3.5 px-5 text-center">
              <div className="font-display text-lg min-[360px]:text-xl font-extrabold leading-tight text-balance text-[#FFFBEB]">
                {info.readyTitle}
              </div>

              {/* วิธีได้คะแนน: การ์ดของ 2 ชิ้นแทนประโยคยาว */}
              <ul className="grid w-full grid-cols-2 gap-2.5" aria-label="วิธีได้คะแนน">
                {info.howTo.map((it) => (
                  <li
                    key={it.name}
                    className="relative flex flex-col items-center rounded-2xl border-2 border-amber-300/50 bg-[#0F172A]/60 px-2 pt-3 pb-2"
                  >
                    <span className="absolute -top-2.5 right-2 rounded-full border-2 border-ink bg-rbk-gold px-2 font-num text-sm font-extrabold text-ink shadow-[0_2px_0_var(--rbk-ink)]">
                      {it.pts}
                    </span>
                    <span className="relative flex h-[60px] w-[60px] items-center justify-center" aria-hidden="true">
                      <span className="absolute inset-1 rounded-full bg-amber-300/30 blur-md" />
                      {it.srcs.map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt=""
                          width={it.w}
                          height={it.h}
                          className={`relative shrink-0 ${it.anim} drop-shadow-[0_0_12px_rgba(253,224,71,0.9)]`}
                        />
                      ))}
                    </span>
                    <span className="mt-1 text-xs font-extrabold text-[#FFFBEB]">{it.name}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs font-semibold leading-snug text-slate-200">
                แตะติดกัน 5 ครั้งขึ้นไปเป็นคอมโบ ได้เพิ่มอีก <strong className="font-num text-amber-200">+1</strong> ทุกครั้ง
              </p>

              {(todayLeader || myTodayBest || bestScore > 0) && (
                <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
                  {todayLeader && (
                    <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-300/60 bg-amber-400/20 px-3 py-1 text-[0.75rem] font-bold text-amber-100">
                      <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                      <span className="truncate">
                        สถิติวันนี้ <strong className="font-num text-[#FDE047]">{todayLeader.score}</strong> · {todayLeader.displayName}
                      </span>
                    </span>
                  )}
                  {(myTodayBest || bestScore > 0) && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[0.75rem] font-bold text-slate-100">
                      <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      ของฉัน <span className="font-num">{myTodayBest ? myTodayBest.score : bestScore}</span>
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={startGame}
                className="rbk-btn rbk-btn-gold mt-0.5 w-full max-w-[260px] py-3 font-display text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FDE047]/60"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>เริ่มเล่น</span>
              </button>
            </div>
          )}

          {phase === 'countdown' && (
            <div className="relative z-10 flex h-full items-center justify-center" role="status" aria-live="assertive">
              <span
                key={countdown}
                className="mg-count font-display text-[96px] font-extrabold leading-none text-[#FDE047] drop-shadow-[0_4px_0_#B45309]"
              >
                {countdown}
              </span>
            </div>
          )}

          {phase === 'playing' && (
            <>
              <Field onHit={handleHit} onMiss={handleMiss} onBonus={handleBonus} />
              {comboTier(combo) >= 2 && <div aria-hidden="true" className="mg-fever pointer-events-none absolute inset-0 z-10 rounded-[inherit]" />}

              {pops.map((p) => {
                const big = p.special || p.tier >= 2;
                const burstPx = big ? 120 + p.tier * 14 : 64 + p.tier * 10;
                return (
                  <span key={p.id} aria-hidden="true">
                    <img
                      src={`${ASSET}/${big ? 'collect-burst-big' : 'collect-burst'}.webp`}
                      alt=""
                      className="mg-burst pointer-events-none absolute"
                      style={{ left: `${p.x}%`, top: `${p.y}%`, width: burstPx, height: burstPx }}
                    />
                    <span
                      style={{ left: `${p.x}%`, top: `${p.y}%` }}
                      className={`mg-pop pointer-events-none absolute rounded-full bg-[#172033]/85 px-2 py-0.5 font-num font-extrabold whitespace-nowrap ${
                        p.tier >= 3 ? 'text-xl' : p.tier >= 2 ? 'text-base' : p.tier >= 1 ? 'text-sm' : 'text-xs'
                      } ${p.special || p.tier >= 2 ? 'text-[#FDE047]' : 'text-white'}`}
                    >
                      {p.label}
                    </span>
                  </span>
                );
              })}
            </>
          )}

          {phase === 'done' && score === 0 && (
            <div className="relative z-10 flex min-h-[386px] flex-col items-center justify-center gap-4 px-5 py-5 text-center">
              <img src={info.doneSrc} alt="" width={info.doneW} height={info.doneH} />
              <div role="status" aria-live="polite">
                <p className="font-display text-2xl font-extrabold text-white">ลองอีกครั้งนะ</p>
                <p className="mt-1 text-sm font-semibold text-rbk-sky-soft">ค่อย ๆ แตะได้เลยครับ</p>
              </div>
              <div className="flex w-full max-w-[260px] flex-col gap-2.5 pt-1">
                <button type="button" onClick={startGame} className="rbk-btn rbk-btn-gold min-h-12 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-gold/60">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>เล่นอีกรอบ</span>
                </button>
                <button type="button" onClick={onClose} className="rbk-btn rbk-btn-white min-h-12 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40">
                  ปิด
                </button>
              </div>
            </div>
          )}

          {phase === 'done' && score > 0 && (
            <div className="relative z-10 flex min-h-[386px] flex-col items-center justify-center gap-3 px-5 py-5 text-center">
              {/* ป้ายหัว: สถิติใหม่ใช้ป้ายทอง ไม่งั้นเป็นภาพประจำเกมเรืองแสง */}
              {score > bestBefore && score > 0 ? (
                <div className="mg-badge relative -mb-3 h-[96px] w-[192px]">
                  <img src={`${ASSET}/new-best-badge.webp`} alt="" className="absolute inset-0 h-full w-full" />
                  <span className="absolute inset-x-0 top-[38%] -translate-y-1/2 font-display text-base font-extrabold text-ink">
                    สถิติใหม่!
                  </span>
                </div>
              ) : (
                <span className="mg-badge relative flex h-[60px] w-[60px] items-center justify-center" aria-hidden="true">
                  <span className="absolute inset-1 rounded-full bg-amber-300/30 blur-md" />
                  <img src={info.doneSrc} alt="" width={info.doneW} height={info.doneH} className="relative drop-shadow-[0_0_12px_rgba(253,224,71,0.9)]" />
                </span>
              )}

              {/* คะแนนตัวใหญ่ นับขึ้นจาก 0 */}
              <div role="status" aria-live="polite">
                <div className="text-[0.75rem] font-bold tracking-wide text-amber-200/90">คะแนนรอบนี้</div>
                <div className="mg-count font-display text-[64px] font-extrabold leading-none text-[#FDE047] drop-shadow-[0_4px_0_#B45309]">
                  <span className="font-num">{shownScore}</span>
                </div>
                <span className="sr-only">ได้ {score} คะแนน</span>
                {score <= bestBefore && bestBefore > 0 && (
                  <div className="mt-1.5 text-xs font-bold text-sky-200">
                    {score === bestBefore ? 'เท่ากับสถิติของคุณพอดี!' : `ห่างสถิติของคุณอีก ${bestBefore - score} คะแนน`}
                  </div>
                )}
              </div>

              {/* ป้ายเกียรติวันนี้ (ไอคอนแทน emoji ให้ทุกเครื่องเห็นเหมือนกัน) */}
              {rewardStatus?.isNewGlobalDailyBest ? (
                <div className="mg-rise inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-rbk-gold px-3 py-1 text-xs font-extrabold text-ink shadow-[0_3px_0_var(--rbk-ink)]">
                  <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ขึ้นแท่นอันดับ 1 ประจำวันนี้!
                </div>
              ) : rewardStatus?.isNewDailyBest ? (
                <div className="mg-rise inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-100">
                  <Trophy className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  สถิติใหม่ของคุณวันนี้!
                </div>
              ) : null}

              {/* สถิติย่อย: ชุดเดียวกับป้ายบนหน้าเริ่ม */}
              <ul className="mg-rise flex w-full flex-wrap items-center justify-center gap-1.5" aria-label="สถิติรอบนี้" style={{ animationDelay: '80ms' }}>
                <li className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[0.75rem] font-bold text-slate-100">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  คอมโบสูงสุด <span className="font-num text-[#FDE047]">x{maxCombo}</span>
                </li>
                <li className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[0.75rem] font-bold text-slate-100">
                  <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  ของฉัน <span className="font-num">{bestScore}</span>
                </li>
                {todayLeader && (
                  <li className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-300/60 bg-amber-400/20 px-3 py-1 text-[0.75rem] font-bold text-amber-100">
                    <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="truncate">
                      สถิติวันนี้ <strong className="font-num text-[#FDE047]">{todayLeader.score}</strong> · {todayLeader.displayName}
                    </span>
                  </li>
                )}
              </ul>

              {/* โบนัสประจำวัน: เปิดกล่องรางวัลเมื่อได้จริง */}
              <div className="mg-rise w-full" style={{ animationDelay: '160ms' }}>
                {rewardStatus?.loading ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-slate-200">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    กำลังบันทึกโบนัสดวงบุญ...
                  </div>
                ) : rewardStatus && rewardStatus.earnedPoints > 0 ? (
                  <div className="flex items-center justify-center gap-2.5 rounded-2xl border-2 border-emerald-300 bg-emerald-500/20 px-4 py-2">
                    <MeritStar className="mg-badge !h-9 !w-9" label="" />
                    <div className="text-left leading-tight">
                      <div className="font-num text-2xl font-extrabold text-[#FDE047]">+{rewardStatus.earnedPoints}</div>
                      <div className="text-[0.75rem] font-extrabold text-emerald-200">โบนัสประจำวัน รับแล้ว</div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-300/40 bg-amber-400/15 px-4 py-2 text-xs font-bold leading-snug text-amber-100">
                    วันนี้รับโบนัส +20<MeritStar /> ไปแล้ว เล่นซ้อมทำสถิติใหม่ได้ตลอดครับ
                  </div>
                )}
              </div>

              <div className="grid w-full grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={startGame}
                  className="rbk-btn rbk-btn-gold py-2.5 text-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FDE047]/60"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>เล่นอีกรอบ</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rbk-btn rbk-btn-white py-2.5 text-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60"
                >
                  เสร็จสิ้น
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Petals flying into the score box */}
        {flyers.map((f) => (
          <img
            key={f.id}
            src={f.src}
            alt=""
            aria-hidden="true"
            className="mg-fly pointer-events-none absolute z-20 w-7 h-7 object-contain"
            style={{ left: f.x, top: f.y, ['--fly-dx' as string]: `${f.dx}px`, ['--fly-dy' as string]: `${f.dy}px` }}
          />
        ))}
      </div>
    </div>
  );
}
