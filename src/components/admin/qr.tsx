/** QR ของแต่ละวัน: แสดงให้สแกนจากจอ พิมพ์เป็นแผ่น A4 และใช้ต่อได้เมื่อสัญญาณหลุด */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import qrcode from 'qrcode-generator';
import { AlertTriangle, Printer, QrCode as QrIcon } from 'lucide-react';
import { adminApi, keepQr, keptQr, type StopCode } from '../../lib/admin';
import { ApiError } from '../../lib/api';
import { Dialog, Problem, useAct, useAdmin } from './kit';
import { clock, longDate, whereOf } from './words';

/** ขอบขาว 4 ช่องตามมาตรฐาน กล้องเก่าจึงอ่านได้ */
const QUIET = 4;

/** วาด QR ในเครื่องนี้เอง รหัสไม่ถูกส่งไปที่ไหน */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'Q');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) if (qr.isDark(y, x)) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
    }
    return { size: n + QUIET * 2, path: d };
  }, [value]);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="adm-qr">
      <rect width={size} height={size} className="adm-qr-paper" />
      <path d={path} />
    </svg>
  );
}

export interface QrStop {
  id: number;
  day: number;
  title: string;
  landmark: string;
  unlockDate: string;
  guessable?: boolean;
}

/** แผ่น A4 หนึ่งแผ่นต่อวัน เห็นเฉพาะตอนพิมพ์ */
export function PrintSheets({ sheets }: { sheets: { stop: QrStop; code: StopCode }[] }) {
  return createPortal(
    <div className="adm-prints" aria-hidden="true">
      {sheets.map(({ stop, code }) => (
        <div key={stop.id} className="adm-print">
          <p className="adm-print-event">ธรรมยาตรา · เช็กอินอาสาสมัคร</p>
          <p className="adm-print-day">วันที่ {stop.day}</p>
          <p className="adm-print-date">{longDate(stop.unlockDate)}</p>
          <p className="adm-print-place">{stop.title}</p>
          {whereOf(stop) && <p className="adm-print-date">{whereOf(stop)}</p>}
          <QrCode value={code.qrToken} label="" />
          <p className="adm-print-how">เปิดเกมธรรมยาตรา เลือกวันที่ {stop.day} แล้วกด “สแกน QR Code”</p>
          {code.dailyCode && <p className="adm-print-code">หรือพิมพ์รหัส <b>{code.dailyCode}</b></p>}
        </div>
      ))}
    </div>,
    document.body,
  );
}

function QrBody({ stop, code, status, owner = false }: { stop: QrStop; code: StopCode; status: ReactNode; owner?: boolean }) {
  // มีคนต่อแถวสแกนอยู่ จอไม่ควรดับเอง
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    navigator.wakeLock?.request('screen').then((l) => {
      if (gone) void l.release();
      else lock = l;
    }, () => undefined);
    return () => {
      gone = true;
      void lock?.release();
    };
  }, []);
  return (
    <>
      <QrCode value={code.qrToken} label={`QR สำหรับเช็กอินวันที่ ${stop.day}`} />
      {code.dailyCode && (
        <p className="text-center">
          <span className="adm-note block">สแกนไม่ได้ ให้พิมพ์รหัสนี้ในแอป</span>
          <b className="adm-code">{code.dailyCode}</b>
        </p>
      )}
      {status}
      {stop.guessable && (
        <p className="adm-warn">
          <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
          {owner ? 'รหัสนี้เดาง่าย เปลี่ยนใหม่ได้ที่หน้า “วันและรหัส” ก่อนพิมพ์แจก' : 'รหัสนี้เดาง่าย ก่อนพิมพ์แจก ขอให้เจ้าของงานเปลี่ยนรหัสใหม่'}
        </p>
      )}
      <button type="button" className="rbk-btn rbk-btn-gold w-full" onClick={() => window.print()}>
        <Printer className="w-5 h-5" aria-hidden="true" /> พิมพ์แผ่น A4
      </button>
      <PrintSheets sheets={[{ stop, code }]} />
    </>
  );
}
const About = ({ stop }: { stop: QrStop }) => (
  <p className="adm-note -mt-2">{longDate(stop.unlockDate)}<br /><b className="text-ink">{stop.title}</b>{whereOf(stop) && <><br />{whereOf(stop)}</>}</p>
);

