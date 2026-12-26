/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V4 */
/** โต๊ะจัดลาน: เลือกของ แตะช่อง บอกขั้นต่อไปทีละเรื่อง */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Eraser, Footprints, Gift, LayoutGrid, Plus, Undo2, X } from 'lucide-react';
import type { RankTierKey } from '../../types';
import type { CourtSound } from '../contracts';
import { MistArt } from '../board/pieces';
import type { CellChar, PlayInput } from '../types';
import { CellArt, PieceArt } from './CellArt';
import { MAKE_H, MAKE_W, MIN_LAMPS, TOOLS, VEIL_FROM, advise, findAnswer, lampCount, lonePier, shortest, tooEasy, toolCount, toolsOn, troubleCell, withCell, type Advice, type ToolChar } from './court';

/** ค้นหาว่าติดที่ชิ้นไหน ให้เวลาไม่เกินเท่านี้ เครื่องช้าจะได้คำแนะนำรวมแทน */
const TROUBLE_MS = 600;
/** หาช่องที่น่าวางให้คนที่เพิ่งเริ่ม ทำเบื้องหลัง จึงให้เวลาสั้นกว่า */
const HELP_MS = 150;
const deadline = (ms: number) => {
  const until = performance.now() + ms;
  return () => performance.now() > until;
};

/** สามอย่างที่ใช้ทุกลานอยู่ในถาดเสมอ ช่องที่สี่คือของที่เพิ่งรู้จักล่าสุดหรือที่เพิ่งหยิบ ที่เหลืออยู่ในเพิ่มเติม */
const MAIN: readonly ToolChar[] = ['L', '#', 'O'];
type Extra = ToolChar | 'veil';
const VEIL = { name: 'หมอก', tip: 'คลุมทั้งลาน เดินใกล้แล้วจึงเห็น' };

const extrasOn = (day: number): Extra[] => {
  const list = toolsOn(day).filter((t) => !MAIN.includes(t.ch)).map((t) => ({ what: t.ch as Extra, from: t.from }));
  if (day >= VEIL_FROM) list.push({ what: 'veil', from: VEIL_FROM });
  return list.sort((a, b) => b.from - a.from).map((x) => x.what);
};

const NAME: Record<string, string> = { '.': 'พื้นว่าง', S: 'จุดเริ่มของน้องหมี', G: 'ซุ้มดอกไม้', ...Object.fromEntries(TOOLS.map((t) => [t.ch, t.name])), 1: 'โต๊ะ 1', 2: 'โต๊ะ 2', 3: 'โต๊ะ 3' };

const TROUBLE: Record<string, string> = { L: 'แสงยังไปไม่ถึงโคมดวงนี้', D: 'โคมใหญ่ดวงนี้ยังได้แสงไม่ครบสองทาง', F: 'ยังไปไม่ถึงเพื่อนคนนี้', 1: 'ยังแวะโต๊ะนี้ตามลำดับไม่ได้', 2: 'ยังแวะโต๊ะนี้ตามลำดับไม่ได้', 3: 'ยังแวะโต๊ะนี้ตามลำดับไม่ได้' };
const EASY: Partial<Record<ToolChar, string>> = { F: 'วางเพื่อนตรงช่องที่เรืองแสง', '#': 'วางสวนตรงช่องที่เรืองแสง', L: 'วางโคมตรงช่องที่เรืองแสง' };

interface Note {
  text: string;
  cell: number | null;
  mark?: 'trouble' | 'advice';
}

interface EditorProps {
  rows: string[];
  veil: boolean;
  /** ยังไม่เคยให้ลาน: ชี้ช่องที่น่าวางโคมให้ */
  helper: boolean;
  /** เปิดหน้าของเพิ่มเติมอยู่ */
  more: boolean;
  onMore: (open: boolean) => void;
  proof: PlayInput | null;
  /** ของหนึ่งชิ้นที่แผ่นให้ลานชวนเติม: หยิบให้แล้ว และช่องนั้นเรืองแสงรอ */
  tip: Advice | null;
  day: number;
  tier: RankTierKey;
  sound: CourtSound;
  covered: boolean;
  onChange: (rows: string[], veil: boolean) => void;
  /** ลานมีทางเดินครบแล้ว ให้คนจัดลองเดินเอง (answer = ทางที่ค้นเจอ ใช้กับปุ่มใบ้) */
  onTry: (answer: PlayInput) => void;
  onGive: () => void;
  onTemplates: () => void;
  onClose: () => void;
}

