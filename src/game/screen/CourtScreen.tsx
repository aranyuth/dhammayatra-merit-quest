/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V4 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import '../court.css';
import './screen.css';
import { flushQueue, onQueue, postClear, RefusedError, saveGuestPlay } from '../api';
import { CourtBoard, GATE_SHOW_MS } from '../board/CourtBoard';
import { CHAPTERS, dayDef } from '../content/days';
import { T } from '../board/timing';
import type { BoardAction, CourtBoardProps, CourtScreenProps } from '../contracts';
import {
  boardOf, goalsOf, hintFor, holdStill, legalSteps, neighbours, newPlay, resultOf, stateOf, undoOne, undoTo, type Hint, type Move,
} from '../engine/rules';
import { deadEnd, onward, stepsBack, type DeadEnd } from '../engine/hint';
import { nearHint } from '../engine/hint';
import { mirrorLevel, mirrorPlay } from '../engine/variants';
import { readDraft, saveDraft } from '../draft';
import { WALK_NAME } from '../hub/model';
import { groupAfter } from '../hub/walks';
import { bonusPetalsFor, levelsOfDay, lightFootOf, lightFootTarget, recordOf, sideGoalOf, sideGoalState } from '../progress';
import type { DayElement, LevelDef, PlayGoals, PlayInput, PlayState, StepBlock } from '../types';
import {
  cellsFor, deedDue, elementsOf, hintArea, learnedBy, lessonText, markDeedShown, readSeen, twistFor, waitingOnLotus, writeSeen, type HintArea,
} from './coach';
import { Butterfly } from './Butterfly';
import { DeedCard, SparkCard } from './Cards';
import { LastLight } from './LastLight';
import { LotusIcon, SparkIcon } from './icons';
import { ResultSheet, type SaveState } from './ResultSheet';
import { GoalBar, PetalRow, ScreenHead, SideLine } from './StatusBar';
import { distanceToSpark, heatAt, hear, noSparkText, sparkText, type Heard, type Heat } from './spark';
import { ToolButton } from './ToolButton';
import { TurnPhone, useTooTall } from './TurnPhone';
import { useBearInView } from './useBearInView';
import { whole } from './words';
import { useBackLayer } from '../useBackLayer';

type Panel = 'result' | 'last' | 'spark' | 'deed' | null;
type Tone = 'coach' | 'calm' | 'spark' | 'warm';
interface Note {
  text: string;
  tone: Tone;
  /** หยุดฟังแสงจิ๋ว: ดาวติดตามความใกล้ 0 = ลานนี้ไม่มี */
  heat?: 0 | Heat;
}

const IDLE_HINT_MS = 20_000;
const RESTORE_MS = 5_000;
const NOTE_MS = 4_000;
/** คำบอกทางหาแสงจิ๋วยาวกว่า ให้เวลาอ่าน */
const SPARK_NOTE_MS = 7_000;
/** ตัวเลขและข้อความรอภาพ ไม่เฉลยก่อน: กดปุ่มหยุดนิ่งต้องรอวงหายใจ (นิ้วและ Space หายใจครบมาแล้ว) แล้วรอวงแสงแผ่ถึงขอบ */
const BREATH_MS = T.holdFull;
/** วงแสงที่ตามหลังบัวบาน (หยุดครั้งเดียวต่อกัน หรือตั้งโคมปลุกบัวที่เคยหยุด) ต้องรอดอกคลี่ก่อนทุกทอด */
const wavesMs = (events: Move['events']): number =>
  events.reduce((ms, e, i) => {
    if (e.type !== 'wave' || events[i - 1]?.type === 'wave') return ms;
    return ms + T.wave + (events.slice(0, i).some((b) => b.type === 'bloom') ? T.budHush + T.bloom : T.waveHush);
  }, 0);
/** ถึงซุ้มแล้วปล่อยให้ดูลานที่สว่างเองสักครู่ ก่อนแผ่นผลจะขึ้น */
const LIT_HOLD_MS = 900;
const DRAFT_MS = 300;
/** โคมทอดสุดท้ายที่ยังไล่ติดตอนถึงซุ้ม */
const CHAIN_MS = 90;

/** ใกล้ = ระฆังมากขึ้นและสูงขึ้น (1, 2, 3 ครั้ง) ไม่มี = เสียงทอดลงเบา ๆ */
function heatSound(sound: CourtScreenProps['sound'], heat: 0 | Heat) {
  if (heat === 0) return sound.undo();
  for (let i = 0; i < heat; i += 1) sound.light(i + (heat - 1), i * 170);
}

const calmMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function nameOf(level: LevelDef): { title: string; sub: string } {
  if (level.id === 't1') return { title: 'ลานแรก', sub: 'ธรรมยาตรา เควสต์' };
  if (level.day > 0) return { title: dayDef(level.day).name, sub: `วันที่ ${level.day} · ลาน ${level.slot}` };
  const chapter = CHAPTERS.find((c) => level.id === `s${c.chapter}`);
  return chapter ? { title: 'ลานลับ', sub: chapter.name } : { title: 'ลานเดินเล่น', sub: '' };
}

