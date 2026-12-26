-- Migration เพิ่มตารางฐานข้อมูลรายชื่อกองรักษาบรรยากาศและคอลัมน์รูปโปรไฟล์
CREATE TABLE IF NOT EXISTS member_directory (
  member_code TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  position TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT 'กองรักษาบรรยากาศ',
  level TEXT NOT NULL DEFAULT 'อาสาสมัคร',
  status TEXT NOT NULL DEFAULT 'other',
  merit_count INTEGER NOT NULL DEFAULT 0,
  photo_path TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_directory_name ON member_directory (full_name);
CREATE INDEX IF NOT EXISTS idx_directory_level ON member_directory (level);
CREATE INDEX IF NOT EXISTS idx_directory_status_merit ON member_directory (status, merit_count DESC);

ALTER TABLE volunteers ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '';
ALTER TABLE volunteers ADD COLUMN member_code TEXT NOT NULL DEFAULT '';
ALTER TABLE volunteers ADD COLUMN member_level TEXT NOT NULL DEFAULT 'อาสาสมัคร';
