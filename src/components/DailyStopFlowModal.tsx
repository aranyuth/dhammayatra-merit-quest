import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { dayPhotoFor } from '../lib/dayPhotos';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  Crown,
  Lightbulb,
  Lock,
  QrCode,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { compressImageFile } from '../lib/imageResize';
import type { DailyMissionNode, RankInfo, RouteStop, VolunteerProfile } from '../types';
import { AvatarBadge } from './AvatarBadge';
import { QrScannerPanel } from './QrScannerPanel';
import { thaiDayDate, thaiShortDate } from '../lib/thaiDate';
import { RankEmblem } from './RankEmblem';
import { useBackLayer } from '../game/useBackLayer';

interface DailyStopFlowModalProps {
  stop: RouteStop;
  volunteer: VolunteerProfile;
  rank: RankInfo;
  onClose: () => void;
  onCheckin: (payload: {
    stopId?: number;
    qrCodeToken?: string;
    dailyCode?: string;
    note?: string;
  }) => Promise<void>;
  onUploadPhoto: (stopId: number, photoDataUrl: string) => Promise<void>;
  onCompleteDailyMission: (
    dailyMissionId: number,
    payload: { reflectionNote: string; buddyName: string },
  ) => Promise<void>;
  onCelebrateStep4: () => void;
  /** เปิดตรงไปที่ภารกิจลำดับนี้ (คำชวนจากลานแสง) */
  focusMission?: number;
  /** ปิดแล้วกลับไปที่ไหน */
  backTo?: { short: string; long: string };
}

