/* Hallmark · pre-emit critique: P5 H5 E4 S4 R5 V3 */
/** หน้าผู้จัดงานทั้งหมด อยู่นอกเปลือกของผู้เล่น: ประตูรหัส เมนู และการนำทาง */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, LogOut, Menu, Undo2, X } from 'lucide-react';
import {
  HELPER_CODE_LENGTH, SWITCH_KEYBOARD, SetupError, WrongCode, adminApi, forgetToken, helperCode, helperCodeSoFar, isSignedOut, isTokenKept, isTypable, rememberToken, restoreToken, sayError, type AdminMe,
} from '../../lib/admin';
import { getAdminToken, setAdminToken } from '../../lib/api';
import { fetchAdminFeedback } from '../../lib/feedback';
import { FeedbackAdmin } from '../feedback/FeedbackAdmin';
import { AdminsSection, OwnCode } from './AdminsSection';
import { AnnounceSection } from './AnnounceSection';
import { BoardSection } from './BoardSection';
import { AdminContext, Dialog, Problem, pushUrl, type Admin } from './kit';
import { MembersSection } from './MembersSection';
import { MissionsSection } from './MissionsSection';
import { KeptQrButton } from './qr';
import { StopsSection } from './StopsSection';
import { TodaySection } from './TodaySection';
import { sectionsFor, type SectionId } from './sections';
import { ROLE } from './words';
import './admin.css';

type Gate = { at: 'checking' } | { at: 'login'; note: string } | { at: 'setup'; note: string } | { at: 'offline'; note: string } | { at: 'in'; me: AdminMe; invite?: boolean };

const LARGE_KEY = 'dhammayatra_admin_large_v1';
/** เคยชวนสร้างรหัสส่วนตัวบนเครื่องนี้แล้ว */
const INVITED_KEY = 'dhammayatra_admin_invited_v1';
const isOn = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};
const turn = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    // จำไม่ได้ก็อยู่จนปิดแอป
  }
};
/** ข้อความที่มีปุ่มเลิกทำอยู่นานกว่าข้อความธรรมดา ปิดเองได้ */
const UNDO_MS = 20_000;

export function AdminApp({ onExit }: { onExit: () => void }) {
  const [gate, setGate] = useState<Gate>({ at: 'checking' });
  const [large, setLarge] = useState(() => isOn(LARGE_KEY));
  const enter = useCallback(async () => {
    setGate({ at: 'checking' });
    restoreToken();
    try {
      setGate({ at: 'in', me: await adminApi.me() });
    } catch (err) {
      if (err instanceof SetupError) setGate({ at: 'setup', note: err.message });
      else if (isSignedOut(err)) {
        const had = getAdminToken() !== '';
        forgetToken(false);
        setGate({ at: 'login', note: had ? 'รหัสเดิมใช้ไม่ได้แล้ว กรอกรหัสอีกครั้ง' : '' });
      } else setGate({ at: 'offline', note: sayError(err) });
    }
  }, []);
  useEffect(() => void enter(), [enter]);
  useEffect(() => {
    const was = document.title;
    document.title = 'ผู้จัดงาน · ธรรมยาตรา';
    return () => void (document.title = was);
  }, []);
  const signedOut = useCallback(() => {
    forgetToken(false);
    setGate({ at: 'login', note: 'รหัสนี้ใช้ไม่ได้แล้ว กรอกรหัสอีกครั้ง' });
  }, []);
  const toggleLarge = () => {
    setLarge(!large);
    turn(LARGE_KEY, !large);
  };

  return (
    <div className={`adm ${large ? 'large-text-mode' : ''}`}>
      {gate.at === 'in' ? (
        <Desk
          key={gate.me.name}
          me={gate.me}
          invite={gate.invite === true}
          large={large}
          onLarge={toggleLarge}
          onExit={onExit}
          onExpired={signedOut}
          onSwitch={(token) => {
            rememberToken(token, isTokenKept());
            void enter();
          }}
          onSignOut={async () => {
            await adminApi.signOut().catch(() => undefined);
            forgetToken(true);
            setGate({ at: 'login', note: 'ออกจากระบบแล้ว รหัสไม่อยู่ในเครื่องนี้แล้ว' });
          }}
        />
      ) : (
        <main className="adm-gate">
          <button type="button" className="adm-link self-start" onClick={onExit}><ArrowLeft className="w-5 h-5" aria-hidden="true" /> กลับไปหน้าเกม</button>
          <h1>หน้าผู้จัดงาน</h1>
          {gate.at === 'checking' && <p role="status">กำลังตรวจสิทธิ์…</p>}
          {gate.at === 'offline' && <div><Problem text={gate.note} onRetry={() => void enter()} /><KeptQrButton /></div>}
          {gate.at === 'setup' && (
            <div className="adm-card space-y-3">
              <p><b>ยังไม่เปิดใช้ เพราะยังไม่ได้ตั้งรหัสผู้จัดงาน</b></p>
              <p>{gate.note}</p>
              <button type="button" className="adm-btn" onClick={() => void enter()}>ลองอีกครั้ง</button>
            </div>
          )}
          {gate.at === 'login' && <Login note={gate.note} onIn={(me) => setGate({ at: 'in', me, invite: me.isMaster && !isOn(INVITED_KEY) })} />}
        </main>
      )}
    </div>
  );
}

