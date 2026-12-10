import * as T from 'three';

export function createFreeCamera({camera,viewport,isLite,canMove,keyInUse,panScale}){
    const navigation=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown']);
    const keys=new Set(),pointers=new Map();
    const center=new T.Vector3(),target=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3(),planeUp=new T.Vector3();
    const flatForward=new T.Vector3(),euler=new T.Euler(0,0,0,'YXZ');
    const up=new T.Vector3(0,1,0),map={x:0,z:0,zoom:1};
    let enabled=false,wasLite=false,yaw=0,pitch=0;
    const clamp=T.MathUtils.clamp;
    function syncMap(p){
        map.x=p.x;map.z=p.z;map.zoom=1;
    }
    function toggle(p){
        enabled=!enabled;
        clear();
        if(enabled){
            euler.setFromQuaternion(camera.quaternion,'YXZ');
            yaw=euler.y;pitch=euler.x;
            wasLite=isLite();
            syncMap(p);
            return true;
        }
        return false;
    }
    function clear(){
        keys.clear();
        for(const id of pointers.keys())if(viewport.hasPointerCapture(id))viewport.releasePointerCapture(id);
        pointers.clear();
    }
    function basis(){
        forward.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
        right.set(Math.cos(yaw),0,-Math.sin(yaw));
        planeUp.crossVectors(right,forward).normalize();
        flatForward.set(-Math.sin(yaw),0,-Math.cos(yaw));
    }
    function move(x,y,pan=false){
        if(isLite()){
            const scale=panScale()*map.zoom;
            map.x-=x/scale;map.z-=y/scale;
        }else if(pan){
            basis();
            camera.position.addScaledVector(right,-.015*x).addScaledVector(planeUp,.015*y);
        }else{
            yaw-=x*.005;
            pitch=clamp(pitch-y*.005,-1.53,1.53);
        }
    }
    function dolly(amount){
        if(isLite())map.zoom=clamp(map.zoom*Math.exp(amount*.0025),.42,3.8);
        else{
            basis();
            camera.position.addScaledVector(forward,clamp(amount*.016,-3.2,3.2));
        }
    }
    viewport.addEventListener('pointerdown',e=>{
        if(!enabled||!canMove()||(e.pointerType==='mouse'&&e.button!==0&&e.button!==2))return;
        e.preventDefault();
        pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button===2});
        viewport.setPointerCapture(e.pointerId);
    });
    viewport.addEventListener('pointermove',e=>{
        const old=pointers.get(e.pointerId);
        if(!enabled||!old||!canMove())return;
        const other=[...pointers].find(([id])=>id!==e.pointerId)?.[1];
        const dx=e.clientX-old.x,dy=e.clientY-old.y;
        if(other){
            const previous=Math.max(10,Math.hypot(old.x-other.x,old.y-other.y));
            const next=Math.max(10,Math.hypot(e.clientX-other.x,e.clientY-other.y));
            move(dx*.5,dy*.5,true);
            dolly(Math.log(next/previous)*290);
        }else move(dx,dy,old.pan);
        old.x=e.clientX;old.y=e.clientY;
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture']){
        viewport.addEventListener(event,e=>pointers.delete(e.pointerId));
    }
    viewport.addEventListener('wheel',e=>{
        if(!enabled||!canMove())return;
        e.preventDefault();
        dolly(-e.deltaY*(e.deltaMode===1?15:e.deltaMode===2?120:1));
    },{passive:false});
    viewport.addEventListener('contextmenu',e=>{if(enabled&&canMove())e.preventDefault();});
    addEventListener('keydown',e=>{
        if(!enabled||!canMove()||!navigation.has(e.code)||(keyInUse(e.code)&&!e.altKey))return;
        if(e.target instanceof Element&&e.target.matches('input,select,textarea,[contenteditable=true]'))return;
        if(e.metaKey||e.ctrlKey)return;
        keys.add(e.code);
        e.preventDefault();
        e.stopImmediatePropagation();
    },true);
    addEventListener('keyup',e=>keys.delete(e.code),true);
    addEventListener('blur',clear);
    function update(dt,look,p){
        if(!enabled)return;
        if(isLite()&&!wasLite)syncMap(p);
        wasLite=isLite();
        const held=code=>Number(keys.has(code));
        const x=held('ArrowRight')-held('ArrowLeft');
        const z=held('ArrowUp')-held('ArrowDown');
        const y=held('PageUp')-held('PageDown');
        const speed=dt*4/Math.max(1,Math.hypot(x,y,z));
        if(isLite()){
            map.x=clamp(map.x+x*speed/map.zoom,-55,55);
            map.z=clamp(map.z-z*speed/map.zoom,-55,55);
            if(y)dolly(y*dt*350);
        }else{
            basis();
            camera.position.addScaledVector(right,x*speed).addScaledVector(flatForward,z*speed).addScaledVector(up,y*speed);
            camera.position.clamp(center.set(-55,.12,-55),target.set(55,26,55));
            look.copy(camera.position).addScaledVector(forward,10);
            camera.lookAt(look);
        }
    }
    return {toggle,clear,update,get active(){return enabled;},get map(){return enabled?map:null;}};
}
