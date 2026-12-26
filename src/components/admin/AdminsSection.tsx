/** ผู้ดูแล: ให้หรือยกเลิกสิทธิ์ผู้ช่วย และบันทึกว่าใครทำอะไร */
import { useState } from 'react';
import { KeyRound, UserPlus } from 'lucide-react';
import { adminApi, type AdminRole, type AdminUserItem } from '../../lib/admin';
import { Card, Confirm, Dialog, Empty, Loaded, Pager, Problem, Tabs, useAct, useAdmin, useLoad } from './kit';
import { CopyButton } from './MemberPage';
import { ROLE, actionName, auditTarget, when } from './words';

const CAN: Record<AdminRole, string> = {
  staff: 'ดูตัวเลข เปิด QR ของวันนี้และพรุ่งนี้ เช็กอินให้สมาชิก ดูแลบอร์ด ตอบเรื่องแจ้ง และดาวน์โหลดข้อมูล',
  owner: 'ทำได้ทุกอย่างเหมือนคุณ รวมทั้งแก้บัญชีสมาชิก เปลี่ยนรหัส และเพิ่มหรือยกเลิกผู้ดูแล',
};

export function AdminsSection() {
  const { say, me } = useAdmin();
  const load = useLoad((signal) => adminApi.helpers(signal), 'helpers');
  const [adding, setAdding] = useState(false);
  const [own, setOwn] = useState(false);
  const [removing, setRemoving] = useState<AdminUserItem | null>(null);
  return (
    <div className="adm-two">
      <Card title="คนที่เข้าหน้านี้ได้" note={`คุณเข้าด้วยชื่อ ${me.name}`}>
        {me.isMaster && (
          <div className="adm-warn mb-4">
            <KeyRound className="w-6 h-6 shrink-0" aria-hidden="true" />
            <div>
              <p><b>คุณใช้รหัสกลางของระบบอยู่</b> มีรหัสของตัวเองแล้วบันทึกการทำงานจะขึ้นชื่อคุณ</p>
              <button type="button" className="adm-btn mt-2" onClick={() => setOwn(true)}>สร้างรหัสของฉัน</button>
            </div>
          </div>
        )}
        <button type="button" className="rbk-btn rbk-btn-gold w-full mb-4" onClick={() => setAdding(true)}><UserPlus className="w-5 h-5" aria-hidden="true" /> เพิ่มผู้ช่วย</button>
        <Loaded load={load} rows={3}>
          {({ users }) => {
            const active = users.filter((u) => !u.revokedAt);
            const gone = users.filter((u) => u.revokedAt);
            return (
              <>
                {active.length === 0 ? <Empty>ยังไม่มีผู้ช่วย เพิ่มแล้วส่งรหัสให้แต่ละคน</Empty> : (
                  <ul className="adm-helpers">
                    {active.map((u) => (
                      <li key={u.id}>
                        <p><b>{u.displayName}</b><span>{ROLE[u.role]} · รหัสลงท้าย {u.tokenHint}<br />{u.lastUsedAt ? `ใช้ล่าสุด ${when(utc(u.lastUsedAt))}` : 'ยังไม่เคยเข้าใช้'}</span></p>
                        <button type="button" className="adm-btn" onClick={() => setRemoving(u)}>ยกเลิกสิทธิ์<span className="sr-only"> {u.displayName}</span></button>
                      </li>
                    ))}
                  </ul>
                )}
                {gone.length > 0 && <p className="adm-note mt-3">ยกเลิกแล้ว: {gone.map((u) => u.displayName).join(', ')}</p>}
              </>
            );
          }}
        </Loaded>
      </Card>
      <Log />
      {adding && <AddHelper onClose={() => { setAdding(false); load.reload(); }} />}
      {own && <OwnCode onClose={() => { setOwn(false); load.reload(); }} />}
      {removing && (
        <Confirm
          title="ยกเลิกสิทธิ์" yes="ยกเลิกสิทธิ์" danger onClose={() => setRemoving(null)}
          onYes={async () => {
            await adminApi.removeHelper(removing.id);
            load.reload();
            say(`${removing.displayName} เข้าหน้านี้ไม่ได้แล้ว`);
          }}
        >
          <p><b>{removing.displayName}</b> จะเข้าหน้าผู้จัดงานไม่ได้ทันที สิ่งที่เคยทำไว้ยังอยู่ ถ้าต้องการให้กลับมา ให้เพิ่มใหม่และรับรหัสใหม่</p>
        </Confirm>
      )}
    </div>
  );
}

/** เวลาเก่าจาก SQLite เป็น UTC แต่ไม่มีตัวบอกเขต */
const utc = (t: string) => (/[zZ]|[+-]\d\d:\d\d$/.test(t) ? t : `${t.replace(' ', 'T')}Z`);

