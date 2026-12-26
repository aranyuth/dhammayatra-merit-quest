/** ช่องเล็กสุดที่ยังแตะถนัด และที่ว่างรอบลานของ CourtBoard */
const CELL = 48;
const EDGE = 8;
const TRAY = 56;

/** จอแนวนอนแบบโทรศัพท์ (ตรงกับ media query ในตอนท้ายของ screen.css) ที่ลานนี้วางไม่ครบทุกแถว */
export const turnQuery = (rows: number, tray: boolean): string =>
  `(orientation: landscape) and (max-height: ${Math.min(500, rows * CELL + EDGE + (tray ? TRAY : 0) - 1)}px)`;
