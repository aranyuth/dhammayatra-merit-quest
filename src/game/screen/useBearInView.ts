/** ลานสูงกว่าจอ (แนวนอนที่เลือกเล่นต่อ): เลื่อนลานให้เห็นหมีกับช่องรอบตัวเสมอ แต่ไม่ขยับตอนนิ้วยังแตะอยู่ */
import { useEffect, useRef, type RefObject } from 'react';

export function useBearInView(board: RefObject<HTMLElement | null>, cell: number, on: boolean): void {
  const bear = useRef(cell);
  const look = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = board.current;
    if (!on || !el) return;
    let frame = 0;
    let settled = false;
    /** หมีย้ายช่องหรือลานเปลี่ยนขนาดแล้วยังไม่ได้ดู: คนที่เลื่อนลานเองเฉย ๆ จะไม่ถูกดึงกลับ */
    let due = false;
    const fingers = new Set<number>();
    const run = () => {
      const tile = el.querySelector(`.cb-tile[data-cell="${bear.current}"]`)?.getBoundingClientRect();
      if (fingers.size || !due || !tile?.height) return;
      due = false;
      const calm = !settled || matchMedia('(prefers-reduced-motion: reduce)').matches;
      settled = true;
      const box = el.getBoundingClientRect();
      const room = tile.height * 1.1;
      if (tile.top - room >= box.top && tile.bottom + room <= box.bottom) return;
      const top = el.scrollTop + (tile.top + tile.bottom - box.top - box.bottom) / 2;
      el.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
    };
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
    };
    const ask = () => {
      due = true;
      soon();
    };
    const down = (e: PointerEvent) => fingers.add(e.pointerId);
    const up = (e: PointerEvent) => {
      if (fingers.delete(e.pointerId)) soon();
    };
    look.current = ask;
    ask();
    const size = new ResizeObserver(ask);
    size.observe(el);
    const grid = el.querySelector('[role="application"]');
    if (grid) size.observe(grid);
    el.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      look.current = null;
      cancelAnimationFrame(frame);
      size.disconnect();
      el.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, [board, on]);

  useEffect(() => {
    bear.current = cell;
    look.current?.();
  }, [cell]);
}
