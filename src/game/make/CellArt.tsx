/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V4 */
/** ภาพของหนึ่งช่องตอนจัดลาน ใช้รูปชุดเดียวกับกระดานเล่น (ผู้ครอบต้องมีคลาส court-board และกำหนด --c) */
import { memo, type CSSProperties } from 'react';
import { guideBearSrc, walkSheetSrc } from '../../components/rankBears';
import type { RankTierKey } from '../../types';
import { HatArt, Piece } from '../board/pieces';
import type { CellChar } from '../types';
import { MAKE_W, flowersOn, type Flower, type FlowerCount } from './court';
import { FlowerArt } from './FlowerArt';

const friendTier = (tier: RankTierKey): RankTierKey => (tier === 'silver' ? 'gold' : 'silver');

export function PieceArt({ ch, cell, tier }: { ch: CellChar; cell: number; tier: RankTierKey }) {
  if (ch === '.' || ch === '~') return null;
  return (
    <span className={`cb-piece${ch === 'L' || ch === 'D' ? ' cb-lamp' : ''}`} data-ch={ch}>
      {ch === 'S' || ch === 'F' ? (
        <img className="mk-bear" data-friend={ch === 'F' || undefined} src={guideBearSrc('wai', ch === 'S' ? tier : friendTier(tier))} alt="" draggable={false} />
      ) : ch === 'T' ? (
        <span className="mk-buddy">
          <span style={{ backgroundImage: `url(${walkSheetSrc(friendTier(tier))})` }} />
          <HatArt />
        </span>
      ) : (
        <Piece ch={ch} cell={cell} />
      )}
    </span>
  );
}

interface CellArtProps {
  ch: CellChar;
  cell: number;
  tier: RankTierKey;
  /** ทางที่เพื่อนเดินบ่อย 0-3 */
  glow?: number;
  flower?: Flower;
}

export const CellArt = memo(function CellArt({ ch, cell, tier, glow = 0, flower }: CellArtProps) {
  return (
    <>
      <span
        className="cb-tile"
        data-kind={ch === '#' ? 'garden' : ch === '~' ? 'water' : ch === 'L' || ch === 'D' ? 'plinth' : 'path'}
        data-alt={((cell % MAKE_W) + Math.floor(cell / MAKE_W)) % 2}
      />
      {glow > 0 && <span className="mk-glow" data-n={glow} />}
      <PieceArt ch={ch} cell={cell} tier={tier} />
      {flower && <FlowerArt kind={flower} />}
    </>
  );
});

interface MiniCourtProps {
  rows: readonly string[];
  tier: RankTierKey;
  /** ขนาดช่อง: px หรือค่า CSS */
  cell: number | string;
  veil?: boolean;
  glow?: readonly number[] | null;
  flowers?: FlowerCount;
}

/** ภาพย่อของทั้งลาน ใช้ในหน้าเลือกแบบและลานที่ให้ไป */
export function MiniCourt({ rows, tier, cell, veil, glow, flowers }: MiniCourtProps) {
  const placed = flowers && flowersOn(rows, flowers);
  return (
    <span className="court-board mk-grid mk-mini" data-veil={veil || undefined} style={{ '--c': typeof cell === 'number' ? `${cell}px` : cell } as CSSProperties} aria-hidden="true">
      {[...rows.join('')].map((ch, i) => (
        <span key={i} className="mk-cell">
          <CellArt ch={ch as CellChar} cell={i} tier={tier} glow={glow?.[i]} flower={placed?.get(i)} />
        </span>
      ))}
    </span>
  );
}
