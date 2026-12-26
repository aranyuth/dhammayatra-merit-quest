/* Hallmark · pre-emit critique: P5 H4 E4 S5 R4 V5 */
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

/** สีจาก DESIGN.md ของเกม + โทนกลางคืน/รุ่งเช้าสำหรับคัตซีน */
export const C = {
  ink: '#172033', white: '#FFFFFF', gold: '#FCBD1E', goldSoft: '#FFFBEB', sky: '#11A2FC', skyDeep: '#0284C7', skySoft: '#E0F2FE',
  navy: '#2B3BBA', jade: '#10B981', crimson: '#C50E44', night: '#0B1430', nightMid: '#1B2A5C', dusk: '#F7A65A', dawn: '#FFD9A0', glow: '#FFC65C',
};
export const g = (f: string) => staticFile(`game/${f}`);
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const ip = (f: number, a: number, b: number, from: number, to: number, e = Easing.inOut(Easing.cubic)) => interpolate(f, [a, b], [from, to], { ...clamp, easing: e });
export const pop = (f: number, at: number, damping = 11, stiffness = 130) => spring({ frame: f - at, fps: 30, config: { damping, stiffness, mass: 0.8 } });
export const ink = (w: number) => ({ WebkitTextStroke: `${w}px ${C.ink}`, paintOrder: 'stroke fill' as const });

export const Sky: React.FC<{ stops: string[]; children?: React.ReactNode }> = ({ stops, children }) => <AbsoluteFill style={{ background: `linear-gradient(180deg, ${stops.join(',')})` }}>{children}</AbsoluteFill>;

export const Stars: React.FC<{ n?: number; o?: number }> = ({ n = 130, o = 1 }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: o }}>{Array.from({ length: n }, (_, i) => {
    const s = 1.5 + random(`s${i}`) * 3.5;
    return <div key={i} style={{ position: 'absolute', left: `${random(`x${i}`) * 100}%`, top: `${random(`y${i}`) * 62}%`, width: s, height: s, borderRadius: '50%', background: C.goldSoft, opacity: 0.35 + 0.5 * Math.abs(Math.sin(f * 0.045 + i)) }} />;
  })}</AbsoluteFill>;
};

export const Rays: React.FC<{ x?: string; y?: string; o?: number; color?: string; speed?: number }> = ({ x = '50%', y = '50%', o = 0.5, color = 'rgba(255,255,255,.8)', speed = 0.25 }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: o, background: `repeating-conic-gradient(from ${f * speed}deg at ${x} ${y}, ${color} 0deg 7deg, transparent 7deg 20deg)`, maskImage: `radial-gradient(circle at ${x} ${y}, black 0%, transparent 62%)` }} />;
};

export const Glow: React.FC<{ x: number; y: number; r: number; color?: string; o?: number }> = ({ x, y, r, color = C.glow, o = 1 }) =>
  <div style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: '50%', opacity: o, background: `radial-gradient(circle, ${color} 0%, transparent 68%)`, mixBlendMode: 'screen' }} />;

export const Petals: React.FC<{ n?: number; seed?: string; speed?: number; size?: number; o?: number; burstAt?: number }> = ({ n = 26, seed = 'p', speed = 1, size = 46, o = 1, burstAt }) => {
  const f = useCurrentFrame(); const { width: W, height: H } = useVideoConfig(); const tall = H > W;
  return <AbsoluteFill style={{ opacity: o }}>{Array.from({ length: n }, (_, i) => {
    const r = (k: string) => random(`${seed}${k}${i}`);
    const sz = size * (0.5 + r('z') * 1.1); let x: number, y: number, op = 1;
    if (burstAt !== undefined) {
      const t = Math.max(0, f - burstAt) / 30; const a = r('a') * Math.PI * 2; const v = 700 + r('v') * 1100;
      const d = (1 - Math.exp(-t * 2.2)) / 2.2 * v; x = W / 2 + Math.cos(a) * d * (tall ? 0.8 : 1.35); y = (tall ? 760 : 520) + Math.sin(a) * d * (tall ? 1.3 : 0.8) + 190 * t * t; op = t <= 0 ? 0 : Math.max(0, 1 - Math.max(0, t - 2) / 1.2);
    } else {
      const p = (r('y') * (H + 220) + f * speed * (3 + r('v') * 4)) % (H + 220); y = p - 110; x = r('x') * (W + 180) - 90 + Math.sin(f * 0.03 + i) * 70 + p * 0.12;
    }
    const near = r('z') > 0.86;
    return <Img key={i} src={g(i % 5 === 0 ? 'petal-marigold-1.webp' : 'petal-marigold-3.webp')} style={{ position: 'absolute', left: x, top: y, width: near ? sz * 2 : sz, opacity: op, filter: near ? 'blur(5px)' : undefined, transform: `rotate(${f * (r('w') * 5 - 2.5) + i * 40}deg) rotateY(${f * 5 + i * 30}deg)` }} />;
  })}</AbsoluteFill>;
};

