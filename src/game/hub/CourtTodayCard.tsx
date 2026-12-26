/* Hallmark · pre-emit critique: P5 H5 E4 S5 R5 V4 */
import '../court.css';
import './hub.css';
import { LAMP_LIT_SRC, LAMP_UNLIT_SRC } from '../../lib/minigames';
import { chapterOf, dayDef } from '../content/days';
import type { CourtTodayCardProps } from '../contracts';
import { nextOfDay, pictureProgress } from './model';
import { PictureSky } from './PictureSky';

export function CourtTodayCard({ state, onPlay, onHub }: CourtTodayCardProps) {
  const day = state.openThrough;
  const def = dayDef(day);
  const chapter = chapterOf(day);
  const next = nextOfDay(state, day);
  const { lit } = pictureProgress(state, chapter);
  return (
    <section className="court hub-today" data-mood={def.mood} aria-labelledby="court-today-title">
      <button type="button" className="hub-today-pic" onClick={onHub} aria-label="เปิดหน้าลานแสง">
        <PictureSky still state={state} chapter={chapter} day={day} label={`ภาพแห่งแสง จุดติดแล้ว ${lit} ดวง`} />
        {/* โคมของวันนี้: ติดเมื่อผ่านครบทุกลาน */}
        <img src={next ? LAMP_UNLIT_SRC : LAMP_LIT_SRC} alt="" width={204} height={416} draggable={false} />
      </button>
      <div className="hub-today-body">
        <h2 id="court-today-title">ลานแสงวันนี้</h2>
        <p>{def.name}</p>
        {next ? (
          <button type="button" className="rbk-btn rbk-btn-gold hub-btn" onClick={() => onPlay(next.id)}>
            เล่นลานที่ {next.slot}
          </button>
        ) : (
          <button type="button" className="rbk-btn rbk-btn-gold hub-btn" onClick={onHub}>
            ไปดูภาพแห่งแสง
          </button>
        )}
      </div>
    </section>
  );
}
