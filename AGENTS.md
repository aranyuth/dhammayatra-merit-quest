# AGENTS.md — กฎกลางสำหรับทำงานร่วมกัน (Gemini <-> Antigravity)

เอกสารนี้เป็นข้อตกลงกลางสำหรับ AI Agent ทุกตัวที่เข้ามาทำงานในโปรเจค **ธรรมยาตรา เควสต์ (Dhammayatra Merit Quest — RBK 4U v2)** เพื่อให้ส่งต่องานกันได้ต่อเนื่อง ไม่เขียนทับกัน และรักษามาตรฐานเดียวกัน

## 1. เริ่มงานทุกครั้งต้องทำอะไร (Session Start Checklist)
1. อ่านไฟล์นี้ (`AGENTS.md`) และสมุดส่งเวรล่าสุด (`HANDOFF.md`)
2. เช็กสถานะโค้ดล่าสุดด้วย `git status` และ `git log -n 5 --oneline`
3. หากต้องการบริบทเชิงลึกของฟีเจอร์ ให้อ้างอิงเอกสารใน `docs/`:
   - `DESIGN.md` — design system (สี ตัวอักษร ขนาด ปุ่ม) แหล่งอ้างอิงเดียวของ UI; งานใหม่ต้องใช้คลาส token เช่น `text-ink`, `bg-rbk-gold` ไม่เขียนเลขสีเอง
   - `PROGRESS.md` — บันทึกความคืบหน้าภาพรวม
   - `docs/SPEC_V2_26DAY_MERIT_QUEST.md` — สเปกหลักเวอร์ชัน V2 (26 วัน / 104 ภารกิจ / 6 แรงค์ / ทัวร์นาเมนต์)
   - `docs/SYSTEM_SPEC.md` — สถาปัตยกรรม, API Contracts และแนวคิดเกม
   - `docs/GLOSSARY.md` & `docs/adr/` — คำศัพท์และเหตุผลการตัดสินใจเชิงสถาปัตยกรรม
   - `เสนอ feature ใหม่โดยน้องนิ/` — ภาพบรีฟและตัวอย่าง UI ต้นแบบ

## 2. โครงสร้างโปรเจคและ Tech Stack
- **Frontend (`src/`):** React 19 + TypeScript + Vite 6 + Tailwind CSS v4 (Mobile-First PWA)
  - คอมโพเนนต์หลักอยู่ใน `src/components/` (`RouteMapView.tsx`, `DailyStopFlowModal.tsx`, `MeritCardView.tsx`, `LeaderboardView.tsx`, `MissionsView.tsx`, `OnboardingView.tsx`, `AdminView.tsx`, `RankEmblem.tsx`)
  - ไฟล์สื่ออยู่ใน `public/` (`public/ranks/`, `public/assets/`, `public/avatars/`, `public/landmarks/`)
- **Backend (`server/`, `functions/`):** Hono API Server (`server/app.mjs`, `server/db.mjs`, `server/ranks.mjs`) ที่รันได้ทั้ง Local (Node SQLite) และ Cloudflare Pages Functions (`functions/api/[[route]].js`)
- **Database (`db/`, `data/`):**
  - ไฟล์ SQL ทั้งหมดอยู่ใน `db/` (`schema.sql`, `migration-*.sql`, `seed*.sql`, `init.mjs`)
  - ฐานข้อมูล Local: `data/dhammayatra.sqlite` (ถูก ignore ใน `.gitignore`)
  - ฐานข้อมูล Production: Cloudflare D1 ชื่อ `dhammayatra-db` (binding `DB` ใน `wrangler.toml`)
- **Tests (`tests/`):** `tests/api.test.mjs` (Node built-in test runner)

## 3. คำสั่งมาตรฐาน
- `npm run dev` — รันระบบพัฒนา (API พอร์ต `3988` + Web พอร์ต `5273` โดย Vite proxy `/api` ไปที่ `http://127.0.0.1:3988`)
- `npm run dev:web` / `npm run dev:api` — รันแยกฝั่ง Frontend / Backend
- `npm test` — รัน Integration Test (`node --test tests/api.test.mjs`)
- `npm run build` — ตรวจ TypeScript และ Build (`tsc --noEmit && vite build`)
- `npm run db:init` — รีเซ็ต/สร้างฐานข้อมูล Local SQLite จากสคริปต์ใน `db/`

## 4. กฎเหล็กของโปรเจค (Non-Negotiable Rules)
1. **D1-Compatible SQLite เสมอ:** ทุกครั้งที่แก้โครงสร้างตารางหรือเพิ่มข้อมูลตั้งต้น ต้องเขียนเป็นไฟล์ SQL ใน `db/` (`schema.sql` / `migration-*.sql` / `seed-*.sql`) เสมอ ห้ามแก้แค่ใน `data/dhammayatra.sqlite` เพราะไฟล์ `.sqlite` ไม่ได้ถูก commit ขึ้น Git และจะไม่ตรงกับ Cloudflare D1
2. **รักษาดีไซน์ RBK 4U v2 และ White-Hat UX:**
   - ใช้ธีม RBK 4U Daylight Sky, ฟอนต์ Kanit, รองรับจอมือถือ 390px โดยไม่ตัดคำ/ไม่ซ้อนทับ, ปุ่มกดขนาดไม่ต่ำกว่า 44pt
   - ยึดหลัก White-Hat Gamification (ไม่มีบทลงโทษหากขาดวัน / Zero-Punishment) และรองรับผู้สูงอายุ (ปุ่มขยายตัวอักษร)
3. **ห้ามแก้ไฟล์พร้อมกัน 2 ฝั่ง (Turn-Based Only):** ทำงานทีละฝั่งจนจบงานย่อยแล้วค่อยส่งไม้ต่อ
4. **ปิด Dev Server ก่อนสลับฝั่ง:** ป้องกันปัญหา SQLite WAL lock (`dhammayatra.sqlite-wal` / `-shm`) และพอร์ตค้าง

## 5. ขั้นตอนส่งไม้ต่อ (Handoff Checklist)
ก่อนจบงานเพื่อส่งต่อให้อีกฝั่ง ต้องทำครบ 3 ข้อ:
1. รัน `npm test` และ `npm run build` ให้ผ่าน (หากรันไม่ได้ให้ระบุเหตุผลไว้ชัดเจนใน `HANDOFF.md`)
2. อัปเดต `HANDOFF.md` ให้เป็นสถานะล่าสุด (ทำอะไรเสร็จ / งานถัดไป / ข้อควรระวัง / ผลเทสและ build)
3. `git commit` งานทั้งหมด (หรือ commit ลง branch ย่อยหากยังไม่จบฟีเจอร์) เพื่อให้ฝั่งถัดไปตรวจ `git diff` / `git log` ได้ชัดเจน
