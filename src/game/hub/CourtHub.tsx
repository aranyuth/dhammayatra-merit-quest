/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V5 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowRight, BookOpen, Check, ChevronDown, Footprints, Leaf, Puzzle } from 'lucide-react';
import '../court.css';
import './hub.css';
import { CHAPTERS, chapterOf, dayDef } from '../content/days';
import type { CourtHubProps } from '../contracts';
import type { LevelDef } from '../types';
import { readDraft } from '../draft';
import { bonusPetalsFor, isOpen, levelsOfDay, recordOf, secretLevelOf, sparksInChapter, sideGoalOf } from '../progress';
import {
  bookSlots, dayDone, ELEMENT_NAME, finaleReady, firstHalf, KIND_SHAPE, LAST_DAY, lightTotal, litOfDay, nextOfDay, pictureProgress, prefersReduced, WALK_NAME, type BookSlot,
} from './model';
import { dayPhotoFor } from '../../lib/dayPhotos';
import { LAMP_LIT_SRC } from '../../lib/minigames';
import { leafKnown } from '../screen/coach';
import { whole } from '../screen/words';
import { DayPhoto, PlaceName } from './DayPhoto';
import { MakerNews, MakerSection } from '../make/MakerSection';
import { PictureSky } from './PictureSky';
import { ElementShape, Flame, LevelPlan, SparkStar } from './shapes';
import { readPromises } from './promises';
import { ButterflyIcon } from '../screen/icons';
import { FoundTeachings, TeachingSheet } from './TeachingSheet';
import { fullDays, leafOf, marksOfDay } from './marks';
import { sideCount } from './sides';
import { pickWalk, walkGroups } from './walks';

const SLOT_NAME = ['', 'อุ่นเครื่อง', 'ชวนคิด', 'ไขใจ'];

export function CourtHub({ state, volunteerId, tier, largeText, sound, day: wanted, onDay, onPlay, onWalk, onDeed, deedDone, onFinale }: CourtHubProps) {
  const day = Math.min(Math.max(1, wanted), state.openThrough);
  const chapter = chapterOf(day);
  const top = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<BookSlot | null>(null);
  /** รายการคำสอนที่พบแล้ว: เปิดอยู่ และบทที่เพิ่งอ่านจากรายการ (กลับมาแล้วโฟกัสอยู่ที่เดิม) */
  const [list, setList] = useState<{ last: string | null } | null>(null);
  const closeSheet = useCallback(() => setSlot(null), []);
  const closeList = useCallback(() => setList(null), []);
  const today = day === state.openThrough;
  /** ลานที่ให้เพื่อนไปมีข่าวใหม่: ขึ้นใต้ปุ่มหลักของวัน อ่านแล้วช่องจัดลานโหลดใหม่ */
  const [news, setNews] = useState(false);
  const read = useRef(0);
  const onNews = useCallback((shown: boolean) => {
    setNews((was) => {
      if (was && !shown) read.current += 1;
      return shown;
    });
  }, []);
  const maker = { state, volunteerId, tier, largeText, sound };
  const done = dayDone(state, day);
  // ประตูที่เพิ่งเปิดเป็นเรื่องของวันนี้ ที่เหลืออยู่ในแถวพับ
  const gate = secretLevelOf(chapter);
  const gateNews = isOpen(gate, state.openThrough, state.records) && !recordOf(state.records, gate.id)?.light;
  const gateKnown = sparksInChapter(state.records, chapter) > 0 || CHAPTERS.some((c) => isOpen(secretLevelOf(c), state.openThrough, state.records));

  const goDay = (d: number) => {
    onDay(d);
    top.current?.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <div className="court hub" ref={top}>
      <Picture state={state} volunteerId={volunteerId} chapter={chapter} day={day} sound={sound} />
      <DayStrip state={state} day={day} onDay={onDay} />
      <DayCourt state={state} volunteerId={volunteerId} day={day} sound={sound} onPlay={onPlay} onWalk={onWalk} onDeed={onDeed} deedDone={deedDone} onFinale={onFinale} news={today && <MakerNews key="news" {...maker} onNews={onNews} />} />
      {gateNews && <SecretGate state={state} chapter={chapter} onPlay={onPlay} />}
      {today && done && <Ahead state={state} />}
      <More key={`${day}${done}`} open={done}>
        <Walks state={state} onWalk={onWalk} />
        <MakerSection key={read.current} {...maker} hideGiven={news} />
        {gateKnown && !gateNews && <SecretGate state={state} chapter={chapter} onPlay={onPlay} />}
      </More>
      <div className="hub-folds">
        <SparkBook state={state} onOpen={setSlot} onDay={goDay} onList={() => setList({ last: null })} />
        <Envelope state={state} onFinale={onFinale} />
      </div>
      {list && !slot && (
        <FoundTeachings
          state={state}
          last={list.last}
          onOpen={(s) => {
            setList({ last: s.key });
            setSlot(s);
          }}
          onClose={closeList}
        />
      )}
      {slot && (
        <TeachingSheet
          id={slot.teachingId}
          from={slot.secret ? `ลานลับ ${CHAPTERS[slot.chapter - 1].name}` : `วันที่ ${slot.day}`}
          largeText={largeText}
          onClose={closeSheet}
        />
      )}
    </div>
  );
}

