/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V4 */
/** หน้าแรกของผู้จัดงาน: วันนี้เป็นอย่างไร และมีอะไรต้องทำ */
import { useEffect, useState, type ReactNode } from 'react';
import {
  CheckCircle2, ChevronLeft, ChevronRight, CloudOff, Copy, Download, LockOpen, Megaphone, PowerOff, QrCode as QrIcon, RefreshCw, UserCheck,
} from 'lucide-react';
import { adminApi, downloadExport, keepDay, keptDay, type Dashboard } from '../../lib/admin';
import { dayPhotoFor } from '../../lib/dayPhotos';
import { Arrivals, DayBars, Departments } from './charts';
import { byPeople, byShare, cameAsDepts, eventThankText, shortName, thankText, type Dept } from './fair';
import { Card, Dialog, Empty, Face, How, Loaded, Problem, copyText, useAct, useAdmin, useKeepFresh, useKeptOrder, useLoad, type Load } from './kit';
import { CopyButton } from './MemberPage';
import { KeptQrButton, QrDialog } from './qr';
import { clock, longDate, num, percent, shortDate, whereOf, VPEACE } from './words';

export function TodaySection({ day, onUnread }: { day: number | null; onUnread: (n: number) => void }) {
  const { go, me } = useAdmin();
  const load = useLoad((signal) => adminApi.dashboard(day, signal), `day-${day}`);
  const [at, setAt] = useState(() => new Date());
  const { data, reload, refresh, of, missed } = load;
  // ข้อมูลบนจอเป็นของวันไหน เชื่อที่โหลดมาได้ ไม่ใช่ที่เพิ่งกดขอ
  const asked = of === 'day-null' ? null : Number(of.slice(4));
  const lost = load.error !== '' && of !== `day-${day}`;
  /** กลับมาหน้านี้แล้วยังไม่ได้ของใหม่: ใช้ตัวเลขของวันนี้ที่โหลดได้ล่าสุด พร้อมเวลาของมัน */
  const who = `${me.role} ${me.name}`;
  const kept = day === null && (!data || lost) ? keptDay(who) : null;
  useEffect(() => {
    if (!data) return;
    setAt(new Date());
    if (of === 'day-null') keepDay(who, data, Date.now());
    onUnread(data.attention.find((a) => a.kind === 'feedback')?.count ?? 0);
  }, [data, of, who, onUnread]);
  useKeepFresh(at.getTime(), refresh);

  return (
    <>
    {load.error && (!data || lost) && <KeptQrButton />}
    <Loaded load={{ ...load, behind: load.behind && !kept, data: kept ? kept.data : lost ? null : data, error: kept || (data && !lost) ? '' : load.error }} rows={6}>
      {(d) => <Body key={`${d.day}-${kept !== null || asked === null}`} d={d} browsing={!kept && asked !== null && asked !== d.today} at={kept ? new Date(kept.at) : at} missed={missed} turn={load.round} loading={load.loading} onReload={reload} onDay={(n) => go('today', n === d.today || (d.today === null && n === null) ? '' : String(n ?? ''))} />}
    </Loaded>
    </>
  );
}

