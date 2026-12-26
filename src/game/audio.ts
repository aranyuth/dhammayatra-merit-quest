/**
 * ชุดเสียงลานแสง: สังเคราะห์ด้วย WebAudio ล้วน โน้ตเพนทาโทนิกชุดเดียวกับ src/lib/sound.ts (GDD 10)
 * ทุกฟังก์ชันเรียกได้เสมอ แม้ปิดเสียง ไม่มี AudioContext หรือเบราว์เซอร์ไม่ยอมให้เล่น
 */
import type { CourtSound } from './contracts';
import type { DayMood } from './types';

const MASTER_GAIN = 0.5;
/** เสียงสั้นที่ดังพร้อมกันได้สูงสุด เกินนี้ข้ามไป กันเครื่องช้าสะดุด */
const MAX_VOICES = 40;
/** ระฆังของโคมห่างกันอย่างน้อยเท่านี้ (วินาที) ติดพร้อมกันหลายดวงจึงเป็นวลีไล่ขึ้น ไม่ใช่กองเสียง */
const RUNG = 0.055;
/** แต่เสียงช้ากว่าภาพได้ไม่เกินนี้ */
const RUNG_LATE = 0.22;
/** เสียงที่สั่งไว้ระหว่างรอเครื่องเสียงตื่น เก่ากว่านี้ (ms) ทิ้ง ไม่ปล่อยออกมาทีเดียวเป็นกอง */
const STALE = 220;
// C5 D5 E5 G5 A5 C6 D6 E6 (เท่ากับ PENTATONIC_HZ ใน sound.ts)
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
/** แสงจิ๋วใช้โน้ตสูงที่ไม่มีเสียงอื่นใช้ */
const SPARK_NOTES = [1567.98, 1760.0, 2093.0];
/** เสียงพื้นตามบรรยากาศ: รากกับคู่ห้า */
const DRONE: Record<DayMood, readonly [number, number]> = {
  dawn: [146.83, 220.0],
  day: [164.81, 246.94],
  dusk: [130.81, 196.0],
  night: [110.0, 164.81],
};

interface Tone {
  freq: number;
  at?: number;
  dur: number;
  vol: number;
  type?: OscillatorType;
  attack?: number;
  /** เลื่อนความถี่ไปยังค่านี้ตลอดความยาวเสียง */
  to?: number;
}

interface Ambient {
  gain: GainNode;
  oscs: OscillatorNode[];
  gains: GainNode[];
  mood: DayMood;
}

type Win = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };

let shared: AudioContext | null = null;