const BLOCK_TEXT: Partial<Record<StepBlock, string>> = {
  'petal-laid': 'ตรงนี้ปูกลีบแล้ว ลองอ้อมไปอีกทาง',
  'no-petals': 'กลีบหมดแล้ว ถอยกลับได้เสมอ',
};

/** ยกนิ้วและหยุดเดินนานเท่านี้จึงดูว่าทางไปซุ้มขาดหรือยัง ระหว่างลากไม่มีงานเพิ่มเลย */
const CUT_WAIT_MS = 400;
/** จำนวนก้าวไม่ขาดบรรทัดกลางคำ */
const steps = (n: number) => `ถอย\u00a0${n}\u00a0ก้าว`;
/** ทางไปซุ้มขาดแล้ว: บอกตรง ๆ และบอกทางแก้ที่สั้นที่สุด */
function cutText(end: DeadEnd, petalsLeft: number): string {
  if ('lamp' in end) return 'โคมที่ตั้งไว้ขวางทางไปซุ้มอยู่ แตะเก็บก่อนนะ';
  return `${petalsLeft < 1 ? 'กลีบหมดแล้ว' : 'ทางไปซุ้มขาดแล้ว'} ${steps(end.back)}ก็ถึงซุ้มได้`;
}

function hintText(level: LevelDef, hint: Hint, play: PlayInput, near = false): string {
  const spares = level.spares ?? 0;
  switch (hint.type) {
    case 'back': {
      const n = stepsBack(level, play, hint.index);
      if (hint.why === 'goal') return `${steps(n)}ก่อน จึงทำโจทย์ผีเสื้อได้`;
      if (hint.why === 'more') return `${steps(n)}ไปหา\u00a03\u00a0แสง หรือไปซุ้มเลยก็ได้`;
      return `${steps(n)}ก่อน กดใบ้อีกครั้งจะพาไป`;
    }
    case 'spare':
      if (play.spares.includes(hint.cell)) return 'แตะเก็บโคมดวงที่เรืองแสง';
      return play.spares.length >= spares ? 'แตะเก็บโคมดวงเดิม แล้วตั้งตรงที่เรืองแสง' : 'ตั้งโคมในมือตรงที่เรืองแสง';
    case 'walk':
      if (hint.less) return 'ทางนี้ถึงซุ้มได้ กดใบ้อีกครั้งถ้าอยากได้\u00a03\u00a0แสง';
      return near ? 'เริ่มก้าวตามเส้นนี้ กดใบ้อีกครั้งจะบอกจุดต่อไป' : 'ลองเดินตามทางที่เรืองแสง';
    case 'still':
      return 'หยุดนิ่งตรงนี้ แล้วรอดูแสง';
    case 'done':
      return 'ครบแล้ว เดินเข้าซุ้มได้เลย';
  }
}

const place = (w: number, cell: number) => `แถว ${Math.floor(cell / w) + 1} ช่อง ${(cell % w) + 1}`;
/** โคมดวงนี้มีโคมอื่นที่ติดแล้วอยู่ติดกัน (โคมดวงเดียวที่ได้แสงจากบัวไม่นับ) */
const chained = (level: LevelDef, state: PlayState, cell: number): boolean =>
  neighbours(boardOf(level), cell).some((c) => boardOf(level).lamps.includes(c) && state.lit.has(c));
/** ยืนบนบัวตูมที่ยังไม่บาน */
const sleepingBud = (level: LevelDef, state: PlayState) => boardOf(level).cells[state.head] === 'U' && !state.blooms.has(state.head);

/** ประโยคสำหรับโปรแกรมอ่านจอ: ทุกก้าวบอกว่าอยู่ตรงไหน อะไรเปลี่ยน เหลือกลีบเท่าไร */
function speak(level: LevelDef, move: Move, action: BoardAction): string {
  const { events, state, play } = move;
  const { w } = boardOf(level);
  const at = place(w, state.head);
  const parts: string[] = [];
  if (action === 'undo') parts.push(`ถอยมาที่${at}`);
  else if (action === 'spare') parts.push(play.spares.length > 0 ? `ตั้งโคมในมือแล้ว ${play.spares.length} ดวง` : 'เก็บโคมในมือแล้ว');
  else if (action === 'still') parts.push(sleepingBud(level, state) ? 'หยุดนิ่ง บัวยังตูม รอโคมข้าง ๆ ติดก่อน' : 'หยุดนิ่ง');
  else parts.push(at);
  // นับเฉพาะโคมของลาน ให้ตรงกับตัวนับบนจอ โคมในมือไม่นับ
  const lights = events.filter((e) => e.type === 'light' && boardOf(level).lamps.includes(e.cell)).length;
  for (const e of events) {
    if (e.type === 'boat') parts.push('ลงเรือข้ามฝั่ง');
    if (e.type === 'friend') parts.push(`เพื่อนมาร่วมทาง ${e.count} คน`);
    if (e.type === 'basket') parts.push(`ได้กลีบเพิ่ม ${e.gained}`);
    if (e.type === 'table') parts.push(`แวะโต๊ะ ${e.order}`);
    if (e.type === 'wave') parts.push(boardOf(level).cells[e.cell] === 'U' ? 'แสงแผ่จากบัวที่บานแล้ว' : 'แสงแผ่จากลานบัว');
    if (e.type === 'bloom') parts.push(`บัวตูมบานแล้ว ${place(w, e.cell)}`);
    if (e.type === 'half-light') parts.push('โคมใหญ่ได้แสงทางแรก');
    if (e.type === 'secret') parts.push('พบแสงจิ๋ว');
  }
  if (lights > 0) parts.push(`โคมติด ${lights} ดวง`);
  if (state.atGate) parts.push('ถึงซุ้มแล้ว');
  parts.push(`เหลือ ${state.petalsLeft} กลีบ`);
  return parts.join(' ');
}

