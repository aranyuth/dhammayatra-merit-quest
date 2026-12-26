/* Hallmark · pre-emit critique: P4 H5 E4 S5 R5 V4 */
import type { GameStateResponse, RouteStop } from '../types';
import { STAMP_TYPES, stampFor, type StampKey } from '../lib/stamps';

/** ตราที่มีวันเดียวในเส้นทาง — แสดงเป็นช่องตราพิเศษ ไม่ใช่ตัวนับ */
const SPECIAL_KEYS: StampKey[] = ['newyear', 'sanghadana', 'birthday', 'finale'];

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });

/**
 * ชั้นวางตราสะสม (reference: หน้าโปรไฟล์ Subway Surfers, GameFeelings bf97299dac62d9cc12b5)
 * - ชั้นบน: ตราประจำวัน 4 แบบ พร้อมตัวนับ ×n (แถว "x0" ของ reference)
 * - ชั้นล่าง: ช่องตราพิเศษ 4 วัน เป็นวงกลมว่างจนกว่าจะเช็กอินวันนั้น (แถวช่องกลมว่างของ reference)
 * แบบที่ยังไม่ได้เป็นเงาจาง/ช่องว่าง ไม่มีคำว่า "ขาด" — White-Hat
 */
/** แผ่นไม้ยืดเฉพาะช่วงกลาง (9-slice): หัวแผ่นซ้ายขวา 90 จาก 1510 px ไม่ยืด */
function ShelfPlank() {
  return (
    <li
      aria-hidden="true"
      className="pointer-events-none absolute -inset-x-1 top-[44px] h-[26px] list-none"
      style={{
        borderStyle: 'solid',
        borderWidth: '0 16px',
        borderColor: 'transparent',
        borderImageSource: 'url(/assets/game/stamp-shelf-plank.webp)',
        borderImageSlice: '0 90 fill',
        borderImageRepeat: 'stretch',
      }}
    />
  );
}

