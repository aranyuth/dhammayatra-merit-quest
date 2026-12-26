# Feature Specification: ธรรมยาตรา เควสต์ V2 — เส้นทาง 26 วัน, โฟลว์ 4 ขั้นตอนรายวัน, แรงค์ 6 ระดับ และทัวร์นาเมนต์

> **Status:** Draft Specification (Synthesized from Ni's Feature Proposal)  
> **Target Triage Label:** `ready-for-agent`

---

## Problem Statement

ในเวอร์ชันปัจจุบัน เส้นทางธรรมยาตราครอบคลุมเพียง 7 อนุสรณ์สถานหลัก และแยกหน้าภารกิจออกจากจุดเช็กอินรายวัน ทำให้เกิดช่องว่างสำคัญในการใช้งานจริงตลอดโครงการ:

1. **ผู้เข้าร่วมไม่ได้รับประสบการณ์ต่อเนื่องตลอดช่วงจัดงานและวันเตรียมงาน:** อาสาสมัคร (อสม.) ที่มาช่วยเตรียมงาน (เช่น วันต้อนรับพระ, วันจุดประทีป, วันตักบาตร) ไม่มีจุดเช็กอินและภาพประกอบประจำวันเหล่านั้น ทำให้ขาดความรู้สึกมีส่วนร่วมในช่วงเตรียมงาน
2. **ผู้ที่ไม่ได้ลงพื้นที่หน้างานในบางวันไม่สามารถเก็บคะแนนประจำวันได้:** กิจกรรมและภารกิจยังไม่ได้ผูกเข้ากับแต่ละวัน/สถานที่อย่างชัดเจน ทำให้อาสาสมัครที่ติดภารกิจไม่สามารถร่วมสะสมบุญและเก็บแต้มในวันที่ไม่ได้ไปร่วมงาน
3. **ขาดเรื่องราวเชิงลึกและโมเมนต์ปิดท้ายในแต่ละจุด:** การเช็กอินยังเป็นเพียงการกดรับแต้มสั้นๆ ขาดหน้าเล่าประวัติความสำคัญของสถานที่ก่อนเช็กอิน ขาดช่องทางแนบรูปถ่ายความประทับใจ ณ สถานที่ และขาดการ์ดเฉลิมฉลองสรุปคะแนนรวมของวันนั้น
4. **ข้อจำกัดด้านตัวตน แรงจูงใจ และความภาคภูมิใจระยะยาว:** อาสาสมัครไม่สามารถเปลี่ยนรูปโปรไฟล์บนการ์ดความปลื้มเป็นรูปส่วนตัวที่นอกเหนือจากรูปในระบบทำเนียบ V-PEACE ได้, ระบบยศยังไม่มีกรอบรูปและตราเกียรติยศที่เปลี่ยนตามระดับความสำเร็จแบบชัดเจน, และยังไม่มีหน้าทัวร์นาเมนต์สำหรับติดตามอันดับของตนเองและแผนกในรูปแบบการแข่งขันเชิงบวก

---

## Solution

ยกระดับระบบ **ธรรมยาตรา เควสต์** ให้เป็น **ประสบการณ์รายวัน 26 วัน (รวมวันเตรียมงานและวันงานจริง)** ที่ผสานประวัติสถานที่ การเช็กอิน การทำภารกิจ และการเฉลิมฉลองไว้ใน **4-Step Daily Stop Flow** เดียวกัน พร้อมระบบ **6-Tier Rank Emblems**, **Custom Profile Avatar**, และ **Tournament Leaderboard**:

1. **แผนที่เส้นทาง 26 วันแบบ Time-Gated:** ขยาย `RouteStop` จาก 7 จุด เป็น **26 วัน** พร้อมรูปภาพเฉพาะของแต่ละวัน โดยวันที่ยังไม่ถึงกำหนดปฏิทินจริงจะถูกล็อกไม่ให้เช็กอินหรือส่งภารกิจล่วงหน้า
2. **โฟลว์ 4 ขั้นตอนเมื่อกดเข้าแต่ละจุด (4-Step Daily Stop Flow):**
   - **หน้าที่ 1 (ประวัติและความสำคัญสถานที่):** แสดงรูปหลวงปู่ ประวัติ และความสำคัญของสถานที่นั้นให้อ่านแล้วกดถัดไป
   - **หน้าที่ 2 (เช็กอิน & แนบรูปเซลฟี่รับโบนัส):** เช็กอินด้วยการสแกน QR Code หรือกรอกโค้ดประจำวัน พร้อมตัวเลือกถ่าย/แนบรูปตัวเอง ณ สถานที่เพื่อรับ **+50 คะแนนพิเศษ** (ไม่บังคับแนบรูป) และมีปุ่ม **"ข้ามไปทำภารกิจ"** สำหรับอาสาสมัครที่ไม่ได้ลงพื้นที่วันนั้น
   - **หน้าที่ 3 (ภารกิจประจำวัน 4 อย่าง):** มี 4 ภารกิจเฉพาะของวันนั้น (รวม `26 × 4 = 104 missions`) ให้เลือกทำอย่างอิสระโดยไม่ต้องเรียงลำดับ พร้อมเขียน `ReflectionNote` (บันทึกความปลื้ม) หลังทำเสร็จ
   - **หน้าที่ 4 (การ์ดเฉลิมฉลองจบวัน):** แสดงการ์ดสรุปคะแนนรวมที่ได้ในวันนั้น (เช็กอิน + โบนัสรูป + ภารกิจ) และคะแนนสะสมทั้งทริป
3. **ยกระดับการ์ดความปลื้มและระบบยศ 6 ระดับ:** รองรับการอัปโหลด/เปลี่ยนรูปโปรไฟล์อิสระโดยไม่กระทบทำเนียบ V-PEACE, ใช้แรงค์ 6 ระดับ (`Bronze` ถึง `Conqueror`) พร้อมกรอบรูปและตราเกียรติยศ **Style D (Fantasy)** ที่เปลี่ยนตามยศ, และปรับข้อความแสดงพลังบุญรวมทีมให้สะท้อนเป้าหมายร่วมกันอย่างชัดเจน
4. **หน้าทัวร์นาเมนต์และผลการแข่งขัน:** แสดง **Top 10 บุคคล** (พร้อมป้ายยศและอันดับปัจจุบันของตนเอง), **Top 5 แผนก**, และ **แผนกคะแนนสูงสุดประจำวัน** เพื่อกระตุ้นความสนุกและความสามัคคีภายในกอง

---

## User Stories

1. As a Volunteer, I want to see all 26 days on the trail map including preparation days (such as welcoming monks, lighting lanterns, and alms-giving), so that every day I contribute feels recognized in the quest.
2. As a Volunteer, I want each of the 26 stops to display an illustration or photo matching that specific day's activity, so that the trail feels alive and visually distinct from start to finish.
3. As a Volunteer, I want future days that have not yet arrived on the real calendar to be visually locked, so that participants cannot check in or farm missions ahead of the actual event schedule.
4. As a Volunteer, I want to preview what a locked future day's missions look like (read-only) before the date arrives, so that I can prepare myself in advance without being able to submit them early.
5. As a Volunteer, I want tapping an unlocked day to open a guided 4-step experience starting with the story and significance of that place or Luang Pu, so that I understand the spiritual meaning before participating.
6. As a Volunteer, I want to read the historical story card cleanly and tap "Next" to proceed to check-in, so that the flow feels calm, uncluttered, and easy for volunteers of all ages.
7. As an on-site Volunteer, I want to check in on Step 2 by scanning a QR code or entering a daily code, so that my physical attendance at the venue is verified smoothly.
8. As an on-site Volunteer, I want the option to take or upload a selfie at the venue right after checking in to earn +50 bonus points, so that I am rewarded for capturing meaningful memories on site.
9. As an on-site Volunteer, I want to continue to missions even if I choose not to upload a selfie after checking in, so that photo upload never blocks my progress.
10. As an off-site Volunteer who could not attend in person on a given day, I want a "Skip to Missions" button on the check-in screen, so that I can still complete that day's missions and earn merit points remotely.
11. As a Volunteer, I want each of the 26 days to offer 4 distinct daily missions with different point values, so that I have clear, varied goals tailored to each day's context.
12. As a Volunteer, I want to choose any of the 4 daily missions in any order (or complete all 4) without strict sequential locking, so that I can do the missions that best fit my real-world role that day.
13. As a Volunteer, I want to write a short ReflectionNote after completing each daily mission, so that I preserve what made me joyful and proud just like the existing experience.
14. As a Volunteer, I want to see a daily celebration card on Step 4 showing my total points earned today and my cumulative trip points immediately after finishing, so that I get an uplifting sense of closure for the day.
15. As a Volunteer, I want to upload or choose my own custom profile picture independent of the V-PEACE directory photo, so that my MeritCard and celebration card feel personal and flattering.
16. As a Volunteer, I want my MeritCard to display my rank across 6 tiers (Bronze, Silver, Gold, Platinum, Diamond, Conqueror) with a matching Fantasy-style emblem and dynamic avatar frame, so that leveling up feels visibly prestigious.
17. As a Volunteer, I want my MeritCard mission counter to reflect progress out of the full 104 missions (26 days x 4 missions), so that my long-term completion progress is accurate.
18. As a Volunteer, I want the MeritCard to show clear merit point labels (supporting "ดวงบุญ" / Merit Points) and updated team co-op wording, so that the card feels both spiritually meaningful and modern when shared to LINE.
19. As a Volunteer, I want to view a Tournament Leaderboard showing the Top 10 individuals in the corps and my own current standing, so that I know where I stand and feel motivated to climb the ranks.
20. As a Volunteer, I want to see the Top 5 departments (แผนก) by cumulative score and the daily top-scoring department highlight, so that my team can rally together to win daily and overall honors.
21. As an Organizer, I want to configure the 26 daily stops, unlock dates, historical story content, QR/daily codes, and 4 daily missions per day through data-driven records, so that content updates require no code redeployment.
22. As an Organizer, I want to view daily and cumulative volunteer/department standings and export completion, reflection, and check-in records (including optional selfie metadata), so that I can announce daily winners and evaluate the 26-day campaign effortlessly.

---

## Implementation Decisions

### 1. Data-Driven 26-Day Schedule & Time-Gating (`route_stops` & `daily_missions`)
- **26-Day Configuration & Unlock Dates:** Extend the stop model so each `RouteStop` represents one of the 26 scheduled days (including preparation days and event days) with `unlock_date` (ISO date `YYYY-MM-DD` evaluated against `Asia/Bangkok` timezone), `day_type` (`prep` | `event`), `story_title`, `story_subtitle`, `story_body`, `story_image_url`, and `cover_image_url`.
- **Time-Lock Rule:** A day stop is `locked` when the current Bangkok calendar date is earlier than `unlock_date`. Attempting to check in or complete a mission on a date-locked day must be rejected at the API boundary (`403 Forbidden`), while read-only preview of the day's story and mission list may be exposed in state with `status: 'locked'`.
- **Trip Span Single Source of Truth:** Standardize the active schedule length at **26 days** (`104` daily missions total) as a configurable trip setting rather than hardcoding 26 or 31 in UI copy, preventing mismatches across the trail map, MeritCard, and Tournament header.

### 2. Per-Day 4-Step Flow & Daily Mission Model
- **Unified 4-Step Flow (`DailyStopFlow`):** Selecting an unlocked day opens a 4-step stepper (`1/4` ประวัติและความสำคัญ → `2/4` เช็กอินและแนบรูป → `3/4` ภารกิจประจำวัน 4 อย่าง → `4/4` การ์ดเฉลิมฉลองวันนี้).
- **Optional Check-in & Selfie Bonus (`daily_checkins`):**
  - Check-in supports `qr` scan or `daily_code` text verification and persists `bonus_photo_url` (or stored asset key) and `bonus_points` (`+50` when a selfie/venue photo is attached after a verified check-in, `0` otherwise).
  - Skipping check-in via *"ข้ามไปทำภารกิจ"* does **not** record a check-in or award check-in/selfie points; it simply transitions the user directly to Step `3/4` so off-site volunteers can complete missions on unlocked days.
  - Photo upload is bound to the authenticated check-in record (`UNIQUE(volunteer_id, stop_id)`) so bonus points cannot be claimed twice for the same day.
- **Per-Day Missions (`missions` linked to `stop_id`):**
  - Support 4 missions per `RouteStop` (`26 × 4 = 104` total), each with distinct `merit_points` and `is_boss` flag.
  - **Non-Sequential Daily Unlocking:** Within a day's 4 missions, all 4 missions unlock immediately once the day's `unlock_date` has arrived (no sequential `level_order` lock inside a day), allowing volunteers to pick any subset or all 4 missions. Completion still requires a `ReflectionNote` and enforces `UNIQUE(volunteer_id, mission_id)` to prevent duplicate point awards.
  - Note on existing Skill Tracks: Preserve backward compatibility with existing `mission_tracks` data or migrate daily missions under a unified mission completion ledger so existing points remain intact.

### 3. Custom Profile Avatar & 6-Tier Rank Progression (`ranks` & `volunteers`)
- **Decoupled Custom Avatar:** Add a dedicated `custom_avatar_url` field on `volunteers` that takes display precedence over the V-PEACE `avatar_url` from `member_directory`, ensuring user-uploaded photos never mutate or overwrite directory sync records.
- **6-Tier Rank Curve (`Style D: Fantasy` — Recalibrated for 26-Day Economy):**
  - Replace the V1 5-tier curve (which capped at `700` points for a 7-stop prototype) with a 6-tier curve calibrated against the 26-day faucet budget (`max 490 pts/day`, `12,740 pts` theoretical trip ceiling):
    - `Bronze` (`0 – 499`): Day 1 onboarding hook
    - `Silver` (`500 – 1,499`): Days 2–4 early momentum
    - `Gold` (`1,500 – 2,999`): Week 1–2 steady progression
    - `Platinum` (`3,000 – 4,999`): Mid-campaign dedication
    - `Diamond` (`5,000 – 7,499`): High-consistency achievement (reachable even by active off-site volunteers)
    - `Conqueror — ผู้พิชิต` (`7,500+`): ~59% of theoretical trip ceiling, rewarding sustained 26-day participation without requiring 100% attendance
  - Each tier returns canonical metadata (`tierKey`, `titleTh`, `titleEn`, `minPoints`, `nextAt`, `frameStyle`, `emblemAssetKey`) using **Style D (Fantasy)** emblems as the default asset set.
- **Multi-Stage Co-op Lamp Goal:** Scale the team Co-op target beyond V1's `1,500` ceiling into progressive community milestones (e.g., `15,000` → `50,000` → `150,000`) so the shared progress bar stays meaningful throughout all 26 days.
- **MeritCard & Daily Celebration Card:**
  - MeritCard displays the user's `custom_avatar_url` (fallback to V-PEACE photo or emoji), rank-matched frame and emblem, total points (with configurable/bilingual label supporting *"ดวงบุญ"* / `Merit Points`), completed trail stops (`X/26`), completed missions (`X/104`), and updated team co-op banner copy (*"พลังแต้มสั่งสมรวมทีมน้อมบูชาธรรมพระผู้ปราบมาร"*).
  - Daily Celebration Card (Step `4/4`) computes `todayPoints` (sum of today's check-in + selfie bonus + mission completions on that day/date) alongside `totalTripPoints`.

### 3.1 Live-Ops Cadence & Game Feel Juice Matrix
- **Live-Ops Zero-Punishment Catch-Up:** Days with `unlock_date <= currentBangkokDate` remain open for completion (no missed-day penalty or streak wipe), while `unlock_date > currentBangkokDate` stays locked to prevent advance farming.
- **3-Tier Game Feel ("Juice") Spec:** Keep all visual/audio juice transient, eased (`back-out` pop for reveals, `ease-out` for settle), non-blocking to input, and respectful of reduced-motion accessibility:
  - `Small` (Navigation / Stepper `1->2`): Tactile button press scale + soft pentatonic tick.
  - `Medium` (QR Check-in Stamp / Selfie `+50` / Mission Complete): Ascending harmonic chime + floating `+points` pop + mini marigold petal burst.
  - `Large` (Step 4 Daily Celebration Card / Rank-Up Promotion): Triumph chord + full marigold petal burst + badge squash-and-stretch overshoot pop.

### 4. Tournament & Department Leaderboard (`GET /api/leaderboard`)
- **Dedicated Leaderboard Read Model:** Compute leaderboard standings from `daily_checkins` (including `bonus_points`) and `mission_completions` joined with `volunteers`:
  - **Daily Best Department:** Department (`team_name`) with the highest sum of points earned on the current Bangkok calendar day (`todayPoints`).
  - **Top 10 Individuals:** Top 10 volunteers ordered by cumulative trip points descending, each annotated with rank tier (`Bronze`..`Conqueror`), plus `currentUserRank` (the requesting volunteer's rank position and score even if outside Top 10).
  - **Top 5 Departments:** Top 5 departments ordered by cumulative sum of points of volunteers belonging to each department.
- **Navigation Placement & White-Hat Alignment:** Add Leaderboard as a dedicated bottom-navigation tab (placed as the last primary user tab before Admin, or accessible directly from the home banner) while retaining the Co-op Team Progress bar and zero-punishment policy (no streak penalties for missed days).

### 5. Prototype State & Schema Shape Decisions
*(Synthesized from the proposed UI mockups and existing SQLite/D1 architecture)*

```text
StopState = 'locked' | 'unlocked' | 'checked_in' | 'completed'
DailyStep = 1 (Story) | 2 (Checkin + Optional Selfie) | 3 (4 Daily Missions) | 4 (Daily Celebration)

RouteStop extensions:
  unlock_date, day_type ('prep' | 'event'),
  story_title, story_body, story_image_url, cover_image_url

DailyCheckin extensions:
  bonus_photo_url, bonus_points (0 or 50), method ('qr' | 'daily_code' | 'tap')

Volunteer extensions:
  custom_avatar_url
```

---

## Testing Decisions

- **Testing Philosophy:** Test exclusively through public HTTP/state seams and rendered external behavior rather than internal React state or SQL query internals. Every behavioral rule (date-locking, off-site mission skip, optional selfie bonus idempotency, 6-tier rank computation, and tournament aggregation) must be verified by asserting API responses and state transitions.
- **Primary Test Seam:**
  - **Backend API & In-Memory SQLite Seam (existing highest seam):** Exercise the Hono app request interface against an initialized in-memory SQLite database with deterministic clock injection (`nowDate`) for `Asia/Bangkok` date-gating tests. This covers all new/updated endpoints (`/api/state`, `/api/checkin`, `/api/checkin/photo`, `/api/missions/:id/complete`, `/api/profile/avatar`, `/api/leaderboard`).
  - **Pure Rank Calculation Module:** Verify `computeRank(points)` boundary transitions across all 6 tiers (`Bronze` through `Conqueror`).
- **Key External Behaviors to Assert:**
  1. Accessing or submitting check-in/missions on a stop whose `unlock_date` is in the future returns `403` and keeps points unchanged.
  2. Completing any of the 4 missions on an unlocked day succeeds in any order (`Lv.4` before `Lv.1` is allowed), even when the user skipped Step 2 check-in.
  3. Attaching a selfie after check-in awards `+50` bonus points exactly once per `stop_id`; re-uploading does not double-count points.
  4. Updating `custom_avatar_url` changes the volunteer's returned avatar without modifying `member_directory`.
  5. `/api/leaderboard` accurately ranks Top 10 individuals, returns the caller's exact rank when outside Top 10, ranks Top 5 departments cumulatively, and isolates daily top department scores to the current day.
- **Prior Art:** Follow the pattern established in the existing API test suite (`node:test` + `node:assert/strict` with `createLocalSqliteAdapter(':memory:')` and `app.request(...)`).

---

## Out of Scope

- **Automated AI Verification of Selfie Photos:** Selfies uploaded at check-in use hybrid trust / organizer audit rather than running computer-vision temple detection.
- **Real-Time Push Notifications / LINE OA Messaging:** Automated daily LINE push reminders for newly unlocked days are outside this phase.
- **Authoring Final Content for All 26 Days:** Writing the exact historical copy, photos, and 104 daily mission prompts is a content task (Ni offered to draft the 26-day mission copy once the spec is approved).
- **Automated Daily Winner Prize Payouts:** The leaderboard displays daily and cumulative standings for organizers to announce; automated reward distribution is not included.

---

## Further Notes

### Decisions Confirmed vs. Open Questions for Review
1. **Sequential vs. Free-Choice Daily Missions:** This spec adopts **free-choice within each unlocked day** (per Ni's primary proposal) while requiring a `ReflectionNote` per mission. If organizers decide to enforce sequential unlocking (`1 -> 2 -> 3 -> 4`) within a day instead, that can be toggled via a single per-mission/track validation rule.
2. **26 Days vs. 31 Days:** The trail/mission spec uses **26 days (`104 missions`)** while the Tournament UI mockup showed `31 วัน`. Implementing `totalDays` as a data-driven trip setting resolves this cleanly once the exact calendar dates are finalized.
3. **Leaderboard Tab Position:** Ni asked whether the Tournament screen should be the **first tab** or **last tab**. This spec recommends placing it as the **last user tab** (keeping the 26-day Trail Map as the calm, welcoming entry screen per ACCESS/White-Hat principles), which is trivial to reorder in the navigation bar.
4. **Rank Visual Assets:** Style **D (Fantasy)** is selected as default per Ni's feedback, with individual emblem images needing clean extraction/slicing before frontend integration.
5. **Issue Tracker Notice:** No remote GitHub/Linear issue tracker is configured in this workspace (`/setup-matt-pocock-skills` has not been run for an external tracker), so this spec has been saved locally in the repository's `docs` folder for review and ticket breakdown.
