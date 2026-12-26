/**
 * มินิเกมประจำช่วงเส้นทาง: เปลี่ยนตามวันที่ (ไม่ใช่ตามความคืบหน้าของแต่ละคน)
 * เพื่อให้ทุกคนในอันดับของวันเดียวกันเล่นเกมเดียวกัน
 */
export type MinigameId = 'marigold' | 'lamps';

export interface MinigameHowTo {
  /** ภาพเดียว หรือหลายภาพเรียงกันเป็นกลุ่ม */
  srcs: readonly string[];
  name: string;
  pts: string;
  w: number;
  h: number;
  anim: string;
}

export interface MinigameInfo {
  title: string;
  cardTitle: string;
  readyTitle: string;
  ariaName: string;
  /** คะแนนของแต่ละเกมเทียบกันไม่ได้ จึงจำสถิติในเครื่องแยกกัน */
  bestScoreKey: string;
  doneSrc: string;
  doneW: number;
  doneH: number;
  howTo: readonly [MinigameHowTo, MinigameHowTo];
}

const ASSET = '/assets/game';
export const PETAL_SRC = [1, 2, 3].map((n) => `${ASSET}/petal-marigold-${n}.webp`);
export const LANTERN_SRC = `${ASSET}/lantern-lit.webp`;
/** โคมตั้ง (บรีฟข้อ 7.7) สองภาพซ้อนกันพอดี สัดส่วน 204 × 416 */
export const LAMP_LIT_SRC = `${ASSET}/lamp-stand-lit.webp`;
export const LAMP_UNLIT_SRC = `${ASSET}/lamp-stand-unlit.webp`;

/** เรียงตามวันเริ่ม เกมใช้ต่อไปจนกว่าจะถึงวันเริ่มของเกมถัดไป */
const SCHEDULE: readonly { from: string; id: MinigameId }[] = [{ from: '2027-01-08', id: 'lamps' }];

export function minigameForDate(isoDate: string): MinigameId {
  let current: MinigameId = 'marigold';
  for (const entry of SCHEDULE) {
    if (isoDate >= entry.from) current = entry.id;
  }
  return current;
}

/** วันที่ตามเวลาไทย ใช้เมื่อยังไม่ได้วันที่จากเซิร์ฟเวอร์ */
export function bangkokToday(nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export const MINIGAMES: Record<MinigameId, MinigameInfo> = {
  marigold: {
    title: 'แตะเก็บกลีบดาวเรือง',
    cardTitle: 'เก็บกลีบดาวเรือง',
    readyTitle: 'พร้อมเก็บแสงบุญไหมครับ?',
    ariaName: 'เก็บกลีบดาวเรือง',
    bestScoreKey: 'dhammayatra_minigame_best_v1',
    doneSrc: PETAL_SRC[0],
    doneW: 52,
    doneH: 52,
    howTo: [
      { srcs: [PETAL_SRC[0]], name: 'กลีบดาวเรือง', pts: '+1', w: 52, h: 52, anim: 'animate-gentle-bounce' },
      { srcs: [LANTERN_SRC], name: 'ดวงประทีป', pts: '+3', w: 46, h: 58, anim: 'animate-crown-float' },
    ],
  },
  lamps: {
    title: 'แตะจุดประทีป',
    cardTitle: 'จุดประทีปทั้งลาน',
    readyTitle: 'พร้อมจุดประทีปไหมครับ?',
    ariaName: 'จุดประทีปให้สว่างทั้งลาน',
    bestScoreKey: 'dhammayatra_minigame_best_lamps_v1',
    doneSrc: LAMP_LIT_SRC,
    doneW: 30,
    doneH: 61,
    howTo: [
      { srcs: [LAMP_UNLIT_SRC], name: 'โคมที่มีวงทอง', pts: '+1', w: 30, h: 61, anim: '' },
      { srcs: [LAMP_LIT_SRC, LAMP_LIT_SRC, LAMP_LIT_SRC], name: 'สว่างครบทั้งลาน', pts: '+5', w: 26, h: 53, anim: '' },
    ],
  },
};
