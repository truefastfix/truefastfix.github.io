import {DepthRenderer} from './depth-renderer.js?v=2.0.0';
import {clamp,pointerVector,tiltVector,ease,FrameBudget} from './motion.js';
const root=document.querySelector('[data-cinematic]');
if(root) initialize(root);
function initialize(root){
 const image=root.querySelector('img'),canvas=root.querySelector('canvas'),overlay=root.querySelector('[data-cinematic-fx]');
 const experience=root.closest('[data-experience]');const control=document.querySelector('[data-cinematic-quality]'),tilt=document.querySelector('[data-cinematic-tilt]'),status=document.querySelector('[data-cinematic-status]');
 if(!image||!canvas||!overlay||!experience||!control||!tilt||!status||!window.ResizeObserver||!window.AbortController)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(pointer: fine)'),portrait=matchMedia('(max-width: 900px) and (max-aspect-ratio: 4/5)');
 let choice='auto';try{const s=localStorage.getItem('skyfall-cinematic-mode');if(['auto','static','lite','depth'].includes(s))choice=s;}catch{}
 document.querySelector('[data-cinematic-controls]').hidden=false;control.value=choice;let mode='static',renderer=null,loading=0,frame=0,last=0,elapsed=0,x=0,y=0,tx=0,ty=0,tiltOn=false,tiltBase=null,tiltTimeout=0,tiltRequest=0,failed=false,disposed=false,artFailed=false;
 let budget=new FrameBudget(),liteBudget=new FrameBudget();let bounds=root.getBoundingClientRect();const sizeWatcher=new ResizeObserver(()=>{bounds=root.getBoundingClientRect();budget.resetSamples();});sizeWatcher.observe(root);const controller=new AbortController(),signal=controller.signal;
 const listen=(target,name,fn,options={})=>target.addEventListener(name,fn,{...options,signal});
 const viewer=document.querySelector('[data-immersive-dialog]');
 const paused=()=>document.hidden||reduced.matches||viewer?.open||experience.classList.contains('is-active')||document.querySelector('[data-contact-modal]')?.hidden===false;
 const wantsDepth=()=>choice==='depth'||(choice==='auto'&&fine.matches&&innerWidth>=900&&!navigator.connection?.saveData&&(navigator.deviceMemory===undefined||navigator.deviceMemory>=4));
 function describe(text){status.textContent=text;control.title=text;tilt.title=text;}
 function applyMode(next){mode=next;root.dataset.renderMode=next;if(next!=='depth')canvas.hidden=true;if(next==='static'){root.style.setProperty('--cam-x','0px');root.style.setProperty('--cam-y','0px');}describe(next==='depth'?'Depth rendering active':next==='lite'?'Lightweight motion active':'Still scene');}
 function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;budget.resetSamples();liteBudget.resetSamples();root.dataset.running='false';canvas.hidden=true;root.style.setProperty('--cam-x','0px');root.style.setProperty('--cam-y','0px');}
 function release(){loading++;renderer?.dispose();renderer=null;canvas.hidden=true;}
 function schedule(){if(!disposed&&!frame&&mode!=='static'&&!paused())frame=requestAnimationFrame(tick);}
 function tick(now){frame=0;if(disposed||paused()||mode==='static'){stop();return;}const dt=last?now-last:16.7;last=now;elapsed+=Math.min(dt,50)/1000;x=ease(x,tx,dt);y=ease(y,ty,dt);const driftX=Math.sin(elapsed*.18)*.11,driftY=Math.cos(elapsed*.14)*.06;
 root.dataset.running='true';
 if(mode==='depth'&&renderer?.ready){const rect=bounds;if(rect.width&&rect.height){renderer.resize(rect.width,rect.height,budget.scale);renderer.draw((x+driftX)*.02,(y+driftY)*.014,elapsed);canvas.hidden=false;const action=budget.sample(dt);if(action==='lite'){failed=true;release();applyMode('lite');describe('Lightweight motion (adaptive performance)');}}}
 if(mode==='lite'){const rect=bounds;root.style.setProperty('--cam-x',`${(x+driftX)*Math.min(22,rect.width*.019)}px`);root.style.setProperty('--cam-y',`${(y+driftY)*Math.min(12,rect.height*.018)}px`);if(liteBudget.sample(dt)==='resize'){release();stop();stopTilt();applyMode('static');describe('Still scene (adaptive performance)');return;}}
 schedule();}
 async function choose(){const token=++loading;stop();if(disposed)return;overlay.setAttribute('viewBox',portrait.matches?'925.2604167 0 529.03125 941':'0 0 1672 941');
 if(reduced.matches||choice==='static'||artFailed||(choice==='auto'&&navigator.connection?.saveData)){stopTilt();release();applyMode('static');describe(artFailed?'Artwork unavailable; still fallback':reduced.matches?'Motion disabled by system preference':navigator.connection?.saveData&&choice==='auto'?'Still scene (data saver)':'Still scene');return;}
 if(paused()){applyMode('static');return;}
 if(!wantsDepth()||failed||!image.complete||!image.naturalWidth){if(renderer)release();applyMode('lite');schedule();return;}
 applyMode('lite');schedule();
 try{renderer?.dispose();renderer=new DepthRenderer(canvas);const mine=renderer;const source=image.currentSrc;const ok=await mine.prepare(image,source,source.includes('portrait'),()=>token===loading&&!disposed&&!paused()&&renderer===mine);if(!ok||token!==loading)return;budget=new FrameBudget();applyMode('depth');schedule();}catch(e){if(token!==loading)return;failed=true;release();applyMode('lite');describe('Lightweight motion (GPU unavailable)');schedule();}}
 function stopTilt(){tiltRequest++;window.removeEventListener('deviceorientation',orient);clearTimeout(tiltTimeout);tiltTimeout=0;tiltOn=false;tiltBase=null;tx=0;ty=0;tilt.setAttribute('aria-pressed','false');tilt.textContent='Enable tilt';}
 const orient=e=>{if(!tiltOn||paused()||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;clearTimeout(tiltTimeout);tiltTimeout=0;if(!tiltBase)tiltBase=[e.beta,e.gamma];[tx,ty]=tiltVector(e.beta,e.gamma,tiltBase,screen.orientation?.angle??window.orientation??0);};
 async function toggleTilt(){if(tiltOn){stopTilt();describe('Tilt disabled');return;}if(reduced.matches||choice==='static'){describe('Choose a motion mode first');return;}const id=++tiltRequest;tilt.disabled=true;try{const Sensor=window.DeviceOrientationEvent;if(!Sensor)throw Error('Tilt not supported');if(typeof Sensor.requestPermission==='function'&&await Sensor.requestPermission()!=='granted')throw Error('Tilt permission denied');if(id!==tiltRequest||disposed||reduced.matches||choice==='static')return;tiltOn=true;listen(window,'deviceorientation',orient,{passive:true});tilt.setAttribute('aria-pressed','true');tilt.textContent='Disable tilt';describe('Tilt enabled; keep phone steady to calibrate');tiltTimeout=setTimeout(()=>{if(!tiltBase){stopTilt();describe('No motion sensor readings available');}},5000);}catch(e){if(id===tiltRequest){stopTilt();describe(e.message||'Tilt unavailable');}}finally{tilt.disabled=false;}}
 tilt.hidden=!(typeof window.DeviceOrientationEvent!=='undefined'&&matchMedia('(pointer: coarse)').matches);listen(tilt,'click',toggleTilt);listen(control,'change',()=>{choice=control.value;try{localStorage.setItem('skyfall-cinematic-mode',choice);}catch{}failed=false;choose();});
 listen(window,'pointermove',e=>{if(!tiltOn&&(e.pointerType==='mouse'||(e.pointerType==='touch'&&e.isPrimary&&!e.target.closest?.('a,button,input,textarea,select,label,[contenteditable], [data-contact-modal]')))&&!paused()&&mode!=='static'){[tx,ty]=pointerVector(e.clientX,e.clientY,root.getBoundingClientRect());}},{passive:true});for(const event of ['pointerup','pointercancel'])listen(window,event,e=>{if(e.pointerType==='touch'&&!tiltOn)tx=ty=0;},{passive:true});listen(document,'pointerleave',()=>{if(!tiltOn)tx=ty=0;},{passive:true});listen(window,'blur',()=>{if(!tiltOn)tx=ty=0;});
 listen(image,'load',()=>{failed=false;choose();});listen(image,'error',()=>{release();stop();applyMode('static');if(!artFailed){artFailed=true;image.closest('picture').querySelectorAll('source').forEach(n=>n.remove());image.removeAttribute('srcset');image.removeAttribute('sizes');image.src='/assets/immersive/source-hero.jpg';}describe('Artwork unavailable; still fallback');});
 listen(canvas,'webglcontextlost',e=>{e.preventDefault();failed=true;release();applyMode('lite');schedule();});
 for(const m of [reduced,fine,portrait])listen(m,'change',()=>{failed=false;choose();});
 const modal=document.querySelector('[data-contact-modal]');const watcher=new MutationObserver(()=>{if(paused()){loading++;stop();applyMode('static');}else choose();});watcher.observe(experience,{attributes:true,attributeFilter:['class']});if(modal)watcher.observe(modal,{attributes:true,attributeFilter:['hidden']});if(viewer)watcher.observe(viewer,{attributes:true,attributeFilter:['open']});
 listen(document,'visibilitychange',()=>{if(paused())stop();else choose();});listen(window,'resize',()=>{if(mode==='depth')budget.resetSamples();},{passive:true});
 listen(window,'pagehide',e=>{stop();if(!e.persisted){disposed=true;stopTilt();release();watcher.disconnect();sizeWatcher.disconnect();controller.abort();}});listen(window,'pageshow',e=>{if(e.persisted)choose();});
 choose();
}
