/** ชิ้นส่วนที่ทุกหน้าของผู้จัดงานใช้ร่วมกัน */
import {
  createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type Dispatch, type FormEvent, type ReactNode, type SetStateAction,
} from 'react';
import { ChevronLeft, ChevronRight, CloudOff, X } from 'lucide-react';
import { ApiError } from '../../lib/api';
import { Clash, isSignedOut, onMaybeChanged, sayError, type AdminMe } from '../../lib/admin';
import { AvatarBadge } from '../AvatarBadge';
import type { SectionId } from './sections';
import { when } from './words';

export interface Admin {
  me: AdminMe;
  owner: boolean;
  /** บอกผลสั้น ๆ พร้อมปุ่มเลิกทำเมื่อย้อนได้ */
  say: (text: string, undo?: () => Promise<unknown>) => void;
  signedOut: () => void;
  /** ใช้รหัสใหม่ในเครื่องนี้แทนรหัสที่เข้ามา */
  switchTo: (token: string) => void;
  go: (section: SectionId, arg?: string) => void;
}
export const AdminContext = createContext<Admin | null>(null);
export function useAdmin(): Admin {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error('AdminContext missing');
  return admin;
}

export interface Load<T> {
  data: T | null;
  error: string;
  loading: boolean;
  reload: () => void;
  /** นับครั้งที่ข้อมูลมาเพราะคนกดหรือเปิดหน้า ไม่นับที่โหลดเงียบ ๆ */
  round: number;
  /** key ที่ข้อมูลบนจอเป็นของมัน ต่างจากที่ขอไปเมื่อยังโหลดไม่เสร็จหรือโหลดไม่ได้ */
  of: string;
  /** ของบนจอเป็นของที่ขอไว้ก่อนหน้า ยังไม่ใช่ของที่เพิ่งขอ */
  behind: boolean;
  /** ครั้งล่าสุดที่โหลดใหม่ไม่ได้ ทั้งที่ยังมีของเดิมอยู่บนจอ หายเองเมื่อโหลดได้ */
  missed: { at: number; offline: boolean } | null;
  /** โหลดใหม่เงียบ ๆ แล้วใส่ข้อมูลเมื่อ idle บอกว่าไม่มีใครกำลังแตะ พลาดก็คงของเดิมและจดไว้ใน missed */
  refresh: (idle: () => Promise<void>) => Promise<boolean>;
  setData: Dispatch<SetStateAction<T | null>>;
}
const missedNow = (err: unknown) => ({ at: Date.now(), offline: !(err instanceof ApiError) });
/** โหลดข้อมูลเมื่อ key เปลี่ยน ของเดิมยังอยู่บนจอระหว่างโหลดใหม่ คำตอบที่มาช้ากว่าไม่ทับของใหม่ */
export function useLoad<T>(run: (signal: AbortSignal) => Promise<T>, key: string): Load<T> {
  const { signedOut } = useAdmin();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [round, setRound] = useState(0);
  const [arrived, setArrived] = useState(0);
  const [of, setOf] = useState(key);
  const [missed, setMissed] = useState<Load<T>['missed']>(null);
  const latest = useRef({ run, signedOut });
  latest.current = { run, signedOut };
  const turn = useRef(0);
  useEffect(() => {
    const stop = new AbortController();
    turn.current += 1;
    setLoading(true);
    latest.current
      .run(stop.signal)
      .then((next) => {
        if (stop.signal.aborted) return;
        setData(next);
        setOf(key);
        setArrived((n) => n + 1);
        setMissed(null);
        setError('');
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (stop.signal.aborted) return;
        if (isSignedOut(err)) latest.current.signedOut();
        setError(sayError(err));
        setMissed(missedNow(err));
        setLoading(false);
      });
    return () => stop.abort();
  }, [key, round]);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  const refresh = useCallback(async (idle: () => Promise<void>) => {
    const mine = turn.current;
    try {
      const next = await latest.current.run(new AbortController().signal);
      await idle();
      if (turn.current !== mine) return true;
      setData(next);
      setMissed(null);
      setError('');
      return true;
    } catch (err) {
      if (turn.current === mine && isSignedOut(err)) latest.current.signedOut();
      await idle();
      if (turn.current === mine) setMissed(missedNow(err));
      return false;
    }
  }, []);
  // บันทึกแล้วไม่ได้คำตอบ: ดูของจริงในระบบ รายการบนจอจะได้ไม่ค้างเป็นของเก่า
  useEffect(() => onMaybeChanged(() => void refresh(() => Promise.resolve())), [refresh]);
  // ออกจากหน้าแล้ว คำตอบที่ยังค้างไม่มีผล
  useEffect(() => () => void (turn.current += 1), []);
  return { data, error, loading, reload, round: arrived, of, behind: of !== key, missed, refresh, setData };
}

