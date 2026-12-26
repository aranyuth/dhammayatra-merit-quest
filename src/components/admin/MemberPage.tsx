/** หน้าของสมาชิกหนึ่งคน: วันที่มา เช็กอินให้ และเรื่องบัญชี */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, Check, ChevronRight, Copy, ImageOff } from 'lucide-react';
import {
  adminApi, typedCode, type LinkPreview, type MemberCheckin, type MemberDetail, type MergeCounts, type MergePreview, type RemovedPoints,
} from '../../lib/admin';
import { Card, Confirm, Dialog, Empty, Face, Loaded, Problem, Waiting, copyText, useAct, useAdmin, useLoad } from './kit';
import { METHOD, SOURCE, actionName, auditTarget, clock, num, shortDate, todayInThailand, when } from './words';

type Task = 'picture' | 'name' | 'pin' | 'link' | 'unlink' | 'merge' | 'unmerge' | 'test' | 'disable';
type Open = { day: number } | { came: MemberCheckin } | { task: Task } | null;
export const REASONS = ['ลืมสแกน', 'มือถือมีปัญหา', 'ไม่มีมือถือ'];

const BONUS = (points: number) => (points > 0 ? ` ได้รางวัลมาต่อเนื่องและชวนเพื่อนอีก ${num(points)} ดวงบุญ` : '');

