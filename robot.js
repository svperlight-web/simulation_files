import {downpourHoodAngle,downpourLaunchReference} from './shooters.js?v=18';
import * as T from 'three';
import {GLTFLoader} from './GLTFLoader.js';
import {MeshoptDecoder} from './meshopt_decoder.module.js';
import {fabricHeight} from './hopper-net.js?v=4';
import {hopperNetRails,hopperNetPose,hopperNetSag} from './fuel-flow.js?v=26';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const sanitize = T.PropertyBinding.sanitizeNodeName;
const initial = new T.Quaternion();
const yaw = new T.Quaternion();
const up = new T.Vector3(0,1,0);
const shaftRotation = new T.Quaternion();
function spinAxis(sampler) {
    const a=new T.Quaternion(),b=new T.Quaternion();
    const end=sampler.parameterPositions.at(-1);
    for(let t=0;t+.032<end;t+=.032){
        a.fromArray(sampler.evaluate(t));
        b.fromArray(sampler.evaluate(t+.032));
        a.invert().multiply(b).normalize();
        if(a.w<0)a.set(-a.x,-a.y,-a.z,-a.w);
        const axis=new T.Vector3(a.x,a.y,a.z);
        if(axis.lengthSq()>.001)return axis.normalize();
    }
    return new T.Vector3(0,1,0);
}

function classify(name, row) {
    const lower=name.toLowerCase();
    const label=Object.entries(row.joints).find(([key])=>sanitize(key)===name)?.[1];
    if(label)return label;
    if (/hopper|net|blanket|slide/.test(lower) && !/roller/.test(lower)) return 'hopper';
    if (/carriage|intake|kicker swing|kicker bar/.test(lower)&&!/roller|wheel/.test(lower)) return 'deploy';
    if (/flywheel|dye.rotor|indexer|wheel.stackup|feeder|roller|transfer.kicker/.test(lower)) return 'spin';
    if (/turret/.test(lower) && !/hood/.test(lower)) return 'aim';
    if (/hood/.test(lower)) return 'hood';
    return 'demo';
}
function remove620LooseFasteners(wrapper) {
    const point=new T.Vector3();
    let removed=0;
    wrapper.updateMatrixWorld(true);

    wrapper.traverse(node=>{
        if(!node.isMesh||node.material.name!=='Custom | CAD finish (0.565, 0.565, 0.565)')return;
        const {geometry}=node;
        const {position}=geometry.attributes;
        if(!geometry.index)return;
        const loose=new Uint8Array(position.count);
        for(let i=0;i<position.count;i++){
            point.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld);
            // Four disconnected hardware pairs on the static chassis, ahead of the bumper.
            const z=Math.abs(point.z);
            if(point.x>.404&&point.x<.434&&point.y>.041&&point.y<.070&&
                ((z>.315&&z<.325)||(z>.347&&z<.357)))loose[i]=1;
        }
        const kept=[];
        for(let i=0;i<geometry.index.count;i+=3){
            const a=geometry.index.getX(i),b=geometry.index.getX(i+1),c=geometry.index.getX(i+2);
            if(!(loose[a]&&loose[b]&&loose[c]))kept.push(a,b,c);
        }
        removed+=(geometry.index.count-kept.length)/3;
        if(kept.length!==geometry.index.count)geometry.setIndex(kept);
    });
    return removed;
}

