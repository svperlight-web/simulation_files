import * as T from 'three';
import {carpetTexture} from './environments.js?v=17';
import {GLTFLoader} from './GLTFLoader.js';
import {MeshoptDecoder} from './meshopt_decoder.module.js';

// The field uses quantized vertices. Key faces on the same sub-millimeter grid
// so duplicated CAD surfaces can share one triangle even across primitives.
function faceKey(a,b,c){
    if(b<a&&b<=c)[a,b,c]=[b,c,a];
    else if(c<a&&c<b)[a,b,c]=[c,a,b];
    return a+':'+b+':'+c;
}

// The CAD export includes trim, AprilTag plates and glazing on coincident
// surfaces. Give the hub parts a fixed depth order for every camera angle.
const hubDepth={
    mat_1:2,mat_3:2,mat_6:0,mat_8:1,mat_10:7,
    mat_11:6,mat_12:5,mat_13:6,mat_14:3,mat_15:2,mat_16:4,mat_17:3,
    mat_18:4,mat_19:4,mat_20:4,mat_21:4,mat_22:5,mat_23:4,
    mat_24:7,mat_25:5,mat_26:6,mat_27:4
};

export async function loadFortField(renderer){
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const local=new URL('./fort-field.glb',import.meta.url);
    const source='https://raw.githubusercontent.com/svperlight-web/FortFRC/727daf200bb0b9588ab75945c98d8be33027fb95/assets/rebuilt/field.glb';
    const url=location.hostname.endsWith('.github.io')?source:local.href;
    const decimator=import('./meshopt_simplifier.js').then(async ({MeshoptSimplifier:m})=>{
        await m.ready;return m.supported?m:null;
    }).catch(()=>null);
    const [{scene},simplifier]=await Promise.all([loader.loadAsync(url),decimator]);
    scene.name='FortFRC REBUILT field';
    scene.updateMatrixWorld(true);

    const blockers=[];
    for(const side of [-1,1]){
        for(const edge of [-1,1]){
            blockers.push({
                bounds:new T.Box3().setFromCenterAndSize(
                    new T.Vector3(side*3.645,.68,edge*3.28),new T.Vector3(.40,.55,1.65)),
                parts:[],alpha:1
            });
        }
        for(const z of [-2.8,-.98,.89,2.76]){
            blockers.push({
                bounds:new T.Box3().setFromCenterAndSize(
                    new T.Vector3(side*8.32,1.04,z),new T.Vector3(.44,2.12,1.84)),
                parts:[],alpha:1
            });
        }
    }
    const meshes=[];
    scene.traverse(mesh=>{if(mesh.isMesh)meshes.push(mesh);});
    meshes.sort((a,b)=>Number(a.material.transparent)-Number(b.material.transparent));
    const faces=new Set(),center=new T.Vector3(),vertex=new T.Vector3();
    const panelA=new T.Vector3(),panelB=new T.Vector3(),panelC=new T.Vector3();
    let removedFaces=0;
    const lods=[];
    function surfaceIndex(g,indices,xyz,nearDetail=false){
        g.setIndex(indices);
        // Submeshes share the original attribute buffer but should cull by
        // their own indexed extents, not the entire material's field extents.
        const position=g.getAttribute('position'),bounds=new T.Box3(),point=new T.Vector3();
        for(const i of indices)bounds.expandByPoint(point.fromBufferAttribute(position,i));
        g.boundingBox=bounds;
        g.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
        if(!xyz||indices.length<600)return;
        const full=g.index;
        const data=Uint32Array.from(indices);
        // The GLB's transformed coordinates are in meters. Keep CAD boundaries
        // locked and limit visual error to 6 mm; never change physics geometry.
        const [small]=simplifier.simplify(data,xyz,3,Math.floor(indices.length*.23/3)*3,.006,
            ['LockBorder','ErrorAbsolute','Sparse','Permissive']);
        if(small.length>=indices.length*.96||!small.length)return;
        const Index=full.array.constructor;
        const compact=new T.BufferAttribute(new Index(small),1);
        let fine=null;
        if(nearDetail&&indices.length>=1500){
            const [medium]=simplifier.simplify(data,xyz,3,Math.floor(indices.length*.43/3)*3,.003,
                ['LockBorder','ErrorAbsolute','Sparse','Permissive']);
            if(medium.length>small.length)fine=new T.BufferAttribute(new Index(medium),1);
        }
        lods.push({g,full,compact,fine,center:bounds.getCenter(new T.Vector3())});
        g.setIndex(compact);
    }
    for(const mesh of meshes){
        const mat=mesh.material;
        if(mat.name==='mat_4'||mat.name==='mat_7'){mesh.visible=false;continue;}
        if(mat.color.r>.98&&mat.color.g<.01&&mat.color.b<.01)mat.color.setHex(0x2867c7);
        else if(mat.color.b>.98&&mat.color.r<.01&&mat.color.g<.01)mat.color.setHex(0xd83d4b);
        mat.metalness=Math.min(.24,mat.metalness);
        mat.roughness=Math.max(.50,mat.roughness);
        if(mat.transparent)mat.depthWrite=false;

        const {geometry}=mesh,index=geometry.index,positions=geometry.attributes.position;
        if(!index)continue;
        const vertexKeys=new Float64Array(positions.count);
        const xyz=simplifier?new Float32Array(positions.count*3):null;
        for(let i=0;i<positions.count;i++){
            vertex.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
            if(xyz)vertex.toArray(xyz,i*3);
            const x=Math.round(vertex.x*2500)+32768,y=Math.round(vertex.y*2500)+32768,
                z=Math.round(vertex.z*2500)+32768;
            vertexKeys[i]=(x*65536+y)*65536+z;
        }
        const lists=Array.from({length:blockers.length+1},()=>[]);
        const hubFaces=[];
        for(let i=0;i<index.count;i+=3){
            const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
            center.fromBufferAttribute(positions,a)
                .add(vertex.fromBufferAttribute(positions,b))
                .add(vertex.fromBufferAttribute(positions,c))
                .multiplyScalar(1/3).applyMatrix4(mesh.matrixWorld);
            const hubOffset=Math.abs(center.x)-3.645;
            const insideX=Math.abs(Math.abs(hubOffset)-.591)<.00035&&Math.abs(center.z)<.60;
            const insideZ=Math.abs(Math.abs(center.z)-.5909)<.00035&&Math.abs(hubOffset)<.60;
            const innerGlass=mat.name==='mat_10'&&insideX||mat.name==='mat_24'&&insideZ;
            const reverseTrim=mat.name==='mat_17'&&insideX&&center.y>.90;
            if((innerGlass||reverseTrim)&&center.y<1.15){
                panelA.fromBufferAttribute(positions,a).applyMatrix4(mesh.matrixWorld);
                panelB.fromBufferAttribute(positions,b).applyMatrix4(mesh.matrixWorld);
                panelC.fromBufferAttribute(positions,c).applyMatrix4(mesh.matrixWorld);
                const axis=insideX?'x':'z';
                const flat=Math.max(Math.abs(panelB[axis]-panelA[axis]),Math.abs(panelC[axis]-panelA[axis]))<.0001;
                if(flat&&(innerGlass||panelB.sub(panelA).cross(panelC.sub(panelA)).x*hubOffset*center.x<0)){
                    removedFaces++;
                    continue;
                }
            }
            // The CAD outer hub wall and the glazing share a plane but use
            // different triangulations. Keep the outward face of the wall.
            if((mat.name==='mat_6'||mat.name==='mat_24')&&
                Math.abs(Math.abs(center.z)-.59675)<.00035&&
                Math.abs(hubOffset)<.60&&center.y<1.15){
                panelA.fromBufferAttribute(positions,a).applyMatrix4(mesh.matrixWorld);
                panelB.fromBufferAttribute(positions,b).applyMatrix4(mesh.matrixWorld);
                panelC.fromBufferAttribute(positions,c).applyMatrix4(mesh.matrixWorld);
                if(Math.max(Math.abs(panelB.z-panelA.z),Math.abs(panelC.z-panelA.z))<.0001&&
                    (mat.name==='mat_24'||panelB.sub(panelA).cross(panelC.sub(panelA)).z*center.z<0)){
                    removedFaces++;
                    continue;
                }
            }
            const key=faceKey(vertexKeys[a],vertexKeys[b],vertexKeys[c]);
            if(faces.has(key)){removedFaces++;continue;}
            faces.add(key);
            if(mat.side===T.DoubleSide)
                faces.add(faceKey(vertexKeys[a],vertexKeys[c],vertexKeys[b]));
            if(Math.abs(hubOffset)<.76&&Math.abs(center.z)<.78&&center.y>.025&&center.y<2.25){
                hubFaces.push(a,b,c);
                continue;
            }
            const zone=blockers.findIndex(region=>region.bounds.containsPoint(center));
            lists[zone+1].push(a,b,c);
        }
        if(hubFaces.length){
            const hubGeometry=new T.BufferGeometry();
            for(const [name,attribute] of Object.entries(geometry.attributes))hubGeometry.setAttribute(name,attribute);
            surfaceIndex(hubGeometry,hubFaces,xyz,true);
            const finish=mat.clone();
            finish.flatShading=true;
            finish.polygonOffset=true;
            finish.polygonOffsetFactor=0;
            finish.polygonOffsetUnits=-(hubDepth[mat.name]??0)*38;
            const hubSurface=new T.Mesh(hubGeometry,finish);
            hubSurface.name='Hub surface';
            mesh.add(hubSurface);
        }
        for(let i=1;i<lists.length;i++){
            if(!lists[i].length)continue;
            const pieceGeometry=new T.BufferGeometry();
            for(const [name,attribute] of Object.entries(geometry.attributes))pieceGeometry.setAttribute(name,attribute);
            surfaceIndex(pieceGeometry,lists[i],xyz,true);
            const piece=new T.Mesh(pieceGeometry,mat.clone());
            piece.receiveShadow=true;
            mesh.add(piece);
            blockers[i-1].parts.push({material:piece.material,opacity:mat.opacity,
                transparent:mat.transparent,depthWrite:mat.depthWrite});
        }
        surfaceIndex(geometry,lists[0],xyz);
    }
    scene.userData.removedFaces=removedFaces;
    scene.userData.fieldDetail=lods.reduce((out,{full,compact})=>[out[0]+full.count/3,out[1]+compact.count/3],[0,0]);
    const worldCenter=new T.Vector3(),invModel=new T.Matrix4();
    let lastDetail='',lastCamera=new T.Vector3(Infinity,0,0);
    scene.userData.setDetail=full=>{
        for(const entry of lods){
            const index=full?entry.full:entry.compact;
            if(entry.g.index!==index)entry.g.setIndex(index);
        }
        lastDetail='';
    };
    scene.userData.updateDetail=(eye,quality,factor)=>{
        const kind=quality==='showroom'?'showroom':quality==='balanced'&&factor>.78?'near':'';
        if(quality==='4k')return;
        if(kind===lastDetail&&(!kind||lastCamera.distanceToSquared(eye)<.26*.26))return;
        lastDetail=kind;lastCamera.copy(eye);
        invModel.copy(meshes[0].matrixWorld);
        const radius2=kind==='showroom'?36:16;
        for(const {g,compact,fine,center} of lods){
            const index=kind&&fine&&worldCenter.copy(center).applyMatrix4(invModel).distanceToSquared(eye)<radius2?fine:compact;
            if(g.index!==index)g.setIndex(index);
        }
    };

    const map=carpetTexture(renderer);
    map.repeat.set(19,9.3);
    // A shallow repeating weave gives the gray carpet direction in a
    // grazing light without turning it into a noisy surface.
    const n=64, normalData=new Uint8Array(n*n*4);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const i=(y*n+x)*4;
        normalData.set([128+Math.round(15*Math.sin(x*Math.PI/4)*Math.cos(y*Math.PI/16)),128+Math.round(13*Math.sin(y*Math.PI/4)*Math.cos(x*Math.PI/16)),253,255],i);
    }
    const normalMap=new T.DataTexture(normalData,n,n);
    normalMap.wrapS=normalMap.wrapT=T.RepeatWrapping;
    normalMap.repeat.copy(map.repeat);
    normalMap.minFilter=T.LinearMipmapLinearFilter;normalMap.magFilter=T.LinearFilter;
    normalMap.generateMipmaps=true;normalMap.anisotropy=map.anisotropy;normalMap.needsUpdate=true;
    const floor=new T.Mesh(new T.PlaneGeometry(16.54,8.07),new T.MeshStandardMaterial({
        map,normalMap,color:'#d0d9e2',normalScale:new T.Vector2(.33,.33),roughness:.93
    }));
    floor.name='Neutral textured competition carpet';
    floor.rotation.x=-Math.PI/2;
    // The floor collider stays at zero. A 2 mm render separation leaves the
    // thin field tape and foot plates over the carpet without depth ties.
    floor.position.y=-.002;
    floor.receiveShadow=true;
    scene.add(floor);

    // Low-frequency contact shading anchors the field furniture at lower
    // graphics presets too. It's one thin decal, not extra scenery/colliders.
    const shadeMap=document.createElement('canvas');shadeMap.width=2048;shadeMap.height=1024;
    const ink=shadeMap.getContext('2d');
    function shadowPatch(x,z,width,depth,strength){
        ink.save();
        ink.translate((.5+x/16.54)*shadeMap.width,(.5+z/8.07)*shadeMap.height);
        ink.scale(width*shadeMap.width/16.54,depth*shadeMap.height/8.07);
        const edge=ink.createRadialGradient(0,0,.06,0,0,1);
        edge.addColorStop(0,'rgba(12,20,36,'+strength+')');
        edge.addColorStop(.55,'rgba(12,20,36,'+(strength*.44)+')');
        edge.addColorStop(1,'rgba(12,20,36,0)');
        ink.fillStyle=edge;ink.fillRect(-1,-1,2,2);ink.restore();
    }
    // Baked directional silhouettes for major fixtures. Their size and light
    // direction stay fixed and cost no additional draw calls or shadow passes.
    function castPatch(x,z,w,d,height,alpha){
        const corners=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
        const px=a=>(.5+a/16.54)*shadeMap.width,pz=a=>(.5+a/8.07)*shadeMap.height;
        ink.save();ink.filter='blur(2px)';ink.fillStyle='rgba(13,23,41,'+alpha+')';ink.beginPath();
        corners.forEach(([dx,dz],i)=>{const step=i===0?0:1;ink[i===0?'moveTo':'lineTo'](
            px(x+dx+height*.31*step),pz(z+dz-height*.38*step));});
        ink.closePath();ink.fill();ink.restore();
    }
    for(const side of [-1,1]){
        castPatch(side*3.645,0,1.12,1.16,1.1,.17);
        for(const ends of [-1,1])castPatch(side*3.645,ends*3.28,.21,1.55,.68,.14);
        shadowPatch(side*3.645,0,1.12,1.02,.37);
        for(const ends of [-1,1]){
            shadowPatch(side*3.645,ends*2.28,.69,1.12,.20);
            shadowPatch(side*6.42,ends*3.10,.63,.54,.13);
        }
        for(let z=-3.35;z<3.7;z+=.73)shadowPatch(side*8.17,z,.62,.64,.18);
    }
    // Paint the field markings and ambient occlusion into the same contact
    // layer as the furniture. All coordinates below are in field metres.
    ink.save();
    ink.translate(shadeMap.width/2,shadeMap.height/2);
    ink.scale(shadeMap.width/16.54,shadeMap.height/8.07);
    for(const side of [-1,1]){
        ink.save();
        ink.scale(side,side);
        const accent=side<0?'#2878da':'#db3548';
        // Carpet seams and reflected alliance colour along the driver wall.
        const spill=ink.createLinearGradient(8.27,0,7.38,0);
        spill.addColorStop(0,accent+'55');spill.addColorStop(1,accent+'00');
        ink.fillStyle=spill;ink.fillRect(7.38,-4.035,.89,8.07);
        ink.fillStyle=accent;
        ink.save();ink.translate(6.74,-1.65);ink.rotate(-Math.PI/2);
        ink.globalAlpha=.72;ink.font='900 0.295px sans-serif';ink.textAlign='center';
        ink.fillText(side<0?'BLUE  /  26':'RED  /  26',0,0);ink.restore();
        ink.fillStyle='#ffffff48';
        for(let mark=0;mark<15;mark++)ink.fillRect(4.54+mark*.22,3.71,.018,mark%5?.08:.16);
        ink.fillStyle=accent;
        ink.fillRect(8.10,-3.95,.055,7.9);
        for(const edge of [-1,1])ink.fillRect(3.645,edge*3.94-.027,4.49,.054);
        // Soft rail shadows and the tower's ladder silhouette.
        const rim=ink.createLinearGradient(0,4.035,0,3.75);
        rim.addColorStop(0,'#0c162b70');rim.addColorStop(1,'#0c162b00');
        ink.fillStyle=rim;ink.fillRect(-8.27,3.75,16.54,.285);
        ink.strokeStyle='rgba(14,25,45,.19)';ink.lineWidth=.052;
        ink.beginPath();
        for(const z of [-.716,.138]){
            ink.moveTo(7.21,z);ink.lineTo(7.21+side*.56,z-side*.7);
        }
        for(const h of [.69,1.18,1.69]){
            ink.moveTo(7.21+side*h*.31,-.716-side*h*.38);
            ink.lineTo(7.21+side*h*.31,.138-side*h*.38);
        }
        ink.stroke();
        ink.restore();
    }
    ink.fillStyle='rgba(245,249,255,.82)';
    ink.fillRect(-.024,-4.035,.048,8.07);
    ink.restore();
    const contactTexture=new T.CanvasTexture(shadeMap);contactTexture.colorSpace=T.SRGBColorSpace;
    const contactDecal=new T.Mesh(floor.geometry,new T.MeshBasicMaterial({
        map:contactTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    }));
    contactDecal.rotation.copy(floor.rotation);contactDecal.position.y=-.001;
    contactDecal.name='Baked field contact shading';scene.add(contactDecal);

    const ray=new T.Ray(),hit=new T.Vector3();
    scene.userData.fadeOccluders=(eye,target,dt,enabled=true)=>{
        ray.origin.copy(eye);
        ray.direction.copy(target).sub(eye).normalize();
        const length=eye.distanceTo(target);
        let faded=0;
        for(const blocker of blockers){
            const blocked=enabled&&ray.intersectBox(blocker.bounds,hit)&&eye.distanceTo(hit)<length-.08;
            if(blocked)faded++;
            const goal=blocked?.18:1;
            blocker.alpha+=(goal-blocker.alpha)*Math.min(1,dt*13);
            if(Math.abs(goal-blocker.alpha)<.012)blocker.alpha=goal;
            for(const part of blocker.parts){
                const transparent=blocker.alpha<.99||part.transparent;
                if(transparent!==part.material.transparent){
                    part.material.transparent=transparent;
                    part.material.needsUpdate=true;
                }
                part.material.opacity=part.opacity*blocker.alpha;
                part.material.depthWrite=blocker.alpha>=.99&&part.depthWrite;
            }
        }
        return faded;
    };
    return scene;
}
