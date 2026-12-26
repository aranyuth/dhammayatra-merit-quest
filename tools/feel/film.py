"""ฟิล์มสตริปของการหยุดบนลานบัว: python tools/feel/film.py <รุ่น> <ลาน> <กว้าง> <สูง> [calm] [large]
ได้ไฟล์ <รุ่น>-<ลาน>-<กว้าง>.png ในโฟลเดอร์ FEEL_OUT ตัวเลขบนภาพ = ms นับจากคลื่นแสงออก"""
import base64, io, sys
from PIL import Image, ImageDraw
from page import Page, run, OUT
AT = [-800, -450, -120, 40, 120, 200, 290, 380, 480, 600, 760, 1000]

def main(chromium):
    build, level, w, h = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    calm = 'calm' in sys.argv; x = Page(chromium, build, level, w, h, calm=calm, large='large' in sys.argv); x.set_lamps()
    x.ev("() => { const f = window.__sound.wave; window.__sound.wave = (...a) => { window.__wave ??= Date.now(); return f(...a) } }")
    shots = []
    def got(e): shots.append((e['metadata']['timestamp'] * 1000, e['data'])); x.cdp.send('Page.screencastFrameAck', {'sessionId': e['sessionId']})
    legs = x.legs()
    x.cdp.on('Page.screencastFrame', got)
    for cells, still in legs:
        x.touch('touchStart', x.cell(cells[0])); x.drag(cells) if len(cells) > 1 else None
        if still:
            x.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 90, 'maxWidth': w * 2, 'maxHeight': h * 2})
            x.wait(3000); x.touch('touchEnd'); x.wait(300); break
        x.touch('touchEnd'); x.wait(150)
    t0 = x.ev('window.__wave'); r = x.ev("(() => { const r = document.querySelector('.court-board').getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom] })()"); x.cdp.send('Page.stopScreencast'); x.wait(300); x.close()
    cells = []
    for at in AT:
        t, data = min(shots, key=lambda s: abs(s[0] - t0 - at)); im = Image.open(io.BytesIO(base64.b64decode(data))).convert('RGB')
        k = im.width / w; im = im.crop([int(v * k) for v in r]); im = im.resize((300, int(300 * im.height / im.width)))
        ImageDraw.Draw(im).text((6, 4), f'{t - t0:.0f} ms', fill='white', stroke_width=2, stroke_fill='black', font_size=20); cells.append(im)
    H = cells[0].height; out = Image.new('RGB', (6 * 304, 2 * (H + 4)))
    for i, im in enumerate(cells): out.paste(im, ((i % 6) * 304, (i // 6) * (H + 4)))
    name = f"{OUT}/{build}-{level}-{w}{'-calm' if calm else ''}.png"; out.save(name); print(name, len(shots), 'frames')
run(main)
