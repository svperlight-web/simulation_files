import * as T from 'three';
import {loadRobot,disposeRobot} from './robot.js?v=41';

export function garageView(stage,use3D){
    let render=null,model=null,serial=0,timer=null,held=null,deploy=0;
    let angle=.66,elevation=.31;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.03,24);
    const lights=new T.HemisphereLight('#e5efff','#8392a1',2.3);
    const key=new T.DirectionalLight('#fff0dd',2.25);key.position.set(2.5,3.1,1.4);
    const rim=new T.DirectionalLight('#a6c8ff',1.4);rim.position.set(-2.2,1.45,-2.4);
    scene.add(lights,key,rim);
    const orbit=stage.querySelector('[data-garage-orbit]'),open=stage.querySelector('[data-garage-deploy]');
    function frame(){
        if(!render||!model||!stage.clientWidth)return;
        const w=stage.clientWidth,h=stage.clientHeight;
        render.setSize(w,h,false);
        camera.aspect=w/h;camera.updateProjectionMatrix();
        const distance=Math.max(2.67,2.82/camera.aspect);
        camera.position.set(distance*Math.cos(angle)*Math.cos(elevation),.35+distance*Math.sin(elevation),
            distance*Math.sin(angle)*Math.cos(elevation));
        camera.lookAt(0,.34,0);
        render.render(scene,camera);
    }
    const observer=new ResizeObserver(()=>frame());observer.observe(stage);
    function clearModel(){
        if(!model)return;
        scene.remove(model.wrapper);
        disposeRobot(model);model=null;
    }
    function show(row){
        const ticket=++serial;
        clearTimeout(timer);clearModel();
        stage.dataset.ready='false';
        deploy=0;open.textContent='Deploy intake';open.setAttribute('aria-pressed','false');
        if(!use3D())return;
        timer=setTimeout(async()=>{
            let next;
            try{
                if(!render){
                    render=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
                    render.setPixelRatio(Math.min(devicePixelRatio||1,1.45));
                    render.setClearColor(0,0);
                    render.toneMapping=T.ACESFilmicToneMapping;render.toneMappingExposure=1.12;
                    render.domElement.setAttribute('aria-label','Interactive 3D robot preview');
                    orbit.append(render.domElement);
                    render.domElement.addEventListener('webglcontextlost',event=>{
                        event.preventDefault();stage.dataset.ready='false';
                    });
                }
                next=await loadRobot(row);
                if(ticket!==serial){disposeRobot(next);return;}
                model=next;scene.add(model.wrapper);
                model.setAlliance(-1);
                apply();
                stage.dataset.ready='true';
            }catch(error){
                if(ticket===serial)stage.dataset.ready='false';
                console.warn('Garage is using the still poster',error);
            }
        },160);
    }
    function apply(){
        model?.apply({deploy,secondaryDeploy:deploy,hopper:deploy,netFabric:null,
            aim:0,aims:[],spin:0,clock:{}});
        frame();
    }
    function hide(){
        clearTimeout(timer);serial++;clearModel();stage.dataset.ready='false';
    }
    orbit.addEventListener('pointerdown',event=>{
        if(!model)return;
        orbit.setPointerCapture(event.pointerId);
        held={x:event.clientX,y:event.clientY};
    });
    orbit.addEventListener('pointermove',event=>{
        if(!held||!model)return;
        angle-=(event.clientX-held.x)*.012;
        elevation=T.MathUtils.clamp(elevation+(event.clientY-held.y)*.008,-.12,.92);
        held={x:event.clientX,y:event.clientY};
        frame();
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture'])
        orbit.addEventListener(name,()=>held=null);
    open.onclick=()=>{
        if(!model)return;
        deploy=1-deploy;
        open.textContent=deploy?'Stow intake':'Deploy intake';
        open.setAttribute('aria-pressed',String(Boolean(deploy)));
        apply();
    };
    return {show,hide};
}
