/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V4 */
/** แถบ "ลานที่คุณให้ไป" ในหน้าลานแสง โหลดเฉพาะคนที่เคยให้ลาน (ใช้ภาพของกระดานเล่น) */
import { ArrowRight } from 'lucide-react';
import type { RankTierKey } from '../../types';
import '../court.css';
import '../board/board.css';
import './make.css';
import type { GivenCourt } from './api';
import { MiniCourt } from './CellArt';

const sum = (courts: readonly GivenCourt[], of: (c: GivenCourt) => number) => courts.reduce((n, c) => n + of(c), 0);

/** ของใหม่มาก่อนเสมอ: สาธุ ดอกไม้ คนเดิน แล้วจึงเป็นยอดรวม */
function backText(given: readonly GivenCourt[]): string {
  const sadhus = sum(given, (c) => c.fresh.sadhus);
  const flowers = sum(given, (c) => c.fresh.flowers);
  const walks = sum(given, (c) => c.fresh.walks);
  if (sadhus > 0) return `มีสาธุใหม่ ${sadhus}${flowers > 0 ? ` ดอกไม้ใหม่ ${flowers}` : ''}`;
  if (flowers > 0) return `มีดอกไม้ใหม่ ${flowers} ดอก`;
  if (walks > 0) return `มีเพื่อนเดินเพิ่ม ${walks} คน`;
  const all = sum(given, (c) => c.walks);
  return all > 0 ? `เพื่อนเดินแล้ว ${all} ครั้ง สาธุ ${sum(given, (c) => c.sadhus)}` : 'รอเพื่อนมาเดิน';
}

const THUMBS = 2;

/** line = บรรทัดเดียวไม่มีภาพลาน ใช้เป็นข่าวใต้ปุ่มหลักของวัน */
export function GivenStrip({ given, tier, line = false, onOpen }: { given: readonly GivenCourt[]; tier: RankTierKey; line?: boolean; onOpen: () => void }) {
  const fresh = given.some((c) => c.fresh.sadhus + c.fresh.flowers + c.fresh.walks > 0);
  return (
    <button type="button" className="mk-gave" data-line={line || undefined} data-new={fresh || undefined} onClick={onOpen}>
      {!line && given.slice(0, THUMBS).map((c) => (
        <MiniCourt key={c.receipt} rows={c.rows} veil={c.veil} flowers={c.flowers} tier={tier} cell={13} />
      ))}
      <span>
        <b>ลานที่คุณให้ไป</b>
        <span>{backText(given)}</span>
      </span>
      {line && <ArrowRight aria-hidden="true" />}
    </button>
  );
}