type Chapter = (typeof CHAPTERS)[number];

function Picture({ state, volunteerId, chapter, day, sound }: Pick<CourtHubProps, 'state' | 'volunteerId' | 'day' | 'sound'> & { chapter: Chapter }) {
  const p = pictureProgress(state, chapter);
  const lamps = walkGroups(state.records, state.openThrough).filter((g) => g.lamp);
  const title = p.named ? chapter.picture : p.hinted ? 'เริ่มเห็นรูปแล้ว' : 'ภาพนี้ยังไม่บอกชื่อ';
  const note = p.hinted ? 'เส้นทองจะขึ้นเมื่อทำความดีจริง' : dayDone(state, day) && !p.named ? `เส้นของวันที่ ${day} ขึ้นบนภาพแล้ว` : p.friends ? 'เส้นสีเขียวคือความดีของเพื่อนร่วมทาง' : null;
  return (
    <section className={p.bare && lamps.length === 0 ? 'hub-picture hub-picture-bare' : 'hub-picture'} aria-labelledby="hub-picture-title">
      <header>
        <p><PlaceName name={chapter.name} /></p>
        <h2 id="hub-picture-title" key={title} className={p.named ? 'hub-named' : undefined}>
          {title}
        </h2>
        {note && <p className="hub-picture-note">{note}</p>}
      </header>
      {lamps.length > 0 && (
        <p className="hub-lamps" role="img" aria-label={`โคมจากลานเดินเล่น ${lamps.length} ดวง ${lamps.map((g) => WALK_NAME[g.idea]).join(' ')}`}>
          {lamps.map((g) => (
            <img key={g.idea} src={LAMP_LIT_SRC} alt="" width={204} height={416} />
          ))}
        </p>
      )}
      <PictureSky state={state} volunteerId={volunteerId} chapter={chapter} day={day} sound={sound} label={`${title} จุดติดแล้ว ${p.lit} ดวง เป็นจุดทองจากความดีจริง ${p.gold} ดวง`} />
    </section>
  );
}

