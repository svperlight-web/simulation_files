// A lumped, current-limited motor model. The representative Kraken X60
// free speed/stall values come from WCP's Motor Performance table:
// https://docs.wcproducts.com/welcome/electronics/kraken-x60/kraken-x60-motor/overview-and-features/motor-performance
// The equivalent shaft inertias, gear efficiencies, current limits and
// fuel drag are gameplay calibration, not measured data for any team.
const NOMINAL_VOLTS=12;
const STALL_AMPS=366;
const COIL_OHMS=NOMINAL_VOLTS/STALL_AMPS;
const TORQUE_PER_AMP=7.09/STALL_AMPS;
const MOTOR_FREE_RAD=6000*2*Math.PI/60;
const EMF_PER_RAD=(NOMINAL_VOLTS-2*COIL_OHMS)/MOTOR_FREE_RAD;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const finite=(n,fallback)=>Number.isFinite(n)?n:fallback;
const amps=(volts,shaftRate,limit)=>clamp((volts-EMF_PER_RAD*shaftRate)/COIL_OHMS,-limit,limit);
const rotor=(reduction,inertia,current,drag,coast)=>({
    reduction,inertia,current,drag,coast,rated:MOTOR_FREE_RAD/reduction,efficiency:.84
});
const ROTORS={
    // Effective reflected inertia includes linked rollers, belts and pulleys.
    intake:rotor(6.5,.0025,56,.012,9),
    feed:rotor(9,.0034,51,.019,9),
    shoot:rotor(1.12,.00076,62,.002,4.1)
};
const MAX_STEP=1/240;

export function createMechanismPhysics(){
    let speed={intake:0,feed:0,shoot:0};
    let ampsNow={intake:0,feed:0,shoot:0};
    let detailedLast=false,downpourLast=false;
    return {
        reset(){
            speed={intake:0,feed:0,shoot:0};
            ampsNow={intake:0,feed:0,shoot:0};
            detailedLast=false;downpourLast=false;
        },
        step({dt,intake=false,feed=false,shoot=false,intakeLoad=0,feedLoad=0,shootLoad=0,
            downpour=false,detailed=false,battery=NOMINAL_VOLTS}={}){
            detailedLast=Boolean(detailed);downpourLast=Boolean(downpour);
            dt=clamp(finite(dt,0),0,.05);
            if(!dt)return {...speed};
            battery=clamp(finite(battery,NOMINAL_VOLTS),0,13);
            const demand={intake,feed,shoot};
            const loads={intake:intakeLoad,feed:feedLoad,shoot:shootLoad};
            const n=Math.ceil(dt/MAX_STEP),h=dt/n;
            for(const channel of ['intake','feed','shoot']){
                const {rated,reduction,efficiency,current,drag,coast}=ROTORS[channel];
                const faster=channel==='shoot'&&downpour;
                const inertia=ROTORS[channel].inertia*(faster?.80:1);
                const unitLoad=clamp(finite(loads[channel],0),0,1.5);
                const duty=clamp(finite(Number(demand[channel]),0),0,1);
                const shaftTorque=TORQUE_PER_AMP*reduction*efficiency;
                const friction=drag*(detailed?1.5:1);
                const loadTorque=unitLoad*current*shaftTorque*(detailed?1.18:.42);
                let omega=speed[channel]*rated;
                for(let i=0;i<n;i++){
                    if(duty===0||battery===0){
                        // Controller neutral drag is not modeled as a motor command.
                        omega=Math.max(0,omega*Math.exp(-h*(faster?3.4:coast))-h*loadTorque/inertia);
                        ampsNow[channel]=0;
                    }else{
                        const currentDraw=amps(battery*duty,omega*reduction,current);
                        ampsNow[channel]=currentDraw;
                        const torque=currentDraw*shaftTorque-friction*Math.min(1,omega*.6)-loadTorque;
                        omega=clamp(omega+h*torque/inertia,0,rated*1.02);
                    }
                }
                speed[channel]=omega/rated;
            }
            return {...speed};
        },
        shot(joules){
            // Subtract energy, rather than a fixed speed amount: the same ball
            // takes a larger fraction of energy out of a slower launcher.
            const {rated,inertia}=ROTORS.shoot;
            const spent=clamp(finite(joules,detailedLast?6:2.4),0,120);
            speed.shoot=Math.sqrt(Math.max(0,speed.shoot**2-2*spent/(inertia*(downpourLast?.80:1)*rated*rated)));
            return speed.shoot;
        },
        status(){return {speed:{...speed},current:{...ampsNow}};}
    };
}

// Keep the existing velocity steering and lateral grip. Only wheel-axis
// thrust is capped by motor current, gearing and back-EMF; the combined
// force still must fit inside the available tire traction.
export function drivetrainForce(baseForce,{wheelVelocity=[0,0],tractionLimit=120,motor={},
    battery=NOMINAL_VOLTS,detailed=false}={}){
    const {angle}=baseForce;
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const along=finite(wheelVelocity[0],0)*dx+finite(wheelVelocity[1],0)*dz;
    const speedFactor=clamp(finite(motor.speed,1),.55,1.5);
    const scale=clamp(finite(motor.torque,1/speedFactor),.55,1.8);
    // Preserve the sim's established no-load floor speed (about 5.09 m/s
    // at 6:1), and model tuning presets as equivalent gearing.
    const reduction=6/speedFactor;
    const wheelRadius=5.09016*6/MOTOR_FREE_RAD;
    const requested=(baseForce.x*dx+baseForce.z*dz)*scale;
    const side=-baseForce.x*dz+baseForce.z*dx;
    const direction=Math.sign(requested);
    const supply=clamp(finite(battery,NOMINAL_VOLTS),0,13);
    const possible=Math.max(0,direction*amps(direction*supply,along*reduction/wheelRadius,detailed?48:62))*
        TORQUE_PER_AMP*reduction*.87/wheelRadius;
    const thrust=direction*Math.min(Math.abs(requested),supply===0?0:possible);
    const traction=Math.min(1,Math.max(0,finite(tractionLimit,0))/(Math.hypot(thrust,side)||1));
    return {angle,x:traction*(thrust*dx-side*dz),z:traction*(thrust*dz+side*dx)};
}
