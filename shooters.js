// Muzzle coordinates are in robot-local glTF axes. Rates are aggregate
// release targets across the whole mechanism.
const profiles={
    '581':  ['Drum',           14, .42, -.260,.559,-.010,    [-.16,0,.16]],
    '1114': ['Wide drum',      21, .44, -.194,.746,-.0059,   [-.1416,0,.1416]],
    '1425': ['Drum',           12, .45, -.204,.559,-.010,    [-.14,.14]],
    '1678': ['Wide dumper',    26, .44, -.361,.613,.00672,   [-.2016,0,.2016]],
    '1690': ['Single turret',  13, .79, -.008,.632,-.130, [0]],
    '1706': ['Twin turrets',   12, .75, -.235,.519,-.040,    [-.224,.220]],
    '4915': ['Single turret',   6, .78, -.135,.579,.041, [0]],
    '5000': ['Single turret',   6, .79,  .064,.577,-.008,   [0]],
    '6328': ['Wide drum',      24, .47, -.235,.572,.00078,   [-.1794,0,.1794]],
    '6800': ['Wide roller (preview)', 12, .56, -.342,.595,0, [-.225,-.075,.075,.225]],
    '7769': ['Wide dumper',    20, .43, -.194,.553,0,       [-.1155,.1155]],
    '9072': ['Twin turrets',   10, .78, -.211,.48, 0,   [-.19,.19]],
};
// Positive angles rotate the hood down around the CAD flywheel axis.
export const downpourLaunchReference=20*Math.PI/180;
export function downpourHoodAngle(spin){
    const u=Math.max(0,Math.min(1,spin));
    return (34-42*(u*u*(3-2*u)))*Math.PI/180;
}
export function downpourShotVariation(index,lane){
    // Repeatable, bounded variation. The feeder sometimes has to pick
    // up a gap in the stream instead of ejecting on a metronome.
    let n=(Math.imul(index+1,0x45d9f3b)^Math.imul(lane+1,0x119de1f3))>>>0;
    const random=()=>{
        n^=n<<13;n^=n>>>17;n^=n<<5;
        return (n>>>0)/4294967296;
    };
    return {
        timing:.78+.44*random()+(index%7===5?.30:0),
        lateral:(random()-.5)*.12,
        height:(random()-.5)*.09,
        flight:(random()-.5)*.071,
    };
}
const exitForward={'1114':[1,0,0],'1690':[.91,0,.415],'1706':[-.89,0,-.46],'4915':[0,0,-1],'5000':[1,0,0]};
const references={
    '581': ['Tuning estimate','https://www.chiefdelphi.com/t/team-581-blazing-bulldogs-2026-robot-reveal/516104/35'],
    '1114': ['Tuning estimate','https://www.youtube.com/watch?v=rNwCYy1jqj4'],
    '1425': ['Tuning estimate','https://www.youtube.com/watch?v=K3Ftdmvmw1E'],
    '1678': ['Tuning estimate','https://www.youtube.com/watch?v=QzzE6LV6Vsk'],
    '1690': ['Counted from one reveal cycle','https://www.chiefdelphi.com/t/orbit-1690-2026-robot-reveal-kepler/515277/19'],
    '1706': ['Tuning estimate','https://www.youtube.com/watch?v=O2KMy1tlU9M'],
    '4915': ['Tuning estimate','https://www.youtube.com/watch?v=c2czZJM7ifA'],
    '5000': ['Team measured 4–8','https://www.chiefdelphi.com/t/frc-5000-hammerheads-2026-build-thread-open-alliance/507502?page=15'],
    '6328': ['Team technical binder','https://drive.google.com/file/d/1jdVGivUltPaQ3_wGDXRlkQZBLpTBDL2V/view?usp=sharing'],
    '6800': ['Provisional sim tuning; not a team measurement','https://www.chiefdelphi.com/t/frc-6800-valor-2026-robot-cad-release/520715'],
    '7769': ['Tuning estimate','https://www.youtube.com/watch?v=2F4Y1YDxtiQ'],
    '9072': ['Team reported','https://www.chiefdelphi.com/t/team-9072-tigerbots-2026-cad-and-code-release/521421'],
};
export function shooterProfile(id){
    const [type,bps,flight,x,y,z,lanes]=profiles[id];
    const [bpsSource,bpsReference]=references[id];
    return {type,bps,flight,forward:exitForward[id]??[-1,0,0],bpsSource,bpsReference,
        muzzles:lanes.map(offset=>[x,y,z+offset])};
}

// Centerline landmarks in the model's shooting pose, in metres. Wide
// shooters have different feed and roller positions even at the same width.
const feederLandmarks={
    '581':  [[.015,.27,0],[-.112,.302,0],[-.211,.381,0],[-.226,.494,0]],
    '1114': [[.096,.297,0],[-.093,.324,0],[-.254,.575,0],[-.252,.678,0]],
    '1425': [[.055,.246,0],[-.109,.286,0],[-.156,.407,0],[-.203,.496,0]],
    '1678': [[.096,.248,0],[-.102,.293,0],[-.259,.385,0],[-.337,.533,0]],
    '1690': [[.060,.263,-.085],[-.134,.305,-.187],[-.119,.426,-.180],[-.068,.544,-.157]],
    '1706': [[.086,.242,0],[-.076,.270,0],[-.162,.397,0],[-.192,.465,0]],
    '4915': [[.120,.264,.120],[-.135,.355,.147],[-.135,.474,.127]],
    '5000': [[.127,.232,0],[-.038,.312,-.008],[-.021,.423,-.008],[.027,.520,-.008]],
    '6328': [[.078,.247,0],[-.069,.288,0],[-.179,.334,0],[-.195,.516,0]],
    '6800': [[.055,.259,0],[-.104,.276,0],[-.230,.405,0],[-.270,.548,0]],
    '7769': [[.125,.263,0],[-.054,.283,0],[-.084,.273,0],[-.134,.273,0],[-.184,.323,0]],
    '9072': [[.10,.20,0],[-.015,.275,0],[-.111,.35,0]],
};
export function fuelChannel(id,muzzle){
    const points=feederLandmarks[id];
    const spread=id==='1706'||id==='9072'||profiles[id][6].length>1;
    const path=points.map(([x,y,z],i)=>[x,y,spread?muzzle[2]*(i===0?.68:1):z]);
    if(id==='4915')path[2]=[muzzle[0],muzzle[1]-.043,muzzle[2]+.064];
    if(id==='1706'){
        path[2][2]+= .040;
        path[3][2]+= .023;
    }
    return [...path,muzzle];
}
