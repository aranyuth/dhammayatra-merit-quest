/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V4 */
/** ช่อง "จัดลานให้เพื่อน" ในหน้าลานแสง: หัวข้อ สถานะหนึ่งบรรทัด และทางเข้าไม่เกินสองปุ่ม */
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { RankTierKey } from '../../types';
import type { CourtSound } from '../contracts';
import { CourtBoundary } from '../CourtBoundary';
import type { CourtState } from '../progress';
import '../court.css';
import './make.css';
import { fetchGiven, fetchShare, readMakeDraft, sendWalks, unsentWalks, type GivenCourt, type ShareState } from './api';
import { MAKE_FROM_DAY } from './court';
import type { MakerLayerProps, MakerStart } from './MakerLayer';

const GivenStrip = lazy(() => import('./GivenStrip').then((m) => ({ default: m.GivenStrip })));
const load = () => import('./MakerLayer').then((m) => ({ default: m.MakerLayer }));

export interface MakerSectionProps {
  state: Pick<CourtState, 'openThrough' | 'lab'>;
  volunteerId: string;
  largeText: boolean;
  sound: CourtSound;
  /** น้องหมีบนลานใส่ชุดตามยศ ไม่ส่งมา = ชุดเริ่มต้น */
  tier?: RankTierKey;
  /** ข่าวใหม่ขึ้นนอกช่องนี้แล้ว (MakerNews) ไม่ต้องบอกซ้ำ */
  hideGiven?: boolean;
}

const isFresh = (c: GivenCourt) => c.fresh.sadhus + c.fresh.flowers + c.fresh.walks > 0;

/** ลานที่ให้ไปมีสาธุ ดอกไม้ หรือคนเดินใหม่: การ์ดเดียวนอกช่องพับ กดแล้วเปิดลานของฉัน ไม่มีข่าว = ไม่มีอะไรเลย */
export function MakerNews({ state, volunteerId, largeText, sound, tier = 'bronze', onNews }: MakerSectionProps & { onNews: (shown: boolean) => void }) {
  const day = state.openThrough;
  const open = day >= MAKE_FROM_DAY;
  const [given, setGiven] = useState<GivenCourt[]>([]);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    if (!open) return;
    let here = true;
    // ดูไม่ได้ตอนนี้ก็แค่ยังไม่มีข่าว ช่องข้างล่างมีปุ่มลองใหม่อยู่แล้ว
    fetchGiven(volunteerId).then((courts) => here && setGiven(courts), () => undefined);
    return () => {
      here = false;
    };
  }, [open, volunteerId]);
  const shown = given.some(isFresh);
  useEffect(() => onNews(shown), [onNews, shown]);
  return (
    <>
      {shown && (
        <Suspense fallback={null}>
          <GivenStrip given={given} tier={tier} line onOpen={() => setReading(true)} />
        </Suspense>
      )}
      {reading && (
        <Opened
          start="mine"
          volunteerId={volunteerId}
          day={day}
          labDay={state.lab ? day : undefined}
          share={null}
          given={given}
          onWaiting={() => undefined}
          onSeen={() => undefined}
          tier={tier}
          sound={sound}
          largeText={largeText}
          onClose={() => {
            setReading(false);
            setGiven([]);
          }}
        />
      )}
    </>
  );
}

