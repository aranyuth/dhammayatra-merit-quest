/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V4 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Check, Leaf, Volume2, VolumeX, X } from 'lucide-react';
import { BASKET_PETALS, boardOf } from '../engine/rules';
import type { GoalCount, LevelDef, PlayGoals, PlayState, SideGoalState } from '../types';
import { ButterflyIcon, FriendIcon, LampIcon, PetalIcon, TableIcon, TileIcon } from './icons';
import { whole } from './words';

export interface Side {
  text: string;
  state: SideGoalState;
}

/** โจทย์แถมของรอบนี้: จอสูงอยู่ใต้ชื่อลาน จอเตี้ยอยู่แถวเดียวกับกลีบ (CSS เลือกแสดงที่เดียว) */
export function SideLine({ side }: { side: Side }) {
  return (
    <p className="cs-side" data-state={side.state}>
      {side.state === 'met' ? <Check aria-hidden="true" strokeWidth={3.5} /> : <ButterflyIcon />}
      <span>
        <span className="sr-only">โจทย์ผีเสื้อ{side.state === 'met' && ' ทำได้แล้ว'} </span>
        {side.state === 'broken' ? whole('โจทย์ผีเสื้อ ถอยกลับไปลองได้') : whole(side.text)}
      </span>
    </p>
  );
}

interface HeadProps {
  title: string;
  sub: string;
  /** โจทย์แถมของรอบนี้ ขึ้นแทนบรรทัดรอง */
  side?: Side | null;
  muted: boolean;
  /** ลานแรกก่อนเข้าสู่ระบบ: ปุ่มปิดเป็นทางเข้าของคนที่มีชื่อแล้ว */
  guest: boolean;
  /** แผ่นผลเปิดอยู่: ยังแตะได้ แต่ Tab วนอยู่ในแผ่นผล */
  covered: boolean;
  onClose: () => void;
  onToggleMute: () => void;
}

