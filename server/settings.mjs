/** สวิตช์ที่เจ้าของงานเปิดปิดได้จากหน้าผู้ดูแลโดยไม่ต้อง deploy ค่าตั้งต้นคือเปิด ปิดแล้วไม่ลบอะไร (effect = บอกผู้ดูแลว่าปิดแล้วเกิดอะไร) */
export const SWITCHES = {
  court: {
    name: 'ลานแสง',
    line: 'ลานแสงพักสักครู่ ทีมงานกำลังดูแลให้ ผลที่เดินไว้ยังอยู่ครบ',
    effect: 'เมื่อปิด จะเริ่มลานใหม่ไม่ได้ แต่คนที่กำลังเดินเดินต่อจนจบได้ และผลที่เดินจบแล้วบันทึกครบ แม้เดินตอนไม่มีเน็ตแล้วส่งมาทีหลัง',
  },
  courtShare: {
    name: 'ให้ลานกับเพื่อน',
    line: 'ช่วงนี้พักการให้ลานกับเพื่อนไว้ก่อน ลานที่ให้ไปแล้วยังอยู่ครบ',
    effect: 'เมื่อปิด จะให้ลานใหม่และรับลานจากเพื่อนไม่ได้ แต่ลานที่ให้ไปแล้วและคำอนุโมทนายังอยู่ครบ',
  },
};

/** ค่าที่ตั้งไว้ของทุกสวิตช์ */
export async function loadSwitches(db) {
  const { results } = await db.prepare('SELECT key, value, updated_by, updated_at FROM app_settings').all();
  const saved = new Map(results.map((r) => [r.key, r]));
  return Object.fromEntries(
    Object.entries(SWITCHES).map(([key, { line: defaultLine, effect }]) => {
      const row = saved.get(key);
      const { on = true, line = '' } = row ? JSON.parse(row.value) : {};
      return [key, { on, line, defaultLine, effect, changedBy: row?.updated_by ?? null, changedAt: row?.updated_at ?? null }];
    }),
  );
}

/**
 * สิ่งที่ผู้เล่นเห็น: เปิดอยู่ไหม และข้อความเมื่อปิด ปิดลานแสง = การให้ลานปิดด้วย
 * ลืมรัน migration-admin4.sql = ยังไม่มีใครปิดอะไรได้ จึงถือว่าเปิดทั้งหมด ทั้งแอปต้องไม่ล้มเพราะสวิตช์
 */
export async function loadFeatures(db) {
  let switches;
  try {
    switches = await loadSwitches(db);
  } catch (err) {
    if (!/no such table/i.test(`${err?.message ?? ''} ${err?.cause?.message ?? ''}`)) throw err;
    return { court: { on: true, line: '' }, courtShare: { on: true, line: '' } };
  }
  const { court, courtShare } = switches;
  const shown = (s) => ({ on: s.on, line: s.on ? '' : s.line || s.defaultLine });
  return { court: shown(court), courtShare: shown(court.on ? courtShare : court) };
}
