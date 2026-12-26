/** วันที่ผู้เล่นกด "ฉันจะไปทำข้อนี้" ไว้: เก็บในเครื่องแยกตามคน ทำแล้วหรือยังดูจากภารกิจจริง ไม่มีวันหมดอายุ ไม่ทวง */
const key = (volunteerId: string) => `dhammayatra_court_promises_v1:${volunteerId}`;

export function readPromises(volunteerId: string): number[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key(volunteerId)) ?? '[]');
    return Array.isArray(list) ? list.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 31) : [];
  } catch {
    return [];
  }
}

export function keepPromise(volunteerId: string, day: number): void {
  try {
    localStorage.setItem(key(volunteerId), JSON.stringify([...new Set([...readPromises(volunteerId), day])]));
  } catch {
    /* โหมดส่วนตัว: แค่ไม่มีป้าย "ตั้งใจไว้แล้ว" ครั้งหน้า */
  }
}
