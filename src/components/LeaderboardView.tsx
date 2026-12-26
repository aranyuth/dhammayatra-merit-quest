/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
import { useEffect, useState } from 'react';
import { ArrowUp, Award, Clock, MapPin, Trophy, Users } from 'lucide-react';
import type { LeaderboardEntry } from '../types';
import { fetchLeaderboard } from '../lib/api';
import type { LeaderboardResponse } from '../types';
import { AvatarBadge } from './AvatarBadge';
import { RankEmblem } from './RankEmblem';
import { MeritStar } from './MeritStar';

const SEEN_KEY = (id: string) => `dhammayatra_lb_seen_${id}`;

/** อันดับที่ขึ้นมาตั้งแต่ครั้งก่อนที่เปิดดู (แสดงเฉพาะตอนขึ้น ไม่แสดงตอนลง — White-Hat) */
function useRankRise(volunteerId: string, position: number | null): number {
  const [rise, setRise] = useState(0);
  useEffect(() => {
    if (position == null) return;
    try {
      const prev = Number(localStorage.getItem(SEEN_KEY(volunteerId)));
      setRise(prev > 0 && position < prev ? prev - position : 0);
      localStorage.setItem(SEEN_KEY(volunteerId), String(position));
    } catch {
      setRise(0);
    }
  }, [volunteerId, position]);
  return rise;
}

/**
 * ภาพแท่นอันดับ (Gemini, บรีฟข้อ 5.2) ครอปเหลือเกาะ 525×370 — ตำแหน่งเป็น % ของภาพ
 * top = กลางผิวบนของแต่ละแท่น (ที่วางรูปโปรไฟล์), front = กลางหน้าแท่น (ที่เขียนเลขอันดับ)
 */
// พิกัดเป็น % ของกรอบแท่นที่ตัดภาพไว้ที่ 310 จาก 370 px (ตัดฐานหินล่างออก) — ค่าเดิมคูณ 370/310
const PODIUM = {
  1: { x: 49.9, top: 14.56, front: 41.89, ring: 'ring-rbk-gold', size: 'w-14 h-14 text-xl' },
  2: { x: 23.8, top: 25.18, front: 45.12, ring: 'ring-slate-300', size: 'w-12 h-12 text-lg' },
  3: { x: 75.8, top: 32.23, front: 45.12, ring: 'ring-orange-300', size: 'w-12 h-12 text-lg' },
} as const;

function PodiumSpot({ item, isSelf }: { item: LeaderboardEntry; isSelf: boolean }) {
  const pos = item.position as 1 | 2 | 3;
  const cfg = PODIUM[pos] ?? PODIUM[3];
  return (
    <li
      aria-label={`อันดับ ${item.position} ${item.displayName} ${item.meritPoints.toLocaleString()} ดวงบุญ${isSelf ? ' (คุณ)' : ''}`}
      className="absolute w-[27%]"
      style={{ left: `${cfg.x}%`, top: `${cfg.top}%`, transform: 'translate(-50%, -100%)' }}
    >
      {/* แยก wrapper: animation มี transform ของตัวเอง จะไปทับ translate ที่ใช้วางตำแหน่ง */}
      <div
        className="flex flex-col items-center animate-podium-enter"
        style={{ animationDelay: `${pos === 1 ? 0 : pos === 2 ? 90 : 180}ms` }}
      >
      <div className="w-full text-center text-xs font-extrabold text-ink leading-tight line-clamp-2 break-words">
        {item.displayName}
      </div>
      <div className="mt-0.5 rbk-pill bg-surface px-2 py-0.5 text-xs font-num font-extrabold text-ink">
        {item.meritPoints.toLocaleString()} <MeritStar />
      </div>
      <div className={`relative -mb-2 ${pos === 1 ? 'mt-6' : 'mt-1.5'}`}>
        {pos === 1 && (
          <img
            src="/assets/game/podium-crown.webp"
            alt=""
            aria-hidden="true"
            width={128}
            height={128}
            decoding="async"
            className="absolute -top-[22px] left-1/2 -translate-x-1/2 w-7 h-7 animate-crown-float select-none pointer-events-none drop-shadow-[0_2px_2px_rgba(120,72,20,0.3)]"
          />
        )}
        <AvatarBadge
          avatarUrl={item.avatarUrl}
          avatarEmoji={item.avatarEmoji}
          name={item.displayName}
          sizeClass={`${cfg.size} ring-4 ${isSelf ? 'ring-rbk-sky' : cfg.ring}`}
        />
      </div>
      </div>
    </li>
  );
}

