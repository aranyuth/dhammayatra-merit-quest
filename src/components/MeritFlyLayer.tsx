/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
import { useEffect, useRef, type RefObject } from 'react';

const STAR_COUNT = 5;
const FLY_MS = 820;
const STAGGER_MS = 70;

/**
 * "+N ดวงบุญ" ลอยขึ้นกลางจอ แล้วดาวบุญ 5 ดวงบินไปเข้าตัวนับบนแถบหัว
 * onArrive: ดาวดวงแรกถึงตัวนับ (เริ่มนับเลขขึ้น) · onDone: ดาวดวงสุดท้ายถึงแล้ว
 */
export function MeritFlyLayer({
  amount,
  targetRef,
  onArrive,
  onDone,
}: {
  amount: number;
  targetRef: RefObject<HTMLElement | null>;
  onArrive: () => void;
  onDone: () => void;
}) {
  const starRefs = useRef<Array<HTMLImageElement | null>>([]);
  const arriveRef = useRef(onArrive);
  const doneRef = useRef(onDone);
  arriveRef.current = onArrive;
  doneRef.current = onDone;

  useEffect(() => {
    const target = targetRef.current?.getBoundingClientRect();
    const originX = window.innerWidth / 2;
    const originY = window.innerHeight * 0.52;
    if (!target) {
      arriveRef.current();
      doneRef.current();
      return;
    }
    const dx = target.left + target.width / 2 - originX;
    const dy = target.top + target.height / 2 - originY;

    let arrived = false;
    const anims = starRefs.current.map((el, i) => {
      if (!el) return null;
      // กระจายออกเป็นวงก่อน แล้วโค้งเข้าหาตัวนับ
      const angle = (i / STAR_COUNT) * Math.PI * 2 - Math.PI / 2;
      const sx = Math.cos(angle) * 46;
      const sy = Math.sin(angle) * 34;
      const anim = el.animate(
        [
          { transform: 'translate(-50%, -50%) translate(0px, 0px) scale(0.4)', opacity: 0 },
          { transform: `translate(-50%, -50%) translate(${sx}px, ${sy}px) scale(1.1)`, opacity: 1, offset: 0.28 },
          { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(0.45)`, opacity: 0.95 },
        ],
        { duration: FLY_MS, delay: 260 + i * STAGGER_MS, easing: 'cubic-bezier(0.45, 0, 0.7, 0.2)', fill: 'both' },
      );
      anim.onfinish = () => {
        if (!arrived) {
          arrived = true;
          arriveRef.current();
        }
      };
      return anim;
    });
    const last = anims.filter(Boolean).pop();
    if (last) last.onfinish = () => {
      if (!arrived) {
        arrived = true;
        arriveRef.current();
      }
      doneRef.current();
    };
    return () => anims.forEach((a) => a?.cancel());
  }, [targetRef]);

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" aria-hidden="true">
      <div
        className="absolute left-1/2 top-[52%] animate-merit-gain-label rbk-pill bg-gradient-to-b from-[#FDE047] to-rbk-gold border-2 border-ink shadow-[0_3px_0_var(--rbk-ink)] px-3.5 py-1 font-num text-lg font-extrabold text-ink whitespace-nowrap"
      >
        +{amount.toLocaleString()} ดวงบุญ
      </div>
      {Array.from({ length: STAR_COUNT }).map((_, i) => (
        <img
          key={i}
          ref={(el) => {
            starRefs.current[i] = el;
          }}
          src="/assets/game/merit-star.webp"
          alt=""
          width={40}
          height={40}
          className="absolute left-1/2 top-[52%] w-10 h-10 opacity-0 drop-shadow-[0_2px_3px_rgba(23,32,51,0.3)]"
          style={{ transform: 'translate(-50%, -50%)' }}
        />
      ))}
    </div>
  );
}
