// Small, dependency-free WebGL depth-image renderer. All textures same-origin.
const VERTEX = `attribute vec2 a_pos; varying vec2 v_uv;
void main(){gl_Position=vec4(a_pos,0.,1.);v_uv=vec2(a_pos.x*.5+.5,.5-a_pos.y*.5);}`;
const FRAGMENT = `precision mediump float;
varying vec2 v_uv; uniform sampler2D u_image; uniform sampler2D u_depth;
uniform vec2 u_cover,u_camera; uniform vec2 u_crop; uniform float u_time;
float glow(vec2 p,vec2 c,vec2 r){vec2 d=(p-c)/r;return exp(-dot(d,d)*2.);}
void main(){
 vec2 uv=(v_uv-.5)*u_cover*.945+.5;
 float depth=texture2D(u_depth,uv).r;
 uv=clamp(uv+u_camera*(.25+.85*depth),vec2(.001),vec2(.999));
 vec3 col=texture2D(u_image,uv).rgb;
 vec2 world=vec2(u_crop.x+uv.x*u_crop.y,uv.y);
 float pulse=.5+.5*sin(u_time*.8);
 float led=glow(world,vec2(.71,.745),vec2(.25,.02));
 float holo=glow(world,vec2(.524,.535),vec2(.055,.075));
 col+=vec3(.012,.056,.12)*led*(.32+.68*pulse);
 col+=vec3(.012,.062,.11)*holo*(.35+.65*sin(world.y*235.-u_time*2.5)*.5+.325);
 // Slow moving points of light inside the skyline, not outside window boundaries.
 float x=.83+fract(u_time*.022)*.16;
 float y=.23+sin(u_time*.11)*.012;
 float trail=glow(world,vec2(x,y),vec2(.007,.0018));
 float dotLight=glow(world,vec2(x+.006,y),vec2(.002,.002));
 float windowMask=smoothstep(.82,.84,world.x)*(1.-smoothstep(.985,1.,world.x))*smoothstep(.15,.18,world.y)*(1.-smoothstep(.30,.33,world.y));
 float mullion=1.-max(glow(world,vec2(.902,.23),vec2(.008,1.)),glow(world,vec2(.981,.23),vec2(.008,1.)));
 col+=vec3(.18,.55,.95)*(trail*.28+dotLight*.8)*windowMask*mullion;
 gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`;
function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e);}return s;}
function loadImage(url){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Depth map unavailable'));im.src=url;});}
export class DepthRenderer {
 constructor(canvas){
  this.canvas=canvas;this.gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:true});
  if(!this.gl)throw Error('Hardware WebGL unavailable'); const g=this.gl;
  try {this.program=g.createProgram();this.vs=shader(g,g.VERTEX_SHADER,VERTEX);this.fs=shader(g,g.FRAGMENT_SHADER,FRAGMENT);g.attachShader(this.program,this.vs);g.attachShader(this.program,this.fs);g.linkProgram(this.program);if(!g.getProgramParameter(this.program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(this.program));
  g.useProgram(this.program);this.buffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.buffer);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),g.STATIC_DRAW);const a=g.getAttribLocation(this.program,'a_pos');g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);
  this.u=Object.fromEntries(['u_image','u_depth','u_cover','u_camera','u_crop','u_time'].map(n=>[n,g.getUniformLocation(this.program,n)]));g.uniform1i(this.u.u_image,0);g.uniform1i(this.u.u_depth,1);this.textures=[g.createTexture(),g.createTexture()];this.max=g.getParameter(g.MAX_TEXTURE_SIZE);this.maxViewport=Array.from(g.getParameter(g.MAX_VIEWPORT_DIMS));this.ready=false;}
  catch(e){this.dispose();throw e;}
 }
 upload(unit,img){const g=this.gl;g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,this.textures[unit]);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img);if(g.getError()!==g.NO_ERROR)throw Error('Texture upload failed');}
 async prepare(image,source,portrait,valid){const map=await loadImage('/assets/immersive/depth-'+(portrait?'portrait':'landscape')+'.png');if(!valid()||image.currentSrc!==source||!image.complete||!image.naturalWidth)return false;
 // Browser naturalWidth may be density corrected. Upload the actual decoded image; if needed downsample to GPU limit.
 const bitmap=await createImageBitmap(image);try{if(!valid()||image.currentSrc!==source)return false;let tex=bitmap;if(bitmap.width>this.max||bitmap.height>this.max){const s=Math.min(this.max/bitmap.width,this.max/bitmap.height);const c=document.createElement('canvas');c.width=Math.max(1,Math.floor(bitmap.width*s));c.height=Math.max(1,Math.floor(bitmap.height*s));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);tex=c;}this.upload(0,tex);this.upload(1,map);this.aspect=bitmap.width/bitmap.height;this.portrait=portrait;this.ready=true;return true;}finally{bitmap.close();}}
 resize(width,height,scale){const dpr=Math.min(devicePixelRatio||1,2);const pixels=14745600;const r=Math.min(dpr*scale,Math.sqrt(pixels/(width*height)),this.maxViewport[0]/width,this.maxViewport[1]/height);const w=Math.max(1,Math.round(width*r)),h=Math.max(1,Math.round(height*r));if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}this.gl.viewport(0,0,w,h);const view=width/height;this.cover=view>this.aspect?[1,this.aspect/view]:[view/this.aspect,1];}
 draw(x,y,time){if(!this.ready)return;const g=this.gl;g.uniform2f(this.u.u_cover,...this.cover);g.uniform2f(this.u.u_camera,x,y);g.uniform2f(this.u.u_crop,this.portrait?850/1536:0,this.portrait?486/1536:1);g.uniform1f(this.u.u_time,time%300);g.drawArrays(g.TRIANGLES,0,6);}
 dispose(){const g=this.gl;if(!g)return;for(const t of this.textures||[])g.deleteTexture(t);if(this.buffer)g.deleteBuffer(this.buffer);if(this.program)g.deleteProgram(this.program);if(this.vs)g.deleteShader(this.vs);if(this.fs)g.deleteShader(this.fs);this.ready=false;}
}
