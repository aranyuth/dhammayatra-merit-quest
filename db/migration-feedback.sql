-- แจ้งเรื่อง / เสนอแนะ (V3): เรื่องที่ผู้ใช้แจ้งถึงทีมงาน (เพิ่มอย่างเดียว รันซ้ำได้)
-- receipt_hash: SHA-256 ของใบรับที่เครื่องผู้แจ้งสุ่มเอง ใช้กันส่งซ้ำและใช้เปิดอ่านคำตอบ ตัวใบรับจริงไม่ถูกเก็บ
-- contact_id: มีค่าเฉพาะคนที่ขอให้ติดต่อกลับ ไม่มีค่า = ทีมงานไม่เห็นว่าใครแจ้ง
CREATE TABLE IF NOT EXISTS feedback_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_hash TEXT NOT NULL UNIQUE,
  area TEXT NOT NULL CHECK (area IN ('app', 'activity')),
  kind TEXT NOT NULL CHECK (kind IN ('broken', 'hard', 'wish', 'new', 'improve', 'praise')),
  body TEXT NOT NULL DEFAULT '',
  day_number INTEGER,
  context_json TEXT NOT NULL DEFAULT '',
  contact_id TEXT,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'doing', 'done', 'later')),
  reply TEXT NOT NULL DEFAULT '',
  replied_at TEXT,
  internal_note TEXT NOT NULL DEFAULT '',
  same_as INTEGER,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (contact_id) REFERENCES volunteers(id) ON DELETE SET NULL,
  FOREIGN KEY (same_as) REFERENCES feedback_reports(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_feedback_area ON feedback_reports (area, status, id);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback_reports (status, id);
CREATE INDEX IF NOT EXISTS idx_feedback_same ON feedback_reports (same_as);
CREATE INDEX IF NOT EXISTS idx_feedback_contact ON feedback_reports (contact_id);
CREATE INDEX IF NOT EXISTS idx_feedback_unread ON feedback_reports (id) WHERE read_at IS NULL;

-- จำนวนที่ส่งต่อวัน แยกจากตัวเรื่อง จึงโยงกลับไปหาเรื่องที่ไม่ลงชื่อไม่ได้ (key_hash เปลี่ยนทุกวัน)
CREATE TABLE IF NOT EXISTS feedback_quota (
  day TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key_hash)
);
