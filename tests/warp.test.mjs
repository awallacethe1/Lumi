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
