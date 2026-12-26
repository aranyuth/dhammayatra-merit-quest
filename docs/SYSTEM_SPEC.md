# 🏛️ System Specification — ธรรมยาตรา เควสต์ (Dhammayatra Merit Quest)

## 1. ภาพรวมและปรัชญาการออกแบบ (GameDev + EdTech Synthesis)
ระบบนี้ผสานศาสตร์ **Game Design (`game-feel`, Winding Path, Progression)** เข้ากับ **EdTech Gamification (`QUEST` & `ACCESS`)** เพื่อแก้ปัญหาการติดตามและสร้างแรงจูงใจให้ อสม. ในกิจกรรมธรรมยาตรา:
- **White-Hat Motivation (Octalysis):** เน้นความปลื้ม ความหมายอันยิ่งใหญ่ (Epic Meaning) และการเติบโตร่วมกัน (Co-op Goal) **ไม่มีบทลงโทษหากขาดวัน** (Zero-Punishment Progress)
- **Scaffolding Skill Tree (QUEST):** จัดลำดับภารกิจจากง่าย → กล้าแสดงออก → นำทีม เพื่อให้มือใหม่ก้าวข้ามความเขินอายทีละขั้น (เช่น ยิ้มทักทาย → จับโทรโข่งพูด → เล่าธรรมะหลวงปู่ 5 นาที)
- **Zero-Friction & All-Ages Accessibility (ACCESS):** ใช้งานผ่าน Mobile Web / PWA (พร้อมเชื่อม LINE LIFF), มีปุ่ม **ก+ (Large Text Mode)** สำหรับผู้สูงอายุ, และระบบเสียง/แอนิเมชันที่สร้างด้วย Web Audio API + Canvas ในตัว (ไม่ต้องโหลดไฟล์สื่อหนักๆ)

## 2. สถาปัตยกรรมระบบ (SQLite-First & Cloudflare D1 Compatible)
```text
[Mobile Browser / LINE LIFF (React 19 + Tailwind v4 + Canvas Juice)]
                       │  REST JSON (/api/*)
                       ▼
[Hono Lightweight API Server (server/app.mjs)]
                       │  D1-Compatible SQL Adapter (server/db.mjs)
        ┌──────────────┴──────────────┐
        ▼                             ▼
[Local: Node 24 node:sqlite]   [Cloud: Cloudflare D1 (SQLite)]
(data/dhammayatra.sqlite)      (Free Tier: 5M reads / 100K writes/day)
```

## 3. โครงสร้างฐานข้อมูล (Data-Driven Schema: `db/schema.sql`)
1. `volunteers` — โปรไฟล์ อสม., ทีม/กลุ่ม, การตั้งค่าขนาดอักษร
2. `route_stops` — จุดเช็กพอยต์เส้นทางธรรมยาตรา (7 อนุสรณ์สถานตั้งต้น — เพิ่ม/แก้ใน DB ได้ทันที)
3. `daily_checkins` — ประวัติเช็กอินรายจุด (`UNIQUE(volunteer_id, stop_id)`)
4. `mission_tracks` — 3 สายทักษะ (กัลยาณมิตร, หยุดนิ่ง, ปฏิคมและเส้นทาง)
5. `missions` — ด่านภารกิจแบบลำดับขั้น (`level_order`, `guidance_tip`, `merit_points`, `is_boss`)
6. `mission_completions` — บันทึกการผ่านด่านพร้อม `reflection_note` และ `buddy_name` (`UNIQUE(volunteer_id, mission_id)`)

## 4. API Contracts
- `GET /api/health` — ตรวจสถานะเซิร์ฟเวอร์และ SQLite
- `POST /api/auth/enter` — เข้าสู่ระบบ/สร้างโปรไฟล์อัตโนมัติใน 1 คลิก (`displayName`, `pinCode`, `teamName`, `avatarEmoji`)
- `GET /api/state?volunteerId=<id>` — ดึงสถานะเกมทั้งหมด (ยศ, ดวงบุญ, เส้นทาง, ผังภารกิจพร้อมสถานะ `locked|unlocked|completed`, หลอดประทีปรวมทีม, ฟีดอนุโมทนาล่าสุด)
- `POST /api/checkin` — เช็กอินจุดเส้นทาง (รองรับทั้งกดเลือกจุดและกรอก/สแกน `qrCodeToken`)
- `POST /api/missions/:id/complete` — บันทึกผ่านด่าน (Backend ตรวจเงื่อนไข Prerequisite ระดับก่อนหน้าอย่างเคร่งครัด)
- `GET /api/admin/summary` — สรุปภาพรวมโครงการ รายชื่อ อสม. และรหัส QR ประจำจุด
- `POST /api/admin/missions` — เพิ่มภารกิจใหม่เข้าสายทักษะแบบ Data-Driven
- `GET /api/admin/export.csv` — ส่งออกไฟล์ CSV (UTF-8 BOM) เปิดใน Excel ภาษาไทยได้ทันที

## 5. ระบบยศอาสา (Rank Progression Curve)
| ยศอาสา | ช่วงดวงบุญ | ไอคอน |
| :--- | :--- | :--- |
| ดอกดาวรวยแรกแย้ม | 0 – 99 | 🌼 |
| แสงประทีปอาสา | 100 – 249 | 🏮 |
| ผู้พิทักษ์เส้นทางบุญ | 250 – 449 | 🧭 |
| ขุนพลกัลยาณมิตร | 450 – 699 | 🌟 |
| มหาอาสาธรรมยาตรา | 700+ | 👑 |
