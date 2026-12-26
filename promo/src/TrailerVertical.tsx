/* Hallmark · pre-emit critique: P5 H4 E4 S5 R4 V4 */
// ฉบับแนวตั้ง 1080x1920: เวลาทุกฉากตรงกับฉบับแนวนอน (ใช้เสียงชุดเดียวกัน) แต่วางองค์ประกอบใหม่
// ข้อความอยู่ในช่วง y 200–1500 เพื่อไม่ให้ปุ่มและแคปชันของ TikTok/Reels/Shorts บัง
import React from 'react';
import { AbsoluteFill, Easing, Img, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { C, Clouds, Embers, Flash, Glow, Head, Hills, LampCourt, Logo, Monk, Petals, Rays, Screen, Sky, Stars, Sub, clamp, g, ink, ip, pop, shake } from './fx';
import { Clip, DAYS, Day, Film, RANKS, RANK_AT, SCENES } from './Trailer';

const Cap: React.FC<{ from: number; to: number; who?: string; y?: number; lines: string[] }> = ({ from, to, who, y = 1330, lines }) =>
  <Sub from={from} to={to} style={{ top: y, bottom: undefined, fontSize: 62, lineHeight: 1.42, ...ink(12) }}>{who && <div style={{ color: C.gold, fontSize: 50 }}>{who}</div>}{lines.map((l) => <div key={l} style={{ whiteSpace: 'nowrap' }}>{l}</div>)}</Sub>;
const Dome: React.FC<{ y: number; w: number; o?: number; s?: number }> = ({ y, w, o = 1, s = 1 }) =>
  <div style={{ position: 'absolute', left: 540 - w / 2, top: y, width: w, height: w * 0.5625, opacity: o, transform: `scale(${s})`, maskImage: 'radial-gradient(ellipse 46% 42% at 50% 47%, black 42%, transparent 100%)' }}><Img src={g('day-finale.webp')} style={{ width: '100%', height: '100%' }} /></div>;

const FirstLight: React.FC = () => {
  const f = useCurrentFrame(); const dome = ip(f, 84, 160, 0, 1);
  return <Sky stops={[C.night, '#13204C 40%', '#2B2A55 55%', '#120F2A 82%']}><Stars n={170} />
    <Dome y={260 + f * 0.12} w={1500} o={dome} /><Glow x={540} y={660} r={760} o={dome * 0.35} />
    <AbsoluteFill style={{ background: `linear-gradient(180deg, transparent 40%, rgba(60,36,40,${0.25 + 0.4 * dome}) 54%, rgba(18,12,30,.92) 82%)` }} />
    <LampCourt k={1.05} horizon={810} dolly={ip(f, 0, 195, -0.14, 0.5, Easing.inOut(Easing.quad))} litAt={(c, r) => (c === 0 && r === 0 ? 16 : 52 + (Math.abs(c) * 7 + r * 11))} />
    <Embers n={50} o={ip(f, 60, 130, 0.15, 1)} />
    <Cap from={30} to={142} y={1370} lines={['ทุกเส้นทางบุญ...', 'เริ่มต้นจากก้าวเล็กๆ เพียงก้าวเดียว']} /></Sky>;
};

const Procession: React.FC = () => {
  const f = useCurrentFrame(); const pan = f * 2.1;
  return <Sky stops={['#3B4A93', '#A56E9E 30%', C.dusk + ' 50%', C.dawn + ' 60%']}>
    <Glow x={540} y={900 - f * 0.9} r={860} color="#FFE9B0" /><div style={{ position: 'absolute', left: 410, top: 700 - f * 0.9, width: 260, height: 260, borderRadius: '50%', background: '#FFF6DA', boxShadow: '0 0 130px 70px rgba(255,236,180,.8)' }} />
    <Clouds y={300} s={1.2} speed={0.7} o={0.5} color="#FFD9C4" seed="m" /><Clouds y={560} s={0.8} speed={0.5} o={0.4} color="#FFD9C4" seed="m2" />
    <Hills y={1010} amp={120} color="#8A5F93" seed={1.3} dx={pan * 0.25} /><Hills y={1100} amp={80} color="#5E4577" seed={4.1} dx={pan * 0.5} /><Hills y={1200} amp={18} color="#3E3158" seed={2.2} dx={pan} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1202, bottom: 0, background: 'linear-gradient(180deg,#F2A53C,#C9651E 26%,#4A2B3E 62%,#2A1B33)' }} />
    {Array.from({ length: 34 }, (_, i) => <Img key={i} src={g(i % 3 ? 'petal-marigold-3.webp' : 'petal-marigold-1.webp')} style={{ position: 'absolute', left: ((i * 47 + pan * 1.6) % 1300) - 110, top: 1215 + ((i * 37) % 120), width: 44 + (i * 7) % 28, opacity: 0.9 }} />)}
    {Array.from({ length: 6 }, (_, i) => { const x = 130 + i * 300 - f * 2; return <React.Fragment key={i}><div style={{ position: 'absolute', left: x - 120, top: 1262, width: 330, height: 30, borderRadius: '50%', background: 'rgba(50,20,40,.4)', filter: 'blur(8px)' }} /><Monk x={x} y={1290} h={590} i={i} dark={0.08} /></React.Fragment>; })}
    <Petals n={30} seed="q" /><AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 50%, rgba(40,16,48,.5))' }} />
    <Cap from={12} to={132} y={1370} lines={['และเบื้องหลังทุกย่างก้าว...', 'คือหัวใจของอาสาสมัครอย่างคุณ']} /></Sky>;
};

