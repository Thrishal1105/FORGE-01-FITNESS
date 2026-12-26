import * as T from 'three'

// All dimensions in metres. The hinge lines stay fixed to the approved route.
export function buildShell({scene,box,cyl,mt,wall,light,charcoal,black,led,steel,glass,plates,mobile}){
 const trim=mt('#393c3f',.36,.69), enamel=mt('#222527',.52,.48)
 const zinc=mt('#949593',.39,.68), deck=mt('#28292a',.68,.32)
 const fascia=mt('#1e2021',.44,.54), gasket=mt('#0e1011',.91)
 const warm=mt('#fff3df',.26,0,{emissive:0xffdfad,emissiveIntensity:2.3})
 const lens=mt('#fffaf0',.33,0,{emissive:0xfff4dd,emissiveIntensity:1.7})
 const pane=glass.clone();pane.color.set('#6e8689');pane.opacity=.26;pane.envMapIntensity=2.1
 pane.roughness=.105;pane.clearcoat=.5;pane.forceSinglePass=true
 const tile=mt('#74736e',.76,.03)
 const B=(...a)=>box(...a,scene,false)
 const C=(r,h,x,y,z,m,axis='y',n=16)=>{const o=cyl(r,r,h,x,y,z,m,scene,axis,n);o.castShadow=false;return o}
 // Large granite flags with recessed joints, tactile mat and a slotted drain.
 B(30,.045,15,0,-.031,12.5,gasket)
 for(let i=-9;i<9;i++)for(let j=0;j<13;j++)
  B(1.185,.032,.785,i*1.2+.6,-.016,5.4+.8*j,tile)
 B(3.25,.022,1.42,0,.011,5.99,gasket)
 for(let i=-30;i<=30;i++)B(.026,.009,1.39,i*.052,.024,5.99,enamel)
 B(13,.018,.134,0,.009,7.405,trim)
 for(let i=-86;i<=86;i++)B(.042,.005,.107,i*.075,.019,7.405,gasket)
 B(2.88,.04,.24,0,.02,5.15,zinc)
 // Cassette rainscreen with shadow gaps, parapet coping and concealed channels.
 box(22,2.91,.53,0,4.78,4.97,gasket)
 for(let i=-7;i<7;i++){
  B(1.557,2.76,.11,(i+.5)*1.57,4.79,5.269,fascia)
  if(Math.abs(i+.5)>2)for(let j=-5;j<=5;j++)B(.042,2.73,.094,(i+.5)*1.57+j*.137,4.79,5.36,trim)
 }
 box(22.1,.098,.86,0,6.24,5.06,trim)
 B(21.95,.038,.07,0,6.17,5.454,zinc)
 box(12.86,.152,1.48,0,3.43,5.75,enamel)
 B(12.92,.186,.096,0,3.43,6.479,trim)
 B(12.7,.024,.033,0,3.394,6.534,led)
 for(let i=-10;i<=10;i++)B(.598,.033,1.26,i*.604,3.342,5.79,deck)
 for(let i=-4;i<=4;i++){
  C(.113,.029,i*1.37,3.319,5.92,gasket)
  C(.076,.015,i*1.37,3.301,5.92,warm)
  if(i%2===0)light('#ffe1b5',6,i*1.37,3.16,5.92,4)
 }
 const doors=[]
 for(const s of [-1,1]){
  box(4.85,3.42,.7,s*8.57,1.71,4.99,wall)
  for(let i=0;i<5;i++)B(4.73,.013,.035,s*8.57,.65*i+.42,5.345,trim)
  box(.276,3.4,.52,s*6.23,1.7,5.28,trim)
  box(.19,.58,.16,s*7.05,2.18,5.48,enamel)
  for(const dy of [-.29,.29])B(.176,.026,.135,s*7.05,2.18+dy,5.49,warm)
  light('#ffcc92',13,s*7.05,2.45,5.72,3.5)
  for(let j=0;j<4;j++){
   const x=s*(1.42+1.175*j)
   box(.087,3.36,.163,x,1.68,5.11,trim)
   B(.066,3.31,.016,x,1.68,5.201,enamel)
   for(const [y,h] of [[1.385,2.54],[3,.61]])B(1.102,h,.019,x+s*.5875,y,5.104,pane)
   for(const y of [.075,2.67,3.316])B(1.178,.087,.151,x+s*.5875,y,5.114,trim)
   for(const y of [1.06,1.105])B(1.08,.012,.002,x+s*.5875,y,5.119,zinc)
  }
  box(.126,2.66,.21,s*1.43,1.33,5.126,enamel)
  B(.13,2.6,.027,s*1.43,1.33,5.235,zinc)
  B(1.416,.59,.02,s*.71,3,5.104,pane)
  if(s===1)B(.071,.66,.145,0,3,5.103,trim)
  const group=new T.Group();group.position.set(s*1.42,0,5.13);scene.add(group)
  const d=-s*.71
  for(const x of [-s*.053,-s*1.365]){
   box(.087,2.57,.101,x,1.343,0,trim,group)
   box(.016,2.51,.018,x+(x===-s*.053?-s:s)*.047,1.343,.036,gasket,group)
  }
  box(1.36,.102,.11,d,2.58,0,trim,group)
  box(1.36,.173,.11,d,.141,0,trim,group)
  box(1.2,2.32,.025,d,1.38,0,pane,group,false)
  for(const y of [.26,1.35,2.41])cyl(.023,.023,.142,-s*.01,y,.063,steel,group,'y')
  for(const side of [-1,1]){
   for(const y of [.82,1.63])cyl(.021,.021,.116,-s*1.2,y,side*.064,steel,group,'z')
   cyl(.021,.021,1.12,-s*1.2,1.225,side*.118,steel,group)
  }
  doors.push({group,s})
 }
 B(2.92,.104,.19,0,2.68,5.113,trim)
 // Flanged joists supporting profiled metal decking.
 for(let i=-31;i<=31;i++)B(.137,.063,68,i*.28,5.21,-29,deck)
 for(let j=0;j<15;j++){
  const z=3-4*j
  B(17.8,.32,.043,0,5,z,enamel)
  for(const y of [4.826,5.174])B(17.8,.032,.23,0,y,z,trim)
  for(const x of [-5.6,0,5.6]){
   for(const dx of [-1.04,1.04]){
    C(.008,.54,x+dx,4.55,z,trim)
    B(.097,.046,.21,x+dx,4.819,z,zinc)
   }
   B(2.63,.086,.244,x,4.29,z,enamel)
   for(const dz of [-.059,.059])B(2.53,.017,.045,x,4.242,z+dz,lens)
   for(const dx of [-1.29,1.29])B(.084,.11,.25,x+dx,4.27,z,trim)
   light('#fff0dc',23,x,4.16,z,9)
  }
  for(const side of [-1,1]){
   const x=side*3.07
   C(.303,4,x,4.407,z-1.98,zinc,'z',32)
   for(const off of [0,.91,1.82,2.73,3.64])C(.309,.024,x,4.407,z-off,trim,'z',32)
   for(const dx of [-.338,.338])C(.012,.79,x+dx,4.46,z,trim)
   B(.767,.039,.077,x,4.074,z,trim)
   if(j%2===0){
    B(1.18,.18,.375,x,4.108,z-1.62,trim)
    B(1.128,.02,.314,x,4.014,z-1.62,gasket)
    for(let k=-3;k<=3;k++)B(1.12,.037,.015,x,4.002,z-1.62+k*.041,zinc).rotation.x=.41
   }
   B(.45,.028,.072,side*1.64,4.58,z,enamel)
   for(const dx of [-.18,.18])C(.009,.23,side*1.64+dx,4.7,z,trim)
  }
 }
 for(const side of [-1,1]){
  for(const dx of [-.13,0,.13])C(dx===0?.059:.036,60,side*1.64+dx,4.66,-25,dx===0?trim:enamel,'z')
  for(let z=0;z>-54;z-=8){
   B(.4,.68,.39,side*8.47,4.17,z,black)
   C(.131,.042,side*8.25,4.09,z,plates,'x')
   C(.052,.042,side*8.25,4.39,z,trim,'x')
  }
 }
 async function finish(){
  const loader=new T.TextureLoader()
  await Promise.all([[zinc,'mill',5,3],[tile,'granite',2,1],[fascia,'mill',3,6],[enamel,'mill',2,3]].map(async ([m,n,u,v])=>{
   const t=await loader.loadAsync('/textures/'+n+'.webp')
   t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);t.anisotropy=mobile?2:4
   m.bumpMap=m.roughnessMap=t;m.bumpScale=m===tile?.0016:.00037;m.roughness=m===tile?.95:.68;m.needsUpdate=true
  }))
 }
 return {doors,finish}
}
