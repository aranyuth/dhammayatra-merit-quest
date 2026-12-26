/* Hallmark · pre-emit critique: P5 H5 E4 S4 R5 V4 */
/** จอแนวนอนเตี้ยกว่าลาน: ชวนหมุนโทรศัพท์ด้วยถ้อยคำอ่อนโยน ไม่บังคับ เลือกเล่นต่อได้เสมอ */
import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { turnQuery } from './turn';

export function useTooTall(rows: number, tray: boolean): boolean {
  const query = turnQuery(rows, tray);
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const look = () => setOn(media.matches);
    look();
    media.addEventListener('change', look);
    return () => media.removeEventListener('change', look);
  }, [query]);
  return on;
}

export function TurnPhone({ onStay }: { onStay: () => void }) {
  return (
    <div className="cs-turn" role="status">
      <Smartphone aria-hidden="true" strokeWidth={1.5} />
      <h2>ลานนี้สูงกว่าจอแนวนอน</h2>
      <p>
        <span>หมุนโทรศัพท์ตั้งขึ้น</span> <span>จะเห็นครบทั้งลาน</span>
      </p>
      <button type="button" className="cs-btn cs-btn-quiet" onClick={onStay}>
        เล่นแนวนอนต่อ
      </button>
    </div>
  );
}