export function ScreenHead({ title, sub, side, muted, guest, covered, onClose, onToggleMute }: HeadProps) {
  return (
    <header className={`cs-head${guest ? ' cs-head-guest' : ''}`}>
      {!guest && (
        <button type="button" className="cs-icon-btn" tabIndex={covered ? -1 : undefined} onClick={onClose} aria-label="ออกจากลาน">
          <X aria-hidden="true" />
        </button>
      )}
      <div className="cs-title" data-side={side?.state}>
        <h1>
          <span className="cs-title-name">{title}</span>
          {sub && <span className={side ? 'sr-only' : 'cs-title-sub'}> {sub}</span>}
        </h1>
        {side && <SideLine side={side} />}
      </div>
      {guest && (
        <button type="button" className="cs-login" tabIndex={covered ? -1 : undefined} onClick={onClose}>
          มีชื่อแล้ว เข้าสู่ระบบ
        </button>
      )}
      <button type="button" className="cs-icon-btn" tabIndex={covered ? -1 : undefined} onClick={onToggleMute} aria-pressed={muted} aria-label={muted ? 'เปิดเสียง' : 'ปิดเสียง'}>
        {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
      </button>
    </header>
  );
}

function Goal({ icon, name, goal }: { icon: ReactNode; name: string; goal: GoalCount }) {
  if (goal.total === 0) return null;
  const full = goal.done === goal.total;
  return (
    <li className="cs-goal" data-full={full || undefined}>
      {icon}
      <span className="sr-only">
        {name} {goal.done} จาก {goal.total}
      </span>
      <span aria-hidden="true" className="cs-num">
        {goal.done}/{goal.total}
      </span>
      {full && <Check aria-hidden="true" className="cs-goal-check" strokeWidth={3.5} />}
    </li>
  );
}

export function GoalBar({ goals }: { goals: PlayGoals }) {
  return (
    <ul className="cs-goals" aria-label="เป้าหมายของลาน">
      <Goal name="โคมติด" goal={goals.lamps} icon={<LampIcon lit={goals.lamps.done > 0} className="cs-goal-lamp" />} />
      <Goal name="เพื่อนมาแล้ว" goal={goals.friends} icon={<FriendIcon className="cs-goal-icon cs-tone-friend" />} />
      <Goal name="แวะโต๊ะแล้ว" goal={goals.tables} icon={<TableIcon className="cs-goal-icon cs-tone-flame" />} />
      <Goal name="ปูกลีบแล้ว" goal={goals.cover} icon={<TileIcon className="cs-goal-icon cs-tone-petal" />} />
    </ul>
  );
}

const MAX_ROW = 14;

/** กลีบที่เหลือ: เห็นเป็นกลีบจริงทีละกลีบ กลีบจากหน้างานใช้หลังสุดและมีวงสีเขียวกำกับ */
export function PetalRow({ level, state, bonusPetals, keep }: { level: LevelDef; state: PlayState; bonusPetals: number; /** เล่นซ้ำเพื่อก้าวเบา: ใบไม้บอกว่าควรเหลือกี่กลีบ */ keep?: number | null }) {
  const { cells } = boardOf(level);
  const baskets = [...state.laid].filter((c) => cells[c] === 'B').length;
  const total = level.petals + bonusPetals + baskets * BASKET_PETALS;
  const left = state.petalsLeft;
  const root = useRef<HTMLDivElement>(null);
  const pips = total <= MAX_ROW;

  // แถวกลีบล้นจอหรือชนเป้าหมาย (จอแคบ ตัวอักษรใหญ่) ใช้รูป n /ทั้งหมด แทน
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const goals = el.parentElement?.querySelector(':scope > .cs-goals') ?? null;
    const fit = () => {
      delete el.dataset.compact;
      const row = el.querySelector('.cs-petal-row');
      if (!row) return;
      const box = el.getBoundingClientRect();
      const bonus = el.querySelector('.cs-bonus')?.getBoundingClientRect().right ?? 0;
      const end = Math.max(row.getBoundingClientRect().left + row.scrollWidth, bonus);
      const g = goals?.getBoundingClientRect();
      // จอเตี้ย ก่อนเข้าสู่ระบบ: เป้าหมายอยู่แถวเดียวกันชิดขวา
      const shares = g && g.top < box.bottom && g.bottom > box.top;
      if (end > (shares ? g.left - 4 : box.right - 4)) el.dataset.compact = '';
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    if (goals) watch.observe(goals);
    return () => watch.disconnect();
  }, [total, bonusPetals, keep]);

  return (
    <div ref={root} className="cs-petals" data-low={left <= 2 || undefined}>
      <span className="sr-only">
        กลีบเหลือ {left} จาก {total}
        {bonusPetals > 0 && ` รวมกลีบจากหน้างาน ${bonusPetals} กลีบ`}
        {keep != null && ` เหลือ ${keep} กลีบที่ซุ้ม จะได้ก้าวเบา`}
      </span>
      <span aria-hidden="true" className="cs-petal-count">
        <PetalIcon />
        <span className="cs-num">{left}</span>
        <span className="cs-num cs-petal-total" data-alt={pips || undefined}>
          /{total}
        </span>
        {keep != null && (
          <span className="cs-keep" data-alt={pips || undefined} data-lost={left < keep || undefined}>
            <Leaf />
            {keep}
          </span>
        )}
      </span>
      {pips && (
        <span aria-hidden="true" className="cs-petal-row">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className="cs-petal-slot" data-used={i >= left || undefined} data-bonus={i < bonusPetals || undefined}>
              <PetalIcon />
              {keep === i + 1 && <Leaf className="cs-keep-leaf" data-lost={left < keep || undefined} />}
            </span>
          ))}
        </span>
      )}
      {bonusPetals > 0 && (
        <span aria-hidden="true" className="cs-bonus">
          +{bonusPetals} กลีบจากหน้างาน
        </span>
      )}
    </div>
  );
}
