/** กราฟของหน้าวันนี้: แท่ง 31 วัน และแผนกพร้อมเส้นของวันก่อน ๆ วันที่ยังไม่จบวาดเป็นลายขีดเสมอ */
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, HandHeart } from 'lucide-react';
import type { Dashboard } from '../../lib/admin';
import { SMALL_TEAM, orderDepts, shortName, type Dept, type Order } from './fair';
import { Card, Empty, How, Tabs, useKeptOrder, useNarrow } from './kit';
import { num, percent, VPEACE } from './words';

type Measure = 'checkins' | 'missions';
const MEASURES = [['checkins', 'เช็กอิน'], ['missions', 'ภารกิจ']] as const;
const SAY: Record<Measure, { note: string; unit: string }> = {
  checkins: { note: 'คนที่เช็กอินจุดของแต่ละวัน', unit: 'คน' },
  missions: { note: 'ภารกิจของแต่ละวันที่ทำเสร็จ', unit: 'ครั้ง' },
};
const TICKS = [1, 5, 10, 15, 20, 25, 31];
/** มือถือแบ่งแท่งเป็นสองแถว แถวละครึ่งงาน แท่งจึงกว้างพอมองเห็นและแตะ */
const HALF = 16;

/** เพดานแกนเป็นเลขกลมที่ใกล้ค่ามากสุด */
const niceTop = (max: number): number => {
  const base = 10 ** Math.floor(Math.log10(Math.max(1, max)));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].filter((k) => Number.isInteger(k * base)).find((k) => k * base >= max) ?? 10) * base;
};

/** day = วันของหน้านี้ หรือ null เมื่อเป็นหน้าสรุปทั้งงาน */
export function DayBars({ byDay, today, phase, day, start, onOpen }: Pick<Dashboard, 'byDay' | 'today' | 'phase'> & { day: number | null; start: number; onOpen: (day: number) => void }) {
  const [measure, setMeasure] = useState<Measure>('checkins');
  const [picked, setPicked] = useState(start);
  const [table, setTable] = useState(false);
  const plot = useRef<HTMLDivElement>(null);
  const { note, unit } = SAY[measure];
  const top = niceTop(Math.max(...byDay.map((d) => d[measure])));
  const row = byDay.find((d) => d.day === picked);
  const total = byDay.reduce((sum, d) => sum + d[measure], 0);
  const future = (d: number) => phase === 'before' || (today !== null && d > today);
  const say = (d: number, value: number) => `วันที่ ${d}${d === today ? ' ยังไม่จบวัน' : ''} ${future(d) && value === 0 ? 'ยังไม่ถึง' : `${num(value)} ${unit}`}`;

  const pick = (next: number, focus = false) => {
    const d = Math.min(byDay.length, Math.max(1, next));
    setPicked(d);
    if (focus) plot.current?.querySelector<HTMLElement>(`[data-day="${d}"]`)?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowLeft: picked - 1, ArrowRight: picked + 1, Home: 1, End: byDay.length }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pick(to, true);
  };
  /** แท่งแคบกว่านิ้ว จึงแตะตรงไหนของกราฟก็ได้ เลือกวันที่ใกล้นิ้วที่สุดในแถวที่ใกล้ที่สุด ลากนิ้วอ่านไปเรื่อย ๆ ได้ */
  const onPoint = (e: PointerEvent) => {
    if (e.type === 'pointermove' && e.pointerType !== 'mouse' && e.buttons === 0) return;
    const bars = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-day]')].map((el) => ({ day: Number(el.dataset.day), box: el.getBoundingClientRect() })).filter(({ box }) => box.width > 0);
    const away = ({ box }: (typeof bars)[number]) => Math.max(box.top - e.clientY, e.clientY - box.bottom, 0);
    const row = Math.min(...bars.map(away));
    const far = ({ box }: (typeof bars)[number]) => Math.abs(e.clientX - (box.left + box.right) / 2);
    const near = bars.filter((b) => away(b) === row).sort((a, b) => far(a) - far(b))[0];
    if (near) pick(near.day);
  };

  return (
    <Card
      fold
      title="แต่ละวันของงาน"
      action={<Tabs soft label="เลือกตัวเลขในกราฟ" value={measure} options={MEASURES} onChange={setMeasure} />}
    >
      <div className="flex items-center gap-2">
        <button type="button" aria-label="วันก่อนหน้าในกราฟ" className="adm-icon" disabled={picked <= 1} onClick={() => pick(picked - 1)}>
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <p role="status" className="adm-readout">
          <span>วันที่ {picked}{picked === today && ' ยังไม่จบวัน'}</span>
          <b>{future(picked) && !row?.[measure] ? 'ยังไม่ถึง' : `${num(row?.[measure] ?? 0)} ${unit}`}</b>
        </p>
        <button type="button" aria-label="วันถัดไปในกราฟ" className="adm-icon" disabled={picked >= byDay.length} onClick={() => pick(picked + 1)}>
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      {total === 0 && <Empty>ยังไม่มี{measure === 'checkins' ? 'การเช็กอิน' : 'ภารกิจที่ทำเสร็จ'} แท่งจะขึ้นเมื่องานเริ่ม</Empty>}
      {total > 0 && !table && (
        <div className="adm-plot-wrap" onPointerDown={onPoint} onPointerMove={onPoint}>
          <span className="adm-plot-top" aria-hidden="true">{num(top)}</span>
          <div ref={plot} role="group" aria-label={`${note} ใช้ลูกศรซ้ายขวาเลื่อนดูทีละวัน`} className="adm-plot" data-long={byDay.slice(HALF).some((d) => !future(d.day) || d[measure] > 0) || undefined} onKeyDown={onKey}>
            {byDay.map((d, i) => (
              <button
                key={d.day}
                type="button"
                data-day={d.day}
                data-tick={TICKS.includes(d.day) || i === HALF || undefined}
                data-late={i >= HALF || undefined}
                tabIndex={d.day === picked ? 0 : -1}
                aria-label={say(d.day, d[measure])}
                aria-current={d.day === picked || undefined}
                data-now={d.day === today || undefined}
                onFocus={() => setPicked(d.day)}
              >
                <span className="adm-bar" data-zero={d[measure] === 0 ? (future(d.day) ? 'future' : 'none') : undefined} style={{ '--high': d[measure] / top } as CSSProperties} />
              </button>
            ))}
          </div>
        </div>
      )}
      {table && <DayTable byDay={byDay} today={today} />}
      <div className="flex flex-wrap items-center gap-x-1 justify-between pt-1">
        {picked !== day ? (
          <button type="button" className="adm-link" onClick={() => onOpen(picked)}>เปิดหน้าของวันที่ {picked}</button>
        ) : <span />}
        <button type="button" aria-pressed={table} className="adm-link" onClick={() => setTable(!table)}>{table ? 'ดูเป็นกราฟ' : 'ดูเป็นตาราง'}</button>
      </div>
      <How>
        <li><b>เช็กอิน</b> คนที่เช็กอินจุดของวันนั้น รวมคนที่มาเช็กอินย้อนหลัง</li>
        <li><b>ภารกิจ</b> จำนวนภารกิจของวันนั้นที่ทำเสร็จ คนหนึ่งทำได้หลายข้อ</li>
        <li><b>แท่งลายขีด</b> วันนี้ ยังไม่จบวัน ตัวเลขยังเพิ่มได้</li>
      </How>
    </Card>
  );
}

