/* Hallmark · pre-emit critique: P5 H5 E4 S5 R5 V5 */
import { useEffect, useRef, useState, type ButtonHTMLAttributes } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { dayPhotoFor } from '../../lib/dayPhotos';
import { LAMP_UNLIT_SRC } from '../../lib/minigames';
import { chapterOf, dayDef } from '../content/days';
import type { CourtSound } from '../contracts';
import { whole } from '../screen/words';
import { levelsOfDay, recordOf, type CourtState } from '../progress';
import { prefersReduced, readPhotoSeen, writePhotoSeen } from './model';

const ALL = 7;

/** ชื่อสถานที่หลายแห่งคั่นด้วยจุดกลาง: ตัดบรรทัดได้เฉพาะระหว่างแห่ง */
export const PlaceName = ({ name }: { name: string }) =>
  name.split(' · ').map((part, i, all) => (
    <span key={part} className="hub-place">
      {part}
      {i < all.length - 1 && ' · '}
    </span>
  ));

/** กรอบภาพ: กดได้เฉพาะเมื่อภาพสว่างครบแล้ว */
const Frame = ({ children, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) =>
  p.onClick ? (
    <button type="button" className="hub-photo-frame" {...p}>
      {children}
    </button>
  ) : (
    <div className="hub-photo-frame">{children}</div>
  );

interface DayPhotoProps {
  state: CourtState;
  volunteerId: string;
  day: number;
  sound: CourtSound;
}

/**
 * ภาพถ่ายจริงของวัน: หนึ่งลานจุดแสงให้หนึ่งส่วนสามของภาพ ขอบแสงฟุ้งเข้าหากัน ไม่มีรอยต่อ
 * ส่วนที่เพิ่งได้มาจะค่อย ๆ สว่างตอนที่ผู้เล่นเห็นภาพอยู่ตรงหน้า ไม่เล่นทิ้งไปนอกจอ
 */
export function DayPhoto({ state, volunteerId, day, sound }: DayPhotoProps) {
  const src = dayPhotoFor(day);
  const lit = levelsOfDay(day).reduce((bits, l, i) => bits | ((recordOf(state.records, l.id)?.light ?? 0) > 0 ? 1 << i : 0), 0);
  const [shown, setShown] = useState(() => (prefersReduced() ? lit : lit & readPhotoSeen(volunteerId, day)));
  // เพิ่งครบสามลาน: กางเต็มให้เห็นเป็นรางวัล กลับมาดูทีหลังย่อไว้ แตะเพื่อกาง
  const [open, setOpen] = useState(() => lit === ALL && readPhotoSeen(volunteerId, day) !== ALL);
  const [sweep, setSweep] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    const seen = readPhotoSeen(volunteerId, day) & lit;
    if (seen === lit) {
      setShown(lit);
      return;
    }
    if (prefersReduced()) {
      setShown(lit);
      writePhotoSeen(volunteerId, day, lit);
      return;
    }
    const el = box.current;
    if (!el) return;
    const timers: number[] = [];
    // ครบสามลานแล้ว: พาไปที่ภาพเลย นี่คือรางวัลของวัน
    if (lit === ALL) timers.push(window.setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350));
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        timers.push(
          window.setTimeout(() => {
            setShown(lit);
            writePhotoSeen(volunteerId, day, lit);
          }, 250),
        );
        if (lit === ALL) {
          timers.push(
            window.setTimeout(() => {
              setSweep(true);
              sound.bigLight(0);
            }, 900),
          );
        }
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [lit, volunteerId, day, sound]);

  if (!src) return null;
  const left = [1, 2, 4].filter((b) => !(lit & b)).length;
  const done = left === 0;
  return (
    <figure ref={box} className="hub-photo" data-open={done && open} data-sweep={sweep}>
      {!failed && (
        <Frame {...(done ? { onClick: () => setOpen((v) => !v), 'aria-expanded': open, 'aria-label': `ภาพถ่ายจากงานธรรมยาตรา ประจำวันที่ ${day} ${open ? 'ย่อภาพ' : 'ดูภาพใหญ่'}` } : {})}>
          <img src={src} alt="" width={480} height={320} loading="lazy" decoding="async" className="hub-photo-dark" onError={() => setFailed(true)} />
          {[0, 1, 2].map((i) => (
            <img key={i} src={src} alt="" width={480} height={320} loading="lazy" decoding="async" className={`hub-photo-part hub-photo-part-${i}`} data-on={Boolean(shown & (1 << i))} />
          ))}
          {!done && (
            <div className="hub-photo-lamps" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <img key={i} src={LAMP_UNLIT_SRC} alt="" width={204} height={416} data-off={Boolean(lit & (1 << i))} />
              ))}
            </div>
          )}
          <i className="hub-photo-sweep" aria-hidden="true" />
          {done && <span className="hub-photo-more">{open ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}</span>}
        </Frame>
      )}
      <figcaption>
        {done ? (
          <>
            <strong>{dayDef(day).name}</strong>{' '}
            <PlaceName name={chapterOf(day).name} />
            <small>{failed ? 'ภาพของวันนี้จะขึ้นเมื่อต่ออินเทอร์เน็ตได้' : whole('ภาพจากงานธรรมยาตรา ม.ค. 2569')}</small>
          </>
        ) : (
          <>
            ภาพของวันนี้ยังมืดอยู่ <span className="hub-place">จุดอีก {left} ลาน</span>
          </>
        )}
      </figcaption>
    </figure>
  );
}
