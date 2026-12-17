import {asuraSideClearance,hasMeasuredHopperFloor,measuredHopperOffset} from './hopper-floor.js?v=2';
import {createHopperFabric,fabricHeight,stepHopperFabric} from './hopper-net.js?v=4';
import {RADIUS} from './physics.js?v=25';
import {createFoamContacts,foamCoreRadius} from './foam-contact.js?v=1';

export const FUEL_DIAMETER=2*RADIUS;
const pitch=FUEL_DIAMETER+.006;
const wallInset=RADIUS+.012;

// Bounds describe the space inside the panels in the common stowed pose.
// Coordinates use glTF axes relative to the robot origin.
const hoppers={
    '581':  [[-.22,.235,-.315],[.31,.527,.315]],
    '1114': [[-.057,.316,-.348],[.135,.675,.348]],
    '1425': [[-.14,.152,-.32],[.294,.479,.32]],
    '1678': [[-.135,.224,-.322],[.212,.548,.322]],
    '1690': [[-.045,.219,-.334],[.288,.532,.334]],
    '1706': [[-.015,.197,-.337],[.306,.505,.337]],
    '4915': [[-.09,.162,-.29],[.30,.46,.29]],
    '5000': [[-.21,.155,-.29],[.22,.436,.29]],
    '6328': [[-.15,.15,-.29],[.29,.468,.29]],
    '6800': [[-.145,.249,-.307],[.407,.495,.307]],
    '7769': [[-.158,.207,-.318],[.294,.488,.318]],
    '9072': [[.059,.176,-.338],[.30,.54,.338]],
};

// Interior stations measured from the animated CAD in chassis coordinates.
// Each floor/roof pair runs from the feeder side to the moving intake wall.
const cadHoppers={
    '581':  {front:[.326,.625],floor:[[.236,.255],[.236,.269]],roof:[[.553,.546],[.574,.527]],width:.325},
    '1114': {front:[.145,.440],floor:[[.273,.315],[.225,.278]],roof:[[.748,.693],[.706,.693]],width:.337,fineIntake:true},
    '1678': {front:[.225,.527],floor:[[.224,.224],[.224,.224]],roof:[[.559,.558],[.698,.554]],width:.322,raisedRear:true},
    '1690': {front:[.294,.603],floor:[[.219,.233],[.219,.246]],roof:[[.548,.545],[.551,.482]],width:.334},
    '1706': {front:[.308,.613],floor:[[.197,.201],[.197,.201]],roof:[[.517,.515],[.517,.515]],width:.347},
    '6328': {front:[.338,.647],floor:[[.15,.229],[.15,.229]],roof:[[.553,.509],[.553,.509]],width:.322},
    '6800': {front:[.407,.642],floor:[[.141,.249],[.141,.249]],roof:[[.518,.519],[.518,.519]],width:.307,fineIntake:true},
    '7769': {front:[.304,.603],floor:[[.217,.205],[.215,.178]],roof:[[.549,.523],[.549,.490]],width:.330,fineIntake:true},
    '9072': {front:[.249,.503],floor:[[.207,.320],[.210,.315]],roof:[[.459,.630],[.452,.510]],width:.342,fineIntake:true}
};
// Sections through the deployed CAD roller beds. The values are support
// surfaces after allowing for a fuel sphere's radius, in chassis meters.
const rollerBeds={
    // Valor's measured roller tops: the bed drops toward the rear feeder.
    '6800': [
        [-.145,.154], [-.078,.145],[-.030,.142],[.027,.163],
        [.084,.184],[.142,.205],[.198,.226],[.255,.238],
        [.313,.249],[.407,.248],[.642,.244]
    ],
    // Citrus Circuits: rear floor, the driven roller rise, and the
    // drop into the forward receiving deck. Taken from the deployed mesh.
    '1678': [
        [-.135,.182],[-.079,.186],[-.030,.189],[.055,.181],[.115,.228],
        [.179,.251],[.204,.262],[.247,.214],[.287,.176],[.353,.187],
        [.408,.209],[.467,.226],[.527,.239]
    ],
    '1690': [
        [-.045,.194], [.08,.155], [.18,.160], [.27,.177],
        [.32,.181], [.36,.167], [.40,.228], [.48,.304], [.603,.329]
    ],
    '9072': [
        [.059,.238], [.14,.210], [.18,.160], [.21,.145],
        [.25,.174], [.30,.217], [.36,.224], [.41,.268], [.508,.347]
    ],
};
const lerp=(a,b,t)=>a+(b-a)*t;
const supportSamples=[.50,.79].flatMap(fraction=>Array.from({length:8},(_,i)=>[
    fraction*Math.cos(i*Math.PI/4),fraction*Math.sin(i*Math.PI/4),Math.sqrt(1-fraction*fraction)
]));