/** คงลำดับเดิมบนจอเมื่อตัวเลขเปลี่ยนเอง ของใหม่ต่อท้าย เรียงใหม่เมื่อ reset เปลี่ยน */
export function useKeptOrder(keys: string[], reset: string): string[] {
  const kept = useRef({ reset, keys });
  const old = kept.current.reset === reset ? kept.current.keys.filter((k) => keys.includes(k)) : [];
  kept.current = { reset, keys: [...old, ...keys.filter((k) => !old.includes(k))] };
  return kept.current.keys;
}

const EVERY = 60_000;
/** หน้าจอที่เปิดค้างไว้ได้ตัวเลขใหม่ทุกนาที หยุดเมื่อไม่ได้เปิดดู และรอเมื่อมีหน้าต่างเปิดหรือนิ้วเพิ่งแตะจอ */
export function useKeepFresh(at: number, refresh: (idle: () => Promise<void>) => Promise<unknown>): void {
  useEffect(() => {
    let timer = 0;
    let touched = 0;
    let due = at + EVERY;
    let gone = false;
    const wait = (ms: number) => new Promise<void>((done) => void window.setTimeout(done, ms));
    const idle = async () => {
      while (!gone && (document.querySelector('dialog[open]') || Date.now() - touched < 4_000)) await wait(1_000);
    };
    const plan = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === 'visible') timer = window.setTimeout(() => {
        due = Date.now() + EVERY;
        void refresh(idle).then(() => !gone && plan());
      }, Math.max(1_000, due - Date.now()));
    };
    const touch = () => void (touched = Date.now());
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const;
    for (const e of events) window.addEventListener(e, touch, { capture: true, passive: true });
    // สัญญาณกลับมาแล้วลองทันที ไม่ต้องรอครบนาที
    const back = () => {
      due = Date.now();
      plan();
    };
    window.addEventListener('online', back);
    document.addEventListener('visibilitychange', plan);
    plan();
    return () => {
      gone = true;
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, touch, { capture: true });
      window.removeEventListener('online', back);
      document.removeEventListener('visibilitychange', plan);
    };
  }, [at, refresh]);
}

/** ทำรายการหนึ่งครั้ง: กันกดซ้ำ บอกข้อผิดพลาด และพาไปกรอกรหัสใหม่เมื่อหมดสิทธิ์ */
export function useAct() {
  const { signedOut } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const act = async (run: () => Promise<void>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await run();
      return true;
    } catch (err) {
      if (isSignedOut(err)) signedOut();
      setError(sayError(err));
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, error, act, setError };
}

export function Problem({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="adm-problem">
      <CloudOff className="w-5 h-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">{text}</p>
      {onRetry && <button type="button" onClick={onRetry} className="adm-btn">ลองใหม่</button>}
    </div>
  );
}

/** บอกว่ายังรออยู่ เมื่อนานเกินกว่าจะเงียบได้ คำตอบที่มาเร็วจึงไม่ทำให้ข้อความวาบ */
export function Waiting({ on, after, children, className }: { on: boolean; after: number; children: ReactNode; className: string }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = window.setTimeout(() => setLate(true), after);
    return () => {
      window.clearTimeout(t);
      setLate(false);
    };
  }, [on, after]);
  return <div role="status" className={className}>{on && late && <p>{children}</p>}</div>;
}

