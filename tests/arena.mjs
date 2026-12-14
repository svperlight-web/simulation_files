import assert from 'node:assert/strict';
import {createSoloMatch} from '../match-mode.js';
import {drivetrain} from '../motor.js';
const game=createSoloMatch('1690',Math.random,1,'bots');
game.advance(3);
game.climb(3);assert.equal(game.points,0);
game.advance(60);
game.enterHub(1);
for(const level of [1,2,3,4]){
    game.climb(level);assert.equal(game.points,1+10*Math.min(3,level));
}
game.advance(30);assert.equal(game.snapshot().tower,30);
assert.equal(game.snapshot().ranked,false);
const solo=createSoloMatch('1690');
solo.advance(145);solo.climb(3);assert.equal(solo.points,0);
globalThis.localStorage={getItem:k=>k.endsWith('1690')?'{"type":"torque","ratio":7}':null};
assert(drivetrain('1690').torque>1);
assert.equal(drivetrain('9072').speed,1);
console.log('Tower scoring, ranked isolation and motor profiles passed');