function DayStrip({ state, day, onDay }: Pick<CourtHubProps, 'state' | 'day' | 'onDay'>) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = strip.current;
    const el = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!box || !el) return;
    let first = true;
    // จัดกลางใหม่เมื่อขนาดเปลี่ยน เช่นกดปุ่มขยายตัวอักษร
    const ro = new ResizeObserver(() => {
      box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: first && !prefersReduced() ? 'smooth' : 'auto' });
      first = false;
    });
    ro.observe(el);
    ro.observe(box);
    return () => ro.disconnect();
  }, [day]);
  // ทั้งแถบเป็นจุดแท็บเดียว เลื่อนวันด้วยลูกศร
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowLeft: day - 1, ArrowRight: day + 1, Home: 1, End: state.openThrough }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const d = Math.min(state.openThrough, Math.max(1, to));
    onDay(d);
    strip.current?.querySelectorAll('button')[d - 1]?.focus({ preventScroll: true });
  };
  return (
    <div className="hub-strip" ref={strip} role="group" aria-label="เลือกวัน เลื่อนด้วยปุ่มลูกศรซ้ายขวา" onKeyDown={onKey}>
      {Array.from({ length: state.openThrough }, (_, i) => {
        const d = i + 1;
        const lit = litOfDay(state, d);
        const today = d === state.openThrough;
        const full = marksOfDay(state, d)?.full ?? false;
        return (
          <button
            key={d}
            type="button"
            aria-pressed={d === day}
            tabIndex={d === day ? 0 : -1}
            aria-label={`วันที่ ${d}${today ? ' ล่าสุด' : ''} ${dayDef(d).name} ${lit.small} แสง${full ? ' เก็บครบทั้งสามลานแล้ว' : lit.spark ? ' พบแสงจิ๋วแล้ว' : ''}`}
            data-full={full || undefined}
            onClick={() => onDay(d)}
            style={{ '--share': lit.small / 9 } as CSSProperties}
          >
            <span className="hub-day-ring">{d}</span>
            {full ? <Leaf aria-hidden="true" className="hub-day-leaf" /> : lit.spark > 0 && <SparkStar className="hub-day-spark" />}
          </button>
        );
      })}
      {state.openThrough < LAST_DAY && (
        <span className="hub-strip-ahead" aria-hidden="true">
          {Array.from({ length: LAST_DAY - state.openThrough }, (_, i) => (
            <i key={i} />
          ))}
          <SealedEnvelope />
        </span>
      )}
    </div>
  );
}

type DayCourtProps = Pick<CourtHubProps, 'state' | 'volunteerId' | 'day' | 'sound' | 'onPlay' | 'onWalk' | 'onDeed' | 'deedDone' | 'onFinale'> & { news: ReactNode };

/**
 * วันหนึ่งวัน มีปุ่มทองปุ่มเดียวคือสิ่งที่ทำต่อได้เลย: ลานที่ยังมืด > ซองวันที่ 31 > ความดีของวันนี้ > ลานที่ยังไม่ครบ 3 แสง > เดินเล่น
 * ครบสามลานแล้ว ภาพของวันกับความดีขึ้นมาก่อน ลานที่เล่นแล้วลงไปอยู่ข้างล่าง
 */