/**
 * ครอบเนื้อหาที่โหลดมา: รอ ผิดพลาด (มีปุ่มลองใหม่) ว่าง และข้อมูลเก่าที่กำลังโหลดใหม่
 * ของที่ไม่ใช่สิ่งที่ขอไว้ (คำค้น ตัวกรอง หรือหน้าก่อน) เห็นได้แต่แตะไม่ได้ และหายไปเมื่อโหลดของใหม่ไม่ได้
 */
export function Loaded<T>({ load, rows = 4, waiting = false, busy = 'กำลังโหลด…', children }: {
  load: Load<T>; rows?: number; /** กำลังพิมพ์ ยังไม่ได้ส่งคำขอใหม่ */ waiting?: boolean; busy?: string; children: (data: T) => ReactNode;
}) {
  const old = load.behind || waiting;
  const box = useRef<HTMLDivElement>(null);
  const inside = useRef(false);
  // ปุ่มที่เพิ่งกด (เช่น หน้าถัดไป) อยู่ในส่วนที่แตะไม่ได้ชั่วคราว: คืนโฟกัสให้รายการเมื่อของใหม่มา
  useLayoutEffect(() => {
    if (old) inside.current = Boolean(box.current?.contains(document.activeElement));
    else if (inside.current && (document.activeElement === document.body || box.current?.contains(document.activeElement))) {
      inside.current = false;
      box.current?.focus({ preventScroll: true });
    }
  }, [old]);
  return (
    <>
      <Waiting on={Boolean(load.data) && (load.loading || waiting) && old} after={400} className="adm-seek">{busy}</Waiting>
      {load.error && <Problem text={load.error} onRetry={load.reload} />}
      {!load.data && load.loading && (
        <div role="status" className="space-y-2.5">
          <span className="sr-only">กำลังโหลด</span>
          {Array.from({ length: rows }, (_, i) => <div key={i} className="adm-wait" />)}
        </div>
      )}
      {load.data && !(load.error && load.behind && !load.loading) && (
        <div ref={box} tabIndex={-1} inert={old} aria-busy={load.loading || waiting} className={`adm-loaded ${load.loading || waiting ? 'adm-stale' : ''}`}>
          {children(load.data)}
        </div>
      )}
    </>
  );
}

/** รูปของสมาชิก ชื่ออยู่ข้าง ๆ แล้ว โปรแกรมอ่านจอจึงข้ามรูป */
export function Face({ of }: { of: { avatarUrl: string; avatarEmoji: string } }) {
  return <span aria-hidden="true" className="contents"><AvatarBadge avatarUrl={of.avatarUrl} avatarEmoji={of.avatarEmoji} sizeClass="w-11 h-11" /></span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="adm-empty">{children}</p>;
}

const NARROW = '(max-width: 374px)';
/** จอเล็กมาก: หน้ายาวเกินไปสำหรับคนที่ยืนอยู่หน้างาน */
export const useNarrow = (): boolean => useSyncExternalStore((tell) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener('change', tell);
  return () => m.removeEventListener('change', tell);
}, () => window.matchMedia(NARROW).matches, () => false);