export function MakerSection({ state, volunteerId, largeText, sound, tier = 'bronze', hideGiven }: MakerSectionProps) {
  const day = state.openThrough;
  const open = day >= MAKE_FROM_DAY;
  const labDay = state.lab ? day : undefined;
  const [share, setShare] = useState<ShareState | null>(null);
  const [given, setGiven] = useState<GivenCourt[]>([]);
  const [failed, setFailed] = useState(false);
  const [start, setStart] = useState<MakerStart | null>(null);
  const turn = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++turn.current;
    setFailed(false);
    try {
      await sendWalks(volunteerId);
      const [next, courts] = await Promise.all([fetchShare(volunteerId, labDay), fetchGiven(volunteerId)]);
      if (mine !== turn.current) return;
      // ลานที่เดินแล้วแต่ผลยังส่งไม่ถึง ไม่นับว่ายังรออยู่
      setShare({ ...next, waiting: Math.max(0, next.waiting - unsentWalks(volunteerId)) });
      setGiven(courts);
    } catch {
      if (mine === turn.current) setFailed(true);
    }
  }, [labDay, volunteerId]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    return () => {
      turn.current += 1;
    };
  }, [open, refresh]);

  if (!open) return null;
  const waiting = share?.waiting ?? 0;
  const gaveToday = given.some((c) => c.today);
  const makeLabel = gaveToday ? 'เตรียมลานพรุ่งนี้' : readMakeDraft(volunteerId) ? 'จัดลานต่อ' : 'จัดลาน';

  return (
    <section className="mk-section" aria-labelledby="mk-title">
      <h3 id="mk-title">จัดลานให้เพื่อน</h3>
      <p role="status">
        {!share
          ? failed ? 'ยังดูลานของเพื่อนไม่ได้ จัดลานไว้ก่อนได้' : '\u00a0'
          : share.paused ? share.paused
          : share.none ? 'ทุกลานที่นี่เพื่อนจัดเอง จึงยังไม่มีให้เดิน เริ่มเป็นคนแรกได้ วางโคมเพิ่มดวงเดียวก็ได้ลานแล้ว'
          : waiting > 0 ? 'เพื่อนเตรียมลานไว้ให้คุณเดิน'
          : given.length > 0 ? 'ขอบคุณที่เตรียมทางให้เพื่อน' : 'เตรียมทางเดินเล็ก ๆ ให้เพื่อนสักลาน'}
      </p>
      {given.length > 0 && !hideGiven && (
        <Suspense fallback={<div className="mk-gave" aria-hidden="true" />}>
          <GivenStrip given={given} tier={tier} onOpen={() => setStart('mine')} />
        </Suspense>
      )}
      <div className="mk-doors">
        {!share?.paused && (
          <button type="button" onClick={() => setStart('make')}>
            {makeLabel}
          </button>
        )}
        {waiting > 0 && (
          <button type="button" onClick={() => setStart('walk')}>
            เดินลานเพื่อน <span className="mk-count">{waiting}</span>
          </button>
        )}
        {failed && !share && (
          <button type="button" onClick={() => void refresh()}>
            ลองอีกครั้ง
          </button>
        )}
      </div>
      {start && (
        <Opened
          start={start}
          volunteerId={volunteerId}
          day={day}
          labDay={labDay}
          share={share}
          given={given}
          onWaiting={(n) => setShare((was) => was && { ...was, waiting: n })}
          onSeen={() => setGiven((was) => was.map((c) => ({ ...c, fresh: { walks: 0, sadhus: 0, flowers: 0 } })))}
          tier={tier}
          sound={sound}
          largeText={largeText}
          onClose={() => {
            setStart(null);
            void refresh();
          }}
        />
      )}
    </section>
  );
}

/** ชั้นเต็มจออยู่นอกแอป: ระหว่างเปิด แอปข้างหลังกดไม่ได้และโปรแกรมอ่านจอไม่อ่าน ปิดแล้วโฟกัสกลับที่ปุ่มเดิม */
function Opened(props: MakerLayerProps) {
  // สร้างใหม่ทุกครั้งที่เปิด โหลดพลาดเพราะเน็ตหลุดจึงลองใหม่ได้
  const [Layer] = useState(() => lazy(load));
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    const app = document.getElementById('root');
    const { overflow } = document.body.style;
    if (app) app.inert = true;
    document.body.style.overflow = 'hidden';
    return () => {
      if (app) app.inert = false;
      document.body.style.overflow = overflow;
      props.sound.ambience(null);
      if (from?.isConnected) from.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <CourtBoundary full label="กลับหน้าลานแสง" onReset={props.onClose}>
      <Suspense
        fallback={
          <div role="status" className="court court-pause court-pause-full">
            <img src="/assets/game/lamp-stand-lit.webp" alt="" width={82} height={167} className="court-pause-lamp" />
            <p>กำลังเปิดลาน</p>
          </div>
        }
      >
        <Layer {...props} />
      </Suspense>
    </CourtBoundary>,
    document.body,
  );
}
