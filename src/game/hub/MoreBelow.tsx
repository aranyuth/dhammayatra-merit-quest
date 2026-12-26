/* Hallmark · pre-emit critique: P5 H5 E4 S4 R5 V4 */
/** บอกว่าข้างล่างยังมีต่อ: เงาที่ขอบล่างกับปุ่มเลื่อน หายไปเองเมื่อถึงท้ายหน้า */
import { useEffect, useState, type RefObject } from 'react';
import { ChevronDown } from 'lucide-react';
import { prefersReduced } from './model';

/** เหลือน้อยกว่านี้ถือว่าถึงท้ายแล้ว */
const NEAR_END = 28;

export function MoreBelow({ box }: { box: RefObject<HTMLElement | null> }) {
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => setMore(el.scrollHeight - el.clientHeight - el.scrollTop > NEAR_END);
    look();
    el.addEventListener('scroll', look, { passive: true });
    // คำสอนโหลดมาทีหลัง หน้าจึงยาวขึ้นได้
    const ro = new ResizeObserver(look);
    ro.observe(el);
    for (const child of el.children) ro.observe(child);
    const added = new MutationObserver(() => {
      for (const child of el.children) ro.observe(child);
      look();
    });
    added.observe(el, { childList: true });
    return () => {
      el.removeEventListener('scroll', look);
      ro.disconnect();
      added.disconnect();
    };
  }, [box]);
  if (!more) return null;
  return (
    <div className="fin-more">
      <button type="button" onClick={() => box.current?.scrollBy({ top: box.current.clientHeight * 0.7, behavior: prefersReduced() ? 'auto' : 'smooth' })}>
        มีต่อข้างล่าง <ChevronDown aria-hidden="true" />
      </button>
    </div>
  );
}
