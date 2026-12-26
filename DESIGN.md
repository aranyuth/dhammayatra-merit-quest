---
version: alpha
name: RBK 4U Daylight Sky
description: ธีมเกมโทนสว่างของ ธรรมยาตรา เควสต์ (RBK 4U v2) — ฟ้ากลางวัน ทอง และเส้นหมึกหนาแบบเกมมือถือ สำหรับอาสาสมัครทุกวัยรวมถึงผู้สูงอายุ
colors:
  primary: "#172033"
  ink: "#172033"
  ink-soft: "#525D73"
  ground: "#F8F9FC"
  ground-sky: "#F0F7FF"
  surface: "#FFFFFF"
  line: "#CBD5E1"
  rbk-sky: "#11A2FC"
  rbk-sky-deep: "#0284C7"
  rbk-sky-soft: "#E0F2FE"
  rbk-navy: "#2B3BBA"
  rbk-gold: "#FCBD1E"
  rbk-gold-soft: "#FFFBEB"
  rbk-jade: "#10B981"
  rbk-jade-deep: "#059669"
  rbk-jade-soft: "#ECFDF5"
  rbk-jade-ink: "#047857"
  rbk-crimson: "#E42422"
  rbk-crimson-bar: "#C50E44"
  on-dark: "#FFFFFF"
  court-ground: "#0E1430"
  court-surface: "#172044"
  court-surface-high: "#223061"
  court-line: "#33407A"
  court-ink: "#F4EEDC"
  court-ink-soft: "#AEB6D6"
  court-flame: "#FFB347"
  court-flame-soft: "#FFD58A"
  court-spark: "#A8F5DC"
  court-petal: "#FF9D2E"
  court-lotus: "#F39AC0"
  court-friend: "#7FE0B8"
  court-stop: "#FFC9B8"
typography:
  display-lg:
    fontFamily: Kanit
    fontSize: 30px
    fontWeight: 800
    lineHeight: 1.15
  display-md:
    fontFamily: Kanit
    fontSize: 20px
    fontWeight: 800
    lineHeight: 1.25
  body-md:
    fontFamily: Noto Sans Thai
    fontSize: 16px
    fontWeight: 500
    lineHeight: 1.6
  body-sm:
    fontFamily: Noto Sans Thai
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.5
  label-sm:
    fontFamily: Noto Sans Thai
    fontSize: 12px
    fontWeight: 800
    lineHeight: 1.4
  number-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 800
    lineHeight: 1.2
    fontFeature: '"tnum" 1'
rounded:
  sm: 8px
  md: 14px
  lg: 20px
  xl: 24px
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  tap-min: 44px
components:
  button-primary:
    backgroundColor: "{colors.rbk-gold}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: 44px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: 44px
  button-sky:
    backgroundColor: "{colors.rbk-sky}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: 44px
  button-jade:
    backgroundColor: "{colors.rbk-jade}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: 44px
  card-hero:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
  card-soft:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.lg}"
  pill-selected:
    backgroundColor: "{colors.rbk-navy}"
    textColor: "{colors.on-dark}"
    rounded: "{rounded.full}"
  badge-success:
    backgroundColor: "{colors.rbk-jade-soft}"
    textColor: "{colors.rbk-jade-ink}"
    rounded: "{rounded.full}"
  button-danger:
    backgroundColor: "{colors.rbk-crimson-bar}"
    textColor: "{colors.on-dark}"
    rounded: "{rounded.md}"
    height: 44px
  error-text:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.rbk-crimson}"
  chip-sky-selected:
    backgroundColor: "{colors.rbk-sky}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
  chip-sky-soft:
    backgroundColor: "{colors.rbk-sky-soft}"
    textColor: "{colors.rbk-navy}"
    rounded: "{rounded.full}"
  highlight-gold:
    backgroundColor: "{colors.rbk-gold-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
  progress-fill:
    backgroundColor: "{colors.rbk-jade}"
    textColor: "{colors.ink}"
  page:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
  page-top:
    backgroundColor: "{colors.ground-sky}"
    textColor: "{colors.ink}"
  divider:
    backgroundColor: "{colors.line}"
    height: 1px
  input:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: 48px
---

# ธรรมยาตรา เควสต์ — Design System (RBK 4U Daylight Sky)

ไฟล์นี้เป็นแหล่งอ้างอิงเดียวของสี ตัวอักษร ขนาด และรูปทรงของ UI ทั้ง Claude Code และ Antigravity ใช้ร่วมกัน
ค่า token จริงในโค้ดอยู่ที่ `:root` ใน `src/index.css` (`--rbk-*`) และใช้ผ่านคลาส Tailwind ที่ลงทะเบียนใน `@theme inline` ถ้าแก้สีที่นี่ ต้องแก้ `:root` ให้ตรงกันด้วย

