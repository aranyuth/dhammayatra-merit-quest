-- ข้อมูลตั้งต้นเส้นทางธรรมยาตรา 7 อนุสรณ์สถาน & ภารกิจอาสา 3 สายทักษะ (Data-Driven)

INSERT OR IGNORE INTO route_stops (day_number, title, landmark_name, description, qr_code_token, merit_points, x_offset) VALUES
  (1, 'แผ่นดินเกิดด้วยรูปกายเนื้อ', 'โลตัสแลนด์ — อนุสรณ์สถานลำดับที่ 1', 'อ.สองพี่น้อง จ.สุพรรณบุรี · ก้าวแรกแห่งการรับบุญอาสาบนแผ่นดินรูปดอกบัว', 'DY-STOP-01', 50, 0),
  (2, 'สถานที่ตั้งมโนปณิธานบวชตลอดชีวิต', 'คลองบางนางแท่น — อนุสรณ์สถานลำดับที่ 2', 'อ.สามพราน จ.นครปฐม · ระลึกถึงความเด็ดเดี่ยวในการตั้งความปรารถนาดีเพื่อสร้างบารมี', 'DY-STOP-02', 50, -56),
  (3, 'แผ่นดินบวชในเพศสมณะ', 'วัดสองพี่น้อง — อนุสรณ์สถานลำดับที่ 3', 'อ.สองพี่น้อง จ.สุพรรณบุรี · สั่งสมความเพียรและความบริสุทธิ์กายวาจาใจ', 'DY-STOP-03', 60, 52),
  (4, 'แผ่นดินบรรลุธรรม', 'วัดโบสถ์บน — อนุสรณ์สถานลำดับที่ 4', 'อ.บางกรวย จ.นนทบุรี · หยุดใจนิ่งๆ กลางความเคลื่อนไหว ส่งต่อความสงบให้ผู้ร่วมทาง', 'DY-STOP-04', 60, -48),
  (5, 'สถานที่เผยแผ่วิชชาธรรมกายครั้งแรก', 'วัดบางปลา — อนุสรณ์สถานลำดับที่ 5', 'อ.บางเลน จ.นครปฐม · ส่งต่อเรื่องราวความดีและคำสอนอันงดงามสู่ใจผู้คนรอบข้าง', 'DY-STOP-05', 70, 56),
  (6, 'แผ่นดินสอนธรรมและสร้างศิษย์', 'วัดปากน้ำ ภาษีเจริญ — อนุสรณ์สถานลำดับที่ 6', 'เขตภาษีเจริญ กรุงเทพฯ · รวมพลังกัลยาณมิตรดูแลสาธุชนด้วยรอยยิ้ม', 'DY-STOP-06', 80, -44),
  (7, 'เส้นชัยแห่งความปลื้ม — สืบสานสู่สากล', 'วัดพระธรรมกาย — อนุสรณ์สถานลำดับที่ 7', 'อ.คลองหลวง จ.ปทุมธานี · ครบเส้นทางมหาปูชนียาจารย์ น้อมถวายบุญใหญ่ ณ มหาธรรมกายเจดีย์', 'DY-STOP-07', 100, 0);

INSERT OR IGNORE INTO mission_tracks (slug, title, subtitle, color_token, icon, sort_order) VALUES
  ('kalyanamitra', 'สายกัลยาณมิตร', 'ฝึกสื่อสาร ชวนคน และเล่าธรรมะอย่างมั่นใจ', 'amber', 'megaphone', 1),
  ('meditation', 'สายหยุดนิ่งภาวนา', 'เติมพลังใจด้วยสมาธิและแบ่งปันความสงบให้เพื่อน', 'emerald', 'sparkles', 2),
  ('hospitality', 'สายปฏิคมและเส้นทาง', 'ดูแลสาธุชน บริการด้วยหัวใจ และเป็นพี่เลี้ยงอาสา', 'sky', 'heart', 3);