function DayCourt({ state, volunteerId, day, sound, onPlay, onWalk, onDeed, deedDone, onFinale, news }: DayCourtProps) {
  const def = dayDef(day);
  const levels = levelsOfDay(day);
  const next = nextOfDay(state, day);
  const isHeld = (level: LevelDef) => readDraft(volunteerId, level, false, bonusPetalsFor(level, state.deeds)) !== null;
  const lit = litOfDay(state, day);
  const done = dayDone(state, day);
  const started = levels.some((l) => (recordOf(state.records, l.id)?.light ?? 0) > 0);
  const envelope = day === LAST_DAY && finaleReady(state);
  const which = day === state.openThrough ? 'วันนี้' : `วันที่ ${day} `;
  const kept = lit.gold >= 5 || (deedDone?.(day) ?? false);
  const promised = !kept && readPromises(volunteerId).includes(day);
  const deedFirst = done && !envelope && !kept && !promised && day === state.openThrough;

  const deed = (
    <div key="deed" className="hub-deed" data-first={deedFirst || undefined}>
      <div className="hub-deed-head">
        <h4>ส่งแสงออกนอกจอ</h4>
        <span>
          <small>เส้นทอง</small>
          <svg viewBox="0 0 120 20" role="img" aria-label={`${lit.gold} จาก 5`}>
            <path d="M8 11C30 3 40 17 60 10s34-5 52 1" className="hub-thread" />
            {[[8, 11], [34, 9.5], [60, 10], [86, 7.5], [112, 11]].map(([x, y], i) => (
              <path key={x} d={`M${x} ${y - 7}l5 7-5 7-5-7Z`} className={i < lit.gold ? 'hub-knot-on' : 'hub-knot'} />
            ))}
          </svg>
        </span>
      </div>
      {lit.gold >= 5 ? (
        <p className="hub-deed-wide">เส้นทองของ{which}ครบแล้ว อนุโมทนาบุญ</p>
      ) : (
        <>
          <p id="hub-deed-text">
            {promised && (
              <strong className="hub-vow">
                <Check aria-hidden="true" /> ตั้งใจไว้แล้ว
              </strong>
            )}
            {kept && (
              <strong className="hub-vow">
                <Check aria-hidden="true" /> ทำแล้ว อนุโมทนาบุญ
              </strong>
            )}
            {whole(def.deed)}
          </p>
          <button
            type="button"
            className={deedFirst ? 'rbk-btn rbk-btn-gold hub-btn hub-play' : 'hub-ghost-btn'}
            aria-describedby="hub-deed-text"
            onClick={() => onDeed(day, def.deedMission)}
          >
            {promised ? 'ทำเสร็จแล้ว' : kept ? 'ดูความดีข้ออื่น' : 'ไปทำข้อนี้'} <ArrowRight aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );

  const courts = (
    <div key="courts" className="hub-courts">
      <svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M20 44C70 60 100 6 150 14s70 44 130 22" />
      </svg>
      {levels.map((level) => {
        const light = recordOf(state.records, level.id)?.light ?? 0;
        const side = sideGoalOf(level, recordOf(state.records, level.id));
        const held = isHeld(level);
        const leaf = leafOf(level, recordOf(state.records, level.id));
        return (
          <button key={level.id} type="button" className={level === next && !deedFirst ? 'hub-court-next' : undefined} onClick={() => onPlay(level.id)} aria-label={`ลานที่ ${level.slot} ${SLOT_NAME[level.slot]} ได้ ${light} จาก 3 แสง${held ? ' เดินค้างไว้' : ''}${side ? (side.done ? ' ทำโจทย์ผีเสื้อได้แล้ว' : ' มีโจทย์ผีเสื้อให้ลองเล่น') : ''}${leaf === 'done' ? ' ได้ก้าวเบาแล้ว' : leaf === 'more' ? ' ยังเดินให้เบากว่านี้ได้' : ''}`}>
            <LevelPlan level={level} light={light} />
            {/* ก่อนครบ 3 แสงเห็นแค่เงาผีเสื้อ ไม่มีคำ ไม่มีอะไรให้ต้องทำ */}
            {(side || (light > 0 && level.side)) && (
              <span className="hub-side" data-state={side ? (side.done ? 'done' : 'ready') : 'far'} aria-hidden="true">
                <ButterflyIcon />
              </span>
            )}
            <span className="hub-flames">
              {[1, 2, 3].map((n) => (
                <Flame key={n} on={light >= n} />
              ))}
              {leaf && <Leaf aria-hidden="true" className="hub-leaf" data-done={leaf === 'done' || undefined} />}
            </span>
            <span>{SLOT_NAME[level.slot]}</span>
            {held && <span className="hub-side-name hub-held">เดินค้างไว้</span>}
            {side && !held && (
              <span className="hub-side-name">
                <span>โจทย์ผีเสื้อ</span> {side.done && <span>ทำแล้ว</span>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
  const marks = marksOfDay(state, day);
  const again = marks?.again;
  const keep = marks && (
    <div key="marks" className="hub-marks">
      {marks.full ? (
        <p className="hub-marks-full">
          <Leaf aria-hidden="true" /> {which}เก็บครบทั้งสามลานและแสงจิ๋วแล้ว
        </p>
      ) : (
        <p>
          {marks.leaf.total > 0 && (
            <span>
              <Leaf aria-hidden="true" /> ก้าวเบา {marks.leaf.done}/{marks.leaf.total}
            </span>
          )}
          {marks.side.total > 0 && (
            <span>
              <ButterflyIcon /> ผีเสื้อ {marks.side.done}/{marks.side.total}
            </span>
          )}
        </p>
      )}
      {again?.why === 'leaf' && !leafKnown() && <small>ก้าวเบา คือถึงซุ้มโดยเหลือกลีบมากที่สุด</small>}
      {again && (
        <button type="button" className="hub-ghost-btn" onClick={() => onPlay(again.level.id)}>
          {again.why === 'side' ? `ไปหาผีเสื้อลานที่ ${again.level.slot}` : `เดินลานที่ ${again.level.slot} ให้เบากว่าเดิม`} <ArrowRight aria-hidden="true" />
        </button>
      )}
    </div>
  );
  // ภาพของวันขึ้นเมื่อจุดลานแรกได้ ก่อนหน้านั้นมีแต่ความมืดให้ดู
  const photo = started && <DayPhoto key="photo" state={state} volunteerId={volunteerId} day={day} sound={sound} />;

  return (
    <section className="hub-day" aria-labelledby="hub-day-title" key={day}>
      <h3 id="hub-day-title">
        <small>วันที่ {day}</small> {def.name}
      </h3>
      {!done && <p className="hub-twist">{whole(def.twist)}</p>}
      {!deedFirst && (next || !envelope) && (
        <button type="button" className="rbk-btn rbk-btn-gold hub-btn hub-play" onClick={() => (next ? onPlay(next.id) : onWalk(null))}>
          {next ? `${isHeld(next) ? 'เดินต่อ' : done ? 'กลับไปเล่น' : 'เล่น'}ลานที่ ${next.slot}` : 'เดินเล่นลานใหม่'} <ArrowRight aria-hidden="true" />
        </button>
      )}
      {envelope && (
        <button type="button" className={next ? 'hub-ghost-btn hub-play' : 'rbk-btn rbk-btn-gold hub-btn hub-play'} onClick={onFinale}>
          เปิดซองวันที่ 31 {!next && <ArrowRight aria-hidden="true" />}
        </button>
      )}
      {!deedFirst && news}
      {!started && def.introduces ? (
        <p className="hub-notes hub-new">
          <ElementShape element={def.introduces} /> สิ่งใหม่: {ELEMENT_NAME[def.introduces]}
        </p>
      ) : (
        (started || day > 1) &&
        !done && <SparkLine found={lit.spark > 0} which={which} />
      )}
      {done ? [photo, deed, deedFirst && news, courts, keep, <SparkLine key="spark" found={lit.spark > 0} which={which} />] : [courts, keep, photo, deed]}
    </section>
  );
}

const SparkLine = ({ found, which }: { found: boolean; which: string }) => (
  <p className={found ? 'hub-notes hub-spark-line hub-spark-found' : 'hub-notes hub-spark-line'}>
    <SparkStar />
    {found ? `พบแสงจิ๋วของ${which}แล้ว` : `${which}ยังมีแสงจิ๋วซ่อนอยู่`}
  </p>
);

function Ahead({ state }: Pick<CourtHubProps, 'state'>) {
  const d = state.openThrough + 1;
  if (d > LAST_DAY) return null;
  const def = dayDef(d);
  return (
    <section className="hub-ahead" aria-labelledby="hub-ahead-title">
      <ElementShape element={def.introduces ?? KIND_SHAPE[def.kind]} className="hub-shadow" />
      <div>
        <h3 id="hub-ahead-title">
          พรุ่งนี้ {d < LAST_DAY && <small>แล้วหลังจากนั้น ???</small>}
        </h3>
        <p>{whole(firstHalf(def.twist))}</p>
      </div>
    </section>
  );
}

/** สิ่งที่ทำต่อได้หลังลานของวัน: พับไว้จนเล่นครบสามลาน แต่อยู่ที่เดิมเสมอ */
function More({ open: start, children }: { open: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return (
    <section className="hub-more" aria-labelledby="hub-more-title">
      <h3 id="hub-more-title">
        <button type="button" aria-expanded={open} aria-controls="hub-more" onClick={() => setOpen((v) => !v)}>
          เดินเล่นและอื่น ๆ <ChevronDown aria-hidden="true" />
        </button>
      </h3>
      {open && <div id="hub-more">{children}</div>}
    </section>
  );
}

/** ลานเดินเล่น: ออกเดินได้ทันที หรือเลือกแบบลานที่อยากเดิน แบบไหนเดินครบ โคมของแบบนั้นติด */
function Walks({ state, onWalk }: Pick<CourtHubProps, 'state' | 'onWalk'>) {
  const [open, setOpen] = useState(false);
  const { level, mirrored } = pickWalk(state.records, state.openThrough, null, null);
  const fresh = !mirrored && !recordOf(state.records, level.id)?.light;
  const groups = walkGroups(state.records, state.openThrough);
  return (
    <section className="hub-walk" aria-labelledby="hub-walk-title">
      {fresh ? <LevelPlan level={level} light={0} /> : <Footprints aria-hidden="true" />}
      <div>
        <h3 id="hub-walk-title">ลานเดินเล่น</h3>
        <p>{fresh ? 'มีลานใหม่เพิ่มทุกวัน' : 'เดินซ้ำได้เสมอ'}</p>
      </div>
      <button type="button" className="hub-ghost-btn" aria-label="ออกเดิน ลานเดินเล่น" onClick={() => onWalk(null)}>
        ออกเดิน <ArrowRight aria-hidden="true" />
      </button>
      <button type="button" className="hub-ideas-toggle" aria-expanded={open} aria-controls="hub-ideas" onClick={() => setOpen((v) => !v)}>
        เลือกแบบลานที่อยากเดิน <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <ul id="hub-ideas" className="hub-ideas">
          {groups.map((g) => (
            <li key={g.idea}>
              <button type="button" onClick={() => onWalk(g.idea)} aria-label={`${WALK_NAME[g.idea]} เดินแล้ว ${g.walked} จาก ${g.total} ลาน${g.lamp ? ' โคมติดแล้ว' : ''}`}>
                {g.idea === 'think' ? <Puzzle aria-hidden="true" strokeWidth={1.75} /> : <ElementShape element={g.idea} />}
                <span>
                  {WALK_NAME[g.idea]}
                  <small>
                    เดินแล้ว {g.walked}/{g.total}
                  </small>
                </span>
                {g.lamp && <img src={LAMP_LIT_SRC} alt="" width={204} height={416} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** แถวพับ: หัวข้อกับตัวเลขอยู่นอก เนื้อหาเปิดตรงที่เดิม */
function Fold({ id, title, count, children }: { id: string; title: string; count?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  // เปิดแล้วพาหัวข้อขึ้นไปใต้แถบบน เนื้อหาจึงไม่ค้างอยู่หลังแถบล่าง
  useEffect(() => {
    if (open) head.current?.scrollIntoView({ block: 'start', behavior: prefersReduced() ? 'auto' : 'smooth' });
  }, [open]);
  return (
    <section className="hub-fold">
      <h3 ref={head}>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
          {title} {count && <span className="font-num">{count}</span>}
          <ChevronDown aria-hidden="true" />
        </button>
      </h3>
      {open && <div id={id}>{children}</div>}
    </section>
  );
}

function SecretGate({ state, chapter, onPlay }: Pick<CourtHubProps, 'state' | 'onPlay'> & { chapter: Chapter }) {
  const level = secretLevelOf(chapter);
  const open = isOpen(level, state.openThrough, state.records);
  const found = Math.min(chapter.sparksNeeded, sparksInChapter(state.records, chapter));
  const light = recordOf(state.records, level.id)?.light ?? 0;
  const others = CHAPTERS.filter((c) => c !== chapter && isOpen(secretLevelOf(c), state.openThrough, state.records));
  const words = open
    ? light > 0 ? 'กลับเข้าไปได้เสมอ' : 'ประตูเปิดแล้ว'
    : `แสงจิ๋ว ${chapter.sparksNeeded} ดวงเปิดประตูได้${found > 0 ? ` พบ ${found}` : ''}`;
  const door = (c: Chapter) => (
    <button key={c.chapter} type="button" className={c === chapter ? 'hub-door hub-door-now' : 'hub-door'} onClick={() => onPlay(`s${c.chapter}`)} aria-label={`ลานลับของ ${c.name}`}>
      <small>วันที่</small> {c.from}-{c.to}
    </button>
  );
  // หลายประตูแล้ว: เรียงเป็นแถวเดียว ประตูของช่วงนี้สว่างกว่าเพื่อน
  if (others.length + (open ? 1 : 0) > 1) {
    return (
      <section className="hub-gate-row" aria-labelledby="hub-gate-title">
        <h3 id="hub-gate-title">
          ลานลับ <small>{whole(words)}</small>
        </h3>
        <div>{CHAPTERS.filter((c) => others.includes(c) || (open && c === chapter)).map(door)}</div>
      </section>
    );
  }
  return (
    <section className={open ? 'hub-gate hub-gate-open' : 'hub-gate'} aria-labelledby="hub-gate-title">
      <svg viewBox="0 0 96 112" aria-hidden="true">
        <path d="M8 110V48a40 40 0 0 1 80 0v62Z" className="hub-gate-frame" />
        <path d="M17 110V49a31 31 0 0 1 62 0v61Z" className="hub-gate-door" />
        {open
          ? <path d="M48 34c4 10 11 17 21 21-10 4-17 11-21 21-4-10-11-17-21-21 10-4 17-11 21-21Z" className="hub-key-on" />
          : Array.from({ length: chapter.sparksNeeded }, (_, i) => {
              const a = Math.PI * (1.15 + (0.7 * i) / Math.max(1, chapter.sparksNeeded - 1));
              const x = 48 + Math.cos(a) * 21;
              const y = 58 + Math.sin(a) * 21;
              return <path key={i} d={`M${x} ${y - 7}q1 6 7 7-6 1-7 7-1-6-7-7 6-1 7-7Z`} className={i < found ? 'hub-key-on' : 'hub-key'} />;
            })}
      </svg>
      <div>
        <h3 id="hub-gate-title">ลานลับ</h3>
        <p>{whole(words)}</p>
      </div>
      {open && (
        <button type="button" className="hub-ghost-btn" onClick={() => onPlay(level.id)} aria-label="เข้าลานลับ">
          เข้าไป <ArrowRight aria-hidden="true" />
        </button>
      )}
      {others.map(door)}
    </section>
  );
}

function SparkBook({ state, onOpen, onDay, onList }: Pick<CourtHubProps, 'state' | 'onDay'> & { onOpen: (s: BookSlot) => void; onList: () => void }) {
  const slots = bookSlots(state);
  const found = slots.filter((s) => s.found).length;
  const side = sideCount(state);
  const whole31 = fullDays(state);
  const count = (
    <>
      {found}/{slots.length}
      {side.done > 0 && (
        <span className="hub-wings">
          <ButterflyIcon />
          <span className="sr-only"> ทำโจทย์ผีเสื้อได้แล้ว </span>
          {side.done}
        </span>
      )}
    </>
  );
  return (
    <Fold id="hub-book" title="สมุดแสงจิ๋ว" count={count}>
      <div className="hub-book">
        <p>{found > 0 ? `พบแล้ว ${found} ดวง แตะเพื่ออ่านคำสอน` : 'แสงจิ๋วแต่ละดวงพาคำสอนมาหนึ่งบท'}</p>
        {whole31 > 0 && (
          <p className="hub-marks-full">
            <Leaf aria-hidden="true" /> เก็บครบทั้งสามลาน {whole31} วัน
          </p>
        )}
        <ul>
          {slots.map((s) => {
            const name = s.secret ? `ลานลับช่วงที่ ${s.chapter}` : `วันที่ ${s.day}`;
            const photo = !s.secret && dayDone(state, s.day) ? dayPhotoFor(s.day) : null;
            const mark = s.secret ? <span className="hub-arch" aria-hidden="true" /> : <span className="font-num">{s.day}</span>;
            return (
              <li key={s.key} className={photo ? 'hub-slot-photo' : undefined}>
                {photo && <img src={photo} alt="" width={480} height={320} loading="lazy" decoding="async" onError={(e) => (e.currentTarget.hidden = true)} />}
                {s.found ? (
                  <button type="button" className="hub-slot-found" onClick={() => onOpen(s)} aria-label={`${name} อ่านคำสอน`}>
                    <SparkStar />
                    {mark}
                  </button>
                ) : !s.secret && s.day <= state.openThrough ? (
                  <button type="button" onClick={() => onDay(s.day)} aria-label={`${name} ยังซ่อนอยู่ ไปที่ลานของวันนี้`}>
                    <SparkStar />
                    {mark}
                  </button>
                ) : (
                  <span role="img" aria-label={`${name} ยังเป็นเงา`}>
                    <SparkStar />
                    {mark}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {found > 0 && (
          <button type="button" className="hub-ghost-btn" onClick={onList}>
            <BookOpen aria-hidden="true" /> คำสอนที่พบแล้ว
          </button>
        )}
        {(side.done > 0 || side.waiting !== null) && (
          <div className="hub-wings-row">
            <p>
              <ButterflyIcon /> {side.done > 0 ? `ทำโจทย์ผีเสื้อได้แล้ว ${side.done} ข้อ` : 'มีโจทย์ผีเสื้อให้ลองเล่น'}
            </p>
            {side.waiting !== null && (
              <button type="button" className="hub-ghost-btn" onClick={() => onDay(side.waiting!)}>
                ลองโจทย์ผีเสื้อ วันที่ {side.waiting}
              </button>
            )}
          </div>
        )}
      </div>
    </Fold>
  );
}

const SealedEnvelope = ({ open = false }: { open?: boolean }) => (
  <svg viewBox="0 0 120 88" className="hub-env" aria-hidden="true">
    {open && <path d="M60 2 6 36h108Z" className="hub-env-flap" />}
    <rect x="4" y={open ? 34 : 6} width="112" height={open ? 52 : 78} rx="7" className="hub-env-body" />
    {open ? <path d="M60 8c4 13 12 21 25 25-13 4-21 12-25 25-4-13-12-21-25-25 13-4 21-12 25-25Z" className="hub-key-on" /> : <path d="M5 11 60 52l55-41" className="hub-env-fold" />}
    {!open && <circle cx="60" cy="50" r="14" className="hub-env-seal" />}
    {!open && <path d="M60 40c5 6 5 12 0 18-5-6-5-12 0-18ZM51.5 45c4 2 6 6 6.5 13-7-1-9-7-6.5-13Zm17 0c2.5 6 .5 12-6.5 13 .5-7 2.5-11 6.5-13Z" className="hub-env-lotus" />}
  </svg>
);

function Envelope({ state, onFinale }: Pick<CourtHubProps, 'state' | 'onFinale'>) {
  const lights = lightTotal(state);
  const ready = finaleReady(state);
  return (
    <Fold id="hub-last" title="วันที่ 31">
      <div className={ready ? 'hub-last hub-last-ready' : 'hub-last'}>
        <SealedEnvelope open={ready} />
        <p>{lights > 0 ? `แสงของคุณ ${lights} ดวง รอคืนนั้นอยู่` : 'แสงทุกดวงที่คุณจุด จะไปรอในคืนนั้น'}</p>
        {ready ? (
          <button type="button" className="rbk-btn rbk-btn-gold hub-btn" onClick={onFinale}>
            เปิดซอง
          </button>
        ) : (
          <p className="hub-last-how">{state.openThrough >= LAST_DAY ? 'ผ่านลานใดลานหนึ่งของวันนี้ แล้วซองจะเปิด' : 'ซองนี้เปิดได้ในคืนสุดท้าย'}</p>
        )}
      </div>
    </Fold>
  );
}
