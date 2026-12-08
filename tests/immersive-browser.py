#!/usr/bin/env python3
"""Verify actual browser behavior; external API calls are blocked, no live email."""
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
def configure(page):
    page.add_init_script("localStorage.setItem('skyfall-cinematic-mode','lite')")
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') and '/api/skyfall/' not in r.request.url else r.abort())
def open_view(page):
    page.locator('[data-immersive-open]').click()
    page.wait_for_function("['webgl','flat'].includes(document.querySelector('[data-immersive-dialog]').dataset.renderer)")
    page.wait_for_function("document.querySelector('[data-immersive-dialog]').dataset.yaw")
    return page.locator('[data-immersive-dialog]'),page.locator('[data-panorama-view]')
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':1280,'height':720});configure(page)
        page.add_init_script("""const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,opts){return orig.call(this,type,type==='webgl'?{...opts,failIfMajorPerformanceCaveat:false}:opts)}""")
        errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
        page.goto(origin);page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='true'")
        assert not any('/panorama.webp' in r for r in requests)
        assert page.locator('#ask-input').is_visible()
        dialog,view=open_view(page);assert dialog.get_attribute('data-renderer')=='webgl'
        page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='false'")
        before=float(dialog.get_attribute('data-yaw'));page.mouse.move(640,300);page.mouse.down();page.mouse.move(930,350,steps=5);page.mouse.up()
        assert abs(float(dialog.get_attribute('data-yaw'))-before)>.1
        before=float(dialog.get_attribute('data-fov'));page.mouse.wheel(0,-120);page.wait_for_function(f"Number(document.querySelector('[data-immersive-dialog]').dataset.fov)<{before}")
        page.locator('[data-panorama-reset]').click();assert abs(float(dialog.get_attribute('data-yaw'))-.34)<.001
        view.focus();page.keyboard.press('ArrowRight');assert float(dialog.get_attribute('data-yaw'))>.4
        page.keyboard.press('Escape');assert not dialog.is_visible();assert page.locator('#ask-input').is_visible()
        page.wait_for_function("document.querySelector('[data-cinematic]').dataset.running==='true'")
        result=page.evaluate("""async()=>{const {PanoramaRenderer}=await import('/js/cinematic/panorama.js');const im=new Image();im.src='/assets/immersive/panorama.webp';await im.decode();const c=document.createElement('canvas'),r=new PanoramaRenderer(c,im),g=r.gl;const sample=()=>{const a=new Uint8Array(c.width*c.height*4);g.readPixels(0,0,c.width,c.height,g.RGBA,g.UNSIGNED_BYTE,a);return a};r.draw({yaw:0,pitch:0,fov:90},240,120);const a=sample();r.draw({yaw:1.4,pitch:.2,fov:90},240,120);const b=sample();let changed=0,lit=0;for(let i=0;i<a.length;i+=4){if(a[i]+a[i+1]+a[i+2]>0)lit++;if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])changed++;}const error=g.getError();r.dispose();return {changed,lit,total:a.length/4,error}}""")
        assert result['error']==0 and result['lit']>result['total']*.8 and result['changed']>result['total']*.3,result
        assert not errors,errors
        print('PASS desktop drag, wheel zoom, keyboard/reset, Escape, homepage pause/resume and actual WebGL readback',result,flush=True)
        page.close()
        ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,reduced_motion='reduce');page=ctx.new_page();configure(page)
        page.add_init_script("""const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,opts){return type==='webgl'?null:orig.call(this,type,opts)}""")
        page.goto(origin);assert page.locator('#ask-input').is_visible()
        dialog,view=open_view(page);assert dialog.get_attribute('data-renderer')=='flat'
        page.wait_for_function("document.querySelector('[data-panorama-flat]').style.backgroundSize")
        before=float(dialog.get_attribute('data-yaw'))
        view.evaluate("""el=>{const send=(name,id,x,y)=>el.dispatchEvent(new PointerEvent(name,{pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));send('pointerdown',1,100,250);send('pointermove',1,200,280);send('pointerup',1,200,280)}""")
        assert abs(float(dialog.get_attribute('data-yaw'))-before)>.1
        before=float(dialog.get_attribute('data-fov'))
        view.evaluate("""el=>{const send=(name,id,x,y)=>el.dispatchEvent(new PointerEvent(name,{pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));send('pointerdown',1,110,300);send('pointerdown',2,210,300);send('pointermove',2,280,300);send('pointerup',1,110,300);send('pointerup',2,280,300)}""")
        assert float(dialog.get_attribute('data-fov'))<before
        page.locator('[data-panorama-close]').click();assert not dialog.is_visible()
        print('PASS mobile viewport, synthetic touch drag/pinch, reduced motion and non-WebGL fallback',flush=True)
        ctx.close();browser.close()
finally:
    server.shutdown();server.server_close()
