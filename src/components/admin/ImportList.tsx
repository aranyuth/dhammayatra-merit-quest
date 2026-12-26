/** นำเข้ารายชื่อ V-PEACE จากไฟล์ CSV: เลือกไฟล์ → จับคู่คอลัมน์ → ดูก่อน → ยืนยัน */
import { useState, type ReactNode } from 'react';
import { Download, FileUp } from 'lucide-react';
import { FileProblem, adminApi, saveFile, type ImportPreview, type ImportUndo, type LastImport, type ListRow } from '../../lib/admin';
import { FIELDS, OpenQuote, SAMPLE, decode, fileProblem, parse, recognise, toRows, type Field, type Mapping } from './csv';
import { Confirm, Dialog, Loaded, Problem, Tabs, useAct, useAdmin, useLoad } from './kit';
import { VPEACE, num, when } from './words';

const MOST = 10_000;
const SHOWN = 100;
type Sheet = { name: string; rows: { line: number; cells: string[] }[]; /** แถวหัวตาราง -1 = ไม่มี รายชื่อเริ่มตั้งแต่แถวแรก */ head: number; unsure: boolean };
type Part = 'new' | 'changed' | 'faulty';
const CHANGED: Record<string, string> = { fullName: 'ชื่อ', department: 'แผนก', position: 'ตำแหน่ง', level: 'ประเภท', status: 'สถานะ', meritCount: 'จำนวนบุญ' };
const STATUS: Record<string, string> = { active: 'ใช้งาน', inactive: 'ไม่ใช้งาน', expired: 'หมดอายุ', other: 'อื่น ๆ' };

