/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, CalendarDays, Camera, Check, List, Lock, Map as MapIcon, X } from 'lucide-react';
import type { GameStateResponse, RouteStop } from '../types';
import { stampFor, stampTilt } from '../lib/stamps';
import { thaiDayDate, thaiShortDate } from '../lib/thaiDate';
import { useBackLayer } from '../game/useBackLayer';

type ViewMode = 'calendar' | 'list';
const VIEW_KEY = 'dhammayatra_stampbook_view';
const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MONTHS_TH_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

const tilt = stampTilt;
// ตราที่เคยเห็นแล้ว (ต่อคน) ตราใหม่ที่ยังไม่เคยเห็นจะ "กระแทก" ลงสมุดตอนเลื่อนมาเห็น
const SEEN_KEY_PREFIX = 'dhammayatra_stamps_seen_';

function readSeen(key: string): Set<number> {
  try {
    const raw = localStorage.getItem(key);
    return new Set(raw ? raw.split(',').map(Number).filter(Number.isFinite) : []);
  } catch {
    return new Set();
  }
}

/** หมึกกระจาย (ภาพบรีฟข้อ 6.4) วางหลังตราตอนกระแทก แล้วจางหาย */
function InkBurst() {
  return (
    <img
      src="/assets/game/stamp-ink-burst.webp"
      alt=""
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 w-[190%] h-[190%] max-w-none animate-ink-burst"
    />
  );
}

function parseIso(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

function readViewMode(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'calendar';
  } catch {
    return 'calendar';
  }
}

interface StampBookSectionProps {
  state: GameStateResponse;
  onGoToMap?: () => void;
}