/** fresh = รหัสที่เพิ่งเปลี่ยน แสดงได้ทันทีโดยไม่ต้องโหลดอีก */
export function QrDialog({ stop, fresh, onClose }: { stop: QrStop; fresh?: StopCode; onClose: () => void }) {
  const [shown, setShown] = useState<{ code: StopCode; at: number } | null>(() => {
    if (fresh) return { code: fresh, at: Date.now() };
    const kept = keptQr();
    return kept?.stop.id === stop.id ? kept : null;
  });
  const { owner } = useAdmin();
  const [offline, setOffline] = useState(false);
  const { busy, error, act } = useAct();
  const open = () => void act(async () => {
    try {
      const code = await adminApi.stopCode(stop.id);
      setShown({ code, at: Date.now() });
      setOffline(false);
      keepQr(stop, code);
    } catch (err) {
      const lost = !(err instanceof ApiError) || err.status >= 500;
      if (!lost) setShown(null);
      if (!lost || !shown) throw err;
      setOffline(true);
    }
  });
  useEffect(() => {
    if (fresh) keepQr(stop, fresh);
    else open();
  }, [stop.id]);

  return (
    <Dialog title={fresh ? `QR ใหม่ของวันที่ ${stop.day}` : `QR วันที่ ${stop.day}`} onClose={onClose}>
      <About stop={stop} />
      {fresh && <p className="adm-warn">แผ่นเดิมใช้ไม่ได้แล้ว พิมพ์แผ่นนี้ไปติดแทน</p>}
      {error && <Problem text={error} onRetry={open} />}
      {busy && !shown && <div role="status" className="adm-wait adm-wait-qr"><span className="sr-only">กำลังเปิดรหัส</span></div>}
      {shown && (
        <QrBody
          stop={stop}
          owner={owner}
          code={shown.code}
          status={(
            <div role="status">
              {offline ? <KeptNote at={shown.at} onRetry={open} busy={busy} /> : <p className="adm-note text-center">โหลดเมื่อ {clock(new Date(shown.at))} น.</p>}
            </div>
          )}
        />
      )}
    </Dialog>
  );
}
function KeptNote({ at, onRetry, busy }: { at: number; onRetry?: () => void; busy?: boolean }) {
  return (
    <div className="adm-warn">
      <p>ตอนนี้ไม่มีสัญญาณ นี่คือ QR ที่โหลดไว้เมื่อ {clock(new Date(at))} น. ให้สมาชิกสแกนได้ ถ้ามีคนเปลี่ยนรหัสหลังเวลานั้น ต้องต่ออินเทอร์เน็ตแล้วเปิดใหม่</p>
      {onRetry && <button type="button" className="adm-btn" disabled={busy} onClick={onRetry}>{busy ? 'กำลังลอง…' : 'ลองต่ออีกครั้ง'}</button>}
    </div>
  );
}

/** เปิดหน้านี้ไม่ได้เพราะไม่มีสัญญาณ แต่ QR ของวันนี้ยังอยู่ในแท็บ */
export function KeptQrButton() {
  const [kept] = useState(keptQr);
  const [open, setOpen] = useState(false);
  if (!kept) return null;
  return (
    <>
      <button type="button" className="rbk-btn rbk-btn-gold w-full mb-3" onClick={() => setOpen(true)}><QrIcon className="w-5 h-5" aria-hidden="true" /> แสดง QR วันนี้ที่โหลดไว้</button>
      {open && (
        <Dialog title={`QR วันที่ ${kept.stop.day}`} onClose={() => setOpen(false)}>
          <About stop={kept.stop} />
          <QrBody stop={kept.stop} code={kept.code} status={<KeptNote at={kept.at} />} />
        </Dialog>
      )}
    </>
  );
}
