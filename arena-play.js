import {mergeGeometries} from './BufferGeometryUtils.js';
import * as T from 'three';
import {HUB_X} from './hub.js?v=3';

export function stands(){
    const canvas=document.createElement('canvas');
    canvas.width=2048;canvas.height=512;
    const c=canvas.getContext('2d');
    const wash=c.createLinearGradient(0,0,0,512);
    wash.addColorStop(0,'#080f1b');wash.addColorStop(.55,'#20324c');wash.addColorStop(1,'#101722');
    c.fillStyle=wash;c.fillRect(0,0,2048,512);
    let seed=183;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<16;i++){
        const x=i*128;
        c.fillStyle='#0b1524';c.fillRect(x,0,5,512);
        c.fillStyle='#344961';c.fillRect(x,0,2,285);
        c.strokeStyle='#304762';c.lineWidth=3;c.beginPath();c.moveTo(x,5);c.lineTo(x+128,136);c.lineTo(x,255);c.stroke();
        c.fillStyle='#d1ecff';c.shadowColor='#9bcfff';c.shadowBlur=18;
        c.fillRect(x+14,123,100,7);c.fillRect(x+12,130,104,3);c.shadowBlur=0;
        c.fillStyle=i%8<4?'#154797':'#942e42';c.fillRect(x,258,128,30);
        c.fillStyle='#dceaff';c.font='bold 13px sans-serif';c.fillText(i%2?'REBUILT  /  26':'FUEL LAB',x+19,278);
        for(let j=0;j<9;j++){
            const y=300+j*21;
            c.fillStyle='#111d30';c.fillRect(x,y+10,128,10);
            for(let n=0;n<13;n++){
                const u=x+n*9,v=y+rand()*6;
                c.fillStyle=['#58687a','#184782','#984154','#a08452','#344358'][Math.floor(rand()*5)];
                c.fillRect(u,v,7,10);c.fillStyle='#987e71';c.fillRect(u+1,v-5,4,5);
            }
        }
        c.fillStyle='#81a3ba';c.fillRect(x,462,128,2);
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.repeat.x=3;
    const wall=new T.Mesh(new T.CylinderGeometry(17,17,14,64,1,true),new T.MeshBasicMaterial({map,side:T.BackSide}));
    wall.position.y=6.9;wall.scale.x=-1;
    return wall;
}

export function makeBots(scene,R,world){
    const bots=[];
    function reset(enabled,side){
        for(const bot of bots){
            scene.remove(bot.mesh);world.removeRigidBody(bot.body);
            bot.mesh.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});
        }
        bots.length=0;
        if(!enabled)return;
        for(const [team,lane] of [[side,side*1.55],[-side,1.5],[-side,-1.5]]){
            // Merge rails, rollers and bumpers into one vertex-coloured draw.
            const parts=[],alliance=team<0?0x2356cf:0xdd3349;
            function part(g,x,y,z,hex){
                const color=new T.Color(hex),n=g.attributes.position.count;
                const colors=new Float32Array(n*3);
                for(let i=0;i<n;i++)color.toArray(colors,i*3);
                g.setAttribute('color',new T.BufferAttribute(colors,3));
                parts.push(g.translate(x,y,z));
            }
            const box=(w,h,d,x,y,z,color)=>part(new T.BoxGeometry(w,h,d),x,y,z,color);
            const roll=(r,d,x,y,z,color)=>part(new T.CylinderGeometry(r,r,d,10).rotateX(Math.PI/2),x,y,z,color);
            box(.82,.18,.77,0,.15,0,alliance);
            box(.68,.07,.66,0,.27,0,0x182439);
            for(const sign of [-1,1]){
                for(const end of [-1,1]){
                    roll(.075,.09,end*.27,.08,sign*.28,0x131a24);
                    box(.035,.31,.035,end*.29,.4,sign*.29,0xa7bacc);
                }
                box(.63,.035,.04,0,.55,sign*.29,0xc6d8e4);
                box(.20,.21,.035,-.21,.44,sign*.19,alliance);
                box(.34,.038,.035,.36,.18,sign*.31,0x8296a6);
                for(let i=0;i<4;i++)box(.034,.087,.006,-.135+i*.09,.15,sign*.387,0xf2f8ff);
            }
            box(.04,.04,.62,-.30,.55,0,0xd5e4f0);
            roll(.057,.45,-.2,.55,0,0x121920);
            roll(.047,.45,-.09,.5,0,0x6f8191);
            roll(.049,.66,.49,.11,0,0xffad32);
            for(let i=-3;i<=3;i++)roll(.055,.035,.49,.11,i*.086,0x141922);
            const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,metalness:.28,roughness:.6}));
            for(const g of parts)g.dispose();
            scene.add(mesh);
            const x=team*5.9,z=lane;
            const body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x,.25,z));
            world.createCollider(R.ColliderDesc.cuboid(.39,.24,.36).setCollisionGroups(0x00200008),body);
            bots.push({x,z,team,lane,mesh,body,load:[],returning:false,next:0});
        }
    }
    function step(t,dt,balls,launch,player){
        for(const b of bots){
            const home=5.5*b.team;
            const dest=b.returning?home:.45*b.team;
            const dx=T.MathUtils.clamp(dest-b.x,-dt*2.7,dt*2.7);
            const blocked=Math.abs(player.x-b.x)<.96&&Math.abs(player.z-b.z)<.85&&(player.x-b.x)*dx>0;
            if(!blocked)b.x+=dx;
            const y=.15*Math.max(0,1-Math.abs(Math.abs(b.x)-HUB_X)/.72);
            b.body.setNextKinematicTranslation({x:b.x,y:.25+y,z:b.z});
            b.mesh.position.set(b.x,y,b.z);b.mesh.rotation.y=b.team>0?Math.PI:0;
            if(t>=b.next){
                b.next=t+.13;
                if(!b.returning&&Math.abs(b.x)<1.4){
                    let best=null,d=1.1;
                    for(const ball of balls){
                        if(ball.state!=='floor')continue;
                        const p=ball.body.translation(),dist=Math.hypot(p.x-b.x,p.z-b.z);
                        if(p.y<.25&&dist<d){best=ball;d=dist;}
                    }
                    if(best){
                        best.state='carriedAI';best.collider.setCollisionGroups(0);
                        best.body.setBodyType(R.RigidBodyType.KinematicPositionBased,true);
                        b.load.push(best);
                    }
                    if(!best||b.load.length>=6)b.returning=true;
                }else if(b.returning&&Math.abs(b.x-home)<.02){
                    const ball=b.load.shift();
                    if(ball)launch(ball,b);
                    if(!b.load.length){
                        b.lane=Math.sign(b.lane)*(1.15+.85*(.5+.5*Math.sin(t)));
                        b.returning=false;
                    }
                }
            }
            if(Math.abs(b.x)>4.6)b.z+=T.MathUtils.clamp(b.lane-b.z,-dt,dt);
            b.load.forEach((ball,i)=>ball.body.setNextKinematicTranslation({x:b.x+(i%3-1)*.15,y:y+.66,z:b.z+(i<3?-.1:.1)}));
        }
    }
    return {bots,reset,step};
}
