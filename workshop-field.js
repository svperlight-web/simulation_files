import * as T from 'three';

// Field visuals recovered from REBUILT Drive Workshop.
export async function loadWorkshopField(renderer) {
    const response=await fetch('./workshop-field.json.gz');
    if(!response.ok)throw new Error('Workshop field download failed');
    const unpacked=response.body.pipeThrough(new DecompressionStream('gzip'));
    const cadPayload=await new Response(unpacked).json();
    const scene=new T.Group();
const PI=Math.PI,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),inch=.0254,L=651.22*inch/2,W=317.69*inch/2,H=143.5*inch,red=0xe05048,blue=0x4a7bf0,gold=0xe8bb62,metal=0x9da6a5,dark=0x272e33,rubber=0x15191a;
const opaque=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.22,side:T.DoubleSide}),glass=new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide,roughness:.18});
const cube=new T.BoxGeometry(),cyl=new T.CylinderGeometry(.5,.5,1,12),dummy=new T.Object3D();
class Batch{constructor(){this.p=[];this.n=[];this.c=[]} add(g,x,y,z,w,h,d,color,rx=0,ry=0,rz=0,quat){dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(rx,ry,rz);if(quat)dummy.quaternion.copy(quat);dummy.updateMatrix();const norm=new T.Matrix3().getNormalMatrix(dummy.matrix),a=g.attributes.position,b=g.attributes.normal,index=g.index,col=new T.Color(color),v=V(),n=V();for(let i=0,N=index?index.count:a.count;i<N;i++){const j=index?index.getX(i):i;v.fromBufferAttribute(a,j).applyMatrix4(dummy.matrix);n.fromBufferAttribute(b,j).applyMatrix3(norm).normalize();const shade=.84+.16*clamp(a.getY(j)+.5,0,1);this.p.push(v.x,v.y,v.z);this.n.push(n.x,n.y,n.z);this.c.push(col.r*shade,col.g*shade,col.b*shade)}}box(...args){this.add(cube,...args)} rod(a,b,r,col){const d=b.clone().sub(a),p=a.clone().lerp(b,.5),len=d.length(),q=new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize());this.add(cyl,p.x,p.y,p.z,2*r,len,2*r,col,0,0,0,q)}mesh(parent=scene,mat=opaque){const g=new T.BufferGeometry();for(const [k,a] of [['position',this.p],['normal',this.n],['color',this.c]])g.setAttribute(k,new T.Float32BufferAttribute(a,3));const m=new T.Mesh(g,mat);parent.add(m);return m}}
const hubLip=1.829,hubOpening=1.06,bumpHalf=.564,bumpHeight=.1654;
function texCanvas(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t}
function sign(text,bg='#23272a',fg='#f4e9ce'){return texCanvas(512,96,(c,w,h)=>{c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';c.font='900 64px Arial';c.fillText(text,w/2,h*.52,w*.91)})}
function placard(parent,t,x,y,z,w,h,angle=0){const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,side:T.DoubleSide}));m.position.set(x,y,z);m.rotation.y=angle;parent.add(m);return m}
// Bake markings and carpet into one surface so the tape cannot fight the floor for depth.
const carpet=texCanvas(2048,832,(c,w,h)=>{
 const x=m=>(m/22.556+.5)*w,z=m=>(m/9.144+.5)*h;
 const rect=(left,near,width,depth,color)=>{
  c.fillStyle=color;c.fillRect(x(left),z(near),width*w/22.556,depth*h/9.144);
 };
 c.fillStyle='#2b2e33';c.fillRect(0,0,w,h);
 rect(-L,-W,2*L,2*W,'#36393d');
 for(let z=-W+1.83;z<W;z+=1.83)rect(-L,z,2*L,.006,'#303236');
 for(let x=-L+3.66;x<L;x+=3.66)rect(x,-W,.007,2*W,'#3c3f44');
 let seed=542;
 for(let i=0;i<134000;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  c.fillStyle=i%2?'#868b8e22':'#15171a55';
  c.fillRect(seed%w,(seed>>>12)%h,1+(i%2),1);
 }
 rect(-.0254,-W,.0508,2*W,'#ccd2d5');
 for(const side of [-1,1]){
  const paint=side>0?'#2a61d4':'#cb373f';
  rect(side*(H+.5969)-.0254,-W,.0508,2*W,paint);
  rect(side*(L-.394)-.0254,-4.572,.0508,.53,paint);
  rect(side*(L-.394)-.0254,W-.015,.0508,.55,paint);
  rect(side*(L+.61)-.0254,-4.572,.0508,9.144,'#c9cdd0');
  const lineZ=-side*2.70;
  rect(side>0?L:-11.278,lineZ-.0254,11.278-L,.0508,'#c9cdd0');
 }
});
const floor=new T.Mesh(new T.PlaneGeometry(22.556,9.144),new T.MeshStandardMaterial({map:carpet,roughness:1}));
floor.rotation.x=-PI/2;floor.receiveShadow=true;
carpet.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
scene.add(floor);
const arenaHardware=new Batch();
for(const edge of [-1,1]){
 const z=edge*(W+.022);
 arenaHardware.box(0,.518,z,2*L,.027,.032,0xa9ada9);
 arenaHardware.box(0,.054,z,2*L,.052,.048,0x22272b);
 for(let i=0;i<=14;i++){
  const x=-L+i*(2*L/14);
  arenaHardware.box(x,.263,z,.033,.51,.033,0x939a9a);
  arenaHardware.box(x,.056,z+edge*.042,.095,.022,.113,0x515658);
 }
 for(const station of [-2.66,0,2.66]){
  arenaHardware.box(edge*(L+.085),1.45,station,.052,.032,.78,0x777e7f);
  for(const offset of [-.32,.32])arenaHardware.box(edge*(L+.09),.97,station+offset,.037,.95,.032,0xb6bcba);
  arenaHardware.box(edge*(L+.105),1.48,station,.02,.063,.23,edge>0?0x29569c:0xa33140);
 }
}
arenaHardware.mesh(scene,new T.MeshStandardMaterial({vertexColors:true,metalness:.43,roughness:.47}));
const foundation=new Batch();
foundation.box(0,-.068,0,22.556,.12,9.144,0x393d43);
foundation.box(0,-.195,0,70,.10,55,0x33363c);
foundation.mesh();
function shadePatch(x,z,w,d){const m=new T.Mesh(new T.PlaneGeometry(w,d),shadowMat);m.rotation.x=-PI/2;m.position.set(x,.008,z);scene.add(m)}
const shadowTex=texCanvas(128,128,(c,w,h)=>{let g=c.createRadialGradient(64,64,9,64,64,64);g.addColorStop(0,'rgba(0,0,0,.76)');g.addColorStop(.6,'rgba(0,0,0,.38)');g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,w,h)}),shadowMat=new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false});
const badge=texCanvas(96,96,c=>{c.fillStyle='white';c.fillRect(0,0,96,96);c.fillStyle='#131619';c.fillRect(9,9,78,78);c.fillStyle='white';for(let j=0;j<5;j++)for(let i=0;i<5;i++)if((0x12b65f5>>(i+j*5))&1)c.fillRect(18+i*12,18+j*12,12,12)});
for(const side of [-1,1]){
 const x=side*H;
 shadePatch(x,0,2.3,2.3);
}
const trenchClearance=.5651,trenchTop=.667,trenchStart=2.51,trenchEnd=W+.03,trenchWidth=.132;
const fieldPalette={
 blue:[0x2278f2,.58,.06],red:[0xf13243,.58,.06],yellow:[0xf8cc36,.56,.05],
 light:[0xd1d7df,.8,.07],alloy:[0x919eae,.75,.12],steel:[0x515d6e,.82,.08],
 dark:[0x242b34,.76,.12],glass:[0xb7dcee,.24,.05]
};
function decodeCad(encoded){
 const binary=atob(encoded),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return bytes.buffer;
}
// Only the structure actually blocking the camera fades. Physics stays in
// the arena colliders, so the appearance never changes the field boundary.
const sightlines=[];
function sightline(name,center,size){
 const group=new T.Group();
 group.name=name;cadField.add(group);
 const bounds=new T.Box3().setFromCenterAndSize(center,size);
 sightlines.push({group,bounds});
 return group;
}
const cadField=new T.Group();
cadField.name='FIRST FE-2026 field';
for(const [surface,[vertexData,indexData,wide]] of Object.entries(cadPayload)){
 const [color,roughness,metalness]=fieldPalette[surface];
 const coords=new Int16Array(decodeCad(vertexData));
 const positions=Float32Array.from(coords,mm=>mm*.001);
 const rawIndices=new (wide?Uint32Array:Uint16Array)(decodeCad(indexData));
 const faces=[];
 for(let i=0;i<rawIndices.length;i+=3){
  const a=rawIndices[i]*3,b=rawIndices[i+1]*3,c=rawIndices[i+2]*3;
  const stationSkin=['light','dark','glass'].includes(surface)&&[a,b,c].every(j=>{
   const x=positions[j],z=positions[j+2]*Math.sign(x);
   return Math.abs(x)>L-.04&&Math.abs(x)<L+.49&&Math.abs(z)<W&&
     [3.02,1.19,-1.83].some(center=>Math.abs(z-center)<.93);
  });
  const flatOnCarpet=[a,b,c].every(j=>Math.abs(positions[j])<L+.12&&Math.abs(positions[j+2])<W+.12&&Math.abs(positions[j+1])<.018);
  const oldTrenchArm=[a,b,c].every(j=>Math.abs(Math.abs(positions[j])-H)<.23&&
   Math.abs(positions[j+2])>2.43&&positions[j+1]>.555&&positions[j+1]<1.02);
  if(!flatOnCarpet&&!stationSkin&&!oldTrenchArm)faces.push(rawIndices[i],rawIndices[i+1],rawIndices[i+2]);
 }
 const indices=new (wide?Uint32Array:Uint16Array)(faces);
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(positions,3));
 geometry.setIndex(new T.BufferAttribute(indices,1));
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 const options={color,roughness,metalness,side:T.DoubleSide,flatShading:true};
 if(surface==='glass')Object.assign(options,{opacity:.24,transparent:true,depthWrite:false});
 cadField.add(new T.Mesh(geometry,new T.MeshStandardMaterial(options)));
 delete cadPayload[surface];
}
// Hub silhouettes use the CAD envelope and scoring heights, with clean field-facing skins.
const hubShell=new Batch(),hubGlass=new Batch();
const hubTag=texCanvas(96,96,c=>{
 c.fillStyle='#f2f6fd';c.fillRect(0,0,96,96);
 c.fillStyle='#08111d';c.fillRect(12,12,72,72);
 c.fillStyle='#f2f6fd';
 for(const [x,y] of [[2,0],[0,1],[1,1],[3,1],[4,1],[1,2],[2,2],[3,3],[4,3],[0,4],[2,4]])c.fillRect(23+x*10,23+y*10,10,10);
});
for(const side of [-1,1]){
 const cx=side*H,paint=side>0?0x2474ef:0xee283e,frameColor=0x97a5b6;
 for(const z of [-.578,.578]){
  hubShell.box(cx,.30,z,1.16,.48,.035,0x172233);
  hubGlass.box(cx,.831,z,1.075,.567,.013,0x9ab7d4);
  for(const edge of [-1,1])hubShell.box(cx+edge*.559,.831,z,.056,.567,.036,frameColor);
  hubShell.box(cx,.22,z*1.033,1.15,.23,.024,paint);
  hubShell.box(cx,.44,z*1.028,.89,.18,.026,0x5c687a);
  placard(cadField,sign('REBUILT  /  HUB',side>0?'#2551a0':'#9c2536','#eaf2ff'),cx,.44,z*1.067,.78,.17,z<0?PI:0);
 }
 const front=cx-side*.592,back=cx+side*.592;
 hubShell.box(back,.70,0,.041,1.27,1.16,0x2b384a);
 // Open slot above the clear panel. The feed tray is visible behind it.
 hubGlass.box(front-side*.018,.538,0,.012,.724,1.05,0xadc8e1);
 hubShell.box(front-side*.030,.918,0,.119,.025,1.105,0xc1cad5);
 hubShell.box(front-side*.019,1.093,0,.071,.023,1.108,0xc1cad5);
 hubShell.box(cx-side*.286,.968,0,.708,.022,1.02,0x738398,0,0,side*.135);
 for(const edge of [-1,1])hubShell.box(cx-side*.285,1.005,edge*.504,.701,.055,.017,0x8496aa,0,0,side*.135);
 for(const z of [-.244,0,.244]){
  hubShell.box(cx-side*.45,.962,z,.37,.092,.015,0xb5c4d1,0,0,side*.135);
  hubShell.box(front-side*.020,.994,z,.026,.145,.024,0x65778a);
 }
 for(const x of [front,back]){
  for(const z of [-.555,.555])hubShell.box(x,.64,z,.05,1.24,.062,frameColor);
  hubShell.box(x,.25,0,.05,.074,1.17,frameColor);
  hubShell.box(x,1.24,0,.06,.29,1.19,0x091321);
  for(const z of [-.31,.31])placard(scene,hubTag,x+Math.sign(x-cx)*.035,1.248,z,.212,.212,Math.sign(x-cx)*PI/2);
 }
 for(const z of [-.602,.602]){
  hubShell.box(cx,1.24,z,1.18,.29,.05,0x091321);
  for(const dx of [-.31,.31])placard(scene,hubTag,cx+dx,1.248,z+Math.sign(z)*.03,.212,.212,z<0?PI:0);
 }
 hubShell.box(cx,1.414,0,1.17,.04,1.17,paint);
 for(const z of [-.563,.563])hubShell.box(cx,1.439,z,1.08,.013,.043,0x9ca9ba);
 hubShell.box(front,.084,0,.065,.12,1.18,frameColor);
 for(let k=0;k<6;k++){
  const a=k*PI/3,b=(k+1)*PI/3;
  const point=(angle,r,y)=>V(cx+Math.cos(angle)*r,y,Math.sin(angle)*r);
  const a0=point(a,.39,1.4336),b0=point(b,.39,1.4336),a1=point(a,.612,hubLip),b1=point(b,.612,hubLip);
  const mesh=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([...a0.toArray(),...b0.toArray(),...b1.toArray(),...a0.toArray(),...b1.toArray(),...a1.toArray()],3));
  mesh.computeVertexNormals();
  hubGlass.add(mesh,0,0,0,1,1,1,0xacc7e6);
  hubShell.rod(a1,b1,.012,paint);
 }
}
for(const side of [-1,1])for(const edge of [-1,1]){
 const x=side*H,paint=side>0?0x2467e4:0xe13647;
 const armMid=(trenchStart+trenchEnd)/2,armSpan=trenchEnd-trenchStart;
 const group=sightline('Trench',V(x,.66,edge*armMid),V(.34,.45,armSpan+.20));
 const trenchAssembly=new Batch();
 trenchAssembly.box(x,(trenchTop+trenchClearance)/2,edge*armMid,trenchWidth,trenchTop-trenchClearance,armSpan,paint);
 // Pivot pedestal overlaps the arm and the existing trench riser.
 trenchAssembly.box(x,.588,edge*2.60,.29,.157,.31,paint);
 trenchAssembly.box(x,.707,edge*2.60,.22,.083,.245,0xa5b3c2);
 trenchAssembly.box(x,.512,edge*2.60,.225,.078,.27,paint);
 for(const sidePlate of [-1,1]){
  trenchAssembly.box(x+sidePlate*.115,.643,edge*2.68,.043,.14,.29,paint);
  trenchAssembly.rod(V(x+sidePlate*.135,.643,edge*2.68),V(x+sidePlate*.145,.643,edge*2.68),.024,0xb5c1ce);
 }
 // The outer shoe rests on a bracket tied to the upper guardrail.
 trenchAssembly.box(x,.555,edge*(W+.015),.205,.13,.095,0x8292a5);
 trenchAssembly.box(x,.651,edge*(W-.007),.161,.068,.105,paint);
 const tagZ=edge*3.33;
 trenchAssembly.box(x,.765,tagZ,.060,.204,.206,0x64768a);
 for(const facing of [-1,1])placard(group,hubTag,x+facing*.032,.786,tagZ,.145,.145,facing*PI/2);
 trenchAssembly.mesh(group);
}
// Continuous rails make the perimeter readable behind the clear CAD panels.
for(const side of [-1,1]){
 const z=side*(W+.017);
 hubShell.box(0,.038,z,2*L,.076,.046,0x657487);
 hubShell.box(0,.507,z,2*L,.046,.045,0x9aa9b8);
 for(let i=0;i<=14;i++)hubShell.box((i/14*2-1)*L,.257,z,.029,.48,.038,0x8392a3);
}
// Three driver bays per alliance, with handed tower and outpost gaps.
const venue=new Batch();
const trim=0xb0bcc9,bayFrame=0x46546a;
const diamonds=texCanvas(512,256,(c,w,h)=>{
 c.fillStyle='#8190a1';c.fillRect(0,0,w,h);
 for(let row=0;row<15;row++)for(let col=0;col<22;col++){
  const x=col*24+(row%2)*12,y=row*18;
  c.fillStyle='#526071';c.beginPath();c.ellipse(x+1,y+1,5.5,1.2,(row+col)%2?-.84:.84,0,2*PI);c.fill();
  c.fillStyle='#b7c1ca';c.beginPath();c.ellipse(x,y,5.5,1.0,(row+col)%2?-.84:.84,0,2*PI);c.fill();
 }
});
const stationLabel=Array.from({length:6},(_,i)=>{
 const blue=i>=3,bay=i%3+1;
 return sign((blue?'BLUE':'RED')+'   /   STATION '+bay,blue?'#214da1':'#a02535','#f0f4fc');
});
for(const side of [-1,1]){
 const x=side*(L+.018),accent=side>0?0x2567e0:0xd83248;
 const bays=[3.02,1.19,-1.83];
 const heading=-side*PI/2;
 for(const [i,slot] of bays.entries()){
  const z=slot*side,width=1.77;
  const group=sightline('Driver station',V(x,1.05,z),V(.47,2.12,width+.08));
  const stationPanels=new Batch(),stationGlass=new Batch(),unlitPanels=new Batch();
  stationPanels.box(x,.454,z,.047,.90,width,bayFrame);
  const skin=placard(group,diamonds,x-side*.026,.455,z,width-.10,.80,heading);
  skin.material=new T.MeshStandardMaterial({map:diamonds,metalness:.42,roughness:.62,side:T.DoubleSide});
  stationPanels.box(x,.95,z,.10,.103,width+.04,trim);
  stationPanels.box(x+side*.19,.947,z,.40,.038,width-.11,0x384457);
  stationPanels.box(x,1.97,z,.079,.067,width+.035,trim);
  for(const end of [-1,1])stationPanels.box(x,1.45,z+end*width/2,.078,1.045,.065,trim);
  stationGlass.box(x,1.45,z,.018,1.00,width-.072,0xaec9e8);
  stationPanels.box(x-side*.034,1.82,z,.022,.15,width-.08,accent);
  placard(group,stationLabel[(side>0?3:0)+i],x-side*.048,1.82,z,.99,.116,heading);
  for(const dz of [-.58,.58]){
   stationPanels.box(x+side*.31,.50,z+dz,.06,.89,.065,bayFrame);
   stationPanels.box(x+side*.17,.034,z+dz,.36,.050,.08,trim);
  }
  const stackZ=z+.64*side;
  stationPanels.box(x,2.057,stackZ,.082,.13,.075,0x283345);
  unlitPanels.box(x,2.095,stackZ,.084,.038,.078,side>0?0x408eff:0xf34954);
  stationPanels.mesh(group);
  stationGlass.mesh(group,new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.21,roughness:.24,depthWrite:false}));
  unlitPanels.mesh(group,new T.MeshBasicMaterial({vertexColors:true}));
 }
 const stationPanels=new Batch();
 const towerZ=-side*.289;
 const wallX=x-side*.056;
 stationPanels.box(wallX,1.0,towerZ,.060,2.0,1.22,0x111924);
 stationPanels.box(wallX+side*.020,1.977,towerZ,.097,.059,1.26,trim);
 for(const edge of [-1,1]){
  stationPanels.box(wallX+side*.020,.993,towerZ+edge*.617,.083,1.96,.039,trim);
  stationPanels.rod(V(wallX-side*.031,.93,towerZ+edge*.35),V(side*7.21,.73,towerZ+edge*.43),.024,0x9cabbc);
  placard(cadField,hubTag,wallX-side*.032,.46,towerZ+edge*.205,.237,.237,heading);
 }
 stationPanels.box(side*7.72,.016,towerZ,1.12,.030,1.20,0x161e2a);
 const towerLabel=sign('TOWER',side>0?'#214da1':'#a02535','#eaf0fa');
 placard(cadField,towerLabel,wallX-side*.064,1.76,towerZ,.60,.105,heading);
 const depotLabel=placard(cadField,sign('DEPOT',side>0?'#214da1':'#a02535','#eaf0fa'),
   side*7.59,.015,side*1.96,.47,.12);
 depotLabel.rotation.x=-PI/2;
 const outpostZ=-side*3.47;
 stationPanels.box(x+side*.08,1.31,outpostZ,.25,.093,.78,accent);
 placard(cadField,sign('OUTPOST',side>0?'#214da1':'#a02535','#eaf0fa'),x-side*.050,1.31,outpostZ,.69,.068,heading);

 stationPanels.mesh(cadField);
}
// Original venue dressing sits outside the regulation footprint.
venue.box(0,.49,-5.72,5.80,.91,.78,0x374255);
venue.box(0,.98,-5.72,5.96,.09,.84,0x8490a1);
placard(cadField,sign('REBUILT   /   FIELD CONTROL','#2c374b','#e2ebfc'),0,.57,-5.318,4.25,.39);
for(const side of [-1,1]){
 const z=side*7.2;
 for(const x of [-11,-5.5,0,5.5,11]){
  venue.box(x,3.2,side*11.4,.24,6.4,.24,0x3c4b61);
  venue.box(x,5.62,side*11.4,.43,.32,.52,0x667286);
 }
 venue.box(0,5.86,side*11.4,22.25,.27,.23,0x495971);
 for(let row=0;row<4;row++){
  venue.box(0,.20+row*.27,z+side*(.42+row*.58),24,.38+row*.54,.58,0x2e394b);
  for(let i=-8;i<=8;i++){
   const color=(i+row)%2?0x465770:0x384861;
   venue.box(i*1.34,.48+row*.54,z+side*(.58+row*.58),1.24,.22,.26,color);
  }
 }
}
venue.mesh(cadField);
hubShell.mesh(cadField);
hubGlass.mesh(cadField,new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.44,depthWrite:false,side:T.DoubleSide,roughness:.36}));
// Open cord mesh with a shallow bow and short side wings.
const hubNet=new Batch(),cord=new T.CylinderGeometry(.5,.5,1,4,1,true);
const screenBottom=1.79,screenTop=3.02,screenHalf=.7061;
const screenLowX=H-.718,screenHighX=H-1.31,screenWingX=H-.539,screenWingY=2.08;
const screenSlope=(screenLowX-screenHighX)/(screenTop-screenBottom);
function netBow(u,t){return .073*(1-u*u)*Math.sin(PI*t)}
function screenX(y,z){
 const t=clamp((y-screenBottom)/(screenTop-screenBottom),0,1);
 return T.MathUtils.lerp(screenLowX,screenHighX,t)-netBow(clamp(z/screenHalf,-1,1),t);
}
for(const side of [-1,1]){
 const point=(u,t)=>{
  const y=T.MathUtils.lerp(screenBottom,screenTop,t),z=screenHalf*u;
  return V(side*screenX(y,z),y,z);
 };
 function strand(a,b,r,color){
  const d=b.clone().sub(a),m=a.clone().lerp(b,.5);
  const q=new T.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize());
  hubNet.add(cord,m.x,m.y,m.z,2*r,d.length(),2*r,color,0,0,0,q);
 }
 for(let row=0;row<=22;row++)for(let j=0;j<4;j++)strand(point(j/2-1,row/22),point((j+1)/2-1,row/22),.0027,0x253343);
 for(let col=0;col<=22;col++)for(let j=0;j<5;j++)strand(point(col/11-1,j/5),point(col/11-1,(j+1)/5),.0027,0x253343);
 for(const t of [0,1])strand(point(-1,t),point(1,t),.015,0xaab5c3);
 for(const edge of [-1,1]){
  const low=point(edge,0),high=point(edge,1),front=V(side*screenWingX,screenWingY,edge*screenHalf);
  const roofMount=V(side*(H-.51),1.449,edge*.49);
  const rearMount=V(side*(H-.59),1.405,edge*.44);
  strand(low,high,.014,0xaab5c3);
  strand(roofMount,high,.019,0xaab5c3);
  strand(rearMount,low,.017,0xaab5c3);
  hubNet.box(roofMount.x,1.446,roofMount.z,.118,.027,.116,0x8594a6);
  hubNet.box(rearMount.x,1.405,rearMount.z,.037,.100,.110,0x8594a6);
  strand(high,front,.012,0xaab5c3);strand(low,front,.010,0xaab5c3);
  for(let j=1;j<13;j++){
   const t=j/13;
   strand(low.clone().lerp(high,t),front.clone().lerp(high,t),.0026,0x253343);
   strand(low.clone().lerp(front,t),low.clone().lerp(high,t),.0026,0x253343);
  }
 }
}
hubNet.mesh(cadField);
scene.add(cadField);
scene.rotation.y=Math.PI;
const ray=new T.Ray(),hit=V();
for(const item of sightlines){
 item.alpha=1;item.parts=[];
 item.group.traverse(mesh=>{
  if(!mesh.isMesh)return;
  mesh.material=mesh.material.clone();
  const {opacity,transparent,depthWrite}=mesh.material;
  item.parts.push({mesh,opacity,transparent,depthWrite});
 });
}
scene.userData.fadeOccluders=(eye,target,dt)=>{
 let faded=0;
 ray.origin.copy(eye);ray.direction.copy(target).sub(eye).normalize();
 const distance=eye.distanceTo(target);
 for(const item of sightlines){
  const blocked=ray.intersectBox(item.bounds,hit)&&eye.distanceTo(hit)<distance-.08;
  const goal=blocked?.18:1;
  if(blocked)faded++;
  item.alpha+=(goal-item.alpha)*Math.min(1,dt*13);
  if(Math.abs(goal-item.alpha)<.012)item.alpha=goal;
  for(const part of item.parts){
   const material=part.mesh.material,fade=item.alpha<.99;
   material.opacity=part.opacity*item.alpha;
   if(material.transparent!==(fade||part.transparent)){
    material.transparent=fade||part.transparent;
    material.needsUpdate=true;
   }
   material.depthWrite=!fade&&part.depthWrite;
  }
 }
 return faded;
};
return scene;
}
