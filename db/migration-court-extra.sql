-- โจทย์แถมของลานแสง (V3): มีแถว = คนนี้เคยทำโจทย์แถมของลานนี้ได้ ไม่มีดวงบุญ (เพิ่มอย่างเดียว รันซ้ำได้)
CREATE TABLE IF NOT EXISTS court_side (
  volunteer_id TEXT NOT NULL,
  level_id TEXT NOT NULL,
  play_json TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (volunteer_id, level_id),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);
