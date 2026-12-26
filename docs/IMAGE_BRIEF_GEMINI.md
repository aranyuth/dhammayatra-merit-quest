# บรีฟภาพสำหรับ Gemini Desktop (การ์ดความปลื้ม · บรีฟน้องนิ 5 / 5.1 / 5.2)

ตอนนี้โค้ดใช้ภาพชั่วคราวอยู่ เมื่อได้ภาพใหม่ วางไฟล์ตามชื่อด้านล่าง แล้วให้ Claude สลับโค้ดมาใช้ภาพจริง

สไตล์ร่วมทุกภาพ: เกม 2.5D สดใส โทน RBK 4U Daylight Sky (ฟ้า #38BDF8 / น้ำเงิน #2B3BBA / ทอง #FCBD1E) แสงกลางวัน นุ่ม ไม่มีตัวอักษรใด ๆ ในภาพ ไม่มีโลโก้ ไม่มีลายน้ำ

## 1. ฉากหลังแผนที่เกาะลอยฟ้า (ด่วน)

- ไฟล์: `public/assets/merit-passport-map.jpg`
- ขนาด: 1800 × 1080 px (แนวนอน 5:3), JPG คุณภาพ 85
- ตอนนี้: ครอปจากภาพตัวอย่าง 5.2 ของน้องนิ ยังมีป้าย "DHAMMAYATRA MERIT PASSPORT" ตรา และกรอบรูปเดิมติดอยู่ โค้ดจึงต้องวาดทับไว้
- ต้องการ: ภาพเดียวกันแต่ "ว่าง" ไม่มีป้าย ไม่มีตรา ไม่มีกรอบรูป และไม่มีรูปคนหรือสัตว์
- องค์ประกอบ:
  - เกาะหญ้าลอยฟ้าหลายเกาะ ทางเดินจุดสีครีมคดเคี้ยวเชื่อมเกาะ เหรียญดาวทองพร้อมธงเหลืองที่หมุดแต่ละจุด
  - สถานที่ประกอบ เช่น มหาธรรมกายเจดีย์ อุโบสถทรงไทย และเจดีย์บนเกาะ
  - เว้นพื้นที่ 3 ส่วนให้โล่งเป็นท้องฟ้าหรือเมฆ ไว้วางองค์ประกอบของเกม:
    - แถบบนกว้างประมาณ 120 px (ไว้วางป้ายชื่อ)
    - มุมขวาบนประมาณ 110 × 110 px (ไว้วางตรา)
    - วงกลางล่าง เส้นผ่านศูนย์กลางประมาณ 520 px ศูนย์กลางที่ x = 900, y = 1000 (ไว้วางรูปโปรไฟล์)
  - ขอบล่างไล่เป็นสีฟ้าอ่อน #BAE6FD

Prompt ตั้งต้น:
> Bright 2.5D mobile-game illustration, floating grassy sky islands connected by a winding cream dotted path, gold star coins with small yellow flags at each stop, a white-and-gold Buddhist stupa, a Thai-style ordination hall and a small golden chedi on separate islands, soft white clouds, clear daylight blue sky, cheerful and serene. Keep the top band, the top-right corner and the lower-center area as open sky and clouds. No text, no logos, no people, no frames. 1800x1080.

## 2. กรอบรูปโปรไฟล์ 6 แรงค์ (บรีฟ 5.1)

- ไฟล์ต้นฉบับ: `public/ranks/frame-<tier>.png` (ได้แล้วใน `8b44d1c`; เกมใช้ไฟล์ย่อ `frame-<tier>.webp` 640px และเก็บตำแหน่งช่องกลางไว้ใน `RANK_FRAME_HOLES`) โดย `<tier>` คือ `bronze`, `silver`, `gold`, `platinum`, `diamond`, `conqueror`
- ขนาด: 1024 × 1024 px, PNG พื้นหลังโปร่งใส
- ตอนนี้: โค้ดวาดกรอบเองด้วย canvas เป็นรูปทรงง่าย ๆ ใช้งานได้ แต่ยังไม่สวยเท่าภาพวาด
- กติกาที่ทุกกรอบต้องตรงกัน (เพื่อให้โค้ดวางรูปโปรไฟล์ลงไปพอดี):
  - วงกลางโปร่งใสอยู่กึ่งกลางภาพ เส้นผ่านศูนย์กลาง 560 px
  - วงแหวนรอบรูปกว้างประมาณ 50 px
  - ของตกแต่งออกไปได้ไม่เกินขอบภาพ
  - ไม่มีตัวอักษร

| แรงค์ | ลักษณะ (ตามภาพ 5.1 ของน้องนิ) |
|---|---|
| bronze | วงแหวนทองแดง มีโล่ทองแดงลายหยดน้ำด้านบน เรียบที่สุด |
| silver | วงแหวนเงิน มีหนามหรือเพชรเงินซ้าย ขวา และล่าง และโล่เงินลายดาวด้านบน |
| gold | วงแหวนทอง มีช่อใบลอเรลทองโอบสองข้าง และโล่ทองลายดาวด้านบน |
| platinum | วงแหวนฟ้า-ขาว มีปีกขนนกเงินสองข้าง อัญมณีฟ้าซ้ายขวา และโล่ฟ้าด้านบน |
| diamond | วงแหวนน้ำเงิน มีผลึกเพชรแหลมกระจายรอบวง และอัญมณีน้ำเงินด้านบน |
| conqueror | วงแหวนทอง-แดง มีปีกทองใหญ่สองข้าง มงกุฎทองด้านบน และอัญมณีน้ำเงิน |

Prompt ตั้งต้น (เปลี่ยนคำในวงเล็บเหลี่ยมตามแรงค์):
> Game UI avatar frame, [gold ring with golden laurel wreath on both sides and a gold shield with a star on top], glossy 2.5D, centered, transparent background, perfectly round empty center hole 560px wide in a 1024x1024 canvas, no text, no avatar inside.

## 3. หน้าเข้าแบบเกม (Onboarding v3 · อ้างอิง GameFeelings: Township / Clash of Clans ฉากตัวละครนำทางถามชื่อ)

แนวทาง: เปิดแอปเจอหน้าเปิดเกมเต็มจอ → พระนำทางทักทายและถามชื่อ → เลือกการ์ดตัวเอง → ประทับตราพาสปอร์ต → เข้าแผนที่ ตัวอักษรภาษาไทยทั้งหมดโค้ดเป็นคนใส่เอง **ห้ามมีตัวอักษรในภาพ**

สไตล์ร่วม: เหมือนข้อ 1 (2.5D สดใส แสงกลางวัน ฟ้า #38BDF8 / น้ำเงิน #2B3BBA / ทอง #FCBD1E) ส่งเป็นไฟล์ต้นฉบับความละเอียดเต็ม Claude จะย่อและบีบเองก่อนขึ้นเว็บ

### 3.1 ฉากหน้าเปิดเกม (แนวตั้ง) — จำเป็น

- ไฟล์: `public/assets/onboarding-title-bg.jpg`
- ขนาด: 1080 × 1920 px (9:16), JPG
- ใช้ฉากเดียวกับแผนที่เกาะลอยฟ้าข้อ 1 (`merit-passport-map.jpg`) แต่จัดใหม่เป็นแนวตั้ง ให้ดูเป็นโลกเดียวกัน
- พื้นที่ที่ต้องเว้นว่าง:
  - บน 35% เป็นท้องฟ้าโล่งและเมฆบาง ๆ (วางชื่อเกมและตรา RBK)
  - กลางจอเป็นเกาะหลักพร้อมมหาธรรมกายเจดีย์ ทางเดินจุดสีครีมไหลลงมาหาผู้ดู
  - ล่าง 25% เป็นทุ่งหญ้าหรือเมฆสีอ่อน เรียบ ๆ (วางปุ่ม "เริ่มออกเดินทาง" และพระนำทาง)
- ไม่มีคน ไม่มีตัวอักษร ไม่มีโลโก้

Prompt ตั้งต้น:
> Vertical 9:16 bright 2.5D mobile game title-screen background, the same world as a floating grassy sky-island map: a main floating island in the middle with a white-and-gold Buddhist stupa, smaller islands with a Thai-style ordination hall and a golden chedi, a winding cream dotted path flowing down toward the viewer, gold star coins with small yellow flags, soft clouds, clear daylight blue sky, serene and welcoming. Keep the top 35% as open sky with light clouds and the bottom 25% as a calm soft meadow or cloud bank with no details. No text, no logos, no people. 1080x1920.

### 3.2 พระนำทาง 3 ท่า (ตัวละครเดิม) — จำเป็น

- ภาพต้นแบบตัวละคร: `docs/image-refs/guide-monk-original.png` (ตัวที่เดินถือร่มบนแผนที่ตอนนี้) **ส่งภาพนี้ให้ Gemini ทุกครั้ง** ให้หน้าตา จีวร ย่าม และลายเส้นเหมือนเดิม
- ขนาด: 1024 × 1024 px, PNG พื้นหลังโปร่งใส ยืนเต็มตัว เท้าอยู่ห่างขอบล่างประมาณ 40 px หันเฉียงไปทางขวาเล็กน้อย (กล่องคำพูดจะอยู่ด้านขวา) ลืมตา ยิ้มอ่อนโยน ไม่ถือร่ม (หรือร่มพิงอยู่ข้างตัว)

| ไฟล์ | ท่า | ใช้ตอน |
|---|---|---|
| `public/assets/guide-monk-wai.png` | ยืนพนมมือไหว้ ยิ้ม | ทักทายครั้งแรก "สวัสดีครับ" |
| `public/assets/guide-monk-present.png` | ผายมือขวาออกไปทางขวาระดับอก | ถามชื่อ / ชี้ปุ่ม "ไปจุดวันนี้" |
| `public/assets/guide-monk-cheer.png` | ยิ้มกว้าง ชูพาสปอร์ตเล่มเล็กสีทองขึ้นข้างหนึ่ง | หลังประทับตราพาสปอร์ต |

Prompt ตั้งต้น (เปลี่ยนท่าในวงเล็บเหลี่ยม):
> Use the attached character exactly: young Thai Buddhist monk, shaved head, saffron-orange robe with shoulder sash, brown shoulder bag, flat vector-like 2.5D style with soft shading. Full body, standing, three-quarter view turned slightly to the right, eyes open, gentle smile, [hands together in a respectful wai greeting]. Transparent background, soft oval shadow under the feet, 1024x1024, no text.

### 3.3 พาสปอร์ตเปิดและตราประทับ — จำเป็น

- `public/assets/passport-open.png` — 1400 × 1000 px, PNG โปร่งใส: พาสปอร์ตเล่มเปิดสองหน้า มองจากด้านบนเอียงเล็กน้อย ปกสีน้ำเงิน #2B3BBA ขอบทอง หน้ากระดาษสีครีมว่างทั้งสองหน้า (โค้ดจะเขียนชื่อและวางรูปเอง) หน้าซ้ายมีกรอบวงกลมว่างสำหรับรูปโปรไฟล์ ไม่มีตัวอักษร
- `public/assets/passport-stamp.png` — 600 × 600 px, PNG โปร่งใส: ตราประทับหมึกวงกลมสีแดงชาด ลายดอกบัวและเจดีย์ตรงกลาง ขอบหมึกไม่เรียบเหมือนประทับจริง ไม่มีตัวอักษร
- (ไม่บังคับ) `public/assets/passport-stamp-tool.png` — 600 × 600 px, PNG โปร่งใส: ตรายางด้ามไม้มองเฉียง ใช้ทำแอนิเมชันกดลงบนพาสปอร์ต

Prompt ตั้งต้น:
> Open passport booklet seen from above at a slight angle, royal blue cover with thin gold edging, two blank cream pages, an empty round photo frame on the left page, soft paper shading, 2.5D game item style, transparent background, no text, 1400x1000.

> Round red-vermilion ink rubber stamp mark, lotus flower and small stupa in the center, double ring border, uneven ink texture like a real stamp, transparent background, no text, 600x600.

### 3.4 ไอคอนระดับสมาชิก 3 แบบ — ไม่บังคับ (ตอนนี้ใช้ emoji)

- `public/assets/role-volunteer.png`, `role-staff.png`, `role-monk.png` — 512 × 512 px, PNG โปร่งใส, ไอคอนกลมแบบเกมสไตล์เดียวกัน: อาสาสมัคร (มือประคองดอกบัว), เจ้าหน้าที่ (ป้ายชื่อคล้องคอกับดาว), พระ (บาตรกับจีวรพับ) ไม่มีตัวอักษร

### หน้าเข้าไม่ต้องสร้างภาพใหม่สำหรับ

- ชื่อเกม "ธรรมยาตรา เควสต์" — โค้ดเขียนด้วยฟอนต์ Kanit (AI เขียนภาษาไทยผิดบ่อย)
- ตรา RBK (`rbk-emblem.jpg`), กรอบแรงค์ Bronze (`frame-bronze.webp`), กลีบดอกไม้โปรย (วาดด้วยโค้ด `PetalBurstCanvas`), แสงส่องปุ่ม (ทำด้วย CSS)

## 4. ชุดตราประทับรายวัน 8 แบบ (สมุดตราประทับมุมปฏิทิน)

สมุดตราประทับในแท็บ "การ์ดบุญ" จะเปลี่ยนเป็นปฏิทินเดือนมกราคม 2570 (31 ช่อง) ตอนนี้ช่องที่เช็กอินแล้วใช้ `passport-stamp.webp` แบบเดียวทั้ง 31 วันซึ่งดูซ้ำ ต้องการตราตามประเภทงานของแต่ละวัน ผู้เล่นจะได้เห็นว่าสะสมงานแบบไหนมาแล้วบ้าง

**กติการ่วมทั้ง 8 แบบ (สำคัญ)**
- ตราหมึกทรงกลมเข้าชุดกับ `passport-stamp.webp` เดิม: วงขอบคู่ ลายหมึกไม่เรียบเหมือนกดตรายางจริง ใช้สีหมึกเดียวต่อแบบ
- ลายตรงกลางเป็นภาพสัญลักษณ์เรียบง่าย 1 อย่าง ต้องดูออกเมื่อย่อเหลือ 40 × 40 px บนจอมือถือ ห้ามรายละเอียดเล็กละเอียด
- ห้ามมีตัวอักษรหรือตัวเลขในภาพ (โค้ดจะเขียนวันที่ทับเอง) ห้ามมีใบหน้าคนหรือพระ ใช้สิ่งของแทน
- สีหมึกของแต่ละแบบต้องต่างกันชัด เพื่อให้แยกได้ด้วยตาเมื่อเรียงในปฏิทิน
- ไฟล์: PNG พื้นหลังโปร่งใส 512 × 512 px วางที่ `public/assets/stamps/` ตามชื่อด้านล่าง (Claude จะย่อเป็น WebP ให้เอง)

| ไฟล์ | งาน | วันที่ใช้ | ลายกลาง | สีหมึก |
|---|---|---|---|---|
| `stamp-lantern.png` | จุดประทีป / เตรียมประทีป | 2, 4, 5, 6, 8, 9, 11, 12, 25, 26, 27, 30 (12 วัน) | ประทีปถ้วยมีเปลวไฟ | ส้มทอง #E8890C |
| `stamp-welcome.png` | ต้อนรับพระธุดงค์ | 3, 10, 17, 24 (4 วัน) | พวงมาลัยดาวเรืองโค้งเหนือทางเดินโรยกลีบ | เหลืองหญ้าฝรั่น #D99A00 |
| `stamp-alms.png` | ตักบาตร / เตรียมตักบาตร | 13, 18, 21, 22, 28, 29 (6 วัน) | บาตรพระมีฝาและถลกบาตร | น้ำเงิน #2B3BBA |
| `stamp-rest.png` | วันพักเติมบุญใจใส | 7, 14, 15, 20, 23 (5 วัน) | ดวงแก้วใสกลมเหนือดอกบัวบาน | เขียวมรกต #059669 |
| `stamp-newyear.png` | บูชาข้าวพระ ปีใหม่ | 1 | ถาดภัตตาหารมีฝาครอบ มีประกายดาวเล็ก ๆ | แดงชาด #C2362B |
| `stamp-sanghadana.png` | ถวายสังฆทาน | 16 | ถังสังฆทานมีจีวรพับวางด้านบน | ม่วงคราม #6D3FB5 |
| `stamp-birthday.png` | ชิตังเม วันคล้ายวันเกิดคุณยาย | 19 | ดอกบัวชมพูช่อใหญ่กับประทีปเล็กสองดวง (ไม่มีรูปบุคคล) | ชมพูบานเย็น #C0267A |
| `stamp-finale.png` | ชิตังเม จุดประทีปวัดพระธรรมกาย (วันสุดท้าย) | 31 | มหาธรรมกายเจดีย์ทรงโดมมีรัศมี ล้อมด้วยประทีป | ทองเข้ม #B8860B, ขอบหนาและแฉกรัศมีรอบวง ให้ดูพิเศษกว่าแบบอื่น |

Prompt ตั้งต้น (เปลี่ยนเฉพาะลายกลางและสีหมึก):
> Round rubber-stamp ink mark, double ring border, uneven ink texture like a real stamp pressed on paper, single ink color {สีหมึก}, centered simple bold icon of {ลายกลาง}, flat and readable at very small size, no text, no numbers, no faces, transparent background, 512x512.

ส่งทั้ง 8 แบบพร้อมกันในชุดเดียว เพื่อให้ลายเส้นและน้ำหนักหมึกเท่ากัน

## 5. ภาพเสริมให้ดูเป็นเกม: หีบบุญ แท่นอันดับ หมุดตำแหน่ง (ไม่บังคับ)

มาจากการปรับ 4 แท็บตาม reference ของ GameFeelings (Crossy Road หน้าอันดับ และเกมแผนที่ด่าน) โค้ดทำงานได้โดยไม่มีภาพชุดนี้ (ใช้ภาพตราและ CSS แทนไปก่อน) เมื่อภาพมาถึง Claude จะย่อเป็น WebP และใส่แทนให้

**กติการ่วม**
- สไตล์เดียวกับฉากเกาะลอยฟ้าและพาสปอร์ตเดิม: 2.5D การ์ตูนนุ่ม ขอบหมึกน้ำเงินเข้ม #172033 หนาเล็กน้อย แสงกลางวัน โทนฟ้า #11A2FC ทอง #FCBD1E ขาวนวล
- ห้ามมีตัวอักษรหรือตัวเลขในภาพ ห้ามมีใบหน้าคนหรือพระ
- ไม่มีของที่ชวนเสี่ยงโชค (ห้ามเหรียญเงิน เพชร กาชา ป้าย "FREE") เพราะเกมนี้เป็นงานบุญแบบ White-Hat
- PNG พื้นหลังโปร่งใส ส่งไฟล์ขนาดตามตาราง วางที่ `public/assets/game/`

### 5.1 กล่องบุญรางวัลบนเส้นทาง 3 ระดับ (แท็บเส้นทาง: หมุดวันที่ 7, 15, 31)

แต่ละระดับมี 2 ไฟล์: ปิด (ยังไม่ถึง) และเปิด (ถึงแล้ว มีแสงทองและกลีบดอกไม้ลอยออกมา) ระดับสูงขึ้นต้องดูหรูขึ้นชัดเจน

| ไฟล์ | วัน | ลักษณะ |
|---|---|---|
| `merit-box-1-closed.png` / `merit-box-1-open.png` | 7 | ผอบไม้สักลายไทยเรียบ ฝาโค้ง ผูกริบบิ้นผ้าสีฟ้า |
| `merit-box-2-closed.png` / `merit-box-2-open.png` | 15 | ผอบลงรักปิดทอง ลายกนก มีพวงมาลัยดาวเรือง |
| `merit-box-3-closed.png` / `merit-box-3-open.png` | 31 | บุษบกทองยอดแหลมขนาดเล็ก ล้อมด้วยประทีปและดอกบัว เปิดแล้วมีรัศมีทอง |

ขนาด 512 × 512 px มุมมองเฉียงลงเล็กน้อย 3/4 ให้ตั้งบนเส้นทางได้

Prompt ตั้งต้น:
> Cute 2.5D game reward box, Thai temple style {ลักษณะ}, {closed lid | lid open with warm golden light and floating lotus petals}, soft daylight, thick dark navy outline, sky blue and gold palette, three-quarter view, no text, no coins, no gems, no faces, transparent background, 512x512.

### 5.2 แท่นอันดับ 3 ขั้น (แท็บแข่งขัน: อันดับ 1–3)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `podium.png` | 1024 × 512 px | แท่นหิน/ทองบนเกาะลอยฟ้าเล็ก ๆ 3 ขั้น ขั้นกลางสูงสุด (ทอง) ซ้ายรอง (เงิน) ขวาต่ำสุด (ทองแดง) ด้านบนแต่ละขั้นเว้นที่ว่างวงกลมไว้วางรูปโปรไฟล์ หน้าแท่นเรียบไม่มีตัวเลข (โค้ดจะเขียนเลขทับเอง) มีเมฆและดอกดาวเรืองประดับฐาน |

Prompt ตั้งต้น:
> Three-step winners podium on a small floating sky island, center step tallest in gold, left step silver, right step bronze, flat empty tops for placing round avatars, plain fronts with no numbers, Thai festive marigold garlands at the base, soft clouds, 2.5D cartoon, thick dark navy outline, daylight sky palette, no text, no people, transparent background, 1024x512.

### 5.3 หมุด "คุณอยู่ตรงนี้" (แท็บเส้นทาง: วางรูปโปรไฟล์บนวงกลมของวันนี้)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `you-are-here.png` | 256 × 320 px | หมุดแผนที่ทรงหยดน้ำกลับหัวสีทอง ด้านในเป็นช่องวงกลมโปร่งใส (เจาะทะลุ) ให้โค้ดวางรูปโปรไฟล์ไว้ข้างหลังได้ มีประกายดาวเล็ก 2–3 ดวงรอบหมุด และเงาวงรีจาง ๆ ใต้ปลายหมุด |

Prompt ตั้งต้น:
> Map pin marker shaped like an upside-down teardrop, polished gold with thick dark navy outline, large perfectly round transparent hole in the head to frame an avatar photo behind it, two small sparkles around, soft oval shadow under the tip, 2.5D cartoon game style, no text, transparent background, 256x320.

ส่งข้อ 5.1 ทั้ง 6 ไฟล์ในชุดเดียวกันเพื่อให้ลายเส้นเท่ากัน ข้อ 5.2 และ 5.3 ส่งแยกได้

## 6. ภาพเสริมสำหรับแท็บเส้นทาง ดวงบุญ ความปลื้ม และตราประทับ (ไม่บังคับ)

ใช้กับงานที่เหลือ 4 ข้อ: แท็บเส้นทาง, ดาวบินเข้าตัวนับ, แท็บความปลื้ม, ตราประทับกระแทกลงการ์ด โค้ดทำงานได้โดยไม่มีภาพชุดนี้ (ตอนนี้ใช้ CSS และ emoji ⭐ 🙏 ✨ ❤️ ซึ่งแต่ละยี่ห้อมือถือวาดไม่เหมือนกัน) เมื่อภาพมาถึง Claude จะย่อเป็น WebP และใส่แทนให้

**กติการ่วม:** เหมือนข้อ 5 ทุกข้อ (สไตล์ 2.5D การ์ตูนนุ่ม ขอบหมึกน้ำเงินเข้ม #172033, ไม่มีตัวอักษร/ตัวเลข/ใบหน้า, ไม่มีเหรียญ/เพชร/กาชา, PNG พื้นใสแท้, วางที่ `public/assets/game/`) และ **ต้องอ่านออกตอนย่อเหลือ 24–32 px** จึงต้องเป็นรูปทรงชัด ไม่มีรายละเอียดเล็ก

เรียงตามลำดับที่จะใช้ (แท็บเส้นทางทำก่อน)

### 6.1 หินก้าวบนเส้นทาง 2 แบบ (แท็บเส้นทาง: วงกลมของแต่ละวัน)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `route-stone.png` | 256 × 256 px | หินกลมแบนมีหญ้าขอบ มองเฉียงจากบน ผิวบนเรียบว่าง (โค้ดเขียนเลขวันทับ) ใช้กับวันที่ยังไม่ถึงและวันนี้ |
| `route-stone-done.png` | 256 × 256 px | หินก้อนเดียวกันทุกมุม แต่มีดอกบัวบานเล็ก ๆ และประกายทองจาง ๆ ที่ขอบ ผิวบนยังว่างตรงกลาง ใช้กับวันที่เช็กอินแล้ว |

> Round flat stepping stone with a grassy rim, seen from slightly above, {plain empty flat top | same stone with a small blooming lotus at the edge and faint golden sparkles, flat top still empty in the center}, 2.5D cartoon game style, thick dark navy outline, daylight sky palette, readable at 32px, no text, no numbers, transparent background, 256x256.

ทำ 2 ไฟล์นี้ในชุดเดียวกันให้ทรงหินเท่ากันเป๊ะ (โค้ดจะสลับภาพในตำแหน่งเดิม)

### 6.2 ดวงบุญ (ใช้แทน ⭐ ทุกแท็บ และเป็นตัวที่บินเข้าตัวนับ)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `merit-star.png` | 256 × 256 px | ดาวห้าแฉกสีทองมุมมน อ้วนนุ่ม ตรงกลางมีดอกบัวเล็กสีขาวนวล มีแสงเรือง ไม่ใช่เหรียญ |

> Chunky rounded five-point star in warm gold with a small cream lotus in the center, soft glow, thick dark navy outline, 2.5D cartoon game icon, not a coin, readable at 24px, no text, transparent background, 256x256.

### 6.3 ปุ่มรีแอคชัน 3 แบบ (แท็บความปลื้ม: ปุ่ม สาธุ / ปลื้ม / กำลังใจ และ "+1" ที่ลอยขึ้น)

| ไฟล์ | ขนาด | แทน emoji | ลักษณะ |
|---|---|---|---|
| `react-sadhu.png` | 192 × 192 px | 🙏 | มือสองข้างพนมไหว้ ถือดอกบัวตูม (เห็นแค่มือ ไม่มีใบหน้า) |
| `react-joy.png` | 192 × 192 px | ✨ | ดอกบัวบานมีประกายดาวพุ่งออก 3–4 ดวง สีฟ้ากับทอง |
| `react-heart.png` | 192 × 192 px | ❤️ | หัวใจสีชมพูแดงอ้วนนุ่ม มีกลีบบัวสองกลีบโอบด้านล่าง |

> Cute 2.5D sticker icon, {two hands pressed together in a Thai wai holding a lotus bud, hands only | a blooming lotus bursting with three small sparkles in sky blue and gold | a soft chubby rose-red heart cradled by two lotus petals}, thick dark navy outline, readable at 28px, no faces, no text, transparent background, 192x192.

ทำ 3 ไฟล์ในชุดเดียวกันให้ขนาดและน้ำหนักเส้นเท่ากัน

### 6.4 หมึกกระจายตอนประทับตรา (แท็บการ์ดบุญ: วางหลังตราตอนกระแทกลง)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `stamp-ink-burst.png` | 512 × 512 px | วงหมึกแตกกระจายรอบนอก สีแดงชาด #C2410C ตรงกลางโล่งเป็นวงกลมว่างกว้างราวครึ่งภาพ (ตราจะวางทับตรงนั้น) มีหยดหมึกเล็กกระเด็นออก 6–8 หยด |

> Ink splash ring like a rubber stamp hitting paper, vermilion red ink, irregular splattered outer edge with 6 to 8 small droplets flying outward, large empty transparent circle in the middle about half the image width, flat 2D, no text, transparent background, 512x512.

## 7. มินิเกมเก็บกลีบดาวเรือง: ของที่ตกลงมา เอฟเฟกต์ และป้ายสถิติ

ตอนนี้มินิเกม (`LanternMiniGameModal.tsx`) ใช้อีโมจิ 🌼 🏮 🏆 ซึ่งหน้าตาต่างกันในแต่ละเครื่องและไม่เข้ากับภาพชุดอื่นของแอป ชุดนี้ใช้แทนอีโมจิทั้งหมด ทุกไฟล์ใช้สไตล์เดียวกับชุด 5–6: การ์ตูน 2.5D เส้นขอบน้ำเงินเข้มหนา (#172033) โทน RBK Daylight Sky ไม่มีตัวหนังสือ พื้นหลังโปร่งใส (ยกเว้นภาพ 7.5) ส่งเป็น PNG ไว้ที่ `public/assets/game/` (ฝั่ง Claude จะย่อเป็น WebP เอง)

### 7.1 กลีบดาวเรือง 3 แบบ (ของที่ตกลงมาให้แตะเก็บ)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `petal-marigold-1.png` | 256 × 256 px | ดอกดาวเรืองสีส้มทองบานเต็มดอก มองตรงจากด้านบน |
| `petal-marigold-2.png` | 256 × 256 px | ดอกเดียวกัน เอียงราว 30° เห็นด้านข้างเล็กน้อย |
| `petal-marigold-3.png` | 256 × 256 px | กลีบดาวเรืองหลุดออกมา 3–4 กลีบรวมกันเป็นกระจุก |

> Cute 2.5D game pickup, {a fully bloomed orange-gold marigold seen from above | the same marigold tilted about 30 degrees | a small cluster of three or four loose marigold petals}, thick dark navy outline, soft highlight, readable at 40px on a sky-blue background, no text, transparent background, 256x256.

ทำ 3 ไฟล์ในชุดเดียวกันให้ขนาดดอกและน้ำหนักเส้นเท่ากัน ต้องมองเห็นชัดทั้งบนฟ้าสีฟ้าและฟ้ายามเย็น

### 7.2 โคมลอย (ของพิเศษ ได้คะแนนสูง)

> **ไม่ใช้กับงานใหม่ (23-12-2569):** ประทีปของงานเป็นโคมตั้ง ไม่ใช่โคมลอย งานใหม่ใช้ข้อ 7.7 และ 7.8 (เกมช่วงที่ 1 ใช้ภาพเดิมต่อ)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `lantern-sky.png` | 256 × 320 px | โคมลอยกระดาษสีครีมทองทรงสูง มีแสงเทียนเรืองจากข้างใน และวงแสงอ่อนรอบโคม |

> Thai sky lantern (khom loi) made of cream-gold paper, tall rounded shape, warm candle glow inside, soft halo around it, 2.5D cartoon game item, thick dark navy outline, clearly more special than a flower, no text, transparent background, 256x320.

### 7.3 ประกายตอนแตะเก็บ (2 ขนาด)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `collect-burst.png` | 256 × 256 px | ประกายสีทองแตกออกเป็นวง 6–8 แฉก ตรงกลางโล่ง ใช้ตอนเก็บดอกไม้ |
| `collect-burst-big.png` | 512 × 512 px | ประกายแบบเดียวกันแต่ใหญ่และฟุ้งกว่า มีกลีบดาวเรืองเล็ก ๆ ปลิวออก ใช้ตอนเก็บโคมและคอมโบสูง |

> Radial burst of golden sparkles, {six to eight sharp rays, small and crisp | a larger, softer burst with tiny marigold petals flying outward}, empty transparent center, flat 2D game VFX, no outline needed, no text, transparent background, {256x256 | 512x512}.

### 7.4 ป้าย "สถิติใหม่" (หน้าจบเกม แทน 🏆)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `new-best-badge.png` | 512 × 256 px | ริบบิ้นแพรสีทองโค้งพาดกลางภาพ มีดอกบัวและดาวประกายสองข้าง แถบกลางริบบิ้นว่างไว้ (โค้ดจะเขียนคำว่า "สถิติใหม่!" ทับเอง) |

> Celebratory curved golden ribbon banner with a lotus and sparkles on each side, the center band of the ribbon left plain and empty for text overlay, 2.5D cartoon game style, thick dark navy outline, no text, no letters, transparent background, 512x256.

### 7.5 พื้นหลังฉากมินิเกม (ไม่บังคับ)

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `minigame-bg.png` | 1080 × 1920 px | ท้องฟ้ายามเย็นโทนฟ้าไล่ไปส้มอ่อน มีเส้นทางเดินธุดงค์และแนวต้นไม้จาง ๆ ที่ขอบล่าง ช่วงกลางภาพต้องเรียบโล่ง เพราะเป็นพื้นที่ที่ของตกลงมา |

> Vertical mobile game background, gentle evening sky fading from sky blue to soft peach, a faint walking path and soft tree line along the bottom edge, the middle area plain and uncluttered, low contrast so falling items stay readable, no people, no text, 1080x1920.

### 7.6 ดวงประทีปจุดไฟสว่าง (แทน `lantern-sky` ที่ดูซีด)

> **ไม่ใช้กับงานใหม่ (23-12-2569):** ประทีปของงานเป็นโคมตั้ง ไม่ใช่โคมลอย งานใหม่ใช้ข้อ 7.7 และ 7.8 (เกมช่วงที่ 1 ใช้ภาพเดิมต่อ)

โคมเดิม (`lantern-sky.webp`) เป็นกระดาษสีครีมอ่อน เส้นขอบบางสีน้ำตาล แสงข้างในจาง พอวางบนพื้นมืดของมินิเกม (ท้องฟ้ายามค่ำ #0F172A และการ์ดเข้าเกมบนแท็บเส้นทาง) จะดูซีดเป็นสีเทา แพ้กลีบดาวเรืองที่สีสดกว่า ทั้งที่โคมเป็นของพิเศษได้ +3 ภาพใหม่ต้องเป็น "ของที่เด่นที่สุดบนจอ"

| ไฟล์ | ขนาด | ลักษณะ |
|---|---|---|
| `lantern-lit.png` | 512 × 640 px | โคมลอยทรงสูงเหมือนเดิม แต่จุดไฟแล้ว: ตัวโคมเรืองแสงจากข้างในเป็นสีอำพันส้มทอง (กลางโคมสว่างเกือบเหลืองขาว ไล่ออกเป็นส้มที่ขอบ) เห็นเปลวเทียนเล็ก ๆ ที่ปากโคมด้านล่าง มีโครงไม้ไผ่บาง ๆ เป็นเส้นแบ่งกลีบโคม เส้นขอบนอกสีน้ำเงินเข้มหนา (#172033) แบบเดียวกับกลีบดาวเรือง มีวงแสงอุ่นจาง ๆ รอบโคม |

> Thai sky lantern (khom loi), lit and glowing brightly from inside, warm amber-orange paper with a near-white golden hot core in the middle fading to deeper orange at the edges, a small visible candle flame at the bottom opening, thin bamboo ribs dividing the paper panels, thick dark navy outline (#172033) like a cute 2.5D mobile game pickup item, a soft warm halo around the lantern that fades fully to transparent, saturated and high contrast so it stands out on a dark night-sky background and on a light evening sky, clearly the most special item on screen, no text, no string, no hands, transparent background, 512x640.

ข้อกำหนด:
- **ต้องเด่นบนพื้นมืด:** ลองวางบนสี #0F172A แล้วต้องดูสว่างเหมือนไฟจริง ไม่ใช่สีเทาหรือครีมซีด
- **ต้องยังชัดบนพื้นสว่าง:** วางบนฟ้าสีฟ้า (#7DD3FC) แล้วยังเห็นรูปทรงชัดเพราะเส้นขอบน้ำเงินเข้ม
- **วงแสงรอบโคม** ให้จางจนโปร่งใสเองก่อนถึงขอบภาพ ห้ามเป็นกรอบสี่เหลี่ยมหรือมีขอบดำ/ขาวรอบ (ฝั่งโค้ดใส่เงาเรืองเพิ่มได้อยู่แล้ว)
- **สัดส่วนเท่าเดิม** (กว้าง : สูง = 4 : 5) และโคมกินพื้นที่ราว 75% ของภาพ เพื่อวางแทนตำแหน่งเดิมได้ทันที
- อ่านรูปทรงออกตั้งแต่ขนาด 40 px (ตอนตกลงมาในเกม) จนถึง 60 px (การ์ดวิธีได้คะแนน)
- ห้ามมีเชือก มือ ตัวหนังสือ หรือฉากหลัง

ฝั่ง Claude จะย่อเป็น `lantern-lit.webp` แล้วเปลี่ยนทุกจุดที่ใช้โคม (ของตกในเกม การ์ดวิธีได้คะแนน การ์ดเข้าเกมบนแท็บเส้นทาง และโคมที่บินเข้าคะแนน) ไฟล์เดิม `lantern-sky.webp` เก็บไว้ก่อนจนกว่าจะเทียบแล้วพอใจ

### 7.7 โคมประทีปแบบโคมตั้ง (แทน `lantern-sky` และ `lantern-lit` · 23-12-2569) — จำเป็น

**ยกเลิกภาพข้อ 7.2 และ 7.6** เพราะเป็นโคมลอย ประทีปของงานธรรมยาตราเป็น **โคมตั้ง**: โป๊ะแก้วใสครอบเทียน ตั้งบนขาไม้กลึง วางเรียงเป็นแถวบนพื้น

**ภาพต้นแบบ (แนบทั้ง 3 ภาพตามลำดับ)**

| ลำดับ | ไฟล์ | ใช้เป็นแบบเรื่อง |
|---|---|---|
| 1 | `docs/image-refs/standing-lamp-ref-1.jpg` | **รูปทรงหลัก** เห็นโคมครบทั้งใบ (ตัดจากภาพถ่ายงานจริง 07-02) |
| 2 | `docs/image-refs/standing-lamp-ref-2.jpg` | เนื้อแก้วใส ข้อต่อ และฐานจากอีกมุม (ตัดจากภาพถ่ายงานจริง 06-01) |
| 3 | `docs/image-refs/standing-lamp-style.png` | **สายภาพวาดเท่านั้น** คือตราช่วงที่ 1 ที่เคยทำ ไม่ต้องเอาวงทอง ดอกบัว ใบบัว และขาสีทองมาด้วย |

**รูปทรงที่ต้องตรงกับภาพถ่าย**
- โป๊ะแก้วใสทรงป่อง ปากบนเปิดและแคบกว่าตัว ก้นสอบลงหาขา มีร่องกลีบจาง ๆ ช่วงบน และเส้นรอบโป๊ะ 1 เส้นช่วงล่าง
- เทียนสีเหลืองทองเล่มเดียว ตั้งตรงกลางโป๊ะ
- ขาไม้กลึงสีไม้อ่อน เอวคอด มีข้อกลมใกล้ฐาน **ไม่ใช่โลหะสีทอง**
- ฐานไม้กลมแบน กว้างใกล้เคียงกับโป๊ะ
- ย่อความยาวขาลงเล็กน้อยได้ ให้ทั้งใบกว้าง : สูงราว 1 : 2 เพื่อให้ยังดูออกตอนแสดงเล็ก 40 px

**ไฟล์ที่ต้องได้**

| ไฟล์ (วางใน `public/assets/game/`) | ขนาด | ลักษณะ |
|---|---|---|
| `lamp-stand-lit.png` | 512 × 896 px | จุดแล้ว: เปลวเทียนสว่าง แสงอำพันทองเต็มโป๊ะแก้ว ใจกลางเกือบขาว มีวงแสงอุ่นจาง ๆ รอบโป๊ะ |
| `lamp-stand-unlit.png` | 512 × 896 px | ยังไม่จุด: ใบเดียวกันทุกอย่าง มีเทียนกับไส้เทียน แต่ไม่มีเปลวไฟและไม่มีแสง แก้วใสออกฟ้าอ่อน |

**ข้อกำหนด**
- **สองภาพต้องซ้อนกันพอดี:** โป๊ะ เทียน ขา และฐานอยู่ตำแหน่งและขนาดเดียวกัน เพราะเกมจะสลับภาพตอนแตะให้ไฟติด
- มุมมองตรงด้านหน้า เห็นปากโป๊ะและฐานเป็นวงรีบาง ๆ โคมตั้งตรงกึ่งกลางภาพ สูงราว 88% ของภาพ ขอบล่างของฐานห่างขอบภาพราว 40 px
- เส้นขอบนอกน้ำเงินเข้มหนา (#172033) แบบเดียวกับกลีบดาวเรือง
- พื้นหลังโปร่งใส วงแสงต้องจางหมดก่อนถึงขอบภาพ
- ลองวางบน #0F172A และ #7DD3FC แล้วต้องเห็นรูปทรงชัดทั้งสองภาพ รวมถึงแบบที่ยังไม่จุด
- ห้ามมี: โคมกระดาษ โคมลอย หูแขวน พู่ เชือก มือ คน ดอกบัว ตัวหนังสือ เงาตกพื้น

**วิธีสร้าง:** ทำภาพที่จุดแล้วก่อนและให้ผู้ใช้ดู พอผ่านแล้วสร้างภาพที่ยังไม่จุดในแชตเดิม โดยแนบภาพที่จุดแล้วให้แก้เฉพาะไฟ

Prompt ภาพที่จุดแล้ว (แนบ 3 ภาพตามตาราง):
> A single standing glass candle lamp for a bright 2.5D mobile game, centered on a fully transparent background, 512x896. Copy the real lamp's shape from the first and second attached photos: a clear bulbous glass globe with an open, narrower rim at the top, faint vertical petal-shaped flutes on the upper half and one thin ring around the lower half, tapering down into a turned light-wood stand with a slim waist and a rounded joint near the bottom, on a flat round wooden base about as wide as the globe. One golden-yellow candle stands upright inside the glass. Use the third attached image only for the drawing style of the glass and candle; do not include its gold ring, lotus, leaves or gold metal stand. The candle is lit: a bright flame, warm amber-gold light filling the glass with a near-white core, and a soft warm halo around the globe that fades fully to transparent before the canvas edge. Straight-on front view, overall lamp proportion about 1:2 (width to height), filling about 88% of the canvas height. Thick dark navy outline (#172033), clean simple shapes readable at 40 px. It is a lamp standing on the ground, not a sky lantern, not a paper lantern, not a hanging lantern. No handle, no tassel, no string, no hands, no people, no text, no ground shadow, no background.

Prompt ภาพที่ยังไม่จุด (แชตเดิม แนบภาพที่จุดแล้ว):
> The exact same lamp as the attached image, unlit. Remove only the flame, the glow inside the glass and the halo around it; keep the candle with a small dark wick. The glass is clear with a faint cool blue tint and simple white highlights. Keep the globe, candle, stand, base, outline, size and position exactly the same so the two images overlap perfectly. Transparent background, 512x896.

**เมื่อเสร็จ:** วาง PNG 2 ไฟล์ตามชื่อ `git add` เฉพาะ 2 ไฟล์นี้ แล้ว commit ด้วยข้อความ `assets: standing glass lamp lit and unlit (section 7.7)` ไม่ต้องแปลง WebP ไม่ต้องแก้โค้ด และยังไม่ต้องลบไฟล์โคมลอยเดิม

**หลังได้ภาพ Claude จะ:** แปลง WebP แล้วใช้ในมินิเกมจุดประทีปของช่วงที่ 2 (เริ่ม 8 ม.ค.) ส่วนหมุดวันจุดประทีปใช้แบบเล็กในข้อ 7.8 (เกมช่วงที่ 1 และการ์ดเข้ามินิเกมใช้ `lantern-lit.webp` เดิมต่อ ตามที่เจ้าของงานตัดสินใจ)

### 7.8 โคมประทีปแบบเล็ก (โป๊ะกลม ขาตั้งเล็ก · 23-12-2569) — จำเป็น

ประทีปของงานมี 2 แบบ: **โคมตั้ง** (ข้อ 7.7) วางเรียงบนพื้น และ **แบบเล็ก** ที่ผู้ร่วมงานถือด้วยสองมือ แบบเล็กเป็นโป๊ะแก้วกลม **มีขาตั้งเหมือนโคมตั้งแต่เล็กลง** (ในภาพถ่ายมือบังขาไว้) ทรงกลมและขาสั้นจึงดูออกง่ายตอนแสดงเล็ก ๆ

**ภาพต้นแบบ (แนบตามลำดับ)**

| ลำดับ | ไฟล์ | ใช้เป็นแบบเรื่อง |
|---|---|---|
| 1 | `docs/image-refs/small-lamp-ref-1.jpg` | **รูปทรงโป๊ะ** มุมตรงด้านข้าง (ขาอยู่ในมือ มองไม่เห็น) |
| 2 | `docs/image-refs/small-lamp-ref-2.jpg` | เนื้อแก้ว ปากโป๊ะ และเส้นรอบโป๊ะจากมุมเอียง |
| 3 | `lamp-stand-lit.png` ที่ผ่านแล้วจากข้อ 7.7 | **แบบของขาและฐานไม้** (ย่อให้เล็กและสั้นลง) รวมถึงสายภาพ เส้นขอบ สีเทียน และสีแสง |

**รูปทรงที่ต้องตรงกับภาพถ่าย**
- โป๊ะแก้วใสเกือบกลม ปากบนตัดเรียบและเปิดกว้าง มีเส้นรอบโป๊ะ 1 เส้นตรงกลาง ก้นโป๊ะต่อลงขาตั้ง
- เทียนเหลืองเล่มเดียวตั้งกลางโป๊ะ ปลายเปลวไฟอยู่ใกล้ปากโป๊ะหรือโผล่พ้นขึ้นมาเล็กน้อย
- ขาไม้กลึงและฐานไม้กลมแบบเดียวกับโคมตั้ง แต่เล็กและสั้นกว่า ขารวมฐานสูงราวครึ่งหนึ่งของความสูงโป๊ะ ฐานแคบกว่าโป๊ะ
- **ไม่ต้องวาดมือ** (มือในภาพถ่ายเป็นแค่คนถือ)

**ไฟล์ที่ต้องได้**

| ไฟล์ (วางใน `public/assets/game/`) | ขนาด | ลักษณะ |
|---|---|---|
| `lamp-small-lit.png` | 512 × 704 px | จุดแล้ว: เปลวไฟสว่าง แสงอำพันทองเต็มโป๊ะ มีวงแสงอุ่นจาง ๆ รอบโป๊ะ |
| `lamp-small-unlit.png` | 512 × 704 px | ยังไม่จุด: ใบเดียวกันทุกอย่าง มีไส้เทียน แต่ไม่มีเปลวไฟและไม่มีแสง แก้วใสออกฟ้าอ่อน |

**ข้อกำหนด:** ใช้ข้อกำหนดของข้อ 7.7 ทั้งเรื่องสองภาพซ้อนกันพอดี เส้นขอบ #172033 พื้นโปร่งใส การลองวางบนพื้นมืดและสว่าง และสิ่งที่ห้ามมี ต่างกันแค่ตัวโป๊ะกว้างราว 75% ของภาพ

Prompt ภาพที่จุดแล้ว (แนบ 3 ภาพตามตาราง):
> A small glass candle lamp on a short stand for a bright 2.5D mobile game, centered on a fully transparent background, 512x704. Copy the glass globe's shape from the first and second attached photos: a clear, almost spherical glass globe with a wide open, flat-cut rim at the top, one thin ring around the middle of the globe, narrowing at the bottom where it meets the stand. The hands in the photos hide the stand: draw it as a smaller, shorter version of the turned light-wood stand and flat round wooden base in the third attached image, with the stand and base together about half the height of the globe and the base narrower than the globe. One golden-yellow candle stands upright inside, its flame reaching the level of the rim or slightly above it. Match the drawing style, outline, candle color and glow of the third attached image so both lamps look like one set. The candle is lit: a bright flame, warm amber-gold light filling the glass with a near-white core, and a soft warm halo around the globe that fades fully to transparent before the canvas edge. Straight-on front view, the globe about 75% of the canvas width. Thick dark navy outline (#172033), clean simple shapes readable at 40 px. No hands, no people, no handle, no tassel, no paper lantern, no sky lantern, no text, no ground shadow, no background.

Prompt ภาพที่ยังไม่จุด (แชตเดิม แนบภาพที่จุดแล้ว):
> The exact same lamp as the attached image, unlit. Remove only the flame, the glow inside the glass and the halo around it; keep the candle with a small dark wick. The glass is clear with a faint cool blue tint and simple white highlights. Keep the globe, candle, stand, base, outline, size and position exactly the same so the two images overlap perfectly. Transparent background, 512x704.

**เมื่อเสร็จ:** วาง PNG 2 ไฟล์ตามชื่อ `git add` เฉพาะ 2 ไฟล์นี้ แล้ว commit ด้วยข้อความ `assets: small glass lamp lit and unlit (section 7.8)` ไม่ต้องแปลง WebP และไม่ต้องแก้โค้ด

**หลังได้ภาพ Claude จะ:** ใช้แบบเล็กบนหมุดวันจุดประทีป (วันที่ 5, 12, 31) เพราะแสดงเล็กแล้วยังชัด

## 8. น้องหมีขาว RBK และอาคารอนุสรณ์สถานโลตัสแลนด์ (บรีฟน้องนิ ครั้งที่ 3 · 20-12-2569)

ข้อเสนอรอบนี้เปลี่ยนตัวนำทางจากพระเป็น **น้องหมีขาว RBK** (มาสคอตของ RBK ที่เพจ RBK update ใช้อยู่แล้ว) และเปลี่ยนอาคารกลางเกาะหน้าเปิดเกมจากเจดีย์โดมทองเป็น **อนุสรณ์สถานมหาวิหารพระมงคลเทพมุนี (โลตัสแลนด์)** อ.สองพี่น้อง จ.สุพรรณบุรี จุดที่ 1 ของเส้นทาง

ส่วนที่ไม่ต้องสร้างภาพ Claude ทำในโค้ดเอง: ป้าย "RBK VOLUNTEER", พระเดินธุดงค์บนหมุดวันต้อนรับพระ (วันที่ 3, 10, 17, 24 ใช้ภาพพระเดิม) และโคมจุดไฟบนหมุดวันจุดโคม (วันที่ 5, 12, 31 ใช้ `lantern-lit.webp` ที่มีอยู่แล้ว)

### 8.1 น้องหมีขาว 3 ท่า (แทนพระนำทางในหน้าเข้า) — จำเป็น

- ภาพต้นแบบตัวละคร: `docs/image-refs/rbk-bear-ref-1.jpg` และ `rbk-bear-ref-2.jpg` (ครอปจากโพสต์เพจ RBK update) **ส่งทั้ง 2 ภาพให้ Gemini ทุกครั้ง** ให้หน้าตาและชุดเหมือนเดิม
- ลักษณะที่ต้องคงไว้:
  - หมีขนขาวฟู หัวกลมโต หูกลมด้านในสีชมพู แก้มชมพู ตาโตสีน้ำตาลเข้มมีประกาย จมูกดำเล็ก ยิ้มเปิดปาก
  - เสื้อเชิ้ตขาวคอจีน ทับด้วยเสื้อกั๊กสีฟ้า (#38BDF8 ถึง #0EA5E9) ซิปหน้า กระเป๋าสองข้าง
  - เหรียญ RBK ห้อยคอ: วงกลมแดงขอบหยัก ข้างในวงฟ้าและจุดเหลืองตรงกลาง
  - กระเป๋าเป้สีน้ำเงินเข้ม (#2B3BBA), นาฬิกาข้อมือสีฟ้า, กางเกงคาร์โก้ขาว, รองเท้าผ้าใบขาว
- **ตัดออก:** ตัวหนังสือบนเสื้อกั๊กและธงชาติบนอก (ทำเป็นแผ่นป้ายสีแดงเรียบ ๆ แทนได้), วงแสงหมุนรอบตัว, ฉากหลัง
- สไตล์: เรนเดอร์ขนนุ่มแบบต้นฉบับได้ แต่ต้องอ่านง่ายเมื่อย่อเหลือสูง 220 px (ขนาดจริงบนจอมือถือ) จึงต้องมีเงาและขอบตัวชัดพอจะแยกจากฉากฟ้าอ่อน
- ขนาด: 1024 × 1024 px, PNG พื้นหลังโปร่งใส ยืนเต็มตัว เท้าห่างขอบล่างประมาณ 40 px หันเฉียงไปทางขวาเล็กน้อย (กล่องคำพูดอยู่ทางขวา) มีเงาวงรีจาง ๆ ใต้เท้า

| ไฟล์ | ท่า | ใช้ตอน |
|---|---|---|
| `public/assets/guide-bear-wai.png` | ยืนพนมมือไหว้ ยิ้มอ่อนโยน | ทักทายครั้งแรก "สวัสดีครับ" |
| `public/assets/guide-bear-present.png` | ผายมือขวาออกไปทางขวาระดับอก ยิ้ม | ถามชื่อ / ชี้ปุ่ม "ไปจุดวันนี้" |
| `public/assets/guide-bear-cheer.png` | ยิ้มกว้าง ชูพาสปอร์ตเล่มเล็กสีน้ำเงินขอบทองขึ้นข้างหนึ่ง | หลังประทับตราพาสปอร์ต |

Prompt ตั้งต้น (เปลี่ยนท่าในวงเล็บเหลี่ยม):
> Use the attached character exactly: a cute fluffy white bear mascot with a big round head, round ears with pink insides, pink blush cheeks, big glossy dark-brown eyes, small black nose and an open happy smile. He wears a white mandarin-collar shirt under a sky-blue zip-up vest with two front pockets, a round red scalloped medal with a blue ring and yellow center hanging from the neck, a navy-blue backpack, a light-blue wristwatch, white cargo trousers and white sneakers. No text or flag on the vest (a small plain red patch is fine), no glowing ring around him. Soft 3D plush render, clean silhouette that stays readable at 220px tall. Full body, standing, three-quarter view turned slightly to the right, [hands pressed together in a respectful Thai wai greeting]. Transparent background, soft oval shadow under the feet, 1024x1024, no text.

### 8.2 น้องหมีเดิน (หมุด "จุดวันนี้" บนแท็บเส้นทาง) — จำเป็น

- ไฟล์: `public/assets/bear-walk-sheet.png`
- ขนาด: 1024 × 256 px, PNG พื้นหลังโปร่งใส เป็นแถบ 4 ช่อง ช่องละ 256 × 256 px **เหมือนรูปแบบของ `dhammayatra-monk-walk-sheet.png` ทุกอย่าง** (ส่งไฟล์นี้ให้ Gemini ดูเป็นตัวอย่างการจัดช่อง)
- ทั้ง 4 ช่องเป็นน้องหมีตัวเดียวกับข้อ 8.1 เดินไปทางขวา มองเฉียงด้านข้าง เป็นวงจรก้าวเดินที่วนต่อกันได้: ช่อง 1 ก้าวขาซ้าย, ช่อง 2 ยืนตรงกลางก้าว, ช่อง 3 ก้าวขาขวา, ช่อง 4 ยืนตรงกลางก้าว
- ตัวหมีอยู่ตำแหน่งเดียวกันทุกช่อง ขนาดเท่ากันทุกช่อง เท้าอยู่ระดับเดียวกัน (ห่างขอบล่างประมาณ 20 px) ห้ามเลื่อนไปมา เพราะโค้ดเลื่อนดูทีละช่อง ถ้าตัวขยับ จะเห็นตัวกระตุก
- ไม่มีเงาที่พื้น (โค้ดวาดเงาเอง) และไม่มีตัวอักษร
- จะแสดงที่ขนาด 54–68 px จึงต้องเห็นหัวขาว เสื้อกั๊กฟ้า และเป้น้ำเงินชัด ลดรายละเอียดขนลงได้

Prompt ตั้งต้น:
> Sprite sheet, 4 frames in one horizontal row, each frame exactly 256x256 on a 1024x256 transparent canvas, the same cute white bear mascot from the attached reference (sky-blue vest, red medal, navy backpack, white trousers and sneakers), side three-quarter view walking to the right, a looping walk cycle: frame 1 left foot forward, frame 2 passing pose, frame 3 right foot forward, frame 4 passing pose. The bear is the same size and in the same position in every frame with the feet on the same baseline, bold clean shapes readable at 60px, no ground shadow, no text.

### 8.3 ฉากหน้าเปิดเกม: อาคารอนุสรณ์สถานแทนเจดีย์โดมทอง — จำเป็น

- ไฟล์: `public/assets/onboarding-title-bg.jpg` (ทับไฟล์เดิม)
- ขนาด: 1080 × 1920 px (9:16), JPG
- **วิธีที่ง่ายที่สุด:** ส่งไฟล์เดิม `public/assets/onboarding-title-bg.jpg` ให้ Gemini แล้วสั่งให้ "เปลี่ยนเฉพาะอาคารกลางเกาะ" ส่วนอื่นคงเดิมทั้งหมด ได้แก่ ท้องฟ้า เมฆ แสง อุโบสถทรงไทยด้านซ้าย เจดีย์ทองบนเกาะเล็กด้านขวา ทางเดินจุดสีครีม เหรียญดาวกับธงเหลือง และทุ่งหญ้าด้านล่าง
- **ยึดภาพร่างของน้องนิเป็นหลัก** ภาพถ่ายจริงใช้แค่ช่วยให้ Gemini เข้าใจรูปทรงและมุมมอง ไม่ต้องวาดให้เหมือนภาพถ่าย
- ภาพที่ต้องแนบ (อยู่ในโฟลเดอร์ `เสนอ feature ใหม่โดยน้องนิ/นำเสนอ ครั้งที่ 3 (20-12-2569)/ภาพอ้างอิง-อนุสรณ์สถานโลตัสแลนด์/`):
  - `0-ภาพร่างน้องนิ-ยึดตามนี้.png` — **ภาพหลัก** ทรง สี และมุมมองให้ตามนี้
  - `3A-ตรงภาพน้องนิที่สุด-ฐานและบันไดสองมุม.jpg` — ภาพจริงมุมเดียวกับภาพร่าง เห็นฐานแปดเหลี่ยมและทางขึ้นสองมุมหน้า
  - `3B-ตรงภาพน้องนิ-ความสูงหลังคา.jpg` — ภาพจริงมุมต่ำกว่า เห็นความสูงของหลังคา
  - ภาพถ่ายเป็นลิขสิทธิ์สำนักสื่อ DMC ใช้เป็นต้นแบบให้วาดใหม่เท่านั้น ห้ามนำภาพถ่ายขึ้นแอป
- ลักษณะอาคารตามภาพร่างน้องนิ:
  - หลังคาทรงพีระมิดแปดเหลี่ยมสูงเด่น กินพื้นที่ราว 2 ใน 3 ของความสูงอาคาร แต่ละด้านเป็นแผ่นสีน้ำตาลอมเทา (โทน #8B7355 ถึง #A89070) ด้านที่รับแสงสว่างกว่า เห็นเส้นสันหลังคาชัด ปลายยอดมีลายเส้นกระเบื้องเล็กน้อย
  - ฐานผนังสีขาวแปดเหลี่ยม เตี้ย ผนังเอียงลาดออก
  - ทางขึ้นมีหลังคาคลุม 2 ทาง อยู่ที่มุมหน้าซ้ายและมุมหน้าขวา มีบันไดขาวลงไปหาร่องน้ำ
  - ร่องน้ำสีฟ้าอ่อนล้อมรอบฐานเป็นวงแปดเหลี่ยม และมีขอบขาวบาง ๆ ด้านนอก
  - มองจากด้านหน้าเฉียงลงเล็กน้อย สมมาตรซ้ายขวา
  - ไม่ต้องมีต้นสนล้อมรอบ ไม่มีคน
  - วาดเป็นสไตล์เกม 2.5D เดียวกับฉาก ใช้สีเรียบ ขอบคม แรเงาเป็นระนาบ
  - วางตำแหน่งและขนาดใกล้กับเจดีย์โดมเดิม มีแสงรัศมีอ่อน ๆ ด้านหลังยอดเหมือนเดิม
- พื้นที่ว่างเหมือนข้อ 3.1: บน 35% เป็นท้องฟ้าโล่ง ล่าง 25% เป็นทุ่งหญ้าเรียบ ไม่มีคน ไม่มีตัวอักษร ไม่มีโลโก้

Prompt ตั้งต้น (แนบภาพฉากเดิมเป็นภาพแรก ตามด้วยภาพร่างน้องนิ แล้วภาพจริง 3A และ 3B):
> Edit the first attached image (a vertical 2.5D mobile-game title screen of floating sky islands). Replace ONLY the white dome stupa with the gold spire in the center of the main island with the building in the second attached image (a sketch), which is the design to follow. The third and fourth images are real photos of the same building, given only to clarify its shape. Draw it in the same bright 2.5D game style as the scene: a tall eight-sided pyramid roof that takes about two thirds of the building height, made of flat taupe-brown panels (lighter on the sunlit faces) with crisp ridge lines and a little tile texture near the tip; a low white eight-sided base with outward-sloping walls; two covered entrances with white steps at the front-left and front-right corners; a light-blue water channel ring around the base with a thin white outer rim. Seen from the front, slightly from above, symmetric. No trees around it, no people. Keep the same position and size as the old stupa and the soft glowing rays behind the top. Keep everything else unchanged: sky, clouds, the Thai ordination hall on the left, the small golden chedi island on the right, the dotted path, gold star coins with yellow flags and the meadow at the bottom. No text, no logos. 1080x1920.

## 9. ตู้โชว์ตราเกียรติยศ (หน้าการ์ดบุญ · คอลเลกชันตรา 6 ระดับ · 20-12-2569)

ส่วน "คอลเลกชันตราเกียรติยศ" ใต้การ์ดบุญจะเปลี่ยนจากแถวป้ายเล็ก (ตรา 24 px) เป็นตู้โชว์ตราแบบในเกม อ้างอิงหน้าโปรไฟล์ Brawl Stars (https://www.gamefeelings.net/clip/a2e2702db6ab6d3c2636) ที่วางตราสะสมใหญ่ ๆ เป็นตาราง

ตรา 6 ระดับใช้ภาพเดิมใน `public/ranks/` (Claude ตัดพื้นขาวเป็นพื้นโปร่งใสเอง) ส่วนตรากุญแจ เงาตราที่ยังไม่ปลดล็อก แสงเรืองหลังตราปัจจุบัน ป้ายชื่อระดับ และหลอดความคืบหน้า Claude ทำในโค้ด **ภาพที่ต้องสร้างมีภาพเดียวคือตู้โชว์เปล่า**

### 9.1 ตู้โชว์เปล่า 2 ชั้น 6 แท่น — เสริม (ไม่มีก็ทำได้ แต่มีแล้วดูเป็นเกมขึ้นมาก)

- ไฟล์: `public/assets/game/rank-showcase.png`
- ขนาด: 1200 × 900 px (4:3) พื้นทึบ ไม่ต้องโปร่งใส (จะแสดงจริงราว 330 × 248 px บนจอมือถือ 390 px)
- ภาพที่ต้องแนบ:
  - `docs/image-refs/rank-showcase-layout.png` — **ผังตำแหน่ง** แท่นและชั้นต้องอยู่ตามนี้ เพราะโค้ดจะวางตราลงบนแท่นตามพิกัดนี้ (ห้ามวาดตัวหนังสือหรือกรอบแดงในผัง)
  - `docs/image-refs/rank-emblems-ref.jpg` — ตรา 6 ระดับที่จะวางบนแท่น ให้สไตล์และแสงเข้ากัน (**ห้ามวาดตราลงในภาพ**)
- สิ่งที่อยู่ในภาพ:
  - ตู้ไม้โทนครีมอบอุ่นขอบทอง แบบตู้ถ้วยรางวัลในเกมมือถือ 2.5D ผิวเงานุ่มแบบเดียวกับตรา
  - ผนังด้านในตู้สีฟ้าอ่อนเกือบขาว (โทน #EAF6FF ถึง #CDE9FB) มีลำแสงอ่อน ๆ จากด้านบน ให้ตราที่วางทับเด่นออกมา
  - ชั้นวาง 2 ชั้น ผิวบนชั้นอยู่ที่ y ≈ 400 และ y ≈ 820
  - บนแต่ละชั้นมีแท่นกลมเตี้ยสีครีมขอบทอง 3 แท่น จุดกึ่งกลางอยู่ที่ x = 200, 600, 1000 แท่นกว้างราว 190 px
  - เหนือแท่นแต่ละอันต้องเป็นพื้นที่โล่งราว 200 × 210 px ไว้วางตรา (ไม่มีลวดลาย ไม่มีของอื่น)
  - หน้าไม้ของชั้นแต่ละชั้น (สูงราว 60 px ใต้ผิวชั้น) ต้องเรียบและสีอ่อน เพราะโค้ดจะวางป้ายชื่อระดับทับตรงนั้น
- ห้ามมี: ตรา ถ้วย เหรียญ ดาว ตัวหนังสือ ตัวเลข โลโก้ คน กุญแจ หรือของตกแต่งที่แย่งสายตาจากตรา
- โทนรวมต้องสว่างแบบท้องฟ้ากลางวันของเกม ไม่ใช่ตู้ไม้สีเข้มหรือฉากกลางคืน

Prompt ตั้งต้น (แนบผังเป็นภาพแรก ตามด้วยภาพตรา):
> A bright 2.5D mobile-game trophy display cabinet, front view, 1200x900. Follow the first attached image exactly for layout: two shelves whose top surfaces sit at y=400 and y=820, and on each shelf three low round cream pedestals with thin gold rims centered at x=200, 600 and 1000. Above each pedestal leave a clear empty space about 200x210 px; the emblems from the second attached image will be added later by code, so do NOT draw any emblems, trophies, medals, stars or keys. Warm cream wooden cabinet frame with polished gold trim, very light sky-blue inner back wall with soft light rays from the top, glossy soft-shaded style matching the attached emblems. The front face of each shelf plank is plain and light so text can sit on it. Daylight, cheerful, clean, uncluttered. No text, no numbers, no logos, no people, and none of the red boxes or labels from the layout guide.

## 10. มงกุฎแท่นอันดับ 1 และแผ่นไม้ชั้นวางตรา (แท็บแข่งขัน + แท็บการ์ดบุญ · 20-12-2569)

สองภาพนี้มาแทนของที่ตอนนี้ดูโหลหรือแบนกว่าภาพวาดรอบข้าง ส่วนอื่นของงานรอบนี้ (ตัดฐานหินแท่น Top 10 แล้วไล่สีจาง จัดชื่อบนแท่นให้สูงเท่ากัน แถบหัวกรมท่าของชั้นวางตรา เงาดำของตราที่ยังไม่ได้ และช่องวันพิเศษ) Claude ทำในโค้ด ไม่ต้องสร้างภาพ

ทั้งสองภาพขอเป็น PNG พื้นโปร่งใส แล้ว Claude แปลงเป็น WebP เอง

### 10.1 มงกุฎทองบนแท่นอันดับ 1 (แทน 👑) — จำเป็น

- ไฟล์: `public/assets/game/podium-crown.png`
- ขนาด: 256 × 256 px พื้นโปร่งใส (จะแสดงจริงราว 28 × 28 px ลอยเหนือรูปโปรไฟล์ของคนที่ได้อันดับ 1)
- ภาพที่ต้องแนบ:
  - `public/assets/game/podium.webp`: แท่นทอง เงิน ทองแดงบนเกาะลอย มงกุฎต้องเป็นทองชนิดเดียวกับแท่นทองตรงกลาง (สีทองอุ่น เงาวาว เส้นขอบน้ำตาลเข้ม)
  - `public/assets/game/merit-star.webp`: ดาวบุญทองมีดอกบัว ใช้เป็นตัวอย่างความหนาของเส้นขอบและการลงเงา
- สิ่งที่อยู่ในภาพ:
  - มงกุฎทองเล็ก ๆ มุมหน้าตรง มี 3 ยอด ยอดกลางสูงกว่าเล็กน้อย
  - ตรงกลางฐานมงกุฎมีอัญมณีหรือดอกบัวเล็ก ๆ หนึ่งดอก ให้เข้าชุดกับดาวบุญ
  - เส้นขอบน้ำตาลเข้มหนา รูปทรงเรียบง่าย ย่อเหลือ 28 px แล้วยังมองออกว่าเป็นมงกุฎ (ไม่มีลายละเอียดเล็ก ๆ)
  - มงกุฎกินพื้นที่ราว 80% ของภาพ เว้นขอบโปร่งใสรอบ ๆ เล็กน้อย
- ห้ามมี: ตัวหนังสือ ตัวเลข ประกายระยิบระยับรอบนอก เงาตกพื้น พื้นหลังสี

Prompt ตั้งต้น (แนบภาพแท่นเป็นภาพแรก ตามด้วยดาวบุญ):
> A small cute golden crown icon for a mobile game leaderboard, front view, centered on a fully transparent background, 256x256. Match the glossy warm gold and thick dark-brown outline of the gold podium in the first attached image, and the soft shading of the star in the second image. Three rounded points with the middle one slightly taller, and a single small lotus-shaped gem at the center of the band. Simple bold silhouette that stays readable at 28 px, no fine detail. No text, no numbers, no sparkles around it, no drop shadow on the ground, no background.

### 10.2 แผ่นไม้ชั้นวางตรา (ใช้ซ้ำ 2 แถว) — จำเป็น

- ไฟล์: `public/assets/game/stamp-shelf-plank.png`
- ขนาด: 1600 × 220 px พื้นโปร่งใส (จะแสดงจริงกว้างราว 290–480 px ตามความกว้างจอ สูงราว 36–40 px)
- ใช้ที่: "ชั้นวางตราสะสม" ในแท็บการ์ดบุญ วางใต้ตราแถวละ 4 ตรา มี 2 แถว (ตราประจำวัน กับ ช่องตราวันพิเศษ) ใช้ภาพเดียวกันทั้งสองแถว
- ภาพที่ต้องแนบ:
  - `public/assets/game/rank-showcase.webp`: ตู้โชว์ตราเกียรติยศที่อยู่ด้านบนในหน้าเดียวกัน แผ่นไม้ต้องเป็นไม้ชนิดและสีเดียวกับชั้นในตู้นี้ เมื่อวางใกล้กันต้องดูเป็นชุดเดียว
  - `public/assets/stamps/stamp-alms.webp`: ตัวอย่างตราที่จะตั้งอยู่บนแผ่นไม้ (**ห้ามวาดตราลงในภาพ**)
- สิ่งที่อยู่ในภาพ:
  - แผ่นไม้ยาวแนวนอน มองจากด้านหน้าเฉียงลงเล็กน้อย เห็นผิวบนกับหน้าไม้
  - ผิวบนของแผ่น (ที่ตราจะตั้ง) อยู่ช่วง y ≈ 40 ถึง 95 สีอ่อนกว่าหน้าไม้ มีไฮไลต์บาง ๆ ที่ขอบหน้า
  - หน้าไม้อยู่ช่วง y ≈ 95 ถึง 175 ขอบทองบาง ๆ ตามแนวขอบล่าง
  - ใต้แผ่นมีเงานุ่มจาง ๆ ถึง y ≈ 215 ส่วนที่เหลือโปร่งใส
  - **ปลายซ้าย 0–160 px และปลายขวา 1440–1600 px** เป็นหัวแผ่นมีขายึดหรือปลายมนสวย ๆ ได้
  - **ช่วงกลาง 160–1440 px ต้องเป็นลายไม้เรียบสม่ำเสมอ ต่อกันได้ไม่มีรอยต่อ** เพราะโค้ดจะยืดเฉพาะช่วงกลางตามความกว้างจอ (ไม่มีปุ่ม ตะปู ลายแกะ หรือรอยแตกตรงกลาง)
- ห้ามมี: ตรา ถ้วย ของวางบนชั้น ตัวหนังสือ ตัวเลข พื้นหลังสี ผนังหลังชั้น
- โทนสว่างแบบกลางวัน ไม่ใช่ไม้สีเข้มเกือบดำ

Prompt ตั้งต้น (แนบภาพตู้โชว์เป็นภาพแรก ตามด้วยภาพตรา):
> A single long horizontal wooden display shelf plank for a bright 2.5D mobile game, seen from the front and slightly above, on a fully transparent background, 1600x220. Use exactly the same warm cream wood and thin polished gold trim as the shelves inside the cabinet in the first attached image. The top surface where items stand runs from y=40 to y=95 and is lighter with a thin highlight on its front edge; the front face runs from y=95 to y=175 with a thin gold trim along the bottom; a soft faint shadow under the plank fades out by y=215. The two ends (0-160 px and 1440-1600 px) may have rounded caps or small brackets. The middle section from 160 to 1440 px must be plain, even wood grain that tiles seamlessly left to right, with no nails, knots, carvings or cracks, because only that middle part will be stretched. Do NOT draw any stamps (like the second attached image), trophies or objects on the shelf. No text, no numbers, no wall, no background.

## 11. ตราประจำช่วง 5 อัน (แท็บเส้นทาง: แถบ "ช่วงที่ 1–5" · 20-12-2569)

แถบช่วงที่ 1–5 บนแท็บเส้นทางตอนนี้เป็นกล่องขาวหน้าตาเหมือนกันทุกแถบ จะวางตรากลมเล็ก ๆ ไว้ทางซ้ายของแต่ละแถบ ให้รู้ทันทีว่าช่วงนั้นเกี่ยวกับอะไร

ใช้รูปสถานที่ที่มีอยู่แทนไม่ได้ เพราะช่วงที่ 4 กับ 5 ได้รูปเดียวกัน (ตักบาตร) รูปของช่วงที่ 1 ไม่ตรงชื่อช่วง และรูปฉากกว้างย่อเหลือ 44 px แล้วดูไม่ออก

งานอื่นของรอบนี้ Claude ทำในโค้ด ไม่ต้องสร้างภาพ ได้แก่ ช่องแต้มบนแถบหัว ปุ่ม 44 px หลอดความคืบหน้าของแต่ละช่วง สกอร์บอร์ดมินิเกม การ์ดเรื่องราวประทับใจ และกล่องเขียนโพสต์ ช่วงที่ยังไม่ถึงวันก็ใช้โค้ดทำตราเป็นเงาจาง ไม่ต้องวาดแบบล็อกเพิ่ม

### กติการ่วมของทั้ง 5 อัน

- ไฟล์: `public/assets/chapters/chapter-1.png` ถึง `chapter-5.png` (Claude แปลงเป็น WebP เอง)
- ขนาด: 256 × 256 px พื้นโปร่งใส แสดงจริงราว 44 × 44 px
- **ทั้ง 5 อันใช้กรอบเดียวกัน**: วงกลมขอบทองหนามีเส้นขอบน้ำตาลเข้ม ด้านในเป็นวงสีฟ้าอ่อนไล่ไปขาว แล้ววาดสัญลักษณ์ของช่วงนั้นไว้ตรงกลาง ให้ดูเป็นชุดสะสมชุดเดียวกัน
- สัญลักษณ์ต้องเรียบ ชิ้นใหญ่ชิ้นเดียว หรืออย่างมาก 2 ชิ้น ย่อเหลือ 44 px แล้วยังดูออก
- วงกลมกินพื้นที่ราว 90% ของภาพ เว้นขอบโปร่งใสเล็กน้อย
- **ห้ามวาดอาคาร วัด หรือเจดีย์ที่มีอยู่จริงให้เหมือนของจริง และห้ามวาดพระหรือบุคคล**: ใช้สัญลักษณ์ทั่วไปแทน (ตามหลักเดียวกับภาพสถานที่จริงที่ใช้ภาพถ่ายเท่านั้น)
- ห้ามมี: ตัวหนังสือ ตัวเลข ริบบิ้นชื่อ ประกายรอบนอกวง เงาตกพื้น พื้นหลังสี
- ภาพที่ต้องแนบทุกอัน:
  - `public/assets/game/route-stone-marigold-done.webp`: หินบนเส้นทางที่ตรานี้จะอยู่ใกล้ ๆ ใช้เป็นตัวอย่างสายภาพ สีทอง และเส้นขอบ
  - `public/assets/game/merit-star.webp`: ตัวอย่างความหนาของเส้นขอบน้ำตาลและการลงเงา
- **วิธีสร้างให้เป็นชุดเดียวกัน**: สร้างอันที่ 1 ก่อน แล้วสร้างอันที่ 2–5 ในแชตเดิม โดยแนบอันที่ 1 ไปด้วยทุกครั้ง พร้อมบอกว่าให้ใช้กรอบเดิมทุกจุด เปลี่ยนแค่สัญลักษณ์ตรงกลาง

### สัญลักษณ์ของแต่ละช่วง (ชื่อช่วงตรงกับที่แสดงในแอป)

| ไฟล์ | ช่วง | ชื่อช่วงในแอป | สัญลักษณ์ตรงกลาง |
| --- | --- | --- | --- |
| `chapter-1.png` | ช่วงที่ 1 · 1–7 ม.ค. | ปีใหม่ & โลตัสแลนด์ | ดอกบัวชมพูบานหนึ่งดอก มีดวงประทีปเล็ก ๆ ลอยอยู่ด้านหลัง (บรรยากาศปีใหม่) |
| `chapter-2.png` | ช่วงที่ 2 · 8–14 ม.ค. | วัดสองพี่น้อง | ดอกบัวตูมสองดอกคู่กัน สูงต่ำเล็กน้อย (สื่อ "พี่น้อง") บนใบบัว |
| `chapter-3.png` | ช่วงที่ 3 · 15–21 ม.ค. | วัดตะเคียน · บางปลา · วันคุณยาย | กระทงดอกบัวลอยบนสายน้ำสีฟ้า มีคลื่นน้ำนุ่ม ๆ (สื่อการเดินทางตามริมน้ำ) |
| `chapter-4.png` | ช่วงที่ 4 · 22–28 ม.ค. | ตักบาตรบางปลา & เตรียมลานธรรม | บาตรสีน้ำตาลทองมีฝา มีดอกดาวเรืองวางข้าง ๆ 2–3 ดอก |
| `chapter-5.png` | ช่วงที่ 5 · 29–31 ม.ค. | ถนนสีขาว & ชิตังเมลานธรรม | ทางเดินสีขาวทอดไปสู่แสงทองที่ปลายทาง สองข้างทางโรยกลีบดาวเรือง |

### Prompt ตั้งต้น

อันที่ 1 (แนบหินก้าวเป็นภาพแรก ตามด้วยดาวบุญ):
> A round collectible chapter emblem icon for a bright 2.5D mobile game, centered on a fully transparent background, 256x256. A thick glossy gold ring with a dark-brown outline, matching the gold and outline style of the stepping stone in the first attached image and the soft shading of the star in the second image. Inside the ring, a light sky-blue disc fading to white. In the center: one blooming pink lotus with a small glowing floating lantern behind it, suggesting New Year. Simple bold shapes that stay readable at 44 px. Do not depict any real temple, building, monk or person. No text, no numbers, no ribbon, no sparkles outside the ring, no ground shadow, no background.

อันที่ 2–5 (แชตเดิม แนบอันที่ 1 ที่ได้เป็นภาพแรก):
> Make the next emblem in the same set. Keep the gold ring, the dark-brown outline, the sky-blue inner disc, the size and the lighting exactly the same as the attached emblem; change only the symbol in the center to: [ใส่สัญลักษณ์จากตารางด้านบนเป็นภาษาอังกฤษ]. Do not depict any real temple, building, monk or person. No text, no numbers, transparent background, 256x256.

สัญลักษณ์ภาษาอังกฤษสำหรับใส่ใน prompt:
- อันที่ 2: `two lotus buds side by side, one slightly taller, on a lotus leaf`
- อันที่ 3: `a small lotus float drifting on soft blue river waves`
- อันที่ 4: `a brown-gold monk's alms bowl with its lid, with two or three marigold flowers beside it`
- อันที่ 5: `a white path leading toward a warm golden glow on the horizon, lined on both sides with marigold petals`

## 12. ไอคอนแอป (หน้าจอหลักของมือถือ และหน้าเปิดตอนกดไอคอน · 20-12-2569)

ตอนนี้ `public/manifest.json` ยังไม่มีไอคอนเลย ถ้าคนกด "เพิ่มลงหน้าจอหลัก" มือถือจะใช้ไอคอนทั่วไป และหน้าเปิดตอนกดไอคอน (Android) จะไม่มีรูป ตรา RBK ที่มีอยู่ (`public/assets/rbk-emblem.jpg`) เป็นวงแหวนซ้อนกัน พอย่อเป็นไอคอนจะดูเหมือนเป้าปาเป้า ไม่บอกว่าเป็นแอปธรรมยาตรา

งานอื่นของหน้าโหลด Claude ทำในโค้ดด้วยภาพที่มีอยู่ ได้แก่ หมีเดินบนเส้นทาง (`bear-walk-sheet.webp`) ดาวบุญหมุน หน้าโหลดใน `index.html` และสีธีมใน manifest

### 12.1 ไอคอนแอป — จำเป็น

- ไฟล์: `public/assets/app-icon.png`
- ขนาด: 1024 × 1024 px **พื้นเต็มสี ไม่โปร่งใส** (Claude ย่อเป็น 192 px, 512 px และแบบ maskable ของ Android เอง)
- ภาพที่ต้องแนบ:
  - `public/assets/guide-bear-wai.webp`: น้องหมีผู้ช่วยในแอป ไอคอนต้องเป็นตัวเดียวกัน หน้าตาเดียวกัน (หมีขาว แก้มชมพู เสื้อกั๊กฟ้ามีเหรียญที่อก)
  - `public/assets/game/merit-star.webp`: ดาวบุญทองมีดอกบัว ใช้เป็นของประกอบเล็ก ๆ
- สิ่งที่อยู่ในภาพ:
  - **หัวกับไหล่ของน้องหมี หน้าตรง ยิ้ม** อยู่กลางภาพ ไม่ต้องเห็นทั้งตัว ไอคอนบนมือถือเล็กมาก ต้องเห็นหน้าชัด
  - ดาวบุญเล็ก ๆ หนึ่งดวงลอยอยู่มุมบนขวาของหัว หรือดอกบัวเล็ก ๆ ที่อก (เลือกอย่างใดอย่างหนึ่ง ไม่ใส่ทั้งสองอย่าง)
  - พื้นหลังสีฟ้าสด `#11A2FC` ไล่ไปฟ้าอ่อนด้านบนเล็กน้อย เรียบ ๆ ไม่มีฉาก
  - **หน้าหมีและดาวทั้งหมดต้องอยู่ในวงกลมกลางภาพเส้นผ่านศูนย์กลางราว 640 px** (ราว 62% ของภาพ) เพราะ Android จะตัดไอคอนเป็นวงกลม สี่เหลี่ยมมน หรือรูปหยดน้ำตามรุ่นเครื่อง ส่วนนอกวงกลมนี้เป็นพื้นฟ้าอย่างเดียว
  - เส้นขอบน้ำตาลเข้มหนาแบบเดียวกับภาพในเกม ย่อเหลือ 48 px แล้วยังเห็นว่าเป็นหน้าหมี
- ห้ามมี: ตัวหนังสือ ตัวเลข ชื่อแอป โลโก้ ขอบกรอบสี่เหลี่ยมมน (มือถือตัดให้เอง) เงาตกนอกภาพ พื้นโปร่งใส พระหรือบุคคล

Prompt ตั้งต้น (แนบภาพหมีเป็นภาพแรก ตามด้วยดาวบุญ):
> A mobile app icon, 1024x1024, full-bleed square with NO transparency and NO rounded corners. The head and shoulders of the exact same cute white bear character as in the first attached image (same face, pink cheeks, blue vest with a medal on the chest), front view, smiling, centered. One small golden lotus merit star like the second attached image floats near the top-right of the head. Plain bright sky-blue background (#11A2FC) with a subtle lighter blue toward the top, no scenery. Keep the bear's face and the star entirely inside a central circle about 640 px wide, because Android will crop the icon into a circle; outside that circle show only the blue background. Thick dark-brown outlines and soft shading matching the attached images, simple bold shapes that stay readable at 48 px. No text, no letters, no numbers, no logo, no frame, no border.

## 12. กรอบรูปผู้เล่น 6 ระดับ ให้ตราบนกรอบตรงกับตราเกียรติยศ (แท็บการ์ดบุญ · 20-12-2569)

กรอบรูปเดิม (`public/ranks/frame-<ระดับ>.webp`) มีโล่เล็กวาดติดมาด้านบน ซึ่งไม่ตรงกับตราเกียรติยศในตู้โชว์ (`public/ranks/<ระดับ>.webp`) ตอนนี้ Claude แก้ชั่วคราวด้วยโค้ด คือตัดช่องกลางเหนือวงแล้ววางตราจริงทับ แต่รอยต่อยังดูไม่กลมกลืน จึงขอกรอบใหม่ 6 แบบ ให้ตราจริงประกอบอยู่บนกรอบอย่างเป็นชิ้นเดียวกัน

### กติการ่วมของทั้ง 6 อัน

- ไฟล์: `public/ranks/frame-bronze.png`, `frame-silver.png`, `frame-gold.png`, `frame-platinum.png`, `frame-diamond.png`, `frame-conqueror.png` (Claude แปลงเป็น WebP และวัดตำแหน่งช่องรูปใหม่เอง)
- ขนาด: 1024 × 1024 px พื้นโปร่งใส
- **ช่องกลางวงต้องโปร่งใสจริง** (รูปผู้เล่นจะอยู่ใต้กรอบ) เป็นวงกลมเรียบ ไม่มีลวดลายยื่นเข้าไปในช่อง
- วงกรอบอยู่ครึ่งล่างของภาพ ศูนย์กลางวงราว y 600–660 รัศมีช่องรูปราว 230–270 px
- **ด้านบนวงเป็นตราเกียรติยศของระดับนั้น ต้องเหมือนภาพตราที่แนบทุกจุด** (รูปทรง สี อัญมณีกลาง ปีก มงกุฎ) ห้ามออกแบบตราใหม่ ตรากว้างราว 300–360 px ตั้งอยู่บนขอบบนของวง มีขาหรือฐานเชื่อมกับวงให้ดูเป็นชิ้นเดียวกัน
- วัสดุของวงใช้สีเดียวกับตรา (ทองแดง เงิน ทอง แพลทินัม คริสตัลฟ้า ทองแดงปนน้ำเงินแบบ Conqueror) ลวดลายของวงเพิ่มขึ้นตามระดับ: Bronze/Silver เรียบ, Gold มีช่อใบลอเรล, Platinum มีปีกเงิน, Diamond มีคริสตัล, Conqueror มีปีกทองและอัญมณี
- ห้ามมี: ตัวหนังสือ ตัวเลข ริบบิ้นชื่อ รูปคน พื้นหลังสี ประกายลอยนอกกรอบ
- ภาพที่ต้องแนบทุกอัน (เรียงตามนี้):
  1. `public/ranks/<ระดับ>.webp` — ตราเกียรติยศของระดับนั้น (ต้นแบบที่ต้องวาดให้เหมือน)
  2. `public/ranks/frame-<ระดับ>.webp` — กรอบเดิม ใช้เป็นตัวอย่างสัดส่วน ตำแหน่งวง และวัสดุ (ให้เปลี่ยนเฉพาะโล่ด้านบนเป็นตราจริง)
- **วิธีให้ได้ชุดเดียวกัน:** สร้าง Bronze ก่อน แล้วสร้างระดับถัดไปในแชตเดิม แนบ Bronze ที่ได้ไปด้วย บอกให้คงมุมมอง แสง ขนาดวงเหมือนเดิม

### Prompt ตั้งต้น (แนบตราเป็นภาพแรก กรอบเดิมเป็นภาพที่สอง)

> A circular avatar frame for a bright 2.5D mobile game rank, 1024x1024, fully transparent background. Keep the ring position, size, proportions and material of the frame in the second attached image, with a perfectly round, fully transparent hole in the middle and nothing intruding into the hole. Replace the small crest on top of the ring with the exact rank emblem from the first attached image: same shape, colors, central gem and details, about 320 px wide, mounted on the top edge of the ring with a small base so emblem and ring look like one piece. No text, no numbers, no ribbon, no people, no sparkles outside the frame, no background.

ระดับถัดไป (แชตเดิม แนบตราของระดับนั้น + กรอบเดิมของระดับนั้น + Bronze ที่ได้):
> Make the [Silver/Gold/Platinum/Diamond/Conqueror] frame in the same set: same camera, lighting, hole size and mounting style as the attached bronze result. Use the ring material and ornaments of the attached old frame, and put the attached emblem on top exactly as it looks. Transparent background, 1024x1024, no text.

## 13. เหรียญอันดับ 1-2-3 และป้ายชื่อแชมป์ (แท็บแข่งขัน: การ์ด "อันดับแผนกพลังบุญ" · 20-12-2569)

การ์ดอันดับแผนกตอนนี้ยังดูเป็นรายการธรรมดา อันดับเป็นกล่องตัวเลขสี่เหลี่ยม ส่วนชื่อแผนกแชมป์วางทับรูปฉากวัด (`public/assets/leaderboard-banner.jpg`) ตรง ๆ จึงอ่านยาก ขอภาพ 2 อย่าง ให้หน้านี้ดูเป็นตารางคะแนนในเกม

งานอื่นของรอบนี้ Claude ทำในโค้ด ไม่ต้องสร้างภาพ ได้แก่ แถบพลังบุญของแต่ละแผนก (ยาวตามสัดส่วนแต้มเทียบอันดับ 1) ป้าย "แผนกของคุณ" ดาวบุญหลังแต้ม และย่อข้อความรอบคะแนนเวลา 00:00 น. ส่วนมงกุฎเหนือชื่อแชมป์ใช้ `public/assets/game/podium-crown.webp` ที่มีอยู่แล้ว

### 13.1 เหรียญอันดับ 3 อัน — จำเป็น

- ไฟล์: `public/assets/game/medal-1.png` (ทอง), `medal-2.png` (เงิน), `medal-3.png` (ทองแดง) (Claude แปลงเป็น WebP เอง)
- ขนาด: 256 × 256 px พื้นโปร่งใส แสดงจริงราว 32–36 px ในแถวอันดับ
- รูปทรง: **เหรียญกลมแบบเหรียญรางวัล** มีริบบิ้นสั้น ๆ รูปตัว V สองหางอยู่เหนือเหรียญ (สีริบบิ้นเดียวกันทั้ง 3 อัน: ฟ้า `#11A2FC` กับขาว)
- **ห้ามเป็นโล่ ปีก หรือมงกุฎ**: ต้องดูต่างจากตราแรงค์ Bronze / Silver / Gold ใน `public/ranks/` ชัดเจน ผู้เล่นจะได้ไม่สับสนว่าเป็นระดับแรงค์ของตัวเอง
- **หน้าเหรียญตรงกลางเรียบ ว่าง สีอ่อนกว่าขอบ** กินพื้นที่ราวครึ่งหนึ่งของเหรียญ แอปจะวางเลข 1, 2, 3 สีเข้มทับเอง ห้ามวาดตัวเลขในภาพ
- ขอบเหรียญหนา มีลายฟันเฟืองหรือลายกลีบบัวเรียบ ๆ รอบขอบได้ แต่ต้องย่อเหลือ 32 px แล้วยังดูเป็นเหรียญชัด
- เส้นขอบน้ำตาลเข้มหนาและการลงเงาแบบเดียวกับภาพในเกม
- ห้ามมี: ตัวหนังสือ ตัวเลข ประกายลอยรอบเหรียญ เงาตกพื้น พื้นหลังสี
- ภาพที่ต้องแนบทุกอัน:
  - `public/assets/game/podium-crown.webp`: มงกุฎทองบนหน้าเดียวกัน ใช้เป็นตัวอย่างสีทอง เส้นขอบ และสายภาพ
  - `public/assets/game/merit-star.webp`: ตัวอย่างความหนาของเส้นขอบน้ำตาลและการลงเงา
- **วิธีสร้างให้เป็นชุดเดียวกัน:** สร้างเหรียญทองก่อน แล้วสร้างเหรียญเงินกับทองแดงในแชตเดิม แนบเหรียญทองที่ได้ไปด้วย บอกให้คงรูปทรง ริบบิ้น ขนาด และแสงเดิม เปลี่ยนแค่โลหะ

Prompt เหรียญทอง (แนบมงกุฎเป็นภาพแรก ตามด้วยดาวบุญ):
> A first-place award medal icon for a bright 2.5D mobile game, centered on a fully transparent background, 256x256. A round glossy gold medal with a thick rim and a plain, flat, lighter gold center face with nothing on it (the app will draw the number on top). A short V-shaped ribbon with two tails above the medal, in sky blue (#11A2FC) and white stripes. Thick dark-brown outlines and soft shading matching the gold crown in the first attached image and the star in the second image. It must be a round medal, not a shield, not wings, not a crown. Simple bold shapes readable at 32 px. No text, no numbers, no sparkles, no ground shadow, no background.

Prompt เหรียญเงิน / ทองแดง (แชตเดิม แนบเหรียญทองที่ได้เป็นภาพแรก):
> Make the [second-place silver / third-place bronze] medal in the same set. Keep the shape, rim, ribbon colors, size, angle and lighting exactly the same as the attached gold medal; change only the metal to [polished silver / warm bronze-copper]. Plain empty center face, no numbers, no text, transparent background, 256x256.

### 13.2 ป้ายผ้าแพรของแชมป์ — ทำหรือไม่ทำก็ได้

- ไฟล์: `public/assets/game/champion-ribbon.png` (Claude แปลงเป็น WebP เอง)
- ขนาด: 900 × 220 px พื้นโปร่งใส แสดงจริงกว้างราว 300 px ทับกลางรูปฉากวัด
- รูปทรง: ป้ายผ้าแพรแนวนอน ปลายสองข้างพับไปด้านหลังเป็นหางผ้า สีแดงเข้มขลิบทอง มีลายไทยเล็ก ๆ เฉพาะที่หางผ้า
- **แผ่นกลางเรียบ สีครีมเกือบขาว ขอบทอง** กว้างอย่างน้อย 70% ของภาพ สูงราว 55% ของภาพ แอปจะวางชื่อแผนก (ยาวได้ถึงราว 16 ตัวอักษร) กับแต้มทับเป็นบรรทัดเดียว ห้ามมีลายในแผ่นกลาง
- เว้นกลางขอบบนของป้ายให้เรียบ เพราะมงกุฎ `podium-crown.webp` จะวางซ้อนตรงนั้น
- ห้ามมี: ตัวหนังสือ ตัวเลข มงกุฎ ดาว ประกาย เงาตกพื้น พื้นหลังสี
- ภาพที่ต้องแนบ:
  - `public/assets/leaderboard-banner.jpg`: ฉากวัดที่ป้ายจะวางทับ ใช้ดูสีให้เข้ากัน
  - `public/assets/game/podium-crown.webp`: มงกุฎที่จะวางเหนือป้าย ใช้เป็นตัวอย่างสีทองและเส้นขอบ

Prompt ตั้งต้น (แนบฉากวัดเป็นภาพแรก ตามด้วยมงกุฎ):
> A horizontal champion banner ribbon for a bright 2.5D mobile game, 900x220, fully transparent background. The ends fold back into ribbon tails in deep red with gold trim, with a small Thai ornamental pattern only on the tails. The central panel is plain cream-white with a gold border, flat and empty, covering at least 70% of the width and about 55% of the height, so the app can place a team name and score on it. Keep the top center edge plain because a crown will sit there. Colors chosen to sit nicely on the temple scene in the first attached image; gold and thick dark-brown outlines matching the crown in the second image. No text, no numbers, no crown, no stars, no sparkles, no ground shadow, no background.

## 14. ภาพประกอบประจำวัน 31 วัน (แท็บเส้นทาง: วงกลมของแต่ละวัน, เรื่องเล่าประจำวัน · 23-12-2569)

ตอนนี้วงกลมของแต่ละวันใช้ภาพกลาง ๆ 8 แบบ (`public/landmarks/prep-*.jpg`) ซ้ำกันหลายวัน และหลายภาพไม่ตรงกับสิ่งที่ทำในวันนั้น รอบนี้มีภาพถ่ายจริงจากงานธรรมยาตราปีที่ 14 (ม.ค. 2569) ทั้งอาคารอนุสรณ์สถานหลายมุมและกิจกรรมแต่ละแบบ จึงวาดภาพประกอบใหม่ให้ตรงกับกิจกรรมและสถานที่ของแต่ละวัน

### กติการ่วมของทุกภาพ

- **สไตล์ให้เหมือนชุดเดิม:** แนบ `public/landmarks/prep-alms.jpg` เป็นภาพแรกทุกครั้ง ภาพนี้เป็นฉากย่อส่วนแบบไอโซเมตริก วางบนแผ่นพื้นที่ลอยอยู่ ฉากหลังเป็นฟ้าไล่สีพาสเทล แสงนุ่ม เส้นสะอาด และคนตัวเล็กหน้าเรียบ
- **ภาพถ่ายใช้ดูรูปทรงเท่านั้น:** ภาพถ่ายเป็นลิขสิทธิ์สำนักสื่อ DMC ให้ Gemini ดูรูปทรงอาคาร สี และท่าทางของกิจกรรม แล้ววาดใหม่ทั้งหมด ห้ามคัดลอกหน้าคนจริง ห้ามมีโลโก้ ป้าย หรือตัวหนังสือจากภาพถ่าย
- **ขนาด:** 1600 × 900 px (16:9) เป็น PNG หรือ JPG ก็ได้ Claude จะแปลงเป็น WebP เอง
- **วางของสำคัญไว้กลางภาพ:** วงกลมบนแผนที่ (92 px) ตัดเอาแค่สี่เหลี่ยมจัตุรัสกลางภาพ และภาพย่อตอนเช็กอินมีขนาดแค่ 80 × 56 px อาคารกับกิจกรรมหลักจึงต้องอยู่ในช่วงกลาง 900 × 900 px และต้องดูออกแม้ย่อเหลือ 92 px
- **คน:** พระห่มจีวรสีส้ม ส่วนอาสาสมัครและผู้มาร่วมงานใส่ชุดขาว (ในภาพจริงอาสาสมัครมีสายคล้องคอสีแดง) ทุกคนตัวเล็ก ท่าทางสุภาพ ไม่มีใครหันหลังให้พระ
- **ห้ามมี:** ตัวหนังสือ ตัวเลข ป้ายชื่อ ธง ลายน้ำ และกรอบ
- วางไฟล์ไว้ที่ `public/landmarks/` ตามชื่อในตาราง

ทุกภาพแนบตามลำดับนี้: (1) `prep-alms.jpg` ใช้ดูสไตล์ (2) ภาพอาคาร 1–2 ภาพ (3) ภาพกิจกรรม 1–2 ภาพ
ภาพถ่ายอยู่ใน `เสนอ feature ใหม่โดยน้องนิ/นำเสนอ ครั้งที่ 3 (20-12-2569)/` ในตารางย่อชื่อโฟลเดอร์ไว้ดังนี้:
- **อ/** = `ภาพอ้างอิง-อาคารอนุสรณ์สถาน/`
- **ล/** = `ภาพอ้างอิง-อนุสรณ์สถานโลตัสแลนด์/`
- **ก/** = `ภาพอ้างอิง-กิจกรรมรายวัน/`

อาคารโลตัสแลนด์ให้วาดเหมือนกับที่วาดในหน้าเข้า (ข้อ 8.3) จะได้เป็นอาคารเดียวกันทั้งเกม และแนบ `public/assets/onboarding-title-bg.jpg` เพิ่มเป็นภาพอาคาร

### 14.1 วันงานหลัก 11 ภาพ — ทำก่อน

| ไฟล์ | วัน | ฉาก | ภาพอาคาร | ภาพกิจกรรม |
|---|---|---|---|---|
| `day-newyear.png` | 1 | ในห้องโถงใหญ่ พระนั่งบนอัฒจันทร์ขาว กลางห้องมีพุ่มผลไม้ซ้อนชั้นบูชาข้าวพระ ผู้คนชุดขาวนั่งพนมมือ | (ในอาคาร ไม่ต้องแนบ) | ก/01-บูชาข้าวพระ-วันปีใหม่/01-01, 01-02 |
| `day-welcome-lotus.png` | 3 | แถวพระเดินบนทางที่ปูพรมดอกไม้สีสด มุ่งไปที่อาคารโลตัสแลนด์ ผู้คนชุดขาวนั่งพนมมือสองข้างทาง | ล/2A, onboarding-title-bg.jpg | ก/05-ต้อนรับพระ-โปรยกลีบดอกไม้/05-01, 05-07 |
| `day-lantern-lotus.png` | 5 | ตอนพลบค่ำ อาคารโลตัสแลนด์กลางคูน้ำ ล้อมด้วยแถวดวงประทีปเป็นวง พระและผู้คนนั่งถือประทีป | ล/1B, ล/2A | ก/06-จุดประทีป/06-01, 06-05 |
| `day-welcome-songpinong.png` | 10 | แถวพระเดินบนพรมดอกไม้ผ่านหน้าอุโบสถวัดสองพี่น้อง (หลังคาซ้อนชั้นสีส้มเขียว มีกำแพงแก้วล้อม) | อ/3-วัดสองพี่น้อง/A, B | ก/05-…/05-03, 05-02 |
| `day-lantern-songpinong.png` | 12 | ตอนค่ำ แถวดวงประทีปหน้าอุโบสถวัดสองพี่น้อง และยอดเจดีย์ที่สว่างเรือง | อ/3-…/K, A | ก/06-…/06-02, 06-03 |
| `day-sanghadana.png` | 16 | ศาลาสีชมพูทอง แถวพระนั่งบนอาสนะยาว หน้าพระมีกล่องสังฆทานสีขาวเรียงกัน ผู้คนชุดขาวนั่งพนมมือ | (ในอาคาร ไม่ต้องแนบ) | ก/10-พิธีถวายสังฆทานวัดตะเคียน/10-03, 10-06 |
| `day-welcome-bangpla.png` | 17 | แถวพระเดินบนพรมดอกไม้เข้าสู่ลานกลม ที่กลางลานมีเจดีย์ทองบนฐานขาว มีซุ้มประตูกลีบบัว | อ/5-วัดบางปลา/A, F | ก/05-…/05-01, 05-08 |
| `day-alms-bangpla.png` | 22 | ตอนเช้าตรู่ แถวพระถือบาตรเดินผ่านแถวผู้คนชุดขาวที่ยืนใส่บาตร หลังแถวเป็นเจดีย์ทองบางปลา | อ/5-…/B, D | ก/02-ตักบาตร/02-05, 02-02 |
| `day-welcome-dhammakaya.png` | 24 | แถวพระยาวบนถนนที่ปูกลีบดอกไม้ ข้างหลังเป็นมหาวิหารพระมงคลเทพมุนี (โดมทองบนฐานซ้อนชั้นสีฟ้ากลางสระน้ำ) | อ/7-วัดพระธรรมกาย/A, E | ก/05-…/05-07, 05-09 |
| `day-alms-whiteroad.png` | 29 | แถวพระถือบาตรหลายแถวเป็นแนวยาว สลับกับแถวผู้คนชุดขาวบนถนนสีขาว ไกล ๆ เป็นโดมทองมหาธรรมกายเจดีย์ | อ/7-…/G, K | ก/02-…/02-01, 02-07 |
| `day-finale.png` | 31 | กลางคืน โดมทองมหาธรรมกายเจดีย์สว่างเรือง ลานรอบเจดีย์เต็มไปด้วยดวงประทีปเรียงเป็นวงหลายวง (ภาพนี้เป็นภาพปิดท้าย จึงให้อลังการที่สุดในชุด) | อ/7-…/G, J | ก/07-ชิตังเม-จุดประทีปวัดพระธรรมกาย-31มค/07-01, 07-02 |

### 14.2 วันเตรียมงานและวันพัก 7 ภาพ — ทำทีหลังได้

| ไฟล์ | วัน | ฉาก | ภาพอาคาร | ภาพกิจกรรม |
|---|---|---|---|---|
| `day-prep-lotus.png` | 2, 4 | อาสาสมัครชุดขาวกำลังวางแนวดวงประทีปและม้วนผ้าบนลานรอบอาคารโลตัสแลนด์ | ล/2B | ก/03-อาสาสมัครเตรียมงาน/03-08, 03-02 |
| `day-prep-songpinong.png` | 6, 8, 9, 11 | อาสาสมัครปูพรมแดงและจัดแนวประทีปหน้าอุโบสถวัดสองพี่น้อง | อ/3-…/B | ก/03-…/03-01, 03-03 |
| `day-alms-songpinong.png` | 13 | แถวพระรับบาตรริมแม่น้ำหน้าวัดสองพี่น้อง ผู้คนชุดขาวใส่บาตร | อ/3-…/D | ก/02-…/02-04, 02-06 |
| `day-prep-alms.png` | 18, 21, 28 | อาสาสมัครจัดโต๊ะผ้าขาวเป็นแถวยาวสำหรับตักบาตร ยกลังของ และปูพรม (ไม่ระบุสถานที่ ใช้ได้หลายวัน) | (ไม่ต้องแนบ) | ก/03-…/03-04, 03-06 |
| `day-chitangme-yai.png` | 19 | ในวิหารคดยามค่ำ ระฆังทองใบใหญ่ พระสองรูปกำลังตีระฆัง แถวผู้คนชุดขาวนั่งบนเก้าอี้ ไกล ๆ เป็นโดมทอง | (ในอาคาร ไม่ต้องแนบ) | ก/11-ชิตังเม-วันคล้ายวันเกิดคุณยาย/11-02, 11-01 |
| `day-prep-dhammakaya.png` | 25, 26, 27, 30 | อาสาสมัครวางแนวดวงประทีปเป็นวงกว้างบนลานธรรม ไกล ๆ เป็นโดมทอง | อ/7-…/K | ก/03-…/03-08, ก/06-…/06-05 |
| `day-rest.png` | 7, 14, 15, 20, 23 | ยามเช้าฟ้าใส พระและผู้คนชุดขาวนั่งสมาธิเงียบ ๆ บนลานโล่ง มีต้นสนและเมฆบาง ๆ (ไม่ระบุสถานที่) | (ไม่ต้องแนบ) | ก/12-วันพักเติมบุญ-ปฏิบัติธรรม/12-01, 12-04 |

### Prompt ตั้งต้น (เปลี่ยนข้อความในวงเล็บเหลี่ยมตามตาราง)

> Redraw as a new illustration in exactly the style of the FIRST attached image: a small isometric diorama on a floating rounded stone tile, soft pastel sky gradient behind it, clean outlines, warm flat shading, simple small figures with plain faces. Use the other attached photos only to understand the real building shape and the activity; do not copy any real person, logo, sign or text from them. Scene: [the procession of monks in saffron robes walking on a colorful flower-petal carpet toward the octagonal pyramid-roof memorial hall surrounded by a moat, people in white sitting with hands pressed together along both sides]. Keep the building and the main action inside the central square of the frame so it still reads when cropped to a small circle. 1600x900, no text, no numbers, no flags, no watermark, no frame.

ทำภาพแรกให้ได้สไตล์ที่ชอบก่อน แล้วสั่งต่อในแชตเดิมว่า "ทำภาพถัดไปในชุดเดียวกัน สไตล์ มุมกล้อง และขนาดเท่าเดิม" สีและเส้นจะได้ไปทางเดียวกันทั้งชุด

### เมื่อได้ภาพแล้ว Claude จะทำต่อ

- แปลงเป็น WebP 960 × 540 แล้วลบ PNG ต้นฉบับออกจาก `public/`
- ใส่ภาพใหม่ลง `cover_image_url` ของทุกวันผ่านไฟล์ migration ใน `db/` (ภาพนี้ใช้กับวงกลมบนแผนที่และภาพย่อตอนเช็กอิน)
- **ภาพถ่ายจริง** `real-stop-*.webp` ยังใช้ต่อใน `story_image_url` (เรื่องเล่าประจำวัน) ของวันที่ 3, 8, 10, 16, 17 และ 24 ตามข้อตกลงเดิมที่ว่าสถานที่จริงต้องใช้ภาพจริง ส่วนวันที่ไม่มีภาพจริงจะใช้ภาพประกอบใหม่ในเรื่องเล่าด้วย
- ไม่ต้องวาดอนุสรณ์สถานคลองบางนางแท่น (ลำดับที่ 2) และวัดปากน้ำ (ลำดับที่ 6) เพราะเส้นทาง 31 วันไม่ได้แวะสองแห่งนี้ ภาพอ้างอิงเก็บไว้เผื่อใช้ภายหลัง

---

## 15. น้องหมี V-PEACE: ชุดประจำแรงค์ 6 ชุด และวาดน้องหมีเดิมใหม่ (การ์ดบุญ · ป็อปอัปเลื่อนแรงค์ · หน้าเข้า · แท็บเส้นทาง · 23-12-2569)

น้องนิเสนอ (นำเสนอ ครั้งที่ 4) ให้น้องหมีขาวเปลี่ยนชุดตามแรงค์ ยิ่งแรงค์สูงชุดยิ่งหรู ทีมตกลงแล้วว่า:

1. **เสื้อน้องหมีมีโลโก้ V-PEACE** ตามภาพน้องนิ
2. **น้องหมีทุกภาพในแอปใช้หน้าตาและชุดตามภาพน้องนิ** (ตุ๊กตาขนนุ่ม 3D เสื้อแจ็กเก็ตขาวขลิบแดง) แทนชุดเดิมที่เป็นเสื้อกั๊กฟ้าในข้อ 8 จึงต้องวาดน้องหมีที่มีอยู่แล้วใหม่ด้วย (ข้อ 15.2) ไม่อย่างนั้นจะเห็นน้องหมีสองแบบปนกัน
3. หมุดน้องหมีเดินบนแผนที่ **ไม่**เปลี่ยนชุดตามแรงค์ (ใช้ชุดพื้นฐานชุดเดียว) — *เปลี่ยนแล้ว 23-12-2569: ให้เปลี่ยนตามแรงค์ ดูข้อ 15.5*
4. ในเกมยังเรียกว่า "แรงค์" ไม่ใช่ "เลเวล" ภาพจึงห้ามมีป้าย LV

**ภาพอ้างอิง (มีในเครื่องแล้ว)**

- `เสนอ feature ใหม่โดยน้องนิ\นำเสนอ ครั้งที่ 4 (23-12-2569)\Six white bear levels with walkie-talkies.png` (ต่อไปเรียกว่า **ภาพน้องนิ**): ตาราง 6 ช่อง แถวบน LV.1, LV.2, LV.3 จากซ้ายไปขวา แถวล่าง LV.4, LV.5, LV.6 ใช้เป็นต้นแบบหน้าตา ชุด และสไตล์การเรนเดอร์
- `เสนอ feature ใหม่โดยน้องนิ\นำเสนอ ครั้งที่ 4 (23-12-2569)\Six-bear level chart in motion.gif`: ภาพเดียวกันแบบขยับ ดูท่าเดินได้
- `docs/brand/vpeace-logo-mark@4x.png`: โลโก้ V-PEACE จริง (ตราแดง วงกลมมีสามเหลี่ยมขาวตรงกลาง รอบนอกเป็นคนตัวเล็กจับมือกันเป็นวง) **แนบทุกภาพ** ให้ตราบนอกเสื้อเป็นรูปนี้ ไม่ใช่ตราที่ Gemini คิดเอง

**ลักษณะน้องหมีที่ต้องเหมือนกันทุกภาพ** (ตามภาพน้องนิ)

- หมีขนขาวฟูแบบตุ๊กตา หัวกลมโต หูกลมด้านในสีชมพู แก้มชมพู ตาโตสีน้ำตาลเข้มมีประกาย จมูกดำเล็ก ยิ้มเปิดปาก
- เสื้อแจ็กเก็ตแขนสั้นสีขาว คอตั้ง ซิปหน้าขลิบแดง กระเป๋าหน้า 2 ใบ กางเกงขาว รองเท้าผ้าใบขาว
- **โลโก้ที่อกซ้าย:** ตราแดงตาม `docs/brand/vpeace-logo-mark@4x.png` และคำว่า `V-PEACE` ตัวเล็กสีแดงใต้ตรา เหมือนตำแหน่งในภาพน้องนิ (คำนี้เป็นตัวหนังสือเดียวที่ยอมให้มีในภาพข้อ 15)
- ไม่ต้องมีเหรียญ RBK ห้อยคอ และไม่ต้องมีเสื้อกั๊กฟ้าแบบน้องหมีเดิม

### 15.1 น้องหมีชุดประจำแรงค์ 6 ภาพ — จำเป็น

- ไฟล์: `public/ranks/bear-bronze.png`, `bear-silver.png`, `bear-gold.png`, `bear-platinum.png`, `bear-diamond.png`, `bear-conqueror.png` (Claude แปลงเป็น WebP เอง)
- ขนาด: 1024 × 1024 px PNG **พื้นหลังโปร่งใส**
- ใช้ที่: ป็อปอัปเลื่อนแรงค์ (สูงราว 200 px), การ์ดบุญ และตู้ชุดน้องหมีในคอลเลกชันตราเกียรติยศ (ราว 96 px, ชุดที่ยังไม่ถึงแอปจะทำเป็นเงาดำเอง) ตราแรงค์ 6 อันเดิมใน `public/ranks/` ยังใช้อยู่ ไม่ได้แทนกัน
- **ทุกภาพจัดวางเหมือนกัน:** ท่าเดินไปทางขวาแบบภาพน้องนิ ตัวน้องหมีขนาดเท่ากัน อยู่ตำแหน่งเดียวกัน เท้าห่างขอบล่างราว 60 px เพื่อให้วางเรียงในตู้โชว์แล้วตรงแนว ของประดับ (ผ้าคลุม ปีก วงแสง) ยื่นออกนอกตัวได้ แต่ต้องห่างขอบภาพอย่างน้อย 40 px
- **ตัดออกจากภาพน้องนิ:** ป้าย LV, พื้นหลังสีฟ้า, วงแหวนเรืองแสงที่พื้น (แอปวาดฐานเอง), ขีดเหลืองข้างหัว
- เส้นขอบชัดพอจะแยกจากพื้นหลังสีฟ้าอ่อนและสีขาวของแอปเมื่อย่อเหลือ 96 px

| ไฟล์ | แรงค์ในเกม (ดวงบุญ) | ช่องในภาพน้องนิ | ชุดและของประกอบ |
|---|---|---|---|
| `bear-bronze.png` | Bronze · ผู้เริ่มเดินทางบุญ (0) | LV.1 | ชุดพื้นฐาน + กระเป๋าเป้สีน้ำเงิน กำมือชูขึ้นข้างหนึ่ง |
| `bear-silver.png` | Silver · แสงประทีปอาสา (500) | LV.2 | ผ้าพันคอแดงขลิบขาว นาฬิกาข้อมือเงิน กระเป๋าสะพายข้างสีครีม ถือวิทยุสื่อสารสีแดง |
| `bear-gold.png` | Gold · ผู้พิทักษ์เส้นทางบุญ (1,500) | LV.3 | ผ้าคลุมไหล่สีขาวขลิบทองลายใบไม้ กลัดเข็มทองรูปดวงอาทิตย์ เข็มขัดและกระเป๋าคาดเอวสีทอง ถือวิทยุสื่อสารสีแดง |
| `bear-platinum.png` | Platinum · ขุนพลกัลยาณมิตร (3,000) | LV.4 | ผ้าคลุมยาวสีฟ้าใสเหลือบรุ้ง กลัดคริสตัลฟ้า กำไลคริสตัลทั้งสองข้อมือ |
| `bear-diamond.png` | Diamond · เพชรยอดมงกุฎอาสา (5,000) | LV.5 | มงกุฎเงินประดับพลอยน้ำเงิน ผ้าคลุมกำมะหยี่น้ำเงินลายดาวขลิบเงิน คริสตัลน้ำเงินเล็ก ๆ ลอยเป็นวงรอบตัว |
| `bear-conqueror.png` | Conqueror · ผู้พิชิตเส้นทางธรรมยาตรา (7,500) | LV.6 | มงกุฎทองประดับพลอยเหลือง ปีกทองเรืองแสง วงแสงทองหลังศีรษะ ผ้าคลุมยาวสีขาวลายทอง กลัดดวงอาทิตย์ทอง |

**วิธีสร้างให้เป็นชุดเดียวกัน:** สร้าง `bear-bronze.png` ก่อน ให้ผู้ใช้ดูว่าหน้าตาและโลโก้ถูกต้อง แล้วสร้างที่เหลือในแชตเดิม แนบภาพ bronze ที่ได้เป็นภาพแรกทุกครั้ง สั่งว่าคงตัวหมี ท่า ขนาด ตำแหน่ง และแสงเดิม เปลี่ยนแค่ชุดและของประกอบ

Prompt ตั้งต้น `bear-bronze.png` (แนบภาพน้องนิเป็นภาพแรก ตามด้วยโลโก้):
> Recreate the bear in the top-left cell (LV.1) of the first attached image as a single character on a fully transparent background, 1024x1024. A cute fluffy white plush bear mascot, soft 3D render, big round head, round ears with pink insides, pink blush cheeks, big glossy dark-brown eyes, small black nose, open happy smile. He wears a white short-sleeve zip jacket with red zipper trim and two front pockets, white trousers and white sneakers, and a navy-blue backpack; one fist raised cheerfully. On the left chest: the red emblem from the second attached image (a red circle with a white triangle inside, ringed by small red figures holding hands) with the small red word "V-PEACE" under it. Walking to the right in a three-quarter view, the same pose as the reference. Feet about 60 px above the bottom edge. Remove the "LV" label, the blue background, the glowing floor ring and the yellow motion marks. No other text, no background, no ground ring.

Prompt แรงค์ถัดไป (แชตเดิม แนบ bear-bronze ที่ได้เป็นภาพแรก ตามด้วยภาพน้องนิ):
> Make the next rank of the same set. Keep the bear, face, white V-PEACE jacket and chest logo, pose, size, position on the canvas and lighting exactly the same as the first attached image. Change only the outfit and props to match the [LV.2 / LV.3 / LV.4 / LV.5 / LV.6] cell of the second attached image: [ใส่รายละเอียดชุดจากตารางเป็นภาษาอังกฤษ]. Capes, wings and halos may extend beyond the body but must stay at least 40 px inside the canvas edges. Transparent background, 1024x1024, no "LV" label, no glowing floor ring, no text other than the small "V-PEACE" under the chest emblem.

### 15.2 วาดน้องหมีที่มีอยู่ในแอปใหม่ในชุด V-PEACE — จำเป็น

ภาพเหล่านี้ใช้อยู่แล้วในหน้าโหลด หน้าเข้าเกม บับเบิลแนะนำบนแท็บเส้นทาง และหมุด "จุดวันนี้" ตอนนี้เป็นน้องหมีเสื้อกั๊กฟ้ามีเหรียญ RBK (ข้อ 8) ให้วาดใหม่เป็นน้องหมีตัวเดียวกับ `bear-bronze.png` (ชุดพื้นฐาน V-PEACE + กระเป๋าเป้สีน้ำเงิน) **ท่าทาง ขนาด และการจัดวางเหมือนไฟล์เดิมทุกอย่าง** เพื่อให้ Claude ใส่แทนได้โดยไม่ต้องแก้ตำแหน่งในโค้ด

- แนบ `bear-bronze.png` ที่ได้จากข้อ 15.1 เป็นภาพแรก (หน้าตาและชุด) ตามด้วยไฟล์เดิมของภาพนั้น (ท่าทางและการจัดวาง) และโลโก้ `docs/brand/vpeace-logo-mark@4x.png`
- ไม่ต้องมีเหรียญ RBK ห้อยคอ ไม่มีเสื้อกั๊กฟ้า

| ไฟล์ใหม่ | ไฟล์เดิมที่ต้องแนบ | ท่า | ขนาด |
|---|---|---|---|
| `public/assets/guide-bear-wai.png` | `public/assets/guide-bear-wai.webp` | ยืนพนมมือไหว้ ยิ้มอ่อนโยน หันเฉียงขวาเล็กน้อย | 1024 × 1024 พื้นใส ยืนเต็มตัว เท้าห่างขอบล่างราว 40 px มีเงาวงรีจาง ๆ ใต้เท้า |
| `public/assets/guide-bear-present.png` | `public/assets/guide-bear-present.webp` | ผายมือขวาออกไปทางขวาระดับอก ยิ้ม | เหมือนแถวบน |
| `public/assets/guide-bear-cheer.png` | `public/assets/guide-bear-cheer.webp` | ยิ้มกว้าง ชูพาสปอร์ตเล่มเล็กสีน้ำเงินขอบทองขึ้นข้างหนึ่ง | เหมือนแถวบน |
| `public/assets/bear-walk-sheet.png` | `public/assets/bear-walk-sheet.webp` | เดินไปทางขวา 4 ช่อง: ก้าวซ้าย, กลางก้าว, ก้าวขวา, กลางก้าว | 1024 × 256 พื้นใส ช่องละ 256 × 256 ตัวหมีขนาดและตำแหน่งเท่ากันทุกช่อง เท้าระดับเดียวกัน (ห่างขอบล่างราว 20 px) ไม่มีเงาพื้น |

- `bear-walk-sheet` แสดงจริงแค่ 54–68 px ต้องเห็นหัวขาว เสื้อขาวขลิบแดง และเป้น้ำเงินชัด ลดรายละเอียดขนได้ ตราที่อกเป็นจุดแดงเล็ก ๆ ก็พอ ไม่ต้องเห็นตัวหนังสือ

Prompt ท่ายืน (แนบ bear-bronze เป็นภาพแรก ไฟล์เดิมเป็นภาพที่สอง ตามด้วยโลโก้):
> Draw the exact same bear as the first attached image (same face, white V-PEACE zip jacket with red trim, red emblem and small "V-PEACE" on the left chest as in the third image, navy backpack, white trousers and sneakers), in the same pose, framing and size as the second attached image: [hands pressed together in a respectful Thai wai greeting]. No RBK medal, no blue vest. Full body, standing, three-quarter view turned slightly to the right, feet about 40 px above the bottom edge, soft oval shadow under the feet. Transparent background, 1024x1024, no other text.

Prompt ภาพเดิน (แนบ bear-bronze เป็นภาพแรก `bear-walk-sheet.webp` เดิมเป็นภาพที่สอง):
> Sprite sheet in exactly the same layout as the second attached image: 4 frames in one horizontal row, each frame exactly 256x256 on a 1024x256 transparent canvas. The same bear as the first attached image (white jacket with red trim, small red chest emblem, navy backpack), side three-quarter view walking to the right, looping walk cycle: frame 1 left foot forward, frame 2 passing pose, frame 3 right foot forward, frame 4 passing pose. Same size and position in every frame, feet on the same baseline, bold clean shapes readable at 60 px, no ground shadow, no text.

### 15.3 ไอคอนแอป — ทำเมื่อทีมตกลงเปลี่ยนไอคอนด้วย

ไอคอนตอนนี้ (`public/icons/icon-512.png`, ข้อ 12) เป็นหน้าน้องหมีเสื้อกั๊กฟ้า ถ้าทีมตกลงให้เปลี่ยน ใช้กติกาเดียวกับข้อ 12.1 ทุกข้อ (1024 × 1024 พื้นเต็มสีฟ้า `#11A2FC` หน้าหมีอยู่ในวงกลมกลางกว้างราว 640 px ห้ามมีตัวหนังสือ) เปลี่ยนแค่ชุดเป็นเสื้อขาวขลิบแดงของ `bear-bronze.png` และแนบ bear-bronze แทน guide-bear-wai ตราที่อกวาดเป็นตราแดงเล็ก ๆ ได้ แต่ห้ามมีคำว่า V-PEACE เพราะไอคอนห้ามมีตัวหนังสือ ไฟล์: `public/assets/app-icon.png`

**ลำดับการทำ:** 15.1 `bear-bronze.png` ก่อน (ส่งให้ผู้ใช้ดู) → แรงค์ที่เหลือ 5 ภาพ → 15.2 ท่ายืน 3 ภาพ → ภาพเดิน → 15.3 ถ้าทีมตกลง

**เมื่อเสร็จ:** วาง PNG ตามชื่อไฟล์ในตาราง `git add` เฉพาะไฟล์เหล่านั้น แล้ว commit ด้วยข้อความ `assets: V-PEACE bears, rank outfits and redraw (section 15)` ห้าม commit โฟลเดอร์ `เสนอ feature ใหม่โดยน้องนิ` ไม่ต้องแปลง WebP และไม่ต้องแก้โค้ด Claude ทำต่อเอง (ใส่ภาพแทนไฟล์เดิม ทำตู้ชุดน้องหมีในคอลเลกชันตรา และใส่น้องหมีในป็อปอัปเลื่อนแรงค์)

---

### 15.4 น้องหมีนำทาง 3 ท่า ในชุดของแรงค์ที่เหลือ 5 ชุด — ทำเพิ่ม (15 ภาพ)

ตอนนี้น้องหมีนำทาง 3 ท่า (ข้อ 15.2) ใส่ชุดพื้นฐาน (Bronze) เสมอ ผู้เล่นที่ขึ้นแรงค์สูงแล้วจะยังเห็นน้องหมีชุดพื้นฐาน ข้อนี้วาด 3 ท่าเดิมในชุดของแรงค์ Silver ถึง Conqueror เพื่อให้น้องหมีนำทางใส่ชุดตามแรงค์ของผู้เล่น

- ใช้ที่: หน้าโหลดตอนเปิดแอป (ท่าไหว้), บับเบิลแนะนำบนแท็บเส้นทาง (ท่าผายมือ), บับเบิลเชียร์บนแท็บเส้นทาง (ท่าชูพาสปอร์ต) แสดงสูงราว 76-104 px
- หน้าเข้าเกม (onboarding) ยังใช้ชุดพื้นฐาน เพราะผู้เล่นใหม่เริ่มที่ Bronze เสมอ
- หมุดน้องหมีเดินบนแผนที่ แยกไปทำในข้อ 15.5
- ขนาด: 1024 × 1024 px PNG **พื้นหลังโปร่งใส** ไม่มีตัวหนังสืออื่นนอกจาก `V-PEACE` ใต้ตราที่อก

**ชื่อไฟล์** (Claude แปลงเป็น WebP เอง ชุด Bronze ใช้ไฟล์ข้อ 15.2 อยู่แล้ว)

| แรงค์ | ท่าไหว้ | ท่าผายมือ | ท่าชูพาสปอร์ต |
|---|---|---|---|
| Silver | `public/assets/guide-bear-wai-silver.png` | `guide-bear-present-silver.png` | `guide-bear-cheer-silver.png` |
| Gold | `guide-bear-wai-gold.png` | `guide-bear-present-gold.png` | `guide-bear-cheer-gold.png` |
| Platinum | `guide-bear-wai-platinum.png` | `guide-bear-present-platinum.png` | `guide-bear-cheer-platinum.png` |
| Diamond | `guide-bear-wai-diamond.png` | `guide-bear-present-diamond.png` | `guide-bear-cheer-diamond.png` |
| Conqueror | `guide-bear-wai-conqueror.png` | `guide-bear-present-conqueror.png` | `guide-bear-cheer-conqueror.png` |

ทุกไฟล์อยู่ใน `public/assets/`

**ท่าและการจัดวาง: เหมือนภาพชุดพื้นฐานจาก commit `172283d` ทุกอย่าง** (ไฟล์ต้นฉบับอยู่ใน git history: `git show 172283d:public/assets/guide-bear-wai.png > ไฟล์.png` ทำนองเดียวกันกับ present และ cheer)

- ตัวหมี หน้าตา ท่า มุมกล้อง ขนาดตัว และแสง เหมือนภาพชุดพื้นฐานของท่านั้น เปลี่ยนแค่ชุดและของประกอบ
- **เท้าอยู่ระดับเดิม** ห่างขอบล่างราว 40 px (ภาพชุดพื้นฐาน: ปลายเท้าที่ y ≈ 970-986) และมีเงาวงรีจาง ๆ ใต้เท้าเหมือนเดิม
- ของประดับ (ผ้าคลุม ปีก มงกุฎ วงแสง คริสตัลลอย) ต้องห่างขอบภาพอย่างน้อย 40 px ภาพชุดพื้นฐานหัวเกือบชนขอบบน (ท่าไหว้ y ≈ 27, ท่าชูพาสปอร์ต y ≈ 15) แรงค์ที่มีมงกุฎหรือวงแสง (Diamond, Conqueror) จึงให้**ย่อทั้งตัวลงเท่า ๆ กันเท่าที่จำเป็น** ให้มงกุฎ วงแสง และปลายปีกอยู่ในภาพ โดยเท้ายังอยู่ระดับเดิม ทั้ง 3 ท่าของแรงค์เดียวกันย่อเท่ากัน
- ท่ามีของในมืออยู่แล้ว: ท่าไหว้พนมมือ, ท่าผายมือผายมือขวา, ท่าชูพาสปอร์ตชูพาสปอร์ตเล่มน้ำเงินขอบทอง **ไม่ต้องถือวิทยุสื่อสาร** ของแรงค์ Silver และ Gold (ให้เหน็บวิทยุไว้ที่เข็มขัดหรือกระเป๋าแทน) ส่วนของอื่นในตารางข้อ 15.1 ใส่ครบ
- ชุดของแต่ละแรงค์ตามตารางข้อ 15.1 และให้ตรงกับภาพ `public/ranks/bear-{silver..conqueror}.png` ที่ได้แล้ว (commit `172283d`) ทุกรายละเอียด: สีผ้า ลาย ตำแหน่งเข็มกลัด รูปทรงมงกุฎและปีก
- ไม่ต้องมีเหรียญ RBK ห้อยคอ ไม่มีป้าย LV ไม่มีพื้นหลัง ไม่มีวงแหวนเรืองแสงที่พื้น

**วิธีสร้างให้เป็นชุดเดียวกัน:** ทำทีละแรงค์ แชตละแรงค์ เริ่ม Silver ก่อนแล้วให้ผู้ใช้ดู

1. แนบ 3 ภาพ: ภาพชุดพื้นฐานของท่านั้น (ท่าและการจัดวาง), `bear-{rank}.png` ของแรงค์นั้น (ชุด), โลโก้ `docs/brand/vpeace-logo-mark@4x.png`
2. สร้างท่าไหว้ก่อน พอได้แล้ว ท่าผายมือและท่าชูพาสปอร์ตให้แนบภาพท่าไหว้ของแรงค์นั้นที่ได้แล้วเพิ่มเป็นภาพที่ 4 เพื่อให้ชุดตรงกันทั้ง 3 ท่า

Prompt (แนบภาพตามลำดับข้อ 1):
> Redraw the bear in the first attached image in the outfit of the bear in the second attached image. Keep everything from the first image exactly: the same bear, face, pose, hands, camera angle, body size, lighting, the soft oval shadow under the feet, and the feet at the same height (about 40 px above the bottom edge). Change only the clothing and accessories to match the second image: [ใส่รายละเอียดชุดจากตารางข้อ 15.1 เป็นภาษาอังกฤษ]. The chest emblem is the red logo in the third attached image with the small red word "V-PEACE" under it. Do not hold a walkie-talkie; if the outfit has one, clip it to the belt. Crowns, halos, capes, wings and floating crystals must stay at least 40 px inside every canvas edge; if they do not fit, scale the whole bear down evenly, just enough, keeping the feet at the same height. Transparent background, 1024x1024, no ground ring, no "LV" label, no other text.

สำหรับท่าที่ 2 และ 3 เติมท้าย prompt:
> The fourth attached image is the same rank in another pose: match its outfit, colours and scale exactly.

**หลังได้ภาพ Claude จะ:** แปลง WebP ตัดกรอบให้เท้าตรงแนวกับชุดพื้นฐาน และให้แอปเลือกภาพตามแรงค์ปัจจุบันของผู้เล่น (ไฟล์ไหนยังไม่มี แอปใช้ชุดพื้นฐานแทน จึงส่งทีละแรงค์ได้)

### 15.5 น้องหมีเดินในชุดของแรงค์ที่เหลือ 5 ชุด — ทำเพิ่ม (5 ภาพ)

ทีมเปลี่ยนใจจากข้อ 15 (ข้อ 3) และข้อ 15.4: ให้น้องหมีเดินใส่ชุดตามแรงค์ของผู้เล่นด้วย ตอนนี้น้องหมีเดินใส่ชุดพื้นฐาน (Bronze) เสมอ ข้อนี้วาดภาพเดินชุดเดิม (ข้อ 15.2) ในชุดของแรงค์ Silver ถึง Conqueror

- ใช้ที่: หมุด "จุดวันนี้" บนแท็บเส้นทาง (กรอบสี่เหลี่ยม **54 px** บนมือถือ, 68 px บนจอใหญ่) และหน้าโหลดตอนเปิดแอป (104 px) เล่น 4 ช่องวนไปเรื่อย ๆ
- ชุด Bronze ใช้ `bear-walk-sheet` เดิม ไม่ต้องวาดใหม่

**ชื่อไฟล์** (Claude แปลงเป็น WebP เอง)

| แรงค์ | ไฟล์ |
|---|---|
| Silver | `public/assets/bear-walk-sheet-silver.png` |
| Gold | `public/assets/bear-walk-sheet-gold.png` |
| Platinum | `public/assets/bear-walk-sheet-platinum.png` |
| Diamond | `public/assets/bear-walk-sheet-diamond.png` |
| Conqueror | `public/assets/bear-walk-sheet-conqueror.png` |

**เลย์เอาต์: เหมือนภาพเดินชุดพื้นฐานจาก commit `172283d` ทุกอย่าง** (ดึงต้นฉบับด้วย `git show 172283d:public/assets/bear-walk-sheet.png > bear-walk-sheet-base.png`)

- 1024 × 256 px PNG **พื้นหลังโปร่งใส** แบ่ง 4 ช่องแนวนอน ช่องละ 256 × 256 พอดี
- 4 ช่องเรียงเหมือนเดิม: ก้าวซ้าย, กลางก้าว, ก้าวขวา, กลางก้าว เดินไปทางขวา มุมเฉียงข้าง ท่าเดินเหมือนภาพชุดพื้นฐานทุกช่อง
- **เท้าอยู่ระดับเดิมทุกช่อง** (ภาพชุดพื้นฐาน: ปลายเท้าที่ y ≈ 243-246 หัวที่ y ≈ 18 ตัวหมีอยู่ราว x 55-200 ของแต่ละช่อง) ไม่มีเงาพื้น
- **ของประดับต้องอยู่ในช่องของตัวเอง** ห่างขอบช่องทุกด้านอย่างน้อย 8 px ห้ามล้ำเข้าช่องข้าง ๆ เด็ดขาด เพราะแอปเลื่อนภาพทีละ 256 px ถ้าปีกหรือผ้าคลุมล้ำช่อง จะเห็นปีกของอีกเฟรมโผล่มากระพริบ
- ภาพชุดพื้นฐานหัวเกือบชนขอบบนอยู่แล้ว แรงค์ที่มีมงกุฎ ปีก หรือวงแสง (Diamond, Conqueror และ Gold/Platinum ถ้าผ้าคลุมปลิวกว้าง) ให้**ย่อทั้งตัวลงเท่า ๆ กันเท่าที่จำเป็น** โดยเท้ายังอยู่ระดับเดิมและตัวยังอยู่กลางช่อง ทั้ง 4 ช่องของแรงค์เดียวกันย่อเท่ากัน
- ภาพเดินควรขยับเป็นจังหวะเดียวกันทั้งชุด: ผ้าคลุมหรือปีกพลิ้วตามก้าวเล็กน้อยได้ แต่รูปทรงและขนาดต้องคงที่ ไม่ให้กระพริบเปลี่ยนไปมาระหว่างช่อง

**ย่อเหลือ 54 px ต้องดูออกว่าเป็นแรงค์ไหน:** วาดของประจำแรงค์ให้ใหญ่ สีชัด รูปทรงเรียบ และตัดของชิ้นเล็กที่มองไม่เห็นอยู่แล้วออก

| แรงค์ | ของที่ต้องเห็นชัด | ตัดออกได้ |
|---|---|---|
| Silver | ผ้าพันคอแดงขลิบขาวผืนใหญ่ปลิวไปด้านหลัง กระเป๋าสะพายข้างสีครีม | นาฬิกาข้อมือ |
| Gold | ผ้าคลุมไหล่สีขาวขลิบทอง เข็มขัดทอง | ลายใบไม้บนผ้าคลุม (เหลือขลิบทองพอ) |
| Platinum | ผ้าคลุมยาวสีฟ้าใสเหลือบรุ้งปลิวไปด้านหลัง | กำไลคริสตัล |
| Diamond | มงกุฎเงินพลอยน้ำเงิน ผ้าคลุมน้ำเงินเข้มขลิบเงิน | ลายดาวเล็ก ๆ, คริสตัลลอยรอบตัว (ถ้าเก็บไว้ ให้เหลือ 2-3 เม็ดใหญ่ และอยู่ในช่องของตัวเอง) |
| Conqueror | ปีกทองเรืองแสงพับไปด้านหลัง มงกุฎทอง วงแสงทองหลังศีรษะ ผ้าคลุมขาวลายทอง | ลายละเอียดบนผ้าคลุม |

- ชุดทุกแรงค์ต้องตรงกับภาพ `public/ranks/bear-{silver..conqueror}.png` (commit `172283d`) และภาพน้องหมีนำทางของแรงค์นั้น (ข้อ 15.4, commit `038b8bf`): สีผ้า รูปทรงมงกุฎและปีก
- **ไม่ถือวิทยุสื่อสาร** (มือแกว่งตามก้าว) ของ Silver และ Gold ให้เหน็บวิทยุไว้ที่เข็มขัดหรือกระเป๋า หรือตัดออกได้เพราะเล็กเกินจะเห็น
- เป้น้ำเงินของชุดพื้นฐานยังสะพายอยู่ทุกแรงค์ ถ้าผ้าคลุมหรือปีกบังจนมองไม่เห็นก็ได้
- ตราที่อกเป็นจุดแดงเล็ก ๆ เหมือนภาพชุดพื้นฐาน ไม่ต้องมีตัวหนังสือ `V-PEACE` (เล็กเกินจะอ่าน) ไม่มีตัวหนังสืออื่น ไม่มีป้าย LV ไม่มีวงแหวนเรืองแสงที่พื้น

**วิธีสร้างให้เป็นชุดเดียวกัน:** ทำทีละแรงค์ แชตละแรงค์ เริ่ม Silver ก่อนแล้วให้ผู้ใช้ดู

1. แนบ 3 ภาพตามลำดับ: ภาพเดินชุดพื้นฐาน `bear-walk-sheet-base.png` (เลย์เอาต์และท่าเดิน), `bear-{rank}.png` ของแรงค์นั้น (ชุด ซึ่งเป็นท่าเดินไปทางขวาอยู่แล้ว), `guide-bear-wai-{rank}.png` ของแรงค์นั้น (ชุดจากอีกมุม)
2. ได้ภาพแล้วเช็กเองก่อนส่ง: ตัดดูทีละช่อง 256 px ว่าไม่มีชิ้นส่วนของช่องข้าง ๆ ล้ำเข้ามา และเท้าทั้ง 4 ช่องอยู่ระดับเดียวกัน ถ้าไม่ผ่านให้สั่งแก้ในแชตเดิม

Prompt (แนบภาพตามลำดับข้อ 1):
> Sprite sheet in exactly the same layout as the first attached image: 4 frames in one horizontal row, each frame exactly 256x256 on a 1024x256 transparent canvas. The same bear and the same looping walk cycle as the first image (walking to the right, side three-quarter view; frame 1 left foot forward, frame 2 passing pose, frame 3 right foot forward, frame 4 passing pose), with the feet on the same baseline as the first image. Change only the outfit to match the bear in the second and third attached images: [ใส่ "ของที่ต้องเห็นชัด" ของแรงค์นั้นจากตารางเป็นภาษาอังกฤษ]. Make the rank items big, bold and simple so they read at 54 px; leave out tiny details. No walkie-talkie in the hands. Every part of the bear, including capes, wings, crowns and halos, must stay inside its own 256x256 frame with at least 8 px of margin on every side and must never cross into the next frame; if it does not fit, scale the whole bear down evenly in all 4 frames, just enough, keeping the feet on the same baseline. Same size and position in every frame. Small red dot for the chest emblem, no text, no ground shadow, no glowing floor ring, no "LV" label.

**เมื่อเสร็จ:** วาง PNG ตามชื่อไฟล์ในตาราง `git add` เฉพาะไฟล์เหล่านั้น แล้ว commit ด้วยข้อความ `assets: walk sheets for ranks silver to conqueror (section 15.5)` ห้าม commit โฟลเดอร์ `เสนอ feature ใหม่โดยน้องนิ` และไฟล์ `bear-walk-sheet-base.png` ไม่ต้องแปลง WebP และไม่ต้องแก้โค้ด

**หลังได้ภาพ Claude จะ:** แปลง WebP ให้ขนาดตัวหมีและแนวเท้าตรงกับชุดพื้นฐาน ให้หมุดบนแผนที่และหน้าโหลดเลือกภาพเดินตามแรงค์ของผู้เล่น ขยายกรอบหมุดถ้าปีกของแรงค์สูงต้องการที่มากขึ้น และเช็กที่จอ 320 px ว่าไม่บังป้าย "จุดวันนี้" (ไฟล์ไหนยังไม่มี แอปใช้ชุดพื้นฐานแทน จึงส่งทีละแรงค์ได้)

## ไม่ต้องสร้างใหม่

- **ภาพสถานที่จริง 7 จุด** (`public/landmarks/real-stop-*.webp`): ใช้ภาพถ่ายจริงจากคลังภาพของสำนักสื่อ DMC ที่เลือกไว้แล้ว ห้ามใช้ภาพ AI แทน เพราะเป็นสถานที่จริง (ภาพประกอบในข้อ 14 ใช้กับวงกลมบนแผนที่เท่านั้น ส่วนเรื่องเล่าประจำวันยังใช้ภาพจริงเหมือนเดิม)
- **ตราแรงค์** (`public/ranks/`), แบนเนอร์ Leaderboard และแบนเนอร์มินิเกม: มีอยู่แล้ว
