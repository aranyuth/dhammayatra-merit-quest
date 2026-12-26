/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V3 */
/**
 * เดินลานที่ผู้เล่นจัด: ใช้กระดานและแถบของหน้าเล่นเดิม แต่ไม่ส่งผลเข้าคะแนนของลานแสง
 * (CourtScreen บันทึกผลเข้า /api/court/clear และตั้งชื่อลานเองเสมอ จึงใช้ทั้งจอไม่ได้)
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Lightbulb, RotateCcw, Undo2, X } from 'lucide-react';
import type { RankTierKey } from '../../types';
import { CourtBoard, GATE_SHOW_MS } from '../board/CourtBoard';
import type { CourtSound } from '../contracts';
import { goalsOf, hintFor, holdStill, isLotus, legalSteps, newPlay, resultOf, stateOf, undoOne, undoTo, type Hint, type Move } from '../engine/rules';
import { LotusIcon } from '../screen/icons';
import { GoalBar, PetalRow } from '../screen/StatusBar';
import { ToolButton } from '../screen/ToolButton';
import type { LevelDef, PlayInput, PlayResult, StepBlock } from '../types';

const LIT_HOLD_MS = 900;
const NOTE_MS = 4000;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const HINT_TEXT: Record<Hint['type'], string> = {
  back: 'ถอยมาตรงที่เรืองแสงก่อน กดใบ้อีกครั้งจะพาไป',
  walk: 'ลองเดินตามทางที่เรืองแสง',
  still: 'หยุดนิ่งตรงนี้ แล้วรอดูแสง',
  spare: '',
  done: 'ครบแล้ว เดินเข้าซุ้มได้เลย',
};

export interface Finish {
  play: PlayInput;
  result: PlayResult;
  lampsLeft: number;
  friendsLeft: number;
  tablesLeft: number;
  /** ถอยออกจากซุ้มหนึ่งก้าวแล้วเดินต่อ */
  resume: () => void;
}

interface PlayCourtProps {
  level: LevelDef;
  title: string;
  /** คำบอกตอนเริ่ม */
  intro: string;
  /** คนจัดลองเดินเอง: นับกลีบที่ใช้ ไม่นับถอยหลัง */
  trial: boolean;
  tier: RankTierKey;
  sound: CourtSound;
  largeText: boolean;
  closeLabel: string;
  onClose: () => void;
  /** ปุ่มเล็กมุมขวาบน */
  action?: { label: string; onPress: () => void };
  /** มีแผ่นอื่นเปิดทับอยู่ */
  covered?: boolean;
  sheet: (finish: Finish) => ReactNode;
}