const BearIn: React.FC = () => {
  const f = useCurrentFrame(); const s = pop(f, 4, 14, 120); const go = ip(f, 52, 80, 0, 1, Easing.in(Easing.cubic)); const b = Math.sin(f * 0.42) * (f > 14 && f < 52 ? 12 : 0);
  return <AbsoluteFill><Day zoom={1.12 + f * 0.0016 + go * 0.5} blur={3} /><Rays y="50%" o={0.4} /><Clouds y={1560} s={2} speed={3} seed="b" n={5} />
    <Img src={g('guide-bear-cheer.webp')} style={{ position: 'absolute', left: 540 - 380, top: 280 + (1 - s) * 1500 + b, width: 760, transform: `scale(${1 + go * 0.5 + (1 - s) * 0.1}, ${1 + go * 0.5 - (1 - s) * 0.1}) rotate(${Math.sin(f * 0.2) * 2.4}deg)`, transformOrigin: '50% 80%', filter: 'drop-shadow(0 26px 30px rgba(11,20,48,.35))' }} />
    <Petals n={22} seed="bb" speed={2} />
    <Cap from={14} to={62} y={1290} who="น้องหมี" lines={['ไปเก็บดวงบุญด้วยกันนะครับ!']} />
    {f > 44 && <><Glow x={230} y={540} r={ip(f, 44, 80, 40, 2600, Easing.in(Easing.cubic))} color="#FFF4CC" /><Img src={g('merit-star.webp')} style={{ position: 'absolute', left: 140, top: 450, width: 180, transform: `scale(${ip(f, 44, 80, 0.2, 9, Easing.in(Easing.cubic))}) rotate(${f * 9}deg)` }} /></>}
  </AbsoluteFill>;
};

const Title: React.FC = () => {
  const f = useCurrentFrame();
  return <AbsoluteFill><div style={{ position: 'absolute', inset: 0, transform: shake(f, 9) }}><Day zoom={1.2 - 0.12 * ip(f, 0, 130, 0, 1, Easing.out(Easing.cubic))} /><AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 42%, rgba(255,255,255,.75), rgba(17,162,252,.1) 50%, rgba(11,20,48,.35))' }} /><Rays y="42%" o={0.75} speed={0.4} />
    <div style={{ position: 'absolute', left: -110, top: 540 + Math.sin(f * 0.07) * 6 }}><Logo at={0} scale={0.75} /></div>
    <Clouds y={1580} s={2} speed={1.6} seed="t" n={5} /><Petals n={70} seed="burst" burstAt={8} size={70} /></div><Flash at={0} len={16} /></AbsoluteFill>;
};

