/** ประกาศ: ข้อความสั้น ๆ หนึ่งแถบที่สมาชิกทุกคนเห็นในเกม ส่งทันที ตั้งเวลา หรือแก้ภายหลังได้ */
import { useRef, useState, type RefObject } from 'react';
import { Megaphone } from 'lucide-react';
import { SameAnnouncement, adminApi, type Announcement, type AnnouncementDraft, type AnnouncementList, type Tone } from '../../lib/admin';
import { AnnouncementBar } from '../AnnouncementBar';
import { Card, Confirm, Empty, Loaded, Tabs, useAdmin, useLoad } from './kit';
import { addDays, todayInThailand, when } from './words';

const LONGEST = 160;
const TONES = [['info', 'ทั่วไป'], ['important', 'สำคัญ']] as const;
const STARTS = [['now', 'ทันที'], ['later', 'ตั้งเวลา']] as const;
const untils = (later: boolean) => [['today', later ? 'สิ้นวันนั้น' : 'สิ้นวันนี้'], ['three', 'อีก 3 วัน'], ['pick', 'เลือกวัน']] as const;
const plain = (t: string) => t.replace(/\s+/g, ' ').trim();
const endOf = (date: string) => new Date(`${date}T23:59:00+07:00`).toISOString();
/** '2027-01-05T14:00' ตามเวลาไทย ไม่ว่าเครื่องตั้งเขตเวลาไหน */
const thaiInput = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 16);
const isOver = (a: Pick<Announcement, 'endsAt'>) => new Date(a.endsAt).getTime() <= Date.now();
const isAhead = (a: Pick<Announcement, 'startsAt'>) => a.startsAt !== null && new Date(a.startsAt).getTime() > Date.now();

interface Form { text: string; tone: Tone; start: 'now' | 'later'; startAt: string; until: 'today' | 'three' | 'pick'; date: string }
const blank = (): Form => ({ text: '', tone: 'info', start: 'now', startAt: '', until: 'today', date: todayInThailand() });
const formOf = (a: Announcement): Form => ({
  text: a.text, tone: a.tone, start: isAhead(a) ? 'later' : 'now', startAt: isAhead(a) && a.startsAt ? thaiInput(a.startsAt) : '', until: 'pick', date: thaiInput(a.endsAt).slice(0, 10),
});
function read(f: Form) {
  const today = todayInThailand();
  const text = f.text.trim();
  const later = f.start === 'later';
  const from = later && f.startAt ? new Date(`${f.startAt}:00+07:00`) : null;
  const firstDay = from ? f.startAt.slice(0, 10) : today;
  const lastDay = f.until === 'today' ? firstDay : f.until === 'three' ? addDays(firstDay, 3) : f.date;
  const startWrong = from && from.getTime() <= Date.now() ? 'เวลานี้ผ่านไปแล้ว เลือกเวลาหลังจากนี้' : '';
  const endWrong = !lastDay ? 'เลือกวันสุดท้ายที่แสดง' : lastDay < firstDay ? 'วันสุดท้ายต้องไม่มาก่อนวันที่เริ่มแสดง' : '';
  return { text, from, later, firstDay, startWrong, endWrong, good: text !== '' && (!later || from !== null) && !startWrong && !endWrong, endsAt: endWrong ? '' : endOf(lastDay) };
}

/** started = แสดงอยู่แล้ว เปลี่ยนเวลาเริ่มไม่ได้ */
function Fields({ form, onChange, started = false, field }: { form: Form; onChange: (form: Form) => void; started?: boolean; field?: RefObject<HTMLTextAreaElement | null> }) {
  const { text, later, firstDay, startWrong, endWrong } = read(form);
  const set = (part: Partial<Form>) => onChange({ ...form, ...part });
  return (
    <>
      <div>
        <label className="adm-label">ข้อความ
          <textarea ref={field} rows={3} className="adm-field" maxLength={LONGEST} value={form.text} placeholder="เช่น วันนี้เลื่อนเวลานัดเป็นบ่ายสองโมง" onChange={(e) => set({ text: e.target.value })} />
        </label>
        <p className="adm-note mt-1 text-right">{form.text.length}/{LONGEST}</p>
      </div>
      <div><p className="adm-label">ความสำคัญ</p><Tabs label="ความสำคัญ" value={form.tone} options={TONES} onChange={(tone) => set({ tone })} /></div>
      {!started && (
        <div>
          <p className="adm-label">เริ่มแสดง</p><Tabs label="เริ่มแสดง" value={form.start} options={STARTS} onChange={(start) => set({ start })} />
          {later && <label className="adm-label mt-3">วันและเวลาที่เริ่ม<input type="datetime-local" min={`${todayInThailand()}T00:00`} className="adm-field" value={form.startAt} aria-invalid={Boolean(startWrong)} aria-describedby="adm-start-wrong" onChange={(e) => set({ startAt: e.target.value })} /></label>}
          <p id="adm-start-wrong" className="adm-error">{startWrong}</p>
        </div>
      )}
      <div>
        <p className="adm-label">แสดงถึง</p><Tabs label="แสดงถึง" value={form.until} options={untils(later)} onChange={(until) => set({ until })} />
        {form.until === 'pick' && <label className="adm-label mt-3">วันสุดท้ายที่แสดง<input type="date" min={firstDay} className="adm-field" value={form.date} aria-invalid={Boolean(endWrong)} aria-describedby="adm-end-wrong" onChange={(e) => set({ date: e.target.value })} /></label>}
        <p id="adm-end-wrong" className="adm-error">{endWrong}</p>
      </div>
      {text && <div><p className="adm-label">สมาชิกจะเห็นแบบนี้</p><AnnouncementBar item={{ id: 0, text, tone: form.tone }} /></div>}
    </>
  );
}

