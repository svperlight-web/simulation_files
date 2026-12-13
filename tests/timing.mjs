import assert from 'node:assert/strict';
import {fixedClock} from '../fixed-clock.js';
import {createSoloMatch} from '../match-mode.js';
import {STEP} from '../physics.js';

for(const delay of [5, 16.7, 33, 100, 1000]){
    const clock=fixedClock(STEP), match=createSoloMatch('1690');
    let now=0,ticks=0,paused=false;
    clock.reset(now);
    while(match.seconds<160){
        now+=delay;
        clock.advance(now,match,()=>{
            assert(match.playable);
            if(ticks===0)assert(match.enterHub(-1));
            if(ticks===30*120)assert(!match.enterHub(-1));
            ticks++;
        });
        assert(Math.abs(ticks*STEP-Math.max(0,match.seconds))<1e-8);
        if(!paused&&ticks>=960){clock.reset(now+=5000);paused=true;}
    }
    assert.equal(ticks,19200);
    assert.equal(match.points,1);
}
console.log('Timing, countdown, shift and final scoring passed');
