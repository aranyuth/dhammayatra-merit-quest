/** สมาชิก: ค้นหา ดูรายคน เช็กอินให้ และแก้เรื่องบัญชี */
import { useEffect, useState } from 'react';
import { ChevronRight, Download, FileUp, ListChecks, Search, X } from 'lucide-react';
import { adminApi, type MemberFilter, type MemberItem, type MemberSort } from '../../lib/admin';
import { GroupDialog } from './GroupCheckin';
import { ImportList } from './ImportList';
import { Empty, Face, Loaded, Pager, useAdmin, useLoad } from './kit';
import { MemberPage } from './MemberPage';
import { ExportDialog } from './TodaySection';
import { SOURCE, num, shortDate } from './words';

const FILTERS: [MemberFilter, string][] = [
  ['all', 'ทุกคน'],
  ['checkedInToday', 'เช็กอินวันนี้แล้ว'],
  ['notCheckedInToday', 'ยังไม่เช็กอินวันนี้'],
  ['verified', 'ยืนยันกับ V-PEACE แล้ว'],
  ['self', 'สมัครเอง รอยืนยัน'],
  ['test', 'บัญชีทดสอบ'],
  ['disabled', 'บัญชีที่ปิดไว้'],
];
/** ตัวเลขท้ายแถวบนมือถือคือสิ่งที่กำลังใช้เรียง */
function Lead({ m, sort }: { m: MemberItem; sort: MemberSort }) {
  if (sort === 'merit') return <>{num(m.merit)}<small> ดวงบุญ</small></>;
  if (sort === 'newest') return <><small>สมัคร </small>{shortDate(new Date(new Date(m.createdAt).getTime() + 7 * 3600_000).toISOString().slice(0, 10)).replace(/^\S+ /, '')}</>;
  return <>{num(m.days)}<small> วัน</small></>;
}
const SORTS: [MemberSort, string][] = [['merit', 'ดวงบุญมากก่อน'], ['name', 'ชื่อ ก-ฮ'], ['days', 'มาหลายวันก่อน'], ['newest', 'สมัครล่าสุด']];

