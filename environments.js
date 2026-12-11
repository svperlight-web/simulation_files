import * as T from 'three';
import {GLTFLoader} from './GLTFLoader.js';

// Local map import is optional; a repository-hosted GLB takes precedence on fresh devices.
const selectedIslands=new Map();
const islandFiles={beach:'Tropical_Island_Web.glb',winter:'Ice_Island.glb'};
function islandDB(){
 return new Promise((resolve,reject)=>{const r=indexedDB.open('fuel-lab-custom-maps',1);r.onupgradeneeded=()=>r.result.createObjectStore('maps');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
async function saveIsland(file,id){
 const bytes=await file.arrayBuffer();
 if(bytes.byteLength<20||new DataView(bytes).getUint32(0,true)!==0x46546c67)throw Error('Select a valid GLB file.');
 selectedIslands.set(id,bytes);
 try{const db=await islandDB();await new Promise((resolve,reject)=>{const tx=db.transaction('maps','readwrite');tx.objectStore('maps').put(bytes,id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();}catch(e){console.warn('Map available for this session only',e);}
}
async function loadIslandModel(id){
 const loader=new GLTFLoader();
 // Prefer an explicitly imported local version, then the repository asset.
 let bytes=selectedIslands.get(id);
 if(!bytes){try{const db=await islandDB();bytes=await new Promise((resolve,reject)=>{const r=db.transaction('maps').objectStore('maps').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();}catch(e){}}
 if(bytes)return loader.parseAsync(bytes,'');
 return loader.loadAsync(new URL('./'+islandFiles[id],import.meta.url).href);
}
function disposeIsland(island){
 const g=new Set(),m=new Set(),t=new Set();
 island.traverse(o=>{if(o.isMesh){g.add(o.geometry);for(const mat of Array.isArray(o.material)?o.material:[o.material]){m.add(mat);for(const v of Object.values(mat))if(v?.isTexture)t.add(v);}}});
 g.forEach(x=>x.dispose());m.forEach(x=>x.dispose());t.forEach(x=>x.dispose());
}

export const STANDARD_MAP='standard';
export const maps=[
 {id:STANDARD_MAP,name:'Standard REBUILT',desc:'Competition field · clear lighting · no scenery',icon:'▦',colors:['#263b50','#536273']},
 {id:'winter',name:'Alpine Frost',desc:'Snowy pines · icy blue haze · falling snow',icon:'❄',colors:['#527f9d','#d8edf5']},
 {id:'beach',name:'Coconut Coast',desc:'Turquoise ocean · palms · golden sand',icon:'☀',colors:['#087eaa','#efd199']}
];
export function carpetTexture(renderer){
 const c=document.createElement('canvas');c.width=c.height=256;
 const ctx=c.getContext('2d'),im=ctx.createImageData(256,256);
 let s=731;
 for(let i=0;i<im.data.length;i+=4){
  s=(Math.imul(s,1664525)+1013904223)>>>0;
  const x=(i/4)%256,y=Math.floor(i/1024);
  const n=96+(s>>>27)-16+((x%3===0&&y%2===0)?8:0);
  im.data.set([n,n+3,n+7,255],i);
 }
 ctx.putImageData(im,0,0);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()??1);
 return t;
}
export function chooseMap(menu,callback,{themedOnly=false}={}){
 const panel=document.createElement('div');
 panel.style.cssText='position:absolute;inset:0;z-index:5;overflow:auto;background:#111827;padding:clamp(16px,4vw,42px);color:white;border-radius:12px';
 const heading=document.createElement('h1');heading.textContent='Choose your arena';panel.append(heading);
 const sub=document.createElement('p');sub.textContent='Same competition field. A whole new atmosphere.';panel.append(sub);
 const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin:24px 0';
 for(const m of maps){
  if(themedOnly&&m.id===STANDARD_MAP)continue;
  const b=document.createElement('button');b.type='button';
  b.style.cssText='text-align:left;display:flex;flex-direction:column;gap:12px;padding:18px;min-height:170px;border:1px solid #ffffff44;border-radius:12px;color:white;background:linear-gradient(145deg,'+m.colors[0]+','+m.colors[1]+')';
  const icon=document.createElement('span');icon.textContent=m.icon;icon.style.fontSize='38px';
  const name=document.createElement('strong');name.textContent=m.name;name.style.fontSize='20px';
  const desc=document.createElement('span');desc.textContent=m.desc;
  b.append(icon,name,desc);b.onclick=()=>{panel.remove();callback(m.id);};grid.append(b);
 }
 panel.append(grid);
 const note=document.createElement('p');note.textContent='Optional: import either GLB once on this device.';
 for(const m of maps){
  if(m.id===STANDARD_MAP)continue;
  const custom=document.createElement('button');custom.type='button';custom.textContent='Import '+m.name+' (.glb)';
  const picker=document.createElement('input');picker.type='file';picker.accept='.glb,model/gltf-binary';picker.hidden=true;
  custom.onclick=()=>picker.click();
  picker.onchange=async()=>{const file=picker.files?.[0];if(!file)return;custom.disabled=true;note.textContent='Loading '+m.name+'…';try{await saveIsland(file,m.id);if(panel.isConnected){panel.remove();callback(m.id);}}catch(e){note.textContent=e.message||'Could not import map.';custom.disabled=false;}};
  panel.append(custom,picker);
 }
 panel.append(note);
 const back=document.createElement('button');back.textContent='Back';back.onclick=()=>panel.remove();panel.append(back);
 menu.append(panel);grid.firstChild.focus();
 menu.addEventListener('close',()=>panel.remove(),{once:true});
}
export function createEnvironments(scene,sun,hemi,mobile,adaptive=true){
 let group=null,water=null,snow=null,clock=0,waterTime=null,cheer=null,cheerItems=[];
 const motion={value:0};
 let seed=1;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const dummy=new T.Object3D();
 // Static render-only cells: gameplay objects never enter this registry.
 const CELL=mobile?8:6, chunks=[], frustum=new T.Frustum(), vp=new T.Matrix4();
 const stats={total:0,visible:0,culled:0,lod:[0,0,0],instances:0};
 function cells(items,x,z){
  const map=new Map();
  for(const item of items){const key=Math.floor(x(item)/CELL)+':'+Math.floor(z(item)/CELL);if(!map.has(key))map.set(key,[]);map.get(key).push(item);}
  return map.values();
 }
 function instance(geo,mat,items,parent,transform){
  const m=new T.InstancedMesh(geo,mat,items.length);
  items.forEach((a,i)=>{transform(a);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});
  m.computeBoundingSphere();m.receiveShadow=true;m.castShadow=!mobile;parent.add(m);return m;
 }
 function fromArray(a){dummy.position.set(...a.slice(0,3));dummy.scale.set(...(a[3]||[1,1,1]));dummy.rotation.set(...(a[4]||[0,0,0]));}
 function register(levels,count){
  const bounds=new T.Box3();
  for(const m of levels[0]){m.computeBoundingBox();bounds.union(m.boundingBox);}
  const sphere=bounds.getBoundingSphere(new T.Sphere());sphere.radius+=1.8; // conservative wind / camera edge margin
  levels.slice(1).flat().forEach(m=>{m.visible=false;});
  chunks.push({levels,count,sphere,level:0});
 }
 function updateChunks(camera){
  if(!camera)return;
  camera.updateMatrixWorld();vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(vp);
  stats.total=chunks.length;stats.visible=stats.culled=stats.instances=0;stats.lod.fill(0);
  const near=mobile?11:15,far=mobile?25:35;
  for(const ch of chunks){
   const d=camera.position.distanceTo(ch.sphere.center),on=!adaptive||frustum.intersectsSphere(ch.sphere);
   let n=ch.level;
   if(adaptive&&ch.levels.length>1){
    // Hysteresis prevents flicker when crossing a detail threshold.
    if(n===0&&d>near+1.5)n=d>far+2?2:1;
    else if(n===1){if(d<near-1.5)n=0;else if(d>far+2)n=2;}
    else if(n===2&&d<far-2)n=d<near-1.5?0:1;
   }
   ch.level=n;
   const shadow=!mobile&&(!adaptive||d<22);
   for(let k=0;k<ch.levels.length;k++)for(const m of ch.levels[k]){m.visible=on&&k===n;m.castShadow=shadow&&k===0;}
   if(on){stats.visible++;stats.lod[n]++;stats.instances+=ch.count;}else stats.culled++;
  }
 }

 function batch(geo,color,items,opts={}){
  const mat=new T.MeshStandardMaterial({color,roughness:.86,...opts});
  const mesh=new T.InstancedMesh(geo,mat,items.length);
  items.forEach((a,i)=>{dummy.position.set(...a.slice(0,3));dummy.scale.set(...(a[3]||[1,1,1]));dummy.rotation.set(...(a[4]||[0,0,0]));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.receiveShadow=true;mesh.castShadow=!mobile&&items.length<250;group.add(mesh);return mesh;
 }

 // Load each source mesh once, then instance its primitives across the landscape.
 const sourceCache=new Map();
 const assetRoot='https://raw.githubusercontent.com/Touhid-HZ/shooter-asset-library/1009454e3be1490de7e25a14191a3f3248b06a6d/assets/';
 function scatter(name,positions,white=false,fallback=[]){return populate(assetRoot+name+'.glb',positions,fallback,white);}
 const coastScale=[16.6,12.4],seaLevel=-.45;
 const coast=new T.Vector2(...coastScale);
 const islandDistance=(x,z)=>Math.hypot(x/coastScale[0],z/coastScale[1])+.048*Math.sin(Math.atan2(z,x)*5)+.033*Math.cos(Math.atan2(z,x)*9);
 const noise2=(x,z)=>Math.sin(x*.29+Math.sin(z*.21)*1.7)*.48+Math.sin(z*.47-x*.13)*.28+Math.sin(x*.91+z*.63)*.12;
 function terrainHeight(x,z,winter){
  if(winter){const d=Math.hypot(x/10,z/6),edge=T.MathUtils.smoothstep(d,1.1,2.5);return -.19+edge*(.62+noise2(x,z)*.75+1.3*Math.exp(-((x+18)**2+(z-13)**2)/100));}
  const d=islandDistance(x,z);
  const profile=-.13-.85*T.MathUtils.smoothstep(d,.73,1.17)+T.MathUtils.smoothstep(d,.25,.65)*(1-T.MathUtils.smoothstep(d,.65,.95))*(.24+noise2(x,z)*.40);
  // Flatten below the field carpet and its perimeter before adding dunes.
  const edge=Math.max(Math.abs(x)-8.4,Math.abs(z)-4.2);
  return T.MathUtils.lerp(Math.min(profile,-.16),profile,T.MathUtils.smoothstep(edge,0,1.35));
 }
 function groundMesh(winter){
  const size=winter?122:47,n=winter?(mobile?80:150):(mobile?64:116);
  const geo=new T.PlaneGeometry(size,size,n,n);geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position,col=new Float32Array(pos.count*3);
  const c=new T.Color(),a=new T.Color(winter?'#b6c9d9':'#c09b6b'),b=new T.Color(winter?'#f8faff':'#ddbd89'),wet=new T.Color('#887052');
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),z=pos.getZ(i),h=terrainHeight(x,z,winter);
   pos.setY(i,h);c.copy(a).lerp(b,T.MathUtils.clamp(.77+noise2(x,z)*.32,0,1));
   if(!winter)c.lerp(wet,T.MathUtils.smoothstep(-h,.26,.47)*.72);
   col.set([c.r,c.g,c.b],i*3);
  }
  geo.setAttribute('color',new T.BufferAttribute(col,3));geo.computeVertexNormals();
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.92});
  const target=group,asset=winter?'snow_02':'sand_02',base='https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/'+asset+'/'+asset;
  const loader=new T.TextureLoader();
  function loadMap(suffix,key,srgb){
   loader.load(base+suffix+'_1k.jpg',tex=>{
    if(group!==target){tex.dispose();return;}
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(size/2,size/2);tex.anisotropy=4;
    if(srgb)tex.colorSpace=T.SRGBColorSpace;
    m[key]=tex;m.needsUpdate=true;
   },undefined,()=>{});
  }
  if(winter){
   loadMap('_diff','map',true);
   if(!mobile){loadMap('_nor_gl','normalMap',false);m.normalScale.setScalar(.42);}
  }
  m.onBeforeCompile=sh=>{sh.vertexShader='varying vec3 groundP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngroundP=position;');sh.fragmentShader='varying vec3 groundP;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat texel=fract(sin(dot(floor(groundP.xz*96.),vec2(12.9898,78.233)))*43758.5453);float grain=mix(texel,.5,smoothstep(.004,.022,length(fwidth(groundP.xz))));float ripple=sin(dot(groundP.xz,vec2(15.,5.))+sin(groundP.z*2.1)*2.7);float mottling=sin(groundP.x*.9+cos(groundP.z*.73));diffuseColor.rgb*=.95+.10*grain+.024*ripple+.037*mottling;');};
  const mesh=new T.Mesh(geo,m);mesh.userData.ownsTextures=true;mesh.receiveShadow=true;group.add(mesh);
 }
 function grove(cx,cz,count,r,minH,maxH){
  const out=[];for(let i=0;i<count;i++){const a=random()*6.283,d=Math.sqrt(random())*r,x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;if(Math.abs(x)<10.2&&Math.abs(z)<6.4)continue;out.push([x,z,minH+random()*(maxH-minH),random()*6.283]);}return out;
 }
 function placeRing(count,rx,rz,minHeight,maxHeight,spread=2){
  const out=[];for(let i=0;i<count;i++){const ang=random()*6.283,r=1+random()*spread/Math.min(rx,rz);const x=Math.cos(ang)*rx*r,z=Math.sin(ang)*rz*r;if(Math.abs(x)<9.0&&Math.abs(z)<4.8)continue;out.push([x,z,minHeight+random()*(maxHeight-minHeight),random()*6.283]);}return out;
 }
 // V53 foliage: curved individual branch sprays instead of stacked cone silhouettes.
 function foliageGeometry(palm,low=false){
  const p=[],col=[],idx=[];const color=new T.Color();
  function ribbon(points,widths,base,tip){
   const k=p.length/3;
   for(let i=0;i<points.length;i++){const a=points[i],prev=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)],dx=next[0]-prev[0],dz=next[2]-prev[2],l=Math.hypot(dx,dz)||1;
    color.set(base).lerp(new T.Color(tip),i/(points.length-1));
    for(const s of [-1,1]){p.push(a[0]-dz/l*widths[i]*s,a[1],a[2]+dx/l*widths[i]*s);col.push(color.r,color.g,color.b);}
    if(i){const j=k+i*2;idx.push(j-2,j-1,j,j-1,j+1,j);}
   }
  }
  if(palm){
   for(let j=0;j<(low?7:11);j++){const a=j*2.39996,dx=Math.cos(a),dz=Math.sin(a),len=.30+random()*.15;
    const spine=t=>[dx*len*t,.97+.13*Math.sin(t*2.7)-.28*t*t,dz*len*t];
    ribbon([0,.24,.53,.78,1].map(spine),[.014,.016,.013,.006,0],'#456a2e','#a3b760');
    for(let k=1;k<19;k+=low?3:1){const t=k/20,[x,y,z]=spine(t);
     for(const side of [-1,1]){const w=.108*Math.sin(t*Math.PI)*side;
      ribbon([[x,y,z],[x+dx*.045-dz*w*.65,y-.025,z+dz*.045+dx*w*.65],[x+dx*.075-dz*w,y-.075,z+dz*.075+dx*w]],[.005,.012,0],'#305d2b','#9ab952');
     }
    }
   }
  }else{
   for(let j=0;j<22;j+=low?2:1){const t=j/23,y=.18+t*.79,a=j*2.39996,len=.29*Math.pow(1-t,.8)*( .75+random()*.35),dx=Math.cos(a),dz=Math.sin(a);
    for(let k=1;k<9;k+=low?2:1){const f=k/9,x=dx*len*f,z=dz*len*f,yy=y-.065*f+.045*f*f;
     for(const s of [-1,1]){const w=len*.32*Math.sin(f*Math.PI)*s;
      ribbon([[x,yy,z],[x+dx*len*.13-dz*w,yy+.015,z+dz*len*.13+dx*w],[x+dx*len*.24-dz*w*.85,yy+.035,z+dz*len*.24+dx*w*.85]],[.008,.025*(1-t*.6),0],'#23443d','#73978b');
      ribbon([[x,yy+.012,z],[x+dx*len*.13-dz*w,yy+.03,z+dz*len*.13+dx*w],[x+dx*len*.24-dz*w*.85,yy+.046,z+dz*len*.24+dx*w*.85]],[.003,.014*(1-t*.6),0],'#8ba9b1','#e4edf1');
     }
    }
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();return g;
 }
 // Distant foliage impostors: alpha-cutout crossed cards, not full 3D meshes.
 function treeCard(palm){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const x=canvas.getContext('2d');let s=palm?41:17;
  const rand=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  x.lineCap='round';x.strokeStyle='#6d5944';x.lineWidth=palm?6:9;x.beginPath();x.moveTo(128,253);x.quadraticCurveTo(130,140,128,22);x.stroke();
  if(palm){
   for(let j=0;j<11;j++){const sign=j%2?1:-1,l=35+rand()*65,dy=15+rand()*43;
    x.strokeStyle='#547536';x.lineWidth=3;x.beginPath();x.moveTo(128,25);x.quadraticCurveTo(128+sign*l*.7,4,128+sign*l,dy+33);x.stroke();
    for(let k=1;k<19;k++){const t=k/19,px=128+sign*l*t,py=25-22*Math.sin(t*Math.PI)+dy*t;
     x.strokeStyle=['#416a32','#789b48','#385f2e'][k%3];x.lineWidth=2.8;x.beginPath();x.moveTo(px,py);x.lineTo(px+sign*8,py+19*Math.sin(t*Math.PI)+3);x.stroke();}
   }
  }else{
   for(let j=0;j<24;j++){const t=j/24,y=18+t*211,w=9+79*t;
    for(const sign of [-1,1])for(let k=0;k<23;k++){const f=rand(),px=128+sign*w*f,py=y+f*17+(rand()-.5)*10;
     x.strokeStyle=['#375d51','#557a6c','#9cb5b1','#d6e3e6'][Math.floor(rand()*4)];x.lineWidth=2+rand()*3;x.beginPath();x.moveTo(px,py);x.lineTo(px+sign*(5+rand()*13),py+4+rand()*9);x.stroke();}
   }
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;
  const p=[],uv=[],idx=[];
  for(let k=0;k<2;k++){const a=k*Math.PI/2,dx=Math.cos(a)*.48,dz=Math.sin(a)*.48,i=p.length/3;p.push(-dx,0,-dz,dx,0,dz,dx,1.12,dz,-dx,1.12,-dz);uv.push(0,0,1,0,1,1,0,1);idx.push(i,i+1,i+2,i,i+2,i+3);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  return [g,new T.MeshBasicMaterial({map:t,alphaTest:.38,side:T.DoubleSide})];
 }
 function realisticTrees(places,palm){
  if(!places.length)return;
  const [card,cardMat]=treeCard(palm);
  const leafMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.85});
  leafMat.onBeforeCompile=sh=>{sh.uniforms.windTime=motion;sh.vertexShader='uniform float windTime;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=sin(windTime*1.4+position.y*8.)*.009*position.y*position.y;');};
  const bark=new T.MeshStandardMaterial({color:'#79634b',roughness:1});
  bark.onBeforeCompile=sh=>{sh.vertexShader='varying vec3 barkP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbarkP=position;');sh.fragmentShader='varying vec3 barkP;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat grooves=sin(atan(barkP.z,barkP.x)*31.+sin(barkP.y*19.)*2.);diffuseColor.rgb*=.78+.22*grooves*grooves;');};
  const trunk0=new T.CylinderGeometry(.30,.58,1,12,8),trunk1=new T.CylinderGeometry(.30,.58,1,6,1);
  const high=foliageGeometry(palm),low=foliageGeometry(palm,true);
  for(const subset of cells(places,a=>a[0],a=>a[1])){
   const items=subset.map(a=>[a[0],terrainHeight(a[0],a[1],!palm),a[1],[a[2],a[2],a[2]],[0,a[3],0]]);
   const trunks=subset.map(a=>[a[0],terrainHeight(a[0],a[1],!palm)+a[2]*(palm?.49:.46),a[1],[a[2]*(palm?.052:.045),a[2]*(palm?1.02:.92),a[2]*(palm?.052:.045)],[0,a[3],0]]);
   const leaf0=instance(high,leafMat,items,group,fromArray),wood0=instance(trunk0,bark,trunks,group,fromArray);
   const leaf1=instance(low,leafMat,items,group,fromArray),wood1=instance(trunk1,bark,trunks,group,fromArray);
   const imp=instance(card,cardMat,items,group,fromArray);imp.userData.ownsTextures=true;imp.receiveShadow=false;
   register([[leaf0,wood0],[leaf1,wood1],[imp]],subset.length);
  }
 }
 // Load only bounded-size CC0 photogrammetry assets; retain existing props if unavailable.
 async function photoAsset(id,placements,winter){
  const target=group;
  try{
   const res=await fetch('https://api.polyhaven.com/files/'+id);if(!res.ok)return;
   const data=await res.json(),formats=data.gltf?.['1k']||data.gltf?.['2k'];if(!formats)return;
   const candidates=Object.values(formats).filter(f=>f?.url&&/\.gltf$|\.glb$/i.test(f.url));
   const f=candidates[0];if(!f||!f.size||f.size>2500000)return;
   const deps=Object.values(f.include||{});if(deps.reduce((n,d)=>n+(d.size||0),0)>6500000)return;
   if(group!==target)return;
   await populate(f.url,placements,[],winter);
  }catch(e){console.warn('Optional photogrammetry unavailable',id);}
 }
 function frozenStream(){
  const vertices=[],uv=[],indices=[];
  for(let i=0;i<=100;i++){
   const x=-33+i*.66,z=10+2.3*Math.sin(x*.19)+.6*Math.sin(x*.47),w=1.2+.32*Math.cos(x*.33);
   for(const side of [-1,1]){const zz=z+w*side;vertices.push(x,terrainHeight(x,zz,true)+.035,zz);uv.push(i/12,(side+1)/2);}
   if(i<100){const k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const m=new T.MeshStandardMaterial({color:'#409dbf',roughness:.28,metalness:.12,side:T.DoubleSide});
  m.onBeforeCompile=sh=>{sh.vertexShader='varying vec2 iceUV;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\niceUV=uv;');sh.fragmentShader='varying vec2 iceUV;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat n=sin(iceUV.x*14.+sin(iceUV.y*13.))+sin(iceUV.y*24.-iceUV.x*7.); float crack=1.-smoothstep(.02,.09,abs(n)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.92,.99),crack*.55);');};
  const mesh=new T.Mesh(g,m);mesh.receiveShadow=true;group.add(mesh);
 }
 function ridge(){
  for(let layer=0;layer<3;layer++){
   const radius=32+layer*12,n=mobile?96:192,rows=10,verts=[],colors=[],idx=[];
   const rock=new T.Color(layer===0?'#647787':'#91a6bb'),white=new T.Color(layer===0?'#eff5fa':'#d1e1ef'),cc=new T.Color();
   for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
    const a=i/n*Math.PI*2,r=radius+(j/rows-.5)*19;
    const peak=(.54+.23*Math.sin(a*5+layer*1.4)+.14*Math.sin(a*11+1)+.09*Math.cos(a*19))*(layer===0?19:27+layer*4);
    const profile=Math.pow(Math.max(0,1-Math.abs(j/rows-.56)*1.95),1.35);
    const x=Math.cos(a)*r,z=Math.sin(a)*r,h=-1.5+peak*profile+profile*(Math.sin(x*.68+z*.39)*1.1+Math.cos(z*.91)*.63);
    verts.push(x,h,z);cc.copy(rock).lerp(white,T.MathUtils.smoothstep(h+Math.sin(a*23+j*.7)*1.6,peak*.28,peak*.70));colors.push(cc.r,cc.g,cc.b);
    if(j<rows&&i<n){const k=j*(n+1)+i;idx.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);}
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();
   group.add(new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.98,side:T.DoubleSide})));
  }
 }
 function hut(x,z){
  const timber=new T.MeshStandardMaterial({color:'#92704d',roughness:.92}),dark=new T.MeshStandardMaterial({color:'#4f3931',roughness:.9}),roof=new T.MeshStandardMaterial({color:'#a64e37',roughness:.88}),trim=new T.MeshStandardMaterial({color:'#237d7d',roughness:.9});
  function part(w,h,d,px,py,pz,mat,rx=0,rz=0){const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x+px,py,z+pz);m.rotation.set(rx,0,rz);m.castShadow=!mobile;m.receiveShadow=true;group.add(m);}
  part(3.7,.18,3.2,0,.48,0,dark);
  for(let i=0;i<14;i++){part(.23,2.25,.13,-1.48+i*.23,1.65,-1.15,timber);part(.23,2.25,.13,-1.48+i*.23,1.65,1.15,timber);}
  for(let i=0;i<10;i++){part(.13,2.25,.23,-1.59,1.65,-1.02+i*.23,timber);part(.13,2.25,.23,1.59,1.65,-1.02+i*.23,timber);}
  for(const side of [-1,1]){part(2.1,.16,3.1,side*.91,3.15,0,roof,0,-side*.48);for(let j=0;j<8;j++)part(2.13,.065,.05,side*.91,3.25,-1.4+j*.4,dark,0,-side*.48);}
  part(.85,1.7,.09,0,1.38,-1.24,dark);part(.92,.08,.12,0,2.27,-1.3,trim);
  for(const side of [-1,1]){part(.64,.67,.09,side*1.03,1.75,-1.24,trim);part(.41,.45,.10,side*1.03,1.75,-1.3,dark);}
  for(let j=0;j<3;j++)part(1.2,.15,.35,0,.11+j*.15,-2.1+j*.28,timber);
 }

 async function populate(url,placements,fallback,winter){
  if(!placements.length)return true;
  const target=group;
  try{
   if(!sourceCache.has(url))sourceCache.set(url,new GLTFLoader().loadAsync(url).catch(e=>{sourceCache.delete(url);throw e;}));
   const {scene:model}=await sourceCache.get(url);
   if(group!==target)return false;
   model.updateMatrixWorld(true);
   const bounds=new T.Box3().setFromObject(model),height=bounds.max.y-bounds.min.y;
   if(!(height>0))return false;
   const output=new T.Group();
   model.traverse(node=>{
    if(!node.isMesh)return;
    const geometry=node.geometry.clone().applyMatrix4(node.matrixWorld);
    geometry.translate(-(bounds.min.x+bounds.max.x)/2,-bounds.min.y,-(bounds.min.z+bounds.max.z)/2);
    const cloneMaterial=source=>{const material=source.clone();
     if(winter&&/leaf|leaves|needle/i.test(material.name)&&material.color)material.color.lerp(new T.Color('#dceaf3'),.40);
     if('roughness' in material)material.roughness=Math.max(.65,material.roughness);
     return material;};
    const material=Array.isArray(node.material)?node.material.map(cloneMaterial):cloneMaterial(node.material);
    for(const subset of cells(placements,p=>p[0],p=>p[1])){
     const instances=instance(geometry,material,subset,output,p=>{const scale=p[2]/height;dummy.position.set(p[0],p[4]??terrainHeight(p[0],p[1],winter),p[1]);dummy.rotation.set(0,p[3],0);dummy.scale.setScalar(scale);});
     register([[instances]],subset.length);
    }
   });
   if(output.children.length){target.add(output);fallback.forEach(m=>m.visible=false);return true;}return false;
  }catch(e){console.warn('Nature model unavailable; keeping local fallback',e);return false;}
 }

 function plane(size,y,color){const mesh=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshStandardMaterial({color,roughness:.9}));mesh.rotation.x=-Math.PI/2;mesh.position.y=y;mesh.receiveShadow=true;group.add(mesh);return mesh;}
 function clear(){
  chunks.length=0;stats.total=stats.visible=stats.culled=stats.instances=0;stats.lod.fill(0);
  if(!group)return;
  scene.remove(group);const geometries=new Set(),materials=new Set(),textures=new Set();
  group.traverse(o=>{if(o.isInstancedMesh)o.dispose?.();if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!m)continue;materials.add(m);if(o.userData.ownsTextures){if(m.map)textures.add(m.map);if(m.normalMap)textures.add(m.normalMap);if(m.roughnessMap)textures.add(m.roughnessMap);if(m.metalnessMap)textures.add(m.metalnessMap);}}});
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
  group=null;water=null;snow=null;waterTime=null;cheer=null;cheerItems=[];
 }
 function apply(id,mode){
  if(id==='worlds')id='winter';
  clear();clock=0;seed=781;
  if(id===STANDARD_MAP&&mode==='field'){
   scene.background.set('#1c2735');
   scene.fog.color.copy(scene.background);scene.fog.density=0;
   sun.color.set('#fff7ee');sun.intensity=2.55;sun.userData.offset=[-4,13,5];
   hemi.color.set('#e1ecff');hemi.groundColor.set('#6d7987');hemi.intensity=.89;
   sun.shadow.radius=2;scene.environmentIntensity=.58;
   // Surround the existing field with a matte apron. Nothing is added to
   // the playable geometry, and this branch never loads a custom island.
   group=new T.Group();group.name='Standard REBUILT apron';scene.add(group);
   plane(100,-.055,'#273341');
   return;
  }
  const indoor=id==='worlds'||mode!=='field';
  scene.background.set(indoor?'#080e20':id==='winter'?'#bfd8e8':'#81c8ec');
  scene.fog.color.copy(scene.background);scene.fog.density=indoor?.027:id==='winter'?.031:.018;
  sun.color.set(indoor?'#fff4e8':id==='winter'?'#e9f5ff':'#fff2d8');sun.intensity=indoor?3.5:id==='winter'?2.65:2.7;
  hemi.color.set(indoor?'#a9bfff':id==='winter'?'#dcefff':'#d1f5ff');hemi.groundColor.set(indoor?'#252c48':id==='winter'?'#79b5da':'#bba381');hemi.intensity=indoor?.22:id==='winter'?1.05:1.0;
  scene.environmentIntensity=indoor?.25:id==='winter'?.55:.48;
  sun.userData.offset=indoor?[-3,15,2]:id==='winter'?[-10,9,5]:[-9,8,-7];
  scene.fog.density=indoor?.012:id==='winter'?.022:.0065;
  sun.shadow.radius=2;
  if(mode!=='field')return;
  group=new T.Group();scene.add(group);
  const sky=new T.Mesh(new T.SphereGeometry(112,40,24),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(id==='winter'?'#568fb6':'#167abf')},bottom:{value:new T.Color(id==='winter'?'#e3eaf1':'#c5e9ef')},time:motion,winter:{value:id==='winter'?1:0}},
   vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec3 v; uniform vec3 top,bottom; uniform float time,winter;
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
   float fbm(vec2 p){return .55*noise(p)+.27*noise(p*2.05)+.13*noise(p*4.1)+.05*noise(p*8.2);}
   void main(){vec3 d=normalize(v);vec3 c=mix(bottom,top,smoothstep(-.08,.72,d.y));
    float s=max(0.,dot(d,normalize(vec3(-.55,.46,-.55))));c+=vec3(.26,.19,.10)*pow(s,12.)+vec3(1.,.85,.55)*pow(s,650.);
    vec2 p=d.xz/max(.18,d.y+.22)*1.8+vec2(time*.012,0.);float f=fbm(p);
    float cl=smoothstep(.47,.75,f)*smoothstep(.02,.23,d.y);c=mix(c,mix(vec3(.68,.76,.85),vec3(.97,.98,1.),smoothstep(.45,.7,f)),cl*(.85+winter*.12));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`
  }));sky.renderOrder=-100;group.add(sky);
  const box=new T.BoxGeometry(1,1,1);
  if(id==='worlds'){
   plane(120,-.28,'#202737');
   const tiers=[],people=[],rails=[],lights=[];
   for(const side of [-1,1])for(let row=0;row<11;row++){
    const z=side*(7+row*.73),y=.15+row*.43;
    tiers.push([0,y,z,[25,.55,1]]);
    rails.push([0,y+.31,z-side*.43,[25,.045,.045]]);
    for(let j=0;j<(mobile?32:64);j++)people.push([-12+j*(24/(mobile?31:63)),y+.66,z,[.23,.48,.23]]);
   }
   batch(box,'#353f56',tiers);batch(new T.BoxGeometry(1,1,1),'#77869c',rails);
   const bodies=people.map(a=>[a[0],a[1]-.06,a[2],[.31,.39,.22]]);
   const crowd=batch(new T.SphereGeometry(.5,10,8),'#ffffff',bodies);
   const heads=people.map(a=>[a[0],a[1]+.24,a[2],[.20,.23,.20]]);
   const faces=batch(new T.SphereGeometry(.5,10,8),'#ffffff',heads);
   const skin=['#e6b68b','#a96d49','#77462f','#f1c9a7','#c78c65'];
   heads.forEach((_,i)=>faces.setColorAt(i,new T.Color(skin[Math.floor(random()*skin.length)])));
   const hair=heads.map(a=>[a[0],a[1]+.065,a[2],[.205,.12,.205]]);
   batch(new T.SphereGeometry(.5,10,6),'#342d2a',hair);
   const legs=[],arms=[],seats=[];
   people.forEach((a,i)=>{const side=Math.sign(a[2]);for(const dx of [-.08,.08])legs.push([a[0]+dx,a[1]-.27,a[2]-side*.13,[.105,.27,.13],[side*.7,0,0]]);for(const dx of [-.18,.18])arms.push([a[0]+dx,a[1]-.025,a[2],[.10,.30,.10],[0,0,dx>0?.28:-.28]]);seats.push([a[0],a[1]-.27,a[2]+side*.13,[.34,.38,.10]]);if(i%13===0)cheerItems.push([a[0]+.18,a[1]+.19,a[2],[.10,.32,.10]]);});
   batch(new T.CapsuleGeometry(.5,.5,3,8),'#26354b',legs);
   batch(new T.CapsuleGeometry(.5,.7,3,8),'#a5aebc',arms);
   batch(new T.BoxGeometry(1,1,1),'#475574',seats);
   cheer=batch(new T.CapsuleGeometry(.5,.7,3,8),'#e5ac80',cheerItems);
   const palette=['#2864bb','#bc3b57','#27364e','#8499b6','#e6b94e'];
   people.forEach((_,i)=>crowd.setColorAt(i,new T.Color(palette[Math.floor(random()*palette.length)])));
   const banners=[],trusses=[];
   for(const side of [-1,1])for(let x=-14;x<=14;x+=4){trusses.push([x,5.6,side*16,[.13,11,.13]]);banners.push([x,6.5,side*15.9,[2.7,1.1,.05]]);}
   batch(new T.BoxGeometry(1,1,1),'#536079',trusses,{metalness:.5});
   const signs=batch(new T.BoxGeometry(1,1,1),'#ffffff',banners,{emissive:'#34436c',emissiveIntensity:.4});
   banners.forEach((_,i)=>signs.setColorAt(i,new T.Color(i%2?'#cd365d':'#346de2')));
   for(const z of [-9,9]){lights.push([0,9,z,[30,.24,.3]]);for(let x=-13;x<=13;x+=2)lights.push([x,8.8,z,[.75,.15,.36]]);}
   batch(new T.BoxGeometry(1,1,1),'#d7e7ff',lights,{emissive:'#a4bdff',emissiveIntensity:1.5});
   batch(new T.BoxGeometry(1,1,1),'#171e32',[[0,9,-20,[48,18,.5]],[0,9,20,[48,18,.5]],[-24,9,0,[.5,18,40]],[24,9,0,[.5,18,40]]]);
   for(const side of [-1,1]){const l=new T.PointLight(side<0?'#244cff':'#ff2448',95,18,2);l.position.set(side*6,4,side*9);group.add(l);}
   
// Render-only championship venue dressing.
   const beams=[],posts=[],drapes=[],tables=[],cases=[],steps=[],leds=[];
   for(const side of [-1,1]){
    for(let x=-20;x<=20;x+=4){posts.push([x,5.5,side*19,[.22,11,.22]]);beams.push([x,11,0,[.18,.32,38]]);}
    for(const x of [-14,14]){
     for(let i=0;i<11;i++)steps.push([x,.05+i*.43,side*(6.6+i*.73),[1.3,.42,.72]]);
     drapes.push([x,1.5,side*5.8,[2.8,3,.1]]);
    }
    for(let i=0;i<5;i++){const x=-9+i*4.5;tables.push([x,.75,side*5.1,[1.5,.12,.65]]);cases.push([x,.31,side*5.1,[.8,.6,.5]]);}
    leds.push([0,.08,side*6.1,[24,.06,.06]]);
   }
   for(const z of [-18,-9,0,9,18])beams.push([0,11,z,[44,.32,.18]]);
   batch(new T.BoxGeometry(1,1,1),'#303849',beams,{metalness:.7});
   batch(new T.BoxGeometry(1,1,1),'#394658',posts,{metalness:.6});
   batch(new T.BoxGeometry(1,1,1),'#171d2c',drapes);
   batch(new T.BoxGeometry(1,1,1),'#465367',tables);
   batch(new T.BoxGeometry(1,1,1),'#202832',cases,{metalness:.35});
   batch(new T.BoxGeometry(1,1,1),'#788398',steps);
   const strips=batch(new T.BoxGeometry(1,1,1),'#ffffff',leds,{emissive:'#5575ee',emissiveIntensity:2});
   leds.forEach((_,i)=>strips.setColorAt(i,new T.Color(i?'#ff5b66':'#527eff')));
   // Large video-wall graphics are procedural, with no external downloads.
   const display=document.createElement('canvas');display.width=1024;display.height=512;
   const cx=display.getContext('2d');
   cx.fillStyle='#0b1329';cx.fillRect(0,0,1024,512);
   cx.fillStyle='#2355b7';cx.fillRect(0,285,512,227);cx.fillStyle='#bd344d';cx.fillRect(512,285,512,227);
   cx.textAlign='center';cx.fillStyle='#fff';cx.font='bold 34px Arial';cx.fillText('FIRST ROBOTICS COMPETITION',512,66);
   cx.font='bold 94px Arial';cx.fillText('REBUILT',512,174);cx.font='bold 36px Arial';cx.fillText('WORLD CHAMPIONSHIP  /  EINSTEIN',512,235);
   cx.font='bold 52px Arial';cx.fillText('BLUE ALLIANCE',256,415);cx.fillText('RED ALLIANCE',768,415);
   const screenTexture=new T.CanvasTexture(display);screenTexture.colorSpace=T.SRGBColorSpace;
   for(const side of [-1,1]){
    const screen=new T.Mesh(new T.PlaneGeometry(7.8,3.9),new T.MeshBasicMaterial({map:screenTexture,side:T.DoubleSide}));
    screen.position.set(0,7.7,side*14.8);screen.rotation.y=side>0?Math.PI:0;group.add(screen);
    const backing=new T.Mesh(new T.BoxGeometry(8,.4,.4),new T.MeshStandardMaterial({color:'#151a25'}));backing.position.set(0,9.8,side*14.8);group.add(backing);
   }

   for(const x of [-6,0,6]){const l=new T.SpotLight('#f3f7ff',180,24,.48,.65,2);l.position.set(x,10,0);l.target.position.set(x,0,0);group.add(l,l.target);}
  }else if(id==='winter'){
   const target=group;
   const fallback=()=>{if(group!==target)return;
   groundMesh(true);ridge();frozenStream();
   photoAsset('tree_stump_01',[[-12,8,.65,.4],[13,-8,.5,2]],true);
   photoAsset('rock_09',[[-14,-8,1.1,.5],[15,8,.85,1.4]],true);
   scatter('nature/q-nature150-woodlog-snow',[[-12,7,.63,.65],[-13,9,.48,1.8],[12,-8,.56,2.2]],true);
   scatter('nature/q-nature150-rock-snow-6',[...grove(-15,8,10,4,.7,2.2),...grove(16,-8,9,4,.65,1.7)],true);
   scatter('nature/q-nature150-bush-snow-2',[...grove(-13,-8,25,5,.24,.7),...grove(13,9,24,4,.3,.9)],true);
   realisticTrees([...grove(-23,-15,mobile?12:28,9,4,9),...grove(22,15,mobile?12:28,9,4,9)],false);
   const peaks=[],drifts=[],cabins=[],roofs=[],windows=[];
   for(let i=0;i<19;i++){const a=i*Math.PI*2/19,r=38+random()*8;peaks.push([Math.cos(a)*r,3,Math.sin(a)*r,[9+random()*8,9+random()*13,9+random()*8],[0,random()*6,0]]);}
   // Mountain silhouettes come from continuous terrain ridge.
   for(let i=0;i<70;i++){const a=random()*6.283,r=12+random()*14;drifts.push([Math.cos(a)*r,-.2,Math.sin(a)*r,[1+random()*3,.4+random()*.4,1+random()*2]]);}
   batch(new T.SphereGeometry(.5,12,8),'#f1f6fa',drifts);
   for(const z of [-10,10]){cabins.push([11,1,z,[3,2,2.6]]);roofs.push([11,2.35,z,[3.8,1.2,3.5],[0,Math.PI/2,0]]);windows.push([9.49,1.2,z,[.03,.7,.8]]);}
   batch(new T.BoxGeometry(1,1,1),'#795643',cabins);
   batch(new T.CylinderGeometry(0,.7,1,4,1), '#f0f5fa',roofs);
   batch(new T.BoxGeometry(1,1,1),'#ffcd88',windows,{emissive:'#ffae4e',emissiveIntensity:1.1});
   const trunks=[],needles=[],caps=[],rocks=[],pinePlaces=[];
   for(let i=0;i<(mobile?50:100);i++){
    const a=random()*Math.PI*2,r=12+Math.pow(random(),.78)*28,x=Math.cos(a)*r,z=Math.sin(a)*r;
    if(Math.abs(x)<9.6&&Math.abs(z)<5.8)continue;
    const h=4+random()*6;pinePlaces.push([x,z,h,random()*6.28]);trunks.push([x,h*.25-.2,z,[.18,h*.5,.18]]);
    for(let k=0;k<4;k++){const w=h*(.34-k*.055),y=h*(.32+k*.17);needles.push([x,y,z,[w,h*.39,w]]);caps.push([x,y+h*.07,z,[w*.85,h*.31,w*.85]]);}
    rocks.push([x,.04,z,[.6+random(),.35,.7]]);
   }
   realisticTrees(pinePlaces,false);
   scatter('nature/q-nature150-rock-snow-4',placeRing(mobile?28:65,10,6,.35,1.5,14),true);
   scatter('nature/q-nature150-bush-snow-1',placeRing(mobile?35:95,10,6,.25,.8,16),true);
   scatter('nature/q-nature150-rock-snow-2',placeRing(35,10,6,.4,1.1,8),true);
   /* Snow rocks supplied by imported models. */
   const p=new Float32Array((mobile?130:350)*3);
   for(let i=0;i<p.length;i+=3){p[i]=(random()-.5)*48;p[i+1]=random()*16;p[i+2]=(random()-.5)*40;}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));
   snow=new T.Points(g,new T.PointsMaterial({color:'#ffffff',size:.045,transparent:true,opacity:.8,depthWrite:false}));group.add(snow);
   };
   loadIslandModel('winter').then(({scene:island})=>{
    if(group!==target){disposeIsland(island);return;}
    island.position.set(0,-1.1,0);
    island.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=!mobile&&!/lake|terrain/i.test(o.name);o.userData.ownsTextures=true;}});
    target.add(island);
   }).catch(e=>{console.warn('Ice island unavailable; retaining original winter',e);fallback();});
  }else{
   const target=group;
   const fallback=()=>{
    if(group!==target)return;
    water=plane(190,seaLevel,'#139eae');
   waterTime={value:0};
   water.material.dispose();
   water.material=new T.ShaderMaterial({uniforms:{uTime:waterTime,uCoast:{value:coast}},vertexShader:`varying vec3 wp; void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,fragmentShader:`uniform float uTime; uniform vec2 uCoast; varying vec3 wp;
   float wave(vec2 p){return sin(dot(p,vec2(1.8,1.1))+uTime*.85)+.52*sin(dot(p,vec2(-2.7,3.4))-uTime*1.15)+.22*sin(dot(p,vec2(8.2,5.9))+uTime*1.8)+.12*sin(dot(p,vec2(-13.,11.))-uTime*2.2);}
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
   void main(){vec2 p=wp.xz;float h=wave(p);float dx=(wave(p+vec2(.04,0.))-h)/.04;float dz=(wave(p+vec2(0.,.04))-h)/.04;
    vec3 n=normalize(vec3(-dx*.036,1.,-dz*.036)),v=normalize(cameraPosition-wp);float fr=.025+.975*pow(1.-max(dot(n,v),0.),5.);
    float a=atan(p.y,p.x),d=length(p/uCoast)+.048*sin(a*5.)+.033*cos(a*9.);
    float depth=smoothstep(.99,1.64,d);vec3 sand=vec3(.37,.29,.17),lagoon=vec3(.012,.36,.31),ocean=vec3(.006,.076,.17);
    vec3 c=mix(mix(sand,lagoon,smoothstep(.91,1.17,d)),ocean,depth);
    vec2 q=p*3.7+vec2(sin(p.y*1.3+uTime*.4),cos(p.x*1.6-uTime*.42))*.7;float caustic=pow(1.-abs(sin(q.x+sin(q.y))*sin(q.y+sin(q.x))),10.);
    c+=vec3(.09,.13,.09)*caustic*(1.-depth)*smoothstep(.88,.98,d);
    vec3 reflection=mix(vec3(.23,.46,.62),vec3(.08,.28,.53),clamp(reflect(-v,n).y,0.,1.));c=mix(c,reflection,fr);
    vec3 l=normalize(vec3(-9.,8.,-7.));float spec=pow(max(dot(normalize(l+v),n),0.),120.);c+=vec3(1.,.83,.52)*spec*.85;
    float ripple=.009*sin(a*12.+uTime*1.15)+.004*sin(a*29.-uTime*.85);
    float surge=.015*(.5+.5*sin(uTime*.95+a*3.));
    float shore=d-.909-ripple;
    float foam=(1.-smoothstep(.004,.018,abs(shore-surge)))*smoothstep(.22,.68,noise(p*5.+uTime*.17));
    float breakers=sin(shore*137.+uTime*1.8);
    foam+=.32*smoothstep(.74,.98,breakers)*smoothstep(.012,.04,shore)*(1.-smoothstep(.046,.128,shore))*smoothstep(.28,.69,noise(p*3.3));
    c=mix(c,vec3(.84,.94,.88),clamp(foam,0.,1.));c=mix(c,vec3(.42,.63,.75),smoothstep(33.,88.,distance(cameraPosition,wp))*.75);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`});
   const umbrellas=[],poles=[],chairs=[],rocks=[];
   for(const z of [-6.3,6.3])for(const x of [-7,0,7]){umbrellas.push([x,1.55,z,[1.7,.45,1.7]]);poles.push([x,.68,z,[.045,1.4,.045]]);chairs.push([x+.7,.12,z,[.65,.18,1.2],[0,.4,0]]);}
   const shades=batch(new T.ConeGeometry(.5,1,24),'#ffffff',umbrellas);umbrellas.forEach((_,i)=>shades.setColorAt(i,new T.Color(i%2?'#ec7356':'#ffe4a2')));
   batch(new T.CylinderGeometry(.5,.5,1,8),'#e6dcc7',poles);
   batch(new T.BoxGeometry(1,1,1),'#57a6aa',chairs);
   for(let i=0;i<35;i++){const a=random()*6.283;rocks.push([12.5*Math.cos(a),-.27,8.5*Math.sin(a),[.4+random(),.3+random()*.35,.4+random()],[0,random()*6,0]]);}
   batch(new T.IcosahedronGeometry(.5,1),'#a8a399',rocks);
   groundMesh(false);hut(12.2,1.4);
   const palmPlaces=[];
   for(let i=0;i<24;i++){
    const a=i*Math.PI*2/24,x=Math.cos(a)*(12.6+random()),z=Math.sin(a)*(8.5+random());
    if((Math.abs(x)<9.2&&Math.abs(z)<5.2)||(x>8.6&&Math.abs(z-1.4)<2.3))continue;
    if(terrainHeight(x,z,false)>seaLevel+.08)palmPlaces.push([x,z,3.6+random()*2.1,random()*6.28]);
   }
   realisticTrees(palmPlaces,true);
   const scrub=placeRing(mobile?28:54,10,5.9,.2,.55,2.2)
    .filter(([x,z])=>terrainHeight(x,z,false)>seaLevel+.16)
    .map(([x,z,h,yaw])=>[x,terrainHeight(x,z,false)+h*.23,z,[h*1.6,h*.75,h],[0,yaw,0]]);
   if(scrub.length){
    const plants=batch(new T.IcosahedronGeometry(.5,1),'#ffffff',scrub);
    const greens=['#798144','#5f7542','#889154','#6f814c'].map(color=>new T.Color(color));
    scrub.forEach((_,i)=>plants.setColorAt(i,greens[i%greens.length]));
   }

   };
   loadIslandModel('beach').then(({scene:island})=>{
    island.position.set(0,-1.60,-6);
    island.updateMatrixWorld(true);
    if(group!==target){disposeIsland(island);return;}
    island.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=!mobile&&!/Ocean|Terrain|foam/i.test(o.name);o.userData.ownsTextures=true;}});
    target.add(island);
   }).catch(e=>{console.warn('Island unavailable; retaining original beach',e);fallback();});
  }
 }
 function update(dt,camera){
  clock+=dt;motion.value=clock;updateChunks(camera);
  if(snow){const a=snow.geometry.attributes.position;for(let i=0;i<a.count;i++){a.array[i*3]+=(.22+.12*Math.sin(clock*.8+i))*dt;a.array[i*3+1]-=(.42+(i%7)*.05)*dt;if(a.array[i*3+1]<0)a.array[i*3+1]=16;if(a.array[i*3]>24)a.array[i*3]=-24;}a.needsUpdate=true;}
  if(waterTime)waterTime.value=clock;
  if(cheer){cheerItems.forEach((a,i)=>{dummy.position.set(...a.slice(0,3));dummy.scale.set(...a[3]);dummy.rotation.set(0,0,Math.sin(clock*3+i)*.6);dummy.updateMatrix();cheer.setMatrixAt(i,dummy.matrix);});cheer.instanceMatrix.needsUpdate=true;}
 }
 return {apply,update,clear,stats};
}
