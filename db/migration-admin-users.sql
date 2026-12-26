-- D1-Compatible Migration: ระบบรหัส admin รายคน (owner/staff) + audit log
-- รันบน Cloudflare D1: npx wrangler d1 execute dhammayatra-db --remote --file=./db/migration-admin-users.sql
-- ปลอดภัยต่อข้อมูลเดิม (CREATE IF NOT EXISTS)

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
