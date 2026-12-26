/* Hallmark · pre-emit critique: P4 H4 E4 S5 R5 V4 */
import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { GuideBear } from './GuideBear';
import { readLastTier, walkSheetSrc } from './rankBears';

interface AppLoadingScreenProps {
  /** โหลดไม่สำเร็จเพราะเน็ตหรือเซิร์ฟเวอร์: แสดงปุ่มลองอีกครั้ง (ยังล็อกอินอยู่) */
  failed: boolean;
  onRetry: () => void;
}

/** หลังรอเกินเท่านี้ บอกว่าสัญญาณอาจช้า ให้รู้ว่าแอปไม่ได้ค้าง */
const SLOW_AFTER_MS = 8000;

/**
 * หน้าเปิดแอประหว่างโหลดข้อมูลอาสาสมัคร: น้องหมีเดินบนทางโรยกลีบดาวเรือง
 * (ผู้ที่ตั้งค่าลดการเคลื่อนไหว เห็นน้องหมียืนไหว้แทน)
 * ถ้าโหลดไม่สำเร็จ แสดงหน้าเชื่อมต่อไม่ได้ พร้อมปุ่มลองอีกครั้ง โดยไม่ออกจากระบบ
 */
export function AppLoadingScreen({ failed, onRetry }: AppLoadingScreenProps) {
  const [slow, setSlow] = useState(false);
  // ใส่ชุดตามแรงค์ล่าสุดของคนที่ล็อกอินบนเครื่องนี้ (ยังโหลดข้อมูลไม่เสร็จ จึงใช้ค่าที่จำไว้)
  const [tier] = useState(readLastTier);

  useEffect(() => {
    if (failed) return;
    setSlow(false);
    const t = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [failed]);

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#FFFDF7] via-[#F0F7FF] to-ground flex flex-col items-center justify-center gap-5 px-6 text-center animate-tab-enter">
      {failed ? (
        <>
          <GuideBear pose="wai" tier={tier} height={144} className="drop-shadow-[0_6px_8px_rgba(23,32,51,0.15)]" />
          <div role="alert" className="space-y-1.5 max-w-[300px]">
            <h1 className="font-display text-lg font-extrabold text-ink inline-flex items-center gap-2">
              <WifiOff className="w-5 h-5 text-ink-soft" aria-hidden="true" />
              ยังเชื่อมต่อไม่ได้
            </h1>
            {/* แยกเป็นวลีสั้นทีละบรรทัด ไม่พึ่งการตัดคำภาษาไทยของเบราว์เซอร์ */}
            <p className="text-sm font-medium text-ink-soft leading-relaxed">
              <span className="block">สัญญาณอาจขาดช่วงอยู่</span>
              <span className="block">ข้อมูลและดวงบุญของคุณยังอยู่ครบ</span>
              <span className="block">กดลองอีกครั้งได้เลย</span>
            </p>
          </div>
          <button type="button" onClick={onRetry} className="rbk-btn rbk-btn-sky px-6 text-base font-display">
            <RefreshCw className="w-5 h-5" aria-hidden="true" />
            ลองอีกครั้ง
          </button>
        </>
      ) : (
        <>
          {/* น้องหมีเดินอยู่กับที่ ทางโรยกลีบเลื่อนผ่านใต้เท้า */}
          <div aria-hidden="true" className="relative w-[220px] h-[150px]">
            <div className="absolute left-1/2 -translate-x-1/2 bottom-5 w-[104px] h-[104px] overflow-hidden motion-reduce:hidden">
              <img
                src={walkSheetSrc(tier)}
                alt=""
                className="h-full w-[400%] max-w-none block select-none animate-monk-sprite"
                draggable={false}
              />
            </div>
            <GuideBear
              pose="wai"
              tier={tier}
              height={120}
              className="hidden motion-reduce:block absolute left-1/2 -translate-x-1/2 bottom-4"
            />
            <div className="absolute inset-x-0 bottom-2 h-5 rounded-full bg-white border-2 border-ink/15 overflow-hidden shadow-[0_3px_0_rgba(23,32,51,0.08)]">
              <div className="loading-path-petals h-full w-[200%]" />
            </div>
          </div>

          <div role="status" aria-live="polite" className="space-y-1.5 max-w-[300px]">
            <h1 className="font-display text-lg font-extrabold text-ink">กำลังเปิดพาสปอร์ตบุญ</h1>
            <p className="text-sm font-medium text-ink-soft leading-relaxed">
              {slow ? 'สัญญาณอาจช้าอยู่ รออีกนิดนะ' : 'กำลังเตรียมเส้นทางและดวงบุญของคุณ'}
            </p>
          </div>
        </>
      )}
    </main>
  );
}
