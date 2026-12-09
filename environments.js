import * as T from 'three';

export const maps=[
 {id:'worlds',name:'Worlds Championship',desc:'Arena lights · grandstands · championship night',icon:'🏆',colors:['#121b38','#794a9e']},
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
  const n=112+(s>>>27)-16+((x%3===0&&y%2===0)?8:0);
  im.data.set([n,n+3,n+7,255],i);
 }
 ctx.putImageData(im,0,0);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()??1);
 return t;
}
export function chooseMap(menu,callback){
 const panel=document.createElement('div');
 panel.style.cssText='position:absolute;inset:0;z-index:5;overflow:auto;background:#111827;padding:clamp(16px,4vw,42px);color:white;border-radius:12px';
 const heading=document.createElement('h1');heading.textContent='Choose your arena';panel.append(heading);
 const sub=document.createElement('p');sub.textContent='Same competition field. A whole new atmosphere.';panel.append(sub);
 const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin:24px 0';
 for(const m of maps){
  const b=document.createElement('button');b.type='button';
  b.style.cssText='text-align:left;display:flex;flex-direction:column;gap:12px;padding:18px;min-height:170px;border:1px solid #ffffff44;border-radius:12px;color:white;background:linear-gradient(145deg,'+m.colors[0]+','+m.colors[1]+')';
  const icon=document.createElement('span');icon.textContent=m.icon;icon.style.fontSize='38px';
  const name=document.createElement('strong');name.textContent=m.name;name.style.fontSize='20px';
  const desc=document.createElement('span');desc.textContent=m.desc;
  b.append(icon,name,desc);b.onclick=()=>{panel.remove();callback(m.id);};grid.append(b);
 }
 panel.append(grid);const back=document.createElement('button');back.textContent='Back';back.onclick=()=>panel.remove();panel.append(back);
 menu.append(panel);grid.firstChild.focus();
 menu.addEventListener('close',()=>panel.remove(),{once:true});
}
export function createEnvironments(scene,sun,hemi,mobile){
 let group=null,water=null,snow=null,clock=0,waterTime=null,cheer=null,cheerItems=[];
 let seed=1;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const dummy=new T.Object3D();
 function batch(geo,color,items,opts={}){
  const mat=new T.MeshStandardMaterial({color,roughness:.86,...opts});
  const mesh=new T.InstancedMesh(geo,mat,items.length);
  items.forEach((a,i)=>{dummy.position.set(...a.slice(0,3));dummy.scale.set(...(a[3]||[1,1,1]));dummy.rotation.set(...(a[4]||[0,0,0]));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.receiveShadow=true;group.add(mesh);return mesh;
 }
 function plane(size,y,color){const mesh=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshStandardMaterial({color,roughness:.9}));mesh.rotation.x=-Math.PI/2;mesh.position.y=y;mesh.receiveShadow=true;group.add(mesh);return mesh;}
 function clear(){if(!group)return;scene.remove(group);group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});group=null;water=null;snow=null;waterTime=null;cheer=null;cheerItems=[];}
 function apply(id,mode){
  clear();clock=0;seed=781;
  const indoor=id==='worlds'||mode!=='field';
  scene.background.set(indoor?'#202b43':id==='winter'?'#bfd8e8':'#81c8ec');
  scene.fog.color.copy(scene.background);scene.fog.density=indoor?.027:id==='winter'?.031:.018;
  sun.color.set(indoor?'#fff4e8':id==='winter'?'#e9f5ff':'#fff0ce');sun.intensity=indoor?2.5:2.25;
  hemi.color.set(indoor?'#a9bfff':id==='winter'?'#dcefff':'#d1f5ff');hemi.groundColor.set(indoor?'#64749a':id==='winter'?'#a9c7dc':'#d3b17a');hemi.intensity=indoor?.75:1.05;
  if(mode!=='field')return;
  group=new T.Group();scene.add(group);
  const sky=new T.Mesh(new T.SphereGeometry(58,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(indoor?'#10182e':id==='winter'?'#729ab9':'#368dc5')},bottom:{value:new T.Color(indoor?'#38496a':id==='winter'?'#e7edf3':'#d8ecdf')}},vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v; uniform vec3 top; uniform vec3 bottom; void main(){gl_FragColor=vec4(mix(bottom,top,smoothstep(-.12,.75,normalize(v).y)),1.); #include <colorspace_fragment>\n}'.replace('; #include',';\n#include')}));group.add(sky);
  const box=new T.BoxGeometry(1,1,1);
  if(id==='worlds'){
   plane(120,-.28,'#202737');
   const tiers=[],people=[],rails=[],lights=[];
   for(const side of [-1,1])for(let row=0;row<7;row++){
    const z=side*(7+row*.85),y=.15+row*.53;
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
   for(const side of [-1,1])for(let x=-14;x<=14;x+=4){trusses.push([x,5.6,side*13,[.13,11,.13]]);banners.push([x,6.5,side*12.9,[2.7,1.1,.05]]);}
   batch(new T.BoxGeometry(1,1,1),'#536079',trusses,{metalness:.5});
   const signs=batch(new T.BoxGeometry(1,1,1),'#ffffff',banners,{emissive:'#34436c',emissiveIntensity:.4});
   banners.forEach((_,i)=>signs.setColorAt(i,new T.Color(i%2?'#cd365d':'#346de2')));
   for(const z of [-9,9]){lights.push([0,9,z,[30,.24,.3]]);for(let x=-13;x<=13;x+=2)lights.push([x,8.8,z,[.75,.15,.36]]);}
   batch(new T.BoxGeometry(1,1,1),'#d7e7ff',lights,{emissive:'#a4bdff',emissiveIntensity:1.5});
   batch(new T.BoxGeometry(1,1,1),'#171e32',[[0,8,-15,[35,16,.5]],[0,8,15,[35,16,.5]],[-17,8,0,[.5,16,30]],[17,8,0,[.5,16,30]]]);
   for(const side of [-1,1]){const l=new T.PointLight(side<0?'#527cff':'#ff527b',38,22,2);l.position.set(side*10,5,0);group.add(l);}
  }else if(id==='winter'){
   plane(120,-.24,'#e0edf3');
   const peaks=[],drifts=[],cabins=[],roofs=[],windows=[];
   for(let i=0;i<19;i++){const a=i*Math.PI*2/19,r=38+random()*8;peaks.push([Math.cos(a)*r,3,Math.sin(a)*r,[9+random()*8,9+random()*13,9+random()*8],[0,random()*6,0]]);}
   batch(new T.ConeGeometry(.5,1,9),'#a4bbc9',peaks);
   for(let i=0;i<70;i++){const a=random()*6.283,r=12+random()*14;drifts.push([Math.cos(a)*r,-.2,Math.sin(a)*r,[1+random()*3,.4+random()*.4,1+random()*2]]);}
   batch(new T.SphereGeometry(.5,12,8),'#f1f6fa',drifts);
   for(const z of [-10,10]){cabins.push([11,1,z,[3,2,2.6]]);roofs.push([11,2.35,z,[3.8,1.2,3.5],[0,Math.PI/2,0]]);windows.push([9.49,1.2,z,[.03,.7,.8]]);}
   batch(new T.BoxGeometry(1,1,1),'#795643',cabins);
   batch(new T.CylinderGeometry(0,.7,1,4,1), '#f0f5fa',roofs);
   batch(new T.BoxGeometry(1,1,1),'#ffcd88',windows,{emissive:'#ffae4e',emissiveIntensity:1.1});
   const trunks=[],needles=[],caps=[],rocks=[];
   for(let i=0;i<(mobile?50:100);i++){
    const a=random()*Math.PI*2,r=13+random()*32,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const h=3+random()*5;trunks.push([x,h*.25-.2,z,[.18,h*.5,.18]]);
    for(let k=0;k<4;k++){const w=h*(.34-k*.055),y=h*(.32+k*.17);needles.push([x,y,z,[w,h*.39,w]]);caps.push([x,y+h*.07,z,[w*.85,h*.31,w*.85]]);}
    rocks.push([x,.04,z,[.6+random(),.35,.7]]);
   }
   batch(new T.CylinderGeometry(.5,.65,1,6),'#65594b',trunks);
   batch(new T.ConeGeometry(.5,1,12),'#315c61',needles);
   batch(new T.ConeGeometry(.5,1,7),'#d5e8ef',caps);
   batch(new T.IcosahedronGeometry(1,0),'#b5d5e6',rocks);
   const p=new Float32Array((mobile?130:350)*3);
   for(let i=0;i<p.length;i+=3){p[i]=(random()-.5)*48;p[i+1]=random()*12;p[i+2]=(random()-.5)*40;}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));
   snow=new T.Points(g,new T.PointsMaterial({color:'#ffffff',size:.045,transparent:true,opacity:.8,depthWrite:false}));group.add(snow);
  }else{
   water=plane(120,-.45,'#139eae');
   water.material.roughness=.28;water.material.metalness=.12;
   waterTime={value:0};
   water.material.onBeforeCompile=shader=>{shader.uniforms.uTime=waterTime;shader.vertexShader='varying vec2 oceanUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\noceanUV=position.xy;');shader.fragmentShader='uniform float uTime; varying vec2 oceanUV;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat w=sin(oceanUV.x*2.7+oceanUV.y*1.3+uTime*1.8)+sin(oceanUV.y*4.1-oceanUV.x*.8-uTime*1.2); diffuseColor.rgb*=.86+.13*w; diffuseColor.rgb+=vec3(.12,.20,.19)*pow(max(0.,w*.5),8.);');};
   const umbrellas=[],poles=[],chairs=[],rocks=[];
   for(const z of [-6.3,6.3])for(const x of [-7,0,7]){umbrellas.push([x,1.55,z,[1.7,.45,1.7]]);poles.push([x,.68,z,[.045,1.4,.045]]);chairs.push([x+.7,.12,z,[.65,.18,1.2],[0,.4,0]]);}
   const shades=batch(new T.ConeGeometry(.5,1,24),'#ffffff',umbrellas);umbrellas.forEach((_,i)=>shades.setColorAt(i,new T.Color(i%2?'#ec7356':'#ffe4a2')));
   batch(new T.CylinderGeometry(.5,.5,1,8),'#e6dcc7',poles);
   batch(new T.BoxGeometry(1,1,1),'#57a6aa',chairs);
   for(let i=0;i<35;i++){const a=random()*6.283;rocks.push([12.5*Math.cos(a),-.27,8.5*Math.sin(a),[.4+random(),.3+random()*.35,.4+random()],[0,random()*6,0]]);}
   batch(new T.IcosahedronGeometry(.5,1),'#a8a399',rocks);
   const island=new T.Mesh(new T.CylinderGeometry(1,1,.25,64),new T.MeshStandardMaterial({color:'#e8ce91',roughness:1}));island.scale.set(12,1,8);island.position.y=-.22;group.add(island);
   const trunks=[],leaves=[],coconuts=[],foam=[];
   for(let i=0;i<16;i++){
    const a=i*Math.PI*2/16,x=Math.cos(a)*10.8,z=Math.sin(a)*6.8;
    if(Math.abs(x)<9.2&&Math.abs(z)<5.2)continue;
    const h=2.5+random()*2;
    for(let j=0;j<6;j++)trunks.push([x+j*.07,(j+.5)*h/6,z,[.17,h/6+.02,.17],[0,0,-.15]]);
    for(let j=0;j<7;j++){const b=j*Math.PI*2/7;leaves.push([x+.42+Math.cos(b)*.65,h-.03,z+Math.sin(b)*.65,[.34,.10,1.5],[.20,-b+Math.PI/2,0]]);}
    coconuts.push([x+.42,h-.25,z,[.19,.23,.19]]);
   }
   batch(new T.CylinderGeometry(.45,.6,1,7),'#957654',trunks);
   batch(new T.SphereGeometry(.5,14,8),'#388c52',leaves);
   batch(new T.IcosahedronGeometry(1,0),'#92703d',coconuts);
   for(let i=0;i<96;i++){const a=i*Math.PI*2/96;foam.push([12.1*Math.cos(a),-.335,8.1*Math.sin(a),[.66,.012,.12],[0,-a-Math.PI/2,0]]);}
   batch(new T.BoxGeometry(1,1,1),'#d4f5e9',foam,{emissive:'#bde6df',emissiveIntensity:.12});
  }
 }
 function update(dt){
  clock+=dt;
  if(snow){const a=snow.geometry.attributes.position;for(let i=0;i<a.count;i++){a.array[i*3]+=.12*dt;a.array[i*3+1]-=.48*dt;if(a.array[i*3+1]<0)a.array[i*3+1]=12;if(a.array[i*3]>24)a.array[i*3]=-24;}a.needsUpdate=true;}
  if(waterTime)waterTime.value=clock;
  if(cheer){cheerItems.forEach((a,i)=>{dummy.position.set(...a.slice(0,3));dummy.scale.set(...a[3]);dummy.rotation.set(0,0,Math.sin(clock*3+i)*.6);dummy.updateMatrix();cheer.setMatrixAt(i,dummy.matrix);});cheer.instanceMatrix.needsUpdate=true;}
 }
 return {apply,update,clear};
}
