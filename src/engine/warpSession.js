// Sparse inverse displacement field. Consecutive reshape strokes sample the same
// immutable image, rather than repeatedly filtering the already warped pixels.
const TILE = 64;
const LIMIT = 12 * 1024 * 1024;
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const smooth = t => t*t*(3-2*t);
// The inverse mesh is continuous. A conservative distance-to-background
// field pins every cell touching a subject boundary, rather than skipping
// individual destination pixels after warping (which caused visible tears).
const STEP = 4;
function interiorDistance(mask,w,h,x0,y0,x1,y1){
  const pw=x1-x0+1,ph=y1-y0+1,d=new Uint16Array(pw*ph),far=65500;
  for(let y=0;y<ph;y++)for(let x=0;x<pw;x++){
    const i=y*pw+x;
    d[i]=x===0||y===0||x===pw-1||y===ph-1||mask[(y+y0)*w+x+x0]<.95?0:far;
    if(d[i])d[i]=Math.min(d[i],d[i-1]+1,d[i-pw-1]+1,d[i-pw]+1,d[i-pw+1]+1);
  }
  for(let y=ph-2;y>0;y--)for(let x=pw-2;x>0;x--){
    const i=y*pw+x;d[i]=Math.min(d[i],d[i+1]+1,d[i+pw-1]+1,d[i+pw]+1,d[i+pw+1]+1);
  }
  return (x,y)=>d[(y-y0)*pw+x-x0];
}
export function buildInverseMesh(mask,w,h,ax,ay,r,dx,dy,amount,mode){
  const x0=Math.max(0,Math.floor((ax-r)/STEP)*STEP),y0=Math.max(0,Math.floor((ay-r)/STEP)*STEP);
  const x1=Math.min(w-1,Math.ceil((ax+r)/STEP)*STEP),y1=Math.min(h-1,Math.ceil((ay+r)/STEP)*STEP);
  if(x1<=x0||y1<=y0)return null;
  const nx=Math.ceil((x1-x0)/STEP)+1,ny=Math.ceil((y1-y0)/STEP)+1;
  const grid=new Float32Array(nx*ny*2),fade=Math.max(10,r*.40),guard=STEP+4,pad=Math.ceil(fade+guard+STEP);
  const distance=mask ? interiorDistance(mask,w,h,Math.max(0,x0-pad),Math.max(0,y0-pad),Math.min(w-1,x1+pad),Math.min(h-1,y1+pad)) : null;
  const xx=i=>Math.min(x1,x0+i*STEP),yy=j=>Math.min(y1,y0+j*STEP);
  for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
    const x=xx(i),y=yy(j),u=x-ax,v=y-ay,t=1-(u*u+v*v)/(r*r);if(t<=0)continue;
    const space=distance ? Math.max(0,distance(x,y)-guard) : Infinity;if(!space)continue;
    const f=t*t*t*amount*smooth(clamp(space/fade,0,1));
    let a=-(mode==='push'?dx:u)*f,b=-(mode==='push'?dy:v)*f;
    const length=Math.hypot(a,b),max=space*.35;
    if(length>max){a*=max/length;b*=max/length;}
    const k=(j*nx+i)*2;grid[k]=a;grid[k+1]=b;
  }
  // Bound both partial derivatives of the displacement. Their combined
  // operator norm is < 1, so the inverse mapping cannot fold within a cell.
  let gx=0,gy=0;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const k=(j*nx+i)*2;
    if(i+1<nx)gx=Math.max(gx,Math.hypot(grid[k+2]-grid[k],grid[k+3]-grid[k+1])/(xx(i+1)-xx(i)));
    if(j+1<ny)gy=Math.max(gy,Math.hypot(grid[k+nx*2]-grid[k],grid[k+nx*2+1]-grid[k+1])/(yy(j+1)-yy(j)));
  }
  const scale=Math.min(1,.55/Math.max(1e-9,Math.hypot(gx,gy)));
  if(scale<1)for(let i=0;i<grid.length;i++)grid[i]*=scale;
  return {x0,y0,x1,y1,nx,ny,grid,gradient:Math.hypot(gx,gy)*scale,xx,yy};
}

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
    if(!amount)return old;
    const mesh=mask ? buildInverseMesh(mask,w,h,ax,ay,r,dx,dy,amount,mode) : {
      x0:Math.max(0,Math.floor(ax-r)),y0:Math.max(0,Math.floor(ay-r)),
      x1:Math.min(w-1,Math.ceil(ax+r)),y1:Math.min(h-1,Math.ceil(ay+r))
    };if(!mesh || mesh.x1<=mesh.x0 || mesh.y1<=mesh.y0)return old;
    const {x0,y0,x1,y1,nx,ny,grid,xx,yy}=mesh;
    const pw=x1-x0+1,ph=y1-y0+1,coords=new Float32Array(pw*ph*2),used=new Uint8Array(pw*ph);let changed=false;
    // Bilinear interpolation of a shared vertex grid, followed by composition
    // with the preceding inverse field. Every cell has a continuous boundary.
    for(let y=y0;y<=y1;y++){
      const j=mask?Math.min(ny-2,Math.floor((y-y0)/STEP)):0,v=mask?(y-yy(j))/(yy(j+1)-yy(j)):0;
      for(let x=x0;x<=x1;x++){
        let a=0,b=0;
        if(mask){
          const i=Math.min(nx-2,Math.floor((x-x0)/STEP)),u=(x-xx(i))/(xx(i+1)-xx(i));
          const k=(j*nx+i)*2,l=k+nx*2;
          a=(grid[k]+(grid[k+2]-grid[k])*u)*(1-v)+(grid[l]+(grid[l+2]-grid[l])*u)*v;
          b=(grid[k+1]+(grid[k+3]-grid[k+1])*u)*(1-v)+(grid[l+1]+(grid[l+3]-grid[l+1])*u)*v;
        }
        if (!mask) {
          // Analytic C2 radial falloff: no grid seams or mask boundary in natural mode.
          const ux=x-ax,uy=y-ay,t=Math.max(0,1-(ux*ux+uy*uy)/(r*r));
          const safe=mode==='push' ? Math.min(Math.abs(amount),.50*r/Math.max(1e-9,1.72*Math.hypot(dx,dy))) : Math.min(Math.abs(amount),.50);
          const f=t*t*t*safe*Math.sign(amount);
          a=-(mode==='push'?dx:ux)*f;b=-(mode==='push'?dy:uy)*f;
        }
        if(Math.abs(a)+Math.abs(b)<1e-7)continue;
        const sx=clamp(x+a,0,w-1),sy=clamp(y+b,0,h-1);
        const bx=clamp(sx+this.displacement(sx,sy,0),0,w-1),by=clamp(sy+this.displacement(sx,sy,1),0,h-1);
        const p=(y-y0)*pw+x-x0;used[p]=1;coords[p*2]=bx-x;coords[p*2+1]=by-y;
        this.sample(bx,by,out,(y*w+x)*4);changed=true;
      }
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
