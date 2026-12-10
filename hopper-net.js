// A grid of fabric control points with fixed rail attachments. The same
// surface drives the rendered strands and the fuel clearance envelope.
const lastU=12,lastV=10,stride=lastV+1;
// Net lift above its resting shape. Perimeter knots never move.
const maxStretch=.185;
// Subject the large blanket rigs to the same contact solver, but with
// extra travel and a softer return. No new volume without a load.
const blanketLimits={'1114':[.262,111],'1678':[.240,127],'9072':[.262,112]};

export function createHopperFabric(id){
    const count=(lastU+1)*stride;
    const [limit,spring]=blanketLimits[id]??[maxStretch,147];
    return {limit,spring,
        height:new Float32Array(count),
        velocity:new Float32Array(count),
        force:new Float32Array(count),
        peak:0,
        revision:0
    };
}

export function fabricHeight(fabric,u,v){
    if(!fabric?.peak||u<=0||u>=1||v<=0||v>=1)return 0;
    const x=u*lastU,z=v*lastV;
    const i=Math.floor(x),j=Math.floor(z),tx=x-i,tz=z-j;
    const k=i*stride+j,h=fabric.height;
    const left=h[k]+(h[k+1]-h[k])*tz;
    const right=h[k+stride]+(h[k+stride+1]-h[k+stride])*tz;
    return left+(right-left)*tx;
}

export function stepHopperFabric(fabric,pose,contacts,dt){
    const {height,velocity,force,limit=maxStretch,spring=147}=fabric;
    if(!contacts.length&&!fabric.peak)return;
    const span=pose.front-pose.back,width=pose.width*2;
    const radius=.148;
    force.fill(0);
    for(const {x,z,pressure} of contacts){
        const u=(x-pose.back)*lastU/span,v=(z+pose.width)*lastV/width;
        const nearU=radius*lastU/span,nearV=radius*lastV/width;
        for(let i=Math.max(1,Math.ceil(u-nearU));i<=Math.min(lastU-1,Math.floor(u+nearU));i++){
            for(let j=Math.max(1,Math.ceil(v-nearV));j<=Math.min(lastV-1,Math.floor(v+nearV));j++){
                const d=((i-u)/nearU)**2+((j-v)/nearV)**2;
                if(d<1)force[i*stride+j]+=pressure*(1-d)**2*82;
            }
        }
    }
    const damping=Math.exp(-12*dt);
    // Use the old heights for all spring forces before advancing any point.
    for(let i=1;i<lastU;i++)for(let j=1;j<lastV;j++){
        const k=i*stride+j,h=height[k];
        const neighbors=height[k-stride]+height[k+stride]+height[k-1]+height[k+1];
        const acceleration=Math.min(130,force[k])+290*(neighbors-4*h)-spring*h;
        velocity[k]=(velocity[k]+dt*acceleration)*damping;
    }
    let peak=0;
    for(let i=1;i<lastU;i++)for(let j=1;j<lastV;j++){
        const k=i*stride+j;
        const next=height[k]+velocity[k]*dt;
        height[k]=Math.max(0,Math.min(limit,next));
        if(next<=0||next>=limit)velocity[k]=0;
        peak=Math.max(peak,height[k]);
    }
    if(!contacts.length&&peak<.0001){height.fill(0);velocity.fill(0);peak=0;}
    fabric.peak=peak;
    fabric.revision++;
}
