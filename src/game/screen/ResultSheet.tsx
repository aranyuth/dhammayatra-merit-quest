/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V4 */
import { useEffect, useRef, useState } from 'react';
import { Check, Footprints, Leaf, Loader2, RefreshCw, RotateCcw, Undo2 } from 'lucide-react';
import { MeritStar } from '../../components/MeritStar';
import type { LevelDef, PlayGoals, PlayResult } from '../types';
import { leafKnown, markLeafKnown } from './coach';
import { ButterflyIcon, LampIcon, SparkIcon } from './icons';
import { reasonsOf } from './reasons';
import { whole } from './words';

/** sent = เคยรอส่ง (queued) แล้วเซิร์ฟเวอร์รับแล้ว */
export type SaveState = 'idle' | 'saving' | 'saved' | 'queued' | 'sent' | 'error' | 'old';

const HEADLINE = { 1: 'ถึงซุ้มแล้ว', 2: 'เกือบสว่างทั้งลาน', 3: 'สว่างทั้งลาน' } as const;

interface ResultSheetProps {
  level: LevelDef;
  goals: PlayGoals;
  result: PlayResult;
  first: boolean;
  /** ก้าวเบา: ได้แล้ว ยังมีทางที่เบากว่า หรือลานนี้ไม่มี */
  step: 'done' | 'more' | null;
  /** จำนวนกลีบที่ต้องเหลือที่ซุ้มจึงจะได้ก้าวเบา */
  keep: number;
  /** แสงที่เคยได้มากที่สุดของลานนี้ */
  best: number;
  save: SaveState;
  earned: number;
  sparkNew: boolean;
  /** ลานแรกของวันที่ 1: บอกครั้งเดียวว่าแสงจิ๋วหาอย่างไร */
  sparkTip: boolean;
  /** โจทย์แถมของลานนี้ (เฉพาะรอบที่ได้ 3 แสง) */
  side: { text: string; done: boolean } | null;
  nextLabel: string;
  /** ลานเดินเล่น: เดินลานแบบนี้ไปแล้วเท่าไร */
  walk: { name: string; walked: number; total: number } | null;
  /** ทางเลือกที่สอง อยู่ข้างปุ่มเล่นใหม่เสมอ */
  also?: { label: string; go: () => void };
  onNext: () => void;
  onSpark: () => void;
  onBack: () => void;
  onReplay: () => void;
  onRetry: () => void;
}

