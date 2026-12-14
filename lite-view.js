import {downpourHoodAngle,downpourLaunchReference} from './shooters.js?v=18';
import * as T from 'three';
import {RADIUS} from './physics.js?v=25';

// Launcher pivots and sampled hood rotations from the same CAD rigs as 3D.
const rigs={
    '581': {"pivots":[],"pivot":[-0.2858,0.5152,0],"hood":[[0,0,0.1822565,0.9832453],[0,0,0.1822565,0.9832453],[0,0,0.1822565,0.9832453],[0,0,0.1822565,0.9832453],[0,0,0.1822565,0.9832453],[0,0,0.1822565,0.9832453],[0,0,0.1140192,0.9934714],[0,0,0.0028314,0.9999876],[0,0,0,0.9999888]]},
    '1114': {"pivots":[],"pivot":[-0.256619,0.604483,-0.010319],"hood":[[0,0,-0.0579241,0.998321],[0,0,-0.0579241,0.998321],[0,0,-0.0579241,0.998321],[0,0,-0.0579241,0.998321],[0,0,-0.0579241,0.998321],[0,0,-0.0579241,0.998321],[0,0,-0.0569187,0.9983788],[0,0,-0.0257359,0.9996712],[0,0,0,1]]},
    '1425': {"pivots":[],"pivot":[-0.183377,0.464013,-0.009506],"hood":[[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0593383,0.9982316],[0,0,-0.006241,0.9999727],[0,0,0,0.9999843]]},
    '1678': {"pivots":[],"pivot":[-0.297177,0.44168,0.007143],"hood":[[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0868252,0.9962157],[0,0,-0.0707,0.9974882],[0,0,-0.0148945,0.9998828],[0,0,0,0.9999843]]},
    '1690': {"pivots":[[-0.134425,-6.4e-05,-0.1872]],"pivot":[-0.070525,0.463936,-0.1587],"hood":[[-0.1084925,0,0.2433222,0.9638587],[-0.1084925,0,0.2433222,0.9638587],[-0.1084925,0,0.2433222,0.9638587],[-0.1084925,0,0.2433222,0.9638587],[-0.1084925,0,0.2433222,0.9638587],[-0.0776136,4.6e-06,0.1740274,0.9816719],[-0.0224644,6.9e-06,0.0503213,0.9984816],[-0.0016111,3.7e-06,0.0035801,0.9999875],[0,0,0,1]]},
    '1706': {"pivots":[[-0.160045,0.317506,-0.224114],[-0.163282,0.317506,0.220263]]},
    '4915': {"pivots":[[-0.134718,0.404161,0.146974]]},
    '5000': {"pivots":[[-0.002455,0.406564,0]],"pivot":[0.006453,0.418118,-0.016745],"hood":[[0.1300088,0,0,0.9915159],[0.1300088,0,0,0.9915159],[0.1300088,0,0,0.9915159],[0.1300088,0,0,0.9915159],[0.1300088,0,0,0.9915159],[0.1300088,0,0,0.9915159],[0.0889558,0,0,0.9960354],[0.0093441,0,0,0.9999594],[0,0,0,1.000006]]},
    '6328': {"pivots":[],"pivot":[-0.163829,0.443232,0.000536],"hood":[[0,0,-0.0723594,0.9973754],[0,0,-0.0723594,0.9973754],[0,0,-0.0723594,0.9973754],[0,0,-0.0723594,0.9973754],[0,0,-0.0723594,0.9973754],[0,0,-0.0723594,0.9973754],[0,0,-0.0494502,0.9987693],[0,0,-0.0051853,0.9999793],[0,0,0,0.9999936]]},
    '6800': {pivots:[],pivot:[-.26035,.4745,0]},
    '7769': {"pivots":[],"pivot":[-0.228829,0.494953,0],"hood":[[0,0,0.1084316,0.9941039],[0,0,0.1084316,0.9941039],[0,0,0.1084316,0.9941039],[0,0,0.1084316,0.9941039],[0,0,0.1084316,0.9941039],[0,0,0.1084316,0.9941039],[0,0,0.1065201,0.9943105],[0,0,0.0482085,0.9988358],[0,0,0,1]]},
    '9072': {"pivots":[[-0.10795,0.31815,-0.1905],[-0.10795,0.31815,0.1905]]}
};
export function liteRobot(row){
    const rig=rigs[row.id];
    const hood=rig?.hood?.map(q=>new T.Quaternion(...q));
    const orientation=new T.Quaternion();
    return {row,wrapper:new T.Group(),tracks:[],trimmedTriangles:0,
        turretPivots:rig?.pivots.map(p=>new T.Vector3(...p))??[],
        hoodOrigin:rig?.pivot?new T.Vector3(...rig.pivot):null,
        hoodRotation(spin){
            if(row.id==='6800'){
                const half=(downpourLaunchReference-downpourHoodAngle(spin))*.5;
                return orientation.set(0,0,Math.sin(half),Math.cos(half));
            }
            if(!hood)return null;
            const frame=spin*(hood.length-1),i=Math.min(Math.floor(frame),hood.length-2);
            return orientation.copy(hood[i]).slerp(hood[i+1],frame-i);
        },
        apply(){}
    };
}