export function LeaderboardView({
  volunteerId,
  todayCheckedIn = false,
  onGoToMap,
}: {
  volunteerId: string;
  todayCheckedIn?: boolean;
  onGoToMap?: () => void;
}) {
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  // null = ยังไม่ได้เลือก: เริ่มที่ "ประจำวันนี้" ถ้าวันนี้มีคนได้ดวงบุญแล้ว ไม่งั้นเริ่มที่ "สะสม"
  const [pickedMode, setPickedMode] = useState<'daily' | 'overall' | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchLeaderboard(volunteerId)
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [volunteerId]);

  const rankRise = useRankRise(volunteerId, data?.currentUser?.position ?? null);

  if (loading || !data) {
    return (
      <div className="rbk-card-soft p-8 text-center text-sm font-bold text-[#525D73]">
        กำลังโหลดตารางผลการแข่งขัน RBK...
      </div>
    );
  }

  // Brief 7: the hero names the department that leads overall, not today's leader.
  const viewMode: 'daily' | 'overall' = pickedMode ?? ((data.dailyIndividuals?.length ?? 0) > 0 ? 'daily' : 'overall');
  const setViewMode = setPickedMode;
  const isDaily = viewMode === 'daily';
  const individuals = (isDaily ? data.dailyIndividuals : data.topIndividuals) ?? [];
  const departments = (isDaily ? data.dailyDepartments : data.topDepartments) ?? [];
  const me = isDaily ? data.currentUserDaily ?? null : data.currentUser;
  const championDept = departments[0] ?? null;
  // แผนกของผู้เล่นเอง ใช้ไฮไลต์แถว "แผนกของคุณ" (ไม่มีข้อมูลก็ไม่ไฮไลต์)
  const myTeam = data.currentUser?.teamName ?? data.currentUserDaily?.teamName ?? null;
  const topDeptMerit = Math.max(1, departments[0]?.totalMerit ?? 0);

  return (
    <div className="space-y-4">
      {/* Header + Segmented Toggle */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#2B3BBA]">
            <Trophy className="w-3.5 h-3.5 text-[#FCBD1E]" />
            <span>กระดานบุญ</span>
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[#172033] mt-0.5">ผลการแข่งขัน</h2>
          <p className="text-xs text-[#525D73]">ธรรมยาตรา {data.totalDays} วัน · RBK VOLUNTEER</p>
        </div>
        <span className="shrink-0 rounded-full border-2 border-[#172033] bg-[#E0F2FE] px-3 py-1 text-xs font-num font-extrabold text-[#2B3BBA] shadow-[0_2px_0_#172033]">
          วันที่ {String(data.currentDay).padStart(2, '0')} / {data.totalDays}
        </span>
      </div>

      {/* Segmented Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-white border-2 border-[#172033] shadow-[0_3px_0_#172033] animate-podium-enter">
        <button
          type="button"
          onClick={() => setViewMode('daily')}
          className={`min-h-[44px] rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            viewMode === 'daily'
              ? 'bg-gradient-to-b from-[#38BDF8] to-[#11A2FC] text-ink border-2 border-[#172033] shadow-[0_2px_0_#172033]'
              : 'text-[#525D73] hover:text-[#172033]'
          }`}
        >
          ประจำวันนี้
        </button>
        <button
          type="button"
          onClick={() => setViewMode('overall')}
          className={`min-h-[44px] rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            viewMode === 'overall'
              ? 'bg-gradient-to-b from-[#38BDF8] to-[#11A2FC] text-ink border-2 border-[#172033] shadow-[0_2px_0_#172033]'
              : 'text-[#525D73] hover:text-[#172033]'
          }`}
        >
          สะสมทั้งทริป
        </button>
      </div>

      {/* รอบคะแนนรายวัน: บอกเวลาเริ่มรอบใหม่แบบข้อความนิ่ง ไม่นับถอยหลังเป็นวินาที (White-Hat) */}
      {viewMode === 'daily' && (
        <p
          style={{ animationDelay: '70ms' }}
          className="-mt-2 flex items-center justify-center gap-1 text-[0.75rem] font-semibold text-ink-soft animate-podium-enter"
        >
          <Clock className="w-3 h-3 text-amber-700 shrink-0" aria-hidden="true" />
          <span>รอบนับดวงบุญวันใหม่เริ่มเวลา 00:00 น. (เวลาไทย)</span>
        </p>
      )}

      {/* Compact 2.5D Scenic Podium Card (Top 3 Departments + Daily Champion) */}
      <section
        style={{ animationDelay: '140ms' }}
        className="rounded-3xl bg-white border-2 border-[#CBD5E1] shadow-[0_6px_0_#CBD5E1] overflow-hidden animate-podium-enter"
      >
        <div className="relative h-[146px] overflow-hidden select-none">
          {/* ฉากหลัง: ฟ้าจากโทเคน กับโคมประทีปแบบตั้งสองข้าง */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-rbk-sky to-rbk-sky-soft" />
          {['left-2', 'right-2'].map((side) => (
            <img
              key={side}
              src="/assets/game/lamp-stand-lit.webp"
              alt=""
              aria-hidden="true"
              width={204}
              height={416}
              draggable={false}
              className={`pointer-events-none select-none absolute bottom-3 h-[76px] w-auto ${side}`}
            />
          ))}

          {/* Top Compact Title & Daily Champion Overlay */}
          <div className="relative z-10 h-full flex flex-col items-center justify-center px-3 pb-4 text-center">
            {championDept ? (
              /* ป้ายแชมป์ (brief ข้อ 13.2): ผ้าแพร champion-ribbon.webp มงกุฎลอยเหนือกลางป้าย ชื่อแผนกอยู่บนแผ่นครีมกลาง (กว้าง 18–82%, สูง 18–75% ของภาพ) แต้มห้อยใต้ป้าย */
              <div className="relative w-full max-w-[340px] mt-1 mb-2 aspect-[822/169]">
                <img
                  src="/assets/game/champion-ribbon.webp"
                  alt=""
                  aria-hidden="true"
                  width={822}
                  height={169}
                  draggable={false}
                  className="pointer-events-none select-none absolute inset-0 w-full h-full drop-shadow-[0_3px_0_rgba(23,32,51,0.22)]"
                />
                <img
                  src="/assets/game/podium-crown.webp"
                  alt=""
                  aria-hidden="true"
                  width={128}
                  height={128}
                  draggable={false}
                  className="pointer-events-none select-none absolute left-1/2 -translate-x-1/2 -top-6 w-9 h-9 drop-shadow-[0_2px_0_rgba(23,32,51,0.25)] animate-crown-float"
                />
                <div className="absolute left-[22%] right-[22%] top-[20%] bottom-[25%] flex flex-col items-center justify-center min-w-0">
                  <div className="text-[0.75rem] font-extrabold text-amber-800 leading-none">
                    {isDaily ? 'แชมป์แผนกวันนี้' : 'แชมป์แผนกพลังบุญ'}
                  </div>
                  <div className="mt-0.5 max-w-full font-display text-[0.9375rem] font-extrabold text-ink leading-tight truncate">
                    {championDept.teamName}
                  </div>
                </div>
                <span className="rbk-pill absolute left-1/2 -translate-x-1/2 -bottom-2.5 bg-gradient-to-b from-[#FDE047] to-[#FCBD1E] px-2 py-0.5 text-xs font-num font-extrabold text-[#172033] whitespace-nowrap">
                  {championDept.totalMerit.toLocaleString()} <MeritStar />
                </span>
              </div>
            ) : (
              <div className="font-display text-base font-extrabold text-[#0F172A] mt-1 px-11 text-balance">
                ร่วมสร้างพลังบุญประจำวันที่ {data.currentDay}
              </div>
            )}
          </div>

          {/* Curved Horizon Transition */}
          <svg
            viewBox="0 0 420 34"
            preserveAspectRatio="none"
            className="absolute bottom-[-1px] inset-x-0 w-full h-7 pointer-events-none"
          >
            <path d="M0,22 Q210,0 420,22 L420,34 L0,34 Z" fill="#FFFFFF" />
            <path d="M0,22 Q210,0 420,22" fill="none" stroke="#BAE6FD" strokeWidth="3" />
          </svg>
        </div>

        {/* Departments ranked as a plain list, same style as Top 10 (brief 7) */}
        <div className="px-3.5 pb-4 pt-1 space-y-2.5">
          <div className="flex items-end justify-between">
            <h3 className="font-display text-sm font-extrabold text-[#2B3BBA] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#11A2FC]" />
              <span>อันดับแผนกพลังบุญ</span>
            </h3>
            <span className="text-[0.75rem] font-semibold text-ink-soft">{isDaily ? 'ดวงบุญวันนี้' : 'ดวงบุญสะสมรวม'}</span>
          </div>

          <ol className="space-y-2">
            {departments.length === 0 && (
              <li className="rounded-2xl rbk-card-soft px-3.5 py-3 text-center text-xs font-bold text-ink-soft">ยังไม่มีแผนกได้ดวงบุญวันนี้</li>
            )}
            {departments.map((dept, idx) => {
              const isFirst = dept.position === 1;
              const isMine = myTeam !== null && dept.teamName === myTeam;
              // แถบพลังบุญ: สัดส่วนแต้มเทียบแผนกอันดับ 1 (ข้อมูลจริง ไม่มีคำว่าตามหลัง/แพ้)
              const pct = Math.max(4, Math.round((dept.totalMerit / topDeptMerit) * 100));
              return (
                <li
                  key={dept.teamName}
                  aria-current={isMine ? 'true' : undefined}
                  className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                    isMine
                      ? `${isFirst ? 'bg-[#FFFBEB]' : 'bg-[#F0F9FF]'} border-2 border-rbk-sky shadow-[0_3px_0_#7DD3FC]`
                      : isFirst
                        ? 'bg-[#FFFBEB] border-2 border-[#FCBD1E]'
                        : 'rbk-card-soft'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {dept.position <= 3 ? (
                      /* เหรียญ 1-2-3 (brief ข้อ 13.1): หน้าเหรียญว่าง แอปวางเลขเองที่กลางหน้าเหรียญ (68% ของความสูงภาพ) */
                      <span className="relative shrink-0 w-8 h-[51px] flex justify-center" aria-label={`อันดับ ${dept.position}`}>
                        <img
                          src={`/assets/game/medal-${dept.position}.webp`}
                          alt=""
                          aria-hidden="true"
                          width={144}
                          height={230}
                          draggable={false}
                          className="pointer-events-none select-none h-full w-auto"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute left-1/2 top-[68%] -translate-x-1/2 -translate-y-1/2 text-sm font-num font-extrabold text-ink leading-none"
                        >
                          {dept.position}
                        </span>
                      </span>
                    ) : (
                      <span className="w-8 h-8 rounded-xl border-2 text-xs font-num font-extrabold flex items-center justify-center shrink-0 bg-[#F8F9FC] text-[#525D73] border-[#CBD5E1]">
                        {dept.position}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-[#172033] leading-snug line-clamp-2 [overflow-wrap:anywhere]">{dept.teamName}</div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#525D73]">
                        <span>{dept.memberCount} ท่าน</span>
                        {isMine && (
                          <span className="rounded-full bg-rbk-sky text-white text-[0.75rem] font-extrabold px-1.5 py-px leading-tight">
                            แผนกของคุณ
                          </span>
                        )}
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`พลังบุญของ${dept.teamName} เทียบกับอันดับ 1`}
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="mt-1.5 h-2 rounded-full bg-[#E2E8F0] border border-ink/10 overflow-hidden"
                      >
                        <div
                          style={{ width: `${pct}%`, animationDelay: `${220 + idx * 90}ms` }}
                          className={`h-full rounded-full animate-bar-grow ${
                            isFirst ? 'bg-gradient-to-r from-[#FDE047] to-[#F59E0B]' : 'bg-gradient-to-r from-[#7DD3FC] to-[#11A2FC]'
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                  <span className="text-sm min-[360px]:text-base font-num font-extrabold text-[#2B3BBA] shrink-0 inline-flex items-center gap-1">
                    {dept.totalMerit.toLocaleString()} <MeritStar />
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Top 10 บุคคล — ref: Crossy Road leaderboard (GameFeelings 36e396625e024dee20be): แท่น 1–3 + แถวหนาสีเดียว คะแนนชิดขวา */}
      <section className="rounded-3xl border-2 border-ink bg-surface shadow-[0_4px_0_#172033] overflow-hidden" aria-labelledby="top10-title">
        <div className="bg-rbk-navy px-4 py-2.5 flex items-center justify-between gap-2">
          <h3 id="top10-title" className="font-display text-base font-extrabold text-white flex items-center gap-1.5">
            <Award className="w-4 h-4 text-rbk-gold" aria-hidden="true" />
            <span>Top 10 บุคคล</span>
          </h3>
          <span className="text-xs font-semibold text-sky-100">{isDaily ? 'ดวงบุญที่ได้วันนี้' : 'ดวงบุญสะสมทั้งโครงการ'}</span>
        </div>

        {individuals.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm font-bold text-ink-soft">
            {isDaily ? 'วันนี้ยังไม่มีใครได้ดวงบุญ เป็นคนแรกของวันนี้ได้เลย' : 'ยังไม่มีใครได้ดวงบุญ มาเริ่มเช็กอินวันแรกด้วยกันนะ'}
          </p>
        ) : (
          <>
            {/* แท่นอันดับ 1–3 บนเกาะลอยฟ้า (ภาพ podium.webp) — ชื่อ คะแนน และรูปโปรไฟล์ตั้งอยู่บนผิวแท่น */}
            <div className="bg-gradient-to-b from-rbk-sky-soft to-surface px-2 pt-[100px]">
              {/* กรอบสูงแค่ 310/370 ของภาพ: ฐานหินล่างไล่จางหายแทนที่จะโดนเส้นรายการอันดับ 4 ตัดเป็นเส้นตรง */}
              <div className="relative mx-auto max-w-[360px] aspect-[525/310]">
                <img
                  src="/assets/game/podium.webp"
                  alt=""
                  width={525}
                  height={370}
                  decoding="async"
                  className="absolute inset-x-0 top-0 block w-full h-auto select-none pointer-events-none [mask-image:linear-gradient(to_bottom,#000_72%,transparent_84%)]"
                />
                {[1, 2, 3].map((pos) => {
                  const cfg = PODIUM[pos as 1 | 2 | 3];
                  return individuals.some((x) => x.position === pos) ? (
                    <span
                      key={`num-${pos}`}
                      aria-hidden="true"
                      className="absolute -translate-x-1/2 -translate-y-1/2 font-display text-2xl font-extrabold text-ink leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]"
                      style={{ left: `${cfg.x}%`, top: `${cfg.front}%` }}
                    >
                      {pos}
                    </span>
                  ) : null;
                })}
                <ol aria-label="อันดับ 1 ถึง 3">
                  {[2, 1, 3].map((pos) => {
                    const item = individuals.find((x) => x.position === pos);
                    return item ? <PodiumSpot key={item.id} item={item} isSelf={item.id === volunteerId} /> : null;
                  })}
                </ol>
              </div>
            </div>

            {individuals.some((x) => x.position > 3) && (
              <ol className="border-t-2 border-ink" aria-label="อันดับ 4 ถึง 10">
                {individuals
                  .filter((x) => x.position > 3)
                  .map((item) => {
                    const isSelf = item.id === volunteerId;
                    return (
                      <li
                        key={item.id}
                        aria-label={`อันดับ ${item.position} ${item.displayName} ${item.meritPoints.toLocaleString()} ดวงบุญ${isSelf ? ' (คุณ)' : ''}`}
                        className={`min-h-[56px] px-3 py-2 flex items-center gap-2.5 border-b-2 last:border-b-0 ${
                          isSelf ? 'bg-rbk-gold-soft border-amber-200' : 'bg-rbk-sky-soft border-sky-200'
                        }`}
                      >
                        <span className="w-6 shrink-0 text-center font-num text-base font-extrabold text-rbk-navy">{item.position}</span>
                        <AvatarBadge
                          avatarUrl={item.avatarUrl}
                          avatarEmoji={item.avatarEmoji}
                          name={item.displayName}
                          sizeClass="w-9 h-9 text-sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-extrabold text-ink truncate">
                            {item.displayName}
                            {isSelf && <span className="ml-1 text-xs font-bold text-amber-700">(คุณ)</span>}
                          </div>
                          <div className="text-xs font-semibold text-ink-soft flex items-center gap-1 min-w-0">
                            <RankEmblem tierKey={item.rank.tierKey} className="w-4 h-4 shrink-0" />
                            <span className="truncate">{item.teamName}</span>
                          </div>
                        </div>
                        <span className="shrink-0 font-num text-lg font-extrabold text-ink">
                          {item.meritPoints.toLocaleString()}
                          <MeritStar className="ml-0.5 text-xs" />
                        </span>
                      </li>
                    );
                  })}
              </ol>
            )}
          </>
        )}

        {onGoToMap && (
          <div className="p-3 border-t-2 border-ink bg-surface">
            <button
              type="button"
              onClick={onGoToMap}
              className={`rbk-btn w-full text-base py-3 ${todayCheckedIn ? 'rbk-btn-white' : 'rbk-btn-gold'}`}
            >
              <MapPin className="w-5 h-5" aria-hidden="true" />
              <span>{todayCheckedIn ? 'เช็กอินวันนี้แล้ว · ดูเส้นทาง' : 'ไปเช็กอินวันนี้'}</span>
            </button>
          </div>
        )}
      </section>

      {/* Current User Standing Unity Navy Bar */}
      {me && (
        <div className="rounded-2xl bg-gradient-to-r from-[#2B3BBA] to-[#1E2E8F] border-2 border-[#172033] shadow-[0_4px_0_#172033] px-4 py-3 flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-sm font-num font-extrabold text-[#FCBD1E] shrink-0">
              ✨ #{me.position}
            </span>
            <AvatarBadge
              avatarUrl={me.avatarUrl}
              avatarEmoji={me.avatarEmoji}
              name={me.displayName}
              sizeClass="w-9 h-9 text-sm"
              rankTier={me.rank.tierKey}
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white truncate">
                อันดับของคุณ: {me.displayName}
              </div>
              <div className="text-xs text-sky-200 truncate">
                {me.rank.titleEn} · {me.teamName}
              </div>
              {!isDaily && rankRise > 0 && (
                <div className="mt-1 inline-flex items-center gap-0.5 rounded-full bg-rbk-jade-soft px-2 py-0.5 text-[0.75rem] font-extrabold text-rbk-jade-ink">
                  <ArrowUp className="w-3 h-3" aria-hidden="true" />
                  <span>ขึ้น {rankRise} อันดับจากที่ดูครั้งก่อน</span>
                </div>
              )}
            </div>
          </div>
          <div className="text-sm font-num font-extrabold text-[#FCBD1E] shrink-0">
            {me.meritPoints.toLocaleString()} <MeritStar />
          </div>
        </div>
      )}

    </div>
  );
}