export function Body({ d, browsing, at, missed, turn = 0, loading, onReload, onDay }: {
  d: Dashboard; browsing: boolean; at: Date; missed: Load<Dashboard>['missed']; turn?: number; loading: boolean; onReload: () => void; onDay: (day: number | null) => void;
}) {
  const { owner, go } = useAdmin();
  const [open, setOpen] = useState<'qr' | 'export' | 'lock' | null>(null);
  const f = d.figures;
  const photo = dayPhotoFor(d.day);
  const outside = d.phase !== 'during' && !browsing;
  const was = d.compare;
  const s = browsing ? null : d.summary;
  const kinds = useKeptOrder(d.attention.map((a) => a.kind), String(turn));
  const attention = kinds.flatMap((k) => d.attention.find((a) => a.kind === k) ?? []);
  // ปิดได้ที่เซิร์ฟเวอร์เท่านั้น จึงบอกเฉพาะเจ้าของงานที่ไปขอให้ปิดได้
  const unlocked = owner && !d.dayLock && d.phase !== 'after';
  const canShow = owner || d.code !== null;
  const until = Math.round((new Date(`${d.stop.unlockDate}T00:00:00+07:00`).getTime() - new Date(`${d.date}T00:00:00+07:00`).getTime()) / 86400_000);

  return (
    <div className="adm-today">
      <div role="status" className="adm-late">
        {missed && (
          <p className="adm-warn">
            <CloudOff className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span><b>ตัวเลขนี้เมื่อ {clock(at)} น. ({ago(missed.at - at.getTime())})</b> {missed.offline ? 'ตอนนี้ไม่มีสัญญาณ เมื่อมีแล้วตัวเลขจะอัปเดตเอง' : 'ตอนนี้ระบบยังไม่ตอบ จะลองใหม่ให้ทุกนาที'}</span>
          </p>
        )}
      </div>
      <section className="adm-hero" aria-label={browsing ? `วันที่ ${d.day}` : 'วันนี้'}>
        {photo && <img src={photo} alt="" width={480} height={320} />}
        <div className="adm-hero-body">
          <div className="flex items-center justify-between gap-2">
            <p className="adm-hero-day">
              {outside ? (d.phase === 'before' ? `อีก ${until} วันเริ่มงาน` : 'จบงานแล้ว') : `วันที่ ${d.day}`}
              <span>{outside ? longDate(d.date) : longDate(d.stop.unlockDate)}</span>
            </p>
            <div className="flex gap-1.5">
              <button type="button" className="adm-icon" aria-label="ดูวันก่อนหน้า" disabled={d.day <= 1} onClick={() => onDay(s ? d.day : d.day - 1)}><ChevronLeft className="w-5 h-5" aria-hidden="true" /></button>
              <button type="button" className="adm-icon" aria-label="ดูวันถัดไป" disabled={d.day >= 31} onClick={() => onDay(d.day + 1)}><ChevronRight className="w-5 h-5" aria-hidden="true" /></button>
            </div>
          </div>
          {s && <p className="adm-hero-place">สรุปตลอด {s.days} วัน</p>}
          {!s && <p className="adm-hero-place">{outside && (d.phase === 'before' ? 'วันแรก: ' : 'วันสุดท้าย: ')}{d.stop.title}{whereOf(d.stop) && <span> · {whereOf(d.stop)}</span>}</p>}
          {canShow && d.hasCode && !s && (
            <button type="button" className="rbk-btn rbk-btn-gold w-full" onClick={() => setOpen('qr')}>
              <QrIcon className="w-5 h-5" aria-hidden="true" /> แสดง QR {outside && d.phase === 'before' ? 'วันแรก' : outside || browsing ? `วันที่ ${d.day}` : 'วันนี้'}
            </button>
          )}
          {!d.hasCode && !s && <p className="adm-warn">วันนี้ยังไม่มีรหัสเช็กอิน{owner && ' สร้างได้ที่หน้าวันและรหัส'}</p>}
          {browsing && <button type="button" className="adm-link" onClick={() => onDay(d.today)}>{d.phase === 'after' ? 'กลับไปสรุปทั้งงาน' : 'กลับมาวันนี้'}</button>}
        </div>
      </section>

      {s ? (
        <section className="adm-card adm-figures" aria-label="ตัวเลขทั้งงาน">
          <Figure name="คนที่มาร่วมงาน" value={s.people} note={`มามากกว่า 1 วัน ${num(s.again)} คน`} />
          <Figure name="เช็กอินรวม" value={s.checkins} note={`เฉลี่ยวันละ ${num(s.perDay)} คน`} />
          <Figure name="วันที่คนมามากสุด" value={s.fullest?.checkins ?? 0} note={s.fullest ? `วันที่ ${s.fullest.days.slice(0, 3).join(', ')}` : 'ยังไม่มีคนเช็กอิน'} />
          <How>
            <li><b>คนที่มาร่วมงาน</b> นับหนึ่งคนครั้งเดียว ไม่ว่ามากี่วัน</li>
            <li><b>เช็กอินรวม</b> คนหนึ่งมาหลายวันนับทุกวัน ค่าเฉลี่ยหารด้วย {s.days} วันของงาน</li>
          </How>
        </section>
      ) : (
      <section className="adm-card adm-figures" aria-label="ตัวเลขของวัน">
        <Figure name="เช็กอินแล้ว" value={f.checkedIn} was={was?.checkedIn} note={f.members > 0 ? `${percent(f.checkedInShare)} ของสมาชิก` : 'ยังไม่มีสมาชิก'} />
        <Figure name="ภารกิจสำเร็จ" value={f.missionsDone} was={was?.missionsDone} note={f.missionsPossible > 0 ? `จาก ${num(f.missionsPossible)} ข้อ` : 'ยังไม่มีคนเช็กอิน'} />
        <Figure name="คนใช้แอป" value={f.activeToday} note={shortDate(d.date)} />
        <How>
          <li><b>เช็กอินแล้ว</b> คนที่เช็กอินจุดของวันที่ {d.day} จากสมาชิก {num(f.members)} คน</li>
          <li><b>ภารกิจสำเร็จ</b> ภารกิจของวันที่ {d.day} ที่ทำเสร็จ เทียบกับทุกข้อที่คนเช็กอินแล้วทำได้</li>
          <li><b>คนใช้แอป</b> คนที่บันทึกอะไรก็ได้ในแอปอย่างน้อยหนึ่งครั้งในวันนั้น</li>
          {was && <li><b>เมื่อวานเวลานี้</b> ตัวเลขของวันที่ {was.day} เมื่อ 24 ชั่วโมงก่อน จึงเทียบกันได้แม้วันนี้ยังไม่จบ</li>}
        </How>
      </section>
      )}

      <Card title="ต้องทำ" className="adm-attention">
        {attention.length === 0 && !unlocked ? (
          <p className="adm-allgood"><CheckCircle2 className="w-6 h-6" aria-hidden="true" /> ไม่มีเรื่องค้าง</p>
        ) : (
          <ul>
            {attention.map((a) => (
              <li key={a.kind}>
                <button type="button" onClick={() => (isOff(a) ? go('board', 'courts') : go(a.section, a.kind === 'newImages' ? 'images' : ''))}>
                  <b>{isOff(a) ? <PowerOff className="w-5 h-6 inline" aria-hidden="true" /> : num(a.count)}</b>
                  <span>{a.text}</span>
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </li>
            ))}
            {unlocked && (
              <li>
                <button type="button" onClick={() => setOpen('lock')}>
                  <b><LockOpen className="w-5 h-6 inline" aria-hidden="true" /></b>
                  <span>สมาชิกยังเช็กอินวันที่ยังไม่ถึงได้</span>
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </li>
            )}
          </ul>
        )}
        <nav aria-label="งานที่ทำบ่อย" className="adm-quick">
          <button type="button" onClick={() => go('members')}><UserCheck aria-hidden="true" /> หาสมาชิก</button>
          {owner && <button type="button" onClick={() => go('announcements')}><Megaphone aria-hidden="true" /> ส่งประกาศ</button>}
          <button type="button" aria-label="ดาวน์โหลดข้อมูล" onClick={() => setOpen('export')}><Download aria-hidden="true" /> ดาวน์โหลด</button>
        </nav>
      </Card>

      <div className="adm-days"><DayBars byDay={d.byDay} today={d.today} phase={d.phase} day={s ? null : d.day} start={s?.fullest?.days[0] ?? d.day} onOpen={onDay} /></div>
      <div className="adm-depts-slot">{s ? <Departments whole rows={cameAsDepts(s.departments)} day={d.day} today={null} /> : <Departments rows={d.departments} day={d.day} today={d.today} lowRule={d.lowRule} turn={turn} />}</div>
      {s ? <EventThanks s={s} /> : <Thanks d={d} until={d.day === d.today ? clock(at) : ''} />}
      {!s && <Arrivals d={d} />}

      <Card fold title="ตัวเลขอื่น" className="adm-more">
        <dl>
          <More name="สมาชิกทั้งหมด" value={f.members} />
          {!s && <More name="สมัครใหม่" value={f.newToday} was={was?.newToday} />}
          <More name={`ยืนยันกับ ${VPEACE}`} value={f.verified} />
          {!s && f.tappedToday !== f.checkedIn && <More name="เช็กอินทุกจุดรวมย้อนหลัง" value={f.tappedToday} was={was?.tappedToday} />}
          {s ? <More name="ภารกิจที่ทำเสร็จ" value={s.missions} /> : (
            <>
              <More name="คนเล่นลานแสง" value={d.court.playersToday} />
              <More name="ลานแสงที่ผ่าน" value={d.court.levelsToday} />
              <More name="ลานที่จัดให้เพื่อน" value={d.court.sharedToday} />
              <More name="เดินลานของเพื่อน" value={d.court.walksToday} />
            </>
          )}
        </dl>
        <How>
          <li><b>สมาชิกทั้งหมด</b> ไม่นับบัญชีทดสอบและบัญชีที่ปิดไว้</li>
          <li><b>ยืนยันกับ {VPEACE}</b> สมาชิกที่ผูกกับรายชื่อแล้ว ในรายชื่อมี {num(f.directory)} ชื่อ</li>
          {!s && f.tappedToday !== f.checkedIn && <li><b>เช็กอินทุกจุดรวมย้อนหลัง</b> เช็กอินที่กดใน {shortDate(d.date)} ไม่ว่าเป็นจุดของวันไหน</li>}
          {s ? <li><b>ภารกิจที่ทำเสร็จ</b> ภารกิจประจำวันของทุกวันรวมกัน</li> : <li><b>ตัวเลขที่เหลือ</b> นับเฉพาะที่เกิดใน {shortDate(d.date)}</li>}
        </How>
      </Card>

      <p className="adm-fresh">
        ข้อมูลเมื่อ {clock(at)} น. {missed ? 'ยังไม่ใช่ตัวเลขล่าสุด' : 'อัปเดตเองทุกนาที'}
        <button type="button" className="adm-link" disabled={loading} onClick={onReload}><RefreshCw className="w-4 h-4" aria-hidden="true" /> {loading ? 'กำลังโหลด…' : 'โหลดใหม่'}</button>
      </p>

      {open === 'qr' && <QrDialog stop={{ ...d.stop, day: d.day, guessable: d.code?.guessable }} onClose={() => setOpen(null)} />}
      {open === 'lock' && <LockDialog onClose={() => setOpen(null)} />}
      {open === 'export' && <ExportDialog day={d.day} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** สวิตช์ลานแสงที่ปิดอยู่ */
const isOff = (a: Dashboard['attention'][number]) => a.kind === 'courtOff' || a.kind === 'shareOff';
/** เวลาที่ผ่านไปแบบคร่าว ๆ */
const ago = (ms: number): string => {
  const minutes = Math.round(ms / 60_000);
  return minutes < 1 ? 'ไม่ถึงนาทีก่อน' : minutes < 60 ? `${minutes} นาทีก่อน` : `${Math.floor(minutes / 60)} ชั่วโมงก่อน`;
};

function Figure({ name, value, note, was }: { name: string; value: number; note: string; was?: number }) {
  return (
    <div className="adm-figure">
      <p><b>{name}</b><span>{note}</span></p>
      <div className="adm-figure-num">
        <strong>{num(value)}</strong>
        {was !== undefined && <span>เมื่อวานเวลานี้ <b>{num(was)}</b></span>}
      </div>
    </div>
  );
}
function More({ name, value, was }: { name: string; value: number; was?: number }) {
  return <div><dt>{name}{was !== undefined && <span>เมื่อวานเวลานี้ {num(was)}</span>}</dt><dd>{num(value)}</dd></div>;
}

/** ขอบคุณทั้งกลุ่มก่อน ไม่จัดอันดับคน เห็นเฉพาะผู้จัดงาน */
export function Thanks({ d, until }: { d: Dashboard; until: string }) {
  const [open, setOpen] = useState(false);
  const { complete, people } = d.thanks;
  const everyone = people.length === complete;
  const text = thankText(d, until);
  return (
    <Card title="ขอบคุณประจำวัน" className="adm-thanks">
      {complete === 0 && d.figures.checkedIn === 0 ? <Empty>ยังไม่มีใครเช็กอินวันที่ {d.day}</Empty> : (
        <>
          <p className="adm-thanks-lead">
            <strong>{num(complete || d.figures.checkedIn)}</strong> คน{complete > 0 ? 'ทำครบทุกข้อ' : 'มาเช็กอินแล้ว'}
          </p>
          {complete > 0 && (everyone ? (
            <ul className="adm-thanks-all">
              {people.map((p) => <li key={p.id}><Face of={p} /><span><b>{p.displayName}</b>{p.team}</span></li>)}
            </ul>
          ) : (
            <div className="adm-thanks-some">
              <span className="adm-faces" aria-hidden="true">{people.map((p) => <Face key={p.id} of={p} />)}</span>
              <button type="button" className="adm-link" onClick={() => setOpen(true)}>ดูชื่อทั้ง {num(complete)} คน</button>
            </div>
          ))}
          <TeamThanks rows={d.departments} />
          <CopyThanks text={text} />
          <How>
            <li><b>ทำครบทุกข้อ</b> คนที่ทำภารกิจของวันที่ {d.day} ครบทั้ง {num(d.thanks.missions)} ข้อ{!everyone && ' รูปที่เห็นสุ่มมาบางส่วน ไม่ใช่อันดับ'}</li>
            <li><b>สัดส่วน</b> เทียบกับจำนวนสมาชิกของแผนก แผนกเล็กจึงขึ้นได้ ไม่รวมแผนกที่มีไม่ถึง 20 คน</li>
            <li><b>ข้อความที่คัดลอก</b> {everyone ? 'มีชื่อครบทุกคน' : 'บอกจำนวนและแผนก ไม่เลือกบางชื่อมาใส่'}</li>
          </How>
        </>
      )}
      {open && <EveryoneDialog day={d.day} onClose={() => setOpen(false)} />}
    </Card>
  );
}
const TeamThanks = ({ rows }: { rows: Dept[] }) => (
  <dl className="adm-thanks-teams">
    <Teams label="แผนกที่มากันหลายคน" rows={byPeople(rows)} value={(t) => `${num(t.checkedIn)} คน`} />
    <Teams label="แผนกที่มาเป็นสัดส่วนมาก" rows={byShare(rows)} value={(t) => percent(t.share)} />
  </dl>
);
function CopyThanks({ text }: { text: string }) {
  const { say } = useAdmin();
  const [fallback, setFallback] = useState(false);
  return (
    <>
      <button
        type="button"
        className="adm-btn w-full"
        onClick={async () => {
          if (await copyText(text)) say('คัดลอกข้อความขอบคุณแล้ว นำไปวางใน LINE ได้เลย');
          else setFallback(true);
        }}
      >
        <Copy className="w-5 h-5" aria-hidden="true" /> คัดลอกข้อความขอบคุณ
      </button>
      {fallback && (
        <div className="mt-3">
          <p role="alert" id="adm-copy-how"><b>เครื่องนี้คัดลอกให้ไม่ได้</b> แตะข้อความค้างไว้ แล้วเลือก “คัดลอก”</p>
          <textarea readOnly autoFocus rows={6} aria-label="ข้อความขอบคุณ" aria-describedby="adm-copy-how" className="adm-field" value={text} onFocus={(e) => e.target.select()} />
        </div>
      )}
    </>
  );
}
function EventThanks({ s }: { s: NonNullable<Dashboard['summary']> }) {
  return (
    <Card title="ขอบคุณทุกคนที่มา" className="adm-thanks">
      {s.people === 0 ? <Empty>ไม่มีการเช็กอินในงานนี้</Empty> : (
        <>
          <p className="adm-thanks-lead"><strong>{num(s.people)}</strong> คนมาร่วมงาน</p>
          <TeamThanks rows={cameAsDepts(s.departments)} />
          <CopyThanks text={eventThankText(s)} />
        </>
      )}
    </Card>
  );
}
/** ตั้งค่าได้ที่เซิร์ฟเวอร์เท่านั้น จึงให้ข้อความไปส่งต่อ */
function LockDialog({ onClose }: { onClose: () => void }): ReactNode {
  const text = 'ช่วยตั้งค่า DAY_LOCK = on บนเซิร์ฟเวอร์ของเกมธรรมยาตรา เพื่อไม่ให้เช็กอินวันที่ยังไม่ถึงได้ (วันที่ผ่านมาแล้วยังเช็กอินย้อนหลังได้เหมือนเดิม)';
  return (
    <Dialog title="วันที่ยังไม่ถึงเปิดอยู่" onClose={onClose}>
      <p>ตอนนี้สมาชิกที่รู้รหัสเช็กอินวันข้างหน้าได้เลย เหมาะกับช่วงทดลองเท่านั้น <b>ก่อนเริ่มงานจริงควรปิด</b> วันที่ผ่านมาแล้วยังทำย้อนหลังได้เสมอ</p>
      <p>ปิดจากหน้านี้ไม่ได้ ส่งข้อความนี้ให้คนที่ดูแลเซิร์ฟเวอร์</p>
      <p className="adm-token">{text}</p>
      <CopyButton text={text} name="คัดลอกข้อความ" />
    </Dialog>
  );
}
function Teams({ label, rows, value }: { label: string; rows: Dept[]; value: (t: Dept) => string }) {
  if (rows.length === 0) return null;
  return <div><dt>{label}</dt>{rows.map((t) => <dd key={t.name}>{shortName(t.name)} <b>{value(t)}</b></dd>)}</div>;
}

function EveryoneDialog({ day, onClose }: { day: number; onClose: () => void }) {
  const load = useLoad((signal) => adminApi.thanks(day, signal), `thanks-${day}`);
  return (
    <Dialog title={`คนที่ทำครบทุกข้อ วันที่ ${day}`} onClose={onClose}>
      <Loaded load={load} rows={4}>
        {({ people }) => {
          const teams = [...new Set(people.map((p) => p.team))];
          return (
            <>
              <p className="adm-note">{num(people.length)} คน เรียงตามแผนกและชื่อ</p>
              {teams.map((team) => {
                const names = people.filter((p) => p.team === team);
                return (
                  <details key={team} className="adm-fold" open={people.length <= 60 || undefined}>
                    <summary>{team} {num(names.length)} คน</summary>
                    <ul className="adm-names">{names.map((p) => <li key={p.id}>{p.displayName}</li>)}</ul>
                  </details>
                );
              })}
            </>
          );
        }}
      </Loaded>
    </Dialog>
  );
}

export function ExportDialog({ day, onClose }: { day: number; onClose: () => void }) {
  const { owner } = useAdmin();
  const { busy, error, act } = useAct();
  const [saved, setSaved] = useState('');
  const files = [
    ['รายชื่อสมาชิกทั้งหมด', 'ชื่อ แผนก วันที่มา และดวงบุญ', { kind: 'members' }],
    [`รายงานวันที่ ${day}`, 'ใครเช็กอินและทำภารกิจของวันนี้บ้าง', { kind: 'day', day }],
    ['สรุปแต่ละแผนก', `สมาชิกและคนเช็กอินวันที่ ${day}`, { kind: 'departments', day }],
    ['สมาชิกที่ยังไม่ได้ยืนยัน', 'รายชื่อที่รอผูกกับ V-PEACE', { kind: 'members', filter: 'self' }],
  ] as const;
  return (
    <Dialog title="ดาวน์โหลดข้อมูล" onClose={onClose}>
      <p className="adm-note -mt-2">ได้ไฟล์ CSV เปิดด้วย Excel ได้ มีชื่อจริงของสมาชิก โปรดเก็บไว้เฉพาะทีมงาน{!owner && ' รหัสสมาชิกในไฟล์ของผู้ช่วยเห็นเฉพาะเลขท้าย'}</p>
      <ul className="space-y-2.5">
        {files.map(([name, about, what]) => (
          <li key={name}>
            <button type="button" disabled={busy} className="adm-choice" onClick={() => void act(async () => setSaved(await downloadExport(what)))}>
              <span><b>{name}</b>{about}</span>
              <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="adm-note">{busy ? 'กำลังเตรียมไฟล์…' : saved && `บันทึก ${saved} แล้ว ดูได้ในโฟลเดอร์ดาวน์โหลด`}</p>
      {error && <Problem text={error} />}
    </Dialog>
  );
}
