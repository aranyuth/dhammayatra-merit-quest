/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import {
  AtSign,
  Camera,
  ChevronRight,
  CornerDownRight,
  MessageCircleHeart,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  createJoyPost,
  createJoyReply,
  deleteJoyPost,
  fetchJoyBoard,
  toggleJoyReaction,
} from '../lib/api';
import { compressImageFile } from '../lib/imageResize';
import type {
  JoyBoardResponse,
  JoyPostItem,
  JoyReactionKey,
  JoyTagSuggestion,
  VolunteerProfile,
  BuddyDuoSummary,
  ReferralSummary,
} from '../types';
import { AvatarBadge } from './AvatarBadge';
import { BuddyInviteCard } from './BuddyInviteCard';
import { MeritStar } from './MeritStar';

interface JoyBoardViewProps {
  volunteer: VolunteerProfile;
  buddyDuo?: BuddyDuoSummary;
  referral?: ReferralSummary;
  highlightPostId: number | null;
  onClearHighlight: () => void;
  onPointsEarned: (message: string) => void;
  onUnreadChange: (count: number) => void;
}

const REACTION_META: Array<{
  key: JoyReactionKey;
  emoji: string;
  /** ภาพบรีฟข้อ 6.3 ใช้แทน emoji ให้ทุกมือถือเห็นเหมือนกัน */
  img: string;
  label: string;
  activeClass: string;
}> = [
  {
    key: 'sadhu',
    emoji: '🙏',
    img: '/assets/game/react-sadhu.webp',
    label: 'สาธุ',
    activeClass: 'bg-amber-100 border-amber-500 text-amber-950 shadow-[0_2px_0_#D97706]',
  },
  {
    key: 'joy',
    emoji: '✨',
    img: '/assets/game/react-joy.webp',
    label: 'ปลื้ม',
    activeClass: 'bg-sky-100 border-[#0284C7] text-sky-950 shadow-[0_2px_0_#0284C7]',
  },
  {
    key: 'heart',
    emoji: '❤️',
    img: '/assets/game/react-heart.webp',
    label: 'กำลังใจ',
    activeClass: 'bg-rose-100 border-rose-500 text-rose-950 shadow-[0_2px_0_#E11D48]',
  },
];

const QUICK_REPLIES = [
  'อนุโมทนาบุญด้วยครับ/ค่ะ 🙏',
  'เก่งมากเลย สู้ๆ! ✨',
  'ปลื้มใจด้วยเลยค่ะ ❤️',
];

function renderWithMentions(text: string): ReactNode {
  const parts = text.split(/(@[^\s@.,!?]+)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.2 rounded-md bg-sky-100 text-[#1D4ED8] font-bold"
        >
          {part}
        </span>
      );
    }
    return part;
  });
}