function Login({ note, onIn }: { note: string; onIn: (me: AdminMe) => void }) {
  const [code, setCode] = useState('');
  const [shown, setShown] = useState(false);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [slowUntil, setSlowUntil] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const soFar = helperCodeSoFar(code);
  const thai = !isTypable(code.trim()) && soFar === null;
  useEffect(() => field.current?.focus(), []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // ส่งตามที่พิมพ์เสมอ เว้นแต่ขีดหรือช่องว่างแบบพิเศษที่ติดมากับข้อความที่คัดลอก ซึ่งส่งไปไม่ได้
    const token = isTypable(code.trim()) ? code.trim() : helperCode(code) ?? soFar?.tidy ?? code.trim();
    if (!token || busy) return;
    if (thai) {
      setError('');
      field.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    setAdminToken(token);
    try {
      const me = await adminApi.me();
      rememberToken(token, keep);
      onIn(me);
    } catch (err) {
      setAdminToken('');
      const wrong = err instanceof WrongCode ? err : null;
      setSlowUntil(wrong && wrong.retryAfter > 0 ? Date.now() + wrong.retryAfter * 1000 : 0);
      setError(!wrong || (wrong.status === 429 && wrong.retryAfter <= 30) ? sayError(err) : `รหัสไม่ถูกต้อง ตรวจตัวพิมพ์แล้วลองใหม่${wrong.triesLeft === null || wrong.triesLeft > 3 ? '' : wrong.triesLeft > 0 ? ` ผิดได้อีก ${wrong.triesLeft} ครั้ง ก่อนระบบจะตรวจช้าลง` : ' ถ้าผิดอีก ระบบจะเริ่มตรวจช้าลง'}`);
      setBusy(false);
      field.current?.focus();
    }
  };
  return (
    <form className="adm-card space-y-4" onSubmit={(e) => void submit(e)}>
      <p role="status">{note || 'ใส่รหัสที่เจ้าของงานส่งให้คุณ'}</p>
      <div>
        <label className="adm-label" htmlFor="adm-code">รหัสผู้จัดงาน</label>
        <div className="flex gap-2">
          <input
            ref={field} id="adm-code" name="organiser-code" type={shown ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false}
            className="adm-field flex-1 min-w-0" value={code} aria-invalid={Boolean(error) || thai} aria-describedby="adm-code-tidy adm-code-error" onChange={(e) => {
              setCode(e.target.value);
              setError('');
            }}
          />
          <button type="button" className="adm-icon" aria-label={shown ? 'ซ่อนรหัส' : 'ดูรหัสที่พิมพ์'} aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}</button>
        </div>
        <p id="adm-code-tidy" className="adm-note mt-1">{soFar && <>{shown && <b className="adm-tidy">{soFar.tidy}</b>}พิมพ์แล้ว {soFar.typed} จาก {HELPER_CODE_LENGTH} ตัว ตัวเล็กหรือไม่ใส่ขีดก็ได้</>}</p>
        <p id="adm-code-error" role="alert" className="adm-error">{thai ? SWITCH_KEYBOARD : error}</p>
        {slowUntil > 0 && <SlowNote until={slowUntil} onDone={() => setSlowUntil(0)} />}
      </div>
      <label className="adm-check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /><span>จำรหัสไว้ในเครื่องนี้<small>เลือกเฉพาะมือถือของคุณเอง</small></span></label>
      <button type="submit" disabled={busy || !code.trim()} className="rbk-btn rbk-btn-gold w-full">{busy ? (slowUntil > 0 ? 'กำลังตรวจ รอสักครู่…' : 'กำลังตรวจ…') : 'เข้าใช้งาน'}</button>
    </form>
  );
}