export const Embers: React.FC<{ n?: number; o?: number; seed?: string }> = ({ n = 40, o = 1, seed = 'e' }) => {
  const f = useCurrentFrame(); const { width: W, height: H } = useVideoConfig();
  return <AbsoluteFill style={{ opacity: o, mixBlendMode: 'screen' }}>{Array.from({ length: n }, (_, i) => {
    const r = (k: string) => random(`${seed}${k}${i}`); const p = (r('y') * (H + 100) + f * (1 + r('v') * 2.4)) % (H + 100); const s = 6 + r('s') * 16;
    return <div key={i} style={{ position: 'absolute', left: r('x') * W + Math.sin(f * 0.04 + i) * 34, top: H + 30 - p, width: s, height: s, borderRadius: '50%', background: `radial-gradient(circle, ${C.goldSoft}, ${C.glow} 35%, transparent 70%)`, opacity: 0.35 + 0.6 * Math.abs(Math.sin(f * 0.07 + i * 2)) }} />;
  })}</AbsoluteFill>;
};

const PUFF = [[0, 0, 150], [110, -46, 180], [250, -20, 170], [370, 22, 130], [-90, 34, 110], [180, 44, 190]];
export const Clouds: React.FC<{ y: number; s?: number; speed?: number; o?: number; color?: string; seed?: string; n?: number }> = ({ y, s = 1, speed = 1, o = 0.95, color = '#fff', seed = 'c', n = 4 }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: o, filter: `blur(${9 * s}px)` }}>{Array.from({ length: n }, (_, i) => {
    const span = 2700; const x = ((random(seed + i) * 500 + i * (span / n) - f * speed) % span + span) % span - 500;
    return PUFF.map(([dx, dy, r], k) => <div key={`${i}-${k}`} style={{ position: 'absolute', left: x + dx * s, top: y + dy * s + random(seed + 'y' + i) * 80 * s, width: r * s, height: r * s * 0.78, borderRadius: '50%', background: color }} />);
  })}</AbsoluteFill>;
};

export const Hills: React.FC<{ y: number; amp: number; color: string; seed: number; dx?: number }> = ({ y, amp, color, seed, dx = 0 }) => {
  const { width: W, height: H } = useVideoConfig();
  const pts = Array.from({ length: 50 }, (_, i) => { const x = i * 45 - 100; const u = (x + dx) / 420; return `${x},${y - amp * (0.5 * Math.sin(u + seed) + 0.32 * Math.sin(u * 2.3 + seed * 3) + 0.2 * Math.sin(u * 4.1 + seed))}`; });
  return <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}><polygon points={`-100,${H + 10} ${pts.join(' ')} 2110,${H + 10}`} fill={color} /></svg>;
};

export const Lamp: React.FC<{ x: number; y: number; h: number; lit: number; i?: number; blur?: number }> = ({ x, y, h, lit, i = 0, blur = 0 }) => {
  const f = useCurrentFrame(); const w = h * 512 / 896; const fl = 0.9 + 0.07 * Math.sin(f * 0.5 + i * 2) + 0.05 * Math.sin(f * 0.23 + i);
  return <div style={{ position: 'absolute', left: x - w / 2, top: y - h, width: w, height: h, filter: blur ? `blur(${blur}px)` : undefined }}>
    <div style={{ position: 'absolute', left: '50%', top: '26%', width: h * 1.25, height: h * 1.25, transform: 'translate(-50%,-50%)', borderRadius: '50%', background: `radial-gradient(circle, rgba(255,198,92,.62) 0%, rgba(255,160,60,.2) 34%, transparent 68%)`, opacity: lit * fl, mixBlendMode: 'screen' }} />
    <div style={{ position: 'absolute', left: '50%', top: '97%', width: h * 1.0, height: h * 0.2, transform: 'translate(-50%,-50%)', borderRadius: '50%', background: 'radial-gradient(ellipse, rgba(255,190,90,.5), transparent 70%)', opacity: lit * fl }} />
    <Img src={g('lamp-stand-unlit.png')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', filter: `brightness(${0.34 + 0.66 * lit})` }} />
    <Img src={g('lamp-stand-lit.png')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: lit }} />
  </div>;
};

