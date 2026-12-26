"""รวมเสียง: BGM (Walzer) + ฉิ่ง/ขิม + เอฟเฟกต์ + เสียงพากย์ · 120 BPM · 60 วินาที"""
import json, os, wave, numpy as np
SR = 48000; DUR = 60.0; N = int(SR * DUR); here = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7)
f = lambda m: 440.0 * 2 ** ((m - 69) / 12)
T = lambda d: np.arange(int(d * SR)) / SR
class Bus:
    def __init__(s): s.b = np.zeros((N + SR * 4, 2))
    def add(s, x, t, g=1.0, pan=0.0):
        i = int(t * SR); n = min(len(x), len(s.b) - i)
        if n <= 0 or i < 0: return
        s.b[i:i+n, 0] += x[:n] * g * np.cos((pan + 1) * np.pi / 4) * 1.2
        s.b[i:i+n, 1] += x[:n] * g * np.sin((pan + 1) * np.pi / 4) * 1.2
def lp(x, fc):  # FFT lowpass นุ่ม
    X = np.fft.rfft(x, axis=0); fr = np.fft.rfftfreq(len(x), 1 / SR); h = 1 / (1 + (fr / fc) ** 4)
    return np.fft.irfft(X * (h[:, None] if x.ndim == 2 else h), len(x), axis=0)
def hp(x, fc):
    X = np.fft.rfft(x, axis=0); fr = np.fft.rfftfreq(len(x), 1 / SR); h = 1 - 1 / (1 + (fr / fc) ** 4)
    return np.fft.irfft(X * (h[:, None] if x.ndim == 2 else h), len(x), axis=0)
def khim(m, d=2.2):
    t = T(d); fr = f(m); y = 0
    for det in (-.0012, .0011):
        for k in range(1, 9): y = y + np.sin(2*np.pi*fr*(1+det)*k*(1+.0004*k*k)*t + k) * np.exp(-t*(1.5+.9*k)) / k**1.05
    return y * np.minimum(1, t / .002) * .25
def ranat(m, d=.7):
    t = T(d); fr = f(m)
    y = np.sin(2*np.pi*fr*t)*np.exp(-t*7) + .32*np.sin(2*np.pi*fr*3.93*t)*np.exp(-t*22) + .12*np.sin(2*np.pi*fr*9.1*t)*np.exp(-t*45)
    return (y + .10*rng.standard_normal(len(t))*np.exp(-t*220)) * np.minimum(1, t/.0012) * .55
def taiko(v=1.0, lo=48):
    t = T(1.1); ph = 2*np.pi*np.cumsum(lo + 70*np.exp(-t*28))/SR
    return (np.sin(ph)*np.exp(-t*5.5) + .25*lp(rng.standard_normal(len(t)), 900)*np.exp(-t*30)*2)*v
def ching(d=.5, br=1.0):
    t = T(d); return sum(np.sin(2*np.pi*fr*t+i)*np.exp(-t*(8+i*2)) for i, fr in enumerate((3140, 4630, 5890, 7420, 9350)))*.09*br
def bell(m, d=5):
    t = T(d); fr = f(m); return sum(a*np.sin(2*np.pi*fr*r*t)*np.exp(-t*q) for r,a,q in ((.5,.5,.5),(1,1,.8),(1.19,.5,1.2),(2.0,.45,1.6),(2.74,.3,2.4),(3.76,.18,3.4),(5.2,.1,5)))*np.minimum(1,t/.003)*.3
def riser(d, lo=300, hi=7000):
    t = T(d); x = rng.standard_normal(len(t)); y = np.zeros(len(t)); n = 24
    bands = [hp(lp(x, fc*1.5), fc/1.5) for fc in np.geomspace(lo, hi, 7)]
    pos = np.linspace(0, 6, len(t))
    for i, b in enumerate(bands): y += b*np.clip(1-abs(pos-i), 0, 1)
    return y * (t/d)**2 * .5
def whoosh(d=.7):
    t = T(d); x = rng.standard_normal(len(t)); y = hp(lp(x, 2600), 260); return y*np.sin(np.pi*(t/d))**2.6*.45
def impact():
    t = T(2.6); ph = 2*np.pi*np.cumsum(34+60*np.exp(-t*14))/SR
    return np.sin(ph)*np.exp(-t*2.2)*1.1 + lp(rng.standard_normal(len(t)), 1400)*np.exp(-t*7)*.7
def shimmer(base=86, n=9, gap=.045):
    y = np.zeros(int(SR*(n*gap+1.2)))
    for i in range(n):
        m = base + [0,2,4,7,9,12,14,16,19,21,24][i % 11]; t = T(1.1); x = np.sin(2*np.pi*f(m)*t)*np.exp(-t*7)*.13; k = int(i*gap*SR); y[k:k+len(x)] += x
    return y
