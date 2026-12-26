/**
 * คะแนนสูงสุดที่ทำได้จริงในหนึ่งรอบ (30 วินาที) ของมินิเกมแต่ละเกม ใช้ปฏิเสธคะแนนปลอม
 * ตั้งใจให้เผื่อไว้ทางสูง: คนเล่นจริงต้องไม่ถูกปฏิเสธ
 * คะแนนต่อครั้ง (MiniGameModal.handleHit): แต้มของชิ้นนั้น + 1 เมื่อคอมโบตั้งแต่ 5 (สี่ครั้งแรกไม่ได้ +1)
 */
import { COURT_BONUS, LAMP_COUNT, MAX_CALLING } from '../src/lib/lampCourt.ts';
import { minigameForDate } from '../src/lib/minigames.ts';

const ROUND_MS = 30_000; // GAME_DURATION_SEC ใน MiniGameModal
const COMBO_BONUS = 1;
const HITS_BEFORE_COMBO = 4;

/**
 * MarigoldField: ชิ้นแรกตกทันที ชิ้นต่อไปห่างกัน max(520, 820 - วินาทีที่ผ่านไป * 14) ms
 * เพดาน = เก็บได้ทุกชิ้นที่ตกใน 30 วินาที และทุกชิ้นเป็นชิ้นพิเศษ 3 แต้ม
 */
function marigoldCap() {
  let items = 1;
  let last = 0;
  for (let now = 1; now < ROUND_MS; now += 1) {
    if (now - last >= Math.max(520, 820 - (now / 1000) * 14)) {
      items += 1;
      last = now;
    }
  }
  return items * (3 + COMBO_BONUS) - HITS_BEFORE_COMBO * COMBO_BONUS;
}

/**
 * LampField + lampCourt: เรียกพร้อมกัน MAX_CALLING ดวง สุ่มตำแหน่ง ดวงละ 1 แต้ม ครบ LAMP_COUNT ดวงได้ COURT_BONUS
 * แล้วพักฉลอง CELEBRATE_MS ก่อนเริ่มลานใหม่
 * เพดาน = ตอบสนองทุกคู่ใน 200 ms (เร็วกว่าเวลาตอบสนองทั่วไปของคนต่อภาพ) ไม่พลาดเลยทั้งรอบ
 */
function lampsCap() {
  const REACT_MS = 200;
  const CELEBRATE_MS = 1100; // LampField
  const lightingMs = (LAMP_COUNT / MAX_CALLING) * REACT_MS;
  const courtMs = lightingMs + CELEBRATE_MS;
  const fullCourts = Math.floor(ROUND_MS / courtMs);
  const restMs = Math.min(lightingMs, ROUND_MS - fullCourts * courtMs);
  const lastLamps = Math.floor(restMs / REACT_MS) * MAX_CALLING;
  const courts = fullCourts + (lastLamps === LAMP_COUNT ? 1 : 0);
  const hits = fullCourts * LAMP_COUNT + lastLamps;
  return hits * (1 + COMBO_BONUS) - HITS_BEFORE_COMBO * COMBO_BONUS + courts * COURT_BONUS;
}

export const MINIGAME_SCORE_CAPS = { marigold: marigoldCap(), lamps: lampsCap() };

/** เกมเปลี่ยนตามวันที่ ทุกคนในวันเดียวกันเล่นเกมเดียวกัน */
export const minigameScoreCap = (isoDate) => MINIGAME_SCORE_CAPS[minigameForDate(isoDate)];
