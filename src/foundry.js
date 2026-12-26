import * as T from 'three'
import {SVGLoader} from 'three/addons/loaders/SVGLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import letters from './die.json' with { type:'json' }
const dies=new Map(),glyphs=new Map()
export function seedDie(kg,geo){if(!dies.has(kg))dies.set(kg,geo)}
export function getDie(kg){return stamp(kg)}
const loader=new T.TextureLoader()
// Make the stamp once per weight. Font outlines are in a 1000-unit em square.
function stamp(kg){
 if(dies.has(kg))return dies.get(kg)
 const pieces=[]
 function arc(text,sign){
  const spacing=sign>0?.276:.323
  for(let i=0;i<text.length;i++){
   const char=text[i]
   if(char===' ')continue
   const [width,d]=letters[char]
   const theta=(i-(text.length-1)/2)*spacing
   if(!glyphs.has(char)){
   const shapes=new SVGLoader().parse('<svg xmlns="http://www.w3.org/2000/svg"><path d="'+d+'"/></svg>').paths[0].toShapes()
   const part=new T.ExtrudeGeometry(shapes,{depth:9,bevelThickness:2,bevelSize:2,bevelSegments:1,curveSegments:3})
   part.translate(-width/2,-350,0)
   part.scale(.000388,.000346,.0011)
   glyphs.set(char,part)
   }
   const piece=glyphs.get(char).clone()
   piece.translate(0,sign*.718,0)
   piece.rotateZ(-sign*theta)
   pieces.push(piece)
  }
 }
 arc('FORGE 01',1);arc(kg+' KG',-1)
 const geo=mergeGeometries(pieces)
 for(const g of pieces)g.dispose()
 dies.set(kg,geo)
 return geo
}
export async function prepareDies(weights){
 for(const kg of weights)stamp(kg)
}
export function foundry(scene,chrome,grip,grain,red){
 const iron=new T.MeshStandardMaterial({color:0x303133,metalness:.56,roughness:.51,bumpMap:grain,bumpScale:.0012})
 const rubber=new T.MeshStandardMaterial({color:0x262729,metalness:.075,roughness:.93,bumpScale:.00083})
 const relief=new T.MeshStandardMaterial({color:0xafa999,roughness:.78,metalness:.08})
 const longGrip=grip.clone()
 relief.userData.closeDetail=true
 const band=new T.MeshStandardMaterial({color:0x373637,roughness:.47,metalness:.19})
 async function finish(){
  await Promise.all([[grip,'crosscut',2,2.25],[rubber,'urethane',3,2],[iron,'mill',3,1]].map(async ([m,n,u,v])=>{
   const map=await loader.loadAsync('/textures/'+n+'.webp')
   map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(u,v);map.anisotropy=8
   m.bumpMap=map
   if(m!==grip)m.roughnessMap=map
   else{
    longGrip.bumpMap=map.clone();longGrip.bumpMap.repeat.set(1.65,7.3)
    longGrip.bumpMap.needsUpdate=true;longGrip.needsUpdate=true
   }
   m.needsUpdate=true
  }))
 }
 rubber.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   #ifdef USE_BUMPMAP
   float pits=texture2D(bumpMap,vBumpMapUv*0.39).g;
   float wear=texture2D(bumpMap,vBumpMapUv*1.64).g;
   float rubbed=smoothstep(.52,.84,pits)*smoothstep(.50,.69,wear);
   diffuseColor.rgb*=.82+.31*pits;
   diffuseColor.rgb+=vec3(.024,.022,.020)*rubbed;
   #endif
`)
 }
 const dark=new T.MeshStandardMaterial({color:0x131416,roughness:.66})
 function add(geo,m,x,y,z,face=false){
  const o=new T.Mesh(geo,m);o.position.set(x,y,z)
  if(face)o.rotation.y=Math.PI/2
  else o.rotation.z=-Math.PI/2
  o.castShadow=o.receiveShadow=true;scene.add(o);return o
 }
 function turned(points,m,x,y,z,n=64){
  add(new T.LatheGeometry(points.map(v=>new T.Vector2(...v)),n),m,x,y,z)
 }
 function drum(x,y,z,r,d,m,n=48){add(new T.CylinderGeometry(r,r,d,n),m,x,y,z)}
 function cap(x,y,z,r,kg,side=1){
  add(new T.CircleGeometry(r,80),rubber,x,y,z,true).rotation.y=side*Math.PI/2
  const print=add(stamp(kg),relief,x+side*.00014,y,z,true)
  print.scale.setScalar(r);print.rotation.y=side*Math.PI/2
  for(const fraction of [.46,.925]){
   add(new T.TorusGeometry(r*fraction,r*.009,6,64),band,x,y,z,true)
  }
  for(const s of [-1,1]){
   add(new T.BoxGeometry(r*.193,r*.037,.0017),red,x,y,z+s*r*.72,true)
  }
 }
 function bell(x,y,z,kg){
  const detail=Math.abs(z+10.98)<.6&&y>1;const steps=detail?80:40
  const r=.087+kg*.0028,d=.085+kg*.0016
  drum(x,y,z,.018,.316,chrome);drum(x,y,z,.019,.133,grip)
  for(const s of [-1,1]){
   const u=x+s*(.121+d/2),a=d/2
   for(const [offset,radius,width,mat] of [[.071,.020,.005,dark],[.091,.023,.032,chrome],[.11,.037,.017,chrome],[.12,.043,.007,dark]])drum(x+s*offset,y,z,radius,width,mat)
   turned([[.021,-a],[r-.013,-a],[r-.006,-a+.002],[r-.001,-a+.008],[r,-a+.013],[r,a-.013],[r-.001,a-.007],[r-.005,a-.002],[r-.009,a],[r-.014,a],[r-.017,a-.002],[r-.019,a-.007],[r-.019,a-.011],[.001,a-.011]],rubber,u,y,z,steps)
   drum(u,y,z,r+.00025,.0017,dark)
   if(detail)for(const edge of [-1,1])add(new T.TorusGeometry(r-.0007,.0011,6,64),band,u+edge*(a-.016),y,z,true)
   if(s===-1){
    // The inaccessible back of each fixed rack head is a molded grip boss.
    drum(u-a,y,z,r*.36,.003,band,32)
    drum(u-a-.003,y,z,r*.23,.005,dark,24)
   }
   if(s===1){
    const f=u+a-.0105
    cap(f,y,z,r-.018,kg)
    drum(f+.001,y,z,r*.302,.002,dark)
    drum(f+.003,y,z,r*.261,.004,chrome)
    if(detail)for(const t of [.226,.245])add(new T.TorusGeometry(t*r,.00042,5,48),band,f+.005,y,z,true)
    drum(f+.005,y,z,r*.211,.003,dark)
    drum(f+.007,y,z,r*.143,.005,chrome,6)
    drum(f+.01,y,z,r*.068,.002,dark,6)
    add(new T.TorusGeometry(r*.282,.0016,6,48),red,f+.002,y,z,true)
   }
  }
 }
 return {bell,cap,turned,drum,iron,dark,finish,longGrip,materials:{rubber,chrome,dark,grip,red,band,relief}}
}