export function DailyStopFlowModal({
  stop,
  volunteer,
  rank,
  onClose,
  onCheckin,
  onUploadPhoto,
  onCompleteDailyMission,
  onCelebrateStep4,
  focusMission,
  backTo = { short: 'แผนที่', long: 'กลับหน้าแผนที่ 31 วัน' },
}: DailyStopFlowModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(focusMission ? 3 : 1);
  const [dailyCodeInput, setDailyCodeInput] = useState('');
  const [note, setNote] = useState(stop.checkin?.note ?? '');
  const [activeMission, setActiveMission] = useState<DailyMissionNode | null>(
    () => stop.dailyMissions.find((m) => m.sortOrder === focusMission && m.status !== 'completed') ?? null,
  );
  const [reflectionNote, setReflectionNote] = useState('');
  const [buddyName, setBuddyName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [error, setError] = useState('');

  const dayPhoto = dayPhotoFor(stop.dayNumber);
  const missionsTotal = stop.dailyMissionsTotalCount;
  const missionsDone = stop.dailyMissionsCompletedCount;
  const missionsLeft = Math.max(0, missionsTotal - missionsDone);
  // ทำภารกิจข้อสุดท้ายของวันเสร็จ: พาไปการ์ดสรุปเลย (ช่วงฉลองใหญ่ของวัน แทนป๊อปอัปทุกข้อ)
  const prevDoneRef = useRef(missionsDone);
  useEffect(() => {
    const prev = prevDoneRef.current;
    prevDoneRef.current = missionsDone;
    if (step === 3 && missionsTotal > 0 && prev < missionsTotal && missionsDone >= missionsTotal) {
      goToStep(4);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionsDone, missionsTotal]);

  function goToStep(next: 1 | 2 | 3 | 4) {
    setError('');
    setShowQrScanner(false);
    setStep(next);
    if (next === 4) {
      onCelebrateStep4();
    }
  }

  // ปุ่มย้อนกลับของมือถือถอยทีละขั้นเหมือนปุ่มบนจอ
  useBackLayer(true, () => {
    if (showQrScanner) setShowQrScanner(false);
    else if (step > 1) goToStep((step - 1) as 1 | 2 | 3);
    else {
      onClose();
      return false;
    }
    return true;
  });

  async function handleCodeCheckin(e: FormEvent) {
    e.preventDefault();
    if (!dailyCodeInput.trim()) return;
    setError('');
    setSubmitting(true);
    try {
      await onCheckin({ stopId: stop.id, dailyCode: dailyCodeInput.trim().toUpperCase(), note });
      setDailyCodeInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โค้ดไม่ถูกต้อง');
    } finally {
      setSubmitting(false);
    }
  }

  function extractCheckinCode(rawValue: string): string {
    const trimmed = rawValue.trim();
    try {
      const parsed = new URL(trimmed);
      const param = parsed.searchParams.get('qr') ?? parsed.searchParams.get('code');
      if (param && param.trim()) return param.trim();
    } catch {
      // Plain token string (not a URL)
    }
    return trimmed;
  }

  async function handleQrDetected(rawValue: string) {
    setShowQrScanner(false);
    const code = extractCheckinCode(rawValue);
    if (!code) return;
    setError('');
    setSubmitting(true);
    try {
      // เซิร์ฟเวอร์ตรวจได้ทั้งรหัส QR และโค้ดประจำวัน
      await onCheckin({ stopId: stop.id, qrCodeToken: code, note });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'QR Code ไม่ถูกต้อง');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePhotoPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 540, 0.78);
      await onUploadPhoto(stop.id, compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปโหลดรูปไม่สำเร็จ');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  }

  async function handleMissionSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeMission) return;
    setError('');
    setSubmitting(true);
    try {
      await onCompleteDailyMission(activeMission.id, { reflectionNote, buddyName });
      setActiveMission(null);
      setReflectionNote('');
      setBuddyName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกภารกิจไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  // Locked Future Day View (Read-Only Preview)
  if (stop.isDateLocked) {
    return (
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FAF7F2] rounded-3xl border border-[#E7E0D5] p-5 shadow-xl animate-pop space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-700 bg-stone-200/80 border border-stone-300 rounded-full px-3 py-1">
                <Lock className="w-3.5 h-3.5" />
                วันที่ {stop.dayNumber} · เปิด {thaiShortDate(stop.unlockDate)}
              </span>
              <h3 className="text-lg font-extrabold text-[#1C1917] mt-2">{stop.landmarkName}</h3>
              <p className="text-xs text-[#57534E] mt-0.5">{stop.description}</p>
            </div>
            <button
              type="button"
              aria-label="ปิดหน้าต่าง"
              onClick={onClose}
              className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl bg-white border border-[#E7E0D5] text-[#57534E] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 leading-relaxed">
            ⏳ จุดนี้เปิดให้เช็กอินและทำภารกิจวันที่ {thaiShortDate(stop.unlockDate)} ตอนนี้อ่านเรื่องราวและดูภารกิจล่วงหน้าเตรียมตัวได้เลยครับ
          </div>

          {stop.story?.body && (
            <div className="rounded-2xl bg-white border border-[#E7E0D5] p-3.5 space-y-1">
              {stop.story.title && <div className="text-sm font-extrabold text-[#6D3D2A]">{stop.story.title}</div>}
              <p className="text-xs text-[#57534E] leading-relaxed">{stop.story.body}</p>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#57534E]">ตัวอย่างภารกิจของวันนี้ ({stop.dailyMissions.length} อย่าง)</div>
            {stop.dailyMissions.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl bg-white/80 border border-[#E7E0D5] p-3 flex items-center justify-between gap-2 opacity-80"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center shrink-0 text-stone-500">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1C1917] truncate">{m.title}</div>
                    <div className="text-[0.75rem] text-[#57534E] truncate">{m.description}</div>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-extrabold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                  +{m.meritPoints}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#172033]/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-md max-h-[92vh] flex flex-col bg-[#F8F9FC] rounded-3xl border-2 border-[#172033] overflow-hidden shadow-2xl animate-pop">
        {/* RBK 4U Sky Stepper Header (44pt Back Button + Gold Step Pill) */}
        <div className="bg-gradient-to-b from-[#11A2FC] to-[#0284C7] border-b-2 border-[#172033] px-3 pt-2.5 pb-2.5 shrink-0">
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => (step > 1 ? goToStep((step - 1) as 1 | 2 | 3 | 4) : onClose())}
              className="min-h-[44px] px-2.5 shrink-0 inline-flex items-center gap-0.5 rounded-xl bg-white border-2 border-[#172033] shadow-[0_2px_0_#172033] text-xs font-extrabold text-[#172033] active:translate-y-0.5 cursor-pointer"
              aria-label="ย้อนกลับ"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{step > 1 ? 'กลับ' : backTo.short}</span>
            </button>
            <div className="font-display text-xs sm:text-sm font-extrabold text-white text-center leading-tight line-clamp-2 flex-1 drop-shadow-[0_1px_1px_rgba(23,32,51,0.35)]">
              วันที่ {stop.dayNumber} · {thaiShortDate(stop.unlockDate, false)} · {stop.landmarkName}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="rbk-pill bg-gradient-to-b from-[#FDE047] to-[#FCBD1E] px-2.5 py-1 text-xs font-num font-extrabold text-[#172033]">
                {step}/4
              </span>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={onClose}
                className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/95 border-2 border-[#172033] shadow-[0_2px_0_#172033] text-[#172033] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-2.5">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className={`h-2 rounded-full border border-[#172033]/50 transition-colors ${
                  idx <= step ? 'bg-[#FCBD1E]' : 'bg-white/40'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Scrollable Step Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* STEP 1: ความสำคัญของสถานที่ & ประวัติหลวงปู่ */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-[#E5D3C0] bg-gradient-to-br from-[#FBF4EB] via-[#F7E8D8] to-[#F3DBC6] p-5 shadow-xs space-y-4">
                <div className="text-xs font-extrabold tracking-wide text-[#7C3F28] border-b border-[#D8BEAA] pb-2">
                  {[thaiDayDate(stop.unlockDate), stop.story.subtitle].filter(Boolean).join(' · ')}
                </div>

                {/* จอแคบหรืออักษรใหญ่: ข้อความลงมาใต้ภาพ ไม่ถูกบีบจนตัดคำ */}
                <div className="flex flex-wrap gap-3.5 items-start">
                  <div className="w-[118px] bg-white p-1.5 pb-3 rounded-xl shadow-sm border border-[#E7E0D5]">
                    <img
                      src={dayPhoto ?? stop.story.imageUrl}
                      alt={dayPhoto ? `ภาพบรรยากาศงานจริง ${stop.landmarkName}` : stop.landmarkName}
                      className="w-full h-24 object-cover rounded-lg"
                    />
                    <div className="text-[0.75rem] font-bold text-center text-[#7C3F28] mt-1.5 line-clamp-2">
                      {stop.landmarkName}
                    </div>
                  </div>
                  <div className="flex-1 min-w-36">
                    <h3 className="text-lg font-extrabold text-[#6D3D2A] leading-snug">
                      {stop.story.title}
                    </h3>
                    <p className="text-xs text-[#44403C] mt-2 leading-relaxed">
                      {stop.story.body}
                    </p>
                  </div>
                </div>

                <div className="border-t border-[#D8BEAA] pt-3">
                  <div className="text-xs font-extrabold text-[#7C3F28] mb-1">ความสำคัญของจุดนี้</div>
                  <p className="text-xs text-[#57534E] leading-relaxed">{stop.description}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => goToStep(2)}
                className="w-full rounded-2xl bg-[#6D3D2A] hover:bg-[#572F20] text-white font-bold py-3.5 px-4 inline-flex items-center justify-center gap-2 transition-transform duration-100 active:scale-[0.98] cursor-pointer"
              >
                <span>ถัดไป: เช็กอินจุดนี้</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* STEP 2: เช็กอิน & แนบรูปตัวเองรับ +50 ดวงบุญ */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xl font-extrabold text-[#1C1917]">เช็กอิน</h3>
                <p className="text-xs text-[#57534E] mt-0.5">
                  ยืนยันว่าคุณมาถึงจุดธรรมยาตราแล้ว หรือกดข้ามหากวันนี้ไม่ได้ลงพื้นที่
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-[#E7E0D5] p-3 flex items-center gap-3">
                <img
                  src={stop.coverImageUrl}
                  alt={stop.landmarkName}
                  className="w-20 h-14 rounded-xl object-cover shrink-0 border border-[#E7E0D5]"
                />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#1C1917] truncate">
                    {stop.landmarkName}
                  </div>
                  <div className="text-xs text-[#57534E] truncate">
                    สแกน QR หรือกรอกโค้ดที่ติดไว้ ณ จุดนี้
                  </div>
                </div>
              </div>

              {!stop.checkin ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#1C1917] mb-1">
                      บันทึกความปลื้มสั้นๆ ตอนมาถึง (ไม่บังคับ)
                    </label>
                    <input
                      type="text"
                      placeholder="เช่น มาถึงแต่เช้า อากาศสดชื่นมากครับ"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full rounded-xl border border-[#E7E0D5] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  {showQrScanner ? (
                    <QrScannerPanel
                      onDetected={handleQrDetected}
                      onClose={() => setShowQrScanner(false)}
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setError('');
                        setShowQrScanner(true);
                      }}
                      className="w-full rounded-2xl bg-[#6D3D2A] hover:bg-[#572F20] text-white font-bold py-3.5 px-4 inline-flex items-center justify-center gap-2 transition-transform duration-100 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>{submitting ? 'กำลังเช็กอิน...' : 'สแกน QR Code'}</span>
                    </button>
                  )}


                  <div className="text-center text-xs text-[#78716C] font-semibold">หรือกรอกโค้ดประจำวันจากป้ายหน้างาน</div>

                  <form onSubmit={handleCodeCheckin} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="โค้ดจากป้ายหน้างาน"
                      aria-label="โค้ดประจำวันจากป้ายหน้างาน"
                      autoComplete="off"
                      value={dailyCodeInput}
                      onChange={(e) => setDailyCodeInput(e.target.value.toUpperCase())}
                      className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#E7E0D5] bg-white px-3.5 py-2.5 text-base font-semibold tracking-wider uppercase placeholder:text-sm placeholder:font-normal placeholder:tracking-normal"
                    />
                    <button
                      type="submit"
                      disabled={submitting || !dailyCodeInput.trim()}
                      className="shrink-0 min-h-[44px] rounded-xl border border-[#6D3D2A] bg-white hover:bg-amber-50 text-[#6D3D2A] font-bold px-4 py-2.5 text-sm disabled:opacity-50 cursor-pointer"
                    >
                      ยืนยัน
                    </button>
                  </form>

                  <div className="rounded-2xl bg-amber-50/70 border border-amber-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-950">แนบรูปตัวเองหลังเช็กอิน</span>
                    <span className="font-extrabold text-[#B45309]">+50 ดวงบุญพิเศษ</span>
                  </div>

                  {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-2.5">{error}</p>}

                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="w-full rounded-2xl border border-[#D6CEC2] bg-white hover:bg-stone-50 text-[#44403C] font-bold py-3 px-4 text-sm transition-transform duration-100 active:scale-[0.98] cursor-pointer"
                  >
                    ไม่ได้มาหน้างาน? ข้ามไปทำภารกิจ →
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-800">
                      <Check className="w-5 h-5" />
                      <span>เช็กอินสำเร็จ (+{stop.meritPoints} ดวงบุญ)</span>
                    </div>
                    {stop.checkin.bonusPoints > 0 && (
                      <span className="text-xs font-extrabold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                        โบนัสรูป +{stop.checkin.bonusPoints}
                      </span>
                    )}
                  </div>

                  <div className="rounded-2xl bg-white border border-[#E7E0D5] p-4 space-y-2.5">
                    <div>
                      <div className="text-sm font-extrabold text-[#1C1917]">แนบรูปตัวเองที่วัด/หน้างาน</div>
                      <div className="text-xs text-[#57534E]">เลือกแนบรูปเซลฟี่เพื่อรับดวงบุญพิเศษเพิ่ม</div>
                    </div>

                    {stop.checkin.bonusPhotoUrl && (
                      <div className="rounded-xl overflow-hidden border border-emerald-200">
                        <img
                          src={stop.checkin.bonusPhotoUrl}
                          alt="ภาพเช็กอิน"
                          className="w-full max-h-48 object-cover"
                        />
                      </div>
                    )}

                    <label className="w-full rounded-2xl border-2 border-dashed border-[#D6CEC2] bg-[#FAF7F2] hover:border-amber-400 py-4 px-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors">
                      <Camera className="w-5 h-5 text-[#6D3D2A]" />
                      <span className="text-xs font-bold text-[#1C1917]">
                        {uploadingPhoto
                          ? 'กำลังอัปโหลดรูป...'
                          : stop.checkin.bonusPhotoUrl
                            ? 'เปลี่ยนรูปเช็กอิน'
                            : '+ ถ่ายรูปหรือเลือกจากคลัง'}
                      </span>
                      <span className="text-[0.75rem] font-extrabold text-[#B45309] bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                        โบนัสรูป +50 ดวงบุญ
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoPick}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[0.75rem] text-center text-[#78716C]">
                      เช็กอินสำเร็จแล้ว ไปต่อได้โดยไม่ต้องแนบรูป
                    </p>
                  </div>

                  {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-2.5">{error}</p>}

                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="w-full rounded-2xl bg-[#6D3D2A] hover:bg-[#572F20] text-white font-bold py-3.5 px-4 inline-flex items-center justify-center gap-2 transition-transform duration-100 active:scale-[0.98] cursor-pointer"
                  >
                    <span>ไปทำภารกิจ ({stop.dailyMissions.length} อย่าง)</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: ภารกิจประจำวัน (เลือกทำอิสระ ไม่บังคับเรียงลำดับ) */}
          {step === 3 && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-extrabold text-[#1C1917]">ภารกิจประจำวันที่ {stop.dayNumber}</h3>
                  <p className="text-xs text-[#57534E]">
                    เลือกทำภารกิจใดก่อนก็ได้ หรือพิชิตครบทั้ง {stop.dailyMissions.length} อย่างเพื่อสะสมดวงบุญสูงสุด
                  </p>
                </div>
                <span className="shrink-0 text-xs font-extrabold bg-white border border-[#E7E0D5] px-2.5 py-1 rounded-full text-[#1C1917]">
                  {stop.dailyMissionsCompletedCount}/{stop.dailyMissionsTotalCount}
                </span>
              </div>

              <div className="space-y-2.5">
                {stop.dailyMissions.map((m) => {
                  const isDone = m.status === 'completed';
                  const isSelected = activeMission?.id === m.id;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-2xl border p-3.5 transition-colors ${
                        isDone
                          ? 'bg-emerald-50/75 border-emerald-200'
                          : isSelected
                            ? 'bg-white border-amber-500 ring-2 ring-amber-200'
                            : 'bg-white border-[#E7E0D5]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setActiveMission(isSelected ? null : m);
                          setReflectionNote(m.completion?.reflectionNote ?? '');
                          setBuddyName(m.completion?.buddyName ?? '');
                        }}
                        className="w-full text-left flex items-center gap-3 cursor-pointer"
                      >
                        <div
                          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center font-extrabold ${
                            isDone
                              ? 'bg-emerald-700 text-white'
                              : m.isBoss
                                ? 'bg-amber-700 text-white'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {isDone ? (
                            <Check className="w-5 h-5 stroke-[3]" />
                          ) : m.isBoss ? (
                            <Crown className="w-5 h-5" />
                          ) : (
                            <span className="text-xs">#{m.sortOrder}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-extrabold text-[#1C1917] leading-snug">
                              {m.title}
                            </span>
                            {m.isBoss && (
                              <span className="text-[0.75rem] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                                ภารกิจใหญ่
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#57534E] mt-0.5">{m.description}</p>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-extrabold px-2.5 py-1 rounded-xl border ${
                            isDone
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          +{m.meritPoints}
                        </span>
                      </button>

                      {isSelected && !isDone && (
                        <form onSubmit={handleMissionSubmit} className="mt-3 pt-3 border-t border-[#E7E0D5] space-y-2.5">
                          <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-2.5 flex gap-2 text-xs text-amber-950">
                            <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <span>{m.guidanceTip}</span>
                          </div>
                          <label htmlFor={`reflection-${m.id}`} className="block text-xs font-bold text-[#57534E]">
                            ความปลื้มสั้นๆ (ไม่บังคับ)
                          </label>
                          <textarea
                            id={`reflection-${m.id}`}
                            rows={2}
                            maxLength={280}
                            aria-describedby={`reflection-hint-${m.id}`}
                            placeholder="เขียนความปลื้มสั้นๆ หลังทำภารกิจเสร็จแล้ว..."
                            value={reflectionNote}
                            onChange={(e) => setReflectionNote(e.target.value)}
                            className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF7F2]/60 px-3 py-2 text-sm focus:outline-none focus:border-amber-500 focus:bg-white"
                          />
                          <p id={`reflection-hint-${m.id}`} className="text-[0.75rem] text-[#57534E] leading-snug">
                            ถ้าเขียน ข้อความนี้จะขึ้นบนบอร์ดความปลื้มให้เพื่อน อสม. เห็น
                          </p>
                          {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-2">{error}</p>}
                          <button
                            type="submit"
                            disabled={submitting}
                            className="w-full rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-bold py-2.5 px-4 text-sm transition-transform duration-100 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                          >
                            {submitting ? 'กำลังบันทึก...' : `ยืนยันพิชิตภารกิจ (+${m.meritPoints} ดวงบุญ)`}
                          </button>
                        </form>
                      )}

                      {isSelected && isDone && m.completion?.reflectionNote && (
                        <div className="mt-2.5 pt-2.5 border-t border-emerald-200 text-xs text-emerald-800">
                          ความปลื้ม: “{m.completion.reflectionNote}”
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => goToStep(4)}
                className="rbk-btn rbk-btn-crimson w-full text-base py-3.5 px-4"
              >
                <Sparkles className="w-4 h-4" />
                <span>ดูการ์ดสรุปดวงบุญวันนี้ (Step 4) →</span>
              </button>
            </div>
          )}

          {/* STEP 4: การ์ดเฉลิมฉลองสรุปดวงบุญวันนี้และทั้งทริป (Zero Crown Overlap) */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="relative rounded-3xl overflow-hidden border-2 border-[#172033] shadow-[0_5px_0_#172033] bg-white text-center animate-pop">
                {/* Daylight Sky & Temple Hero Banner */}
                <div className="relative bg-gradient-to-b from-[#11A2FC] via-[#7DD3FC] to-[#34D399] pt-5 pb-14 px-4 overflow-hidden">
                  <img
                    src="/assets/celebration-hero.jpg"
                    alt=""
                    aria-hidden="true"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="absolute inset-0 w-full h-full object-cover opacity-55 mix-blend-normal pointer-events-none"
                  />
                  <div className="relative z-10 inline-flex items-center rounded-full bg-white border-2 border-[#172033] px-3.5 py-1 text-xs font-display font-extrabold uppercase tracking-wide text-[#2B3BBA] shadow-[0_2px_0_#172033]">
                    ฉลองบุญประจำวัน · วันที่ {stop.dayNumber}
                  </div>
                </div>

                {/* Avatar & Rank Crest Positioned Cleanly Below Sky Pill */}
                <div className="relative z-10 -mt-10 px-5 pb-5">
                  <div className="relative inline-flex flex-col items-center">
                    <div className="relative">
                      <AvatarBadge
                        avatarUrl={volunteer.avatarUrl}
                        avatarEmoji={volunteer.avatarEmoji}
                        name={volunteer.displayName}
                        sizeClass="w-24 h-24 text-4xl"
                        rankTier={rank.tierKey}
                      />
                      <div className="absolute -top-3 -right-3 w-11 h-11 rounded-full bg-white border-2 border-[#172033] shadow-sm p-1 flex items-center justify-center">
                        <RankEmblem tierKey={rank.tierKey} className="w-full h-full" />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="font-display text-xl font-extrabold text-[#172033]">
                      อนุโมทนาบุญ · {volunteer.displayName}
                    </div>
                    <div className="text-xs font-bold text-[#2B3BBA] mt-0.5">
                      {rank.titleEn} · {rank.title} · จุดที่ {stop.dayNumber}
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5 bg-[#FFFBEB] rounded-2xl border-2 border-[#172033] shadow-[0_4px_0_#172033] p-4">
                    <div className="flex items-center justify-between bg-white border-2 border-[#172033] rounded-xl px-4 py-3">
                      <div className="flex items-center gap-2 text-sm font-extrabold text-[#172033]">
                        <Star className="w-5 h-5 text-[#FCBD1E] fill-[#FCBD1E]" />
                        <span>ดวงบุญวันนี้</span>
                      </div>
                      <div className="text-2xl font-num font-extrabold text-[#E42422]">
                        +{stop.dailyEarnedPoints.toLocaleString()}
                      </div>
                    </div>

                    <div className="flex items-center justify-between bg-white border-2 border-[#172033] rounded-xl px-4 py-3">
                      <div className="flex items-center gap-2 text-sm font-extrabold text-[#172033]">
                        <Star className="w-5 h-5 text-[#11A2FC] fill-[#11A2FC]" />
                        <span>ดวงบุญสะสมทั้งทริป</span>
                      </div>
                      <div className="text-2xl font-num font-extrabold text-[#2B3BBA]">
                        {rank.points.toLocaleString()}
                      </div>
                    </div>

                    {missionsTotal > 0 && missionsLeft === 0 ? (
                      <div className="text-xs font-extrabold text-[#059669] pt-1">
                        🎉 ครบภารกิจทั้ง {missionsTotal} อย่างของวันนี้แล้ว!
                      </div>
                    ) : missionsTotal > 0 ? (
                      <div className="rounded-xl bg-white border-2 border-dashed border-amber-400 px-3 py-2.5 text-left">
                        <div className="text-sm font-extrabold text-[#172033]">
                          ยังเหลือภารกิจอีก {missionsLeft} อย่าง (ทำแล้ว {missionsDone}/{missionsTotal})
                        </div>
                        <div className="text-xs text-[#57534E] mt-0.5">กลับมาทำต่อเมื่อไหร่ก็ได้ ไม่มีหมดเวลา</div>
                      </div>
                    ) : null}
                  </div>

                  {missionsTotal > 0 && missionsLeft > 0 && (
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      className="rbk-btn rbk-btn-crimson mt-5 w-full text-base py-3.5 px-4"
                    >
                      ทำภารกิจที่เหลือ ({missionsLeft} อย่าง)
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onClose}
                    className={`rbk-btn rbk-btn-jade w-full text-base py-3.5 px-4 ${missionsTotal > 0 && missionsLeft > 0 ? 'mt-2.5' : 'mt-5'}`}
                  >
                    {backTo.long}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
