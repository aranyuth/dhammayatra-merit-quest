/** วันและรหัส: QR ของแต่ละวัน แก้ข้อมูลจุด และเปลี่ยนรหัสที่เดาง่าย */
import { useState } from 'react';
import { AlertTriangle, Printer, QrCode as QrIcon } from 'lucide-react';
import { adminApi, keepQr, typedNumber, type StopCode, type StopItem, type StopPatch } from '../../lib/admin';
import { Card, Clashes, Confirm, Dialog, Loaded, useAdmin, useLoad, useVersion } from './kit';
import { PrintSheets, QrDialog } from './qr';
import { POINTS_RANGE, addDays, longDate, num, place, pointsProblem, shortDate, todayInThailand, whereOf } from './words';

type Sheet = { stop: StopItem; code: StopCode };
type Open = { kind: 'qr'; stop: StopItem; fresh?: StopCode } | { kind: 'edit' | 'code'; stop: StopItem } | { kind: 'all'; list: StopItem[] } | { kind: 'printed'; sheets: Sheet[] } | null;

export function StopsSection() {
  const { owner, say } = useAdmin();
  const load = useLoad((signal) => adminApi.stops(signal), 'stops');
  const [open, setOpen] = useState<Open>(null);
  const [done, setDone] = useState<Sheet[]>([]);
  /** วันนี้ต้องเลือกเองเสมอ แผ่นของวันนี้อาจติดอยู่หน้างานแล้ว */
  const [alsoToday, setAlsoToday] = useState(false);
  const today = todayInThailand();
  const canShow = (s: StopItem) => s.hasCode && (owner || s.unlockDate === today || s.unlockDate === addDays(today, 1));
  const put = (stop: StopItem) => load.setData((prev) => prev && { stops: prev.stops.map((s) => (s.id === stop.id ? stop : s)) });

  const batch = (list: StopItem[]) => list.filter((s) => alsoToday || s.unlockDate !== today);

  const row = (s: StopItem) => (
    <li key={s.id} className="adm-stop" data-today={s.unlockDate === today || undefined}>
      <span className="adm-stop-day" aria-hidden="true">{s.day}</span>
      <div className="min-w-0 flex-1">
        <h3><span className="sr-only">วันที่ {s.day} </span>{s.title}</h3>
        {whereOf(s) && <p>{whereOf(s)}</p>}
        <p>{shortDate(s.unlockDate)}{s.unlockDate === today && ' (วันนี้)'}{(s.unlockDate <= today || s.checkins > 0) && ` · เช็กอินแล้ว ${num(s.checkins)} คน`}</p>
        {owner && s.guessable && s.unlockDate >= today && <p className="adm-flag"><AlertTriangle className="w-4 h-4" aria-hidden="true" /> รหัสเดาง่าย</p>}
        {!s.hasCode && <p className="adm-flag"><AlertTriangle className="w-4 h-4" aria-hidden="true" /> ยังไม่มีรหัส</p>}
      </div>
      <div className="adm-stop-do">
        {canShow(s) && <button type="button" className="adm-btn" onClick={() => setOpen({ kind: 'qr', stop: s })}><QrIcon className="w-5 h-5" aria-hidden="true" /> QR<span className="sr-only"> วันที่ {s.day}</span></button>}
        {owner && <button type="button" className="adm-btn" aria-label={`เปลี่ยนรหัสวันที่ ${s.day}`} onClick={() => setOpen({ kind: 'code', stop: s })}>เปลี่ยนรหัส</button>}
        {owner && <button type="button" className="adm-btn" aria-label={`แก้ข้อมูลวันที่ ${s.day}`} onClick={() => setOpen({ kind: 'edit', stop: s })}>แก้</button>}
      </div>
    </li>
  );

  return (
    <Loaded load={load} rows={8}>
      {({ stops }) => {
        const past = stops.filter((s) => s.unlockDate < today);
        const next = stops.filter((s) => s.unlockDate >= today);
        const weak = next.filter((s) => s.guessable);
        const weakToday = weak.find((s) => s.unlockDate === today);
        return (
          <div className="space-y-4">
            {!owner && <p className="adm-note">ผู้ช่วยเปิด QR ได้เฉพาะของวันนี้และพรุ่งนี้</p>}
            {owner && weak.length > 0 && (
              <div className="adm-warn">
                <AlertTriangle className="w-6 h-6 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p><b>{weak.length} วันใช้รหัสที่เดาง่าย</b> คนที่ไม่ได้มาหน้างานอาจเดาแล้วเช็กอินได้</p>
                  <button type="button" className="adm-btn mt-2" onClick={() => { setAlsoToday(false); setOpen({ kind: 'all', list: weak }); }}>เปลี่ยนให้ทั้งหมด</button>
                </div>
              </div>
            )}
            {next.length > 0 && <Card title={past.length ? 'วันนี้และวันถัดไป' : 'ทุกวันของงาน'}><ul className="adm-stops">{next.map(row)}</ul></Card>}
            {past.length > 0 && (
              <details className="adm-card adm-fold" open={next.length === 0}>
                <summary>วันที่ผ่านมา {past.length} วัน</summary>
                <ul className="adm-stops">{past.map(row)}</ul>
              </details>
            )}
            {open?.kind === 'qr' && <QrDialog key={open.fresh?.qrToken} stop={open.stop} fresh={open.fresh} onClose={() => setOpen(null)} />}
            {open?.kind === 'edit' && (
              <EditStop
                stop={open.stop}
                onClash={load.reload}
                onClose={() => setOpen(null)}
                onSaved={(stop) => {
                  put(stop);
                  say(`บันทึกวันที่ ${stop.day} แล้ว`);
                }}
              />
            )}
            {open?.kind === 'code' && (
              <Confirm
                title={`เปลี่ยนรหัสวันที่ ${open.stop.day}`}
                yes="เปลี่ยนรหัส"
                onClose={() => setOpen((o) => (o?.kind === 'code' ? null : o))}
                onYes={async () => {
                  const fresh = await adminApi.newCode(open.stop);
                  const stop = { ...open.stop, guessable: false, hasCode: true, codeTag: fresh.codeTag };
                  put(stop);
                  if (fresh.already) say(`รหัสวันที่ ${stop.day} เปลี่ยนไปก่อนหน้านี้แล้ว นี่คือรหัสล่าสุด`);
                  setOpen({ kind: 'qr', stop, fresh });
                }}
              >
                <p>{longDate(open.stop.unlockDate)}<br />{open.stop.title}</p>
                {open.stop.unlockDate === today && <p className="adm-warn">นี่คือรหัสของวันนี้ ถ้าติดแผ่น QR ไว้แล้ว ต้องเปลี่ยนแผ่นที่หน้างานทันที</p>}
                <p><b>แผ่น QR เดิมที่พิมพ์ไว้จะใช้ไม่ได้ทันที</b> ต้องพิมพ์แผ่นใหม่ ซึ่งจะเปิดให้พิมพ์ทันที คนที่เช็กอินไปแล้วไม่กระทบ การเปลี่ยนนี้ย้อนกลับไม่ได้</p>
              </Confirm>
            )}
            {open?.kind === 'all' && (
              <Confirm
                title={open.list.length ? `เปลี่ยนรหัส ${batch(open.list).length} วัน` : 'เปลี่ยนรหัสของวันนี้'}
                yes={open.list.length ? `เปลี่ยน ${batch(open.list).length} วัน` : 'เปลี่ยนรหัส'}
                disabled={batch(open.list).length === 0}
                onClose={() => {
                  setOpen((o) => (o?.kind === 'all' ? null : o));
                  setDone([]);
                }}
                onYes={async () => {
                  // ถ้าเน็ตหลุดกลางทาง กดอีกครั้งจะทำต่อเฉพาะวันที่เหลือ
                  const fixed = [...done];
                  for (const s of batch(open.list)) {
                    if (fixed.some((x) => x.stop.id === s.id)) continue;
                    const code = await adminApi.newCode(s);
                    const stop = { ...s, guessable: false, hasCode: true, codeTag: code.codeTag };
                    keepQr(stop, code);
                    fixed.push({ stop, code });
                    setDone([...fixed]);
                    put(stop);
                  }
                  setOpen({ kind: 'printed', sheets: fixed });
                }}
              >
                {batch(open.list).length > 0 && <p>วันที่ {batch(open.list).map((s) => s.day).join(', ')} จะได้รหัสใหม่ที่เดาไม่ได้</p>}
                {weakToday && (
                  <label className="adm-check"><input type="checkbox" checked={alsoToday} disabled={done.length > 0} onChange={(e) => setAlsoToday(e.target.checked)} /><span>เปลี่ยนของวันนี้ด้วย<small>ไม่ได้เลือกไว้ให้ เพราะแผ่น QR ของวันที่ {weakToday.day} อาจติดอยู่หน้างานแล้ว ถ้าเปลี่ยน ต้องติดแผ่นใหม่แทนทันที</small></span></label>
                )}
                <p><b>แผ่น QR เดิมของวันเหล่านี้จะใช้ไม่ได้ทันที</b> เปลี่ยนเสร็จแล้วพิมพ์แผ่นใหม่ทั้งหมดได้ในครั้งเดียว คนที่เช็กอินไปแล้วไม่กระทบ การเปลี่ยนนี้ย้อนกลับไม่ได้</p>
                <p role="status">{done.length > 0 && `เปลี่ยนแล้ว ${done.length} จาก ${batch(open.list).length} วัน`}</p>
              </Confirm>
            )}
            {open?.kind === 'printed' && (
              <Dialog title={`ได้ QR ใหม่ ${open.sheets.length} วัน`} onClose={() => setOpen(null)}>
                <p>แผ่นเดิมของวันที่ {open.sheets.map((x) => x.stop.day).join(', ')} ใช้ไม่ได้แล้ว พิมพ์แผ่นใหม่เก็บไว้ใช้ตามวัน หรือเปิดทีละวันจากปุ่ม QR ภายหลังได้</p>
                <button type="button" className="rbk-btn rbk-btn-gold w-full" onClick={() => window.print()}><Printer className="w-5 h-5" aria-hidden="true" /> พิมพ์ทั้ง {open.sheets.length} แผ่น</button>
                <button type="button" className="adm-btn w-full" onClick={() => setOpen(null)}>ไว้ทีหลัง</button>
                <PrintSheets sheets={open.sheets} />
              </Dialog>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}

const FIELDS = ['title', 'landmark', 'unlockDate', 'description', 'storyTitle', 'storySubtitle', 'storyBody'] as const;
function EditStop({ stop, onSaved, onClash, onClose }: { stop: StopItem; onSaved: (stop: StopItem) => void; onClash: () => void; onClose: () => void }) {
  const { clash, save } = useVersion(stop.version, onClash);
  const was = { ...stop, landmark: place(stop.landmark) };
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map((k) => [k, was[k]])) as Record<(typeof FIELDS)[number], string>);
  const [points, setPoints] = useState(String(stop.meritPoints));
  const wrong = pointsProblem(points);
  const patch: StopPatch = {};
  for (const k of FIELDS) if (form[k].trim() !== was[k].trim()) patch[k] = form[k].trim();
  const merit = typedNumber(points);
  if (!wrong && merit !== null && merit !== stop.meritPoints) patch.meritPoints = merit;
  const set = (k: (typeof FIELDS)[number]) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  return (
    <Confirm
      title={`แก้วันที่ ${stop.day}`}
      yes={clash ? 'บันทึกตามที่เห็น' : 'บันทึก'}
      disabled={Object.keys(patch).length === 0 || Boolean(wrong) || !form.title.trim() || !form.landmark.trim() || !form.unlockDate}
      onClose={onClose}
      onYes={async () => onSaved((await save((version) => adminApi.editStop(stop.id, patch, version))).stop)}
    >
      <Clashes
        clash={clash}
        names={{ title: 'ชื่องาน', landmark: 'สถานที่', unlockDate: 'วันที่', meritPoints: 'ดวงบุญเมื่อเช็กอิน', description: 'รายละเอียดสั้น', storyTitle: 'หัวเรื่อง', storySubtitle: 'บรรทัดรอง', storyBody: 'เนื้อเรื่อง' }}
        mine={(field) => (field === 'meritPoints' ? points : field === 'unlockDate' ? longDate(form.unlockDate) : form[field as keyof typeof form] ?? '')}
        show={(value, field) => (field === 'landmark' ? place(String(value)) : field === 'unlockDate' ? longDate(String(value)) : String(value))}
        onTake={(field, value) => {
          const theirs = clash?.conflicts.find((c) => c.field === field)?.value;
          if (field === 'meritPoints') setPoints(value);
          else setForm({ ...form, [field]: field === 'unlockDate' ? String(theirs) : value });
        }}
      />
      <label className="adm-label">ชื่องาน<input className="adm-field" value={form.title} maxLength={120} onChange={set('title')} /></label>
      <label className="adm-label">สถานที่<input className="adm-field" value={form.landmark} maxLength={160} onChange={set('landmark')} /></label>
      <label className="adm-label">วันที่<input type="date" className="adm-field" value={form.unlockDate} onChange={set('unlockDate')} /></label>
      {patch.unlockDate && <p className="adm-warn">สมาชิกจะเห็นวันนี้เปิด{longDate(patch.unlockDate)} แทน{longDate(stop.unlockDate)} ถ้าในข้อความด้านล่างพิมพ์วันที่ไว้เอง ต้องแก้ตามด้วย</p>}
      <div>
        <label className="adm-label">ดวงบุญเมื่อเช็กอิน
          <input inputMode="numeric" className="adm-field" value={points} aria-invalid={Boolean(wrong)} aria-describedby="adm-stop-points" onChange={(e) => setPoints(e.target.value)} />
        </label>
        <p id="adm-stop-points" className={wrong ? 'adm-error' : 'adm-note mt-1'}>{wrong || (patch.meritPoints !== undefined ? `ใช้กับคนที่เช็กอินจากนี้ไป คนที่ได้ไปแล้วคงเดิมที่ ${stop.meritPoints}` : POINTS_RANGE)}</p>
      </div>
      <label className="adm-label">รายละเอียดสั้น<textarea rows={3} className="adm-field" value={form.description} maxLength={600} onChange={set('description')} /></label>
      <details className="adm-fold">
        <summary>เรื่องราวที่สมาชิกอ่านในวันนี้</summary>
        <div className="space-y-4 pt-1">
          <p className="adm-note">เว้นว่างไว้ได้ เกมจะใช้ชื่องานและรายละเอียดด้านบนแทน</p>
          <label className="adm-label">หัวเรื่อง<input className="adm-field" value={form.storyTitle} maxLength={120} onChange={set('storyTitle')} /></label>
          <label className="adm-label">บรรทัดรอง<input className="adm-field" value={form.storySubtitle} maxLength={160} onChange={set('storySubtitle')} /></label>
          <label className="adm-label">เนื้อเรื่อง<textarea rows={7} className="adm-field" value={form.storyBody} maxLength={2000} onChange={set('storyBody')} /></label>
        </div>
      </details>
    </Confirm>
  );
}
