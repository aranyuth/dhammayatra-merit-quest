/* Hallmark · pre-emit critique: P5 H4 E4 S4 R5 V3 */
/** ชั้นเต็มจอของลานแสง: ลานที่กำลังเล่น และฉากวันที่ 31 โหลดแยกจากไฟล์แรกของแอป */
import { lazy, Suspense, useEffect, useRef, type ComponentProps, type KeyboardEvent, type ReactNode } from 'react';
import type { RankTierKey } from '../types';
import type { ClearResult } from './api';
import type { CourtHubProps, CourtScreenProps, CourtSound, CourtTodayCardProps, WalkIdea } from './contracts';
import { CourtBoundary } from './CourtBoundary';
import type { DeedSheet as DeedSheetType, PledgeStrip as PledgeStripType } from './DeedSheet';
import { groupAfter } from './hub/walks';
import { FIRST_LEVEL, levelById, levelsOfDay, recordOf, type CourtState } from './progress';

const loadScreen = () => import('./screen/CourtScreen').then((m) => ({ default: m.CourtScreen }));
const loadFinale = () => import('./hub/CourtFinale').then((m) => ({ default: m.CourtFinale }));
const loadHub = () => import('./hub/CourtHub').then((m) => ({ default: m.CourtHub }));
const loadCard = () => import('./hub/CourtTodayCard').then((m) => ({ default: m.CourtTodayCard }));
const loadDeed = () => import('./DeedSheet').then((m) => ({ default: m.DeedSheet }));
const loadStrip = () => import('./DeedSheet').then((m) => ({ default: m.PledgeStrip }));

const makeParts = () => ({ Deed: lazy(loadDeed), Strip: lazy(loadStrip), Screen: lazy(loadScreen), Finale: lazy(loadFinale), Hub: lazy(loadHub), Card: lazy(loadCard) });
let parts = makeParts();
/** lazy จำผลที่โหลดพลาดไว้ตลอด เน็ตกลับมาแล้วต้องสร้างใหม่จึงจะลองโหลดอีกครั้ง */
export const retryParts = () => {
  parts = makeParts();
};
export const CourtHub = (p: CourtHubProps) => <parts.Hub {...p} />;
export const CourtTodayCard = (p: CourtTodayCardProps) => <parts.Card {...p} />;
export const PledgeStrip = (p: ComponentProps<typeof PledgeStripType>) => (
  <Suspense fallback={null}>
    <parts.Strip {...p} />
  </Suspense>
);

/** โหลดไว้ก่อนตอนเน็ตยังดี กดเล่นแล้วเข้าลานได้เลย (โหลดไม่ได้ตอนนี้ไม่เป็นไร จะลองอีกครั้งตอนกด) */
export const preloadCourt = () => void Promise.all([loadScreen(), loadHub(), loadFinale(), loadDeed()]).catch(() => undefined);
export const preloadFirstCourt = () => void loadScreen().catch(() => undefined);

export type CourtLayer =
  /** round เปลี่ยนทุกครั้งที่เข้าลาน ลานเดิมซ้ำก็เริ่มรอบใหม่ */
  | { kind: 'level'; levelId: string; mirrored: boolean; round: number }
  | { kind: 'finale' }
  /** ภารกิจจริงของวันที่คำชวนพาไป แอปเป็นคนวาด อยู่บนหน้าลานแสง */
  | { kind: 'deed'; day: number; order: number; /** เปิดหน้าต่างภารกิจทั้งวันแบบเดิม */ all?: boolean };

function Waiting() {
  return (
    <div role="status" className="court court-pause court-pause-full">
      <img src="/assets/game/lamp-stand-lit.webp" alt="" width={82} height={167} className="court-pause-lamp" />
      <p>กำลังเปิดลาน</p>
    </div>
  );
}

const TABBABLE = 'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** ชั้นเต็มจอ: เปิดแล้วโฟกัสย้ายเข้ามา Tab วนอยู่ข้างใน ปิดแล้วกลับไปที่เดิม */
function LayerFrame({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(from)) box.current?.focus({ preventScroll: true });
    return () => {
      // ปุ่มที่กดเข้ามาอาจถูกถอดออกระหว่างเล่น เหลือแต่หน้าหลักให้เริ่มใหม่
      const back = from?.isConnected && from !== document.body ? from : document.querySelector<HTMLElement>('main');
      back?.focus({ preventScroll: true });
    };
  }, []);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !box.current) return;
    const stops = [...box.current.querySelectorAll<HTMLElement>(TABBABLE)].filter((el) => !el.closest('[inert]') && el.getClientRects().length > 0);
    if (stops.length === 0) return e.preventDefault();
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const edge = e.shiftKey ? at <= 0 : at === stops.length - 1;
    if (!edge) return;
    e.preventDefault();
    stops[e.shiftKey ? stops.length - 1 : 0].focus();
  };
  return (
    <div ref={box} tabIndex={-1} onKeyDown={onKeyDown} className="outline-none">
      {children}
    </div>
  );
}

