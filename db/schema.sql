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
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_test INTEGER NOT NULL DEFAULT 0,
  disabled_at TEXT,
  former_name TEXT,
  former_team TEXT,
  merged_into TEXT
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
  base_points INTEGER, -- แต้มของวันที่จำไว้ก่อนผู้ดูแลเปลี่ยน (ว่าง = ใช้แต้มปัจจุบันของวัน)
  added_by TEXT, -- ผู้ดูแลที่เพิ่มให้ (method = organizer)
  added_by_id INTEGER,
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
  hidden INTEGER NOT NULL DEFAULT 0,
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
  hidden INTEGER NOT NULL DEFAULT 0,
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
  hidden_at TEXT,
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
  hidden_at TEXT,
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

-- โจทย์แถมของลานแสง (V3): มีแถว = คนนี้เคยทำโจทย์แถมของลานนี้ได้ ไม่มีดวงบุญ (เพิ่มอย่างเดียว รันซ้ำได้)
CREATE TABLE IF NOT EXISTS court_side (
  volunteer_id TEXT NOT NULL,
  level_id TEXT NOT NULL,
  play_json TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (volunteer_id, level_id),
  FOREIGN KEY (volunteer_id) REFERENCES volunteers(id) ON DELETE CASCADE
);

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

-- ประกาศถึงผู้เล่นทุกคน เวลาเก็บเป็น ISO UTC / ลบแล้วเก็บแถวไว้ (removed_at)
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body TEXT NOT NULL,
  tone TEXT NOT NULL DEFAULT 'info' CHECK (tone IN ('info', 'important')),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  removed_at TEXT
);

-- ใส่รหัสผู้ดูแลผิดกี่ครั้งต่อที่อยู่เครือข่าย (เก็บเฉพาะ hash) ครบกำหนดแล้วต้องพัก
CREATE TABLE IF NOT EXISTS admin_login_failures (
  address_hash TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  next_at INTEGER NOT NULL DEFAULT 0
);

-- ใส่รหัสเช็กอินผิดกี่ครั้งต่อคน (เวลาเป็นมิลลิวินาที) ครบกำหนดแล้วลองได้ช้าลง
CREATE TABLE IF NOT EXISTS checkin_guesses (
  volunteer_id TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  last_at INTEGER NOT NULL
);

-- index ที่มีครบทุกช่องที่ใช้ (covering) เพื่ออ่านยอดของ 7,500 คนได้โดยไม่ต้องเปิดแถวจริง
CREATE INDEX IF NOT EXISTS idx_volunteers_created ON volunteers (created_at, id);
CREATE INDEX IF NOT EXISTS idx_volunteers_member_code ON volunteers (member_code);
DROP INDEX IF EXISTS idx_checkins_stop;
DROP INDEX IF EXISTS idx_checkins_person;
DROP INDEX IF EXISTS idx_checkins_time;
CREATE INDEX IF NOT EXISTS idx_checkins_by_stop ON daily_checkins (stop_id, volunteer_id, bonus_points, base_points);
CREATE INDEX IF NOT EXISTS idx_checkins_by_person ON daily_checkins (volunteer_id, stop_id, bonus_points, base_points);
CREATE INDEX IF NOT EXISTS idx_checkins_by_time ON daily_checkins (checked_in_at, volunteer_id, stop_id, bonus_points, base_points);
CREATE INDEX IF NOT EXISTS idx_daily_done_mission ON daily_mission_completions (daily_mission_id, volunteer_id);
CREATE INDEX IF NOT EXISTS idx_daily_done_time ON daily_mission_completions (completed_at, volunteer_id, daily_mission_id);
CREATE INDEX IF NOT EXISTS idx_mission_done_time ON mission_completions (completed_at, volunteer_id, mission_id);
CREATE INDEX IF NOT EXISTS idx_joy_posts_time ON joy_posts (created_at, volunteer_id);
CREATE INDEX IF NOT EXISTS idx_joy_posts_person ON joy_posts (volunteer_id);
CREATE INDEX IF NOT EXISTS idx_joy_replies_post ON joy_replies (post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_joy_replies_time ON joy_replies (created_at, volunteer_id);
CREATE INDEX IF NOT EXISTS idx_joy_reactions_time ON joy_reactions (created_at, volunteer_id);
CREATE INDEX IF NOT EXISTS idx_joy_rewards_date ON joy_reward_events (reward_date, volunteer_id, event_key, points);
CREATE INDEX IF NOT EXISTS idx_joy_rewards_person ON joy_reward_events (volunteer_id, points);
CREATE INDEX IF NOT EXISTS idx_minigame_date ON minigame_scores (play_date, volunteer_id);
CREATE INDEX IF NOT EXISTS idx_court_progress_time ON court_progress (updated_at, volunteer_id, light);
CREATE INDEX IF NOT EXISTS idx_court_shares_given ON court_shares (given_on);
CREATE INDEX IF NOT EXISTS idx_court_share_walks_date ON court_share_walks (drawn_on);
CREATE INDEX IF NOT EXISTS idx_admin_audit_target ON admin_audit (target);

-- รูปโปรไฟล์เก็บอยู่ในแถวของสมาชิก รายชื่อและยอดนับจึงอ่านจาก index นี้แทน ไม่ต้องลากรูปมาด้วย
CREATE INDEX IF NOT EXISTS idx_volunteers_people ON volunteers (id, display_name, nickname, team_name, member_code, registration_source, is_test, disabled_at, created_at);
-- บัญชีที่ไม่นับในยอดรวม (มีน้อย)
CREATE INDEX IF NOT EXISTS idx_volunteers_left_out ON volunteers (id, is_test, disabled_at) WHERE is_test = 1 OR disabled_at IS NOT NULL OR registration_source = 'demo_seed';

-- ข้อความอนุโมทนาล่าสุดในหน้าแรก: เก็บเฉพาะแถวที่มีข้อความ ไม่ต้องไล่อ่านทุกภารกิจทุกครั้งที่เปิดแอป
CREATE INDEX IF NOT EXISTS idx_daily_done_notes ON daily_mission_completions (completed_at) WHERE TRIM(reflection_note) <> '';
CREATE INDEX IF NOT EXISTS idx_mission_done_notes ON mission_completions (completed_at) WHERE TRIM(reflection_note) <> '';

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
