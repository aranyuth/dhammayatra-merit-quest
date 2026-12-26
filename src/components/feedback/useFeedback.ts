import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMyFeedback, onAskFeedback, type FeedbackStart } from '../../lib/feedback';

const CHECK_EVERY_MS = 5 * 60_000;

/** แผ่นแจ้งเรื่องเปิดอยู่ไหม และมีคำตอบที่ยังไม่ได้อ่านไหม (ถามเฉพาะเครื่องที่เคยแจ้งเรื่อง) */
export function useFeedback(owner: string) {
  const [start, setStart] = useState<FeedbackStart | null>(null);
  const [fresh, setFresh] = useState(false);
  const checkedAt = useRef(0);

  useEffect(() => onAskFeedback(setStart), []);

  useEffect(() => {
    let live = true;
    const check = () => {
      checkedAt.current = Date.now();
      fetchMyFeedback(owner)
        .then((items) => live && setFresh(items.some((x) => x.fresh)))
        .catch(() => {
          // ไม่มีเน็ต ไว้ถามใหม่ตอนกลับมาเปิดแอป
        });
    };
    const onShow = () => {
      if (document.visibilityState === 'visible' && Date.now() - checkedAt.current > CHECK_EVERY_MS) check();
    };
    setFresh(false);
    check();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [owner]);

  const close = useCallback(() => setStart(null), []);
  const seen = useCallback(() => setFresh(false), []);
  return { start, open: setStart, close, fresh, seen };
}