LEVEL = ([0, 6, 13.6, 14, 30, 33, 37.8, 38, 47.8, 48.4, 53.6, 54, 55, 58, 58.6], [.72, .8, .95, 1.05, 1, .85, .95, 1.05, 1.05, .8, .85, 1.12, .8, .8, 1.05])  # เวลา (วินาที), ระดับเพลง
mus, wet, sfx = Bus(), Bus(), Bus()
# --- เพลงประกอบ: เรนเดอร์จาก trailer.music.js ด้วย Walzer แล้วเติมฉิ่งกับขิมบาง ๆ ให้มีกลิ่นไทย
w = wave.open(f'{here}/raw/bgm.wav'); assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (SR, 2, 2)
bgm = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2) / 32768; k = min(len(bgm), len(mus.b)); mus.b[:k] += bgm[:k]
for t0, t1 in ((14, 30), (38, 48), (54, 58)):
    for i in range(int((t1 - t0) * 2)): x = ching(.45 if i % 2 == 0 else .10); mus.add(x, t0 + i*.5, .30, -.35); wet.add(x, t0 + i*.5, .08)
for t, m in ((0, 74), (4, 81), (6, 78), (14, 86), (48, 83), (50, 81), (52, 76), (54, 86), (58, 86)): x = khim(m); mus.add(x, t, .22, -.3); wet.add(x, t, .22, .3)
# --- เอฟเฟกต์ตามเหตุการณ์ในภาพ
ev = json.load(open(f'{here}/cues.json', encoding='utf-8'))
mk = {'impact':impact,'whoosh':whoosh,'shimmer':shimmer,'riser':lambda: riser(1.6),'ding':lambda: bell(86,1.6)*.8,'tick':lambda: ranat(93,.2)*.5,
      'stamp':lambda: taiko(.9,70)[:int(.35*SR)]*np.linspace(1,0,int(.35*SR)),'lamp':lambda: shimmer(79,4,.05),'pop':lambda: khim(86,.35)}
for t, kind, g, *r in ev:
    x = mk[kind]()
    if r: idx = np.arange(0, len(x)-1, 2**(r[0]/12)); x = np.interp(idx, np.arange(len(x)), x)
    sfx.add(x, t, g); wet.add(x, t, g*.25)
# --- รีเวิร์บ
L = int(2.4*SR); ir = rng.standard_normal((L, 2))*np.exp(-np.arange(L)/SR*2.6)[:, None]; ir[:int(.018*SR)] = 0; ir = lp(ir, 5200)
ir /= np.sqrt((ir**2).sum(0))
M = len(wet.b)+L
rev = np.fft.irfft(np.fft.rfft(wet.b, M, axis=0)*np.fft.rfft(ir, M, axis=0), M, axis=0)[:len(wet.b)]
music = hp(mus.b+rev*.8, 28)
# --- เสียงพากย์ + หรี่เพลงใต้เสียงพูด
vo = Bus()
for l in json.load(open(f'{here}/vo_times.json', encoding='utf-8')):
    w = wave.open(f"{here}/raw/{l['id']}.wav"); x = np.frombuffer(w.readframes(w.getnframes()), np.int16)/32768; sr = w.getframerate()
    if w.getnchannels() == 2: x = x.reshape(-1, 2).mean(1)
    n = int(len(x)*SR/sr); x = np.interp(np.arange(n)*sr/SR, np.arange(len(x)), x)
    x = hp(x, 80); act = abs(x) > .02; x = x*(.13/np.sqrt((x[act]**2).mean())); x = np.tanh(x*1.5)/1.5
    vo.add(x, l['at'], 1/1.2/np.cos(np.pi/4)); wet_v = x*.0
def env(x, w): c = np.cumsum(np.r_[0, abs(x)]); k = int(w*SR); y = np.zeros(len(x)); y[k//2:k//2+len(x)-k] = (c[k:-1]-c[:-k-1])/k; return y
talk = np.clip(env(vo.b[:, 0], .35)/.03, 0, 1); k = int(.12*SR); talk = np.convolve(talk[::48], np.ones(120)/120, 'same'); talk = np.interp(np.arange(len(vo.b)), np.arange(len(talk))*48, talk)
loud = lambda x: np.sqrt((x**2).mean())
music *= .13/loud(music[14*SR:30*SR]); tt = np.arange(len(music))/SR; music *= np.interp(tt, *LEVEL)[:, None]; sfx.b *= .8
mix = music*(1-.58*talk)[:, None] + sfx.b*.55*(1-.25*talk)[:, None] + vo.b*1.15
mix = mix[:N]; fade = np.ones(N); fo = int(1.2*SR); fade[-fo:] = np.linspace(1, 0, fo)**1.3; mix *= fade[:, None]
mix = np.tanh(mix*1.25)/1.25; mix *= .88/abs(mix).max()
def save(p, x): 
    with wave.open(p, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1)*32767).astype('<i2').tobytes())
os.makedirs(f'{here}/../public/audio', exist_ok=True)
save(f'{here}/../public/audio/mix.wav', mix); save(f'{here}/raw/music_only.wav', music[:N]*.7/abs(music[:N]).max())
print('music rms', round(loud(music), 3), 'peak', round(abs(mix).max(), 2))
