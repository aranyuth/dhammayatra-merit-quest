"""ความลื่นของการลากทั้งลาน: python tools/feel/frames.py <รุ่น,รุ่น> <ลาน,ลาน> <4,6> <กี่รอบ>
เฟรม = ช่วงห่างของ requestAnimationFrame, แตะถึงเห็น = จากเวลาของ touch ที่ทำให้หมีขยับ ถึงเฟรมถัดไปหลังภาพเปลี่ยน"""
import sys, json, statistics as st
from page import Page, run, OUT

PROBE = """() => {
  const R = window.__r = { f: [], long: [], react: [], marks: {} };
  let last = 0; const tick = (t) => { if (last) R.f.push([t, t - last]); last = t; requestAnimationFrame(tick) }; requestAnimationFrame(tick);
  new PerformanceObserver((l) => l.getEntries().forEach((e) => R.long.push([e.startTime, e.duration]))).observe({ type: 'longtask' });
  const hero = document.querySelector('.cb-actor[data-role="hero"]'); let moved = 0, open = true;
  addEventListener('pointermove', (e) => { moved = e.timeStamp }, true);
  let quiet = 0;
  new MutationObserver(() => { const now = performance.now(); if (open && moved && now - quiet > 90) { open = false; const from = moved; requestAnimationFrame(() => { const ch = new MessageChannel(); ch.port1.onmessage = () => { R.react.push(performance.now() - from); open = true }; ch.port2.postMessage(0) }) } quiet = now }).observe(hero, { attributes: true, attributeFilter: ['style'] });
}"""

def pct(v, p): v = sorted(v); return v[min(len(v) - 1, int(len(v) * p))] if v else 0
def one(chromium, build, level, slow):
    x = Page(chromium, build, level, slow=slow); x.set_lamps(); x.ev(PROBE); x.wait(200)
    walk, burst = [], []
    now = lambda: x.ev('performance.now()')
    for cells, still in x.legs():
        x.touch('touchStart', x.cell(cells[0])); a = now()
        if len(cells) > 1: x.drag(cells); walk.append((a, now()))
        if still: x.wait(1300); b = now(); x.wait(900); burst.append((b - 100, b + 1000))
        x.touch('touchEnd'); x.wait(120)
    x.wait(1300); r = x.ev('window.__r')
    done = x.ev("document.querySelectorAll('.cb-petal.is-laid').length")
    x.close()
    pick = lambda spans, rows: [d for t, d in rows if any(a <= t <= b for a, b in spans)]
    f, g = pick(walk, r['f']), pick(burst, r['f'])
    over = lambda v: 100 * sum(d for d in v if d > 34) / max(1, sum(v))
    return {'p50': pct(f, .5), 'p95': pct(f, .95), 'max': max(f or [0]), 'slow%': over(f), 'long': sum(pick(walk, r['long'])), 'longmax': max(pick(walk, r['long']) or [0]),
            'b50': pct(g, .5), 'b95': pct(g, .95), 'bmax': max(g or [0]), 'bslow%': over(g), 'react': st.median(r['react'] or [0]), 'react95': pct(r['react'], .95), 'laid': done}

def main(chromium):
    builds, levels, rates, n = sys.argv[1].split(','), sys.argv[2].split(','), [int(v) for v in sys.argv[3].split(',')], int(sys.argv[4])
    for level in levels:
        for slow in rates:
            got = {b: [] for b in builds}
            for i in range(n):
                for b in (builds if i % 2 == 0 else builds[::-1]): got[b].append(one(chromium, b, level, slow))
            for b in builds:
                print(level, f'{slow}x', b.ljust(5), ' '.join(f'{k}={st.median(r[k] for r in got[b]):.0f}[{min(r[k] for r in got[b]):.0f}-{max(r[k] for r in got[b]):.0f}]' for k in got[b][0]), flush=True)
run(main)
