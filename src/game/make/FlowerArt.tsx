/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V4 */
/** ดอกไม้สามชนิดที่ฝากไว้บนลานได้ (ดาวเรืองใช้ภาพเดียวกับซุ้มและกลีบของเกม) */
import type { Flower } from './court';

export const FLOWER_NAME: Record<Flower, string> = { marigold: 'ดาวเรือง', lotus: 'ดอกบัว', jasmine: 'ดอกมะลิ' };

export function FlowerArt({ kind }: { kind: Flower }) {
  if (kind === 'marigold') return <img className="mk-flower" src="/assets/game/petal-marigold-1.webp" alt="" draggable={false} />;
  if (kind === 'lotus') {
    const petal = 'M32 52 C22 42 24 26 32 14 C40 26 42 42 32 52Z';
    return (
      <svg viewBox="0 0 64 64" className="mk-flower" aria-hidden="true">
        {[-64, 64, -34, 34, 0].map((r) => (
          <path key={r} d={petal} transform={`rotate(${r} 32 50)`} className={Math.abs(r) === 64 ? 'mk-lotus-back' : 'mk-lotus'} />
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="mk-flower" aria-hidden="true">
      {[0, 60, 120, 180, 240, 300].map((r) => (
        <path key={r} d="M32 32 C22 24 24 9 32 5 C40 9 42 24 32 32Z" transform={`rotate(${r} 32 32)`} className="mk-jasmine" />
      ))}
      <circle cx="32" cy="32" r="5" className="mk-jasmine-heart" />
    </svg>
  );
}
