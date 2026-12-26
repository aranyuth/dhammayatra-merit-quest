let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  // ใช้ตัวเล่นเสียงตัวเดียวทั้งแอป (มือถือจำกัดจำนวน เปิดใหม่ทุกครั้งแล้วเสียงจะหาย)
  if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctx();
  if (audioCtx.state !== 'running') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, startDelay: number, duration: number, volume: number, type: OscillatorType = 'sine') {
  const ctx = getCtx();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startDelay);

  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startDelay);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startDelay + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startDelay + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startDelay);
  osc.stop(ctx.currentTime + startDelay + duration + 0.02);
}

/** เสียงระฆัง/เพนทาโทนิกไทยนุ่มๆ ไม่รบกวนบรรยากาศงานบุญ */
export function playChime(tier: 'small' | 'medium' | 'large', muted: boolean) {
  if (muted) return;
  if (tier === 'small') {
    playTone(587.33, 0, 0.25, 0.08); // D5
    return;
  }
  if (tier === 'medium') {
    playTone(523.25, 0, 0.35, 0.1); // C5
    playTone(659.25, 0.09, 0.42, 0.1); // E5
    playTone(783.99, 0.18, 0.55, 0.11); // G5
    return;
  }
  // Boss / Milestone pentatonic fanfare
  playTone(523.25, 0, 0.35, 0.1);
  playTone(659.25, 0.08, 0.35, 0.1);
  playTone(783.99, 0.16, 0.4, 0.11);
  playTone(1046.5, 0.26, 0.85, 0.13);
}

const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

/** เสียงแตะโดนในมินิเกม: ไล่โน้ตสูงขึ้นตามคอมโบ */
export function playComboChime(combo: number, special: boolean, muted: boolean) {
  if (muted) return;
  try {
    const freq = PENTATONIC_HZ[Math.min(Math.max(0, combo - 1), PENTATONIC_HZ.length - 1)];
    if (special) playTone(freq * 1.25, 0, 0.48, 0.2, 'triangle');
    else playTone(freq, 0, 0.34, 0.14);
  } catch {
    // เสียงเล่นไม่ได้ก็ให้เกมเดินต่อ
  }
}