export function createCourtSound(): CourtSound {
  let muted = false;
  let gestured = false;
  let voices = 0;
  let out: { ctx: AudioContext; input: GainNode } | null = null;
  let want: { mood: DayMood; lit: number } | null = null;
  let ambient: Ambient | null = null;
  let holding = 0;
  /** เวลาที่เสียงวงหายใจดับพร้อมช่วงเงียบสั้น ๆ: ฆ้องของวงแสงรอให้พ้นก่อน */
  let quietUntil = 0;
  /** เวลาของระฆังโคมที่ตั้งไว้แล้ว */
  let rungs: number[] = [];
  /** รอเครื่องเสียงตื่น (จอเพิ่งกลับมา หรือแตะครั้งแรก) */
  let waiting: { tone: Tone; asked: number }[] = [];

  const win = (): Win | null => (typeof window === 'undefined' ? null : (window as Win));
  const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

  /** เปิด context ได้หลังผู้เล่นแตะหรือกดครั้งแรกเท่านั้น */
  const allowed = () =>
    gestured || (typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === true);

  function bus(): { ctx: AudioContext; input: GainNode } | null {
    const w = win();
    if (!w || !allowed()) return null;
    const Ctx = w.AudioContext || w.webkitAudioContext;
    if (!Ctx) return null;
    try {
      if (!shared || shared.state === 'closed') shared = new Ctx();
      const ctx = shared;
      if (ctx.state !== 'running') void ctx.resume()?.then(flush, () => {});
      if (!out || out.ctx !== ctx) {
        const input = ctx.createGain();
        input.gain.value = muted ? 0 : MASTER_GAIN;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 4;
        input.connect(comp);
        comp.connect(ctx.destination);
        out = { ctx, input };
        voices = 0;
        ambient = null;
      }
      return out;
    } catch {
      return null;
    }
  }

  /** เครื่องเสียงตื่นแล้ว: เล่นเฉพาะเสียงที่เพิ่งสั่ง */
  function flush(): void {
    const due = waiting;
    waiting = [];
    if (out?.ctx.state !== 'running') return;
    for (const w of due) if (performance.now() - w.asked < STALE) tone(w.tone);
  }

  function tone(note: Tone): void {
    if (muted || hidden() || voices >= MAX_VOICES) return;
    const b = bus();
    if (!b) return;
    if (b.ctx.state !== 'running') {
      if (waiting.length < MAX_VOICES) waiting.push({ tone: note, asked: performance.now() });
      return;
    }
    play(b, note);
  }

  function play(b: { ctx: AudioContext; input: GainNode }, { freq, at = 0, dur, vol, type = 'sine', attack = 0.012, to }: Tone): void {
    try {
      const { ctx } = b;
      const start = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (to) osc.frequency.exponentialRampToValueAtTime(to, start + dur);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(b.input);
      voices += 1;
      osc.onended = () => {
        voices -= 1;
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(start);
      osc.stop(start + dur + 0.03);
    } catch {
      /* เสียงเล่นไม่ได้ก็ให้เกมเดินต่อ */
    }
  }

  /** ช่องว่างของระฆังดวงนี้ (วินาทีจากตอนนี้) null = แน่นแล้ว ดวงนี้ไม่ต้องดัง */
  function rung(at: number): number | null {
    const now = out?.ctx.currentTime ?? 0;
    rungs = rungs.filter((t) => t > now - RUNG);
    let t = now + at;
    for (const other of rungs.sort((a, b) => a - b)) if (Math.abs(other - t) < RUNG - 0.001) t = other + RUNG;
    if (t - now - at > RUNG_LATE) return null;
    rungs.push(t);
    return t - now;
  }

  /** ระฆังแก้ว: โน้ตหลักกับเสียงประกอบที่ไม่ลงตัว หางยาว */
  function bell(freq: number, at: number, vol: number, dur = 0.7): void {
    tone({ freq, at, dur, vol });
    tone({ freq: freq * 2.76, at, dur: dur * 0.35, vol: vol * 0.22 });
  }

  function stopAmbient(fade = 0.3): void {
    const a = ambient;
    if (!a || !out) return;
    ambient = null;
    try {
      const t = out.ctx.currentTime;
      a.gain.gain.cancelScheduledValues(t);
      a.gain.gain.setTargetAtTime(0, t, fade / 4);
      a.oscs.forEach((osc, i) => {
        osc.onended = () => {
          osc.disconnect();
          a.gains[i].disconnect();
          if (i === a.oscs.length - 1) a.gain.disconnect();
        };
        osc.stop(t + fade);
      });
    } catch {
      /* context ถูกปิดไปแล้ว */
    }
  }

  function syncAmbient(): void {
    if (!want || muted || hidden()) {
      stopAmbient();
      return;
    }
    const b = bus();
    if (!b) return;
    try {
      const { ctx } = b;
      const t = ctx.currentTime;
      if (ambient && ambient.mood !== want.mood) stopAmbient(0.8);
      if (!ambient) {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(b.input);
        const [root, fifth] = DRONE[want.mood];
        const oscs: OscillatorNode[] = [];
        const gains: GainNode[] = [];
        // เสียงที่สาม (คู่แปดเหนือ) ดังขึ้นตามโคมที่ติด
        for (const freq of [root, fifth, root * 2.5]) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          g.gain.value = 0;
          osc.connect(g);
          g.connect(gain);
          osc.start();
          oscs.push(osc);
          gains.push(g);
        }
        ambient = { gain, oscs, gains, mood: want.mood };
      }
      const { lit } = want;
      const levels = [0.035, 0.014 + 0.018 * lit, 0.021 * lit];
      ambient.gains.forEach((g, i) => g.gain.setTargetAtTime(levels[i], t, 0.4));
      // ระหว่างหยุดนิ่ง เสียงพื้นเงียบลงใน 600 ms
      ambient.gain.gain.setTargetAtTime(holding > 0 ? 0 : 1, t, holding > 0 ? 0.15 : 0.4);
    } catch {
      /* เสียงพื้นเป็นของเสริม */
    }
  }

  const w = win();
  if (w) {
    const unlock = () => {
      gestured = true;
      if (muted) return;
      bus();
      if (want && !ambient) syncAmbient();
    };
    for (const name of ['pointerdown', 'pointerup', 'touchend', 'keydown']) w.addEventListener?.(name, unlock, true);
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', syncAmbient);

  return {
    setMuted(next) {
      muted = next;
      // ปิดเสียงกลางวลี: เสียงที่ตั้งเวลาไว้แล้วต้องเงียบทันทีด้วย
      out?.input.gain.setTargetAtTime(next ? 0 : MASTER_GAIN, out.ctx.currentTime, 0.015);
      waiting = [];
      syncAmbient();
    },
    ambience(mood, litRatio = 0) {
      want = mood ? { mood, lit: Math.min(1, Math.max(0, litRatio || 0)) } : null;
      syncAmbient();
    },
    step(beat) {
      // ก้าวต่อเนื่องไล่เสียงขึ้นตามจังหวะ แล้วค้างที่โน้ตบนสุด (หยุดเดินแล้วผู้เรียกเริ่มนับใหม่)
      const freq = SCALE[Math.min(Math.max(0, beat), SCALE.length - 1)];
      tone({ freq: freq / 2, dur: 0.14, vol: 0.24, type: 'triangle', attack: 0.005 });
      tone({ freq: freq * 2, dur: 0.04, vol: 0.04, attack: 0.002 });
    },
    light(order, delayMs) {
      const n = Math.max(0, order);
      const at = rung(delayMs / 1000);
      if (at === null) return;
      // เลยโน้ตบนสุดแล้วสลับสองโน้ตบน ไม่ย้ำโน้ตเดียว
      const top = SCALE.length - 1;
      const i = n <= top ? n : top - ((n - top) % 2);
      bell(SCALE[i], at, 0.17);
      // ทอดตั้งแต่ 5 ดวงขึ้นไป เพิ่มคอร์ด
      if (n >= 4) {
        bell(SCALE[i - 2], at, 0.05, 0.8);
        bell(SCALE[i - 4], at, 0.05, 0.8);
      }
    },
    bigLight(delayMs) {
      const at = delayMs / 1000;
      bell(SCALE[0] / 2, at, 0.3, 1.4);
      bell(SCALE[0], at, 0.16, 1.1);
    },
    friend(count) {
      const i = Math.min(Math.max(count - 1, 0), 3);
      tone({ freq: SCALE[i], dur: 0.18, vol: 0.16 });
      tone({ freq: SCALE[i + 3], at: 0.1, dur: 0.3, vol: 0.16 });
    },
    basket() {
      [0, 2, 4].forEach((i, k) => tone({ freq: SCALE[i], at: k * 0.06, dur: 0.16, vol: 0.12, type: 'triangle' }));
    },
    table(order) {
      const freq = SCALE[Math.min(Math.max(order - 1, 0) * 2, SCALE.length - 1)];
      bell(freq, 0.09, 0.18, 0.5);
      tone({ freq: freq / 2, at: 0.09, dur: 0.55, vol: 0.06 });
    },
    boat() {
      tone({ freq: SCALE[0] / 2, to: SCALE[3] / 2, dur: 0.6, vol: 0.14, attack: 0.15 });
    },
    spare() {
      tone({ freq: 196, dur: 0.1, vol: 0.2, type: 'triangle' });
      bell(SCALE[3], 0.06, 0.1, 0.4);
    },
    undo() {
      tone({ freq: SCALE[2] / 2, dur: 0.12, vol: 0.12, type: 'triangle' });
      tone({ freq: SCALE[0] / 2, at: 0.07, dur: 0.14, vol: 0.1, type: 'triangle' });
    },
    blocked() {
      // เสียงไม้ทุ้มเบา ๆ ตัวบนคือส่วนที่ลำโพงมือถือเล่นได้
      tone({ freq: 130, to: 95, dur: 0.09, vol: 0.1 });
      tone({ freq: 392, to: 330, dur: 0.1, vol: 0.13, attack: 0.006 });
    },
    holdStart(seconds = 0.9) {
      holding += 1;
      syncAmbient();
      let note: { osc: OscillatorNode; gain: GainNode; ctx: AudioContext } | null = null;
      const b = muted || hidden() ? null : bus();
      if (b) {
        try {
          const osc = b.ctx.createOscillator();
          const gain = b.ctx.createGain();
          const glide = Math.max(0.1, seconds);
          // ไล่ขึ้นคู่ห้าตลอดช่วงหยุดนิ่ง ครบวงพอดีเมื่อถึงยอด
          osc.frequency.setValueAtTime(SCALE[0] / 2, b.ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime((SCALE[0] / 2) * 1.5, b.ctx.currentTime + glide);
          gain.gain.setValueAtTime(0.0001, b.ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.06, b.ctx.currentTime + Math.min(0.6, glide));
          osc.connect(gain);
          gain.connect(b.input);
          osc.onended = () => {
            osc.disconnect();
            gain.disconnect();
          };
          osc.start();
          // กันค้างถ้าไม่มีใครเรียกหยุด
          osc.stop(b.ctx.currentTime + 15);
          note = { osc, gain, ctx: b.ctx };
        } catch {
          note = null;
        }
      }
      let done = false;
      return () => {
        if (done) return;
        done = true;
        holding -= 1;
        if (note) {
          try {
            const t = note.ctx.currentTime;
            // ค้างระดับปัจจุบันไว้ก่อนค่อยดับ กันเสียงกระตุกถ้ายกนิ้วกลางคัน
            if (note.gain.gain.cancelAndHoldAtTime) note.gain.gain.cancelAndHoldAtTime(t);
            else note.gain.gain.cancelScheduledValues(t);
            note.gain.gain.setTargetAtTime(0.0001, t, 0.012);
            note.osc.stop(t + 0.05);
            quietUntil = t + 0.11;
          } catch {
            /* หยุดไปแล้ว */
          }
        }
        syncAmbient();
      };
    },
    wave(r2, lamps = 0) {
      // ฆ้องนุ่ม แล้วระฆังไล่ตามระยะของวง
      const lag = Math.min(0.11, Math.max(0, quietUntil - (out?.ctx.currentTime ?? 0)));
      tone({ freq: 130.81, at: lag, dur: 1.6, vol: 0.28, attack: 0.03 });
      tone({ freq: 196.8, at: lag, dur: 1.2, vol: 0.12, attack: 0.03 });
      // เนื้อฆ้องช่วงกลาง: ลำโพงมือถือเล่นต่ำกว่า 300 Hz แทบไม่ได้ ช่วงพีกของเกมจึงต้องมีเสียงที่ได้ยินจริง
      tone({ freq: 392.9, at: lag, dur: 1.3, vol: 0.13, attack: 0.035 });
      tone({ freq: 524.6, at: lag, dur: 0.9, vol: 0.07, attack: 0.04 });
      if (lamps > 0) return;
      const count = Math.min(6, Math.max(2, Math.round(Math.sqrt(Math.max(0, r2))) + 1));
      for (let i = 0; i < count; i += 1) bell(SCALE[i], lag + 0.15 + i * 0.09, 0.08, 0.6);
    },
    spark() {
      SPARK_NOTES.forEach((freq, i) => tone({ freq, at: i * 0.11, dur: 0.45, vol: 0.1 }));
    },
    finish(light) {
      const phrases = [
        [0, 2, 3],
        [2, 3, 5],
        [3, 5, 7],
      ];
      for (let p = 0; p < light; p += 1) {
        phrases[p]?.forEach((i, k) => bell(SCALE[i], p * 0.5 + k * 0.13, 0.15, k === 2 ? 0.9 : 0.4));
      }
    },
    buzz(ms) {
      // เบราว์เซอร์เตือนใน console ถ้าสั่นก่อนผู้ใช้แตะครั้งแรก
      if (muted || typeof navigator === 'undefined' || !navigator.userActivation?.hasBeenActive) return;
      if (typeof navigator.vibrate === 'function') navigator.vibrate(ms);
    },
  };
}
