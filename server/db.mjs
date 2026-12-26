import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * สร้าง D1-Compatible Wrapper รอบ Node 24 built-in `node:sqlite`
 * ทำให้โค้ด SQL เดียวกันรันได้ทั้งไฟล์ SQLite ในเครื่อง และ Cloudflare D1 บน Cloud
 */
export function createLocalSqliteAdapter(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    sqlite.exec('PRAGMA journal_mode = WAL;');
  }

  return {
    raw: sqlite,
    exec(sql) {
      sqlite.exec(sql);
    },
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return {
        bind(...params) {
          return {
            async all() {
              return { results: stmt.all(...params) };
            },
            async first() {
              return stmt.get(...params) ?? null;
            },
            async run() {
              const info = stmt.run(...params);
              return {
                success: true,
                meta: {
                  changes: Number(info.changes ?? 0),
                  last_row_id: Number(info.lastInsertRowid ?? 0),
                },
              };
            },
          };
        },
        async all() {
          return { results: stmt.all() };
        },
        async first() {
          return stmt.get() ?? null;
        },
        async run() {
          const info = stmt.run();
          return {
            success: true,
            meta: {
              changes: Number(info.changes ?? 0),
              last_row_id: Number(info.lastInsertRowid ?? 0),
            },
          };
        },
      };
    },
    close() {
      sqlite.close();
    },
  };
}

function ensureColumn(db, tableName, colName, alterSql) {
  const cols = db.raw.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name);
  if (!cols.includes(colName)) {
    db.exec(alterSql);
  }
}

