// Workshop field coordinates. Front faces the neutral zone on both alliances.
export const HUB_X=3.645;
export const HUB_LIP=1.829;
const lanes=[-.366,-.122,.122,.366];

// Select the visible face, then use the tag-to-hub offset to aim at the opening.
export function hubTarget(position,side=-1){
    const x=side*HUB_X,dx=position.x-x,z=position.z;
    const alongX=Math.abs(dx)>=Math.abs(z);
    const face=Math.sign(alongX?dx:z)||1;
    const offset=alongX?[face*.627,.581,Math.sign(z)*.31]:[Math.sign(dx)*.31,.581,face*.61];
    const tag=[x+offset[0],HUB_LIP-offset[1],offset[2]];
    return {tag,opening:[tag[0]-offset[0],tag[1]+offset[1],tag[2]-offset[2]]};
}
// Test the descending crossing, so a fast ball cannot skip the opening.
export function hubEntry(before,after,radius){
    if(before.y<HUB_LIP||after.y>=HUB_LIP)return null;
    const t=(before.y-HUB_LIP)/(before.y-after.y);
    const x=before.x+(after.x-before.x)*t,z=before.z+(after.z-before.z)*t;
    const side=Math.sign(x);
    for(let i=0;i<6;i++){
        const a=(i+.5)*Math.PI/3;
        if((x-side*HUB_X)*Math.cos(a)+z*Math.sin(a)>.525-radius)return null;
    }
    return {x,y:HUB_LIP,z,side};
}
export function hubChute(entry,index,time,radius){
    const lane=lanes[index%lanes.length];
    const cx=entry.side*HUB_X;
    // The four slot centers align with the Workshop hub's three dividers.
    const end=.618+radius+.014;
    const duration=.39+(index%3)*.045;
    const drop=Math.min(1,time/.32);
    const roll=Math.max(0,Math.min(1,(time-.32)/duration));
    const travel=end*roll*(.55+.45*roll);
    return {
        x:entry.x+(cx-entry.x)*drop-entry.side*travel,
        y:entry.y+(1.085-entry.y)*drop*drop-.080*roll,
        z:entry.z+(lane-entry.z)*drop,
        velocity:roll===1?{x:-entry.side*end*1.45/duration,y:-.080/duration,z:0}:null,
        done:roll===1
    };
}
