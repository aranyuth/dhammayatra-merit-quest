/** สวิตช์ลานแสงของเจ้าของงาน อยู่ที่เดียวกับลานที่สมาชิกจัด */
import { useState } from 'react';
import { adminApi, type SwitchName } from '../../lib/admin';
import { Card, Confirm, Loaded, Problem, useAct, useAdmin, useLoad } from './kit';
import { when } from './words';

const SWITCHES: { key: SwitchName; name: string }[] = [
  { key: 'court', name: 'ลานแสงทั้งหมด' },
  { key: 'courtShare', name: 'จัดลานให้เพื่อน' },
];
/** เปิดหรือปิดส่วนของเกมระหว่างงาน ไม่มีอะไรของสมาชิกหายไป */
export function Switches() {
  const { say } = useAdmin();
  const load = useLoad((signal) => adminApi.settings(signal), 'settings');
  const [closing, setClosing] = useState<SwitchName | null>(null);
  const [line, setLine] = useState('');
  const { busy, error, act } = useAct();
  const set = async (key: SwitchName, value: { on: boolean; line?: string }) => load.setData(await adminApi.setSwitch(key, value));
  const what = SWITCHES.find((s) => s.key === closing);
  return (
    <Card title="เปิดหรือปิดลานแสง" note="ปิดชั่วคราวได้เมื่อมีปัญหา หรืออยากให้ทุกคนพักจอ">
      {error && <Problem text={error} />}
      <Loaded load={load} rows={2}>
        {(data) => (
          <ul className="adm-switches">
            {SWITCHES.map(({ key, name }) => {
              const s = data[key];
              // ปิดลานแสงทั้งหมดแล้ว การจัดลานให้เพื่อนปิดตามเสมอ
              const follows = key === 'courtShare' && !data.court.on;
              return (
                <li key={key}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3>{name}</h3>
                      <p className="adm-note">{follows ? 'ปิดอยู่ตามลานแสงทั้งหมด' : s.on ? 'เปิดอยู่' : <><b>ปิดอยู่</b>{s.changedBy && s.changedAt && ` · ${s.changedBy} ${when(s.changedAt)}`}</>}</p>
                    </div>
                    {!follows && (s.on ? (
                      <button type="button" className="adm-btn shrink-0" onClick={() => { setLine(s.line); setClosing(key); }}>ปิด<span className="sr-only"> {name}</span></button>
                    ) : (
                      <button
                        type="button" className="adm-btn shrink-0" disabled={busy}
                        onClick={() => void act(async () => {
                          await set(key, { on: true });
                          say(`เปิด${name}แล้ว`, () => set(key, { on: false }));
                        })}
                      >
                        เปิด<span className="sr-only"> {name}</span>
                      </button>
                    ))}
                  </div>
                  {s.on && !follows && <p className="adm-note mt-1">{s.effect}</p>}
                  {!s.on && !follows && <p className="adm-note mt-1">สมาชิกเห็นว่า “{s.line || s.defaultLine}”</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Loaded>
      {what && load.data && (
        <Confirm
          title={`ปิด${what.name}`} yes="ปิดไว้ก่อน" onClose={() => setClosing(null)}
          onYes={async () => {
            const was = load.data?.[what.key].line ?? '';
            await set(what.key, { on: false, line: line.trim() });
            say(`ปิด${what.name}แล้ว`, () => set(what.key, { on: true, line: was }));
          }}
        >
          <p>{load.data[what.key].effect} เปิดกลับได้ทุกเมื่อ</p>
          <label className="adm-label">ข้อความที่สมาชิกจะเห็น
            <textarea rows={3} maxLength={160} className="adm-field" value={line} placeholder={load.data[what.key].defaultLine} onChange={(e) => setLine(e.target.value)} />
          </label>
          <p className="adm-note">เว้นว่างไว้ = “{load.data[what.key].defaultLine}”</p>
        </Confirm>
      )}
    </Card>
  );
}
