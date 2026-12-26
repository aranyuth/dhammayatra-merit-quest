-- สุ่มรหัสเช็กอินใหม่ให้เดาไม่ได้ (ก่อนหน้านี้เป็น DAY01–DAY31 / DY-STOP-01–31 ที่เดาได้และเคยแสดงบนแอป)
-- โค้ดประจำวัน: ตัวอักษร 6 ตัว (0-9, A-F) สำหรับกรอกเอง / รหัส QR: DY- ตามด้วย 12 ตัว
-- รันซ้ำได้ปลอดภัย: เปลี่ยนเฉพาะแถวที่ยังเป็นรหัสแบบเดิม จะไม่สุ่มทับรหัสที่สุ่มไปแล้ว (ป้ายที่พิมพ์ไปแล้วยังใช้ได้)
-- ทีมงานดูรหัสใหม่สำหรับพิมพ์ป้ายได้ที่หน้า Admin → จุดเช็กอิน

UPDATE route_stops
SET daily_code = upper(hex(randomblob(3)))
WHERE daily_code = '' OR daily_code IS NULL OR daily_code LIKE 'DAY%';

UPDATE route_stops
SET qr_code_token = 'DY-' || upper(hex(randomblob(6)))
WHERE qr_code_token LIKE 'DY-STOP-%';
