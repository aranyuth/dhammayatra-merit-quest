-- ใช้ภาพถ่ายสถานที่จริงแทนภาพที่สร้างขึ้น (brief น้องนิ รอบ 2 ภาพ 4.jpg)
-- ภาพจากคลังภาพธรรมยาตรา ปีที่ 14 (ม.ค. 2569) https://photo072.dhammakaya.network/2569/01/
-- ลิขสิทธิ์ภาพ: สำนักสื่อ DMC — เจ้าของงานเลือกภาพ 1A 2D 3A 4A 5D 6B 7A เมื่อ 19 ธ.ค. 2569
-- รันซ้ำได้ (idempotent): แทนเฉพาะ URL เดิม /landmarks/stop-N.jpg
UPDATE route_stops SET story_image_url = '/landmarks/real-stop-1.webp' WHERE story_image_url = '/landmarks/stop-1.jpg';
UPDATE route_stops SET cover_image_url = '/landmarks/real-stop-1.webp' WHERE cover_image_url = '/landmarks/stop-1.jpg';
UPDATE route_stops SET story_image_url = '/landmarks/real-stop-2.webp' WHERE story_image_url = '/landmarks/stop-2.jpg';
UPDATE route_stops SET cover_image_url = '/landmarks/real-stop-2.webp' WHERE cover_image_url = '/landmarks/stop-2.jpg';
UPDATE route_stops SET story_image_url = '/landmarks/real-stop-3.webp' WHERE story_image_url = '/landmarks/stop-3.jpg';
UPDATE route_stops SET cover_image_url = '/landmarks/real-stop-3.webp' WHERE cover_image_url = '/landmarks/stop-3.jpg';
UPDATE route_stops SET story_image_url = '/landmarks/real-stop-4.webp' WHERE story_image_url = '/landmarks/stop-4.jpg';
UPDATE route_stops SET cover_image_url = '/landmarks/real-stop-4.webp' WHERE cover_image_url = '/landmarks/stop-4.jpg';
UPDATE route_stops SET story_image_url = '/landmarks/real-stop-5.webp' WHERE story_image_url = '/landmarks/stop-5.jpg';
UPDATE route_stops SET cover_image_url = '/landmarks/real-stop-5.webp' WHERE cover_image_url = '/landmarks/stop-5.jpg';
UPDATE route_stops SET story_image_url = '/landmarks/real-stop-6.webp' WHERE story_image_url = '/landmarks/stop-6.jpg';
UPDATE route_stops SET cover_image_url = '/landmarks/real-stop-6.webp' WHERE cover_image_url = '/landmarks/stop-6.jpg';
UPDATE route_stops SET story_image_url = '/landmarks/real-stop-7.webp' WHERE story_image_url = '/landmarks/stop-7.jpg';
UPDATE route_stops SET cover_image_url = '/landmarks/real-stop-7.webp' WHERE cover_image_url = '/landmarks/stop-7.jpg';
