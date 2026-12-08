#!/usr/bin/env python3
"""Real Chromium smoke tests. --preview uses graphics-only package preview, not production UI.
No external API or contact submission. Optional software-WebGL test invokes the real shaders.
"""
import argparse, importlib.util, os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser();p.add_argument('--preview',action='store_true');p.add_argument('--executable');a=p.parse_args()
root=Path(__file__).resolve().parents[1]
if a.preview:
    spec=importlib.util.spec_from_file_location('serve_preview',root.parent/'tools/serve-preview.py'); mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);handler=mod.PreviewHandler
else:handler=partial(SimpleHTTPRequestHandler,directory=str(root))
server=ThreadingHTTPServer(('127.0.0.1',0),handler);Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
launch={'headless':True,'args':['--no-sandbox']};
if a.executable:launch['executable_path']=a.executable
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch(**launch)
    cases=[(1920,1080,1,'office-1920.webp'),(3840,2160,1,'office-3840.webp'),(5120,2880,1,'office-5120.webp'),(2560,1440,2,'office-5120.webp'),(390,844,3,'office-portrait-1440.webp'),(390,844,1,'office-portrait-540.webp')]
    for w,h,dpr,expected in cases:
      ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=dpr,reduced_motion='reduce');page=ctx.new_page(); requests=[];errors=[]
      page.on('pageerror',lambda e:errors.append(str(e)))
      page.on('request',lambda r:requests.append(urlparse(r.url).path) if '/assets/immersive/office-' in r.url else None)
      page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') and '/api/skyfall/' not in r.request.url else r.abort())
      page.goto(url,wait_until='load');page.wait_for_function("document.querySelector('[data-cinematic] img').complete && document.querySelector('[data-cinematic] img').naturalWidth>0")
      page.wait_for_function("!document.querySelector('[data-cinematic-controls]').hidden")
      src=page.locator('[data-cinematic] img').evaluate('(el)=>el.currentSrc');assert src.endswith('/'+expected),(w,h,dpr,src)
      assert len(requests)==1,requests
      assert page.locator('[data-cinematic]').get_attribute('data-render-mode')=='static'
      assert page.locator('[data-cinematic] canvas').is_hidden()
      assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
      assert not errors,errors
      if not a.preview: assert page.locator('#ask-input').is_visible() and page.locator('[data-ask-submit]').is_visible()
      print(f'PASS responsive {w}x{h} DPR {dpr} => {expected}; single image and reduced motion',flush=True);ctx.close()
    ctx=browser.new_context(viewport={'width':1366,'height':768});page=ctx.new_page();page.add_init_script("if (localStorage.getItem('skyfall-cinematic-mode') === null) localStorage.setItem('skyfall-cinematic-mode','lite')");page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') and '/api/skyfall/' not in r.request.url else r.abort());page.goto(url);page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='true'")
    rootloc=page.locator('[data-cinematic]'); page.mouse.move(1250,660);page.wait_for_function("parseFloat(document.querySelector('[data-cinematic]').style.getPropertyValue('--cam-x'))>6")
    before=rootloc.evaluate("el=>el.style.getPropertyValue('--cam-x')");assert float(before[:-2])>6
    page.mouse.move(50,120);page.wait_for_function("parseFloat(document.querySelector('[data-cinematic]').style.getPropertyValue('--cam-x'))< -5")
    page.locator('#open-preview' if a.preview else '.top-links [data-contact-mode]').click();page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='false'");assert rootloc.get_attribute('data-render-mode')=='static';page.keyboard.press('Escape');page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='true'")
    page.locator('[data-cinematic-quality]').select_option('static');page.wait_for_function("document.querySelector('[data-cinematic]').dataset.renderMode==='static'");page.reload();page.wait_for_function("!document.querySelector('[data-cinematic-controls]').hidden");assert page.evaluate("localStorage.getItem('skyfall-cinematic-mode')")=='static';assert page.locator('[data-cinematic-quality]').input_value()=='static';page.locator('[data-cinematic-quality]').select_option('lite');page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='true'");page.emulate_media(reduced_motion='reduce');page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='false'");assert rootloc.get_attribute('data-render-mode')=='static'
    print('PASS pointer tracking, easing, modal pause/resume, persisted still mode, live reduced motion',flush=True);ctx.close()
    ctx=browser.new_context(java_script_enabled=False,viewport={'width':1366,'height':768});page=ctx.new_page();page.goto(url);assert page.locator('[data-cinematic] img').is_visible();assert page.locator('[data-cinematic-controls]').is_hidden();print('PASS static artwork without JavaScript',flush=True);ctx.close()
    # Verify actual tilt controller via synthetic sensor events; not a physical device test.
    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=3);page=ctx.new_page();page.add_init_script("localStorage.setItem('skyfall-cinematic-mode','lite')");page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') and '/api/skyfall/' not in r.request.url else r.abort());page.goto(url);page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='true'");tilt=page.locator('[data-cinematic-tilt]');assert tilt.is_visible();tilt.click();page.wait_for_function("document.querySelector('[data-cinematic-tilt]').getAttribute('aria-pressed')==='true'");page.evaluate("window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:0,gamma:0}));window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:5,gamma:25}));");page.wait_for_function("Math.abs(parseFloat(document.querySelector('[data-cinematic]').style.getPropertyValue('--cam-x')))>3");tilt.click();assert tilt.get_attribute('aria-pressed')=='false';print('PASS synthetic tilt calibration, movement and disable (not physical sensor QA)',flush=True);ctx.close();browser.close()
    # Software rendering is explicitly allowed only in this isolated test so the shader is exercised even without a physical GPU.
    swlaunch={**launch,'args':launch['args']+['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']};browser=pw.chromium.launch(**swlaunch);page=browser.new_page(viewport={'width':800,'height':600});page.add_init_script("localStorage.setItem('skyfall-cinematic-mode','static');const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,opts){return orig.call(this,type,type==='webgl'?{...opts,failIfMajorPerformanceCaveat:false}:opts);};");page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') and '/api/skyfall/' not in r.request.url else r.abort());page.goto(url);page.wait_for_function("document.querySelector('[data-cinematic] img').complete && document.querySelector('[data-cinematic] img').naturalWidth>0")
    result=page.evaluate('''async()=>{const {DepthRenderer}=await import('/js/cinematic/depth-renderer.js');const img=document.querySelector('[data-cinematic] img');const c=document.createElement('canvas');const d=new DepthRenderer(c);const ok=await d.prepare(img,img.currentSrc,img.currentSrc.includes('portrait'),()=>true);if(!ok)throw Error('Not prepared');d.resize(320,180,1);const g=d.gl;const sample=()=>{const a=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,a);return a;};d.draw(0,0,0);const first=sample();d.draw(.013,.009,4);const second=sample();let changed=0,lit=0;for(let i=0;i<first.length;i+=4){if(first[i]+first[i+1]+first[i+2]>0)lit++;if(first[i]!==second[i]||first[i+1]!==second[i+1]||first[i+2]!==second[i+2])changed++;}const error=g.getError();d.dispose();return {changed,lit,total:first.length/4,error};}''');assert result['error']==0 and result['lit']>result['total']*.8 and result['changed']>result['total']*.1,result;print('PASS actual WebGL shader draw and depth motion readback (software GPU test):',result,flush=True);browser.close()
finally:server.shutdown();server.server_close()
