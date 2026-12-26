/** บอร์ดความปลื้มและลานจากเพื่อน: ซ่อนได้ในแตะเดียว และเลิกทำได้เสมอ */
import { useEffect, useState } from 'react';
import { Eye, EyeOff, Heart, MessageCircle } from 'lucide-react';
import { adminApi, type BoardItem, type CourtShareItem, type Paged } from '../../lib/admin';
import { Switches } from './CourtSwitches';
import { Empty, Loaded, Pager, Problem, Tabs, useAct, useAdmin, useLoad } from './kit';
import { num, when } from './words';

type Tab = 'posts' | 'courts';
/** open = มาจากเรื่องที่ต้องทำ: 'images' โพสต์ที่มีรูป 'courts' ลานแสง */
export function BoardSection({ open }: { open: string }) {
  const { owner } = useAdmin();
  const [tab, setTab] = useState<Tab>(open === 'courts' ? 'courts' : 'posts');
  return (
    <div className="space-y-4">
      <Tabs label="เลือกสิ่งที่จะดูแล" value={tab} options={[['posts', 'โพสต์และคำตอบ'], ['courts', 'ลานแสง']] as const} onChange={setTab} />
      {tab === 'posts' ? <Posts images={open === 'images'} /> : <>{owner ? <Switches /> : <OffNote />}<Courts /></>}
    </div>
  );
}

/** ผู้ช่วยเปิดเองไม่ได้ แต่ควรตอบสมาชิกที่ถามได้ */
function OffNote() {
  const load = useLoad((signal) => adminApi.courtOpen(signal), 'court');
  return load.data === false ? <p className="adm-warn"><span><b>ลานแสงปิดอยู่ตอนนี้</b> คนที่เดินค้างอยู่เดินต่อจนจบได้ ถ้าจะเปิดให้บอกเจ้าของงาน</span></p> : null;
}

function HideButton({ hidden, busy, what, onClick }: { hidden: boolean; busy: boolean; what: string; onClick: () => void }) {
  return (
    <button type="button" className="adm-btn" disabled={busy} onClick={onClick}>
      {hidden ? <Eye className="w-5 h-5" aria-hidden="true" /> : <EyeOff className="w-5 h-5" aria-hidden="true" />}
      {busy ? 'กำลังบันทึก…' : hidden ? 'แสดงอีกครั้ง' : 'ซ่อน'}<span className="sr-only"> {what}</span>
    </button>
  );
}

const FILTERS = [['all', 'ทั้งหมด'], ['image', 'มีรูป'], ['hidden', 'ที่ซ่อนไว้']] as const;
function Posts({ images }: { images: boolean }) {
  const { say } = useAdmin();
  const [filter, setFilter] = useState<'all' | 'image' | 'hidden'>(images ? 'image' : 'all');
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState('');
  const { busy, error, act } = useAct();
  const load = useLoad((signal) => adminApi.board({ filter, page }, signal), `${filter}-${page}`);
  const key = (p: BoardItem) => `${p.kind}-${p.id}`;
  const set = async (p: BoardItem, hidden: boolean) => {
    const { item } = await adminApi.hideBoard(p.kind, p.id, hidden);
    load.setData((prev): Paged<BoardItem> | null => prev && { ...prev, items: prev.items.map((x) => (key(x) === key(p) ? { ...x, hidden: item.hidden, imageUrl: item.imageUrl, imageLocked: item.imageLocked } : x)) });
  };
  const toggle = (p: BoardItem) => {
    setSaving(key(p));
    void act(async () => {
      await set(p, !p.hidden);
      say(p.hidden ? 'แสดงให้ทุกคนเห็นแล้ว' : `ซ่อน${p.kind === 'post' ? 'โพสต์' : 'คำตอบ'}ของ ${p.displayName} แล้ว`, () => set(p, p.hidden));
    });
  };
  return (
    <div className="space-y-3">
      <p className="adm-note">สิ่งที่ซ่อนจะหายจากหน้าความปลื้มของทุกคนทันที คนเขียนไม่เสียดวงบุญ และแสดงคืนได้เสมอ</p>
      <Tabs soft label="กรองโพสต์" value={filter} options={FILTERS} onChange={(f) => { setFilter(f); setPage(1); }} />
      {error && <Problem text={error} />}
      <Loaded load={load} rows={5}>
        {(data) => data.items.length === 0 ? <Empty>{filter === 'hidden' ? 'ไม่มีสิ่งที่ซ่อนไว้' : 'ยังไม่มีใครโพสต์'}</Empty> : (
          <>
            <ul className="adm-posts">
              {data.items.map((p) => (
                <li key={key(p)} className="adm-post" data-hidden={p.hidden || undefined}>
                  <p className="adm-post-by"><b>{p.displayName}</b><span>{[p.team, when(p.createdAt)].filter(Boolean).join(' · ')}</span></p>
                  {p.kind === 'reply' && <p className="adm-note">คำตอบใต้โพสต์ของสมาชิก</p>}
                  <p className="adm-post-text">{p.content || '(ไม่มีข้อความ)'}</p>
                  {p.imageUrl && <Picture key={p.imageUrl} url={p.imageUrl} locked={Boolean(p.imageLocked)} alt={`รูปในโพสต์ของ ${p.displayName} เปิดดูเต็ม`} />}
                  <div className="adm-post-foot">
                    <span className="adm-note">
                      {p.hidden && <b>ซ่อนอยู่ </b>}
                      {p.kind === 'post' && <><Heart className="w-4 h-4 inline" aria-label="อนุโมทนา" /> {num(p.reactions)} <MessageCircle className="w-4 h-4 inline ml-2" aria-label="คำตอบ" /> {num(p.replies)}</>}
                    </span>
                    <HideButton hidden={p.hidden} busy={busy && saving === key(p)} what={`ของ ${p.displayName}`} onClick={() => toggle(p)} />
                  </div>
                </li>
              ))}
            </ul>
            <Pager page={data.page} pages={data.pages} total={data.total} unit="รายการ" busy={load.loading} onPage={(n) => { setPage(n); window.scrollTo({ top: 0 }); }} />
          </>
        )}
      </Loaded>
    </div>
  );
}

