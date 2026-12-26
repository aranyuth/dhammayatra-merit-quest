/* Hallmark · pre-emit critique: P5 H4 E4 S5 R4 V4 */
/** ภาพนิ่งของสิ่งในลาน วาดด้วย SVG ใช้สีจากโทเคนผ่านคลาส cbp-* ใน board.css */
import { memo, type CSSProperties } from 'react';
import type { CellChar } from '../types';

const LAMP_UNLIT = '/assets/game/lamp-stand-unlit.webp';
export const LAMP_LIT = '/assets/game/lamp-stand-lit.webp';

export function LampArt() {
  return (
    <>
      <img className="cb-lamp-off" src={LAMP_UNLIT} alt="" draggable={false} />
      <img className="cb-lamp-on" src={LAMP_LIT} alt="" draggable={false} />
      <span className="cb-lamp-flame" />
    </>
  );
}

/**
 * ขาตั้งโคมใหญ่: แขนโค้งสองข้างถือเชิงเทียน ฐานสองชั้น เงาจึงต่างจากโคมธรรมดาตั้งแต่ยังไม่ติด
 * ได้แสงมาทางหนึ่ง เชิงเทียนข้างหนึ่งติด ครบสองข้างโคมกลางจึงสว่าง (พิกัด: 1 ช่อง = 100)
 */
function TwinStand() {
  const arms = 'M50 67 C36 76 12 74 12 55 M50 67 C64 76 88 74 88 55';
  const cup = (x: number) => (
    <g key={x} transform={`translate(${x} 0)`}>
      <path d="M-12 45 H12 C11 54 6 58 0 58 C-6 58 -11 54 -12 45Z" className="cbp-arm-cup" />
      <path d="M0 20 C9 31 9 43 0 43 C-9 43 -9 31 0 20Z" className="cbp-arm-wait" />
      <path d="M0 20 C9 31 9 43 0 43 C-9 43 -9 31 0 20Z" className="cbp-arm-flame" />
    </g>
  );
  return (
    <svg viewBox="-10 -40 120 140" className="cb-twin">
      <path d="M22 86 H78 V92 H88 V99 H12 V92 H22Z" className="cbp-arm-foot" />
      <path d={arms} className="cbp-arm-rim" />
      <path d={arms} className="cbp-arm" />
      {cup(12)}
      {cup(88)}
    </svg>
  );
}

function Lotus() {
  const petal = 'M32 50 C22 40 24 26 32 17 C40 26 42 40 32 50Z';
  return (
    <svg viewBox="0 0 64 64" className="cb-svg cb-lotus">
      <circle cx="32" cy="35" r="27" className="cbp-pad" />
      <circle cx="32" cy="35" r="22.5" className="cbp-pad-line" />
      <g className="cb-lotus-bloom">
        <path d={petal} transform="rotate(-68 32 48)" className="cbp-lotus-b" />
        <path d={petal} transform="rotate(68 32 48)" className="cbp-lotus-b" />
        <path d={petal} transform="rotate(-38 32 49)" className="cbp-lotus-a" />
        <path d={petal} transform="rotate(38 32 49)" className="cbp-lotus-a" />
        <path d={petal} className="cbp-lotus-c" />
        <ellipse cx="32" cy="47" rx="8" ry="3.6" className="cbp-flame" />
      </g>
    </svg>
  );
}

/**
 * บัวตูม: ดอกบัวเดียวกับลานบัวซ้อนรออยู่ใต้ดอกตูม โคมข้าง ๆ ติดแล้ว (is-open) กลีบคลี่ออกทีละคู่
 * --r = มุมของกลีบเมื่อบาน, --i = ลำดับการคลี่
 */
function Bud() {
  const petal = 'M32 50 C22 40 24 26 32 17 C40 26 42 40 32 50Z';
  const fold = (r: number, i: number, tone: string) => (
    <path d={petal} className={`cb-fold ${tone}`} style={{ '--r': `${r}deg`, '--i': i } as CSSProperties} />
  );
  return (
    <svg viewBox="0 0 64 64" className="cb-svg cb-lotus cb-bud">
      <circle cx="32" cy="35" r="27" className="cbp-pad" />
      <circle cx="32" cy="35" r="22.5" className="cbp-pad-line" />
      <g className="cb-lotus-bloom">
        {fold(-68, 2, 'cbp-lotus-b')}
        {fold(68, 2, 'cbp-lotus-b')}
        {fold(-38, 1, 'cbp-lotus-a')}
        {fold(38, 1, 'cbp-lotus-a')}
        {fold(0, 0, 'cbp-lotus-c')}
        <ellipse cx="32" cy="47" rx="8" ry="3.6" className="cb-bud-heart cbp-flame" />
      </g>
      <g className="cb-bud-shut">
        <ellipse cx="32" cy="53" rx="11" ry="3.4" className="cbp-shadow" />
        <path d="M32 11 C42 23 45 40 32 53 C19 40 22 23 32 11Z" className="cbp-lotus-b" />
        <path d="M32 11 C37 24 38 39 32 53 C26 39 27 24 32 11Z" className="cbp-lotus-a" />
        <path d="M32 54 C20 50 17 39 20 30 C26 35 31 43 32 54Z" className="cbp-sepal" />
        <path d="M32 54 C44 50 47 39 44 30 C38 35 33 43 32 54Z" className="cbp-sepal" />
      </g>
    </svg>
  );
}

