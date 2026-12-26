import {createMonitor} from './monitor.js'
import {retry,cameraStep,ahead} from './stream.js'
import {weights,encode,decode,shelves} from './shelves.js'
import {getDie} from './foundry.js'
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import '@fontsource/anton/latin-400.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
gsap.registerPlugin(ScrollTrigger);
const vp=document.querySelector('#viewport'), canvas=document.querySelector('#scene'), note=document.querySelector('#notice');
const mobile=matchMedia('(max-width:760px)').matches, reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const sections=[...document.querySelectorAll('section')];
let active=0;
const scene=new T.Scene();const fixtureLights=[];scene.background=new T.Color('#202b3a');scene.fog=new T.FogExp2('#17202b',.003);
const cam=new T.PerspectiveCamera(mobile?70:52,innerWidth/innerHeight,.08,125);
let renderer, ready=false, indoorReflection=null, dirty=true, lastDrawT=-1, renderFrame=0, renderDpr=1, frameEMA=16.7, movingFrames=0, lastQualityChange=0, lastRoomCull=NaN, litZone=-1, lastWaiting=-1,lastMotionState=true;
const state={progress:0};
function texture(base,amount,kind='noise'){
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle=base;x.fillRect(0,0,256,256);
 let seed=29;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<25000;i++){const v=random(),l=v>.5?255:0;x.fillStyle='rgba('+l+','+l+','+l+','+(random()*amount)+')'; x.fillRect(random()*256,random()*256,kind==='rubber'?1.5:2,1.5)}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t
}
const mt=(color,roughness=.7,metalness=0,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,...extra});
const concrete=texture('#555456',.20);concrete.repeat.set(5,3);
const rubber=texture('#303031',.25,'rubber');rubber.repeat.set(20,35);
const wall=mt('#686d72',.89,0,{map:concrete});
const charcoal=mt('#202124',.51,.6), black=mt('#121214',.82,.12), steel=mt('#a5a7ab',.28,.88);
const pad=mt('#191a1d',.9,0,{map:texture('#4b4c4e',.12)}), plates=mt('#191b1d',.86,.12), red=mt('#c21526',.4,.45);
const led=new T.MeshStandardMaterial({color:'#ff1938',emissive:'#ff122a',emissiveIntensity:4});
const whiteLight=new T.MeshStandardMaterial({color:'#fff7ed',emissive:'#fff2db',emissiveIntensity:3});
const glass=new T.MeshPhysicalMaterial({color:'#c0c9d2',metalness:.15,roughness:.065,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.13,envMapIntensity:1.1});
const floorMat=mt('#717479',.86,0,{map:rubber});
function box(w,h,d,x,y,z,m,par=scene,sh=true){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=sh;o.receiveShadow=true;par.add(o);return o}
function cyl(r1,r2,h,x,y,z,m,par=scene,axis='y',n=28){const o=new T.Mesh(new T.CylinderGeometry(r1,r2,h,n),m);o.position.set(x,y,z);if(axis==='x')o.rotation.z=Math.PI/2;if(axis==='z')o.rotation.x=Math.PI/2;o.castShadow=true;o.receiveShadow=true;par.add(o);return o}
function sign(text,w,h,x,y,z,fg='#f3f3f1',bg=null,par=scene,angle=0){
 const c=document.createElement('canvas')
 const scale=w<.2?.25:w<1.5?.5:1
 c.width=1024*scale;c.height=512*scale
 const ctx=c.getContext('2d');ctx.scale(scale,scale)
 if(bg){ctx.fillStyle=bg;ctx.fillRect(0,0,1024,512)}
 ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 '+(text.length>18?67:100)+'px Arial';ctx.fillText(text,512,255,950);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,side:T.DoubleSide}));o.position.set(x,y,z);o.rotation.y=angle;if(par===scene)o.userData.cullZ=z;par.add(o);return o
}
function light(color,intensity,x,y,z,distance=13){fixtureLights.push({color,intensity,x,y,z,distance});}
const hemi=new T.HemisphereLight('#c7d8ff','#4c382c',1.05);scene.add(hemi);
const sun=new T.DirectionalLight('#d8e6ff',1.7);sun.position.set(-6,9,12);sun.castShadow=true;sun.shadow.mapSize.set(mobile?512:1024,mobile?512:1024);sun.shadow.camera.left=-14;sun.shadow.camera.right=14;sun.shadow.camera.top=15;sun.shadow.camera.bottom=-15;sun.shadow.camera.far=55;sun.shadow.bias=-.0003;scene.add(sun);
box(18,.18,70,0,-.09,-30,floorMat);const sidewalk=mt('#8d8a84',.77,0,{map:texture('#888480',.16)});box(36,.18,30,0,-.12,19,sidewalk);
for(const x of [-6.8,6.8]){
 cyl(.074,.082,.63,x,.32,8,charcoal)
 cyl(.077,.077,.078,x,.615,8,whiteLight)
 cyl(.084,.084,.028,x,.669,8,charcoal)
 light('#ebc99b',8,x,.6,8,3)
}
for(let x=-8;x<9;x+=1.8) box(.012,.006,70,x,.007,-30,black,scene,false);
for(let z=-64;z<5;z+=1.8) box(18,.005,.012,0,.008,z,black,scene,false);
box(.35,5.4,70,-9,2.7,-30,wall);box(.35,5.4,70,9,2.7,-30,wall);box(18,5.4,.35,0,2.7,-65,wall);box(18,.4,70,0,5.45,-30,wall);
import {buildShell} from './architecture.js'
const {doors,finish}=buildShell({scene,box,cyl,mt,wall,light,charcoal,black,led,steel,glass,plates,mobile})
let mirrorPair,officeDoor=null
box(1.6,.11,3.1,-6.5,0.08,2.6,black);
box(3.7,1.08,.85,-6,0.54,1.95,charcoal);box(3.9,.09,1,-6,1.1,1.95,mt('#434343',.7,.15));sign('CHECK IN',2.9,.78,-6,.69,2.39,'#f9f9f9');
box(.52,.38,.13,-5.7,1.36,1.98,black);
const mirror=mt('#c2c8ce',.13,.88);box(10,.055,.23,2,3.1,-8.4,red);box(7.5,2.65,.04,8.77,1.95,-8.0,mirror,scene,false);
sign('STRENGTH',4,.85,8.75,3.9,-3,'#ff3748',null,scene,-Math.PI/2);sign('FREE WEIGHTS',6,.95,-8.75,3.9,-10,'#ededed',null,scene,Math.PI/2);sign('CARDIO',4,.9,8.75,3.9,-17,'#ff3748',null,scene,-Math.PI/2);

// Fixed light pool: only nearby practical lights and one hero shadow source.
RectAreaLightUniformsLib.init();
const pointPool=Array.from({length:mobile?4:6},()=>{const q=new T.PointLight('#fff3e4',0,10,1.9);scene.add(q);return q});
const heroRim=new T.RectAreaLight('#d4e5ff',0,1.1,.55),heroPanel=new T.RectAreaLight('#f9eee4',0,2.6,.65);
// One broad upward bounce follows the active section without adding shadow passes.
const bounce=new T.RectAreaLight('#d2dbe4',2.15,10,8)
bounce.rotation.x=Math.PI/2
scene.add(bounce)
const heroSpot=new T.SpotLight('#fff0dc',0,11,Math.PI/4,.7,1.8);
heroSpot.castShadow=true;heroSpot.shadow.mapSize.set(mobile?768:1536,mobile?768:1536);heroSpot.shadow.bias=-.0002;heroSpot.shadow.normalBias=.0016;scene.add(heroRim,heroPanel,heroSpot,heroSpot.target);
const focusCoords=[[0,7],[2.85,-1.04],[-3.7,-10.98],[4.65,-18.1],[-4.05,-23],[4.9,-29.6],[-4.45,-35.5],[4.6,-40.2],[-4.0,-46.2],[5.8,-52.15],[8.42,-51.15],[5.9,-52.1]];
function updateLights(t){
 let zone=0;while(zone<anchors.length-1&&t>(anchors[zone]+anchors[zone+1])/2)zone++;
 if(zone===litZone)return;litZone=zone;
 scene.environmentIntensity=zone===0?.64:.31;
 const [x,z]=focusCoords[zone];
 const near=[...fixtureLights].sort((a,b)=>(a.x-x)**2+(a.z-z)**2-((b.x-x)**2+(b.z-z)**2)).slice(0,pointPool.length);
 pointPool.forEach((l,i)=>{const q=near[i];if(!q){l.intensity=0;return}l.color.set(q.color);l.intensity=q.intensity*.76;l.distance=q.distance;l.position.set(q.x,q.y,q.z)});
 const inside=zone>0;hemi.intensity=inside?.44:1.05;sun.intensity=inside?.42:1.7;heroRim.intensity=inside?4.0:0;heroPanel.intensity=inside?9.5:0;heroSpot.intensity=inside?83:0;
 heroRim.position.set(x+1.2,3.9,z-1.4);heroRim.lookAt(x,1.1,z);heroPanel.position.set(x-1,4.55,z+.5);heroPanel.lookAt(x,1.1,z);heroSpot.position.set(x-1,4.45,z+1.4);heroSpot.target.position.set(x,zone<=3?1.25:0,z);
 if(zone===0){
  heroPanel.position.set(0,5.98,6.6);heroPanel.lookAt(0,4.62,5.3)
  heroPanel.intensity=3.8
  heroRim.position.set(0,3.22,5.97);heroRim.lookAt(0,1.27,5.12)
  heroRim.intensity=5.1
 }
 if(zone===1){
  heroSpot.position.set(2,3,-.4);heroSpot.target.position.set(3,.23,-1)
  heroRim.position.set(4,1.52,-2.9);heroRim.lookAt(3,.24,-1)
  heroPanel.position.set(1.5,1.5,.6);heroPanel.lookAt(3,.24,-1)
  heroPanel.intensity=4.5
 }
 if(zone===2){heroRim.position.set(x+.7,2.02,z-1.1);heroRim.lookAt(x,1.22,z);heroPanel.position.set(x+1.35,2.25,z+.75);heroPanel.lookAt(x,1.22,z);heroPanel.intensity=5.8;heroRim.intensity=4.6;heroSpot.position.set(x+1.4,3.5,z+.15);heroSpot.intensity=38;}

 heroSpot.angle=zone===2?.39:zone===1?.60:Math.PI/4
 heroSpot.penumbra=.74
 if(renderer){heroSpot.shadow.needsUpdate=true;if(zone===0)sun.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true}dirty=true;
}
for(const z of [1,-5,-11,-17,-23,-29,-35,-41,-47,-53,-59]){for(const x of [-8.73,8.73]){box(.10,4.2,.10,x,2.1,z,charcoal);box(.04,.07,4.8,x*.999,3.83,z,led,scene,false)}}

