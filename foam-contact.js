// Optional lumped-parameter foam model for the hopper. The visible/unloaded
// ball stays at its nominal diameter. Springs act at this radius; Rapier
// colliders provide a hard lower bound on compression and prevent tunnelling.
// The constants are intentionally provisional, not measured REBUILT foam data.
const MASS=.215;
const MAX_RADIAL_COMPRESSION=.0045;
const STIFFNESS=1500; // N/m, two balls in series are half as stiff
const DAMPING=8;      // N·s/m
const FORCE_LIMIT=19; // N per contact, safety limit for abrupt wall motion
const FRICTION=.19;

export const foamCoreRadius=radius=>radius-MAX_RADIAL_COMPRESSION;

export function foamNormalForce(overlap,separationSpeed,paired=false){
    if(!(overlap>0))return 0;
    const scale=paired?.5:1;
    return Math.max(0,Math.min(FORCE_LIMIT,scale*STIFFNESS*overlap-scale*DAMPING*separationSpeed));
}

export function createFoamContacts(radius,dt){
    const diameter=radius*2,cells=new Map(),buckets=[],states=[];
    const index=(x,y,z)=>x+1024*y+1048576*z;
    const grid=x=>Math.floor(x/diameter);
    // Apply tangential friction at the surface (including its spin), not
    // through the center. Limit it by the normal impulse at the contact.
    function wall(state,overlap,x,y,z){
        if(overlap<=0)return;
        const {v,w,p,ball}=state;
        const normal=foamNormalForce(overlap,v.x*x+v.y*y+v.z*z)*dt;
        if(!normal)return;
        state.depth=Math.max(state.depth,overlap);
        const dx=-radius*x,dy=-radius*y,dz=-radius*z;
        const vx=v.x+w.y*dz-w.z*dy,vy=v.y+w.z*dx-w.x*dz,vz=v.z+w.x*dy-w.y*dx;
        const along=vx*x+vy*y+vz*z;
        const sx=vx-along*x,sy=vy-along*y,sz=vz-along*z;
        const slip=Math.hypot(sx,sy,sz);
        const drag=slip>1e-6?Math.min(MASS*2/7,FRICTION*normal/slip):0;
        ball.hopperBody.applyImpulseAtPoint(
            {x:normal*x-sx*drag,y:normal*y-sy*drag,z:normal*z-sz*drag},
            {x:p.x+dx,y:p.y+dy,z:p.z+dz},true);
    }
    function pair(a,b){
        let x=b.p.x-a.p.x,y=b.p.y-a.p.y,z=b.p.z-a.p.z;
        const sq=x*x+y*y+z*z;
        if(sq>=diameter*diameter)return;
        const d=Math.sqrt(sq),overlap=diameter-d;
        if(d>1e-9){x/=d;y/=d;z/=d;}else{x=1;y=z=0;}
        const speed=(b.v.x-a.v.x)*x+(b.v.y-a.v.y)*y+(b.v.z-a.v.z)*z;
        const normal=foamNormalForce(overlap,speed,true)*dt;
        if(!normal)return;
        a.depth=Math.max(a.depth,overlap*.5);b.depth=Math.max(b.depth,overlap*.5);
        a.ball.hopperBody.applyImpulse({x:-x*normal,y:-y*normal,z:-z*normal},true);
        b.ball.hopperBody.applyImpulse({x:x*normal,y:y*normal,z:z*normal},true);
    }
    return function step(balls,min,max,heights,guides=[]){
        let bucketCount=0;
        cells.clear();
        for(let i=0;i<balls.length;i++){
            const ball=balls[i],body=ball.hopperBody,p=ball.local;
            const state=states[i]??(states[i]={});
            Object.assign(state,{ball,p,v:body.linvel(),w:body.angvel(),depth:0});
            const x=grid(p.x),y=grid(p.y),z=grid(p.z);
            for(let dz=-1;dz<=1;dz++)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
                const previous=cells.get(index(x+dx,y+dy,z+dz));
                if(previous)for(const other of previous)pair(other,state);
            }
            const key=index(x,y,z);
            let bucket=cells.get(key);
            if(!bucket){
                bucket=buckets[bucketCount]??(buckets[bucketCount]=[]);
                bucket.length=0;
                bucketCount++;
                cells.set(key,bucket);
            }
            bucket.push(state);
            wall(state,min[0]+radius-p.x,1,0,0);
            wall(state,p.x-max[0]+radius,-1,0,0);
            wall(state,min[2]+radius-p.z,0,0,1);
            wall(state,p.z-max[2]+radius,0,0,-1);
            const [floor,roof]=heights(p.x,radius,p.z);
            wall(state,floor-p.y,0,1,0);
            wall(state,p.y-roof,0,-1,0);
        }
        // An intake/feeder piece has a controlled pose, but transmits load
        // to stored fuel through the same soft normal force. Report the
        // opposite load to the mechanism rather than moving its guide.
        for(const {ball,p,v} of guides){
            const reaction=ball.foamReaction??(ball.foamReaction={x:0,y:0,z:0});
            reaction.x=reaction.y=reaction.z=0;
            const gx=grid(p.x),gy=grid(p.y),gz=grid(p.z);
            for(let dz=-1;dz<=1;dz++)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
                const bucket=cells.get(index(gx+dx,gy+dy,gz+dz));
                if(!bucket)continue;
                for(const stored of bucket){
                    let x=stored.p.x-p.x,y=stored.p.y-p.y,z=stored.p.z-p.z;
                    const sq=x*x+y*y+z*z;
                    if(sq>=diameter*diameter)continue;
                    const d=Math.sqrt(sq);
                    if(d>1e-9){x/=d;y/=d;z/=d;}else{x=1;y=z=0;}
                    const force=foamNormalForce(diameter-d,
                        (stored.v.x-v.x)*x+(stored.v.y-v.y)*y+(stored.v.z-v.z)*z,true);
                    if(!force)continue;
                    reaction.x-=x*force;reaction.y-=y*force;reaction.z-=z*force;
                    stored.depth=Math.max(stored.depth,(diameter-d)*.5);
                    stored.ball.hopperBody.applyImpulse({x:x*force*dt,y:y*force*dt,z:z*force*dt},true);
                }
            }
        }
        for(let i=0;i<states.length;i++){
            if(i<balls.length){
                const {ball,depth}=states[i];
                const strain=Math.min(MAX_RADIAL_COMPRESSION,depth)/radius;
                // Report rapid loading and a short spring-back, never a new
                // permanent ball size. The hard core isn't shown in rendering.
                const prior=ball.foamCompression??0;
                ball.foamCompression=Math.max(strain,prior*Math.exp(-dt*24));
            }else{
                states[i].ball=null;
                states[i].p=null;
            }
        }
        // Buckets that were not used this step must not hold retired balls.
        for(let i=bucketCount;i<buckets.length;i++)buckets[i].length=0;
    };
}
