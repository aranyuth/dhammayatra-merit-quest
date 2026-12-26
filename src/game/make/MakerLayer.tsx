/* Hallmark · pre-emit critique: P5 H5 E4 S5 R5 V4 */
/** ชั้นเต็มจอของ "จัดลานให้เพื่อน": เลือกแบบ จัด ลองเดิน ให้ และเดินลานที่เพื่อนให้มา */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Footprints, Loader2, X } from 'lucide-react';
import type { RankTierKey } from '../../types';
import type { CourtSound } from '../contracts';
import type { PlayInput } from '../types';
import { useBackLayer } from '../useBackLayer';
import '../court.css';
import '../board/board.css';
import '../screen/screen.css';
import './make.css';
import {
  ShareError, drawCourts, flowerTotal, giveCourt, keepWalk, markSeen, readMakeDraft, saveMakeDraft, sendWalks, skipCourt, type FriendCourtData, type GivenCourt, type MakeDraft, type ShareState,
} from './api';
import { MiniCourt } from './CellArt';
import { FLOWERS, GLOW_FROM, TRIAL_PETALS, enrich, templatesOn, toLevel, type Advice, type Flower } from './court';
import { whole } from '../screen/words';
import { Editor } from './Editor';
import { FLOWER_NAME, FlowerArt } from './FlowerArt';
import { PlayCourt, type Finish } from './PlayCourt';

export type MakerStart = 'make' | 'walk' | 'mine';

export interface MakerLayerProps {
  start: MakerStart;
  volunteerId: string;
  day: number;
  labDay?: number;
  share: ShareState | null;
  /** ลานที่ให้ไปจากเครื่องนี้ */
  given: readonly GivenCourt[];
  /** ลานเพื่อนเหลือให้เดินอีกกี่ลาน เรียกทันทีที่เดินหรือข้ามแล้ว */
  onWaiting: (left: number) => void;
  /** เปิดดูลานที่ให้ไปแล้ว ของใหม่จึงไม่ใหม่อีก */
  onSeen: () => void;
  tier: RankTierKey;
  sound: CourtSound;
  largeText: boolean;
  onClose: () => void;
}

/** หาของที่น่าเติมก่อนแผ่นให้ลานขึ้น ไม่ให้รอนานกว่านี้ */
const TIP_MS = 250;
const within = (ms: number) => {
  const until = performance.now() + ms;
  return () => performance.now() > until;
};

type Stage = 'templates' | 'edit' | 'try' | 'given' | 'walk' | 'mine';

