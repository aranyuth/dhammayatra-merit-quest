/* Hallmark · pre-emit critique: P5 H5 E4 S4 R5 V4 */
import { useEffect, useState, type ComponentProps } from 'react';
import { Loader2, RefreshCw, ScrollText, Shuffle } from 'lucide-react';
import { fetchTeachings, type Teaching } from '../lib/api';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; teachings: Teaching[] };

/** image = ภาพการ์ดของทีมเนื้อหา, text = ตัวหนังสือจากฐานข้อมูล (แบบเดิม เก็บไว้สลับกลับ) */
type CardMode = 'image' | 'text';

const CARD_DIR = '/teachings/v1';

// เก็บไว้นอกคอมโพเนนต์: สลับแท็บแล้วกลับมายังเห็นบทเดิม และลำดับที่สุ่มไว้ไม่เริ่มใหม่
let loaded: Teaching[] | null = null;
let queue: Teaching[] = [];
let lastDrawn: Teaching | null = null;

function shuffle(items: Teaching[]): Teaching[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** ดูบทถัดไปโดยยังไม่หยิบ (ใช้โหลดภาพรอไว้) กองหมดแล้วจึงสับใหม่ โดยบทแรกของกองใหม่ไม่ซ้ำบทที่เพิ่งอ่าน */
function peekNext(teachings: Teaching[]): Teaching | null {
  if (queue.length === 0) {
    queue = shuffle(teachings);
    if (queue.length > 1 && queue[queue.length - 1].id === lastDrawn?.id) queue.reverse();
  }
  return queue[queue.length - 1] ?? null;
}

function drawNext(teachings: Teaching[]): Teaching | null {
  lastDrawn = peekNext(teachings);
  queue.pop();
  return lastDrawn;
}

/**
 * แท็บ "สุ่มคำสอนหลวงปู่" (บรีฟน้องนิ ครั้งที่ 3 ภาพ 3.jpg)
 * เนื้อหาอยู่ใน db/seed-teachings.sql ถอดจากการ์ดของทีมเนื้อหา ห้ามแต่งขึ้นเอง
 * ภาพการ์ดสร้างด้วย scripts/build-teaching-cards.sh
 */
export function TeachingsView({ mode }: { mode: CardMode }) {
  const [load, setLoad] = useState<LoadState>(() =>
    loaded ? { kind: 'ready', teachings: loaded } : { kind: 'loading' }
  );
  const [current, setCurrent] = useState<Teaching | null>(lastDrawn);
  const [next, setNext] = useState<Teaching | null>(() => (loaded ? peekNext(loaded) : null));
  const isLoading = load.kind === 'loading';

  useEffect(() => {
    if (!isLoading) return;
    let cancelled = false;
    fetchTeachings()
      .then(({ teachings }) => {
        if (teachings.length === 0) throw new Error('ไม่มีคำสอนในฐานข้อมูล');
        loaded = teachings;
        if (cancelled) return;
        setLoad({ kind: 'ready', teachings });
        setNext(peekNext(teachings));
      })
      .catch(() => {
        if (!cancelled) setLoad({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [isLoading]);

  const handlePress = () => {
    if (load.kind === 'ready') {
      setCurrent(drawNext(load.teachings));
      setNext(peekNext(load.teachings));
    } else if (load.kind === 'error') {
      setLoad({ kind: 'loading' });
    }
  };

  return (
    <section aria-labelledby="teachings-title" className="space-y-4">
      <div className="rbk-card-hero p-4">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 shrink-0 rounded-full bg-rbk-gold-soft border-2 border-ink flex items-center justify-center text-ink">
            <ScrollText className="w-6 h-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="teachings-title" className="font-display text-xl font-extrabold text-ink leading-tight">
              สุ่มคำสอนหลวงปู่
            </h2>
            <p className="mt-0.5 text-sm font-semibold text-ink-soft">กำลังใจระหว่างทางบุญ</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handlePress}
          disabled={isLoading}
          aria-busy={isLoading}
          className="rbk-btn rbk-btn-gold mt-4 w-full min-h-[52px] px-4 text-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rbk-sky"
        >
          {load.kind === 'loading' && (
            <>
              <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              กำลังเปิดคำสอน
            </>
          )}
          {load.kind === 'error' && (
            <>
              <RefreshCw className="w-5 h-5" aria-hidden="true" />
              ลองอีกครั้ง
            </>
          )}
          {load.kind === 'ready' && (
            <>
              <Shuffle className="w-5 h-5" aria-hidden="true" />
              {current ? 'สุ่มอีกบท' : 'สุ่มคำสอน'}
            </>
          )}
        </button>
      </div>

      {load.kind === 'error' && (
        <div role="alert" className="rbk-card-soft p-5 text-center">
          <p className="font-display text-lg font-extrabold text-ink">ยังเปิดคำสอนไม่ได้</p>
          <p className="mt-1 text-base font-semibold text-ink-soft text-balance">ตรวจสัญญาณเน็ต แล้วกดลองอีกครั้ง</p>
        </div>
      )}

      <div aria-live="polite">
        {current ? (
          mode === 'image' ? (
            <TeachingImageCard key={current.id} teaching={current} />
          ) : (
            <TeachingTextCard key={current.id} teaching={current} />
          )
        ) : (
          load.kind === 'ready' && (
            <p className="px-4 py-6 text-center text-base font-semibold text-ink-soft">
              ตั้งใจให้นิ่งสักครู่ แล้วกดสุ่มคำสอน
            </p>
          )
        )}
      </div>

      {/* โหลดภาพบทถัดไปรอไว้ กดสุ่มแล้วจึงขึ้นทันที */}
      {mode === 'image' && next && (
        <div hidden>
          <CardPicture id={next.id} priority="low" />
        </div>
      )}
    </section>
  );
}

/** เบราว์เซอร์เลือกไฟล์เอง: AVIF ตามความละเอียดจอ เครื่องเก่าได้ WebP */
function CardPicture({
  id,
  priority,
  ...img
}: { id: number; priority: 'high' | 'low' } & Pick<ComponentProps<'img'>, 'className' | 'onLoad' | 'onError'>) {
  return (
    <picture>
      <source
        type="image/avif"
        srcSet={`${CARD_DIR}/${id}-720.avif 720w, ${CARD_DIR}/${id}-1080.avif 1080w`}
        sizes="(min-width: 448px) 412px, calc(100vw - 36px)"
      />
      <img src={`${CARD_DIR}/${id}-720.webp`} width={1080} height={1504} alt="" fetchPriority={priority} {...img} />
    </picture>
  );
}

/** ถ้าภาพเปิดไม่ได้ จะแสดงแบบตัวหนังสือแทน; ข้อความเต็มอยู่ใน sr-only ให้โปรแกรมอ่านหน้าจอ */
function TeachingImageCard({ teaching }: { teaching: Teaching }) {
  const [status, setStatus] = useState<'loading' | 'shown' | 'failed'>('loading');
  if (status === 'failed') return <TeachingTextCard teaching={teaching} />;
  return (
    <article className="rbk-card-hero relative overflow-hidden">
      <div className="sr-only">
        <h3>
          บทที่ {teaching.id} {teaching.title}
        </h3>
        <p>{teaching.body}</p>
        <p>
          พระมงคลเทพมุนี (สด จนฺทสโร) {teaching.taughtOn}
        </p>
      </div>
      {status === 'loading' && (
        <Loader2
          className="absolute inset-0 m-auto w-8 h-8 text-ink-soft animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      )}
      <CardPicture
        id={teaching.id}
        priority="high"
        className={`block w-full h-auto transition-opacity duration-200 motion-reduce:transition-none ${
          status === 'shown' ? 'opacity-100' : 'opacity-0'
        }`}
        onLoad={() => setStatus('shown')}
        onError={() => setStatus('failed')}
      />
    </article>
  );
}

/** ขนาดตัวอักษรเป็น em เพื่อให้ขยายตามปุ่ม ก+ (.large-text-mode) */
function TeachingTextCard({ teaching }: { teaching: Teaching }) {
  return (
    <article className="rbk-card-hero animate-tab-enter px-4 py-6 text-center">
      <p className="text-[1em] font-bold text-ink-soft">บทที่ {teaching.id}</p>
      <h3 className="font-display mt-1 text-[1.5em] font-extrabold text-ink leading-snug text-balance">
        {teaching.title}
      </h3>
      <div className="mt-4 space-y-4 text-[1.125em] font-medium text-ink leading-relaxed">
        {teaching.body.split('\n\n').map((paragraph, i) => (
          <p key={i}>
            {/* ขึ้นบรรทัดตามการ์ดต้นฉบับ บรรทัดที่ยาวเกินจอจะแบ่งให้สองท่อนยาวใกล้กัน */}
            {paragraph.split('\n').map((line, j) => (
              <span key={j} className="block text-balance">
                {line}
              </span>
            ))}
          </p>
        ))}
      </div>
      <footer className="mt-6 border-t border-line pt-4">
        <p className="text-[1em] font-bold text-ink">พระมงคลเทพมุนี (สด จนฺทสโร)</p>
        {teaching.taughtOn && <p className="mt-0.5 text-[1em] font-medium text-ink-soft">{teaching.taughtOn}</p>}
      </footer>
    </article>
  );
}
