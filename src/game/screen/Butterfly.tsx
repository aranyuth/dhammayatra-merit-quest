/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V4 */
/** ผีเสื้อของโจทย์แถม: เกาะอยู่บนช่องหนึ่งของกระดาน ไม่รับการแตะ ไม่ขวางการเดิน */
import { useLayoutEffect, useRef } from 'react';
import { ButterflyIcon } from './icons';

export function Butterfly({ cell, away }: { cell: number; /** เดินทับไปแล้ว บินขึ้น */ away: boolean }) {
  const el = useRef<HTMLSpanElement>(null);
  // วัดจากช่องจริงบนจอ กระดานเปลี่ยนขนาดเมื่อไรก็วางใหม่
  useLayoutEffect(() => {
    const me = el.current;
    const board = me?.parentElement;
    if (!me || !board) return;
    const put = () => {
      const tile = board.querySelector(`.cb-tile[data-cell="${cell}"]`)?.getBoundingClientRect();
      if (!tile?.width) return;
      const box = board.getBoundingClientRect();
      me.style.left = `${tile.left - box.left + tile.width / 2}px`;
      me.style.top = `${tile.top - box.top + board.scrollTop + tile.height / 2}px`;
      me.style.width = `${tile.width * 0.46}px`;
      me.dataset.on = '';
    };
    put();
    const grid = board.querySelector('[role="application"]');
    const seen = new ResizeObserver(put);
    seen.observe(board);
    if (grid) seen.observe(grid);
    return () => seen.disconnect();
  }, [cell]);
  return (
    <span ref={el} aria-hidden="true" className="cs-butterfly" data-away={away || undefined}>
      <ButterflyIcon />
    </span>
  );
}