export function PlayCourt({ level, title, intro, trial, tier, sound, largeText, closeLabel, onClose, action, covered = false, sheet }: PlayCourtProps) {
  const [play, setPlay] = useState<PlayInput>(() => newPlay(level));
  const [hint, setHint] = useState<Hint | null>(null);
  const [note, setNote] = useState('');
  const [shown, setShown] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const state = stateOf(level, play);
  const goals = goalsOf(level, state);
  const locked = state.atGate || covered;
  const fresh = play.path.length === 1 && play.stills.length === 0;
  const stuck = !state.atGate && legalSteps(level, play).length === 0;
  const onLotus = isLotus(level, state, state.head) && !play.stills.includes(play.path.length - 1);

  const focusBoard = () => root.current?.querySelector<HTMLElement>('[role="application"]')?.focus({ preventScroll: true });
  useEffect(focusBoard, []);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), NOTE_MS);
    return () => clearTimeout(t);
  }, [note]);

  // ปล่อยให้ดูลานที่สว่างสักครู่ก่อนแผ่นผลขึ้น (จังหวะเดียวกับหน้าเล่นหลัก)
  useEffect(() => {
    if (!state.atGate) return;
    const t = setTimeout(() => setShown(true), (calm() ? 240 : GATE_SHOW_MS) + LIT_HOLD_MS);
    return () => clearTimeout(t);
  }, [state.atGate]);

  const put = (next: PlayInput, say = '') => {
    setPlay(next);
    setHint(null);
    setNote(say);
  };
  const onPlay = (move: Move) => {
    setPlay(move.play);
    setNote('');
    // ทางที่ใบ้ไว้หดตามที่เดินแล้ว ออกนอกทางก็หายไป
    setHint((h) => {
      const at = h?.type === 'walk' ? h.cells.indexOf(move.state.head) : -1;
      return h?.type === 'walk' && at >= 0 && at < h.cells.length - 1 ? { type: 'walk', cells: h.cells.slice(at + 1) } : null;
    });
  };
  const undo = () => {
    if (!locked && play.path.length > 1) put(undoOne(level, play));
  };
  const still = () => {
    if (locked) return;
    const move = holdStill(level, play);
    onPlay(move);
    if (move.events.length === 0) setNote('หยุดนิ่งบนลานบัว แสงจึงจะแผ่ออกไป');
  };
  const askHint = () => {
    if (locked) return;
    if (hint?.type === 'back') {
      const back = undoTo(level, play, hint.index);
      put(back);
      setHint(hintFor(level, back));
    } else setHint(hintFor(level, play));
    setNote('');
  };
  const blocked = (reason: StepBlock) => {
    if (reason === 'petal-laid') setNote('ตรงนี้ปูกลีบแล้ว ลองอ้อมไปอีกทาง');
    if (reason === 'table-order') setNote(`แวะโต๊ะ ${state.tablesDone + 1} ก่อน`);
    if (reason === 'no-petals') setNote('กลีบหมดแล้ว ถอยกลับได้เสมอ');
  };

  const message = locked ? '' : stuck ? 'ถอยกลับได้เสมอ' : hint ? HINT_TEXT[hint.type] : note || (fresh ? intro : '');
  const open = shown && state.atGate;

  return (
    <div ref={root} className="mk-play" data-message={message ? true : undefined}>
      <header className="cs-head" inert={open || covered}>
        <button type="button" className="cs-icon-btn" onClick={onClose} aria-label={closeLabel}>
          <X aria-hidden="true" />
        </button>
        <h1 className="cs-title">
          <span className="cs-title-name">{title}</span>
        </h1>
        {action && (
          <button type="button" className="mk-skip" onClick={action.onPress}>
            {action.label}
          </button>
        )}
      </header>
      <GoalBar goals={goals} />
      {trial ? (
        <p className="cs-petals mk-used">
          <span>ใช้กลีบไป {play.path.length - 1} กลีบ</span>
        </p>
      ) : (
        <PetalRow level={level} state={state} bonusPetals={0} />
      )}
      <main className="cs-board" inert={open || covered}>
        <CourtBoard
          level={level}
          mood="dusk"
          play={play}
          bonusPetals={0}
          tier={tier}
          sound={sound}
          hint={locked ? null : hint}
          locked={locked}
          largeText={largeText}
          onPlay={onPlay}
          onBlocked={blocked}
        />
      </main>
      <div className="cs-message" data-tone={stuck ? 'warm' : hint ? 'coach' : 'calm'} data-show={message ? true : undefined} role="status">
        {message && <p key={message}>{message}</p>}
      </div>
      <div className="cs-tools" role="toolbar" aria-label="ปุ่มช่วยเล่น" inert={open || covered}>
        <ToolButton className="cs-tool" data-glow={stuck || hint?.type === 'back' || undefined} disabled={locked || play.path.length < 2} onPress={undo}>
          <Undo2 aria-hidden="true" />
          ถอย
        </ToolButton>
        <ToolButton className="cs-tool cs-tool-still" data-glow={onLotus || hint?.type === 'still' || undefined} disabled={locked} onPress={still}>
          <LotusIcon />
          หยุดนิ่ง
        </ToolButton>
        <ToolButton className="cs-tool" disabled={locked} onPress={askHint}>
          <Lightbulb aria-hidden="true" />
          ใบ้
        </ToolButton>
        <ToolButton className="cs-tool" disabled={locked || fresh} onPress={() => put(newPlay(level), 'เริ่มใหม่แล้ว')}>
          <RotateCcw aria-hidden="true" />
          เริ่มใหม่
        </ToolButton>
      </div>
      {open &&
        sheet({
          play,
          result: resultOf(level, state),
          lampsLeft: goals.lamps.total - goals.lamps.done,
          friendsLeft: goals.friends.total - goals.friends.done,
          tablesLeft: goals.tables.total - goals.tables.done,
          resume: () => {
            setShown(false);
            put(undoOne(level, play));
            focusBoard();
          },
        })}
    </div>
  );
}