/** เจ้าของงานที่เข้าด้วยรหัสกลาง: ชวนสร้างรหัสของตัวเอง แล้วใช้ต่อบนเครื่องนี้ได้เลย */
export function OwnCode({ onClose }: { onClose: () => void }) {
  const { switchTo } = useAdmin();
  const [name, setName] = useState('');
  const [token, setToken] = useState('');
  const { busy, error, act } = useAct();
  const link = `${window.location.origin}/?admin=1`;
  return (
    <Dialog title={token ? 'รหัสของคุณ' : 'สร้างรหัสของคุณเอง'} onClose={onClose} busy={busy}>
      {token ? (
        <>
          <p>เก็บรหัสนี้ไว้กับตัว ใช้เข้าหน้านี้จากเครื่องอื่นได้ <b>ปิดหน้าต่างแล้วจะเปิดดูอีกไม่ได้</b></p>
          <p className="adm-token"><b>{token}</b></p>
          <CopyButton text={`หน้าผู้จัดงานธรรมยาตรา\n${link}\nรหัสของ${name.trim()}: ${token}`} name="คัดลอกรหัส" />
          <button
            type="button" className="adm-btn w-full"
            onClick={() => {
              onClose();
              switchTo(token);
            }}
          >
            เก็บแล้ว ใช้รหัสนี้ในเครื่องนี้ต่อ
          </button>
        </>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => setToken((await adminApi.addHelper(name.trim(), 'owner')).token));
          }}
        >
          <p>ตอนนี้คุณเข้าด้วยรหัสกลางของระบบ ถ้ามีรหัสของตัวเอง บันทึกการทำงานจะขึ้นชื่อคุณ และยกเลิกรหัสได้ทันทีเมื่อมือถือหาย</p>
          <label className="adm-label">ชื่อของคุณ<input className="adm-field" maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
          {error && <Problem text={error} />}
          <div className="adm-actions">
            <button type="button" className="adm-btn" disabled={busy} onClick={onClose}>ไว้ทีหลัง</button>
            <button type="submit" className="rbk-btn rbk-btn-gold" disabled={busy || !name.trim()}>{busy ? 'กำลังสร้าง…' : 'สร้างรหัส'}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function AddHelper({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<AdminRole>('staff');
  const [token, setToken] = useState('');
  const { busy, error, act } = useAct();
  const link = `${window.location.origin}/?admin=1`;
  if (token) {
    return (
      <Dialog title={`รหัสของ ${name.trim()}`} onClose={onClose}>
        <p>ส่งข้อความนี้ให้ {name.trim()} คนเดียว ใครมีรหัสนี้ก็เข้าได้ <b>ปิดหน้าต่างแล้วจะเปิดดูอีกไม่ได้</b></p>
        <p className="adm-token">{link}<br /><b>{token}</b></p>
        <CopyButton text={`หน้าผู้จัดงานธรรมยาตรา\n${link}\nรหัสของ${name.trim()}: ${token}\nเข้าครั้งต่อไปไม่ต้องใช้ลิงก์: กดค้างรูปโปรไฟล์มุมซ้ายบนของเกม 5 วินาที`} name="คัดลอกลิงก์และรหัส" />
        <button type="button" className="adm-btn w-full" onClick={onClose}>ส่งแล้ว ปิดหน้าต่าง</button>
      </Dialog>
    );
  }
  return (
    <Dialog title="เพิ่มผู้ช่วย" onClose={onClose} busy={busy}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => setToken((await adminApi.addHelper(name.trim(), role)).token));
        }}
      >
        <label className="adm-label">ชื่อ<input className="adm-field" maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div><p className="adm-label">สิทธิ์</p><Tabs label="สิทธิ์" value={role} options={[['staff', ROLE.staff], ['owner', ROLE.owner]] as const} onChange={setRole} /></div>
        <p role="status" className="adm-note">{CAN[role]}</p>
        {error && <Problem text={error} />}
        <div className="adm-actions">
          <button type="button" className="adm-btn" disabled={busy} onClick={onClose}>ไม่ทำ</button>
          <button type="submit" className="rbk-btn rbk-btn-gold" disabled={busy || !name.trim()}>{busy ? 'กำลังสร้าง…' : 'สร้างรหัส'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function Log() {
  const { go } = useAdmin();
  const [page, setPage] = useState(1);
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const load = useLoad((signal) => adminApi.audit({ page, actor, action }, signal), JSON.stringify([page, actor, action]));
  return (
    <Card title="บันทึกการทำงาน" note="ใครทำอะไรเมื่อไร ตามเวลาไทย">
      <div className="grid grid-cols-2 gap-2 mb-3">
        <label className="adm-label">ของใคร
          <select className="adm-field" value={actor} onChange={(e) => { setActor(e.target.value); setPage(1); }}>
            <option value="">ทุกคน</option>
            {load.data?.actors.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label className="adm-label">เรื่อง
          <select className="adm-field" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
            <option value="">ทุกเรื่อง</option>
            {load.data?.actions.map((a) => <option key={a} value={a}>{actionName(a)}</option>)}
          </select>
        </label>
      </div>
      <Loaded load={load} rows={6}>
        {(data) => data.entries.length === 0 ? <Empty>ไม่มีรายการ</Empty> : (
          <>
            <ul className="adm-log">
              {data.entries.map((h) => {
                const { memberId, text } = auditTarget(h);
                return (
                  <li key={h.id}>
                    <b>{actionName(h.action)}</b>{text && <p>{text}</p>}<span>{h.actorName} · {when(h.createdAt)}</span>
                    {memberId && <button type="button" className="adm-link" onClick={() => go('members', memberId)}>เปิดหน้าสมาชิก</button>}
                  </li>
                );
              })}
            </ul>
            <Pager page={data.page} pages={data.pages} total={data.total} unit="รายการ" busy={load.loading} onPage={setPage} />
          </>
        )}
      </Loaded>
    </Card>
  );
}
