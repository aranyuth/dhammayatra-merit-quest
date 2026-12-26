/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
import { useState } from 'react';
import { Check, Copy, HeartHandshake, Share2, UserPlus, X } from 'lucide-react';
import type { BuddyDuoSummary, ReferralSummary, VolunteerProfile } from '../types';
import { AvatarBadge } from './AvatarBadge';
import { MeritStar } from './MeritStar';

interface BuddyInviteCardProps {
  buddyDuo?: BuddyDuoSummary;
  referral?: ReferralSummary;
  volunteer: VolunteerProfile;
  /** ปุ่ม "ส่งกำลังใจ" (ซ่อนเมื่อไม่ส่งมา) */
  onCheer?: () => void;
}

/** การ์ดคู่หูสายบุญ + หน้าต่างชวนเพื่อน (ย้ายจากหน้าเส้นทางมาหน้าบอร์ดความปลื้มตามบรีฟน้องนิ ข้อ 10) */
export function BuddyInviteCard({ buddyDuo, referral, volunteer, onCheer }: BuddyInviteCardProps) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const onOpenJoyBoard = onCheer;

  return (
    <>
      {buddyDuo && (
        <section
          className="rounded-3xl bg-gradient-to-r from-[#FFFDF8] via-[#FFFFFF] to-[#F0F9FF] border-2 border-[#CBD5E1] shadow-[0_4px_0_#CBD5E1] px-4 py-3 flex items-center justify-between gap-3 "
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center shrink-0">
              <div className="relative z-10 rounded-full ring-2 ring-[#38BDF8] shadow-xs">
                <AvatarBadge
                  avatarUrl={volunteer.avatarUrl}
                  avatarEmoji={volunteer.avatarEmoji}
                  name={volunteer.displayName}
                  sizeClass="w-10 h-10 text-base"
                />
              </div>
              {buddyDuo.featuredBuddy ? (
                <div className="relative -ml-3 rounded-full ring-2 ring-[#FDE047] shadow-xs">
                  <AvatarBadge
                    avatarUrl={buddyDuo.featuredBuddy.avatarUrl}
                    avatarEmoji={buddyDuo.featuredBuddy.avatarEmoji}
                    name={buddyDuo.featuredBuddy.displayName}
                    sizeClass="w-10 h-10 text-base"
                  />
                </div>
              ) : (
                <div className="relative -ml-3 w-10 h-10 rounded-full bg-amber-100 border-2 border-white flex items-center justify-center text-base shadow-xs">
                  🤝
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[0.75rem] font-extrabold text-[#2B3BBA]">
                <HeartHandshake className="w-3.5 h-3.5 text-[#E42422] shrink-0" />
                <span className="truncate">คู่หูสายบุญ · {buddyDuo.teamName}</span>
              </div>
              <div className="text-xs font-bold text-[#172033] truncate mt-0.5">
                {buddyDuo.checkedInTodayCount > 0
                  ? `วันนี้ทีมเช็กอินแล้ว ${buddyDuo.checkedInTodayCount} ท่าน`
                  : buddyDuo.featuredBuddy
                    ? `ร่วมเส้นทางกับ ${buddyDuo.featuredBuddy.displayName}`
                    : 'ชวนเพื่อนในทีมมาเช็กอินวันนี้กันครับ'}
              </div>
              {buddyDuo.teammatesPreview.length > 0 && (
                <div className="flex items-center gap-1.5 mt-1">
                  <div className="flex items-center -space-x-1.5">
                    {buddyDuo.teammatesPreview.map((tm) => (
                      <div key={tm.volunteerId} className="rounded-full ring-1 ring-white">
                        <AvatarBadge
                          avatarUrl={tm.avatarUrl}
                          avatarEmoji={tm.avatarEmoji}
                          name={tm.displayName}
                          sizeClass="w-5 h-5 text-[0.75rem]"
                        />
                      </div>
                    ))}
                  </div>
                  <span className="text-[0.75rem] font-semibold text-[#64748B] truncate">
                    {buddyDuo.totalTeamMembers} ท่านในทีม
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setInviteCopied(false);
                setInviteOpen(true);
              }}
              className="rounded-xl bg-gradient-to-b from-[#6EE7B7] to-[#34D399] border-2 border-[#172033] shadow-[0_2px_0_#172033] min-h-[44px] px-3 py-1.5 text-xs font-extrabold text-ink active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3BBA] cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>ชวนเพื่อน</span>
            </button>
            {onOpenJoyBoard && (
              <button
                type="button"
                onClick={onOpenJoyBoard}
                className="rounded-xl bg-gradient-to-b from-[#FEF08A] to-[#FCBD1E] border-2 border-[#172033] shadow-[0_2px_0_#172033] min-h-[44px] px-3 py-1.5 text-xs font-extrabold text-[#172033] active:translate-y-0.5 cursor-pointer whitespace-nowrap"
              >
                ส่งกำลังใจ
              </button>
            )}
          </div>
        </section>
      )}

      {inviteOpen && (() => {
        const shareUrl = `${window.location.origin}/?ref=${encodeURIComponent(volunteer.id)}`;
        const shareText = `มาร่วมเดินเส้นทางธรรมยาตรา เควสต์ กับ ${volunteer.displayName} กันนะครับ เช็กอินจุดแรกสำเร็จรับโบนัส +20 ดวงบุญทันที 🌼`;
        const lineUrl = `https://line.me/R/msg/text/?${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;
        const rewarded = referral?.rewardedCount ?? 0;
        const maxRewarded = referral?.maxRewarded ?? 10;
        const pending = referral?.pendingCount ?? 0;

        return (
          <div className="fixed inset-0 z-[55] bg-[#172033]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white rounded-3xl border-2 border-[#172033] shadow-[0_6px_0_#172033] p-5 space-y-3.5 animate-pop">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-[#172033] flex items-center gap-1.5">
                    <UserPlus className="w-5 h-5 text-[#059669]" />
                    <span>ชวนเพื่อนร่วมบุญ</span>
                  </h3>
                  <p className="text-xs font-medium text-[#525D73] mt-0.5">
                    เมื่อเพื่อนเช็กอินจุดแรกสำเร็จ รับโบนัสทั้งคู่
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="ปิดหน้าต่างชวนเพื่อน"
                  onClick={() => setInviteOpen(false)}
                  className="w-11 h-11 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4 text-[#172033]" />
                </button>
              </div>

              <div className="rounded-2xl bg-gradient-to-r from-[#ECFDF5] via-[#FFFBEB] to-[#F0F9FF] border border-emerald-300 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[0.75rem] font-bold text-emerald-900">ชวนสำเร็จแล้ว</div>
                  <div className="font-num text-base font-extrabold text-[#059669]">
                    {rewarded} / {maxRewarded} ท่าน
                  </div>
                  {pending > 0 && (
                    <div className="text-[0.75rem] font-semibold text-amber-700">
                      รอเพื่อนเช็กอินครั้งแรก {pending} ท่าน
                    </div>
                  )}
                </div>
                <div className="text-right text-[0.75rem] font-extrabold text-[#172033] leading-snug">
                  <div className="text-[#059669]">คุณได้ +30<MeritStar /></div>
                  <div className="text-[#2B3BBA]">เพื่อนได้ +20<MeritStar /></div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[0.75rem] font-mono text-[#334155] break-all select-all">
                {shareUrl}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl).catch(() => {});
                    setInviteCopied(true);
                    window.setTimeout(() => setInviteCopied(false), 2000);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white hover:bg-slate-50 border-2 border-[#172033] shadow-[0_3px_0_#172033] min-h-[44px] py-2.5 text-xs font-extrabold text-[#172033] active:translate-y-0.5 cursor-pointer"
                >
                  {inviteCopied ? <Check className="w-4 h-4 text-[#059669]" /> : <Copy className="w-4 h-4" />}
                  <span>{inviteCopied ? 'คัดลอกแล้ว!' : 'คัดลอกลิงก์'}</span>
                </button>
                <a
                  href={lineUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#06C755] hover:brightness-105 border-2 border-[#172033] shadow-[0_3px_0_#172033] min-h-[44px] py-2.5 text-xs font-extrabold text-ink active:translate-y-0.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>แชร์เข้า LINE</span>
                </a>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