## Overview

เกมสะสมบุญ 31 วันสำหรับอาสาสมัครกองรักษาบรรยากาศ ผู้ใช้มีทุกวัยรวมถึงผู้สูงอายุ ใช้มือถือกลางแจ้งตอนกลางวันเป็นหลัก
บุคลิก: สดใส อบอุ่น เป็นมิตร แบบเกมมือถือ 2.5D (ท้องฟ้ากลางวัน เกาะลอยฟ้า ทอง) แต่ไม่วุ่นวาย ไม่เร่งเร้า
หลักใหญ่: White-Hat Gamification — ไม่มีบทลงโทษ ไม่มีนับถอยหลังกดดัน วันที่พลาดไปไม่ใช้สีแดงหรือกากบาท

## Colors

- **Ink (#172033):** น้ำเงินหมึกเข้ม ใช้กับตัวอักษรหลัก เส้นขอบหนา และเงาแข็งของปุ่ม/การ์ด
- **Ink soft (#525D73):** ตัวอักษรรอง คำอธิบาย ข้อมูลประกอบ
- **Ground (#F8F9FC) / Ground sky (#F0F7FF):** พื้นหลังหน้า ไล่จากฟ้าอ่อนด้านบนเป็นเทาอมฟ้า
- **Surface (#FFFFFF):** พื้นการ์ดและแผ่นรายละเอียด
- **Line (#CBD5E1):** เส้นแบ่งและขอบที่ไม่ต้องเด่น
- **RBK Gold (#FCBD1E):** สีของการกระทำหลัก (ปุ่ม "ไปจุดวันนี้", "เริ่มออกเดินทาง") ใช้กับตัวอักษร Ink เสมอ
- **RBK Sky (#11A2FC) / Sky deep (#0284C7) / Sky soft (#E0F2FE):** วงโฟกัส ไอคอน และพื้นของสถานะกำลังเลือก — บนพื้น Sky ให้ใช้ตัวอักษร Ink (5.9:1) ไม่ใช้สีขาว (2.8:1); บนพื้น Sky soft ใช้ตัวอักษร Navy (7.5:1)
- **RBK Navy (#2B3BBA):** แท็บหรือตัวกรองที่ถูกเลือก
- **RBK Jade (#10B981 / #059669 / #ECFDF5):** สำเร็จ ประทับตราแล้ว — ตัวอักษรบนพื้นเขียวอ่อนใช้ **Jade ink (#047857)** (คอนทราสต์ 5.2:1) ไม่ใช้ #059669 (3.6:1)
- **RBK Crimson (#E42422 / #C50E44):** ใช้น้อยมาก เฉพาะข้อผิดพลาดของระบบ ห้ามใช้บอกว่าผู้เล่นขาดวัน

## Typography

- **Kanit** สำหรับหัวข้อและปุ่มสำคัญ (`font-display`) น้ำหนัก 800
- **Noto Sans Thai** สำหรับเนื้อหา ข้อความภาษาไทยที่ต้องอ่านจริงไม่ต่ำกว่า 16px ข้อความประกอบเล็กสุด 12px
- **Plus Jakarta Sans** สำหรับตัวเลข (`font-num`, ตัวเลขกว้างเท่ากัน)
- หัวข้อเป็นตัวตรงเสมอ ไม่ใช้ตัวเอียง
- มีปุ่มขยายตัวอักษร (ก+) สำหรับผู้สูงอายุ เลย์เอาต์ต้องไม่แตกเมื่อขยาย

## Layout

- ออกแบบสำหรับจอมือถือกว้าง 390px ก่อน (ทดสอบ 320–414px) ห้ามเลื่อนแนวนอน ห้ามตัดคำ/ซ้อนทับ
- ระยะห่างฐาน 4px; ขอบหน้า 16px; ช่องในการ์ด 16px
- ปุ่มและสิ่งที่แตะได้ สูง/กว้างไม่ต่ำกว่า 44px (`tap-min`)
- เผื่อ `env(safe-area-inset-*)` ด้านบนและล่าง

## Elevation & Depth

สไตล์เกม "เส้นหมึกหนา + เงาแข็ง" แทนเงาฟุ้ง:
- การ์ดหลักและปุ่ม: ขอบ 2px สี Ink และเงา `0 4px 0` สี Ink
- กดปุ่ม: เลื่อนลง 2px และเงาเหลือ 2px
- การ์ดรอง (`rbk-card-soft`): ขอบ Line บาง และเงาฟ้าจาง

## Shapes

- ปุ่ม 14px (`md`), การ์ด 20px (`lg`), แผ่นจากด้านล่าง 24px (`xl`), ป้าย/ตัวกรอง โค้งเต็ม (`full`)

## Components

คลาสพื้นฐานอยู่ใน `src/index.css`: `rbk-btn` + `rbk-btn-gold | -sky | -jade | -crimson | -white`, `rbk-card-hero`, `rbk-card-soft`, `rbk-pill`

- `.rbk-btn` เป็น CSS นอก layer จึงชนะ `min-h-*` ของ Tailwind — ปรับความสูงด้วย `py-*`
- ทุกองค์ประกอบที่กดได้ต้องมีสถานะ: ปกติ, hover, `:focus-visible` (วงฟ้า), กด, ปิดใช้งาน, กำลังโหลด, ผิดพลาด, สำเร็จ
- หน้าต่าง/แผ่นรายละเอียด: `role="dialog"`, ปิดด้วย Esc, โฟกัสปุ่มหลักเมื่อเปิด และคืนโฟกัสเมื่อปิด

### ใช้ token ในโค้ด

| ต้องการ | เขียนแบบนี้ | ไม่เขียนแบบนี้ |
|---|---|---|
| ตัวอักษรหลัก | `text-ink` | `text-[#172033]` |
| ตัวอักษรรอง | `text-ink-soft` | `text-[#525D73]` |
| พื้นการ์ด | `bg-surface` | `bg-white` |
| ขอบอ่อน | `border-line` | `border-[#CBD5E1]` |
| ปุ่ม/ไฮไลต์ทอง | `bg-rbk-gold` | `bg-[#FCBD1E]` |
| ตัวอักษรบนพื้นเขียวอ่อน | `text-rbk-jade-ink` | `text-[#059669]` |
| วงโฟกัส | `focus-visible:ring-rbk-sky/40` | `focus-visible:ring-[#11A2FC]/40` |

- **งานใหม่ต้องใช้ token เท่านั้น** ไฟล์เก่า (ราว 1,000 จุดที่ยังเขียนเลขสีเอง) ให้ย้ายทีละไฟล์ตอนที่เข้าไปแก้ไฟล์นั้นอยู่แล้ว โดยเปลี่ยนเฉพาะสีที่ตรงกับ token เป๊ะ หน้าตาจะไม่เปลี่ยน
- ตัวอย่างที่ย้ายแล้ว: `src/components/StampBookSection.tsx`
- สีของสถานะเฉพาะ (เช่น เหลืองอำพันของสมุดตรา) ใช้ชุดสีของ Tailwind ได้ (`amber-*`, `emerald-*`) จนกว่าจะเพิ่มเป็น token

## Do's and Don'ts

- **Do** ใช้ Gold + Ink สำหรับการกระทำหลักหนึ่งอย่างต่อหน้าจอ
- **Do** ใช้ตัวอักษร Ink บนพื้นสว่างเสมอ ตรวจคอนทราสต์ WCAG AA (4.5:1) ทุกคู่สีใหม่
- **Do** ใช้ภาพประกอบของโปรเจกต์ (`public/assets`, `public/landmarks`) และภาพจริงของ DMC สำหรับสถานที่จริง
- **Don't** ใช้สีแดง กากบาท หรือข้อความตำหนิเมื่อผู้เล่นพลาดวัน
- **Don't** เขียนเลขสีใหม่ลงในคลาส (`text-[#...]`) ถ้ามี token อยู่แล้ว
- **Don't** วาดกรอบมือถือหรือเบราว์เซอร์ปลอม และไม่สร้างตัวเลข/รีวิวปลอม

## Known Issues

ผลจาก `designmd lint` (ค่าคอนทราสต์ตรวจจากสีเข้มสุดของปุ่มไล่สี ส่วนบนของปุ่มสว่างกว่านี้อีก):
- (แก้แล้ว 2026-12-19) ปุ่มฟ้า `rbk-btn-sky` และปุ่มเขียว `rbk-btn-jade` เคยใช้ตัวอักษรขาว (2.5–4.1:1 ตามจุดของสีไล่) ตอนนี้ใช้ตัวอักษร Ink บนสีไล่ที่สว่างขึ้น: ฟ้า #7DD3FC→#11A2FC (5.9–9.8:1), เขียว #6EE7B7→#10B981 (6.4–10.7:1) · แถบเลือกสีฟ้า (แท็บล่าง, สลับโหมดแข่งขัน, แท็บแอดมิน) และปุ่ม LINE เขียว (#06C755, 7.2:1) ก็เปลี่ยนเป็นตัวอักษร Ink · ป้ายเล็กที่ยังใช้ตัวอักษรขาว ใช้เฉด 700 แทน: emerald-700 #047857 (5.5:1), sky-700 #0369A1 (5.9:1), amber-700 #B45309 (5.0:1)
- (แก้แล้ว 2026-12-19) แถบหัวสีฟ้าเคยใช้ชื่อสีขาวบน #11A2FC→#0284C7 (2.8–4.1:1) ตอนนี้เป็นตัวอักษร Ink บน #38BDF8→#11A2FC (5.9–7.6:1) และ `theme-color` เป็น #38BDF8 ให้แถบเบราว์เซอร์สีเดียวกับแถบหัว
- กฎจากนี้: ตัวอักษรขาวใช้ได้บนสีเข้ม (Navy, Ink, Crimson, เฉด 700 ขึ้นไป) เท่านั้น บนฟ้าหรือเขียวสว่างใช้ตัวอักษร Ink
- (แก้แล้ว) ตัวกรองระดับในหน้าเข้าเคยใช้ตัวอักษรขาวบน #11A2FC = 2.76:1 เปลี่ยนเป็นตัวอักษร Ink (5.9:1) ตาม `chip-sky-selected`

## ลานแสง (โทนกลางคืนเฉพาะส่วน)

ทุกหน้าของลานแสงอยู่ใต้คลาส `.court` ใน `src/game/court.css` ตัวแปร `--court-*` ใช้ได้เฉพาะข้างใน ส่วนอื่นของแอปยังเป็นโทนสว่าง

| token | ใช้กับ |
|---|---|
| `court-ground` / `surface` / `surface-high` / `line` | พื้นหลัง แผ่น ปุ่มรอง เส้นแบ่ง |
| `court-ink` / `ink-soft` | ตัวอักษรหลัก / รอง |
| `court-flame` / `flame-soft` | โคมที่ติดแล้ว จุดทองจากความดีจริง เส้นปุ่มรอง |
| `court-spark` | แสงจิ๋ว ลานลับ และวงโฟกัส |
| `court-petal` · `lotus` · `friend` · `stop` | ทางกลีบ · ลานบัว · เพื่อน · คำบอกว่าเดินต่อไม่ได้ |

- สีฟ้า พื้นกระเบื้อง สวน และน้ำเปลี่ยนตาม `data-mood` (`night` `dawn` `day` `dusk`) ลานเริ่มมืดแล้วสว่างตาม `--court-lit`
- ปุ่มหลักยังเป็น `.rbk-btn-gold` เหมือนทั้งแอป ปุ่มอย่างน้อย 48px ตัวอักษรใช้ rem ไม่ต่ำกว่า 0.875rem
- โคมประทีปเป็นโคมตั้งบนพื้นเสมอ (`lamp-stand-lit.webp` / `lamp-stand-unlit.webp`) ยกเว้นมินิเกมเก็บกลีบดาวเรืองที่ใช้ภาพเดิม `lantern-lit.webp`
- ปุ่มกลางของแถบล่างเป็นโคมในวงมืด (`.court-nav-lamp`) เด่นกว่าปุ่มอื่นแค่ปุ่มเดียว

## Dark Mode (ยังไม่ทำ — ข้อเสนอ "คืนจุดประทีป")

ตอนนี้แอปเป็นโทนสว่างอย่างเดียว และประกาศ `color-scheme: light only` ไว้ใน `index.html` กับ `:root` เพื่อกันเบราว์เซอร์กลับสีเอง
ถ้าจะทำในอนาคต: เพิ่มคลาส `.dark` ที่ override เฉพาะตัวแปร `--rbk-*` ใน `:root` (คลาส Tailwind จะเปลี่ยนตามเองเพราะใช้ `@theme inline`) ชุดสีที่เสนอ:

| token | สว่าง | มืด |
|---|---|---|
| ground | #F8F9FC | #0E1430 |
| surface | #FFFFFF | #172044 |
| line | #CBD5E1 | #33407A |
| ink | #172033 | #F4EEDC |
| ink-soft | #525D73 | #AEB6D6 |
| rbk-gold | #FCBD1E | #FCBD1E |
| rbk-sky | #11A2FC | #5CC4FF |

ทำได้หลังจากไฟล์ส่วนใหญ่ย้ายมาใช้ token แล้วเท่านั้น