export function StampBookSection({ state, onGoToMap }: StampBookSectionProps) {
  const [viewMode, setViewMode] = useState<ViewMode>(readViewMode);
  const [stampFilter, setStampFilter] = useState<'all' | 'stamped'>('all');
  const [showAllStamps, setShowAllStamps] = useState(false);
  const [openStopId, setOpenStopId] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const stops = state.routeStops;
  const lastDay = stops.reduce((max, s) => Math.max(max, s.dayNumber), 0);
  const stampedCount = stops.filter((s) => s.status === 'completed').length;

  // ตราใหม่ล่าสุดที่ยังไม่เคยเห็น -> เล่นท่ากระแทกครั้งเดียว เมื่อช่องนั้นเลื่อนมาอยู่ในจอ
  const seenKey = `${SEEN_KEY_PREFIX}${state.volunteer.id}`;
  const stampedIds = stops.filter((s) => s.status === 'completed').map((s) => s.id);
  const stampedKey = stampedIds.join(',');
  const [slamId, setSlamId] = useState<number | null>(null);
  const [slamPlaying, setSlamPlaying] = useState(false);
  useEffect(() => {
    const seen = readSeen(seenKey);
    const fresh = stops
      .filter((s) => s.status === 'completed' && !seen.has(s.id))
      .sort((a, b) => (b.checkin?.checkedInAt ?? '').localeCompare(a.checkin?.checkedInAt ?? '') || b.dayNumber - a.dayNumber);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (fresh.length === 0 || reduced) {
      if (fresh.length > 0) {
        try {
          localStorage.setItem(seenKey, stampedKey);
        } catch {
          // เขียนไม่ได้ก็แค่เล่นซ้ำครั้งหน้า
        }
      }
      return;
    }
    setSlamPlaying(false);
    setSlamId(fresh[0].id);
    // ตั้งใจไม่ใส่ stops ใน deps: เล่นใหม่เฉพาะเมื่อชุดตราที่ประทับแล้วเปลี่ยน
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seenKey, stampedKey]);

  const observerRef = useRef<IntersectionObserver | null>(null);
  const slamTargetRef = useCallback(
    (el: HTMLElement | null) => {
      observerRef.current?.disconnect();
      if (!el || slamId === null || slamPlaying) return;
      const io = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          io.disconnect();
          setSlamPlaying(true);
          try {
            localStorage.setItem(seenKey, stampedKey);
          } catch {
            // เขียนไม่ได้ก็แค่เล่นซ้ำครั้งหน้า
          }
          window.setTimeout(() => {
            setSlamPlaying(false);
            setSlamId(null);
          }, 1400);
        },
        { threshold: 0.9 },
      );
      io.observe(el);
      observerRef.current = io;
    },
    [slamId, slamPlaying, seenKey, stampedKey],
  );
  useEffect(() => () => observerRef.current?.disconnect(), []);

  function slamStyle(deg: number): CSSProperties {
    return { transform: `rotate(${deg}deg)`, ['--stamp-tilt' as string]: `${deg}deg` };
  }
  const openStop = stops.find((s) => s.id === openStopId) ?? null;

  function chooseView(mode: ViewMode) {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_KEY, mode);
    } catch {
      // โหมดส่วนตัวบางเครื่องเขียน localStorage ไม่ได้ — ใช้ค่าในหน้านี้ไปก่อน
    }
  }

  function openDetail(stop: RouteStop, el: HTMLElement) {
    returnFocusRef.current = el;
    setOpenStopId(stop.id);
  }

  function closeDetail() {
    setOpenStopId(null);
    returnFocusRef.current?.focus();
  }

  useBackLayer(openStopId !== null, closeDetail);
  useEffect(() => {
    if (openStopId === null) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDetail();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openStopId]);

  // จัดจุดลงปฏิทินตามเดือน (ธรรมยาตราอยู่ในเดือนเดียว แต่รองรับหลายเดือนไว้)
  const months = useMemo(() => {
    const byMonth = new Map<string, { y: number; m: number; days: Map<number, RouteStop> }>();
    for (const stop of stops) {
      if (!stop.unlockDate) continue;
      const { y, m, d } = parseIso(stop.unlockDate);
      const key = `${y}-${m}`;
      if (!byMonth.has(key)) byMonth.set(key, { y, m, days: new Map() });
      byMonth.get(key)!.days.set(d, stop);
    }
    return [...byMonth.values()].sort((a, b) => a.y - b.y || a.m - b.m);
  }, [stops]);

  if (stops.length === 0) return null;

  const filteredStops = stampFilter === 'stamped' ? stops.filter((s) => s.status === 'completed') : stops;
  const visibleStops = showAllStamps ? filteredStops : filteredStops.slice(0, 6);
  const hasMore = filteredStops.length > 6;
  const hasLocked = stops.some((s) => s.isDateLocked && s.status !== 'completed');

  const toggleBtn = (mode: ViewMode, label: string, Icon: typeof List) => (
    <button
      type="button"
      aria-pressed={viewMode === mode}
      onClick={() => chooseView(mode)}
      className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 cursor-pointer ${
        viewMode === mode ? 'bg-rbk-navy text-white shadow-[0_2px_0_#172033]' : 'text-[#475569] hover:bg-amber-100'
      }`}
    >
      <Icon className="w-4 h-4" />
      {label}
    </button>
  );

  return (
    <section className="relative pt-3">
      {/* Spiral Notebook Rings */}
      <div aria-hidden="true" className="absolute top-0 inset-x-5 z-10 flex items-center justify-between pointer-events-none">
        {Array.from({ length: 8 }).map((_, i) => (
          <span
            key={i}
            className="w-3.5 h-6 rounded-full bg-gradient-to-b from-slate-200 via-white to-slate-300 border-2 border-[#475569] shadow-xs"
          />
        ))}
      </div>

      <div className="rounded-3xl bg-[#FFFDF7] border-2 border-amber-300 shadow-[0_5px_0_#FDE68A] pt-5 pb-4 px-4 space-y-3">
        <div className="flex items-start justify-between gap-2 border-b border-dashed border-amber-300 pb-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-extrabold text-ink flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-amber-600 shrink-0" />
              <span>สมุดตราประทับพาสปอร์ตบุญ</span>
            </h3>
            <p className="text-xs font-medium text-[#64748B] mt-0.5">แตะวันที่เพื่อดูรายละเอียดแต่ละจุด</p>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-100 border border-emerald-400 px-2.5 py-0.5 text-xs font-num font-extrabold text-emerald-900">
            {stampedCount}/{stops.length} ตรา
          </span>
        </div>

        {/* สลับมุมมอง */}
        <div role="group" aria-label="มุมมองสมุดตรา" className="flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 p-1">
          {toggleBtn('calendar', 'ปฏิทิน', CalendarDays)}
          {toggleBtn('list', 'รายการ', List)}
        </div>

        {viewMode === 'calendar' ? (
          <div className="space-y-3">
            {months.map(({ y, m, days }) => {
              const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
              const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
              const cells: Array<number | null> = [
                ...Array.from({ length: firstWeekday }, () => null),
                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
              ];
              return (
                <div key={`${y}-${m}`}>
                  <div className="text-center font-display text-sm font-extrabold text-ink mb-1.5">
                    {MONTHS_TH_FULL[m - 1]} {y + 543}
                  </div>
                  <div className="-mx-1.5 grid grid-cols-7 gap-1" role="grid" aria-label={`ปฏิทิน ${MONTHS_TH_FULL[m - 1]} ${y + 543}`}>
                    {WEEKDAYS.map((w, i) => (
                      <div
                        key={w}
                        role="columnheader"
                        className={`text-center text-xs font-extrabold pb-0.5 ${i === 0 ? 'text-[#C2362B]' : 'text-[#64748B]'}`}
                      >
                        {w}
                      </div>
                    ))}
                    {cells.map((day, idx) => {
                      if (day === null) return <div key={`b${idx}`} aria-hidden="true" />;
                      const stop = days.get(day);
                      if (!stop) {
                        return (
                          <div key={day} className="aspect-square flex items-start justify-start p-1 text-[0.75rem] font-num text-slate-300">
                            {day}
                          </div>
                        );
                      }
                      const isStamped = stop.status === 'completed';
                      const isLocked = !isStamped && stop.isDateLocked;
                      const isToday = stop.unlockDate === state.todayDate;
                      const stamp = stampFor(stop, lastDay);
                      const statusText = isStamped ? 'ประทับตราแล้ว' : isLocked ? 'ยังไม่ถึงวัน' : 'รอเช็กอิน';
                      const isSlam = isStamped && slamId === stop.id;
                      return (
                        <button
                          key={day}
                          ref={isSlam ? slamTargetRef : undefined}
                          type="button"
                          role="gridcell"
                          aria-label={`${day} ${MONTHS_TH[m - 1]}${isToday ? ' วันนี้' : ''} — ${statusText}`}
                          onClick={(e) => openDetail(stop, e.currentTarget)}
                          className={`relative ${isSlam ? 'z-10' : ''} aspect-square min-h-[44px] rounded-xl border-2 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/50 cursor-pointer ${
                            isToday
                              ? 'border-rbk-gold bg-rbk-gold-soft shadow-[0_0_0_2px_#FDE68A]'
                              : isStamped
                                ? 'border-transparent bg-surface'
                                : isLocked
                                  ? 'border-slate-200 bg-slate-50'
                                  : 'border-dashed border-amber-300 bg-surface/70'
                          }`}
                        >
                          {isSlam && slamPlaying && <InkBurst />}
                          {isStamped && (
                            <img
                              src={stamp.src}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className={`absolute inset-[3px] w-[calc(100%-6px)] h-[calc(100%-6px)] object-contain ${
                                isSlam ? (slamPlaying ? 'animate-stamp-slam' : 'opacity-0') : ''
                              }`}
                              style={slamStyle(tilt(day))}
                            />
                          )}
                          <span
                            className={`absolute left-1 top-0.5 text-[0.75rem] font-num font-extrabold leading-none ${
                              isStamped
                                ? 'rounded bg-surface/90 px-0.5 text-ink'
                                : isLocked
                                  ? 'text-slate-400'
                                  : 'text-[#92400E]'
                            }`}
                          >
                            {day}
                          </span>
                          {isLocked && <Lock aria-hidden="true" className="absolute right-1 bottom-1 w-3 h-3 text-slate-400" />}
                          {isToday && !isStamped && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0.5 text-center text-[0.75rem] font-extrabold text-[#B45309]">
                              วันนี้
                            </span>
                          )}
                          {stop.checkin?.bonusPhotoUrl && (
                            <span aria-hidden="true" className="absolute -right-1 -top-1 w-4 h-4 rounded-full bg-rbk-sky border border-white flex items-center justify-center">
                              <Camera className="w-2.5 h-2.5 text-white" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* คำอธิบายสัญลักษณ์ */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-[#475569]">
              <span className="inline-flex items-center gap-1">
                <img src="/assets/stamps/stamp-lantern.webp" alt="" className="w-5 h-5" />
                ประทับแล้ว
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded-md border-2 border-dashed border-amber-300 bg-surface" />
                รอเช็กอิน
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded-md border-2 border-rbk-gold bg-rbk-gold-soft" />
                วันนี้
              </span>
              {hasLocked && (
                <span className="inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  ยังไม่ถึงวัน
                </span>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['all', `ทั้งหมด (${stops.length})`, 'bg-rbk-navy text-white border-ink shadow-[0_2px_0_#172033]'],
                  ['stamped', `ประทับตราแล้ว (${stampedCount})`, 'bg-rbk-jade-ink text-white border-emerald-900 shadow-[0_2px_0_#064E3B]'],
                ] as const
              ).map(([key, label, onCls]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={stampFilter === key}
                  onClick={() => {
                    setStampFilter(key);
                    setShowAllStamps(false);
                  }}
                  className={`min-h-[44px] px-3.5 rounded-full text-xs font-extrabold border transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 cursor-pointer ${
                    stampFilter === key ? onCls : 'bg-surface text-[#475569] border-amber-200 hover:border-amber-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {visibleStops.length === 0 ? (
              <div className="rounded-2xl bg-surface/80 border border-dashed border-amber-300 p-6 text-center text-sm font-semibold text-[#64748B]">
                ยังไม่มีตราประทับ — เช็กอินจุดแรกบนแท็บ “เส้นทาง” เพื่อสะสมดวงตราได้เลยครับ!
              </div>
            ) : (
              <div className="space-y-2">
                {visibleStops.map((stop) => {
                  const isStamped = stop.status === 'completed';
                  const isLocked = !isStamped && stop.isDateLocked;
                  const stamp = stampFor(stop, lastDay);
                  const isSlam = isStamped && slamId === stop.id;
                  return (
                    <button
                      key={stop.id}
                      ref={isSlam ? slamTargetRef : undefined}
                      type="button"
                      onClick={(e) => openDetail(stop, e.currentTarget)}
                      className={`w-full text-left rounded-2xl p-3 flex items-start gap-3 border transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 cursor-pointer ${
                        isStamped
                          ? 'bg-surface border-emerald-300 shadow-[0_2px_0_#A7F3D0]'
                          : isLocked
                            ? 'bg-slate-50/80 border-slate-200 opacity-75'
                            : 'bg-amber-50/50 border-dashed border-amber-300 hover:bg-amber-50'
                      }`}
                    >
                      {isStamped ? (
                        <span className="relative w-12 h-12 shrink-0">
                          {isSlam && slamPlaying && <InkBurst />}
                          <img
                            src={stamp.src}
                            alt={stamp.label}
                            loading="lazy"
                            className={`relative w-12 h-12 object-contain ${isSlam ? (slamPlaying ? 'animate-stamp-slam' : 'opacity-0') : ''}`}
                            style={slamStyle(tilt(stop.dayNumber))}
                          />
                        </span>
                      ) : (
                        <div
                          className={`w-12 h-12 shrink-0 rounded-full flex flex-col items-center justify-center border-2 ${
                            isLocked ? 'bg-slate-100 border-slate-300 text-slate-400' : 'bg-surface border-amber-400 text-amber-700 border-dashed'
                          }`}
                        >
                          <span className="text-[0.75rem] font-num font-extrabold leading-none">วัน {stop.dayNumber}</span>
                          {isLocked ? (
                            <Lock className="w-3 h-3 mt-0.5" />
                          ) : (
                            <span className="text-[0.75rem] font-bold leading-none mt-0.5">รอตรา</span>
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-ink truncate">{stop.landmarkName}</span>
                          <span className="text-[0.75rem] font-num font-bold text-[#64748B] shrink-0">{thaiShortDate(stop.unlockDate, false)}</span>
                        </div>
                        <div className="text-xs text-[#475569] line-clamp-1">
                          {isStamped
                            ? stop.checkin?.note || 'ประทับตราเช็กอินเรียบร้อยแล้ว'
                            : isLocked
                              ? 'ยังไม่ถึงวันเปิดจุดรับบุญ'
                              : 'เปิดแล้ว — รอเช็กอินเพื่อประทับตรา'}
                        </div>
                        {stop.checkin?.bonusPhotoUrl && (
                          <img
                            src={stop.checkin.bonusPhotoUrl}
                            alt={`ภาพความประทับใจ ${stop.landmarkName}`}
                            loading="lazy"
                            className="mt-1.5 w-16 h-16 rounded-xl object-cover border border-emerald-200"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {hasMore && (
              <button
                type="button"
                onClick={() => setShowAllStamps((v) => !v)}
                className="w-full min-h-[44px] rounded-2xl bg-surface border border-amber-300 text-sm font-extrabold text-rbk-navy hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 cursor-pointer"
              >
                {showAllStamps ? 'ย่อรายการ ▴' : `ดูทั้งหมด (${filteredStops.length} จุด) ▾`}
              </button>
            )}
          </>
        )}
      </div>

      {/* รายละเอียดของวันที่แตะ */}
      {openStop && (() => {
        const isStamped = openStop.status === 'completed';
        const isLocked = !isStamped && openStop.isDateLocked;
        const stamp = stampFor(openStop, lastDay);
        const { m, d } = parseIso(openStop.unlockDate);
        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 animate-tab-enter" onClick={closeDetail}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="stamp-detail-title"
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-[#FFFDF7] border-2 border-b-0 border-ink px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))] animate-pop"
            >
              <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300" />
              <button
                ref={closeRef}
                type="button"
                onClick={closeDetail}
                aria-label="ปิด"
                className="absolute right-3 top-3 w-11 h-11 inline-flex items-center justify-center rounded-full text-[#475569] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-4 pr-10">
                {isStamped ? (
                  <img
                    src={stamp.src}
                    alt={stamp.label}
                    className="w-24 h-24 shrink-0 object-contain animate-pop"
                    style={{ transform: `rotate(${tilt(d)}deg)` }}
                  />
                ) : (
                  <div
                    className={`w-24 h-24 shrink-0 rounded-full border-[3px] flex flex-col items-center justify-center ${
                      isLocked ? 'border-slate-300 bg-slate-50 text-slate-400' : 'border-dashed border-amber-400 bg-surface text-amber-700'
                    }`}
                  >
                    <span className="font-num text-2xl font-extrabold leading-none">{d}</span>
                    <span className="mt-1 text-xs font-bold">{MONTHS_TH[m - 1]}</span>
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#64748B]">
                    วันที่ {openStop.dayNumber} จาก {lastDay} · {thaiDayDate(openStop.unlockDate)}
                  </div>
                  <h4 id="stamp-detail-title" className="font-display text-lg font-extrabold leading-snug text-ink">
                    {openStop.landmarkName}
                  </h4>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-extrabold ${
                      isStamped
                        ? 'bg-emerald-50 border-emerald-300 text-rbk-jade-ink'
                        : isLocked
                          ? 'bg-slate-100 border-slate-300 text-slate-600'
                          : 'bg-amber-50 border-amber-300 text-amber-800'
                    }`}
                  >
                    {isStamped ? <Check className="w-3.5 h-3.5" /> : isLocked ? <Lock className="w-3.5 h-3.5" /> : null}
                    {isStamped ? stamp.label : isLocked ? 'ยังไม่ถึงวันเปิดจุดรับบุญ' : 'เปิดแล้ว — รอเช็กอิน'}
                  </span>
                </div>
              </div>

              {openStop.description && (
                <p className="mt-3 text-base leading-relaxed text-[#334155]">{openStop.description}</p>
              )}
              {isStamped && openStop.checkin?.note && (
                <p className="mt-3 rounded-2xl bg-surface border border-emerald-200 px-3 py-2 text-base text-ink">
                  “{openStop.checkin.note}”
                </p>
              )}
              {openStop.checkin?.bonusPhotoUrl && (
                <img
                  src={openStop.checkin.bonusPhotoUrl}
                  alt={`ภาพความประทับใจ ${openStop.landmarkName}`}
                  className="mt-3 w-full max-h-64 rounded-2xl object-cover border border-emerald-200"
                />
              )}

              {!isStamped && !isLocked && onGoToMap && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenStopId(null);
                    onGoToMap();
                  }}
                  className="rbk-btn rbk-btn-gold w-full py-3 mt-4 text-base font-display focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/50"
                >
                  <MapIcon className="w-5 h-5" />
                  <span>ไปเช็กอินที่แผนที่เส้นทาง</span>
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </section>
  );
}