export function ImportList({ onClose }: { onClose: () => void }) {
  const { say } = useAdmin();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [map, setMap] = useState<Mapping | null>(null);
  const [plan, setPlan] = useState<{ rows: ListRow[]; lines: number[]; preview: ImportPreview } | null>(null);
  const [undoing, setUndoing] = useState<LastImport | null>(null);
  const { busy, error, act, setError } = useAct();

  if (undoing) return <UndoImport last={undoing} onClose={onClose} />;

  const preview = (s: Sheet, m: Mapping) => act(async () => {
    const body = s.rows.slice(s.head + 1);
    const rows = toRows(body, m);
    setPlan({ rows, lines: body.map((r) => r.line), preview: await adminApi.previewList(rows) });
  });
  const read = (file: File) => act(async () => {
    setPlan(null);
    setSheet(null);
    if (/\.xlsx?$/i.test(file.name)) throw new FileProblem('ไฟล์นี้เป็น Excel เปิดไฟล์แล้วเลือก “บันทึกเป็น” ชนิด CSV ก่อน แล้วเลือกไฟล์ CSV นั้น');
    const bytes = await file.arrayBuffer();
    const problem = fileProblem(bytes);
    if (problem) throw new FileProblem(problem);
    let rows;
    try {
      rows = parse(decode(bytes).replace(/^\uFEFF/, ''));
    } catch (err) {
      throw err instanceof OpenQuote ? new FileProblem(err.message) : err;
    }
    if (rows.length < 2) throw new FileProblem('ไฟล์นี้ไม่มีรายชื่อ ต้องมีหัวตารางหนึ่งแถวและรายชื่ออย่างน้อยหนึ่งแถว');
    if (rows.length - 1 > MOST) throw new FileProblem(`ไฟล์นี้มี ${num(rows.length - 1)} แถว นำเข้าได้ครั้งละไม่เกิน ${num(MOST)} แถว แบ่งเป็นหลายไฟล์แล้วนำเข้าทีละไฟล์`);
    const { head, map: found } = recognise(rows);
    setSheet({ name: file.name, rows, head, unsure: head < 0 });
    setMap(found);
  });

  if (plan) {
    const { counts } = plan.preview;
    const ready = counts.new + counts.changed;
    return (
      <Dialog title="ดูก่อนนำเข้า" onClose={onClose} busy={busy} wide>
        <p className="adm-note -mt-2">{sheet?.name} · อ่านได้ {num(plan.preview.total)} แถว ยังไม่มีอะไรเปลี่ยนจนกว่าจะกดยืนยัน</p>
        <Preview plan={plan.preview} lines={plan.lines} />
        {counts.missing > 0 && <p className="adm-note">อีก {num(counts.missing)} คนมีในระบบแต่ไม่อยู่ในไฟล์ จะคงไว้ทั้งหมด</p>}
        <p className="adm-note">บัญชีที่เปิดเล่นแล้วใช้ชื่อและแผนกเดิมต่อ ถ้าต้องการเปลี่ยนให้แก้ที่หน้าสมาชิกคนนั้น</p>
        {error && <Problem text={error} />}
        <div className="adm-actions">
          <button type="button" className="adm-btn" disabled={busy} onClick={() => setPlan(null)}>ย้อนกลับ</button>
          <button
            type="button" className="rbk-btn rbk-btn-gold" disabled={busy || ready === 0}
            onClick={() => void act(async () => {
              const { applied, importId } = await adminApi.importList(plan.rows);
              say(`นำเข้าแล้ว ${num(applied)} คน`, importId === null ? undefined : () => adminApi.undoImport(importId));
              onClose();
            })}
          >
            {busy ? 'กำลังนำเข้า…' : ready === 0 ? 'ไม่มีอะไรต้องนำเข้า' : `นำเข้า ${num(ready)} คน`}
          </button>
        </div>
      </Dialog>
    );
  }
  if (sheet && map) {
    return (
      <MapColumns
        sheet={sheet} map={map} busy={busy} error={error} onMap={setMap} onClose={onClose}
        onBack={() => {
          setSheet(null);
          setError('');
        }}
        onHead={(head) => setSheet({ ...sheet, head })}
        onNext={() => void preview(sheet, map)}
      />
    );
  }
  return (
    <Dialog title={`นำเข้ารายชื่อ ${VPEACE}`} onClose={onClose} busy={busy}>
      <p>เพิ่มคนใหม่และปรับข้อมูลคนเดิมจากไฟล์ CSV ระบบเทียบจากรหัสสมาชิก และให้ดูผลก่อนยืนยันเสมอ</p>
      <Drop busy={busy} onFile={(file) => void read(file)} />
      {error && <Problem text={error} />}
      <p className="adm-note">ต้องมีรหัสสมาชิกและชื่อ ส่วนแผนก ตำแหน่ง ประเภท และสถานะ ใส่เท่าที่มี ช่องที่ว่างจะไม่ทับข้อมูลเดิม</p>
      <button type="button" className="adm-btn w-full" onClick={() => saveFile(new Blob([SAMPLE], { type: 'text/csv' }), 'ตัวอย่างรายชื่อ-V-PEACE.csv')}><Download className="w-5 h-5" aria-hidden="true" /> ดาวน์โหลดไฟล์ตัวอย่าง</button>
      <LastTime onUndo={setUndoing} />
    </Dialog>
  );
}

