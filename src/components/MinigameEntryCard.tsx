/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
import { useEffect, useState } from 'react';
import { Check, Play } from 'lucide-react';
import { fetchMinigameLeaderboard, type MinigameLeaderboardResponse } from '../lib/api';
import { LAMP_LIT_SRC, MINIGAMES, PETAL_SRC, bangkokToday, minigameForDate, type MinigameId } from '../lib/minigames';
import { MeritStar } from './MeritStar';

const ASSET = '/assets/game';

interface MinigameEntryCardProps {
  volunteerId: string;
  /** เปลี่ยนค่าเมื่อปิดหน้าเกม เพื่อโหลดสถานะวันนี้ใหม่ */
  refreshKey: number;
  onOpen: (game: MinigameId) => void;
}

/** ตอนพัฒนาเปิดดูเกมของช่วงอื่นได้ด้วย ?minigame=lamps (โค้ดนี้ไม่มีผลบนเว็บจริง) */
function devGameOverride(): MinigameId | null {
  if (!import.meta.env.DEV) return null;
  const wanted = new URLSearchParams(window.location.search).get('minigame');
  return wanted === 'marigold' || wanted === 'lamps' ? wanted : null;
}

function hasPlayedBefore(game: MinigameId): boolean {
  try {
    return localStorage.getItem(MINIGAMES[game].bestScoreKey) !== null;
  } catch {
    return true;
  }
}

/**
 * การ์ดทางเข้ามินิเกมบนแท็บเส้นทาง: ใช้ฉากท้องฟ้ายามค่ำของตัวเกม (minigame-bg) เป็นพื้น
 * บอกสถานะวันนี้ตามจริงจาก /api/minigame/leaderboard (ยังไม่เล่น = โบนัสรออยู่, เล่นแล้ว = รับแล้ว + สถิติ)
 */
