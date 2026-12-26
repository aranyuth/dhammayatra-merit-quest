# คลิปโปรโมทเกม ธรรมยาตรา เควสต์ (60 วินาที, 30 fps)

ผลลัพธ์ (ไม่อยู่ใน git): แนวนอน 1920x1080 `out/dhammayatra-quest-trailer-60s.mp4` · แนวตั้ง 1080x1920 `out/dhammayatra-quest-trailer-60s-vertical.mp4`

ลำดับสร้างใหม่ (รันในโฟลเดอร์ `promo/`):
1. `npm install` แล้ว `npm run assets` คัดลอกภาพเกมจาก `../public`; ฟอนต์ Kanit อยู่ใน `public/fonts/`
2. `node capture/record.mjs <map|checkin|missions|lamps|card|leaderboard|joy>` อัดหน้าจอเกมจริงจาก `../dist` (ต้อง `npm run build` ที่รากก่อน) ใช้ฐานข้อมูลชั่วคราวและผู้เล่นสมมติเท่านั้น
3. `python audio/tts.py` เสียงพากย์ Gemini TTS จาก `audio/lines.json` (Charon = ผู้บรรยาย, Puck = น้องหมี)
4. เพลงประกอบ `audio/trailer.music.js` (Walzer, 120 BPM, D major, 30 ห้อง ตรงกับจุดตัดฉาก): ใน `D:/tools/walzer_src/walzer` รัน `npx tsx scripts/render.ts <ไฟล์นี้> --wasm --intensity=1` แล้วย้าย WAV ที่ได้ใน `artifacts/` มาเป็น `audio/raw/bgm.wav`
5. `python audio/score.py` รวมเพลง + ฉิ่ง/ขิม + เอฟเฟกต์ (`audio/cues.json`) + เสียงพากย์ (`audio/vo_times.json`) เป็น `public/audio/mix.wav`
6. `node stills.mjs <ชื่อ> <วินาที,...>` ดูภาพนิ่งตรวจงาน แล้ว `node render.mjs <ชื่อไฟล์>.mp4`

ฉากทั้งหมดอยู่ใน `src/Trailer.tsx` (ตารางเวลา `SCENES` ท้ายไฟล์) เอฟเฟกต์ร่วมอยู่ใน `src/fx.tsx`

ฉบับแนวตั้งอยู่ใน `src/TrailerVertical.tsx` ใช้ตารางเวลาและเสียงชุดเดียวกัน: ตั้ง `COMP=TrailerVertical` ก่อนรัน `stills.mjs` หรือ `render.mjs`
