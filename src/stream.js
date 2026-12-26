// Timeouts apply to assets only. Scroll and keyboard navigation never wait on IO.
export async function retry(load, timeout=12000, attempts=2){
 let failure
 for(let i=0;i<attempts;i++){
  const controller=new AbortController()
  let timer
  try{
   return await Promise.race([Promise.resolve().then(()=>load(controller.signal)),new Promise((_,reject)=>{
    timer=setTimeout(()=>{controller.abort();reject(Error('Asset timeout'))},timeout)
   })])
  }catch(error){failure=error}
  finally{clearTimeout(timer)}
 }
 throw failure
}
export function cameraStep(current,goal,delta){
 const dt=Number.isFinite(delta)&&delta>0?Math.min(80,delta):16.67
 const next=current+(goal-current)*(1-Math.exp(-dt/88))
 return Math.abs(next-goal)<.00035?goal:next
}
export function streamingPlan(anchors,goal,current){
 const nearest=t=>Math.min(9,anchors.findIndex((a,i)=>i===anchors.length-1||t<(a+anchors[i+1])/2))
 const dest=nearest(goal),here=nearest(current)
 // Jumping directly to the trial form should not queue the entire gym first.
 return [...new Set([dest,here,here+1,dest+1,dest+2,here-1])].filter(i=>i>0&&i<=9)
}
export function ahead(anchors,request){
 let last=''
 return (goal,current)=>{
  const order=streamingPlan(anchors,goal,current)
  const key=order.join(',')
  if(key===last)return
  last=key
  for(const i of order)request(i)
 }
}