export function MemberPage({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => void }) {
  const { owner, say, go } = useAdmin();
  const load = useLoad((signal) => adminApi.member(id, signal), id);
  const stops = useLoad((signal) => adminApi.stops(signal), 'stops');
  const [open, setOpen] = useState<Open>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const loaded = load.data !== null;
  useEffect(() => {
    if (loaded) title.current?.focus();
  }, [loaded]);

  const today = todayInThailand();
  const stopOf = (day: number) => stops.data?.stops.find((s) => s.day === day);
  const started = (day: number) => {
    const s = stopOf(day);
    return Boolean(s && s.unlockDate <= today);
  };
  const todayStop = stops.data?.stops.find((s) => s.unlockDate === today);
  const dayName = (day: number) => {
    const s = stopOf(day);
    return s ? `${shortDate(s.unlockDate)} ${s.title}` : '';
  };
  const setCheckins = (checkins: MemberDetail['checkins']) => {
    load.setData((prev) => prev && { ...prev, checkins });
    load.reload();
    onChanged();
  };
  const setVolunteer = (volunteer: MemberDetail['volunteer']) => {
    load.setData((prev) => prev && { ...prev, volunteer });
    load.reload();
    onChanged();
  };

  return (
    <div className="adm-member-page">
      <button type="button" className="adm-btn adm-back" onClick={onBack}><ArrowLeft className="w-5 h-5" aria-hidden="true" /> รายชื่อสมาชิก</button>
      <Loaded load={load} rows={5}>
        {(d) => {
          const v = d.volunteer;
          const came = new Map(d.checkins.map((c) => [c.day, c]));
          const missing = todayStop && !came.has(todayStop.day) && !v.disabled;
          return (
            <div className="space-y-4">
              <section className="adm-card" aria-label="ข้อมูลสมาชิก">
                <div className="flex items-start gap-3">
                  <Face of={v} />
                  <div className="min-w-0 flex-1">
                    <h2 ref={title} tabIndex={-1} className="adm-person">{v.displayName}</h2>
                    <p className="adm-note">{[v.team, v.level].filter(Boolean).join(' · ')}</p>
                    <p className="adm-note">{SOURCE[v.source]}{v.memberCode && ` · รหัส ${v.memberCode}`}</p>
                    {v.formerName && <p className="adm-note">ชื่อเดิมก่อนยืนยัน: {v.formerName}</p>}
                    {v.ownPicture && <button type="button" className="adm-link" onClick={() => setOpen({ task: 'picture' })}><ImageOff className="w-4 h-4" aria-hidden="true" /> เอารูปโปรไฟล์ออก</button>}
                  </div>
                </div>
                {v.disabled && <p className="adm-warn mt-3">{v.mergedInto ? 'บัญชีนี้รวมเข้ากับอีกบัญชีแล้ว' : 'บัญชีนี้ปิดไว้ เข้าเกมไม่ได้และไม่อยู่ในตัวเลขใด'}{v.mergedInto && <button type="button" className="adm-link" onClick={() => go('members', v.mergedInto ?? '')}>เปิดบัญชีที่ใช้อยู่</button>}</p>}
                {owner && d.mergeUndo && <p className="adm-warn mt-3"><span>{d.mergeUndo.by} รวม <b>{d.mergeUndo.fromName}</b> เข้าบัญชีนี้ {when(d.mergeUndo.at)} น. <button type="button" className="adm-link" onClick={() => setOpen({ task: 'unmerge' })}>แยกกลับเป็นสองบัญชี</button></span></p>}
                {v.isTest && <p className="adm-warn mt-3">บัญชีทดสอบ ไม่ถูกนับในตัวเลขใด</p>}
                <dl className="adm-person-nums">
                  <div><dt>วันที่มา</dt><dd>{num(v.days)}</dd></div>
                  <div><dt>ภารกิจ</dt><dd>{num(v.missions)}</dd></div>
                  <div><dt>ลานแสง</dt><dd>{num(d.court.levels)}</dd></div>
                  <div><dt>ดวงบุญ</dt><dd>{num(v.merit)}</dd></div>
                </dl>
                {missing && (
                  <button type="button" className="rbk-btn rbk-btn-gold w-full mt-3" onClick={() => setOpen({ day: todayStop.day })}>
                    <Check className="w-5 h-5" aria-hidden="true" /> เช็กอินวันนี้ให้
                  </button>
                )}
                {todayStop && came.has(todayStop.day) && <p className="adm-allgood mt-2"><Check className="w-5 h-5" aria-hidden="true" /> วันนี้เช็กอินแล้ว</p>}
              </section>

              <Card title="วันที่มา" note={v.disabled ? undefined : 'แตะวันที่ขาดเพื่อเช็กอินให้ แตะวันที่มาแล้วเพื่อดูรูปหรือเอาออก'}>
                {stops.error && <Problem text={stops.error} onRetry={stops.reload} />}
                <ul className="adm-daygrid">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
                    const c = came.get(day);
                    const can = c ? true : started(day) && !v.disabled;
                    const label = `วันที่ ${day} ${dayName(day)} ${c ? `มาแล้ว ${METHOD[c.method]} ${when(c.at)}${c.photoUrl ? ' มีรูป' : ''}` : started(day) ? 'ยังไม่ได้เช็กอิน' : 'ยังไม่ถึงวัน'}`;
                    return (
                      <li key={day}>
                        <button type="button" aria-label={label} title={label} data-came={Boolean(c) || undefined} disabled={!can} onClick={() => setOpen(c ? { came: c } : { day })}>
                          {day}{c && (c.photoUrl ? <Camera className="w-4 h-4" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />)}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {!stops.loading && !stops.data?.stops.some((s) => s.unlockDate <= today) && <p className="adm-note mt-3">งานยังไม่เริ่ม จึงยังเช็กอินให้ใครไม่ได้</p>}
              </Card>

              {owner && (
                <Card title="จัดการบัญชี">
                  <ul className="adm-tasks">
                    <Do name="แก้ชื่อหรือแผนก" about="แก้คำสะกดหรือย้ายแผนก" onClick={() => setOpen({ task: 'name' })} />
                    {v.source !== 'vpeace_verified' && <Do name="ยืนยันกับ V-PEACE" about="ผูกกับรายชื่อสมาชิกจริงด้วยรหัส" onClick={() => setOpen({ task: 'link' })} />}
                    {v.source === 'vpeace_verified' && v.formerName && <Do name="เลิกผูกกับ V-PEACE" about={`กลับไปใช้ชื่อเดิม ${v.formerName}`} onClick={() => setOpen({ task: 'unlink' })} />}
                    {v.source !== 'vpeace_verified' && <Do name="ตั้ง PIN ใหม่" about="เมื่อสมาชิกลืม PIN" onClick={() => setOpen({ task: 'pin' })} />}
                    {!v.disabled && <Do name="รวมบัญชีซ้ำ" about="ย้ายบุญจากอีกบัญชีมาไว้ที่นี่" onClick={() => setOpen({ task: 'merge' })} />}
                    <Do name={v.isTest ? 'เลิกเป็นบัญชีทดสอบ' : 'ตั้งเป็นบัญชีทดสอบ'} about={v.isTest ? 'กลับมานับในตัวเลข' : 'ไม่นับในตัวเลขและอันดับ'} onClick={() => setOpen({ task: 'test' })} />
                    {!v.mergedInto && <Do name={v.disabled ? 'เปิดบัญชีอีกครั้ง' : 'ปิดบัญชี'} about={v.disabled ? 'กลับมาใช้งานได้ บุญอยู่ครบ' : 'เข้าเกมไม่ได้ เปิดคืนได้เสมอ'} onClick={() => setOpen({ task: 'disable' })} />}
                  </ul>
                </Card>
              )}

              <Card title="ประวัติการแก้ไข" note="สิ่งที่ผู้จัดงานเคยทำกับบัญชีนี้">
                {d.history.length === 0 ? <Empty>ยังไม่เคยมีการแก้ไข</Empty> : (
                  <ul className="adm-log">
                    {d.history.map((h) => <li key={h.id}><b>{actionName(h.action)}</b> {auditTarget(h).text}<span>{h.actorName} · {when(h.createdAt)}</span></li>)}
                  </ul>
                )}
              </Card>

              {open && 'day' in open && (
                <AddCheckin
                  name={v.displayName}
                  day={open.day}
                  where={dayName(open.day)}
                  onClose={() => setOpen(null)}
                  onSave={async (reason) => {
                    const day = open.day;
                    const added = await adminApi.addCheckin(id, day, reason);
                    setCheckins(added.checkins);
                    const undo = async () => setCheckins((await adminApi.removeCheckin(id, day, 'เลิกทำทันที')).checkins);
                    say(`เช็กอินวันที่ ${day} ให้ ${v.displayName} แล้ว${BONUS(added.bonusPoints)}`, undo);
                  }}
                />
              )}
              {open && 'came' in open && (
                <CameDay
                  id={id}
                  name={v.displayName}
                  c={open.came}
                  where={dayName(open.came.day)}
                  onClose={() => setOpen(null)}
                  onRemove={async (reason) => {
                    const { checkins, removed } = await adminApi.removeCheckin(id, open.came.day, reason);
                    setCheckins(checkins);
                    say(`เอาเช็กอินวันที่ ${open.came.day} ออกแล้ว ลดไป ${num(removed.total)} ดวงบุญ`);
                  }}
                  onPhoto={async () => {
                    setCheckins((await adminApi.removePhoto(id, open.came.day)).checkins);
                    say(`เอารูปวันที่ ${open.came.day} ออกแล้ว`);
                  }}
                />
              )}
              {open && 'task' in open && open.task === 'unmerge' && d.mergeUndo && (
                <UnmergeDialog
                  id={d.mergeUndo.id} until={d.mergeUndo.until} onClose={() => setOpen(null)}
                  onDone={() => {
                    load.reload();
                    onChanged();
                  }}
                />
              )}
              {open && 'task' in open && open.task !== 'unmerge' && <TaskDialog task={open.task} v={v} onClose={() => setOpen(null)} onDone={setVolunteer} />}
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}

function Do({ name, about, onClick }: { name: string; about: string; onClick: () => void }) {
  return (
    <li><button type="button" className="adm-choice" onClick={onClick}><span><b>{name}</b>{about}</span><ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" /></button></li>
  );
}

/** เหตุผลเลือกได้จากที่พบบ่อย หรือพิมพ์เอง */
export function Reason({ options, value, onChange }: { options: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <fieldset>
      <legend className="adm-label">เพราะอะไร</legend>
      <div className="adm-chips">
        {options.map((r) => <button key={r} type="button" aria-pressed={value === r} onClick={() => onChange(r)}>{r}</button>)}
      </div>
      <input className="adm-field" aria-label="เหตุผลอื่น" placeholder="หรือพิมพ์เหตุผลอื่น" maxLength={120} value={options.includes(value) ? '' : value} onChange={(e) => onChange(e.target.value)} />
    </fieldset>
  );
}

interface DayDialog {
  name: string;
  day: number;
  where: string;
  onSave: (reason: string) => Promise<void>;
  onClose: () => void;
}
function AddCheckin({ name, day, where, onSave, onClose }: DayDialog) {
  const { owner } = useAdmin();
  const [reason, setReason] = useState(REASONS[0]);
  return (
    <Confirm title={`เช็กอินวันที่ ${day} ให้`} yes="เช็กอินให้" disabled={!reason.trim()} onYes={() => onSave(reason.trim())} onClose={onClose}>
      <p><b>{name}</b><br />{where}</p>
      <p>จะได้ดวงบุญเหมือนมาเช็กอินเอง{!owner && ' ถ้ากดผิดคน เอาออกเองได้ภายใน 10 นาที'}</p>
      <Reason options={REASONS} value={reason} onChange={setReason} />
    </Confirm>
  );
}

const REMOVE_REASONS = ['กดผิดคน', 'กดผิดวัน'];
/** วันที่มาแล้ว: ใครเช็กอินให้ รูปที่ถ่าย และเอาออกเมื่อผิด โดยบอกดวงบุญที่จะหายก่อนเสมอ */
function CameDay({ id, name, c, where, onRemove, onPhoto, onClose }: {
  id: string; name: string; c: MemberCheckin; where: string; onRemove: (reason: string) => Promise<void>; onPhoto: () => Promise<void>; onClose: () => void;
}) {
  const load = useLoad((signal) => adminApi.removal(id, c.day, signal), `${id}-${c.day}`);
  const [reason, setReason] = useState(REMOVE_REASONS[0]);
  const [step, setStep] = useState<'' | 'photo'>('');
  const { busy, error, act } = useAct();
  if (step === 'photo') {
    return (
      <Confirm title="เอารูปเช็กอินออก" yes="เอารูปออก" danger onYes={onPhoto} onClose={onClose}>
        <img src={c.photoUrl} alt={`รูปเช็กอินวันที่ ${c.day} ของ ${name}`} className="adm-photo" />
        <p>รูปจะหายจากเกมและเอากลับมาไม่ได้ เช็กอินและดวงบุญของ <b>{name}</b> ยังอยู่ครบ</p>
      </Confirm>
    );
  }
  return (
    <Dialog title={`วันที่ ${c.day} มาแล้ว`} onClose={onClose} busy={busy}>
      <p><b>{name}</b><br />{where}<br />{c.addedBy ? `${c.addedBy} เช็กอินให้` : METHOD[c.method]} · {when(c.at)}</p>
      {c.photoUrl && (
        <div className="space-y-2">
          <img src={c.photoUrl} alt={`รูปเช็กอินวันที่ ${c.day} ของ ${name}`} className="adm-photo" />
          <button type="button" className="adm-btn" onClick={() => setStep('photo')}><ImageOff className="w-5 h-5" aria-hidden="true" /> เอาเฉพาะรูปออก</button>
        </div>
      )}
      <Loaded load={load} rows={2}>
        {(r) => !r.allowed ? <p className="adm-warn">{r.reason}</p> : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void act(() => onRemove(reason.trim())).then((ok) => ok && onClose());
            }}
          >
            <p className="adm-warn">
              <span>
                ถ้าเอาเช็กอินออก {name} จะเหลือน้อยลง <b>{num(r.points.total)} ดวงบุญ</b> ({lost(r.points)})
                {r.streaks.length > 0 && ` เพราะจะไม่ครบ ${r.streaks.join(' และ ')} วันต่อเนื่องแล้ว`} ภารกิจของวันนั้นยังอยู่ เช็กอินให้ใหม่ได้ภายหลัง
              </span>
            </p>
            {r.undoUntil && <p className="adm-note">คุณเช็กอินให้เอง จึงเอาออกได้ถึง {clock(new Date(r.undoUntil))} น. หลังจากนั้นต้องขอเจ้าของงาน</p>}
            <Reason options={REMOVE_REASONS} value={reason} onChange={setReason} />
            {error && <Problem text={error} />}
            <div className="adm-actions">
              <button type="button" className="adm-btn" disabled={busy} onClick={onClose}>ไม่ทำ</button>
              <button type="submit" className="rbk-btn rbk-btn-crimson" disabled={busy || !reason.trim()}>{busy ? 'กำลังบันทึก…' : 'เอาเช็กอินออก'}</button>
            </div>
          </form>
        )}
      </Loaded>
    </Dialog>
  );
}
/** 'เช็กอิน 60, รูป 10, มาต่อเนื่อง 30' */
const lost = (p: RemovedPoints): string =>
  ([['checkin', 'เช็กอิน'], ['photo', 'รูป'], ['streak', 'รางวัลมาต่อเนื่อง']] as const).filter(([k]) => p[k] > 0).map(([k, name]) => `${name} ${num(p[k])}`).join(', ');

interface TaskProps {
  v: MemberDetail['volunteer'];
  onDone: (v: MemberDetail['volunteer']) => void;
  onClose: () => void;
}
function TaskDialog({ task, ...rest }: TaskProps & { task: Exclude<Task, 'unmerge'> }) {
  // ข้อความในหน้าต่างเป็นของตอนที่เปิด ไม่พลิกตามผลที่เพิ่งบันทึก
  const [v] = useState(rest.v);
  const props = { ...rest, v };
  const { onDone, onClose } = props;
  const { say } = useAdmin();
  const patch = async (what: Parameters<typeof adminApi.editMember>[1]) => onDone((await adminApi.editMember(v.id, what)).volunteer);
  if (task === 'picture') {
    return (
      <Confirm
        title="เอารูปโปรไฟล์ออก" yes="เอารูปออก" danger onClose={onClose}
        onYes={async () => {
          onDone((await adminApi.removePicture(v.id)).volunteer);
          say(`เอารูปของ ${v.displayName} ออกแล้ว`);
        }}
      >
        {v.avatarUrl && <img src={v.avatarUrl} alt={`รูปโปรไฟล์ของ ${v.displayName}`} className="adm-photo adm-photo-face" />}
        <p>รูปที่ <b>{v.displayName}</b> ใส่เองจะหายไปและเอากลับมาไม่ได้ เกมจะแสดงรูปจาก V-PEACE หรือสัญลักษณ์เดิมแทน สมาชิกใส่รูปใหม่เองได้</p>
      </Confirm>
    );
  }
  if (task === 'name') return <NameDialog {...props} />;
  if (task === 'pin') return <PinDialog {...props} />;
  if (task === 'link') return <LinkDialog {...props} />;
  if (task === 'merge') return <MergeDialog {...props} />;
  if (task === 'unlink') {
    return (
      <Confirm
        title="เลิกผูกกับ V-PEACE" yes="เลิกผูก" onClose={onClose}
        onYes={async () => {
          onDone((await adminApi.unlink(v.id)).volunteer);
          say(`กลับไปใช้ชื่อ ${v.formerName} แล้ว`);
        }}
      >
        <p>ชื่อจะกลับเป็น <b>{v.formerName}</b> และไม่ผูกกับรหัส {v.memberCode} อีก บุญและวันที่มาอยู่ครบ ผูกใหม่ได้ภายหลัง</p>
      </Confirm>
    );
  }
  if (task === 'test') {
    const next = !v.isTest;
    return (
      <Confirm
        title={next ? 'ตั้งเป็นบัญชีทดสอบ' : 'เลิกเป็นบัญชีทดสอบ'} yes="ยืนยัน" onClose={onClose}
        onYes={async () => {
          await patch({ isTest: next });
          say(next ? 'ตั้งเป็นบัญชีทดสอบแล้ว' : 'กลับมานับในตัวเลขแล้ว', () => patch({ isTest: !next }));
        }}
      >
        <p><b>{v.displayName}</b> {next ? 'จะไม่ถูกนับในตัวเลขของหน้านี้และไม่อยู่ในอันดับ ยังเล่นได้ตามปกติ' : 'จะกลับมานับในตัวเลขและอันดับ'}</p>
      </Confirm>
    );
  }
  const next = !v.disabled;
  return (
    <Confirm
      title={next ? 'ปิดบัญชี' : 'เปิดบัญชีอีกครั้ง'} yes={next ? 'ปิดบัญชี' : 'เปิดบัญชี'} danger={next} onClose={onClose}
      onYes={async () => {
        await patch({ disabled: next });
        say(next ? 'ปิดบัญชีแล้ว' : 'เปิดบัญชีแล้ว', () => patch({ disabled: !next }));
      }}
    >
      <p><b>{v.displayName}</b> {next ? 'จะเข้าเกมไม่ได้ และหายจากอันดับกับตัวเลขทั้งหมด บุญที่สะสมไว้ไม่ถูกลบ เปิดคืนได้เสมอ' : 'จะเข้าเกมได้อีกครั้ง บุญอยู่ครบเหมือนเดิม'}</p>
    </Confirm>
  );
}

function NameDialog({ v, onDone, onClose }: TaskProps) {
  const { say } = useAdmin();
  const [name, setName] = useState(v.displayName);
  const [team, setTeam] = useState(v.team);
  const same = name.trim() === v.displayName && team.trim() === v.team;
  const was = { displayName: v.displayName, teamName: v.team };
  return (
    <Confirm
      title="แก้ชื่อหรือแผนก" yes="บันทึก" disabled={same || !name.trim() || !team.trim()} onClose={onClose}
      onYes={async () => {
        onDone((await adminApi.editMember(v.id, { displayName: name.trim(), teamName: team.trim() })).volunteer);
        say('บันทึกแล้ว', async () => onDone((await adminApi.editMember(v.id, was)).volunteer));
      }}
    >
      <label className="adm-label">ชื่อที่แสดงในเกม<input className="adm-field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="adm-label">แผนก<input className="adm-field" maxLength={80} value={team} onChange={(e) => setTeam(e.target.value)} /></label>
      {v.source === 'self_registered' && name.trim() !== v.displayName && <p className="adm-warn">สมาชิกที่สมัครเองเข้าเกมด้วยชื่อและ PIN ต้องบอกให้ใช้ชื่อใหม่นี้</p>}
    </Confirm>
  );
}

function PinDialog({ v, onClose }: TaskProps) {
  const [pin, setPin] = useState('');
  const { busy, error, act } = useAct();
  return (
    <Dialog title={pin ? 'PIN ใหม่' : 'ตั้ง PIN ใหม่'} onClose={onClose} busy={busy}>
      {pin ? (
        <>
          <p>บอก PIN นี้ให้ <b>{v.displayName}</b> ปิดหน้าต่างแล้วจะเปิดดูอีกไม่ได้</p>
          <p role="status" className="adm-code text-center">{pin}</p>
          <button type="button" className="rbk-btn rbk-btn-gold w-full" onClick={onClose}>จดแล้ว ปิดหน้าต่าง</button>
        </>
      ) : (
        <>
          <p>PIN เดิมของ <b>{v.displayName}</b> จะใช้ไม่ได้ทันที ระบบจะสุ่ม PIN ใหม่และแสดงให้ดูครั้งเดียว</p>
          {error && <Problem text={error} />}
          <div className="adm-actions">
            <button type="button" className="adm-btn" disabled={busy} onClick={onClose}>ไม่ทำ</button>
            <button type="button" className="rbk-btn rbk-btn-gold" disabled={busy} onClick={() => void act(async () => setPin((await adminApi.resetPin(v.id)).pin))}>{busy ? 'กำลังตั้ง…' : 'ตั้ง PIN ใหม่'}</button>
          </div>
        </>
      )}
    </Dialog>
  );
}

function LinkDialog({ v, onDone, onClose }: TaskProps) {
  const { say } = useAdmin();
  const [code, setCode] = useState('');
  const [found, setFound] = useState<LinkPreview | null>(null);
  const { busy, error, act } = useAct();
  const save = () => act(async () => {
    if (!found) return;
    const linked = (await adminApi.link(v.id, found.member.memberCode)).volunteer;
    onDone(linked);
    say(`ยืนยัน ${found.member.fullName} แล้ว`, linked.formerName ? async () => onDone((await adminApi.unlink(v.id)).volunteer) : undefined);
  });
  return (
    <Dialog title="ยืนยันกับ V-PEACE" onClose={onClose} busy={busy}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (found) void save().then((ok) => ok && onClose());
          else void act(async () => setFound(await adminApi.linkPreview(v.id, typedCode(code))));
        }}
      >
        <label className="adm-label">รหัสสมาชิก V-PEACE ของ {v.displayName}
          <input
            className="adm-field" inputMode="numeric" autoComplete="off" value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setFound(null);
            }}
          />
        </label>
        <div role="status">
          {found && (
            <div className="adm-found">
              <Face of={{ avatarUrl: found.member.avatarUrl, avatarEmoji: '' }} />
              <p><b>{found.member.fullName}</b><br />{found.member.department} · {found.member.level}</p>
            </div>
          )}
        </div>
        {found?.conflict && <p className="adm-warn">รหัสนี้ผูกกับบัญชี “{found.conflict.displayName}” อยู่แล้ว ถ้าเป็นคนเดียวกัน ให้ใช้ “รวมบัญชีซ้ำ”</p>}
        {found && !found.conflict && <p>ใช่คนนี้หรือไม่ ถ้าใช่ ชื่อและแผนกในเกมจะเปลี่ยนตามรายชื่อ V-PEACE บุญอยู่ครบ</p>}
        {error && <Problem text={error} />}
        <div className="adm-actions">
          <button type="button" className="adm-btn" disabled={busy} onClick={onClose}>ไม่ทำ</button>
          <button type="submit" className="rbk-btn rbk-btn-gold" disabled={busy || !code.trim() || Boolean(found?.conflict)}>{busy ? 'รอสักครู่…' : found ? 'ใช่ ยืนยันเลย' : 'ค้นหารหัส'}</button>
        </div>
      </form>
    </Dialog>
  );
}

