-- Migration V2: ขยายระบบเป็น 26 วัน, โฟลว์ 4 ขั้นตอน, เซลฟี่โบนัส, รูปโปรไฟล์อิสระ และภารกิจรายวัน 104 ด่าน

ALTER TABLE volunteers ADD COLUMN custom_avatar_url TEXT NOT NULL DEFAULT '';

ALTER TABLE route_stops ADD COLUMN daily_code TEXT NOT NULL DEFAULT '';
ALTER TABLE route_stops ADD COLUMN unlock_date TEXT NOT NULL DEFAULT '';
ALTER TABLE route_stops ADD COLUMN day_type TEXT NOT NULL DEFAULT 'event';
ALTER TABLE route_stops ADD COLUMN story_title TEXT NOT NULL DEFAULT '';
ALTER TABLE route_stops ADD COLUMN story_subtitle TEXT NOT NULL DEFAULT '';
ALTER TABLE route_stops ADD COLUMN story_body TEXT NOT NULL DEFAULT '';
ALTER TABLE route_stops ADD COLUMN story_image_url TEXT NOT NULL DEFAULT '';
ALTER TABLE route_stops ADD COLUMN cover_image_url TEXT NOT NULL DEFAULT '';

ALTER TABLE daily_checkins ADD COLUMN bonus_photo_url TEXT NOT NULL DEFAULT '';
ALTER TABLE daily_checkins ADD COLUMN bonus_points INTEGER NOT NULL DEFAULT 0;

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
