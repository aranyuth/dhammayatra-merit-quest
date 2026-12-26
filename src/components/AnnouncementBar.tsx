/** แถบประกาศจากทีมงาน: หนึ่งข้อความ เงียบ ๆ ปิดแล้วไม่กลับมา */
import { useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import type { PlayerAnnouncement } from '../types';

const KEY = 'dhammayatra_announcement_closed_v1';
const closedId = () => {
  try {
    return Number(localStorage.getItem(KEY));
  } catch {
    return 0;
  }
};

/** ไม่ส่ง dismissible = ตัวอย่างในหน้าผู้จัดงาน */
export function AnnouncementBar({ item, dismissible = false }: { item: PlayerAnnouncement | null | undefined; dismissible?: boolean }) {
  const [closed, setClosed] = useState(closedId);
  if (!item || (dismissible && closed === item.id)) return null;
  const important = item.tone === 'important';
  return (
    <aside
      aria-label="ประกาศจากทีมงาน"
      className={`flex items-start gap-2.5 rounded-2xl border-2 pl-3 py-2 ${dismissible ? 'pr-1' : 'pr-3'} ${important ? 'border-ink bg-rbk-gold-soft' : 'border-line bg-surface'}`}
    >
      <Megaphone className={`w-5 h-5 mt-2.5 shrink-0 ${important ? 'text-ink' : 'text-rbk-sky-deep'}`} aria-hidden="true" />
      <p className="min-w-0 flex-1 py-2 text-base leading-snug text-ink [overflow-wrap:anywhere]">
        {important && <b className="block text-sm">ประกาศสำคัญ</b>}
        {item.text}
      </p>
      {dismissible && (
        <button
          type="button"
          aria-label="ปิดประกาศนี้"
          onClick={() => {
            setClosed(item.id);
            try {
              localStorage.setItem(KEY, String(item.id));
            } catch {
              // ปิดได้จนกว่าจะเปิดแอปใหม่
            }
          }}
          className="grid place-items-center w-12 h-12 shrink-0 rounded-xl text-ink-soft hover:text-ink active:translate-y-px cursor-pointer focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-rbk-sky-deep"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}
