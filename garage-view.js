import * as T from 'three';
import {loadRobot,disposeRobot} from './robot.js?v=41';
import {RoomEnvironment} from './RoomEnvironment.js';
import {loadFortField} from './fort-field.js?v=17';

const STAND_SECTIONS=[[-11.3,5.45],[-3.77,6.45],[3.77,6.45],[11.3,5.45]];
function emptyVenue(scene){
    const venue=new T.Group();scene.add(venue);
    const box=new T.BoxGeometry(1,1,1), rows=[],seats=[],steps=[],rails=[],walls=[],lights=[];
    function batch(color,parts,emissive){
        const mesh=new T.InstancedMesh(box,new T.MeshStandardMaterial({color,roughness:.72,emissive}),parts.length);
        const dummy=new T.Object3D();
        parts.forEach(([x,y,z,w,h,d],i)=>{
            dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
        });
        mesh.computeBoundingSphere();venue.add(mesh);
    }
    for(const side of [-1,1]){
        for(let n=0;n<9;n++){
            const y=.20+n*.34,z=side*(6.45+n*.70);
            for(const [x,w] of STAND_SECTIONS){
                rows.push([x,y-.12,z,w,.24,.67]);
                seats.push([x,y+.20,z+side*.13,w-.12,.085,.30]);
                seats.push([x,y+.36,z+side*.29,w-.12,.18,.064]);
            }
            for(const x of [-7.48,0,7.48]){
                steps.push([x,y-.095,z,1.06,.14,.68]);
                rails.push([x-.57,y+.38,z,.037,.82,.037]);
                rails.push([x+.57,y+.38,z,.037,.82,.037]);
                rails.push([x-.57,y+.82,z,.035,.045,.71]);
                rails.push([x+.57,y+.82,z,.035,.045,.71]);
            }
        }
        for(let x=-15;x<15;x+=1.15)rails.push([x,.48,side*5.72,.037,.96,.037]);
        rails.push([0,.97,side*5.72,30,.053,.053]);
        for(let y=.50;y<8;y+=1.05)walls.push([0,y,side*13.45,34,1.01,.19]);
        for(let x=-15;x<=15;x+=4.3)rails.push([x,4.2,side*13.26,.16,8.4,.18]);
    }
    for(const side of [-1,1])walls.push([side*17,4,0,.20,8.1,27]);
    for(let x=-14;x<=14;x+=4.7){
        walls.push([x,7.65,0,.21,.34,27.1]);
        for(const z of [-10,-5,0,5,10])lights.push([x,7.46,z,.13,.035,1.6]);
    }
    batch('#333d52',rows);batch('#104dbb',seats);batch('#53617a',steps);
    batch('#879cb0',rails);batch('#243449',walls);batch('#8dbfff',lights,'#577dc7');
    const concourse=new T.Mesh(new T.PlaneGeometry(34,27),new T.MeshStandardMaterial({color:'#273141',roughness:.93}));
    concourse.rotation.x=-Math.PI/2;concourse.position.y=-.013;scene.add(concourse);
    return venue;
}