const MOVES: [keyof MergeCounts, string][] = [
  ['checkins', 'วันที่มา'], ['missions', 'ภารกิจ'], ['posts', 'โพสต์'], ['replies', 'คำตอบ'], ['reactions', 'การอนุโมทนา'],
  ['rewards', 'รางวัล'], ['games', 'คะแนนเกม'], ['court', 'ลานแสง'], ['courtShares', 'ลานที่จัด'],
];
/** แยกบัญชีที่รวมผิดกลับ ระบบคืนให้ตรงของเดิมทุกอย่าง หรือไม่ทำเลยพร้อมบอกเหตุผล */
function UnmergeDialog({ id, until, onDone, onClose }: { id: string; until: string; onDone: () => void; onClose: () => void }) {
  const { say } = useAdmin();
  const load = useLoad((signal) => adminApi.unmergePreview(id, signal), id);
  const p = load.data;
  return (
    <Confirm
      title="แยกกลับเป็นสองบัญชี" yes="แยกกลับ" disabled={!p?.allowed} onClose={onClose}
      onYes={async () => {
        const { volunteer, from } = await adminApi.unmerge(id);
        onDone();
        say(`แยก ${from.displayName} ออกจาก ${volunteer.displayName} แล้ว`);
      }}
    >
      <Loaded load={load} rows={2}>
        {({ allowed, reason, from, into }) => allowed
          ? <p><b>{from.displayName}</b> และ <b>{into.displayName}</b> จะกลับไปเป็นเหมือนก่อนรวมทุกอย่าง ทำได้ถึง {when(until)} น.</p>
          : <p className="adm-warn">{reason}</p>}
      </Loaded>
    </Confirm>
  );
}

