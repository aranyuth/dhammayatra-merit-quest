-- ลานแสง (V3): ผลที่ดีที่สุดของแต่ละลาน ต่อคน (เพิ่มอย่างเดียว รันซ้ำได้)
CREATE TABLE IF NOT EXISTS court_progress (
  volunteer_id TEXT NOT NULL,
  level_id TEXT NOT NULL,
  light INTEGER NOT NULL DEFAULT 0 CHECK (light BETWEEN 0 AND 3),
  spark INTEGER NOT NULL DEFAULT 0 CHECK (spark IN (0, 1)),
  petals_left INTEGER NOT NULL DEFAULT -1,
  play_json TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (volunteer_id, level_id),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);