/** แถวโคมตั้งบนลาน มองแบบเพอร์สเปกทีฟ: litAt(คอลัมน์, แถว) คืนเฟรมที่ไฟติด */
export const LampCourt: React.FC<{ litAt: (c: number, r: number) => number; dolly?: number; rows?: number; skipCenter?: boolean; horizon?: number; k?: number }> = ({ litAt, dolly = 0, rows = 7, skipCenter, horizon = 560, k = 1 }) => {
  const f = useCurrentFrame(); const { width: W } = useVideoConfig(); const out: React.ReactNode[] = [];
  for (let r = rows - 1; r >= 0; r--) {
    const z = 1 + r * 0.75 + dolly; if (z < 0.42) continue;
    for (let c = -6; c <= 6; c++) {
      if (skipCenter && Math.abs(c) < 1) continue;
      const x = W / 2 + (c * 330 * k) / z; const h = (430 * k) / z; if (x < -200 || x > W + 200) continue;
      out.push(<Lamp key={`${r}:${c}`} x={x} y={horizon + (450 * k) / z} h={h} i={r * 13 + c} lit={ip(f, litAt(c, r), litAt(c, r) + 9, 0, 1)} blur={z < 0.8 ? 5 : 0} />);
    }
  }
  return <>{out}</>;
};

export const Monk: React.FC<{ x: number; y: number; h: number; i: number; flip?: boolean; dark?: number }> = ({ x, y, h, i, flip, dark = 0 }) => {
  const f = useCurrentFrame(); const k = Math.floor(f / 6 + i * 1.3) % 4; const bob = Math.abs(Math.sin((f / 12 + i * 0.65) * Math.PI)) * h * 0.012;
  return <div style={{ position: 'absolute', left: x - h / 2, top: y - h - bob, width: h, height: h, transform: flip ? 'scaleX(-1)' : undefined, filter: dark ? `brightness(${1 - dark})` : undefined, backgroundImage: `url(${g('dhammayatra-monk-walk-sheet.png')})`, backgroundSize: '400% 100%', backgroundPosition: `${(k / 3) * 100}% 0` }} />;
};

export const Bars: React.FC<{ h?: number }> = ({ h = 104 }) => <><div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h, background: '#000' }} /><div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h, background: '#000' }} /></>;

/** คำบรรยายในคัตซีน */
export const Sub: React.FC<{ from: number; to: number; children: React.ReactNode; who?: string; style?: React.CSSProperties }> = ({ from, to, children, who, style }) => {
  const f = useCurrentFrame(); const o = Math.min(ip(f, from, from + 9, 0, 1), ip(f, to, to + 8, 1, 0)); if (o <= 0) return null;
  return <div style={{ position: 'absolute', left: 0, right: 0, bottom: 14, textAlign: 'center', opacity: o, transform: `translateY(${(1 - ip(f, from, from + 12, 0, 1)) * 16}px)`, fontWeight: 700, fontSize: 52, lineHeight: 1.45, color: C.white, ...ink(9), ...style }}>{who && <span style={{ color: C.gold }}>{who} </span>}{children}</div>;
};

