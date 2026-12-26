/* Hallmark · pre-emit critique: P5 H5 E4 S5 R5 V4 */
/** ความดีหนึ่งข้อที่คำชวนพาไป: อ่านประโยคเดียว แล้วตั้งใจไว้ หรือบอกว่าทำแล้ว คำสัญญานี้เจ้าตัวเป็นคนรักษาเอง */
import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import type { DailyMissionNode } from '../types';
import { dayDef } from './content/days';
import './court.css';
import './screen/screen.css';
import { HoldDone } from './screen/HoldDone';
import { missionName, whole } from './screen/words';

interface DeedSheetProps {
  day: number;
  mission: DailyMissionNode;
  /** ตั้งใจข้อนี้ไว้แล้ว */
  promised: boolean;
  onPromise: () => void;
  /** บันทึกภารกิจ ไม่สำเร็จให้ throw ข้อความที่อ่านให้คนฟังได้ */
  onDone: () => Promise<void>;
  onAll: () => void;
  onClose: () => void;
}

export function DeedSheet({ day, mission, promised, onPromise, onDone, onAll, onClose }: DeedSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const def = dayDef(day);
  const done = mission.status === 'completed';
  const name = whole(missionName(mission.title));

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onDone();
    } catch (err) {
      setError(err instanceof Error && !(err instanceof TypeError) ? err.message : 'ยังบันทึกไม่ได้ ลองอีกครั้งเมื่อมีเน็ตนะ');
      setBusy(false);
    }
  };

  const tell = (gold: boolean) => <HoldDone gold={gold} busy={busy} onDone={() => void finish()} />;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="deed-title" className="court cs-deed-page" data-mood={def.mood}>
      <header className="cs-deed-head">
        <p>ส่งแสงออกนอกจอ</p>
        <button type="button" className="cs-icon-btn" onClick={onClose} aria-label="กลับไปลานแสง">
          <X aria-hidden="true" />
        </button>
      </header>

      <div className="cs-deed-body">
        <img src="/assets/game/lamp-stand-lit.webp" alt="" width={204} height={416} className="cs-deed-lamp" draggable={false} />
        <h1 id="deed-title">{whole(def.deed)}</h1>
        <p className="cs-deed-mission">
          ภารกิจวันที่ {day}: {name}
          <span>{mission.meritPoints} ดวงบุญ</span>
        </p>
        <p className="cs-deed-vow">
          {done
            ? 'ข้อนี้ทำแล้ว เส้นทองติดอยู่บนภาพของคุณ'
            : promised
              ? 'ตั้งใจไว้แล้ว ทำเสร็จเมื่อไรค่อยกลับมาบอก'
              : 'ไม่มีใครตรวจ\nเป็นสัญญาที่ให้ไว้กับตัวเอง'}
        </p>
      </div>

      <div className="cs-sheet-actions cs-deed-actions">
        <p role="alert" className="cs-deed-error">
          {error}
        </p>
        {done ? (
          <button type="button" className="cs-btn cs-btn-gold" onClick={onClose}>
            กลับไปลานแสง
          </button>
        ) : promised ? (
          <>
            {tell(true)}
            <button type="button" className="cs-btn cs-btn-quiet" disabled={busy} onClick={onClose}>
              ยังก่อน
            </button>
          </>
        ) : (
          <>
            <button type="button" className="cs-btn cs-btn-gold" disabled={busy} onClick={onPromise}>
              ฉันจะไปทำข้อนี้
            </button>
            {tell(false)}
          </>
        )}
        <button type="button" className="cs-deed-all" disabled={busy} onClick={onAll}>
          ดูภารกิจทั้งหมดของวันนี้ <ChevronRight aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

interface PledgeStripProps {
  deed: string;
  onDone: () => Promise<void>;
  onLater: () => void;
}

/** ถามเบา ๆ บนหน้าลานแสง หลังตั้งใจไว้สักพัก: ไม่นับวัน ไม่ทวง */
export function PledgeStrip({ deed, onDone, onLater }: PledgeStripProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <section className="court cs-pledge" aria-label="ความดีที่ตั้งใจไว้">
      <p>
        ตั้งใจไว้ว่า: <strong>{whole(deed)}</strong> ทำแล้วไหม
      </p>
      {error && <p role="alert" className="cs-deed-error">{error}</p>}
      <div>
        <HoldDone
          gold
          busy={busy}
          onDone={() => {
            setBusy(true);
            setError('');
            onDone().catch((err: unknown) => {
              setError(err instanceof Error && !(err instanceof TypeError) ? err.message : 'ยังบันทึกไม่ได้ ลองอีกครั้งเมื่อมีเน็ตนะ');
              setBusy(false);
            });
          }}
        />
        <button type="button" className="cs-btn cs-btn-quiet" disabled={busy} onClick={onLater}>
          ยังก่อน
        </button>
      </div>
    </section>
  );
}
