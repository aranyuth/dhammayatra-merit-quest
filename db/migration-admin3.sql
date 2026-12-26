-- หน้าผู้ดูแลรอบสอง (V3): ใครเพิ่มเช็กอินให้ แต้มที่ได้แล้วไม่เปลี่ยนตามแต้มใหม่ของวัน จำกัดการเดารหัส วันที่ออกจากข้อความของวัน และซ่อนคนตัวอย่าง
-- ต้องรัน migration-admin2.sql มาก่อน แล้วรันไฟล์นี้บน D1: npx wrangler d1 execute dhammayatra-db --remote --file=./db/migration-admin3.sql
-- รันซ้ำไม่ทำให้ข้อมูลเสีย: ครั้งที่สองจะหยุดที่ ALTER บรรทัดแรก (duplicate column name) โดยยังไม่ทำอะไร ส่วนที่เหลือรันซ้ำได้ทุกคำสั่ง
-- ไม่ลบข้อมูลใด (DROP เฉพาะ index เก่าที่มีตัวใหม่แทน)

ALTER TABLE daily_checkins ADD COLUMN base_points INTEGER;
ALTER TABLE daily_checkins ADD COLUMN added_by TEXT;
ALTER TABLE daily_checkins ADD COLUMN added_by_id INTEGER;
ALTER TABLE admin_login_failures ADD COLUMN next_at INTEGER NOT NULL DEFAULT 0;

-- ใส่รหัสเช็กอินผิดกี่ครั้งต่อคน (เวลาเป็นมิลลิวินาที) ครบกำหนดแล้วลองได้ช้าลง
CREATE TABLE IF NOT EXISTS checkin_guesses (
  volunteer_id TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  last_at INTEGER NOT NULL
);

DROP INDEX IF EXISTS idx_checkins_stop;
DROP INDEX IF EXISTS idx_checkins_person;
DROP INDEX IF EXISTS idx_checkins_time;
CREATE INDEX IF NOT EXISTS idx_checkins_by_stop ON daily_checkins (stop_id, volunteer_id, bonus_points, base_points);
CREATE INDEX IF NOT EXISTS idx_checkins_by_person ON daily_checkins (volunteer_id, stop_id, bonus_points, base_points);
CREATE INDEX IF NOT EXISTS idx_checkins_by_time ON daily_checkins (checked_in_at, volunteer_id, stop_id, bonus_points, base_points);

-- คนตัวอย่างที่มากับระบบ (พี่นก น้องต้น คุณแม่สมใจ): นับเป็นบัญชีทดลอง และซ่อนโพสต์กับคำตอบ ไม่ลบ
UPDATE volunteers SET is_test = 1 WHERE registration_source = 'demo_seed' AND is_test = 0;
UPDATE joy_posts SET hidden_at = datetime('now') WHERE hidden_at IS NULL AND volunteer_id IN (SELECT id FROM volunteers WHERE registration_source = 'demo_seed');
UPDATE joy_replies SET hidden_at = datetime('now') WHERE hidden_at IS NULL AND volunteer_id IN (SELECT id FROM volunteers WHERE registration_source = 'demo_seed');

-- วันที่ที่พิมพ์ไว้หน้าข้อความ ตัดออกเฉพาะที่ตรงกับแบบในไฟล์ตั้งต้นของวันนั้นทุกตัวอักษร ข้อความที่ผู้ดูแลเขียนเองไม่ถูกแตะ
UPDATE route_stops SET landmark_name = substr(landmark_name, length(p.head) + 1)
FROM (SELECT id, 'วัน' || CASE day_number % 7 WHEN 1 THEN 'ศุกร์' WHEN 2 THEN 'เสาร์' WHEN 3 THEN 'อาทิตย์' WHEN 4 THEN 'จันทร์' WHEN 5 THEN 'อังคาร' WHEN 6 THEN 'พุธ' ELSE 'พฤหัสบดี' END
        || ' ' || day_number || ' ม.ค. — ' AS head FROM route_stops) p
WHERE p.id = route_stops.id AND length(landmark_name) > length(p.head) AND substr(landmark_name, 1, length(p.head)) = p.head;

UPDATE route_stops SET description = substr(description, length(p.head) + 1)
FROM (SELECT id, CASE day_number % 7 WHEN 1 THEN 'ศ.' WHEN 2 THEN 'ส.' WHEN 3 THEN 'อา.' WHEN 4 THEN 'จ.' WHEN 5 THEN 'อ.' WHEN 6 THEN 'พ.' ELSE 'พฤ.' END
        || ' ' || day_number || ' ม.ค. 2570 · ' AS head FROM route_stops) p
WHERE p.id = route_stops.id AND length(description) > length(p.head) AND substr(description, 1, length(p.head)) = p.head;

UPDATE route_stops SET story_subtitle = substr(story_subtitle, length(day_number || ' ม.ค. 2570 / ') + 1)
WHERE length(story_subtitle) > length(day_number || ' ม.ค. 2570 / ') AND substr(story_subtitle, 1, length(day_number || ' ม.ค. 2570 / ')) = day_number || ' ม.ค. 2570 / ';

UPDATE route_stops SET story_body = replace(replace(story_body, 'วันศุกร์ที่ 1 มกราคม 2570 ก้าวแรก', 'ก้าวแรก'), 'วันอังคารที่ 19 มกราคม 2570 ร่วม', 'ร่วม')
WHERE day_number IN (1, 19) AND (instr(story_body, 'วันศุกร์ที่ 1 มกราคม 2570 ก้าวแรก') = 1 OR instr(story_body, 'วันอังคารที่ 19 มกราคม 2570 ร่วม') = 1);
UPDATE route_stops SET story_body = replace(story_body, 'ส่งท้ายโครงการในวันที่ 31 มกราคม', 'ส่งท้ายโครงการในวันสุดท้าย') WHERE day_number = 25 AND instr(story_body, 'ส่งท้ายโครงการในวันที่ 31 มกราคม') > 0;
UPDATE route_stops SET description = replace(description, 'ก่อนวันชิตังเม 31 ม.ค.', 'ก่อนวันชิตังเม') WHERE day_number = 30 AND instr(description, 'ก่อนวันชิตังเม 31 ม.ค.') > 0;
