export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function pointerVector(x,y,rect){return [clamp((x-rect.left)/Math.max(1,rect.width)*2-1,-1,1),clamp((y-rect.top)/Math.max(1,rect.height)*2-1,-1,1)];}
export function tiltVector(beta,gamma,base,angle){let x=clamp((gamma-base[1])/28,-1,1),y=clamp((beta-base[0])/28,-1,1);const r=(angle||0)*Math.PI/180;return [clamp(x*Math.cos(r)+y*Math.sin(r),-1,1),clamp(y*Math.cos(r)-x*Math.sin(r),-1,1)];}
export function ease(current,target,ms){return current+(target-current)*(1-Math.exp(-Math.min(100,Math.max(0,ms))/110));}
export class FrameBudget {
 constructor(){this.scale=1;this.samples=[];this.slow=0;}
 sample(dt){if(!Number.isFinite(dt)||dt<=0)return 'keep';this.samples.push(Math.min(dt,250));if(this.samples.length<45)return 'keep';const avg=this.samples.reduce((a,b)=>a+b,0)/this.samples.length;this.samples=[];this.slow=avg>28?this.slow+1:0;if(this.slow<2)return 'keep';this.slow=0;if(this.scale>.640001){this.scale=Math.max(.64,Math.round(this.scale*.8*10000)/10000);return 'resize';}return 'lite';}
 resetSamples(){this.samples=[];this.slow=0;}
}
