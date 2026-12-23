// Paint tiles of the typical house and the station, made from two generated images.
//   bun map/generator/nb3_models/paint.mjs <folder with the two images> <output folder>
// Coordinates are pixels, physical repeats (sizeM) are metres.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join as path } from 'node:path'
import sharp from 'sharp'
const [sources,out]=process.argv.slice(2)
const N=1024, raw={width:N,height:N,channels:3}, catalog={}
const SEAM_LIMIT=1.5 // edge step against the mean step between neighbours
const clamp=(x,m=1)=>Math.max(0,Math.min(x,m))
const smooth=t=>t*t*(3-2*t)
const lerp=(a,b,t)=>a+(b-a)*t
const index=(x,y)=>((y&1023)*N+(x&1023))
const field=fn=>Float32Array.from({length:N*N},(_,i)=>fn(i&1023,i>>10,i))
const rgb=fn=>{
 const buf=Buffer.alloc(N*N*3)
 for(let i=0;i<N*N;i++){
  const c=fn(i&1023,i>>10,i)
  for(let k=0;k<3;k++)buf[3*i+k]=clamp(Math.round(c[k]),255)
 }
 return buf
}
const tint=(base,v)=>[base[0]+v,base[1]+v,base[2]+v]
const lum=a=>field((x,y,i)=>(a[3*i]+a[3*i+1]+a[3*i+2])/3)
function noise(seed,w,h=w){
 let state=seed
 const grid=Float32Array.from({length:w*h},()=> {
  state=(Math.imul(state,1664525)+1013904223)>>>0
  return state/2147483648-1
 })
 const at=(x,y)=>grid[(y%h)*w+x%w]
 return field((x,y)=>{
  const u=x*w/N,v=y*h/N,a=Math.floor(u),b=Math.floor(v),t=smooth(u-a)
  return lerp(lerp(at(a,b),at(a+1,b),t),lerp(at(a,b+1),at(a+1,b+1),t),smooth(v-b))
 })
}
// Cancel 70% of the edge step with a six-pixel cosine taper. No resampling of joints.
function join(buf,vertical=false){
 const step=vertical?N*3:3
 const out=Buffer.from(buf)
 for(let y=0;y<N;y++)for(let k=0;k<3;k++){
  const a=y*(vertical?3:N*3)+k,b=a+(N-1)*step,d=(buf[b]-buf[a])*.35
  for(let j=0;j<6;j++){
   const off=Math.round(d*(1+Math.cos(Math.PI*j/6))/2)
   out[a+j*step]=clamp(buf[a+j*step]+off,255)
   out[b-j*step]=clamp(buf[b-j*step]-off,255)
  }
 }
 return out
}
function check(buf,n){
 const score=stride=>{
  let edge=0,inside=0
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const pos=stride===3?x:y,i=(y*n+x)*3,j=i-stride*(pos===0?1-n:1)
   for(let c=0;c<3;c++){
    const delta=Math.abs(buf[i+c]-buf[j+c])
    if(pos===0)edge+=delta
    else inside+=delta
   }
  }
  return +(edge*(n-1)/Math.max(inside,1e-6*n*(n-1))).toFixed(4)
 }
 const x=score(3),y=score(3*n)
 return {x,y,passed:Math.max(x,y)<=1.5}
}
async function emit(key,buf,sizeM){
 const seams=check(buf,N)
 if(!seams.passed)throw Error(`${key}: visible seam ${JSON.stringify(seams)}`)
 await sharp(buf,{raw}).png({compressionLevel:6}).toFile(path(out,key+'.png'))
 catalog[key]={file:key+'.png',sizeM}
}
async function build(){
 mkdirSync(out,{recursive:true})
 const read=async p=>{
  const {data,info}=await sharp(p).raw().toBuffer({resolveWithObject:true})
  if(info.width!==N||info.height!==N||info.channels!==3)throw Error(p)
  return data
 }
 const original=await read(path(sources,'01-brick.png')),brick=join(original),stucco=await read(path(sources,'02-stucco.png'))
 const b=lum(brick),s=lum(stucco),size=[1.56,1.50]
 await emit('brick-white',brick,size)
 await emit('station-plaster',stucco,[2,2])
 const cloud=noise(111,6),wear=noise(112,43),fine=noise(113,410)
 await emit('brick-red',join(rgb((x,y,i)=>{
  const f=smooth(clamp((b[i]-143)/38)),v=(b[i]-191)*.81+cloud[i]*6
  const mortar=128+(b[i]-128)*.51
  return [155,79,53].map((c,k)=>lerp(mortar-k*6,c+v,f))
 }),true),size)
 const grain=field((x,y,i)=>s[i]-151)
 const chipped=field((x,y,i)=>clamp((-grain[i]+wear[i]*10-cloud[i]*4-21)/15))
 await emit('trim-white',rgb((x,y,i)=>tint([225,221,208],.65*grain[i]-32*chipped[i])),[2,2])
 await emit('paint-blue',rgb((x,y,i)=>tint([55,107,139],.76*grain[i]+26*chipped[i]+3*cloud[i])),[2,2])
 const streak=noise(114,145,5),rust=noise(115,90,28)
 const bell=(x,r)=>Math.exp(-((x/r)**2))
 await emit('roof-brown',rgb((x,y,i)=>{
  const p=(x+64)>>8,d=(x+64)%256-128
  const length=(y+256+73*(p%4))%512-256
  const pin=Math.hypot(d-9,length)
  const fold=-26*bell(d,3.8)+17*bell(d+2,1.25)-10*bell(d-4,1.4)
  const oxide=clamp(.42+.45*rust[i]+.25*wear[i])*(bell(d,12)+bell(pin,10))
  const v=.49*grain[i]+4*cloud[i]+3*streak[i]+1.6*fine[i]+[0,-3,2,-1][p%4]
    +fold-26*bell(pin,2.4)+11*bell(pin,1.2)-8*oxide
  return tint([128+8*oxide,74,56-5*oxide],v)
 }),[2,2])
 const warp=noise(116,8,4),fibers=noise(117,480,8),bands=noise(118,83,4)
 await emit('door-wood',rgb((x,y,i)=>{
  const u=x+5*warp[i]+1.2*streak[i],j=index(Math.floor(u),y)
  const rings=Math.sin(2*Math.PI*u/16+2*bands[j])
  const joint=bell((x+32)%128-64,1.7)
  return tint([79,53,38],.38*grain[i]+4*cloud[i]+7*bands[j]+4*fibers[j]+3*rings-20*joint)
 }),[1.024,2.048])
 const aggregate=noise(119,215),pores=noise(120,340)
 await emit('plinth',rgb((x,y,i)=>tint([145,143,136],grain[i]+7*cloud[i]+5*wear[i]+7*aggregate[i]+4*fine[i]-32*clamp((pores[i]-.67)*4))),[2,2])
 writeFileSync(path(out,'catalog.json'),JSON.stringify(catalog,null,2)+'\n')
}
await build()
