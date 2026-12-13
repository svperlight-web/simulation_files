import assert from 'node:assert/strict';
import {createSoloMatch} from '../match-mode.js';
import {sessions,createCoach,parsePace,paceAt,savedPace} from '../practice.js';
import {shapeStick} from '../drive-options.js';
import {STEP} from '../physics.js';

const records=new Map();
globalThis.localStorage={setItem:(k,v)=>records.set(k,v),getItem:k=>records.get(k)??null};
const robot={
    translation:()=>({x:-5.3,y:.15,z:1.4}),
    rotation:()=>({x:0,y:0,z:0,w:1})
};
for(const [mode,{seconds}] of Object.entries(sessions)){
    const session=createSoloMatch('1690',()=>0,-1,mode,false);
    const coach=createCoach(mode,'1690',-1,null);
    assert.equal(session.snapshot().clock,seconds);
    assert.equal(session.enterHub(-1),false);
    session.advance(3);
    for(let i=0;i<seconds*120;i++){
        if(i===60)assert(session.enterHub(-1));
        assert(!session.enterHub(1));
        if(mode!=='solo')assert(session.snapshot().hub);
        session.advance(STEP);
        coach.sample(session.seconds,robot,session.points,i===12?17:0);
    }
    assert.equal(session.snapshot().key,'final');
    assert(!session.enterHub(-1));
    coach.finish(robot,1,0);
    assert.equal(coach.stats().peak,17);
    assert.equal(coach.stats().first,'0.51 s');
    const file=JSON.stringify(coach.data);
    const ghost=parsePace(file);
    assert.equal(ghost.trace.at(-1)[0],seconds);
    assert.equal(paceAt(ghost,-1).score,0);
    assert.equal(paceAt(ghost,seconds).score,1);
    assert.equal(paceAt(ghost,seconds/2).y,.15);
    assert.deepEqual(savedPace(mode,'1690',-1),ghost);
    assert.equal(savedPace(mode,'1690',1),null);
    ghost.trace[1][0]=-1;
    assert.throws(()=>parsePace(JSON.stringify(ghost)));
}
assert.equal(records.has('fuel-lab-solo-best-1690'),false);
const ranked=createSoloMatch('1690');
ranked.advance(3);
ranked.enterHub(-1);
ranked.advance(160);
assert.equal(records.get('fuel-lab-solo-best-1690'),'1');
assert.throws(()=>parsePace('x'.repeat(160001)));
assert.throws(()=>parsePace('{"version":1,"mode":"__proto__"}'));
assert.deepEqual(shapeStick(.01,0,.12,1),[0,0]);
assert(shapeStick(.6,0,.12,2)[0]<shapeStick(.6,0,.12,1)[0]);
assert(Math.abs(Math.hypot(...shapeStick(1,1,.12,1.4))-1)<1e-6);
console.log('Session scoring, records, ghost validation, timing and input curves passed');
const race=createSoloMatch('1690',()=>0,-1,'solo',false,false);
race.advance(3);race.enterHub(-1);race.advance(30);
assert.equal(race.snapshot().key,'shift-1');
assert.equal(race.snapshot().hub,true);
import {clearFraction,clearChase} from '../chase-view.js';
assert.equal(clearFraction(0,0,-2,0,3.645),1);
assert(clearFraction(0,0,4,0,3.645)<.71);
assert(clearFraction(-5.38,1.4,-4.1,0,3.645)<.65);
for(const side of [-1,1]){
    const robot={x:0,y:0,z:0},eye={x:side*4,y:2,z:0},target={x:0,y:.3,z:0};
    clearChase(eye,target,robot,3.645);
    assert(Math.abs(eye.x)<2.8&&eye.y>2);
}