function formatShortTime(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function JoyBoardView({
  volunteer,
  buddyDuo,
  referral,
  highlightPostId,
  onClearHighlight,
  onPointsEarned,
  onUnreadChange,
}: JoyBoardViewProps) {
  const [filter, setFilter] = useState<'all' | 'tagged'>('all');
  const [board, setBoard] = useState<JoyBoardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [postText, setPostText] = useState('');
  const [activityTitle, setActivityTitle] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [posting, setPosting] = useState(false);
  const [showTagMenu, setShowTagMenu] = useState(false);
  const [tagSearch, setTagSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [openReplyPostId, setOpenReplyPostId] = useState<number | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [replyTagMenuPostId, setReplyTagMenuPostId] = useState<number | null>(null);
  const [replyTagSearch, setReplyTagSearch] = useState('');
  const [submittingReplyId, setSubmittingReplyId] = useState<number | null>(null);
  // "+1" ที่ลอยขึ้นจากปุ่มรีแอคชันตอนกด (เฉพาะตอนเพิ่ม ไม่ใช่ตอนยกเลิก)
  const [reactFloat, setReactFloat] = useState<{ id: number; postId: number; key: JoyReactionKey } | null>(null);
  const [pulsedPostId, setPulsedPostId] = useState<number | null>(null);

  const postRefs = useRef<Record<number, HTMLElement | null>>({});

  const loadBoard = useCallback(
    async (activeFilter: 'all' | 'team' | 'tagged', silent = false) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const data = await fetchJoyBoard(volunteer.id, activeFilter);
        setBoard(data);
        onUnreadChange(data.unreadNotifications);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'โหลดบอร์ดความปลื้มไม่สำเร็จ');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [volunteer.id, onUnreadChange],
  );

  useEffect(() => {
    void loadBoard(filter);
  }, [filter, loadBoard]);

  useEffect(() => {
    if (!highlightPostId || !board) return;
    const exists = board.posts.some((p) => p.id === highlightPostId);
    if (!exists && filter !== 'all') {
      setFilter('all');
      return;
    }
    const targetEl = postRefs.current[highlightPostId];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setOpenReplyPostId(highlightPostId);
      setPulsedPostId(highlightPostId);
      onClearHighlight();
      const timer = setTimeout(() => setPulsedPostId(null), 2800);
      return () => clearTimeout(timer);
    }
  }, [highlightPostId, board, filter, onClearHighlight]);

  const tagSuggestions = useMemo<JoyTagSuggestion[]>(
    () => (board?.tagSuggestions ?? []).filter((t) => t.id !== volunteer.id),
    [board?.tagSuggestions, volunteer.id],
  );

  function filterTagList(list: JoyTagSuggestion[], query: string): JoyTagSuggestion[] {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) => p.displayName.toLowerCase().includes(q) || p.teamName.toLowerCase().includes(q),
    );
  }

  function insertTagIntoPost(name: string) {
    const clean = name.replace(/\s+/g, '');
    setPostText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${clean} `);
    setShowTagMenu(false);
    setTagSearch('');
  }

  function insertTagIntoReply(postId: number, name: string) {
    const clean = name.replace(/\s+/g, '');
    setReplyDrafts((prev) => {
      const curr = prev[postId] ?? '';
      return {
        ...prev,
        [postId]: `${curr}${curr && !curr.endsWith(' ') ? ' ' : ''}@${clean} `,
      };
    });
    setReplyTagMenuPostId(null);
    setReplyTagSearch('');
  }

  async function handlePickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageFile(file, 720, 0.78);
      setImageDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถแนบรูปภาพได้');
    } finally {
      e.target.value = '';
    }
  }

  async function handleDeletePost(postId: number) {
    setDeletingId(postId);
    setError('');
    try {
      await deleteJoyPost(postId, volunteer.id);
      setConfirmDeleteId(null);
      await loadBoard(filter, true);
      onPointsEarned('ลบโพสต์ของคุณเรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถลบโพสต์ได้');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCreatePost(e: FormEvent) {
    e.preventDefault();
    const content = postText.trim();
    if (!content) return;
    setPosting(true);
    setError('');
    try {
      const res = await createJoyPost({
        volunteerId: volunteer.id,
        content,
        activityTitle: activityTitle.trim() || undefined,
        imageDataUrl: imageDataUrl || undefined,
      });
      setPostText('');
      setActivityTitle('');
      setImageDataUrl('');
      setShowTagMenu(false);
      await loadBoard(filter, true);
      onPointsEarned(
        res.taggedCount > 0
          ? `แชร์ความปลื้มแล้ว! ส่งแจ้งเตือนถึงเพื่อน ${res.taggedCount} ท่าน`
          : 'แบ่งปันเรื่องราวความปลื้มเรียบร้อยแล้ว',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โพสต์ไม่สำเร็จ');
    } finally {
      setPosting(false);
    }
  }

  async function handleReact(post: JoyPostItem, key: JoyReactionKey) {
    if (!post.reactions[key]?.active) {
      const id = Date.now();
      setReactFloat({ id, postId: post.id, key });
      window.setTimeout(() => setReactFloat((cur) => (cur?.id === id ? null : cur)), 900);
    }
    try {
      const res = await toggleJoyReaction(post.id, {
        volunteerId: volunteer.id,
        reactionKey: key,
      });
      await loadBoard(filter, true);
      if (res.earnedPoints > 0) {
        onPointsEarned(
          `อนุโมทนาบุญ! ส่งกำลังใจให้เพื่อน (+${res.earnedPoints} ดวงบุญ · ${res.dailyRewardCount}/${res.dailyRewardCap})`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถกดแสดงความรู้สึกได้');
    }
  }

  async function handleSendReply(postId: number, textOverride?: string) {
    const content = (textOverride ?? replyDrafts[postId] ?? '').trim();
    if (!content) return;
    setSubmittingReplyId(postId);
    setError('');
    try {
      const res = await createJoyReply(postId, {
        volunteerId: volunteer.id,
        content,
      });
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
      setReplyTagMenuPostId(null);
      await loadBoard(filter, true);
      if (res.earnedPoints > 0) {
        onPointsEarned(
          `ตอบกลับให้กำลังใจสำเร็จ! (+${res.earnedPoints} ดวงบุญ · ${res.dailyRewardCount}/${res.dailyRewardCap})`,
        );
      } else if (res.taggedCount > 0) {
        onPointsEarned(`ตอบกลับแล้ว และแจ้งเตือนเพื่อน ${res.taggedCount} ท่าน`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งคำตอบกลับไม่สำเร็จ');
    } finally {
      setSubmittingReplyId(null);
    }
  }

  const dailyCount = board?.dailyRewardCount ?? 0;
  const dailyCap = board?.dailyRewardCap ?? 5;
  const questDone = dailyCount >= dailyCap;
  const spotlight = board?.spotlight ?? null;

  return (
    <div className="space-y-4">
      {/* 2.5D Minimal Flat Banner Header */}
      <section className="rounded-3xl bg-white border-2 border-[#CBD5E1] shadow-[0_4px_0_#DCE5F0] overflow-hidden">
        <div className="relative h-[108px] overflow-hidden select-none">
          <img
            src="/assets/mission-track-kalyanamitra.jpg"
            alt="บอร์ดความปลื้มชุมชนอาสาสมัครธรรมยาตรา"
            className="absolute inset-0 w-full h-full object-cover object-[center_32%]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white/75 via-white/30 to-transparent pointer-events-none" />
          <div className="relative z-10 h-full px-4 flex items-center justify-between gap-2">
            <div className="bg-white/90 backdrop-blur-[2px] border border-amber-200/80 rounded-2xl px-3.5 py-2 shadow-xs">
              <div className="flex items-center gap-1.5">
                <MessageCircleHeart className="w-4 h-4 text-rose-500 shrink-0" />
                <h1 className="font-display text-base font-extrabold text-[#172033] leading-tight">
                  บอร์ดความปลื้ม
                </h1>
              </div>
              <p className="text-[0.75rem] font-semibold text-[#475569] mt-0.5">
                แบ่งปันกำลังใจและเรื่องราวดีๆ จากหน้างาน
              </p>
            </div>

          </div>
        </div>

        {/* การ์ดภารกิจวันนี้: ส่งใจให้เพื่อน (กด สาธุ/ปลื้ม/กำลังใจ หรือตอบกลับโพสต์ของเพื่อน) ครั้งละ +5 วันละ 5 ครั้ง */}
        <div
          className={`px-3.5 py-3 border-t flex items-center gap-3 ${
            questDone ? 'bg-rbk-jade-soft border-rbk-jade/40' : 'bg-gradient-to-r from-[#FFFBEB] to-white border-amber-200'
          }`}
        >
          <img
            src="/assets/game/react-heart.webp"
            alt=""
            aria-hidden="true"
            width={44}
            height={44}
            className="w-11 h-11 shrink-0 select-none"
            draggable={false}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-extrabold text-ink leading-tight">ภารกิจวันนี้: ส่งใจให้เพื่อน</h2>
              <span className="shrink-0 font-num text-sm font-extrabold text-ink" aria-hidden="true">
                {Math.min(dailyCount, dailyCap)}/{dailyCap}
              </span>
            </div>
            <ol
              className="mt-1.5 flex items-center gap-1.5"
              aria-label={`ส่งใจแล้ว ${Math.min(dailyCount, dailyCap)} จาก ${dailyCap} ครั้ง`}
            >
              {Array.from({ length: dailyCap }).map((_, i) => {
                const filled = i < dailyCount;
                return (
                  <li
                    key={i}
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center ${
                      filled ? 'border-rbk-gold bg-white' : 'border-dashed border-slate-300 bg-white/70'
                    }`}
                  >
                    {filled && (
                      <img
                        key={`fill-${i}-${dailyCount}`}
                        src="/assets/game/react-heart.webp"
                        alt=""
                        width={20}
                        height={20}
                        className={`w-5 h-5 ${i === dailyCount - 1 ? 'animate-quest-fill' : ''}`}
                        draggable={false}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
            <p className={`mt-1 text-[0.75rem] font-semibold leading-snug ${questDone ? 'text-rbk-jade-ink' : 'text-ink-soft'}`}>
              {questDone ? (
                'ครบแล้ววันนี้ อนุโมทนาบุญ ส่งใจต่อได้เสมอ (ดวงบุญเต็มสำหรับวันนี้แล้ว)'
              ) : (
                <>
                  กดรีแอคชันหรือตอบกลับโพสต์เพื่อน ครั้งละ +5<MeritStar />
                </>
              )}
            </p>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="px-3 py-2.5 bg-gradient-to-r from-[#FFFBEB] via-white to-[#F0F9FF] border-t border-slate-200/80 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { key: 'all', label: 'ทั้งโครงการ' },
              { key: 'tagged', label: 'แท็กถึงฉัน (@)' },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`min-h-11 px-3.5 py-1.5 rounded-full text-xs font-extrabold border-2 whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#2B3BBA] text-white border-[#172033] shadow-[0_2px_0_#172033]'
                    : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#11A2FC]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* คู่หูสายบุญ + ชวนเพื่อน (ย้ายมาจากหน้าเส้นทางตามบรีฟน้องนิ ข้อ 10) */}
      <BuddyInviteCard buddyDuo={buddyDuo} referral={referral} volunteer={volunteer} />

      {/* Post Composer */}
      <section className="rounded-3xl bg-white border-2 border-[#CBD5E1] shadow-[0_4px_0_#DCE5F0] p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <AvatarBadge
            avatarUrl={volunteer.avatarUrl}
            avatarEmoji={volunteer.avatarEmoji}
            name={volunteer.displayName}
            sizeClass="w-9 h-9 text-base"
          />
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[#172033] truncate">
              {volunteer.displayName}
            </div>
            <div className="text-[0.75rem] font-medium text-[#64748B] truncate">
              {volunteer.teamName}
            </div>
          </div>
        </div>

        <form onSubmit={handleCreatePost} className="space-y-2.5">
          <textarea
            rows={2}
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            placeholder="วันนี้ประทับใจอะไรบ้าง? พิมพ์ @ เพื่อแท็กเพื่อน"
            aria-label="เขียนเรื่องประทับใจ"
            className="w-full rounded-2xl border-2 border-line bg-ground px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft/80 focus:outline-none focus:border-rbk-sky focus:bg-white resize-none"
          />

          {imageDataUrl && (
            <div className="relative inline-block rounded-2xl overflow-hidden border-2 border-amber-200 bg-slate-50">
              <img
                src={imageDataUrl}
                alt="ตัวอย่างรูปที่จะแนบ"
                className="max-h-40 w-auto object-cover block"
              />
              <button
                type="button"
                aria-label="เอารูปออก"
                onClick={() => setImageDataUrl('')}
                className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[#172033]/85 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ปุ่มดูเล็ก (~32px) แต่พื้นที่กดจริง 44px ด้วย .hit-44 (กฎปุ่มผู้สูงอายุใน AGENTS.md) */}
          <div className="space-y-2 relative">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowTagMenu((v) => !v)}
                className="hit-44 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 border border-sky-300 text-xs font-extrabold text-[#1D4ED8] hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 cursor-pointer shrink-0"
              >
                <AtSign className="w-3.5 h-3.5" />
                แท็ก
              </button>
              <label className="hit-44 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-extrabold text-amber-900 hover:bg-amber-100 focus-within:ring-4 focus-within:ring-rbk-gold/50 cursor-pointer shrink-0">
                <Camera className="w-3.5 h-3.5" />
                แนบรูป
                <input type="file" accept="image/*" onChange={handlePickPhoto} className="sr-only" />
              </label>
              <label className="flex-1 min-w-32 flex py-2 -my-2">
                <input
                  type="text"
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  placeholder="จุด/กิจกรรม"
                  aria-label="จุดหรือกิจกรรม (ไม่บังคับ)"
                  className="w-full min-w-0 rounded-xl border border-line bg-ground px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-soft/80 focus:outline-none focus:border-rbk-sky focus:bg-white"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={posting || !postText.trim()}
                className={`rbk-btn rbk-btn-sm hit-44 px-4 text-xs inline-flex items-center gap-1.5 ${
                  postText.trim() ? 'rbk-btn-sky' : 'bg-slate-100 text-ink-soft border-line shadow-none'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                {posting ? 'กำลังส่ง...' : 'โพสต์'}
              </button>
            </div>

            {showTagMenu && tagSuggestions.length > 0 && (() => {
              const filtered = filterTagList(tagSuggestions, tagSearch);
              return (
                <div className="absolute left-0 top-full mt-1.5 z-20 w-[min(288px,calc(100vw-56px))] rounded-2xl bg-white border-2 border-[#172033] shadow-[0_6px_0_rgba(23,32,51,0.16)] p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[0.75rem] font-extrabold text-[#475569]">
                      เลือกชื่อเพื่อนเพื่อแท็ก (@)
                    </span>
                    <button
                      type="button"
                      aria-label="ปิดเมนูแท็ก"
                      onClick={() => {
                        setShowTagMenu(false);
                        setTagSearch('');
                      }}
                      className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#475569] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    autoFocus
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    placeholder="พิมพ์ชื่อหรือทีมเพื่อค้นหา..."
                    className="w-full rounded-xl border-2 border-sky-200 bg-[#F8FAFC] px-3 py-1.5 text-xs focus:outline-none focus:border-[#11A2FC] focus:bg-white"
                  />
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {filtered.length === 0 ? (
                      <div className="px-2 py-3 text-center text-xs font-semibold text-[#94A3B8]">
                        ไม่พบชื่อที่ค้นหา
                      </div>
                    ) : (
                      filtered.map((person) => (
                        <button
                          key={person.id}
                          type="button"
                          onClick={() => insertTagIntoPost(person.displayName)}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl hover:bg-sky-50 text-left cursor-pointer"
                        >
                          <span className="text-base">{person.avatarEmoji || '🙏'}</span>
                          <span className="min-w-0">
                            <span className="block text-xs font-extrabold text-[#172033] truncate">
                              {person.displayName}
                            </span>
                            <span className="block text-[0.75rem] text-[#64748B] truncate">
                              {person.teamName}
                            </span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </form>
      </section>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 text-[#C50E44] text-xs font-bold px-3.5 py-2.5">
          {error}
        </div>
      )}

      {/* เรื่องราวประทับใจ: การ์ดรางวัลที่ดูพิเศษกว่าโพสต์ทั่วไป (มงกุฎทอง + หัวใจของเกม + รูปโปรไฟล์จริง) */}
      {spotlight && filter === 'all' && (
        <section
          aria-labelledby="joy-spotlight-title"
          className="relative rounded-3xl bg-gradient-to-br from-[#FFFBEB] via-[#FFF7ED] to-[#FFF1F2] border-2 border-ink shadow-[0_4px_0_var(--rbk-ink)] p-4 pt-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 min-w-0 rounded-full bg-rbk-gold border border-ink/20 pl-1 pr-2.5 py-0.5">
              <img src="/assets/game/podium-crown.webp" alt="" width={128} height={128} className="w-5 h-5 shrink-0" />
              <span id="joy-spotlight-title" className="truncate text-[0.75rem] font-extrabold text-ink">
                เรื่องราวประทับใจประจำวัน
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[0.75rem] font-bold text-amber-900">
              <img src="/assets/game/react-heart.webp" alt="" className="w-5 h-5" />
              <span className="font-num font-extrabold">{spotlight.totalReactions}</span> กำลังใจ
            </span>
          </div>
          <p className="text-[0.9375rem] font-semibold text-ink leading-relaxed break-words">
            “{renderWithMentions(spotlight.content)}”
          </p>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 min-w-0">
              <AvatarBadge
                avatarUrl={spotlight.avatarUrl}
                avatarEmoji={spotlight.avatarEmoji}
                name={spotlight.displayName}
                sizeClass="w-8 h-8 text-sm"
              />
              <span className="min-w-0 text-[0.75rem] leading-tight">
                <span className="block truncate font-extrabold text-ink">{spotlight.displayName}</span>
                <span className="block truncate font-medium text-ink-soft">{spotlight.teamName}</span>
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                const el = postRefs.current[spotlight.id];
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  setPulsedPostId(spotlight.id);
                  setTimeout(() => setPulsedPostId(null), 2200);
                }
              }}
              className="shrink-0 inline-flex items-center gap-0.5 min-h-11 px-3.5 rounded-full bg-white border-2 border-ink text-xs font-extrabold text-rbk-navy shadow-[0_2px_0_var(--rbk-ink)] active:translate-y-0.5 active:shadow-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky/40 cursor-pointer"
            >
              ดูโพสต์
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Feed List */}
      {loading && !board ? (
        <div className="rounded-3xl bg-white border-2 border-[#CBD5E1] p-8 text-center text-sm font-bold text-[#64748B]">
          กำลังโหลดเรื่องราวความปลื้ม...
        </div>
      ) : board && board.posts.length === 0 ? (
        <div className="rounded-3xl bg-white border-2 border-[#CBD5E1] p-8 text-center space-y-1.5">
          <div className="text-3xl">🌸</div>
          <div className="text-sm font-extrabold text-[#172033]">
            {filter === 'tagged' ? 'ยังไม่มีโพสต์ที่แท็กถึงคุณ' : 'ยังไม่มีเรื่องราวความปลื้มในตอนนี้'}
          </div>
          <p className="text-xs text-[#64748B]">
            มาเริ่มแบ่งปันความประทับใจแรกของวันนี้กันเลยครับ/ค่ะ
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {(board?.posts ?? []).map((post) => {
            const isReplyOpen = openReplyPostId === post.id;
            const isPulsed = pulsedPostId === post.id;
            return (
              <article
                key={post.id}
                ref={(el) => {
                  postRefs.current[post.id] = el;
                }}
                className={`rounded-3xl bg-white border-2 p-4 space-y-3 transition-all ${
                  isPulsed
                    ? 'border-[#11A2FC] ring-4 ring-sky-200 shadow-[0_4px_0_#0284C7]'
                    : 'border-[#CBD5E1] shadow-[0_4px_0_#DCE5F0]'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarBadge
                      avatarUrl={post.avatarUrl}
                      avatarEmoji={post.avatarEmoji}
                      name={post.displayName}
                      sizeClass="w-10 h-10 text-lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-[#172033] truncate">
                          {post.displayName}
                        </span>
                      </div>
                      <div className="text-[0.75rem] font-medium text-[#64748B] truncate">
                        {post.teamName}
                        {post.createdAt ? ` · ${formatShortTime(post.createdAt)}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-1.5 shrink-0">
                    {/* ป้ายจุด/กิจกรรมมุมขวาบน: ไม่ตัดคำ ถ้ายาวเกิน 150px (จอ <360px: 104px) ให้ขึ้นบรรทัดใหม่แทน */}
                    {post.activityTitle && (
                      <span className="text-[0.75rem] leading-snug font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2 py-0.5 max-w-[104px] min-[360px]:max-w-[150px] text-right whitespace-normal [overflow-wrap:anywhere]">
                        {post.activityTitle}
                      </span>
                    )}
                    {post.volunteerId === volunteer.id &&
                      (confirmDeleteId === post.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === post.id}
                            onClick={() => void handleDeletePost(post.id)}
                            className="px-2 py-0.5 rounded-lg bg-[#E42422] text-white text-[0.75rem] font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            ยืนยัน
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 text-[#475569] text-[0.75rem] font-bold cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label="ลบโพสต์"
                          onClick={() => setConfirmDeleteId(post.id)}
                          className="min-w-11 min-h-11 -m-2 inline-flex items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-rbk-sky-deep text-[#94A3B8] hover:text-[#E42422] hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>

                {/* Body */}
                <p className="text-sm text-[#1E293B] leading-relaxed whitespace-pre-wrap">
                  {renderWithMentions(post.content)}
                </p>

                {post.imageUrl && (
                  <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                    <img
                      src={post.imageUrl}
                      alt={post.activityTitle || 'ภาพความประทับใจจากหน้างาน'}
                      className="w-full max-h-72 object-cover block"
                    />
                  </div>
                )}

                {/* White-Hat Reactions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {REACTION_META.map((r) => {
                      const info = post.reactions[r.key] ?? { count: 0, active: false };
                      const floating = reactFloat?.postId === post.id && reactFloat.key === r.key;
                      return (
                        <button
                          key={r.key}
                          type="button"
                          aria-pressed={info.active}
                          onClick={() => void handleReact(post, r.key)}
                          className={`hit-44 relative inline-flex items-center gap-0.5 px-2 py-1 rounded-full border-2 text-xs font-extrabold transition-all active:translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rbk-sky-deep ${
                            info.active
                              ? r.activeClass
                              : 'bg-[#F8F9FC] border-[#CBD5E1] text-[#475569] hover:border-amber-300'
                          }`}
                        >
                          <img
                            key={floating ? `icon-${reactFloat?.id}` : 'icon-idle'}
                            src={r.img}
                            alt=""
                            aria-hidden="true"
                            width={20}
                            height={20}
                            draggable={false}
                            className={`w-5 h-5 select-none ${floating ? 'animate-react-pop' : ''} ${
                              info.active ? '' : 'saturate-[0.7]'
                            }`}
                          />
                          <span>{r.label}</span>
                          {floating && (
                            <span
                              key={`plus-${reactFloat?.id}`}
                              aria-hidden="true"
                              className="pointer-events-none absolute left-1/2 -top-1 font-num text-sm font-extrabold text-rbk-sky-deep animate-react-plus"
                            >
                              +1
                            </span>
                          )}
                          {info.count > 0 && (
                            <span className="font-num text-[0.75rem] ml-0.5">{info.count}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpenReplyPostId(isReplyOpen ? null : post.id)}
                    aria-label={`ตอบกลับ${post.replies.length > 0 ? ` (${post.replies.length} ข้อความ)` : ''}`}
                    className="hit-44 inline-flex items-center gap-1 px-2 py-1.5 rounded-full bg-white border border-[#CBD5E1] text-xs font-bold text-[#475569] hover:border-[#11A2FC] hover:text-[#2B3BBA] cursor-pointer"
                  >
                    <CornerDownRight className="w-3.5 h-3.5" />
                    <span>ตอบ</span>
                    {post.replies.length > 0 && <span className="font-num">{post.replies.length}</span>}
                  </button>
                </div>

                {/* 1-Level Replies */}
                {(post.replies.length > 0 || isReplyOpen) && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    {post.replies.map((reply) => (
                      <div
                        key={reply.id}
                        className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 min-w-0 font-extrabold text-[#172033]">
                            <AvatarBadge
                              avatarUrl={reply.avatarUrl}
                              avatarEmoji={reply.avatarEmoji}
                              name={reply.displayName}
                              sizeClass="w-5 h-5 text-[0.75rem] shrink-0"
                            />
                            <span className="truncate">
                              {reply.displayName}{' '}
                              <span className="font-medium text-[#64748B]">· {reply.teamName}</span>
                            </span>
                          </span>
                          <span className="text-[0.75rem] text-[#94A3B8]">
                            {formatShortTime(reply.createdAt)}
                          </span>
                        </div>
                        <p className="text-[#334155] leading-relaxed pl-[26px]">
                          {renderWithMentions(reply.content)}
                        </p>
                      </div>
                    ))}

                    {isReplyOpen && (
                      <div className="space-y-2 pt-1 relative">
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_REPLIES.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              disabled={submittingReplyId === post.id}
                              title="แตะเพื่อเติมข้อความลงช่องพิมพ์"
                              onClick={() => {
                                setReplyDrafts((prev) => {
                                  const curr = (prev[post.id] ?? '').trim();
                                  if (!curr) return { ...prev, [post.id]: chip };
                                  if (curr.includes(chip)) return prev;
                                  return { ...prev, [post.id]: `${curr} ${chip}` };
                                });
                                window.setTimeout(() => {
                                  const el = document.getElementById(
                                    `reply-input-${post.id}`,
                                  ) as HTMLInputElement | null;
                                  el?.focus();
                                }, 10);
                              }}
                              className="min-h-11 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[0.75rem] font-bold text-amber-900 hover:bg-amber-100 active:scale-[0.98] cursor-pointer disabled:opacity-50"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setReplyTagMenuPostId(replyTagMenuPostId === post.id ? null : post.id)
                            }
                            aria-label="แท็กเพื่อนในคำตอบ"
                            className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-300 text-[#1D4ED8] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <AtSign className="w-4 h-4" />
                          </button>
                          <input
                            id={`reply-input-${post.id}`}
                            type="text"
                            value={replyDrafts[post.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSendReply(post.id);
                              }
                            }}
                            placeholder="เขียนข้อความส่งกำลังใจ..."
                            className="flex-1 min-w-0 min-h-11 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#11A2FC]"
                          />
                          <button
                            type="button"
                            disabled={
                              submittingReplyId === post.id || !(replyDrafts[post.id] ?? '').trim()
                            }
                            onClick={() => void handleSendReply(post.id)}
                            className="min-w-11 min-h-11 px-3 py-2 rounded-xl bg-[#2B3BBA] text-white text-xs font-extrabold border-2 border-[#172033] shadow-[0_2px_0_#172033] active:translate-y-0.5 disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            ส่ง
                          </button>
                        </div>

                        {replyTagMenuPostId === post.id && tagSuggestions.length > 0 && (() => {
                          const filtered = filterTagList(tagSuggestions, replyTagSearch);
                          return (
                            <div className="absolute left-0 top-full mt-1 z-20 w-[min(256px,calc(100vw-68px))] rounded-2xl bg-white border-2 border-[#172033] shadow-[0_6px_0_rgba(23,32,51,0.16)] p-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 px-1">
                                <span className="text-[0.75rem] font-extrabold text-[#475569]">
                                  แท็กเพื่อน (@)
                                </span>
                                <button
                                  type="button"
                                  aria-label="ปิดเมนูแท็ก"
                                  onClick={() => {
                                    setReplyTagMenuPostId(null);
                                    setReplyTagSearch('');
                                  }}
                                  className="w-5 h-5 rounded-md bg-slate-100 hover:bg-slate-200 text-[#475569] flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              <input
                                type="text"
                                autoFocus
                                value={replyTagSearch}
                                onChange={(e) => setReplyTagSearch(e.target.value)}
                                placeholder="พิมพ์ชื่อหรือทีม..."
                                className="w-full rounded-xl border border-sky-200 bg-[#F8FAFC] px-2.5 py-1 text-xs focus:outline-none focus:border-[#11A2FC] focus:bg-white"
                              />
                              <div className="max-h-40 overflow-y-auto space-y-1">
                                {filtered.length === 0 ? (
                                  <div className="px-2 py-2 text-center text-[0.75rem] font-semibold text-[#94A3B8]">
                                    ไม่พบชื่อที่ค้นหา
                                  </div>
                                ) : (
                                  filtered.map((person) => (
                                    <button
                                      key={person.id}
                                      type="button"
                                      onClick={() => insertTagIntoReply(post.id, person.displayName)}
                                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-sky-50 text-left cursor-pointer text-xs"
                                    >
                                      <span>{person.avatarEmoji || '🙏'}</span>
                                      <span className="min-w-0">
                                        <span className="block font-bold text-[#172033] truncate">
                                          {person.displayName}
                                        </span>
                                        <span className="block text-[0.75rem] text-[#64748B] truncate">
                                          {person.teamName}
                                        </span>
                                      </span>
                                    </button>
                                  ))
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