/** นำเข้าผิดไฟล์: ย้อนครั้งล่าสุดได้จากที่เดียวกับที่นำเข้า */
function LastTime({ onUndo }: { onUndo: (last: LastImport) => void }) {
  const load = useLoad((signal) => adminApi.lastImport(signal), 'last');
  const last = load.data?.last;
  if (!last) return null;
  return (
    <div className="adm-found">
      <p className="min-w-0 flex-1"><b>นำเข้าล่าสุด {when(last.at)}</b><br />{last.by} · ใหม่ {num(last.new)} คน เปลี่ยน {num(last.changed)} คน{last.undoneAt && ' · ยกเลิกแล้ว'}</p>
      {!last.undoneAt && <button type="button" className="adm-btn" onClick={() => onUndo(last)}>ยกเลิกการนำเข้านี้</button>}
    </div>
  );
}
function UndoImport({ last, onClose }: { last: LastImport; onClose: () => void }) {
  const { say } = useAdmin();
  const load = useLoad((signal) => adminApi.previewImportUndo(last.id, signal), String(last.id));
  const plan = load.data;
  return (
    <Confirm
      title="ยกเลิกการนำเข้าล่าสุด" yes="ยกเลิกการนำเข้า" danger disabled={!plan || plan.removed + plan.reverted === 0} onClose={onClose}
      onYes={async () => {
        const did = await adminApi.undoImport(last.id);
        say(`ยกเลิกการนำเข้าแล้ว เอาออก ${num(did.removed)} คน คืนข้อมูลเดิม ${num(did.reverted)} คน`);
      }}
    >
      <p>รายชื่อที่ {last.by} นำเข้าเมื่อ {when(last.at)} น.</p>
      <Loaded load={load} rows={2}>{(p) => <UndoPlan plan={p} />}</Loaded>
    </Confirm>
  );
}
function UndoPlan({ plan }: { plan: ImportUndo }) {
  return (
    <div className="space-y-4">
      <p>เอาคนที่เพิ่มในครั้งนั้นออก <b>{num(plan.removed)} คน</b> และคืนข้อมูลเดิมให้อีก <b>{num(plan.reverted)} คน</b> ถ้าต้องการรายชื่อนี้อีก ให้นำเข้าไฟล์ใหม่</p>
      {plan.keptCount > 0 && (
        <div>
          <p><b>อีก {num(plan.keptCount)} คนจะคงไว้ตามตอนนี้</b></p>
          <ul className="adm-results adm-list" tabIndex={0} aria-label="คนที่คงไว้">{plan.kept.map((r) => <li key={r.memberCode}><b>{r.fullName}</b><span>{r.reason}</span></li>)}</ul>
          {plan.keptCount > plan.kept.length && <p className="adm-note">แสดง {num(plan.kept.length)} คนแรก</p>}
        </div>
      )}
    </div>
  );
}