export function garageView(stage,use3D,showGrandstands=()=>true){
    let render=null,field=null,fieldRequest=null,model=null,outgoing=null,timer=null,serial=0,held=null;
    let reflections=null;
    let deploy=0,goal=0,motion=0,slide=0,sizeW=0,sizeH=0,angle=-1.10,elevation=.26,alliance=-1,openNow=false;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,.08,46);
    const platform=new T.Group(),touchTarget=new T.Vector3(),delta=new T.Vector3(),cameraLocal=new T.Vector3();
    scene.background=new T.Color('#111e34');scene.fog=new T.Fog('#111e34',14,35);
    scene.add(platform);
    const hemi=new T.HemisphereLight('#e3edff','#8e9ab2',1.26);
    const sun=new T.DirectionalLight('#fff3db',2.25);sun.position.set(3,8,-5);
    const rim=new T.DirectionalLight('#8cbaff',.8);rim.position.set(-8,4,5);
    // Use a broad, soft pool on the preview. The studio reflection map
    // reveals black metal without retinting the CAD materials or the field.
    const spot=new T.SpotLight('#fff2dc',13,7.4,.47,.88,2);
    const spotAim=new T.Vector3(),spotOffset=new T.Vector3(-1.0,2.75,-1.35);
    const shadowKey=new T.DirectionalLight('#fff5e8',.82);
    shadowKey.castShadow=true;
    shadowKey.shadow.mapSize.set(1024,1024);
    Object.assign(shadowKey.shadow.camera,{left:-2.7,right:2.7,top:2.4,bottom:-2.4,near:.5,far:11});
    shadowKey.shadow.bias=-.0003;shadowKey.shadow.normalBias=.018;
    shadowKey.shadow.intensity=.76;shadowKey.shadow.radius=2;
    sun.intensity=1.45;
    scene.add(hemi,sun,rim,spot,spot.target,shadowKey,shadowKey.target);
    const shadeGeometry=new T.PlaneGeometry(1.65,1.55);
    const shadeMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,
        vertexShader:'varying vec2 spot; void main(){spot=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 spot; void main(){float a=.23*(1.-smoothstep(.12,1.,length(spot)));gl_FragColor=vec4(.009,.014,.028,a);}'
    });
    const venue=emptyVenue(scene);
    const orbit=stage.querySelector('[data-garage-orbit]'),open=stage.querySelector('[data-garage-deploy]');
    const photo=stage.querySelector('[data-garage-photo]'),photoStatus=stage.querySelector('#garage-photo-status');
    let savingPhoto=false;
    photo.onclick=()=>{
        if(!model||!field||!openNow||savingPhoto)return;
        const team=model.row.id;
        savingPhoto=true;photo.disabled=true;photoStatus.textContent='Rendering photo…';
        requestAnimationFrame(()=>setTimeout(()=>{
            if(!model||model.row.id!==team||!openNow){
                savingPhoto=false;photo.disabled=false;photoStatus.textContent='';return;
            }
            const restore=render.getPixelRatio(),canvas=render.domElement;
            const gl=render.getContext(),dims=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
            const limit=Math.min(render.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
            const scale=Math.min(1,dims[0]/3840,dims[1]/2160,limit/3840);
            const finish=message=>{savingPhoto=false;photo.disabled=false;photoStatus.textContent=openNow?message:'';};
            try{
                // Supersample a single frame; normal menu/play resolution is untouched.
                render.setPixelRatio(1);render.setSize(Math.floor(3840*scale),Math.floor(2160*scale),false);
                camera.aspect=16/9;camera.updateProjectionMatrix();
                field.userData.setDetail(true);
                render.render(scene,camera);
                const width=canvas.width,height=canvas.height;
                canvas.toBlob(blob=>{
                    if(!blob){finish('Could not save photo.');return;}
                    const url=URL.createObjectURL(blob),a=document.createElement('a');
                    a.href=url;a.download='Fuel-Lab-'+team+'.png';a.click();
                    setTimeout(()=>URL.revokeObjectURL(url),10000);
                    finish('Photo ready · '+width+' × '+height);
                },'image/png');
            }catch(error){finish('Could not save photo.');console.warn(error);}
            finally{field.userData.setDetail(false);render.setPixelRatio(restore);render.setSize(sizeW,sizeH,false);frame();}
        },0));
    };
    function setPlatform(){
        platform.position.set(alliance*5.62,0,-alliance*.66);
        platform.rotation.y=alliance>0?Math.PI:0;
        platform.updateMatrixWorld(true);
    }
    setPlatform();
    const keyAim=new T.Vector3(),keyOffset=new T.Vector3(-3.0,5.6,-2.5);
    function frame(){
        if(!openNow||!render||!model||!stage.clientWidth)return;
        const w=stage.clientWidth,h=stage.clientHeight;
        if(w!==sizeW||h!==sizeH){sizeW=w;sizeH=h;render.setSize(w,h,false);}
        camera.aspect=w/h;camera.updateProjectionMatrix();venue.visible=showGrandstands();
        const distance=Math.max(2.78,2.23/camera.aspect);
        cameraLocal.set(distance*Math.cos(angle)*Math.cos(elevation),.33+distance*Math.sin(elevation),distance*Math.sin(angle)*Math.cos(elevation));
        camera.position.copy(platform.localToWorld(cameraLocal));
        touchTarget.set(0,.32,0);platform.localToWorld(touchTarget);
        camera.lookAt(touchTarget);
        field?.userData.fadeOccluders?.(camera.position,touchTarget,1);
        field?.userData.updateDetail?.(camera.position,'showroom',1);
        keyAim.set(0,.08,0);platform.localToWorld(keyAim);
        shadowKey.target.position.copy(keyAim);
        shadowKey.position.copy(keyAim).add(keyOffset);
        spotAim.copy(model.wrapper.position);spotAim.y=.22;
        platform.localToWorld(spotAim);spot.target.position.copy(spotAim);
        spot.position.copy(spotAim).addScaledVector(spotOffset,-alliance);
        spot.position.y=spotAim.y+spotOffset.y;
        render.render(scene,camera);
    }
    const observer=new ResizeObserver(()=>frame());observer.observe(stage);
    function discard(unit){
        if(!unit)return;
        unit.wrapper.removeFromParent();unit.shade.removeFromParent();
        // The reflection texture belongs to the garage renderer, not the bot.
        for(const material of unit.studioMaterials??[])material.envMap=null;
        disposeRobot(unit);
    }
    function pose(unit,xyz){
        unit.wrapper.position.copy(xyz);
        unit.shade.position.set(xyz.x,.003,xyz.z);
    }
    const rest=new T.Vector3();
    function attach(next){
        next.shade=new T.Mesh(shadeGeometry,shadeMaterial);
        next.shade.rotation.x=-Math.PI/2;
        platform.add(next.shade,next.wrapper);
        next.setAlliance(alliance);
        next.studioMaterials=new Set();
        if(reflections)next.wrapper.traverse(mesh=>{
            if(!mesh.isMesh)return;
            for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
                if(!material.isMeshStandardMaterial||material.envMap)continue;
                material.envMap=reflections.texture;
                const c=material.color;
                const brightness=.2126*c.r+.7152*c.g+.0722*c.b;
                material.envMapIntensity=T.MathUtils.lerp(.59,.24,T.MathUtils.smoothstep(brightness,.06,.43));
                material.needsUpdate=true;
                next.studioMaterials.add(material);
            }
        });
        pose(next,rest);
    }
    function setVisual(next){
        cancelAnimationFrame(slide);
        discard(outgoing);outgoing=model;model=next;attach(model);
        stage.dataset.visibleTeam=next.row.id;stage.dataset.ready='true';
        if(reduced.matches){
            discard(outgoing);outgoing=null;stage.dataset.moving='false';apply();return;
        }
        const distance=Math.max(1.42,Math.min(2.95,stage.clientWidth/Math.max(1,stage.clientHeight)*1.19));
        const side=new T.Vector3(-Math.sin(angle),0,Math.cos(angle)).multiplyScalar(distance);
        const old=outgoing?.wrapper.position.clone(),now=performance.now();
        pose(model,side);stage.dataset.moving='true';apply();
        function animate(time){
            if(!openNow||model!==next)return;
            const t=T.MathUtils.clamp((time-now)/540,0,1);
            const f=t*t*(3-2*t);
            pose(model,delta.copy(side).multiplyScalar(1-f));
            if(outgoing)pose(outgoing,delta.copy(old).addScaledVector(side,-f));
            if(t<1)slide=requestAnimationFrame(animate);
            else{
                discard(outgoing);outgoing=null;stage.dataset.moving='false';
                pose(model,rest);
            }
            frame();
        }
        slide=requestAnimationFrame(animate);
    }
    function ensureRenderer(){
        if(render)return;
        render=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'});
        const coarse=matchMedia('(pointer: coarse)').matches;
        render.setPixelRatio(Math.min(devicePixelRatio||1,coarse?1.4:1.85));
        render.shadowMap.enabled=true;render.shadowMap.type=T.PCFShadowMap;
        if(coarse)shadowKey.shadow.mapSize.set(768,768);
        render.toneMapping=T.ACESFilmicToneMapping;render.toneMappingExposure=1.08;
        render.domElement.setAttribute('aria-label','3D robot preview on the REBUILT field');
        orbit.append(render.domElement);
        const room=new RoomEnvironment(),bake=new T.PMREMGenerator(render);
        try{reflections=bake.fromScene(room,.06);}
        catch(error){console.warn('Garage studio reflections are unavailable',error);}
        finally{room.dispose();bake.dispose();}
        render.domElement.addEventListener('webglcontextlost',event=>{
            event.preventDefault();stage.dataset.ready='false';
        });
        render.domElement.addEventListener('webglcontextrestored',()=>{
            if(model&&openNow&&field){stage.dataset.ready='true';frame();}
        });
    }
    function readyField(){
        if(!fieldRequest)fieldRequest=loadFortField(render).then(sceneField=>{
            field=sceneField;scene.add(field);stage.dataset.field='ready';
            return field;
        },error=>{fieldRequest=null;throw error;});
        return fieldRequest;
    }
    function show(row){
        const ticket=++serial;
        openNow=true;clearTimeout(timer);cancelAnimationFrame(motion);
        if(!use3D()){
            stage.dataset.ready='false';return;
        }
        stage.dataset.loading='true';
        timer=setTimeout(async()=>{
            try{
                ensureRenderer();
                // Wait for actual field geometry before putting a robot on the
                // stage. Until then the existing poster remains the fallback.
                await readyField();
                if(ticket!==serial||!openNow)return;
                const next=await loadRobot(row);
                if(ticket!==serial||!openNow){disposeRobot(next);return;}
                deploy=goal=0;open.textContent='Deploy intake';open.setAttribute('aria-pressed','false');
                setVisual(next);
            }catch(error){
                if(ticket===serial){
                    cancelAnimationFrame(slide);discard(model);discard(outgoing);model=outgoing=null;
                    stage.dataset.ready='false';stage.dataset.moving='false';delete stage.dataset.visibleTeam;
                }
                console.warn('Garage is using the still poster',error);
            }finally{
                if(ticket===serial)stage.dataset.loading='false';
            }
        },130);
    }
    function apply(){
        model?.apply({deploy,secondaryDeploy:deploy,hopper:deploy,netFabric:null,
            aim:0,aims:[],spin:0,clock:{}});
        frame();
    }
    function hide(){
        openNow=false;clearTimeout(timer);cancelAnimationFrame(motion);cancelAnimationFrame(slide);serial++;
        discard(model);discard(outgoing);model=outgoing=null;held=null;
        stage.dataset.ready='false';stage.dataset.loading='false';stage.dataset.moving='false';
        delete stage.dataset.visibleTeam;photoStatus.textContent='';
    }
    orbit.addEventListener('pointerdown',event=>{
        if(!model)return;
        orbit.setPointerCapture(event.pointerId);
        held={x:event.clientX,y:event.clientY};
    });
    orbit.addEventListener('pointermove',event=>{
        if(!held||!model)return;
        angle-=(event.clientX-held.x)*.011;
        elevation=T.MathUtils.clamp(elevation+(event.clientY-held.y)*.008,.12,.87);
        held={x:event.clientX,y:event.clientY};
        frame();
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture'])
        orbit.addEventListener(name,()=>held=null);
    open.onclick=()=>{
        if(!model||stage.dataset.loading==='true')return;
        goal=1-goal;open.textContent=goal?'Stow intake':'Deploy intake';
        open.setAttribute('aria-pressed',String(Boolean(goal)));
        cancelAnimationFrame(motion);
        if(reduced.matches){deploy=goal;apply();return;}
        const start=performance.now(),from=deploy,ticket=serial;
        function animate(now){
            if(!model||ticket!==serial)return;
            const t=T.MathUtils.clamp((now-start)/390,0,1);
            deploy=T.MathUtils.lerp(from,goal,t*t*(3-2*t));apply();
            if(t<1)motion=requestAnimationFrame(animate);
        }
        motion=requestAnimationFrame(animate);
    };
    if(new URLSearchParams(location.search).has('verify')){
        stage.inspectGarage=()=>({team:model?.row.id,position:model?.wrapper.position.toArray(),field:field?.name,
            ground:platform.position.y,shadow:Boolean(shadowKey.shadow.map&&field?.getObjectByName('Neutral textured competition carpet')?.receiveShadow),retiring:outgoing?.row.id,camera:camera.position.toArray()});
    }
    return {show,hide,setAlliance(side){alliance=side;setPlatform();model?.setAlliance(side);outgoing?.setAlliance(side);frame();}};
}