export function ResultSheet(props: ResultSheetProps) {
  const { level, goals, result, first, step, keep, best, save, earned, sparkNew, sparkTip, side, walk, nextLabel, also } = props;
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus({ preventScroll: true }), []);

  const lightFoot = step === 'done';
  const light = Math.max(1, result.light) as 1 | 2 | 3;
  const [leafNew] = useState(() => lightFoot && !leafKnown());
  useEffect(() => {
    if (lightFoot) markLeafKnown();
  }, [lightFoot]);
  // ได้ครบแล้วไม่มีอะไรให้ต่อ จึงเหลือที่ให้ทางเลือกที่สองคู่กับเล่นใหม่
  const back = !also || light < 3;
  const invite = !first && side && !side.done && !sparkTip ? side : null;
  // บอกตัวเลขให้รู้ว่าก้าวเบาคืออะไร เป็นแค่บรรทัดบอก ปุ่มชวนยังมีข้อเดียวคือโจทย์ผีเสื้อ
  const lighter = step === 'more' && !sparkTip && !sparkNew;
  const title = first ? 'แสงแรกของคุณ' : HEADLINE[light];

  return (
    <section role="dialog" aria-labelledby="cs-result-title" className="cs-sheet cs-result" data-light={light}>
      <div className="cs-sheet-scroll">
        <div className="cs-result-head">
          <h2 id="cs-result-title" className="cs-result-title">
            {title}
          </h2>
          {!first && (
            <span role="status">
              {save === 'saving' && (
                <span className="cs-note">
                  <Loader2 aria-hidden="true" className="cs-spin" />
                  กำลังเก็บแสง
                </span>
              )}
              {(save === 'saved' || save === 'sent') && earned > 0 && (
                <span className="cs-note cs-note-merit">
                  <MeritStar label="" />+{earned} ดวงบุญ
                </span>
              )}
            </span>
          )}
        </div>
        <ul className="cs-lights" aria-label={`ได้ ${light} แสง จาก 3 แสง`}>
          {reasonsOf(level, goals, result).map((r, i) => (
            <li key={i} className="cs-light" data-won={r.won || undefined} data-lights={r.lights} style={{ '--i': i } as React.CSSProperties}>
              <span className="cs-light-pair">
                {Array.from({ length: r.lights }, (_, n) => (
                  <span key={n} className="cs-light-art">
                    <LampIcon lit={false} />
                    {r.won && <LampIcon lit className="cs-light-on" />}
                    {r.won && !first && (
                      <span className="cs-light-check">
                        <Check aria-hidden="true" strokeWidth={4} />
                      </span>
                    )}
                  </span>
                ))}
              </span>
              {!first && (
                <span className="cs-light-text">
                  {r.text}
                  <span className="sr-only">{r.won ? ' ได้แล้ว' : ' ยังรออยู่'}</span>
                </span>
              )}
            </li>
          ))}
        </ul>

        {!first && (
          <div className="cs-notes" role="status">
            {save === 'queued' && <span className="cs-note">เก็บไว้ในเครื่องแล้ว จะส่งให้เอง</span>}
            {save === 'sent' && (
              <span className="cs-note cs-note-leaf">
                <Check aria-hidden="true" />
                ส่งแล้ว
              </span>
            )}
            {save === 'error' && (
              <button type="button" className="cs-note cs-note-btn" onClick={props.onRetry}>
                <RefreshCw aria-hidden="true" />
                ยังบันทึกไม่ได้ แตะเพื่อลองอีกครั้ง
              </button>
            )}
            {save === 'old' && (
              <button type="button" className="cs-note cs-note-btn" onClick={() => window.location.reload()}>
                <RefreshCw aria-hidden="true" />
                ลานนี้ปรับใหม่แล้ว แตะเพื่อโหลดเกมล่าสุด
              </button>
            )}
            {lightFoot && (
              <span className="cs-note cs-note-leaf">
                <Leaf aria-hidden="true" />
                ก้าวเบา{leafNew && ' ใช้กลีบน้อยที่สุดแล้ว'}
              </span>
            )}
            {lighter && (
              <span className="cs-note">
                <Leaf aria-hidden="true" />
                <span>{whole(`เหลือ ${keep} กลีบที่ซุ้ม จะได้ก้าวเบา`)}</span>
              </span>
            )}
            {sparkNew && (
              <button type="button" className="cs-note cs-spark-found" onClick={props.onSpark}>
                <SparkIcon />
                พบแสงจิ๋ว <span className="cs-spark-read">อ่านคำสอน</span>
              </button>
            )}
            {sparkTip && (
              <span className="cs-note cs-note-tip">
                <SparkIcon />
                <span>ในลานมีแสงจิ๋วซ่อนอยู่ หยุดนิ่งตรงไหนก็ได้เพื่อฟังหา</span>
              </span>
            )}
            {side?.done && (
              <span className="cs-note cs-note-leaf">
                <ButterflyIcon />
                ทำโจทย์ผีเสื้อได้แล้ว
              </span>
            )}
            {walk && (
              <span className="cs-note cs-note-walk">
                <Footprints aria-hidden="true" />
                <span>
                  {whole(`ลานแบบ${walk.name} เดินแล้ว ${walk.walked} จาก ${walk.total}`)}
                </span>
              </span>
            )}
            {best > light && <span className="cs-note">{best} แสงที่เคยได้ ยังอยู่ครบ</span>}
          </div>
        )}

      </div>

      <div className="cs-sheet-actions">
        <button ref={primary} type="button" className="cs-btn cs-btn-gold" onClick={props.onNext}>
          {nextLabel}
        </button>
        {invite && (
          <button type="button" className="cs-btn cs-btn-quiet cs-side-btn" onClick={props.onReplay}>
            <ButterflyIcon />
            <span>
              <small>เล่นอีกรอบกับโจทย์ผีเสื้อ</small> {whole(invite.text)}
            </span>
          </button>
        )}
        {also && back && (
          <button type="button" className="cs-btn cs-btn-quiet" onClick={also.go}>
            {also.label}
          </button>
        )}
        {!first && (
          <div className="cs-btn-pair">
            {back ? (
              <button type="button" className="cs-btn cs-btn-quiet" onClick={props.onBack}>
                <Undo2 aria-hidden="true" />
                กลับไปต่อลานนี้
              </button>
            ) : (
              <button type="button" className="cs-btn cs-btn-quiet" onClick={also!.go}>
                {also!.label}
              </button>
            )}
            <button type="button" className="cs-btn cs-btn-quiet" onClick={props.onReplay}>
              <RotateCcw aria-hidden="true" />
              เล่นใหม่
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
