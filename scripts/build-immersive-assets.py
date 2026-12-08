#!/usr/bin/env python3
"""Build and verify immutable V2 artwork; no network or AI model required."""
import argparse, hashlib, json, math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageOps
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/immersive'
HERO=OUT/'source-hero.jpg'
PANO=OUT/'source-panorama.png'
SOURCE_HASHES={HERO:'396c7aed41d41b11e5e32c975caa3c05818f738916e754e1e7b7b629caa914ab',PANO:'5fe55de542cb19c206380637416d115c8a4d8c8dd2b8d30b95a997b084e88579'}
LAND=[(1280,720,250000),(1920,1080,450000),(2560,1440,650000),(3840,2160,1100000),(5120,2880,1500000)]
PORT=[(540,960,140000),(900,1600,300000),(1440,2560,600000)]
# Crop width 486 pixels of the 1536x864 hero, centered on the desk occupant.
CROP=(850,0,1336,864)
EXPECTED={f'office-{w}.webp':(w,h,b) for w,h,b in LAND}|{f'office-portrait-{w}.webp':(w,h,b) for w,h,b in PORT}|{'depth-landscape.png':(1024,576,150000),'depth-portrait.png':(576,1024,150000),'panorama.webp':(2048,1024,900000)}
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def require(condition,message):
    if not condition: raise RuntimeError(message)
def check_sources():
    for p,h in SOURCE_HASHES.items(): require(digest(p)==h,'Source hash mismatch: '+p.name)
def record(name):
    p=OUT/name;w,h,b=EXPECTED[name]
    with Image.open(p) as im:
        im.load();require(im.size==(w,h) and im.format==('PNG' if p.suffix=='.png' else 'WEBP'),'Invalid asset '+name)
    require(p.stat().st_size<=b,'Asset budget exceeded '+name)
    return {'file':name,'width':w,'height':h,'bytes':p.stat().st_size,'budget':b,'sha256':digest(p)}
def webp(im,name):
    w,h,b=EXPECTED[name];im=im.resize((w,h),Image.Resampling.LANCZOS)
    for q in (88,84,80,76,72):
        im.save(OUT/name,'WEBP',quality=q,method=6)
        if (OUT/name).stat().st_size<=b: return record(name)
    raise RuntimeError('Asset budget exceeded '+name)
def build():
    check_sources()
    with Image.open(HERO) as im: hero=ImageOps.exif_transpose(im).convert('RGB')
    require(hero.size==(1536,864),'Hero size drift')
    records=[webp(hero,f'office-{w}.webp') for w,h,b in LAND]
    records += [webp(hero.crop(CROP),f'office-portrait-{w}.webp') for w,h,b in PORT]
    # Artwork-aligned artist-authored depth masks, NOT measured scene geometry.
    depth=Image.new('L',hero.size,45);d=ImageDraw.Draw(depth)
    d.polygon([(0,0),(470,0),(470,570),(0,670)],fill=80)
    d.polygon([(470,0),(1040,0),(1040,530),(470,570)],fill=100)
    d.polygon([(0,864),(0,635),(440,525),(1536,535),(1536,864)],fill=140)
    d.polygon([(400,550),(1450,525),(1536,545),(1536,864),(480,864)],fill=205)
    d.polygon([(950,285),(1100,255),(1250,293),(1300,542),(965,570)],fill=168)
    d.ellipse((1090,215,1190,370),fill=184)
    d.polygon([(1090,345),(1215,356),(1275,514),(1200,560),(984,565),(970,475)],fill=187)
    d.polygon([(1210,407),(1475,405),(1460,570),(1198,578)],fill=212)
    d.ellipse((729,393,880,540),fill=210)
    d.polygon([(1020,740),(1110,665),(1315,660),(1535,695),(1535,864),(920,864)],fill=238)
    depth=depth.filter(ImageFilter.GaussianBlur(10))
    depth.resize((1024,576),Image.Resampling.LANCZOS).save(OUT/'depth-landscape.png',optimize=True)
    depth.crop(CROP).resize((576,1024),Image.Resampling.LANCZOS).save(OUT/'depth-portrait.png',optimize=True)
    records += [record('depth-landscape.png'),record('depth-portrait.png')]
    with Image.open(PANO) as im: pano=im.convert('RGB').resize((2048,1024),Image.Resampling.LANCZOS)
    # Crossfade the very outer edge pair to reduce visible wrap discontinuity.
    # This is generated panorama art, not a calibrated spherical photograph.
    width,height=pano.size;band=32
    left=pano.crop((0,0,band,height));right=pano.crop((width-band,0,width,height)).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    seam=Image.blend(left,right,.5)
    for x in range(band):
        a=1-(x/(band-1));a=a*a*(3-2*a)
        mid=seam.crop((x,0,x+1,height))
        pano.paste(Image.blend(left.crop((x,0,x+1,height)),mid,a),(x,0))
        pano.paste(Image.blend(right.crop((x,0,x+1,height)),mid,a),(width-1-x,0))
    records.append(webp(pano,'panorama.webp'))
    (OUT/'manifest.json').write_text(json.dumps({'sources':{p.name:h for p,h in SOURCE_HASHES.items()},'portrait_crop':CROP,'method':'Lanczos enhanced-size exports; approximate authored depth; generated 2:1 panoramic artwork with edge crossfade','assets':records},indent=2)+'\n')
    verify()
def verify():
    check_sources();m=json.loads((OUT/'manifest.json').read_text())
    require(m['sources']=={p.name:h for p,h in SOURCE_HASHES.items()},'Manifest source drift')
    require(m['portrait_crop']==list(CROP),'Crop drift')
    require(len(m['assets'])==len(EXPECTED) and {a['file'] for a in m['assets']}==set(EXPECTED),'Asset set mismatch')
    for a in m['assets']:
        require(a==record(a['file']),'Manifest mismatch '+a['file'])
    print('PASS: verified source hashes and 11 responsive/panorama/depth assets')
    print(json.dumps(m,indent=2))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--verify',action='store_true');a=p.parse_args()
    verify() if a.verify else build()