export function MakerLayer({ start, volunteerId, day, labDay, share, given, onWaiting, onSeen, tier, sound, largeText, onClose }: MakerLayerProps) {
  const [draft, setDraft] = useState<MakeDraft | null>(() => readMakeDraft(volunteerId));
  const [stage, setStage] = useState<Stage>(start !== 'make' ? start : draft ? 'edit' : 'templates');
  const [answer, setAnswer] = useState<PlayInput | null>(null);
  const [asking, setAsking] = useState(false);
  /** ของที่แผ่นให้ลานชวนเติม และคนจัดตอบรับแล้ว */
  const [tip, setTip] = useState<Advice | null>(null);
  const [gave, setGave] = useState(() => given.some((c) => c.today));
  const [more, setMore] = useState(false);
  /** เก็บตามที่เห็นตอนเปิด ป้าย "ใหม่" จึงอยู่จนปิดหน้านี้ */
  const [mine] = useState(given);
  const [look, setLook] = useState<GivenCourt | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const keep = (next: MakeDraft | null) => {
    setDraft(next);
    saveMakeDraft(volunteerId, next);
  };

  /** ถอยทีละชั้น จากลองเดินกลับมาที่โต๊ะจัดลานก่อน (true = ยังอยู่ในหน้านี้) */
  const stepBack = (): boolean => {
    if (more) setMore(false);
    else if (look) setLook(null);
    else if (asking) setAsking(false);
    else if (stage === 'try' || (stage === 'templates' && draft)) setStage('edit');
    else {
      onClose();
      return false;
    }
    return true;
  };
  useBackLayer(true, stepBack);
  const escape = useRef(stepBack);
  escape.current = stepBack;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') escape.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // เปลี่ยนหน้าแล้วโฟกัสอยู่ในชั้นนี้เสมอ
  useEffect(() => {
    if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true });
  }, [stage, look, more]);

  useEffect(() => {
    if (stage !== 'mine') return;
    markSeen(volunteerId, mine);
    onSeen();
  }, [stage]);

  const trial = useMemo(() => (draft && answer ? toLevel('make-try', draft.rows, TRIAL_PETALS, answer, draft.veil) : null), [draft?.rows, draft?.veil, answer]);

  const give = async () => {
    if (!draft?.proof) return;
    await giveCourt(volunteerId, draft, labDay);
    keep(null);
    setGave(true);
    setAsking(false);
    setStage('given');
  };
  const ready = draft?.proof && (
    <GiveSheet
      rows={draft.rows}
      gaveToday={gave}
      onGive={give}
      onTaken={() => setGave(true)}
      onEdit={(more) => {
        setTip(more);
        setAsking(false);
        setStage('edit');
      }}
      onKeep={onClose}
    />
  );

  return (
    <div ref={root} tabIndex={-1} className="court mk-layer" data-mood="dusk" role="dialog" aria-modal="true" aria-label={stage === 'walk' ? 'ลานจากเพื่อนร่วมทาง' : stage === 'mine' ? 'ลานที่คุณให้ไป' : 'จัดลานให้เพื่อน'}>
      {stage === 'templates' && (
        <Templates
          tier={tier}
          day={day}
          onClose={draft ? () => setStage('edit') : onClose}
          onPick={(rows, veil) => {
            keep({ rows: [...rows], veil, proof: null });
            setStage('edit');
          }}
        />
      )}
      {stage === 'edit' && draft && (
        <Editor
          rows={draft.rows}
          veil={draft.veil}
          helper={mine.length === 0}
          more={more}
          onMore={setMore}
          proof={draft.proof}
          day={day}
          tier={tier}
          sound={sound}
          covered={asking}
          tip={tip}
          onChange={(rows, veil) => {
            setTip(null);
            keep({ rows, veil, proof: null });
          }}
          onTry={(found) => {
            setAnswer(found);
            setStage('try');
          }}
          onGive={() => setAsking(true)}
          onTemplates={() => setStage('templates')}
          onClose={onClose}
        />
      )}
      {stage === 'edit' && asking && ready}
      {stage === 'try' && trial && (
        <PlayCourt
          level={trial}
          title="ลองเดินลานของคุณ"
          intro="เดินให้โคมติดครบทุกดวง แล้วเข้าซุ้ม"
          trial
          tier={tier}
          sound={sound}
          largeText={largeText}
          closeLabel="กลับไปจัดลาน"
          onClose={() => setStage('edit')}
          sheet={(f) =>
            f.result.light === 3 ? (
              <Proven play={f.play} onProof={(proof) => draft && keep({ ...draft, proof })}>
                {ready}
              </Proven>
            ) : (
              <Sheet title="ใกล้แล้ว" text={`${leftText(f)} เดินให้ครบก่อน เพื่อนจะได้เดินได้แน่`}>
                <GoldButton onClick={f.resume}>กลับไปเดินต่อ</GoldButton>
                <button type="button" className="cs-btn cs-btn-quiet" onClick={() => setStage('edit')}>
                  กลับไปจัดลาน
                </button>
              </Sheet>
            )
          }
        />
      )}
      {stage === 'given' && (
        <>
          <Head title="จัดลานให้เพื่อน" onClose={onClose} closeLabel="กลับหน้าลานแสง" />
          <div className="mk-rest">
            <Lamp />
            <h2>ให้ลานแล้ว</h2>
            <p>ขอบคุณที่เตรียมทางให้เพื่อนเดิน</p>
            <p>ลานนี้จะอยู่ที่หน้าลานแสง กลับมาดูได้ว่ามีใครเดินแล้วกี่คน และมีดอกไม้ฝากไว้ไหม</p>
            {(share?.waiting ?? 0) > 0 && (
              <GoldButton onClick={() => setStage('walk')}>
                เดินลานของเพื่อน <ArrowRight aria-hidden="true" />
              </GoldButton>
            )}
            <button type="button" className="cs-btn cs-btn-quiet" onClick={onClose}>
              กลับหน้าลานแสง
            </button>
          </div>
        </>
      )}
      {stage === 'walk' && (
        <Walks
          volunteerId={volunteerId}
          labDay={labDay}
          tier={tier}
          sound={sound}
          largeText={largeText}
          onClose={onClose}
          onWaiting={onWaiting}
          onMake={gave ? null : () => setStage(draft ? 'edit' : 'templates')}
        />
      )}
      {stage === 'mine' && (look ? <Look court={look} tier={tier} onBack={() => setLook(null)} /> : <Mine courts={mine} tier={tier} onOpen={setLook} onClose={onClose} />)}
    </div>
  );
}

