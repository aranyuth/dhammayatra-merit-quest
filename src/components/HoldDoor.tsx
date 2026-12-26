import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

const HOLD_MS = 5000;
/** ขยับนิ้วได้เท่านี้ (px) ก่อนถือว่าเลิกกด */
const SLOP = 24;

/** ทางเข้าลับ: กดค้างครบ 5 วินาทีแล้วเปิด วงแหวนเริ่มเดินหลังวินาทีแรก แตะสั้น ๆ จึงไม่มีอะไรเกิดขึ้น */
export function HoldDoor({ onOpen, className = '', children }: { onOpen: () => void; className?: string; children: ReactNode }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const from = useRef({ id: -1, x: 0, y: 0 });

  const stop = () => {
    window.clearTimeout(timer.current);
    from.current.id = -1;
    setHolding(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const start = (e: PointerEvent<HTMLSpanElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    setHolding(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      stop();
      navigator.vibrate?.(30);
      onOpen();
    }, HOLD_MS);
  };
  const move = (e: PointerEvent<HTMLSpanElement>) => {
    const f = from.current;
    if (f.id === e.pointerId && Math.hypot(e.clientX - f.x, e.clientY - f.y) > SLOP) stop();
  };

  return (
    <span
      className={`hold-door ${className}`}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      {children}
      {holding && (
        <svg className="hold-door-ring" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="22" pathLength={1} />
        </svg>
      )}
    </span>
  );
}
