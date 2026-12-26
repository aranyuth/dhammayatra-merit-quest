-- หน้าผู้ดูแลชุดใหม่ (V3): บัญชีทดลอง ปิดบัญชี ซ่อนภารกิจและโพสต์ ประกาศ กันเดารหัส และ index ของหน้าสรุป
-- รันบน D1 ครั้งเดียว: npx wrangler d1 execute dhammayatra-db --remote --file=./db/migration-admin2.sql
-- รันซ้ำไม่ทำให้ข้อมูลเสีย: ครั้งที่สองจะหยุดที่ ALTER บรรทัดแรก (duplicate column name) โดยไม่แก้อะไรเลย
-- เพิ่มอย่างเดียว ไม่ลบและไม่แก้ข้อมูลเดิม

ALTER TABLE volunteers ADD COLUMN is_test INTEGER NOT NULL DEFAULT 0;
ALTER TABLE volunteers ADD COLUMN disabled_at TEXT;
ALTER TABLE volunteers ADD COLUMN former_name TEXT;
ALTER TABLE volunteers ADD COLUMN former_team TEXT;
ALTER TABLE volunteers ADD COLUMN merged_into TEXT;
ALTER TABLE daily_missions ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE missions ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE joy_posts ADD COLUMN hidden_at TEXT;
ALTER TABLE joy_replies ADD COLUMN hidden_at TEXT;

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
  window_start INTEGER NOT NULL
);

-- index ที่มีครบทุกช่องที่ใช้ (covering) เพื่ออ่านยอดของ 7,500 คนได้โดยไม่ต้องเปิดแถวจริง
CREATE INDEX IF NOT EXISTS idx_volunteers_created ON volunteers (created_at, id);
CREATE INDEX IF NOT EXISTS idx_volunteers_member_code ON volunteers (member_code);
CREATE INDEX IF NOT EXISTS idx_checkins_stop ON daily_checkins (stop_id, volunteer_id, bonus_points);
CREATE INDEX IF NOT EXISTS idx_checkins_person ON daily_checkins (volunteer_id, stop_id, bonus_points);
CREATE INDEX IF NOT EXISTS idx_checkins_time ON daily_checkins (checked_in_at, volunteer_id, stop_id, bonus_points);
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