let wovenFabric;
async function buildHopperNet(wrapper,id){
    const anchors=hopperNetRails[id];
    if(!anchors)return null;
    wovenFabric??=loader.loadAsync('./hopper-fabric.glb').then(({scene})=>{
        const mesh=scene.getObjectByProperty('isMesh',true);
        return mesh.geometry;
    });
    const geometry=(await wovenFabric).clone();
    wrapper.traverse(mesh=>{
        if(!mesh.isMesh)return;
        for(let node=mesh;node&&node!==wrapper;node=node.parent){
            if(/hopper[_ .-]*(?:net|blanket)|match[_ .-]*hopper[_ .-]*net/i.test(node.name)){
                mesh.visible=false;
                break;
            }
        }
    });
    const [back,,,,,,width]=anchors;
    const positions=geometry.getAttribute('position').setUsage(T.DynamicDrawUsage);
    geometry.getAttribute('normal').setUsage(T.DynamicDrawUsage);
    const coordinates=geometry.getAttribute('uv');
    const source=positions.array.slice();
    const samples=new Map(),pointSamples=[];
    for(let i=0;i<positions.count;i++){
        const u=coordinates.getX(i),v=coordinates.getY(i);
        const key=u+':'+v;
        if(!samples.has(key))samples.set(key,{u,v});
        pointSamples.push(samples.get(key));
    }
    const material=new T.MeshStandardMaterial({
        color:id==='9072'?0xc88037:id==='1114'?0xa72e3b:id==='6800'?0x131719:0x313a47,
        roughness:.84,metalness:0
    });
    const net=new T.Mesh(geometry,material);
    net.name='Blender woven hopper fabric';
    net.frustumCulled=false;
    wrapper.add(net);
    let lastPose=-1,lastRevision=-1,lastFabric;
    return (pose,fabric)=>{
        const revision=fabric?.revision??0;
        if(Math.abs(pose-lastPose)<.001&&revision===lastRevision&&fabric===lastFabric)return;
        lastPose=pose;lastRevision=revision;lastFabric=fabric;
        const {front,frontY,backY}=hopperNetPose(id,pose);
        for(const sample of samples.values()){
            const {u,v}=sample;
            // Coordinates travel between the embedded rail loops. Retain the
            // authored strand diameter and crossing relief at every pose.
            sample.dx=T.MathUtils.lerp(back,front,u)-u*.60;
            sample.dy=T.MathUtils.lerp(backY,frontY,u)+fabricHeight(fabric,u,v)-hopperNetSag(u,v,pose,id);
            sample.dz=(v-.5)*(width*2-.66);
        }
        for(let i=0;i<pointSamples.length;i++){
            const {dx,dy,dz}=pointSamples[i];
            const k=i*3;
            positions.setXYZ(i,source[k]+dx,source[k+1]+dy,source[k+2]+dz);
        }
        positions.needsUpdate=true;
        geometry.computeVertexNormals();
    };
}

// Opaque CAD instances can share a draw call when they move with the same
// rigid ancestor. Keep moving pivots, transparent parts, and unique meshes.
function batchRepeatedHardware(wrapper,tracks) {
    const animated=new Set(tracks.map(t=>t.node));
    const batches=new Map(),inverse=new T.Matrix4(),matrix=new T.Matrix4();
    wrapper.updateMatrixWorld(true);
    wrapper.traverse(mesh=>{
        if(!mesh.isMesh||mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.children.length||animated.has(mesh)||
            !mesh.visible||mesh.morphTargetInfluences||Array.isArray(mesh.material)||mesh.material.transparent||
            mesh.material.alphaTest>0||mesh.renderOrder!==0)return;
        let anchor=wrapper;
        for(let p=mesh.parent;p&&p!==wrapper;p=p.parent){
            if(!p.visible)return;
            if(anchor===wrapper&&animated.has(p))anchor=p;
        }
        const key=[anchor.id,mesh.geometry.id,mesh.material.id,mesh.castShadow,mesh.receiveShadow].join('|');
        let group=batches.get(key);
        if(!group){group={anchor,meshes:[]};batches.set(key,group);}
        group.meshes.push(mesh);
    });
    let saved=0;
    for(const {anchor,meshes} of batches.values()){
        if(meshes.length<4)continue;
        inverse.copy(anchor.matrixWorld).invert();
        const usable=meshes.filter(m=>matrix.multiplyMatrices(inverse,m.matrixWorld).determinant()>0);
        if(usable.length<4)continue;
        const first=usable[0],batch=new T.InstancedMesh(first.geometry,first.material,usable.length);
        batch.name='Repeated CAD hardware';
        batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
        usable.forEach((m,i)=>{
            batch.setMatrixAt(i,matrix.multiplyMatrices(inverse,m.matrixWorld));
            m.removeFromParent();
        });
        batch.computeBoundingSphere();anchor.add(batch);
        saved+=usable.length-1;
    }
    return saved;
}


