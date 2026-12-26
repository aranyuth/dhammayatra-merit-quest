-- เพิ่มคอลัมน์แยกแหล่งที่มาของรายชื่อ (ระบบ V-PEACE เดิม vs ลงทะเบียนใหม่)
ALTER TABLE volunteers ADD COLUMN registration_source TEXT NOT NULL DEFAULT 'self_registered';

UPDATE volunteers SET registration_source = 'demo_seed' WHERE id LIKE 'seed-%';
UPDATE volunteers SET registration_source = 'vpeace_verified' WHERE member_code <> '' AND id NOT LIKE 'seed-%';