export function StampShelf({ state, embedded = false }: { state: GameStateResponse; embedded?: boolean }) {
  const stops = state.routeStops;
  if (stops.length === 0) return null;

  const lastDay = stops.reduce((max, s) => Math.max(max, s.dayNumber), 0);
  const tally = new Map<StampKey, { got: number; total: number }>();
  const specialStop = new Map<StampKey, RouteStop>();
  for (const stop of stops) {
    const info = stampFor(stop, lastDay);
    if (info.key === 'generic') continue;
    const t = tally.get(info.key) ?? { got: 0, total: 0 };
    t.total += 1;
    if (stop.status === 'completed') t.got += 1;
    tally.set(info.key, t);
    if (!specialStop.has(info.key)) specialStop.set(info.key, stop);
  }

  const regular = STAMP_TYPES.filter((t) => tally.has(t.key) && !SPECIAL_KEYS.includes(t.key));
  const special = STAMP_TYPES.filter((t) => SPECIAL_KEYS.includes(t.key) && specialStop.has(t.key));
  const kinds = [...regular, ...special];
  const kindsCollected = kinds.filter((t) => (tally.get(t.key)?.got ?? 0) > 0).length;
  const allCollected = kinds.length > 0 && kindsCollected === kinds.length;
  // ตราตั้งบนแผ่นไม้ (ภาพ Gemini, brief 10.2): แผ่นไม้อยู่ใต้ตราขนาด 56px ชื่อตราอยู่ใต้แผ่นไม้
  const shelf = 'relative grid grid-cols-4 gap-1.5';

  return (
    <section className={embedded ? 'space-y-3' : 'rbk-card-hero p-4 space-y-3'} aria-labelledby="stamp-shelf-title">
      {/* แถบหัวกรมท่าแบบเดียวกับคอลเลกชันตราเกียรติยศและบันทึกการเดินทาง */}
      <div>
        <div className="flex items-center justify-between gap-2 rounded-xl bg-rbk-navy px-3 py-2 shadow-[0_3px_0_rgba(23,32,51,0.28)]">
          <h3 id="stamp-shelf-title" className="font-display text-[0.8125rem] font-extrabold text-white">
            ชั้นวางตราสะสม
          </h3>
          <span
            className={`shrink-0 rounded-full border border-ink/20 px-2.5 py-0.5 text-[0.75rem] font-num font-extrabold ${
              allCollected ? 'bg-rbk-jade text-white' : 'bg-rbk-gold text-ink'
            }`}
          >
            {allCollected ? 'ครบทุกแบบแล้ว!' : `สะสม ${kindsCollected}/${kinds.length} แบบ`}
          </span>
        </div>
        <p className="text-xs font-medium text-ink-soft mt-1.5">เช็กอินงานแต่ละแบบเพื่อเติมตราบนชั้น</p>
      </div>

      {regular.length > 0 && (
        <div>
          <h4 className="text-xs font-extrabold text-ink-soft mb-1">ตราประจำวัน</h4>
          <ul className={shelf}>
            <ShelfPlank />
            {regular.map((t) => {
              const { got, total } = tally.get(t.key) ?? { got: 0, total: 0 };
              const has = got > 0;
              return (
                <li
                  key={t.key}
                  aria-label={has ? `${t.label} สะสมแล้ว ${got} จาก ${total} วัน` : `${t.label} ยังไม่ได้ (มี ${total} วัน)`}
                  className="flex flex-col items-center text-center"
                >
                  <div className="relative z-10 w-14 h-14">
                    <img
                      src={t.src}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className={`w-full h-full object-contain transition-[filter,opacity] duration-300 ${has ? '' : 'brightness-0 opacity-30'}`}
                    />
                    {has && (
                      <span className="absolute -right-1 -bottom-0.5 min-w-6 h-5 px-1 rounded-full bg-rbk-gold border-2 border-ink text-[0.75rem] font-num font-extrabold leading-4 text-ink">
                        ×{got}
                      </span>
                    )}
                  </div>
                  <span className={`mt-4 text-xs font-extrabold leading-tight ${has ? 'text-ink' : 'text-ink-soft'}`}>{t.name}</span>
                  <span className="text-[0.75rem] font-medium text-ink-soft leading-tight">จาก {total} วัน</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {special.length > 0 && (
        <div>
          <h4 className="text-xs font-extrabold text-ink-soft mb-1">ช่องตราวันพิเศษ</h4>
          <ul className={shelf}>
            <ShelfPlank />
            {special.map((t) => {
              const stop = specialStop.get(t.key)!;
              const has = stop.status === 'completed';
              const when = shortDate(stop.unlockDate);
              return (
                <li
                  key={t.key}
                  aria-label={has ? `${t.label} ได้แล้ว (วันที่ ${stop.dayNumber}, ${when})` : `ช่อง${t.label} ว่าง — เช็กอินวันที่ ${stop.dayNumber} (${when}) เพื่อเติม`}
                  className="flex flex-col items-center text-center"
                >
                  {has ? (
                    <img src={t.src} alt="" loading="lazy" decoding="async" className="relative z-10 w-14 h-14 object-contain" />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="relative z-10 w-14 h-14 rounded-full border-2 border-dashed border-line bg-ground grid place-items-center shadow-[inset_0_2px_4px_rgba(23,32,51,0.08)]"
                    >
                      {/* เงาของตราจริง: เห็นว่าวันนั้นจะได้ตราแบบไหน */}
                      <img src={t.src} alt="" loading="lazy" decoding="async" className="w-11 h-11 object-contain brightness-0 opacity-30" />
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-surface border border-line px-1.5 text-[0.75rem] font-num font-extrabold leading-4 text-ink-soft whitespace-nowrap">
                        วันที่ {stop.dayNumber}
                      </span>
                    </div>
                  )}
                  <span className={`mt-4 text-xs font-extrabold leading-tight ${has ? 'text-ink' : 'text-ink-soft'}`}>{t.name}</span>
                  <span className="text-[0.75rem] font-medium text-ink-soft leading-tight">{when}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