const leftText = (f: Finish): string =>
  [f.lampsLeft > 0 && `โคมอีก ${f.lampsLeft} ดวง`, f.friendsLeft > 0 && `เพื่อนอีก ${f.friendsLeft} คน`, f.tablesLeft > 0 && `โต๊ะอีก ${f.tablesLeft} โต๊ะ`].filter(Boolean).join(' ');

function Head({ title, onClose, closeLabel }: { title: string; onClose: () => void; closeLabel: string }) {
  return (
    <header className="cs-head">
      <button type="button" className="cs-icon-btn" onClick={onClose} aria-label={closeLabel}>
        <X aria-hidden="true" />
      </button>
      <h1 className="cs-title">
        <span className="cs-title-name">{title}</span>
      </h1>
    </header>
  );
}

const Lamp = () => <img src="/assets/game/lamp-stand-lit.webp" alt="" width={82} height={167} className="mk-rest-lamp" />;

function GoldButton({ onClick, busy = false, children }: { onClick: () => void; busy?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <button ref={ref} type="button" className="cs-btn cs-btn-gold" aria-busy={busy || undefined} onClick={busy ? undefined : onClick}>
      {busy && <Loader2 aria-hidden="true" className="cs-spin" />}
      {children}
    </button>
  );
}

function Sheet({ title, text, note, error, children }: { title: string; text: string; note?: string; error?: string; children: ReactNode }) {
  return (
    <section role="dialog" aria-label={title} className="cs-sheet mk-sheet">
      <div className="cs-sheet-scroll">
        <h2 className="cs-result-title">{title}</h2>
        <p>{text}</p>
        {note && <p className="mk-nudge">{note}</p>}
        {error && (
          <p role="alert" className="mk-error">
            {error}
          </p>
        )}
      </div>
      <div className="cs-sheet-actions">{children}</div>
    </section>
  );
}

