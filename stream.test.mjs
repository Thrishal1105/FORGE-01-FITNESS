import assert from 'node:assert/strict'
import {ahead,cameraStep,retry} from './src/stream.js'

const anchors=Array.from({length:12},(_,i)=>i/11)
const requests=new Set()
const queue=ahead(anchors,i=>requests.add(i))
queue(0,0)
assert.deepEqual([...requests],[1,2])
queue(1,0)
assert(requests.has(9))
assert(!requests.has(5))

let attempts=0,aborts=0
const hung=signal=>new Promise(()=>signal.addEventListener('abort',()=>aborts++))
await assert.rejects(retry(hung,10),/timeout/)
assert.equal(aborts,2)
assert.equal(await retry(signal=>++attempts===1?hung(signal):'loaded',10),'loaded')
assert.equal(attempts,2)

for(const fps of [20,30,60,120]){
 let position=0
 for(const target of [anchors[1],1,anchors[2],0]){
  const start=position
  for(let i=0;i<fps;i++){
   const next=cameraStep(position,target,1000/fps)
   assert(Math.abs(next-target)<=Math.abs(position-target))
   assert(next>=Math.min(target,start)&&next<=Math.max(target,start))
   position=next
  }
  assert.equal(position,target)
 }
}
console.log('Ahead loading, timeouts, retries and forward/reverse camera steps passed.')

import {createMonitor} from './src/monitor.js'
const badge={textContent:''}
const monitor=createMonitor(badge)
const counters={calls:73,triangles:82000}
monitor.idle(0,0,0,'Ready',1.25)
assert.match(badge.textContent,/^Settled/)
monitor.input(1,.003,0,0,'Ready',1.25)
assert.match(badge.textContent,/camera hold/)
monitor.input(10,.03,0,.02,'Ready',1.25)
assert.match(badge.textContent,/Awaiting frame/)
monitor.frame(20,.03,.009,true,'Preparing strength',1.25,counters)
assert.match(badge.textContent,/^Moving.*Preparing strength.*\nFirst frame · 73 calls/)
monitor.frame(40,.03,.012,true,'Ready',1.25,counters)
assert.match(badge.textContent,/50.0 FPS/)
monitor.frame(60,.03,.012,false,'Ready',1.25,counters)
monitor.idle(500,.03,.012,'Ready',1.25)
assert.match(badge.textContent,/^Settled.*\nLast motion/)
monitor.frame(900,.02,.008,true,'Ready',1.25,counters)
assert.match(badge.textContent,/^Moving.*\nFirst frame/)
console.log('Diagnostic motion, hold, idle and restart passed.')