export function MinigameEntryCard({ volunteerId, refreshKey, onOpen }: MinigameEntryCardProps) {
  const [today, setToday] = useState<MinigameLeaderboardResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetchMinigameLeaderboard(volunteerId)
      .then((res) => {
        if (active) setToday(res);
      })
      .catch(() => {
        // โหลดไม่ได้ก็แสดงการ์ดแบบไม่มีสถานะ
      });
    return () => {
      active = false;
    };
  }, [volunteerId, refreshKey]);

  const played = Boolean(today?.myTodayBest);
  const leader = today?.todayLeader ?? null;
  const game = devGameOverride() ?? minigameForDate(today?.todayDate ?? bangkokToday());
  const info = MINIGAMES[game];
  const isNewGame = game !== 'marigold' && !played && !hasPlayedBefore(game);

  return (
    <button
      type="button"
      onClick={() => onOpen(game)}
      aria-label={`เล่นมินิเกม${info.ariaName} 30 วินาที${
        today ? (played ? ` · รับโบนัสวันนี้แล้ว สถิติของฉัน ${today.myTodayBest?.score} คะแนน` : ' · โบนัสวันนี้ +20 ดวงบุญรออยู่') : ''
      }`}
      className="group relative w-full overflow-hidden rounded-3xl border-2 border-ink bg-[#0F172A] text-left shadow-[0_5px_0_var(--rbk-ink)] transition-transform active:translate-y-0.5 active:shadow-[0_3px_0_var(--rbk-ink)] cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-gold/70"
    >
      <img
        src={`${ASSET}/minigame-bg.webp`}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-[center_35%]"
      />
      {/* เงาไล่จากซ้ายให้ตัวอักษรอ่านชัด ฝั่งขวาเปิดให้เห็นฉากและตัวละคร */}
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/95 via-[#0F172A]/80 to-[#0F172A]/25" />

      {/* ของในเกมลอยอยู่ฝั่งขวา */}
      {game === 'lamps' && (
        <div aria-hidden="true" className="pointer-events-none absolute right-3 bottom-[62px] flex items-end">
          <img src={LAMP_LIT_SRC} alt="" className="-mr-1.5 h-[58px] w-auto" />
          <img src={LAMP_LIT_SRC} alt="" className="relative h-[82px] w-auto drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]" />
          <img src={LAMP_LIT_SRC} alt="" className="-ml-1.5 h-[58px] w-auto" />
        </div>
      )}
      {game === 'marigold' && (
      <div aria-hidden="true" className="pointer-events-none absolute right-2 top-3 bottom-14 w-[92px]">
        <img
          src={LAMP_LIT_SRC}
          alt=""
          className="absolute right-3 top-0 h-[82px] w-auto drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]"
        />
        <img
          src={PETAL_SRC[0]}
          alt=""
          className="absolute left-0 top-[42%] w-11 animate-gentle-bounce"
        />
        <img
          src={PETAL_SRC[1]}
          alt=""
          style={{ animationDelay: '-0.9s' }}
          className="absolute right-3 bottom-0 w-8 animate-gentle-bounce"
        />
      </div>
      )}

      <div className="relative z-10 p-4 pr-[104px]">
        <span className="inline-flex items-center rounded-full border border-amber-300/70 bg-amber-300/15 px-2.5 py-0.5 text-[0.75rem] font-extrabold text-amber-200">
          {isNewGame ? 'เกมพักมือใหม่' : 'เกมพักมือ'} · 30 วินาที
        </span>
        <h3 className="mt-1.5 font-display text-lg font-extrabold leading-tight text-[#FFFBEB]">
          {info.cardTitle}
        </h3>
        {/* กติกา (+1 / +3) อยู่ในหน้าเริ่มเกมแล้ว การ์ดเหลือชื่อเกมกับสถานะวันนี้ */}
        <div className="mt-2 min-h-[24px]">
          {today &&
            (played ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 border border-emerald-300/70 px-2.5 py-0.5 text-[0.75rem] font-extrabold text-emerald-200">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                รับโบนัสวันนี้แล้ว
              </span>
            ) : (
              <span className="inline-flex flex-wrap items-center gap-x-1 rounded-2xl bg-rbk-gold px-2.5 py-0.5 text-[0.75rem] font-extrabold text-ink">
                โบนัสวันนี้ +20
                <MeritStar label="" />
                รออยู่
              </span>
            ))}
        </div>
      </div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0F172A]/70 px-4 py-2.5">
        {/* สกอร์บอร์ดวันนี้: ของฉัน / สูงสุดวันนี้ (มงกุฎตัวเดียวกับแท่น Top 10) */}
        <span className="min-w-40 flex-1 flex flex-col gap-0.5 text-[0.75rem] font-bold text-slate-200">
          {today && (
            <span className="truncate">
              ของฉัน{' '}
              {played ? (
                <span className="font-num text-sm font-extrabold text-white">{today.myTodayBest?.score}</span>
              ) : (
                <span className="text-slate-300">ยังไม่ได้เล่น</span>
              )}
            </span>
          )}
          {leader ? (
            <span className="inline-flex items-center gap-1 min-w-0">
              <img src="/assets/game/podium-crown.webp" alt="" width={128} height={128} className="w-4 h-4 shrink-0" />
              <span className="truncate">
                สูงสุดวันนี้ <span className="font-num text-sm font-extrabold text-amber-200">{leader.score}</span> · {leader.displayName}
              </span>
            </span>
          ) : today ? (
            <span className="truncate">ยังไม่มีใครเล่นวันนี้ เป็นคนแรกได้เลย</span>
          ) : null}
        </span>
        <span className="rbk-btn rbk-btn-gold shrink-0 px-4 text-sm font-display group-hover:brightness-105">
          <Play className="w-4 h-4 fill-current" aria-hidden="true" />
          {played ? 'เล่นทำสถิติ' : 'เล่นเลย'}
        </span>
      </div>
    </button>
  );
}
