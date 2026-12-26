/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V4 */
import { Shuffle } from 'lucide-react';

/** แถบคำสอนหลวงปู่บนหน้าเส้นทาง: แตะครั้งเดียวได้อ่านหนึ่งบท ภาพเล็กตัดจากการ์ดของทีมเนื้อหา */
export function TeachingStrip({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="rbk-card-hero w-full min-h-[72px] flex items-center gap-3 pl-2.5 pr-3 py-2 text-left cursor-pointer hover:bg-rbk-gold-soft active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky"
    >
      <img src="/assets/game/teaching-card.webp" alt="" width={132} height={200} className="w-9 h-[54px] shrink-0 rounded-md border border-line object-cover -rotate-3" />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-extrabold text-ink leading-snug">คำสอนหลวงปู่</span>
        <span className="block text-sm font-semibold text-ink-soft leading-snug">สุ่มอ่านหนึ่งบท</span>
      </span>
      <span className="w-11 h-11 shrink-0 rounded-full bg-rbk-gold-soft border-2 border-ink flex items-center justify-center text-ink">
        <Shuffle className="w-5 h-5" aria-hidden="true" />
      </span>
    </button>
  );
}
