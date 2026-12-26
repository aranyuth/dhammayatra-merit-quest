"""ช่วงสำคัญในการเล่นจริง: python tools/feel/moments.py <รุ่น> <ลาน,ลาน>
1) โคมที่ติดในการหยุดครั้งเดียว: ลำดับโน้ตและช่วงห่าง  2) การสั่นทั้งหมด แบบปกติ / ปิดเสียง / ลดการเคลื่อนไหว
3) เครื่องเสียงหลับแล้วตื่นช้า 800 ms: เสียงที่สั่งค้างไว้ออกมาพร้อมกันกี่เสียง"""
import sys
from page import Page, run

LOG = """() => {
  window.__log = []; window.__buzz = [];
  navigator.vibrate = (ms) => { window.__buzz.push(ms); return true };
  for (const k of ['light', 'bigLight', 'wave', 'step']) { const f = window.__sound[k]; window.__sound[k] = (...a) => { window.__log.push([k, Math.round(performance.now()), a[0]]); return f(...a) } }
}"""

def play(chromium, build, level, **kw):
    x = Page(chromium, build, level, **kw); x.set_lamps(); x.ev(LOG)
    for cells, still in x.legs():
        x.touch('touchStart', x.cell(cells[0]))
        if len(cells) > 1: x.drag(cells)
        if still: x.wait(2400)
        x.touch('touchEnd'); x.wait(150)
    x.wait(1500); r = x.ev('[window.__log, window.__buzz]'); laid = x.ev("document.querySelectorAll('.cb-petal.is-laid').length"); x.close()
    return r[0], r[1], laid

def main(chromium):
    build, levels = sys.argv[1], sys.argv[2].split(',')
    for level in levels:
        log, buzz, laid = play(chromium, build, level, loud=True)
        for i, (k, t, a) in enumerate(log):
            if k != 'wave': continue
            lamps = [(n, u - t, o) for n, u, o in log[i:] if n in ('light', 'bigLight') and u - t < 1500]
            print(level, 'wave ->', ' '.join(f"{'big' if n == 'bigLight' else o}@{u}" for n, u, o in lamps))
        steps = sum(k == 'step' for k, _, _ in log)
        print(level, f'vibration: loud {buzz} for {steps} steps | muted', play(chromium, build, level)[1], '| reduced motion', play(chromium, build, level, loud=True, calm=True)[1], flush=True)
    x = Page(chromium, build, levels[0], loud=True)
    x.p.locator('.cb-plate').tap(); x.wait(400)
    print('wake', x.ev("""async () => {
      const P = BaseAudioContext.prototype, real = AudioContext.prototype.resume, make = P.createOscillator; let ctx = null; const born = [];
      P.createOscillator = function () { ctx = this; const o = make.call(this), s = o.start.bind(o); o.start = (t) => { born.push([this.state, performance.now(), t]); s(t) }; return o };
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      window.__sound.step(0); await wait(200); await ctx.suspend(); born.length = 0;
      const t0 = performance.now(); let up = null;
      AudioContext.prototype.resume = function () { return new Promise((r) => setTimeout(() => real.call(this).then(() => { up ??= performance.now() - t0; r() }), 800)) };
      for (let i = 0; i < 12; i++) { window.__sound.step(i % 8); await wait(100) }
      await wait(600);
      // เสียงที่ผู้เล่นได้ยินตั้งแต่ตื่นจนถึง 30 ms แรก = ที่ค้างมาทั้งหมด
      const asleep = born.filter(([s]) => s !== 'running').length, first = born.filter(([, w]) => w - t0 <= up + 30 && w - t0 >= up - 2).length;
      return { awakeAfterMs: Math.round(up), soundsAtOnce: asleep + first };
    }"""))
    x.close()
run(main)
