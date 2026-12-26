"""งานของเธรดหลักต่อหนึ่งลาน: python tools/feel/cost.py <รุ่น,รุ่น> <ลาน,ลาน> <กี่รอบ> [js]
นับเป็นเวลา CPU ของเธรด (tdur) จึงนิ่งกว่าการจับเฟรมเมื่อเครื่องมีงานอื่น  js = แยกตามฟังก์ชันด้วย"""
import sys, collections, statistics as st
from page import Page, run
NAMES = ('FunctionCall', 'UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'RasterTask')
def one(chromium, build, level, js):
    x = Page(chromium, build, level); x.set_lamps(); ev, done = [], []
    x.cdp.on('Tracing.dataCollected', lambda e: ev.extend(e['value'])); x.cdp.on('Tracing.tracingComplete', lambda e: done.append(1))
    if js: x.cdp.send('Profiler.enable'); x.cdp.send('Profiler.setSamplingInterval', {'interval': 200}); x.cdp.send('Profiler.start')
    x.cdp.send('Tracing.start', {'categories': 'devtools.timeline,disabled-by-default-devtools.timeline,toplevel', 'transferMode': 'ReportEvents'})
    for cells, still in x.legs():
        x.touch('touchStart', x.cell(cells[0]))
        if len(cells) > 1: x.drag(cells)
        if still: x.wait(1300 + 900)
        x.touch('touchEnd'); x.wait(120)
    x.wait(1200)
    prof = x.cdp.send('Profiler.stop')['profile'] if js else None
    x.cdp.send('Tracing.end')
    while not done: x.wait(100)
    main = collections.Counter(e['tid'] for e in ev if e['name'] == 'UpdateLayoutTree').most_common(1)[0][0]
    d, big = collections.Counter(), []
    for e in ev:
        if e.get('ph') != 'X': continue
        ms = e.get('tdur', 0) / 1000
        if e['name'] == 'RasterTask' or (e['name'] in NAMES and e['tid'] == main): d[e['name']] += ms
        if e['name'] == 'RunTask' and e['tid'] == main: d['main'] += ms; big.append(ms)
    d['frames'] = sum(e['name'] == 'Commit' and e['tid'] == main for e in ev)
    d['taskmax'] = max(big or [0])
    x.close(); fn = collections.Counter()
    if prof:
        nodes = {n['id']: n['callFrame'] for n in prof['nodes']}
        for i, dt in zip(prof['samples'], prof['timeDeltas']): fn[f"{nodes[i]['functionName'] or 'anon'}:{nodes[i]['lineNumber']}"] += dt / 1000
    return d, fn
def main(chromium):
    builds, levels, n = sys.argv[1].split(','), sys.argv[2].split(','), int(sys.argv[3]); js = 'js' in sys.argv
    for level in levels:
        got = {b: [] for b in builds}
        for i in range(n):
            for b in (builds if i % 2 == 0 else builds[::-1]): got[b].append(one(chromium, b, level, js))
        for b in builds:
            print(level, b.ljust(5), ' '.join(f'{k}={st.median(d[k] for d, _ in got[b]):.0f}' for k in ('main', *NAMES, 'frames', 'taskmax')), flush=True)
            if js: print('   ', ' '.join(f'{k}={v:.0f}' for k, v in got[b][0][1].most_common(26)))
run(main)