export function Editor({ rows, veil, helper, more, onMore, proof, tip, day, tier, sound, covered, onChange, onTry, onGive, onTemplates, onClose }: EditorProps) {
  const [tool, setTool] = useState<ToolChar | 'erase'>('L');
  const [moving, setMoving] = useState<number | null>(null);
  const [past, setPast] = useState<{ rows: string[]; veil: boolean }[]>([]);
  const [note, setNote] = useState<Note | null>(null);
  const extras = useMemo(() => extrasOn(day), [day]);
  const [slot, setSlot] = useState<Extra>(extras[0]);
  const [spot, setSpot] = useState<number | null>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const [cursor, setCursor] = useState(() => rows.join('').indexOf('S'));
  const area = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(56);
  const cells = rows.join('');

  const pick = (what: ToolChar | 'erase') => {
    if (what !== 'erase' && !MAIN.includes(what)) setSlot(what);
    setTool(what);
    setMoving(null);
    setNote(null);
  };
  const mist = () => {
    sound.spare();
    change(rows, !veil);
  };
  const closeMore = () => {
    onMore(false);
    requestAnimationFrame(() => moreButton.current?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    const box = area.current;
    if (!box) return;
    // โคมแถวบนสุดสูงเกินช่องเล็กน้อย จึงเผื่อหัวไว้
    const fit = () => setSize(Math.max(48, Math.floor(Math.min((box.clientWidth - 28) / MAKE_W, (box.clientHeight - 14) / (MAKE_H + 0.2), 84))));
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  const change = (next: string[], fog = veil) => {
    setPast((p) => [...p.slice(-60), { rows, veil }]);
    setNote(null);
    onChange(next, fog);
  };

  const tap = (cell: number) => {
    const ch = cells[cell];
    setCursor(cell);
    if (moving !== null) {
      const what = cells[moving] as CellChar;
      if (ch === 'S' || ch === 'G') {
        setMoving(cell === moving ? null : cell);
        return;
      }
      setMoving(null);
      sound.step(0);
      change(withCell(withCell(rows, moving, '.'), cell, what));
      return;
    }
    if (ch === 'S' || ch === 'G') {
      setNote(null);
      setMoving(cell);
      return;
    }
    const kind = TOOLS.find((t) => t.ch === tool);
    if (!kind || kind.chars.includes(ch)) {
      if (ch === '.') return;
      sound.undo();
      change(withCell(rows, cell, '.'));
      return;
    }
    if (toolCount(rows, kind) >= kind.max) {
      sound.blocked();
      setNote({ text: `${kind.name}ครบ ${kind.max} แล้ว แตะเพื่อเก็บคืนได้`, cell: null });
      return;
    }
    sound.spare();
    change(withCell(rows, cell, kind.ch));
  };

  const undo = () => {
    const last = past[past.length - 1];
    if (!last) return;
    sound.undo();
    setPast(past.slice(0, -1));
    setMoving(null);
    setNote(null);
    onChange(last.rows, last.veil);
  };

  useEffect(() => {
    if (!tip) return;
    pick(tip.ch);
    setNote({ cell: tip.cell, mark: 'advice', text: `ลอง${EASY[tip.ch]}` });
  }, [tip]);

  const missing = MIN_LAMPS - lampCount(rows);
  const blocked = useMemo(() => shortest(rows) < 0, [rows]);
  const lone = useMemo(() => lonePier(rows), [rows]);
  const ready = missing <= 0 && !blocked && !lone;

  // ลานแรกของคนนี้: หาช่องที่วางโคมแล้วได้ลานที่ดี ให้เรืองแสงรอไว้ (วางช่องอื่นก็ได้)
  useEffect(() => {
    setSpot(null);
    if (!helper || missing <= 0) return;
    const t = setTimeout(() => setSpot(advise(rows, deadline(HELP_MS))?.cell ?? null), 60);
    return () => clearTimeout(t);
  }, [rows, helper, missing]);

  /** เดินตรงไปก็ครบ: บอกของหนึ่งชิ้นที่ควรเติม พร้อมหยิบให้แล้ว */
  const easy = (): boolean => {
    if (!tooEasy(rows)) return false;
    const tip = advise(rows, deadline(TROUBLE_MS));
    sound.blocked();
    if (tip) pick(tip.ch);
    setNote({
      cell: tip?.cell ?? null,
      mark: 'advice',
      text: tip ? `เดินตรงไปก็ครบเลย ลอง${EASY[tip.ch]}` : 'เดินตรงไปก็ครบเลย ลองย้ายโคมสักดวงให้ห่างทางตรง',
    });
    return true;
  };

  const tryIt = () => {
    if (easy()) return;
    const answer = findAnswer(rows);
    if (answer) {
      onTry(answer);
      return;
    }
    const cell = troubleCell(rows, deadline(TROUBLE_MS));
    sound.blocked();
    setNote({
      cell,
      mark: 'trouble',
      text: cell === null ? 'ยังเดินให้ครบไม่ได้ ลองเก็บของออกสักชิ้น' : (TROUBLE[cells[cell]] ?? 'ชิ้นนี้ปิดทางอยู่ ลองเก็บออก'),
    });
  };

  const step = moving !== null
    ? { text: cells[moving] === 'S' ? 'แตะช่องใหม่ให้น้องหมี' : 'แตะช่องใหม่ให้ซุ้มดอกไม้', tone: 'coach' }
    : note
      ? { text: note.text, tone: 'warm' }
      : missing > 0
        ? { text: tool === 'L' && spot !== null ? `แตะช่องที่เรืองแสง วางโคมอีก ${missing} ดวง` : tool === 'L' || tool === 'D' ? `แตะช่องว่าง วางโคมอีก ${missing} ดวง` : `วางโคมอีก ${missing} ดวง`, tone: 'coach' }
        : lone
          ? { text: 'แตะอีกช่อง วางท่าเรือฝั่งตรงข้าม', tone: 'coach' }
        : blocked
          ? { text: 'ทางไปซุ้มยังไม่เปิด', tone: 'warm' }
          : proof
            ? { text: 'ลานนี้คุณเดินได้ครบแล้ว', tone: 'calm' }
            : { text: 'วางเพิ่มได้ หรือกดลองเดินเลย', tone: 'calm' };

  const onKey = (e: KeyboardEvent) => {
    const x = cursor % MAKE_W;
    const y = Math.floor(cursor / MAKE_W);
    const to = {
      ArrowLeft: x > 0 ? cursor - 1 : -1,
      ArrowRight: x < MAKE_W - 1 ? cursor + 1 : -1,
      ArrowUp: y > 0 ? cursor - MAKE_W : -1,
      ArrowDown: y < MAKE_H - 1 ? cursor + MAKE_W : -1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to < 0) return;
    setCursor(to);
    grid.current?.querySelector<HTMLElement>(`[data-cell="${to}"]`)?.focus();
  };

  return (
    <>
    <div className="mk-edit" inert={covered || more}>
      <header className="cs-head">
        <button type="button" className="cs-icon-btn" onClick={onClose} aria-label="ออก ร่างลานเก็บไว้ให้">
          <X aria-hidden="true" />
        </button>
        <h1 className="cs-title">
          <span className="cs-title-name">จัดลานให้เพื่อน</span>
        </h1>
      </header>

      <div className="cs-message" data-show data-tone={step.tone} role="status">
        <p key={step.text}>{step.text}</p>
      </div>

      <div className="mk-area" ref={area}>
        <div ref={grid} className="court-board mk-grid" data-veil={veil || undefined} role="group" aria-label="ลานกว้าง 5 ช่อง สูง 6 ช่อง เลื่อนด้วยลูกศร" style={{ '--c': `${size}px` } as CSSProperties} onKeyDown={onKey}>
          {[...cells].map((ch, i) => (
            <button
              key={i}
              type="button"
              className="mk-cell"
              data-cell={i}
              data-mark={i === moving ? 'move' : i === note?.cell ? note.mark : moving === null && !note && tool === 'L' && i === spot ? 'advice' : moving !== null && ch !== 'S' && ch !== 'G' ? 'target' : undefined}
              tabIndex={i === cursor ? 0 : -1}
              aria-label={`แถว ${Math.floor(i / MAKE_W) + 1} ช่อง ${(i % MAKE_W) + 1} ${NAME[ch]}${i === moving ? ' กำลังย้าย' : i === spot || (i === note?.cell && note.mark === 'advice') ? ' ช่องที่แนะนำ' : ''}`}
              onClick={() => tap(i)}
            >
              <CellArt ch={ch as CellChar} cell={i} tier={tier} />
            </button>
          ))}
        </div>
      </div>

      <div className="mk-tray" role="group" aria-label="ของที่วางได้" data-many={extras.length > 1 || undefined}>
        {MAIN.map((ch) => (
          <ToolKey key={ch} what={ch} tier={tier} pressed={tool === ch} onPress={() => pick(ch)} />
        ))}
        <ToolKey what={slot} tier={tier} pressed={slot === 'veil' ? veil : tool === slot} onPress={slot === 'veil' ? mist : () => pick(slot)} />
        {extras.length > 1 && (
          <button ref={moreButton} type="button" className="mk-tool" aria-haspopup="dialog" onClick={() => onMore(true)}>
            <span className="mk-tool-art">
              <Plus aria-hidden="true" />
            </span>
            เพิ่มเติม
          </button>
        )}
        <button type="button" className="mk-tool" aria-pressed={tool === 'erase'} onClick={() => pick('erase')}>
          <span className="mk-tool-art">
            <Eraser aria-hidden="true" />
          </span>
          เก็บออก
        </button>
      </div>

      <div className="mk-actions">
        <button type="button" className="cs-tool" onClick={onTemplates}>
          <LayoutGrid aria-hidden="true" />
          แบบอื่น
        </button>
        <button type="button" className="cs-tool" disabled={past.length === 0} onClick={undo}>
          <Undo2 aria-hidden="true" />
          ถอย
        </button>
        {proof ? (
          <button type="button" className="cs-btn cs-btn-gold" onClick={() => easy() || onGive()}>
            <Gift aria-hidden="true" /> ให้เพื่อน
          </button>
        ) : (
          <button type="button" className="cs-btn cs-btn-gold" disabled={!ready} onClick={tryIt}>
            <Footprints aria-hidden="true" /> ลองเดิน
          </button>
        )}
      </div>
    </div>
    {more && (
      <section role="dialog" aria-label="ของเพิ่มเติม" className="cs-sheet mk-sheet mk-more">
        <div className="cs-sheet-scroll">
          <ul>
            {extras.map((what, i) => {
              const { name, tip } = what === 'veil' ? VEIL : TOOLS.find((t) => t.ch === what)!;
              return (
                <li key={what}>
                  <button
                    type="button"
                    autoFocus={i === 0}
                    aria-pressed={what === 'veil' ? veil : undefined}
                    onClick={() => {
                      if (what === 'veil') {
                        setSlot('veil');
                        mist();
                      } else pick(what);
                      closeMore();
                    }}
                  >
                    <ToolArt what={what} tier={tier} />
                    <span>
                      <b>{what === 'veil' && veil ? 'เปิดหมอกออก' : name}</b>
                      <span>{tip}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="cs-sheet-actions">
          <button type="button" className="cs-btn cs-btn-quiet" onClick={closeMore}>
            ปิด
          </button>
        </div>
      </section>
    )}
    </>
  );
}

function ToolArt({ what, tier }: { what: Extra; tier: RankTierKey }) {
  return (
    <span className="court-board mk-tool-art" data-what={what} aria-hidden="true">
      {what === 'veil' ? <MistArt v={0} /> : what === '~' ? <span className="cb-tile" data-kind="water" /> : <PieceArt ch={what} cell={0} tier={tier} />}
    </span>
  );
}

function ToolKey({ what, tier, pressed, onPress }: { what: Extra; tier: RankTierKey; pressed: boolean; onPress: () => void }) {
  return (
    <button type="button" className="mk-tool" aria-pressed={pressed} onClick={onPress}>
      <ToolArt what={what} tier={tier} />
      {what === 'veil' ? VEIL.name : TOOLS.find((t) => t.ch === what)!.name}
    </button>
  );
}
