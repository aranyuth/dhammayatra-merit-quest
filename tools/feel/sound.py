"""เรนเดอร์ทุกเสียงของลานด้วย OfflineAudioContext แล้ววัด: python tools/feel/sound.py <รุ่น> [ชื่อเสียงที่อยากได้ไฟล์ wav]
peak/rms เป็น dBFS หลังตัวบีบเสียง, loud = ความดังช่วง 400 ms ที่ดังสุดแบบถ่วงตามหู (K), phone = loud เมื่อตัดต่ำกว่า 300 Hz ออก,
click = ยอดของพลังงานเหนือ 6.5 kHz (เสียงของเกมไม่มีโน้ตสูงขนาดนั้น ถ้าสูง = คลื่นกระโดด) และเกิดเมื่อไร"""
import base64, struct, sys
from page import Page, run, OUT

RENDER = """async ({ name, secs }) => {
  // หน้าต่างจำลอง: สร้างเสียงชุดใหม่บน OfflineAudioContext โดยใช้โค้ดจริงทั้งหมด
  const rate = 44100, ctx = new OfflineAudioContext(1, rate * secs, rate);
  ctx.resume = () => Promise.resolve();
  const Real = window.AudioContext; let made = 0, over = false;
  Object.defineProperty(ctx, 'state', { get: () => (over ? 'closed' : 'running') });
  const osc = ctx.createOscillator.bind(ctx); ctx.createOscillator = () => { made += 1; return osc() };
  window.AudioContext = function () { return ctx };
  // ดักตัวปลุกเสียงไว้เรียกเอง ชุดเสียงของรอบก่อนจะได้ไม่ปนเข้ามา
  const wake = []; const listen = window.addEventListener; window.addEventListener = (n, f) => { if (n === 'keydown') wake.push(f) };
  const s = window.__create(); window.addEventListener = listen;
  wake.forEach((f) => f());
  const acts = {
    step0: () => s.step(0), step4: () => s.step(4), step7: () => s.step(7),
    'lamp 1st': () => s.light(0, 0), 'lamp 3rd': () => s.light(2, 0), 'lamp 6th': () => s.light(5, 0), 'big lamp': () => s.bigLight(0),
    friend1: () => s.friend(1), friend3: () => s.friend(3), basket: () => s.basket(), table: () => s.table(1), boat: () => s.boat(), spare: () => s.spare(),
    undo: () => s.undo(), blocked: () => s.blocked(), spark: () => s.spark(), 'wave r2': () => s.wave(4), 'wave r3.6': () => s.wave(13),
    finish1: () => s.finish(1), finish2: () => s.finish(2), finish3: () => s.finish(3),
    'hold 0.9 s': () => { const stop = s.holdStart(0.9); later(0.9, stop) }, 'hold cut 0.4 s': () => { const stop = s.holdStart(0.9); later(0.4, stop) },
    'hold+wave+7 lamps': () => { const stop = s.holdStart(0.9); later(0.9, () => { stop(); later(0.11, () => s.wave(13, 7)); for (let i = 0; i < 7; i++) later(0.25 + i * 0.05, () => s.light(i, 0)) }) },
    '7 lamps': () => { for (let i = 0; i < 7; i++) later(0.02 + i * 0.05, () => s.light(i, 0)) },
    '8 lamps at once': () => { for (let i = 0; i < 8; i++) s.light(i, 0) },
    '12 steps fast': () => { for (let i = 0; i < 12; i++) later(0.02 + i * 0.08, () => s.step(i)) },
    'ambience full': () => s.ambience('night', 1), 'ambience 0': () => s.ambience('night', 0),
    muted: () => { s.setMuted(true); s.step(0); s.light(5, 0); s.wave(13); s.finish(3); s.ambience('day', 1); const stop = s.holdStart(); stop() },
  };
  // เริ่มที่ 0.5 วินาที: ตัวบีบเสียงที่เพิ่งเปิดกดเสียงแรกลงราว 8 dB ซึ่งในเกมหายไปแล้วก่อนก้าวแรก
  const LEAD = 0.5; let t0 = LEAD;
  const queue = []; function later(t, f) { queue.push([t0 + t, () => { const old = t0; t0 += t; f(); t0 = old }]) }
  later(0, acts[name]);
  // เดินเวลาแบบออฟไลน์: หยุดที่แต่ละจังหวะแล้วเรียกคำสั่งตอนนั้นจริง
  const at = {};
  const plan = () => { for (const [t, f] of queue.splice(0)) { const q = Math.max(0.003, Math.ceil(t * rate / 128) * 128 / rate); const k = q.toFixed(6); if (!at[k]) { at[k] = [f]; ctx.suspend(q).then(() => { at[k].forEach((g) => g()); plan(); OfflineAudioContext.prototype.resume.call(ctx) }) } else at[k].push(f) } };
  plan();
  const buf = await ctx.startRendering(); window.AudioContext = Real; over = true;
  const raw = buf.getChannelData(0);
  const filt = async (hp) => { const c = new OfflineAudioContext(1, raw.length, rate); const src = c.createBufferSource(); src.buffer = buf; let n = src;
    const add = (type, f, g, q) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (g) b.gain.value = g; if (q) b.Q.value = q; n.connect(b); n = b };
    add('highshelf', 1682, 4); add('highpass', 38); if (hp) { add('highpass', 300, 0, -5.33); add('highpass', 300, 0, 2.33) }
    n.connect(c.destination); src.start(); return (await c.startRendering()).getChannelData(0) };
  const loud = (d) => { const W = Math.round(rate * 0.4), H = Math.round(rate * 0.05); let best = 0; for (let i = 0; i + H < d.length; i += H) { let e = 0; for (let k = i; k < Math.min(d.length, i + W); k++) e += d[k] * d[k]; best = Math.max(best, e / W) } return -0.691 + 10 * Math.log10(best + 1e-12) };
  let peak = 0, first = -1, lastAt = 0; for (let i = 0; i < raw.length; i++) { const a = Math.abs(raw[i]); if (a > peak) peak = a }
  for (let i = 0; i < raw.length; i++) if (Math.abs(raw[i]) > peak * 0.002) { if (first < 0) first = i; lastAt = i }
  // คลิก = พลังงานเหนือ 5 kHz ที่โผล่ในช่วง 3 ms เทียบกับทั้งเสียง
  const c2 = new OfflineAudioContext(1, raw.length, rate), sb = c2.createBufferSource(); sb.buffer = buf; const h1 = c2.createBiquadFilter(), h2 = c2.createBiquadFilter(); for (const h of [h1, h2]) { h.type = 'highpass'; h.frequency.value = 6500 } sb.connect(h1).connect(h2).connect(c2.destination); sb.start(); const hi = (await c2.startRendering()).getChannelData(0);
  let click = 0, clickAt = 0; for (let i = 0; i < hi.length; i++) if (Math.abs(hi[i]) > click) { click = Math.abs(hi[i]); clickAt = i }
  const db = (v) => 20 * Math.log10(v + 1e-9);
  const pcm = new Int16Array(raw.length); let clipped = 0; for (let i = 0; i < raw.length; i++) { if (Math.abs(raw[i]) >= 1) clipped++; pcm[i] = Math.max(-1, Math.min(1, raw[i])) * 32767 }
  let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode(...u8.subarray(i, i + 8192));
  return { peak: db(peak), clipped, loud: loud(await filt(false)), phone: loud(await filt(true)), click: db(click), clickAt: clickAt / rate, from: first / rate, to: lastAt / rate, oscs: made, wav: btoa(bin) };
}"""
NAMES = ['step0', 'step4', 'step7', 'lamp 1st', 'lamp 3rd', 'lamp 6th', 'big lamp', 'friend1', 'friend3', 'basket', 'table', 'boat', 'spare', 'undo', 'blocked', 'spark', 'wave r2', 'wave r3.6', 'finish1', 'finish2', 'finish3',
         'hold 0.9 s', 'hold cut 0.4 s', '7 lamps', '8 lamps at once', 'hold+wave+7 lamps', '12 steps fast', 'ambience 0', 'ambience full', 'muted']

def main(chromium):
    x = Page(chromium, sys.argv[1])
    print('sound'.ljust(20), '  peak   loud  phone  click  @s     length oscs clipped')
    for n in NAMES:
        r = x.ev(RENDER, {'name': n, 'secs': 5})
        print(n.ljust(20), f"{r['peak']:6.1f} {r['loud']:6.1f} {r['phone']:6.1f} {r['click']:6.1f} {r['clickAt'] - 0.5:5.2f} {r['to'] - max(0, r['from']):6.2f} {r['oscs']:4d} {r['clipped']:4d}", flush=True)
        if n in sys.argv[2:] or 'all' in sys.argv[2:]:
            d = base64.b64decode(r['wav']); open(f"{OUT}/{sys.argv[1]}-{n.replace(' ', '_')}.wav", 'wb').write(b'RIFF' + struct.pack('<I', 36 + len(d)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, 44100, 88200, 2, 16) + b'data' + struct.pack('<I', len(d)) + d)
    x.close()
run(main)
