-- Migration: อัปเดตพาธภาพสถานที่ทั้ง 26 วันเป็นชุด 2.5D Minimal Flat (.jpg)
-- D1-compatible SQLite (รันซ้ำได้ปลอดภัย / ไม่กระทบข้อมูลผู้เล่น)

UPDATE route_stops
SET
  story_image_url = REPLACE(REPLACE(story_image_url, '.webp', '.jpg'), '.svg', '.jpg'),
  cover_image_url = REPLACE(REPLACE(cover_image_url, '.webp', '.jpg'), '.svg', '.jpg')
WHERE
  story_image_url LIKE '/landmarks/%.webp'
  OR story_image_url LIKE '/landmarks/%.svg'
  OR cover_image_url LIKE '/landmarks/%.webp'
  OR cover_image_url LIKE '/landmarks/%.svg';
