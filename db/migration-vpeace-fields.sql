-- เพิ่มคอลัมน์ชื่อจริง นามสกุล/ฉายา ชื่อเล่น ให้สอดคล้องกับโครงสร้างระบบ V-PEACE เดิม
ALTER TABLE volunteers ADD COLUMN first_name TEXT NOT NULL DEFAULT '';
ALTER TABLE volunteers ADD COLUMN last_name TEXT NOT NULL DEFAULT '';
ALTER TABLE volunteers ADD COLUMN nickname TEXT NOT NULL DEFAULT '';
