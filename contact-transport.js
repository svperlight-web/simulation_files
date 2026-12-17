// Finite-force ball/roller capture. The visible CAD supplies each entrance and
// guide centerline; the approach remains a dynamic Rapier body until the nip.
// Parameters are uncalibrated foam/roller approximations, not a validated digital twin.
export const physicsProfiles = Object.freeze({
    gameplay: {foam:false, detailed:false, label:'Gameplay (fast)'},
    detailed: {foam:true, detailed:true, label:'Detailed contacts (experimental)'}
});
export const validPhysicsProfile = value => Object.hasOwn(physicsProfiles,value);
const clip=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export function rollerContact({entry,roller,axis,sign,span,velocity,rollerSpeed=1,dt,mass=.215}) {
    // The compliant tread reaches into the nominal sphere. No attraction
    // outside the contact band; no guaranteed capture on mere proximity.
    const across=axis==='x'?'z':'x';
    const gap=(entry[axis]-roller[axis])*sign;
    const lateral=entry[across]-roller[across];
    const dy=entry.y-roller.y;
    const contact=gap>=-.075&&gap<=.23&&Math.abs(lateral)<=span*.86&&Math.abs(dy)<=.12;
    if(!contact||rollerSpeed<.12)return {touching:false,ready:false,impulse:null};
    const inward=clip(2.8*rollerSpeed+velocity[axis]*sign,0,3.8);
    const lift=clip((roller.y+.013-entry.y)*16-velocity.y,-1.5,2.8);
    // Max 10 N total equivalent roller grip. Slip consumes motor load but
    // cannot prescribe a ball trajectory or teleport it through a blocker.
    const impulse={x:0,y:lift*mass,z:0};
    impulse[axis]=-sign*inward*mass;
    impulse[across]=clip(-lateral*1.8-velocity[across]*.14,-.6,.6)*mass;
    const m=Math.hypot(impulse.x,impulse.y,impulse.z),cap=10*dt;
    if(m>cap)for(const k of ['x','y','z'])impulse[k]*=cap/m;
    return {touching:true,ready:gap<=.085&&gap>=-.075&&Math.abs(dy)<.080,impulse};
}
// A driven guide can accelerate and decelerate, but not instantly jump to the
// commanded speed. A blocked guide stalls and has to accelerate again.
export function guideSpeed(guide,target,dt,blocked=false) {
    const old=guide.contactSpeed??0;
    const desired=blocked?0:Math.max(0,target);
    guide.contactSpeed=old+clip(desired-old,-45*dt,26*dt);
    return guide.contactSpeed;
}