function proceduralRollerBed(bin,x,z){
    const sections=bin.rollerBed;
    let i=1;
    while(i<sections.length-1&&x>sections[i][0])i++;
    const [x0,y0]=sections[i-1], [x1,y1]=sections[i];
    const across=Math.abs(z);
    const side=bin.id==='9072'?
        // CAD scans showed the old 140 mm side ramp occupied the open
        // roller-bed shoulders. It is a shallow lip, not a solid ramp.
        Math.min(.034,Math.max(0,across-.172)*.48)*Math.max(0,Math.min(1,(.42-x)/.12)):
        bin.id==='6800'||bin.id==='1678'?0:Math.min(.09,Math.max(0,across-.215)*.95);
    const turret=bin.id==='1690'?
        Math.min(.10,Math.max(0,.02-z)*.55)*Math.max(0,Math.min(1,(.23-x)/.13)):0;
    const open=lerp(y0,y1,Math.max(0,Math.min(1,(x-x0)/(x1-x0))))+side+turret;
    const t=bin.extension;
    if(t===1||bin.id==='6800')return open;
    const [front,rear]=bin.cad.floor;
    const start=lerp(front[0],rear[0],t),end=lerp(front[1],rear[1],t);
    const baseline=start+(end-start)*(x-bin.min[0])/(bin.max[0]-bin.min[0]);
    return lerp(baseline,open,t);
}