-- สายที่ 1: สายกัลยาณมิตร (Scaffolding ง่าย -> กล้าจับโทรโข่ง -> เล่าธรรมะหลวงปู่ 5 นาที -> Boss)
INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 1, 'ยิ้มทักทายสาธุชน 5 ท่าน',
  'เริ่มต้นวันด้วยรอยยิ้มสดใส กล่าวสวัสดีและอนุโมทนาบุญกับผู้มาร่วมงานอย่างน้อย 5 ท่าน',
  'สบตา ยกมือไหว้อย่างนอบน้อม แล้วกล่าวคำว่า "อนุโมทนาบุญนะครับ/คะ ยินดีต้อนรับสู่เส้นทางธรรมยาตราครับ/คะ"',
  50, 0
FROM mission_tracks WHERE slug = 'kalyanamitra';

INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 2, 'จับโทรโข่งพูดเชิญชวน',
  'ก้าวข้ามความเขิน! จับโทรโข่งพูดเชิญชวนสาธุชนหรือประกาศแนะนำจุดรับบุญอย่างน้อย 1 นาที',
  'พูดช้าๆ ชัดๆ ด้วยน้ำเสียงยิ้มแย้ม เช่น "เรียนเชิญสาธุชนทุกท่านร่วมโปรยกลีบดอกดาวรวยและอนุโมทนาบุญร่วมกันนะครับ"',
  80, 0
FROM mission_tracks WHERE slug = 'kalyanamitra';

INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 3, 'เล่าธรรมะเรื่องหลวงปู่ 5 นาที',
  'เล่าประวัติ ความเพียร หรือข้อคิดธรรมะของหลวงปู่อย่างน้อย 5 นาทีให้เพื่อนหรือผู้มาร่วมงานฟัง',
  'แบ่งโครงง่ายๆ 3 ช่วง: 1) จุดเริ่มต้นความตั้งใจของหลวงปู่ 2) ความอดทนไม่ย่อท้อ 3) ข้อคิดที่เราเอามาใช้ในชีวิตจริง',
  110, 0
FROM mission_tracks WHERE slug = 'kalyanamitra';

INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 4, 'ด่านบอส: ผู้นำกัลยาณมิตร',
  'ชวนเพื่อนหรือผู้ที่เพิ่งมาร่วมงานครั้งแรกให้ได้มารับบุญหรือร่วมพิธีด้วยกันอย่างน้อย 2 ท่าน',
  'ดูแลเพื่อนใหม่ตั้งแต่จุดลงทะเบียน อธิบายลำดับงาน และถ่ายรูปเก็บความปลื้มร่วมกัน',
  150, 1
FROM mission_tracks WHERE slug = 'kalyanamitra';

-- สายที่ 2: สายหยุดนิ่งภาวนา
INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 1, 'นั่งสมาธิปรับใจ 5 นาที',
  'หลับตาเบาๆ ทำใจสบายๆ ก่อนเริ่มปฏิบัติหน้าที่อาสาอย่างน้อย 5 นาที',
  'ผ่อนคลายบ่าไหล่ หายใจเข้าลึกๆ สบายๆ นึกถึงความสว่างใสหรือความปลื้มที่ตั้งใจมารับบุญวันนี้',
  50, 0
FROM mission_tracks WHERE slug = 'meditation';

INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 2, 'ชวนเพื่อนนั่งสมาธิ 15 นาที',
  'ชวนเพื่อน อสม. หรือคนรอบข้างอย่างน้อย 1 คน มานั่งสมาธิร่วมกันเป็นเวลา 15 นาที',
  'เลือกมุมสงบระหว่างพักเบรก ตั้งเวลา 15 นาที แล้วชวนกันหลับตาผ่อนคลายและแผ่เมตตาร่วมกัน',
  100, 0
FROM mission_tracks WHERE slug = 'meditation';

INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 3, 'ด่านบอส: นำอธิษฐานจิตประจำกลุ่ม',
  'อาสาเป็นผู้นำกล่าวนำอธิษฐานจิตและแผ่เมตตาก่อนแยกย้ายกลับบ้านของทีมงาน',
  'เริ่มต้นด้วยเสียงสงบนุ่มนวล ชวนเพื่อนๆ ตรึกระลึกนึกถึงบุญตลอดวันที่ทำร่วมกัน แล้วน้อมอุทิศบุญให้ทุกคนมีความสุข',
  140, 1
