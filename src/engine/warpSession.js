// Sparse inverse displacement field. Consecutive reshape strokes sample the same
// immutable image, rather than repeatedly filtering the already warped pixels.
const TILE = 64;
const LIMIT = 12 * 1024 * 1024;
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const smooth = t => t*t*(3-2*t);
const weight = v => smooth(clamp((v-.75)/.2,0,1));
const cubic = (a,b,c,d,t) => b + .5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
export class WarpSession {
  constructor(base,w,h) { this.base=base; this.w=w; this.h=h; this.tiles=new Map(); this.patch=null; }
  get bytes() { return this.tiles.size*TILE*TILE*8; }
  key(x,y) { return Math.floor(y/TILE)*Math.ceil(this.w/TILE)+Math.floor(x/TILE); }
  offset(x,y) { return ((y%TILE)*TILE+x%TILE)*2; }
  value(x,y,c) { const a=this.tiles.get(this.key(x,y)); return a ? a[this.offset(x,y)+c] : 0; }
  displacement(x,y,c) {
    const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(this.w-1,x0+1),y1=Math.min(this.h-1,y0+1),u=x-x0,v=y-y0;
    const a=this.value(x0,y0,c),b=this.value(x1,y0,c),d=this.value(x0,y1,c),e=this.value(x1,y1,c);
    return (a+(b-a)*u)*(1-v)+(d+(e-d)*u)*v;
  }
  sample(x,y,out,i) {
    const {w,h,base}=this; x=clamp(x,0,w-1);y=clamp(y,0,h-1);
    const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
    if(u===0&&v===0){ const p=(iy*w+ix)*4; for(let c=0;c<4;c++)out[i+c]=base[p+c];return; }
    const a=clamp(ix-1,0,w-1),b=ix,c=clamp(ix+1,0,w-1),d=clamp(ix+2,0,w-1);
    const y0=clamp(iy-1,0,h-1)*w,y1=iy*w,y2=clamp(iy+1,0,h-1)*w,y3=clamp(iy+2,0,h-1)*w;
    for(let k=0;k<4;k++){
      const row=r=>cubic(base[(r+a)*4+k],base[(r+b)*4+k],base[(r+c)*4+k],base[(r+d)*4+k],u);
      out[i+k]=clamp(cubic(row(y0),row(y1),row(y2),row(y3),v),0,255);
    }
  }
  clearPreview(out,start) {
    const p=this.patch; if(!p)return null;
    for(let y=p.y;y<p.y+p.h;y++){const i=(y*this.w+p.x)*4;out.set(start.subarray(i,i+p.w*4),i);}
    this.patch=null;return {x:p.x,y:p.y,w:p.w,h:p.h};
  }
  preview(out,start,mask,ax,ay,radius,dx,dy,amount,mode){
    const {w,h}=this;const old=this.clearPreview(out,start);
    const r=Math.min(320,Math.max(2,radius));
    const len=Math.hypot(dx,dy);if(len>r*.65){dx*=r*.65/len;dy*=r*.65/len;}
    if(mode==='push'&&Math.hypot(dx,dy)<.01)return old;
    if(!mask||!amount)return old;
    const x0=Math.max(0,Math.floor(ax-r)),y0=Math.max(0,Math.floor(ay-r)),x1=Math.min(w-1,Math.ceil(ax+r)),y1=Math.min(h-1,Math.ceil(ay+r));
    if(x1<x0||y1<y0)return old;
    const pw=x1-x0+1,ph=y1-y0+1,coords=new Float32Array(pw*ph*2),used=new Uint8Array(pw*ph);let changed=false;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const xx=x-ax,yy=y-ay,t=1-(xx*xx+yy*yy)/(r*r);if(t<=0)continue;
      const a=weight(mask[y*w+x]);if(!a)continue;
      const f=t*t*amount*a;
      let sx=clamp(x-(mode==='push'?dx:xx)*f,0,w-1),sy=clamp(y-(mode==='push'?dy:yy)*f,0,h-1);
      // Lock the outline; avoid sampling any low-confidence background.
      const ix=Math.floor(sx),iy=Math.floor(sy),jx=Math.min(w-1,ix+1),jy=Math.min(h-1,iy+1);
      if(Math.min(mask[iy*w+ix],mask[iy*w+jx],mask[jy*w+ix],mask[jy*w+jx])<.95)continue;
      if(Math.abs(sx-x)+Math.abs(sy-y)<.001)continue;
      const bx=clamp(sx+this.displacement(sx,sy,0),0,w-1),by=clamp(sy+this.displacement(sx,sy,1),0,h-1);
      // Cubic support must also remain inside the subject.
      const px=Math.floor(bx),py=Math.floor(by);let safe=true;
      for(let j=-1;j<=2&&safe;j++)for(let k=-1;k<=2;k++)if(mask[clamp(py+j,0,h-1)*w+clamp(px+k,0,w-1)]<.95){safe=false;break;}
      if(!safe)continue;
      const p=(y-y0)*pw+x-x0;used[p]=1;coords[p*2]=bx-x;coords[p*2+1]=by-y;
      this.sample(bx,by,out,(y*w+x)*4);changed=true;
    }
    const next={x:x0,y:y0,w:pw,h:ph};if(changed)this.patch={...next,coords,used};
    if(!old)return changed?next:null;if(!changed)return old;
    const x=Math.min(old.x,next.x),y=Math.min(old.y,next.y);return {x,y,w:Math.max(old.x+old.w,next.x+next.w)-x,h:Math.max(old.y+old.h,next.y+next.h)-y};
  }
  commit(){const p=this.patch;this.patch=null;if(!p)return false;
    for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){const i=y*p.w+x;if(!p.used[i])continue;const xx=x+p.x,yy=y+p.y,key=this.key(xx,yy);let tile=this.tiles.get(key);if(!tile){tile=new Float32Array(TILE*TILE*2);this.tiles.set(key,tile);}const o=this.offset(xx,yy);tile[o]=p.coords[i*2];tile[o+1]=p.coords[i*2+1];}
    return true;
  }
  get overBudget(){return this.bytes>LIMIT;}
}