function Templates({ tier, day, onPick, onClose }: { tier: RankTierKey; day: number; onPick: (rows: readonly string[], veil: boolean) => void; onClose: () => void }) {
  return (
    <>
      <Head title="เลือกลานตั้งต้น" onClose={onClose} closeLabel="กลับ" />
      <div className="mk-pick">
        <p>จัดไว้ให้เกือบเสร็จแล้ว วางโคมเพิ่มดวงเดียวก็ลองเดินได้</p>
        <ul>
          {templatesOn(day).map((t) => (
            <li key={t.name}>
              <button type="button" onClick={() => onPick(t.rows, t.veil ?? false)}>
                <MiniCourt rows={t.rows} veil={t.veil} tier={tier} cell={26} />
                {t.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** เก็บทางที่คนจัดเดินได้ไว้กับร่าง แล้วจึงถามว่าจะให้เลยไหม */
function Proven({ play, onProof, children }: { play: PlayInput; onProof: (play: PlayInput) => void; children: ReactNode }) {
  useEffect(() => onProof(play), [play]);
  return children;
}

interface GiveSheetProps {
  rows: readonly string[];
  gaveToday: boolean;
  onGive: () => Promise<void>;
  /** เซิร์ฟเวอร์บอกว่าวันนี้ให้ไปแล้ว (เช่นให้จากอีกเครื่อง) */
  onTaken: () => void;
  /** กลับไปจัดต่อ พร้อมของที่ชวนเติม (null = จัดเอง) */
  onEdit: (tip: Advice | null) => void;
  onKeep: () => void;
}

const MORE: Partial<Record<Advice['ch'], { why: string; label: string }>> = {
  F: { why: 'ถ้าอยากให้คิดทางเพิ่มอีกนิด วางเพื่อนบนลานอีกหนึ่งคนได้', label: 'วางเพื่อนเพิ่มหนึ่งคน' },
  '#': { why: 'ถ้าอยากให้คิดทางเพิ่มอีกนิด วางสวนกั้นทางเดิมอีกหนึ่งช่องได้', label: 'วางสวนเพิ่มหนึ่งช่อง' },
  L: { why: 'ถ้าอยากให้คิดทางเพิ่มอีกนิด วางโคมอีกหนึ่งดวงได้', label: 'วางโคมเพิ่มหนึ่งดวง' },
};

function GiveSheet({ rows, gaveToday, onGive, onTaken, onEdit, onKeep }: GiveSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tip = useMemo(() => (gaveToday ? null : enrich(rows, within(TIP_MS))), [rows, gaveToday]);
  const more = tip && MORE[tip.ch];
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await onGive();
    } catch (e) {
      if (e instanceof ShareError && e.status === 409) onTaken();
      else setError(e instanceof ShareError ? e.message : 'ยังส่งไม่ได้ ลองอีกครั้งนะ');
      setBusy(false);
    }
  };
  const edit = (label: string, add: Advice | null = null) => (
    <button type="button" className="cs-btn cs-btn-quiet" onClick={() => onEdit(add)}>
      {label}
    </button>
  );
  if (gaveToday) {
    return (
      <Sheet title="ลานนี้พร้อมแล้ว" text="วันนี้ให้ลานไปแล้ว ลานนี้เก็บไว้ในเครื่อง พรุ่งนี้ค่อยให้เพื่อนได้">
        <GoldButton onClick={onKeep}>เก็บไว้ให้พรุ่งนี้</GoldButton>
        {edit('จัดต่ออีกนิด')}
      </Sheet>
    );
  }
  return (
    <Sheet title="เดินได้ครบแล้ว" text={`ให้เพื่อนได้วันละหนึ่งลาน เพื่อนจะเห็นว่าเป็นลานจากเพื่อนร่วมทาง ${whole('ไม่เห็นชื่อคุณ')}`} note={more?.why} error={error}>
      <GoldButton onClick={send} busy={busy}>
        ให้ลานนี้กับเพื่อน
      </GoldButton>
      {more ? edit(more.label, tip) : edit('จัดต่ออีกนิด')}
    </Sheet>
  );
}

interface WalksProps {
  volunteerId: string;
  labDay?: number;
  tier: RankTierKey;
  sound: CourtSound;
  largeText: boolean;
  onClose: () => void;
  onWaiting: (left: number) => void;
  /** null = วันนี้ให้ลานไปแล้ว */
  onMake: (() => void) | null;
}

function Walks({ volunteerId, labDay, tier, sound, largeText, onClose, onWaiting, onMake }: WalksProps) {
  const [courts, setCourts] = useState<FriendCourtData[] | null>(null);
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  const [at, setAt] = useState(0);
  const [skipping, setSkipping] = useState(false);

  useEffect(() => {
    let gone = false;
    setError('');
    // ส่งผลที่ค้างก่อน ลานที่เดินไปแล้วจะได้ไม่กลับมาอีก
    void sendWalks(volunteerId)
      .then(() => drawCourts(volunteerId, labDay))
      .then((list) => !gone && setCourts(list))
      .catch((e: unknown) => !gone && setError(e instanceof ShareError ? e.message : 'ยังเปิดลานไม่ได้ ลองอีกครั้งนะ'));
    return () => {
      gone = true;
    };
  }, [volunteerId, labDay, tries]);

  const court = courts?.[at];
  const level = useMemo(() => (court ? toLevel(`f-${court.id}`, court.rows, court.petals, court.solution, court.veil) : null), [court]);
  const last = !!courts && at >= courts.length - 1;
  // เดินถึงซุ้มหรือข้ามแล้ว ลานนี้ไม่รออีก ตัวเลขที่หน้าลานแสงเปลี่ยนทันทีแม้เน็ตช้า
  const settle = () => onWaiting(courts ? courts.length - at - 1 : 0);
  const onward = () => {
    setSkipping(false);
    setAt((n) => n + 1);
  };

  if (court && level) {
    return (
      <>
        <PlayCourt
          key={court.id}
          level={level}
          title="ลานจากเพื่อนร่วมทาง"
          intro="เพื่อนเตรียมลานนี้ไว้ให้คุณ"
          trial={false}
          tier={tier}
          sound={sound}
          largeText={largeText}
          closeLabel="กลับหน้าลานแสง"
          onClose={onClose}
          action={{ label: 'ข้าม', onPress: () => setSkipping(true) }}
          covered={skipping}
          sheet={(f) => <Thanks volunteerId={volunteerId} courtId={court.id} finish={f} nextLabel={last ? 'เสร็จแล้ว' : 'ลานต่อไป'} onWalked={settle} onNext={onward} />}
        />
        {skipping && (
          <Sheet title="ข้ามลานนี้ไหม" text="ข้ามได้เสมอ ลานที่ข้ามแล้วจะไม่กลับมาอีก">
            <GoldButton onClick={() => setSkipping(false)}>เดินลานนี้ต่อ</GoldButton>
            <button
              type="button"
              className="cs-btn cs-btn-quiet"
              onClick={() => {
                // ส่งไม่ถึงก็ไม่เป็นไร ลานนี้แค่กลับมาให้เลือกใหม่
                settle();
                void skipCourt(volunteerId, court.id).catch(() => undefined);
                onward();
              }}
            >
              ข้ามลานนี้
            </button>
          </Sheet>
        )}
      </>
    );
  }

  const done = !!courts && courts.length > 0;
  return (
    <>
      <Head title="ลานจากเพื่อนร่วมทาง" onClose={onClose} closeLabel="กลับหน้าลานแสง" />
      <div className="mk-rest" role={courts || error ? undefined : 'status'}>
        <Lamp />
        {error ? (
          <>
            <p role="alert">{error}</p>
            <GoldButton onClick={() => setTries((n) => n + 1)}>ลองอีกครั้ง</GoldButton>
          </>
        ) : !courts ? (
          <p>กำลังเปิดลาน</p>
        ) : (
          <>
            <h2>{done ? 'ครบแล้วสำหรับวันนี้' : 'ตอนนี้ยังไม่มีลานให้เดิน'}</h2>
            <p>{onMake ? 'อยากเตรียมทางให้เพื่อนบ้างไหม' : done ? 'คนจัดจะเห็นว่ามีเพื่อนมาเดินลานของเขาแล้ว' : 'ทุกลานที่นี่มีเพื่อนจัดเอง มีลานใหม่เมื่อไรจะขึ้นที่หน้าลานแสง'}</p>
            {onMake && <GoldButton onClick={onMake}>จัดลานให้เพื่อน</GoldButton>}
            <button type="button" className="cs-btn cs-btn-quiet" onClick={onClose}>
              กลับหน้าลานแสง
            </button>
          </>
        )}
      </div>
    </>
  );
}

interface ThanksProps {
  volunteerId: string;
  courtId: string;
  finish: Finish;
  nextLabel: string;
  onWalked: () => void;
  onNext: () => void;
}

/** ถึงซุ้มของลานเพื่อนแล้ว: บันทึกว่าเดินแล้วทันที สาธุได้หนึ่งครั้ง แล้วฝากดอกไม้ได้หนึ่งดอก */
function Thanks({ volunteerId, courtId, finish, nextLabel, onWalked, onNext }: ThanksProps) {
  const [said, setSaid] = useState(false);
  const [flower, setFlower] = useState<Flower | null>(null);
  const { play, result } = finish;
  const send = (sadhu: boolean, left?: Flower) => {
    keepWalk({ volunteerId, courtId, play, sadhu, flower: left });
    void sendWalks(volunteerId);
  };
  useEffect(() => {
    onWalked();
    send(false);
  }, []);
  if (said && !flower) {
    return (
      <Sheet title="ฝากดอกไม้ไว้ไหม" text="คนจัดจะเห็นดอกไม้บนลานของเขา ไม่เห็นว่าใครฝาก">
        <div className="mk-flowers" role="group" aria-label="เลือกดอกไม้หนึ่งดอก">
          {FLOWERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFlower(f);
                send(true, f);
              }}
            >
              <FlowerArt kind={f} />
              {FLOWER_NAME[f]}
            </button>
          ))}
        </div>
        <button type="button" className="cs-btn cs-btn-quiet" onClick={onNext}>
          {nextLabel}
        </button>
      </Sheet>
    );
  }
  if (flower) {
    return (
      <Sheet title="ฝากไว้แล้ว" text="ขอบคุณที่เดินลานนี้">
        <p className="mk-said" role="status">
          <FlowerArt kind={flower} /> {FLOWER_NAME[flower]}และสาธุ จะไปถึงคนจัดลาน
        </p>
        <GoldButton onClick={onNext}>{nextLabel}</GoldButton>
      </Sheet>
    );
  }
  return (
    <Sheet
      title={result.light === 3 ? 'สว่างทั้งลาน' : 'ถึงซุ้มแล้ว'}
      text={result.light === 3 ? 'มีเพื่อนเตรียมทางนี้ไว้ให้คุณ' : `${leftText(finish)} กลับไปเดินต่อได้ หรือพอแค่นี้ก็ได้`}
    >
      <GoldButton
        onClick={() => {
          setSaid(true);
          send(true);
        }}
      >
        สาธุ อนุโมทนา
      </GoldButton>
      <div className="cs-btn-pair" data-one={result.light === 3 || undefined}>
        {result.light < 3 && (
          <button type="button" className="cs-btn cs-btn-quiet" onClick={finish.resume}>
            กลับไปเดินต่อ
          </button>
        )}
        <button type="button" className="cs-btn cs-btn-quiet" onClick={onNext}>
          {nextLabel}
        </button>
      </div>
    </Sheet>
  );
}