FROM mission_tracks WHERE slug = 'meditation';

-- สายที่ 3: สายปฏิคมและเส้นทาง
INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 1, 'บริการน้ำดื่มและกลีบดอกดาวรวย',
  'ช่วยจัดเตรียม แจกน้ำดื่ม หรือจัดกลีบดอกดาวรวยให้สาธุชนด้วยรอยยิ้ม',
  'สังเกตผู้ที่เดินมาไกลหรืออากาศร้อน ยื่นน้ำเย็นพร้อมคำอวยพรสั้นๆ จะสร้างความประทับใจได้มาก',
  50, 0
FROM mission_tracks WHERE slug = 'hospitality';

INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 2, 'ดูแลผู้สูงอายุในเส้นทาง',
  'ช่วยประคอง นำทาง หาที่นั่งร่ม หรือคอยดูแลความสะดวกให้ผู้สูงอายุ/ผู้ต้องการความช่วยเหลือ',
  'ถามไถ่ด้วยความสุภาพ เช่น "คุณยายพักดื่มน้ำตรงที่ร่มก่อนไหมคะ หนูช่วยถือของให้ค่ะ"',
  90, 0
FROM mission_tracks WHERE slug = 'hospitality';

INSERT OR IGNORE INTO missions (track_id, level_order, title, description, guidance_tip, merit_points, is_boss)
SELECT id, 3, 'ด่านบอส: พี่เลี้ยงอาสาหน้าใหม่',
  'รับหน้าที่แนะนำงานและคอยเป็นบัดดี้ให้ อสม. หน้าใหม่ที่มารับบุญเป็นวันแรก',
  'ชวนน้องใหม่เช็กอินเส้นทางและทำภารกิจแรกไปด้วยกัน เพื่อส่งต่อวัฒนธรรมความอบอุ่นในทีม',
  130, 1
FROM mission_tracks WHERE slug = 'hospitality';

-- ข้อมูลตัวอย่างเพื่อนร่วมทีม 3 ท่าน เพื่อให้หลอดประทีปบุญรวมทีมดูมีชีวิตชีวาตั้งแต่เปิดแอป
INSERT OR IGNORE INTO volunteers (id, display_name, pin_code, team_name, avatar_emoji) VALUES
  ('seed-v1', 'พี่นก', '1111', 'ทีมปทุมธานี 1', '🌸'),
  ('seed-v2', 'น้องต้น', '2222', 'ทีมบางบัวทอง', '🌿'),
  ('seed-v3', 'คุณแม่สมใจ', '3333', 'ทีมปทุมธานี 1', '🙏');

INSERT OR IGNORE INTO daily_checkins (volunteer_id, stop_id, note, method) VALUES
  ('seed-v1', 1, 'ปลื้มมากครับ อากาศเช้านี้ดีมาก', 'qr'),
  ('seed-v1', 2, 'วันนี้ช่วยจัดดอกดาวรวยกันสนุกมาก', 'qr'),
  ('seed-v2', 1, 'มาครั้งแรก ตื่นเต้นและอบอุ่นมากครับ', 'qr'),
  ('seed-v3', 1, 'อนุโมทนาบุญกับลูกหลานทุกคนนะลูก', 'tap');

INSERT OR IGNORE INTO mission_completions (volunteer_id, mission_id, reflection_note, buddy_name)
SELECT 'seed-v1', m.id, 'ตอนแรกเขินมาก แต่พอจับโทรโข่งแล้วคนยิ้มตาม ปลื้มสุดๆ!', 'น้องต้น'
FROM missions m
JOIN mission_tracks t ON t.id = m.track_id
WHERE t.slug = 'kalyanamitra' AND m.level_order IN (1, 2);

INSERT OR IGNORE INTO mission_completions (volunteer_id, mission_id, reflection_note, buddy_name)
SELECT 'seed-v2', m.id, 'นั่งสมาธิก่อนทำงาน 5 นาที ใจนิ่งขึ้นเยอะเลยครับ', 'พี่นก'
FROM missions m
JOIN mission_tracks t ON t.id = m.track_id
WHERE t.slug = 'meditation' AND m.level_order = 1;
