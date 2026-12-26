/* Hallmark · pre-emit critique: P4 H5 E4 S4 R5 V4 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, Loader2, RefreshCw, Shuffle, X } from 'lucide-react';
import { fetchTeachings, type Teaching } from '../../lib/api';
import { drawTeaching } from '../../lib/teachingDeck';
import '../court.css';
import './hub.css';
import { CHAPTERS } from '../content/days';
import type { CourtState } from '../progress';
import { bookSlots, type BookSlot } from './model';
import { SparkStar } from './shapes';
import { useBackLayer } from '../useBackLayer';

let cache: Teaching[] | null = null;

/** คำสอนตามเลขบท จาก /api/teachings (โหลดครั้งเดียวต่อการเปิดแอป) null = ไม่โหลด, 0 = โหลดรอไว้ ยังไม่เลือกบท */
export function useTeaching(id: number | null): { teaching: Teaching | null; failed: boolean; retry: () => void; all: Teaching[] | null } {
  const [all, setAll] = useState(cache);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (id === null || all) return;
    let gone = false;
    setFailed(false);
    fetchTeachings()
      .then(({ teachings }) => {
        cache = teachings;
        if (!gone) setAll(teachings);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
    };
  }, [id, all, tries]);
  const teaching = all?.find((t) => t.id === id) ?? null;
  return { teaching, failed: failed || (all !== null && Boolean(id) && !teaching), retry: useCallback(() => setTries((n) => n + 1), []), all };
}

export function TeachingText({ teaching }: { teaching: Teaching }) {
  return (
    <>
      <h3 className="hub-teach-title">{teaching.title}</h3>
      {teaching.body.split(/\r?\n\r?\n/).map((para, i) => (
        <p key={i} className="hub-teach-body">
          {para.split(/\r?\n/).map((line, j) => (
            <span key={j}>{line}</span>
          ))}
        </p>
      ))}
      <p className="hub-teach-by">
        พระมงคลเทพมุนี (สด จนฺทสโร){teaching.taughtOn && <span>{teaching.taughtOn}</span>}
      </p>
    </>
  );
}

/** แผ่นล่าง: โฟกัสเข้ามาข้างใน Tab วนอยู่ในแผ่น Esc หรือปุ่มย้อนกลับปิด ปิดแล้วโฟกัสกลับที่เดิม */
function useSheet(onClose: () => void) {
  useBackLayer(true, onClose);
  const sheet = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const items = [...(sheet.current?.querySelectorAll<HTMLElement>('button') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      items[(at + (e.shiftKey ? items.length - 1 : 1)) % items.length]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      back?.focus({ preventScroll: true });
    };
  }, [onClose]);
  return { sheet, closeRef };
}

const placeOf = (s: BookSlot) => (s.secret ? `ลานลับ ${CHAPTERS[s.chapter - 1].name}` : `วันที่ ${s.day}`);

interface FoundTeachingsProps {
  state: CourtState;
  /** บทที่เพิ่งอ่านจากรายการนี้: กลับมาแล้วอยู่ตรงเดิม */
  last: string | null;
  onOpen: (slot: BookSlot) => void;
  onClose: () => void;
}

/** คำสอนที่ผู้เล่นพบเองแล้ว บทที่ยังไม่พบบอกแค่ว่ามีอยู่ที่วันไหน ไม่บอกชื่อบท */
export function FoundTeachings({ state, last, onOpen, onClose }: FoundTeachingsProps) {
  const slots = bookSlots(state);
  const found = slots.filter((s) => s.found);
  const hidden = slots.filter((s) => !s.found && !s.secret && s.day <= state.openThrough);
  const ahead = slots.length - found.length - hidden.length;
  const { sheet, closeRef } = useSheet(onClose);
  const { failed, retry, all } = useTeaching(found[0]?.teachingId ?? null);
  useEffect(() => {
    if (last) sheet.current?.querySelector<HTMLElement>(`[data-slot="${last}"]`)?.focus();
  }, [last, sheet]);
  return createPortal(
    <div className="hub-veil" onClick={onClose}>
      <div ref={sheet} role="dialog" aria-modal="true" aria-labelledby="hub-found-title" className="court hub-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="hub-sheet-head">
          <h2 id="hub-found-title">
            คำสอนที่พบแล้ว <span className="font-num">{found.length}</span>
          </h2>
          <button ref={closeRef} type="button" className="hub-icon-btn" aria-label="ปิด" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        {failed && (
          <div role="alert" className="hub-found-off">
            <p>ยังเปิดชื่อบทไม่ได้ ตรวจสัญญาณเน็ตแล้วลองอีกครั้ง</p>
            <button type="button" className="hub-ghost-btn" onClick={retry}>
              <RefreshCw aria-hidden="true" /> ลองอีกครั้ง
            </button>
          </div>
        )}
        <ul className="hub-found">
          {found.map((s) => {
            const t = all?.find((x) => x.id === s.teachingId);
            return (
              <li key={s.key}>
                <button type="button" data-slot={s.key} onClick={() => onOpen(s)}>
                  <SparkStar />
                  <span>
                    <strong>{t?.title ?? 'คำสอนหนึ่งบท'}</strong>
                    <small>พระมงคลเทพมุนี (สด จนฺทสโร)</small>
                    {t?.taughtOn && <small>{t.taughtOn}</small>}
                    <small className="hub-found-at">พบที่{placeOf(s)}</small>
                  </span>
                </button>
              </li>
            );
          })}
          {hidden.map((s) => (
            <li key={s.key} className="hub-found-dark">
              <SparkStar />
              <span>ยังซ่อนอยู่ที่{placeOf(s)}</span>
            </li>
          ))}
        </ul>
        {ahead > 0 && <p className="hub-found-ahead">อีก {ahead} บท รออยู่ในวันข้างหน้าและลานลับ</p>}
      </div>
    </div>,
    document.body,
  );
}

