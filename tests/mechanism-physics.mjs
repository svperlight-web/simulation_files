import assert from 'node:assert/strict';
import {createMechanismPhysics,drivetrainForce} from '../mechanism-physics.js';

function settle(motor,args,frames=120){
    let speed;
    for(let i=0;i<frames;i++)speed=motor.step({dt:1/120,...args});
    return speed;
}

const command={intake:true,feed:true,shoot:true};
const practice=createMechanismPhysics(),detailed=createMechanismPhysics();
const initial=practice.step({dt:1/120,...command});
assert(initial.intake>0&&initial.intake<.5,'roller starts with nonzero, finite acceleration');
assert(initial.shoot>0&&initial.shoot<initial.intake,'flywheel spins up more slowly');
const initialCurrent=practice.status().current.shoot;
const full=settle(practice,command);
assert(full.shoot>.95&&full.feed>.95&&full.intake>.95);
assert(practice.status().current.shoot<initialCurrent,'back EMF limits free-running current');
const practiceShot=practice.shot();
const detailedFull=settle(detailed,{...command,detailed:true});
const detailedShot=detailed.shot();
assert(practiceShot<full.shoot&&detailedShot<detailedFull.shoot);
assert(detailedFull.shoot-detailedShot>full.shoot-practiceShot,'detailed profile shows stronger flywheel droop');
assert(settle(detailed,{...command,detailed:true},24).shoot>.95,'speed recovers after a shot');
const packed={intake:true,feed:true,intakeLoad:1,feedLoad:.9};
assert(settle(detailed,{...packed,detailed:true}).intake===0,'packed intake can physically stall');
assert(settle(detailed,{...packed,detailed:true}).feed===0,'packed feeder can physically stall');
assert(settle(practice,packed).intake>.8,'gameplay profile tolerates more intake resistance');
assert(settle(detailed,{...command,detailed:true},24).intake>.9,'unblocking restores motion');
const released=detailed.step({dt:1/120,detailed:true});
assert(released.intake>0&&released.intake<1,'roller coasts instead of snapping off');
assert(settle(detailed,{detailed:true},120).shoot<.02);
detailed.reset();
assert.deepEqual(detailed.status(),{speed:{intake:0,feed:0,shoot:0},current:{intake:0,feed:0,shoot:0}});

const drive=(vx,extra={})=>drivetrainForce({angle:0,x:120,z:35},{wheelVelocity:[vx,0],...extra});
const stationary=drive(0),fast=drive(4.95),overspeed=drive(5.30),lowerVoltage=drive(4.75,{battery:10});
assert(Math.hypot(stationary.x,stationary.z)<=120+1e-8,'combined forces stay within grip budget');
assert(stationary.x>fast.x&&fast.x>0);
assert(overspeed.x===0&&overspeed.z>0,'no motor push above unloaded speed; lateral grip persists');
assert(lowerVoltage.x<drive(4.75).x);
assert(drive(3.9,{motor:{speed:.90,torque:1/.90},detailed:true}).x>
       drive(3.9,{motor:{speed:1.10,torque:1/1.10},detailed:true}).x,'lower gearing gives more wheel force before back-EMF taper');
assert(drive(5.3,{motor:{speed:1.10,torque:1/1.10}}).x>0,'speed gearing moves torque taper above stock top speed');
const backing=drivetrainForce({angle:Math.PI/2,x:0,z:-110},{wheelVelocity:[0,4],tractionLimit:70});
assert(backing.z<0&&Math.abs(backing.z)<=70+1e-8,'braking handles nonzero orientation');

console.log('mechanisms: startup, load, stall/recovery, shot energy and reset passed');
console.log('drivetrain: back EMF, gearing, supply, orientation and combined traction passed');
