// Skyfall V2: user-driven spherical panorama, no external runtime dependencies.
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export const wrap=x=>((x+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
const RAD=Math.PI/180, START={yaw:.34,pitch:-.08,fov:94};
const ASSET='/assets/immersive/panorama.webp';
const VERTEX='attribute vec2 a_pos; varying vec2 v_pos; void main(){v_pos=a_pos;gl_Position=vec4(a_pos,0.,1.);}';
const FRAGMENT=`precision highp float;
varying vec2 v_pos;
uniform sampler2D u_pano;
uniform vec3 u_camera;
uniform float u_aspect;
void main(){
 float t=tan(u_camera.z*.5);
 vec3 d=normalize(vec3(v_pos.x*t,v_pos.y*t/u_aspect,1.));
 float cp=cos(u_camera.y),sp=sin(u_camera.y);
 d=vec3(d.x,cp*d.y+sp*d.z,cp*d.z-sp*d.y);
 float cy=cos(u_camera.x),sy=sin(u_camera.x);
 d=vec3(cy*d.x+sy*d.z,d.y,cy*d.z-sy*d.x);
 vec2 uv=vec2(.5+atan(d.x,d.z)/6.28318530718,.5-asin(clamp(d.y,-1.,1.))/3.14159265359);
 gl_FragColor=texture2D(u_pano,uv);
}`;
export class PanoramaRenderer {
 constructor(canvas,image){
  this.canvas=canvas;const g=this.gl=canvas.getContext('webgl',{alpha:false,depth:false,stencil:false,antialias:false,failIfMajorPerformanceCaveat:true});
  if(!g)throw Error('WebGL unavailable');
  try{
   const shader=(type,src)=>{const s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS)){const msg=g.getShaderInfoLog(s);g.deleteShader(s);throw Error(msg);}return s;};
   this.vs=shader(g.VERTEX_SHADER,VERTEX);this.fs=shader(g.FRAGMENT_SHADER,FRAGMENT);this.program=g.createProgram();g.attachShader(this.program,this.vs);g.attachShader(this.program,this.fs);g.linkProgram(this.program);
   if(!g.getProgramParameter(this.program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(this.program));
   g.useProgram(this.program);this.buffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.buffer);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),g.STATIC_DRAW);
   const p=g.getAttribLocation(this.program,'a_pos');g.enableVertexAttribArray(p);g.vertexAttribPointer(p,2,g.FLOAT,false,0,0);
   this.camera=g.getUniformLocation(this.program,'u_camera');this.aspect=g.getUniformLocation(this.program,'u_aspect');
   if(image.naturalWidth!==2048||image.naturalHeight!==1024||g.getParameter(g.MAX_TEXTURE_SIZE)<2048)throw Error('Unsupported panorama texture size');
   this.texture=g.createTexture();g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.texture);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,image);g.generateMipmap(g.TEXTURE_2D);g.uniform1i(g.getUniformLocation(this.program,'u_pano'),0);
   if(g.getError()!==g.NO_ERROR)throw Error('Panorama texture upload failed');
   this.max=Array.from(g.getParameter(g.MAX_VIEWPORT_DIMS));
  }catch(e){this.dispose();throw e;}
 }
 draw(state,width,height,dpr=1){
  if(!width||!height)return;
  const g=this.gl;const scale=Math.min(dpr,2,Math.sqrt(4194304/(width*height)),this.max[0]/width,this.max[1]/height);
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
  g.viewport(0,0,w,h);g.useProgram(this.program);g.uniform3f(this.camera,state.yaw,state.pitch,state.fov*RAD);g.uniform1f(this.aspect,width/height);g.drawArrays(g.TRIANGLES,0,6);
 }
 dispose(){const g=this.gl;if(!g)return;for(const [obj,fn] of [[this.texture,'deleteTexture'],[this.buffer,'deleteBuffer'],[this.program,'deleteProgram'],[this.vs,'deleteShader'],[this.fs,'deleteShader']])if(obj)g[fn](obj);}
}
export function installViewer(){
 const dialog=document.querySelector('[data-immersive-dialog]'),open=document.querySelector('[data-immersive-open]');
 if(!dialog||!open||typeof dialog.showModal!=='function')return;
 const view=dialog.querySelector('[data-panorama-view]'),canvas=dialog.querySelector('canvas'),fallback=dialog.querySelector('[data-panorama-flat]'),status=dialog.querySelector('[data-panorama-status]'),tilt=dialog.querySelector('[data-panorama-tilt]');
 const sensor=window.DeviceOrientationEvent;let state={...START},renderer=null,image=null,ready=false,token=0,raf=0,tiltOn=false,tiltBase=null,tiltRequest=0,tiltTimeout=0,failed=false;
 const pointers=new Map();let pinch=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const report=(s)=>{status.textContent=s;};
 const reset=()=>{state={...START};tiltBase=null;render();};
 const render=()=>{
  if(!dialog.open||!ready)return;
  dialog.dataset.yaw=state.yaw.toFixed(5);dialog.dataset.pitch=state.pitch.toFixed(5);dialog.dataset.fov=state.fov.toFixed(2);
  if(raf)return;raf=requestAnimationFrame(()=>{raf=0;if(!dialog.open||!ready)return;const {width:w,height:h}=view.getBoundingClientRect();if(!w||!h)return;
   if(renderer&&!failed){try{renderer.draw(state,w,h,devicePixelRatio||1);return;}catch{flat('2D compatibility view');}}
   const bw=Math.max(w*360/state.fov,h*2),bh=bw/2;const center=(.5+state.yaw/(2*Math.PI))*bw;const cy=clamp(.5-state.pitch/Math.PI,h/(2*bh),1-h/(2*bh))*bh;
   fallback.style.backgroundSize=bw+'px '+bh+'px';fallback.style.backgroundPosition=(w/2-center)+'px '+(h/2-cy)+'px';
  });
 };
 function flat(message){failed=true;renderer?.dispose();renderer=null;canvas.hidden=true;fallback.hidden=false;fallback.style.backgroundImage='url("'+ASSET+'")';dialog.dataset.renderer='flat';report(message);render();}
 function stopTilt(){tiltRequest++;window.removeEventListener('deviceorientation',orient);clearTimeout(tiltTimeout);tiltTimeout=0;tiltOn=false;tiltBase=null;tilt.setAttribute('aria-pressed','false');tilt.textContent='Enable tilt';}
 function orient(e){if(!tiltOn||!dialog.open||!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;clearTimeout(tiltTimeout);if(!tiltBase)tiltBase={b:e.beta,g:e.gamma,yaw:state.yaw,pitch:state.pitch};const angle=(screen.orientation?.angle??window.orientation??0)*RAD;const dx=(e.gamma-tiltBase.g)*RAD,dy=(e.beta-tiltBase.b)*RAD;state.yaw=wrap(tiltBase.yaw+dx*Math.cos(angle)+dy*Math.sin(angle));state.pitch=clamp(tiltBase.pitch+dy*Math.cos(angle)-dx*Math.sin(angle),-1.35,1.35);render();}
 async function toggleTilt(){if(tiltOn){stopTilt();report('Tilt disabled');return;}if(reduced.matches){report('Tilt disabled by system motion preference');return;}const id=++tiltRequest;tilt.disabled=true;try{if(!sensor)throw Error('Tilt unavailable');if(typeof sensor.requestPermission==='function'&&await sensor.requestPermission()!=='granted')throw Error('Tilt permission denied');if(id!==tiltRequest||!dialog.open||reduced.matches)return;tiltOn=true;window.addEventListener('deviceorientation',orient,{passive:true});tilt.setAttribute('aria-pressed','true');tilt.textContent='Disable tilt';report('Tilt enabled; hold steady to calibrate');tiltTimeout=setTimeout(()=>{if(!tiltBase){stopTilt();report('No motion sensor data received');}},5000);}catch(e){if(id===tiltRequest)report(e.message);}finally{tilt.disabled=false;}}
 function zoom(factor){state.fov=clamp(state.fov*factor,35,115);render();}
 function pan(dx,dy){stopTilt();const r=view.getBoundingClientRect();state.yaw=wrap(state.yaw-dx/r.width*state.fov*RAD);state.pitch=clamp(state.pitch+dy/r.height*state.fov*RAD/Math.max(1,r.width/r.height),-1.35,1.35);render();}
 const distance=()=>{const p=[...pointers.values()];return p.length===2?Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y):0;};
 view.addEventListener('pointerdown',e=>{if(!ready||e.button!==0&&e.pointerType==='mouse'||pointers.size>=2)return;stopTilt();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});try{view.setPointerCapture(e.pointerId);}catch{}pinch=distance();});
 view.addEventListener('pointermove',e=>{const old=pointers.get(e.pointerId);if(!old)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const d=distance();if(pinch>0&&d>0)zoom(pinch/d);pinch=d;}else pan(e.clientX-old.x,e.clientY-old.y);});
 const end=e=>{pointers.delete(e.pointerId);pinch=distance();};for(const event of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(event,end);
 view.addEventListener('wheel',e=>{if(!ready)return;e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-160,160)*.0025));},{passive:false});
 view.addEventListener('keydown',e=>{const k=e.key;const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'];if(!ready||!keys.includes(k))return;e.preventDefault();stopTilt();if(k==='Home')reset();else if(k==='+'||k==='=')zoom(.85);else if(k==='-')zoom(1.18);else{state.yaw=wrap(state.yaw+(k==='ArrowRight'?.13:k==='ArrowLeft'?-.13:0));state.pitch=clamp(state.pitch+(k==='ArrowUp'?.13:k==='ArrowDown'?-.13:0),-1.35,1.35);render();}});
 const watch=new ResizeObserver(render);watch.observe(view);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(dialog.open&&ready)flat('2D compatibility view (graphics context lost)');});
 open.addEventListener('click',async()=>{if(dialog.open)return;const id=++token;ready=false;failed=false;state={...START};canvas.hidden=true;fallback.hidden=true;dialog.dataset.renderer='loading';report('Loading office panorama…');dialog.showModal();view.focus();try{
  if(!image){const img=new Image();img.src=ASSET;await img.decode();image=img;}
  if(id!==token||!dialog.open)return;ready=true;try{renderer=new PanoramaRenderer(canvas,image);canvas.hidden=false;dialog.dataset.renderer='webgl';report('360° virtual panorama · drag or swipe to look');}catch{flat('2D compatibility view · drag or swipe to look');}render();
 }catch{if(id===token&&dialog.open){report('Unable to load panorama. Close and try again.');dialog.dataset.renderer='error';}}});
 dialog.addEventListener('close',()=>{token++;ready=false;stopTilt();pointers.clear();pinch=0;if(raf)cancelAnimationFrame(raf);raf=0;renderer?.dispose();renderer=null;canvas.hidden=true;fallback.hidden=true;fallback.style.backgroundImage='';open.focus();});
 dialog.querySelector('[data-panorama-close]').addEventListener('click',()=>dialog.close());
 dialog.querySelector('[data-panorama-reset]').addEventListener('click',()=>{stopTilt();reset();});
 dialog.querySelector('[data-panorama-in]').addEventListener('click',()=>zoom(.85));dialog.querySelector('[data-panorama-out]').addEventListener('click',()=>zoom(1.18));
 tilt.hidden=!(sensor&&matchMedia('(pointer: coarse)').matches);tilt.addEventListener('click',toggleTilt);reduced.addEventListener('change',()=>{if(reduced.matches&&tiltOn){stopTilt();report('Tilt disabled by system motion preference');}});
 open.hidden=false;
}
if(typeof document!=='undefined'&&typeof ResizeObserver!=='undefined')installViewer();
