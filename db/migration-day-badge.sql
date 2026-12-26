-- ป้ายวันพิเศษบนหมุดเส้นทาง (บรีฟน้องนิ ครั้งที่ 3 · 20-12-2569)
--   'monk-welcome' = วันจัดต้อนรับพระ (วันที่ 3, 10, 17, 24) แสดงพระเดินธุดงค์บนหมุด
--   'lantern'      = วันจัดจุดประทีป (วันที่ 5, 12, 31) แสดงโคมจุดไฟบนหมุด
-- รันบน D1 ครั้งเดียว: บรรทัด ALTER จะ error ถ้ารันซ้ำ (คอลัมน์มีแล้ว) ส่วน UPDATE รันซ้ำได้
-- npx wrangler d1 execute dhammayatra-db --remote --file db/migration-day-badge.sql
ALTER TABLE route_stops ADD COLUMN day_badge TEXT NOT NULL DEFAULT '';
UPDATE route_stops SET day_badge = 'monk-welcome' WHERE day_number IN (3, 10, 17, 24);
UPDATE route_stops SET day_badge = 'lantern' WHERE day_number IN (5, 12, 31);
