import { useEffect, useRef } from 'react';
import { createBackStack, type OnBack } from './backStack';

const stack = createBackStack(window);

/** ปุ่มย้อนกลับของมือถือปิดชั้นที่เปิดอยู่ (บนสุดก่อน) ไม่พาออกจากแอป */
export function useBackLayer(open: boolean, onBack: OnBack): void {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (!open) return;
    const layer = { back: () => back.current() };
    stack.open(layer);
    return () => stack.close(layer);
  }, [open]);
}
