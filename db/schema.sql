-- ธรรมยาตรา เควสต์ V2 — SQLite Schema (ใช้ได้ทั้ง Node 24 node:sqlite และ Cloudflare D1)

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

CREATE TABLE IF NOT EXISTS volunteers (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  nickname TEXT NOT NULL DEFAULT '',
  pin_code TEXT NOT NULL,
  team_name TEXT NOT NULL DEFAULT 'กองรักษาบรรยากาศ',
  avatar_emoji TEXT NOT NULL DEFAULT '🌼',
  avatar_url TEXT NOT NULL DEFAULT '',
  custom_avatar_url TEXT NOT NULL DEFAULT '',
  member_code TEXT NOT NULL DEFAULT '',
  member_level TEXT NOT NULL DEFAULT 'อาสาสมัคร',
  registration_source TEXT NOT NULL DEFAULT 'self_registered',
  large_text_mode INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_volunteers_identity
  ON volunteers (display_name, pin_code);

CREATE TABLE IF NOT EXISTS route_stops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day_number INTEGER NOT NULL UNIQUE,
  title TEXT NOT NULL,
  landmark_name TEXT NOT NULL,
  description TEXT NOT NULL,
  qr_code_token TEXT NOT NULL UNIQUE,
  daily_code TEXT NOT NULL DEFAULT '',
  merit_points INTEGER NOT NULL DEFAULT 50,
  x_offset INTEGER NOT NULL DEFAULT 0,
  unlock_date TEXT NOT NULL DEFAULT '',
  day_type TEXT NOT NULL DEFAULT 'event',
  story_title TEXT NOT NULL DEFAULT '',
  story_subtitle TEXT NOT NULL DEFAULT '',
  story_body TEXT NOT NULL DEFAULT '',
  story_image_url TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  day_badge TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS daily_checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  volunteer_id TEXT NOT NULL,
  stop_id INTEGER NOT NULL,
  note TEXT DEFAULT '',
  method TEXT NOT NULL DEFAULT 'tap',
  bonus_photo_url TEXT NOT NULL DEFAULT '',
  bonus_points INTEGER NOT NULL DEFAULT 0,
  checked_in_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(volunteer_id, stop_id),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
  FOREIGN KEY (stop_id) REFERENCES route_stops(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS daily_missions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stop_id INTEGER NOT NULL,
  sort_order INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  guidance_tip TEXT NOT NULL,
  merit_points INTEGER NOT NULL DEFAULT 60,
  is_boss INTEGER NOT NULL DEFAULT 0,
  UNIQUE(stop_id, sort_order),
  FOREIGN KEY (stop_id) REFERENCES route_stops(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS daily_mission_completions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  volunteer_id TEXT NOT NULL,
  daily_mission_id INTEGER NOT NULL,
  reflection_note TEXT NOT NULL DEFAULT '',
  buddy_name TEXT NOT NULL DEFAULT '',
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(volunteer_id, daily_mission_id),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
  FOREIGN KEY (daily_mission_id) REFERENCES daily_missions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS mission_tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  color_token TEXT NOT NULL,
  icon TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS missions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER NOT NULL,
  level_order INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  guidance_tip TEXT NOT NULL,
  merit_points INTEGER NOT NULL DEFAULT 60,
  is_boss INTEGER NOT NULL DEFAULT 0,
  UNIQUE(track_id, level_order),
  FOREIGN KEY (track_id) REFERENCES mission_tracks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS mission_completions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  volunteer_id TEXT NOT NULL,
  mission_id INTEGER NOT NULL,
  reflection_note TEXT NOT NULL DEFAULT '',
  buddy_name TEXT NOT NULL DEFAULT '',
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(volunteer_id, mission_id),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE,
  FOREIGN KEY (mission_id) REFERENCES missions(id) ON DELETE CASCADE
);

-- Joy Board (Community Blessings, Reactions, Replies, @Tag Notifications, Daily +5 Bonus)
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

-- Admin รายคน: เจ้าของงานถือ ADMIN_TOKEN (owner หลัก) และสร้างรหัสให้ผู้ดูแลแต่ละคนได้
-- เก็บเฉพาะ SHA-256 hash ของรหัส (รหัสจริงแสดงครั้งเดียวตอนสร้าง) ถอนสิทธิ์ด้วย revoked_at
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'staff')),
  token_hash TEXT NOT NULL UNIQUE,
  token_hint TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT,
  revoked_at TEXT
);

-- บันทึกว่าใครทำอะไรในหน้า Admin (ส่งออก CSV, สร้างภารกิจ, ลบโพสต์, จัดการผู้ดูแล)
CREATE TABLE IF NOT EXISTS admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit (created_at);

-- คำสอนหลวงปู่ สำหรับแท็บ "สุ่มคำสอน" เนื้อหาอยู่ใน db/seed-teachings.sql
CREATE TABLE IF NOT EXISTS teachings (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  taught_on TEXT NOT NULL DEFAULT ''
);
