/** ภารกิจ: แก้ข้อความ แก้ดวงบุญ หรือซ่อนจากผู้เล่น */
import { useEffect, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { adminApi, typedNumber, type MissionDraft, type MissionItem, type MissionKind, type MissionPatch, type Missions } from '../../lib/admin';
import { Card, Clashes, Confirm, Empty, Loaded, Problem, Tabs, useAct, useAdmin, useLoad, useVersion } from './kit';
import { POINTS_RANGE, num, pointsProblem, shortDate, todayInThailand } from './words';

type Editing = { kind: MissionKind; mission: MissionItem };
/** ที่ที่จะเพิ่มภารกิจ: วันที่ หรือสายทักษะ */
type Adding = { kind: MissionKind; where: number; name: string };
const MOST_A_DAY = 8;

export function MissionsSection() {
  const { say } = useAdmin();
  const load = useLoad((signal) => adminApi.missions(signal), 'missions');
  const stops = useLoad((signal) => adminApi.stops(signal), 'stops');
  const [kind, setKind] = useState<MissionKind>('daily');
  const [day, setDay] = useState(0);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [adding, setAdding] = useState<Adding | null>(null);
  const [removing, setRemoving] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(0);
  const { busy, error, act } = useAct();
  const list = stops.data?.stops;
  useEffect(() => {
    if (list) setDay((d) => d || list.find((s) => s.unlockDate >= todayInThailand())?.day || 31);
  }, [list]);

  const put = (which: MissionKind, next: MissionItem) => load.setData((prev): Missions | null => prev && (which === 'daily'
    ? { ...prev, daily: prev.daily.map((m) => (m.id === next.id ? { ...m, ...next } : m)) }
    : { ...prev, tracks: prev.tracks.map((t) => ({ ...t, missions: t.missions.map((m) => (m.id === next.id ? { ...m, ...next } : m)) })) }));
  const save = async (which: MissionKind, id: number, patch: MissionPatch, version?: number) => {
    const { mission } = await adminApi.editMission(which, id, patch, version);
    put(which, mission);
    return mission;
  };
  const toggle = (m: MissionItem) => {
    setSaving(m.id);
    void act(async () => {
      await save(kind, m.id, { hidden: !m.hidden });
      say(m.hidden ? `แสดง “${m.title}” แล้ว` : `ซ่อน “${m.title}” แล้ว`, () => save(kind, m.id, { hidden: m.hidden }));
    });
  };
  const rows = (missions: MissionItem[]) => missions.length === 0 ? <Empty>ไม่มีภารกิจ</Empty> : (
    <ul className="adm-missions">
      {missions.map((m) => (
        <li key={m.id} data-hidden={m.hidden || undefined}>
          <h3>{m.title}</h3>
          <p>{m.description}</p>
          <p className="adm-note">{num(m.meritPoints)} ดวงบุญ · ทำแล้ว {num(m.done)} ครั้ง{m.hidden && <b> · ซ่อนอยู่</b>}</p>
          <div className="adm-row">
            <button type="button" className="adm-btn" onClick={() => setEditing({ kind, mission: m })}><Pencil className="w-5 h-5" aria-hidden="true" /> แก้<span className="sr-only"> {m.title}</span></button>
            <button type="button" className="adm-btn" disabled={busy && saving === m.id} onClick={() => toggle(m)}>
              {m.hidden ? <Eye className="w-5 h-5" aria-hidden="true" /> : <EyeOff className="w-5 h-5" aria-hidden="true" />} {m.hidden ? 'แสดงอีกครั้ง' : 'ซ่อน'}<span className="sr-only"> {m.title}</span>
            </button>
            {m.hidden && m.done === 0 && <button type="button" className="adm-btn" onClick={() => setRemoving({ kind, mission: m })}><Trash2 className="w-5 h-5" aria-hidden="true" /> ลบ<span className="sr-only"> {m.title}</span></button>}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-4">
      <p className="adm-note">ภารกิจที่ซ่อนจะหายจากหน้าผู้เล่น คนที่ทำไปแล้วไม่เสียดวงบุญ ถ้ายังไม่มีใครทำ ซ่อนแล้วลบได้</p>
      <Tabs label="ชนิดภารกิจ" value={kind} options={[['daily', 'ประจำวัน'], ['track', 'สายทักษะ']] as const} onChange={setKind} />
      {error && <Problem text={error} />}
      <Loaded load={load}>
        {(data) => kind === 'daily' ? (
          <div className="space-y-4">
            <label className="adm-label">เลือกวัน
              <select className="adm-field" value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => {
                  const s = list?.find((x) => x.day === n);
                  return <option key={n} value={n}>วันที่ {n}{s && ` · ${shortDate(s.unlockDate)} · ${s.title}`}</option>;
                })}
              </select>
            </label>
            {rows(data.daily.filter((m) => m.day === day).sort((a, b) => a.order - b.order))}
            {data.daily.filter((m) => m.day === day).length >= MOST_A_DAY
              ? <p className="adm-note">วันนี้มีครบ {MOST_A_DAY} ภารกิจแล้ว แก้ภารกิจเดิมแทนการเพิ่มได้</p>
              : <button type="button" className="adm-btn" onClick={() => setAdding({ kind: 'daily', where: day, name: `วันที่ ${day}` })}><Plus className="w-5 h-5" aria-hidden="true" /> เพิ่มภารกิจวันที่ {day}</button>}
          </div>
        ) : (
          <div className="space-y-4">{data.tracks.map((t) => <Card key={t.id} title={t.title}>{rows(t.missions)}<button type="button" className="adm-btn mt-3" onClick={() => setAdding({ kind: 'track', where: t.id, name: t.title })}><Plus className="w-5 h-5" aria-hidden="true" /> เพิ่มภารกิจ<span className="sr-only"> ใน{t.title}</span></button></Card>)}</div>
        )}
      </Loaded>
      {adding && (
        <EditMission
          into={adding.name}
          onClose={() => setAdding(null)}
          onSave={async (draft) => {
            const { mission } = await adminApi.addMission(adding.kind, adding.where, draft);
            load.reload();
            say(`เพิ่ม “${mission.title}” แล้ว`, async () => {
              await adminApi.removeMission(adding.kind, mission.id);
              load.reload();
            });
          }}
        />
      )}
      {editing && (
        <EditMission
          mission={editing.mission}
          onClose={() => setEditing(null)}
          onClash={load.reload}
          onSave={async (_, patch, version) => {
            const { kind: which, mission } = editing;
            const saved = await save(which, mission.id, patch, version);
            const was = Object.fromEntries(Object.keys(patch).map((k) => [k, mission[k as keyof MissionPatch]])) as MissionPatch;
            // เพิ่มดวงบุญแล้วลดกลับไม่ได้ถ้ามีคนทำไปแล้ว จึงไม่เสนอปุ่มที่อาจใช้ไม่ได้
            say('บันทึกภารกิจแล้ว', patch.meritPoints === undefined || mission.done === 0 ? () => save(which, mission.id, was, saved.version) : undefined);
          }}
        />
      )}
      {removing && (
        <Confirm
          title="ลบภารกิจ" yes="ลบ" danger onClose={() => setRemoving(null)}
          onYes={async () => {
            await adminApi.removeMission(removing.kind, removing.mission.id);
            load.reload();
            say(`ลบ “${removing.mission.title}” แล้ว`);
          }}
        >
          <p><b>{removing.mission.title}</b></p>
          <p>ยังไม่มีใครทำภารกิจนี้ ลบแล้วเอากลับมาไม่ได้ ถ้ายังไม่แน่ใจ ซ่อนไว้แบบนี้ต่อก็ได้</p>
        </Confirm>
      )}
    </div>
  );
}

const BLANK: MissionDraft = { title: '', description: '', guidanceTip: '', meritPoints: 10 };
/** แก้ภารกิจเดิม หรือเพิ่มใหม่เมื่อบอกว่าจะเพิ่มที่ไหน (into) */
function EditMission({ mission, into, onSave, onClash = () => undefined, onClose }: {
  mission?: MissionItem; into?: string; onSave: (draft: MissionDraft, patch: MissionPatch, version?: number) => Promise<void>; onClash?: () => void; onClose: () => void;
}) {
  const was: MissionDraft = mission ?? BLANK;
  const done = mission?.done ?? 0;
  const { clash, save } = useVersion(mission?.version, onClash);
  const [form, setForm] = useState({ title: was.title, description: was.description, guidanceTip: was.guidanceTip, meritPoints: String(was.meritPoints) });
  const wrong = pointsProblem(form.meritPoints, done > 0 ? was.meritPoints : 0);
  const draft: MissionDraft = { title: form.title.trim(), description: form.description.trim(), guidanceTip: form.guidanceTip.trim(), meritPoints: typedNumber(form.meritPoints) ?? was.meritPoints };
  const patch = Object.fromEntries(Object.entries(draft).filter(([k, v]) => v !== was[k as keyof MissionDraft])) as MissionPatch;
  return (
    <Confirm
      title={into ? `เพิ่มภารกิจ ${into}` : 'แก้ภารกิจ'} yes={into ? 'เพิ่มภารกิจ' : clash ? 'บันทึกตามที่เห็น' : 'บันทึก'}
      disabled={Boolean(wrong) || !draft.title || !draft.description || !draft.guidanceTip || Object.keys(patch).length === 0} onClose={onClose} onYes={() => save((version) => onSave(draft, patch, version))}
    >
      <Clashes
        clash={clash} names={{ title: 'ชื่อภารกิจ', description: 'สิ่งที่ต้องทำ', guidanceTip: 'คำแนะนำสั้น ๆ', meritPoints: 'ดวงบุญ' }}
        mine={(field) => form[field as keyof typeof form] ?? ''} onTake={(field, value) => setForm({ ...form, [field]: value })}
      />
      {into && <p className="adm-note">สมาชิกจะเห็นต่อท้ายภารกิจเดิมทันที เพิ่มผิดซ่อนได้เสมอ และลบได้ถ้ายังไม่มีใครทำ</p>}
      <label className="adm-label">ชื่อภารกิจ<input className="adm-field" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
      <label className="adm-label">สิ่งที่ต้องทำ<textarea rows={3} className="adm-field" maxLength={600} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <label className="adm-label">คำแนะนำสั้น ๆ ให้ทำได้ง่ายขึ้น<textarea rows={2} className="adm-field" maxLength={600} value={form.guidanceTip} onChange={(e) => setForm({ ...form, guidanceTip: e.target.value })} /></label>
      <label className="adm-label">ดวงบุญ
        <input inputMode="numeric" className="adm-field" value={form.meritPoints} aria-invalid={Boolean(wrong)} aria-describedby="adm-points" onChange={(e) => setForm({ ...form, meritPoints: e.target.value })} />
      </label>
      <p id="adm-points" className={`${wrong ? 'adm-error' : 'adm-note'} -mt-2`}>{wrong || (done > 0 ? `มีคนทำแล้ว ${num(done)} ครั้ง จึงเพิ่มได้ แต่ลดต่ำกว่า ${was.meritPoints} ไม่ได้` : POINTS_RANGE)}</p>
    </Confirm>
  );
}