export function AnnounceSection() {
  const { say } = useAdmin();
  const load = useLoad((signal) => adminApi.announcements(signal), 'announcements');
  const [form, setForm] = useState(blank);
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [stopping, setStopping] = useState<Announcement | null>(null);
  /** ข้อความเดียวกันที่เซิร์ฟเวอร์เจอ แต่รายการบนจอนี้ยังไม่มี */
  const [found, setFound] = useState<SameAnnouncement['item'] | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  /** เติมลงฟอร์มเท่านั้น ผู้จัดตรวจและกดส่งเอง */
  const reuse = ({ text, tone }: Pick<Announcement, 'text' | 'tone'>) => {
    const was = form;
    setForm({ ...blank(), text, tone });
    field.current?.focus({ preventScroll: true });
    field.current?.closest('.adm-card')?.scrollIntoView();
    say('ใส่ข้อความในช่องเขียนแล้ว ยังไม่ได้ส่ง', was.text.trim() && was.text !== text ? async () => setForm(was) : undefined);
  };
  const draft = read(form);
  const same = found ?? load.data?.items.find((a) => plain(a.text) === plain(draft.text) && !isOver(a) && (isAhead(a) && a.startsAt ? a.startsAt : '') <= draft.endsAt);
  const set = ({ items, stopped }: AnnouncementList) => load.setData({ items, stopped });
  const state = (a: Announcement) => (a.active ? `แสดงอยู่ ถึง ${when(a.endsAt)}` : isAhead(a) && !isOver(a) ? `จะเริ่ม ${when(a.startsAt ?? '')} ถึง ${when(a.endsAt)}` : `จบแล้ว ${when(a.endsAt)}`);

  return (
    <div className="adm-two">
      <Card title="เขียนประกาศ" note="สมาชิกทุกคนเห็นเป็นแถบด้านบนของเกม และปิดเองได้">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setFound(null);
            if (draft.good) setAsking(true);
          }}
        >
          <Fields form={form} field={field} onChange={setForm} />
          <button type="submit" disabled={!draft.good} className="rbk-btn rbk-btn-gold w-full"><Megaphone className="w-5 h-5" aria-hidden="true" /> {draft.later ? 'ตั้งเวลาประกาศ' : 'ส่งประกาศ'}</button>
        </form>
      </Card>

      <Card title="ประกาศที่ส่งแล้ว" note="ถ้ามีหลายประกาศ สมาชิกเห็นทีละหนึ่ง เรื่องสำคัญมาก่อน">
        <Loaded load={load} rows={3}>
          {({ items, stopped }) => (
            <>
            {items.length === 0 && <Empty>{stopped.length ? 'ตอนนี้ไม่มีประกาศ' : 'ยังไม่เคยส่งประกาศ'}</Empty>}
            <ul className="adm-news">
              {items.slice(0, 20).map((a) => (
                <li key={a.id} data-active={a.active || undefined}>
                  <p>{a.text}</p>
                  <p className="adm-note">{state(a)} · {a.createdBy}</p>
                  {!isOver(a) && (
                    <div className="adm-row">
                      <button type="button" className="adm-btn" onClick={() => setEditing(a)}>แก้<span className="sr-only"> {a.text}</span></button>
                      <button type="button" className="adm-btn" onClick={() => setStopping(a)}>{a.active ? 'เลิกแสดง' : 'ยกเลิก'}<span className="sr-only"> {a.text}</span></button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {stopped.length > 0 && (
              <details className="adm-fold adm-stopped">
                <summary>หยุดแล้ว {stopped.length} ประกาศ</summary>
                <ul className="adm-news">
                  {stopped.map((a) => (
                    <li key={a.id}>
                      <p>{a.text}</p>
                      <p className="adm-note">{a.stoppedBy} หยุดเมื่อ {when(a.stoppedAt)}</p>
                      <button type="button" className="adm-btn" onClick={() => reuse(a)}>ใช้ข้อความนี้อีกครั้ง<span className="sr-only"> {a.text}</span></button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            </>
          )}
        </Loaded>
      </Card>

      {asking && (
        <Confirm
          title={draft.from ? 'ตั้งเวลาประกาศ' : 'ส่งประกาศถึงทุกคน'} yes={same ? 'ส่งซ้ำอีกครั้ง' : draft.from ? 'ตั้งเวลา' : 'ส่งเลย'} onClose={() => setAsking(false)}
          onYes={async () => {
            const { text, from, endsAt } = draft;
            const known = new Set(load.data?.items.map((a) => a.id));
            const sentList = await adminApi
              .announce({ text, tone: form.tone, ...(from && { startsAt: from.toISOString() }), endsAt, ...(same && { confirm: true }) })
              .catch((err: unknown) => {
                if (err instanceof SameAnnouncement) setFound(err.item);
                throw err;
              });
            const { items, id } = sentList;
            set(sentList);
            setForm(blank());
            const sent = id ?? items.find((a) => a.text === text && !known.has(a.id))?.id;
            say(from ? `ตั้งเวลาประกาศแล้ว จะเริ่ม ${when(from.toISOString())} น.` : 'ส่งประกาศแล้ว', sent === undefined ? undefined : async () => set(await adminApi.stopAnnouncement(sent)));
          }}
        >
          <AnnouncementBar item={{ id: 0, text: draft.text, tone: form.tone }} />
          {same && <SameNote of={same} />}
          <p>สมาชิกทุกคนจะเห็น{draft.from ? `ตั้งแต่ ${when(draft.from.toISOString())} น.` : 'ทันทีที่เปิดเกม'} จนถึง {when(draft.endsAt)} น. แก้หรือเลิกแสดงก่อนได้</p>
        </Confirm>
      )}
      {editing && <Edit item={editing} onSaved={set} onClose={() => setEditing(null)} />}
      {stopping && (
        <Confirm
          title={stopping.active ? 'เลิกแสดงประกาศ' : 'ยกเลิกประกาศที่ตั้งเวลาไว้'} yes={stopping.active ? 'เลิกแสดง' : 'ยกเลิกประกาศ'} onClose={() => setStopping(null)}
          onYes={async () => {
            set(await adminApi.stopAnnouncement(stopping.id));
            say(stopping.active ? 'เลิกแสดงประกาศแล้ว' : 'ยกเลิกประกาศแล้ว');
          }}
        >
          <p>“{stopping.text}”</p>
          <p>{stopping.active ? 'ประกาศจะหายจากเกมของทุกคน' : 'ประกาศนี้จะไม่แสดงเมื่อถึงเวลา'} ถ้าต้องการอีกครั้งให้ส่งใหม่</p>
        </Confirm>
      )}
    </div>
  );
}

const SameNote = ({ of }: { of: Pick<Announcement, 'startsAt' | 'endsAt'> }) => (
  <p className="adm-warn"><span><b>ข้อความนี้{isAhead(of) ? 'ตั้งเวลาไว้แล้ว' : 'กำลังแสดงอยู่แล้ว'}</b> ถึง {when(of.endsAt)} น. ไม่ต้องส่งซ้ำก็ได้</span></p>
);

function Edit({ item, onSaved, onClose }: { item: Announcement; onSaved: (list: AnnouncementList) => void; onClose: () => void }) {
  const { say } = useAdmin();
  const [first] = useState(() => formOf(item));
  const [form, setForm] = useState(first);
  const [found, setFound] = useState<SameAnnouncement['item'] | null>(null);
  const started = !isAhead(item);
  const now = read(form);
  const patch: Partial<AnnouncementDraft> = {};
  if (now.text !== item.text) patch.text = now.text;
  if (form.tone !== item.tone) patch.tone = form.tone;
  if (!started && (form.start !== first.start || form.startAt !== first.startAt)) patch.startsAt = (now.from ?? new Date()).toISOString();
  if (form.until !== first.until || form.date !== first.date) patch.endsAt = now.endsAt;
  return (
    <Confirm
      title="แก้ประกาศ" yes={found ? 'บันทึกแม้ซ้ำกัน' : 'บันทึก'} disabled={!now.good || Object.keys(patch).length === 0} onClose={onClose}
      onYes={async () => {
        const saved = await adminApi.editAnnouncement(item.id, { ...patch, ...(found && { confirm: true }) }).catch((err: unknown) => {
          if (err instanceof SameAnnouncement) setFound(err.item);
          throw err;
        });
        onSaved(saved);
        const was = Object.fromEntries(Object.keys(patch).map((k) => [k, item[k as keyof AnnouncementDraft]])) as Partial<AnnouncementDraft>;
        say('แก้ประกาศแล้ว', async () => onSaved(await adminApi.editAnnouncement(saved.id, { ...was, confirm: true })));
      }}
    >
      <Fields form={form} started={started} onChange={(next) => { setForm(next); setFound(null); }} />
      {found && <SameNote of={found} />}
      {started && patch.text !== undefined && <p className="adm-note">คนที่ปิดประกาศเดิมไปแล้วจะเห็นข้อความใหม่นี้อีกครั้ง</p>}
    </Confirm>
  );
}