export function DayTable({ byDay, today }: Pick<Dashboard, 'byDay' | 'today'>) {
  return (
    <div className="adm-scroll" tabIndex={0} role="region" aria-label="ตารางแต่ละวัน">
      <table className="adm-table">
        <thead><tr><th scope="col">วันที่</th><th scope="col">เช็กอิน (คน)</th><th scope="col">ภารกิจ (ครั้ง)</th></tr></thead>
        <tbody>
          {byDay.map((d) => (
            <tr key={d.day}><th scope="row">{d.day}{d.day === today && ' (ยังไม่จบวัน)'}</th><td>{num(d.checkins)}</td><td>{num(d.missions)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ORDERS = [['people', 'จำนวนคน'], ['share', 'สัดส่วน']] as const;
/** แต่ละแผนก: มากี่คน เป็นส่วนเท่าไรของแผนก และวันก่อน ๆ เป็นอย่างไร แตะแถวเพื่ออ่านตัวเลขของแต่ละวัน */
/** turn เปลี่ยน = เรียงใหม่ได้ ระหว่างนั้นตัวเลขขยับแต่แถวไม่สลับที่ whole = ทั้งงาน ไม่ใช่วันเดียว */
export function Departments({ rows, day, today, lowRule = '', turn = 0, whole = false }: { rows: Dept[]; day: number; today: number | null; /** กฎจริงจากเซิร์ฟเวอร์ */ lowRule?: string; turn?: number; whole?: boolean }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState('');
  const [order, setOrder] = useState<Order>('people');
  const few = useNarrow() ? 3 : 6;
  const names = useKeptOrder(orderDepts(rows, order).map((d) => d.name), `${order} ${turn}`);
  const sorted = names.flatMap((name) => rows.find((d) => d.name === name) ?? []);
  // แผนกที่ควรทักอยู่ในรายการสั้นเสมอ
  // และไม่หายไปจากใต้นิ้วเมื่อตัวเลขเปลี่ยนเองจนไม่ต้องทักแล้ว
  const low = useRef({ turn, names: new Set<string>() });
  if (low.current.turn !== turn) low.current = { turn, names: new Set() };
  for (const d of sorted) if (d.low || d.missing) low.current.names.add(d.name);
  // แผนกที่เพิ่งต้องทักต่อท้าย ไม่ดันแถวที่เห็นอยู่
  const added = [...low.current.names].flatMap((name) => sorted.slice(few).find((d) => d.name === name) ?? []);
  const shown = all ? sorted : [...sorted.slice(0, few), ...added];
  const now = day === today;
  const firstSmall = order === 'share' ? shown.findIndex((d) => d.members < SMALL_TEAM) : -1;
  return (
    <Card
      title="แต่ละแผนก"
      action={sorted.length > 1 && <Tabs soft label="เรียงแผนกตาม" value={order} options={ORDERS} onChange={setOrder} />}
    >
      {sorted.length === 0 ? <Empty>ยังไม่มีสมาชิกที่ยืนยันแผนกแล้ว</Empty> : (
        <ul className="adm-depts" data-all={all || undefined}>
          {shown.map((d, i) => (
            <li key={d.name}>
              {i === firstSmall && <p className="adm-note">แผนกที่มีไม่ถึง {SMALL_TEAM} คน</p>}
              <Row whole={whole} open={open === d.name} onOpen={() => setOpen(open === d.name ? '' : d.name)}>
                <span className="adm-dept-name">
                  <b>{shortName(d.name)}</b>
                  {order === 'people' ? `${percent(d.share)} จาก ${num(d.members)} คน` : `${num(d.checkedIn)} จาก ${num(d.members)} คน`}
                  {d.low && <em className="adm-low"><HandHeart className="w-4 h-4" aria-hidden="true" /> น้อยกว่าปกติ</em>}
                  {d.missing && <em className="adm-low adm-away">วันนี้ยังไม่เห็นแผนกนี้</em>}
                </span>
                <Spark values={d.byDay.filter((x) => x.day !== today).map((x) => x.checkedIn)} />
                <strong>{order === 'people' ? <>{num(d.checkedIn)}<span className="sr-only"> คน</span></> : percent(d.share)}</strong>
                {!whole && <ChevronDown className="w-5 h-5 shrink-0" aria-hidden="true" />}
                <i className="adm-share" aria-hidden="true"><span style={{ width: `${Math.min(1, d.share) * 100}%` }} /></i>
              </Row>
              {open === d.name && <Week of={d} today={today} />}
            </li>
          ))}
        </ul>
      )}
      {sorted.length > few && (all || shown.length < sorted.length) && (
        <button type="button" aria-expanded={all} className="adm-link" onClick={() => setAll(!all)}>{all ? 'ย่อรายการ' : `ดูครบ ${sorted.length} แผนก`}</button>
      )}
      <How>
        <li><b>จำนวน</b> คนที่{whole ? 'เช็กอินอย่างน้อยหนึ่งวันตลอดงาน' : `เช็กอินวันที่ ${day}`} นับเฉพาะสมาชิกที่ยืนยันกับ {VPEACE} แล้ว</li>
        <li><b>แถบใต้ชื่อ</b> ส่วนของแผนกที่มาแล้ว เต็มแถบคือมาครบทุกคน</li>
        {!whole && <li><b>เส้นเล็ก</b> จำนวนคนของวันก่อน ๆ {now && 'ไม่รวมวันนี้ที่ยังไม่จบ'}</li>}
        {now && lowRule && <li className="whitespace-pre-line"><b>น้อยกว่าปกติ</b> {lowRule}</li>}
        {rows.some((d) => d.missing) && <li><b>วันนี้ยังไม่เห็นแผนกนี้</b> แผนกที่มาวันเว้นวันมาตลอด วันนี้ถึงรอบแล้วแต่ยังไม่มีใครเช็กอิน</li>}
      </How>
    </Card>
  );
}

function Row({ whole, open, onOpen, children }: { whole: boolean; open: boolean; onOpen: () => void; children: ReactNode }) {
  return whole ? <div className="adm-dept">{children}</div> : <button type="button" className="adm-dept" aria-expanded={open} onClick={onOpen}>{children}</button>;
}

/** ช่วงเวลาที่คนเช็กอิน ช่วยเลือกว่าควรมีคนอยู่ที่จุด QR ตอนไหน เกิน 12 ชั่วโมงรวมเป็นช่วงละ 2 ชั่วโมง */
export function Arrivals({ d }: { d: Dashboard }) {
  const { hours, other, returning } = d.arrivals;
  if (d.figures.checkedIn === 0) return null;
  const first = hours[0]?.hour ?? 0;
  const last = hours.at(-1)?.hour ?? 0;
  const step = last - first >= 12 ? 2 : 1;
  const start = first - (first % step);
  const rows = hours.length === 0 ? [] : Array.from({ length: Math.floor((last - start) / step) + 1 }, (_, i) => {
    const from = start + i * step;
    return { from, to: from + step, n: hours.reduce((n, h) => n + (h.hour >= from && h.hour < from + step ? h.n : 0), 0) };
  });
  const top = Math.max(1, ...rows.map((r) => r.n));
  const most = rows.filter((r) => r.n === top);
  const now = d.day === d.today;
  return (
    <Card fold title="มาเช็กอินช่วงไหน" className="adm-arrivals">
      {returning !== null && (
        <p className="adm-newold"><span><b>{num(d.figures.checkedIn - returning)}</b> คนมาครั้งแรก</span><span><b>{num(returning)}</b> คนเคยมาแล้ว</span></p>
      )}
      {rows.length === 0 ? <Empty>ไม่มีคนที่เช็กอินเองในวันนั้น</Empty> : (
        <>
          {most.length === 1 && <p>มากที่สุดช่วง <b>{most[0].from}:00–{most[0].to}:00 น.</b>{now && ' (นับถึงตอนนี้)'}</p>}
          <ol className="adm-hours">
            {rows.map((r) => (
              <li key={r.from} data-top={r.n === top || undefined}>
                <span>{r.from}:00</span>
                <i aria-hidden="true"><span style={{ width: `${(r.n / top) * 100}%` }} /></i>
                <b>{num(r.n)}<span className="sr-only"> คน</span></b>
              </li>
            ))}
          </ol>
        </>
      )}
      <How>
        <li><b>ช่วงเวลา</b> เวลาที่สมาชิกกดเช็กอินเองในวันนั้น {step === 2 ? 'รวมช่วงละ 2 ชั่วโมง' : 'รวมช่วงละ 1 ชั่วโมง'}{other > 0 && ` อีก ${num(other)} คนกดย้อนหลังหรือผู้จัดงานเช็กอินให้ จึงไม่รู้เวลาที่มา`}</li>
        {returning !== null && <li><b>มาครั้งแรก</b> คนที่ไม่เคยเช็กอินในแอปก่อนวันนั้น อาจต้องมีคนช่วยแนะนำ</li>}
      </How>
    </Card>
  );
}

/** เส้นเล็กบอกแนวโน้มของวันที่จบแล้ว เริ่มจากศูนย์ ตัวเลขจริงอยู่ในแถวที่เปิด */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const top = Math.max(1, ...values);
  const at = values.map((v, i) => [3 + (i * 58) / (values.length - 1), 25 - (v / top) * 22] as const);
  const last = at[at.length - 1];
  return (
    <svg className="adm-spark" viewBox="0 0 66 28" width={66} height={28} aria-hidden="true">
      <polyline points={at.map((p) => p.join(',')).join(' ')} />
      <circle cx={last[0]} cy={last[1]} r={2.5} />
    </svg>
  );
}

function Week({ of, today }: { of: Dept; today: number | null }) {
  const top = Math.max(1, ...of.byDay.map((x) => x.checkedIn));
  const then = [
    ...(of.yesterday !== null ? [`เมื่อวานเวลานี้ ${num(of.yesterday)} คน`] : []),
    ...(of.usual !== null ? [`${of.pattern === 'someDays' ? 'มาเป็นบางวัน วันที่มา' : 'ปกติ'}เวลานี้ราว ${num(of.usual)} คน`] : []),
    ...(of.pattern === 'irregular' ? ['แต่ละวันมาไม่เท่ากัน จึงไม่มีจำนวนปกติ'] : []),
  ];
  return (
    <>
      <ol className="adm-week" aria-label={`คนที่เช็กอินแต่ละวันของ ${of.name}`}>
        {of.byDay.map((x) => (
          <li key={x.day} data-now={x.day === today || undefined}>
            <b>{num(x.checkedIn)}<span className="sr-only"> คน</span></b>
            <i aria-hidden="true"><span style={{ height: `${(x.checkedIn / top) * 100}%` }} /></i>
            <span><span className="adm-week-word">วันที่ </span>{x.day}{x.day === today && <span className="adm-week-word"> ยังไม่จบวัน</span>}</span>
          </li>
        ))}
      </ol>
      {then.length > 0 && <p className="adm-week-then">{then.join(' · ')}{of.low && <b>ลองทักถามกันดู เผื่อมีอะไรให้ช่วย</b>}</p>}
    </>
  );
}