function portal(z,title){
 for(const side of [-1,1]){
  const x=side*5.9;box(6.2,4.5,.28,x,2.25,z,charcoal);
  box(.19,4.4,.31,side*2.72,2.2,z,black);
  box(.05,3.8,.065,side*2.60,1.9,z+.18,led,scene,false);
 }
 box(5.45,.62,.34,0,4.05,z,charcoal);box(5.35,.05,.27,0,3.76,z+.15,led,scene,false);
 sign(title,4.8,.85,0,4.10,z+.185,'#f2f2f2');
}
portal(-26,'PERFORMANCE & RECOVERY');portal(-47.5,'MEMBER LOUNGE');box(18,5.4,.30,0,2.7,-54.5,wall);
function framedMirror(x,z,w=3.5,h=2.3){
 const side=x>0?-1:1;const m=new T.Mesh(new T.PlaneGeometry(w,h),mirror);m.position.set(x,1.82,z);m.rotation.y=side*Math.PI/2;scene.add(m);
 for(const zz of [z-w/2,z+w/2])box(.045,h+.08,.04,x+side*.03,1.82,zz,charcoal);
}
for(const [x,z] of [[8.76,-19],[-8.76,-24],[8.76,-31],[-8.76,-36],[8.76,-43],[-8.76,-45],[8.76,-51]])framedMirror(x,z,3.25,2.2);
// Shared live Hyderabad digital clock texture, refreshed once a minute.
const clockCanvas=document.createElement('canvas');clockCanvas.width=512;clockCanvas.height=128;const clockCtx=clockCanvas.getContext('2d');const clockTexture=new T.CanvasTexture(clockCanvas);clockTexture.colorSpace=T.SRGBColorSpace;
function updateClock(){const now=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());clockCtx.fillStyle='#08090a';clockCtx.fillRect(0,0,512,128);clockCtx.fillStyle='#ed263e';clockCtx.font='700 87px monospace';clockCtx.textAlign='center';clockCtx.textBaseline='middle';clockCtx.fillText(now,256,65);clockTexture.needsUpdate=true;dirty=true;}
function clock(x,z,angle){
 const o=new T.Mesh(new T.PlaneGeometry(1.18,.30),new T.MeshBasicMaterial({map:clockTexture,toneMapped:false}));o.position.set(x,3.47,z);o.rotation.y=angle;scene.add(o)
}
for(const [x,z,a] of [[8.71,-6.5,-Math.PI/2],[-8.71,-21,Math.PI/2],[8.71,-31,-Math.PI/2],[-8.71,-42.5,Math.PI/2],[8.71,-49.5,-Math.PI/2]])clock(x,z,a);
updateClock();setInterval(updateClock,60000);
const stopKeys=[
 {pos:[mobile?0:-1.6,2.42,mobile?17.5:15.4],target:[mobile?0:-1.85,2.89,4.8]},
 {pos:[1.66,.55,-.31],target:mobile?[2.73,.17,-1.02]:[2.62,.26,-1.44]},
 {pos:[mobile?-3.08:-3.22,1.31,-10.78],target:mobile?[-3.68,1.19,-10.98]:[-3.68,1.23,-11.15]},
 {pos:[4.65,1.96,mobile?-17.05:-17.31],target:[mobile?4.65:4.32,1.64,-18.335]},
 {pos:[-3.62,.91,-21.91],target:[mobile?-4.34:-4.71,.69,mobile?-23.0:-22.91]},
 {pos:[2.85,1.28,-28.41],target:[mobile?3.4:3.10,.95,-29.32]},
 {pos:[-2.84,.93,-34.65],target:[mobile?-4.45:-4.13,.58,mobile?-35.5:-35.80]},
 {pos:[3.48,1.65,-39.95],target:[mobile?4.60:4.47,1.49,mobile?-40.2:-40.57]},
 {pos:[-2.72,.86,-45.10],target:[mobile?-4.1:-3.96,.22,mobile?-46.1:-46.45]},
 {pos:[5.42,1.50,-51.15],target:[mobile?5.90:5.69,1.30,mobile?-52.22:-52.31]},
 {pos:[mobile?6.10:6.66,2.03,-51.10],target:[8.47,mobile?2.03:2.40,mobile?-51.15:-50.80]},
 {pos:[4.70,1.68,-50.28],target:[mobile?5.98:5.43,1.35,-52.20]}
];
const keys=[stopKeys[0],{pos:[-.35,1.88,8],target:[.05,1.82,2]},{pos:[.15,1.82,4.05],target:[1.35,1.6,-.3]},stopKeys[1]],anchorIndices=[0,3];
for(let i=2;i<stopKeys.length;i++){
 const a=stopKeys[i-1],b=stopKeys[i],midZ=(a.pos[2]+b.pos[2])/2;
 // Midpoint travels through the central corridor before turning into each room.
 if(i>=10){
  // Stay within the manager's office: laptop to clock to the final consultation desk.
  if(i===10)keys.push({pos:[6.15,1.82,-50.92],target:[8.35,2.30,-51.12]});
  if(i===11)keys.push({pos:[5.88,1.82,-50.65],target:[6.7,1.35,-52.14]});
  keys.push(b);anchorIndices.push(keys.length-1);continue;
 }
 if(i===3)keys.push({pos:[-1.12,1.40,-11.7],target:[-3.45,1.10,-10.95]});
 keys.push({pos:[0,1.78,midZ],target:[b.target[0]*.35,1.55,b.target[2]-1.0]});
 if(i===9)keys.push(
  {pos:[-2.82,1.51,-49.22],target:[-4.78,1.42,-49.62]},
  {pos:[0,1.64,-50.25],target:[3.4,1.52,-50.25]},
  {pos:[2.25,1.58,-50.30],target:[5.2,1.40,-50.72]},
  {pos:[3.40,1.56,-50.30],target:[5.80,1.35,-51.88]},
  {pos:[4.62,1.54,-50.48],target:[5.90,1.33,-52.22]}
 );

 if(i===2)keys.push({pos:[-1.15,1.38,-8.0],target:[-3.70,1.1,-9.90]});
 keys.push(b);
 anchorIndices.push(keys.length-1);
}
const positions=new T.CatmullRomCurve3(keys.map(k=>new T.Vector3(...k.pos)),false,'centripetal');
// Interpolate heading and pitch independently of distance. Near a turn the
// world-space focal point must never cross the lens or cause an abrupt flip.
const directions=keys.map(({pos,target})=>{
 const d=new T.Vector3(...target).sub(new T.Vector3(...pos)).normalize()
 return [Math.atan2(d.x,-d.z),Math.asin(d.y)]
})
function targetAt(t,position){
 const u=t*(keys.length-1),i=Math.min(keys.length-2,Math.floor(u)),f=u-i
 function angle(axis){
  const a=directions[i][axis],b=directions[i+1][axis]
  const slope=(x,y)=>x*y<=0?0:2*x*y/(x+y)
  const m=i?slope(a-directions[i-1][axis],b-a):0
  const n=i+2<directions.length?slope(b-a,directions[i+2][axis]-b):0
  return a+(b-a)*f*f*(3-2*f)+f*(1-f)*((1-f)*m-f*n)
 }
 const yaw=angle(0),pitch=angle(1),h=Math.cos(pitch)
 return new T.Vector3(h*Math.sin(yaw),Math.sin(pitch),-h*Math.cos(yaw)).add(position)
}
const anchors=anchorIndices.map(i=>i/(keys.length-1));let p=0;
const progressBar=document.querySelector('#progress i');
const perfVisible=new URLSearchParams(location.search).has('perf');let perfBadge=null;
if(perfVisible){perfBadge=document.createElement('div');perfBadge.style.cssText='position:fixed;top:84px;right:10px;max-width:90vw;white-space:pre-line;line-height:1.45;pointer-events:none;z-index:15;background:#111;padding:7px;color:#fff;font:12px monospace';document.body.append(perfBadge)}
const monitor=perfVisible?createMonitor(perfBadge):null
let scrollFraction=0
function assetStatus(){
 const zone=Math.min(9,active)
 const label=zoneError[zone]?'Missing details':zoneReady[zone]?'Ready':'Preparing '+zoneNames[zone]
 return label+(pendingModels?' · '+pendingModels+' fetching':'')
}
let scrollLimit=1,sectionOffsets=[],scrollStops=[],lastY=-100,baseDpr=Math.min(devicePixelRatio,mobile?1.0:1.25),settledIndex=-1,qualityFloor=mobile?.68:.72;
function recalcScroll(){scrollLimit=Math.max(1,document.documentElement.scrollHeight-innerHeight);sectionOffsets=sections.map(s=>s.offsetTop);scrollStops=sectionOffsets.map(n=>Math.min(scrollLimit,n));lastY=-100;}
function update(){
 const y=scrollY;if(Math.abs(y-lastY)<.05)return
 const input=lastY>=0
 lastY=y
 const fraction=scrollFraction=T.MathUtils.clamp(y/scrollLimit,0,1);progressBar.style.transform='scaleX('+fraction+')';
 let i=0;for(let n=0;n<sectionOffsets.length;n++)if(sectionOffsets[n]<=y+innerHeight*.48)i=n;
 if(i!==active||y===0){active=i;vp.classList.toggle('interior',active>0);vp.classList.toggle('copy-right-view',sections[active].classList.contains('copy-right'))}
 const stops=scrollStops;let idx=0;while(idx<stops.length-2&&y>=stops[idx+1])idx++;
 const f=T.MathUtils.clamp((y-stops[idx])/Math.max(1,stops[idx+1]-stops[idx]),0,1);
 // Maintain the close composition briefly at each section boundary; scroll remains reversible.
 const travel=T.MathUtils.smoothstep(f,.07,.93);
 const target=y>=stops[stops.length-1]?1:T.MathUtils.lerp(anchors[idx],anchors[idx+1],travel);
 if(target!==p){p=target;dirty=true;}
 if(input&&ready)monitor?.input(performance.now(),scrollFraction,state.progress,p,assetStatus(),renderDpr)
}
const zoneNames=['','weightlifting','dumbbells','cardio','cycling','machines','functional','boxing','recovery','coaching','visit','enquiry'];
function setCulling(z){
 const bucket=Math.round(z/3);if(bucket===lastRoomCull)return;lastRoomCull=bucket;for(const o of scene.children){if(Number.isFinite(o.userData.cullZ)){const visible=Math.abs(o.userData.cullZ-z)<(o.userData.range??(o.userData.closeDetail?13:21));if(o.visible!==visible){o.visible=visible;if(Math.abs(z)<12)sun.shadow.needsUpdate=true}}}
}
function adaptResolution(delta,moving){
 if(!moving){
  if(renderDpr!==baseDpr){renderDpr=baseDpr;renderer.setPixelRatio(renderDpr)}
  return
 }
 if(!Number.isFinite(delta)||delta<=0)return
 frameEMA=.93*frameEMA+.07*Math.max(8,Math.min(100,delta));movingFrames++;
 if(movingFrames-lastQualityChange>18&&frameEMA>25&&renderDpr>qualityFloor+.02){
  renderDpr=Math.max(qualityFloor,Math.round((renderDpr-.13)*100)/100);renderer.setPixelRatio(renderDpr);lastQualityChange=movingFrames;dirty=true;
 }else if(movingFrames-lastQualityChange>200&&frameEMA<19&&renderDpr<baseDpr-.02){
  renderDpr=Math.min(baseDpr,renderDpr+.06);renderer.setPixelRatio(renderDpr);lastQualityChange=movingFrames;dirty=true;
 }
}
function draw(delta=16.7){
 if(!ready||document.hidden)return;
 if(!dirty&&!lastMotionState&&Math.abs(p-state.progress)<.00035&&lastDrawT===state.progress){
  monitor?.idle(performance.now(),scrollFraction,state.progress,assetStatus(),renderDpr)
  return
 }
 const allowed=p
 queueZones(p,state.progress)
 const zone=Math.min(9,active)
 const waiting=!zoneReady[zone]&&!zoneError[zone]?zone:0
 const message=waiting?'Preparing '+zoneNames[waiting]+'…':zoneError[zone]?'Some zone details unavailable':''
 if(message!==lastWaiting){
  note.classList.toggle('visible',!!message);note.textContent=message;lastWaiting=message
 }

 const previousProgress=state.progress;const diff=allowed-state.progress;
 const moving=Math.abs(diff)>.00035;const motionChanged=moving!==lastMotionState;lastMotionState=moving;
 if(!dirty&&!moving&&!motionChanged&&Math.abs(lastDrawT-state.progress)<.00035)return;
 state.progress=reduced?allowed:cameraStep(state.progress,allowed,delta);
 if(Math.abs(allowed-state.progress)<.00035)state.progress=allowed;
 const t=T.MathUtils.clamp(state.progress,0,1);cam.position.copy(positions.getPoint(t));cam.lookAt(targetAt(t,cam.position));
 const macro=Math.max(...[1,2,3,4,5,6,7,8,9,10].map(i=>1-T.MathUtils.smoothstep(Math.abs(t-anchors[i]),.012,.052)));
 const nextFov=T.MathUtils.lerp(mobile?70:52,mobile?59:43,macro);
 if(Math.abs(cam.fov-nextFov)>.03){cam.fov=nextFov;cam.updateProjectionMatrix();}
 bounce.position.set(0,3.38,Math.min(-.8,cam.position.z-4.5));updateLights(t);setCulling(cam.position.z);renderFrame++;
 for(const {group,s} of doors){const next=s*T.MathUtils.smoothstep(t,.006,.049)*1.65;if(Math.abs(group.rotation.y-next)>.004){group.rotation.y=next;if(renderFrame%8===0||next===0||Math.abs(next)===1.65){sun.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true}}}
 if(officeDoor){const enter=keys.findIndex(k=>k.pos[0]===2.25)/(keys.length-1);
 const shift=1.52*T.MathUtils.smoothstep(t,enter-.055,enter-.012);
 officeDoor.position.z=-50.30-shift;
 }
 const mirrorZone=t>anchors[2]-.035&&t<anchors[2]+.045;const realMirror=mirrorZone&&!moving&&!mobile&&frameEMA<27;
 if(mirrorPair){mirrorPair[0].visible=realMirror;mirrorPair[1].visible=mirrorZone&&!realMirror}
 let currentSettled=Math.abs(t-anchors[active])<(active>=1&&active<=10?.016:.034)&&Math.abs(allowed-t)<.012?active:-1;
 if(currentSettled!==settledIndex){if(settledIndex>=0)sections[settledIndex].classList.remove('settled');if(currentSettled>=0)sections[currentSettled].classList.add('settled');settledIndex=currentSettled}
 adaptResolution(delta,moving)
 if(perfBadge){
  renderer.info.autoReset=false;renderer.info.reset()
 }
 renderer.render(scene,cam)
 monitor?.frame(performance.now(),scrollFraction,t,t!==previousProgress,assetStatus(),renderDpr,renderer.info.render)
 lastDrawT=t;dirty=false;
}
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const svgLoader=new SVGLoader();
const texLoader=new T.TextureLoader();
async function pbr(material, prefix, rx, ry){
 const [diff,norm,rough]=await Promise.all(['Diffuse','nor_gl','Rough'].map(t=>texLoader.loadAsync('/textures/'+prefix+'-'+t+'.webp')));
 for(const tex of [diff,norm,rough]){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(rx,ry);tex.anisotropy=renderer.capabilities.getMaxAnisotropy();}
 diff.colorSpace=T.SRGBColorSpace;
 material.map=diff;material.normalMap=norm;material.normalScale.set(.58,.58);material.roughnessMap=rough;material.roughness=1;material.needsUpdate=true;
}
function assetInstance(model,x,z,dimension,value,y=0,yaw=0){
 const root=model.clone(true);const box=new T.Box3().setFromObject(root), size=box.getSize(new T.Vector3());
 const scale=value/size[dimension];root.scale.setScalar(scale);root.rotation.y=yaw;
 root.updateMatrixWorld(true);const b=new T.Box3().setFromObject(root),center=b.getCenter(new T.Vector3());
 root.position.set(x-center.x,y-b.min.y,z-center.z);
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(indoorReflection&&o.material&&o.material.metalness>.5&&!o.material.envMap){o.material.envMap=indoorReflection;o.material.envMapIntensity=.84;o.material.needsUpdate=true;}}});
 root.userData.cullZ=z;scene.add(root);return root;
}
async function makeSign(file,w,h,x,y,z,material){
 // A fallback is a replacement, never a second layer in the culling list.
 try{
 const data=await svgLoader.loadAsync('/fonts/'+file+'.svg');const group=new T.Group();
 for(const path of data.paths){for(const shape of path.toShapes()){const geom=new T.ExtrudeGeometry(shape,{depth:30,bevelEnabled:true,bevelThickness:3,bevelSize:3,bevelSegments:2,curveSegments:6});const mesh=new T.Mesh(geom,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh)}}
 if(!group.children.length)throw Error('Empty storefront SVG')
 group.name='storefront-'+file
 const b=new T.Box3().setFromObject(group), size=b.getSize(new T.Vector3()),center=b.getCenter(new T.Vector3());const scale=Math.min(w/size.x,h/size.y);group.scale.set(scale,-scale,scale);group.position.set(x-center.x*scale,y+center.y*scale,z)
 group.userData.cullZ=z
 scene.add(group)
 }catch(error){
  console.warn('Using fallback lettering',file,error)
  material.dispose()
  const logo=file==='logo'
  const fallback=sign(logo?'FORGE 01':'F I T N E S S',logo?5.25:2.6,logo?1.24:.39,x,y,z,logo?'#e12638':'#fff')
  const ctx=fallback.material.map.image.getContext('2d')
  ctx.clearRect(0,0,1024,512)
  ctx.font='900 380px Arial'
  ctx.fillText(logo?'FORGE 01':'F I T N E S S',512,256,1000)
  fallback.name='storefront-'+file+'-fallback'
 }
}
// Real-world weight examples: beveled rubber heads, brushed chrome, hub rings and printed plates.
// High-resolution fine grain for molded urethane, with distinct tiny pits and irregular wear.
const microCanvas=document.createElement('canvas');microCanvas.width=microCanvas.height=1024;const micro=microCanvas.getContext('2d');let microSeed=472;const randMicro=()=>{microSeed=(microSeed*1664525+1013904223)>>>0;return microSeed/4294967296;};
const pixels=micro.createImageData(1024,1024);
for(let i=0;i<pixels.data.length;i+=4){const v=100+randMicro()*54+(randMicro()>.992?-28:0);pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;pixels.data[i+3]=255;}micro.putImageData(pixels,0,0);
const grain=new T.CanvasTexture(microCanvas);grain.colorSpace=T.NoColorSpace;grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(2,2);grain.anisotropy=8;
// Directional micro-scratches for brushed steel; no artificial glow.
const brushCanvas=document.createElement('canvas');brushCanvas.width=512;brushCanvas.height=128;const brush=brushCanvas.getContext('2d');brush.fillStyle='#c3c3c3';brush.fillRect(0,0,512,128);let brushSeed=312;const brushRand=()=>{brushSeed=(brushSeed*1664525+1013904223)>>>0;return brushSeed/4294967296};for(let i=0;i<2600;i++){const g=140+Math.floor(brushRand()*100);brush.strokeStyle='rgba('+g+','+g+','+g+','+(brushRand()*.28)+')';brush.lineWidth=brushRand()*.8+.2;const x=brushRand()*512,y=brushRand()*128;brush.beginPath();brush.moveTo(x,y);brush.lineTo(x+7+brushRand()*83,y+(brushRand()-.5)*.35);brush.stroke()}const brushedSteelMap=new T.CanvasTexture(brushCanvas);brushedSteelMap.colorSpace=T.NoColorSpace;brushedSteelMap.wrapS=brushedSteelMap.wrapT=T.RepeatWrapping;brushedSteelMap.repeat.set(3,1);brushedSteelMap.anisotropy=4;
const rubberHead=new T.MeshStandardMaterial({color:'#2d2d2d',roughness:.79,metalness:.025,bumpMap:grain,bumpScale:.0016});
const rimRubber=new T.MeshStandardMaterial({color:'#131416',roughness:.75,metalness:.08});
const polishedSteel=new T.MeshStandardMaterial({color:'#acb0b6',roughness:.30,metalness:.94,bumpMap:brushedSteelMap,bumpScale:.0007,roughnessMap:brushedSteelMap});
const knurledGrip=new T.MeshStandardMaterial({color:'#b1b1b1',roughness:.43,metalness:.9,bumpScale:.00065});
function detailedRackGroup(source){
 source.updateMatrixWorld(true);

 source.traverse(o=>{
  if(!o.isMesh)return;
  const mat=o.material;
  if(!mat.userData.forgeSurface){
   mat.userData.forgeSurface=true;
   const name=mat.name.toLowerCase();
   if(name.includes('powder')||name.includes('urethane')||name.includes('rubber')){
    mat.bumpMap=grain;mat.bumpScale=name.includes('urethane')?.0022:.0011;mat.envMapIntensity=.65;if(indoorReflection)mat.envMap=indoorReflection;
   }else if(name.includes('chrome')||name.includes('zinc')||name.includes('gunmetal')){
    mat.bumpMap=brushedSteelMap;mat.bumpScale=.00045;mat.roughnessMap=brushedSteelMap;mat.envMapIntensity=1.0;if(indoorReflection)mat.envMap=indoorReflection;
   }
   mat.needsUpdate=true;
  }
 })
 return source
}
import {foundry,prepareDies} from './foundry.js'
for(const m of [charcoal,pad,red,rimRubber]){
 m.bumpMap=grain;m.bumpScale=m===pad?.002:.00065
}
const forge=foundry(scene,polishedSteel,knurledGrip,grain,red)
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))
async function buildShelves(){
 const stamps=[]
 for(const kg of new Set(weights.flat())){
  stamps.push([kg,encode(getDie(kg))])
  await pause()
 }
 let worker
 try{
  return await retry(signal=>new Promise((resolve,reject)=>{
   worker=new Worker(new URL('./shelves.worker.js',import.meta.url),{type:'module'})
   worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data.models)
   worker.onerror=reject
   signal.addEventListener('abort',()=>worker.terminate())
   worker.postMessage(stamps)
  }),8000,1)
 }catch{
  return shelves(stamps,pause)
 }finally{worker?.terminate()}
}
function mountShelves(models){
 const group=new T.Group();group.userData.cullZ=-10.25;group.userData.range=15
 for(const data of models){
  const o=new T.Mesh(decode(data),forge.materials[data.name])
  o.castShadow=o.receiveShadow=true
  o.geometry.computeBoundingSphere()
  group.add(o)
 }
 scene.add(group);warm(group)
}
function platform(x,z){
 const y=.264
 box(2.75,.036,.89,x,.018,z,black)
 forge.drum(x,y,z,.015,2.22,polishedSteel)
 for(const side of [-1,1]){
  forge.drum(x+side*.409,y,z,.016,.44,forge.longGrip)
  forge.drum(x+side*.84,y,z,.026,.55,polishedSteel)
  for(let i=0;i<3;i++){
   const u=x+side*(.66+i*.084)
   forge.turned([[.026,-.041],[.189,-.041],[.197,-.032],[.202,-.04],[.22,-.04],[.228,-.032],[.228,.032],[.22,.04],[.202,.04],[.197,.032],[.189,.041],[.026,.041]],forge.iron,u,y,z,112)
   forge.cap(u+side*.0415,y,z,.192,i===2?25:20,side)
   forge.drum(u+side*.042,y,z,.056,.005,polishedSteel)
   forge.drum(u+side*.046,y,z,.042,.004,forge.dark)
   contactShadow(u,z,.26,.48,.038)
  }
  forge.drum(x+side*.921,y,z,.05,.084,forge.dark)
  for(let i=0;i<7;i++)forge.drum(x+side*(.885+i*.011),y,z,.051,.003,i===3?red:polishedSteel)
  forge.drum(x+side*1.112,y,z,.021,.004,forge.dark)
 }
}
function heroDumbbells(){
 const x=-3.92,z=-10.25;
 for(const y of [.48,1.05]){
  box(.80,.075,4.90,x,y,z,charcoal);
  box(.035,.09,4.9,x+.41,y+.04,z,rimRubber);
  box(.035,.09,4.9,x-.41,y+.04,z,rimRubber);
 }
 for(const zz of [z-2.1,z,z+2.1]){
  for(const xx of [x-.31,x+.31])box(.09,1.08,.10,xx,.54,zz,charcoal);
  box(.87,.08,.15,x,.075,zz,charcoal);
 }
 // All 40 contact patches share a texture, transform buffer and draw call.
 const patches=new T.InstancedMesh(new T.PlaneGeometry(.32,.25),new T.MeshBasicMaterial({
  map:contactMap,transparent:true,depthWrite:false,opacity:.74,polygonOffset:true,polygonOffsetFactor:-1
 }),40)
 const matrix=new T.Matrix4().makeRotationX(-Math.PI/2)
 let index=0
 for(const y of [.48,1.05])for(let i=0;i<10;i++)for(const side of [-1,1]){
  patches.setMatrixAt(index++,matrix.setPosition(x+side*.19,y+.039,z+2.18-i*.485))
 }
 patches.userData.cullZ=z;patches.userData.range=15;scene.add(patches)
}
let sharedScreen
function screenTexture(){
 const c=document.createElement('canvas');c.width=1024;c.height=480;const x=c.getContext('2d');
 x.fillStyle='#111b25';x.fillRect(0,0,1024,480);x.fillStyle='#1c2b39';x.fillRect(30,75,964,365);
 x.fillStyle='#ffffff';x.font='bold 36px Arial';x.fillText('FORGE 01',40,52);x.fillStyle='#fa3647';x.font='bold 29px Arial';x.fillText('QUICK WALK',725,52);
 for(const [i,lab,value] of [[0,'SPEED','5.8'],[1,'TIME','02:35'],[2,'DISTANCE','0.24']]){x.fillStyle='#8fabb8';x.font='bold 29px Arial';x.fillText(lab,75+i*315,150);x.fillStyle='#e8f4f7';x.font='bold 85px Arial';x.fillText(value,70+i*315,255)}
 x.fillStyle='#7ea7b8';x.font='26px Arial';x.fillText('KM/H',76,302);x.fillText('MIN',390,302);x.fillText('KM',707,302);
 x.strokeStyle='#ee2b40';x.lineWidth=6;x.beginPath();for(let i=0;i<=12;i++){const xx=70+i*70,yy=387-Math.sin(i*.52)*20-i*1.6;i===0?x.moveTo(xx,yy):x.lineTo(xx,yy)}x.stroke();
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
function treadmillDisplay(x,z){
 const screen=new T.Mesh(new T.PlaneGeometry(.46,.22),new T.MeshBasicMaterial({map:sharedScreen??=screenTexture(),toneMapped:false}));screen.position.set(x,1.70,z-.835);screen.rotation.x=-.35;scene.add(screen);
 const housing=new T.Mesh(new RoundedBoxGeometry(.545,.32,.085,4,.035),charcoal)
 housing.position.set(x,1.72,z-.89);housing.rotation.x=-.35;scene.add(housing)
 for(let i=-3;i<=3;i++){
  const key=cyl(.018,.018,.016,x+i*.062,1.56,z-.779,i===0?red:rimRubber,scene,'z',32)
  key.rotation.x+=.35
 }
 box(.46,.03,.091,x,1.555,z-.82,charcoal);
}
function mural(key,x,y,z,angle,w=3.3,h=3.3){
 void retry(()=>texLoader.loadAsync('/murals/'+key+'.webp')).then(t=>{
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();
  const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:t,roughness:.94,metalness:0,emissive:'#1e1e1e',emissiveIntensity:.08}));
  o.position.set(x,y,z);o.rotation.y=angle;o.userData.cullZ=z;scene.add(o);lastRoomCull=NaN;dirty=true
 }).catch(()=>{console.warn("Mural unavailable",key)});
}
// Soft contact shadow under equipment complements physical shadow maps.
const contactCanvas=document.createElement('canvas');contactCanvas.width=contactCanvas.height=128;
const cx=contactCanvas.getContext('2d'),grad=cx.createRadialGradient(64,64,5,64,64,62);grad.addColorStop(0,'rgba(0,0,0,.75)');grad.addColorStop(.5,'rgba(0,0,0,.4)');grad.addColorStop(1,'rgba(0,0,0,0)');cx.fillStyle=grad;cx.fillRect(0,0,128,128);
const contactMap=new T.CanvasTexture(contactCanvas);
function contactShadow(x,z,w,d,height=.018){
 const o=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false,opacity:.74,polygonOffset:true,polygonOffsetFactor:-1}));
 o.rotation.x=-Math.PI/2;o.position.set(x,height,z);o.userData.cullZ=z;scene.add(o)
}
// Batch immutable workshop geometry per material. Imported models and moving doors remain independent.
const batched=new WeakSet();
function batchStatic(){
 const groups=new Map();
 for(const o of scene.children){
  if(!o.isMesh||o.isInstancedMesh||!o.visible||o.material.transparent||batched.has(o)||o.userData.gymMirror||o.userData.cheapGymMirror||!o.geometry.attributes.position)continue;
  o.updateMatrixWorld();batched.add(o);o.geometry.computeBoundingBox();const b=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld),size=b.getSize(new T.Vector3()),center=b.getCenter(new T.Vector3());const bucket=size.z>20?'global':Math.round(center.z/10);
  const key=Boolean(o.geometry.index)+'|'+o.material.uuid+'|'+Object.keys(o.geometry.attributes).sort().join(',')+'|'+o.castShadow+'|'+o.receiveShadow+'|'+bucket;
  if(!groups.has(key))groups.set(key,{objects:[],bucket});groups.get(key).objects.push(o);
 }
 for(const {objects,bucket} of groups.values()){
  if(objects.length<2){if(bucket!=='global')for(const o of objects)o.userData.cullZ=bucket*10;continue;}
  const parts=objects.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld));
  const merged=mergeGeometries(parts);for(const g of parts)g.dispose();if(!merged)continue;
  const m=new T.Mesh(merged,objects[0].material);
  if(objects[0].material.userData.closeDetail)m.userData.closeDetail=true;m.castShadow=objects[0].castShadow;m.receiveShadow=objects[0].receiveShadow;
  if(bucket!=='global')m.userData.cullZ=bucket*10;
  for(const o of objects)o.removeFromParent();scene.add(m);batched.add(m);
 }
 lastRoomCull=NaN;dirty=true;
}
// Entrance assets finish before the gym zones start. Later zones download in order.
const zoneReady=Array(12).fill(false),zoneError=Array(12).fill(false),zonePromises=[Promise.resolve()];zoneReady[0]=true;
let loadedPercent=0;
function loaderProgress(n){
 loadedPercent=Math.max(loadedPercent,Math.min(100,Math.round(n)));document.querySelector('#load-percent').textContent=loadedPercent+'%';
 document.querySelector('#load-fill').style.width=loadedPercent+'%';document.querySelector('#loading').setAttribute('aria-label','Loading entrance '+loadedPercent+' percent');
 for(const el of document.querySelectorAll('.load-part'))el.classList.toggle('arrived',loadedPercent>=Number(el.dataset.threshold));
}
async function entranceAssets(){
 let done=0;const tasks=9;
 const complete=promise=>Promise.resolve(promise).finally(()=>loaderProgress(++done/tasks*100));
 await Promise.all([
  complete(finish()),complete(new HDRLoader().loadAsync('/textures/street.hdr').then(hdr=>{hdr.mapping=T.EquirectangularReflectionMapping;scene.background=hdr;scene.backgroundIntensity=.72;scene.backgroundBlurriness=.025;scene.environment=hdr;scene.environmentIntensity=.56;scene.backgroundRotation.y=scene.environmentRotation.y=1.9})),
  complete(model('plant').then(g=>{for(const x of [-4.1,4.1]){assetInstance(g,x,6.5,'y',1.69,.005);contactShadow(x,6.5,1.45,1.25,.008)}})),
  complete(pbr(floorMat,'rubber',9,35)),complete(pbr(wall,'concrete',5,3)),complete(pbr(sidewalk,'concrete',14,12)),
  complete(makeSign('logo',5.25,1.05,0,5.04,5.40,new T.MeshStandardMaterial({color:'#cf1327',roughness:.42,metalness:.35,emissive:'#b80610',emissiveIntensity:.75}))),
  complete(makeSign('fitness',3.1,.32,0,4.065,5.40,new T.MeshStandardMaterial({color:'#f1f0e9',roughness:.42,metalness:.16,emissive:'#fff5e4',emissiveIntensity:.55})))
 ]);
}
const modelCache=new Map();let pendingModels=0
function model(name){
 if(!modelCache.has(name)){
  const task=retry(async signal=>{
   pendingModels++
   let bytes
   try{
    const response=await fetch('/models/'+name+'.glb',{signal})
    if(!response.ok)throw Error('Model '+name+' '+response.status)
    bytes=await response.arrayBuffer()
   }finally{pendingModels--}
   await pause()
   return (await loader.parseAsync(bytes,'/models/')).scene
  },15000).catch(error=>{modelCache.delete(name);throw error})
  modelCache.set(name,task)
 }
 return modelCache.get(name)
}
// Flatten only immutable furniture. Keep the animated clock and sliding door independent.
function flatten(group){
 group.updateMatrixWorld(true)
 const items=[]
 group.traverse(o=>{if(o.isMesh)items.push(o)})
 for(const o of items){
  o.matrixWorld.decompose(o.position,o.quaternion,o.scale)
  scene.add(o)
 }
 scene.remove(group)
}
function gymAsset(source,x,z,dimension,value,y=0,yaw=0){
 // Preserve precise model geometry and give every machine the same premium FORGE metal/material palette.
 const root=source.clone(true);
 root.traverse(o=>{
  if(!o.isMesh)return;const n=o.material.name.toLowerCase();
  if(n==='frame'||n==='dark'||n==='carcass')o.material=charcoal;
  else if(n==='rubber'||n==='pad'||n==='soft')o.material=n==='pad'?pad:rubberHead;
  else if(n==='metal')o.material=polishedSteel;
  else if(n==='accent')o.material=red;
  else if(n==='screen')o.material=new T.MeshStandardMaterial({color:'#1b3038',roughness:.31,metalness:.12,emissive:'#182f39',emissiveIntensity:.20});
 });
 return assetInstance(root,x,z,dimension,value,y,yaw);
}
function brandingPlate(x,y,z,angle=0,w=.44){sign('FORGE 01',w,.14,x,y,z,'#e7e7e7','#131416',scene,angle)}
function serviceDesk(x,z){
 box(2.75,1.12,.85,x,.56,z,charcoal);box(2.88,.09,.98,x,1.15,z,mt('#404044',.56,.25));
 box(2.75,.055,.055,x,.1,z+.45,led,scene,false);sign('FORGE 01',2.28,.52,x,.72,z+.44,'#f1f1f0');
 box(.55,.36,.07,x-.55,1.40,z,black);box(.09,.14,.09,x-.55,1.21,z,steel);
 box(.38,.06,.2,x-.55,1.16,z+.13,black);contactShadow(x,z,3.2,1.6)
}
function laptopScreen(){
 const c=document.createElement('canvas');c.width=1024;c.height=600;const ctx=c.getContext('2d');
 ctx.fillStyle='#17191e';ctx.fillRect(0,0,1024,600);ctx.fillStyle='#d91b33';ctx.fillRect(0,0,1024,66);
 ctx.fillStyle='#fff';ctx.font='bold 30px Arial';ctx.fillText('FORGE 01  /  MEMBER DESK',33,43);
 ctx.fillStyle='#262a31';ctx.fillRect(28,92,225,480);ctx.fillStyle='#efefef';ctx.font='bold 25px Arial';
 for(const [i,txt] of ['Overview','Trial visits','Membership','Training plan','Class schedule'].entries())ctx.fillText(txt,51,149+i*73);
 ctx.font='bold 37px Arial';ctx.fillText('Welcome to FORGE 01',285,143);ctx.font='24px Arial';ctx.fillStyle='#b6bec6';ctx.fillText('New member consultation',285,180);
 for(const [i,txt] of ['Discuss fitness goals','Choose training plan','Book your first session'].entries()){
  ctx.fillStyle='#252932';ctx.fillRect(282,220+i*100,705,76);ctx.fillStyle='#ec3348';ctx.fillRect(310,245+i*100,15,15);ctx.fillStyle='#f3f3f4';ctx.font='bold 28px Arial';ctx.fillText(txt,345,268+i*100);
 }
 ctx.fillStyle='#aeb3b9';ctx.font='18px Arial';ctx.fillText('DEMO DASHBOARD · NO CUSTOMER DATA',286,568);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
function tubMaterial(flavor,color){
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=384;const g=canvas.getContext('2d');
 g.fillStyle='#121419';g.fillRect(0,0,768,384);g.fillStyle=color;g.fillRect(0,0,768,45);g.fillRect(0,333,768,51);
 for(const x of [192,576]){g.fillStyle='#f3f3f3';g.textAlign='center';g.font='bold 40px Arial';g.fillText('FORGE 01',x,110);g.font='bold 66px Arial';g.fillText('WHEY',x,188);g.font='bold 31px Arial';g.fillText('PROTEIN',x,227);g.font='bold 27px Arial';g.fillStyle=color;g.fillText(flavor,x,287);}
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;return mt('#fff',.52,.05,{map:tex})
}
function analogOfficeClock(x,y,z){
 const r=.58;
 cyl(r+.045,r+.045,.102,x,y,z,polishedSteel,scene,'x',80);
 cyl(r+.012,r+.012,.115,x-.012,y,z,black,scene,'x',80);
 const faceCanvas=document.createElement('canvas');faceCanvas.width=faceCanvas.height=1024;const ctx=faceCanvas.getContext('2d');
 const g=ctx.createRadialGradient(460,420,50,512,512,512);g.addColorStop(0,'#f0e9d9');g.addColorStop(1,'#c8bda8');
 ctx.fillStyle=g;ctx.fillRect(0,0,1024,1024);ctx.textAlign='center';ctx.textBaseline='middle';
 for(let i=0;i<60;i++){const a=i*Math.PI/30,outer=473,inner=i%5===0?424:451;ctx.strokeStyle='#333332';ctx.lineWidth=i%5===0?8:3;ctx.beginPath();ctx.moveTo(512+Math.sin(a)*inner,512-Math.cos(a)*inner);ctx.lineTo(512+Math.sin(a)*outer,512-Math.cos(a)*outer);ctx.stroke();}
 ctx.fillStyle='#252524';ctx.font='bold 53px Arial';for(let i=1;i<=12;i++){const a=i*Math.PI/6;ctx.fillText(i,512+Math.sin(a)*365,512-Math.cos(a)*365);}
 ctx.font='bold 43px Arial';ctx.fillText('FORGE 01',512,290);ctx.font='25px Arial';ctx.fillText('HYDERABAD',512,335);
 const faceMap=new T.CanvasTexture(faceCanvas);faceMap.colorSpace=T.SRGBColorSpace;faceMap.anisotropy=8;
 const group=new T.Group();group.position.set(x-.076,y,z);group.rotation.y=-Math.PI/2;group.userData.cullZ=z;scene.add(group);
 group.add(new T.Mesh(new T.CircleGeometry(r,80),new T.MeshStandardMaterial({map:faceMap,roughness:.82,metalness:0})));
 function hand(length,width,depth,mat){const pivot=new T.Group();pivot.position.z=depth;box(width,length,.013,0,length/2-.038,0,mat,pivot,false);group.add(pivot);return pivot}
 const hour=hand(.32,.026,.016,black),minute=hand(.47,.018,.032,black),second=hand(.50,.009,.046,red);
 const hub=new T.Mesh(new T.CylinderGeometry(.033,.033,.021,30),polishedSteel);hub.rotation.x=Math.PI/2;hub.position.z=.06;group.add(hub);
 const ist=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 function tick(){
  const values=Object.fromEntries(ist.formatToParts(new Date()).map(p=>[p.type,p.value]));const h=Number(values.hour),m=Number(values.minute),sec=Number(values.second);
  hour.rotation.z=-(h%12+m/60+sec/3600)*Math.PI/6;minute.rotation.z=-(m+sec/60)*Math.PI/30;second.rotation.z=-sec*Math.PI/30;
  if(!document.hidden&&state.progress>=anchors[9]-.045)dirty=true;
 }
 tick();setInterval(tick,1000);
}
// Upholstered office furniture with subdivided rounded cushions, seams and real metal supports.
const leatherChair=mt('#24262a',.66,.03,{bumpMap:grain,bumpScale:.00065});
const seamChair=mt('#424448',.74,.03);
function roundChair(w,h,d,x,y,z,r,mat,g){
 const m=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,r),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;
}
function chairRod(a,b,r,mat,g){const av=new T.Vector3(...a),bv=new T.Vector3(...b),d=bv.clone().sub(av);const m=new T.Mesh(new T.CylinderGeometry(r,r,d.length(),16),mat);m.position.copy(av.add(bv).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
function officeChair(x,z,yaw,executive){
 const g=new T.Group();g.position.set(x,0,z);g.rotation.y=yaw;g.userData.cullZ=z;scene.add(g);
 const h=executive?.54:.46,w=executive?.56:.49,depth=.52;
 roundChair(w+.025,.085,depth+.02,0,h-.049,0,.027,charcoal,g);
 roundChair(w,.12,depth,0,h+.015,.012,.05,leatherChair,g);
 for(const side of [-1,1]){roundChair(.008,.008,.39,side*(w/2-.025),h+.075,.02,.003,seamChair,g);roundChair(.010,.010,.35,side*(w/2-.025),h+.047,.02,.004,seamChair,g);}
 const back=new T.Group();back.position.set(0,h+.12,-.232);back.rotation.x=-.09;g.add(back);
 const bh=executive?.66:.46;roundChair(w-.015,bh,.115,0,bh/2-.015,0,.052,leatherChair,back);
 roundChair(w-.08,bh-.075,.045,0,bh/2-.015,.060,.022,leatherChair,back);
 for(const y of executive?[.16,.34,.51]:[.15,.30])roundChair(w-.10,.006,.013,0,y,.084,.003,seamChair,back);
 for(const side of [-1,1]){
  chairRod([side*.21,h-.12,-.18],[side*.19,h+.27,-.235],.018,charcoal,g);
  if(executive){chairRod([side*.27,h-.025,.07],[side*.31,h+.16,.07],.022,polishedSteel,g);roundChair(.075,.055,.30,side*.31,h+.185,.045,.023,leatherChair,g);}
 }
 if(executive){
  cyl(.051,.062,h-.14,0,(h-.14)/2+.09,0,polishedSteel,g);cyl(.075,.075,.19,0,.13,0,charcoal,g);
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5,xx=Math.cos(a)*.31,zz=Math.sin(a)*.31;chairRod([0,.115,0],[xx,.075,zz],.035, polishedSteel,g);const caster=new T.Group();caster.position.set(xx,.045,zz);caster.rotation.y=a;g.add(caster);cyl(.039,.039,.025,-.021,0,0,rimRubber,caster,'x',24);cyl(.039,.039,.025,.021,0,0,rimRubber,caster,'x',24);}
 }else{
  for(const side of [-1,1]){const X=side*.22;chairRod([X,h-.06,-.16],[X,.045,-.25],.018,polishedSteel,g);chairRod([X,h-.06,.18],[X,.045,.275],.018,polishedSteel,g);chairRod([X,.045,-.25],[X,.045,.275],.019,polishedSteel,g);roundChair(.050,.018,.08,X,.017,.25,.008,rimRubber,g);}
 }
 flatten(g);contactShadow(x,z,.8,.84);
}
function managerOffice(plant,bottle){
 const deskX=5.95,deskZ=-52.25;
 // Frost-free glass surrounds the office; the sliding panel moves along its own rail.
 box(5.1,.06,5.0,6.0,.03,-51.4,mt('#414043',.82,0,{map:concrete}));
 for(const zz of [-53.85,-48.92]){box(5.18,.12,.14,5.99,3.20,zz,charcoal);box(5.18,.08,.10,5.99,.07,zz,charcoal);box(4.98,3.02,.05,5.99,1.63,zz,glass,scene,false);}
 for(const z of [-53.85,-51.08,-49.52,-48.92])box(.14,3.25,.10,3.40,1.63,z,charcoal);
 box(.12,.14,4.96,3.40,3.20,-51.38,charcoal);
 for(const [z,w] of [[-52.46,2.73],[-49.2,.55]]){box(.055,3.05,w,3.4,1.62,z,glass,scene,false);box(.10,.07,w,3.4,.10,z,charcoal);}
 officeDoor=new T.Group();officeDoor.position.set(3.30,0,-50.30);officeDoor.userData.cullZ=-50.3;scene.add(officeDoor);
 box(.055,3.04,1.49,0,1.62,0,glass,officeDoor,false);for(const z of [-.75,.75])box(.09,3.15,.065,0,1.62,z,charcoal,officeDoor);box(.09,.08,1.53,0,.10,0,charcoal,officeDoor);box(.09,.08,1.53,0,3.18,0,charcoal,officeDoor);box(.08,.43,.08,-.06,1.35,.57,polishedSteel,officeDoor);
 sign('MANAGER / MEMBER DESK',3.5,.45,3.27,3.55,-51.4,'#f1f1f0',null,scene,-Math.PI/2);box(.06,.08,4.8,3.35,3.12,-51.4,led,scene,false);
 gymAsset(plant,2.48,-49.0,'y',1.55);box(.55,.035,.55,2.48,.03,-49.0,charcoal);
 // Compact executive desk, laptop, chair and two visitor seats.
 box(2.85,.075,.93,deskX,1.07,deskZ,mt('#4b4540',.68,.05,{map:concrete}));for(const x of [deskX-1.30,deskX+1.30])box(.10,1.04,.78,x,.52,deskZ,charcoal);
 box(2.53,.67,.045,deskX,.53,deskZ-.43,charcoal);
 const computer=new T.Group();computer.position.set(deskX,1.12,deskZ+.09);computer.userData.cullZ=deskZ;scene.add(computer);
 box(.51,.023,.35,0,.012,0,polishedSteel,computer);
 const keyboard=box(.44,.006,.16,0,.027,.035,black,computer);for(let i=0;i<5;i++)for(let j=0;j<13;j++)box(.024,.003,.020,-.187+j*.030,.031,-.038+i*.027,charcoal,computer,false);
 box(.19,.004,.075,0,.029,.133,mt('#65676b',.52,.25),computer,false);
 const lid=new T.Group();lid.position.set(0,.024,-.168);lid.rotation.x=-.10;computer.add(lid);box(.51,.31,.025,0,.155,0,charcoal,lid);const display=new T.Mesh(new T.PlaneGeometry(.475,.272),new T.MeshBasicMaterial({map:laptopScreen(),toneMapped:false}));display.position.set(0,.157,.014);lid.add(display);
 box(.015,.012,.014,deskX,1.42,deskZ-.08,black,scene,false);
 flatten(computer);officeChair(5.94,-53.25,Math.PI,true);
 officeChair(4.78,-53.03,Math.PI,false);
 officeChair(7.03,-50.41,0,false);
 gymAsset(bottle,7.05,-52.12,'y',.24,1.12);sign('ASSESS. PLAN. TRAIN.',4.4,.40,8.67,3.52,-51.8,'#ef293b',null,scene,-Math.PI/2);analogOfficeClock(8.59,2.40,-51.15);
 // Open wall-mounted hydration station next to the manager room.
 const sx=-5.4,sz=-49.75;box(.32,2.65,3.3,sx,1.32,sz,charcoal);
 const shelfMat=mt('#343638',.58,.18);for(const y of [.54,1.22,1.89,2.48])box(.78,.072,3.33,sx+.35,y,sz,shelfMat);
 const flavors=[['CHOCOLATE','#b06739'],['VANILLA','#b4a382'],['COFFEE','#92514d']],mats=flavors.map(f=>tubMaterial(...f));
 for(let row=0;row<2;row++)for(let j=0;j<7;j++){const z=sz+1.29-j*.43,y=1.22+row*.67+.19;cyl(.125,.138,.31,sx+.5,y,z,mats[(j+row)%3],scene,'y',40);cyl(.142,.142,.055,sx+.5,y+.18,z,rimRubber,scene,'y',40);}
 for(let j=0;j<6;j++){const z=sz+1.18-j*.44;gymAsset(bottle,sx+.52,z,'y',.29,.58);cyl(.075,.066,.22,sx+.47,2.63,z,mt('#b5b8b9',.40,.15),scene,'y',28);cyl(.083,.083,.045,sx+.47,2.76,z,j%2?red:black,scene,'y',28)}
 sign('HYDRATION / PROTEIN',3.25,.62,sx+.79,3.11,sz,'#f0f0f0',null,scene,Math.PI/2);
 box(.05,.06,3.3,sx+.78,2.47,sz,whiteLight,scene,false);
 contactShadow(deskX,deskZ,3.0,1.65);contactShadow(sx+.45,sz,1.1,3.4);
}
function heavyBag(x,z){
 const hide=new T.MeshStandardMaterial({color:0x252326,bumpMap:grain,bumpScale:.002,roughness:.52})
 const skin=new T.Mesh(new T.LatheGeometry([[0,.52],[.185,.52],[.206,.53],[.223,.555],[.229,.61],[.224,.67],[.226,.78],[.222,1.14],[.226,1.62],[.221,1.99],[.232,2.08],[.229,2.13],[.207,2.16],[0,2.16]].map(p=>new T.Vector2(...p)),80),hide)
 skin.castShadow=skin.receiveShadow=true;skin.position.set(x,0,z);scene.add(skin)
 for(const y of [.60,.63,1.29,1.31,1.92,2.06,2.12]){
  const seam=new T.Mesh(new T.TorusGeometry(y>2||y<.65?.23:.226,.003,6,72),y===1.31?red:rimRubber)
  seam.position.set(x,y,z);seam.rotation.x=Math.PI/2;scene.add(seam)
 }
 const label=sign('FORGE 01',.32,.20,x-.231,1.63,z,'#eee9df',null,scene,-Math.PI/2)
 for(const s of [-1,1]){
  box(.019,.25,.051,x+s*.229,2.075,z,black)
  for(const y of [2,2.1])forge.drum(x+s*.24,y,z,.011,.008,polishedSteel)
  for(let i=0;i<16;i++){
   const ring=new T.Mesh(new T.TorusGeometry(.031,.005,6,20),polishedSteel)
   ring.scale.y=1.38;ring.rotation.y=i%2*1.27;ring.position.set(x+s*(.23-i*.014),2.204+i*.055,z);scene.add(ring)
  }
 }
 cyl(.018,.018,1.56,x,3.79,z,polishedSteel)
 box(.39,.22,.35,x,4.59,z,charcoal)
 contactShadow(x,z,1.2,1.2,.031)
}
function recoveryRoll(x,z){
 const y=.113
 forge.turned([[.047,-.225],[.071,-.225],[.076,-.22],[.076,.22],[.071,.225],[.047,.225],[.047,-.225]],rimRubber,x,y,z)
 for(let i=-8;i<=8;i++){
  const u=x+i*.025
  forge.turned([[.075,-.011],[.082,-.011],[.086,-.008],[.086,.008],[.082,.011],[.075,.011]],i===7?red:rubberHead,u,y,z,40)
 }
 const core=new T.Mesh(new T.TorusGeometry(.053,.005,8,48),red)
 core.rotation.y=Math.PI/2;core.position.set(x+.225,y,z);scene.add(core)
 contactShadow(x,z,.74,.26,.029)
}
function flywheel(x,z){
 for(const side of [-1,1]){
  const front=z+side*.047
  cyl(.238,.238,.018,x,.63,front,forge.iron,scene,'z',72)
  for(const [r,m] of [[.23,polishedSteel],[.204,red],[.071,polishedSteel]]){
   const trim=new T.Mesh(new T.TorusGeometry(r,.005,6,72),m)
   trim.position.set(x,.63,front+side*.011);scene.add(trim)
  }
  for(let i=0;i<6;i++)cyl(.008,.008,.015,x+.105*Math.cos(i*Math.PI/3),.63+.105*Math.sin(i*Math.PI/3),front+side*.012,polishedSteel,scene,'z',6)
  cyl(.044,.044,.054,x,.63,front,polishedSteel,scene,'z')
 }
 sign('FORGE 01',.21,.10,x,.78,z+.061,'#dededa')
}
function cableStack(x,z){
 for(const side of [-1,1])cyl(.014,.014,1.97,x+side*.117,1.12,z,polishedSteel)
 for(let i=0;i<16;i++){
  const y=.23+i*.05
  const stack=new T.Mesh(new RoundedBoxGeometry(.347,.047,.16,2,.008),forge.iron)
  stack.position.set(x,y,z);stack.castShadow=stack.receiveShadow=true;scene.add(stack)
  cyl(.009,.009,.005,x,y,z+.081,black,scene,'z',16)
  sign('FORGE 01   '+(80-5*i)+' KG',.146,.046,x-.085,y,z+.082,'#e7e5dc')
 }
 cyl(.017,.017,.095,x,.83,z+.12,red,scene,'z')
 cyl(.006,.006,1.1,x,1.55,z,steel)
}
function requestZone(index){
 if(zonePromises[index])return zonePromises[index];
 if(index>=zoneReady.length)return Promise.resolve();
 const start=performance.now()
 zonePromises[index]=Promise.resolve().then(async()=>{
  if(index===1){
   mural('strength',8.70,2.5,-2.6,-Math.PI/2,3.25,3.25)
   // The platform remains usable even when the separate rack download fails.
   const background=model('forge-rack-baked')
   background.catch(()=>{})
   await prepareDies([20,25])
   finishes()
   platform(3.68,-1.02)
   batchStatic();dirty=true;heroSpot.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true
   const g=await background
   const rack=detailedRackGroup(g);warm(assetInstance(rack,4.4,-2.92,'y',2.32));assetInstance(rack,5.7,-5.3,'y',2.32);contactShadow(4.4,-2.92,3,3);contactShadow(5.7,-5.3,3,3);
   sign('EARNED. NOT GIVEN.',6,.65,8.67,3.8,-5.7,'#f4f4f4',null,scene,-Math.PI/2);
  }else if(index===2){
   mural('dumbbells',-8.70,2.48,-10.0,Math.PI/2,3.3,3.3)
   const accessories=Promise.all([model('bench-flat'),model('towel'),model('bottle')])
   accessories.catch(()=>{})
   finishes()
   const models=await buildShelves()
   const gymMirror=new Reflector(new T.PlaneGeometry(6.2,2.6),{color:0xa1a5a9,textureWidth:256,textureHeight:256,multisample:0});gymMirror.position.set(-8.72,1.85,-10.0);gymMirror.rotation.y=Math.PI/2;gymMirror.userData.gymMirror=true;gymMirror.visible=false;scene.add(gymMirror);
   const cheap=new T.Mesh(new T.PlaneGeometry(6.2,2.6),mirror);cheap.position.copy(gymMirror.position);cheap.rotation.copy(gymMirror.rotation);cheap.userData.cheapGymMirror=true;cheap.visible=false;scene.add(cheap);mirrorPair=[gymMirror,cheap];
   mountShelves(models);heroDumbbells();contactShadow(-3.92,-10.25,1.6,5.4)
   batchStatic();heroSpot.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true
   const [g,towel,bottle]=await accessories
   gymAsset(g,-5.65,-7.9,'z',1.45,0,Math.PI/2);gymAsset(g,-6.5,-12.2,'z',1.45);
   gymAsset(towel,-5.75,-7.9,'x',.30,.52);gymAsset(bottle,-5.35,-7.55,'y',.24,.50);
   sign('CONTROL. FOCUS. GROW.',5,.65,-8.66,3.8,-11.8,'#f4f4f4',null,scene,Math.PI/2);
  }else if(index===3){
   mural('cardio',8.70,2.46,-18.0,-Math.PI/2,3.25,3.25)
   const g=await model('treadmill')
   warm(g);for(const x of [4.65,6.28,7.85]){assetInstance(g,x,-17.5,'z',2.0,0,0);treadmillDisplay(x,-17.5);contactShadow(x,-17.5,1.5,2.7)}
   sign('KEEP MOVING.',5,.61,8.65,3.8,-20.7,'#f4f4f4',null,scene,-Math.PI/2);
  }else if(index===4){
   const [bike,rower]=await Promise.all([model('spin-bike'),model('air-rower'),mural('cycling',-8.70,2.55,-23.0,Math.PI/2,2.85,3.6)]);
   for(const x of [-4.05,-5.65,-7.25]){gymAsset(bike,x,-23,'y',1.36,0,Math.PI/2);flywheel(x-.35,-23);contactShadow(x,-23,1.5,1.9)}
   gymAsset(rower,-5.5,-24.95,'z',2.35,0,Math.PI/2);contactShadow(-5.5,-24.95,2.8,1.15);
   sign('PACE. POWER. CONSISTENCY.',5.6,.67,-8.68,4.05,-24.15,'#ededed',null,scene,Math.PI/2);
  }else if(index===5){
   const [cable,lat,leg]=await Promise.all([model('cable'),model('lat-pulldown'),model('leg-press'),mural('cable',8.70,2.5,-30.0,-Math.PI/2,2.7,3.5)]);
   gymAsset(cable,4.9,-29.6,'y',2.30);brandingPlate(4.9,2.10,-29.02,0,1.3);cableStack(3.4,-29.27);contactShadow(4.9,-29.6,3.9,1.9);
   gymAsset(lat,6.85,-31.9,'y',2.10,0,Math.PI/2);contactShadow(6.85,-31.9,2.1,1.5);
   gymAsset(leg,4.85,-33.0,'z',2.40,0,Math.PI/2);contactShadow(4.85,-33,2.75,1.65);
   sign('CONTROL THE REP.',4.7,.64,8.67,3.95,-32.8,'#f2f2f2',null,scene,-Math.PI/2);
  }else if(index===6){
   const [,ropes]=await Promise.all([prepareDies([12,16,24]),model('battle-ropes'),finishes()]);
   const turf=mt('#213b2e',.95,0,{map:texture('#4c6851',.28,'rubber')});box(5.3,.025,4.3,-5.4,.018,-35.2,turf);
   for(let i=0;i<5;i++)box(5.05,.008,.033,-5.4,.035,-37.0+i*.85,whiteLight,scene,false);
   for(const [i,kg] of [12,16,24].entries()){
    const r=.113+i*.017,x=-4.45,z=-35.05-i*.45,y=.04+r*.84
    const body=new T.Mesh(new T.LatheGeometry([[0,-.84],[.54,-.84],[.75,-.69],[.94,-.38],[1,-.12],[1,.1],[.94,.38],[.82,.6],[.59,.79],[.3,.91],[0,.93]].map(([u,v])=>new T.Vector2(r*u,r*v)),64),forge.iron)
    body.position.set(x,y,z);body.castShadow=body.receiveShadow=true;scene.add(body)
    const curve=new T.CatmullRomCurve3([[-.69,.52],[-.9,1.25],[-.72,1.61],[0,1.68],[.72,1.61],[.9,1.25],[.69,.52]].map(([u,v])=>new T.Vector3(x,y+v*r,z+u*r)))
    const handle=new T.Mesh(new T.TubeGeometry(curve,48,.021,16,false),forge.iron)
    handle.castShadow=true;scene.add(handle)
    for(const side of [-1,1])cyl(.023,.023,.037,x,y+1.14*r,z+side*.887*r,red)
    forge.drum(x+r*.94,y,z,r*.58,.023,forge.dark)
    forge.cap(x+r*.94+.012,y,z,r*.56,kg)
    contactShadow(x,z,.64,.48,.033)
   }
   gymAsset(ropes,-6.35,-34.8,'x',3.55,0,Math.PI/2);sign('MOVE WITH PURPOSE.',5.4,.65,-8.67,3.65,-35.1,'#ef2b3e',null,scene,Math.PI/2);
  }else if(index===7){
   mural('boxing',8.70,2.55,-41.2,-Math.PI/2,2.9,3.6);
   box(5.4,.025,4.5,5.3,.015,-41.4,black);
   for(const z of [-40.2,-42.3]){heavyBag(4.6,z)}
   const corner=box(1.85,.10,1.35,7.15,.08,-43.1,red);sign('FORGE FIGHT CLUB',2.8,.50,8.67,3.75,-43.65,'#ededed',null,scene,-Math.PI/2);
  }else if(index===8){
   const [mat,towel]=await Promise.all([model('yoga-mat'),model('towel'),mural('recovery',-8.70,2.48,-45.3,Math.PI/2,2.9,3.6)]);
   for(const x of [-4.2,-5.7,-7.2]){gymAsset(mat,x,-45.6,'z',1.8,0,0);recoveryRoll(x+.21,-46.15);gymAsset(towel,x-.22,-45.2,'x',.30,.025,0);}
   sign('RECOVER WITH INTENT.',4.8,.61,-8.68,3.78,-44.0,'#f0f0f0',null,scene,Math.PI/2);
  }else if(index===9){
   const [plant,bottle]=await Promise.all([model('plant'),model('bottle')]);
   managerOffice(plant,bottle);
  }else if(index===10||index===11){
   // Hours and the trial enquiry are two perspectives of the same office; no duplicate rooms.
  }
  // Yield a frame before merging to avoid a long JS tick during a scroll gesture.
  await pause()
  batchStatic()
  zoneReady[index]=true
  if(perfVisible)console.info('Zone ready',zoneNames[index],Math.round(performance.now()-start),'ms')
  if(Math.abs(litZone-index)<=1){heroSpot.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true}
  dirty=true
 }).catch(e=>{zoneError[index]=true;console.warn('Zone load:',index,e);dirty=true});
 return zonePromises[index];
}
// The three heaviest material families get compiled ahead of their first close-up.
const compiled=new WeakSet()
function warm(group){
 if(!renderer?.compileAsync||compiled.has(group))return
 compiled.add(group)
 const run=()=>{if(ready)renderer.compileAsync(group,cam,scene).catch(()=>{})}
 if('requestIdleCallback' in globalThis)requestIdleCallback(run,{timeout:1200})
 else setTimeout(run,40)
}
const queueZones=ahead(anchors,requestZone)
let surfaceTask
function finishes(){
 return surfaceTask??=retry(()=>forge.finish()).then(()=>{dirty=true}).catch(()=>console.warn('Surface detail unavailable'))
}
async function init(){
 try{
  if(reduced)throw new Error('Reduced motion');
  renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderDpr=baseDpr;renderer.setPixelRatio(renderDpr);renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  await retry(()=>entranceAssets(),30000,1)
  sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true
  heroSpot.shadow.autoUpdate=false;heroSpot.shadow.needsUpdate=true
  try{const studio=new RoomEnvironment();const studioGenerator=new T.PMREMGenerator(renderer);indoorReflection=studioGenerator.fromScene(studio,.055).texture;studio.dispose();studioGenerator.dispose();for(const m of [polishedSteel,charcoal,knurledGrip,forge.longGrip,forge.iron])if(m){m.envMap=indoorReflection;m.envMapIntensity=.82;m.needsUpdate=true;}}catch(e){console.warn('Indoor reflection fallback:',e.message)}
  batchStatic()
  if(renderer.compileAsync)await retry(()=>renderer.compileAsync(scene,cam),3500,1).catch(()=>{})
  loaderProgress(100);note.classList.remove('visible');
  const booking=document.querySelector('a[href="#join"]')
  for(const event of ['focus','pointerenter','pointerdown'])booking?.addEventListener(event,()=>requestZone(9),{once:true,passive:true})
  ready=true;recalcScroll();update();state.progress=0;draw();vp.classList.add('ready');document.body.classList.add('motion-mode');
  setTimeout(()=>{document.body.classList.remove('loading');recalcScroll();update();dirty=true;lastDrawT=-1;draw()},320);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;vp.classList.remove('ready');document.body.classList.add('fallback');document.body.classList.remove('motion-mode');note.textContent='3D unavailable · concept image view';note.classList.add('visible')});
 }catch(e){document.body.classList.add('fallback');document.body.classList.remove('loading');note.textContent=reduced?'Reduced-motion preview':'3D unavailable · concept image view';note.classList.add('visible');console.warn('Prototype renderer:',e.message)}
}
init();
if(!reduced){const lenis=new Lenis({duration:.58,smoothWheel:true,autoRaf:false,anchors:{offset:0}});gsap.ticker.add((t,dt)=>{lenis.raf(t*1000);if(scrollY!==lastY)update();draw(dt)});gsap.ticker.lagSmoothing(0)}
window.addEventListener('scroll',update,{passive:true});
window.addEventListener('resize',()=>{cam.aspect=innerWidth/innerHeight;cam.fov=innerWidth<760?70:52;cam.updateProjectionMatrix();baseDpr=Math.min(devicePixelRatio,innerWidth<760?1:1.25);renderDpr=Math.min(renderDpr,baseDpr);renderer?.setPixelRatio(renderDpr);renderer?.setSize(innerWidth,innerHeight);recalcScroll();update();dirty=true;draw()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){dirty=true;lastDrawT=-1;frameEMA=18;}});
ScrollTrigger.create({start:0,end:'max',onRefresh:()=>{recalcScroll();update()}});recalcScroll();update();

