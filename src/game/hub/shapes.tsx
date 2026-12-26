/** รูปทรงเล็กของหน้าหลัก วาดด้วย SVG สีมาจาก currentColor หรือโทเคนของ .court */
import type { DayElement, LevelDef } from '../types';

const Lamp = ({ x = 0, s = 1 }: { x?: number; s?: number }) => (
  <path
    transform={`translate(${x} ${48 - 48 * s}) scale(${s})`}
    d="M20 6h8c1 5 6 7 6 13 0 5-3 8-6 9v2c3 2-1 5 0 9l6 2c4 2 4 4 0 4H14c-4 0-4-2 0-4l6-2c1-4-3-7 0-9v-2c-3-1-6-4-6-9 0-6 5-8 6-13Z"
  />
);
const Bear = ({ x = 0 }: { x?: number }) => (
  <path transform={`translate(${x} 0)`} d="M15 12a5 5 0 0 1 8-3 14 14 0 0 1 7 0 5 5 0 1 1 7 7c3 7 0 13-4 15 4 3 5 8 4 14H16c-1-6 0-11 4-14-4-2-7-8-4-15a5 5 0 0 1-1-4Z" />
);
const flower = (x: number, y: number, r: number) =>
  [0, 1, 2, 3, 4].map((i) => (
    <circle key={`${x}${i}`} cx={x + Math.cos(i * 1.257) * r} cy={y + Math.sin(i * 1.257) * r} r={r * 0.72} />
  ));

/** เงาของสิ่งในลาน ใช้กับ "พรุ่งนี้" */
export function ElementShape({ element, className }: { element: DayElement; className?: string }) {
  const body: Record<DayElement, React.ReactNode> = {
    path: flower(24, 24, 9),
    chain: <><Lamp x={-13} s={0.8} /><Lamp x={5} /><Lamp x={24} s={0.8} /></>,
    lotus: <path d="M24 5c7 9 9 20 0 32-9-12-7-23 0-32ZM9 14c2 12 5 19 13 24C10 37 5 27 9 14Zm30 0c4 13-1 23-13 24 8-5 11-12 13-24ZM2 24c3 9 9 14 18 16C8 43 1 35 2 24Zm44 0c1 11-6 19-18 16 9-2 15-7 18-16Z" />,
    friend: <Bear x={-2} />,
    basket: <path d="M8 22c3-9 11-14 16-14s13 5 16 14H8Zm-4 2h40c-1 7-8 11-16 11l2 6 5 3H13l5-3 2-6C12 35 5 31 4 24Z" />,
    'big-lamp': <Lamp />,
    spare: <><Lamp x={3} s={0.86} /><path d="M6 40c8-3 14 1 20 1h12c4 0 4 5 0 5H12c-3 0-6-2-6-6Z" /></>,
    cover: <>{flower(12, 14, 5)}{flower(32, 11, 5)}{flower(23, 26, 5)}{flower(9, 37, 5)}{flower(38, 34, 5)}</>,
    boat: <path d="M3 24c8 6 32 6 42-2-1 12-7 17-14 17H17C9 39 4 33 3 24Zm10 1c0-13 5-15 11-15s11 2 11 15H13Z" />,
    tables: <path d="M5 18h38v6h-3v18h-5V24H13v18H8V24H5v-6Zm12-8c4-4 10-4 14 0v5H17v-5Z" />,
    mist: <path d="M12 16c3-9 16-10 20-2 8-1 11 9 4 12H10c-7-1-6-10 2-10ZM6 31h30a3 3 0 0 1 0 6H6a3 3 0 0 1 0-6Zm10 9h26a3 3 0 0 1 0 6H16a3 3 0 0 1 0-6Z" />,
    bud: <path d="M24 2c8 7 11 14 9 21-1 5-4 8-7 9v5c7-3 14-3 20 1-5 6-14 9-22 9S7 44 2 38c6-4 13-4 20-1v-5c-3-1-6-4-7-9-2-7 1-14 9-21Zm-12 16c0 8 3 13 8 16-8 0-13-6-13-13 2-1 3-2 5-3Zm24 0c0 8-3 13-8 16 8 0 13-6 13-13-2-1-3-2-5-3Z" />,
    buddy: <><Bear x={-13} /><Bear x={9} /></>,
  };
  return (
    <svg viewBox="-8 0 64 50" className={className} aria-hidden="true" fill="currentColor">
      {body[element]}
    </svg>
  );
}

/** ดาวสี่แฉกของแสงจิ๋ว (รูปเดียวกับในภาพแห่งแสง) */
export const SparkStar = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
    <path d="M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11C8 11 11 8 12 1Z" />
  </svg>
);

/** เปลวไฟ 1 ดวง = 1 แสง: ติดแล้วเต็มรูป ยังไม่ติดเป็นเส้น */
export const Flame = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 16 20" className={on ? 'hub-flame hub-flame-on' : 'hub-flame'} aria-hidden="true">
    <path d="M8 1.5c4.5 5 6 8 6 11a6 6 0 0 1-12 0c0-3 1.5-6 6-11Z" />
  </svg>
);

/** ผังลานจริงย่อส่วน: โคมสว่างเมื่อเคยจุดครบ */
export function LevelPlan({ level, light }: { level: LevelDef; light: number }) {
  const w = level.rows[0].length;
  const h = level.rows.length;
  const lit = light >= 2;
  return (
    <svg viewBox={`-0.15 -0.15 ${w + 0.3} ${h + 0.3}`} className="hub-plan" aria-hidden="true">
      {level.rows.flatMap((row, y) =>
        [...row].map((c, x) => {
          const key = y * w + x;
          const fog = level.mist?.includes(key);
          const cls = fog ? 'fog' : c === '~' ? 'water' : c === '#' ? 'garden' : 'tile';
          const cx = x + 0.5;
          const cy = y + 0.5;
          return (
            <g key={key}>
              <rect x={x + 0.05} y={y + 0.05} width={0.9} height={0.9} rx={0.22} className={`hub-plan-${cls}`} />
              {!fog && (c === 'L' || c === 'D') && (
                <>
                  {lit && <circle cx={cx} cy={cy} r={0.75} className="hub-plan-halo" />}
                  <circle cx={cx} cy={cy} r={c === 'D' ? 0.36 : 0.24} className={lit ? 'hub-plan-lamp-on' : 'hub-plan-lamp'} />
                </>
              )}
              {!fog && c === 'O' && <circle cx={cx} cy={cy} r={0.3} className="hub-plan-lotus" />}
              {!fog && c === 'U' && (
                <path d={`M${cx} ${y + 0.14}c.3 .22 .3 .56 0 .74c-.3 -.18 -.3 -.52 0 -.74Z`} className={lit ? 'hub-plan-lotus' : 'hub-plan-bud'} />
              )}
              {!fog && c === 'G' && <path d={`M${x + 0.2} ${y + 0.88}V${y + 0.5}a.3 .3 0 0 1 .6 0V${y + 0.88}`} className="hub-plan-gate" />}
            </g>
          );
        }),
      )}
    </svg>
  );
}
