/* Hallmark · pre-emit critique: P4 H4 E4 S4 R5 V3 */
import { ChevronLeft, ChevronRight, FlaskConical } from 'lucide-react';
import '../court.css';
import './hub.css';
import type { LabBarProps } from '../contracts';
import { LAST_DAY } from './model';

/** แถบโหมดทดลอง: ผู้เรียกแสดงเฉพาะเมื่อ state.lab เป็น true */
export function LabBar({ day, onDay }: LabBarProps) {
  return (
    <div className="hub-lab" role="group" aria-label="โหมดทดลอง">
      <p>
        <FlaskConical aria-hidden="true" /> โหมดทดลอง: ดูล่วงหน้า ไม่ใช่วันจริง
      </p>
      <div>
        <button type="button" aria-label="วันก่อนหน้า" disabled={day <= 1} onClick={() => onDay(day - 1)}>
          <ChevronLeft aria-hidden="true" />
        </button>
        <select aria-label="เลือกวันที่จะดู" value={day} onChange={(e) => onDay(Number(e.target.value))}>
          {Array.from({ length: LAST_DAY }, (_, i) => (
            <option key={i} value={i + 1}>
              วันที่ {i + 1}
            </option>
          ))}
        </select>
        <button type="button" aria-label="วันถัดไป" disabled={day >= LAST_DAY} onClick={() => onDay(day + 1)}>
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
