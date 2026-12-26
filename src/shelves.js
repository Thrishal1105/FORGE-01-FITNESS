import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {foundry,seedDie} from './foundry.js'

export const weights=[[5,5,10,10,15,15,20,20,25,25],[25,25,30,30,32,32,35,35,40,40]]
export function encode(geometry){
 const attrs={}
 for(const [key,a] of Object.entries(geometry.attributes))attrs[key]=[a.array,a.itemSize]
 return {attrs,index:geometry.index?.array}
}
export function decode({attrs,index}){
 const geometry=new T.BufferGeometry()
 for(const [key,[values,size]] of Object.entries(attrs))geometry.setAttribute(key,new T.BufferAttribute(values,size))
 if(index)geometry.setIndex(new T.BufferAttribute(index,1))
 return geometry
}
export async function shelves(stamps,pause){
 for(const [kg,geometry] of stamps)seedDie(kg,decode(geometry))
 const root=new T.Group()
 const mat=()=>new T.MeshStandardMaterial()
 const chrome=mat(),grip=mat(),red=mat()
 const forge=foundry(root,chrome,grip,null,red)
 const names=new Map(Object.entries(forge.materials).map(([key,m])=>[m,key]))
 const result=[]
 for(let row=0;row<2;row++){
  // Keep short batches so the camera can reject whole groups outside the frustum.
  for(const [start,end] of [[0,4],[4,8],[8,10]]){
   const groups=new Map()
   for(let i=start;i<end;i++){
    const kg=weights[row][i]
    forge.bell(-3.92,(row?.48:1.05)+.125+kg*.0028,-8.07-i*.485,kg)
    if(pause)await pause()
   }
   root.updateMatrixWorld(true)
   for(const o of root.children){
    const name=names.get(o.material)
    if(!name)throw Error('Missing dumbbell finish')
    const key=name+Boolean(o.geometry.index)
    if(!groups.has(key))groups.set(key,{name,parts:[]})
    groups.get(key).parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld))
   }
   for(const {name,parts} of groups.values()){
    const merged=mergeGeometries(parts)
    result.push({name,...encode(merged)})
   }
   root.clear()
   if(pause)await pause()
  }
 }
 return result
}