export function createLiteView(){
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-label','Top-down practice view');
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw new Error('Canvas 2D is unavailable');
    const point=new T.Vector3(),forward=new T.Vector3(),up=new T.Vector3(0,1,0);
    const ratio=Math.min(devicePixelRatio||1,1.5);
    let width=0,height=0,previousArena,field=[];
    function resize(w,h){
        width=w;height=h;
        canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    function circle(x,z,r,color){
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,z,r,0,2*Math.PI);ctx.fill();
    }
    function outline(x,z,w,h,color){
        ctx.fillStyle=color;ctx.fillRect(x-w*.5,z-h*.5,w,h);
    }
    function draw({bots,ghost,arena,body,robot,model,balls,deploy,secondaryDeploy,view,freeView}){
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.fillStyle='#111b28';ctx.fillRect(0,0,width,height);
        if(!body||!robot)return;
        if(arena!==previousArena){
            previousArena=arena;
            // Reuse the 3D practice geometry so obstacles line up with Rapier.
            field=arena?arena.group.children.flatMap(mesh=>{
                if(!mesh.isMesh)return [];
                mesh.geometry.computeBoundingBox();
                const {min,max}=mesh.geometry.boundingBox,{x,y,z}=mesh.position;
                const w=max.x-min.x,d=max.z-min.z;
                if(y<-.02||w*d<.004)return [];
                const color=mesh.material.transparent?'#455f74':mesh.material.color?.getStyle()??'#596777';
                return [{x:x+(min.x+max.x)/2,z:z+(min.z+max.z)/2,y,w,d,color}];
            }).sort((a,b)=>a.y-b.y):[];
        }
        const p=body.translation(),q=robot.wrapper.quaternion;
        const center=freeView??p;
        const scale=Math.min(width,height)*[.142,.245,.093][view]*(freeView?.zoom??1);
        ctx.translate(width*.5,height*.5);ctx.scale(scale,scale);ctx.translate(-center.x,-center.z);
        if(arena){
            outline(0,0,16.54,8.07,'#354455');
            for(const patch of field)outline(patch.x,patch.z,patch.w,patch.d,patch.color);
        }else{
            const edge=Math.ceil(Math.max(width,height)/scale);
            ctx.strokeStyle='#253c52';ctx.lineWidth=.014;ctx.beginPath();
            for(let i=-edge;i<=edge;i++){
                const x=Math.floor(center.x)+i,z=Math.floor(center.z)+i;
                ctx.moveTo(x,center.z-edge);ctx.lineTo(x,center.z+edge);
                ctx.moveTo(center.x-edge,z);ctx.lineTo(center.x+edge,z);
            }
            ctx.stroke();
        }
        for(const bot of bots){
            outline(bot.x,bot.z,.82,.77,bot.team<0?'#3477fd':'#e13546');
            outline(bot.x,bot.z,.59,.51,'#233145');
            outline(bot.x-bot.team*.34,bot.z,.12,.5,'#ffbf50');
        }
        if(ghost){
            ctx.save();ctx.translate(ghost.x,ghost.z);ctx.rotate(ghost.heading);
            outline(0,0,.82,.79,'#52ffce88');outline(.38,0,.12,.79,'#baffea');
            ctx.restore();
        }
        ctx.save();
        ctx.translate(p.x,p.z);
        forward.set(1,0,0).applyQuaternion(q);
        ctx.rotate(Math.atan2(forward.z,forward.x));
        const {halfX,halfZ}=model;
        outline(0,0,halfX*2+.06,halfZ*2+.06,model.row.id==='6800'?(!arena?'#191b1f':(model.hubSide??-1)<0?'#566b9c':'#c53047'):'#8ac0ff');
        outline(0,0,halfX*2-.06,halfZ*2-.06,model.row.id==='6800'?'#222628':'#21384c');
        const [min,max]=[model.bin.min,model.bin.max];
        outline((min[0]+max[0])*.5,(min[2]+max[2])*.5,max[0]-min[0],max[2]-min[2],model.row.id==='6800'?'#34383a':'#3a5568');
        if(model.row.id==='6800'&&model.bin.netPose){
            const {back,front,width:netWidth}=model.bin.netPose;
            ctx.strokeStyle='#877349';ctx.lineWidth=.009;ctx.beginPath();
            for(let x=back;x<=front;x+=.075){ctx.moveTo(x,-netWidth);ctx.lineTo(x,netWidth);}
            for(let z=-netWidth;z<=netWidth;z+=.074){ctx.moveTo(back,z);ctx.lineTo(front,z);}
            ctx.stroke();
        }
        for(const [route,amount] of [[model.route,deploy],[model.rearRoute,secondaryDeploy]]){
            if(!route||amount<.08)continue;
            const mouth=route[0],axis=Math.abs(mouth.x)>=Math.abs(mouth.z)?'x':'z';
            const edge=(axis==='x'?halfX:halfZ)*Math.sign(mouth[axis]);
            const reach=edge+(mouth[axis]-edge)*amount;
            if(axis==='x')outline(reach,0,.07,halfZ*1.72,'#80ecd2');
            else outline(0,reach,halfX*1.72,.07,'#80ecd2');
        }
        for(const channel of model.channels){
            const origin=channel.pivot??channel.points.at(-2);
            forward.copy(channel.forward).applyAxisAngle(up,channel.yaw);
            circle(origin.x,origin.z,.075,'#c8d9ea');
            ctx.strokeStyle='#c8d9ea';ctx.lineWidth=.044;ctx.beginPath();
            ctx.moveTo(origin.x,origin.z);ctx.lineTo(origin.x+forward.x*.18,origin.z+forward.z*.18);ctx.stroke();
        }
        ctx.restore();
        for(const ball of balls){
            const pos=ball.local?point.copy(ball.local).applyQuaternion(q).add(robot.wrapper.position):
                ball.staged??ball.body.translation();
            circle(pos.x,pos.z,RADIUS+(ball.state==='flying'?Math.min(pos.y,.9)*.026:0),'#eab54e');
        }
        ctx.fillStyle='#edf6ff';ctx.textAlign='center';ctx.font='bold .11px system-ui';
        ctx.fillText(model.row.id,p.x,p.z+.044);
    }
    return {canvas,resize,draw};
}
