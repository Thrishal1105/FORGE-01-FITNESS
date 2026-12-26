import {shelves} from './shelves.js'
self.onmessage=async ({data})=>{
 try{
  const models=await shelves(data)
  const buffers=models.flatMap(m=>Object.values(m.attrs).map(([a])=>a.buffer).concat(m.index?[m.index.buffer]:[]))
  self.postMessage({models},buffers)
 }catch(error){self.postMessage({error:error.message})}
}
