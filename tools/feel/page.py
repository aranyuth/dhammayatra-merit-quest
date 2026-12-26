"""ตัวขับหน้าทดลอง: เปิดเบราว์เซอร์ แตะจริงผ่าน CDP ตามเวลาบนนาฬิกา (เครื่องช้า = จุดห่างขึ้น เหมือนมือถือจริง)"""
import json, os, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('FEEL_URL', 'http://127.0.0.1:4271')
OUT = os.environ.get('FEEL_OUT', '.')
SEEN = json.dumps(['path', 'chain', 'lotus', 'friend', 'basket', 'big-lamp', 'spare', 'cover', 'boat', 'tables', 'mist', 'buddy', 'bud'])

# มือถือวาดภาพด้วย GPU จึงใช้ GPU จริงของเครื่องนี้ ตั้ง FEEL_SOFT=1 = ให้ CPU วาดแทน (แย่ที่สุดที่เป็นไปได้)
GPU = [] if os.environ.get('FEEL_SOFT') else ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist']

class Page:
    def __init__(self, chromium, build, level='', w=390, h=844, slow=1, calm=False, large=False, loud=False, dpr=2, args=()):
        self.b = chromium.launch(args=[*GPU, *args])
        self.ctx = self.b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, device_scale_factor=dpr, reduced_motion='reduce' if calm else 'no-preference')
        self.ctx.add_init_script(f'localStorage.setItem("dhammayatra_court_seen_v1", {json.dumps(SEEN)})')
        self.ctx.route(lambda u: '127.0.0.1' not in u, lambda r: r.abort())
        self.p = self.ctx.new_page()
        self.p.set_default_timeout(60000)
        self.errors = []
        self.p.on('pageerror', lambda e: self.errors.append(str(e)[:200]))
        self.cdp = self.ctx.new_cdp_session(self.p)
        self.p.goto(f'{BASE}/{build}/?level={level}' + ('&large=1' if large else '') + ('&loud=1' if loud else ''))
        self.p.wait_for_selector('.cb-tile' if level else '#root', state='attached')
        self.p.wait_for_timeout(900)
        if level:
            self.level = self.p.evaluate('id => window.__levels.find(l => l.id === id)', level)
            self.w = len(self.level['rows'][0])
            self.at = self.p.evaluate("Object.fromEntries([...document.querySelectorAll('.cb-tile')].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.cell, [r.x + r.width / 2, r.y + r.height / 2]] }))")
        if slow > 1: self.cdp.send('Emulation.setCPUThrottlingRate', {'rate': slow})
        self.p.wait_for_timeout(300)

    def ev(self, js, *a): return self.p.evaluate(js, *a)
    def wait(self, ms): self.p.wait_for_timeout(ms)
    def cell(self, c): return self.at[str(c)]
    def touch(self, kind, p=None): self.cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': p[0], 'y': p[1]}] if p else []})

    def drag(self, cells, per=150):
        """ลากผ่านช่องตามลำดับ ช่องละ per มิลลิวินาที จบที่ช่องสุดท้ายโดยยังไม่ยกนิ้ว"""
        pts = [self.cell(c) for c in cells]
        t0 = time.perf_counter()
        while True:
            k = (time.perf_counter() - t0) * 1000 / per
            i = min(int(k), len(pts) - 1)
            a, b = pts[i], pts[min(i + 1, len(pts) - 1)]
            f = min(1, k - i)
            self.touch('touchMove', [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
            if k >= len(pts) - 1: return
            time.sleep(max(0, 0.016 - (time.perf_counter() - t0) % 0.016))

    def legs(self):
        """คำตอบตัวอย่างแบ่งเป็นช่วงลาก: (ช่องที่ผ่าน, หยุดนิ่งตอนจบไหม) ขึ้นเรือ = ยกนิ้วแล้วเริ่มใหม่"""
        s = self.level['solution']; out = []; cur = [s['path'][0]]
        for i, c in enumerate(s['path']):
            if i:
                if abs(c - s['path'][i - 1]) not in (1, self.w): out.append((cur, False)); cur = [c]
                else: cur.append(c)
            if i in s['stills']: out.append((cur, True)); cur = [c]
        if len(cur) > 1: out.append((cur, False))
        return out

    def set_lamps(self):
        for c in self.level['solution']['spares']:
            self.p.locator('.cb-tray').tap(); self.wait(250); self.p.touchscreen.tap(*self.cell(c)); self.wait(500)

    def close(self):
        if self.errors: print('  errors', self.errors[:3])
        self.b.close()

def run(fn):
    with sync_playwright() as pw: fn(pw.chromium)