/** เลือกบัญชีซ้ำ → ดูว่าอะไรจะย้าย → ยืนยัน แยกกลับได้ในเวลาจำกัด */
function MergeDialog({ v, onDone, onClose }: TaskProps) {
  const { say } = useAdmin();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setQ(typed.trim()), 300);
    return () => window.clearTimeout(t);
  }, [typed]);
  const load = useLoad(async (signal) => (q ? (await adminApi.members({ q }, signal)).items.filter((m) => m.id !== v.id && !m.disabled).slice(0, 8) : null), q);
  /** รายการบนจอเป็นของคำที่พิมพ์อยู่จริง */
  const hits = typed.trim() && load.of === q ? load.data : null;
  const [plan, setPlan] = useState<MergePreview | null>(null);
  const { busy, error, act } = useAct();
  const moved = plan ? MOVES.filter(([k]) => plan.moves[k] > 0) : [];
  const same = plan ? MOVES.filter(([k]) => plan.skipped[k] > 0) : [];
  if (plan) {
    return (
      <Confirm
        title="รวมบัญชีซ้ำ" yes="รวมเลย" danger onClose={onClose}
        onYes={async () => {
          const { volunteer, undo } = await adminApi.merge(v.id, plan.from.id);
          onDone(volunteer);
          say(`รวม ${plan.from.displayName} เข้ามาแล้ว`, undo ? async () => onDone({ ...volunteer, ...(await adminApi.unmerge(undo.id)).volunteer }) : undefined);
        }}
      >
        <p>ย้ายจาก <b>{plan.from.displayName}</b> ({num(plan.from.merit)} ดวงบุญ มา {plan.from.days} วัน)<br />มาที่ <b>{plan.into.displayName}</b> ({num(plan.into.merit)} ดวงบุญ มา {plan.into.days} วัน)</p>
        <p>{moved.length ? `ย้าย: ${moved.map(([k, name]) => `${name} ${num(plan.moves[k])}`).join(', ')}` : 'ไม่มีอะไรต้องย้าย'}{same.length > 0 && <><br />มีซ้ำทั้งสองบัญชี นับครั้งเดียว: {same.map(([k, name]) => `${name} ${num(plan.skipped[k])}`).join(', ')}</>}</p>
        <p className="adm-warn">บัญชี {plan.from.displayName} จะปิดลง แยกกลับได้ภายใน {plan.undoHours} ชั่วโมง ถ้าหลังรวมยังไม่มีการเช็กอิน ทำภารกิจ หรือแก้ไขในสองบัญชีนี้</p>
      </Confirm>
    );
  }
  return (
    <Dialog title="รวมบัญชีซ้ำ" onClose={onClose} busy={busy}>
      <p>หาอีกบัญชีของคนเดียวกัน บุญของบัญชีนั้นจะย้ายมาที่ <b>{v.displayName}</b></p>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(typed.trim());
        }}
      >
        <label className="adm-label">ชื่อบัญชีที่ซ้ำ<input type="search" enterKeyHint="search" className="adm-field" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      </form>
      {(error || load.error) && <Problem text={error || load.error} onRetry={error ? undefined : load.reload} />}
      <Waiting on={Boolean(typed.trim()) && !hits && !load.error} after={400} className="adm-note">กำลังค้นหา…</Waiting>
      <div role="status">{hits?.length === 0 ? <Empty>ไม่พบบัญชีอื่นที่ชื่อตรงกัน</Empty> : <span className="sr-only">{hits && `พบ ${hits.length} บัญชี`}</span>}</div>
      {hits && hits.length > 0 && (
        <ul className="adm-tasks">
          {hits.map((m) => <Do key={m.id} name={m.displayName} about={`${m.team} · ${num(m.merit)} ดวงบุญ มา ${m.days} วัน`} onClick={() => void act(async () => setPlan(await adminApi.mergePreview(v.id, m.id)))} />)}
        </ul>
      )}
    </Dialog>
  );
}

/** รหัสที่แสดงครั้งเดียว พร้อมปุ่มคัดลอก */
export function CopyButton({ text, name }: { text: string; name: string }) {
  const [state, setState] = useState<'' | 'ok' | 'no'>('');
  return (
    <>
      <button type="button" className="rbk-btn rbk-btn-gold w-full" onClick={async () => setState((await copyText(text)) ? 'ok' : 'no')}>
        <Copy className="w-5 h-5" aria-hidden="true" /> {state === 'ok' ? 'คัดลอกแล้ว' : name}
      </button>
      <p role="status" className="adm-note">{state === 'no' && 'เครื่องนี้คัดลอกให้ไม่ได้ แตะค้างที่ข้อความเพื่อคัดลอกเอง'}</p>
    </>
  );
}