function rollerBed(bin,x,z){
    return proceduralRollerBed(bin,x,z)-(bin.id==='1678'?0:measuredHopperOffset(bin.id,x,z,bin.extension,'depth'));
}
function bedClearance(bin,x,z,radius){
    if(!bin.rollerBed){
        const floor=panel(bin,'floor');
        return floor.start+(x-bin.min[0])*floor.slope+radius*Math.hypot(1,floor.slope);
    }
    if(!radius)return rollerBed(bin,x,z);
    // Offset the support surface for a full sphere at slope and shoulder
    // transitions, where a vertical radius alone admits clipping.
    let support=proceduralRollerBed(bin,x,z)+radius;
    for(const [dx,dz,dy] of supportSamples)
        support=Math.max(support,proceduralRollerBed(bin,x+dx*radius,z+dz*radius)+dy*radius);
    return support-(bin.id==='1678'?0:measuredHopperOffset(bin.id,x,z,bin.extension,'depth'))+
        (bin.id==='9072'?Math.max(0,radius-RADIUS+.001)*.75:0);
}
// Back x and height, shut front x and height, open front x and height,
// half width, and the open back height where the anchor also travels.
export const hopperNetRails={
    '581':  [.320,.558,.338,.549,.643,.528,.339,.576],
    '1114': [-.027,.707,.155,.752,.449,.707,.370],
    '1678': [.227,.559,.235,.558,.538,.554,.335,.698],
    '1690': [.297,.548,.309,.548,.621,.482,.352,.552],
    '1706': [-.009,.519,.321,.517,.625,.517,.371],
    '6328': [.015,.555,.352,.510,.660,.510,.333],
    '6800': [-.070,.533,.3975,.518,.6325,.518,.337],
    '7769': [-.020,.552,.322,.543,.624,.494,.349],
    '9072': [.103,.471,.249,.637,.546,.517,.366]
};
// Front rail x/height and back rail height from the original animated CAD
// at quarter, half and three-quarter deployment.
const intermediateRails={
    '581':  [[.338,.549,.558],[.384,.553,.569],[.643,.528,.576]],
    '1114': [[.155,.752,.707],[.226,.741,.707],[.449,.707,.707]],
    '1678': [[.235,.558,.559],[.312,.554,.579],[.536,.554,.580]],
    '1690': [[.309,.548,.548],[.421,.526,.552],[.618,.482,.552]],
    '1706': [[.321,.517,.519],[.358,.517,.519],[.625,.517,.519]],
    '6328': [[.352,.510,.555],[.476,.510,.555],[.660,.510,.555]],
    '7769': [[.322,.543,.552],[.407,.529,.552],[.624,.494,.552]],
    '9072': [[.260,.633,.471],[.300,.619,.471],[.457,.557,.471]]
};
const railFrames=Object.fromEntries(Object.entries(hopperNetRails).map(([id,rails])=>{
    const [,backY,closed,closedY,open,openY,,backOpenY=backY]=rails;
    return [id,[[closed,closedY,backY],...(intermediateRails[id]??[]),[open,openY,backOpenY]]];
}));
export function hopperNetPose(id,pose){
    const [back,,closed,closedY,open,,width]=hopperNetRails[id];
    if(id==='6800'){
        // Linear interpolation of the same 19 samples used in the GLB.
        const phase=Math.min(18,Math.max(0,pose*18));
        const index=Math.min(17,Math.floor(phase));
        const at=i=>{const u=Math.min(1,Math.max(0,((i/9)-.35)/1.45));return u*u*(3-2*u);};
        const extension=lerp(at(index),at(index+1),phase-index);
        return {back,backY:hopperNetRails[id][1],front:lerp(closed,open,extension),frontY:closedY,width,extension};
    }
    const phase=Math.min(4,Math.max(0,pose*4));
    const i=Math.min(3,Math.floor(phase));
    const frames=railFrames[id];
    const t=phase-i;
    const [x0,frontY0,backY0]=frames[i];
    const [x1,frontY1,backY1]=frames[i+1];
    const front=x0+(x1-x0)*t;
    return {back,front,width,frontY:frontY0+(frontY1-frontY0)*t,
        backY:backY0+(backY1-backY0)*t,extension:(front-closed)/(open-closed)};
}
export function netWeight(along,across){
    return Math.max(0,1-Math.abs(across))*Math.sin(Math.PI*Math.min(1,Math.max(0,along)));
}
export function hopperNetSag(u,v,pose,id){
    const weight=netWeight(u,2*v-1);
    // Downpour uses the same contact-driven woven fabric as the other robots.
    if(id==='6800')return (.024+.014*pose)*weight;
    return .029*pose*weight;
}
function clothCeiling(bin,x,z,radius,allowFlex){
    const {back,front,width,backY,frontY}=bin.netPose;
    if(x<back-radius||x>front+radius||Math.abs(z)>width+radius)return null;
    // Sweep the actual top of a sphere under the same surface drawn by
    // the renderer. Off-center samples don't have a full radius of height.
    let ceiling=Infinity;
    const visit=(px,pz,dome)=>{
        const u=(px-back)/(front-back),v=(pz+width)/(2*width);
        if(u<0||u>1||v<0||v>1)return;
        const surface=lerp(backY,frontY,u)-hopperNetSag(u,v,bin.pose,bin.id)+
            (allowFlex?fabricHeight(bin.fabric,u,v):0);
        ceiling=Math.min(ceiling,surface-dome);
    };
    visit(x,z,radius);
    for(const [dx,dz,dy] of supportSamples)visit(x+dx*radius,z+dz*radius,dy*radius);
    return Number.isFinite(ceiling)?ceiling:null;
}
export function hopperBounds(id){
    const [min,max]=hoppers[id];
    const cad=cadHoppers[id];
    if(!cad)return {min,max:max.slice(),travel:0,net:false,flex:0};
    const bed=rollerBeds[id];
    const mappedFloor=!bed&&hasMeasuredHopperFloor(id);
    return {id,mappedFloor,rollerBed:bed,min:[min[0],Math.min(...cad.floor.flat(),...(bed??[]).map(([,y])=>y)),-cad.width],
        max:[cad.front[0],Math.max(...cad.roof.flat()),cad.width],
        travel:cad.front[1]-cad.front[0],cad,extension:0,net:true,netPose:hopperNetPose(id,0),fabric:createHopperFabric(id),pose:0,flex:0};
}

