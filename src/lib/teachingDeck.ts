/**
 * กองคำสอนที่สับไว้: ไม่ซ้ำจนกว่าจะครบทุกบท และจำข้ามวัน เปิดแอปใหม่ก็ไม่เริ่มนับใหม่
 * เก็บแค่เลขบทในเครื่องนี้
 */
const KEY = 'dhammayatra_teaching_deck_v1';

interface Deck {
  /** บทที่ยังไม่ได้เปิด บทถัดไปอยู่ท้าย */
  rest: number[];
  last: number | null;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function read(ids: number[], store: Store): Deck {
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? '') as Deck;
    const known = new Set(ids);
    return { rest: saved.rest.filter((id) => known.has(id)), last: saved.last };
  } catch {
    return { rest: [], last: null };
  }
}

function shuffle(ids: number[]): number[] {
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** หยิบหนึ่งบท คืนบทถัดไปมาด้วยเพื่อโหลดภาพรอไว้ */
export function drawTeaching(ids: number[], store: Store = localStorage): { id: number; next: number } | null {
  if (ids.length === 0) return null;
  const deck = read(ids, store);
  // กองหมดแล้วสับใหม่ บทแรกของกองใหม่ไม่ซ้ำบทที่เพิ่งอ่าน
  const refill = (last: number | null) => {
    const fresh = shuffle(ids);
    return fresh.length > 1 && fresh[fresh.length - 1] === last ? fresh.reverse() : fresh;
  };
  const rest = deck.rest.length > 0 ? deck.rest : refill(deck.last);
  const id = rest.pop()!;
  const left = rest.length > 0 ? rest : refill(id);
  try {
    store.setItem(KEY, JSON.stringify({ rest: left, last: id }));
  } catch {
    // เครื่องไม่ให้เก็บ: ยังสุ่มได้ แค่จำไม่ได้ว่าอ่านบทไหนแล้ว
  }
  return { id, next: left[left.length - 1] };
}