export interface CourtScreenViewProps extends CourtScreenProps {
  /** เปลี่ยนกระดานได้เฉพาะในหน้าทดลอง */
  Board?: ComponentType<CourtBoardProps>;
}

/** เปลี่ยนลาน = เริ่มรอบใหม่ทั้งหมด ผู้เรียกไม่ต้องใส่ key เอง */
export function CourtScreen(props: CourtScreenViewProps) {
  return <CourtRound key={`${props.level.id}${props.mirrored ? '-m' : ''}`} {...props} />;
}

function CourtRound({
  level: source, mirrored = false, volunteerId, state: court, tier, sound, muted, onToggleMute, largeText, onClose, onCleared, next, onDeed, Board = CourtBoard,
}: CourtScreenViewProps) {
  const level = useMemo(() => (mirrored ? mirrorLevel(source) : source), [source, mirrored]);
  const first = level.id === 't1';
  const guest = volunteerId === null;
  const day = level.day > 0 ? dayDef(level.day) : null;
  // คงที่ตลอดรอบ: ถ้าเช็กอินระหว่างเล่น กลีบแถมเริ่มรอบหน้า เส้นทางที่เดินอยู่จึงไม่เปลี่ยนความหมาย
  const [bonus] = useState(() => (court ? bonusPetalsFor(level, court.deeds) : 0));
  const records = court?.records ?? [];
  const walk = court && level.id.startsWith('w') ? groupAfter(records, court.openThrough, level) : null;
  const [sparkBefore] = useState(() => recordOf(records, level.id)?.spark ?? false);

  const [secretFirst] = useState(() => /^s\d/.test(level.id) && !recordOf(records, level.id)?.light);

  const [draft] = useState(() => (volunteerId ? readDraft(volunteerId, level, mirrored, bonus) : null));
  const [play, setPlayState] = useState<PlayInput>(() => draft ?? newPlay(level));
  const playRef = useRef(play);
  const setPlay = useCallback((p: PlayInput) => {
    playRef.current = p;
    setPlayState(p);
  }, []);
  const state = useMemo(() => stateOf(level, play, bonus), [level, play, bonus]);
  const goals = goalsOf(level, state);
  const result = resultOf(level, state);

  const [panel, setPanel] = useState<Panel>(null);
  const [finishing, setFinishing] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  /** ใบ้ครั้งแรกของลาน: วงชี้ที่เดียว ยังไม่เห็นทาง */
  const [area, setArea] = useState<HintArea | null>(null);
  /** ใบ้ของลานนี้: 0 ยังไม่เคย, 1 บอกก้าวแรกข้างหมีแล้ว, 2 บอกจุดหมายแล้ว ต่อไปคือทางเต็ม */
  const hinted = useRef<0 | 1 | 2>(0);
  /** ทางไปซุ้มขาดจากจุดนี้ (จำคู่กับเส้นทาง เดินต่อหรือถอยแล้วหมดผลเอง) */
  const [cutAt, setCutAt] = useState<{ play: PlayInput; end: DeadEnd } | null>(null);
  const [idle, setIdle] = useState(false);
  /** จอแนวนอนเตี้ยกว่าลาน: ชวนหมุนจอครั้งเดียว เลือกเล่นต่อแล้วไม่ถามอีก */
  const tall = useTooTall(level.rows.length, !!level.spares);
  const [stay, setStay] = useState(false);
  const turn = tall && !stay;
  const [note, setNote] = useState<Note | null>(() => (draft ? { text: 'เดินต่อจากที่ค้างไว้', tone: 'calm' } : null));
  const [undone, setUndone] = useState<PlayInput | null>(null);
  const [live, setLive] = useState('');
  const [seen, setSeen] = useState(readSeen);
  const [chainNow, setChainNow] = useState(false);
  const [save, setSave] = useState<SaveState>('idle');
  const [earned, setEarned] = useState(0);
  const [sparkNew, setSparkNew] = useState(false);
  const [sparkRead, setSparkRead] = useState(false);
  const heard = useRef<Heard[]>([]);
  /** บอกไปแล้วว่าลานนี้ไม่มีแสงจิ๋วให้หา: พูดครั้งเดียวต่อรอบ */
  const saidNone = useRef(false);
  const cue = useRef(0);
  useEffect(() => () => clearTimeout(cue.current), []);
  /** ลานสุดท้ายของวันที่ 31 ที่เพิ่งสว่างครั้งแรก */
  const [lastLight] = useState(() => next?.finale === true && !next.also && !recordOf(records, level.id)?.light);
  const leaving = useRef(false);
  const sparkSent = useRef(false);
  const finishWaves = useRef(0);
  /** เป้าหมายก่อนหยุดนิ่ง แสดงค้างไว้จนวงแสงแผ่ถึง */
  const [before, setBefore] = useState<PlayGoals | null>(null);
  const breath = useRef(0);
  useEffect(() => () => clearTimeout(breath.current), []);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  useBearInView(stage, state.head, tall && !turn);

  const locked = finishing || panel !== null;
  const stuck = !state.atGate && legalSteps(level, play, bonus).length === 0;
  const touching = useRef(false);
  useEffect(() => {
    const down = () => (touching.current = true);
    const up = () => (touching.current = false);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, []);
  const cutNow = useMemo(() => (stuck ? deadEnd(level, play, bonus) : null), [bonus, level, play, stuck]);
  const cut = locked || state.atGate ? null : (cutNow ?? (cutAt?.play === play ? cutAt.end : null));
  useEffect(() => {
    if (state.atGate || stuck) return;
    let t = 0;
    const look = () => {
      if (touching.current) {
        t = window.setTimeout(look, CUT_WAIT_MS);
        return;
      }
      const end = deadEnd(level, play, bonus);
      if (end) setCutAt({ play, end });
    };
    t = window.setTimeout(look, CUT_WAIT_MS);
    return () => clearTimeout(t);
  }, [bonus, level, play, state.atGate, stuck]);
  const onLotus = waitingOnLotus(level, play, state);
  const fresh = play.path.length === 1 && play.stills.length === 0 && play.spares.length === 0;

  // ---- ลานที่เล่นค้าง: ออกไปหรือมีสายเข้า กลับมาเดินต่อได้ (ถึงซุ้มหรือเริ่มใหม่ = ลบ)
  const unsaved = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!volunteerId) return;
    const keep = state.atGate || fresh ? null : play;
    const write = () => {
      unsaved.current = null;
      saveDraft(volunteerId, level, mirrored, keep);
    };
    if (!keep) return write();
    unsaved.current = write;
    const t = setTimeout(write, DRAFT_MS);
    return () => clearTimeout(t);
  }, [fresh, level, mirrored, play, state.atGate, volunteerId]);
  useEffect(() => {
    const now = () => unsaved.current?.();
    window.addEventListener('pagehide', now);
    document.addEventListener('visibilitychange', now);
    return () => {
      window.removeEventListener('pagehide', now);
      document.removeEventListener('visibilitychange', now);
      now();
    };
  }, []);

  /** ลูกศรกับ Space ทำงานเมื่อโฟกัสอยู่ที่กระดาน */
  const focusBoard = () => root.current?.querySelector<HTMLElement>('[role="application"]')?.focus({ preventScroll: true });
  useEffect(() => {
    if (!first) focusBoard();
  }, [first]);
  // ปุ่มที่เพิ่งกดปิดตัวเอง (เริ่มใหม่ ถอยจนสุด) โฟกัสจะหลุดไปที่ body: คืนให้กระดาน
  useEffect(() => {
    const on = document.activeElement;
    if (!first && (!on || on === document.body || on.matches(':disabled'))) focusBoard();
  }, [first, play]);

  // ---- บันทึก: ส่งทีละรายการตามลำดับ ไม่ขวางการเล่น
  const queue = useRef<Promise<void>>(Promise.resolve());
  const lastSent = useRef<PlayInput | null>(null);
  /** ผลของรอบนี้ที่ยังรอส่ง ใบผลเปลี่ยนเป็น "ส่งแล้ว" เมื่อเซิร์ฟเวอร์รับจริงเท่านั้น */
  const held = useRef<string | null>(null);
  useEffect(
    () =>
      onQueue((e) => {
        if (!held.current || e.volunteerId !== volunteerId) return;
        const mine = e.type === 'answered' && e.req.levelId === source.id && JSON.stringify(e.req.play) === held.current;
        // คิวว่างทั้งที่ไม่ได้ส่งเอง: อีกแท็บของเครื่องนี้ส่งให้แล้ว
        if (!mine && !(e.type === 'flushed' && e.left === 0)) return;
        held.current = null;
        const lost = e.type === 'answered' && !e.res;
        if (e.type === 'answered' && e.res) setEarned((n) => n + e.res!.earned);
        setSave((s) => (s !== 'queued' ? s : lost ? 'error' : 'sent'));
      }),
    [source.id, volunteerId],
  );
  const send = useCallback(
    (p: PlayInput) => {
      const real = mirrored ? mirrorPlay(source.rows[0].length, p) : p;
      if (volunteerId === null) {
        if (first) saveGuestPlay(real);
        return;
      }
      lastSent.current = p;
      setSave('saving');
      queue.current = queue.current.then(async () => {
        try {
          const res = await postClear({ volunteerId, levelId: source.id, play: real });
          const queued = res.queued === true;
          if (!queued) setEarned((n) => n + res.earned);
          held.current = queued ? JSON.stringify(real) : null;
          setSave(queued ? 'queued' : 'saved');
          onCleared(res);
        } catch (e) {
          setSave(e instanceof RefusedError ? 'old' : 'error');
        }
      });
    },
    [first, mirrored, onCleared, source, volunteerId],
  );

  // ---- ตัวสอน
  const lessons = useMemo(() => elementsOf(level), [level]);
  const learn = useCallback((els: readonly DayElement[]) => {
    setSeen((old) => {
      if (els.every((e) => old.has(e))) return old;
      const now = new Set([...old, ...els]);
      writeSeen(now);
      return now;
    });
  }, []);
  // ลานที่เคยได้ 3 แสงแล้วไม่ต้องสอนซ้ำ (เช่น เล่นต่อจากอีกเครื่อง) จอเตี้ยจะได้เห็นกลีบกับเป้า
  const [knew] = useState(() => recordOf(records, level.id)?.light === 3);
  const lesson: DayElement | null = chainNow ? 'chain' : knew ? null : (lessons.find((e) => !seen.has(e)) ?? null);

  useEffect(() => {
    if (!chainNow) return;
    const t = setTimeout(() => setChainNow(false), 4500);
    return () => clearTimeout(t);
  }, [chainNow]);

  // ---- ข้อความชั่วคราว ใบ้เมื่อเงียบไป และทางกลับหลังเริ่มใหม่
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.tone === 'spark' ? SPARK_NOTE_MS : NOTE_MS);
    return () => clearTimeout(t);
  }, [note]);
  useEffect(() => {
    if (!undone) return;
    const t = setTimeout(() => setUndone(null), RESTORE_MS);
    return () => clearTimeout(t);
  }, [undone]);
  useEffect(() => {
    setIdle(false);
    if (locked || hint) return;
    const t = setTimeout(() => setIdle(true), IDLE_HINT_MS);
    return () => clearTimeout(t);
  }, [play, locked, hint]);
  useEffect(() => {
    if (!finishing) return;
    const waves = finishWaves.current;
    const t = setTimeout(() => {
      setFinishing(false);
      setPanel(lastLight ? 'last' : 'result');
    }, (calmMotion() ? 240 : GATE_SHOW_MS) + waves * CHAIN_MS + LIT_HOLD_MS);
    return () => clearTimeout(t);
  }, [finishing, lastLight]);

  // ---- ทุกการกระทำผ่านทางนี้ทางเดียว ไม่ว่าจะมาจากกระดานหรือปุ่ม
  const apply = useCallback(
    (move: Move, action: BoardAction, breathMs = 0) => {
      const { events, state: after } = move;
      clearTimeout(breath.current);
      const wait = (action !== 'still' && action !== 'spare') || calmMotion() || move.play === playRef.current ? 0 : breathMs + wavesMs(events);
      setBefore(wait > 0 ? goalsOf(level, stateOf(level, playRef.current, bonus)) : null);
      if (wait > 0) breath.current = window.setTimeout(() => setBefore(null), wait);
      clearTimeout(cue.current);
      setPlay(move.play);
      setUndone(null);
      setNote(null);
      setLive(speak(level, move, action));
      setArea(null);
      setHint((h) => {
        if (area || h?.type !== 'walk' || action !== 'step') return null;
        const at = h.cells.indexOf(after.head);
        return at >= 0 && at < h.cells.length - 1 ? { ...h, cells: h.cells.slice(at + 1) } : null;
      });
      learn(learnedBy(level, move, bonus));
      // จำทันทีที่ขึ้น ออกจากลานก่อนครบเวลาก็ไม่ขึ้นซ้ำ
      if (!seen.has('chain') && events.some((e) => e.type === 'light' && chained(level, after, e.cell))) {
        setChainNow(true);
        learn(['chain']);
      }

      if (events.some((e) => e.type === 'secret') && !sparkBefore) {
        if (!sparkSent.current) {
          sparkSent.current = true;
          setSparkNew(true);
          send(move.play);
        }
        setNote({ text: 'พบแสงจิ๋วแล้ว เก็บไว้ในสมุดให้นะ', tone: 'spark' });
      } else if (action === 'still') {
        // กระดานบอก "เงียบ / อุ่น / อุ่นมาก" ที่ตัวน้องหมี ตรงนี้บอกว่าใกล้ขึ้นไหม แล้วบีบพื้นที่ให้แคบลง
        const d = distanceToSpark(level, after);
        const has = (ch: string) => level.rows.some((r) => r.includes(ch));
        const asleep = sleepingBud(level, after);
        const hunting = d !== null && !sparkBefore && !asleep;
        if (hunting) heard.current = hear(heard.current, { cell: after.head, d });
        // ยังไม่เคยใช้ลานบัว: สอนเรื่องบัวก่อน เรื่องแสงจิ๋วรอรอบหน้า
        const newToLotus = (has('O') && !seen.has('lotus')) || (has('U') && !seen.has('bud'));
        const plain = newToLotus && (d === null || (heard.current.length === 1 && heatAt(d) === 1));
        const listen = (text: string, heat: 0 | Heat) => {
          setNote({ text, tone: heat === 0 ? 'calm' : 'spark', heat });
          setLive(`${speak(level, move, action)} ${text}`);
          cue.current = window.setTimeout(() => heatSound(sound, heat), wait);
        };
        if (events.length > 0) {
          /* วงแสงกำลังแผ่: จำจุดไว้เงียบ ๆ ไม่แย่งสายตา */
        } else if (asleep) setNote({ text: 'บัวยังตูมอยู่ จุดโคมข้าง ๆ ให้ติดก่อน', tone: 'calm' });
        else if (hunting && !plain) listen(sparkText(level, heard.current), heatAt(d));
        else if (d === null && level.secret === undefined && !plain && !saidNone.current) {
          saidNone.current = true;
          listen(noSparkText(level, level.day > 0 && levelsOfDay(level.day).some((l) => recordOf(court?.records ?? [], l.id)?.spark)), 0);
        } else if (sparkBefore && !saidNone.current) {
          saidNone.current = true;
          setNote({ text: 'แสงจิ๋วของลานนี้พบแล้ว อยู่ในสมุด', tone: 'spark' });
        }
        else if (has('O')) setNote({ text: 'หยุดนิ่งบนลานบัว แสงจึงจะแผ่ออกไป', tone: 'calm' });
        else if (has('U')) setNote({ text: 'หยุดนิ่งบนบัวที่บานแล้ว แสงจึงจะแผ่ออกไป', tone: 'calm' });
      }

      if (after.atGate) {
        finishWaves.current = events.reduce((m, e) => (e.type === 'light' ? Math.max(m, e.wave) : m), 0);
        setHint(null);
        setChainNow(false);
        setFinishing(true);
        // ลานลับไม่มีแสงจิ๋วซ่อน ถึงซุ้มครั้งแรกก็ได้คำสอนของลานลับ (ตรงกับช่องในสมุดแสงจิ๋ว)
        if (secretFirst) setSparkNew(true);
        send(move.play);
      }
    },
    [area, bonus, court, learn, level, secretFirst, seen, send, setPlay, sound, sparkBefore],
  );

  const moveTo = useCallback(
    (p: PlayInput): Move => ({ play: p, state: stateOf(level, p, bonus) as PlayState, events: [] }),
    [bonus, level],
  );

  const undo = () => {
    if (locked || play.path.length < 2) return;
    apply(moveTo(undoOne(level, playRef.current)), 'undo');
  };
  const still = () => {
    if (locked) return;
    apply(holdStill(level, playRef.current, bonus), 'still', BREATH_MS);
  };
  const askHint = () => {
    if (locked) return;
    if (hint?.type === 'back' && !area) {
      // กดซ้ำ = พาถอยไปตรงที่เห็นอยู่ ไม่ไกลกว่านั้น แล้วใบ้ก้าวต่อไปเลย
      const back = undoTo(level, playRef.current, hint.index);
      apply(moveTo(back), 'undo');
      const then = hintFor(level, back, bonus, goalOn);
      // เพิ่งพ้นทางตัน: พาไปซุ้มก่อน ไม่ชวนถอยยาวต่อทันที
      const now = then.type === 'back' && then.why === 'more' ? (onward(level, back, bonus) ?? then) : then;
      setHint(now);
      setLive(`${speak(level, moveTo(back), 'undo')} ${hintText(level, now, back)}`);
      return;
    }
    const h = area && hint ? hint : hintFor(level, playRef.current, bonus, goalOn);
    const near = hinted.current === 0 ? nearHint(level, h) : null;
    const goal = near || hinted.current === 2 || h.type === 'back' ? null : hintArea(level, playRef.current, h, bonus);
    // จุดหมายอยู่ในสองก้าวแรกที่เพิ่งบอก: ไปทางเต็มเลย
    const spot = goal && h.type === 'walk' && h.cells.slice(0, 2).includes(goal.cell) ? null : goal;
    // ทางเต็มสั้นเท่าก้าวแรกอยู่แล้ว ไม่สัญญาว่าจะมีจุดต่อไป
    const more = near?.type === 'walk' && h.type === 'walk' && near.cells.length < h.cells.length;
    hinted.current = more ? 1 : 2;
    setNote(null);
    setUndone(null);
    setHint({ ...(near ?? h) });
    setArea(spot);
    setLive(spot ? spot.text : hintText(level, near ?? h, playRef.current, more));
  };
  const restart = () => {
    if (locked || fresh) return;
    const old = playRef.current;
    apply(moveTo(newPlay(level)), 'undo');
    setUndone(old);
  };
  const restore = () => {
    if (!undone) return;
    apply(moveTo(undone), 'undo');
  };

  // H ใบ้: กระดานไม่มีช่องทางขอใบ้ในสัญญา หน้าจอจึงรับเอง (ลูกศร Space U เป็นของกระดาน)
  const askHintRef = useRef(askHint);
  askHintRef.current = askHint;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyH') askHintRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- แผ่นผล -> แสงจิ๋ว -> คำชวน -> ลานถัดไป
  const deedReady = () =>
    !!day && level.slot >= 2 && !!onDeed && (court?.deeds[level.day]?.missions ?? 0) < 4 && deedDue(level.day);
  /** ปิดใบผลทั้งที่ผลยังรอส่ง: ลองส่งอีกครั้งตอนนี้เลย */
  const letGo = () => {
    if (held.current && volunteerId) void flushQueue(volunteerId);
    held.current = null;
  };
  const go = () => {
    letGo();
    if (next) next.go();
    else onClose();
  };
  const deedOrGo = () => {
    if (next?.finale || !deedReady()) return go();
    markDeedShown(level.day);
    setPanel('deed');
  };
  const leave = () => {
    leaving.current = true;
    if (sparkNew && !sparkRead) setPanel('spark');
    else deedOrGo();
  };
  const closeSpark = () => {
    setSparkRead(true);
    if (leaving.current) deedOrGo();
    else setPanel('result');
  };
  // ย้อนกลับจากคำสอน = กลับแผ่นผล ไม่พาไปลานถัดไป
  useBackLayer(panel === 'spark', () => {
    setSparkRead(true);
    leaving.current = false;
    setPanel('result');
  });
  const resume = (p: PlayInput) => {
    const won = wonBefore || result.light === 3;
    setWonBefore(won);
    if (won && side && !side.done) setSideOn(true);
    leaving.current = false;
    setPanel(null);
    letGo();
    setSave('idle');
    setEarned(0);
    apply(moveTo(p), 'undo');
    focusBoard();
  };

  // ---- โจทย์แถม: มีหลังได้ 3 แสงแล้วเท่านั้น ไม่ทำก็ไม่มีอะไรหาย (ลานที่กลับซ้ายขวาไม่มี)
  const record = recordOf(records, level.id);
  const [wonBefore, setWonBefore] = useState(record?.light === 3);
  const side = useMemo(
    () => (mirrored ? null : sideGoalOf(level, { levelId: level.id, light: 3, spark: false, petalsLeft: 0, side: record?.side })),
    [level, mirrored, record?.side],
  );
  const sideNow = useMemo(() => (side ? sideGoalState(level, play, bonus) : null), [bonus, level, play, side]);
  const [sideOn, setSideOn] = useState(() => wonBefore && !!side && !side.done);
  /** กำลังทำโจทย์แถม: ใบ้ต้องพาไปทำโจทย์ ไม่ใช่ทางปกติซึ่งทำให้โจทย์พลาด */
  const goalOn = sideOn && !!side;
  // เคยสว่างทั้งลานแล้ว แต่ยังมีทางที่เบากว่า: บอกว่าควรเหลือกี่กลีบ
  const best = recordOf(records, source.id);
  const keepPetals = !first && best && lightFootOf(source, best, 0) === 'more' ? lightFootTarget(source) + bonus : null;
  const sideWas = useRef(sideNow);
  useEffect(() => {
    const was = sideWas.current;
    sideWas.current = sideNow;
    if (!sideOn || was === sideNow || state.atGate) return;
    if (sideNow === 'met') setNote({ text: 'ทำโจทย์ผีเสื้อได้แล้ว ไปต่อให้สว่างทั้งลาน', tone: 'calm' });
  }, [sideNow, sideOn, state.atGate]);

  const sideLine = sideOn && side && sideNow ? { text: side.text, state: sideNow } : null;

  const { title, sub } = nameOf(level);
  const teachingId = day?.teachingId ?? CHAPTERS.find((c) => level.id === `s${c.chapter}`)?.teachingId;
  const twist = day ? twistFor(level, day) : null;
  const coachCells = !locked && !hint && lesson && lesson !== 'chain' ? cellsFor(lesson, level, play, state) : undefined;

  const handleBlocked = (reason: StepBlock) => {
    const end = deadEnd(level, playRef.current, bonus);
    if (end) {
      setCutAt({ play: playRef.current, end });
      return;
    }
    const text = reason === 'table-order' ? `ไปโต๊ะ ${state.tablesDone + 1} ก่อนนะ` : BLOCK_TEXT[reason];
    if (text) {
      setNote({ text, tone: 'calm' });
      setLive(text);
    }
  };

  const message: Note | null = locked
    ? null
    : area
        ? { text: `${area.text} กดใบ้อีกครั้งจะเห็นทาง`, tone: 'coach' }
      : hint
        ? { text: hintText(level, hint, play, hinted.current === 1), tone: 'coach' }
        : before
          ? null
          : cut && note?.tone !== 'spark'
            ? { text: cutText(cut, state.petalsLeft), tone: 'warm' }
          : (note ??
            (fresh && sideLine?.state === 'open'
              ? { text: sideLine.text, tone: 'coach' }
            : fresh && keepPetals !== null
              ? { text: `ก้าวเบา ไปให้ถึงซุ้มโดยเหลือ ${keepPetals} กลีบ`, tone: 'coach' }
            : lesson
              ? { text: lessonText(lesson, level, play, state), tone: 'coach' }
              : fresh && twist
                ? { text: twist, tone: 'calm' }
                : null));

  return (
    <div
      ref={root}
      tabIndex={-1}
      className="court cs-root"
      data-mood={day?.mood ?? (first ? 'night' : 'dusk')}
      data-tight={(level.rows.length === 8 && !!level.spares) || undefined}
      data-large={largeText || undefined}
      data-message={!!message || (!!undone && !locked) || undefined}
      style={{ '--cs-cols': level.rows[0].length, '--cs-rows': level.rows.length, '--cs-tray': level.spares ? '56px' : '0px' } as CSSProperties}
    >
      <ScreenHead title={title} sub={sub} side={sideLine} muted={muted} guest={guest} covered={panel !== null} onClose={onClose} onToggleMute={onToggleMute} />
      <GoalBar goals={before ?? goals} />
      <PetalRow level={level} state={state} bonusPetals={bonus} keep={keepPetals} />
      {sideLine && <SideLine side={sideLine} />}

      <main ref={stage} className="cs-board" data-scroll={tall || undefined} inert={panel !== null || turn}>
        <Board
          level={level}
          mood={day?.mood ?? (first ? 'night' : 'dusk')}
          play={play}
          bonusPetals={bonus}
          tier={tier}
          sound={sound}
          hint={locked ? null : area ? { type: 'still', cell: area.cell } : hint}
          coachCells={coachCells}
          locked={locked}
          largeText={largeText}
          onPlay={apply}
          onBlocked={handleBlocked}
        />
        {sideOn && side?.cell !== undefined && <Butterfly cell={side.cell} away={state.laid.has(side.cell)} />}
      </main>
      {turn && panel === null && <TurnPhone onStay={() => setStay(true)} />}

      <div className="cs-message" data-tone={undone && !locked ? 'calm' : message?.tone} data-show={message || (undone && !locked) ? true : undefined}>
        {undone && !locked ? (
          <>
            <span>เริ่มใหม่แล้ว</span>
            <button type="button" className="cs-restore" onClick={restore}>
              เอาทางเดิมกลับมา
            </button>
          </>
        ) : (
          message && (
            <>
              {!!message.heat && (
                <span className="cs-heat" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <SparkIcon key={n} className={n <= message.heat! ? 'cs-heat-on' : ''} />
                  ))}
                </span>
              )}
              <p key={message.text}>{whole(message.text)}</p>
            </>
          )
        )}
      </div>

      <div className="cs-tools" data-first={first || undefined} role="toolbar" aria-label="ปุ่มช่วยเล่น" inert={panel !== null || turn}>
        <ToolButton className="cs-tool" data-glow={(cut && 'back' in cut) || (hint?.type === 'back' && hint.why !== 'more' && !area) || undefined} disabled={locked || play.path.length < 2} onPress={undo}>
          <Undo2 aria-hidden="true" />
          ถอย
        </ToolButton>
        {/* ลานแรกไม่มีลานบัว จึงเหลือแค่ปุ่มที่ใช้จริง */}
        {!first && (
          <ToolButton className="cs-tool cs-tool-still" data-glow={onLotus || hint?.type === 'still' || undefined} disabled={locked} onPress={still}>
            <LotusIcon />
            หยุดนิ่ง
          </ToolButton>
        )}
        <ToolButton className="cs-tool" data-glow={(idle && !stuck) || undefined} disabled={locked} onPress={askHint}>
          <Lightbulb aria-hidden="true" />
          ใบ้
        </ToolButton>
        {!first && (
          <ToolButton className="cs-tool" disabled={locked || fresh} onPress={restart}>
            <RotateCcw aria-hidden="true" />
            เริ่มใหม่
          </ToolButton>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {live}
        {cut && !hint && ` ${cutText(cut, state.petalsLeft)}`}
      </p>

      {panel === 'result' && (
        <ResultSheet
          level={level}
          goals={goals}
          result={result}
          first={first}
          step={first ? null : lightFootOf(level, result, bonus)}
          keep={lightFootTarget(level) + bonus}
          save={save}
          earned={earned}
          sparkNew={sparkNew}
          sparkTip={level.id === 'd01-1' && result.light === 3 && !sparkBefore && !sparkNew}
          side={side && result.light === 3 ? { text: side.text, done: side.done || (wonBefore && sideNow === 'met') } : null}
          walk={walk && { name: WALK_NAME[walk.idea], walked: walk.walked, total: walk.total }}
          also={next?.also}
          nextLabel={next && !next.finale && deedReady() ? 'ไปต่อ' : next?.label ?? 'กลับหน้าลานแสง'}
          onNext={leave}
          best={recordOf(records, level.id)?.light ?? 0}
          onSpark={() => {
            leaving.current = false;
            setPanel('spark');
          }}
          onBack={() => resume(undoOne(level, play))}
          onReplay={() => resume(newPlay(level))}
          onRetry={() => lastSent.current && send(lastSent.current)}
        />
      )}
      {panel === 'last' && next && (
        <LastLight records={records} day={level.day} save={save} openLabel={next.label} onOpen={next.go} onRetry={() => lastSent.current && send(lastSent.current)} onLook={() => setPanel('result')} />
      )}
      {panel === 'spark' && teachingId !== undefined && (
        <SparkCard teachingId={teachingId} closeLabel={leaving.current ? 'ไปต่อ' : 'เก็บไว้ในสมุด'} onClose={closeSpark} />
      )}
      {panel === 'deed' && day && onDeed && (
        <DeedCard
          day={day}
          tier={tier}
          onGo={() => {
            leaving.current = false;
            setPanel('result');
            onDeed(day.day, day.deedMission);
          }}
          laterLabel={next?.go === onClose ? 'ไว้ก่อน ดูภาพของวันนี้' : 'ไว้ก่อน เล่นต่อ'}
          onLater={go}
        />
      )}
    </div>
  );
}