/* ---------- ลานที่ให้ไป ---------- */

const isNew = (c: GivenCourt) => c.fresh.walks + c.fresh.sadhus + c.fresh.flowers > 0;

function Counts({ court }: { court: GivenCourt }) {
  const flowers = flowerTotal(court.flowers);
  return (
    <span className="mk-counts">
      {court.walks === 0 ? (
        'รอเพื่อนมาเดิน'
      ) : (
        <>
          <span>เดิน {court.walks}</span> <span>สาธุ {court.sadhus}</span> {flowers > 0 && <span>ดอกไม้ {flowers}</span>}
        </>
      )}
    </span>
  );
}

function Mine({ courts, tier, onOpen, onClose }: { courts: readonly GivenCourt[]; tier: RankTierKey; onOpen: (c: GivenCourt) => void; onClose: () => void }) {
  return (
    <>
      <Head title="ลานที่คุณให้ไป" onClose={onClose} closeLabel="กลับหน้าลานแสง" />
      <div className="mk-pick mk-mine">
        <p>แตะลานเพื่อดูดอกไม้และทางที่เพื่อนเดิน</p>
        <ul>
          {courts.map((c) => (
            <li key={c.receipt}>
              <button type="button" onClick={() => onOpen(c)}>
                <MiniCourt rows={c.rows} veil={c.veil} flowers={c.flowers} tier={tier} cell={26} />
                <Counts court={c} />
                {isNew(c) && <span className="mk-new">ใหม่</span>}
              </button>
            </li>
          ))}
        </ul>
        <p className="mk-small">ดูได้จากเครื่องที่ใช้จัดลาน คนอื่นไม่รู้ว่าลานไหนเป็นของคุณ</p>
      </div>
    </>
  );
}