const form=document.querySelector('#enquiry-form'),formResult=document.querySelector('#form-result'),dateInput=document.querySelector('#visit-date');
const dateParts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=(type)=>dateParts.find(p=>p.type===type)?.value;dateInput.min=part('year')+'-'+part('month')+'-'+part('day');
form.addEventListener('submit',e=>{e.preventDefault();const phone=document.querySelector('#contact'),digits=phone.value.replace(/\D/g,'').replace(/^91(?=[6-9]\d{9}$)/,'');if(!/^\+?[0-9\s().-]+$/.test(phone.value.trim())||!(/^[6-9]\d{9}$/.test(digits))||/^(\d)\1{9}$/.test(digits)){phone.setCustomValidity('Enter a valid 10-digit Indian mobile number');phone.reportValidity();return}phone.setCustomValidity('');if(!form.reportValidity())return;formResult.textContent='Enquiry preview ready. This is a concept gym: no appointment has been booked or message sent.';});
document.querySelector('#contact').addEventListener('input',e=>e.target.setCustomValidity(''));

const slotInput=document.querySelector('#slot');
function adjustSundaySlots(){const value=dateInput.value;const day=new Date(value+'T12:00:00').getDay();const sunday=day===0;for(const option of slotInput.options){option.disabled=sunday&&['Afternoon','Evening'].includes(option.value)}if(sunday&&['Afternoon','Evening'].includes(slotInput.value))slotInput.value='Morning';}
dateInput.addEventListener('change',adjustSundaySlots);

const fullName=form.elements.namedItem('name')
fullName.addEventListener('input',()=>{
 fullName.setCustomValidity(/\p{L}/u.test(fullName.value.trim())?'':'Enter your name')
})
form.addEventListener('input',()=>{formResult.textContent=''})