function panel(bin,pair){
    const profiles=bin.cad[pair],t=bin.extension;
    const start=profiles[0][0]+(profiles[1][0]-profiles[0][0])*t;
    const end=profiles[0][1]+(profiles[1][1]-profiles[0][1])*t;
    return {start,end,slope:(end-start)/(bin.max[0]-bin.min[0])};
}
// The rear lid of 1678 rises vertically. Its front net then slopes down
// from that lid to the moving intake rail.
function raisedRoof(bin){
    const {back,backY,frontY}=bin.netPose;
    const end=bin.max[0];
    const seam=Math.min(back,end);
    return {seam,backY,frontY,slope:(frontY-backY)/Math.max(.001,end-seam)};
}
export function hopperHeights(bin,x,clearance,z=0,allowFlex=true){
    if(!bin.cad)return [bin.min[1]+clearance,bin.max[1]-clearance];
    const roof=panel(bin,'roof'),dx=x-bin.min[0];
    const room=measuredHopperOffset(bin.id,x,z,bin.extension,'headroom');
    let ceiling=roof.start+dx*roof.slope-clearance*Math.hypot(1,roof.slope)+room;
    // The flexible blanket is the ceiling where it actually covers the
    // hopper. A second flat lid in the same space used to veto real room.
    const cloth=bin.fabric?clothCeiling(bin,x,z,clearance,allowFlex):null;
    if(bin.cad.raisedRear){
        const {seam,backY,slope}=raisedRoof(bin);
        const netSide=backY+(x-seam)*slope-clearance*Math.hypot(1,slope);
        ceiling=x<seam?backY-clearance:(cloth??netSide);
        if(x<seam+clearance&&cloth!==null)ceiling=Math.min(backY-clearance,cloth);
    }else if(cloth!==null)ceiling=cloth;
    // The Orbit turret sweeps across the upper rear corner. The lower
    // transfer shelf beneath it still feeds the shooter.
    if(bin.id==='1690'&&x<.135&&z<.046-(x-.03)*1.6)
        ceiling=Math.min(ceiling,.369-clearance);
    let base=bedClearance(bin,x,z,clearance);
    if(bin.id==='1690'){
        // The back corner shares the bed with the turret-drive bracket.
        const nearBracket=Math.max(0,Math.min(1,(.052-x)/.024));
        const turretSide=Math.max(0,Math.min(1,(.046-Math.abs(z+.058))/.023));
        base+=.017*nearBracket*turretSide;
        // This external rail crosses the upper edge of the roller bed.
        const sideRail=Math.max(0,Math.min(1,(.049-Math.abs(x-.248))/.021));
        const atSide=Math.max(0,Math.min(1,(z+clearance-.315)/.016));
        base=Math.max(base,lerp(base,.362,sideRail*atSide));
    }
    if(bin.id==='9072'){
        base+=.012*Math.max(0,Math.min(1,(x-.400)/.048));
        const side=asuraSideClearance(x,z,bin.extension);
        if(side){
            base=Math.max(base,side[0]);
            ceiling=Math.min(ceiling,side[1]);
        }
    }
    if(bin.id==='1114'){
        // The side-roller brackets sit higher than the main floor
        // at the back of the blanket, alongside the elevator.
        const along=Math.max(0,Math.min(1,(.117-x)/.070));
        const across=Math.max(0,Math.min(1,(Math.abs(z)+clearance-.225)/.092));
        const frontRail=Math.max(0,Math.min(1,(x-.296)/.062));
        base+=.079*along*across+.037*frontRail;
        // Keep the short rigid handoff shoulders, but not an invisible
        // full-width ceiling over the center of the flexible blanket.
        if(Math.abs(z)>.205){
            const frontPanel=Math.max(0,Math.min(1,(x-.272)/.058));
            ceiling=Math.min(ceiling,.697-clearance+.10*(1-frontPanel));
        }
    }
    if(bin.mappedFloor)base-=measuredHopperOffset(bin.id,x,z,bin.extension,'depth');
    return [base,bin.rollerBed?ceiling:Math.max(base,ceiling)];
}

function recoverBedClearance(bin,p,v,radius=RADIUS+.0005){
    const [floor,roof]=hopperHeights(bin,p.x,radius,p.z);
    if(floor<=roof)return false;
    // The rollers and the net can converge at the corners. In these
    // columns the motion continues sideways into the open chamber.
    const {min,max}=bin;
    for(const reach of [.018,.036,.064,.10,.15,.21,.28,.37]){
        for(const [dx,dz] of supportSamples.slice(0,8)){
            const x=Math.min(max[0]-radius,Math.max(min[0]+radius,p.x+dx*reach*2));
            const z=Math.min(max[2]-radius,Math.max(min[2]+radius,p.z+dz*reach*2));
            const [lo,hi]=hopperHeights(bin,x,radius,z);
            if(lo>hi)continue;
            if((x-p.x)*v.x<0)v.x=0;
            if((z-p.z)*v.z<0)v.z=0;
            p.x=x;p.z=z;
            return true;
        }
    }
    return false;
}

// Round fuel packs in staggered rows. Every candidate has wall clearance
// and a full diameter of clearance from every installed neighboring cell.
export function packingCells(id){
    const {min,max}=hopperBounds(id);
    // Choose the fuller of two layouts that fit the same measured interior.
    const layouts=[[],[]];
    for(const [variant,cells] of layouts.entries()){
        const rowPitch=variant?pitch:pitch*Math.sqrt(3)/2;
        const layerPitch=variant?pitch:pitch*Math.sqrt(2/3);
        for(let layer=0,y=min[1]+wallInset;y<=max[1]-wallInset+1e-6;layer++,y+=layerPitch){
            const offset=variant?0:layer%2*rowPitch/3;
            for(let row=0,x=min[0]+wallInset+offset;x<=max[0]-wallInset+1e-6;row++,x+=rowPitch){
                const start=min[2]+wallInset+(!variant&&(row+layer)%2?pitch/2:0);
                const count=1+Math.floor((max[2]-wallInset-start+1e-6)/pitch);
                for(let col=0;col<count;col++){
                    const z=start+col*pitch;
                    if(cells.every(([a,b,c])=>(a-x)**2+(b-y)**2+(c-z)**2>=pitch**2-1e-8))cells.push([x,y,z]);
                }
            }
        }
    }
    return layouts[0].length>=layouts[1].length?layouts[0]:layouts[1];
}


