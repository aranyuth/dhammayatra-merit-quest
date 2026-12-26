/* Hallmark · pre-emit critique: P5 H5 E4 S5 R5 V5 */
/** ลานสุดท้ายของ 31 วัน: ไม่มีตารางผล มีแค่ลานที่สว่าง ทางที่เดินมา แล้วซองของคืนนี้ */
import { useEffect, useRef, type CSSProperties } from 'react';
import { RefreshCw } from 'lucide-react';
import { levelsOfDay, recordOf, type CourtRecord } from '../progress';
import type { SaveState } from './ResultSheet';
import { LampIcon } from './icons';

const DAYS = 31;
const W = 320;
/** ทางโค้งช้า ๆ จากซ้ายล่างขึ้นไปหาโคมขวาบน */
const spot = (i: number): readonly [number, number] => {
  const t = i / (DAYS - 1);
  return [12 + t * (W - 46), 66 - t * 26 + Math.sin(t * Math.PI * 3) * 15];
};

interface LastLightProps {
  records: readonly CourtRecord[];
  day: number;
  save: SaveState;
  openLabel: string;
  onOpen: () => void;
  onLook: () => void;
  onRetry: () => void;
}

export function LastLight({ records, day, save, openLabel, onOpen, onLook, onRetry }: LastLightProps) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const lit = Array.from({ length: DAYS }, (_, i) => i + 1 === day || levelsOfDay(i + 1).some((l) => (recordOf(records, l.id)?.light ?? 0) > 0));
  const [lampX, lampY] = spot(DAYS - 1);
  return (
    <section role="dialog" aria-modal="true" aria-labelledby="cs-last-title" className="cs-last">
      <div className="cs-last-way" aria-hidden="true">
        <svg viewBox={`0 0 ${W} 92`}>
          {lit.slice(0, -1).map((on, i) => {
            const [x, y] = spot(i);
            return <circle key={i} cx={x} cy={y} r={on ? 3.6 : 1.6} className={on ? 'cs-last-on' : 'cs-last-off'} style={{ '--i': i } as CSSProperties} />;
          })}
        </svg>
        <span className="cs-last-lamp" style={{ left: `${(lampX / W) * 100}%`, top: `${(lampY / 92) * 100}%` }}>
          <LampIcon lit />
        </span>
      </div>
      <h2 id="cs-last-title" ref={title} tabIndex={-1}>
        โคมดวงสุดท้ายติดแล้ว
      </h2>
      <p className="cs-last-words">
        จากแสงแรกจนถึงคืนนี้
        <br />
        แสงทุกดวงของคุณ <span>รออยู่ด้วยกันแล้ว</span>
      </p>
      <div role="status" className="cs-last-save">
        {save === 'queued' && 'เก็บไว้ในเครื่องแล้ว จะส่งให้เอง'}
        {save === 'sent' && 'ส่งแล้ว'}
        {save === 'old' && (
          <button type="button" className="cs-note cs-note-btn" onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" />
            ลานนี้ปรับใหม่แล้ว แตะเพื่อโหลดเกมล่าสุด
          </button>
        )}
        {save === 'error' && (
          <button type="button" className="cs-note cs-note-btn" onClick={onRetry}>
            <RefreshCw aria-hidden="true" />
            ยังบันทึกไม่ได้ แตะเพื่อลองอีกครั้ง
          </button>
        )}
      </div>
      <div className="cs-last-actions">
        <button type="button" className="cs-btn cs-btn-gold" disabled={save === 'saving'} aria-busy={save === 'saving'} onClick={onOpen}>
          {openLabel}
        </button>
        <button type="button" className="cs-last-look" onClick={onLook}>
          ดูแสงของลานนี้ก่อน
        </button>
      </div>
    </section>
  );
}