/** รูปของโพสต์ที่ซ่อนไว้ไม่มีใครเปิดได้นอกจากหน้านี้ จึงโหลดด้วยรหัสแล้วคืนที่อยู่ชั่วคราวเมื่อเลิกใช้ */
function Picture({ url, locked, alt }: { url: string; locked: boolean; alt: string }) {
  const [src, setSrc] = useState(locked ? '' : url);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!locked) return;
    const stop = new AbortController();
    let made = '';
    adminApi.picture(url, stop.signal).then((blob) => {
      made = blob;
      if (stop.signal.aborted) URL.revokeObjectURL(blob);
      else setSrc(blob);
    }).catch(() => !stop.signal.aborted && setFailed(true));
    return () => {
      stop.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [url, locked]);
  if (failed) return <p className="adm-note">เปิดรูปนี้ไม่ได้ ลองโหลดหน้าใหม่</p>;
  if (!src) return <div className="adm-wait adm-wait-photo" role="status"><span className="sr-only">กำลังโหลดรูป</span></div>;
  return <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={alt} loading="lazy" /></a>;
}

const TILE: Record<string, string> = { S: 'จุดเริ่ม', G: 'ซุ้ม', L: 'โคม', '#': 'สวน', O: 'ลานบัว', F: 'เพื่อน', B: 'พานกลีบ', D: 'โคมใหญ่', U: 'บัวตูม', T: 'บัดดี้', P: 'ท่าเรือ', '~': 'น้ำ', 1: 'โต๊ะ 1', 2: 'โต๊ะ 2', 3: 'โต๊ะ 3' };
function Courts() {
  const { say } = useAdmin();
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState('');
  const { busy, error, act } = useAct();
  const load = useLoad((signal) => adminApi.courtShares({ page }, signal), `courts-${page}`);
  const set = async (s: CourtShareItem, hidden: boolean) => {
    const { item } = await adminApi.hideCourt(s.id, hidden);
    load.setData((prev): Paged<CourtShareItem> | null => prev && { ...prev, items: prev.items.map((x) => (x.id === s.id ? { ...x, hidden: item.hidden } : x)) });
  };
  const toggle = (s: CourtShareItem) => {
    setSaving(s.id);
    void act(async () => {
      await set(s, !s.hidden);
      say(s.hidden ? 'ลานนี้กลับมาให้เพื่อนเดินแล้ว' : 'ซ่อนลานแล้ว จะไม่ส่งให้ใครเดินอีก', () => set(s, s.hidden));
    });
  };
  return (
    <div className="space-y-3">
      <h2>ลานที่สมาชิกจัดให้เพื่อน</h2>
      <p className="adm-note">ลานที่สมาชิกจัดให้คนอื่นเดิน ระบบไม่บอกว่าใครเป็นคนจัด ซ่อนได้ถ้ารูปในลานไม่เหมาะสม สีทองคือโคม เขียวคือสวน ฟ้าคือบัว น้ำเงินคือน้ำ กรอบขาวคือจุดเริ่มและซุ้ม</p>
      {error && <Problem text={error} />}
      <Loaded load={load} rows={3}>
        {(data) => data.items.length === 0 ? <Empty>ยังไม่มีใครจัดลานให้เพื่อน</Empty> : (
          <>
            <ul className="adm-courts">
              {data.items.map((s, i) => (
                <li key={s.id} className="adm-post" data-hidden={s.hidden || undefined}>
                  <Board rows={s.rows} />
                  <p className="adm-note">{s.day ? `จัดวันที่ ${s.day}` : 'จัดนอกช่วงงาน'}<br />เดิน {num(s.walks)} ครั้ง สาธุ {num(s.sadhus)}{s.hidden && <b> ซ่อนอยู่</b>}</p>
                  <HideButton hidden={s.hidden} busy={busy && saving === s.id} what={`ลานที่ ${i + 1}`} onClick={() => toggle(s)} />
                </li>
              ))}
            </ul>
            <Pager page={data.page} pages={data.pages} total={data.total} unit="ลาน" busy={load.loading} onPage={(n) => { setPage(n); window.scrollTo({ top: 0 }); }} />
          </>
        )}
      </Loaded>
    </div>
  );
}

/** ผังย่อของลาน: พอเห็นรูปที่จัดไว้ */
function Board({ rows }: { rows: string[] }) {
  const has = Object.entries(TILE).filter(([ch]) => ch !== 'S' && ch !== 'G' && rows.some((r) => r.includes(ch))).map(([ch, name]) => `${name} ${rows.join('').split(ch).length - 1}`);
  return (
    <div role="img" aria-label={`ผังลาน: ${has.join(', ')}`} className="adm-board" style={{ gridTemplateColumns: `repeat(${rows[0]?.length ?? 5}, 1fr)` }}>
      {rows.flatMap((r, y) => [...r].map((ch, x) => <span key={`${x}-${y}`} data-tile={ch} title={TILE[ch]} />))}
    </div>
  );
}
