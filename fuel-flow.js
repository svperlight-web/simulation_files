import {RADIUS} from './physics.js?v=23';

export const FUEL_DIAMETER=2*RADIUS;
const pitch=FUEL_DIAMETER+.006;
const wallInset=RADIUS+.012;

// Bounds describe the space inside the panels in the common stowed pose.
// Coordinates use glTF axes relative to the robot origin.
const hoppers={
    '581':  [[-.22,.235,-.315],[.31,.527,.315]],
    '1114': [[-.35,.316,-.348],[.135,.675,.348]],
    '1425': [[-.14,.152,-.32],[.294,.479,.32]],
    '1678': [[-.135,.224,-.322],[.212,.548,.322]],
    '1690': [[-.045,.219,-.334],[.288,.532,.334]],
    '1706': [[-.015,.197,-.337],[.306,.505,.337]],
    '4915': [[-.09,.162,-.29],[.30,.46,.29]],
    '5000': [[-.21,.155,-.29],[.22,.436,.29]],
    '6328': [[-.15,.15,-.29],[.29,.468,.29]],
    '7769': [[-.158,.207,-.318],[.294,.488,.318]],
    '9072': [[-.02,.176,-.338],[.30,.54,.338]],
};

// Interior stations measured from the animated CAD in chassis coordinates.
// Each floor/roof pair runs from the feeder side to the moving intake wall.
const cadHoppers={
    '581':  {front:[.326,.625],floor:[[.236,.255],[.236,.269]],roof:[[.553,.546],[.574,.527]],width:.325},
    '1114': {front:[.145,.440],floor:[[.315,.315],[.295,.274]],roof:[[.748,.693],[.706,.693]],width:.355},
    '1678': {front:[.225,.527],floor:[[.224,.224],[.224,.224]],roof:[[.559,.558],[.698,.554]],width:.322,raisedRear:true},
    '1690': {front:[.294,.603],floor:[[.219,.233],[.219,.246]],roof:[[.548,.545],[.551,.482]],width:.334},
    '1706': {front:[.308,.613],floor:[[.197,.201],[.197,.201]],roof:[[.517,.515],[.517,.515]],width:.347},
    '6328': {front:[.338,.647],floor:[[.15,.229],[.15,.229]],roof:[[.553,.509],[.553,.509]],width:.322},
    '7769': {front:[.304,.603],floor:[[.217,.205],[.215,.178]],roof:[[.549,.523],[.549,.490]],width:.330,fineIntake:true},
    '9072': {front:[.249,.528],floor:[[.207,.320],[.210,.315]],roof:[[.459,.630],[.452,.510]],width:.352,fineIntake:true}
};
// Back x and height, shut front x and height, open front x and height,
// half width, and the open back height where the anchor also travels.
export const hopperNetRails={
    '581':  [.320,.558,.338,.549,.643,.528,.339,.576],
    '1114': [-.027,.707,.155,.752,.449,.707,.370],
    '1678': [.227,.559,.235,.558,.538,.554,.335,.698],
    '1690': [.297,.548,.309,.548,.621,.482,.352,.552],
    '1706': [-.009,.519,.321,.517,.625,.517,.371],
    '6328': [.015,.555,.352,.510,.660,.510,.333],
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
    return [id,[[closed,closedY,backY],...intermediateRails[id],[open,openY,backOpenY]]];
}));
export function hopperNetPose(id,pose){
    const [back,,closed,,open,,width]=hopperNetRails[id];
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
function netContactWeight(bin,x,z,clearance){
    if(!bin.netPose)return 0;
    const {back,front,width}=bin.netPose;
    const distance=Math.min(x-back,front-x)-clearance;
    return distance<=0?0:netWeight(distance/(front-back),(Math.abs(z)+clearance)/width);
}

export function hopperBounds(id){
    const [min,max]=hoppers[id];
    const cad=cadHoppers[id];
    if(!cad)return {min,max:max.slice(),travel:0,net:false,flex:0};
    return {min:[min[0],Math.min(...cad.floor.flat()),-cad.width],
        max:[cad.front[0],Math.max(...cad.roof.flat()),cad.width],
        travel:cad.front[1]-cad.front[0],cad,extension:0,net:true,netPose:hopperNetPose(id,0),flex:0};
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
export function hopperHeights(bin,x,clearance,z=0,bowHeight=bin.flex??0){
    const bow=bowHeight?bowHeight*netContactWeight(bin,x,z,clearance):0;
    if(!bin.cad)return [bin.min[1]+clearance,bin.max[1]-clearance+bow];
    const floor=panel(bin,'floor'),roof=panel(bin,'roof'),dx=x-bin.min[0];
    let ceiling=roof.start+dx*roof.slope-clearance*Math.hypot(1,roof.slope)+bow;
    if(bin.cad.raisedRear){
        const {seam,backY,slope}=raisedRoof(bin);
        const netSide=backY+(x-seam)*slope-clearance*Math.hypot(1,slope)+bow;
        ceiling=bin.max[0]-seam>.004?Math.min(backY-clearance,netSide):backY-clearance;
    }
    return [floor.start+dx*floor.slope+clearance*Math.hypot(1,floor.slope),ceiling];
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
    '1690': [[.625,.078,0],[.563,.115,0],[.462,.237,0]],
    '1706': [[.653,.078,0],[.577,.146,0],[.383,.218,0]],
    '4915': [[.55,.078,0],[.474,.152,0],[.329,.239,0]],
    '5000': [[0,.078,-.655],[0,.138,-.559],[0,.213,-.36]],
    '6328': [[.68,.078,0],[.59,.112,0],[.397,.244,0]],
    '7769': [[.64,.078,0],[.561,.125,0],[.379,.245,0]],
    '9072': [[.617,.078,0],[.531,.133,0],[.291,.234,0]],
};
export const intakePath=id=>intakes[id];

// A small physics world follows the chassis. This keeps the pile in robot
// coordinates while its spheres exchange momentum and roll on the panels.
export function createHopperWorld(R,bin,dt){
    const world=new R.World({x:0,y:-9.81,z:0});
    world.timestep=dt;
    world.numSolverIterations=10;
    world.integrationParameters.normalizedAllowedLinearError=.0002;
    const {min,max}=bin;
    const skin=.003,thickness=.06;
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
    function placePanels(){
        for(const {wall,sign} of panels){
            if(raisedLid&&sign>0){
                const {seam,backY,frontY}=raisedRoof(bin);
                setPanel(raisedLid,1,min[0]-.063,seam,backY,backY);
                if(bin.max[0]-seam>.004){
                    wall.setEnabled(true);
                    setPanel(wall,1,seam,bin.max[0]+.009,backY,frontY,bin.flex);
                }else wall.setEnabled(false);
                continue;
            }
            const {start,end,slope}=bin.cad?panel(bin,sign>0?'roof':'floor'):{start:y1,end:y1,slope:0};
            const overhang=.063/Math.hypot(1,slope);
            setPanel(wall,sign,min[0]-overhang,max[0]+overhang,start-slope*overhang,end+slope*overhang,
                sign>0?bin.flex:0);
        }
    }
    placePanels();
    const guides=new Map();
    const ballCollider=(radius,group,friction)=>R.ColliderDesc.ball(radius)
        .setCollisionGroups(group).setFriction(friction).setRestitution(.29);
    return {
        add(ball,velocity,angular){
            const {x,y,z}=ball.local;
            const rigid=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z)
                .setLinvel(velocity.x,velocity.y,velocity.z).setAngvel(angular)
                .setCanSleep(false).setCcdEnabled(true).setLinearDamping(.44).setAngularDamping(.38));
            world.createCollider(ballCollider(RADIUS,0x0001ffff,.24).setContactSkin(.0013).setMass(.215),rigid);
            ball.hopperBody=rigid;
        },
        remove(ball,empty){
            world.removeRigidBody(ball.hopperBody);
            ball.hopperBody=null;
            if(empty){
                for(const rigid of guides.values())world.removeRigidBody(rigid);
                guides.clear();
            }
        },
        free(){world.free();},
        step(balls,gravity,turn,turnAcceleration,roller,intakes,feeders){
            if(!balls.length)return;
            world.gravity=gravity;
            if(bin.net){
                let pressure=0;
                for(const {local,hopperBody} of balls){
                    const [,roof]=hopperHeights(bin,local.x,RADIUS,local.z,0);
                    const centerBias=netContactWeight(bin,local.x,local.z,0);
                    const lead=Math.min(.025,Math.max(0,hopperBody.linvel().y)*dt*3);
                    const contact=Math.min(1,Math.max(0,(local.y+lead-roof+.008)/.026));
                    pressure=1-(1-pressure)*(1-contact*centerBias);
                }
                // Damped fabric response under load, capped by the straps.
                const want=pressure*.077;
                bin.flex+=(want-bin.flex)*(1-Math.exp(-dt*(want>bin.flex?32:5)));
            }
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
            }
            for(const [ball,rigid] of guides){
                if(active.has(ball))continue;
                world.removeRigidBody(rigid);
                guides.delete(ball);
            }
            for(const {hopperBody:rigid,local} of balls){
                const v=rigid.linvel();
                // Apparent acceleration in the turning chassis and the drive
                // from the roller bed only where a ball can touch it.
                const [floor]=hopperHeights(bin,local.x,RADIUS,local.z);
                const floorDrive=local.y<floor+.018?roller:null;
                const tw=turn*turn;
                rigid.applyImpulse({
                    x:dt*.215*(-turn*2*v.z+tw*local.x-turnAcceleration*local.z+(floorDrive?.x??0)),
                    y:0,
                    z:dt*.215*(turn*2*v.x+tw*local.z+turnAcceleration*local.x+(floorDrive?.z??0))
                },true);
            }
            world.step();
            for(const ball of balls){
                const p=ball.hopperBody.translation(),v=ball.hopperBody.linvel();
                let outside=false;
                for(const [i,axis] of axes.entries()){
                    const [low,high]=axis==='y'?hopperHeights(bin,p.x,RADIUS+.0005,p.z):
                        [min[i]+RADIUS+.0005,max[i]-RADIUS-.0005];
                    if(p[axis]>=low&&p[axis]<=high)continue;
                    p[axis]=Math.min(high,Math.max(low,p[axis]));
                    if(p[axis]===low&&v[axis]<0||p[axis]===high&&v[axis]>0)v[axis]=0;
                    outside=true;
                }
                if(outside){
                    ball.hopperBody.setTranslation(p,true);
                    ball.hopperBody.setLinvel(v,true);
                }
                ball.local.set(p.x,p.y,p.z);
            }
        }
    };
}
