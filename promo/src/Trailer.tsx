/* Hallmark · pre-emit critique: P5 H4 E4 S5 R4 V5 */
import React from 'react';
import { AbsoluteFill, Audio, Easing, Img, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { Bars, C, Clouds, Embers, Flash, Glow, Head, Hills, Lamp, LampCourt, Logo, Monk, Petals, Rays, Screen, Sky, Stars, Sub, clamp, g, ink, ip, pop, shake } from './fx';

const wait = delayRender('fonts');
Promise.all([['Medium', 500], ['Bold', 700], ['ExtraBold', 800]].map(async ([n, w]) => { const ff = new FontFace('Kanit', `url(${staticFile(`fonts/Kanit-${n}.ttf`)})`, { weight: String(w) }); await ff.load(); (document.fonts as unknown as { add: (x: FontFace) => void }).add(ff); })).then(() => continueRender(wait));

const S = 30;
export const Clip: React.FC<{ src: string; from?: number; rate?: number }> = ({ src, from = 0, rate = 1 }) => <OffthreadVideo muted src={staticFile(`clips/${src}.mp4`)} startFrom={from} playbackRate={rate} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />;
export const Day: React.FC<{ zoom?: number; dx?: number; blur?: number; bright?: number }> = ({ zoom = 1.1, dx = 0, blur = 0, bright = 1 }) => <AbsoluteFill style={{ overflow: 'hidden', background: C.sky }}><Img src={g('merit-passport-map.jpg')} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom}) translateX(${dx}px)`, filter: `blur(${blur}px) brightness(${bright})` }} /></AbsoluteFill>;

/** 0–6 · คัตซีน: ประทีปดวงแรก */
const FirstLight: React.FC = () => {
  const f = useCurrentFrame(); const dolly = ip(f, 0, 195, -0.12, 0.62, Easing.inOut(Easing.quad)); const dome = ip(f, 84, 160, 0, 1);
  return <Sky stops={[C.night, '#13204C 45%', '#2B2A55 62%', '#120F2A']}>
    <Stars />
    <div style={{ position: 'absolute', left: 960 - 760, top: 60 + f * 0.12, width: 1520, height: 855, opacity: dome, maskImage: 'radial-gradient(ellipse 46% 40% at 50% 46%, black 45%, transparent 100%)' }}><Img src={g('day-finale.webp')} style={{ width: '100%', height: '100%' }} /></div>
    <Glow x={960} y={470} r={760} o={dome * 0.35} />
    <AbsoluteFill style={{ background: `linear-gradient(180deg, transparent 50%, rgba(60,36,40,${0.25 + 0.4 * dome}) 62%, rgba(18,12,30,.92) 100%)` }} />
    <LampCourt dolly={dolly} litAt={(c, r) => (c === 0 && r === 0 ? 16 : 52 + (Math.abs(c) * 7 + r * 11))} />
    <Embers o={ip(f, 60, 130, 0.15, 1)} />
    <Bars /><Sub from={30} to={142}>ทุกเส้นทางบุญ... เริ่มต้นจากก้าวเล็กๆ เพียงก้าวเดียว</Sub>
  </Sky>;
};

/** 6–11.4 · คัตซีน: ขบวนธรรมยาตรายามเช้า */
const Procession: React.FC = () => {
  const f = useCurrentFrame(); const pan = f * 2.1;
  return <Sky stops={['#3B4A93', '#A56E9E 32%', C.dusk + ' 58%', C.dawn + ' 72%']}>
    <Glow x={960} y={690 - f * 0.9} r={820} color="#FFE9B0" /><div style={{ position: 'absolute', left: 860, top: 600 - f * 0.9, width: 200, height: 200, borderRadius: '50%', background: '#FFF6DA', boxShadow: '0 0 120px 60px rgba(255,236,180,.8)' }} />
    <Clouds y={190} s={1.1} speed={0.7} o={0.5} color="#FFD9C4" seed="m" />
    <Hills y={700} amp={90} color="#8A5F93" seed={1.3} dx={pan * 0.25} /><Hills y={770} amp={64} color="#5E4577" seed={4.1} dx={pan * 0.5} />
    <Hills y={850} amp={16} color="#3E3158" seed={2.2} dx={pan} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: 852, bottom: 0, background: 'linear-gradient(180deg,#F2A53C,#C9651E 40%,#4A2B3E)' }} />
    {Array.from({ length: 46 }, (_, i) => { const x = ((i * 47 + pan * 1.6) % 2160) - 110; return <Img key={i} src={g(i % 3 ? 'petal-marigold-3.webp' : 'petal-marigold-1.webp')} style={{ position: 'absolute', left: x, top: 862 + ((i * 37) % 92), width: 40 + (i * 7) % 26, opacity: 0.9 }} />; })}
    {Array.from({ length: 9 }, (_, i) => <React.Fragment key={i}><div style={{ position: 'absolute', left: 250 + i * 225 - f * 1.5 - 90, top: 904, width: 250, height: 24, borderRadius: '50%', background: 'rgba(50,20,40,.4)', filter: 'blur(7px)' }} /><Monk x={250 + i * 225 - f * 1.5} y={926} h={430} i={i} dark={0.08} /></React.Fragment>)}
    <Petals n={30} seed="q" /><AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 55%, transparent 45%, rgba(40,16,48,.5))' }} />
    <Bars /><Sub from={12} to={132}>และเบื้องหลังทุกย่างก้าว... คือหัวใจของอาสาสมัครอย่างคุณ</Sub>
  </Sky>;
};

/** 11.4–14 · คัตซีน: น้องหมี */
const BearIn: React.FC = () => {
  const f = useCurrentFrame(); const s = pop(f, 4, 14, 120); const go = ip(f, 52, 80, 0, 1, Easing.in(Easing.cubic)); const b = Math.sin(f * 0.42) * (f > 14 && f < 52 ? 12 : 0);
  return <AbsoluteFill><Day zoom={1.18 + f * 0.0016 + go * 0.5} blur={3} /><Rays y="60%" o={0.4} />
    <Clouds y={860} s={1.6} speed={3} seed="b" n={5} />
    <Img src={g('guide-bear-cheer.webp')} style={{ position: 'absolute', left: 960 - 300, top: 130 + (1 - s) * 950 + b, width: 600, transform: `scale(${1 + go * 0.5 + (1 - s) * 0.1}, ${1 + go * 0.5 - (1 - s) * 0.1}) rotate(${Math.sin(f * 0.2) * 2.4}deg)`, transformOrigin: '50% 80%', filter: 'drop-shadow(0 26px 30px rgba(11,20,48,.35))' }} />
    <Petals n={22} seed="bb" speed={2} />
    {f > 44 && <><Glow x={712} y={330} r={ip(f, 44, 80, 40, 2300, Easing.in(Easing.cubic))} color="#FFF4CC" /><Img src={g('merit-star.webp')} style={{ position: 'absolute', left: 712 - 90, top: 330 - 90, width: 180, transform: `scale(${ip(f, 44, 80, 0.2, 7, Easing.in(Easing.cubic))}) rotate(${f * 9}deg)` }} /></>}
    <Bars /><Sub from={14} to={62} who="น้องหมี:">ไปเก็บดวงบุญด้วยกันนะครับ!</Sub>
  </AbsoluteFill>;
};

/** 14–18 · ชื่อเกม */
const Title: React.FC = () => {
  const f = useCurrentFrame();
  return <AbsoluteFill><div style={{ position: 'absolute', inset: 0, transform: shake(f, 9) }}><Day zoom={1.3 - 0.16 * ip(f, 0, 130, 0, 1, Easing.out(Easing.cubic))} /><AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 42%, rgba(255,255,255,.75), rgba(17,162,252,.1) 55%, rgba(11,20,48,.35))' }} /><Rays y="42%" o={0.75} speed={0.4} />
    <div style={{ position: 'absolute', left: 310, top: 210 + Math.sin(f * 0.07) * 6 }}><Logo at={0} /></div>
    <Clouds y={900} s={1.5} speed={1.6} seed="t" n={5} />
    <Petals n={70} seed="burst" burstAt={8} size={62} /></div><Flash at={0} len={16} /></AbsoluteFill>;
};

export const DAYS = ['newyear', 'welcome-lotus', 'lantern-lotus', 'welcome-songpinong', 'lantern-songpinong', 'sanghadana', 'welcome-bangpla', 'chitangme-yai', 'alms-bangpla', 'welcome-dhammakaya', 'alms-whiteroad', 'finale'];
/** 18–24 · แผนที่ 31 วัน */
const MapScene: React.FC = () => {
  const f = useCurrentFrame(); const s = pop(f, 3, 14, 90);
  return <Sky stops={['#0B8FE6', '#5CC3FF 55%', '#D9F1FF']}><Rays x="72%" y="40%" o={0.3} /><Clouds y={150} speed={1.4} s={0.9} o={0.8} seed="k" />
    {DAYS.map((d, i) => { const row = i % 2; const x = ((i * 330 - f * (row ? 5.2 : 3.6) + 3960) % 3960) - 480; return <div key={d} style={{ position: 'absolute', left: x, top: row ? 806 : 44, width: row ? 440 : 330, borderRadius: 24, overflow: 'hidden', border: `6px solid ${C.ink}`, boxShadow: `0 9px 0 ${C.ink}`, transform: `translateY(${Math.sin(f * 0.05 + i) * 9 + (1 - pop(f, i % 6 * 2, 14)) * (row ? 420 : -420)}px) rotate(${(i % 3 - 1) * 2}deg)` }}><Img src={g(`day-${d}.webp`)} style={{ width: '100%', display: 'block' }} /></div>; })}
    <Head at={8} lines={['31 วัน', '31 จุดหมาย']} y={262} size={150} note="แต่ละวัน มีเรื่องราวให้ค้นพบ" />
    <Screen x={1440} y={540 + (1 - s) * 1100} h={1000} ry={-13 + f * 0.05} rx={3} rz={2} s={0.97 + f * 0.0003}><Clip src="map" /></Screen>
  </Sky>;
};

/** 24–30 · วงรอบประจำวัน */
const Loop: React.FC = () => {
  const f = useCurrentFrame(); const cut = [0, 50, 98];
  const steps = ['เช็กอินที่หน้างาน', 'ทำภารกิจของวัน', 'รับการ์ดสรุปดวงบุญ']; const cur = f >= cut[2] ? 2 : f >= cut[1] ? 1 : 0;
  const pos = (i: number) => { const p = pop(f, cut[i] + 1, 15, 100); const away = i < 2 ? ip(f, cut[i + 1], cut[i + 1] + 12, 0, 1) : 0; return { x: 1330 + (1 - p) * 900 - away * 210, ry: -16 * (1 - p) + away * 24, s: 1 - away * 0.2, o: 1 - away }; };
  const cl = [{ src: 'checkin', from: 26, rate: 1.25 }, { src: 'missions', from: 8, rate: 0.8 }, { src: 'missions', from: 47, rate: 0.9 }];
  return <Sky stops={['#FFF6DD', '#FFE3A1 60%', '#FFC95E']}><Rays x="69%" o={0.55} color="rgba(255,255,255,.9)" /><Petals n={16} seed="loop" o={0.8} />
    <div style={{ position: 'absolute', left: 130, top: 262 }}>{steps.map((t, i) => { const on = cur === i, done = cur > i; const s = pop(f, 3 + i * 4, 13); const k = on ? 1 + 0.06 * Math.max(0, 1 - (f - cut[i]) / 14) : 0.93; return <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 34, marginBottom: 40, padding: '18px 46px 18px 22px', width: 790, boxSizing: 'border-box', borderRadius: 36, background: on ? C.gold : C.white, border: `7px solid ${C.ink}`, boxShadow: `0 ${on ? 14 : 8}px 0 ${C.ink}`, opacity: Math.min(1, s) * (on || done ? 1 : 0.72), transform: `translateX(${(1 - s) * -700}px) scale(${k})`, transformOrigin: 'left center' }}><div style={{ width: 104, height: 104, flexShrink: 0, borderRadius: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', background: done ? C.jade : on ? C.white : C.skySoft, border: `6px solid ${C.ink}`, fontWeight: 800, fontSize: 62, color: C.ink }}>{done ? <svg width={64} height={64} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"><path d="M4 12.5l5.5 5.5L20 7" /></svg> : i + 1}</div><div style={{ fontWeight: 800, fontSize: 60, lineHeight: 1.45, color: C.ink, whiteSpace: 'nowrap' }}>{t}</div></div>; })}</div>
    {cl.map((c, i) => { const p = pos(i); if (f < cut[i] || p.o <= 0) return null; return <Screen key={i} x={p.x} y={540} h={1010} ry={p.ry} s={p.s} o={p.o}><Sequence from={cut[i]} layout="none"><Clip {...c} /></Sequence></Screen>; })}
  </Sky>;
};

/** 30–38 · คืนจุดประทีป: คัตซีนแล้วเข้ามินิเกม */
const LampNight: React.FC = () => {
  const f = useCurrentFrame(); const game = ip(f, 122, 142, 0, 1); const s = pop(f, 124, 14, 95);
  return <Sky stops={[C.night, C.nightMid + ' 50%', '#4B3560 60%', '#150F2C']}><Stars />
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, transparent 50%, rgba(70,40,44,.6) 60%, rgba(16,11,30,.95))' }} />
    <LampCourt rows={8} dolly={0.1 + ip(f, 0, 240, 0, 0.35, Easing.linear)} litAt={(c, r) => 28 + (7 - r) * 6 + Math.abs(c) * 2} />
    <Glow x={960} y={620} r={1100} o={ip(f, 70, 150, 0, 0.32)} /><Embers n={56} o={ip(f, 60, 140, 0, 1)} seed="ln" />
    <AbsoluteFill style={{ background: `rgba(11,20,48,${0.46 * game})` }} />
    <Bars h={104 * (1 - game)} /><Sub from={12} to={112}>เมื่อท้องฟ้ามืดลง... ถึงเวลาจุดประทีป ให้สว่างทั้งลาน!</Sub>
    {f >= 122 && <><div style={{ position: 'absolute', left: 990, top: 34 + (1 - s) * 1100, width: 812, height: 1010, borderRadius: 44, overflow: 'hidden', boxShadow: `0 0 130px rgba(255,198,92,${0.25 + 0.3 * ip(f, 140, 185, 0, 1)}), 0 14px 0 ${C.ink}`, transform: `perspective(1800px) rotateY(${-7 + (f - 122) * 0.05}deg)`, background: C.ink }}><div style={{ position: 'absolute', left: -13, top: -748, width: 838, height: 1814 }}><Sequence from={122} layout="none"><Clip src="lamps" from={40} rate={1.5} /></Sequence></div></div>
      <Head at={130} lines={['มินิเกม', 'จุดประทีป']} y={270} size={160} note="แตะให้ทันใน 30 วินาที" dark /></>}
  </Sky>;
};

export const RANKS = [['bronze', 'ผู้เริ่มเดินทางบุญ', '#E9A06B', '#8A4A1D'], ['silver', 'แสงประทีปอาสา', '#DCE6F2', '#6C7F98'], ['gold', 'ผู้พิทักษ์เส้นทางบุญ', '#FFE08A', '#D9930D'], ['platinum', 'ขุนพลกัลยาณมิตร', '#BFEBFF', '#2A93C9'], ['diamond', 'เพชรยอดมงกุฎอาสา', '#9DB9FF', '#2B3BBA'], ['conqueror', 'ผู้พิชิต\nเส้นทางธรรมยาตรา', '#FFF0B0', '#F0A500']] as const;
export const RANK_AT = [0, 22, 45, 67, 90, 120];
/** 38–44 · หกระดับ */
const RankScene: React.FC = () => {
  const f = useCurrentFrame(); let k = 0; RANK_AT.forEach((a, i) => { if (f >= a) k = i; }); const t = f - RANK_AT[k]; const [id, name, c1, c2] = RANKS[k]; const s = pop(t, 0, 10, 190); const last = k === 5;
  return <AbsoluteFill style={{ background: `radial-gradient(circle at 66% 50%, ${c1}, ${c2} 78%)` }}><Rays x="66%" o={last ? 0.8 : 0.5} speed={last ? 0.9 : 0.5} />
    <div style={{ position: 'absolute', inset: 0, transform: shake(t, 0, last ? 22 : 10) }}>
      <Img src={g(`${id}.webp`)} style={{ position: 'absolute', left: 190, top: last ? 90 : 140, width: last ? 420 : 440, transform: `scale(${0.4 + 0.6 * s}) rotate(${(1 - s) * -30}deg)`, filter: `drop-shadow(0 16px 0 rgba(23,32,51,.55))` }} />
      <div style={{ position: 'absolute', left: 130, top: last ? 540 : 600, transform: `translateX(${(1 - s) * -160}px)`, opacity: Math.min(1, s * 1.5) }}><div style={{ fontWeight: 800, fontSize: 58, lineHeight: 1.4, color: C.gold, ...ink(10) }}>ระดับที่ {k + 1}</div><div style={{ fontWeight: 800, fontSize: last ? 94 : 96, lineHeight: 1.3, color: C.white, whiteSpace: 'pre', ...ink(15), filter: `drop-shadow(0 7px 0 ${C.ink})` }}>{name}</div></div>
      <Glow x={1400} y={540} r={640} color="#FFFFFF" o={0.55} />
      <Img src={g(`bear-${id}.webp`)} style={{ position: 'absolute', left: last ? 960 : 1048, top: last ? 60 : 130, width: last ? 940 : 840, transform: `translateY(${Math.sin(f * 0.25) * 10}px) scale(${0.72 + 0.28 * s})`, filter: 'drop-shadow(0 26px 26px rgba(23,32,51,.4))' }} />
    </div>
    <div style={{ position: 'absolute', left: 130, top: 940, display: 'flex', gap: 20 }}>{RANKS.map((r, i) => <div key={r[0]} style={{ width: 104, height: 20, borderRadius: 10, border: `5px solid ${C.ink}`, background: i <= k ? C.gold : 'rgba(255,255,255,.5)' }} />)}</div>
    {last && <Petals n={60} seed="rk" burstAt={RANK_AT[5]} size={56} />}<Flash at={RANK_AT[k]} len={7} color="rgba(255,255,255,.8)" />
  </AbsoluteFill>;
};

/** 44–48 · บอร์ดความปลื้ม + อันดับทีม */
const Social: React.FC = () => {
  const f = useCurrentFrame(); const a = pop(f, 2, 14, 95), b = pop(f, 44, 14, 95); const push = ip(f, 42, 56, 0, 1);
  return <Sky stops={['#0A7FD0', '#38BDF8 60%', '#BFE8FF']}><Rays x="70%" o={0.35} /><Clouds y={850} s={1.3} seed="so" speed={1.6} />
    <Head at={5} out={40} lines={['แบ่งปัน', 'ความปลื้ม']} y={270} size={156} note="ส่งสาธุ ให้กำลังใจเพื่อน" />
    <Head at={48} lines={['ไต่อันดับ', 'ไปทั้งทีม']} y={270} size={156} note="กระดานรายวัน และตลอดทริป" />
    <Screen x={1390 + push * 175} y={550 + (1 - a) * 1100} h={1000 - push * 130} ry={-10 - push * 10} rz={2 + push * 2}><Clip src="joy" from={22} rate={1.2} /></Screen>
    {f >= 44 && <Screen x={1240} y={540 + (1 - b) * 1100} h={1000} ry={8} rz={-2}><Sequence from={44} layout="none"><Clip src="leaderboard" rate={1.3} from={4} /></Sequence></Screen>}
    {Array.from({ length: 15 }, (_, i) => { const t = f - 10 - i * 3.2; if (t < 0) return null; const im = ['react-heart', 'react-joy', 'react-sadhu'][i % 3]; return <Img key={i} src={g(im + '.webp')} style={{ position: 'absolute', left: 1010 + ((i * 197) % 800) + Math.sin(t * 0.11 + i) * 40, top: 1010 - t * 13, width: 84 + (i % 3) * 26, opacity: interpolate(t, [0, 6, 52, 66], [0, 1, 1, 0], clamp), transform: `rotate(${Math.sin(t * 0.13 + i) * 16}deg)` }} />; })}
  </Sky>;
};

/** 48–54 · ช่วงอ่อนโยน */
const Gentle: React.FC = () => {
  const f = useCurrentFrame(); const s = pop(f, 0, 18, 50);
  return <Sky stops={['#5B6FB8', '#C68CB0 40%', '#FFC58F 72%', '#FFE6C2']}><Stars n={50} o={0.35} /><Glow x={1330} y={620} r={820} color="#FFE9B0" />
    <Clouds y={300} s={1} speed={0.5} o={0.45} color="#FFE2D2" seed="g1" /><Clouds y={860} s={1.7} speed={0.9} o={0.95} color="#FFF1E4" seed="g2" n={5} />
    <div style={{ position: 'absolute', left: 990, top: 0, transform: `translateY(${Math.sin(f * 0.05) * 10 + (1 - s) * 60}px) scale(${1 + f * 0.0004})`, transformOrigin: '340px 700px' }}><Img src={g('route-stone-marigold-done.webp')} style={{ position: 'absolute', left: 30, top: 700, width: 640 }} /><Img src={g('guide-bear-wai.webp')} style={{ position: 'absolute', left: 150, top: 176, width: 400 }} /></div>
    <Petals n={14} seed="gen" speed={0.5} />
    <div style={{ position: 'absolute', left: 130, top: 340, fontWeight: 800, color: C.white }}>{['พลาดวันไหน ก็ไม่เป็นไร', 'ที่นี่มีแต่กำลังใจ'].map((l, i) => <div key={l} style={{ fontSize: i ? 116 : 78, lineHeight: 1.45, whiteSpace: 'nowrap', color: i ? C.gold : C.white, ...ink(i ? 15 : 11), opacity: ip(f, 14 + i * 48, 34 + i * 48, 0, 1), transform: `translateY(${ip(f, 14 + i * 48, 38 + i * 48, 26, 0, Easing.out(Easing.cubic))}px)` }}>{l}</div>)}</div>
    <Sub from={138} to={176} who="น้องหมี:" style={{ left: 130, right: undefined, bottom: 330, textAlign: 'left' }}>ผมรออยู่ตรงนี้เสมอครับ</Sub>
  </Sky>;
};

/** 54–60 · คัตซีนปิด */
const Finale: React.FC = () => {
  const f = useCurrentFrame(); const d = pop(f, 44, 12, 120);
  return <AbsoluteFill><Sky stops={[C.night, '#24306B 42%', '#7A4B6E 66%', '#1A1230']}><Stars />
    <div style={{ position: 'absolute', left: 160, top: 240 - f * 0.2, width: 1600, height: 900, maskImage: 'radial-gradient(ellipse 48% 42% at 50% 48%, black 40%, transparent 100%)', transform: `scale(${1 + f * 0.0007})` }}><Img src={g('day-finale.webp')} style={{ width: '100%', height: '100%' }} /></div>
    <Rays y="38%" o={0.28} color="rgba(255,214,130,.8)" /><Glow x={960} y={420} r={980} o={0.5} />
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, transparent 58%, rgba(20,12,34,.94) 88%)' }} />
    <div style={{ position: 'absolute', left: 310, top: 60, transform: shake(f, 10, 12) }}><Logo at={2} scale={0.94} /></div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 590, textAlign: 'center', transform: `scale(${d})`, opacity: Math.min(1, d * 1.5) }}><span style={{ display: 'inline-block', background: C.gold, color: C.ink, border: `7px solid ${C.ink}`, borderRadius: 999, boxShadow: `0 10px 0 ${C.ink}`, padding: '8px 60px', fontWeight: 800, fontSize: 68, lineHeight: 1.45 }}>เริ่มเดินทาง 1 มกราคม 2570</span></div>
    {[-6, -5, -4, -3, 3, 4, 5, 6].map((c, i) => <Lamp key={c} x={960 + c * 150 + Math.sign(c) * 110} y={1050} h={c % 2 ? 330 : 270} lit={ip(f, 6 + i * 2, 16 + i * 2, 0, 1)} i={i} />)}
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 34, textAlign: 'center', fontWeight: 700, fontSize: 36, lineHeight: 1.5, color: C.white, opacity: ip(f, 66, 80, 0, 1), ...ink(8) }}>พาสปอร์ตบุญและภารกิจ สำหรับอาสาสมัคร · เล่นบนมือถือ</div>
    <Embers n={60} seed="fin" /><Petals n={60} seed="fb" burstAt={4} size={50} /></Sky><Flash at={0} len={16} color="#FFF3CF" />
    <AbsoluteFill style={{ background: '#000', opacity: ip(f, 166, 180, 0, 1) }} />
  </AbsoluteFill>;
};

export const SCENES: [React.FC, number, number, number][] = [ // ฉาก, เริ่ม(วิ), จบ(วิ), เฟรมจางเข้า
  [FirstLight, 0, 6, 0], [Procession, 6, 11.4, 14], [BearIn, 11.4, 14, 8], [Title, 14, 18, 0], [MapScene, 18, 24, 7], [Loop, 24, 30, 7], [LampNight, 30, 38, 12], [RankScene, 38, 44, 0], [Social, 44, 48, 7], [Gentle, 48, 54, 14], [Finale, 54, 60, 0]];
export const FadeIn: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => { const f = useCurrentFrame(); return <AbsoluteFill style={{ opacity: n ? ip(f, 0, n, 0, 1) : 1 }}>{children}</AbsoluteFill>; };
export const Trailer: React.FC = () => <Film scenes={SCENES} />;
export const Film: React.FC<{ scenes: typeof SCENES }> = ({ scenes }) => <AbsoluteFill style={{ background: '#000', fontFamily: 'Kanit' }}>
  {scenes.map(([Sc, a, b, n], i) => { const tail = scenes[i + 1]?.[3] ?? 0; return <Sequence key={i} from={Math.round(a * S)} durationInFrames={Math.round(b * S) - Math.round(a * S) + tail}><FadeIn n={n}><Sc /></FadeIn></Sequence>; })}
  <Audio src={staticFile('audio/mix.wav')} />
</AbsoluteFill>;