export function MembersSection({ openId }: { openId: string }) {
  const { go, owner } = useAdmin();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<MemberFilter>('all');
  const [sort, setSort] = useState<MemberSort>('merit');
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  /** null = ไม่ได้เลือกหลายคน, Map = id → ชื่อที่เลือกไว้ */
  const [picks, setPicks] = useState<Map<string, string> | null>(null);
  const [grouping, setGrouping] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => {
      setQ(typed.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [typed]);
  const load = useLoad((signal) => adminApi.members({ q, filter, sort, page }, signal), JSON.stringify([q, filter, sort, page]));

  const pick = (people: MemberItem[], on: boolean) => setPicks((prev) => {
    const next = new Map(prev);
    for (const m of people) if (on && !m.disabled) next.set(m.id, m.displayName); else next.delete(m.id);
    return next;
  });

  return (
    <div className="adm-members" data-open={openId ? true : undefined}>
      <div className="adm-members-list">
        <form role="search" onSubmit={(e) => e.preventDefault()} className="adm-search">
          <Search className="w-5 h-5" aria-hidden="true" />
          <input
            type="search"
            aria-label="ค้นหาสมาชิก"
            placeholder="ชื่อ แผนก หรือรหัส V-PEACE"
            autoComplete="off"
            enterKeyHint="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          {typed && <button type="button" aria-label="ล้างคำค้น" className="adm-icon adm-icon-bare" onClick={() => setTyped('')}><X className="w-5 h-5" aria-hidden="true" /></button>}
        </form>
        <div className="grid grid-cols-2 gap-2 my-3">
          <label className="adm-label">แสดง
            <select className="adm-field" value={filter} onChange={(e) => { setFilter(e.target.value as MemberFilter); setPage(1); }}>
              {FILTERS.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          <label className="adm-label">เรียงตาม
            <select className="adm-field" value={sort} onChange={(e) => { setSort(e.target.value as MemberSort); setPage(1); }}>
              {SORTS.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
        </div>
        <Loaded load={load} rows={8} waiting={typed.trim() !== q} busy={typed.trim() ? 'กำลังค้นหา…' : undefined}>
          {(data) => (
            <>
              {data.items.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-x-3 -mt-1">
                  <button type="button" className="adm-link" aria-pressed={picks !== null} onClick={() => setPicks(picks ? null : new Map())}><ListChecks className="w-5 h-5" aria-hidden="true" /> {picks ? 'เลิกเลือกหลายคน' : 'เลือกหลายคน'}</button>
                  {picks && <PageBox items={data.items.filter((m) => !m.disabled)} picks={picks} onPick={pick} />}
                </div>
              )}
              {data.items.length === 0 ? (
                <Empty>{q ? `ไม่พบ “${q}” ลองพิมพ์แค่ชื่อต้น หรือรหัสสมาชิกให้ครบทุกตัว` : 'ไม่มีสมาชิกในกลุ่มนี้'}</Empty>
              ) : (
                <>
                  <div className="adm-member-head" hidden={picks !== null} aria-hidden="true"><span>ชื่อ</span><span>มาแล้ว</span><span>ภารกิจ</span><span>ดวงบุญ</span></div>
                  <ul className="adm-member-rows">
                    {data.items.map((m) => picks
                      ? <PickRow key={m.id} m={m} sort={sort} on={picks.has(m.id)} onPick={(on) => pick([m], on)} />
                      : <Row key={m.id} m={m} sort={sort} open={m.id === openId} onOpen={() => go('members', m.id)} />)}
                  </ul>
                </>
              )}
              {data.total > 0 && (
                <Pager
                  page={data.page} pages={data.pages} total={data.total} unit="คน" busy={load.loading}
                  onPage={(n) => {
                    setPage(n);
                    document.getElementById('adm-title')?.scrollIntoView({ block: 'start' });
                  }}
                />
              )}
            </>
          )}
        </Loaded>
        <button type="button" className="adm-link" onClick={() => setSaving(true)}><Download className="w-4 h-4" aria-hidden="true" /> ดาวน์โหลดรายชื่อ</button>
        {owner && <button type="button" className="adm-link ml-4" onClick={() => setImporting(true)}><FileUp className="w-4 h-4" aria-hidden="true" /> นำเข้ารายชื่อ V-PEACE</button>}
        {picks && (
          <div className="adm-pickbar" role="region" aria-label="คนที่เลือกไว้">
            <p role="status">เลือกแล้ว {num(picks.size)} คน</p>
            <button type="button" className="adm-link" disabled={picks.size === 0} onClick={() => setPicks(new Map())}>ล้างที่เลือก</button>
            <button type="button" className="rbk-btn rbk-btn-gold" disabled={picks.size === 0} onClick={() => setGrouping(true)}>เช็กอินให้ทั้งหมด</button>
          </div>
        )}
        {picks && grouping && (
          <GroupDialog
            people={picks}
            onDone={load.reload}
            onClose={() => setGrouping(false)}
            onFinish={() => {
              setGrouping(false);
              setPicks(null);
            }}
          />
        )}
        {importing && <ImportList onClose={() => setImporting(false)} />}
        {saving && <ExportToday onClose={() => setSaving(false)} />}
      </div>
      {openId && <MemberPage key={openId} id={openId} onBack={() => go('members')} onChanged={load.reload} />}
    </div>
  );
}

/** รายงานรายวันใช้วันของงานวันนี้ */
function ExportToday({ onClose }: { onClose: () => void }) {
  const load = useLoad((signal) => adminApi.dashboard(null, signal), 'today');
  return load.data ? <ExportDialog day={load.data.day} onClose={onClose} /> : <Loaded load={load} rows={1}>{() => null}</Loaded>;
}

function PageBox({ items, picks, onPick }: { items: MemberItem[]; picks: ReadonlyMap<string, string>; onPick: (people: MemberItem[], on: boolean) => void }) {
  const all = items.length > 0 && items.every((m) => picks.has(m.id));
  return (
    <label className="adm-check"><input type="checkbox" checked={all} onChange={() => onPick(items, !all)} /> ทั้งหน้านี้ {items.length} คน</label>
  );
}

function PickRow({ m, sort, on, onPick }: { m: MemberItem; sort: MemberSort; on: boolean; onPick: (on: boolean) => void }) {
  return (
    <li>
      <label className="adm-pick">
        <input type="checkbox" checked={on} disabled={m.disabled} onChange={(e) => onPick(e.target.checked)} />
        <span className="adm-member-name"><b>{m.displayName}</b><span>{m.team}{m.disabled && <i>ปิดไว้</i>}</span></span>
        <span className="adm-member-num"><Lead m={m} sort={sort} /></span>
      </label>
    </li>
  );
}

function Row({ m, sort, open, onOpen }: { m: MemberItem; sort: MemberSort; open: boolean; onOpen: () => void }) {
  const mark = m.disabled ? 'ปิดไว้' : m.isTest ? 'ทดสอบ' : m.source === 'vpeace_verified' ? '' : SOURCE[m.source];
  return (
    <li>
      <button type="button" className="adm-member" aria-current={open || undefined} onClick={onOpen}>
        <Face of={m} />
        <span className="adm-member-name">
          <b>{m.displayName}</b>
          <span>{m.team}{mark && <i>{mark}</i>}</span>
        </span>
        <span className="adm-member-num adm-lead"><Lead m={m} sort={sort} /></span>
        <span className="adm-member-num adm-wide">{num(m.days)}<small> วัน</small></span>
        <span className="adm-member-num adm-wide">{num(m.missions)}<small className="sr-only"> ภารกิจ</small></span>
        <span className="adm-member-num adm-wide">{num(m.merit)}<small className="sr-only"> ดวงบุญ</small></span>
        <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
      </button>
    </li>
  );
}
