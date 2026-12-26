-- จัดลานให้เพื่อน (V3): ลานที่ผู้เล่นจัดให้คนอื่นเดิน (เพิ่มอย่างเดียว รันซ้ำได้)
-- ซ่อนลานที่ไม่เหมาะ: UPDATE court_shares SET hidden = 1 WHERE id = '...';
CREATE TABLE IF NOT EXISTS court_shares (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  given_on TEXT NOT NULL,
  from_day INTEGER NOT NULL,
  board TEXT NOT NULL,
  petals INTEGER NOT NULL,
  proof_json TEXT NOT NULL,
  walks INTEGER NOT NULL DEFAULT 0,
  sadhus INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (author_id, given_on),
  FOREIGN KEY (author_id) REFERENCES volunteers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_court_shares_pick ON court_shares (hidden, walks, created_at);

-- ลานที่แต่ละคนได้รับไปเดิน: drawn = ได้รับแล้ว, walked = เดินถึงซุ้มแล้ว, skipped = ข้าม
CREATE TABLE IF NOT EXISTS court_share_walks (
  volunteer_id TEXT NOT NULL,
  share_id TEXT NOT NULL,
  drawn_on TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'drawn' CHECK (status IN ('drawn', 'walked', 'skipped')),
  sadhu INTEGER NOT NULL DEFAULT 0 CHECK (sadhu IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (volunteer_id, share_id),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
  FOREIGN KEY (share_id) REFERENCES court_shares(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_court_share_walks_day ON court_share_walks (volunteer_id, drawn_on);
CREATE INDEX IF NOT EXISTS idx_court_share_walks_share ON court_share_walks (share_id, status, sadhu);

-- ใบรับของคนจัด: เก็บแค่ SHA-256 ของรหัสที่เครื่องคนจัดสุ่มเอง ดูยอดของลานได้เมื่อมีใบรับเท่านั้น
-- (รหัสผู้ใช้เห็นได้ในกระดานรายชื่อ ถ้าใช้รหัสผู้ใช้เปิดดูได้ ใครก็รู้ว่าลานไหนใครจัด)
CREATE TABLE IF NOT EXISTS court_share_receipts (
  receipt_hash TEXT PRIMARY KEY,
  share_id TEXT NOT NULL UNIQUE,
  FOREIGN KEY (share_id) REFERENCES court_shares(id) ON DELETE CASCADE
);

-- รอยเดินและดอกไม้ที่ฝากไว้: trail = 30 ช่อง 0/1 เปิดเผยเป็นผลรวมเท่านั้น
CREATE TABLE IF NOT EXISTS court_share_traces (
  share_id TEXT NOT NULL,
  volunteer_id TEXT NOT NULL,
  trail TEXT NOT NULL,
  flower TEXT NOT NULL DEFAULT '' CHECK (flower IN ('', 'marigold', 'lotus', 'jasmine')),
  PRIMARY KEY (share_id, volunteer_id),
  FOREIGN KEY (share_id) REFERENCES court_shares(id) ON DELETE CASCADE,
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);
