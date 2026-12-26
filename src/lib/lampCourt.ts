/** กติกาของเกมจุดประทีป (ไม่ผูกกับ React เพื่อให้เทสได้) */
export const LAMP_COUNT = 12;
export const COURT_BONUS = 5;
/** เรียกพร้อมกัน 2 ดวงตลอดเกม และไม่เร่งขึ้นช่วงท้าย ผู้สูงอายุเล่นทันเท่ากันทั้งรอบ */
export const MAX_CALLING = 2;
export const CALL_MS = 2800;

export type Lamp = { kind: 'idle' } | { kind: 'calling'; until: number } | { kind: 'lit' };

export function newCourt(): Lamp[] {
  return Array.from({ length: LAMP_COUNT }, () => ({ kind: 'idle' }));
}

export function litCount(court: readonly Lamp[]): number {
  return court.filter((lamp) => lamp.kind === 'lit').length;
}

/** ดับวงทองที่หมดเวลา แล้วเรียกโคมดวงใหม่ให้ครบ 2 ดวง คืน court เดิมถ้าไม่มีอะไรเปลี่ยน */
export function stepCourt(
  court: Lamp[],
  now: number,
  random: () => number = Math.random,
): { court: Lamp[]; missed: boolean } {
  const expired = new Set<number>();
  court.forEach((lamp, i) => {
    if (lamp.kind === 'calling' && now >= lamp.until) expired.add(i);
  });
  const calling = court.filter((lamp) => lamp.kind === 'calling').length - expired.size;
  const idle = court.flatMap((lamp, i) => (lamp.kind === 'idle' ? [i] : []));
  // โคมที่เพิ่งหมดเวลาจะถูกเรียกซ้ำก็ต่อเมื่อไม่มีดวงอื่นเหลือ
  const lastResort = [...expired];
  const picks = new Set<number>();
  for (let need = MAX_CALLING - calling; need > 0; need -= 1) {
    const pool = idle.length > 0 ? idle : lastResort;
    if (pool.length === 0) break;
    const [picked] = pool.splice(Math.floor(random() * pool.length), 1);
    picks.add(picked);
  }
  if (expired.size === 0 && picks.size === 0) return { court, missed: false };
  return {
    court: court.map((lamp, i): Lamp => {
      if (picks.has(i)) return { kind: 'calling', until: now + CALL_MS };
      return expired.has(i) ? { kind: 'idle' } : lamp;
    }),
    missed: expired.size > 0,
  };
}

/** จุดโคมที่ถูกเรียก คืน null ถ้าดวงนั้นยังไม่ถูกเรียกหรือจุดไปแล้ว (แตะผิดไม่เสียอะไร) */
export function lightLamp(court: readonly Lamp[], index: number): Lamp[] | null {
  if (court[index]?.kind !== 'calling') return null;
  return court.map((lamp, i): Lamp => (i === index ? { kind: 'lit' } : lamp));
}