function Drop({ busy, onFile }: { busy: boolean; onFile: (file: File) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label className="adm-file" data-over={over || undefined} onDragEnter={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}>
      <FileUp className="w-7 h-7" aria-hidden="true" />
      <b>{busy ? 'กำลังอ่านไฟล์…' : 'เลือกไฟล์ CSV'}</b>
      <span className="adm-note">หรือลากไฟล์มาวางตรงนี้</span>
      <input
        type="file" accept=".csv,.txt,.tsv,.xls,.xlsx,text/csv" disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

function MapColumns({ sheet, map, busy, error, onHead, onMap, onBack, onNext, onClose }: {
  sheet: Sheet; map: Mapping; busy: boolean; error: string; onHead: (head: number) => void; onMap: (map: Mapping) => void; onBack: () => void; onNext: () => void; onClose: () => void;
}) {
  const heads = sheet.head >= 0 ? sheet.rows[sheet.head].cells : sheet.rows[0].cells.map(() => '');
  // ช่องที่ขึ้นบรรทัดใหม่มักเป็นหลายคนที่ถูกเครื่องหมายคำพูดเกินรวมเป็นคนเดียว
  const joined = sheet.rows.filter((r) => r.cells.some((c) => c.includes('\n')));
  const first = sheet.rows[sheet.head + 1]?.cells ?? [];
  const missing = FIELDS.filter((f) => f.must && map[f.key] < 0);
  const [example] = toRows([{ cells: first }], map);
  const pick = (key: Field, i: number) => onMap({ ...(Object.fromEntries(Object.entries(map).map(([k, v]) => [k, v === i ? -1 : v])) as Mapping), [key]: i });
  return (
    <Dialog title="ตรวจคอลัมน์" onClose={onClose} busy={busy} wide>
      <p className="adm-note -mt-2">{sheet.name} · มี {num(sheet.rows.length - sheet.head - 1)} แถว</p>
      {sheet.unsure && (
        <div className="adm-warn">
          <p><b>ไม่พบแถวหัวตาราง</b> แถวแรกคือ “{sheet.rows[0].cells.filter(Boolean).slice(0, 4).join(', ')}” เลือกคอลัมน์เองด้านล่าง</p>
          <label className="adm-check"><input type="checkbox" checked={sheet.head === 0} onChange={(e) => onHead(e.target.checked ? 0 : -1)} /> แถวแรกเป็นหัวตาราง ไม่ใช่รายชื่อ</label>
        </div>
      )}
      {joined.length > 0 && <p className="adm-warn">แถว {joined.slice(0, 5).map((r) => r.line).join(', ')}{joined.length > 5 && ` และอีก ${joined.length - 5} แถว`} มีการขึ้นบรรทัดใหม่ภายในช่อง อาจมีหลายคนรวมเป็นแถวเดียวเพราะเครื่องหมาย " เกินมา ตรวจในไฟล์ก่อน</p>}
      <p role="status">{missing.length > 0 ? `บอกให้หน่อยว่าคอลัมน์ไหนคือ${missing.map((f) => f.name).join('และ')}` : 'จับคู่คอลัมน์ให้แล้ว ดูว่าตรงกันก่อนไปต่อ'}</p>
      <div className="adm-map">
        {FIELDS.map((f) => (
          <label key={f.key} className="adm-label">{f.name}{f.must ? ' (ต้องมี)' : ''}
            <select className="adm-field" value={map[f.key]} aria-invalid={Boolean(f.must) && map[f.key] < 0} onChange={(e) => pick(f.key, Number(e.target.value))}>
              <option value={-1}>ไม่มีในไฟล์{f.hint ? ` (${f.hint})` : ''}</option>
              {heads.map((h, i) => <option key={i} value={i}>{h || `คอลัมน์ที่ ${i + 1}`}{first[i] ? ` เช่น ${first[i].slice(0, 30)}` : ''}</option>)}
            </select>
          </label>
        ))}
      </div>
      {missing.length === 0 && <p className="adm-found"><span>แถวแรกจะอ่านได้เป็น<br /><b>{example.fullName}</b> รหัส {example.memberCode}{example.department && ` · ${example.department}`}</span></p>}
      {error && <Problem text={error} />}
      <div className="adm-actions">
        <button type="button" className="adm-btn" disabled={busy} onClick={onBack}>เลือกไฟล์ใหม่</button>
        <button type="button" className="rbk-btn rbk-btn-gold" disabled={busy || missing.length > 0} onClick={onNext}>{busy ? 'กำลังตรวจรายชื่อ…' : 'ดูก่อนนำเข้า'}</button>
      </div>
    </Dialog>
  );
}

function Preview({ plan, lines }: { plan: ImportPreview; lines: number[] }) {
  const { counts } = plan;
  const parts = ([['faulty', 'ใช้ไม่ได้'], ['new', 'คนใหม่'], ['changed', 'ข้อมูลเปลี่ยน']] as const).filter(([k]) => counts[k] > 0);
  const [part, setPart] = useState<Part>(parts[0]?.[0] ?? 'new');
  const say = (field: string, value: string | number) => (value === '' ? 'ว่าง' : field === 'status' ? STATUS[value] ?? value : value);
  const lists: Record<Part, ReactNode> = {
    faulty: plan.faulty.map((r) => <li key={r.row}><b>แถว {lines[r.row - 1] ?? r.row} {r.fullName || r.memberCode}</b><span>{r.sameAs ? `รหัสซ้ำกับแถว ${lines[r.sameAs - 1] ?? r.sameAs}` : r.reason}</span></li>),
    new: plan.new.map((r) => <li key={r.memberCode}><b>{r.fullName}</b><span>{r.memberCode}{r.department && ` · ${r.department}`}</span></li>),
    changed: plan.changed.map((r) => <li key={r.memberCode}><b>{r.fullName}</b><span>{r.changes.map((c) => `${CHANGED[c.field] ?? c.field}: ${say(c.field, c.from)} → ${say(c.field, c.to)}`).join(', ')}</span></li>),
  };
  return (
    <>
      <dl className="adm-counts">
        {([['new', 'คนใหม่'], ['changed', 'ข้อมูลเปลี่ยน'], ['unchanged', 'เหมือนเดิม'], ['faulty', 'ใช้ไม่ได้ จะข้ามไป']] as const).map(([k, name]) => <div key={k}><dd>{num(counts[k])}</dd><dt>{name}</dt></div>)}
      </dl>
      {parts.length > 0 && (
        <div>
          {parts.length > 1 && <Tabs label="ดูรายการ" value={part} options={parts} onChange={setPart} />}
          <ul className="adm-results adm-list" tabIndex={0} aria-label={parts.find(([k]) => k === part)?.[1]}>{lists[part]}</ul>
          {counts[part] > SHOWN && <p className="adm-note">แสดง {SHOWN} รายการแรกจาก {num(counts[part])}</p>}
        </div>
      )}
    </>
  );
}
