import { useState, type FormEvent } from 'react';
import { Check, Crown, Heart, Lightbulb, Lock, Megaphone, Sparkles, X } from 'lucide-react';
import type { MissionNode, MissionTrack } from '../types';

interface MissionsViewProps {
  tracks: MissionTrack[];
  onCompleteMission: (
    missionId: number,
    payload: { reflectionNote: string; buddyName: string },
  ) => Promise<void>;
}

function TrackIcon({ icon, className }: { icon: string; className?: string }) {
  if (icon === 'megaphone') return <Megaphone className={className} />;
  if (icon === 'sparkles') return <Sparkles className={className} />;
  return <Heart className={className} />;
}

const TRACK_BANNER_SRC: Record<string, string> = {
  amber: '/assets/mission-track-kalyanamitra.jpg',
  emerald: '/assets/mission-track-meditation.jpg',
  sky: '/assets/mission-track-hospitality.jpg',
};

const TRACK_STYLES: Record<
  string,
  {
    headerBg: string;
    headerBorder: string;
    badge: string;
    pill: string;
    trackBg: string;
    bar: string;
    cardBorder: string;
    cardLip: string;
    activeBtn: string;
  }
> = {
  amber: {
    headerBg: 'bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7] to-[#FFF7ED]',
    headerBorder: 'border-amber-200',
    badge: 'bg-gradient-to-b from-[#FDE047] to-[#F59E0B] text-white border-2 border-amber-700 shadow-[0_3px_0_#B45309]',
    pill: 'bg-white/95 text-amber-800 border border-amber-300',
    trackBg: 'bg-amber-100/80',
    bar: 'bg-gradient-to-r from-[#F59E0B] to-[#D97706]',
    cardBorder: 'border-amber-200/90',
    cardLip: 'shadow-[0_4px_0_#FDE68A]',
    activeBtn: 'bg-amber-700 border-amber-800 text-white',
  },
  emerald: {
    headerBg: 'bg-gradient-to-r from-[#ECFDF5] via-[#D1FAE5] to-[#F0FDFA]',
    headerBorder: 'border-emerald-200',
    badge: 'bg-gradient-to-b from-[#34D399] to-[#059669] text-white border-2 border-emerald-700 shadow-[0_3px_0_#047857]',
    pill: 'bg-white/95 text-emerald-800 border border-emerald-300',
    trackBg: 'bg-emerald-100/80',
    bar: 'bg-gradient-to-r from-[#10B981] to-[#059669]',
    cardBorder: 'border-emerald-200/90',
    cardLip: 'shadow-[0_4px_0_#A7F3D0]',
    activeBtn: 'bg-emerald-700 border-emerald-800 text-white',
  },
  sky: {
    headerBg: 'bg-gradient-to-r from-[#F0F9FF] via-[#E0F2FE] to-[#EFF6FF]',
    headerBorder: 'border-sky-200',
    badge: 'bg-gradient-to-b from-[#38BDF8] to-[#0284C7] text-white border-2 border-sky-700 shadow-[0_3px_0_#0369A1]',
    pill: 'bg-white/95 text-[#2B3BBA] border border-sky-300',
    trackBg: 'bg-sky-100/80',
    bar: 'bg-gradient-to-r from-[#38BDF8] to-[#0284C7]',
    cardBorder: 'border-sky-200/90',
    cardLip: 'shadow-[0_4px_0_#BAE6FD]',
    activeBtn: 'bg-sky-700 border-sky-800 text-white',
  },
};