export async function loadRobot(row) {
    const {scene,animations}=await loader.loadAsync('./'+row.id+'.glb?v=3');
    const nodes=new Map(),bumperCloth=new Set(),bumperNumbers=new Set();
    scene.traverse(n=>{
        nodes.set(n.name,n);
        if(!n.isMesh)return;
        const mats=Array.isArray(n.material)?n.material:[n.material];
        if(row.id==='6800')for(const m of mats){
            if(m.name==='Bumper Cloth')bumperCloth.add(m);
            if(m.name==='Bumper Numbers')bumperNumbers.add(m);
            // Matte black structure, near-black rollers, and Valor gold trim.
            // Leave the CAD fasteners and electronics on their original finishes.
            if(m.name==='CAD Finish 01')m.color.set('#343638');
            if(m.name==='CAD Finish 02')m.color.set('#26282a');
            if(m.name==='CAD Finish 17')m.color.set('#444647');
            if(m.name==='CAD Finish 20')m.color.set('#373a3c');
            if(m.name==='CAD Finish 24')m.color.set('#202223');
            if(m.name==='CAD Finish 04')m.color.set('#dfad38');
        }
        n.castShadow=mats.some(m=>!m.transparent);n.receiveShadow=true;
        for(const m of mats)if(m.transparent){
            m.depthWrite=false;
            m.polygonOffset=true;
            m.polygonOffsetFactor=-1;
            m.polygonOffsetUnits=-1;
        }
    });
    const wrapper=new T.Group();
    wrapper.add(scene);
    // Blender's Z-up is rotated into glTF Y-up. Remove the showroom placement.
    scene.position.set(-row.origin[0],-row.origin[2],row.origin[1]);
    const trimmedTriangles=row.id==='620'?remove620LooseFasteners(wrapper):0;
    const tracks=[];
    const used=new Set();
    for(const clip of animations)for(const track of clip.tracks) {
        const dot=track.name.lastIndexOf('.');
        const node=nodes.get(track.name.slice(0,dot));
        const prop=track.name.slice(dot+1);
        if(!node||used.has(track.name)||!['position','quaternion','scale','morphTargetInfluences'].includes(prop))continue;
        used.add(track.name);
        const mode=prop==='morphTargetInfluences'?'hopper':classify(node.name,row);
        if(mode==='demo')continue;
        const sampler=track.createInterpolant();
        const atStart=Array.from(sampler.evaluate(0));
        tracks.push({node,prop,sampler,mode,atStart,axis:mode==='spin'&&prop==='quaternion'?spinAxis(sampler):null});
    }
    if(row.id==='581'){
        // This CAD child is a full-width cylinder. The other long intake meshes
        // contain carriage hardware and must follow only the deployment track.
        const roller=nodes.get(sanitize('581 | Intake CAD.004'));
        if(roller)tracks.push({node:roller,axis:new T.Vector3(0,0,-1),prop:'quaternion',
            mode:'spin',atStart:roller.quaternion.toArray()});
        for(let i=tracks.length-1;i>=0;i--){
            const t=tracks[i];
            if(t.node.name!==sanitize('581 | Roller floor'))continue;
            t.node[t.prop].fromArray(t.atStart);
            tracks.splice(i,1);
        }
    }
    wrapper.updateMatrixWorld(true);
    const fabric=await buildHopperNet(wrapper,row.id);
    const batchedDraws=batchRepeatedHardware(wrapper,tracks);
    const turretTracks=tracks.filter(t=>t.mode==='aim'&&t.prop==='quaternion')
        .map(track=>({track,pivot:wrapper.worldToLocal(track.node.getWorldPosition(new T.Vector3()))}))
        .sort((a,b)=>a.pivot.z-b.pivot.z);
    const turretPivots=turretTracks.map(({track,pivot},lane)=>{
        track.lane=lane;
        return pivot;
    });
    // Use the rig's adjustable hood as the moving reference for its
    // throat and outlet. The measured landmarks are in the full-spin pose.
    const hood=turretPivots.length>0&&row.id!=='1690'&&row.id!=='5000'?null:
        tracks.find(track=>track.mode==='hood'&&track.prop==='quaternion'&&
        /hood/i.test(track.node.name)&&!/pinion|left|right/i.test(track.node.name));
    const hoodOrigin=hood?wrapper.worldToLocal(hood.node.getWorldPosition(new T.Vector3())):null;
    const hoodParent=hood?.node.parent.getWorldQuaternion(new T.Quaternion());
    const hoodParentInverse=hoodParent?.clone().invert();
    const hoodDuration=row.id==='6800'?1.8:74/30;
    const hoodReference=hood?new T.Quaternion().fromArray(hood.sampler.evaluate(hoodDuration)).invert():null;
    const hoodDelta=new T.Quaternion();
    const active=row.deploy/30-1/30;
    let alliance=null;
    return {wrapper,tracks,row,trimmedTriangles,batchedDraws,turretPivots,hoodOrigin,
        setAlliance(next){
            if(!bumperCloth.size||alliance===next)return;
            alliance=next;
            for(const cloth of bumperCloth)cloth.color.set(next===0?'#18191b':next<0?'#3a4970':'#a62035');
            for(const numeral of bumperNumbers)numeral.color.set(next===0?'#e3b445':'#f1f1ee');
        },
        hoodRotation(spin){
            if(!hood)return null;
            if(row.id==='6800'){
                const half=(downpourLaunchReference-downpourHoodAngle(spin))*.5;
                return hoodDelta.set(0,0,Math.sin(half),Math.cos(half))
                    .premultiply(hoodParent).multiply(hoodParentInverse);
            }
            return hoodDelta.fromArray(hood.sampler.evaluate(hoodDuration*spin))
                .multiply(hoodReference).premultiply(hoodParent)
                .multiply(hoodParentInverse);
        },
        apply({deploy,secondaryDeploy,hopper,netFabric,aim,aims,spin,clock}) {
        for(const t of tracks){
            let sample=0;
            switch(t.mode){
                case 'deploy':
                    if(row.id==='5000'&&/small/i.test(t.node.name))sample=72/30*secondaryDeploy;
                    else sample=active*deploy;
                    break;
                case 'hopper': sample=active*(row.id==='6800'?deploy:Math.max(hopper,deploy));break;
                case 'spin': break;
                case 'hood': sample=hoodDuration*spin;break;
            }
            if(row.id==='6800'&&t===hood){
                const half=-downpourHoodAngle(spin)*.5;
                t.node.quaternion.set(0,0,Math.sin(half),Math.cos(half));
                continue;
            }
            const values=t.sampler?.evaluate(sample);
            if(t.prop==='morphTargetInfluences'){
                for(let i=0;i<values.length;i++)t.node.morphTargetInfluences[i]=values[i];
            }else if(t.axis){
                shaftRotation.setFromAxisAngle(t.axis,clock[t.node.name]||0);
                t.node.quaternion.fromArray(t.atStart).multiply(shaftRotation);
            }else if(t.prop==='quaternion'&&t.mode==='aim'){
                initial.fromArray(t.atStart);
                yaw.setFromAxisAngle(up,aims?.[t.lane]??aim);
                t.node.quaternion.copy(yaw).multiply(initial);
            }else t.node[t.prop].fromArray(values);
        }
        fabric?.(row.id==='6800'?deploy:Math.max(deploy,hopper),netFabric);
    }};
}

export function disposeRobot(robot) {
    const geometries=new Set(),materials=new Set(),textures=new Set();
    robot.wrapper.traverse(o=>{
        if(!o.isMesh)return;
        geometries.add(o.geometry);
        if(o.isInstancedMesh)o.dispose();
        for(const mat of Array.isArray(o.material)?o.material:[o.material]){
            materials.add(mat);
            for(const v of Object.values(mat))if(v?.isTexture)textures.add(v);
        }
    });
    for(const x of textures)x.dispose();
    for(const x of materials)x.dispose();
    for(const x of geometries)x.dispose();
}

// Grid buckets allow inexpensive neighborhood queries for floor fuel.
export class FuelGrid {
    cells=new Map();
    key(x,z){return Math.floor(x*2)+','+Math.floor(z*2);}
    add(ball,p){
        const key=this.key(p.x,p.z);
        if(!this.cells.has(key))this.cells.set(key,[]);
        this.cells.get(key).push(ball);
    }
    near(x,z){
        const result=[];
        for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
            const bucket=this.cells.get(this.key(x+i*.5,z+j*.5));
            if(bucket)result.push(...bucket);
        }
        return result;
    }
}
