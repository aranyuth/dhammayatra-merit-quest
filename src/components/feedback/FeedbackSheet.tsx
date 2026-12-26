/* Hallmark · pre-emit critique: P5 H5 E4 S4 R5 V3 */
/** แจ้งเรื่อง / เสนอแนะ: เลือกว่าเรื่องของอะไร เลือกประเภท แล้วเล่า ไม่มีดวงบุญ ไม่ถามเบอร์โทร */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  CalendarPlus, ChevronLeft, ChevronRight, CircleCheck, CircleHelp, HeartHandshake, Heart, Lightbulb, Mic, Smartphone, TriangleAlert, Wrench, X, type LucideIcon,
} from 'lucide-react';
import { ApiError } from '../../lib/api';
import {
  AREA_KINDS, AREA_LABEL, KIND_LABEL, MAX_TEXT, STATUS_LABEL, fetchMyFeedback, markSeen, readContext, readDraft, saveDraft, sendFeedback,
  type FeedbackArea, type FeedbackDraft, type FeedbackKind, type FeedbackStart, type MyFeedback,
} from '../../lib/feedback';
import { thaiShortDate } from '../../lib/thaiDate';
import '../../game/court.css';
import './feedback.css';

interface FeedbackSheetProps {
  start: FeedbackStart;
  /** ว่าง = ยังไม่ได้เข้าสู่ระบบ */
  person: { id: string; name: string; team: string } | null;
  days: Array<{ day: number; name: string }>;
  today: number | null;
  /** ชื่อหน้าที่เปิดอยู่ แนบไปกับเรื่องของแอป */
  screen: string;
  dusk: boolean;
  onSeen: () => void;
  onClose: () => void;
}

const KIND_ICON: Record<FeedbackKind, LucideIcon> = {
  broken: TriangleAlert, hard: CircleHelp, wish: Lightbulb, new: CalendarPlus, improve: Wrench, praise: Heart,
};
const EXAMPLE: Record<FeedbackKind, string> = {
  broken: 'เช่น กดปุ่มเช็กอินแล้วไม่มีอะไรเกิดขึ้น',
  hard: 'เช่น หาปุ่มดูภารกิจไม่เจอ',
  wish: 'เช่น อยากให้มีเสียงอ่านคำสอนให้ฟัง',
  new: 'เช่น อยากให้มีวันซ้อมโปรยกลีบดอกไม้ด้วยกัน',
  improve: 'เช่น อยากให้มีจุดน้ำดื่มใกล้ลานจอดรถ',
  praise: 'เช่น ขอบคุณพี่ ๆ จุดน้ำดื่มที่ดูแลดีมาก',
};
const NOT_SENT = 'ยังส่งไม่ได้ ข้อความของคุณยังอยู่ครบ ลองกดส่งอีกครั้งเมื่อมีเน็ตนะ';
const HEAD = 'แจ้งเรื่อง / เสนอแนะ';

const thaiDay = (iso: string) => thaiShortDate(new Date(new Date(iso).getTime() + 7 * 3_600_000).toISOString().slice(0, 10), false);

