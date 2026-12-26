"""ให้ Gemini ถอดเสียงมิกซ์จริงกลับเป็นข้อความ เพื่อตรวจว่าพากย์ชัดและไม่มีคำเกิน"""
import base64, json, os, subprocess, sys, urllib.request
sys.path.insert(0, os.path.expanduser('~/.agents/skills/story-shorts-studio/scripts'))
from common import gemini_api_keys
here = os.path.dirname(os.path.abspath(__file__))
mp3 = subprocess.run(['ffmpeg','-v','error','-i',f'{here}/../public/audio/mix.wav','-ac','1','-b:a','96k','-f','mp3','-'],capture_output=True).stdout
body = {'contents':[{'parts':[{'inlineData':{'mimeType':'audio/mp3','data':base64.b64encode(mp3).decode()}},{'text':'ถอดเสียงพูดภาษาไทยทุกคำตามที่ได้ยินจริง พร้อมเวลาเริ่ม (วินาที) ทีละประโยค แล้วบอกว่ามีคำไหนอ่านเพี้ยนหรือเพลงกลบเสียงพูดหรือไม่ ตอบสั้น แล้วให้คะแนนเพลงประกอบ 1-10 ในฐานะเพลงเทรลเลอร์เกมไทยแนวอบอุ่น บอกข้อเสียที่ชัดที่สุด 3 ข้อพร้อมเวลา (เช่น เพี้ยน แข็ง ดังเกิน เบาเกิน)'}]}]}
for k in gemini_api_keys(json.load(open(__import__('os').environ['TTS_CONFIG'],encoding='utf-8'))):
    for m in ('gemini-3.8-flash','gemini-2.5-flash'):
        try:
            r = json.loads(urllib.request.urlopen(urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','x-goog-api-key':k}),timeout=50).read())
            print(m, ''.join(p.get('text','') for p in r['candidates'][0]['content']['parts'])); sys.exit(0)
        except Exception as e: print(m, type(e).__name__, getattr(e,'code',''))
