/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V4 */
/** "ทำแล้ว" ที่ให้เวลานึกถึงสิ่งที่ทำ: มีสองทางเท่านั้น กดค้างจนจุดทองเต็ม หรือแตะครั้งเดียวให้เต็มเอง ใช้เวลาเท่ากันและได้เท่ากัน */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Loader2 } from 'lucide-react';

const FILL_MS = 1500;
/** ปล่อยก่อนเต็ม จุดทองค่อย ๆ จางกลับ ไม่หายวับ */
const EMPTY_MS = 500;
const POINT = 'M24 3 41 24 24 45 7 24Z';

type Way = 'hold' | 'auto' | null;

interface HoldDoneProps {
  /** กำลังบันทึก */
  busy: boolean;
  /** ปุ่มหลักของหน้านี้หรือไม่ */
  gold: boolean;
  onDone: () => void;
}

export function HoldDone({ busy, gold, onDone }: HoldDoneProps) {
  const box = useRef<HTMLDivElement>(null);
  const [way, setWayState] = useState<Way>(null);
  const wayRef = useRef<Way>(null);
  const [short, setShort] = useState(false);
  const share = useRef(0);
  const raf = useRef(0);
  const sent = useRef(false);
  /** จุดทองเต็มแล้ว นิ้วยังไม่ยก: รอให้ยกก่อนค่อยปิดหน้า นิ้วจะได้ไม่ไปโดนของที่อยู่ข้างหลัง */
  const [full, setFull] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  const draw = (v: number) => {
    share.current = v;
    box.current?.style.setProperty('--fill', String(v));
  };
  const finish = () => {
    wayRef.current = null;
    setWayState(null);
    setFull(false);
    done.current();
  };
  const setWay = useCallback((next: Way) => {
    if (sent.current) return;
    wayRef.current = next;
    setWayState(next);
    if (next) setShort(false);
    cancelAnimationFrame(raf.current);
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - prev));
      prev = now;
      const on = wayRef.current !== null;
      draw(Math.min(1, Math.max(0, share.current + (on ? dt / FILL_MS : -dt / EMPTY_MS))));
      if (on && share.current >= 1) {
        sent.current = true;
        if (wayRef.current === 'hold') setFull(true);
        else finish();
        return;
      }
      if (on || share.current > 0) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // สลับแอประหว่างกดค้าง: ถือว่าปล่อย
  useEffect(() => {
    const away = () => {
      if (sent.current && wayRef.current === 'hold') finish();
      else if (wayRef.current) setWay(null);
    };
    window.addEventListener('blur', away);
    return () => window.removeEventListener('blur', away);
  }, [setWay]);
  // บันทึกไม่สำเร็จ: เริ่มใหม่ได้
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy) {
      sent.current = false;
      draw(0);
    }
    wasBusy.current = busy;
  }, [busy]);

  const toggleAuto = () => setWay(wayRef.current ? null : 'auto');
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!e.repeat && !busy) toggleAuto();
  };
  const release = () => {
    if (wayRef.current !== 'hold') return;
    if (sent.current) return finish();
    setShort(true);
    setWay(null);
  };

  return (
    <div ref={box} className="cs-hold" data-run={way !== null || busy || undefined}>
      <p className="cs-hold-say">
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d={POINT} className="cs-hold-empty" />
          <path d={POINT} className="cs-hold-gold" />
        </svg>
        <span role="status">
          {busy ? 'กำลังจุดเส้นทอง' : full ? 'เต็มแล้ว ปล่อยนิ้วได้เลย' : way ? 'นึกถึงตอนที่ได้ทำ' : short ? 'กดค้างไว้อีกนิด จนจุดทองเต็ม' : 'ทำแล้ว บอกแบบไหนก็ได้'}
        </span>
      </p>
      <div className="cs-hold-ways">
      <button
        type="button"
        className={`cs-btn ${gold ? 'cs-btn-gold' : 'cs-btn-quiet'} cs-hold-btn`}
        disabled={busy}
        aria-busy={busy}
        aria-label="ทำแล้ว กดค้างจนเต็ม"
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* นิ้วจำลองไม่มีให้จับ */
          }
          setWay('hold');
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => e.key === ' ' && e.preventDefault()}
        onClick={(e) => e.detail === 0 && toggleAuto()}
      >
        {busy && <Loader2 aria-hidden="true" className="cs-spin" />}
        <span>กดค้างจนเต็ม</span>
      </button>
      <button type="button" className="cs-btn cs-btn-quiet" disabled={busy} onClick={toggleAuto}>
        {way === 'auto' ? 'หยุดก่อน' : 'แตะว่าทำแล้ว'}
      </button>
      </div>
    </div>
  );
}