// [mouth, roller nip, transfer] in the deployed pose, where floor fuel first
// meets the roller and then follows the measured lift into the hopper.
const intakes={
    '581': [[.65,.078,0],[.54,.138,0],[.38,.253,0]],
    '1114': [[.475,.078,0],[.398,.147,0],[.222,.311,0]],
    '1425': [[.64,.078,0],[.558,.164,0],[.342,.23,0]],
    '1678': [[.55,.078,0],[.448,.146,0],[.269,.227,0]],
    '1690': [[.625,.078,0],[.563,.115,0],[.462,.352,0]],
    '1706': [[.653,.078,0],[.577,.146,0],[.383,.218,0]],
    '4915': [[.55,.078,0],[.474,.152,0],[.329,.239,0]],
    '5000': [[0,.078,-.655],[0,.138,-.559],[0,.213,-.36]],
    '6328': [[.68,.078,0],[.59,.112,0],[.397,.244,0]],
    '6800': [[.655,.078,0],[.585,.132,0],[.359,.273,0]],
    '7769': [[.64,.078,0],[.561,.125,0],[.379,.245,0]],
    '9072': [[.617,.078,0],[.531,.133,0],[.291,.310,0]],
};
export const intakePath=id=>intakes[id];

// A small physics world follows the chassis. This keeps the pile in robot
// coordinates while its spheres exchange momentum and roll on the panels.
// The CAD envelope acts as an additional contact constraint after Rapier's
// rigid-body step. Resolve any pair contact that its wall correction created.
function settleFuelContacts(bin,balls,coreRadius=RADIUS){
    const radius=coreRadius+.0005,diameter=2*coreRadius-.001;
    const {min,max}=bin,dirty=new Set();
    const aNext={x:0,y:0,z:0},bNext={x:0,y:0,z:0};
    function project(out,p,dx,dy,dz){
        out.x=Math.max(min[0]+radius,Math.min(max[0]-radius,p.x+dx));
        out.z=Math.max(min[2]+radius,Math.min(max[2]-radius,p.z+dz));
        const [floor,roof]=hopperHeights(bin,out.x,radius,out.z);
        if(floor>roof)return false;
        out.y=Math.max(floor,Math.min(roof,p.y+dy));
        return true;
    }
    for(let iteration=0;iteration<5;iteration++){
        let changed=false;
        for(let i=0;i<balls.length;i++)for(let j=i+1;j<balls.length;j++){
            const a=balls[i].local,b=balls[j].local;
            const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
            const squared=x*x+y*y+z*z;
            if(squared>=diameter*diameter)continue;
            const distance=Math.sqrt(squared);
            const move=Math.min(.013,(diameter-distance)*.57);
            const dx=distance?move*x/distance:move;
            const dy=distance?move*y/distance:0;
            const dz=distance?move*z/distance:0;
            const okA=project(aNext,a,-dx,-dy,-dz);
            const okB=project(bNext,b,dx,dy,dz);
            const nextA=okA?aNext:a,nextB=okB?bNext:b;
            if((nextB.x-nextA.x)**2+(nextB.y-nextA.y)**2+(nextB.z-nextA.z)**2<=squared+1e-10)continue;
            if(okA){a.set(aNext.x,aNext.y,aNext.z);dirty.add(i);}
            if(okB){b.set(bNext.x,bNext.y,bNext.z);dirty.add(j);}
            changed=true;
        }
        if(!changed)break;
    }
    for(const i of dirty)balls[i].hopperBody.setTranslation(balls[i].local,true);
}
export function createHopperWorld(R,bin,dt,{foam=false,solverIterations=10}={}){
    const world=new R.World({x:0,y:-9.81,z:0});
    world.timestep=dt;
    world.numSolverIterations=solverIterations;
    world.integrationParameters.normalizedAllowedLinearError=.0002;
    const {min,max}=bin;
    const coreRadius=foam?foamCoreRadius(RADIUS):RADIUS;
    const compression=foam?createFoamContacts(RADIUS,dt):null;
    const clearance=coreRadius+.0005;
    const verticalBounds=(x,radius,z)=>hopperHeights(bin,x,radius,z);
    const skin=foam?.0005:.003,thickness=.06;
    const [x0,y0,z0]=min,[x1,y1,z1]=max;
    const center={x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2};
    const half={x:(x1-x0)/2,y:(y1-y0)/2,z:(z1-z0)/2};
    const stretch=[],panels=[];
    let front,previousEdge=x1,previousFlex=0,previousRoof=0;
    const axes=['x','y','z'];
    for(const axis of axes){
        for(const sign of [-1,1]){
            const size={x:half.x+thickness,y:half.y+thickness,z:half.z+thickness};
            size[axis]=thickness;
            const position={...center,[axis]:center[axis]+sign*(half[axis]+thickness-skin)};
            const wall=world.createCollider(R.ColliderDesc.cuboid(size.x,size.y,size.z)
                .setTranslation(position.x,position.y,position.z)
                .setFriction(axis==='y'?.22:.16).setRestitution(.24));
            if(axis==='y'&&(bin.cad||(bin.net&&sign>0)))panels.push({wall,sign});
            else if(axis!=='x')stretch.push({wall,size,position});
            else if(sign>0)front={wall,position};
        }
    }
    const raisedLid=bin.cad?.raisedRear?world.createCollider(
        R.ColliderDesc.cuboid(.1,thickness,half.z+thickness).setFriction(.22).setRestitution(.24)):null;
    function setPanel(wall,sign,left,right,start,end,flex=0){
        const span=Math.max(.001,right-left);
        const angle=Math.atan2(end-start,span),offset=sign*(thickness-skin);
        wall.setHalfExtents({x:Math.hypot(span,end-start)*.5+.007,y:thickness,z:half.z+thickness});
        wall.setTranslation({x:(right+left)*.5-Math.sin(angle)*offset,
            y:(start+end)*.5+Math.cos(angle)*offset+flex,z:center.z});
        wall.setRotation({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)});
    }
    let bedExtension=-1;
    function placeRollerBed(wall){
        // Update only with the moving geometry. A fixed triangle mesh is
        // cheaper than updating individual collider shapes every tick.
        const vertices=[],triangles=[];
        const n=24,m=18;
        for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
            const x=lerp(min[0]-.02,max[0]+.02,i/n);
            const z=lerp(min[2]-.02,max[2]+.02,j/m);
            vertices.push(x,bin.rollerBed?rollerBed(bin,x,z):hopperHeights(bin,x,0,z,false)[0],z);
            if(i===n||j===m)continue;
            const k=i*(m+1)+j;
            triangles.push(k,k+1,k+m+1,k+1,k+m+2,k+m+1);
        }
        wall.setTranslation({x:0,y:0,z:0});
        wall.setShape(new R.TriMesh(new Float32Array(vertices),new Uint32Array(triangles)));
    }
    function placePanels(){
        for(const {wall,sign} of panels){
            if((bin.rollerBed||bin.mappedFloor)&&sign<0){
                if(Math.abs(bin.extension-bedExtension)>.01){
                    placeRollerBed(wall);
                    bedExtension=bin.extension;
                }
                continue;
            }
            if(raisedLid&&sign>0){
                const {seam,backY,frontY}=raisedRoof(bin);
                setPanel(raisedLid,1,min[0]-.063,seam,backY,backY);
                if(bin.max[0]-seam>.004){
                    wall.setEnabled(true);
                    setPanel(wall,1,seam,bin.max[0]+.009,backY,frontY,bin.flex);
                }else wall.setEnabled(false);
                continue;
            }
            if(sign>0&&bin.fabric&&!raisedLid){
                const top=Math.max(y1,bin.netPose.backY,bin.netPose.frontY)+bin.flex;
                setPanel(wall,1,min[0]-.063,max[0]+.063,top,top);
                continue;
            }
            const {start,end,slope}=bin.cad?panel(bin,sign>0?'roof':'floor'):{start:y1,end:y1,slope:0};
            const overhang=.063/Math.hypot(1,slope);
            setPanel(wall,sign,min[0]-overhang,max[0]+overhang,start-slope*overhang,end+slope*overhang,
                sign>0?bin.flex+(bin.id==='1690'?.024*Math.max(0,(bin.extension-.96)/.04):0):0);
        }
    }
    placePanels();
    const guides=new Map(),contacts=[],softGuides=[];
    const ballCollider=(radius,group,friction)=>R.ColliderDesc.ball(radius)
        .setCollisionGroups(group).setFriction(friction).setRestitution(.29);
    return {
        add(ball,velocity,angular){
            const {x,y,z}=ball.local;
            const rigid=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z)
                .setLinvel(velocity.x,velocity.y,velocity.z).setAngvel(angular)
                .setCanSleep(false).setCcdEnabled(true).setLinearDamping(.44).setAngularDamping(.38));
            world.createCollider(ballCollider(coreRadius,0x0001ffff,.24).setContactSkin(foam?.0005:.0013).setMass(.215),rigid);
            if(foam){ball.foamCompression=0;ball.foamReaction=null;}
            ball.hopperBody=rigid;
        },
        remove(ball,empty){
            world.removeRigidBody(ball.hopperBody);
            ball.hopperBody=null;
            if(foam){ball.foamCompression=0;ball.foamReaction=null;}
            if(empty){
                for(const rigid of guides.values())world.removeRigidBody(rigid);
                guides.clear();
            }
        },
        free(){world.free();},
        step(balls,gravity,turn,turnAcceleration,roller,intakes,feeders,intakeContact,time){
            if(bin.fabric){
                contacts.length=0;
                const {back,front,width,backY,frontY}=bin.netPose;
                const press=(local,vy=0,strength=1)=>{
                    const {x,y,z}=local;
                    if(x<=back||x>=front||Math.abs(z)>=width)return;
                    const u=(x-back)/(front-back),v=(z+width)/(2*width);
                    const fabricY=backY+(frontY-backY)*u-hopperNetSag(u,v,bin.pose,bin.id);
                    const rise=Math.min(.024,Math.max(0,vy)*dt*3);
                    const contactY=fabricY+fabricHeight(bin.fabric,u,v);
                    const reach=y+RADIUS+rise-contactY;
                    const pressure=Math.min(1,Math.max(0,(reach+.021)/.041))*strength;
                    if(pressure>0)contacts.push({x,z,pressure});
                };
                for(const {local,hopperBody} of balls)press(local,hopperBody.linvel().y);
                // A fuel touching the cloth while still held by the intake
                // also loads that patch. Nothing adds volume without contact.
                for(const {ball,handoffVelocity} of intakes)press(ball.local,handoffVelocity?.y??0);
                if(intakeContact){
                    for(const {local} of balls){
                        if(local.distanceToSquared(intakeContact.lift)<.29**2)press(local,.36,.45);
                    }
                }
                stepHopperFabric(bin.fabric,bin.netPose,contacts,dt);
                bin.flex=bin.fabric.peak;
            }
            if(!balls.length){
                if(foam){for(const {ball} of softGuides)ball.foamReaction=null;softGuides.length=0;}
                return;
            }
            world.gravity=gravity;
            const extension=max[0]-x1;
            if(Math.abs(max[0]-previousEdge)>.0005){
                for(const {wall,size,position} of stretch){
                    wall.setHalfExtents({...size,x:size.x+extension*.5});
                    wall.setTranslation({...position,x:position.x+extension*.5});
                }
                front.wall.setTranslation({...front.position,x:front.position.x+extension});
                previousEdge=max[0];
            }
            const roofHeight=raisedLid?bin.netPose.backY:0;
            if(panels.length&&(Math.abs(bin.flex-previousFlex)>.0005||
                Math.abs(extension-(front?.extension??0))>.0005||Math.abs(roofHeight-previousRoof)>.0005)){
                placePanels();
                previousFlex=bin.flex;
                previousRoof=roofHeight;
                if(front)front.extension=extension;
            }
            const active=new Set();
            if(foam){
                for(const {ball} of softGuides)ball.foamReaction=null;
                softGuides.length=0;
            }
            for(const {ball} of [...intakes,...feeders]){
                const p=ball.local;
                if(p.x<min[0]-.12||p.x>max[0]+.12||p.y<min[1]-.12||p.y>max[1]+.12||
                    p.z<min[2]-.12||p.z>max[2]+.12)continue;
                active.add(ball);
                let rigid=guides.get(ball);
                if(!rigid){
                    rigid=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x,p.y,p.z));
                    world.createCollider(ballCollider(RADIUS-.002,0x00020001,.16),rigid);
                    guides.set(ball,rigid);
                }else rigid.setNextKinematicTranslation(p);
                if(foam){
                    const old=rigid.translation();
                    softGuides.push({ball,p,v:{x:(p.x-old.x)/dt,y:(p.y-old.y)/dt,z:(p.z-old.z)/dt}});
                }
            }
            for(const [ball,rigid] of guides){
                if(active.has(ball))continue;
                world.removeRigidBody(rigid);
                guides.delete(ball);
            }
            if(intakeContact){
                const {lift,axis,sign}=intakeContact;
                let closest=null,limit=(FUEL_DIAMETER+.025)**2;
                for(const ball of balls){
                    const distance=ball.local.distanceToSquared(lift);
                    if(distance<limit){closest=ball;limit=distance;}
                }
                const sideRollers=bin.id==='1114'?balls.filter(({local})=>
                    Math.abs(local.z)>.19&&Math.abs(local.x-lift.x)<.34&&local.y<lift.y+.23):[];
                if(closest&&!sideRollers.includes(closest))sideRollers.push(closest);
                // When the moving intake meets a packed layer, its load
                // transfers to nearby fuel in contact with the roller nip.
                const activeBed=bin.id!=='1114';
                const across=axis==='x'?'z':'x';
                if(activeBed){
                    for(const ball of balls){
                        if(sideRollers.includes(ball))continue;
                        const {local}=ball;
                        if(sideRollers.length<5&&local.distanceToSquared(lift)<.243**2&&
                            local.y<lift.y+.12)sideRollers.push(ball);
                    }
                }
                for(const {local,hopperBody} of sideRollers){
                    const [,roof]=hopperHeights(bin,local.x,RADIUS,local.z);
                    const side=bin.id==='1114'&&Math.abs(local.z)>.19&&Math.abs(local.x-lift.x)<.34;
                    const pulse=side?.83+.17*Math.sin(time*19+local.z*17):1;
                    const liftSpeed=Math.min(side?2.2:activeBed?1.85:1.65,Math.sqrt(19.62*Math.max(0,roof-local.y)))*pulse;
                    const velocity=hopperBody.linvel();
                    const impulse={x:0,y:Math.max(0,Math.min(46*dt,liftSpeed-velocity.y))*.215,z:0};
                    impulse[axis]=-sign*Math.max(0,Math.min(17*dt,(activeBed?1.06:.85)+velocity[axis]*sign))*.215;
                    if(side)impulse.z=Math.max(-.025,Math.min(.025,(-Math.sign(local.z)*.65-velocity.z)*.215));
                    else if(activeBed)impulse[across]=dt*.215*2.8*Math.sin(time*15+local[across]*12);
                    hopperBody.applyImpulse(impulse,true);
                }
            }
            for(const {hopperBody:rigid,local} of balls){
                const v=rigid.linvel();
                // Apparent acceleration in the turning chassis and the drive
                // from the roller bed only where a ball can touch it.
                const [floor]=hopperHeights(bin,local.x,RADIUS,local.z);
                const floorDrive=local.y<floor+.018?roller:null;
                const tw=turn*turn;
                // A stalled Tim intake briefly transfers the side roller
                // load back toward the open section of the blanket.
                const agitation=floorDrive&&bin.id==='1114'&&intakeContact?
                    Math.sin(time*24+local.z*12)*4.3:0;
                rigid.applyImpulse({
                    x:dt*.215*(-turn*2*v.z+tw*local.x-turnAcceleration*local.z+(floorDrive?.x??0)+agitation),
                    y:0,
                    z:dt*.215*(turn*2*v.x+tw*local.z+turnAcceleration*local.x+(floorDrive?.z??0))
                },true);
            }
            compression?.(balls,min,max,verticalBounds,softGuides);
            world.step();
            for(const ball of balls){
                const p=ball.hopperBody.translation(),v=ball.hopperBody.linvel();
                let outside=false;
                // Set the horizontal coordinates before evaluating the shaped
                // roof and floor at that point.
                for(const i of [0,2,1]){
                    if(i===1&&bin.rollerBed&&recoverBedClearance(bin,p,v,clearance))outside=true;
                    const axis=axes[i];
                    const [low,high]=axis==='y'?hopperHeights(bin,p.x,clearance,p.z):
                        [min[i]+clearance,max[i]-clearance];
                    if(p[axis]>=low&&p[axis]<=high)continue;
                    p[axis]=Math.min(high,Math.max(low,p[axis]));
                    if(p[axis]===low&&v[axis]<0)v[axis]=0;
                    if(p[axis]===high&&v[axis]>0)v[axis]=axis==='y'&&bin.fabric?-.16*v[axis]:0;
                    outside=true;
                }
                if(outside){
                    ball.hopperBody.setTranslation(p,true);
                    ball.hopperBody.setLinvel(v,true);
                }
                ball.local.set(p.x,p.y,p.z);
            }
            if(balls.length>1)settleFuelContacts(bin,balls,coreRadius);
        }
    };
}
