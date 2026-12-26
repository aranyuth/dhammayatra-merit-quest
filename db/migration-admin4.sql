-- หน้าผู้ดูแล รอบ 4: ย้อนการนำเข้ารายชื่อครั้งล่าสุด เลิกรวมบัญชีภายใน 24 ชั่วโมง เวอร์ชันของวันและภารกิจ และสวิตช์ลานแสง
-- เพิ่มอย่างเดียว รันซ้ำได้ ต้องรันก่อน deploy โค้ดรอบนี้ (/api/state อ่าน app_settings)

-- การรวมบัญชี: undo_ok เป็น 0 เมื่อคืนให้ตรงของเดิมไม่ได้ ซึ่งผิด CHECK ทั้งธุรกรรมจึงย้อนกลับ
CREATE TABLE IF NOT EXISTS account_merges (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL,
  into_id TEXT NOT NULL,
  from_name TEXT NOT NULL,
  into_name TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  undone_at TEXT,
  undone_by TEXT,
  undo_ok INTEGER NOT NULL DEFAULT 1 CHECK (undo_ok = 1)
);

CREATE INDEX IF NOT EXISTS idx_account_merges_into ON account_merges (into_id, created_at);

-- แถวของสองบัญชีก่อนและหลังรวม (moment = before, after, photo) เก็บเท่าที่ยังเลิกรวมได้
CREATE TABLE IF NOT EXISTS account_merge_data (
  merge_id TEXT NOT NULL,
  moment TEXT NOT NULL,
  part TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (merge_id, moment, part)
);

-- การนำเข้ารายชื่อ V-PEACE และค่าก่อน/หลังของแถวที่เปลี่ยน (เก็บค่าของครั้งล่าสุดครั้งเดียว)
CREATE TABLE IF NOT EXISTS directory_imports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_name TEXT NOT NULL,
  new_count INTEGER NOT NULL,
  changed_count INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  undone_at TEXT
);

CREATE TABLE IF NOT EXISTS directory_import_rows (
  import_id INTEGER NOT NULL,
  part INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (import_id, part)
);

-- ใครแก้ช่องไหนของวันหรือภารกิจเป็นครั้งที่เท่าไร (kind = stop, daily, track) สองคนบันทึกพร้อมกันได้เลขเดียวกันไม่ได้
CREATE TABLE IF NOT EXISTS item_edits (
  kind TEXT NOT NULL,
  item_id INTEGER NOT NULL,
  version INTEGER NOT NULL,
  fields TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (kind, item_id, version)
);

-- ค่าที่เจ้าของงานตั้งจากหน้าผู้ดูแล ไม่มีแถว = ค่าตั้งต้น
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- ใครหยุดประกาศไหนก่อนหมดเวลา เมื่อไร (ISO UTC)
CREATE TABLE IF NOT EXISTS announcement_stops (
  announcement_id INTEGER PRIMARY KEY,
  stopped_by TEXT NOT NULL,
  stopped_at TEXT NOT NULL
);