const MapScene: React.FC = () => {
  const f = useCurrentFrame(); const s = pop(f, 3, 14, 90);
  return <Sky stops={['#0B8FE6', '#5CC3FF 55%', '#D9F1FF']}><Rays y="58%" o={0.35} /><Clouds y={120} speed={1.4} s={1} o={0.8} seed="k" />
    {DAYS.map((d, i) => { const col = i % 2; const y = (((i >> 1) * 400 + (col ? 200 : 0) - f * (col ? 4.2 : 3.2) + 7200) % 2400) - 300; return <div key={d} style={{ position: 'absolute', left: col ? 760 : -90, top: y, width: 410, borderRadius: 24, overflow: 'hidden', border: `6px solid ${C.ink}`, boxShadow: `0 9px 0 ${C.ink}`, transform: `translateX(${(1 - pop(f, i % 6 * 2, 14)) * (col ? 460 : -460)}px) rotate(${(i % 3 - 1) * 2}deg)` }}><Img src={g(`day-${d}.webp`)} style={{ width: '100%', display: 'block' }} /></div>; })}
    <Screen x={540} y={1260 + (1 - s) * 1500} h={1330} ry={-7 + f * 0.05} rx={3} rz={1} s={0.97 + f * 0.0003}><Clip src="map" /></Screen>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 640, background: 'linear-gradient(180deg, #0B8FE6 62%, transparent)' }} />
    <Head at={8} lines={['31 วัน 31 จุดหมาย']} y={216} size={116} align="center" note="แต่ละวัน มีเรื่องราวให้ค้นพบ" />
  </Sky>;
};

