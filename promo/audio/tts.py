"""พากย์ด้วย Google AI Studio (Gemini TTS) — ใช้คีย์ชุดเดียวกับ ehbapmai (ไม่พิมพ์คีย์ออกจอ)
python audio/tts.py [id ...]   สร้างเฉพาะไฟล์ที่ยังไม่มี"""
import base64, json, os, sys, urllib.request, urllib.error, wave
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.expanduser('~/.agents/skills/story-shorts-studio/scripts'))
from common import gemini_api_keys  # noqa: E402
here = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(__import__('os').environ['TTS_CONFIG'], encoding='utf-8'))
keys = gemini_api_keys(cfg)
print('keys:', len(keys))
VOICE = {'N': 'Charon', 'B': 'Puck'}
# รุ่น 3.8 อ่านคำกำกับออกเสียงด้วย จึงส่งข้อความไทยล้วนเท่านั้น
MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts']
def make(i_l):
    i, l = i_l
    out = f"{here}/raw/{l['id']}.wav"
    if os.path.exists(out): return l['id'], 'exists'
    err = ''
    order = keys[i % len(keys):] + keys[:i % len(keys)]
    for model in MODELS:
        for k in order:
            body = {'contents': [{'parts': [{'text': l['text']}]}],
                    'generationConfig': {'responseModalities': ['AUDIO'], 'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': VOICE[l['v']]}}}}}
            req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
                                         data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': k})
            try:
                r = json.loads(urllib.request.urlopen(req, timeout=90).read())
                p = r['candidates'][0]['content']['parts'][0]['inlineData']
                data = base64.b64decode(p['data'])
                if data[:4] == b'RIFF': open(out, 'wb').write(data)
                else:
                    with wave.open(out, 'wb') as w:
                        w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(data)
                return l['id'], model
            except urllib.error.HTTPError as e: err = f'{model} HTTP {e.code} {e.read()[:140]!r}'
            except Exception as e: err = f'{model} {type(e).__name__} {str(e)[:80]}'
    return l['id'], 'FAIL ' + err
lines = json.load(open(f'{here}/lines.json', encoding='utf-8'))
if sys.argv[1:]: lines = [l for l in lines if l['id'] in sys.argv[1:]]
with ThreadPoolExecutor(4) as ex:
    for r in ex.map(make, enumerate(lines)): print(*r, flush=True)