function Basket() {
  return (
    <>
      <svg viewBox="0 0 64 64" className="cb-svg">
        <ellipse cx="32" cy="56" rx="18" ry="4" className="cbp-shadow" />
        <path d="M24 55 L28 43 H36 L40 55Z" className="cbp-gold-deep" />
        <path d="M10 33 H54 C52 43 42 46 32 46 C22 46 12 43 10 33Z" className="cbp-gold" />
        <ellipse cx="32" cy="33" rx="22" ry="5.5" className="cbp-gold-hi" />
      </svg>
      <img className="cb-basket-flower" src="/assets/game/petal-marigold-2.webp" alt="" draggable={false} />
      <span className="cb-badge cb-badge-plus">+3</span>
    </>
  );
}

function Table({ n }: { n: string }) {
  return (
    <>
      <svg viewBox="0 0 64 64" className="cb-svg">
        <ellipse cx="32" cy="57" rx="23" ry="4" className="cbp-shadow" />
        <path d="M13 34 V56 M51 34 V56" className="cbp-leg" />
        <path d="M8 26 H56 V42 C50 47 44 41 38 45 C32 49 26 41 20 45 C15 47 11 45 8 42Z" className="cbp-cloth" />
        <rect x="6" y="21" width="52" height="8" rx="3.5" className="cbp-cloth-top" />
        <g className="cb-table-gift">
          <path d="M27 21 L29 16 H35 L37 21Z" className="cbp-gold-deep" />
          <path d="M18 10 H46 C44 16 38 17.5 32 17.5 C26 17.5 20 16 18 10Z" className="cbp-gold" />
          <circle cx="23" cy="7.5" r="4.6" className="cbp-petal" />
          <circle cx="41" cy="7.5" r="4.6" className="cbp-petal" />
          <circle cx="32" cy="5" r="5.6" className="cbp-gold-hi" />
          <circle cx="32" cy="5" r="2.4" className="cbp-petal" />
          <ellipse cx="32" cy="10.5" rx="14" ry="2.4" className="cbp-gold-hi" />
        </g>
      </svg>
      <span className="cb-badge cb-badge-table">
        <b>{n}</b>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5 L10 17.5 L19 7" />
        </svg>
      </span>
    </>
  );
}

function Pier({ mark }: { mark: string }) {
  return (
    <>
      <svg viewBox="0 0 64 64" className="cb-svg cb-pier">
        <path d="M1 41 q4 -3 8 0 M55 41 q4 -3 8 0 M2 56 q3.5 -3 7 0 M55 57 q3.5 -3 7 0" className="cbp-wake" />
        <g className="cb-pier-boat">
          <path d="M1 5 C6 26 18 33 32 33 C46 33 58 26 63 5 C55 15 45 18 32 18 C19 18 9 15 1 5Z" className="cbp-boat" />
          <path d="M8 14.5 C17 23.5 47 23.5 56 14.5 M22 19 V24 M42 19 V24" className="cbp-boat-line" />
          <circle cx="3" cy="6" r="3.4" className="cbp-petal" />
        </g>
        <path d="M22 34 H42 L49 63 H15Z" className="cbp-deck" />
        <path d="M20.4 41 H43.6 M18.6 48.5 H45.4 M16.8 56 H47.2" className="cbp-plank" />
        <path d="M20 43 V34 M44 43 V34 M14 62 V51 M50 62 V51" className="cbp-pile" />
        <path d="M44 34.5 C49 38 55 26 57 17" className="cbp-rope" />
      </svg>
      <span className="cb-pier-mark" data-mark={mark}>
        {Array.from({ length: mark === 'P' ? 1 : 2 }, (_, i) => (
          <i key={i} />
        ))}
      </span>
    </>
  );
}

export function BoatArt() {
  return (
    <svg viewBox="0 0 80 48" className="cb-svg">
      <path d="M4 14 C14 44 66 44 76 14 C64 24 16 24 4 14Z" className="cbp-boat" />
      <path d="M10 18 C24 27 56 27 70 18" className="cbp-boat-line" />
      <circle cx="8" cy="15" r="4" className="cbp-petal" />
      <circle cx="72" cy="15" r="4" className="cbp-petal" />
    </svg>
  );
}