export const DeedSheet = (p: ComponentProps<typeof DeedSheetType>) => (
  <LayerFrame>
    <CourtBoundary full label="กลับไปหน้าลานแสง" onReset={() => {
      retryParts();
      p.onClose();
    }}>
      <Suspense fallback={<Waiting />}>
        <parts.Deed {...p} />
      </Suspense>
    </CourtBoundary>
  </LayerFrame>
);

interface Shared {
  tier: RankTierKey;
  sound: CourtSound;
  muted: boolean;
  onToggleMute: () => void;
}

interface CourtLayersProps extends Shared {
  layer: CourtLayer;
  volunteerId: string;
  state: CourtState;
  largeText: boolean;
  onClose: () => void;
  onCleared: (res: ClearResult) => void;
  onPlay: (levelId: string) => void;
  onWalk: (idea?: WalkIdea | null) => void;
  /** แบบลานเดินเล่นที่เลือกไว้ (null = แบบไหนก็ได้) */
  walkIdea: WalkIdea | null;
  onFinale: () => void;
  onDeed: (day: number, order: number) => void;
  onJoy: () => void;
}

export function CourtLayers({ layer, onPlay, onWalk, walkIdea, onFinale, onJoy, ...p }: CourtLayersProps) {
  if (layer.kind === 'deed') return null;
  const level = layer.kind === 'level' ? levelById(layer.levelId) : undefined;

  const next = (): CourtScreenProps['next'] => {
    if (!level) return null;
    if (level.id.startsWith('w')) {
      const group = groupAfter(p.state.records, p.state.openThrough, level);
      const more = !!group && group.walked < group.total;
      if (group && walkIdea === group.idea) return more ? { label: 'แบบนี้อีกลาน', go: () => onWalk() } : { label: 'เดินแบบอื่นต่อ', go: () => onWalk(null) };
      return { label: 'เดินต่อ', go: () => onWalk(), ...(group && more ? { also: { label: 'แบบนี้อีกลาน', go: () => onWalk(group.idea) } } : {}) };
    }
    if (level.day === 0) return null;
    // ลานถัดไปที่ยังมืดของวัน (ไล่ต่อจากลานนี้ก่อน) สว่างครบสามลานแล้วจึงเปิดภาพของวัน
    const others = levelsOfDay(level.day).filter((l) => l.id !== level.id);
    const dark = others.filter((l) => !recordOf(p.state.records, l.id)?.light);
    const following = dark.find((l) => l.slot > level.slot) ?? dark[0];
    const envelope = level.day === 31 && p.state.openThrough >= 31;
    // แสงแรกของวันที่ 31 เปิดซองได้แล้ว: ชวนเปิดก่อน ลานที่เหลือยังไปต่อได้
    if (envelope && following && dark.length === others.length) {
      return { label: 'เปิดซองวันที่ 31', go: onFinale, finale: true, also: { label: `ไปลานที่ ${following.slot}`, go: () => onPlay(following.id) } };
    }
    if (following) return { label: `ไปลานที่ ${following.slot}`, go: () => onPlay(following.id) };
    if (envelope) return { label: 'เปิดซองวันที่ 31', go: onFinale, finale: true };
    return { label: 'เปิดภาพของวันนี้', go: p.onClose };
  };

  return (
    <LayerFrame>
    <CourtBoundary full label="กลับไปหน้าลานแสง" onReset={() => {
      retryParts();
      p.onClose();
    }}>
      <Suspense fallback={<Waiting />}>
        {layer.kind === 'finale' && (
          <parts.Finale state={p.state} tier={p.tier} largeText={p.largeText} sound={p.sound} onDone={onJoy} onClose={p.onClose} />
        )}
        {layer.kind === 'level' && level && (
          <parts.Screen
            key={layer.round}
            level={level}
            mirrored={layer.mirrored}
            volunteerId={p.volunteerId}
            state={p.state}
            tier={p.tier}
            sound={p.sound}
            muted={p.muted}
            onToggleMute={p.onToggleMute}
            largeText={p.largeText}
            onClose={p.onClose}
            onCleared={p.onCleared}
            next={next()}
            onDeed={p.onDeed}
          />
        )}
      </Suspense>
    </CourtBoundary>
    </LayerFrame>
  );
}

/** นาทีแรกของแอป: ลาน t1 ก่อนถามชื่อ ผลเก็บในเครื่องแล้วย้ายเข้าบัญชีหลังเข้าสู่ระบบ */
export function FirstCourt({ onDone, ...p }: Shared & { onDone: () => void }) {
  return (
    <CourtBoundary full label="ออกเดินทาง 31 วัน" onReset={onDone}>
      <Suspense fallback={<Waiting />}>
        <parts.Screen
          {...p}
          level={FIRST_LEVEL}
          volunteerId={null}
          state={null}
          largeText={false}
          onClose={onDone}
          onCleared={() => undefined}
          next={{ label: 'ออกเดินทาง 31 วัน', go: onDone }}
          onDeed={null}
        />
      </Suspense>
    </CourtBoundary>
  );
}