export const Logo: React.FC<{ at: number; scale?: number }> = ({ at, scale = 1 }) => {
  const f = useCurrentFrame(); const a = ip(f, at, at + 8, 0, 1, Easing.out(Easing.quad)); const s = 1 + (1 - ip(f, at, at + 11, 0, 1, Easing.out(Easing.exp))) * 1.5; const q = pop(f, at + 10, 10, 150);
  const sweep = ip(f, at + 20, at + 52, -40, 140, Easing.inOut(Easing.quad));
  return <div style={{ position: 'relative', width: 1300, height: 560, transform: `scale(${scale})`, textAlign: 'center' }}>
    <div style={{ position: 'absolute', inset: '0 0 auto 0', fontWeight: 800, fontSize: 250, lineHeight: 1.36, opacity: a, transform: `scale(${s})`, whiteSpace: 'nowrap' }}>
      <span style={{ position: 'absolute', left: 0, right: 0, top: 12, color: C.ink, WebkitTextStroke: `44px ${C.ink}`, strokeLinejoin: 'round' }}>ธรรมยาตรา</span>
      <span style={{ position: 'absolute', left: 0, right: 0, color: C.white, WebkitTextStroke: `26px ${C.white}`, strokeLinejoin: 'round' }}>ธรรมยาตรา</span>
      <span style={{ position: 'relative', color: 'transparent', backgroundClip: 'text', WebkitBackgroundClip: 'text', backgroundImage: `linear-gradient(105deg, transparent ${sweep - 12}%, rgba(255,255,255,.95) ${sweep}%, transparent ${sweep + 12}%), linear-gradient(180deg, #FFE27A 22%, ${C.gold} 52%, #E07A0B 84%)` }}>ธรรมยาตรา</span>
    </div>
    <div style={{ position: 'absolute', left: '50%', top: 330, width: 760, height: 190, marginLeft: -380, transform: `scale(${q})`, opacity: Math.min(1, q * 2) }}>
      <Img src={g('champion-ribbon.png')} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 92, color: C.crimson, letterSpacing: 2, paddingBottom: 6 }}>เควสต์</div>
    </div>
  </div>;
};

/** หัวข้อฟีเจอร์ */
export const Head: React.FC<{ at: number; out?: number; lines: string[]; note?: string; x?: number; y?: number; size?: number; align?: 'left' | 'center'; dark?: boolean }> = ({ at, out = 9999, lines, note, x = 130, y = 300, size = 128, align = 'left', dark }) => {
  const f = useCurrentFrame(); const o = ip(f, out, out + 7, 1, 0); if (f < at || o <= 0) return null;
  return <div style={{ position: 'absolute', left: align === 'center' ? 0 : x, right: align === 'center' ? 0 : undefined, top: y, textAlign: align, opacity: o }}>
    {lines.map((l, i) => { const s = pop(f, at + i * 4, 13, 150); return <div key={i} style={{ fontWeight: 800, fontSize: size, lineHeight: 1.36, whiteSpace: 'nowrap', color: i === 0 ? C.gold : C.white, ...ink(size * 0.13), transform: `translateY(${(1 - s) * 70}px) rotate(${(1 - s) * -3}deg)`, transformOrigin: 'left bottom', opacity: Math.min(1, s * 1.6), filter: `drop-shadow(0 ${size * 0.06}px 0 ${C.ink})` }}>{l}</div>; })}
    {note && <div style={{ marginTop: 20, display: 'inline-block', fontWeight: 700, fontSize: 40, lineHeight: 1.5, padding: '8px 30px', borderRadius: 999, background: dark ? C.gold : C.white, color: C.ink, border: `5px solid ${C.ink}`, boxShadow: `0 7px 0 ${C.ink}`, opacity: ip(f, at + 12, at + 20, 0, 1), transform: `translateY(${ip(f, at + 12, at + 22, 26, 0)}px)` }}>{note}</div>}
  </div>;
};

/** การ์ดแสดงหน้าจอเกมจริง: กรอบเส้นหมึกตามสไตล์เกม ไม่วาดตัวเครื่องโทรศัพท์ */
export const Screen: React.FC<{ x: number; y: number; h: number; rx?: number; ry?: number; rz?: number; s?: number; o?: number; children: React.ReactNode }> = ({ x, y, h, rx = 0, ry = 0, rz = 0, s = 1, o = 1, children }) => {
  const w = h * 390 / 844;
  return <div style={{ position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h, perspective: 1800, opacity: o }}>
    <div style={{ width: '100%', height: '100%', borderRadius: 38, overflow: 'hidden', background: C.white, border: `8px solid ${C.ink}`, boxShadow: `0 14px 0 ${C.ink}, 0 50px 90px rgba(11,20,48,.42)`, transform: `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})` }}>{children}</div>
  </div>;
};
export const Flash: React.FC<{ at: number; len?: number; color?: string }> = ({ at, len = 14, color = '#fff' }) => { const f = useCurrentFrame(); return f < at - 3 || f > at + len ? null : <AbsoluteFill style={{ background: color, opacity: f < at ? ip(f, at - 3, at, 0, 1) : ip(f, at, at + len, 1, 0, Easing.out(Easing.quad)) }} />; };
export const shake = (f: number, at: number, amp = 16) => { const t = f - at; if (t < 0 || t > 16) return ''; const k = amp * Math.exp(-t / 5); return `translate(${Math.sin(t * 2.7) * k}px, ${Math.cos(t * 3.3) * k}px)`; };
