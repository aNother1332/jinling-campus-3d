import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import dataset from './data.json'
const [boundary,d]=dataset, $=id=>document.getElementById(id), scene=new T.Scene(),cam=new T.PerspectiveCamera(30,1,.65,2400),r=new T.WebGLRenderer({antialias:false,alpha:false,canvas:$('view')})
import {RGBELoader} from 'three/examples/jsm/loaders/RGBELoader.js'
import photos from './materials.json'
const lightDevice=matchMedia('(pointer: coarse)').matches||Math.min(innerWidth,innerHeight)<560||navigator.deviceMemory<=4
let changed=true
const hdr=new RGBELoader().parse(Uint8Array.from(atob(photos.env),v=>v.charCodeAt(0)).buffer)
let env=new T.DataTexture(hdr.data,hdr.width,hdr.height,T.RGBAFormat,T.HalfFloatType)
env.mapping=T.EquirectangularReflectionMapping;env.flipY=true;env.minFilter=env.magFilter=T.LinearFilter;env.needsUpdate=true
scene.environment=env;scene.environmentIntensity=.36
let photo={}
for(let key in photos)if(key!=='env'){
 const map=new T.TextureLoader().load(photos[key],()=>{changed=true})
 map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;map.colorSpace=T.NoColorSpace;photo[key]=map
}
const glassSet=new Set([0x344657,0x536775,0x405365,0x6b7b83,0x384555,0x344454,0x3a4544,0x52636e,0x3b5261,0x405060,0x324956,0x354c54,0x475a60,0x425e68,0x222e38,0x4e575b,0x404b52,0x3b4953])
const grassSet=new Set([0x527d44,0x678b46,0x819556,0x759742,0x557a53])
function surface(mat,style=0,inst=false){
 mat.customProgramCacheKey=()=> 'patina'+style+'-'+inst
 mat.onBeforeCompile=shader=>{
 let names=['concrete_floor_worn_02','grass_ground','asphalt_02','grey_roof_tiles','brick_wall_001']
 names.forEach((k,i)=>shader.uniforms['scan'+i]={value:photo[k]})
 shader.vertexShader='varying vec3 pos3; varying float surf;'+(inst?'attribute float surfaceID;':'')+'\n'+shader.vertexShader.replace('#include <project_vertex>',`
 vec4 place=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 place=instanceMatrix*place;
 #endif
 pos3=(modelMatrix*place).xyz;
 surf=${inst?'surfaceID':style+'.0'};
 #include <project_vertex>`)
 shader.fragmentShader='varying vec3 pos3; varying float surf;uniform sampler2D scan0,scan1,scan2,scan3,scan4;'+'\n'+shader.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 vec3 grad=cross(dFdx(pos3),dFdy(pos3));vec3 norm=abs(normalize(grad));
 vec2 co=norm.y>.55?pos3.xz:(norm.x>norm.z?pos3.zy:pos3.xy);
 vec3 weather=texture2D(scan0,co/16.).rgb;
 float wear=dot(weather,vec3(.3333));
 float grain=dot(texture2D(scan2,co/4.).rgb,vec3(.333));
 float aging=texture2D(scan0,co/vec2(4.,13.)).g;
 float factor=clamp(.86+(wear-.5)*.84+(grain-.35)*.45+(aging-.5)*.36,.45,1.27);
 if(surf<.5){
  diffuseColor.rgb*=factor;
 }else if(surf<1.5){
  float lawn=texture2D(scan1,co/7.).g;
  float broad=texture2D(scan1,co/37.+.41).g;
  diffuseColor.rgb*=clamp(-.07+lawn*1.75+broad*1.06+grain*.41,.33,1.48);
 }else if(surf<2.5){
  diffuseColor.rgb*=clamp(.88+(wear-.5)*.67+(grain-.32)*.84,.54,1.24);
 }else if(surf<3.5){
  vec3 mineral=texture2D(scan3,co/4.3).rgb;
  diffuseColor.rgb*=factor*(.49+dot(mineral,vec3(.43)));
 }else if(surf<4.5){
  vec3 brick=texture2D(scan4,co/2.9).rgb;
  diffuseColor.rgb*=factor*(.56+dot(brick,vec3(.36)));
 }else{
  diffuseColor.rgb*=vec3(.41,.52,.57);
 }
 `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(surf>4.5)roughnessFactor=.136;')
 .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nif(surf>4.5)metalnessFactor=.39;')
 .replace('#include <opaque_fragment>',`
 if(surf>4.5){
 vec3 rd=reflect(normalize(vec3(0.,0.,-1.)),normal);
 vec3 worldDir=inverseTransformDirection(rd,viewMatrix);
 float sky=smoothstep(-.25,.72,worldDir.y);
 outgoingLight+=vec3(.05,.086,.13)*sky*(.55+.45*smoothstep(2.,16.,pos3.y));
 }
 #include <opaque_fragment>`)
 }
}