/** fold = เรื่องที่ไม่ต้องใช้หน้างาน พับไว้บนจอเล็กมาก */
export function Card({ title, note, action, children, className = '', fold = false }: {
  title?: string; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; fold?: boolean;
}) {
  const id = useId();
  const narrow = useNarrow();
  if (fold && narrow) {
    return (
      <details className={`adm-card adm-fold ${className}`}>
        <summary><h2>{title}</h2></summary>
        {action}
        {children}
      </details>
    );
  }
  return (
    <section aria-labelledby={title ? id : undefined} className={`adm-card ${className}`}>
      {title && (
        <div className="adm-card-head">
          <div className="min-w-0">
            <h2 id={id}>{title}</h2>
            {note && <p>{note}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** คำอธิบายที่ไม่ต้องอ่านทุกครั้ง แตะเปิดเมื่อสงสัย */
export function How({ children }: { children: ReactNode }) {
  return (
    <details className="adm-how">
      <summary>ตัวเลขนี้นับอย่างไร</summary>
      <ul>{children}</ul>
    </details>
  );
}

export function Pager({ page, pages, total, unit, onPage, busy }: {
  page: number; pages: number; total: number; unit: string; onPage: (page: number) => void; busy: boolean;
}) {
  if (pages <= 1) return <p className="adm-note py-3 text-center">ทั้งหมด {total.toLocaleString('en-US')} {unit}</p>;
  return (
    <nav aria-label="เปลี่ยนหน้า" className="flex flex-wrap items-center justify-between gap-2 pt-3">
      <button type="button" className="adm-btn" disabled={page <= 1 || busy} onClick={() => onPage(page - 1)}>
        <ChevronLeft className="w-5 h-5" aria-hidden="true" /> ก่อนหน้า
      </button>
      <span role="status" className="adm-note text-center">
        หน้า {page} จาก {pages}<br />{total.toLocaleString('en-US')} {unit}
      </span>
      <button type="button" className="adm-btn" disabled={page >= pages || busy} onClick={() => onPage(page + 1)}>
        ถัดไป <ChevronRight className="w-5 h-5" aria-hidden="true" />
      </button>
    </nav>
  );
}

export function Tabs<T extends string>({ label, value, options, onChange, soft }: {
  soft?: boolean; label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="adm-tabs" data-soft={soft || undefined}>
      {options.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>
      ))}
    </div>
  );
}

const layered = () => (window.history.state as { admDialog?: boolean } | null)?.admDialog === true;
let openDialogs = 0;
let leaving = false;
/** เก็บรายการประวัติของหน้าต่างที่ปิดไปแล้ว เครื่องช้าอาจเปิดหน้าต่างใหม่ก่อนถอยเสร็จ หน้าต่างใหม่ต้องไม่ปิดตาม */
function leaveLayer(): void {
  leaving = true;
  window.addEventListener('popstate', () => void window.setTimeout(() => {
    leaving = false;
    if (openDialogs > 0 && !layered()) window.history.pushState({ admDialog: true }, '');
  }, 0), { once: true });
  window.history.back();
}
/** ปุ่มย้อนกลับของมือถือปิดหน้าต่างก่อน ไม่พาออกจากหน้า */
function useBackCloses(onBack: () => void): void {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    openDialogs += 1;
    if (!layered()) window.history.pushState({ admDialog: true }, '');
    const onPop = () => {
      if (!leaving && !layered()) back.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      openDialogs -= 1;
      window.removeEventListener('popstate', onPop);
      window.setTimeout(() => {
        if (openDialogs === 0 && layered() && !leaving) leaveLayer();
      }, 0);
    };
  }, []);
}
/** ไปที่อยู่ใหม่ ถ้ามีหน้าต่างเปิดอยู่ให้ใช้รายการประวัติของหน้าต่างนั้นแทน */
export function pushUrl(url: string): void {
  if (layered()) window.history.replaceState({}, '', url);
  else window.history.pushState({}, '', url);
}

const undoButton = () => document.querySelector<HTMLElement>('.adm-undo[data-toast]');
/** หน้าต่างซ้อน: <dialog> ของเบราว์เซอร์กักโฟกัสและคืนโฟกัสให้เอง ปุ่มย้อนกลับของมือถือปิดได้ */
export function Dialog({ title, onClose, busy = false, wide = false, children }: {
  title: string; onClose: () => void; busy?: boolean; wide?: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const close = () => {
    if (!busy) onClose();
  };
  useBackCloses(onClose);
  useEffect(() => {
    const el = ref.current;
    const from = document.activeElement;
    const before = undoButton()?.dataset.toast;
    el?.showModal();
    return () => {
      el?.close();
      // เพิ่งทำสำเร็จและเลิกทำได้: ไปที่ปุ่มเลิกทำ ไม่อย่างนั้นกลับที่เดิม ถ้าที่เดิมหายไปแล้วเริ่มที่หัวเรื่องของหน้า
      const undo = undoButton();
      const back = from instanceof HTMLElement && from !== document.body && from.isConnected ? from : null;
      if (undo && undo.dataset.toast !== before) undo.focus({ preventScroll: true });
      else back?.focus();
      const now = document.activeElement;
      if (!now || now === document.body) document.getElementById('adm-title')?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={`adm-dialog ${wide ? 'adm-dialog-wide' : ''}`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="adm-dialog-body">
        <div className="flex items-start justify-between gap-3">
          <h2 id={id} tabIndex={-1} autoFocus>{title}</h2>
          <button type="button" aria-label="ปิด" disabled={busy} onClick={close} className="adm-icon -mt-1.5 -mr-1.5">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {children}
        <Waiting on={busy} after={8_000} className="adm-note">ยังรอคำตอบอยู่ สัญญาณอาจอ่อน อย่าเพิ่งปิดหน้านี้</Waiting>
      </div>
    </dialog>
  );
}

/** ถามก่อนทำเรื่องสำคัญ: บอกผลที่จะเกิด แล้วค่อยยืนยัน */
export function Confirm({ title, children, yes, danger = false, disabled = false, onYes, onClose }: {
  title: string; children?: ReactNode; yes: string; danger?: boolean; disabled?: boolean; onYes: () => Promise<void>; onClose: () => void;
}) {
  const { busy, error, act } = useAct();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await act(onYes)) onClose();
  };
  return (
    <Dialog title={title} onClose={onClose} busy={busy}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        {children}
        {error && <Problem text={error} />}
        <div className="adm-actions">
          <button type="button" className="adm-btn" disabled={busy} onClick={onClose}>ไม่ทำ</button>
          <button type="submit" disabled={busy || disabled} className={`rbk-btn ${danger ? 'rbk-btn-crimson' : 'rbk-btn-gold'}`}>
            {busy ? 'กำลังบันทึก…' : yes}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** บันทึกพร้อมเลขรุ่นที่เปิดมา ถ้ามีคนแก้ช่องเดียวกันไปก่อน จะได้รู้และเลือกก่อนทับ */
export function useVersion(first: number | undefined, onClash: () => void) {
  const version = useRef(first);
  const [clash, setClash] = useState<Clash | null>(null);
  const save = async <T,>(run: (version: number | undefined) => Promise<T>): Promise<T> => {
    try {
      return await run(version.current);
    } catch (err) {
      if (err instanceof Clash) {
        version.current = err.version;
        setClash(err);
        onClash();
      }
      throw err;
    }
  };
  return { clash, save };
}
/** ช่องที่ชนกัน: ค่าของอีกคน และปุ่มใช้ค่านั้นแทนของเรา */
export function Clashes({ clash, names, mine, show = String, onTake }: {
  clash: Clash | null; /** ชื่อช่องตามที่เขียนในหน้าต่างนี้ */ names: Record<string, string>; mine: (field: string) => string; show?: (value: string | number | boolean, field: string) => string; onTake: (field: string, value: string) => void;
}) {
  // กดบันทึกแล้วไม่ได้บันทึก: พาไปอ่านเหตุผลเลย ไม่ปล่อยให้ค้างอยู่ที่ปุ่มล่างสุด
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!clash) return;
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'center' });
  }, [clash]);
  if (!clash) return null;
  return (
    <div ref={box} tabIndex={-1} role="group" aria-label="ยังไม่ได้บันทึก มีคนแก้ช่องเดียวกันไปก่อน" className="adm-warn adm-clash">
      <p><b>ยังไม่ได้บันทึก</b> มีคนแก้ช่องเดียวกันไปก่อน เลือกใช้ของเขา หรือกดปุ่มด้านล่างเพื่อใช้ของคุณแทน</p>
      <ul>
        {clash.conflicts.map((c) => {
          const theirs = show(c.value, c.field);
          const name = names[c.field] ?? c.label;
          const taken = mine(c.field).trim() === theirs.trim();
          return (
            <li key={c.field}>
              <p><b>{name}</b> <span>{c.by} · {when(c.at)}</span></p>
              <blockquote>{theirs || '(ว่าง)'}</blockquote>
              <button type="button" className="adm-btn" disabled={taken} onClick={() => onTake(c.field, theirs)}>{taken ? 'ใช้ข้อความนี้แล้ว' : 'ใช้ของเขา'}<span className="sr-only"> ช่อง{name}</span></button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
