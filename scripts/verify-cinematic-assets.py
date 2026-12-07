from pathlib import Path
import hashlib,json
from PIL import Image
p=Path(__file__).resolve().parents[1]/'assets/cinematic'; m=json.loads((p/'manifest.json').read_text())
expected={'office-1280.webp':(1280,720),'office-1920.webp':(1920,1080),'office-2560.webp':(2560,1440),'office-3840.webp':(3840,2160),'office-5120.webp':(5120,2880),'office-portrait-540.webp':(540,960),'office-portrait-900.webp':(900,1600),'office-portrait-1440.webp':(1440,2560),'depth-landscape.png':(1024,576),'depth-portrait.png':(576,1024)}
assert len(m['assets'])==len(expected) and {a['file'] for a in m['assets']}==set(expected)
for a in m['assets']:
    f=p/a['file']; data=f.read_bytes(); assert hashlib.sha256(data).hexdigest()==a['sha256']; assert len(data)==a['bytes']<=a['budget']
    with Image.open(f) as im:
        im.load(); assert im.size==expected[f.name]==(a['width'],a['height']); assert im.format==('PNG' if f.suffix=='.png' else 'WEBP')
print('PASS: all ten cinematic assets decoded, dimensions and digests verified')
