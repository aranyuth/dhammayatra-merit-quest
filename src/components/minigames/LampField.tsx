/* Hallmark · pre-emit critique: P4 H4 E4 S5 R4 V4 */
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { LAMP_LIT_SRC, LAMP_UNLIT_SRC } from '../../lib/minigames';
import { COURT_BONUS, LAMP_COUNT, lightLamp, litCount, newCourt, stepCourt, type Lamp } from '../../lib/lampCourt';
import type { MinigameFieldProps } from './fieldTypes';

/** 3 แถวจากไกลมาใกล้: แถวหน้าโคมใหญ่กว่า ปุ่มแตะกว้างอย่างน้อย 44px ทุกแถวที่จอ 320px */
const ROWS = [
  { bottom: 62, lampH: 76, xs: [17, 39, 61, 83] },
  { bottom: 33, lampH: 88, xs: [14.5, 38, 62, 85.5] },
  { bottom: 3, lampH: 98, xs: [12.5, 37.5, 62.5, 87.5] },
] as const;

const SPOTS = ROWS.flatMap((row) => row.xs.map((x) => ({ x, bottom: row.bottom, lampH: row.lampH })));

const TICK_MS = 100;
const CELEBRATE_MS = 1100;

/** เกมช่วงที่ 2: โคมตั้งเรียงบนลาน แตะดวงที่มีวงทองให้ติดไฟจนสว่างครบทั้งลาน */
export function LampField({ onHit, onMiss, onBonus }: MinigameFieldProps) {
  const [court, setCourt] = useState<Lamp[]>(() => stepCourt(newCourt(), performance.now()).court);
  const courtRef = useRef(court);
  const pausedUntilRef = useRef(0);
  const callbacksRef = useRef({ onMiss, onBonus });
  callbacksRef.current = { onMiss, onBonus };

  function commit(next: Lamp[]) {
    courtRef.current = next;
    setCourt(next);
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (now < pausedUntilRef.current) return;
      // ลานเต็มและฉลองจบแล้ว: เริ่มลานใหม่
      const current = litCount(courtRef.current) === LAMP_COUNT ? newCourt() : courtRef.current;
      const { court: next, missed } = stepCourt(current, now);
      if (next !== courtRef.current) commit(next);
      if (missed) callbacksRef.current.onMiss();
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  function handleTap(index: number, el: HTMLElement) {
    const next = lightLamp(courtRef.current, index);
    if (!next) return;
    commit(next);
    const spot = SPOTS[index];
    onHit({ x: spot.x, y: 100 - spot.bottom - 18, el, points: 1, special: false, flySrc: LAMP_LIT_SRC });
    if (litCount(next) === LAMP_COUNT) {
      pausedUntilRef.current = performance.now() + CELEBRATE_MS;
      callbacksRef.current.onBonus({ x: 50, y: 40, points: COURT_BONUS });
    }
  }

  const lit = litCount(court);
  const full = lit === LAMP_COUNT;

  return (
    <div className="lamp-court absolute inset-0">
      {/* ยิ่งจุดได้มาก ลานยิ่งสว่าง */}
      <div
        aria-hidden="true"
        className="lamp-court-glow pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{ opacity: lit / LAMP_COUNT }}
      />

      {court.map((lamp, i) => {
        const spot = SPOTS[i];
        const isCalling = lamp.kind === 'calling';
        const isLit = lamp.kind === 'lit';
        return (
          <button
            key={i}
            type="button"
            aria-label={isLit ? `โคมที่ ${i + 1} จุดแล้ว` : isCalling ? `จุดโคมที่ ${i + 1}` : `โคมที่ ${i + 1} ยังไม่ถึงรอบ`}
            aria-disabled={!isCalling}
            onPointerDown={(e) => {
              e.preventDefault();
              handleTap(i, e.currentTarget);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              handleTap(i, e.currentTarget);
            }}
            style={{ left: `${spot.x}%`, bottom: `${spot.bottom}%`, height: spot.lampH }}
            className={`absolute flex w-[22%] min-w-11 -translate-x-1/2 items-end justify-center rounded-2xl focus-visible:outline-2 focus-visible:outline-rbk-gold ${
              isCalling ? 'z-10 cursor-pointer active:scale-95' : 'cursor-default'
            }`}
          >
            <span className="pointer-events-none relative block h-full" style={{ aspectRatio: '204 / 416' }}>
              {isLit && <span className="lamp-lit-glow absolute" aria-hidden="true" />}
              {isCalling && (
                <>
                  <span className="lamp-call-ring absolute" aria-hidden="true" />
                  <ChevronDown className="lamp-call-mark absolute text-rbk-gold" strokeWidth={4} aria-hidden="true" />
                </>
              )}
              <img
                src={LAMP_UNLIT_SRC}
                alt=""
                draggable={false}
                className={`absolute inset-0 h-full w-full ${isCalling || isLit ? '' : 'lamp-idle'}`}
              />
              <img
                src={LAMP_LIT_SRC}
                alt=""
                draggable={false}
                className={`absolute inset-0 h-full w-full transition-opacity duration-200 ${isLit ? 'opacity-100' : 'opacity-0'}`}
              />
            </span>
          </button>
        );
      })}

      {full && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center" role="status">
          <span className="mg-badge rounded-full border-2 border-ink bg-rbk-gold px-4 py-1 font-display text-base font-extrabold text-ink shadow-[0_3px_0_var(--rbk-ink)]">
            สว่างทั้งลาน!
          </span>
        </div>
      )}
    </div>
  );
}