/** ใส่ผิดหลายครั้ง: บอกเวลาที่เหลือ แต่ยังใส่รหัสที่ถูกได้ตลอด */
function SlowNote({ until, onDone }: { until: number; onDone: () => void }) {
  const [now, setNow] = useState(Date.now);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (left === 0) {
      onDone();
      return;
    }
    const t = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(t);
  }, [left, onDone, now]);
  return (
    <div className="adm-warn mt-2">
      <p>ใส่ผิดหลายครั้ง ระบบจึงตรวจช้าลงอีก <b className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b> นาที ไม่ต้องรอ รหัสที่ถูกต้องยังเข้าได้ อาจใช้เวลาไม่กี่วินาที</p>
    </div>
  );
}

interface Route { section: SectionId; arg: string }
const readRoute = (allowed: readonly { id: SectionId }[]): Route => {
  const [id, arg = ''] = window.location.hash.slice(1).split('/');
  return { section: allowed.find((s) => s.id === id)?.id ?? 'today', arg: decodeURIComponent(arg) };
};

interface DeskProps {
  me: AdminMe;
  invite: boolean;
  large: boolean;
  onLarge: () => void;
  onExit: () => void;
  onExpired: () => void;
  onSwitch: (token: string) => void;
  onSignOut: () => Promise<void>;
}
function Desk({ me, invite, large, onLarge, onExit, onExpired, onSwitch, onSignOut }: DeskProps) {
  const owner = me.role === 'owner';
  const sections = useMemo(() => sectionsFor(owner), [owner]);
  const [route, setRoute] = useState(() => readRoute(sections));
  const [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<{ id: number; text: string; bad?: boolean } | null>(null);
  const [undoable, setUndoable] = useState<{ id: number; text: string; run: () => Promise<unknown>; where: string } | null>(null);
  const [round, setRound] = useState(0);
  const [inviting, setInviting] = useState(invite);
  const [held, setHeld] = useState(false);
  const { busy: undoing, act: runUndo } = useActFor(onExpired);
  const title = useRef<HTMLHeadingElement>(null);
  const tabs = useRef<HTMLUListElement>(null);
  const now = sections.find((s) => s.id === route.section) ?? sections[0];

  useEffect(() => {
    const read = () => setRoute(readRoute(sections));
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [sections]);
  const go = useCallback((section: SectionId, arg = '') => {
    pushUrl(`${window.location.pathname}?admin=1#${section}${arg ? `/${encodeURIComponent(arg)}` : ''}`);
    setRoute({ section, arg });
    setMenu(false);
  }, []);

  // เปลี่ยนหน้า: เริ่มอ่านจากหัวเรื่อง และให้แถบเมนูเลื่อนตามมา
  const first = useRef(true);
  useEffect(() => {
    const tab = tabs.current?.querySelector<HTMLElement>('[aria-current]');
    if (tabs.current && tab) tabs.current.scrollTo({ left: tab.offsetLeft - 48 });
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    title.current?.focus({ preventScroll: true });
  }, [route.section]);
  const memberOpen = route.section === 'members' && route.arg !== '';
  useEffect(() => {
    if (memberOpen) window.scrollTo({ top: 0 });
  }, [memberOpen, route.arg]);

  useEffect(() => {
    fetchAdminFeedback({ area: '', status: '' }).then((res) => setUnread(res.unread), () => undefined);
  }, []);

  const where = `${route.section}/${route.arg}`;
  const at = useRef(where);
  at.current = where;
  const say = useCallback((text: string, undo?: () => Promise<unknown>) => {
    const id = Date.now();
    setToast({ id, text });
    setUndoable(undo ? { id, text, run: undo, where: at.current } : null);
  }, []);
  const undoHere = toast !== null && undoable?.id === toast.id;
  /** ปุ่มที่กดกำลังจะหายไป ให้เริ่มอ่านต่อจากหัวเรื่องของหน้า */
  const leaveToast = () => title.current?.focus({ preventScroll: true });
  const dismiss = useCallback(() => {
    setToast(null);
    setUndoable(null);
  }, []);
  useEffect(() => {
    if (!toast || held || undoing) return;
    const t = window.setTimeout(dismiss, undoHere ? UNDO_MS : 5_000);
    return () => window.clearTimeout(t);
  }, [toast, undoHere, held, undoing, dismiss]);
  // ข้อความแจ้งเป็นของหน้าที่เพิ่งทำ แต่ปุ่มเลิกทำตามไปด้วยจนหมดเวลาหรือปิดเอง เพราะมักรู้ตัวว่ากดผิดหลังออกจากหน้านั้น
  const canUndo = useRef(undoHere);
  canUndo.current = undoHere;
  useEffect(() => {
    if (!canUndo.current) dismiss();
  }, [route.section, dismiss]);
  const undo = async () => {
    if (!undoable) return;
    const err = await runUndo(undoable.run);
    if (!err) leaveToast();
    setHeld(false);
    setUndoable(null);
    if (!err && undoable.where !== at.current) setRound((n) => n + 1);
    const id = Date.now();
    setToast({ id, text: err || 'เลิกทำแล้ว กลับเป็นเหมือนเดิม', bad: Boolean(err) });
    if (err) setUndoable({ ...undoable, id });
  };

  const admin = useMemo<Admin>(() => ({ me, owner, say, signedOut: onExpired, switchTo: onSwitch, go }), [me, owner, say, onExpired, onSwitch, go]);
  const account = <Account me={me} large={large} onLarge={onLarge} onExit={onExit} onSignOut={onSignOut} />;

  return (
    <AdminContext.Provider value={admin}>
      <a href="#adm-title" className="adm-skip" onClick={(e) => { e.preventDefault(); title.current?.focus(); }}>ข้ามเมนู</a>
      <div className="adm-desk">
        <header className="adm-side">
          <div className="adm-brand">
            <img src="/icons/favicon-48.png?v=3" alt="" width={36} height={36} />
            <p><b>ผู้จัดงาน</b><span>{me.name}</span></p>
            <button type="button" className="adm-btn adm-menu-btn" aria-haspopup="dialog" onClick={() => setMenu(true)}><Menu className="w-5 h-5" aria-hidden="true" /> เมนู</button>
          </div>
          <nav aria-label="หน้าต่าง ๆ">
            <ul ref={tabs} className="adm-nav">
              {sections.map(({ id, name, icon: Icon }) => (
                <li key={id}>
                  <button type="button" aria-current={id === now.id ? 'page' : undefined} onClick={() => go(id)}>
                    <Icon className="w-5 h-5" aria-hidden="true" /> {name}
                    {id === 'feedback' && unread > 0 && <span className="adm-count">{unread}<span className="sr-only"> เรื่องยังไม่ได้อ่าน</span></span>}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="adm-side-foot">{account}</div>
        </header>
        <main className="adm-main" data-section={now.id}>
          <h1 ref={title} id="adm-title" tabIndex={-1}>{now.name}</h1>
          <Fragment key={round}>
          {now.id === 'today' && <TodaySection day={/^([1-9]|[12]\d|3[01])$/.test(route.arg) ? Number(route.arg) : null} onUnread={setUnread} />}
          {now.id === 'stops' && <StopsSection />}
          {now.id === 'members' && <MembersSection openId={route.arg} />}
          {now.id === 'feedback' && <div><FeedbackAdmin onUnread={setUnread} onAuthExpired={onExpired} onToast={(text, tone) => setToast({ id: Date.now(), text, bad: tone === 'err' })} /></div>}
          {now.id === 'board' && <BoardSection key={route.arg} open={route.arg} />}
          {now.id === 'missions' && <MissionsSection />}
          {now.id === 'announcements' && <AnnounceSection />}
          {now.id === 'admins' && <AdminsSection />}
          </Fragment>
        </main>
      </div>
      <div
        className="adm-toast-slot"
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        // หน้าต่างที่ปิดไปส่งโฟกัสมาที่ปุ่มเลิกทำเสมอ แต่ค้างข้อความไว้เฉพาะคนที่ใช้คีย์บอร์ด
        onFocus={(e) => setHeld(e.target.matches(':focus-visible'))}
        onBlur={() => setHeld(false)}
      >
        <div role="status">{toast && <p key={toast.id} className="adm-toast" data-bad={toast.bad || undefined}>{toast.text}</p>}</div>
        {undoHere && <button type="button" disabled={undoing} data-toast={toast.id} className="adm-undo" onClick={() => void undo()}><Undo2 className="w-5 h-5" aria-hidden="true" /> {undoing ? 'รอสักครู่…' : 'เลิกทำ'}</button>}
        {undoHere && !undoing && <button type="button" aria-label="ปิดข้อความนี้" className="adm-undo adm-undo-close" onClick={() => { leaveToast(); setHeld(false); dismiss(); }}><X className="w-5 h-5" aria-hidden="true" /></button>}
      </div>
      {inviting && (
        <OwnCode
          onClose={() => {
            turn(INVITED_KEY, true);
            setInviting(false);
          }}
        />
      )}
      {menu && (
        <Dialog title="เมนูผู้จัดงาน" onClose={() => setMenu(false)}>
          <ul className="adm-menu">
            {sections.map(({ id, name, about, icon: Icon }) => (
              <li key={id}><button type="button" aria-current={id === now.id ? 'page' : undefined} onClick={() => go(id)}><Icon className="w-6 h-6" aria-hidden="true" /><b>{name}</b><span>{about}</span></button></li>
            ))}
          </ul>
          {account}
        </Dialog>
      )}
    </AdminContext.Provider>
  );
}

/** เหมือน useAct แต่ใช้นอก context และคืนข้อความผิดพลาด */
function useActFor(onExpired: () => void) {
  const [busy, setBusy] = useState(false);
  const act = async (run: () => Promise<unknown>): Promise<string> => {
    setBusy(true);
    try {
      await run();
      return '';
    } catch (err) {
      if (isSignedOut(err)) onExpired();
      return `ยังเลิกทำไม่ได้: ${sayError(err)}`;
    } finally {
      setBusy(false);
    }
  };
  return { busy, act };
}

function Account({ me, large, onLarge, onExit, onSignOut }: Omit<DeskProps, 'invite' | 'onExpired' | 'onSwitch'>) {
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="adm-account">
      <p>เข้าใช้โดย <b>{me.name}</b><br />สิทธิ์: {ROLE[me.role]}</p>
      <button type="button" className="adm-btn" aria-pressed={large} onClick={onLarge}>ก+ {large ? 'ตัวอักษรปกติ' : 'ตัวอักษรใหญ่'}</button>
      <button type="button" className="adm-btn" onClick={onExit}><ArrowLeft className="w-5 h-5" aria-hidden="true" /> กลับไปหน้าเกม</button>
      <button
        type="button" className="adm-btn" disabled={leaving}
        onClick={() => {
          setLeaving(true);
          void onSignOut();
        }}
      >
        <LogOut className="w-5 h-5" aria-hidden="true" /> {leaving ? 'กำลังออก…' : 'ออกจากระบบ'}
      </button>
    </div>
  );
}
