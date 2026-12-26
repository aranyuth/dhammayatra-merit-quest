# PROGRESS — ธรรมยาตรา เควสต์ (Dhammayatra Merit Quest)

- [x] Living Docs: `docs/GLOSSARY.md`, `docs/SYSTEM_SPEC.md`, `docs/SPEC_V2_26DAY_MERIT_QUEST.md`, `docs/adr/0001-sqlite-first-d1-ready.md`, `docs/adr/0002-white-hat-gamification-hybrid-trust.md`
- [x] Data-Driven SQLite Schema & Seed (`db/schema.sql`, `db/seed.sql`, `db/seed-v2-26days.sql`, `db/migration-v2.sql`, `db/init.mjs`) — 26 วัน (รวมวันเตรียมงานและ 7 อนุสรณ์สถาน) + 104 ภารกิจประจำวัน + 10 ภารกิจไต่ระดับ 3 สายทักษะ
- [x] D1-Compatible SQLite API Server (`server/db.mjs`, `server/ranks.mjs`, `server/app.mjs`, `server/index.mjs`, `functions/api/[[route]].js`)
- [x] Mobile-First PWA Game UI (`src/`):
  - 26-Day Winding Pilgrimage Map + Filter Pills + Date-Gating Time Lock (`RouteMapView.tsx`)
  - Per-Day 4-Step Guided Flow (`DailyStopFlowModal.tsx`): Story Card → Check-in (QR/Daily Code + Optional Selfie `+50`) / Off-site Skip → 4 Free-Choice Daily Missions → Daily Celebration Card
  - 6-Tier Rank System (`Bronze`..`Conqueror`) with Fantasy Style D Emblems (`RankEmblem.tsx`) + Custom Profile Photo Upload (`MeritCardView.tsx`)
  - Tournament & Department Leaderboard (`LeaderboardView.tsx`): Daily Best Department, Caller Standing, Top 10 Individuals, Top 5 Departments
- [x] Verification: 8/8 SQLite + API integration tests passed, TypeScript & Vite build green, Self-Sensory Visual Inspection verified across V2 screens (`http://127.0.0.1:3888/?demo=1`) with 0 console/network errors + fixed sticky header truncation on 390px viewport.
- [x] V-PEACE กองรักษาบรรยากาศ Full Directory Sync: 7,577 members in SQLite/D1 (`dhammayatra-db`).
- [x] **RBK 4U v2 Game UI Overhaul & 3D Rank Assets:**
  - Extracted RBK 4U Design System (`taste/yt-RsTyMGqscmk/v1.html`, `v2.html`) + interactive 7-frame Doop Prototype (`https://doop.design/c/Ly2BZRYor0`) audited with `/mobile-app-ui-design`.
  - Generated 8 cohesive 3D daylight enamel game artworks via Nano Banana (`public/ranks/bronze..conqueror.jpg`, `public/assets/rbk-emblem.jpg`, `public/assets/celebration-hero.jpg`).
  - Applied RBK 4U Daylight Sky palette, Kanit display typography, 44pt tap targets, symmetric Bottom Nav, tactile QR Check-in modal, zero-overlap Celebration Step 4, 3×2 6-Tier Rank Grid, and Daylight Tournament Leaderboard across `src/`.
  - Verified: `tsc --noEmit && vite build` green, 8/8 API & SQLite tests passed, Mobile 390×844 Visual QA verified (`0` console errors, `0` broken visible images).
