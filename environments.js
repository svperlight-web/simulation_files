import * as T from 'three';

export const STANDARD_MAP='standard';
// Display names retained for replays recorded before maps were retired.
export const maps=[
 {id:STANDARD_MAP,name:'Standard REBUILT'},
 {id:'winter',name:'Alpine Frost'},
 {id:'beach',name:'Coconut Coast'}
];
export function carpetTexture(renderer){
 const c=document.createElement('canvas');c.width=c.height=512;
 const ctx=c.getContext('2d'),im=ctx.createImageData(512,512);
 let s=731;
 for(let i=0;i<im.data.length;i+=4){
  s=(Math.imul(s,1664525)+1013904223)>>>0;
  const x=(i/4)%512,y=Math.floor(i/2048);
  const fiber=((y&1)===0?(x&7)<5:(x&7)>2)?4:-4;
  const n=98+((s>>>28)-8)*.65+fiber;
  im.data.set([n,n+3,n+7,255],i);
 }
 ctx.putImageData(im,0,0);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,renderer?.capabilities.getMaxAnisotropy()??1);
 return t;
}

export function createEnvironments(scene,sun,hemi){
 let apron=null;
 function apply(id,mode){
  if(apron){scene.remove(apron);apron.geometry.dispose();apron.material.dispose();apron=null;}
  const field=id===STANDARD_MAP&&mode==='field';
  scene.background.set(field?'#1c2735':'#080e20');
  scene.fog.color.copy(scene.background);scene.fog.density=field?0:.012;
  sun.color.set(field?'#fff2df':'#fff4e8');sun.intensity=field?2.26:3.5;
  sun.userData.offset=field?[-4,13,5]:[-3,15,2];sun.shadow.radius=2;
  hemi.color.set(field?'#deebff':'#a9bfff');
  hemi.groundColor.set(field?'#5e6d83':'#252c48');hemi.intensity=field?.80:.22;
  scene.environmentIntensity=field?.56:.25;
  if(!field)return;
  apron=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshStandardMaterial({color:'#273341',roughness:.9}));
  apron.rotation.x=-Math.PI/2;apron.position.y=-.055;apron.receiveShadow=true;
  apron.name='Standard REBUILT apron';scene.add(apron);
 }
 return {apply};
}