/** ลานเดียวเต็มจอ: ดอกไม้ที่เพื่อนฝาก และแสงบนทางที่เดินกันบ่อย (ไม่บอกว่าใคร ไม่บอกเป็นรายคน) */
function Look({ court, tier, onBack }: { court: GivenCourt; tier: RankTierKey; onBack: () => void }) {
  const kinds = FLOWERS.filter((f) => court.flowers[f] > 0);
  const { walks, sadhus } = court.fresh;
  return (
    <>
      <header className="cs-head">
        <button type="button" className="cs-icon-btn" autoFocus onClick={onBack} aria-label="กลับไปดูลานทั้งหมด">
          <ArrowLeft aria-hidden="true" />
        </button>
        <h1 className="cs-title">
          <span className="cs-title-name">{court.today ? 'ลานที่ให้วันนี้' : 'ลานที่คุณให้ไป'}</span>
        </h1>
      </header>
      <div className="mk-look">
        <MiniCourt rows={court.rows} flowers={court.flowers} glow={court.glow} tier={tier} cell="var(--look)" />
        <h2>{court.walks > 0 ? `เพื่อนเดินแล้ว ${court.walks} คน สาธุ ${court.sadhus}` : 'รอเพื่อนมาเดิน'}</h2>
        {walks + sadhus > 0 && (
          <p className="mk-since">
            ครั้งนี้เพิ่มมา {[walks > 0 && `เดิน ${walks} คน`, sadhus > 0 && `สาธุ ${sadhus}`].filter(Boolean).join(' ')}
          </p>
        )}
        {kinds.length > 0 && (
          <ul className="mk-bunch" aria-label="ดอกไม้ที่เพื่อนฝากไว้">
            {kinds.map((f) => (
              <li key={f}>
                <FlowerArt kind={f} /> {FLOWER_NAME[f]} {court.flowers[f]}
              </li>
            ))}
          </ul>
        )}
        {court.hidden ? (
          <p>ทีมงานพักลานนี้ไว้ เพื่อนใหม่จึงยังไม่ได้รับลานนี้</p>
        ) : court.glow?.some(Boolean) ? (
          <p>
            <Footprints aria-hidden="true" /> ช่องที่เรืองแสงคือทางที่เพื่อนเดินบ่อย
          </p>
        ) : (
          court.walks < GLOW_FROM && <p>เมื่อเดินครบ {GLOW_FROM} คน จะเห็นทางที่เพื่อนเดินบ่อย</p>
        )}
      </div>
    </>
  );
}
