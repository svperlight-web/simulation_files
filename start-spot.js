// Work in meters. The editable starting band is kept away from hubs, ramps,
// tower, driver wall and rails on both alliances. Gameplay validates it too.
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function legalStartSpot(spot,side,lane='near'){
    const z=-side*(lane==='far'?-1.4:lane==='center'?0:1.4);
    if(!spot||![spot.x,spot.z,spot.yaw].every(Number.isFinite))return {x:side*5.38,z,yaw:0};
    return {x:side*clamp(side*spot.x,4.96,6.32),z:clamp(spot.z,-3.22,3.22),
        yaw:Math.atan2(Math.sin(spot.yaw),Math.cos(spot.yaw))};
}
export function initStartSpot({map,side,lane,marker,zone,readout,reset,left,right}){
    let custom=null,drag=null,previousSide=Number(side.value);
    const sideValue=()=>Number(side.value)===1?1:-1;
    const position=()=>legalStartSpot(custom,sideValue(),lane.value);
    const rounded=n=>Math.round(n*100)/100;
    function render(){
        const p=position(),blue=sideValue()<0;
        zone.setAttribute('x',827+(blue?-6.32:4.96)*100);
        marker.setAttribute('transform','translate('+[827+p.x*100,403.5+p.z*100].join(' ')+') rotate('+((blue?0:180)-p.yaw*180/Math.PI)+')');
        map.dataset.side=blue?'blue':'red';
        reset.disabled=!custom;
        const heading=Math.round(p.yaw*180/Math.PI);
        readout.textContent=custom?'Custom start · '+(heading===0?'facing center':heading+'° offset'):'Preset: '+lane.selectedOptions[0].textContent;
        map.setAttribute('aria-label','Starting spot. '+readout.textContent+'. Use arrow keys to move and J or L to rotate.');
    }
    function apply(p){custom=legalStartSpot(p,sideValue(),lane.value);render();}
    function rotate(by){const p=position();p.yaw+=by;apply(p);}
    function point(e){
        const inv=map.getScreenCTM()?.inverse();
        if(!inv)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(inv);
        const old=position();
        apply({x:rounded((p.x-827)/100),z:rounded((p.y-403.5)/100),yaw:old.yaw});
    }
    map.addEventListener('pointerdown',e=>{
        if(e.button!==0)return;
        drag=e.pointerId;map.focus({preventScroll:true});map.setPointerCapture(e.pointerId);point(e);
    });
    map.addEventListener('pointermove',e=>{if(drag===e.pointerId)point(e);});
    for(const name of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(name,e=>{if(drag===e.pointerId)drag=null;});
    map.addEventListener('keydown',e=>{
        const p=position(),step=e.shiftKey?.45:.15;
        switch(e.code){
        case 'ArrowLeft':p.x-=step;break;
        case 'ArrowRight':p.x+=step;break;
        case 'ArrowUp':p.z-=step;break;
        case 'ArrowDown':p.z+=step;break;
        case 'KeyJ':p.yaw+=Math.PI/12;break;
        case 'KeyL':p.yaw-=Math.PI/12;break;
        default:return;
        }
        e.preventDefault();e.stopPropagation();apply(p);
    });
    left.onclick=()=>rotate(Math.PI/12);right.onclick=()=>rotate(-Math.PI/12);
    reset.onclick=()=>{custom=null;render();};
    lane.addEventListener('change',()=>{custom=null;render();});
    side.addEventListener('change',()=>{
        if(custom&&sideValue()!==previousSide)custom={x:-custom.x,z:-custom.z,yaw:custom.yaw};
        previousSide=sideValue();render();
    });
    render();
    return {position};
}