export function FeedbackSheet({ start, person, days, today, screen, dusk, onSeen, onClose }: FeedbackSheetProps) {
  const owner = person?.id ?? '';
  const [draft, setDraft] = useState<FeedbackDraft>(() => {
    const saved = readDraft(owner);
    return start === 'crash' && !saved.text ? { ...saved, area: 'app', kind: 'broken' } : saved;
  });
  const [step, setStep] = useState<'area' | 'kind' | 'text' | 'sent' | 'mine'>(() =>
    start === 'mine' ? 'mine' : draft.kind && (draft.text || start === 'crash') ? 'text' : 'area',
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [from] = useState(() => document.activeElement as HTMLElement | null);

  const change = (part: Partial<FeedbackDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    setError('');
    saveDraft(owner, next);
  };

  // เปลี่ยนขั้นแล้วอ่านหัวข้อใหม่ให้ฟัง และคืนโฟกัสให้ปุ่มเดิมตอนปิด
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    panel.current?.querySelector('.fb-body')?.scrollTo({ top: 0 });
  }, [step]);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      const back = from?.isConnected && from !== document.body ? from : document.querySelector<HTMLElement>('[data-feedback-home]');
      // รอให้หน้าข้างหลังกลับมาโฟกัสได้ก่อน
      window.setTimeout(() => back?.focus({ preventScroll: true }), 0);
    };
  }, [from]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
    if (e.key !== 'Tab' || !panel.current) return;
    const stops = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled), textarea, select, input')];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey ? at <= 0 : at === stops.length - 1) {
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0]?.focus();
    }
  };

  const day = draft.day === undefined ? today : draft.day;
  const context = readContext(screen, today);
  const kind = draft.kind ?? 'broken';

  const send = async () => {
    if (busy.current) return;
    if (!draft.text.trim() && kind !== 'praise') {
      setError('เล่าให้ทีมงานฟังสักนิด แล้วค่อยส่งนะ');
      box.current?.focus();
      return;
    }
    busy.current = true;
    setSending(true);
    setError('');
    try {
      await sendFeedback(owner, draft, { day, context });
      setDraft(readDraft(owner));
      setStep('sent');
    } catch (err) {
      // ใบรับและครั้งที่ลองส่งถูกเก็บไว้กับร่างแล้ว หยิบกลับมาเพื่อให้ส่งซ้ำเป็นเรื่องเดิม
      setDraft(readDraft(owner));
      setError(err instanceof ApiError && err.status < 500 && err.message ? err.message : NOT_SENT);
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  const back = step === 'kind' || step === 'mine' ? 'area' : step === 'text' ? 'kind' : null;

  return (
    <div className={`fb${dusk ? ' court' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="fb-title" className="fb-panel" onKeyDown={onKeyDown}>
        <header className="fb-head">
          {back ? (
            <button type="button" className="fb-icon" aria-label="ย้อนกลับ" disabled={sending} onClick={() => setStep(back)}>
              <ChevronLeft aria-hidden="true" />
            </button>
          ) : (
            <span />
          )}
          <p>{HEAD}</p>
          <button type="button" className="fb-icon" aria-label="ปิด" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="fb-body">
          {step === 'area' && (
            <>
              <h2 id="fb-title" ref={title} tabIndex={-1}>อยากบอกเรื่องอะไร</h2>
              <div className="fb-areas">
                {(['app', 'activity'] as FeedbackArea[]).map((area) => {
                  const Icon = area === 'app' ? Smartphone : HeartHandshake;
                  return (
                    <button
                      key={area}
                      type="button"
                      className="fb-pick"
                      onClick={() => {
                        change(area === draft.area ? {} : { area, kind: null });
                        setStep('kind');
                      }}
                    >
                      <Icon aria-hidden="true" />
                      <strong>{AREA_LABEL[area]}</strong>
                      <span>{area === 'app' ? 'หน้าจอ ปุ่ม เกม' : 'งานบุญแต่ละวัน'}</span>
                    </button>
                  );
                })}
              </div>
              <button type="button" className="fb-link" onClick={() => setStep('mine')}>
                เรื่องที่เคยแจ้ง <ChevronRight aria-hidden="true" />
              </button>
              <p className="fb-hint">เรื่องด่วนหน้างาน บอกทีมงานที่อยู่ใกล้คุณได้เลย</p>
            </>
          )}

          {step === 'kind' && draft.area && (
            <>
              <h2 id="fb-title" ref={title} tabIndex={-1}>{AREA_LABEL[draft.area]} เรื่องแบบไหน</h2>
              <div className="fb-kinds">
                {AREA_KINDS[draft.area].map((k) => {
                  const Icon = KIND_ICON[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      className="fb-pick fb-row"
                      onClick={() => {
                        change({ kind: k });
                        setStep('text');
                      }}
                    >
                      <Icon aria-hidden="true" />
                      <strong>{KIND_LABEL[k]}</strong>
                      <ChevronRight aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {step === 'text' && draft.area && (
            <form
              id="fb-form"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <h2 id="fb-title" ref={title} tabIndex={-1}>{KIND_LABEL[kind]}</h2>
              {draft.area === 'activity' && days.length > 0 && (
                <label className="fb-field">
                  <span>เกี่ยวกับวันไหน (ไม่ระบุก็ได้)</span>
                  <select value={day ?? ''} disabled={sending} onChange={(e) => change({ day: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">ไม่ระบุวัน</option>
                    {days.map((d) => (
                      <option key={d.day} value={d.day}>
                        {d.day === today ? 'วันนี้ · ' : ''}วันที่ {d.day} · {d.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="fb-field">
                <span>{kind === 'praise' ? 'อยากบอกอะไร (ไม่เขียนก็ส่งได้)' : 'เล่าให้ทีมงานฟัง'}</span>
                <textarea
                  ref={box}
                  rows={4}
                  maxLength={MAX_TEXT}
                  placeholder={EXAMPLE[kind]}
                  value={draft.text}
                  readOnly={sending}
                  aria-invalid={Boolean(error)}
                  aria-describedby="fb-mic"
                  onChange={(e) => change({ text: e.target.value })}
                />
              </label>
              <p id="fb-mic" className="fb-hint fb-mic">
                <Mic aria-hidden="true" /> พิมพ์ไม่ถนัด แตะรูปไมค์บนแป้นพิมพ์แล้วพูดได้
                {draft.text.length > MAX_TEXT - 100 && <b> เหลือ {MAX_TEXT - draft.text.length} ตัวอักษร</b>}
              </p>
              {draft.area === 'app' && (
                <label className="fb-check">
                  <input type="checkbox" checked={draft.attach} disabled={sending} onChange={(e) => change({ attach: e.target.checked })} />
                  <span>
                    <strong>แนบข้อมูลเครื่องไปด้วย</strong>
                    {draft.attach
                      ? `ช่วยให้แก้ได้ตรงจุด มีแค่ ${[`หน้า${context.screen}`, context.day, context.version && `รุ่น ${context.version}`, `จอ ${context.size}`, context.browser].filter(Boolean).join(' · ')}`
                      : 'ไม่แนบอะไรไปนอกจากข้อความ'}
                  </span>
                </label>
              )}
              {person && (
                <label className="fb-check">
                  <input type="checkbox" checked={draft.contact} disabled={sending} onChange={(e) => change({ contact: e.target.checked })} />
                  <span>
                    <strong>ให้ทีมงานติดต่อกลับ</strong>
                    {draft.contact ? `ทีมงานจะเห็นชื่อ ${person.name}${person.team ? ` (${person.team})` : ''}` : 'ไม่ติ๊ก ทีมงานจะไม่เห็นชื่อของคุณ'}
                  </span>
                </label>
              )}
              <p className="fb-hint">คนอ่านคือทีมผู้จัดงานและผู้ช่วยดูแล คำตอบจะมาที่ “เรื่องที่เคยแจ้ง” ในเครื่องนี้</p>
            </form>
          )}

          {step === 'sent' && (
            <div className="fb-sent">
              <CircleCheck aria-hidden="true" />
              <h2 id="fb-title" ref={title} tabIndex={-1}>ได้รับเรื่องแล้ว ขอบคุณ</h2>
              <p>{person ? 'ทีมงานตอบเมื่อไร จะมีจุดเล็ก ๆ ที่ปุ่มเมนูมุมขวาบน' : 'ทีมงานตอบแล้ว อ่านได้ที่ “เรื่องที่เคยแจ้ง”'}</p>
            </div>
          )}

          {step === 'mine' && <Mine owner={owner} days={days} titleRef={title} onSeen={onSeen} />}
        </div>

        {step === 'text' && (
          <footer className="fb-foot">
            <p role="alert" className="fb-error">{error}</p>
            <button type="submit" form="fb-form" className="rbk-btn rbk-btn-gold" disabled={sending}>
              {sending ? 'กำลังส่ง...' : error && draft.tried ? 'ลองส่งอีกครั้ง' : 'ส่งเรื่อง'}
            </button>
          </footer>
        )}
        {step === 'sent' && (
          <footer className="fb-foot">
            <button type="button" className="rbk-btn rbk-btn-gold" onClick={onClose}>เสร็จแล้ว</button>
            <button type="button" className="fb-link" onClick={() => setStep('mine')}>ดูเรื่องที่เคยแจ้ง</button>
          </footer>
        )}
        {step === 'mine' && (
          <footer className="fb-foot">
            <button type="button" className="rbk-btn rbk-btn-gold" onClick={() => setStep('area')}>แจ้งเรื่องใหม่</button>
          </footer>
        )}
      </div>
    </div>
  );
}

function Mine({ owner, days, titleRef, onSeen }: Pick<FeedbackSheetProps, 'days' | 'onSeen'> & { owner: string; titleRef: React.Ref<HTMLHeadingElement> }) {
  const [items, setItems] = useState<MyFeedback[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    setItems(null);
    fetchMyFeedback(owner)
      .then((list) => {
        setItems(list);
        markSeen(list);
        onSeen();
      })
      .catch(() => setFailed(true));
  }, [owner, onSeen]);
  useEffect(load, [load]);

  return (
    <>
      <h2 id="fb-title" ref={titleRef} tabIndex={-1}>เรื่องที่เคยแจ้ง</h2>
      <div aria-live="polite">
        {failed ? (
          <div className="fb-empty">
            <p>เปิดดูไม่ได้ตอนนี้ เรื่องที่แจ้งไว้ยังอยู่ครบ</p>
            <button type="button" className="rbk-btn rbk-btn-white" onClick={load}>ลองใหม่</button>
          </div>
        ) : !items ? (
          <p className="fb-empty">กำลังเปิด...</p>
        ) : items.length === 0 ? (
          <p className="fb-empty">ยังไม่เคยแจ้งเรื่องจากเครื่องนี้</p>
        ) : (
          <ul className="fb-mine">
            {items.map((x) => (
              <li key={x.receipt}>
                <p className="fb-mine-top">
                  <span className={`fb-status is-${x.status}`}>{STATUS_LABEL[x.status]}</span>
                  <time dateTime={x.createdAt}>{thaiDay(x.createdAt)}</time>
                </p>
                <h3>{KIND_LABEL[x.kind]}</h3>
                <p className="fb-mine-where">
                  {AREA_LABEL[x.area]}
                  {x.day ? ` · วันที่ ${x.day} ${days.find((d) => d.day === x.day)?.name ?? ''}` : ''}
                </p>
                {x.text && <p className="fb-words">{x.text}</p>}
                {x.reply && (
                  <div className="fb-reply">
                    <h4>
                      ทีมงานตอบ {x.fresh && <span>ใหม่</span>}
                    </h4>
                    <p className="fb-words">{x.reply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** ลิงก์เงียบ ๆ ท้ายหน้า */
export function FeedbackLink({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="fb-quiet" onClick={onOpen}>
      มีเรื่องอยากบอกทีมงาน <span>{HEAD}</span>
    </button>
  );
}