const chunk=T.ShaderChunk.shadowmap_pars_fragment
const soft=chunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )')
if(soft>=0&&!lightDevice){
 let end=chunk.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )',soft)
 T.ShaderChunk.shadowmap_pars_fragment=chunk.slice(0,soft)+`
 #elif defined( SHADOWMAP_TYPE_PCF_SOFT )
 vec2 texel=1.0/shadowMapSize;
 float theta=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec2 disk=vec2(cos(theta),sin(theta));
 mat2 swirl=mat2(-.737368,.67549,-.67549,-.737368);
 float penumbra=0.;
 for(int j=0;j<5;j++){
   float caster=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+disk*texel*2.4));
   penumbra+=clamp((shadowCoord.z-caster)*560.-.5,0.,22.);
   disk=swirl*disk;
 }
 float spread=1.15+penumbra*.068*shadowMapSize.x/4096.;
 shadow=0.;
 for(int j=0;j<20;j++){
   shadow+=texture2DCompare(shadowMap,shadowCoord.xy+disk*texel*spread*sqrt((float(j)+.5)/20.),shadowCoord.z);
   disk=swirl*disk;
 }
 shadow*=.05;
 `+chunk.slice(end)
}
r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.shadowMap.autoUpdate=false;r.shadowMap.needsUpdate=true
const ctl=new OrbitControls(cam,r.domElement),V=T.Vector3
ctl.maxPolarAngle=1.39;ctl.minPolarAngle=.001;ctl.screenSpacePanning=false
scene.add(new T.HemisphereLight(0xdbe7ff,0xd1c5ad,.94))
let sun=new T.DirectionalLight(0xffedd0,3.37)
sun.position.set(-503,207,60);sun.target.position.set(-305,0,-43);scene.add(sun,sun.target);sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-187,right:187,top:185,bottom:-185,near:40,far:600});sun.shadow.mapSize.set(lightDevice?2048:4096,lightDevice?2048:4096);sun.shadow.normalBias=.086;sun.shadow.bias=-.000078
let seed=1888,rand=()=>((seed=seed*16807%2147483647)/2147483647),pi=Math.PI
const mats={},material=c=>mats[c]??=new T.MeshStandardMaterial({color:c,roughness:.88,side:T.DoubleSide})
function mesh(g,c,y=0,id=-1){
 let o=new T.Mesh(g,typeof c=='object'?c:material(c));o.position.y=y;o.userData.id=id;o.receiveShadow=true;o.castShadow=y>.4;scene.add(o);return o
}
function poly(p,y,c,h=0,id=-1){
 const s=new T.Shape(p.map(([x,z])=>new T.Vector2(x,-z)))
 let g=h?new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false}):new T.ShapeGeometry(s)
 const o=mesh(g.rotateX(-pi/2),c,y,id);o.castShadow=h>0;return o
}
let batches=[[],[],[]],owner=-1
function box(x,y,z,w,h,l,c,a=0,k=0){
 const q=new T.Object3D();q.position.set(x,y,z);q.scale.set(w,h,l);q.rotation.y=-a;q.updateMatrix()
 batches[k].push([q.matrix,c,owner])
}
const ball=(x,y,z,w,h,l,c)=>box(x,y,z,w,h,l,c,rand()*6,1)
function path(p,w,c,y=.073,h=.05){
 for(let i=1;i<p.length;i++){
 let [x,z]=p[i-1],[u,v]=p[i],a=Math.atan2(v-z,u-x)
 box((x+u)/2,y,(v+z)/2,Math.hypot(u-x,v-z)+w*.16,h,w,c,a)
 }
}
function ring(x,z,rad,w,c,y=.24,start=0,end=pi*2){
 path(Array.from({length:49},(_,i)=>[x+rad*Math.cos(start+(end-start)*i/48),z+rad*Math.sin(start+(end-start)*i/48)]),w,c,y,.024)
}
const center=p=>[0,1].map(i=>{let a=p.map(q=>q[i]);return (Math.max(...a)+Math.min(...a))/2})
function inside(x,z,p){
 let b=false
 for(let j=p.length-1,i=0;i<p.length;j=i++){
 const [u,v]=p[i],[a,bz]=p[j];if((v>z)!=(bz>z)&&x<(a-u)*(z-v)/(bz-v)+u)b=!b
 }return b
}
poly(boundary,-6.2,0x625e56,5.7);poly(boundary,-.51,0xe4dcc8,.52)
path(boundary.slice(0,17),.55,0xada797,.62,1.15);path([[-163.5,-59.32],...boundary.slice(18)],.55,0xada797,.62,1.15)
path([boundary[16],[-161.54,-48.25]],.55,0xada797,.62,1.15)
const roof=0x54636b, white=0xd9d9ce,glass=0x425e68
function paint(n,fn){
 let cv=document.createElement('canvas');cv.width=cv.height=n;let ctx=cv.getContext('2d');fn(ctx,n)
 let t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t
}
function pattern(kind,size){
 const map=paint(512,(ctx,N)=>{
 ctx.fillStyle='#b1aea7';ctx.fillRect(0,0,N,N)
 let w=kind===1?32:kind===2?16:64,h=kind===1?12.8:kind===2?32:64
 for(let j=0;j<N/h;j++)for(let i=-1;i<N/w;i++){
 let v=kind===2?187+rand()*50:216+rand()*37
 ctx.fillStyle='rgb('+v+','+v+','+v+')';ctx.fillRect((i+j%2*.5)*w,j*h,w-1,h-1)
 if(kind===2){ctx.fillStyle='#0003';ctx.fillRect((i+j%2*.5)*w,j*h,w,3)}
 }
 const data=ctx.getImageData(0,0,N,N)
 for(let i=0;i<data.data.length;i+=4){let v=rand()*37-18;for(let k=0;k<3;k++)data.data[i+k]+=v}ctx.putImageData(data,0,0)
 });map.repeat.set(1/size,1/size);return map
}
const bricks=pattern(1,4.4),tiles=pattern(2,5),stone=pattern(3,5.6)
function texture(o,map){
 o.material=o.material.clone();o.material.map=map;o.material.bumpMap=map;o.material.bumpScale=.13
 let g=o.geometry,p=g.attributes.position,n=g.attributes.normal,uv=[]
 for(let i=0;i<p.count;i++){
 let side=Math.abs(n.getX(i))>.7
 uv.push(side?p.getZ(i):p.getX(i),Math.abs(n.getY(i))>.6?p.getZ(i):p.getY(i))
 }
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return o
}
const oldSeed=seed;const foliage=paint(384,(ctx,N)=>{
 for(let i=0;i<5700;i++){
 let a=rand()*pi*2,r=Math.sqrt(rand())*185,x=192+Math.cos(a)*r,y=192+Math.sin(a)*r
 if(r>85+Math.sin(a*7)*26+Math.cos(a*13)*19+rand()*81)continue
 let v=119+rand()*138+(195-y)*.24;ctx.fillStyle='rgb('+v+','+v+','+v+')'
 ctx.beginPath();ctx.ellipse(x,y,2.2+rand()*6,1.5+rand()*3.5,rand()*pi,0,2*pi);ctx.fill()
 }
})
seed=oldSeed;const leafmat=new T.MeshStandardMaterial({map:foliage,alphaTest:.285,side:T.DoubleSide,roughness:.92})
leafmat.onBeforeCompile=s=>{
 s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
 #include <normal_fragment_begin>
 vec3 up=mat3(viewMatrix)*vec3(0.,1.,0.);
 vec2 offset=(vMapUv-.5)*1.75;
 normal=normalize(normal*.23+up*.7+vec3(offset,.48));
 `)
}
let leaves=[],shade=[]
function spray(x,y,z,w,h,c){
 if(y<8&&x>-336&&x<-319&&z>-23.9&&z<-12){rand();rand();rand();return}
 let q=new T.Object3D();q.position.set(x,y,z);q.rotation.order='YXZ';q.rotation.set(-rand()*1.4,rand()*6.28,rand()*.7);q.scale.set(w,h,1);q.updateMatrix();leaves.push([q.matrix,c])
}
function branch(a,b,w,c){
 let u=new V(...a),v=new V(...b),q=new T.Object3D()
 q.position.lerpVectors(u,v,.5);q.scale.set(w,u.distanceTo(v),w);q.quaternion.setFromUnitVectors(new V(0,1,0),v.sub(u).normalize());q.updateMatrix();batches[2].push([q.matrix,c,owner])
}
// Ground plans for every tree source, including the buildings absent from OSM.
const plot=(x1,z1,x2,z2)=>[[x1,z1],[x2,z1],[x2,z2],[x1,z2]]
const exclusion=d.filter(([tags])=>tags.building).map(([,p])=>p)
exclusion.push(
 Array.from({length:48},(_,i)=>[-426+19.9*Math.cos(i*pi/24),10+28*Math.sin(i*pi/24)]),
 [[-439,-29],[-435,-57],[-417,-57],[-417,-68],[-391,-68],[-391,-27],[-417,-27],[-417,-20],[-438,-20]],
 plot(-438,-94,-410,-76),plot(-438,-117,-410,-99),
 plot(-336,-22,-319,-14),plot(-312,-26,-304,-17),plot(-292,-116,-286,-56),
 plot(-245,-17,-200,-14),plot(-261,-28,-238,-17),plot(-278,-31,-234,-27),
 plot(-267,36,-245,55))
const plots=exclusion.map(p=>{
 let xx=p.map(v=>v[0]),zz=p.map(v=>v[1])
 return {p,l:Math.min(...xx),r:Math.max(...xx),t:Math.min(...zz),b:Math.max(...zz)}
})
function clearance(x,z){
 if(!inside(x,z,boundary))return 0
 let best=12
 for(const {p,l,r,t,b} of plots){
  if(x<l-best||x>r+best||z<t-best||z>b+best)continue
  if(inside(x,z,p))return 0
  for(let i=0;i<p.length;i++){
   let [a,c]=p[i],[u,v]=p[(i+1)%p.length],dx=u-a,dz=v-c
   let t=T.MathUtils.clamp(((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz||1),0,1)
   best=Math.min(best,Math.hypot(x-a-t*dx,z-c-t*dz))
  }
 }
 return best
}
const trunks=[]
function planting(x,z,h,narrow){
 let gap=clearance(x,z)
 if(gap<1.32||trunks.some(p=>(p.x-x)**2+(p.z-z)**2<4.84))return
 const w=Math.min(1,(gap-.19)/(h*(narrow?.25:.643)))
 if(w<.29)return
 trunks.push({x,z,gap,h,narrow,w})
 return w
}

function tree(x,z,h){
 if(x>-199&&x<-159&&z<-58&&z>-66)return
 if(x>-336.7&&x<-318.7&&z<-23&&z>-30)z=-29.5
 if(x>-336&&x<-319&&z<-13&&z>-23.15)return
 const width=planting(x,z,h,false);if(!width)return
 let s=(.73+rand()*.45)*width,t=rand(),c=t<.027?0xb99039:t<.044?0x8d5034:[0x5b7235,0x556e33,0x385a3b,0x789141,0x375234,0x879337,0x638042][Math.floor(rand()*7)]
 shade.push([x,z,h*.59])
 branch([x,.1,z],[x,h*.73,z],h*.026,0x69533e)
 for(let j=0;j<9;j++){
 let a=j*2.4,h1=(.53+j*.049)*h,r=(.27-j*.021)*h*s,b=x+Math.cos(a)*r,f=z+Math.sin(a)*r
 branch([x,h1*.54,z],[b,h1,f],h*.012,0x675640)
 let sz=(.32+rand()*.13)*h*s
 ball(b,h1,f,sz*.243,sz*.224,sz*.236,new T.Color(c).multiplyScalar(.59))
 for(let k=0;k<8;k++){
  const u=b+sz*(rand()-.5)*.52,y=h1+sz*(rand()-.5)*.55,v=f+sz*(rand()-.5)*.52,col=new T.Color(c).multiplyScalar(.85+j*.067+rand()*.39)
  if(lightDevice&&k>=5){rand();rand();rand();continue}
  spray(u,y,v,sz*1.29,sz*1.3,col)
 }
 }
}
function shrubs(x,z,r,h,c){
 const gap=clearance(x,z);if(gap<.45)return;r=Math.min(r,gap*.6)
 ball(x,h*.56,z,r,h*.55,r,c);shade.push([x,z,r*1.7])
 for(let k=0;k<12;k++)spray(x+Math.sin(k*2.4)*r*.78,h*(.5+rand()*.43),z+Math.cos(k*2.4)*r*.78,r*1.6,h*1.16,c)
}
function arch(x,y,z,w,r,thick,depth,c){
 for(let j=0;j<20;j++){
 let a=j*pi/20,b=a+pi/20
 let u=x+w/2*Math.cos(a),v=x+w/2*Math.cos(b),m=y+r*Math.sin(a),n=y+r*Math.sin(b)
 let q=new T.Object3D();q.position.set((u+v)/2,(m+n)/2,z);q.rotation.z=Math.atan2(n-m,v-u);q.scale.set(Math.hypot(u-v,m-n)*1.08,thick,depth);q.updateMatrix();batches[0].push([q.matrix,c,owner])
 }
}
function panes(x,y,z,w,h){
 box(x,y,z,w,h,.08,0x344454)
 for(let j=-2;j<=2;j++)box(x+j*w/4,y,z+.06,.042,h,.057,0xe4ddd0)
 for(let j=-2;j<=2;j++)box(x,y+j*h/5,z+.07,w,.036,.06,0xe4ddd0)
 arch(x,y+h/2,z,w+.25,.23,.18,.26,0xc88c48)
}
function lintel(x,y,z,w,r,h,dep,c){
 let s=new T.Shape()
 s.moveTo(-w/2,h);s.lineTo(w/2,h);s.lineTo(w/2,0);s.absellipse(0,0,w/2,r,0,pi,false,0);s.closePath()
 let g=new T.ExtrudeGeometry(s,{depth:dep,bevelEnabled:false})
 let o=mesh(g,c,y,owner);o.position.set(x,y,z);o.castShadow=true
}
function tower(){
 let x=-308.35,z=-25.3
 hip(-307.5,-33,21,16,9.58,4.6)
 for(let j=0;j<3;j++)box(-307.5,9.37+j*.13,-33,20.1+j*.5,.15,15+j*.42,[0xbe9252,0xe0bc7c,0x524b3a][j])
 for(let xx of [-313,-302.6]){
 box(xx,10.69,-28.6,3.15,2.32,3.4,0xe7d5b5)
 for(let dx of [-.73,.73]){box(xx+dx,10.74,-26.86,1.13,1.67,.1,glass);for(let j=-1;j<2;j++)box(xx+dx,10.72+j*.42,-26.78,1.15,.047,.08,white)}
 hip(xx,-28.5,4,4,11.88,.83);box(xx,11.78,-28.5,3.8,.2,3.86,0xdabd93)
 }
 for(let xx of [-315.4,-311.9,-304.7,-300.2])for(let yy of [2.68,7.18])panes(xx,yy,-25.64,1.36,2.42)
 texture(poly([[x-2,z-2.35],[x+2,z-2.35],[x+2,z+2.35],[x-2,z+2.35]],.14,0xd2bf9e,15,21),bricks)
 for(let y of [4.8,9.46,14.7,15.2,17.88])box(x,y,z,4.38,.19,4.99,0xe1c491)
 for(let y of [7,12])panes(x,y,-22.89,1.62,2.73)
 for(let dx of [-1.74,1.74])for(let dz of [-2,2])box(x+dx,16.58,z+dz,.55,2.6,.55,0xe4c9a0)
 for(let dz of [-2.27,1.75]){
 lintel(x,17,z+dz,3,.41,.78,.54,0xe4c9a0)
 for(let y of [15.7,16.35])box(x,y,z+dz+.27,3,.09,.1,0x795030)
 }
 let bell=mesh(new T.LatheGeometry([[.01,.7],[.32,.56],[.51,.3],[.56,-.34],[.79,-.59],[.81,-.69],[.65,-.69],[.4,-.31],[.02,.45]].map(a=>new T.Vector2(...a)),32),0x433628,16.28,21);bell.position.set(x,16.28,z)
 box(x,17.3,z,.17,.97,.17,0x473b32);box(x,17.86,z,5.55,.21,5.75,0xd4b786)
 hip(x,z,5.9,6,17.99,1.17);branch([x,19,z],[x,21.9,z],.036,0x60584e)
 box(x,2.13,-22.87,2.45,3.91,.18,0x382a22);box(x,4.58,-21.8,5.7,.32,3.35,0xc4a682)
 hip(x,-21.8,5.86,3.7,4.78,.61)
 for(let dx of [-1.84,1.84]){
 box(x+dx,2.46,-20.68,.88,3.89,.83,0xc0ae8f)
 for(let y of [.91,3.11,3.29])box(x+dx,y,-20.68,1,.15,1,0xd2bc92)
 }
 lintel(x,3.14,-21.1,2.97,.99,1.31,.85,0xb7a387);arch(x,3.13,-20.23,2.96,.98,.19,.16,0xd5bd96)
 for(let j=0;j<6;j++)box(x,.18+.075*j,-18.6-.45*j,3.46,.15*j+.1,.5,0xd3c4aa)
 for(let side of [-1,1]){
 for(let j=0;j<14;j++)shrubs(x+side*(2.65+j*.53),-20.6+rand()*.6,.68,.7+rand()*.58,0x526b2c)
 for(let j=0;j<3;j++)shrubs(x+side*(4+j*2.2),-23,.96,2+rand()*1.2,0x425e27)
 }
}

// Window groups, dormers and entrance on the science building.
function windowGroup(x,y,z,w,h,a,panes=4,frame=0xe4e2d7){
 const piece=(u,v,b,l,d,c)=>box(x+Math.cos(a)*u,y+v,z+Math.sin(a)*u,b,l,d,c,a)
 piece(0,0,w+.21,h+.2,.16,frame)
 piece(0,0,w,h,.22,0x405365)
 for(let i=1;i<panes;i++)piece((i/panes-.5)*w,0,.045,h,.29,frame)
 piece(0,h*.235,w,.059,.29,frame)
 piece(0,-h*.51,w+.34,.11,.45,frame)
}
function science(){
 const angle=.034
 for(let i=0;i<12;i++){
  let u=-388.7+4.12*i,v=-28.1+(u+390.8)*.034
  for(let f=0;f<5;f++){
   if(f===0&&i>=5&&i<=6)continue
   windowGroup(u,2.45+4*f,v,3.05,1.92,angle,5)
  }
  if(i<11)box(u+2.06,10.5,v+.13,.22,19.96,.32,0xbbad97,angle)
 }
 for(let j=0;j<5;j++){
  box(-366,1+j*4,-27.08,49.6,.18,.38,0x9d6349,angle)
  box(-366,.78+j*4,-27.08,49.6,.092,.42,0xe2d5bc,angle)
 }
 for(let j=-3;j<=3;j++)box(-366+j*.98,1.94,-27.03,.94,3.42,.31,0x354c54,angle)
 for(let dx of [-4.05,4.05])box(-366+dx,2.22,-25.76,.42,4.27,.42,white)
 box(-366,4.31,-25.82,9.39,.26,3.89,0x6a7c82,angle)
 for(let j=0;j<3;j++)box(-366,.22+j*.082,-23.84-j*.44,8.91,.19+j*.16,.48,0xb5b1ab,angle)
 for(let i=-1;i<=1;i++){
  let x=-366+i*13,z=-28.19+i*.44
  box(x,21.6,z-1.52,3.22,2.14,3.79,0xb9ac93,angle)
  windowGroup(x,21.57,z+.43,2.85,1.42,angle,5)
  let shape=new T.Shape([new T.Vector2(-2,0),new T.Vector2(0,1.56),new T.Vector2(2,0)])
  let g=new T.ExtrudeGeometry(shape,{depth:4.55,bevelEnabled:false})
  let end=mesh(g,0xd4c8af,22.49,13);end.position.set(x,22.49,z-3.74)
  for(let side of [-1,1]){
   let o=mesh(new T.BoxGeometry(2.87,.18,4.94),0x585e60,23.29,13)
   o.position.set(x+side*1.06,23.29,z-1.5);o.rotation.z=-side*.66
   branch([x,24.17,z+1],[x+side*2.19,22.48,z+1],.085,white)
  }
 }
 // East-facing bay and paired corner piers.
 for(let f=0;f<5;f++){
  windowGroup(-338.04,2.46+4*f,-46.72,7.9,2.28,pi/2,10)
  box(-337.95,1.04+4*f,-46.72,.49,.34,10.2,0xaa6c50)
 }
 for(let z of [-51.42,-42.24])box(-337.82,10.29,z,.56,20.19,.61,0xe0d6c3)
}
function schoolWing(id){
 const jian=id===19,h=jian?19:15.2,n=jian?5:4
 // Open galleries facing the sports grounds.
 const left=jian?-244.8:-278.1,right=jian?-226:-249
 const z=jian?-.56:-30.14,w=right-left,m=(left+right)*.5
 let bays=jian?4:6
 for(let k=0;k<n;k++){
  let y=.32+k*3.8
  box(m,y,z+1.03,w+.08,.32,2.82,0xe2dbcb)
  box(m,y+.18,z+2.39,w,.24,.25,0xf7f2e7)
  for(let j=0;j<bays;j++){
   let x=left+w*(j+.5)/bays
   windowGroup(x,y+1.96,z+.06,w/bays-.87,1.95,0,5)
   box(x,y+.64,z+2.3,w/bays,.65,.21,0xc2b5a5)
   box(x,y+1.13,z+2.3,w/bays,.09,.15,0xeae9e0)
  }
  for(let j=0;j<=bays;j++)box(left+w*j/bays,y+1.99,z+2.21,.38,3.84,.43,0xede8de)
 }
 box(m,h+.33,z+1,w+.4,.35,3.1,white)
 if(jian){
  // Projecting curved stair landings on the north elevation.
  for(let x of [-220.65,-235.21]){
   for(let k=0;k<5;k++){
    const y=.22+k*3.8
    for(let j=0;j<16;j++){
     let a=(j+.5)*pi/16
     let u=x+Math.cos(a)*3.37,v=-15.92-Math.sin(a)*2.05
     let turn=Math.atan2(-2.05*Math.cos(a),-3.37*Math.sin(a))
     box(u,y+1.92,v,.76,3.69,.14,0x354c54,turn)
     box(u,y+1.91,v,.07,3.8,.21,0x9cabae,turn)
     for(let dy of [.53,3.44])box(u,y+dy,v,.78,.88,.41,0xe3dac8,turn)
    }
   }
   for(let sign of [-1,1])box(x+sign*3.47,9.69,-15.86,.61,19.1,1.34,white)
   box(x,19.45,-16.01,7.54,.38,4.64,0xc9c1b2)
  }
  for(let y of [1.34,5.14,8.94,12.74,16.54]){
   box(-221,y+.53,6.03,6.7,2.19,.52,0x354c54)
   for(let j=-3;j<=3;j++)box(-221+j*.9,y+.54,6.33,.07,2.21,.1,white)
   box(-221,y-.53,6.22,7,.57,.48,white)
  }
  for(let j=0;j<5;j++)box(-210, .17+j*.089,-19.8+j*.47,8,.18+j*.17,.5,0xb5afa5)
  box(-210,4.29,-16.46,8.66,.25,4.42,0xbfae92)
  for(let j=-3;j<=3;j++)box(-210+j,2.29,-14.61,.96,3.74,.7,0x324956)
  for(let j of [-1,1])box(-210+j*3.87,2.25,-18.12,.46,4.12,.46,white)
 }else{
  // The blank central panel and vertical glazing face the school motto garden.
  box(-235.34,8.04,-39,1,14.96,8.64,0xd8cdbc)
  for(let s of [-1,1]){
   box(-234.83,8.03,-39+s*4.12,.53,15.03,.53,0xf1efe7)
   for(let k=0;k<4;k++)windowGroup(-235.22,2.33+3.8*k,-39+s*6.46,3.33,2.67,pi/2,4)
  }
  for(let k=0;k<=4;k++)box(-235.33,.46+3.8*k,-39,1.51,.34,17.88,0xe3ded4)
  box(-234.11,4.27,-38.95,4.82,.31,8.89,0xb2aca2)
  for(let s of [-1,1])box(-232.41,2.21,-39+s*3.82,.47,4.13,.47,white)
  box(-234.74,2.08,-39,.29,3.59,6.04,0x324956)
  for(let j=-2;j<=2;j++)box(-234.48,2.08,-39+j*1.1,.22,3.66,.088,white)
 }
}
function forecourt(){
 // Extend the base only to the outer curb along Zhongshan Road.
 let curb=[[-170.9,25.2],[-159.8,-58.9],[-170.2,-60.12],[-169.4,-66.4],[-152.3,-64.2],[-164.2,26.08]]
 poly(curb,-6.2,0x625e56,5.71)
 texture(poly(curb,-.50,0xbab8af,.58),stone)
 path([curb[4],curb[5]],.34,0xd3d0c8,.12,.23)
 path([[-156,-58.4],[-167.1,25.7]],.45,0xc4ad77,.099,.043)
 for(let i=0;i<42;i++){
  let start=-159.8-i*.264,z=-58.9+i*2
  box(start+3.36,.093,z+.44,6.66,.024,.025,0x888782,.131)
  if(i%4===0&&i>=4){
   box(start+5.7,.46,z+.75,.21,.85,.21,0x424747,0,2)
   box(start+5.7,.73,z+.75,.23,.068,.23,0xe9dbbc,0,2)
  }
 }
 for(let z of [-45,-31,-16,-1,14]){
  let x=-155-(z+59)*.132
  box(x,.106,z,1.79,.085,1.83,0x554f40,.13)
  branch([x,.12,z],[x,4.6,z],.06,0x484743)
  box(x,4.65,z,.32,.59,.32,0xe5deb5)
  box(x,5.01,z,.53,.11,.53,0x43423d)
 }
 for(const side of [-1,1]){
 const sign=paint(512,(ctx,N)=>{
  ctx.fillStyle='#681d16';ctx.fillRect(0,0,N,N)
  ctx.fillStyle='#edcf83';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.scale(4,1);ctx.font='bold 92px KaiTi, STKaiti, serif'
  let letters=Array.from(side<0?'金陵中学':'南京市金陵中学')
  if(side>0)ctx.font='bold 57px KaiTi, STKaiti, serif'
  letters.forEach((letter,i)=>ctx.fillText(letter,64,13+(i+.5)*486/letters.length))
 })
 const plate=mesh(new T.PlaneGeometry(.76,3.31),new T.MeshStandardMaterial({map:sign}),2.42,45)
 plate.rotation.y=pi/2-.12;plate.position.set(-161.23-side*.49,2.42,-54.49+side*4)
 }
 for(let s of [-1,1]){
  let x=-162.16-s*.49,z=-54.6+s*4
  for(let k=0;k<3;k++)box(x,4.77+.17*k,z,1.9+.18*k,.15,1.9+.18*k,0xd8c8a7,.12)
  for(let a of [-1,1])box(x+.75,2.66,z+a*.653,.16,3.94,.16,0xe6d9b3,.12)
  for(let h of [.25,2.98])box(x-.25*s,h,z+2.13*s,.105,.13,2.76,0x282928,.12)
  box(x-.43*s,1.74,z+3.52*s,.5,3.36,.45,0xe0dbc6,.12)
  for(let j=0;j<11;j++){
   let v=z+s*(.9+j*.24)
   box(x-.12*(v-z),1.86,v,.064,3.16,.067,0x282928)
  }
 }
 // Entrance walk and guardhouse canopy.
 for(let i=0;i<36;i++){
  let x=-162-i*1.8,z=-53.94-Math.min(i*.172,2.4)
  box(x,.122,z,.024,.025,5.55,0x878480)
  if(i%2===0)for(let s of [-1,1])box(x,.139,z+s*2.77,3.6,.118,.17,0xdad6c9,.035)
 }
 box(-167.2,3.95,-45.03,8.66,.28,9.08,0x5c666a,.13)
 for(let j=0;j<6;j++){
  box(-161.86-j*.119,2.17,-48.7+j*.945,.12,1.58,.85,0x354c54,.125)
  box(-161.78-j*.119,2.51,-48.7+j*.945,.085,.05,.90,white,.125)
  box(-161.78-j*.119,1.33,-48.7+j*.945,.19,.10,.95,white,.125)
 }
 for(let i=0;i<7;i++){
  let u=-166.75-i*4.95
  box(u,1.49,-59.94-i*.55,4.96,2.86,.46,0xe5dfcd,.11)
  box(u,2.98,-59.94-i*.55,5.06,.18,.64,0x52595d,.11)
 }
 for(let j=0;j<7;j++)ball(-164.88-j*.7,.73,-62.65,.86,.78,.88,0x638042)
 for(let j=0;j<9;j++){
  let x=-175-j*6.66
  tree(x,-50.49,11.1+rand()*2)
  tree(x,x>-199?-57.95:-60.36,10.33+rand()*2)
 }
}

function gate(){
 let x=-162.16,z=-54.6
 for(let s of [-1,1]){
 let u=x-s*.49,v=z+s*4
 for(let [y,w,h,c] of [[.39,1.85,.71,0x51463b],[2.6,1.55,4,0xe0d2b1],[4.58,1.89,.21,0xffedcb],[4.84,1.63,.32,0xdbc7a9],[5.1,1.99,.2,0xf2deb8]]){
 box(u,y,v,w,h,w,c,.12)
 }
 box(u+.79,2.4,v+.09,.1,3.37,.78,0x70271c,.12);box(u+.91,4.17,v+.1,.26,.45,.25,0x332e29)
 for(let k=0;k<4;k++)box(u+.83,4.81,v-.39+k*.28,.063,.26,.065,0xb5a783)
 for(let k of [-1,1]){box(u+.86,2.37,v+.09+k*.41,.09,3.46,.035,0xe4b672,.12);box(u+.86,2.37+k*1.7,v+.09,.09,.037,.87,0xe4b672,.12)}
 for(let j=0;j<14;j++){
  let step=j*.234,h=2.92+.83*step/3.1
  box(u-step,h/2+.17,v-.87*s,.058,h,.055,0x292d2c)
  box(u-step,h+.21,v-.87*s,.065,.14,.065,0x292d2c,0,2)
 }
 for(let y of [.27,.49,2.74])box(u-1.54,y,v-.87*s,3.2,.108,.082,0x292d2c)
 branch([u,3.08,v-.87*s],[u-3.07,3.92,v-.87*s],.06,0x262924)
 }
 for(let j=0;j<4;j++)for(let s of [-1,1]){
 let u=x-2-j*8,v=z+3.22*s-j*.29
 box(u,1.77,v,.13,3.55,.13,0x353733);box(u,3.68,v,.35,.56,.35,0xede4c6);box(u,4,v,.52,.17,.52,0x333530)
 }
 forecourt()
}

texture(poly(boundary,.016,0xc1bdb2),stone)
for(let [i,[t,p]] of d.entries()){
 if([4,6,66,159].includes(i))continue
 if(i===18)continue
 if(t.highway)path(i===15?p.slice(2):p,t.highway=='service'?4.4:1.5,t.highway=='service'?0xbab8ae:0xf8edda,t.highway=='service'?.045:.078)
 if(t.landuse=='grass'||i===44)poly(p,.12,i===44?0x759742:0x819556,0,i===44?59:-1)
 if(t.natural=='water')poly(p,.14,0x48827a,0,i)
 if(i===59)poly(p,.032,0xeadbc6,0,i)
}

// Hui Zhi residence. The bowed outline on the map is the approach stair.
function residence(){
 const x=-369.7,wall=-87,cream=0xe8dec9,rail=0xe7e4d9
 const shell=[[-386.3,wall],[-351.9,wall],[-351.9,-102],[-371,-102],[-371,-103.6],[-386.3,-103.6]]
 texture(poly(shell,.13,0xb9a597,20,11),bricks)
 texture(poly(shell,20.13,0x90897c,.13,11),stone)
 path([...shell,shell[0]],.29,cream,20.46,.51)
 function bay(u,v,a,y,w,h){
  function unit(dx,dy,b,H,L,c){
   box(u+Math.cos(a)*dx,y+dy,v+Math.sin(a)*dx,b,H,L,c,a)
  }
  unit(0,0,w+.15,h+.16,.14,cream)
  unit(0,0,w,h,.2,0x405365)
  for(let k=1;k<4;k++)unit(w*(k/4-.5),0,.053,h,.27,cream)
  unit(0,h*.23,w,.05,.26,cream)
  unit(0,-h*.5,w+.27,.1,.4,cream)
 }
 for(let k=0;k<6;k++){
  let y=.22+k*3.33
  box(x,y,-87,34.6,.19,.47,k===0?0x766f62:0xa67860)
  for(let j=-4;j<=4;j++){
   if(j===0&&k<2)continue
   bay(x+3.54*j,wall,0,y+1.75,2.63,1.53)
   if(k>1&&j%2&&j<4){
    let m=x+3.54*j+1.14
    box(m,y+.65,-86.68,.85,.61,.59,0xc8c1ad)
    for(let z=0;z<5;z++)box(m,y+.46+z*.092,-86.37,.71,.03,.04,0x787468)
   }
  }
  for(let s of [-1,1]){
   let xx=s>0?-351.9:-386.3
   box(xx,y,-94.5,.23,.16,15.2,0xa0644a)
   for(let j=0;j<2;j++)bay(xx,-93.4-j*2.46,pi/2,y+1.78,1.22,1.19)
  }
  for(let j=0;j<9;j++)bay(-384+j*3.7,j<4?-103.6:-102,0,y+1.76,2.5,1.53)
 }
 for(let dx of [-14.32,14.32]){
  box(x+dx,11.27,-86.55,3.49,17.65,1.25,0xab9b8e)
  for(let j=1;j<6;j++)bay(x+dx,-85.91,0,.22+j*3.33+1.75,2.21,1.4)
 }
 for(let j=-3;j<=3;j++)box(x+j*3.54+1.74,11.9,-86.84,.107,16.4,.39,cream)
 for(let y of [1.53,4.78]){
  box(x,y,-86.91,2.98,2.62,.29,0x282c31)
  for(let dx of [-1.39,0,1.39])box(x+dx,y,-86.7,.072,2.65,.11,cream)
 }
 box(x,3.46,-85.29,3.99,.35,4,0xc8beb0)
 for(let s of [-1,1]){
  box(x+1.81*s,3.15,-84.93,.32,6.21,.49,0xa59884)
  box(x+s*2.02,4.74,-85.38,.24,2.46,2.68,0xb1a48f)
 }
 box(x,6.26,-85.38,5.24,.76,3.24,0xd8cdb7)
 hip(x,-85.38,5.69,3.63,6.65,.57)
 for(let sign of [-1,1]){
  const step=(k,side=0)=>[x+sign*(1.95+7.93*k),3.64-3.49*k,-84.39+1.37*k*k+side*.87]
  for(let j=0;j<21;j++){
   let t=j/21,a=step(t),b=step((j+1)/21)
   box((a[0]+b[0])/2,a[1]-.147,(a[2]+b[2])/2,.415,.294,1.86,0xc9bcab,sign*Math.atan(.345*t))
   for(let side of [-1,1]){
    let u=step(t,side),v=step((j+1)/21,side)
    const top=q=>[q[0],q[1]+.93,q[2]]
    branch(u,top(u),.047,rail);branch(top(u),top(v),.063,rail)
    branch([u[0],u[1]-.19,u[2]],[v[0],v[1]-.19,v[2]],.15,cream)
   }
  }
  for(let j of [.18,.47,.73]){
   let [u,h,v]=step(j);box(u,h/2,v,.33,h-.1,1.62,0x9b9285)
  }
 }
 for(let j=-6;j<=6;j++)box(x+j*.298,4.1,-83.32,.048,.93,.05,rail)
 box(x,4.58,-83.32,3.91,.07,.08,rail)
 // Roof plant and collectors visible at 00:38 and 01:42–01:44.
 for(let [u,v,w,l,a] of [[x,-87,35.8,2.4,0],[x,-102,35.8,2,0],[-386,-94.5,16,2,pi/2],[-352,-94.5,16,2,pi/2]]){
  let q=new T.Object3D();q.position.set(u,20.57,v);q.rotation.order='YXZ';q.rotation.y=-a;q.rotation.x=v===-87?.38:v===-102?-.38:u===-386?-.38:.38;q.scale.set(w,.17,l);q.updateMatrix();batches[0].push([q.matrix,0x4b5558,11])
 }
 for(let j=0;j<9;j++)for(let i=0;i<4;i++){
  let u=-382.4+j*1.93,v=-98.9+i*2.32
  box(u,20.93,v,1.91,.12,2.26,0xb9beb9)
  box(u,21.01,v,1.83,.07,2.18,0x465664)
  if(i===0||i===3)box(u,20.61,v,.09,.64,.09,rail)
 }
 box(-359,21.27,-97.3,5.3,2.15,4.6,0xcccec6)
 box(-359,22.43,-97.3,5.56,.2,4.94,0xe3e6e3)
 box(-362.98,21.83,-97,2.8,.26,4.5,0x388ab4)
 for(let i=0;i<4;i++){
  let m=-362+i*1.52;box(m,21.05,-91.48,1.36,1.52,2.03,0xbec3be)
  for(let s of [-1,1])cylinder(m,21.85,-91.48+s*.49,.43,.43,.09,0x454d4f,20)
 }
}

// South field platform. White arc, two rear openings, stone facing and rail.
function platform(p){
 const x=-327.67,z=-15.05
 texture(poly(p,.12,0xc9c5be,1.18,129),stone)
 texture(poly(p,1.30,0xddd5c8,.105,129),stone)
 for(let j=0;j<22;j++)for(let row=0;row<4;row++){
  let dx=(j-10.5)*.692
  box(x+dx,.304+.284*row,z+dx*.0196+.033,.682,.274,.093,0xc5c2b9,.0196)
 }
 box(x,1.34,z+.08,15.32,.112,.23,0xd9d4c7,.0196)
 let arc=Array.from({length:41},(_,j)=>{
  let t=(j-20)/20
  return [x+t*6.51,-21.51+2.32*t*t+.16*t]
 })
 path(arc,.30,0xf6f3e8,2.94,3.10)
 path(arc,.36,0x4b4d4a,1.51,.21)
 path(arc,.33,0xfdf9f0,4.52,.075)
 path(arc,.06,0xaaaead,5.06,.065)
 for(let i=0;i<=40;i+=4){let [u,v]=arc[i];box(u,4.78,v,.056,.56,.056,0xa8a9a3)}
 for(let s of [-1,1]){
  let u=x+s*6.74
  box(u,1.28,-18.83,1.42,.24,1.24,0xbdb8b0)
  for(let j=0;j<7;j++)box(u,.22+j*.091,-21.47+.35*j,1.34,.185+j*.182,.365,0xbbb6ac)
  branch([u+s*.63,1.22,-21.64],[u+s*.63,2.36,-19.17],.045,0xa9aba9)
  for(let j=0;j<7;j+=2)box(u+s*.63,.77+j*.169,-21.55+.35*j,.046,.92,.046,0xabaca8)
 }
}
// Separate mapped flagpole, east of the old bell tower.
function schoolFlag(){
 let x=-283.12,z=.51
 for(let k=0;k<3;k++)box(x,.25+k*.15,z,2.48-.43*k,.16,1.95-.33*k,0xc8c9c4)
 cylinder(x,7.65,z,.055,.106,14.11,0xf1f0eb,20)
 ball(x,14.78,z,.11,.11,.11,0xc89a49)
 let banner=paint(512,ctx=>{
  ctx.fillStyle='#d81921';ctx.fillRect(0,0,512,512);ctx.scale(512/30,512/20)
  for(let [a,b,radius] of [[5,5,3],[10,2,1],[12,4,1],[12,7,1],[10,9,1]]){
   ctx.beginPath()
   for(let j=0;j<10;j++){
    let r=radius*(j%2?.382:1),ang=(radius===3?-pi/2:Math.atan2(5-b,5-a))+j*pi/5
    ctx.lineTo(a+r*Math.cos(ang),b+r*Math.sin(ang))
   }
   ctx.fillStyle='#ffda30';ctx.fill()
  }
 })
 let g=new T.PlaneGeometry(2.88,1.92,28,8),a=g.attributes.position
 for(let j=0;j<a.count;j++){
  let t=(a.getX(j)+1.44)/2.88,v=a.getY(j)
  a.setXYZ(j,x+.05+t*2.76,13.49+v-.42*t+.084*Math.sin(9*t),z+t*.34*Math.sin(10*t+v*.47))
 }
 g.computeVertexNormals();let f=mesh(g,new T.MeshStandardMaterial({map:banner,side:T.DoubleSide}),0);f.castShadow=true
}
function rooftop(){
 const x=-310,z=-122.72
 owner=14
 box(-308.6,21.19,-127.5,6.68,1.95,4.13,0xd7d3c3)
 box(-308.6,22.21,-127.5,6.99,.19,4.4,0x948f84)
 cylinder(x,21.41,z,2.45,2.45,2.28,0xf7f6ef)
 cylinder(x,22.57,z,2.57,2.57,.18,0x606c70)
 let dome=mesh(new T.SphereGeometry(2.48,64,28,0,2*pi,0,pi/2),new T.MeshStandardMaterial({color:0xc4d1d9,roughness:.38,metalness:.47}),22.66,14)
 dome.position.set(x,22.66,z)
 for(let j=0;j<32;j++)for(let k=0;k<10;k++){
  let f=t=>[x+2.497*Math.cos(t*pi/20)*Math.cos(j*pi/16),22.66+2.497*Math.sin(t*pi/20),z+2.497*Math.cos(t*pi/20)*Math.sin(j*pi/16)]
  branch(f(k),f(k+1),j%16===0?.056:.021,0x8e9a9e)
 }
 box(x,21.5,z+2.43,1.12,.45,.091,0x3d4245)
 owner=-1
}

function hip(x,z,w,l,h,rise,a=0){
 const v=[],f=(u,vv,y=0)=>[x+u*Math.cos(a)-vv*Math.sin(a),h+y,z+u*Math.sin(a)+vv*Math.cos(a)]
 let A=f(-w/2,-l/2),B=f(w/2,-l/2),C=f(w/2,l/2),D=f(-w/2,l/2),E=f(-w*.29,0,rise),F=f(w*.29,0,rise)
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([A,B,F,A,F,E,B,C,F,C,D,E,C,E,F,D,A,E].flat(),3));g.computeVertexNormals();texture(mesh(g,owner===21?0x685849:owner===47?0x817467:0x7e8583,0,owner),tiles).castShadow=true
 branch(E,F,.13,0x423e36);for(let [u,v] of [[A,E],[B,F],[D,E],[C,F]])branch(u,v,.083,0x504e47)
}

for(let [i,[t,p]] of d.entries()){
 if(!t.building||[5,7,160].includes(i))continue
 let h=+t.height||+t['building:levels']*3.8||({2:8,8:15,23:4,64:3.5,49:6}[i]||3.5),n=+t['building:levels']||Math.round(h/3.8),[x,z]=center(p)
 owner=i
 if(i===158)p=[[-266,46],[-280,47],[-281,50],[-293,51],[-293,58.9],[-245,65],[-244,55],[-265,52],[-266,46]]
 if(i===129){platform(p);continue}
 if(i===11){residence();continue}
 if([23,64].includes(i)){
 let rad=i===23?4:2
 for(let j=0;j<8;j++)box(x+rad*Math.cos(j*pi/4),h/2,z+rad*Math.sin(j*pi/4),.28,h,.28,0x984f36)
 for(let j=0;j<5;j++)box(x,h+.24+j*.47,z,rad*(1.46-j*.274),.51,rad*(1.46-j*.274),roof,0,2)
 box(x,h+2.55,z,.18,.7,.18,0x8b733d,0,2);continue
 }
 let old=i===21
 if(old){x=-307.7;z=-33;h=9;n=2;p=[[-317,-40],[-298,-40],[-298,-25.8],[-317,-25.8],[-317,-40]]}
 let grey=[0,2,13,47,11,158].includes(i)
 texture(poly(p,.16,old?0xafa899:i===47?0xaba69e:grey?0xc8c4ba:[19,20].includes(i)?0xe1d6c9:0xe4d7c5,h,i),bricks)
 texture(poly(p,h+.16,0xb1afa5,.23,i),stone)
 for(let j=1;j<p.length;j++){
 let [u,v]=p[j-1],[m,b]=p[j],a=Math.atan2(b-v,m-u),len=Math.hypot(m-u,b-v),cnt=Math.floor(len/(old?3.65:2.9))
 const strip=(s,y,w,H,dep,c)=>box(u+Math.cos(a)*s,y,v+Math.sin(a)*s,w,H,dep,c,a)
 strip(len/2,h+.38,len+.25,.42,.49,white);strip(len/2,.54,len,.75,.28,0x918e83)
 for(let k=0;k<n;k++){
 let y=(k+.56)*h/n+.2
 if(h>5)strip(len/2,k*h/n+.36,len,.24,.36,old?0xe4bd83:0xfff5e3)
 for(let l=0;l<cnt;l++){
 let s=(l+.5)*len/cnt,w=old?1.38:Math.min(2.45,len/cnt*.71),hh=h/n*.51
 if(old&&j===3||i===47&&j===7||i===13&&(j===1||j===4||j===5)||i===19&&(j===8||j===21)||i===20&&(j===1||j===8||j===9))continue
 let frame=old?0xf3e5d5:0xb6b6ab
 strip(s,y,w+.23,hh+.23,.11,0x635f58)
 strip(s,y,w,hh,.14,[0x344657,0x536775,0x405365,0x6b7b83,0x384555][Math.floor(rand()*5)])
 for(let side of [-1,1]){
 strip(s+w*.49*side,y,.074,hh,.22,frame);strip(s+w*.26*side,y,.038,hh,.21,frame)
 }
 strip(s,y+hh*.5,w+.28,.105,.34,frame)
 if(!old&&len>8&&l%3===1){
 strip(s+w*.29,y-hh*.5-.37,.89,.59,.84,0xd9d6c9)
 for(let j=0;j<4;j++)strip(s+w*.29,y-hh*.5-.53+j*.105,.67,.044,.86,0x757773)
 }
 if(!old&&h>10&&l%3===0)strip(s-w*.61,y,.34,h/n,.71,grey?0xb1ada1:0xf3eddb)
 strip(s,y,.073,hh,.21,white)
 strip(s,y+hh*.21,w,.09,.21,0xaebebe);strip(s,y-hh/2,w+.26,.12,.34,white)
 if(old)strip(s,y+hh/2,w+.32,.2,.3,0xe1b775)
 }
 }
 }

 if(i===19||i===20)schoolWing(i)
 if(i===13){science();hip(-366,-34,51,15,h+.6,3,.034);hip(-351,-54,30,22,h+.6,3,1.6)}
 if([0,2,47].includes(i))hip(x,z,i===11?37:i===47?43:23,i===11?22:i===47?22:16,h+.6,3,i===47?1.69:i===0?1.58:0)
 if(h>10&&!grey&&!old&&i!==8&&i!==19&&i!==20&&i!==12&&i!==14){
 for(let k=0;k<3;k++){
 let xx=x+(k-1)*12,zz=i===12?-133:i===14?-129:z
 if(!inside(xx,zz,p))continue
 box(xx,h+1.24,zz,4.9,2,3.5,0xcbc8bc)
 box(xx,h+2.27,zz,5.22,.23,3.89,white)
 for(let j=0;j<6;j++)box(xx,h+.77+j*.19,zz,2.57,.085,3.53,0x66635c)
 for(let j=0;j<4;j++){box(xx+3.5+j*1.3,h+.78,zz,1,.88,1.35,0xc7c7bd);box(xx+3.5+j*1.3,h+1.23,zz,.4,.06,.4,0x686865,0,2)}
 }
 }
 if(old)tower()
}
owner=-1
for(let j=0;j<15;j++)tree(-184+rand()*8,-41+j*3.45,4+rand()*3)
for(let j=0;j<9;j++)tree(-210+j*4.6,13+rand()*4,4+rand()*2)
owner=22
for(let j=0;j<60;j++){
 let x=-290+j*.025,z=-116+j
 if(j%4===0)for(let s of [-1,1])box(x+1.4*s,1.69,z,.29,3.3,.29,0x80765c)
 box(x,3.45,z,3.85,.2,.24,0x645d49)
 for(let s of [-1,1]){
 for(let q of [0,1,2])box(x+s*(1.12+q*.15),.64,z,.144,.12,1.01,0x775740)
 if(j%2===0)box(x+s*1.28,.37,z,.39,.48,.18,0x624436)
 box(x+s*1.3,3.25,z,.26,.23,1.1,0x716852);ball(x+s,3.64,z,1.4,.56,1.01,0x688343);for(let k=0;k<4;k++){let length=.24+.32*rand();box(x+s*1.51,3.37-length*.45,z+k*.235,.13,length,.13,k%2?0xb998c7:0x9676a4,.04,2)}}
}
owner=59
ball(-218,1.23,-30,4.1,1.63,1.8,0xc7b496)
for(let j=0;j<40;j++)ball(-218+7*Math.cos(j*.157),.53,-34+6*Math.sin(j*.157),1,.74,1,0x508544)
owner=51
poly(d[51][1],.13,0xa85344,0,51)
for(let x of [-381,-289]){let o=mesh(new T.CircleGeometry(22.69,80),0x557a53,.159,51);o.rotation.x=-pi/2;o.position.set(x,.159,x===-381?14.16:16.65)}
for(let i=0;i<5;i++){
 let rad=23+i*1.11
 for(let s of [-1,1]){
 ring(-335+s*46,15.4+s*1.24,rad,.13,white,.18,s===1?-pi/2:pi/2,s===1?pi/2:3*pi/2)
 box(-335,.18,15.4+s*rad,92,.02,.13,white,.027)
 }
}
for(let s of [-1,1]){
 ring(-335+s*46,15.4+s*1.24,22.8,.31,0xb8b5a8,.192,s===1?-pi/2:pi/2,s===1?pi/2:3*pi/2)
 box(-335,.19,15.4+s*22.81,92,.03,.31,0xb8b5a8,.027)
 for(let j=0;j<145;j++)box(-380.5+j*.63,.211,15.4+s*22.81+(j*.63-45.5)*.027,.038,.021,.255,0x656865,.027)
 for(let j=0;j<4;j++)box(-296+s*1.74*j,.217,16.46+s*(23.56+j*1.11),.15,.017,1.11,white,.027)
}
for(let i=0;i<12;i++)box(-336.4+(i-5.5)*7.22,.2,16+(i-5.5)*.21,7.25,.06,42,i%2?0x527d44:0x678b46,.029)
function rect(x,z,w,l,y=.27){path([[x-w/2,z-l/2],[x+w/2,z-l/2],[x+w/2,z+l/2],[x-w/2,z+l/2],[x-w/2,z-l/2]],.16,white,y,.02)}
rect(-336,16,82,38);ring(-336,16,6,.16,white,.27);box(-336,.27,16,.16,.02,38,white)
for(let s of [-1,1]){
 rect(-336+s*35,16,12,23);rect(-336+s*39,16,4,11)
 for(let j of [-1,1])box(-336+s*41,1.45,16+j*3,.16,2.5,.16,white)
 box(-336+s*41,2.68,16,.16,.16,6.15,white)
}
function hoops(x,z,s){
 const u=z+s*14
 box(x,.49,u,.99,.56,1.33,0x265c4e)
 box(x,1.76,u,.245,3.15,.26,0x28614e)
 box(x,3.29,z+s*13.49,.19,.16,1.22,0x276752)
 box(x,3.53,z+s*13.26,1.8,1.06,.1,0xe0e2db)
 box(x,3.50,z+s*13.19,.73,.56,.054,0x973c29)
 box(x,3.50,z+s*13.14,.60,.43,.04,0xe9e5d8)
 const v=z+s*12.87
 ring(x,v,.245,.049,0xbb4c29,3.12)
 for(let j=0;j<8;j++){
  let a=j*pi/4
  for(let side of [-1,1]){
   let m=a+side*.49
   let A=[x+.24*Math.cos(a),3.11,v+.24*Math.sin(a)],B=[x+.16*Math.cos(m),2.74,v+.16*Math.sin(m)]
   let q=new T.Object3D(),b=new V(...A),c=new V(...B)
   q.position.lerpVectors(b,c,.5);q.scale.set(.014,b.distanceTo(c),.014)
   q.quaternion.setFromUnitVectors(new V(0,1,0),c.sub(b).normalize());q.updateMatrix()
   batches[0].push([q.matrix,0xe9eae1,owner])
  }
 }
}
function court(x,z){
 box(x,.18,z,15,.09,28,0x527e6b);rect(x,z,14,27);ring(x,z,1.85,.15,white,.27);box(x,.27,z,14,.02,.15,white)
 for(let s of [-1,1]){
 box(x,.245,z+10.5*s,4.8,.03,6,0xbd5742);rect(x,z+s*10.5,4.8,6,.29);ring(x,z+s*7.5,1.7,.13,white,.29)
 ring(x,z+s*12,6.1,.15,white,.28,s===1?pi:0,s===1?2*pi:pi)
 hoops(x,z,s)
 }
}
court(-284.8,17.45);court(-389,14);owner=3;poly(d[3][1],.115,0xad5845,0,3)
// North playground. Local +z points down the full courts, away from the classrooms.
function northCourts(){
 const first=batches[0].length
 const frame=new T.Matrix4().makeRotationY(.0165).setPosition(-250.5,0,-86.3)
 for(const x of [-19,0,19]){
  const z=8
  court(x,z)
  const centerMark=mesh(new T.CircleGeometry(1.85,48).rotateX(-pi/2),0xbd5742,.242,3)
  centerMark.position.set(x,.242,z).applyMatrix4(frame)
  box(x,.18,-15.6,15,.09,12,0x527e6b)
  rect(x,-15.6,14,11)
  box(x,.245,-18.1,4.8,.03,6,0xbd5742)
  rect(x,-18.1,4.8,6,.29)
  ring(x,-15.1,1.7,.13,white,.29,0,pi)
  ring(x,-19.6,6.1,.15,white,.28,0,pi)
  hoops(x,-7.6,-1)
  for(const side of [-1,1]){
   for(const arc of [-19.6,-4,20]){
    box(x+side*6.1,.28,arc+(arc===20?.75:-.75),.15,.024,1.5,white)
   }
  }
 }
 for(const x of [-9.5,9.5])box(x,.142,0,.17,.02,46,white)
 for(let k=first;k<batches[0].length;k++)batches[0][k][0].premultiply(frame)
}
northCourts()
owner=-1
let trees=[]
for(let j=0;j<6500;j++){
 let x=-452+rand()*285,z=-151+rand()*218
 if((x>-337&&x<-318&&z>-25&&z<-13)||(x>-390&&x<-350&&z>-106&&z<-68)||(x<-403&&z>-24)||(z>40&&x<-300)||(Math.abs(x+308)<6&&z>-26&&z<-15)||!inside(x,z,boundary)||!d.some(([t,p])=>t.landuse=='grass'&&inside(x,z,p))||d.some(([t,p])=>(t.building||t.leisure=='pitch'||t.natural)&&inside(x,z,p))||trees.some(([a,b])=>(x-a)**2+(z-b)**2<26))continue
 trees.push([x,z]);tree(x,z,5.1+rand()*7.6)
}
function cylinder(x,y,z,r1,r2,h,c,segments=64,stretch=1){
 let o=mesh(new T.CylinderGeometry(r1,r2,h,segments),c,y,owner);o.position.set(x,y,z);o.scale.z=stretch;return o
}
function gym(){
 const x=-426,z=10,R=18,L=26
 let pale=0xf1f2e9
 cylinder(x,6.35,z,R,R,12.35,0xd5c8b4,96,L/R)
 for(let y of [5.95,10.23])cylinder(x,y,z,R+.26,R+.26,3.56,0x324956,96,(L+.26)/(R+.26))
 for(let y of [.49,3.95,8.12,12.23])cylinder(x,y,z,R+.69,R+.69,.58,pale,96,(L+.69)/(R+.69))
 for(let j=0;j<96;j++){
 let a=j*pi/48,cs=Math.cos(a),sn=Math.sin(a),rot=Math.atan2(L*cs,-R*sn)
 let m=x+(R+.4)*cs,n=z+(L+.4)*sn
 box(m,8,n,j%6?.089:.5,8.4,j%6?.11:.56,j%6?0x96a4a8:pale,rot)
 if(j%6===0)box(m,2.13,n,.69,4.26,.74,pale,rot)
 if(j%3===0&&cs>.41)box(x+(R+.08)*cs,2.15,z+(L+.08)*sn,2.66,3.43,.23,0x36484b,rot)
 }
 cylinder(x,13.32,z,19.74,19.7,1.85,0xd4dde0,128,27.8/19.7)
 let g=new T.SphereGeometry(1,224,36,0,2*pi,0,pi*.5)
 let mat=new T.MeshStandardMaterial({color:0xb3c1c8,roughness:.36,metalness:.51,envMapIntensity:1.3})
 let dome=mesh(g,mat,14.21,owner);dome.scale.set(19.1,8.5,27.1);dome.position.set(x,14.21,z)
 for(let j=0;j<120;j++){
 let a=j*pi/60
 for(let k=0;k<16;k++){
 const f=n=>[x+19.24*Math.cos(a)*Math.cos(n*pi/32),14.31+8.59*Math.sin(n*pi/32),z+27.25*Math.sin(a)*Math.cos(n*pi/32)]
 branch(f(k),f(k+1),j%30?.027:.14,0x9baeb9)
 }
 }
 for(let j=0;j<7;j++)box(x+18.1+j*.19,.36-.029*j,z,.26,.64-.058*j,9,0xc8bca6)
 path([[-428,-15],[-428,-27],[-417,-33]],5,0xc5d1d0,5.5,.45)
 for(let j=0;j<6;j++)box(-428,2.82,-15-j*2,.35,5.6,.4,white)
 shade.push([x,z,30])
}
function clockTower(){
 let x=-250,z=-22.3
 for(let j of [-1,1]){
 cylinder(x+j*6.15,9.55,z,3.12,3.12,18.9,0x475a60)
 for(let k=0;k<=5;k++)cylinder(x+j*6.15,.55+k*3.72,z,3.34,3.34,.69,0xeee8d8)
 for(let k=0;k<20;k++)box(x+j*6.15+3.14*Math.cos(k*pi/10),9.69,z+3.14*Math.sin(k*pi/10),.08,18.8,.08,0xb5b8b0,k*pi/10)
 }
 for(let j=0;j<5;j++){
 let y=2.35+j*3.73
 box(x,y,z-5,4.8,3.7,6.7,0x354c54)
 box(x,y+1.58,z-5,5.35,.37,7.4,white)
 for(let s of [-1,1])box(x+s*2.57,y,z-5,.23,3.75,7.4,white)
 }
 for(let u of [-1,1])for(let v of [-1,1])box(x+u*2.52,21.65,z+v*2.52,.55,5.58,.55,white)
 for(let j of [-1,1]){
 lintel(x,21.93,z+2.51*j-.25,4.74,1.94,2.46,.5,white)
 for(let k=0;k<18;k++){
 let t=(k+.5)*pi/18
 box(x+j*2.51,21.95+1.94*Math.sin(t),z+2.37*Math.cos(t),.52,.39,.42,white)
 }
 }
 box(x,24.32,z,6.57,.39,6.57,white)
 box(x,27.25,z,5.75,5.78,5.75,0xfff9ea)
 box(x,30.22,z,6.68,.45,6.68,white)
 let clockMap=paint(512,ctx=>{
 ctx.fillStyle='#865722';ctx.fillRect(0,0,512,512);ctx.fillStyle='#edc267';ctx.beginPath();ctx.arc(256,256,238,0,2*pi);ctx.fill();ctx.translate(256,256)
 for(let k=0;k<60;k++){ctx.fillStyle='#423324';ctx.fillRect(k%5?-3:-7,-231,k%5?6:14,k%5?13:49);ctx.rotate(pi/30)}
 for(let a of [-1.01,1.03]){ctx.save();ctx.rotate(a);ctx.fillRect(-10,-(a<0?135:186),20,210);ctx.restore()}
 })
 let mat=new T.MeshStandardMaterial({map:clockMap})
 for(let j=0;j<4;j++){let a=j*pi/2,o=mesh(new T.CircleGeometry(2.12,64),mat,27.32,19);o.position.set(x+Math.sin(a)*2.895,27.32,z+Math.cos(a)*2.895);o.rotation.y=a}
 let cap=cylinder(x,31.89,z,0,5.2,3.03,0x786a58,4);cap.rotation.y=pi/4
 cylinder(x,33.57,z,.31,.35,.5,white,8)
}
function arcade(){
 let x=-252.1,z=33.12,angle=pi/2+.119,C=Math.cos(angle),S=Math.sin(angle)
 let start=scene.children.length,nums=batches.map(v=>v.length)
 const u=0xf9f3e3
 for(let j=-4;j<=4;j++){
 let a=j*4.41
 box(a,3.04,10.73,3.85,5.37,.28,0x222e38)
 for(let k=-2;k<=2;k++)box(a+k*.69,2.74,10.94,.072,4.85,.09,0x767775)
 box(a,3.56,10.95,3.74,.08,.12,u);box(a,1.84,11,3.65,.115,.07,0x235b91);arch(a,3.64,11.65,3.78,1.75,.12,.22,0xa05d41)
 for(let s of [-1,1])box(a+2.05*s,4.76,11.12,.54,9.2,.79,0xeadbc0)
 lintel(a,3.71,11,3.77,1.85,2.42,.5,0xaca69f)
 arch(a,3.71,11.54,3.88,1.84,.31,.26,u)
 box(a,7.7,10.85,3.51,1.22,.3,0x4e575b)
 for(let k=-3;k<=3;k++)box(a+.49*k,7.7,11.07,.052,1.24,.09,u)
 }
 for(let a of [-6.6,6.6])box(a,5,11.69,.87,9.94,1.01,u)
 for(let h of [6.48,9.74])box(0,h,11.3,40.71,.37,.78,u)
 const pediment=new T.Shape([new T.Vector2(-8,0),new T.Vector2(0,4.45),new T.Vector2(8,0)])
 let g=new T.ExtrudeGeometry(pediment,{depth:3.45,bevelEnabled:false})
 let o=mesh(g,0xeae4d9,9.56,47);o.position.z=8.86
 for(let s of [-1,1])branch([0,14,12.33],[s*8.1,9.67,12.33],.26,u)
 box(0,9.83,12.26,16.39,.38,.42,u)
 for(let xx of [-15,-11,11,15]){
 box(xx,11.49,8.27,2.09,2.47,3.59,0xe8decf)
 box(xx,11.66,10.14,1.54,1.52,.14,0x45505a)
 hip(xx,8.21,2.94,4.43,12.73,.86)
 }
 let rot=new T.Matrix4().makeRotationY(-angle);rot.setPosition(x,0,z)
 for(let o of scene.children.slice(start))o.applyMatrix4(rot)
 batches.forEach((ar,i)=>{for(let j=nums[i];j<ar.length;j++)ar[j][0].premultiply(rot)})
}
function westBlock(){
 let p=[[-439,-29],[-435,-57],[-417,-57],[-417,-68],[-391,-68],[-391,-27],[-417,-27],[-417,-20],[-438,-20],[-439,-29]]
 texture(poly(p,.14,0xd7bca6,18,8),bricks)
 texture(poly(p,18.2,0x938576,.26,8),stone)
 for(let i=1;i<p.length;i++){
 let [x,z]=p[i-1],[u,v]=p[i],len=Math.hypot(u-x,v-z),a=Math.atan2(v-z,u-x)
 for(let j=0;j<=5;j++){
 box((x+u)/2,.46+j*3.62,(z+v)/2,len,.33,.51,white,a)
 if(j===5)continue
 for(let k=1;k<len/3;k++){
 box(x+3*k*Math.cos(a),2.54+j*3.62,z+3*k*Math.sin(a),1.93,1.66,.23,0x52636e,a)
 box(x+3*k*Math.cos(a),2.54+j*3.62,z+3*k*Math.sin(a),.083,1.7,.31,white,a)
 }
 }
 }
 for(let j=0;j<=7;j++){
 let a=pi*(.5+j/14)
 let x=-417+22*Math.cos(a),z=-43+24*Math.sin(a)
 box(x,19.68,z,.36,2.71,.35,white)
 branch([x,21,z],[-405,21,z],.26,white)
 if(j>0)branch([x,21,z],[-417+22*Math.cos(a-pi/14),21,-43+24*Math.sin(a-pi/14)],.29,white)
 }
 box(-405,21,-31, .34,.44,25,white)
 for(let j=0;j<5;j++)box(-405,19.56,-22-j*5,.38,2.87,.38,white)
 for(let i=0;i<2;i++){
 let z=-85-i*23
 poly([[-437,z+8],[-437,z-8],[-411,z-8],[-411,z+8]],0,0xe1d2c1,6,8)
 let prior=scene.children.length;hip(-424,z,28,17,6.1,2.3);scene.children[prior].material.color.set(0xb46649)
 }

}
function frame(x,z,w,l,y,a=0){
 for(let s of [-1,1]){
 let u=x-Math.sin(a)*s*l/2,v=z+Math.cos(a)*s*l/2
 box(u,y+1.89,v,w,.37,.41,white,a)
 for(let j=0;j<=Math.ceil(w/5);j++){
 let m=(j/Math.ceil(w/5)-.5)*w
 box(u+Math.cos(a)*m,y+.89,v+Math.sin(a)*m,.34,2.04,.35,white,a)
 }
 box(x+Math.cos(a)*s*w/2,y+1.89,z+Math.sin(a)*s*w/2,.39,.37,l,white,a)
 }
}
function conifer(x,z,h){
 const width=planting(x,z,h,true);if(!width)return
 branch([x,0,z],[x,h*.85,z],.19,0x62513f)
 for(let j=0;j<12;j++){
 let y=h*(.23+.059*j),r=width*h*(.106-j*.0064)*(.68+rand()*.58)
 box(x,y,z,r*.58,r*1.31,r*.58,0x344f32,j,2)
 for(let k=0;k<10;k++)spray(x+Math.cos(k*2.4)*r*.73,y+rand()*r,z+Math.sin(k*2.4)*r*.73,r*2.29,r*2.97,rand()>.5?0x547337:0x436335)
 }
 shade.push([x,z,h*.23])
}
schoolFlag();rooftop();owner=19;clockTower();frame(-227,-6,54,10,19.26);frame(-257,-39,37,10.5,15.61)
owner=47;arcade();owner=8;westBlock();owner=-1;gym()
for(let j=0;j<22;j++)conifer(-399+j*5.22,42.6+j*.245,15+rand()*8)
for(let j=0;j<9;j++)conifer(-443+j*5.3,-121+j*.145,15+rand()*5)
for(let j=0;j<10;j++)tree(-392+j*6.5,j===9?-26.8:-22.1,(j===9?8:11)+rand()*3)
for(let j=0;j<10;j++)tree(-282+j*6.55,-58,9+rand()*5)
for(let j=0;j<8;j++)tree(-296,-108+j*6,10+rand()*4)
for(let j=0;j<7;j++)tree(-212,-113+j*7,9+rand()*5)
for(let j=0;j<6;j++)tree(-192,-30+j*6,10+rand()*5)
for(let j=0;j<7;j++)tree(-202+j*5,18+j*.23,8+rand()*6)
owner=45;gate()
owner=-1
for(let i=0;i<14;i++){
 let x=-234+i*2.75
 path([[x,-49],[x,-16]],.13,0x948273,.069,.014)
}
for(let j=0;j<12;j++)path([[-234,-48+j*2.8],[-198,-48+j*2.8]],.13,0x948273,.068,.016)
for(let j=0;j<50;j++){
 let a=j*pi/25
 shrubs(-218+8.5*Math.cos(a),-34+6.33*Math.sin(a),.82,.84,0x4a6a2e)
}
tree(-220,-38,6.5);tree(-211,-35,5.1)
for(let j=0;j<13;j++)shrubs(-223+j*.8,-36,1,1.68,0x793434)
for(let j=0;j<8;j++){
 let x=-378+j*11
 for(let z of [-12.8,40.4]){
 let u=x-.031*(z-15)
 if(z<0&&u>-339&&u<-296)continue
 branch([u,.2,z],[u,3.3,z],.056,0x414238)
 box(u,3.32,z,.44,.6,.44,0xf4ecc9);box(u,3.67,z,.6,.17,.6,0x3b4543)
 }
}
for(let j=0;j<22;j++){
 let x=-407+j*6.35,z=-16.36+j*.17
 if(x>-340&&x<-298)continue
 box(x,1.9,z,.08,3.6,.08,0x43645a)
}
for(let s of [-1,1]){
 let x=-336+s*41
 for(let j=-10;j<=10;j++)box(x+s*1.4,1.45,16+j*.3,.036,2.48,.036,white)
 for(let y=.2;y<2.75;y+=.3)box(x+s*1.4,y,16,.038,.034,6,white)
 for(let k of [-1,1])box(x+s*.7,2.68,16+k*3,1.48,.12,.12,white)
}
for(let j=0;j<14;j++){
 let x=-281+j*4.93
 for(let z of [-110,-63])box(x,2.16,z,.09,4.16,.09,0x304941)
}
for(let z of [-110,-63])for(let j=0;j<10;j++)box(-249, .42+j*.4,z,64,.028,.032,0x406358)
for(let i=0;i<22;i++){
 let z=-30+1.8*i
 box(-179,.16,z,16,.05,.08,0xf9f6ed,.098)
}
for(let j=0;j<9;j++){
 let z=-29+4.05*j,x=-174-.086*(z+29)
 if(j===3||j===6)continue
 box(x,.62,z,4.27,.82,1.76,[0x34434a,0xe7e8de,0x808684][j%3],.09)
 box(x,1.16,z,2.6,.54,1.58,0x34424a,.09)
 box(x,1.46,z,2.3,.09,1.58,0xcccfc7,.09)
}
function mansard(x,y,z,w,l,h,a){
 let f=(u,v,j)=>[x+u*Math.cos(a)-v*Math.sin(a),y+j,z+u*Math.sin(a)+v*Math.cos(a)]
 let pts=[]
 let q=[[-1,-1],[1,-1],[1,1],[-1,1]],lo=q.map(([u,v])=>f(u*w/2,v*l/2,0)),hi=q.map(([u,v])=>f(u*(w/2-3),v*(l/2-3),h))
 for(let j=0;j<4;j++){
 let k=(j+1)%4
 pts.push(lo[j],hi[j],hi[k],lo[j],hi[k],lo[k])
 branch(lo[j],lo[k],.17,0xfff3dc);branch(lo[j],hi[j],.093,0x544f43)
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));g.computeVertexNormals()
 texture(mesh(g,0x827869,0,owner),tiles).castShadow=true
}
mansard(-226,19.63,-5.3,60.4,20,1.92,.013)
mansard(-257,15.86,-39,43.6,18.8,1.78,.012)
for(let j=0;j<2;j++){
 let z=-85-j*23
 for(let i=-4;i<=4;i++)for(let s of [-1,1]){
 let x=-424+i*2.63
 for(let y of [1.69,4.48]){
 box(x,y,z+s*8,1.62,1.38,.32,0x3b5261);box(x,y,z+s*8,.075,1.48,.42,white)
 box(x,y-.73,z+s*8,1.84,.1,.51,white)
 }
 }
 for(let s of [-1,1])for(let k=-2;k<=2;k++){
 box(-424+s*13,3,z+k*3,.25,4,1.53,0x506067)
 box(-424+s*13,3,z+k*3,.37,.18,1.53,white)
 }
}
for(let j=0;j<10;j++){
 tree(-404+rand()*5,-116+5*j,8+rand()*7)
 tree(-443+rand()*2,-115+5*j,7+rand()*5)
}
for(let j=0;j<12;j++)tree(-394+j*5.47,-125-j*.66,6+rand()*5)
for(let j=0;j<7;j++)tree(-397+Math.sin(j)*1.4,-99+j*4.35,6+rand()*4)

for(let j=0;j<11;j++)tree(-335+j*5,-53,9+rand()*5)
for(let j=0;j<12;j++)shrubs(-279+j*4.5,-50.5,1.28,1.4,0x566d2a)
for(let j=0;j<8;j++)shrubs(-272+j*3,-27.3,1.45,1.25,0x5a7c36)
for(let j=0;j<6;j++)tree(-194+j*3.8,-38+rand()*2,9+rand()*5)
for(let j=0;j<2;j++){
 let x=j?-229:-291,z=j?-133:-128,w=j?50:38,a=-.064
 for(let i=0;i<4;i++){
 let y=.82+i*(j?3.8:5)
 box(x,y,z+4.5,w,.43,1.75,white,a)
 for(let k=0;k<3;k++)box(x,y+.45+k*.21,z+5.22,w,.062,.069,0xabb6b6,a)
 for(let k=0;k<w;k++)box(x-w/2+k,y+.6,z+5.22+Math.sin(a)*(k-w/2),.053,1.07,.055,0xbec4c2)
 }
}
box(-370.5,4.55,-74.3,39.7,.2,9.86,0x4288aa,.032)
for(let k=0;k<80;k++)box(-390+k*.49,4.69,-74.93+k*.0157,.052,.105,9.79,0x85aebe,.032)
for(let j=0;j<12;j++){
 let x=-390+j*3.45
 box(x,16.08,-112,2.4,.25,8.88,0xcbd4d1)
 for(let k=0;k<3;k++)box(x,16.23,-115+k*2.9,2.17,.08,2.68,0x50697b)
}
for(let j=0;j<7;j++){
 let x=-271+j*4.14
 box(x,4.74,46, .57,9.4,.6,0xe7e1d7)
}
for(let j=0;j<14;j++){
 let z=-116+j*4.75,x=-290+(z+116)*.025
 for(let k of [-1,1])branch([x+1.4*k,.2,z],[x+1.42*k,3.6,z+1.8],.093,0x634f3a)
}

for(let j=0;j<6;j++)for(let s of [-1,1]){
 let x=-250+s*(4.6+j*.76)
 box(x,.19,-30,.65,.29,2.1,0xc9bda4)
}
for(let j=0;j<16;j++)if(Math.abs(-14+j*2.52)>5.8)shrubs(-380+j*2.52,-24.23,.97,.94,0x55723a)
for(let [x,z,y,w,l] of [[-227,-6,19.52,52,11],[-257,-39,15.7,33,9],[-412,-40,18.55,24,15],[-235,-133,15.62,33,5]]){
 for(let i=0;i<5;i++)box(x,y+.035,z+l*(i-2)/5,w,.066,.082,0x78776e)
 for(let j=0;j<4;j++){
 let u=x-w*.29+j*1.46
 box(u,y+.47,z,1.29,.91,1.63,0xbab9aa)
 box(u,y+.95,z,.49,.066,.49,0x454743,0,2)
 for(let k=0;k<6;k++)box(u,y+.996,z-.33+k*.135,.8,.028,.036,0xbabcbd)
 }
 for(let i of [-1,1])branch([x-w*.41,y+.18,z+i*.94],[x+w*.41,y+.18,z+i*.94],.09,0x878e88)
}
// OSM 7972110718. Keep the crown shorter on the building side.
function ginkgo(x,z){
 const saved=seed
 seed=797211
 trunks.push({x,z,gap:clearance(x,z),h:18,narrow:false,w:1})
 shade.push([x,z,7])
 cylinder(x,.125,z,1.14,1.14,.18,0x938a78,32)
 cylinder(x,.22,z,.98,.98,.025,0x524036,32)
 cylinder(x,.75,z,.49,.61,1.32,0xd4d0be,24)
 const stem=y=>[x-.035*(y-1.4),y,z+.12*Math.sin((y-1.4)*.64)]
 for(let i=0;i<5;i++)branch(stem(1.4+3*i),stem(4.4+3*i),.5-.09*i,0x594332)
 for(let i=0;i<24;i++){
  const a=i*pi/12,r=.43+rand()*.055
  branch([x+r*Math.cos(a),1.38,z+r*Math.sin(a)],[x-.1+r*.68*Math.cos(a),4.6,z+.11+r*.68*Math.sin(a)],.041,0x70543b)
 }
 for(let i=0;i<24;i++){
  const a=i*2.4+rand()*.3,t=i/24,y=3.2+t*11.7
  const reach=(4.9-3.7*t*t)*(.82+.25*rand())
  const point=(angle,r,h)=>[stem(y)[0]+Math.cos(angle)*r*(Math.cos(angle)>0?.54:1.1),h,z+Math.sin(angle)*r]
  const elbow=point(a,.49*reach,y+1.4)
  branch(stem(y),elbow,.215-.143*t,0x604a37)
  for(let j=-1;j<=1;j++){
   const angle=a+j*.43,end=point(angle,reach*(j?.81:1),y+2+rand()*1.8)
   branch(elbow,end,.092-.05*t,0x66513a)
   const [u,v,w]=end
   for(let k=0;k<8;k++){
    const m=u+(rand()-.5)*1.68,n=v+(rand()-.45)*2.4,l=w+(rand()-.5)*2.2
    if(k<3)branch(end,[m,n,l],.036,0x806137)
    const col=new T.Color([0xe49724,0xf2ae27,0xffca36,0xe8ad22,0xffd853][Math.floor(rand()*5)])
    const size=1.86+rand()*1.52
    if(!lightDevice||k<5)spray(m,n,l,size,size*.91,col.multiplyScalar(.76+.43*t+.22*(n-v)))
    else {rand();rand();rand()}
   }
  }
 }
 for(let i=0;i<155;i++){
  const a=rand()*2*pi,r=.7+rand()**2*3.6
  box(x+Math.cos(a)*r,r<1.15?.24:.185,z+Math.sin(a)*r,.097,.012,.074,i%3?0xd8a331:0xf1c046,a)
 }
 seed=saved
}
ginkgo(-262.4,-2.1)
let cards=new T.InstancedMesh(new T.PlaneGeometry(1,1,2,2),leafmat,leaves.length)
cards.geometry.attributes.position.setZ(4,.29)
cards.geometry.computeVertexNormals()
leaves.forEach(([mat,col],i)=>{cards.setMatrixAt(i,mat);cards.setColorAt(i,new T.Color(col))})
cards.receiveShadow=cards.castShadow=true;scene.add(cards)
let ao=paint(1536,(ctx,n)=>{
 ctx.scale(n/320,n/320);ctx.translate(465,190)
 for(let [t,p] of d){
 if(!t.building||[d[5][0],d[7][0]].includes(t))continue
 ctx.beginPath();p.forEach(([x,z])=>ctx.lineTo(x,z));ctx.closePath();ctx.fillStyle='#19181455';ctx.fill()
 for(let j=1;j<12;j++){ctx.strokeStyle='rgba(33,27,18,'+.07*(1-j/12)+')';ctx.lineWidth=j*.58;ctx.stroke()}
 }
 for(let [x,z,r] of shade){
 let grad=ctx.createRadialGradient(x,z,0,x,z,r);grad.addColorStop(0,'#1720168c');grad.addColorStop(.52,'#23291737');grad.addColorStop(1,'#1e221500');ctx.fillStyle=grad;ctx.fillRect(x-r,z-r,2*r,2*r)
 }
})
let aoMesh=mesh(new T.PlaneGeometry(320,320).rotateX(-pi/2),new T.MeshBasicMaterial({map:ao,transparent:true,depthWrite:false}),.168);aoMesh.position.set(-305,.168,-30)

for(let [k,g] of [new T.BoxGeometry(),new T.IcosahedronGeometry(1,lightDevice?0:1),new T.CylinderGeometry(.65,1,1,8)].entries()){
 let a=batches[k],o=new T.InstancedMesh(g,new T.MeshStandardMaterial({roughness:.91}),a.length)
 a.forEach(([m,c],i)=>{o.setMatrixAt(i,m);o.setColorAt(i,new T.Color(c))});o.geometry.setAttribute('surfaceID',new T.InstancedBufferAttribute(new Float32Array(a.map(([,c])=>glassSet.has(c)?5:grassSet.has(c)?1:[0x527e6b,0x56806d,0xbd5742,0xb74f3f].includes(c)?2:0)),1))
 if(k===0)surface(o.material,0,true)
 o.userData.batch=k;o.castShadow=o.receiveShadow=true;scene.add(o)
}

for(let o of scene.children){
 if(!o.isMesh||o.isInstancedMesh||!o.material.isMeshStandardMaterial)continue
 let m=o.material,c=m.color.getHex()
 if(m.map===tiles)surface(m,3)
 else if(m.map===bricks)surface(m,4)
 else if(glassSet.has(c)){m.metalness=.52;m.roughness=.18;m.envMapIntensity=1.6}
 else if(!m.map||m.map===stone)surface(m,grassSet.has(c)?1:[0xa85344,0xad5845].includes(c)?2:0)
}
let ground=mesh(new T.PlaneGeometry(6000,6000).rotateX(-pi/2),new T.MeshStandardMaterial({color:0xe2e6e7,roughness:1}),-6.26)
const target=new T.WebGLRenderTarget(1,1,{type:r.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),samples:lightDevice?2:4})
const finish=new T.Scene(), eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
const optics=new T.ShaderMaterial({
 uniforms:{film:{value:target.texture},dist:{value:target.depthTexture},pixel:{value:new T.Vector2()},scale:{value:1}},
 vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 varying vec2 v;uniform sampler2D film,dist;uniform vec2 pixel;uniform float scale;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 float depth(vec2 p){return (0.65*2400.)/(2400.-texture2D(dist,p).x*2399.35);}
 float occ(float d,float h){
  return d*inversesqrt(d*d+h*h)*exp(-abs(d)/max(2.5,h*2.9));}
 void main(){
 vec3 col=texture2D(film,v).rgb;
 float z=depth(v);
 float seed=hash(gl_FragCoord.xy);
 float ao=0.;
 float rot=seed*3.14159;
 vec2 axis=vec2(cos(rot),sin(rot));
 for(int i=0;i<12;i++){
  float t=(float(i)+.55)/12.;
  float radius=1.25+t*t*min(5.0/(scale*z),54.);
  vec2 delta=axis*pixel*radius;
  float h=radius*scale*z;
  if(any(lessThan(min(v,1.-v),abs(delta)))) continue;
  float d1=z-depth(v+delta),d2=z-depth(v-delta);
  float bias=.022+h*.065;
  ao+=max(0.,occ(d1-bias,h)+occ(d2-bias,h));
  axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
 }
 ao=exp(-ao*.128);
 col*=mix(vec3(.05,.075,.11),vec3(1.),ao);
 float luma=dot(col,vec3(.2126,.7152,.0722));
 col=mix(vec3(luma),col,.93);
 col=col*(1.12+.12*col)/(1.+col*.33);
 col=pow(max(col,vec3(0.)),vec3(1.055,1.047,1.035));
 col+=vec3(.004,.006,.009);
 col*=1.-.23*dot(v-.5,v-.5);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(seed-.5)*.009;
 }`
})
finish.add(new T.Mesh(new T.PlaneGeometry(2,2),optics))
if(lightDevice)optics.fragmentShader=optics.fragmentShader.replace('i<12;i++','i<6;i++').replace('/12.;','/6.;').replace('ao*.128','ao*.256')
const fast=new T.WebGLRenderTarget(1,1,{type:target.texture.type,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
let moving=false,timer
function interact(){
 moving=true;clearTimeout(timer);timer=setTimeout(()=>{moving=false;dirty=true},150)
}
ctl.addEventListener('change',interact)
function render(){
 const pass=moving?fast:target
 let w=r.domElement.width,h=r.domElement.height
 if(moving){const k=Math.min(.84,Math.sqrt((lightDevice?440000:790000)/(w*h)));w=Math.ceil(w*k);h=Math.ceil(h*k)}
 optics.uniforms.film.value=pass.texture;optics.uniforms.dist.value=pass.depthTexture
 if(w!==pass.width||h!==pass.height)pass.setSize(w,h)
 optics.uniforms.pixel.value.set(1/w,1/h)
 optics.uniforms.scale.value=2*Math.tan(cam.fov*Math.PI/360)/h
 r.setRenderTarget(pass);r.render(scene,cam);r.setRenderTarget(null);r.render(finish,eye)
}

// Perspective framing and input
const centerPoint=new V(-305,1,-36)
const framingPoints=boundary.flatMap(([x,z])=>[-6.3,11].map(y=>new V(x,y,z)))
framingPoints.push(new V(-425,23,12),new V(-250,34,-22))
let dirty=true,anim,overviewDistance,defaultDir,homeView=true,prevAspect
function distanceFor(dir){
 const right=new V().crossVectors(cam.up,dir).normalize()
 const up=new V().crossVectors(dir,right)
 const tangent=Math.tan(cam.fov*Math.PI/360)
 let distance=0
 for(const point of framingPoints){
  const p=point.clone().sub(centerPoint)
  distance=Math.max(distance,p.dot(dir)+Math.max(Math.abs(p.dot(right))/cam.aspect,Math.abs(p.dot(up)))/(.936*tangent))
 }
 return distance
}
function resize(){
 const aspect=innerWidth/innerHeight
 const last=cam.position.clone().sub(ctl.target)
 const oldSpan=last.length()*Math.tan(cam.fov*Math.PI/360)*Math.min(1,cam.aspect)
 const portrait=aspect<.91
 cam.aspect=aspect
 cam.fov=portrait?47:30
 defaultDir=(portrait?new V(1,1.65,-.03):new V(.30,1.08,1)).normalize()
 overviewDistance=distanceFor(defaultDir)
 ctl.minDistance=portrait?22:19
 ctl.maxDistance=Math.max(overviewDistance*1.45,780)
 cam.updateProjectionMatrix()
 r.setPixelRatio(Math.min(lightDevice?1.47:1.75,devicePixelRatio,Math.sqrt((lightDevice?1750000:3400000)/(innerWidth*innerHeight))))
 r.setSize(innerWidth,innerHeight)
 anim=null
 if(homeView||!prevAspect)reset()
 else{
  // Keep the current subject and its size relative to the shorter screen edge.
  const dist=oldSpan/(Math.tan(cam.fov*Math.PI/360)*Math.min(1,aspect))
  cam.position.copy(ctl.target).add(last.setLength(T.MathUtils.clamp(dist,ctl.minDistance,ctl.maxDistance)))
  ctl.update()
 }
 prevAspect=aspect;dirty=true
}
ctl.zoomToCursor=true;ctl.zoomSpeed=.86
ctl.enableDamping=true;ctl.dampingFactor=.16
function flushMotion(){
 ctl.enableDamping=false;ctl.update();ctl.enableDamping=true
}
function reset(){
 anim=null;flushMotion()
 ctl.target.copy(centerPoint);cam.position.copy(ctl.target).addScaledVector(defaultDir,overviewDistance)
 ctl.update();homeView=true;dirty=true
}
const panMin=new V(-452,0,-151),panMax=new V(-155,30,66)
function constrainTarget(){
 const t=ctl.target,before=t.clone()
 t.clamp(panMin,panMax)
 if(!inside(t.x,t.z,boundary)&&!(t.x>-169&&t.x<-152&&t.z>-67&&t.z<26)){
  let best=Infinity,X=t.x,Z=t.z
  for(let i=1;i<boundary.length;i++){
   let [x,z]=boundary[i-1],[u,v]=boundary[i],dx=u-x,dz=v-z
   let f=T.MathUtils.clamp(((t.x-x)*dx+(t.z-z)*dz)/(dx*dx+dz*dz),0,1)
   let dist=(t.x-x-dx*f)**2+(t.z-z-dz*f)**2
   if(dist<best){best=dist;X=x+dx*f;Z=z+dz*f}
  }
  t.x=X;t.z=Z
 }
 cam.position.add(t.clone().sub(before))
}
ctl.addEventListener('change',()=>{constrainTarget();dirty=true})
ctl.addEventListener('start',()=>{homeView=false;anim=null})
function focus(x,y){
 flushMotion()
 const ray=new T.Raycaster()
 ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},cam)
 const p=ray.intersectObjects(scene.children.filter(o=>o.userData.id>=0),false)[0]?.point||ray.ray.intersectPlane(new T.Plane(new V(0,1,0),0),new V())
 const dir=cam.position.clone().sub(ctl.target),distance=dir.length()
 if(!p||distance<overviewDistance*.48||(!inside(p.x,p.z,boundary)&&!(p.x>-169&&p.x<-152&&p.z>-67&&p.z<26))){reset();return}
 p.y=Math.min(p.y,26)
 homeView=false
 anim={start:performance.now(),a:ctl.target.clone(),b:p.clone(),distance,dir:dir.normalize(),end:Math.min(distance*.61,overviewDistance*(cam.aspect<.91?.425:.345))}
}
let tap,down,activePointers=new Set()
r.domElement.addEventListener('pointerdown',e=>{
 activePointers.add(e.pointerId)
 if(activePointers.size>1||e.button!==0){tap=down=null;return}
 down=[e.clientX,e.clientY]
})
r.domElement.addEventListener('pointercancel',e=>{activePointers.delete(e.pointerId);tap=down=null})
r.domElement.addEventListener('pointerup',e=>{
 activePointers.delete(e.pointerId)
 if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>7){tap=null;return}
 down=null
 let now=performance.now()
 if(tap&&now-tap.time<370&&Math.hypot(tap.x-e.clientX,tap.y-e.clientY)<24){focus(e.clientX,e.clientY);tap=null}
 else tap={time:now,x:e.clientX,y:e.clientY}
})
function loop(now){
 if(anim){
 let t=Math.min(1,Math.max(0,(now-anim.start)/610));t=t*t*(3-2*t)
 ctl.target.lerpVectors(anim.a,anim.b,t)
 cam.position.copy(ctl.target).addScaledVector(anim.dir,T.MathUtils.lerp(anim.distance,anim.end,t))
 dirty=true;if(t>=1)anim=null
 }
 ctl.update()
 if(dirty||changed){render();dirty=false;changed=false}
 requestAnimationFrame(loop)
}
window.onresize=resize;window.onkeydown=e=>{if(e.key==='Escape')reset()}
resize();requestAnimationFrame(loop)
