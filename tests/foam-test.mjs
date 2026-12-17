import assert from 'node:assert/strict';
import R from '../rapier.js';
import {createHopperWorld,hopperBounds,hopperHeights,packingCells} from '../fuel-flow.js';
import {foamNormalForce,foamCoreRadius} from '../foam-contact.js';
import {RADIUS,STEP} from '../physics.js';

await R.init();
class Point {
    constructor(x,y,z){this.set(x,y,z);}
    set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
    distanceToSquared(p){return (this.x-p.x)**2+(this.y-p.y)**2+(this.z-p.z)**2;}
}
const zero=new Point(0,0,0);
const gravity=new Point(0,-9.81,0);
const ball=(x,y,z)=>({local:new Point(x,y,z)});
const box=()=>({min:[-.40,0,-.35],max:[.40,.6,.35],travel:0,net:false,flex:0});
function step(w,balls,gr=zero,guides=[],i=0){
    w.step(balls,gr,0,0,null,guides,[],null,i*STEP);
}

assert.equal(foamNormalForce(0,-2),0);
assert(foamNormalForce(.004,-.2)>foamNormalForce(.004,.2));
assert(foamNormalForce(.004,-.2)>foamNormalForce(.002,-.2));
assert(foamCoreRadius(RADIUS)<RADIUS);

{
    const w=createHopperWorld(R,box(),STEP,{foam:true});
    const a=ball(-.065,.3,0),b=ball(.065,.3,0);
    const group=[a,b];
    for(const obj of group)w.add(obj,zero,zero);
    step(w,group);
    assert(a.foamCompression>.03&&a.foamCompression<.06,'mild compression before hard core');
    assert(a.hopperBody.linvel().x<0&&b.hopperBody.linvel().x>0);
    assert(Math.abs(a.hopperBody.linvel().x+b.hopperBody.linvel().x)<1e-6);
    for(let i=0;i<90;i++)step(w,group,zero,[],i);
    assert(a.foamCompression<.001,'foam recovers away from contact');
    assert(a.local.distanceToSquared(b.local)>(2*RADIUS)**2);
    w.free();
}
{
    const w=createHopperWorld(R,box(),STEP,{foam:true});
    const a=ball(0,.2,0),guide={ball:ball(-.132,.2,0)};
    w.add(a,zero,zero);
    step(w,[a],zero,[guide]);
    assert(guide.ball.foamReaction?.x<0);
    assert(a.hopperBody.linvel().x>0);
    step(w,[a]);
    assert.equal(guide.ball.foamReaction,null,'no stale guide load');
    w.free();
}
{
    const bin=box();
    const w=createHopperWorld(R,bin,STEP,{foam:true});
    const a=ball(0,.3,0);
    w.add(a,zero,zero);
    for(let i=0;i<270;i++)step(w,[a],gravity,[],i);
    assert(a.local.y<=RADIUS+.0004);
    assert(a.local.y>=foamCoreRadius(RADIUS));
    assert(Math.abs(a.hopperBody.linvel().y)<.05);
    assert(a.foamCompression>0,'gravity loads the foam where it touches the floor');
    w.free();
}
{
    const w=createHopperWorld(R,box(),STEP);
    const a=ball(0,.3,0);
    w.add(a,zero,zero);
    for(let i=0;i<270;i++)step(w,[a],gravity,[],i);
    assert.equal(a.foamCompression,undefined);
    assert(a.local.y>=RADIUS,'baseline dimensions unchanged');
    w.free();
}
console.log('Foam normal force bounds, momentum, recovery, guide reaction and rigid fallback passed.');
if(process.argv.includes('--benchmark')){
    const summarize=times=>{
        times.sort((a,b)=>a-b);
        return {meanMs:+(times.reduce((s,t)=>s+t,0)/times.length).toFixed(3),
            p95Ms:+times[Math.ceil(.95*times.length)-1].toFixed(3)};
    };
    for(const id of ['6800','9072','1114']){
        for(const foam of [false,true]){
            const bin=hopperBounds(id);
            const w=createHopperWorld(R,bin,STEP,{foam});
            const balls=[];
            for(const [x,y,z] of packingCells(id)){
                const [low,high]=hopperHeights(bin,x,RADIUS,z);
                if(y<low||y>high)continue;
                const a=ball(x,y,z);
                balls.push(a);w.add(a,zero,zero);
            }
            let maxCompression=0;
            const times=[];
            for(let i=0;i<360;i++){
                const t=i*STEP;
                const gr=new Point(6*Math.sin(t*2),-9.81,4*Math.sin(t*3.5));
                const before=performance.now();
                w.step(balls,gr,1.4*Math.sin(t*2),2.8*Math.cos(t*2),null,[],[],null,t);
                if(i>=60)times.push(performance.now()-before);
                for(const a of balls){
                    assert([a.local.x,a.local.y,a.local.z].every(Number.isFinite));
                    maxCompression=Math.max(maxCompression,a.foamCompression??0);
                }
            }
            console.log(id,foam?'foam':'rigid',balls.length,'balls',summarize(times),
                'peak radial compression',maxCompression.toFixed(4));
            w.free();
        }
    }
}
if(process.argv.includes('--benchmark')){
    for(const foam of [false,true]){
        const bin={min:[-.44,0,-.36],max:[.44,.47,.36],travel:0,net:false,flex:0};
        const w=createHopperWorld(R,bin,STEP,{foam});
        const balls=[];
        const pitch=2*RADIUS+.002;
        for(let i=0;i<6;i++)for(let j=0;j<3;j++)for(let k=0;k<5;k++){
            const a=ball((i-2.5)*pitch,(j+.52)*pitch,(k-2)*pitch);
            balls.push(a);w.add(a,zero,zero);
        }
        const times=[],gr=new Point(0,-9.81,0);
        let maxSpeed=0;
        for(let tick=0;tick<480;tick++){
            const t=tick*STEP;
            gr.set(7*Math.sin(t*2.5),-9.81,5*Math.sin(t*3));
            const before=performance.now();
            w.step(balls,gr,.7*Math.sin(t*3),2.1*Math.cos(t*3),null,[],[],null,t);
            if(tick>=60)times.push(performance.now()-before);
            for(const a of balls){
                const v=a.hopperBody.linvel();
                maxSpeed=Math.max(maxSpeed,Math.hypot(v.x,v.y,v.z));
                assert([a.local.x,a.local.y,a.local.z].every(Number.isFinite));
                for(const [value,low,high] of [[a.local.x,bin.min[0],bin.max[0]],
                    [a.local.y,bin.min[1],bin.max[1]],[a.local.z,bin.min[2],bin.max[2]]]){
                    assert(value>low&&value<high,'hopper containment');
                }
            }
        }
        assert(maxSpeed<4,'bounded speeds under sustained driving acceleration');
        times.sort((a,b)=>a-b);
        console.log('Packed box',foam?'foam':'rigid',balls.length,'balls',
            'p95 ms',times[Math.ceil(.95*times.length)-1].toFixed(3),'max speed',maxSpeed.toFixed(3));
        w.free();
    }
}
