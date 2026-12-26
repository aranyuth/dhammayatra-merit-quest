/** เช็กอินให้หลายคนพร้อมกัน: วันเดียว เหตุผลเดียว แล้วบอกผลทีละคน */
import { useState } from 'react';
import { ApiError } from '../../lib/api';
import { adminApi, type GroupCheckin } from '../../lib/admin';
import { Dialog, Loaded, Problem, useAct, useAdmin, useLoad } from './kit';
import { REASONS, Reason } from './MemberPage';
import { num, shortDate, todayInThailand } from './words';

const BATCH = 50;
const SAY: Record<GroupCheckin['status'], string> = {
  added: 'เช็กอินให้แล้ว',
  already: 'เช็กอินอยู่ก่อนแล้ว',
  disabled: 'บัญชีปิดอยู่ ไม่ได้เช็กอิน',
  notFound: 'ไม่พบบัญชีนี้แล้ว',
};

export function GroupDialog({ people, onDone, onClose, onFinish }: {
  people: ReadonlyMap<string, string>; onDone: () => void; onClose: () => void; onFinish: () => void;
}) {
  const { owner, say } = useAdmin();
  const stops = useLoad((signal) => adminApi.stops(signal), 'stops');
  const [picked, setPicked] = useState(0);
  const [reason, setReason] = useState(REASONS[0]);
  const [results, setResults] = useState<GroupCheckin[]>([]);
  const [finished, setFinished] = useState(false);
  const { busy, error, act } = useAct();
  const today = todayInThailand();
  const open = stops.data?.stops.filter((s) => s.unlockDate <= today) ?? [];
  const day = picked || open.at(-1)?.day || 0;
  const added = results.filter((r) => r.status === 'added');
  const bonus = added.reduce((sum, r) => sum + r.bonusPoints, 0);

  // ถ้าเน็ตหลุดกลางทาง กดอีกครั้งจะทำต่อเฉพาะคนที่เหลือ
  const run = () => act(async () => {
    const got = [...results];
    const left = [...people.keys()].filter((id) => !got.some((r) => r.id === id));
    for (let i = 0; i < left.length; i += BATCH) {
      got.push(...(await adminApi.checkinGroup(left.slice(i, i + BATCH), day, reason.trim())).results);
      setResults([...got]);
    }
    setFinished(true);
    onDone();
    const mine = got.filter((r) => r.status === 'added');
    if (mine.length > 0) {
      say(`เช็กอินวันที่ ${day} ให้ ${num(mine.length)} คนแล้ว`, async () => {
        // หลุดกลางทางแล้วกดอีกครั้ง: คนที่เอาออกไปแล้วไม่ใช่ปัญหา ทำต่อกับคนที่เหลือ
        for (const r of mine) {
          await adminApi.removeCheckin(r.id, day, 'เลิกทำทันที').catch((err: unknown) => {
            if (!(err instanceof ApiError && err.status === 404)) throw err;
          });
        }
        onDone();
      });
    }
  });

  if (finished) {
    const sorted = [...results].sort((a, b) => Number(a.status === 'added') - Number(b.status === 'added'));
    return (
      <Dialog title={added.length > 0 ? `เช็กอินให้ ${num(added.length)} คนแล้ว` : 'ไม่มีใครต้องเช็กอินเพิ่ม'} onClose={onFinish}>
        <p>วันที่ {day}{results.length > added.length && ` ${added.length > 0 ? 'อีก ' : ''}${num(results.length - added.length)} คนไม่ได้เพิ่ม ดูเหตุผลด้านล่าง`}{bonus > 0 && ` รวมรางวัลมาต่อเนื่องและชวนเพื่อนอีก ${num(bonus)} ดวงบุญ`}</p>
        <ul className="adm-results adm-list" tabIndex={0} aria-label="ผลของแต่ละคน">
          {sorted.map((r) => <li key={r.id}><b>{r.displayName || people.get(r.id)}</b><span>{SAY[r.status]}</span></li>)}
        </ul>
        <button type="button" className="rbk-btn rbk-btn-gold w-full" onClick={onFinish}>เสร็จแล้ว</button>
      </Dialog>
    );
  }
  return (
    <Dialog title={`เช็กอินให้ ${num(people.size)} คน`} onClose={onClose} busy={busy}>
      <Loaded load={stops} rows={2}>
        {() => open.length === 0 ? <p className="adm-warn">งานยังไม่เริ่ม จึงยังเช็กอินให้ใครไม่ได้</p> : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run();
            }}
          >
            <p className="adm-note">{[...people.values()].slice(0, 4).join(', ')}{people.size > 4 && ` และอีก ${num(people.size - 4)} คน`}</p>
            <label className="adm-label">เช็กอินของวันไหน
              <select className="adm-field" value={day} disabled={results.length > 0} onChange={(e) => setPicked(Number(e.target.value))}>
                {[...open].reverse().map((s) => <option key={s.id} value={s.day}>{s.unlockDate === today ? 'วันนี้ ' : ''}วันที่ {s.day} · {shortDate(s.unlockDate)} · {s.title}</option>)}
              </select>
            </label>
            <Reason options={REASONS} value={reason} onChange={setReason} />
            <p className="adm-note">ทุกคนได้ดวงบุญเหมือนมาเช็กอินเอง คนที่เช็กอินแล้วจะไม่ได้ซ้ำ{!owner && ' ถ้ากดผิด เอาออกเองได้ภายใน 10 นาที'}</p>
            {error && <Problem text={results.length > 0 ? `ทำไปแล้ว ${num(results.length)} คน ${error} กดอีกครั้งเพื่อทำต่อ` : error} />}
            <div className="adm-actions">
              <button type="button" className="adm-btn" disabled={busy} onClick={onClose}>ไม่ทำ</button>
              <button type="submit" className="rbk-btn rbk-btn-gold" disabled={busy || !reason.trim()}>{busy ? `กำลังบันทึก ${num(results.length)}/${num(people.size)}` : `เช็กอินให้ ${num(people.size)} คน`}</button>
            </div>
          </form>
        )}
      </Loaded>
    </Dialog>
  );
}
