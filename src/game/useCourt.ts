/** สถานะลานแสงของผู้เล่นคนนี้: โหลด อัปเดตทันทีเมื่อจบลาน ส่งผลที่ค้าง และรับผลลานแรกก่อนเข้าสู่ระบบ */
import { useCallback, useEffect, useRef, useState } from 'react';
import { claimGuestPlay, fetchCourtState, isStale, onQueue } from './api';
import { startCourier, type Courier } from './courier';
import { recordOf, type CourtRecord, type CourtState } from './progress';

const LAB_KEY = 'dhammayatra_court_lab_day_v1';

function readLabDay(): number | null {
  try {
    const n = Number(sessionStorage.getItem(LAB_KEY));
    return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
  } catch {
    return null;
  }
}

/** รวมผลเข้ากับของเดิมแบบเก็บค่าที่ดีที่สุด ผลที่ยังรอส่งจึงไม่หายเมื่อโหลดใหม่ */
function withRecords(state: CourtState, extra: readonly CourtRecord[]): CourtState {
  const all = new Map(state.records.map((r) => [r.levelId, r]));
  let gained = 0;
  for (const r of extra) {
    const old = all.get(r.levelId);
    gained += Math.max(0, r.light - (old?.light ?? 0));
    all.set(r.levelId, {
      levelId: r.levelId,
      light: Math.max(old?.light ?? 0, r.light) as CourtRecord['light'],
      spark: r.spark || (old?.spark ?? false),
      petalsLeft: Math.max(old?.petalsLeft ?? -1, r.petalsLeft),
      side: (old?.side ?? false) || (r.side ?? false),
    });
  }
  return { ...state, records: [...all.values()], togetherLights: state.togetherLights + gained };
}

interface Options {
  /** ผลที่ค้างไปถึงเซิร์ฟเวอร์แล้ว ดวงบุญรวมอาจเปลี่ยน */
  onSynced: () => void;
  /** บัญชีตัวอย่าง (?demo=1) ไม่รับผลลานแรกของเครื่องนี้ */
  demo: boolean;
  /** มีลานหรือหน้าต่างเปิดอยู่: รอให้ปิดก่อนแล้วค่อยโหลดใหม่ */
  busy: boolean;
}

export function useCourt(volunteerId: string | null, { onSynced, demo, busy }: Options) {
  const [held, setHeld] = useState<{ id: string; state: CourtState } | null>(null);
  const [failed, setFailed] = useState(false);
  const [labDay, setLabDay] = useState(readLabDay);
  const heldRef = useRef(held);
  const labRef = useRef(labDay);
  const turn = useRef(0);
  const synced = useRef(onSynced);
  synced.current = onSynced;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  /** มีเหตุให้โหลดใหม่ระหว่างเล่น เก็บไว้ทำตอนออกจากลาน */
  const waiting = useRef(false);
  const loadedAt = useRef(0);

  const put = useCallback((id: string, state: CourtState) => {
    heldRef.current = { id, state };
    setHeld(heldRef.current);
  }, []);

  const load = useCallback(async () => {
    if (!volunteerId) return;
    const mine = ++turn.current;
    setFailed(false);
    try {
      const fresh = await fetchCourtState(volunteerId, labRef.current ?? undefined);
      // มีคำขอที่ใหม่กว่าแล้ว (เปลี่ยนวันในโหมดทดลอง หรือสลับบัญชี)
      if (mine !== turn.current) return;
      loadedAt.current = Date.now();
      const old = heldRef.current?.id === volunteerId ? heldRef.current.state.records : [];
      const ahead = old.filter((r) => {
        const now = recordOf(fresh.records, r.levelId);
        return !now || r.light > now.light || (r.spark && !now.spark) || r.petalsLeft > now.petalsLeft || (r.side && !now.side);
      });
      put(volunteerId, withRecords(fresh, ahead));
    } catch {
      if (mine === turn.current) setFailed(true);
    }
  }, [put, volunteerId]);

  const courier = useRef<Courier | null>(null);
  /** ส่งผลที่ค้างเดี๋ยวนี้ ทำได้แม้มีลานเปิดอยู่ มีแต่การโหลดใหม่ที่ต้องรอให้ปิดลานก่อน */
  const flush = useCallback(() => courier.current?.poke(), []);

  /** ตื่นจากพัก หรือเน็ตกลับมา: ส่งของที่ค้าง โหลดใหม่ และให้แอปอัปเดตดวงบุญกับวันที่ */
  const refresh = useCallback(() => {
    flush();
    if (busyRef.current) {
      waiting.current = true;
      return;
    }
    waiting.current = false;
    void load();
    synced.current();
  }, [flush, load]);

  useEffect(() => {
    if (busy) return;
    if (waiting.current) refresh();
    else flush();
  }, [busy, flush, refresh]);

  useEffect(() => {
    if (!volunteerId) return;
    courier.current = startCourier(volunteerId);
    const off = onQueue((e) => {
      if (e.type !== 'flushed' || e.volunteerId !== volunteerId || e.sent === 0) return;
      if (busyRef.current) waiting.current = true;
      else void load();
      synced.current();
    });
    void load();
    flush();
    if (!demo) {
      void claimGuestPlay(volunteerId).then(async (res) => {
        if (!res) return;
        await load();
        synced.current();
      });
    }
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      if (isStale(loadedAt.current)) refresh();
      else flush();
    };
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) wake();
    };
    window.addEventListener('online', refresh);
    window.addEventListener('pageshow', restored);
    document.addEventListener('visibilitychange', wake);
    return () => {
      turn.current += 1;
      off();
      courier.current?.stop();
      courier.current = null;
      window.removeEventListener('online', refresh);
      window.removeEventListener('pageshow', restored);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [demo, flush, load, refresh, volunteerId]);

  const addRecord = useCallback(
    (record: CourtRecord) => {
      const now = heldRef.current;
      if (now && now.id === volunteerId) put(now.id, withRecords(now.state, [record]));
    },
    [put, volunteerId],
  );

  const pickLabDay = useCallback(
    (day: number) => {
      labRef.current = day;
      setLabDay(day);
      try {
        sessionStorage.setItem(LAB_KEY, String(day));
      } catch {
        /* จำไม่ได้ก็ยังเลือกวันได้ในหน้านี้ */
      }
      void load();
    },
    [load],
  );

  const state = held && held.id === volunteerId ? held.state : null;
  return { state, failed: failed && !state, load, flush, addRecord, labDay, pickLabDay };
}
