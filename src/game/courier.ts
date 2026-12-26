/** คนส่งของ: ผลที่ค้างในเครื่องไปถึงเซิร์ฟเวอร์เองเงียบ ๆ ลองใหม่ห่างขึ้นเรื่อย ๆ จนหมดคิว ไม่ขึ้นกับว่าลานเปิดอยู่ไหม */
import { flushQueue, onQueue } from './api.ts';

/** วินาทีก่อนลองใหม่แต่ละครั้ง (ครั้งต่อ ๆ ไปใช้ค่าสุดท้าย) */
export const RETRY_S = [4, 8, 15, 30, 60] as const;

export interface Courier {
  /** มีเหตุให้เชื่อว่าส่งได้แล้ว: ลองเดี๋ยวนี้ และเริ่มนับระยะใหม่ */
  poke(): void;
  stop(): void;
}

export function startCourier(volunteerId: string): Courier {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let tries = 0;
  const wait = () => {
    clearTimeout(timer);
    // สุ่มเหลื่อมเล็กน้อย ทุกเครื่องจะได้ไม่ส่งพร้อมกันตอนเซิร์ฟเวอร์เพิ่งกลับมา
    const s = RETRY_S[Math.min(tries, RETRY_S.length - 1)] * (0.85 + Math.random() * 0.3);
    timer = setTimeout(() => {
      timer = undefined;
      // จอปิดอยู่ไม่ต้องส่ง พอกลับมาดู useCourt จะ poke เอง
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      tries += 1;
      void flushQueue(volunteerId);
    }, s * 1000);
  };
  const off = onQueue((e) => {
    if (e.volunteerId !== volunteerId) return;
    if (e.type === 'queued' && timer === undefined) {
      tries = 0;
      wait();
    }
    if (e.type !== 'flushed') return;
    if (e.left > 0) return wait();
    clearTimeout(timer);
    timer = undefined;
    tries = 0;
  });
  return {
    poke() {
      tries = 0;
      void flushQueue(volunteerId);
    },
    stop() {
      off();
      clearTimeout(timer);
    },
  };
}
