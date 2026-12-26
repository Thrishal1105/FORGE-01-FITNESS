import * as T from 'three'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const src=fs.readFileSync('src/main.js','utf8')
for(const mobile of [false,true]){
 const {positions,targetAt,anchors,keys}=Function('mobile','T',src.slice(src.indexOf('const stopKeys'),src.indexOf('const progressBar'))+';return {positions,targetAt,anchors,keys}')(mobile,T)
 for(const [index,k] of keys.entries()){
  const t=index/(keys.length-1),at=positions.getPoint(t)
  assert(at.distanceTo(new T.Vector3(...k.pos))<1e-6)
  assert(targetAt(t,at).sub(at).angleTo(new T.Vector3(...k.target).sub(at))<1e-5)
 }
 let issues=new Set(),lastDirection,maxTurn=0,maxStep=0,previous
 for(let i=0;i<=4000;i++){
  const t=i/4000,p=positions.getPoint(t),{x,y,z}=p
  const direction=targetAt(t,p).sub(p).normalize()
  if(previous){
   maxTurn=Math.max(maxTurn,lastDirection.angleTo(direction)*180/Math.PI)
   maxStep=Math.max(maxStep,previous.distanceTo(p))
  }
  previous=p;lastDirection=direction
  assert(p.distanceTo(positions.getPoint(1-(4000-i)/4000))<.00001)
  assert(p.distanceTo(targetAt(t,p))>.18)
  for(const gate of [-26,-47.5])if(Math.abs(z-gate)<.24&&Math.abs(x)>2.44)issues.add('hall '+gate)
  if(Math.abs(x-3.4)<.2&&z<-48.8&&Math.abs(z+50.30)>.56)issues.add('office')
  if(Math.abs(z-5.13)<1.5){
   const a=T.MathUtils.smoothstep(t,.006,.049)*1.65
   for(let side of [-1,1]){
    const d=new T.Vector2(x-side*1.42,z-5.13),dir=new T.Vector2(-side*Math.cos(a),Math.sin(a))
    if(d.distanceTo(dir.clone().multiplyScalar(T.MathUtils.clamp(dir.dot(d),0,1.42)))<.17)issues.add('doors')
   }
  }
  if(x<-3.39&&z<-7.7&&z>-12.8)issues.add('rack')
  if(Math.abs(z+52.25)<.6&&x>4.4&&y<1.22)issues.add('desk')
 }
 console.log(mobile?'portrait':'desktop',anchors.length,issues,{maxTurn,maxStep})
 assert.equal(issues.size,0)
 assert(maxTurn<2.1 && maxStep<.09)
}
