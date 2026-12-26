/** สวิตช์จากหน้าผู้จัดงาน (ลานแสง ให้ลานกับเพื่อน) ที่แอปรู้ได้โดยไม่ต้องโหลดใหม่ */
import { useCallback, useEffect, useState } from 'react';
import type { GameStateResponse } from '../types';

export type Features = NonNullable<GameStateResponse['features']>;

/** ถามไม่ได้ (เน็ตหลุด) = null ใช้ค่าที่รู้ล่าสุดต่อไป */
async function fetchFeatures(): Promise<Features | null> {
  try {
    const res = await fetch('/api/features');
    const body = res.ok ? ((await res.json()) as Features) : null;
    return typeof body?.court?.on === 'boolean' ? body : null;
  } catch {
    return null;
  }
}

/** latest = ค่าที่มากับข้อมูลผู้เล่น ถามเองเพิ่มเมื่อแอปกลับมาอยู่หน้าจอหรือเน็ตกลับมา */
export function useFeatures(latest: Features | undefined) {
  const [features, setFeatures] = useState(latest);
  const learn = useCallback((next: Features | null | undefined) => {
    if (next) setFeatures(next);
  }, []);
  useEffect(() => learn(latest), [latest, learn]);
  /** ลานแสงปิดอยู่ไหมตอนนี้ */
  const ask = useCallback(async () => {
    const now = await fetchFeatures();
    learn(now);
    return now?.court.on === false;
  }, [learn]);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') void ask();
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    window.addEventListener('online', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', back);
      window.removeEventListener('online', back);
    };
  }, [ask]);
  return { courtOff: features?.court.on === false ? features.court.line : '', learn, ask };
}