const Loop: React.FC = () => {
  const f = useCurrentFrame(); const cut = [0, 50, 98]; const steps = ['เช็กอินที่หน้างาน', 'ทำภารกิจของวัน', 'รับการ์ดสรุปดวงบุญ']; const cur = f >= cut[2] ? 2 : f >= cut[1] ? 1 : 0;
  const cl = [{ src: 'checkin', from: 26, rate: 1.25 }, { src: 'missions', from: 8, rate: 0.8 }, { src: 'missions', from: 47, rate: 0.9 }];
  return <Sky stops={['#FFF6DD', '#FFE3A1 60%', '#FFC95E']}><Rays y="62%" o={0.55} color="rgba(255,255,255,.9)" /><Petals n={16} seed="loop" o={0.8} />
    {cl.map((c, i) => { const p = pop(f, cut[i] + 1, 15, 100); const away = i < 2 ? ip(f, cut[i + 1], cut[i + 1] + 10, 0, 1) : 0; if (f < cut[i] || away >= 1) return null; return <Screen key={i} x={540 + (1 - p) * 900 - away * 700} y={1270} h={1270} ry={-14 * (1 - p) + away * 20} o={1 - away}><Sequence from={cut[i]} layout="none"><Clip {...c} /></Sequence></Screen>; })}
    <div style={{ position: 'absolute', left: 130, top: 190 }}>{steps.map((t, i) => { const on = cur === i, done = cur > i; const s = pop(f, 3 + i * 4, 13); const k = on ? 1 + 0.05 * Math.max(0, 1 - (f - cut[i]) / 14) : 0.92; return <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 28, marginBottom: 16, padding: '9px 30px 9px 14px', width: 820, boxSizing: 'border-box', borderRadius: 30, background: on ? C.gold : C.white, border: `6px solid ${C.ink}`, boxShadow: `0 ${on ? 10 : 6}px 0 ${C.ink}`, opacity: Math.min(1, s) * (on || done ? 1 : 0.8), transform: `translateX(${(1 - s) * -900}px) scale(${k})` }}><div style={{ width: 82, height: 82, flexShrink: 0, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', background: done ? C.jade : on ? C.white : C.skySoft, border: `5px solid ${C.ink}`, fontWeight: 800, fontSize: 50, color: C.ink }}>{done ? <svg width={52} height={52} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"><path d="M4 12.5l5.5 5.5L20 7" /></svg> : i + 1}</div><div style={{ fontWeight: 800, fontSize: 58, lineHeight: 1.45, color: C.ink, whiteSpace: 'nowrap' }}>{t}</div></div>; })}</div>
  </Sky>;
};

const LampNight: React.FC = () => {
  const f = useCurrentFrame(); const game = ip(f, 122, 142, 0, 1); const s = pop(f, 124, 14, 95); const w = 860, iw = w * 1.075;
  return <Sky stops={[C.night, C.nightMid + ' 42%', '#4B3560 52%', '#150F2C 84%']}><Stars n={170} />
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, transparent 40%, rgba(70,40,44,.6) 52%, rgba(16,11,30,.95) 86%)' }} />
    <LampCourt k={1.05} rows={8} horizon={820} dolly={0.05 + ip(f, 0, 240, 0, 0.35, Easing.linear)} litAt={(c, r) => 28 + (7 - r) * 6 + Math.abs(c) * 2} />
    <Glow x={540} y={950} r={1000} o={ip(f, 70, 150, 0, 0.32)} /><Embers n={60} o={ip(f, 60, 140, 0, 1)} seed="ln" />
    <AbsoluteFill style={{ background: `rgba(11,20,48,${0.5 * game})` }} />
    <Cap from={12} to={112} y={1370} lines={['เมื่อท้องฟ้ามืดลง... ถึงเวลาจุดประทีป', 'ให้สว่างทั้งลาน!']} />
    {f >= 122 && <><div style={{ position: 'absolute', left: 540 - w / 2, top: 590 + (1 - s) * 1500, width: w, height: 1128, borderRadius: 54, overflow: 'hidden', background: C.ink, boxShadow: `0 0 150px rgba(255,198,92,${0.25 + 0.3 * ip(f, 140, 185, 0, 1)}), 0 14px 0 ${C.ink}`, transform: `perspective(1800px) rotateX(${3 - (f - 122) * 0.02}deg)` }}><div style={{ position: 'absolute', left: (w - iw) / 2, top: -838, width: iw, height: iw * 844 / 390 }}><Sequence from={122} layout="none"><Clip src="lamps" from={40} rate={1.5} /></Sequence></div></div>
      <Head at={130} lines={['มินิเกมจุดประทีป']} y={236} size={124} align="center" note="แตะให้ทันใน 30 วินาที" dark /></>}
  </Sky>;
};

const RankScene: React.FC = () => {
  const f = useCurrentFrame(); let k = 0; RANK_AT.forEach((a, i) => { if (f >= a) k = i; }); const t = f - RANK_AT[k]; const [id, name, c1, c2] = RANKS[k]; const s = pop(t, 0, 10, 190); const last = k === 5; const w = last ? 1060 : 940;
  return <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 58%, ${c1}, ${c2} 72%)` }}><Rays y="58%" o={last ? 0.8 : 0.5} speed={last ? 0.9 : 0.5} />
    <div style={{ position: 'absolute', inset: 0, transform: shake(t, 0, last ? 22 : 10) }}><Glow x={540} y={1110} r={620} color="#FFFFFF" o={0.55} />
      <Img src={g(`bear-${id}.webp`)} style={{ position: 'absolute', left: 540 - w / 2, top: last ? 705 : 700, width: w, transform: `translateY(${Math.sin(f * 0.25) * 10}px) scale(${0.72 + 0.28 * s})`, filter: 'drop-shadow(0 26px 26px rgba(23,32,51,.4))' }} />
      <Img src={g(`${id}.webp`)} style={{ position: 'absolute', left: 540 - 135, top: last ? 130 : 180, width: 270, transform: `scale(${0.4 + 0.6 * s}) rotate(${(1 - s) * -30}deg)`, filter: 'drop-shadow(0 12px 0 rgba(23,32,51,.55))' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: last ? 392 : 452, textAlign: 'center', transform: `translateY(${(1 - s) * 60}px)`, opacity: Math.min(1, s * 1.5) }}><div style={{ fontWeight: 800, fontSize: 56, lineHeight: 1.4, color: C.gold, ...ink(10) }}>ระดับที่ {k + 1}</div><div style={{ fontWeight: 800, fontSize: 98, lineHeight: 1.28, color: C.white, whiteSpace: 'pre', ...ink(15), filter: `drop-shadow(0 7px 0 ${C.ink})` }}>{name}</div></div></div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1745, display: 'flex', justifyContent: 'center', gap: 18 }}>{RANKS.map((r, i) => <div key={r[0]} style={{ width: 104, height: 22, borderRadius: 11, border: `5px solid ${C.ink}`, background: i <= k ? C.gold : 'rgba(255,255,255,.5)' }} />)}</div>
    {last && <Petals n={60} seed="rk" burstAt={RANK_AT[5]} size={60} />}<Flash at={RANK_AT[k]} len={7} color="rgba(255,255,255,.8)" /></AbsoluteFill>;
};

const Social: React.FC = () => {
  const f = useCurrentFrame(); const a = pop(f, 2, 14, 95), b = pop(f, 44, 14, 95); const push = ip(f, 42, 56, 0, 1);
  return <Sky stops={['#0A7FD0', '#38BDF8 60%', '#BFE8FF']}><Rays y="62%" o={0.35} /><Clouds y={1560} s={1.8} seed="so" speed={1.6} />
    <Screen x={540 + push * 330} y={1240 + (1 - a) * 1500 - push * 40} h={1330 - push * 130} ry={-5 - push * 12} rz={1 + push * 4}><Clip src="joy" from={22} rate={1.2} /></Screen>
    {f >= 44 && <Screen x={500} y={1260 + (1 - b) * 1500} h={1330} ry={5} rz={-1.5}><Sequence from={44} layout="none"><Clip src="leaderboard" rate={1.3} from={4} /></Sequence></Screen>}
    {Array.from({ length: 15 }, (_, i) => { const t = f - 10 - i * 3.2; if (t < 0) return null; const im = ['react-heart', 'react-joy', 'react-sadhu'][i % 3]; const side = i % 2; return <Img key={i} src={g(im + '.webp')} style={{ position: 'absolute', left: (side ? 850 : 40) + ((i * 67) % 120) + Math.sin(t * 0.11 + i) * 30, top: 1720 - t * 19, width: 96 + (i % 3) * 28, opacity: interpolate(t, [0, 6, 46, 58], [0, 1, 1, 0], clamp), transform: `rotate(${Math.sin(t * 0.13 + i) * 16}deg)` }} />; })}
    <Head at={5} out={40} lines={['แบ่งปันความปลื้ม']} y={212} size={122} align="center" note="ส่งสาธุ ให้กำลังใจเพื่อน" />
    <Head at={48} lines={['ไต่อันดับไปทั้งทีม']} y={212} size={122} align="center" note="กระดานรายวัน และตลอดทริป" />
  </Sky>;
};

const Gentle: React.FC = () => {
  const f = useCurrentFrame(); const s = pop(f, 0, 18, 50);
  return <Sky stops={['#5B6FB8', '#C68CB0 36%', '#FFC58F 64%', '#FFE6C2']}><Stars n={60} o={0.35} /><Glow x={540} y={1060} r={860} color="#FFE9B0" />
    <Clouds y={640} s={1.1} speed={0.5} o={0.45} color="#FFE2D2" seed="g1" /><Clouds y={1600} s={2.2} speed={0.9} o={0.95} color="#FFF1E4" seed="g2" n={5} />
    <div style={{ position: 'absolute', left: 190, top: 670, transform: `translateY(${Math.sin(f * 0.05) * 10 + (1 - s) * 60}px) scale(${1 + f * 0.0004})`, transformOrigin: '350px 700px' }}><Img src={g('route-stone-marigold-done.webp')} style={{ position: 'absolute', left: 10, top: 590, width: 680 }} /><Img src={g('guide-bear-wai.webp')} style={{ position: 'absolute', left: 130, top: 20, width: 440 }} /></div>
    <Petals n={14} seed="gen" speed={0.5} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: 230, textAlign: 'center', fontWeight: 800 }}>{['พลาดวันไหน ก็ไม่เป็นไร', 'ที่นี่มีแต่กำลังใจ'].map((l, i) => <div key={l} style={{ fontSize: i ? 124 : 82, lineHeight: 1.42, whiteSpace: 'nowrap', color: i ? C.gold : C.white, ...ink(i ? 16 : 12), opacity: ip(f, 14 + i * 48, 34 + i * 48, 0, 1), transform: `translateY(${ip(f, 14 + i * 48, 38 + i * 48, 26, 0, Easing.out(Easing.cubic))}px)` }}>{l}</div>)}</div>
    <Cap from={138} to={176} y={510} lines={['ผมรออยู่ตรงนี้เสมอครับ']} />
  </Sky>;
};

const Finale: React.FC = () => {
  const f = useCurrentFrame(); const d = pop(f, 44, 12, 120);
  return <AbsoluteFill><Sky stops={[C.night, '#24306B 36%', '#7A4B6E 60%', '#1A1230 84%']}><Stars n={170} />
    <Dome y={700 - f * 0.2} w={1640} s={1 + f * 0.0007} /><Rays y="34%" o={0.28} color="rgba(255,214,130,.8)" /><Glow x={540} y={640} r={900} o={0.45} />
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, transparent 62%, rgba(20,12,34,.94) 84%)' }} />
    <div style={{ position: 'absolute', left: -110, top: 270, transform: shake(f, 10, 12) }}><Logo at={2} scale={0.75} /></div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 850, textAlign: 'center', transform: `scale(${d})`, opacity: Math.min(1, d * 1.5) }}><span style={{ display: 'inline-block', background: C.gold, color: C.ink, border: `7px solid ${C.ink}`, borderRadius: 999, boxShadow: `0 10px 0 ${C.ink}`, padding: '8px 50px', fontWeight: 800, fontSize: 64, lineHeight: 1.45, whiteSpace: 'nowrap' }}>เริ่มเดินทาง 1 มกราคม 2570</span></div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 1004, textAlign: 'center', fontWeight: 700, fontSize: 44, lineHeight: 1.45, color: C.white, opacity: ip(f, 66, 80, 0, 1), ...ink(13) }}><div>พาสปอร์ตบุญและภารกิจ สำหรับอาสาสมัคร</div><div>เล่นบนมือถือ</div></div>
    <LampCourt k={0.95} rows={4} horizon={1270} dolly={0.12} litAt={(c, r) => 6 + Math.abs(c) * 3 + r * 4} />
    <Embers n={60} seed="fin" /><Petals n={60} seed="fb" burstAt={4} size={56} /></Sky><Flash at={0} len={16} color="#FFF3CF" />
    <AbsoluteFill style={{ background: '#000', opacity: ip(f, 166, 180, 0, 1) }} /></AbsoluteFill>;
};

const V = [FirstLight, Procession, BearIn, Title, MapScene, Loop, LampNight, RankScene, Social, Gentle, Finale];
export const TrailerVertical: React.FC = () => <Film scenes={SCENES.map(([, a, b, n], i) => [V[i], a, b, n])} />;