function Gate() {
  const flowers = [
    [12, 60, 15], [11, 46, 14], [14, 32, 15], [23, 20, 16], [40, 14, 19], [57, 20, 16], [66, 32, 15], [69, 46, 14], [68, 60, 15],
  ] as const;
  return (
    <svg viewBox="0 0 80 92" className="cb-svg cb-gate-art">
      <ellipse cx="40" cy="86" rx="33" ry="5" className="cbp-shadow" />
      <path d="M17 86 V42 A23 25 0 0 1 63 42 V86Z" className="cb-gate-light" />
      <path d="M12 86 V42 A28 30 0 0 1 68 42 V86" className="cbp-arch" />
      <path d="M12 86 V42 A28 30 0 0 1 68 42 V86" className="cbp-arch-leaf" />
      {flowers.map(([x, y, s]) => (
        <image key={`${x}-${y}`} href="/assets/game/petal-marigold-1.webp" x={x - s * 0.72} y={y - s * 0.72} width={s * 1.44} height={s * 1.44} />
      ))}
    </svg>
  );
}

function Garden({ v }: { v: number }) {
  const flip = v % 2 ? 'translate(64 0) scale(-1 1)' : undefined;
  return (
    <svg viewBox="0 0 64 64" className="cb-svg">
      <g transform={flip}>
        <ellipse cx="33" cy="55" rx="25" ry="5" className="cbp-shadow" />
        <circle cx="19" cy="41" r="14" className="cbp-leaf-a" />
        <circle cx="45" cy="42" r="14.5" className="cbp-leaf-a" />
        <circle cx="32" cy="29" r="17" className="cbp-leaf-b" />
        <path d="M21 27 A13 13 0 0 1 36 16" className="cbp-leaf-line" />
        <path d="M37 40 A11 11 0 0 1 50 34" className="cbp-leaf-line" />
        {v % 3 !== 0 && (
          <>
            <circle cx="25" cy="35" r="3.2" className="cbp-petal" />
            <circle cx="41" cy="26" r="3.2" className="cbp-petal" />
            <circle cx="48" cy="46" r="2.8" className="cbp-petal" />
          </>
        )}
      </g>
    </svg>
  );
}

export const Piece = memo(function Piece({ ch, cell }: { ch: CellChar; cell: number }) {
  switch (ch) {
    case 'L':
      return <LampArt />;
    case 'D':
      return (
        <>
          <TwinStand />
          <LampArt />
        </>
      );
    case 'O':
      return <Lotus />;
    case 'U':
      return <Bud />;
    case 'B':
      return <Basket />;
    case '1':
    case '2':
    case '3':
      return <Table n={ch} />;
    case 'P':
    case 'Q':
      return <Pier mark={ch} />;
    case 'G':
      return <Gate />;
    case '#':
      return <Garden v={cell} />;
    default:
      return null;
  }
});

export function MistArt({ v }: { v: number }) {
  return (
    <svg viewBox="0 0 96 96" className="cb-svg">
      <g transform={v % 2 ? 'translate(96 0) scale(-1 1)' : undefined}>
        <path d="M22 58 C32 50 40 64 52 56 M46 38 C54 32 62 42 72 36" className="cbp-mist-line" />
      </g>
    </svg>
  );
}

/** งอบของบัดดี้: ทรงกรวยปีกกว้าง เห็นต่างจากเพื่อนได้จากเงา ไม่ต้องพึ่งสี (พิกัดเดียวกับช่องเดิน 192) */
export function HatArt() {
  return (
    <svg viewBox="0 0 192 192" className="cb-hat">
      <path d="M34 31 C52 16 70 2 93 -17 C116 2 134 16 152 31 C134 42 52 42 34 31Z" className="cbp-hat" />
      <path d="M34 31 C52 24 134 24 152 31 C134 42 52 42 34 31Z" className="cbp-hat-brim" />
      <path d="M93 -15 L73 25 M93 -15 L113 25 M63 9 C78 15 108 15 123 9" className="cbp-hat-line" />
    </svg>
  );
}

/** หัวใจเหนือไหล่เพื่อนที่ยังรออยู่: มารับไปด้วยกันได้ หายไปเมื่อร่วมขบวน */
export function HeartArt() {
  return (
    <svg viewBox="0 0 32 32" className="cb-call">
      <path d="M16 28 C6 21 3 15 4 10 C5 5 12 3 16 9 C20 3 27 5 28 10 C29 15 26 21 16 28Z" className="cbp-call" />
    </svg>
  );
}

export function HandArt() {
  return (
    <svg viewBox="0 0 48 56" className="cb-svg">
      <path
        d="M17 30 V9 A4.5 4.5 0 0 1 26 9 V24 L38 27 C42 28 43 31 42.5 35 L41 45 C40 50 36 53 31 53 H26 C22 53 19 51 17 48 L8 36 C5 32 10 28 13 31Z"
        className="cbp-hand"
      />
    </svg>
  );
}
