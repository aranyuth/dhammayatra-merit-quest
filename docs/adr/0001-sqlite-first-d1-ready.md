# ADR-0001: เลือกใช้ SQLite (Node 24 `node:sqlite`) ที่เข้ากันได้กับ Cloudflare D1 100%

- **Status:** Accepted
- **Date:** 2026-11-18

## Context
ระบบต้องการฐานข้อมูลที่เบา ไม่ต้องติดตั้งหรือดูแล Database Server หนักๆ (เช่น PostgreSQL/MySQL Docker), รันทดสอบในเครื่อง Windows ได้ทันทีโดยไม่มีปัญหาคอมไพล์ C++ (`node-gyp`), และสามารถขึ้นใช้งานจริงบนคลาวด์ฟรีสำหรับ อสม. หลักร้อยถึงหลักพันคนได้

## Decision
1. ใช้ **SQLite** เป็นฐานข้อมูลหลักผ่านโมดูลมาตรฐาน `node:sqlite` (`DatabaseSync`) ของ Node.js v24 โดยเก็บเป็นไฟล์เดียวที่ `data/dhammayatra.sqlite` พร้อมเปิด `PRAGMA journal_mode = WAL`
2. สร้าง Adapter Layer บางๆ (`server/db.mjs`) ที่มีเมธอดแบบเดียวกับ **Cloudflare D1** (`prepare().bind().all()/first()/run()`) เพื่อให้โค้ด Hono API (`server/app.mjs`) ย้ายขึ้น Cloudflare Pages Functions + D1 ได้โดยแทบไม่ต้องแก้ SQL

## Consequences
- **ข้อดี:** ติดตั้งศูนย์ขั้นตอน (Zero DB setup), ไฟล์ Backup ก้อนเดียวจบ, ขึ้น Cloud ฟรีได้ถึง 5 ล้าน reads/วัน
- **ข้อจำกัดที่รับรู้:** ห้าม Deploy ไฟล์ `.sqlite` ขึ้น Serverless ที่ไม่มี Persistent Disk (ต้องใช้ Cloudflare D1 หรือ VPS ที่มี Volume ถาวร)
