-- D1-Compatible Migration: เพิ่มตารางที่เคยสร้างเฉพาะใน server/db.mjs (Joy Board, Mini-Game, Referrals)
-- ใช้รันบน Cloudflare D1 ได้อย่างปลอดภัย (ไม่กระทบข้อมูลเดิม)

CREATE TABLE IF NOT EXISTS joy_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  volunteer_id TEXT NOT NULL,
  activity_title TEXT NOT NULL DEFAULT 'บันทึกความปลื้มประจำวัน',
  content TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS joy_reactions (
  post_id INTEGER NOT NULL,
  volunteer_id TEXT NOT NULL,
  reaction_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (post_id, volunteer_id, reaction_key),
  FOREIGN KEY (post_id) REFERENCES joy_posts(id) ON DELETE CASCADE,
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS joy_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL,
  volunteer_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (post_id) REFERENCES joy_posts(id) ON DELETE CASCADE,
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS joy_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient_volunteer_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  post_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'tag',
  preview_text TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (recipient_volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
  FOREIGN KEY (post_id) REFERENCES joy_posts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS joy_reward_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  volunteer_id TEXT NOT NULL,
  event_key TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 5,
  reward_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (volunteer_id, event_key),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS minigame_scores (
  volunteer_id TEXT NOT NULL,
  play_date TEXT NOT NULL,
  best_score INTEGER NOT NULL DEFAULT 0,
  max_combo INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (volunteer_id, play_date),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS referrals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_id TEXT NOT NULL,
  referred_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  referrer_points INTEGER NOT NULL DEFAULT 30,
  referred_points INTEGER NOT NULL DEFAULT 20,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  rewarded_at TEXT,
  FOREIGN KEY (referrer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
  FOREIGN KEY (referred_id) REFERENCES volunteers(id) ON DELETE CASCADE
);
