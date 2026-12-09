import assert from 'node:assert/strict';
import { WarpSession } from '../src/engine/warpSession.js';
const w=128,h=96,base=new Uint8ClampedArray(w*h*4),mask=new Float32Array(w*h);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4; base[i]=(x*37+y*13)%256;base[i+1]=(x*11+y*19)%256;base[i+2]=(x+y)%256;base[i+3]=255;mask[y*w+x]=x>=20&&x<108&&y>=12&&y<84?1:0;}
const out=base.slice(),s=new WarpSession(base,w,h);
assert.equal(s.preview(out,base,mask,64,48,24,0,0,.7,'push'),null);assert.deepEqual(out,base);
s.preview(out,base,mask,64,48,24,5,3,.7,'push');const first=out.slice();
for(let i=0;i<10;i++)s.preview(out,base,mask,64,48,24,5,3,.7,'push');assert.deepEqual(out,first);assert.notDeepEqual(out,base);
s.clearPreview(out,base);assert.deepEqual(out,base);
s.preview(out,base,mask,64,48,24,5,3,.7,'push');assert(s.commit());
const start=out.slice();s.preview(out,start,mask,64,48,24,7,-2,.6,'push');assert(s.commit());assert.equal(s.base,base);assert.notDeepEqual(out,start);
for(let i=0;i<mask.length;i++)if(!mask[i])assert.deepEqual(out.subarray(i*4,i*4+4),base.subarray(i*4,i*4+4));
const before=out.slice();s.preview(out,before,mask,22,48,25,14,0,.8,'push');for(let i=0;i<mask.length;i++)if(!mask[i])assert.deepEqual(out.subarray(i*4,i*4+4),base.subarray(i*4,i*4+4));s.clearPreview(out,before);assert.deepEqual(out,before);
console.log('PASS: stationary cursor, deterministic repeated preview, cancellation, successive strokes share source, background exact');

// Stress the shared mesh at an irregular mask boundary and strong drags.
const {buildInverseMesh}=await import('../src/engine/warpSession.js');
const W=256,H=240,m=new Float32Array(W*H),b=new Uint8ClampedArray(W*H*4);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const p=y*W+x; m[p]=(x>35+8*Math.sin(y/13)&&x<220-10*Math.cos(y/17)&&y>18&&y<220&&!(x>140&&x<148&&y>90&&y<104))?1:0;
  b[p*4]=(x*7+y*3)%256;b[p*4+1]=(x*3+y*11)%256;b[p*4+2]=((x^y)*13)%256;b[p*4+3]=255;
}
const q=b.slice(),ws=new WarpSession(b,W,H);
for(const [cx,cy,dx,dy,mode,amount] of [[65,95,85,23,'push',1],[120,110,-70,30,'push',1],[190,125,0,0,'enlarge',.45],[95,110,0,0,'shrink',-.45]]){
  const mesh=buildInverseMesh(m,W,H,cx,cy,75,dx,dy,amount,mode);assert(mesh.gradient<=.550001);
  const start=q.slice();ws.preview(q,start,m,cx,cy,75,dx,dy,amount,mode);
  const patch=ws.patch;assert(patch,'strong stroke must actually edit pixels');
  for(let y=0;y<patch.h;y++)for(let x=0;x<patch.w;x++){
    const i=y*patch.w+x;if(!patch.used[i])continue;
    assert.equal(m[(patch.y+y)*W+patch.x+x],1);
  }
  assert(ws.commit());
  for(let i=0;i<m.length;i++)if(!m[i])assert.deepEqual(q.subarray(i*4,i*4+4),b.subarray(i*4,i*4+4));
}
console.log('PASS: strong drags, enlarge/shrink, bounded mesh gradient, irregular mask and mask holes');

// Natural mode must cross a subject edge continuously, without a segmentation seam.
const natural=new WarpSession(base,w,h),n=base.slice();
const mesh=buildInverseMesh(null,w,h,20,48,28,15,0,.8,'push');
assert(mesh.gradient<=.550001);
natural.preview(n,base,null,20,48,28,15,0,.8,'push');
assert(natural.patch);assert.notDeepEqual(n,base);
assert(natural.commit());
assert(Math.abs(natural.value(19,48,0)-natural.value(20,48,0))<.56);
assert(Math.abs(natural.value(20,48,0))>2);
for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.hypot(x-20,y-48)>28){const i=(y*w+x)*4;assert.deepEqual(n.subarray(i,i+4),base.subarray(i,i+4));}
console.log('PASS: natural mode crosses subject boundary continuously; pixels outside brush unchanged');