interface TeachingPanelProps {
  load: ReturnType<typeof useTeaching>;
  /** บรรทัดบนสุดของแผ่น */
  head: ReactNode;
  largeText: boolean;
  onClose: () => void;
  /** ปุ่มที่ติดอยู่ล่างแผ่น */
  foot?: ReactNode;
}

/** การ์ดคำสอนหนึ่งบท: ภาพการ์ดของทีมเนื้อหา โหมดอักษรใหญ่หรือภาพเปิดไม่ได้ = ตัวหนังสือ */
function TeachingPanel({ load: { teaching, failed, retry }, head, largeText, onClose, foot }: TeachingPanelProps) {
  const [noPicture, setNoPicture] = useState<number | null>(null);
  const { sheet, closeRef } = useSheet(onClose);
  useEffect(() => {
    sheet.current?.scrollTo({ top: 0 });
  }, [teaching, sheet]);

  return createPortal(
    <div className="hub-veil" onClick={onClose}>
      <div ref={sheet} role="dialog" aria-modal="true" aria-labelledby="hub-teach-head" className={`court hub-sheet ${foot ? 'has-foot' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="hub-sheet-head">
          <p id="hub-teach-head">{head}</p>
          <button ref={closeRef} type="button" className="hub-icon-btn" aria-label="ปิด" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        <div aria-live="polite">
          {teaching ? (
            <div key={teaching.id} className="hub-teach">
              {largeText || noPicture === teaching.id ? (
                <TeachingText teaching={teaching} />
              ) : (
                <>
                  <div className="sr-only">
                    <TeachingText teaching={teaching} />
                  </div>
                  <picture>
                    <source type="image/avif" srcSet={`/teachings/v1/${teaching.id}-720.avif`} />
                    <img src={`/teachings/v1/${teaching.id}-720.webp`} width={1080} height={1504} alt="" className="hub-teach-img" onError={() => setNoPicture(teaching.id)} />
                  </picture>
                </>
              )}
            </div>
          ) : failed ? (
            <div role="alert" className="hub-sheet-wait">
              <p>ยังเปิดคำสอนไม่ได้ ตรวจสัญญาณเน็ตแล้วลองอีกครั้ง</p>
              <button type="button" className="rbk-btn rbk-btn-gold hub-btn" onClick={retry}>
                <RefreshCw aria-hidden="true" /> ลองอีกครั้ง
              </button>
            </div>
          ) : (
            <p role="status" className="hub-sheet-wait">
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> กำลังเปิดคำสอน
            </p>
          )}
        </div>
        {foot && teaching && <div className="hub-sheet-foot">{foot}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** คำสอนจากช่องในสมุดแสงจิ๋ว */
export function TeachingSheet({ id, from, ...rest }: { id: number; from: string; largeText: boolean; onClose: () => void }) {
  return <TeachingPanel load={useTeaching(id)} head={`แสงจิ๋ว · ${from}`} {...rest} />;
}

/** สุ่มคำสอนหลวงปู่: เปิดแล้วได้อ่านทันที ปุ่มสุ่มอยู่ใต้นิ้วเสมอ กลับไปบทก่อนได้ */
export function RandomTeaching({ largeText, onClose }: { largeText: boolean; onClose: () => void }) {
  const [read, setRead] = useState<{ ids: number[]; at: number; next: number | null }>({ ids: [], at: -1, next: null });
  const load = useTeaching(read.ids[read.at] ?? 0);
  const { all } = load;
  const draw = useCallback(() => {
    const drawn = drawTeaching((all ?? []).map((t) => t.id));
    if (drawn) setRead((r) => ({ ids: [...r.ids, drawn.id], at: r.ids.length, next: drawn.next }));
  }, [all]);
  const first = useRef(true);
  useEffect(() => {
    if (!all || !first.current) return;
    first.current = false;
    draw();
  }, [all, draw]);

  return (
    <>
      <TeachingPanel
        load={load}
        head="คำสอนหลวงปู่"
        largeText={largeText}
        onClose={onClose}
        foot={
          <>
            <button type="button" className="hub-ghost-btn" aria-label="อ่านบทก่อนหน้า" disabled={read.at < 1} onClick={() => setRead((r) => ({ ...r, at: r.at - 1 }))}>
              <ChevronLeft aria-hidden="true" /> บทก่อน
            </button>
            <button type="button" className="rbk-btn rbk-btn-gold hub-btn" onClick={draw}>
              <Shuffle aria-hidden="true" /> สุ่มอีกบท
            </button>
          </>
        }
      />
      {/* โหลดภาพบทถัดไปรอไว้ กดแล้วขึ้นทันที */}
      {read.next !== null && !largeText && (
        <picture hidden>
          <source type="image/avif" srcSet={`/teachings/v1/${read.next}-720.avif`} />
          <img src={`/teachings/v1/${read.next}-720.webp`} alt="" fetchPriority="low" />
        </picture>
      )}
    </>
  );
}