export function MissionsView({ tracks, onCompleteMission }: MissionsViewProps) {
  const [selectedMission, setSelectedMission] = useState<MissionNode | null>(null);
  const [reflectionNote, setReflectionNote] = useState('');
  const [buddyName, setBuddyName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleComplete(e: FormEvent) {
    e.preventDefault();
    if (!selectedMission) return;
    setError('');
    setSubmitting(true);
    try {
      await onCompleteMission(selectedMission.id, { reflectionNote, buddyName });
      setSelectedMission(null);
      setReflectionNote('');
      setBuddyName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกภารกิจได้');
    } finally {
      setSubmitting(false);
    }
  }

  const totalDone = tracks.reduce((sum, t) => sum + t.completedCount, 0);
  const totalAll = tracks.reduce((sum, t) => sum + t.totalCount, 0);
  const overallPct = totalAll > 0 ? Math.round((totalDone / totalAll) * 100) : 0;

  const bossMissions = tracks.flatMap((t) =>
    t.missions.filter((m) => m.isBoss).map((m) => ({ ...m, trackTitle: t.title })),
  );
  const bossDone = bossMissions.filter((m) => m.status === 'completed').length;
  const nextUnlockedMission =
    tracks.flatMap((t) => t.missions).find((m) => m.status === 'unlocked') ?? null;

  return (
    <div className="space-y-5">
      {/* Slim 2.5D Scenic Header Card (Crossy Road Global Progress + 1-Tap Action) */}
      <div className="bg-white rounded-3xl border-2 border-[#CBD5E1] shadow-[0_4px_0_#DCE5F0] overflow-hidden animate-podium-enter">
        <div className="relative h-[88px] overflow-hidden select-none">
          <img
            src="/assets/missions-banner.jpg"
            alt="ฉากเส้นทางภารกิจธรรมยาตรา"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white/75 via-white/30 to-transparent pointer-events-none" />
          <div className="relative z-10 h-full px-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-extrabold text-[#0F172A] leading-tight drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                ผังภารกิจไต่ระดับอาสา
              </h2>
              <p className="text-[0.75rem] font-semibold text-[#334155] truncate mt-0.5">
                ปลดล็อกทีละขั้นสู่ภารกิจท้าทาย
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white/95 border-2 border-emerald-400 px-3 py-1 text-xs font-num font-extrabold text-[#047857] shadow-xs">
              {totalDone}/{totalAll}
            </span>
          </div>
        </div>

        <div className="px-4 py-3 space-y-3">
          {/* Global Progress Bar + 1-Tap Next Mission Action */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="rounded-xl bg-[#F0FDF4] border border-emerald-200 px-2.5 py-1.5 text-center">
                <div className="text-[0.75rem] font-bold text-emerald-700 leading-none">สำเร็จ</div>
                <div className="text-sm font-num font-extrabold text-[#047857] leading-tight mt-0.5">
                  {overallPct}%
                </div>
              </div>
              <div className="rounded-xl bg-[#FFFBEB] border border-amber-300 px-2.5 py-1.5 text-center">
                <div className="text-[0.75rem] font-bold text-amber-800 leading-none">ภารกิจใหญ่</div>
                <div className="text-sm font-num font-extrabold text-[#B45309] leading-tight mt-0.5">
                  {bossDone}/{bossMissions.length}
                </div>
              </div>
            </div>

            {nextUnlockedMission && (
              <button
                type="button"
                onClick={() => setSelectedMission(nextUnlockedMission)}
                className="rbk-btn rbk-btn-sky px-3.5 py-2 text-xs font-extrabold shrink-0"
              >
                ลุยด่านถัดไป →
              </button>
            )}
          </div>

          <div className="relative h-3 rounded-full bg-[#E0F2FE] border border-sky-200 overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent animate-bar-shimmer"
            />
            <div
              className="relative h-full rounded-full rbk-progress-striped transition-all duration-500 shadow-[0_0_8px_rgba(16,185,129,0.45)]"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Special Gold Section for Boss Missions (Crossy Road SPECIAL Bar) */}
      {bossMissions.length > 0 && (
        <section
          style={{ animationDelay: '90ms' }}
          className="rounded-3xl bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7] to-[#FFF7ED] border-2 border-amber-300 shadow-[0_4px_0_#FCD34D] p-3.5 space-y-2.5 animate-podium-enter"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
              <Crown className="w-4 h-4 text-amber-600" />
              <span>ภารกิจใหญ่</span>
            </span>
            <span className="text-xs font-num font-extrabold text-amber-900 bg-white/90 border border-amber-300 rounded-full px-2.5 py-0.5">
              {bossDone}/{bossMissions.length}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {bossMissions.map((bm) => {
              const isDone = bm.status === 'completed';
              const isLocked = bm.status === 'locked';
              return (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => setSelectedMission(bm)}
                  className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                    isDone
                      ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
                      : isLocked
                        ? 'bg-white/75 border-amber-200 text-[#64748B]'
                        : 'bg-white border-amber-400 text-amber-950 shadow-[0_2px_0_#F59E0B] active:translate-y-0.5'
                  }`}
                >
                  {isDone ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : isLocked ? (
                    <Lock className="w-3.5 h-3.5 text-amber-500/80" />
                  ) : (
                    <Crown className="w-3.5 h-3.5 text-amber-600" />
                  )}
                  <span className="truncate max-w-[175px]">{bm.title}</span>
                  <span className="font-num text-[0.75rem] opacity-80">+{bm.meritPoints}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {tracks.map((track) => {
        const style = TRACK_STYLES[track.colorToken] ?? TRACK_STYLES.amber;
        const pct = track.totalCount > 0 ? Math.round((track.completedCount / track.totalCount) * 100) : 0;

        return (
          <section
            key={track.id}
            className={`bg-white rounded-3xl border-2 overflow-hidden ${style.cardBorder} ${style.cardLip}`}
          >
            {/* Pastel Track Header Strip + 2.5D Tactile Icon */}
            <div className={`px-4 py-3.5 border-b ${style.headerBg} ${style.headerBorder} space-y-2.5`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className={`w-11 h-11 shrink-0 rounded-2xl flex items-center justify-center ${style.badge}`}>
                    <TrackIcon icon={track.icon} className="w-5 h-5 stroke-[2.3]" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-[#172033] leading-snug">
                      {track.title}
                    </h3>
                    <p className="text-xs font-medium text-[#475569] mt-0.5">{track.subtitle}</p>
                  </div>
                </div>
                <span className={`shrink-0 text-xs font-num font-extrabold rounded-full px-2.5 py-1 shadow-xs ${style.pill}`}>
                  {track.completedCount}/{track.totalCount}
                </span>
              </div>

              <div className={`relative h-2.5 rounded-full overflow-hidden ${style.trackBg}`}>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent animate-bar-shimmer"
                />
                <div
                  className={`relative h-full rounded-full transition-all duration-500 overflow-hidden ${style.bar}`}
                  style={{ width: `${pct}%` }}
                >
                  <div aria-hidden="true" className="absolute inset-0 rbk-bar-animated-stripes" />
                </div>
              </div>
            </div>

            {/* Stepping-stone Skill Chain */}
            <div className="p-4 space-y-2.5">
              {track.missions.map((mission) => {
                const isDone = mission.status === 'completed';
                const isUnlocked = mission.status === 'unlocked';
                const isLocked = mission.status === 'locked';

                return (
                  <button
                    key={mission.id}
                    type="button"
                    onClick={() => {
                      setError('');
                      setReflectionNote(mission.completion?.reflectionNote ?? '');
                      setBuddyName(mission.completion?.buddyName ?? '');
                      setSelectedMission(mission);
                    }}
                    className={`w-full text-left rounded-2xl border p-3.5 flex items-center gap-3.5 transition-transform duration-100 active:scale-[0.985] cursor-pointer ${
                      isDone
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : isUnlocked
                          ? 'bg-[#FAF7F2] border-amber-300 ring-1 ring-amber-200/70'
                          : 'bg-[#FAF7F2]/50 border-[#E7E0D5] opacity-70'
                    }`}
                  >
                    <div
                      className={`w-12 h-12 shrink-0 rounded-2xl border-2 flex items-center justify-center font-extrabold ${
                        isDone
                          ? 'bg-emerald-700 border-emerald-800 text-white'
                          : isUnlocked
                            ? `${style.activeBtn} animate-active-node`
                            : 'bg-[#EFECE6] border-[#D6CEC2] text-[#78716C]'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-6 h-6 stroke-[3]" />
                      ) : isLocked ? (
                        <Lock className="w-5 h-5" />
                      ) : mission.isBoss ? (
                        <Crown className="w-5 h-5" />
                      ) : (
                        <span className="text-sm">Lv.{mission.levelOrder}</span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-extrabold text-[#1C1917] leading-snug">
                          {mission.title}
                        </span>
                        {mission.isBoss && (
                          <span className="text-[0.75rem] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                            ภารกิจใหญ่
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#57534E] line-clamp-2 mt-0.5">
                        {mission.description}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`inline-block text-xs font-extrabold px-2.5 py-1 rounded-xl border ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-white text-amber-800 border-[#E7E0D5]'
                        }`}
                      >
                        +{mission.meritPoints}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* Mission Detail & Self-Honor Reflection Modal */}
      {selectedMission && (() => {
        const activeTrack = tracks.find((t) => t.id === selectedMission.trackId);
        const bannerSrc =
          TRACK_BANNER_SRC[activeTrack?.colorToken ?? 'amber'] ??
          '/assets/mission-track-kalyanamitra.jpg';
        return (
        <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-3xl border-2 border-[#CBD5E1] shadow-xl animate-pop">
            {/* Compact 2.5D Track Illustration Header */}
            <div className="relative h-[120px] overflow-hidden rounded-t-[22px] select-none">
              <img
                src={bannerSrc}
                alt={activeTrack?.title ?? selectedMission.title}
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/15 pointer-events-none" />
              {activeTrack && (
                <span className="absolute bottom-2.5 left-3.5 rounded-full bg-white/95 border border-sky-200 px-2.5 py-0.5 text-[0.75rem] font-extrabold text-[#172033] shadow-xs">
                  {activeTrack.title}
                </span>
              )}
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setSelectedMission(null)}
                className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 border border-[#CBD5E1] shadow-xs flex items-center justify-center text-[#172033] hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 pt-3.5">
            <div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-0.5">
                ด่านที่ {selectedMission.levelOrder} · +{selectedMission.meritPoints} ดวงบุญ
              </span>
              <h3 className="font-display text-lg font-extrabold text-[#172033] mt-1.5">
                {selectedMission.title}
              </h3>
              <p className="text-sm text-[#525D73] mt-1">{selectedMission.description}</p>
            </div>

            {/* Scaffolding Guidance Tip */}
            <div className="mt-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 p-3.5 flex gap-2.5">
              <Lightbulb className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 leading-relaxed">
                <div className="font-bold mb-0.5">เคล็ดลับสำหรับมือใหม่ (ทำตามได้ทันที):</div>
                <div>{selectedMission.guidanceTip}</div>
              </div>
            </div>

            {selectedMission.status === 'locked' && (
              <div className="mt-4 rounded-2xl bg-[#FAF7F2] border border-[#E7E0D5] p-4 text-sm text-[#57534E] flex items-center gap-2.5">
                <Lock className="w-5 h-5 shrink-0 text-[#78716C]" />
                <span>กรุณาพิชิตด่านที่ {selectedMission.levelOrder - 1} ในสายนี้ก่อน เพื่อปลดล็อกด่านนี้ครับ</span>
              </div>
            )}

            {selectedMission.status === 'completed' && (
              <div className="mt-4 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Check className="w-5 h-5 text-emerald-600" />
                  พิชิตภารกิจนี้เรียบร้อยแล้ว! อนุโมทนาบุญครับ
                </div>
                {selectedMission.completion?.reflectionNote && (
                  <p className="text-sm text-emerald-800">
                    ความปลื้ม: “{selectedMission.completion.reflectionNote}”
                  </p>
                )}
                {selectedMission.completion?.buddyName && (
                  <p className="text-xs text-emerald-700">
                    ผู้ร่วมอนุโมทนา: {selectedMission.completion.buddyName}
                  </p>
                )}
              </div>
            )}

            {selectedMission.status === 'unlocked' && (
              <form onSubmit={handleComplete} className="mt-4 space-y-3">
                <div>
                  <label className="block text-sm font-semibold text-[#1C1917] mb-1">
                    บันทึกความปลื้ม 1 บรรทัด (หลังทำภารกิจจริงเสร็จแล้ว)
                  </label>
                  <textarea
                    rows={2}
                    required
                    placeholder="เช่น ตอนแรกตื่นเต้นมาก แต่พอได้พูดแล้วรู้สึกปลื้มและภูมิใจมากครับ"
                    value={reflectionNote}
                    onChange={(e) => setReflectionNote(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#1C1917] mb-1">
                    ชื่อเพื่อน / พี่เลี้ยงที่ร่วมอนุโมทนา (ไม่บังคับ)
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น พี่นก, น้องต้น"
                    value={buddyName}
                    onChange={(e) => setBuddyName(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF7F2]/60 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500 focus:bg-white"
                  />
                </div>

                {error && <p className="text-sm text-red-700 bg-red-50 rounded-xl p-2.5">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-bold py-3.5 px-4 transition-transform duration-100 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'กำลังบันทึกและปลดล็อกด่านถัดไป...'
                    : `ยืนยันพิชิตภารกิจ (+${selectedMission.meritPoints} ดวงบุญ)`}
                </button>
              </form>
            )}
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
