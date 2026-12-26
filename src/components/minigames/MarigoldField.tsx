/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
import { useEffect, useRef, useState } from 'react';
import { LANTERN_SRC, PETAL_SRC } from '../../lib/minigames';
import type { MinigameFieldProps } from './fieldTypes';

interface FallingItem {
  id: number;
  kind: 'petal' | 'lantern';
  x: number; // % from left (10..90)
  y: number; // % from top (-12..105)
  speed: number; // % per second
  driftAmp: number;
  phase: number;
  size: number;
  points: number;
  variant: 1 | 2 | 3;
}

/** เกมช่วงที่ 1: กลีบดาวเรืองและดวงประทีปตกลงมา แตะเก็บก่อนพ้นขอบล่าง */
export function MarigoldField({ onHit, onMiss }: MinigameFieldProps) {
  const [items, setItems] = useState<FallingItem[]>([]);
  const nextIdRef = useRef(1);
  const onMissRef = useRef(onMiss);
  onMissRef.current = onMiss;

  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();
    let lastFrame = startTime;
    let lastSpawn = 0;

    function spawnItem(now: number) {
      const isLantern = Math.random() < 0.22;
      const id = nextIdRef.current++;
      const item: FallingItem = {
        id,
        kind: isLantern ? 'lantern' : 'petal',
        x: 12 + Math.random() * 76,
        y: -10,
        speed: isLantern ? 24 + Math.random() * 10 : 21 + Math.random() * 11,
        driftAmp: 2 + Math.random() * 3.5,
        phase: Math.random() * Math.PI * 2,
        size: isLantern ? 54 : 46,
        points: isLantern ? 3 : 1,
        variant: ((id % 3) + 1) as 1 | 2 | 3,
      };
      lastSpawn = now;
      setItems((prev) => [...prev.slice(-14), item]);
    }

    function tick(now: number) {
      const dt = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;

      const elapsed = (now - startTime) / 1000;
      const spawnInterval = Math.max(520, 820 - elapsed * 14);
      if (now - lastSpawn >= spawnInterval) {
        spawnItem(now);
      }

      let missedAny = false;
      setItems((prev) => {
        const next: FallingItem[] = [];
        for (const item of prev) {
          const ny = item.y + item.speed * dt;
          if (ny > 106) {
            missedAny = true;
            continue;
          }
          next.push({ ...item, y: ny });
        }
        return next;
      });

      if (missedAny) onMissRef.current();

      rafId = requestAnimationFrame(tick);
    }

    spawnItem(performance.now());
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <>
      {items.map((item) => {
        const sway = Math.sin(item.y * 0.14 + item.phase) * item.driftAmp;
        const isLantern = item.kind === 'lantern';
        return (
          <button
            key={item.id}
            type="button"
            aria-label={isLantern ? 'เก็บดวงประทีป' : 'เก็บกลีบดาวเรือง'}
            onPointerDown={(e) => {
              e.preventDefault();
              setItems((prev) => prev.filter((it) => it.id !== item.id));
              onHit({
                x: item.x,
                y: item.y,
                el: e.currentTarget,
                points: item.points,
                special: isLantern,
                flySrc: isLantern ? LANTERN_SRC : PETAL_SRC[0],
              });
            }}
            style={{
              left: `${item.x + sway}%`,
              top: `${item.y}%`,
              width: `${item.size}px`,
              height: `${isLantern ? Math.round(item.size * 1.25) : item.size}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className="absolute flex items-center justify-center transition-transform active:scale-75 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-[#FDE047]"
          >
            <img
              src={isLantern ? LANTERN_SRC : PETAL_SRC[item.variant - 1]}
              alt=""
              draggable={false}
              className={`w-full h-full object-contain pointer-events-none ${
                isLantern
                  ? 'drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                  : 'drop-shadow-[0_2px_3px_rgba(15,23,42,0.45)]'
              }`}
            />
          </button>
        );
      })}
    </>
  );
}
