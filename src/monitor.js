// Only enabled by ?perf=1. The visitor can compare page scroll with camera travel.
// Use actual completed frames, excluding idle time and stationary clock updates.
export function createMonitor(element){
 let lastFrame=null,steps=[],moving=false,holdUntil=0,previous='',sample=''
 const pct=n=>(n*100).toFixed(1)+'%'
 function display(state,scroll,position,status,dpr){
  const label=state+' · scroll '+pct(scroll)+' · camera '+pct(position)+' · '+status+
    ' · DPR '+dpr.toFixed(2)+(sample?'\n'+(state==='Moving'?'':'Last motion · ')+sample:'')
  if(label!==previous){element.textContent=label;previous=label}
 }
 return {
  input(now,scroll,position,target,status,dpr){
   holdUntil=now+220
   if(!moving)display(Math.abs(position-target)>.00035?'Awaiting frame':'Scrolling · camera hold',scroll,position,status,dpr)
  },
  frame(now,scroll,position,changed,status,dpr,info){
   if(changed){
    if(!moving){steps=[];lastFrame=null}
    if(lastFrame!==null&&now>lastFrame){
     steps.push(now-lastFrame)
     if(steps.length>15)steps.shift()
    }
    lastFrame=now
    const fps=steps.length?(1000*steps.length/steps.reduce((a,b)=>a+b,0)).toFixed(1)+' FPS':'First frame'
    sample=fps+' · '+info.calls+' calls · '+Math.round(info.triangles/1000)+'k triangles'
   }
   moving=changed
   display(moving?'Moving':now<holdUntil?'Scrolling · camera hold':'Settled',scroll,position,status,dpr)
  },
  idle(now,scroll,position,status,dpr){
   if(!moving)display(now<holdUntil?'Scrolling · camera hold':'Settled',scroll,position,status,dpr)
  }
 }
}
