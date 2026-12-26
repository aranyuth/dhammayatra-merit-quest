/* Hallmark · pre-emit critique: P4 H5 E4 S4 R5 V3 */
/** แท็บ "เรื่องแจ้ง" ของผู้จัดงาน: อ่าน เปลี่ยนสถานะ ตอบผู้แจ้ง และจดบันทึกภายใน */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, RefreshCw } from 'lucide-react';
import { AdminAuthError } from '../../lib/api';
import {
  AREA_LABEL, KIND_LABEL, MAX_TEXT, STATUS_LABEL, downloadFeedbackCsv, fetchAdminFeedback, updateAdminFeedback,
  type AdminFeedback, type FeedbackArea, type FeedbackFilter, type FeedbackPatch, type FeedbackStatus,
} from '../../lib/feedback';

interface FeedbackAdminProps {
  onUnread: (count: number) => void;
  onAuthExpired: () => void;
  onToast: (text: string, tone?: 'ok' | 'err') => void;
}

const STATUSES = Object.keys(STATUS_LABEL) as FeedbackStatus[];
const STATUS_TONE: Record<FeedbackStatus, string> = {
  received: 'bg-rbk-gold-soft border-amber-300 text-ink',
  doing: 'bg-rbk-sky-soft border-sky-300 text-rbk-navy',
  done: 'bg-rbk-jade-soft border-emerald-300 text-rbk-jade-ink',
  later: 'bg-ground border-line text-ink-soft',
};
const FIELD = 'w-full rounded-xl border-2 border-line bg-ground px-3 py-2.5 text-base text-ink focus:outline-none focus:border-rbk-sky-deep focus:bg-surface disabled:opacity-60';
const FOCUS = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-rbk-sky-deep';

const when = (iso: string) =>
  new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });

export function FeedbackAdmin({ onUnread, onAuthExpired, onToast }: FeedbackAdminProps) {
  const [filter, setFilter] = useState<FeedbackFilter>({ area: '', status: '' });
  const [items, setItems] = useState<AdminFeedback[] | null>(null);
  const [more, setMore] = useState(false);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  /** สิ่งที่พิมพ์ค้างไว้ในแต่ละเรื่อง ปิดแล้วเปิดใหม่ยังอยู่ */
  const [edits, setEdits] = useState<Record<number, FeedbackPatch>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const round = useRef(0);
  // ผู้เรียกสร้างฟังก์ชันใหม่ทุกครั้งที่วาด จึงอ่านผ่าน ref ไม่ให้โหลดรายการซ้ำ
  const calls = useRef({ onUnread, onAuthExpired, onToast });
  calls.current = { onUnread, onAuthExpired, onToast };

  /** คำตอบของระบบ หรือบอกตรง ๆ ว่าไม่มีสัญญาณ หรือระบบไม่ตอบ */
  const told = useCallback((err: unknown, silent: string) => {
    if (err instanceof AdminAuthError) calls.current.onAuthExpired();
    if (err instanceof Error && err.message && err.name === 'ApiError') return err.message;
    return navigator.onLine ? silent : 'ตอนนี้ไม่มีสัญญาณอินเทอร์เน็ต';
  }, []);
  const shown = useRef<FeedbackFilter | null>(null);

  const load = useCallback(
    async (before?: number) => {
      const mine = ++round.current;
      setLoading(true);
      setFailed('');
      // โหลดเรื่องชุดเดิมใหม่: ของเดิมยังอ่านได้ แม้โหลดใหม่ไม่ได้
      if (!before && shown.current !== filter) setItems(null);
      try {
        const res = await fetchAdminFeedback(filter, before);
        // เปลี่ยนตัวกรองระหว่างโหลด: ใช้เฉพาะคำตอบของครั้งล่าสุด
        if (mine !== round.current) return;
        shown.current = filter;
        setItems((prev) => (before && prev ? [...prev, ...res.items] : res.items));
        setMore(res.more);
        setUnread(res.unread);
        calls.current.onUnread(res.unread);
      } catch (err) {
        if (mine === round.current) setFailed(told(err, 'ระบบยังไม่ตอบ สัญญาณอาจอ่อน'));
      } finally {
        if (mine === round.current) setLoading(false);
      }
    },
    [filter, told],
  );
  useEffect(() => void load(), [load]);
  // สัญญาณกลับมาแล้วโหลดให้เอง
  useEffect(() => {
    if (!failed) return;
    const back = () => void load();
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [failed, load]);

  const put = (item: AdminFeedback) => setItems((prev) => prev?.map((x) => (x.id === item.id ? item : x)) ?? null);

  const toggle = async (item: AdminFeedback) => {
    setOpenId(openId === item.id ? null : item.id);
    if (openId === item.id || !item.unread) return;
    try {
      put((await updateAdminFeedback(item.id, {})).item);
      const left = Math.max(0, unread - 1);
      setUnread(left);
      calls.current.onUnread(left);
    } catch (err) {
      told(err, '');
    }
  };

  const save = async (item: AdminFeedback) => {
    if (savingId !== null) return;
    setSavingId(item.id);
    try {
      const res = await updateAdminFeedback(item.id, edits[item.id] ?? {});
      put(res.item);
      setEdits(({ [item.id]: _, ...rest }) => rest);
      calls.current.onToast(`บันทึกเรื่อง #${item.id} แล้ว`);
    } catch (err) {
      const why = told(err, 'ไม่ได้คำตอบจากระบบ จึงยังไม่รู้ว่าบันทึกแล้วหรือยัง กดบันทึกอีกครั้งได้ ไม่ซ้ำ');
      calls.current.onToast(`${why} ข้อความที่พิมพ์ยังอยู่`, 'err');
    } finally {
      setSavingId(null);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadFeedbackCsv(filter);
    } catch (err) {
      calls.current.onToast(told(err, 'ส่งออก CSV ไม่สำเร็จ ลองอีกครั้ง'), 'err');
    } finally {
      setExporting(false);
    }
  };

  return (
    <section aria-label="เรื่องแจ้ง" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-bold text-ink-soft">{!items ? '\u00a0' : unread > 0 ? `ยังไม่ได้อ่าน ${unread} เรื่อง` : 'อ่านครบทุกเรื่องแล้ว'}</p>
        <button
          type="button"
          aria-label="โหลดเรื่องแจ้งใหม่"
          disabled={loading}
          onClick={() => void load()}
          className={`grid place-items-center min-w-12 min-h-12 rounded-xl border-2 border-line text-ink hover:bg-ground active:translate-y-px disabled:opacity-50 cursor-pointer ${FOCUS}`}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm font-bold text-ink-soft min-w-0">
          เรื่องของ
          <select value={filter.area} onChange={(e) => setFilter({ ...filter, area: e.target.value as FeedbackArea | '' })} className={`${FIELD} mt-1 min-h-12`}>
            <option value="">ทั้งหมด</option>
            <option value="app">แอป</option>
            <option value="activity">กิจกรรม</option>
          </select>
        </label>
        <label className="text-sm font-bold text-ink-soft min-w-0">
          สถานะ
          <select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value as FeedbackStatus | '' })} className={`${FIELD} mt-1 min-h-12`}>
            <option value="">ทุกสถานะ</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
        </label>
      </div>

      {failed && (
        <div role="alert" className="rounded-2xl border-2 border-line p-4 text-center space-y-3">
          <p className="text-base font-bold text-rbk-crimson-bar">{failed}{items ? ' เรื่องที่เห็นด้านล่างเป็นของที่โหลดไว้ก่อนหน้านี้' : ''}</p>
          <button type="button" onClick={() => void load()} className="rbk-btn rbk-btn-white py-3 px-6">ลองใหม่</button>
        </div>
      )}
      {!failed && !items && <p role="status" className="py-8 text-center text-base text-ink-soft">กำลังโหลด...</p>}
      {items?.length === 0 && (
        <p className="py-8 text-center text-base text-ink-soft">{filter.area || filter.status ? 'ไม่มีเรื่องที่ตรงกับตัวกรองนี้' : 'ยังไม่มีใครแจ้งเรื่องเข้ามา'}</p>
      )}

      {items && items.length > 0 && (
        <ul className="space-y-2.5">
          {items.map((item) => {
            const open = openId === item.id;
            return (
              <li key={item.id} className={`rounded-2xl border-2 bg-surface ${item.unread ? 'border-rbk-navy' : 'border-line'} overflow-hidden`}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => void toggle(item)}
                  className="w-full text-left p-3 hover:bg-ground active:bg-ground cursor-pointer focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-rbk-sky-deep"
                >
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
                    <b className="font-num text-ink">#{item.id}</b>
                    {item.unread && <span className="rounded-full bg-rbk-navy px-2 text-sm font-bold leading-5 text-white">ใหม่</span>}
                    <span className={`rounded-full border px-2 text-sm font-bold leading-5 ${STATUS_TONE[item.status]}`}>{STATUS_LABEL[item.status]}</span>
                    <time dateTime={item.createdAt} className="ml-auto text-sm">{when(item.createdAt)}</time>
                  </span>
                  <span className="mt-1 flex items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-bold text-ink">{AREA_LABEL[item.area]} · {KIND_LABEL[item.kind]}</span>
                      {!open && item.text && <span className="block text-sm text-ink-soft line-clamp-2 [overflow-wrap:anywhere]">{item.text}</span>}
                      {item.sameAs && <span className="block text-sm text-ink-soft">เรื่องเดียวกับ #{item.sameAs}</span>}
                      {item.sameCount > 0 && <span className="block text-sm font-bold text-ink-soft">มีคนแจ้งเรื่องเดียวกันอีก {item.sameCount} เรื่อง</span>}
                    </span>
                    <ChevronDown className={`mt-1 w-5 h-5 shrink-0 text-ink-soft ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </span>
                </button>
                {open && (
                  <Detail
                    item={item}
                    others={items.filter((x) => x.id !== item.id && x.area === item.area && x.sameAs === null)}
                    edit={edits[item.id] ?? {}}
                    saving={savingId === item.id}
                    onEdit={(part) => setEdits((prev) => ({ ...prev, [item.id]: { ...prev[item.id], ...part } }))}
                    onSave={() => void save(item)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {items && more && (
        <button type="button" disabled={loading} onClick={() => void load(items[items.length - 1].id)} className="rbk-btn rbk-btn-white w-full py-3">
          {loading ? 'กำลังโหลด...' : 'ดูเรื่องก่อนหน้า'}
        </button>
      )}
      {items && items.length > 0 && (
        <button
          type="button"
          disabled={exporting}
          onClick={() => void exportCsv()}
          className={`w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-rbk-navy hover:underline disabled:opacity-50 cursor-pointer ${FOCUS}`}
        >
          <Download className="w-4 h-4" aria-hidden="true" /> {exporting ? 'กำลังเตรียมไฟล์...' : 'ส่งออกเรื่องตามตัวกรองนี้ (CSV)'}
        </button>
      )}
    </section>
  );
}

interface DetailProps {
  item: AdminFeedback;
  others: AdminFeedback[];
  edit: FeedbackPatch;
  saving: boolean;
  onEdit: (part: FeedbackPatch) => void;
  onSave: () => void;
}

function Detail({ item, others, edit, saving, onEdit, onSave }: DetailProps) {
  const status = edit.status ?? item.status;
  const reply = edit.reply ?? item.reply;
  const note = edit.note ?? item.note;
  const sameAs = edit.sameAs === undefined ? item.sameAs : edit.sameAs;
  const changed = status !== item.status || reply.trim() !== item.reply || note.trim() !== item.note || sameAs !== item.sameAs;
  const about = item.context && [item.context.screen && `หน้า${item.context.screen}`, item.context.day, item.context.version && `รุ่น ${item.context.version}`, item.context.size && `จอ ${item.context.size}`, item.context.browser].filter(Boolean).join(' · ');

  return (
    <div className="border-t-2 border-line p-3 space-y-4">
      <div className="space-y-1.5">
        <p className="text-base leading-relaxed text-ink whitespace-pre-wrap [overflow-wrap:anywhere]">{item.text || '(ไม่ได้เขียนข้อความ)'}</p>
        {item.day && <p className="text-sm text-ink-soft">เกี่ยวกับวันที่ {item.day}</p>}
        {about && <p className="text-sm text-ink-soft [overflow-wrap:anywhere]">{about}</p>}
        <p className="text-sm text-ink-soft">
          {item.contact ? (
            <>
              ขอให้ติดต่อกลับ: <b className="text-ink">{item.contact.name || 'ไม่พบชื่อแล้ว'}</b> {item.contact.team && `(${item.contact.team})`}
              <br />
              ชื่อมาจากบัญชีที่เปิดในเครื่องผู้แจ้ง ยังไม่ได้ยืนยันตัวตน
            </>
          ) : (
            'ไม่ได้บอกชื่อ ตอบได้ที่ช่องคำตอบด้านล่าง'
          )}
        </p>
      </div>

      <fieldset disabled={saving}>
        <legend className="text-sm font-bold text-ink mb-1.5">สถานะ (ผู้แจ้งเห็น)</legend>
        <div className="grid grid-cols-2 gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => onEdit({ status: s })}
              className={`min-h-12 rounded-xl border-2 px-1 text-sm font-bold cursor-pointer active:translate-y-px disabled:opacity-60 ${FOCUS} ${
                status === s ? 'bg-rbk-navy border-rbk-navy text-white' : 'bg-surface border-line text-ink hover:bg-ground'
              }`}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block text-sm font-bold text-ink">
        คำตอบถึงผู้แจ้ง (ผู้แจ้งเห็น)
        <textarea rows={3} maxLength={MAX_TEXT} disabled={saving} value={reply} onChange={(e) => onEdit({ reply: e.target.value })} className={`${FIELD} mt-1.5 font-normal`} />
      </label>

      <label className="block rounded-xl bg-rbk-gold-soft border-2 border-amber-200 p-3 text-sm font-bold text-ink">
        บันทึกภายใน (ผู้แจ้งไม่เห็น)
        <textarea rows={2} maxLength={MAX_TEXT} disabled={saving} value={note} onChange={(e) => onEdit({ note: e.target.value })} className={`${FIELD} mt-1.5 font-normal`} />
      </label>

      <label className="block text-sm font-bold text-ink">
        เป็นเรื่องเดียวกับ
        <select value={sameAs ?? ''} disabled={saving} onChange={(e) => onEdit({ sameAs: e.target.value ? Number(e.target.value) : null })} className={`${FIELD} mt-1.5 min-h-12 font-normal`}>
          <option value="">ไม่ซ้ำกับเรื่องไหน</option>
          {sameAs && !others.some((x) => x.id === sameAs) && <option value={sameAs}>#{sameAs}</option>}
          {others.map((x) => (
            <option key={x.id} value={x.id}>
              #{x.id} {(x.text || KIND_LABEL[x.kind]).slice(0, 40)}
            </option>
          ))}
        </select>
      </label>

      <button type="button" disabled={!changed || saving} onClick={onSave} className="rbk-btn rbk-btn-gold w-full py-3 text-base">
        {saving ? 'กำลังบันทึก...' : 'บันทึก'}
      </button>
    </div>
  );
}