export function initializeDatabase(db, rootDir) {
  const schemaPath = path.join(rootDir, 'db', 'schema.sql');
  const seedPath = path.join(rootDir, 'db', 'seed.sql');
  const seedV2Path = path.join(rootDir, 'db', 'seed-v2-31days.sql');
  const dirSeedPath = path.join(rootDir, 'db', 'seed-directory.sql');
  const teachingsPath = path.join(rootDir, 'db', 'seed-teachings.sql');

  db.exec(fs.readFileSync(schemaPath, 'utf-8'));

  // Safe column migrations for existing local SQLite files (V1 -> V2)
  ensureColumn(db, 'volunteers', 'avatar_url', "ALTER TABLE volunteers ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'volunteers', 'custom_avatar_url', "ALTER TABLE volunteers ADD COLUMN custom_avatar_url TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'volunteers', 'member_code', "ALTER TABLE volunteers ADD COLUMN member_code TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'volunteers', 'member_level', "ALTER TABLE volunteers ADD COLUMN member_level TEXT NOT NULL DEFAULT 'อาสาสมัคร';");
  ensureColumn(db, 'volunteers', 'first_name', "ALTER TABLE volunteers ADD COLUMN first_name TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'volunteers', 'last_name', "ALTER TABLE volunteers ADD COLUMN last_name TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'volunteers', 'nickname', "ALTER TABLE volunteers ADD COLUMN nickname TEXT NOT NULL DEFAULT '';");

  const volCols = db.raw.prepare('PRAGMA table_info(volunteers)').all().map((c) => c.name);
  if (!volCols.includes('registration_source')) {
    db.exec("ALTER TABLE volunteers ADD COLUMN registration_source TEXT NOT NULL DEFAULT 'self_registered';");
    db.exec("UPDATE volunteers SET registration_source = 'demo_seed' WHERE id LIKE 'seed-%';");
    db.exec("UPDATE volunteers SET registration_source = 'vpeace_verified' WHERE member_code <> '' AND id NOT LIKE 'seed-%';");
  }

  ensureColumn(db, 'route_stops', 'daily_code', "ALTER TABLE route_stops ADD COLUMN daily_code TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'route_stops', 'unlock_date', "ALTER TABLE route_stops ADD COLUMN unlock_date TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'route_stops', 'day_type', "ALTER TABLE route_stops ADD COLUMN day_type TEXT NOT NULL DEFAULT 'event';");
  ensureColumn(db, 'route_stops', 'story_title', "ALTER TABLE route_stops ADD COLUMN story_title TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'route_stops', 'story_subtitle', "ALTER TABLE route_stops ADD COLUMN story_subtitle TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'route_stops', 'story_body', "ALTER TABLE route_stops ADD COLUMN story_body TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'route_stops', 'story_image_url', "ALTER TABLE route_stops ADD COLUMN story_image_url TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'route_stops', 'cover_image_url', "ALTER TABLE route_stops ADD COLUMN cover_image_url TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'route_stops', 'day_badge', "ALTER TABLE route_stops ADD COLUMN day_badge TEXT NOT NULL DEFAULT '';");

  ensureColumn(db, 'daily_checkins', 'bonus_photo_url', "ALTER TABLE daily_checkins ADD COLUMN bonus_photo_url TEXT NOT NULL DEFAULT '';");
  ensureColumn(db, 'daily_checkins', 'bonus_points', "ALTER TABLE daily_checkins ADD COLUMN bonus_points INTEGER NOT NULL DEFAULT 0;");

  db.exec(fs.readFileSync(seedPath, 'utf-8'));
  if (fs.existsSync(seedV2Path)) {
    db.exec(fs.readFileSync(seedV2Path, 'utf-8'));
  }
  db.exec(fs.readFileSync(teachingsPath, 'utf-8'));
  db.exec("UPDATE volunteers SET registration_source = 'demo_seed' WHERE id LIKE 'seed-%';");

  if (fs.existsSync(dirSeedPath)) {
    const row = db.raw.prepare('SELECT COUNT(*) AS cnt FROM member_directory').get();
    if (Number(row?.cnt ?? 0) === 0) {
      db.exec(fs.readFileSync(dirSeedPath, 'utf-8'));
    }
  }

  // Joy Board (Community Blessings, Reactions, Replies, @Tag Notifications, Daily +5 Bonus)
  db.exec(`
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
  `);

  try {
    db.raw.prepare("ALTER TABLE joy_posts ADD COLUMN image_url TEXT NOT NULL DEFAULT ''").run();
  } catch {
    // Column already exists
  }

  const joyCount = db.raw.prepare('SELECT COUNT(*) AS cnt FROM joy_posts').get();
  if (Number(joyCount?.cnt ?? 0) === 0) {
    const seedVols = db.raw
      .prepare('SELECT id, display_name FROM volunteers ORDER BY created_at ASC LIMIT 3')
      .all();
    if (seedVols.length > 0) {
      const insertPost = db.raw.prepare(
        'INSERT INTO joy_posts (volunteer_id, activity_title, content, created_at) VALUES (?, ?, ?, ?)',
      );
      const insertReply = db.raw.prepare(
        'INSERT INTO joy_replies (post_id, volunteer_id, content, created_at) VALUES (?, ?, ?, ?)',
      );
      const insertReaction = db.raw.prepare(
        'INSERT OR IGNORE INTO joy_reactions (post_id, volunteer_id, reaction_key) VALUES (?, ?, ?)',
      );

      const v0 = seedVols[0];
      const v1 = seedVols[1] ?? v0;
      const v2 = seedVols[2] ?? v0;

      const p1 = insertPost.run(
        v0.id,
        'จับโทรโข่งพูดเชิญชวน',
        `ตอนแรกเขินมากเลยค่ะ แต่พอได้ลองจับโทรโข่งและส่งยิ้มให้สาธุชน มีคุณยายหันมายิ้มตามและยกมืออนุโมทนา ปลื้มสุดๆ ขอบคุณ @${v1.display_name} ที่คอยเป็นกำลังใจให้นะคะ 🙏`,
        new Date(Date.now() - 12 * 60 * 1000).toISOString(),
      );
      const p2 = insertPost.run(
        v1.id,
        'บริการน้ำดื่มและกลีบดาวรวย',
        'วันนี้แดดอุ่นแต่ทีมเราช่วยกันแจกน้ำดื่มเย็นๆ พร้อมกลีบดาวรวยได้อย่างเป็นระเบียบมาก สุดยอดทีมเวิร์กเลยครับ!',
        new Date(Date.now() - 38 * 60 * 1000).toISOString(),
      );
      insertPost.run(
        v2.id,
        'นั่งสมาธิปรับใจ 5 นาที',
        'นั่งสมาธิก่อนเริ่มจุดรับบุญ 5 นาที ใจนิ่งและยิ้มง่ายขึ้นเยอะเลยครับ ชวนเพื่อนๆ ในทีมลองทำกันนะครับ',
        new Date(Date.now() - 75 * 60 * 1000).toISOString(),
      );

      insertReply.run(
        p1.lastInsertRowid,
        v2.id,
        'เก่งมากเลยครับ อ่านแล้วยิ้มตามเลย! 🙏',
        new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      );

      insertReaction.run(p1.lastInsertRowid, v1.id, 'sadhu');
      insertReaction.run(p1.lastInsertRowid, v2.id, 'sadhu');
      insertReaction.run(p1.lastInsertRowid, v1.id, 'joy');
      insertReaction.run(p2.lastInsertRowid, v0.id, 'sadhu');
      insertReaction.run(p2.lastInsertRowid, v2.id, 'heart');
    }
  }
}
