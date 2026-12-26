import { useEffect, useRef } from 'react';

export interface BurstTrigger {
  id: number;
  tier: 'medium' | 'large';
}

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  color: string;
  alpha: number;
  decay: number;
}

const MARIGOLD_COLORS = ['#F59E0B', '#D97706', '#FBBF24', '#FDE68A', '#10B981'];

export function PetalBurstCanvas({ trigger }: { trigger: BurstTrigger | null }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!trigger) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const count = trigger.tier === 'large' ? 46 : 26;
    const cx = canvas.width / 2;
    const cy = canvas.height * 0.38;

    const petals: Petal[] = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.4 + Math.random() * (trigger.tier === 'large' ? 6.5 : 4.5);
      return {
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.6,
        size: 6 + Math.random() * 7,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.18,
        color: MARIGOLD_COLORS[Math.floor(Math.random() * MARIGOLD_COLORS.length)],
        alpha: 1,
        decay: 0.012 + Math.random() * 0.01,
      };
    });

    let rafId = 0;
    const step = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;

      for (const p of petals) {
        if (p.alpha <= 0) continue;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14;
        p.vx *= 0.985;
        p.angle += p.spin;
        p.alpha = Math.max(0, p.alpha - p.decay);

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (alive) {
        rafId = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [trigger]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70]"
    />
  );
}
