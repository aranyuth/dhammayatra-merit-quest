/* Hallmark · pre-emit critique: P5 H4 E4 S4 R5 V4 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { GuideBear } from '../../components/GuideBear';
import { fetchTeachings, type Teaching } from '../../lib/api';
import type { RankTierKey } from '../../types';
import type { DayDef } from '../types';
import { SparkIcon } from './icons';
import { whole } from './words';

function CardShell({ labelledBy, children, className }: { labelledBy: string; children: ReactNode; className: string }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => box.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true }), []);
  return (
    <div className="cs-veil">
      <section ref={box} role="dialog" aria-modal="true" aria-labelledby={labelledBy} className={`cs-sheet cs-card ${className}`}>
        {children}
      </section>
    </div>
  );
}

let cache: Teaching[] | null = null;

/** แสงจิ๋วที่พบ = คำสอน 1 บท ข้อความและภาพมาจากฐานข้อมูลเดิม ห้ามพิมพ์เนื้อหาซ้ำที่นี่ */
export function SparkCard({ teachingId, closeLabel, onClose }: { teachingId: number; closeLabel: string; onClose: () => void }) {
  const [teaching, setTeaching] = useState<Teaching | null>(() => cache?.find((t) => t.id === teachingId) ?? null);
  const [failed, setFailed] = useState(false);
  const [picture, setPicture] = useState<'loading' | 'shown' | 'failed'>('loading');

  const load = useCallback(() => {
    setFailed(false);
    fetchTeachings()
      .then(({ teachings }) => {
        cache = teachings;
        const found = teachings.find((t) => t.id === teachingId);
        if (found) setTeaching(found);
        else setFailed(true);
      })
      .catch(() => setFailed(true));
  }, [teachingId]);

  useEffect(() => {
    if (!teaching) load();
  }, [teaching, load]);

  return (
    <CardShell labelledBy="cs-spark-title" className="cs-spark-card">
      <h2 id="cs-spark-title" className="cs-card-title">
        <SparkIcon className="cs-spark-icon" />
        แสงจิ๋วของลานนี้
      </h2>
      <div className="cs-sheet-scroll" tabIndex={0} role="group" aria-label="คำสอน">
        {picture !== 'failed' && (
          <picture>
            <source type="image/avif" srcSet={`/teachings/v1/${teachingId}-720.avif`} />
            <img
              src={`/teachings/v1/${teachingId}-720.webp`}
              width={1080}
              height={1504}
              alt=""
              className="cs-teaching-img"
              data-shown={picture === 'shown' || undefined}
              onLoad={() => setPicture('shown')}
              onError={() => setPicture('failed')}
            />
          </picture>
        )}
        {teaching && (
          <article className={picture === 'failed' ? 'cs-teaching' : 'sr-only'}>
            <h3>{teaching.title}</h3>
            <p>{teaching.body}</p>
            <p>พระมงคลเทพมุนี (สด จนฺทสโร) {teaching.taughtOn}</p>
          </article>
        )}
        {picture === 'failed' && !teaching && (
          <div className="cs-teaching" role="status">
            {failed ? (
              <>
                <p>ยังเปิดคำสอนไม่ได้ กลับมาอ่านได้เสมอในสมุดแสงจิ๋ว</p>
                <button
                  type="button"
                  className="cs-btn cs-btn-quiet"
                  onClick={() => {
                    setPicture('loading');
                    load();
                  }}
                >
                  <RefreshCw aria-hidden="true" />
                  ลองอีกครั้ง
                </button>
              </>
            ) : (
              <p>
                <Loader2 aria-hidden="true" className="cs-spin" /> กำลังเปิดคำสอน
              </p>
            )}
          </div>
        )}
      </div>
      <div className="cs-sheet-actions">
        <button type="button" data-first className="cs-btn cs-btn-gold" onClick={onClose}>
          {closeLabel}
        </button>
      </div>
    </CardShell>
  );
}

/** คำชวน "ส่งแสงออกนอกจอ": หนึ่งประโยค หนึ่งปุ่ม ปิดได้ ไม่ทวง */
export function DeedCard({ day, tier, laterLabel, onGo, onLater }: { day: DayDef; tier: RankTierKey; laterLabel: string; onGo: () => void; onLater: () => void }) {
  return (
    <CardShell labelledBy="cs-deed-title" className="cs-deed-card">
      <div className="cs-sheet-scroll">
        <GuideBear pose="wai" tier={tier} height={128} className="cs-deed-bear" />
        <h2 id="cs-deed-title" className="cs-card-title">
          ส่งแสงออกนอกจอ
        </h2>
        <p className="cs-deed-text">{whole(day.deed)}</p>
      </div>
      <div className="cs-sheet-actions">
        <button type="button" data-first className="cs-btn cs-btn-gold" onClick={onGo}>
          ไปทำความดีข้อนี้
        </button>
        <button type="button" className="cs-btn cs-btn-quiet" onClick={onLater}>
          {laterLabel}
        </button>
      </div>
    </CardShell>
  );
}
