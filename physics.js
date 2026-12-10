export const STEP = 1 / 120;
// Uniform visual and collision size: only a small reduction from the
// previous 142 mm diameter. Never resize balls inside a hopper.
export const RADIUS = .068;
// Baseline from the FRS 2910 reference card, converted from feet to metres.
// This calibrates the fleet's shared practice drivetrain.
export const DRIVE_SPEED = 16.7 * .3048;
export const DRIVE_ACCELERATION = 29 * .3048;
export const ROBOT_MASS = 53 + 4 * .35;
const MODULE_TRACTION = ROBOT_MASS * DRIVE_ACCELERATION / 4;
export const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
export const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
export function stick(x=0,y=0,deadzone=.12) {
    const mag=Math.hypot(x,y);
    if(mag<deadzone)return [0,0];
    const value=Math.pow(clamp((mag-deadzone)/(1-deadzone),0,1),1.4)/mag;
    return [x*value,y*value];
}
export function wheelForce(current,wish,angle,dt) {
    const speed=Math.hypot(...wish);
    let error=speed>.04?wrap(Math.atan2(wish[1],wish[0])-angle):0;
    let direction=1;
    if(Math.abs(error)>Math.PI/2){error-=Math.sign(error)*Math.PI;direction=-1;}
    angle+=clamp(error,-13.5*dt,13.5*dt);
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const along=current[0]*dx+current[1]*dz;
    const side=-current[0]*dz+current[1]*dx;
    // Rolling motor force falls toward free speed. Lateral scrub shares the traction budget.
    const longitudinal=clamp((direction*speed-along)*120,-MODULE_TRACTION,MODULE_TRACTION);
    const lateral=clamp(-side*112,-MODULE_TRACTION,MODULE_TRACTION);
    const traction=Math.min(1,MODULE_TRACTION/(Math.hypot(longitudinal,lateral)||1));
    return {angle,x:(dx*longitudinal-dz*lateral)*traction,z:(dz*longitudinal+dx*lateral)*traction};
}
// Workshop launch profiles adapted to Rapier rigid bodies.
export function shotVelocity(start,direction,motion,spin,{range,height,pass,seed,flight:baseFlight}){
    let state=seed>>>0;
    function noise(){
        let sum=-2;
        for(let i=0;i<4;i++){
            state=(Math.imul(state,1664525)+1013904223)>>>0;
            sum+=state/4294967296;
        }
        return sum;
    }
    const flight=pass?clamp(.48+range*.118,.56,1.91):baseFlight;
    const carry=pass?.36:1;
    const speed=range/flight+noise()*((pass?.016:.026)+.10*Math.max(0,.92-spin));
    const lateral=noise()*(pass?.024:.034+.011*range+.025*Math.hypot(motion.x,motion.z));
    return {
        x:direction.x*speed-direction.z*lateral+motion.x*carry,
        y:(height-start.y)/flight+4.905*flight+motion.y*carry+noise()*(.05+.025*range),
        z:direction.z*speed+direction.x*lateral+motion.z*carry
    };
}
