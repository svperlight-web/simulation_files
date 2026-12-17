import {physicsProfiles,validPhysicsProfile,rollerContact,guideSpeed} from './contact-transport.js?v=1';
import {createMechanismPhysics,drivetrainForce} from './mechanism-physics.js?v=1';
import {initDuel} from './duel.js?v=1';
import {makeBots,stands} from './arena-play.js?v=1';
import {drivetrain,initMotors} from './motor.js?v=1';
import {clearChase} from './chase-view.js?v=1';
import {tuning,initDriveOptions,shapeStick} from './drive-options.js?v=1';
import {sessions,createCoach,paceAt,downloadPace} from './practice.js?v=2';
import {sessionUI,reviewSession} from './session-ui.js?v=2';
import {optimizeLighting} from './lighting.js?v=1';
import {fieldCulling} from './field-culling.js?v=1';
import {fixedClock} from './fixed-clock.js?v=1';
import {legalStartSpot} from './start-spot.js?v=1';
import {recordSolo} from './driver-records.js?v=1';
import {createSoloMatch,matchTime} from './match-mode.js?v=6';
import {profiles,validQuality,qualityRatio,qualityGovernor} from './render-quality.js?v=2';
import {createFreeCamera} from './free-camera.js?v=1';
import {FUEL_DIAMETER,hopperBounds,hopperHeights,hopperNetPose,packingCells,intakePath,createHopperWorld} from './fuel-flow.js?v=27';
import {hubEntry,hubChute,HUB_LIP,hubTarget} from './hub.js?v=3';
import {FIELD_FUEL_COUNT,fieldFuel} from './field-fuel.js?v=2';
import {loadFortField} from './fort-field.js?v=19';
import {fuelChannel,shooterProfile,downpourShotVariation} from './shooters.js?v=18';
import {buildArena,HUB_X,TRENCH_CLEARANCE} from './arena.js?v=27';
import {activateSound,initMenu,menuOpen,settings,sound} from './menu.js?v=58';
import * as T from 'three';
import {createEnvironments,carpetTexture,maps,STANDARD_MAP} from './environments.js?v=17';
import R from './rapier.js';
import {RoomEnvironment} from './RoomEnvironment.js';
import {loadRobot,disposeRobot,FuelGrid} from './robot.js?v=42';
import {createLiteView,liteRobot} from './lite-view.js?v=8';
import {initOffline} from './offline.js?v=1';
import {STEP,RADIUS,DRIVE_SPEED,DRIVE_ACCELERATION,clamp,wrap,wheelForce,shotVelocity} from './physics.js?v=25';

const $=id=>document.getElementById(id);
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const status=$('status');
const hud=Object.fromEntries(['fuel','mechanism','speed'].map(k=>[k,$(k)]));
const query=new URLSearchParams(location.search);
const physicsKey='fuel-lab-physics-profile';
let selectedPhysics='gameplay',physicsProfile='gameplay';
try{const saved=localStorage.getItem(physicsKey);if(validPhysicsProfile(saved))selectedPhysics=saved;}catch{}
if(validPhysicsProfile(query.get('physics')))selectedPhysics=query.get('physics');
const physicsSelect=$('physics-profile'),physicsDetail=$('physics-detail');
const detailed=()=>physicsProfiles[physicsProfile].detailed;
function showPhysics(){
    physicsSelect.value=selectedPhysics;
    physicsDetail.textContent=(selectedPhysics==='detailed'?
        'Compliant hopper contacts, dynamic intake capture and load-sensitive motors. Experimental; slower and unranked.':'Fast roller/motor physics with simplified contact guides.')
        +(selectedPhysics!==physicsProfile?' Applies on the next reset or match.':'');
}
physicsSelect.addEventListener('change',()=>{
    if(!validPhysicsProfile(physicsSelect.value))return;
    selectedPhysics=physicsSelect.value;
    try{localStorage.setItem(physicsKey,selectedPhysics);}catch{}
    if(query.has('physics')){const url=new URL(location.href);url.searchParams.set('physics',selectedPhysics);history.replaceState(null,'',url);}
    showPhysics();
});
showPhysics();
const mechanismPhysics=createMechanismPhysics();
let mechanismSpeeds={intake:0,feed:0,shoot:0},jamIntake=0,jamFeed=0,physicsTime=0;
const mobile=matchMedia('(pointer: coarse)').matches;
const graphics=query.get('view');
const preferLite=graphics==='lite'||(graphics!=='3d'&&
    (navigator.connection?.saveData||(mobile&&navigator.deviceMemory<=2)));
const scene=new T.Scene();
scene.background=new T.Color('#253447');
scene.fog=new T.FogExp2('#253447',.035);
let renderer=null,lite=null;
const liteLink=$('graphics-option');
const qualitySelect=$('graphics-quality'),qualityDetail=$('graphics-detail');
const qualityKey='fuel-lab-graphics-quality';
let savedQuality=null;
try{savedQuality=localStorage.getItem(qualityKey);}catch{}
const requestedQuality=query.get('quality');
let quality=validQuality(requestedQuality)?requestedQuality:validQuality(savedQuality)?savedQuality:'balanced';
let pixels=1,qualityLimit=[4096,4096];
const governor=qualityGovernor(quality);
function renderSize(){
    return renderer&&!lite?[renderer.domElement.width,renderer.domElement.height]:null;
}
const messages={
    smooth:'Favors smoother play. Lower resolution and contact shadows.',
    balanced:'Adjusts resolution and shadows to keep play smooth.',
    '4k':'Up to 3840 × 2160. Use Smooth if play feels slow.'
};
function syncQualityStatus(){
    qualitySelect.value=quality;qualitySelect.disabled=Boolean(lite);
    const size=renderSize();
    const label=lite?'Switch to 3D to use these settings.':
        messages[quality]+(size?' Rendering at '+size[0]+' × '+size[1]+'.':'');
    if(qualityDetail.textContent!==label)qualityDetail.textContent=label;
}
function resolution(){
    return qualityRatio(quality,innerWidth,innerHeight,devicePixelRatio||1,mobile,qualityLimit)*governor.factor;
}
function updatePixelRatio(){
    if(!renderer||lite)return;
    const next=resolution();
    if(Math.abs(next-pixels)>1e-5){pixels=next;renderer.setPixelRatio(pixels);}
}
function updateLighting(){
    if(!renderer||lite)return;
    const selected=profiles[quality];
    const mapSize=Math.min(mobile?selected.phoneShadow:quality==='balanced'&&governor.factor<=.76?0:selected.shadow,renderer.capabilities.maxTextureSize);
    renderer.toneMappingExposure=selected.exposure;
    renderer.shadowMap.enabled=mapSize>0;
    if(mapSize&&sun.shadow.mapSize.x!==mapSize){
        sun.shadow.map?.dispose();sun.shadow.map=null;
        sun.shadow.mapPass?.dispose();sun.shadow.mapPass=null;
        sun.shadow.mapSize.set(mapSize,mapSize);
        sun.shadow.needsUpdate=true;
    }
}
qualitySelect.addEventListener('change',()=>{
    if(!validQuality(qualitySelect.value))return;
    quality=qualitySelect.value;governor.set(quality);
    try{localStorage.setItem(qualityKey,quality);}catch{}
    if(new URL(location.href).searchParams.has('quality')){
        const url=new URL(location.href);url.searchParams.set('quality',quality);history.replaceState(null,'',url);
    }
    updateLighting();updateDetail();resize();
});
function showLiteView(){
    if(lite)return;
    lite=createLiteView();
    renderer?.domElement.remove();
    $('viewport').append(lite.canvas);
    liteLink.textContent='Try 3D graphics';
    const url=new URL(location.href);
    url.searchParams.set('view','3d');
    liteLink.href=url.href;
    if(driveView>=3)driveView=2;
    const cameras=$('match-camera');
    if(cameras.options.length>=4){
        if(cameras.options.length===5)cameras.remove(4);
        cameras.remove(3);
        ['Overview','Close view','Wide view'].forEach((label,i)=>cameras.options[i].text=label);
    }
    $('camera').textContent=['Overview','Close view','Wide view'][driveView];
    updateCameraHelp();
    resize();
}
if(!preferLite){
    try{
        renderer=new T.WebGLRenderer({antialias:!mobile,powerPreference:mobile?'low-power':'high-performance'});
        renderer.shadowMap.type=T.PCFSoftShadowMap;
        renderer.outputColorSpace=T.SRGBColorSpace;
        renderer.toneMapping=T.ACESFilmicToneMapping;
        const gl=renderer.getContext(), viewportLimit=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
        qualityLimit=Array.from(viewportLimit,x=>Math.min(x,renderer.capabilities.maxTextureSize));
        pixels=resolution();renderer.setPixelRatio(pixels);
        const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
        scene.environment=pmrem.fromScene(room,.045).texture;
        scene.environmentIntensity=.88;
        room.dispose();pmrem.dispose();
        $('viewport').append(renderer.domElement);
    }catch(error){
        console.warn('Using the lightweight view',error);
        renderer?.dispose();
        renderer=null;
    }
}
const camera=new T.PerspectiveCamera(55,1,.12,85);
camera.position.set(-10,7,5);
const sun=new T.DirectionalLight('#fff8e6',2.15);
sun.position.set(-5,12,6);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-10,right:10,top:8,bottom:-8,near:1,far:30});
sun.shadow.bias=-.0003;
sun.shadow.normalBias=.018;
const hemi=new T.HemisphereLight('#dceafa','#53657c',.86);
const fieldFill=new T.DirectionalLight('#b8d4ff',.48);
fieldFill.position.set(9,7,-11);fieldFill.visible=false;
scene.add(sun,hemi,fieldFill);
const environments=createEnvironments(scene,sun,hemi);
const perfPanel=$('perf-panel'),perfButton=$('perf-toggle');
function togglePerf(){perfPanel.hidden=!perfPanel.hidden;perfButton.setAttribute('aria-pressed',String(!perfPanel.hidden));}
perfButton.onclick=togglePerf;
if(query.has('perf'))togglePerf();
addEventListener('keydown',e=>{if(e.code==='F3'&&!e.repeat){e.preventDefault();togglePerf();}});
let nextPerf=0;
function reportPerf(now){
 if(perfPanel.hidden||now<nextPerf)return;nextPerf=now+250;
 if(lite||!renderer){perfPanel.textContent='Lightweight 2D view\nPhysics '+physicsProfiles[physicsProfile].label+' | '+physicsTime.toFixed(2)+' ms/step';return;}
 const r=renderer.info.render,detail=fieldArt?.userData.fieldDetail;
 perfPanel.textContent=[
 'RENDER DIAGNOSTICS',
 Math.round(1000/Math.max(1,frameMean))+' FPS  |  '+frameMean.toFixed(1)+' ms',
 'Draw calls '+r.calls.toLocaleString()+'  |  Triangles '+r.triangles.toLocaleString(),
 'Field detail '+(detail?(quality==='4k'?'FULL':'OPTIMIZED'):'—')+'  |  Shadows '+(renderer.shadowMap.enabled?'LIVE':'CONTACT'),
 'Fuel instances '+fuelMesh.count+'  |  Robot draws saved '+(robot?.batchedDraws??0),
 'Physics '+physicsProfiles[physicsProfile].label+' | '+physicsTime.toFixed(2)+' ms/step',
 'Rollers '+Math.round(mechanismSpeeds.intake*100)+'% | Feed '+Math.round(mechanismSpeeds.feed*100)+'% | Flywheel '+Math.round(mechanismSpeeds.shoot*100)+'%',
 'Render size '+renderSize().join(' × ')+'  |  '+quality.toUpperCase()
 ].join('\n');
}
function resize(){
    if(lite)lite.resize(innerWidth,innerHeight);
    else if(renderer){updatePixelRatio();renderer.setSize(innerWidth,innerHeight,false);}
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    syncQualityStatus();
}
updateLighting();
addEventListener('resize',resize);resize();

await R.init();
const world=new R.World({x:0,y:-9.81,z:0});
world.timestep=STEP;
world.integrationParameters.maxCcdSubsteps=3;
const materials={};
function finish(key,color,metalness=0,roughness=.55) {
    return materials[key]??=new T.MeshStandardMaterial({color,metalness,roughness});
}
const fieldMat=finish('carpet','#667483',0,.95);
fieldMat.color.set('#ffffff');
fieldMat.map=carpetTexture(renderer);
fieldMat.map.repeat.set(150,150);

// Render a camera-following patch and use an unbounded physical ground surface.
const ground=new T.Mesh(new T.PlaneGeometry(150,150),fieldMat);
ground.rotation.x=-Math.PI/2;
ground.receiveShadow=true;
scene.add(ground,sun.target);
const contactMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{strength:{value:.23}},
    vertexShader:'varying vec2 spot; void main(){spot=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'uniform float strength; varying vec2 spot; void main(){float alpha=1.0-smoothstep(.24,1.0,length(spot));gl_FragColor=vec4(.022,.032,.050,alpha*strength);}'
});
const contactShadow=new T.Mesh(new T.PlaneGeometry(1,1),contactMaterial);
contactShadow.rotation.x=-Math.PI/2;contactShadow.visible=false;
scene.add(contactShadow);
world.createCollider(new R.ColliderDesc(new R.HalfSpace({x:0,y:1,z:0}))
    .setFriction(.76).setRestitution(.25));
let hubLane=0;
let mode='sandbox',currentMap=null,arena=null,fieldArt=null,fieldLoad=null;
let match=null,matchEnabled=false,runRecord=null,lastMatchProgress=-1;
const duel=initDuel(),squad=makeBots(scene,R,world);
let gallery=null,enemy=0,online=false,rival=null,lift=0,climbing=false,climbHeld=false;
const climbButton=$('climb');
climbButton.onpointerdown=e=>{climbButton.setPointerCapture(e.pointerId);climbHeld=true;};
climbButton.onlostpointercapture=climbButton.onpointerup=climbButton.onpointercancel=()=>{climbHeld=false;};
let coach=null,paceBest='',outpost=[],nextFeed=0;
let matchSetup={session:'solo',side:-1,camera:0,spawn:"near"};
const outsideMatchZone=x=>x*matchSetup.side<HUB_X;
const board=$('match-hud'),countdown=$('match-countdown'),results=$('match-results'),matchTools=$('match-tools');
matchTools.onclick=()=>{
    const open=matchTools.getAttribute('aria-expanded')!=='true';
    matchTools.setAttribute('aria-expanded',String(open));
    document.body.toggleAttribute('data-match-tools',open);
};
const scoreDetail=$('score-detail'),scoreToggle=$('score-toggle');
function toggleScoreDetail(show=!scoreDetail.hidden?false:true){
    scoreDetail.hidden=!show;scoreToggle.setAttribute('aria-expanded',String(show));
    if(show)updateMatchHud();
}
scoreToggle.onclick=()=>toggleScoreDetail();
$('score-close').onclick=()=>toggleScoreDetail(false);
addEventListener('keydown',e=>{
    if(!e.repeat&&e.code==='KeyB'&&match&&!menuOpen()&&
        !Object.values(settings.bindings).some(binding=>binding.key===e.code)){
        e.preventDefault();toggleScoreDetail();
    }
});
const scoreNodes=['phase','clock','hub','shift-time','final-score','best'].map(key=>$('match-'+key));
const redScore=$('match-red'),blueScore=$('match-blue');
const setLabel=(node,value)=>{const label=String(value);if(node.textContent!==label)node.textContent=label;};
function updateMatchHud(){
    board.hidden=!match;scoreToggle.hidden=!match;
    if(!match){countdown.hidden=results.hidden=true;delete document.body.dataset.matchState;return;}
    const info=match.snapshot(),final=info.key==='final';
    if(final&&runRecord){runRecord.finish(info,body,stored.length);runRecord=null;}
    if(final&&online)setLabel(scoreNodes[5],'Final score · '+info.score+' – '+other);
    if(final&&!paceBest){
        toggleScoreDetail(false);
        coach.data.closesFirst=info.closesFirst;
        paceBest=coach.finish(body,info.score,stored.length);
        reviewSession(coach);
    }
    if(online)rival=duel.update(body,info.score,final);
    const vs=online||info.mode==='bots';
    const other=online?rival?.score??0:enemy;
    const outcome=online&&rival?.lost?'Disconnected':online&&!rival?.done?'Waiting for opponent':info.score===other?'Draw':info.score>other?'Victory':'Defeat';
    if(final&&vs)setLabel($('match-result-title'),outcome);
    const canLift=['bots','tower'].includes(info.mode)&&info.clock<=30&&!final&&match.playable;
    climbButton.hidden=!canLift;
    if(canLift)setLabel(climbButton,climbing?'Latched · '+info.tower+' pts':lift?'Climbing…':'Hold H · Climb');
    const pace=paceAt(coach.ghost,match.seconds);
    const gap=pace?info.score-pace.score:0;
    const raceText=pace?'Ghost '+pace.score+' · '+(gap>0?'+':'')+gap+' pts':'';
    const feedText=online?(rival?.lost?'Disconnected':'Live duel') :info.mode==='bots'?'2v2 · '+info.tower+' tower pts':info.mode==='outpost'?'Outpost · '+outpost.length+' left':'';
    const bar=$('race-bar');
    bar.hidden=!raceText&&!feedText;
    if(!bar.hidden)setLabel(bar,[raceText,feedText].filter(Boolean).join('   /   '));
    const progress=Math.round((1-clamp(info.clock/info.duration,0,1))*1000);
    if(progress!==lastMatchProgress){lastMatchProgress=progress;board.style.setProperty('--match-elapsed',progress/10+'%');}
    if(document.body.dataset.matchState!==info.key)document.body.dataset.matchState=info.key;
    if(!scoreDetail.hidden){
        setLabel($('score-auto'),info.auto);setLabel($('score-teleop'),info.score-info.auto-info.tower);setLabel($('tower-score'),info.tower);
        setLabel($('score-total'),info.score);
        const stats=coach.stats();
        setLabel($('stat-launch'),shots);setLabel($('stat-first'),stats.first);
        setLabel($('stat-peak'),stats.peak);setLabel($('stat-closed'),stats.closed);
    }
    setLabel(scoreNodes[0],info.label);
    setLabel(scoreNodes[1],matchTime(info.clock));
    setLabel(scoreNodes[2],info.key==='ready'?'Stand by':final?'Final':info.hub?'Active':'Closed');
    setLabel(scoreNodes[3],info.closedShot&&!final?'No point':match.playable&&body&&outsideMatchZone(body.translation().x)?'Pass zone':info.key.startsWith('shift-')?matchTime(info.remaining):'');
    const color=matchSetup.side<0?'blue':'red';
    if(board.dataset.alliance!==color)board.dataset.alliance=color;
    setLabel(redScore,color==='red'?info.score:vs?other:'–');
    setLabel(blueScore,color==='blue'?info.score:vs?other:'–');
    setLabel($('match-alliance'),color+' hub');
    const hubState=info.hub?'active':'inactive';
    if(board.dataset.hub!==hubState)board.dataset.hub=hubState;
    countdown.hidden=info.key!=='ready';
    if(!countdown.hidden)setLabel(countdown,Math.ceil(info.remaining));
    const showFinal=final&&!menuOpen();
    if(showFinal&&results.hidden){
        setLabel(scoreNodes[4],info.score);
        const stats=coach.stats();
        setLabel($('result-session'),sessions[info.mode].label+' · '+activeModel.row.id);
        setLabel($('match-result-title'),vs?outcome:pace?gap===0?'Tied with ghost':gap>0?'Ahead of ghost':'Behind ghost':
            info.mode==='solo'?'Match complete':'Drill complete');
        setLabel($('final-first'),stats.first);setLabel($('final-launch'),shots);
        setLabel($('final-peak'),stats.peak);
        setLabel($('final-gap'),[raceText,stats.closed?stats.closed+' closed hub entries':''].filter(Boolean).join(' · '));
        $('match-review').hidden=!info.ranked;
        setLabel(scoreNodes[5],vs?'Final score · '+info.score+' – '+other:info.ranked?(info.newBest?'New personal best':'Personal best: '+info.best):paceBest);
    }
    results.hidden=!showFinal;
}
function resetRound(){
    enemy=lift=0;climbing=climbHeld=false;
    squad.reset(matchEnabled&&matchSetup.session==='bots',matchSetup.side);
    climbButton.hidden=true;
    resetTiming();
    const {session,ghost,side}=matchSetup;
    const ranked=session==='solo'&&!ghost&&!activeModel?.motor.custom&&!detailed();
    match=matchEnabled&&activeModel?createSoloMatch(activeModel.row.id,Math.random,side,session,ranked,ghost?.closesFirst):null;
    coach=match?createCoach(session,activeModel.row.id,side,ghost):null;
    paceBest='';
    nextFeed=.6;
    outpost=match&&session==='outpost'?balls.filter(b=>b.staged&&b.staged.x*side>0)
        .sort((a,b)=>a.staged.y-b.staged.y):[];
    runRecord=match&&ranked?recordSolo({team:activeModel.row.id,arena:currentMap,side:matchSetup.side}):null;
    toggleScoreDetail(false);
    matchTools.setAttribute('aria-expanded','false');document.body.removeAttribute('data-match-tools');
    $('reset').textContent=match?'Restart match':mode==='field'?'Reset field':'Reset sandbox';
    updateMatchHud();
}
function replayRound(){
    if(online){duel.begin();online=false;rival=null;}
    if(loading||!activeModel)return;
    paused=false;releaseControls();$('pause').textContent='Pause';
    setup(activeModel.row);resetRound();status.textContent='';accum=0;
}
$('save-pace').onclick=()=>downloadPace(coach.data);
$('match-replay').onclick=replayRound;
$('match-menu').onclick=()=>$('open-menu').click();
$('match-review').onclick=()=>{
    $('open-menu').click();
    const menu=$('main-menu');menu.querySelector('[data-pane="replays"]').click();menu.dispatchEvent(new Event('showlatestreplay'));
};
$('main-menu').addEventListener('close',updateMatchHud);

function showFortField(currentArena){
    if(lite)return;
    fieldLoad??=loadFortField(renderer)
        .catch(error=>{fieldLoad=null;throw error;});
    fieldLoad.then(model=>{
        if(arena!==currentArena||lite)return;
        fieldArt=model;
        updateDetail();
        fieldArt.traverse(object=>{if(object.isMesh)object.receiveShadow=true;});
        currentArena.group.visible=false;
        scene.add(fieldArt);
        optimizeLighting(fieldArt);
        fieldArt.updateMatrixWorld(true);
        fieldArt.userData.cull??=fieldCulling(fieldArt);
    }).catch(error=>console.warn('Using the practice field while the FortFRC field is unavailable',error));
}
// Guided fuel is carried in robot coordinates. Loose fuel uses Rapier.
const FUEL_MASS=.215;
const FUEL=0x0002ffff;
const EXIT_FUEL=0x0002fff3;
const CHASSIS=0x0008ffff;
const MECHANISM=0x00040002;
const ballMat=finish('fuel','#dfa123',0,.93);
const foam=document.createElement('canvas');
foam.width=foam.height=64;
const foamCtx=foam.getContext('2d'),foamGrain=foamCtx.createImageData(64,64);
let foamSeed=83;
for(let i=0;i<foamGrain.data.length;i+=4){
    foamSeed=(Math.imul(foamSeed,1664525)+1013904223)>>>0;
    const tone=219+(foamSeed>>>28);
    foamGrain.data.set([tone,tone,tone,255],i);
}
foamCtx.putImageData(foamGrain,0,0);
ballMat.map=new T.CanvasTexture(foam);
ballMat.map.colorSpace=T.SRGBColorSpace;
const sandboxCount=152;
const fuelHigh=new T.SphereGeometry(RADIUS,14,10);
const fuelMid=new T.SphereGeometry(RADIUS,10,7);
const fuelLow=new T.SphereGeometry(RADIUS,8,6);
const fuelMesh=new T.InstancedMesh(fuelMid,ballMat,FIELD_FUEL_COUNT);
function updateDetail(){
    fuelMesh.geometry=quality==='4k'?fuelHigh:quality==='smooth'||governor.factor<=.76?fuelLow:fuelMid;
    fieldArt?.userData.setDetail?.(quality==='4k');
}
fuelMesh.count=0;
fuelMesh.castShadow=false;
fuelMesh.receiveShadow=true;
fuelMesh.frustumCulled=false;
fuelMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
scene.add(fuelMesh);
optimizeLighting(fuelMesh);
// A non-colliding translucent footprint follows recorded field coordinates.
const ghostBody=new T.Group();
const mint=new T.MeshBasicMaterial({color:0x52ffce,transparent:true,opacity:.38,depthWrite:false});
const shell=new T.Mesh(new T.BoxGeometry(.82,.51,.79),mint);
shell.position.y=.29;
const nose=new T.Mesh(new T.BoxGeometry(.12,.55,.79),new T.MeshBasicMaterial({color:0xbaffea,transparent:true,opacity:.8,depthWrite:false}));
nose.position.set(.38,.29,0);
ghostBody.add(shell,nose);ghostBody.visible=false;scene.add(ghostBody);
const inst=new T.Object3D();
const fuelView=new T.Frustum(),fuelClip=new T.Matrix4(),fuelBounds=new T.Sphere(inst.position,RADIUS+.001);
const balls=[];
const grid=new FuelGrid();
let activeModel=null,body=null,robot=null,run=0,loading=true,paused=false,driveView=0;
let hopper=false,deploy=0,extend=0,spin=0,lastFire=0,releaseCredit=0,shots=0,elapsed=0;
let captured=[],stored=[],arrows=[],aim=0,nextLane=0;
const up=vec(0,1,0);
let clocks={}, intakeSide=0, secondaryDeploy=0, previousInputs={};
const closed=()=>{hopper=false;stowOverride=true;};
let stowOverride=false;
const wheels=[0,0,0,0];
const buttons=new Set();
addEventListener('pointerdown',activateSound);
addEventListener('keydown',e=>{
    if(menuOpen()||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return;
    if(Object.values(settings.bindings).some(binding=>binding.key===e.code))e.preventDefault();
    if(e.code==='Escape'&&!e.repeat)togglePause();
    buttons.add(e.code);
    if(!e.repeat)sampleTransition();
});
addEventListener('keyup',e=>{if(buttons.delete(e.code))sampleTransition();});
const freeCamera=createFreeCamera({
    camera,viewport:$('viewport'),isLite:()=>Boolean(lite),canMove:()=>Boolean(body)&&!loading&&!menuOpen(),
    keyInUse:code=>Object.values(settings.bindings).some(binding=>binding.key===code),
    panScale:()=>Math.max(1,Math.min(innerWidth,innerHeight)*[.142,.245,.093][driveView])
});
function updateCameraHelp(){
    $('free-camera').setAttribute('aria-pressed',String(freeCamera.active));
    $('free-camera-help').hidden=!freeCamera.active;
    $('viewport').classList.toggle('free-camera',freeCamera.active);
    $('free-camera-help').textContent=lite
        ? (mobile?'Drag to pan · Pinch to zoom':'Drag or use arrows to pan · Scroll to zoom')
        : (mobile?'Drag to look · Two fingers to pan or pinch':'Drag to look · Arrows to move · PgUp/PgDn for height · Scroll to dolly');
}
$('free-camera').onclick=()=>{if(body&&!loading){freeCamera.toggle(body.translation());updateCameraHelp();}};
$('camera').onclick=()=>{
    if(freeCamera.active){freeCamera.toggle(body.translation());updateCameraHelp();}
    else driveView=(driveView+1)%(lite?3:5);
    $('camera').textContent=(lite?['Overview','Close view','Wide view']:['Chase camera','Close chase','Overview','Driver station','Robot POV'])[driveView];
};
$('pause').onclick=togglePause;
function togglePause(){
    paused=!paused;releaseControls();resetTiming();
    $('pause').textContent=paused?'Resume':'Pause';
    status.textContent=paused?'Paused':(loading?'Loading robot…':'');
}
const touches=new Map();
let touchShot=null;
for(const key of document.querySelectorAll('[data-touch]')){
    key.onpointerdown=e=>{
        e.preventDefault();key.setPointerCapture(e.pointerId);
        touches.set(e.pointerId,key.dataset.touch);
        if(key.dataset.touch==='shoot'&&activeModel?.row.id==='6800'&&
            !paused&&!loading&&!menuOpen()&&(stored.length||arrows.length||captured.length)){
            // Keep a quick touch alive long enough for the flywheel and feed.
            touchShot={shot:shots,until:elapsed+2.4};
        }
        sampleTransition();
    };
    key.onlostpointercapture=key.onpointercancel=key.onpointerup=e=>{
        const released=touches.delete(e.pointerId);
        if(e.type==='pointercancel'&&key.dataset.touch==='shoot')touchShot=null;
        if(released)sampleTransition();
    };
}
function releaseControls(){buttons.clear();touches.clear();touchShot=null;freeCamera.clear();}
addEventListener('blur',releaseControls);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseControls();});
$('main-menu').addEventListener('close',releaseControls);
const cameraOffsets=[vec(-4.1,1.95,0),vec(-2.6,1.32,0),vec(-2.85,3.73,4.75),vec(-8.1,1.7,0),vec(-1,0,0)];
function viewOffset(heading,offset=cameraOffsets[driveView].clone()){
    offset.copy(cameraOffsets[driveView]);
    if(driveView===3)offset.x=8.1*(match?matchSetup.side:-1);
    if((driveView<2||driveView===4)&&body){
        const rot=heading??quat(body);
        const yaw=Math.atan2(2*(rot.x*rot.z-rot.w*rot.y),1-2*(rot.y*rot.y+rot.z*rot.z));
        offset.applyAxisAngle(up,-yaw);
    }
    return offset;
}
function control(){
    let pad;
    try{pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected&&p.mapping==='standard');}catch{}
    const b=settings.bindings;
    const held=id=>Number(buttons.has(b[id].key)||[...touches.values()].includes(id));
    const down=id=>!!(held(id)||(pad?.buttons[b[id].pad]?.value||0)>.18);
    for(const [id,action] of [['hopper',()=>{hopper=true;stowOverride=false;}],['close',closed],
        ['intakeMode',()=>{if(activeModel?.row.id==='5000')intakeSide=(intakeSide+1)%3;}]]){
        const pressed=down(id);
        if(pressed&&!previousInputs[id]&&!paused&&!loading&&!menuOpen())action();
        previousInputs[id]=pressed;
    }
    if(touchShot&&(shots!==touchShot.shot||elapsed>=touchShot.until||down('pass')))touchShot=null;
    const intake=down('intake');
    if(!intake)stowOverride=false;
    const [right,downward]=shapeStick(pad?.axes[0]??0,pad?.axes[1]??0,settings.deadzone,tuning.curve);
    const offset=tuning.frame==='robot'&&body?vec(-1,0,0).applyQuaternion(quat(body)):
        tuning.frame==='alliance'?vec(match?matchSetup.side:-1,0,0):lite?vec(0,0,1):viewOffset();
    const forward=vec(-offset.x,0,-offset.z).normalize();
    const screenRight=vec(-forward.z,0,forward.x);
    const move=forward.multiplyScalar(held('forward')-held('back')-downward)
        .addScaledVector(screenRight,held('right')-held('left')+right);
    if(move.lengthSq()>1)move.normalize();
    const turn=shapeStick(pad?.axes[2]??0,0,settings.deadzone,tuning.curve)[0];
    move.multiplyScalar(tuning.speed/100);
    return {x:move.x,z:move.z,turn:clamp(turn+held('turnRight')-held('turnLeft'),-1,1)*tuning.turn/100,
        intake:intake&&!stowOverride,shoot:down('shoot')||Boolean(touchShot),pass:down('pass')};
}
function looseFuel(x,y,z){
    const b=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z)
            .setCcdEnabled(true).setLinearDamping(.145).setAngularDamping(.31));
    const collider=world.createCollider(R.ColliderDesc.ball(RADIUS).setCollisionGroups(FUEL).setMass(FUEL_MASS).setFriction(.49).setRestitution(.37),b);
    return {body:b,collider,state:'floor'};
}
function releaseOutpost(){
    if(!outpost.length||match.seconds<nextFeed)return;
    const side=matchSetup.side,ball=outpost[0];
    const x=side*8.08,z=ball.staged.z;
    const p=body.translation();
    if(Math.hypot(x-p.x,z-p.z)<.92)return;
    outpost.shift();
    delete ball.staged;
    Object.assign(ball,looseFuel(x,.75,z),{renderedSleeping:false});
    ball.body.setLinvel({x:-side*1.9,y:0,z:side*.3},true);
    nextFeed=match.seconds+.6;
}
function spawnBalls(){
    for(const b of balls)if(b.body)world.removeRigidBody(b.body);
    balls.length=0;hubLane=0;
    const staging=mode==='field'?fieldFuel():null;
    fuelMesh.count=staging?.length??sandboxCount;
    for(let i=0;i<fuelMesh.count;i++){
        let x,z;
        if(staging){({x,z}=staging[i]);}
        else if(i<104){x=(i%8-3.5)*.175;z=(Math.floor(i/8)-6)*.175;}
        else {let j=i-104; x=(j<24?-1:1)*(5.0+(j%6)*.183);z=(Math.floor((j%24)/6)-1.5)*.20+.17;}
        const seed=staging?.[i];
        const seedY=seed?seed.y+RADIUS-.075:RADIUS+.005;
        if(seed?.staged){
            // Staged fuel becomes a rigid body only when it clears the chute.
            balls.push({staged:{...seed,y:seedY},state:'outpost'});
            continue;
        }
        balls.push(looseFuel(x,seedY,z));
    }
}
function quat(body){
    const q=body.rotation();return new T.Quaternion(q.x,q.y,q.z,q.w);
}
function globalPoint(local){
    const p=body.translation();
    return local.clone().applyQuaternion(quat(body)).add(vec(p.x,p.y,p.z));
}
function localPoint(worldPoint){
    const p=body.translation();
    return vec(worldPoint.x-p.x,worldPoint.y-p.y,worldPoint.z-p.z).applyQuaternion(quat(body).invert());
}
function setMode(next,map=STANDARD_MAP,options={}){
    online=duel.begin();rival=null;
    if(next==='match'){
        matchSetup={...sessionOptions(),side:options.side===1?1:-1,
            spawn:['near','center','far'].includes(options.spawn)?options.spawn:'near',spot:options.spot};
        driveView=matchSetup.camera;
        if(freeCamera.active&&body){freeCamera.toggle(body.translation());updateCameraHelp();}
        $('camera').textContent=(lite?['Overview','Close view','Wide view']:['Chase camera','Close chase','Overview','Driver station','Robot POV'])[driveView];
    }
    if(arena){
        if(fieldArt){scene.remove(fieldArt);fieldArt=null;}
        scene.remove(arena.group);
        for(const collider of arena.colliders)world.removeCollider(collider,false);
        arena.group.traverse(node=>node.geometry?.dispose());
        for(const material of new Set(arena.group.children.map(node=>node.material)))if(material!==fieldMat)material.dispose();
        arena=null;
    }
    matchEnabled=next==='match';mode=matchEnabled?'field':next;ground.visible=mode==='sandbox';
    paused=false;releaseControls();$('pause').textContent='Pause';
    currentMap=mode==='field'?STANDARD_MAP:null;
    fieldFill.visible=currentMap===STANDARD_MAP;
    $('arena-label').textContent=currentMap?maps.find(entry=>entry.id===currentMap).name:'FUEL SANDBOX';
    const backdrop=mode==='field'?'#111722':'#253447';
    scene.background.set(backdrop);scene.fog.color.set(backdrop);
    if(!lite){
        environments.apply(currentMap,mode);
        if(arena===null&&mode==='field'&&!gallery){gallery=stands();scene.add(gallery);}
        if(gallery)gallery.visible=mode==='field';
    }
    if(mode==='field'){arena=buildArena(R,world,fieldMat);scene.add(arena.group);showFortField(arena);}
    if(activeModel)setup(activeModel.row);
    resetRound();
    $('status').textContent=loading?'Loading robot…':'';
}
function setup(row){
    physicsProfile=selectedPhysics;
    mechanismPhysics.reset();mechanismSpeeds={intake:0,feed:0,shoot:0};jamIntake=jamFeed=physicsTime=0;
    showPhysics();
    world.numSolverIterations=detailed()?8:4;
    activeModel?.hopperWorld?.free();
    if(body)world.removeRigidBody(body);
    const [lo,hi]=row.bounds;
    // Use the chassis footprint. Deployed intake overhang is represented by the intake gate.
    const halfX=clamp((hi[0]-lo[0])*.44,.28,.48),halfZ=clamp((hi[1]-lo[1])*.46,.28,.46);
    const startSide=matchEnabled?matchSetup.side:-1;
    const start=legalStartSpot(matchEnabled?matchSetup.spot:null,startSide,matchEnabled?matchSetup.spawn:'near');
    body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(start.x,.02,start.z)
        .setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(1.5)
        .enabledRotations(mode==='field',true,mode==='field'));
    const heading=start.yaw+(startSide>0?Math.PI:0);
    if(heading)body.setRotation({x:0,y:Math.sin(heading/2),z:0,w:Math.cos(heading/2)},true);
    world.createCollider(R.ColliderDesc.cuboid(halfX,.05,halfZ).setTranslation(0,.105,0)
        .setCollisionGroups(CHASSIS).setMass(48).setFriction(.13).setRestitution(.03),body);
    for(const x of [-1,1])for(const z of [-1,1]){
        world.createCollider(R.ColliderDesc.ball(.055).setTranslation(x*halfX*.82,.055,z*halfZ*.82)
            .setCollisionGroups(CHASSIS).setMass(.35).setFriction(.12),body);
    }
    const shooter=shooterProfile(row.id);
    const channels=shooter.muzzles.map((muzzle,lane)=>{
        const points=fuelChannel(row.id,muzzle).map(p=>vec(...p));
        return {points,pivot:shooter.type.includes('turret')?
            (robot.row.id===row.id?robot.turretPivots[lane]:null)??points[2]:null,forward:vec(...shooter.forward),yaw:0};
    });
    const laneOrder=channels.length===3&&channels.every(channel=>!channel.pivot)?[0,2,1]:
        channels.map((_,i)=>i);
    activeModel={motor:drivetrain(row.id),row,halfX,halfZ,shooter,channels,laneOrder,shotCooldown:0};
    if(matchEnabled)activeModel.hubSide=matchSetup.side;
    const height=clamp(hi[2],.37,.89);
    activeModel.clearance=height;
    if(mode==='field'){
        // Separate field-only envelope keeps the shell solid while leaving
        // the existing fuel guides and roller contacts independent.
        const shellBase=.15;
        world.createCollider(R.ColliderDesc.cuboid(
            row.id==='9072'?(hi[0]-lo[0])/2:halfX*.92,
            (height-shellBase)/2,
            row.id==='9072'?(hi[1]-lo[1])/2:halfZ*.92)
            .setTranslation(row.id==='9072'?(hi[0]+lo[0])/2:0,(height+shellBase)/2,
                row.id==='9072'?-(hi[1]+lo[1])/2:0).setDensity(0)
            .setCollisionGroups(0x00800040).setFriction(.12).setRestitution(0),body);
    }
    activeModel.route=intakePath(row.id).map(point=>vec(...point));
    if(row.id==='5000')activeModel.rearRoute=activeModel.route.map(point=>vec(point.x,point.y,-point.z));
    activeModel.bin=hopperBounds(row.id);
    activeModel.stowedBin=hopperBounds(row.id);
    const {min,max,travel}=activeModel.bin;
    activeModel.hopperWorld=createHopperWorld(R,activeModel.bin,STEP,{foam:physicsProfiles[physicsProfile].foam,solverIterations:detailed()?12:10});
    activeModel.hopperTravel=travel;
    activeModel.stowedWall=max[0];
    activeModel.intakeSamples={};
    activeModel.intakeBlocked=new Map();
    activeModel.nextRaisedIntake=0;
    activeModel.nextUpperRoute=0;
    activeModel.nextHopperRoute=0;
    activeModel.intakeContact=null;
    if(verify)activeModel.testFuel=packingCells(row.id).map(point=>vec(...point));

    activeModel.hopperVelocity=vec();
    activeModel.hopperYaw=0;
    const fuelWall=(x,y,z,hx,hy,hz,groups=MECHANISM)=>world.createCollider(R.ColliderDesc.cuboid(hx,hy,hz)
        .setTranslation(x,y,z).setCollisionGroups(groups).setDensity(0).setFriction(.42)
        .setRestitution(.06),body);
    const [x0,y0,z0]=min,[x1,y1,z1]=max;
    const x=(x0+x1)/2,y=(y0+y1)/2,z=(z0+z1)/2;
    const hx=(x1-x0)/2,hy=(y1-y0)/2,hz=(z1-z0)/2;
    activeModel.hopperWalls=[];
    for(const side of [-1,1]){
        for(const [dx,dy,dz,wx,wy,wz] of [
            [x,y+side*(hy+.012),z,hx,.012,hz],
            [x,y,z+side*(hz+.012),hx,hy,.012],
            [x+side*(hx+.012),y,z,.012,hy,hz]
        ]){
            const collider=fuelWall(dx,dy,dz,wx,wy,wz);
            if(travel&&(wx===hx||side>0))
                activeModel.hopperWalls.push({collider,x:dx,y:dy,z:dz,hx:wx,hy:wy,hz:wz,stretch:wx===hx});
        }
    }
    activeModel.colliderTravel=0;
    const bumperX=row.id==='581'?.41:halfX+.026;
    const bumperZ=row.id==='581'?.42:halfZ+.025;
    const bumperGroup=0x00080062;
    for(const sign of [-1,1]){
        fuelWall(0,.102,sign*bumperZ,bumperX,.036,.020,bumperGroup);
        fuelWall(sign*bumperX,.102,0,.020,.036,bumperZ,bumperGroup);
    }
    hopper=false;deploy=0;secondaryDeploy=0;intakeSide=0;stowOverride=false;extend=0;spin=0;aim=0;lastFire=0;releaseCredit=0;shots=0;elapsed=0;
    wheels.fill(0);clocks={};captured=[];stored=[];arrows=[];nextLane=0;run=0;
    spawnBalls();
    if(verify){testExits.length=0;lastLaunch=null;peakParallel=0;}
    releaseControls();
    paused=false;
    $('pause').textContent='Pause';
}
const response=(n,x,s,dt)=>n+(x-n)*Math.exp(-s*dt);
function drive(cmd,dt) {
    const q=quat(body),forward=vec(1,0,0).applyQuaternion(q);
    const heading=Math.atan2(forward.z,forward.x);
    const velocity=body.linvel(),omega=body.angvel();
    let requested=-cmd.turn*6.4;
    if(mode==='field'&&cmd.shoot&&!activeModel.channels[0].pivot){
        const channel=activeModel.channels[0];
        const muzzle=globalPoint(shooterRoute(channel,robot.hoodRotation(spin)).at(-1));
        const outlet=channel.forward.clone().applyQuaternion(q);
        const desired=hubShotTarget(body.translation(),channel,outlet).sub(muzzle);
        const error=wrap(Math.atan2(desired.z,desired.x)-Math.atan2(outlet.z,outlet.x));
        requested=clamp(-error*15-omega.y*.48,-5,5);
    }
    body.resetForces(false);body.resetTorques(false);
    const speed=DRIVE_SPEED*activeModel.motor.speed;
    const modules=wheels.map((_,i)=>{
        const r=vec((i&1?1:-1)*activeModel.halfX*.80,0,(i&2?1:-1)*activeModel.halfZ*.81).applyQuaternion(q);
        return {r,wish:[cmd.x*speed+requested*r.z,cmd.z*speed-requested*r.x]};
    });
    const scale=speed/Math.max(speed,...modules.map(({wish})=>Math.hypot(...wish)));
    // The local hopper world does not add its payload to the Rapier chassis.
    // Approximate the extra inertia for motor force without changing gravity.
    const mass=body.mass(),payloadScale=mass/(mass+stored.length*FUEL_MASS);
    for(const [i,{r,wish}] of modules.entries()){
        wish[0]*=scale;wish[1]*=scale;
        const v=[velocity.x+omega.y*r.z,velocity.z-omega.y*r.x];
        const desiredForce=wheelForce(v,wish,wheels[i]+heading,dt);
        const force=drivetrainForce(desiredForce,{wheelVelocity:v,tractionLimit:mass*DRIVE_ACCELERATION/4,motor:activeModel.motor,detailed:detailed()});
        wheels[i]=wrap(force.angle-heading);
        if(Math.abs(force.x)+Math.abs(force.z)<=.01)continue;
        // Probe below the actual wheel location. Fuel can't support a module.
        const wheel=globalPoint(vec((i&1?1:-1)*activeModel.halfX*.82,.055,
            (i&2?1:-1)*activeModel.halfZ*.82));
        const ray=new R.Ray(wheel.clone().add(vec(0,.05,0)),vec(0,-1,0));
        const contact=world.castRayAndGetNormal(ray,.137,true,undefined,0x0008ffdd,undefined,body);
        if(!contact||contact.normal.y<.55)continue;
        const normal=vec(contact.normal.x,contact.normal.y,contact.normal.z);
        const tangent=vec(force.x,0,force.z).projectOnPlane(normal).multiplyScalar(payloadScale);
        // Only the normal component of weight supplies grip on the ramp.
        const limit=mass*DRIVE_ACCELERATION*normal.y/4;
        tangent.clampLength(0,limit);
        if(!cmd.x&&!cmd.z&&!requested)tangent.multiplyScalar(tuning.brake/100);
        body.addForceAtPoint(tangent,{x:wheel.x,y:wheel.y,z:wheel.z},true);
    }
}
function carryFuel(ball,state,local){
    ball.state=state;
    ball.local=local.clone();
    ball.collider.setCollisionGroups(0);
    ball.body.setBodyType(R.RigidBodyType.KinematicPositionBased,true);
}
function storeFuel(ball,point,velocity=vec(),angular=vec()){
    carryFuel(ball,'stored',point);
    ball.accepted=true;
    activeModel.hopperWorld.add(ball,velocity,angular);
    stored.push(ball);
}
function moveThrough(guide,points,dt,speed){
    let budget=dt*speed;
    while(guide.index<points.length){
        const p=guide.ball.local,target=points[guide.index],distance=p.distanceTo(target);
        if(distance>budget){
            p.lerp(target,budget/distance);
            return false;
        }
        p.copy(target);
        budget-=distance;
        guide.index++;
    }
    return true;
}
const clearanceSquared=FUEL_DIAMETER**2;
const zero=vec();
function clearsBall(from,to,point,ignoreInitialContact=false){
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
    const x=point.x-from.x,y=point.y-from.y,z=point.z-from.z;
    const length=dx*dx+dy*dy+dz*dz;
    const fraction=length?clamp((x*dx+y*dy+z*dz)/length,0,1):0;
    if(ignoreInitialContact&&fraction===0)return true;
    return (x-dx*fraction)**2+(y-dy*fraction)**2+(z-dz*fraction)**2>=(detailed()?(FUEL_DIAMETER-.006)**2:clearanceSquared);
}
function hasClearance(from,to,ignore){
    return stored.every(ball=>ball===ignore||clearsBall(from,to,ball.local,Boolean(ignore)))&&
        arrows.every(guide=>guide.ball===ignore||clearsBall(from,to,guide.ball.local));
}
function currentIntakes(){
    const forward=activeModel.route;
    if(activeModel.row.id!=='5000')return deploy>.61?[forward]:[];
    const routes=[];
    if(deploy>.61)routes.push(forward);
    if(secondaryDeploy>.61)routes.push(activeModel.rearRoute);
    return routes;
}
function reserveContactIntake(axis,sign,transfer,ignore){
    // Detailed mode does not search the whole hopper for a reserved empty
    // pocket. It hands off close to the measured roller exit. The remaining
    // travel is a physical pile interaction in the local Rapier world.
    const {min,max}=activeModel.bin,along=axis==='x'?0:2,across=axis==='x'?'z':'x',lateral=axis==='x'?2:0;
    const inset=RADIUS+.006;
    const free=(a,b)=>hasClearance(a,b,ignore?.ball)&&captured.every(g=>g===ignore||
        clearsBall(a,b,g.ball.local)&&clearsBall(a,b,g.points.at(-1)));
    const start=transfer.clone();
    for(const depth of [.04,.08,.12,.16]){
        for(const shift of [0,-.026,.026,-.052,.052]){
            const p=start.clone();
            p[axis]=clamp(start[axis]-sign*depth,min[along]+inset,max[along]-inset);
            p[across]=clamp(start[across]+shift,min[lateral]+inset,max[lateral]-inset);
            if(p.distanceTo(start)>.235)continue;
            const [lo,hi]=hopperHeights(activeModel.bin,p.x,inset,p.z);
            if(lo>hi)continue;
            p.y=clamp(start.y+.018,lo,hi);
            if(Math.abs(p.y-start.y)>.09||!insideHopper(p)||!free(start,p))continue;
            return {point:p,entrance:p.clone(),seat:false,contact:true};
        }
    }
    return null;
}
function reserveIntake(axis,sign,transfer,ignore,allowDrop=false){
    if(detailed())return reserveContactIntake(axis,sign,transfer,ignore);
    const across=axis==='x'?'z':'x';
    const i=axis==='x'?0:2,j=axis==='x'?2:0;
    const {min,max}=activeModel.bin;
    const edge=sign>0?max[i]:min[i];
    const inset=RADIUS+.007;
    const lower=min[j]+inset,upper=max[j]-inset;
    const near=clamp(transfer[across],lower,upper);
    const entry=vec(),point=vec();
    const reservations=captured.filter(pickup=>pickup!==ignore);
    const free=(a,b)=>hasClearance(a,b)&&reservations.every(pickup=>
        clearsBall(a,b,pickup.ball.local)&&clearsBall(a,b,pickup.points.at(-1)));
    const fineClearance=activeModel.bin.cad?.fineIntake&&stored.length>=8;
    const slices=Math.max(1,Math.ceil((upper-lower)/(fineClearance?.036:.053)));
    const search=activeModel.intakeSamples[axis+slices]??=Array.from({length:slices+1},(_,k)=>
        lower+(upper-lower)*k/slices);
    const lanes=[near,...search];
    const top=max[1]-inset+(activeModel.bin.flex??0),bottom=min[1]+inset;
    const deepTransfer=activeModel.row.id==='9072';
    const preferred=deepTransfer?top:clamp(transfer.y+.034,bottom,top);
    const levels=Math.max(1,Math.ceil((top-bottom)/(fineClearance?.027:.04)));
    const heights=[preferred,...Array.from({length:levels+1},(_,k)=>bottom+(top-bottom)*k/levels)]
        .sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred));
    const inner=sign>0?min[i]+inset:max[i]-inset;
    const entryAxis=(transfer[axis]-edge)*sign<0?
        clamp(transfer[axis],min[i]+inset,max[i]-inset):edge;
    const reach=(entryAxis-inner)*sign;
    const rows=Math.max(1,Math.ceil(reach/(fineClearance?.036:.048)));
    const orderedLanes=[...new Set(lanes)].sort((a,b)=>Math.abs(a-near)-Math.abs(b-near));
    // When the bed is occupied, look for a pocket above the nearby pile
    // while the intake can still carry the ball over its lip.
    const nearby=stored.filter(({local})=>Math.abs(local[across]-near)<FUEL_DIAMETER&&
        Math.abs(local[axis]-entryAxis)<FUEL_DIAMETER*1.6);
    if(nearby.length&&activeModel.row.id!=='6328'){
        const pile=Math.max(...nearby.map(({local})=>local.y));
        // A shallow gap between the pile and net can fall between the
        // regular search heights. Check the actual support height too.
        const supportHeights=activeModel.bin.cad?.fineIntake?[.62,.72,.82,.93]:[.82];
        for(const factor of supportHeights)heights.unshift(clamp(pile+FUEL_DIAMETER*factor,bottom,top));
        heights.sort((a,b)=>Math.abs(a-pile-FUEL_DIAMETER*.85)-Math.abs(b-pile-FUEL_DIAMETER*.85));
    }
    const measuredUpperPath=nearby.length>0&&Boolean(activeModel.bin.cad);
    const straightTransfer=activeModel.row.id==='6328'||activeModel.row.id==='1706';
    const landingOffsets=deepTransfer?[0,-.047,-.083,-.121,.044]:nearby.length&&!straightTransfer?
        (measuredUpperPath?[0,-.048,.055,-.092]:[0,-.024,.024]):[0];
    const laneCount=orderedLanes.length,offsetCount=landingOffsets.length;
    const pocketClearance=new Uint8Array((rows+1)*laneCount*offsetCount);
    for(const y of new Set(heights)){
        pocketClearance.fill(0);
        entry.y=y;
        entry[axis]=entryAxis;
        for(const [lane,side] of orderedLanes.entries()){
            entry[across]=side;
            let rise=null;
            if(!free(transfer,entry)){
                if(!measuredUpperPath||y<=transfer.y+.045)continue;
                rise=transfer.clone();
                rise.y=y;
                if(!free(transfer,rise)||!free(rise,entry))continue;
            }
            // Search the reachable interior, including pockets across the
            // opening from a blocked lane or against the far wall.
            for(let row=rows;row>=0;row--){
                point[axis]=clamp(entryAxis-sign*reach*row/rows,min[i]+inset,max[i]-inset);
                for(let attempt=-1;attempt<laneCount;attempt++){
                    if(attempt===lane)continue;
                    const j=attempt<0?lane:attempt;
                    point[across]=orderedLanes[j];
                    const [lo,hi]=hopperHeights(activeModel.bin,point.x,inset,point.z);
                    for(const [k,offset] of landingOffsets.entries()){
                        point.y=y+offset;
                        const key=(row*laneCount+j)*offsetCount+k;
                        if(!pocketClearance[key]){
                            const elevated=nearby.length>0&&point.y>lo+FUEL_DIAMETER*.62;
                            const supported=allowDrop||!elevated||stored.some(({local})=>local.y<point.y-RADIUS&&
                                local.distanceToSquared(point)<(FUEL_DIAMETER+.044)**2);
                            const fits=point.y>=lo&&point.y<=hi&&supported&&free(point,point);
                            pocketClearance[key]=fits?1:2;
                        }
                        if(pocketClearance[key]!==1||!free(entry,point))continue;
                        const seat=deepTransfer&&offset<0;
                        if(seat){
                            const intermediate=entry.clone();
                            const steps=Math.ceil(entry.distanceTo(point)/.024);
                            let clear=true;
                            for(let n=1;n<steps;n++){
                                intermediate.copy(entry).lerp(point,n/steps);
                                if(intermediate.x<edge-inset&&!insideHopper(intermediate)){clear=false;break;}
                            }
                            if(!clear)continue;
                        }
                        return {point:point.clone(),entrance:entry.clone(),rise,seat};
                    }
                }
            }
        }
    }
    return null;
}
function insideHopper(point){
    const {min,max}=activeModel.bin;
    const clearance=RADIUS+.005;
    const [lo,hi]=hopperHeights(activeModel.bin,point.x,clearance,point.z);
    return point.y>=lo&&point.y<=hi&&point.x>=min[0]+clearance&&point.x<=max[0]-clearance&&
        point.z>=min[2]+clearance&&point.z<=max[2]-clearance;
}
function releaseIntoHopper(pickup,velocity){
    const {ball,axis,sign,loft}=pickup;
    if(loft&&pickup.index>=pickup.points.length){
        const spin=up.clone().cross(loft).multiplyScalar(1/RADIUS);
        storeFuel(ball,ball.local,loft,spin);
        return;
    }
    const speed=velocity.clone();
    // The receiving rollers slow the handoff, but retain its lateral motion.
    speed.multiplyScalar(.36).clampLength(0,1.3);
    speed[axis]=clamp(-sign*speed[axis],.43,1.05)*-sign;
    const bin=activeModel.bin;
    const [floor,roof]=hopperHeights(bin,ball.local.x,RADIUS,ball.local.z);
    const incomingClimb=velocity.y*.4;
    const treadLift=stored.some(({local})=>local.y<ball.local.y+RADIUS&&
        local.distanceToSquared(ball.local)<(FUEL_DIAMETER+.045)**2)?.52:0;
    const headroom=Math.max(0,roof-ball.local.y);
    const rise=Math.min(1.36,Math.sqrt(19.62*headroom));
    speed.y=clamp(incomingClimb+(ball.local.y<floor+RADIUS*.8?treadLift:0),-.56,rise);
    // The roller surface can kick fuel slightly to either side depending on
    // where it meets the tread. Model that once at contact, then let it roll.
    const across=axis==='x'?'z':'x';
    const tread=elapsed*43+pickup.mouth[across]*37;
    speed[across]+=clamp((pickup.points.at(-1)[across]-ball.local[across])*2,-.42,.42);
    speed[across]+=Math.sin(tread)*.34;
    const spin=up.clone().cross(speed).multiplyScalar(1/RADIUS);
    storeFuel(ball,ball.local,speed,spin);
}
function moveHopperWalls(){
    const {bin,row,hopperTravel,stowedWall}=activeModel;
    bin.pose=row.id==='6800'?deploy:Math.max(deploy,extend);
    if(bin.net)bin.netPose=hopperNetPose(row.id,bin.pose);
    bin.extension=bin.netPose.extension;
    const extension=hopperTravel*bin.extension;
    bin.max[0]=stowedWall+extension;
    if(Math.abs(extension-activeModel.colliderTravel)<.001)return;
    for(const {collider,x,y,z,hx,hy,hz,stretch} of activeModel.hopperWalls){
        collider.setTranslationWrtParent({x:x+extension*(stretch?.5:1),y,z});
        if(stretch)collider.setHalfExtents({x:hx+extension*.5,y:hy,z:hz});
    }
    activeModel.colliderTravel=extension;
}
// Roller speed only: preserve pickup reach, route clearance, and physical hopper packing.
const INTAKE_ROLLER_SCALE=1.15;
function advanceIntake(pickup,dt){
    const {axis,sign,ball,points}=pickup;
    const goal=INTAKE_ROLLER_SCALE*mechanismSpeeds.intake;
    const roller=detailed()?guideSpeed(pickup,goal,dt):Math.max(.62,goal);
    if(!pickup.returning&&roller<.08){pickup.blocked=(pickup.blocked??0)+dt;return false;}
    if(pickup.returning){
        if(!moveThrough(pickup,pickup.returning,dt,3.4))return false;
        ball.body.setBodyType(R.RigidBodyType.Dynamic,true);
        ball.body.setTranslation(globalPoint(ball.local),true);
        const outward=vec();
        outward[axis]=sign*.48;
        ball.body.setLinvel(outward.applyQuaternion(quat(body)).add(body.linvel()),true);
        ball.collider.setCollisionGroups(FUEL);
        ball.local=null;
        ball.state='floor';
        ball.retryIntakeAt=elapsed+.40;
        return true;
    }
    if(pickup.index<2&&!(pickup.raised&&pickup.index===1)){
        const previous=ball.local.clone(),prior=pickup.index;
        moveThrough(pickup,points.slice(0,2),dt,5.0*roller);
        if(detailed()&&(!hasClearance(previous,ball.local)||captured.some(g=>g!==pickup&&!clearsBall(previous,ball.local,g.ball.local,true)))){
            ball.local.copy(previous);pickup.index=prior;
            pickup.blocked=(pickup.blocked??0)+dt;jamIntake+=dt;guideSpeed(pickup,0,dt,true);
            if(pickup.blocked>.28){pickup.returning=[points[0],pickup.mouth];pickup.index=0;}
        }
        return false;
    }
    const target=points[pickup.index],current=ball.local;
    const probe=current.clone().lerp(target,Math.min(1,dt*3.85*roller/Math.max(1e-6,target.distanceTo(current))));
    function passable(from,to){
        const inHopper=pickup.index>(pickup.stagedTransfer?2:1)||
            (!(pickup.stagedTransfer&&pickup.index===1)&&to.distanceToSquared(target)<1e-9);
        if(pickup.upperRoute&&inHopper&&!insideHopper(to))return false;
        return hasClearance(from,to)&&captured.every(other=>other===pickup||clearsBall(from,to,other.ball.local));
    }
    if(!passable(current,probe)){
        if(insideHopper(current)&&passable(current,current)){
            releaseIntoHopper(pickup,pickup.handoffVelocity);
            return true;
        }
        pickup.blocked=(pickup.blocked??0)+dt;
        if(detailed())guideSpeed(pickup,0,dt,true);
        jamIntake+=dt;
        if(pickup.blocked>.075&&run%5===0){
            const opening=reserveIntake(axis,sign,current,pickup);
            if(opening){
                pickup.index=2;
                pickup.loft=null;
                pickup.upperRoute=false;
                pickup.stagedTransfer=false;
                pickup.seat=opening.seat;
                points.splice(2,points.length-2,...(opening.rise?[opening.rise]:[]),opening.entrance,opening.point);
                pickup.blocked=0;
            }
        }
        if(pickup.blocked>.28){
            pickup.returning=pickup.index<2?[points[0],pickup.mouth]:[points[1],points[0],pickup.mouth];
            pickup.index=0;
        }
        return false;
    }
    pickup.blocked=0;
    const finished=probe.distanceToSquared(target)<1e-9;
    pickup.handoffVelocity.copy(probe).sub(current).multiplyScalar(1/dt);
    current.copy(probe);
    if(finished)pickup.index++;
    // Keep roller contact while climbing into an upper pocket. Once past
    // the lip and climb, the ball settles under the hopper's rigid bodies.
    const pocket=points.at(-1);
    const [floor]=hopperHeights(activeModel.bin,pocket.x,RADIUS,pocket.z);
    const upperPocket=pickup.upperRoute||(activeModel.row.id!=='6328'&&pocket.y>floor+RADIUS);
    // The intake carries fuel clear of the supporting layer before releasing
    // it. The pocket comes from the current ball positions, so its location
    // changes as the pile rolls and settles.
    const lifting=upperPocket&&current.distanceToSquared(pocket)>(RADIUS*.36)**2;
    const {min,max}=activeModel.bin;
    const dimension=axis==='x'?0:2;
    const edge=sign>0?max[dimension]:min[dimension];
    const inletDepth=(edge-current[axis])*sign;
    const targetDepth=(edge-pocket[axis])*sign;
    // Finish the handoff clear of the inlet when the reserved route can
    // carry the ball farther inward. This leaves the lip open for the next ball.
    const clearingLip=inletDepth<Math.min(targetDepth-.008,RADIUS*1.52);
    const followingChute=pickup.seat&&current.distanceToSquared(pocket)>.029**2;
    if(pickup.index<points.length&&(!insideHopper(current)||lifting||clearingLip||followingChute||pickup.loft))return false;
    releaseIntoHopper(pickup,pickup.handoffVelocity);
    return true;
}
// A crowded lower path can still have room above the pile. Try a
// higher exit from the roller only when the entire approach is clear.
function reserveRaisedIntake(touch,lift,axis,sign){
    const bin=activeModel.bin;
    if(!bin.cad||!stored.length||run<activeModel.nextRaisedIntake)return null;
    activeModel.nextRaisedIntake=run+12;
    const across=axis==='x'?'z':'x',widthAxis=axis==='x'?2:0;
    const exits=bin.rollerBed?[[0,.13],[-.078,.13],[.078,.13],[0,.22]]:[[0,.13],[0,.22]];
    for(const [side,rise] of exits){
        const high=lift.clone();
        high[across]=clamp(lift[across]+side,bin.min[widthAxis]+RADIUS+.008,bin.max[widthAxis]-RADIUS-.008);
        const [floor,roof]=hopperHeights(bin,high.x,RADIUS+.01,high.z);
        high.y=Math.min(lift.y+rise,roof-.008);
        if(high.y<floor||high.y<lift.y+(bin.rollerBed?.038:.055))continue;
        if(!hasClearance(touch,high)||captured.some(({ball})=>!clearsBall(touch,high,ball.local)))continue;
        const reservation=reserveIntake(axis,sign,high,undefined,Boolean(bin.rollerBed));
        if(reservation)return {reservation,lift:high};
    }
    return null;
}
// Use the roller's upper exit when the direct, low transfer is crowded.
// Every waypoint fits a whole ball in the measured hopper envelope, and
// the swept sphere must clear the stored and currently incoming fuel.
function upperIntakeRoute(touch,lift,axis,sign){
    if(!stored.length||run<activeModel.nextUpperRoute)return null;
    activeModel.nextUpperRoute=run+16;
    const bin=activeModel.bin,{min,max}=bin;
    const forward=axis==='x'?0:2,side=axis==='x'?2:0;
    const across=axis==='x'?'z':'x';
    const edge=(sign>0?max:min)[forward];
    const radius=RADIUS+.006;
    const free=(a,b)=>hasClearance(a,b)&&captured.every(other=>
        clearsBall(a,b,other.ball.local)&&clearsBall(a,b,other.points.at(-1)));
    const makePoint=(depth,width,level)=>{
        const point=vec();
        point[axis]=edge-sign*depth;
        point[across]=clamp(width,min[side]+radius,max[side]-radius);
        const [floor,roof]=hopperHeights(bin,point.x,radius,point.z);
        point.y=roof+(floor-roof)*level;
        return floor+.006<roof&&insideHopper(point)?point:null;
    };
    const staysInside=(a,b)=>{
        if(!free(a,b))return false;
        const steps=Math.ceil(a.distanceTo(b)/.025),sample=vec();
        for(let n=1;n<steps;n++)if(!insideHopper(sample.copy(a).lerp(b,n/steps)))return false;
        return true;
    };
    const minDepth=radius+.006,maxDepth=max[forward]-min[forward]-radius;
    const exits=[];
    const sideRollers=bin.id==='1114';
    const offsets=sideRollers?[0,-.078,.078,-.15,.15,-.222,.222]:[0,-.078,.078,-.15,.15];
    for(const depth of [minDepth,minDepth+.045,minDepth+.09]){
        if(depth>=maxDepth)continue;
        for(const offset of offsets){
            const point=makePoint(depth,lift[across]+offset,.12);
            if(point&&point.y<=lift.y+(sideRollers?.35:.23)&&free(touch,point))exits.push(point);
        }
    }
    if(!exits.length)return null;
    // A distant shelf can be fed by a brief roller toss. Check the
    // complete arc against the current pile and the measured shell before
    // letting the rigid body carry the momentum through the hopper.
    const toss=(from,to)=>{
        for(const time of [.20,.26,.32]){
            const speed=to.clone().sub(from).multiplyScalar(1/time);
            speed.y+=4.905*time;
            if(speed.lengthSq()>2.75**2)continue;
            const previous=from.clone(),sample=vec();
            let clear=true;
            for(let i=1;i<=12;i++){
                const t=time*i/12;
                sample.copy(from).addScaledVector(speed,t);
                sample.y-=4.905*t*t;
                if(!insideHopper(sample)||!free(previous,sample)){clear=false;break;}
                previous.copy(sample);
            }
            if(clear)return speed;
        }
        return null;
    };
    for(let depth=maxDepth-.012;depth>=minDepth+.07;depth-=.053){
        for(const offset of offsets){
            for(const level of [.1,.36,.59]){
                const target=makePoint(depth,lift[across]+offset,level);
                if(!target||!free(target,target))continue;
                for(const exit of exits){
                    if(depth>.38){
                        const loft=toss(exit,target);
                        if(loft)return {points:[exit],loft};
                        continue;
                    }
                    if(staysInside(exit,target))return {points:[exit,target]};
                    const bend=makePoint((edge-exit[axis])*sign,target[across],.19);
                    if(bend&&staysInside(exit,bend)&&staysInside(bend,target))return {points:[exit,bend,target]};
                }
            }
        }
    }
    return null;
}
function reserveHopperRoute(touch,lift,axis,sign){
    // Search the free volume around a crowded inlet. A clear landing
    // position alone is insufficient if the ball cannot roll to it.
    if(!stored.length||run<activeModel.nextHopperRoute)return null;
    activeModel.nextHopperRoute=run+14;
    const {bin}=activeModel,{min,max}=bin;
    const inset=RADIUS+.005,step=.041;
    const longitudinal=axis==='x'?0:2,lateral=axis==='x'?2:0;
    const across=axis==='x'?'z':'x';
    const near=sign>0?max[longitudinal]-inset:min[longitudinal]+inset;
    const bottom=min[1]+inset,edge=min[lateral]+inset;
    const nx=Math.floor((max[longitudinal]-min[longitudinal]-2*inset)/step)+1;
    const ny=Math.floor((max[1]+bin.flex-inset-bottom)/step)+1;
    const nz=Math.floor((max[lateral]-inset-edge)/step)+1;
    const obstacles=stored.map(({local})=>local);
    for(const {ball,points} of captured)obstacles.push(ball.local,points.at(-1));
    for(const {ball} of arrows)obstacles.push(ball.local);
    const free=(a,b)=>obstacles.every(point=>clearsBall(a,b,point));
    // The roller is full width. Search nearby transfer lanes if the
    // nearest one is pressing directly into the pile.
    const starts=[];
    for(const rise of [0,.048,.091]){
        for(const shift of [0,-.063,.063,-.118,.118]){
            const start=lift.clone();
            start.y+=rise;
            start[across]=clamp(start[across]+shift,min[lateral]+inset,max[lateral]-inset);
            if(free(touch,start)&&(!insideHopper(lift)||insideHopper(start)))starts.push(start);
        }
    }
    if(!starts.length)return null;
    const nodes=new Array(nx*ny*nz),queue=[];
    function node(ix,iy,iz){
        if(ix<0||iy<0||iz<0||ix>=nx||iy>=ny||iz>=nz)return null;
        const key=(ix*ny+iy)*nz+iz;
        if(nodes[key]!==undefined)return nodes[key];
        const p=vec(0,bottom+iy*step,0);
        p[axis]=near-sign*ix*step;
        p[across]=edge+iz*step;
        return nodes[key]=insideHopper(p)&&free(p,p)?{p,ix,iy,iz,parent:null}:null;
    }
    const middle=vec();
    const connects=(a,b)=>insideHopper(middle.copy(a).lerp(b,.5))&&free(a,b);
    for(let ix=0;ix<Math.min(nx,4);ix++)for(let iy=0;iy<ny;iy++)for(let iz=0;iz<nz;iz++){
        const seed=node(ix,iy,iz);
        if(!seed||Math.abs(seed.p[across]-lift[across])>.24||seed.p.y<lift.y-.10||
            seed.p.y>lift.y+.23)continue;
        const start=starts.find(start=>{
            if(!free(start,seed.p))return false;
            // After crossing the lip the guide cannot leave the hopper again.
            let entered=false;
            for(let t=0;t<=1;t+=.125){
                if(insideHopper(middle.copy(start).lerp(seed.p,t)))entered=true;
                else if(entered)return false;
            }
            return true;
        });
        if(!start)continue;
        seed.parent=start;
        seed.depth=1;
        queue.push(seed);
    }
    let best=null,bestScore=-Infinity;
    for(let i=0;i<queue.length;i++){
        const next=queue[i],p=next.p;
        const [floor,roof]=hopperHeights(bin,p.x,inset,p.z);
        const backed=obstacles.some(ball=>ball.y<p.y-.046&&ball.distanceToSquared(p)<(.172)**2);
        const support=p.y-floor<.050||backed;
        const depth=(near-p[axis])*sign;
        if(support&&depth>.052){
            const score=depth*1.2-(roof-p.y)*(bin.id==='1114'?2.8:1.5)-next.depth*.008;
            if(score>bestScore){best=next;bestScore=score;}
        }
        for(const [dx,dy,dz] of hopperRouteSteps){
            const neighbor=node(next.ix+dx,next.iy+dy,next.iz+dz);
            if(!neighbor||neighbor.parent||!connects(p,neighbor.p))continue;
            neighbor.parent=next;
            neighbor.depth=next.depth+1;
            queue.push(neighbor);
        }
    }
    if(!best)return null;
    const path=[];
    let start=best;
    while(start.p){path.push(start.p);start=start.parent;}
    path.reverse();
    const simplified=[path[0]];
    for(let i=1;i<path.length;){
        let last=path.length-1;
        // Keep shell checks along the path when skipping graph vertices.
        const a=simplified.at(-1);
        for(;last>i;last--){
            const b=path[last];
            const steps=Math.ceil(a.distanceTo(b)/.018);
            if(free(a,b)&&Array.from({length:steps-1},(_,k)=>k+1).every(k=>
                insideHopper(middle.copy(a).lerp(b,k/steps))))break;
        }
        simplified.push(path[last]);
        i=last+1;
    }
    return {points:[start,...simplified],stagedTransfer:true};
}
const hopperRouteSteps=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1],
    [-1,1,0],[1,1,0],[-1,-1,0],[1,-1,0],[0,1,-1],[0,1,1],[0,-1,-1],[0,-1,1]];

function intakeFuel(routes){
    if(!routes.length||captured.length>=3)return;
    const rotation=quat(body),inverse=rotation.clone().invert(),center=body.translation();
    const chassisVelocity=body.linvel();
    const approach=vec(chassisVelocity.x,chassisVelocity.y,chassisVelocity.z).applyQuaternion(inverse);
    const moving=Math.hypot(approach.x,approach.z)>.75;
    grid.cells.clear();
    for(const ball of balls)
        if(ball.state==='floor'||ball.state==='flying'&&!(ball.clearance>0))grid.add(ball,ball.body.translation());
    for(const [mouth,roller,transfer] of routes){
        const axis=Math.abs(mouth.x)>=Math.abs(mouth.z)?'x':'z';
        const across=axis==='x'?'z':'x';
        const sign=Math.sign(mouth[axis])||1;
        const span=axis==='x'?activeModel.halfZ:activeModel.halfX;
        const gate=mouth.clone().applyQuaternion(rotation).add(center);
        const candidates=[];
        for(const ball of grid.near(gate.x,gate.z)){
            if(ball.state==='intake'||elapsed<(ball.retryIntakeAt??0))continue;
            const p=ball.body.translation();
            const entry=vec(p.x-center.x,p.y-center.y,p.z-center.z).applyQuaternion(inverse);
            const ahead=(entry[axis]-mouth[axis])*sign;
            const lateral=entry[across]-mouth[across];
            if(ahead<-.10||entry.y<.025||entry.y>.19)continue;
            // Sweep forward along the relative motion; keep the same roller width.
            const reach=RADIUS+.025;
            let contactLateral=lateral;
            if(ahead>reach){
                const v=ball.body.linvel();
                const relative=vec(v.x,v.y,v.z).applyQuaternion(inverse).sub(approach);
                const closing=-relative[axis]*sign;
                const lookahead=STEP*(moving?2.25:1);
                if(closing<=0||ahead-reach>Math.min(closing,5.1)*lookahead)continue;
                contactLateral+=relative[across]*(ahead-reach)/closing;
            }
            if(Math.abs(contactLateral)>span*.82||Math.abs(lateral)>span*.82+.04)continue;
            candidates.push({ball,entry,lateral:contactLateral,distance:Math.abs(ahead)});
        }
        candidates.sort((a,b)=>a.distance-b.distance);
        for(const {ball,entry,lateral} of candidates){
            if(detailed()){
                const vv=ball.body.linvel(),rv=vec(vv.x,vv.y,vv.z).applyQuaternion(inverse).sub(approach);
                const contact=rollerContact({entry,roller,axis,sign,span,velocity:rv,
                    rollerSpeed:mechanismSpeeds.intake,dt:STEP,mass:FUEL_MASS});
                if(!contact.touching)continue;
                if(contact.impulse)ball.body.applyImpulse(vec(contact.impulse.x,contact.impulse.y,contact.impulse.z).applyQuaternion(rotation),true);
                if(!contact.ready)continue;
            }
            const touch=roller.clone(),lift=transfer.clone();
            touch[across]+=lateral*.92;
            lift[across]+=lateral*.83;
            if(activeModel.hopperTravel&&axis==='x'&&sign>0){
                const travel=activeModel.bin.max[0]-activeModel.stowedWall;
                lift.x=Math.min(mouth.x-.10,lift.x+travel*.65);
            }
            if(captured.some(other=>!clearsBall(entry,touch,other.ball.local)||
                !clearsBall(touch,lift,other.ball.local)||(other.returning??other.points).slice(other.index).some(p=>!clearsBall(touch,lift,p))))continue;
            const lane=axis+':'+sign+':'+Math.round(lift[across]/.06);
            if((activeModel.intakeBlocked.get(lane)??0)>run)continue;
            let reservation=reserveIntake(axis,sign,lift),handoff=lift;
            let upperRoute=null;
            if(!reservation){
                if(detailed()){
                    jamIntake+=STEP;
                    activeModel.intakeContact={lift,axis,sign,until:run+26};
                    activeModel.intakeBlocked.set(lane,run+10);
                    continue;
                }
                const raised=reserveRaisedIntake(touch,lift,axis,sign);
                if(raised){
                    reservation=raised.reservation;
                    handoff=raised.lift;
                }else{
                    upperRoute=upperIntakeRoute(touch,lift,axis,sign)??reserveHopperRoute(touch,lift,axis,sign);
                    if(!upperRoute){
                        jamIntake+=STEP;
                        activeModel.intakeContact={lift,axis,sign,until:run+26};
                        activeModel.intakeBlocked.set(lane,run+10);
                        continue;
                    }
                }
            }
            carryFuel(ball,'intake',entry);
            const points=upperRoute?[touch,...upperRoute.points]:
                [touch,handoff,...(reservation.rise?[reservation.rise]:[]),reservation.entrance,reservation.point];
            captured.push({ball,index:0,points,axis,sign,mouth:entry,
                raised:Boolean(upperRoute)||handoff!==lift,seat:reservation?.seat,upperRoute:Boolean(upperRoute),stagedTransfer:upperRoute?.stagedTransfer,loft:upperRoute?.loft,handoffVelocity:vec()});
            sound('pickup');
            if(captured.length>=3)return;
        }
    }
}
function aimedHub(position){
    if(match)return hubTarget(position,matchSetup.side);
    // Keep the lock near midfield until the robot crosses to the other side.
    if(Math.abs(position.x)>.40)activeModel.hubSide=Math.sign(position.x);
    return hubTarget(position,activeModel.hubSide??-1);
}
function hubShotTarget(position,channel,direction){
    const target=vec(...aimedHub(position).opening);
    if(channel.pivot)return target;
    const {channels}=activeModel;
    const center=channels[0].points.at(-1).clone().lerp(channels.at(-1).points.at(-1),.5);
    const muzzleOffset=channel.points.at(-1).clone().sub(center).applyQuaternion(quat(body));
    const lateral=vec(-direction.z,0,direction.x).normalize();
    return target.addScaledVector(lateral,clamp(muzzleOffset.dot(lateral),-.28,.28));
}
function shooterRoute(channel,hoodRotation){
    const {points,pivot,yaw}=channel;
    if(!pivot&&!hoodRotation)return points;
    return points.map((point,index)=>{
        // The hopper and vertical transfer are fixed to the chassis.
        if(index<2)return point;
        const next=point.clone();
        if(hoodRotation&&index>=points.length-2){
            next.sub(robot.hoodOrigin).applyQuaternion(hoodRotation).add(robot.hoodOrigin);
        }
        return pivot?next.sub(pivot).applyAxisAngle(up,yaw).add(pivot):next;
    });
}
function feederClearance(from,to,selected){
    // Foam resting against foam can compress slightly under the rollers.
    // Reject a path that overlaps the waiting pile beyond this allowance.
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
    const l=dx*dx+dy*dy+dz*dz,tolerance=FUEL_DIAMETER-(detailed()?.006:.009);
    const clear=other=>{
        if(other===selected)return true;
        const x=other.local.x-from.x,y=other.local.y-from.y,z=other.local.z-from.z;
        const t=l?clamp((x*dx+y*dy+z*dz)/l,0,1):0;
        if(t===0)return true;
        return (x-t*dx)**2+(y-t*dy)**2+(z-t*dz)**2>=tolerance*tolerance;
    };
    return stored.every(clear)&&arrows.every(({ball})=>clear(ball));
}
function feederPocket(channel,ball){
    const bin=activeModel.bin,{min,max}=bin;
    const lane=channel.points[0],approach=ball.local;
    const radius=RADIUS+.002;
    const clip=(n,a,b)=>clamp(n,a+radius,b-radius);
    // Match the bowl to the intake side of each CAD transfer nipple.
    // Allow a ball to roll straight into the closest mouth, not across an
    // imaginary horizontal plane outside the physical hopper.
    const target=vec(clip(lane.x,min[0],max[0]),approach.y,clip(lane.z,min[2],max[2]));
    const projected=(x,z)=>{
        const [floor,roof]=hopperHeights(bin,x,radius,z);
        if(floor>roof)return null;
        return vec(x,clamp(lane.y,floor+.001,Math.max(floor+.001,roof)),z);
    };
    const start=projected(target.x,target.z);
    if(!start)return null;
    const way=[];
    const n=Math.max(1,Math.ceil(approach.distanceTo(start)/.045));
    let previous=approach;
    for(let k=1;k<=n;k++){
        const t=k/n,x=approach.x+(start.x-approach.x)*t,z=approach.z+(start.z-approach.z)*t;
        const next=projected(x,z);
        if(!next)return null;
        const [floor,roof]=hopperHeights(bin,x,radius,z);
        next.y=clamp(approach.y+(start.y-approach.y)*t,floor,roof);
        if(!feederClearance(previous,next,ball))return null;
        way.push(next);previous=next;
    }
    // Existing CAD-guided lower transfer cannot be reached if another
    // ball is occupying the passage.
    return feederClearance(previous,lane,ball)?way:null;
}
function exposedFeederPocket(channel,ball){
    const bin=activeModel.bin,{min,max}=bin,p=ball.local;
    // The ball on an exposed roller row can leave that row before it is
    // funneled sideways into a chute. Keep its lateral offset until the lip.
    const sign=channel.points[1].x>(min[0]+max[0])/2?1:-1;
    const boundary=sign>0?max[0]:min[0],radius=RADIUS+.003;
    const target=vec(boundary,p.y,p.z);
    if(!feederClearance(p,target,ball))return null;
    const lipX=boundary-sign*radius;
    const route=[];
    const steps=Math.max(1,Math.ceil(Math.abs(lipX-p.x)/.049));
    let from=p;
    for(let i=1;i<=steps;i++){
        const x=p.x+(lipX-p.x)*i/steps;
        const [floor,roof]=hopperHeights(bin,x,radius,p.z);
        if(floor>roof)return null;
        const point=vec(x,clamp(p.y,floor,roof),p.z);
        if(!feederClearance(from,point,ball))return null;
        route.push(point);from=point;
    }
    route.push(vec(boundary,from.y,p.z));
    return route;
}
function advanceShotGuide(guide,points,dt,speed){
    // Keep progress in the physical segment so the fuel follows a moving
    // turret or hood instead of chasing an opening across its sidewall.
    let budget=dt*speed;
    while(guide.index<points.length){
        const a=points[guide.index-1],b=points[guide.index];
        const span=Math.max(1e-7,a.distanceTo(b));
        const t=guide.segmentProgress??0,left=span*(1-t);
        if(budget<left){
            guide.segmentProgress=t+budget/span;
            guide.ball.local.copy(a).lerp(b,guide.segmentProgress);
            return false;
        }
        guide.ball.local.copy(b);guide.index++;guide.segmentProgress=0;budget-=left;
    }
    return true;
}
function feed(dt,cmd){
    const turreted=activeModel.shooter.type.includes('turret');
    const hoodRotation=robot.row.id===activeModel.row.id?robot.hoodRotation(spin):null;
    if(turreted){
        const p=body.translation(),rotation=quat(body),inverse=rotation.clone().invert();
        const pass=cmd.pass&&!cmd.shoot;
        const flight=activeModel.shooter.flight;
        const target=vec(...aimedHub(p).opening);
        if(pass)target.set((activeModel.hubSide??-1)*(HUB_X+1.72),RADIUS,(Math.sign(p.z)||1)*clamp(Math.abs(p.z),1.91,2.60));
        const v=body.linvel(),omega=body.angvel();
        for(const channel of activeModel.channels){
            const {yaw}=channel;
            const muzzleOffset=shooterRoute(channel,hoodRotation).at(-1).clone().applyQuaternion(rotation);
            const motion=vec(omega.x,omega.y,omega.z).cross(muzzleOffset).add(v);
            const direction=mode==='field'?target.clone().sub(p).sub(muzzleOffset)
                .addScaledVector(motion,-flight*(pass?.36:1)):vec(-1,0,0);
            direction.y=0;
            if(direction.lengthSq()<.04)continue;
            direction.applyQuaternion(inverse);
            const wanted=Math.atan2(direction.z,-direction.x)-Math.atan2(channel.forward.z,-channel.forward.x);
            channel.yaw=wrap(yaw+clamp(wrap(wanted-yaw),-8.2*dt,8.2*dt));
        }
        aim=activeModel.channels[0].yaw;
    }
    if(cmd.intake&&!stowOverride)hopper=true;
    // Finish conveying an accepted ball before the moving gate starts closing.
    const {stowedBin,hopperTravel}=activeModel;
    const requiresClearance=({local:p})=>{
        const [floor,roof]=hopperHeights(stowedBin,p.x,RADIUS+.001,p.z);
        return p.x+RADIUS+.012>stowedBin.max[0]||p.y<floor||p.y>roof;
    };
    const holdsExtension=!hopper&&hopperTravel>0&&
        (stored.some(requiresClearance)||arrows.some(({ball})=>requiresClearance(ball)));
    const open=Number(hopper||captured.length>0||holdsExtension);
    const dual=activeModel.row.id==='5000';
    deploy=response(open*Number(!dual||intakeSide!==2),deploy,5.4,dt);
    secondaryDeploy=response(open*Number(dual&&intakeSide!==1),secondaryDeploy,5.4,dt);
    extend=response(open,extend,6.3,dt);
    if(activeModel.hopperTravel)moveHopperWalls();
    const firing=Boolean(cmd.shoot||cmd.pass),downpour=activeModel.row.id==='6800';
    // Chassis-aimed launchers need a settled chassis for a field shot.
    const velocity=body.linvel();
    const canRelease=firing&&(cmd.pass||turreted||mode!=='field'||
        (Math.hypot(velocity.x,velocity.z)<.85&&Math.abs(body.angvel().y)<.8));
    const reactionLoad=guides=>guides.reduce((sum,{ball})=>{
        const r=ball.foamReaction;return sum+(r?Math.hypot(r.x,r.y,r.z):0);
    },0)/35;
    const intakeBlocked=activeModel.intakeContact&&run<activeModel.intakeContact.until;
    const intakeLoad=Math.min(1.5,.025+captured.length*.065+reactionLoad(captured)+(intakeBlocked?.68:0)+(captured.some(g=>g.blocked>.075)?.25:0));
    const feedLoad=Math.min(1.5,.025+arrows.length*.055+reactionLoad(arrows)+(arrows.some(a=>a.stalled)?.70:0));
    mechanismSpeeds=mechanismPhysics.step({dt,intake:Boolean(cmd.intake||captured.length),
        feed:firing,shoot:firing,intakeLoad,feedLoad,shootLoad:arrows.length*.015,downpour,detailed:detailed()});
    spin=mechanismSpeeds.shoot;
    lastFire-=dt;
    if(downpour)activeModel.shotCooldown=Math.max(0,activeModel.shotCooldown-dt);
    for(const t of robot.tracks){
        if(t.mode!=='spin')continue;
        const name=t.node.name;
        if(t.prop!=='quaternion')continue;
        const roll=/intake|kicker/i.test(name);
        const rollerDeploy=dual&&/small/i.test(name)?secondaryDeploy:deploy;
        const force=roll?mechanismSpeeds.intake*Number(rollerDeploy>.35):/flywheel/i.test(name)?spin:mechanismSpeeds.feed;
        if(force&&(!dual||!/intake/i.test(name)||(/small/i.test(name)?secondaryDeploy:deploy)>.55)){
            const speed=/flywheel/i.test(name)?106:roll?33*INTAKE_ROLLER_SCALE:17;
            clocks[name]=((clocks[name]||0)+dt*force*speed)%(Math.PI*2);
        }
    }
    if(cmd.intake&&mechanismSpeeds.intake>.12&&(detailed()||run%2===0||Math.hypot(velocity.x,velocity.z)>.75))intakeFuel(currentIntakes());
    for(let i=captured.length-1;i>=0;i--){
        if(advanceIntake(captured[i],dt))captured.splice(i,1);
    }

    const shooter=activeModel.shooter;
    // The bank bounds the aggregate rate across physical lanes and lets
    // a wide drum discharge several fuel in the same physics tick.
    releaseCredit=canRelease&&spin>.72&&mechanismSpeeds.feed>.12?Math.min(turreted||downpour?1+shooter.bps*dt:4,releaseCredit+shooter.bps*dt):0;
    const laneCount=activeModel.channels.length;
    const {laneOrder}=activeModel;
    let cursor=nextLane%laneCount;
    let lane=laneOrder[cursor];
    const laneClear=index=>{
        const entrance=activeModel.channels[index].points[0];
        return arrows.every(arrow=>!arrow.approach&&arrow.index>=1&&
            arrow.ball.local.distanceToSquared(entrance)>=clearanceSquared);
    };
    for(let i=0;i<laneCount&&!laneClear(lane);i++){
        cursor=(cursor+1)%laneCount;
        lane=laneOrder[cursor];
    }
    const feederClear=arrows.length<(turreted?6:4)&&laneClear(lane);
    if(canRelease&&spin>.84&&stored.length&&lastFire<=0&&feederClear){
        const channel=activeModel.channels[lane];
        const inlet=channel.points[0];
        const ordered=stored.slice().sort((a,b)=>
            a.local.distanceToSquared(inlet)-b.local.distanceToSquared(inlet)+.20*(a.local.y-b.local.y));
        let candidate=null;
        for(const ball of ordered){
            const approach=feederPocket(channel,ball);
            if(approach){candidate={ball,approach};break;}
        }
        if(!candidate){
            for(const ball of ordered){
                const approach=exposedFeederPocket(channel,ball);
                if(approach){candidate={ball,approach};break;}
            }
        }
        if(!candidate)jamFeed+=dt;
        if(candidate){
            const {ball,approach}=candidate,entry=approach.at(-1);
            lastFire=1/shooter.bps;
            nextLane=cursor+1;
            stored.splice(stored.indexOf(ball),1);
            activeModel.hopperWorld.remove(ball,stored.length===0);
            ball.state='feeding';
            arrows.push({ball,index:1,lane,entry,approach,approachIndex:0,segmentProgress:0,
                feedSpeed:.88+.24*((Math.imul(shots+lane+3,0x45d9f3b)>>>12)&255)/255});
        }
    }
    if(verify)peakParallel=Math.max(peakParallel,arrows.length);
    const currentHood=hoodRotation?robot.hoodRotation(spin):null;
    const ready=[];
    const guideClear=(point,index,from=point)=>arrows.slice(0,index).every(({ball})=>
        clearsBall(from,point,ball.local,true));
    for(let i=0;i<arrows.length;i++){
        const a=arrows[i],ball=a.ball;
        const channel=activeModel.channels[a.lane];
        const feedFactor=detailed()?guideSpeed(a,mechanismSpeeds.feed,dt):Math.max(.65,mechanismSpeeds.feed);
        a.stalled=false;
        const {pivot,yaw,forward}=channel;
        if(a.approach){
            const g={ball,index:a.approachIndex};
            const previous=ball.local.clone();
            const arrived=canRelease&&moveThrough(g,a.approach,dt,3.7*a.feedSpeed*feedFactor);
            if(!guideClear(ball.local,i,previous)){ball.local.copy(previous);a.stalled=true;jamFeed+=dt;if(detailed())guideSpeed(a,0,dt,true);continue;}
            a.approachIndex=g.index;
            if(arrived)a.approach=null;
            if(!arrived)continue;
        }
        const points=[a.entry,...shooterRoute(channel,currentHood)];
        const throat=points.at(-2),opening=points.at(-1);
        // Rebuild the fuel center from its position in the bore every tick.
        // The whole segment moves with the turret and hood between ticks.
        if(a.index===points.length-1)setBoreProgress(a,throat,opening,0);
        if(!canRelease||spin<.72){
            if(a.index===points.length-1)setBoreProgress(a,throat,opening,-dt*2.1);
            continue;
        }
        const liftSpeed=turreted?4.5:downpour?6.2+spin:7.9;
        if(a.index<points.length-1){
            const previous=ball.local.clone(),index=a.index,progress=a.segmentProgress;
            const atThroat=advanceShotGuide(a,points.slice(0,-1),dt,liftSpeed*a.feedSpeed*feedFactor);
            if(!guideClear(ball.local,i,previous)){
                ball.local.copy(previous);a.index=index;a.segmentProgress=progress;a.stalled=true;jamFeed+=dt;if(detailed())guideSpeed(a,0,dt,true);
                continue;
            }
            if(!atThroat)continue;
        }
        if(turreted&&releaseCredit<1-1e-6)continue;
        const muzzle=globalPoint(points.at(-1));
        const pass=cmd.pass&&!cmd.shoot;
        const direction=forward.clone();
        if(pivot)direction.applyAxisAngle(up,yaw);
        direction.applyQuaternion(quat(body));
        direction.y=0;
        direction.normalize();
        const passTarget=vec((activeModel.hubSide??-1)*(HUB_X+1.72),RADIUS,(Math.sign(muzzle.z)||1)*clamp(Math.abs(muzzle.z),1.91,2.60));
        const passRange=mode==='field'?clamp(passTarget.distanceTo(muzzle),2.8,9):6.5;
        const chassis=body.translation();
        const rotation=body.angvel();
        const motion=vec(rotation.x,rotation.y,rotation.z)
            .cross(muzzle.clone().sub(chassis)).add(body.linvel());
        const target=hubShotTarget(chassis,activeModel.channels[a.lane],direction);
        const hubDelta=target.clone().sub(muzzle);
        hubDelta.y=0;
        const hubShot=mode==='field'&&!pass;
        if(hubShot&&hubDelta.length()<1)continue;
        const intercept=hubDelta.clone().addScaledVector(motion,-shooter.flight);
        intercept.y=0;
        if(hubShot&&direction.dot(intercept.clone().normalize())<Math.cos(pivot?.10:.075)){
            setBoreProgress(a,throat,opening,-dt*2.1);
            continue;
        }
        const progress=a.boreProgress??0;
        const released=setBoreProgress(a,throat,opening,dt*(pivot?5.6:7.2));
        if(!guideClear(ball.local,i)){
            a.boreProgress=progress;setBoreProgress(a,throat,opening,0);
            continue;
        }
        if(!released)continue;
        const variation=downpour?downpourShotVariation(shots,a.lane):null;
        if(hubShot&&variation){
            target.addScaledVector(vec(-direction.z,0,direction.x),variation.lateral);
            target.y+=variation.height;
        }
        const flight=Math.max(shooter.flight,Math.sqrt(2*Math.max(0,target.y-muzzle.y)/9.81)+.15)+(variation?.flight??0);
        const v=hubShot?hubLaunchVelocity(muzzle,target,flight):shotVelocity(muzzle,direction,motion,spin,{
            pass,range:pass?passRange:5,height:pass?RADIUS:muzzle.y,
            seed:Math.imul(Number(activeModel.row.id),1597334677)^Math.imul(shots+1,3812015801),
            flight:shooter.flight
        });
        if(!hubShot&&variation){
            v.x-=direction.z*variation.lateral*1.6;
            v.z+=direction.x*variation.lateral*1.6;
            v.y+=variation.height*5;
        }
        if(detailed()){
            const speedFactor=clamp(spin,.84,1.015);
            for(const k of ['x','y','z'])v[k]=motion[k]+(v[k]-motion[k])*speedFactor;
        }
        if(turreted){
            ejectFuel(a,muzzle,direction,motion,v,pass);
            releaseCredit=Math.max(0,releaseCredit-1);
            arrows.splice(i--,1);
        }else ready.push({guide:a,muzzle,direction,motion,v,pass,variation});
    }
    if(turreted)return;
    const released=[];
    for(const shot of ready){
        const {guide,muzzle,direction,motion,v,pass,variation}=shot;
        if(downpour&&activeModel.shotCooldown>0)break;
        if(releaseCredit<1-1e-6)break;
        if(released.some(point=>point.distanceToSquared(muzzle)<clearanceSquared))continue;
        // Follow the feed immediately when its opening clears. Staggered
        // delivery and simultaneous exits both arise from the actual guides.
        if(activeModel.channels.some(({lastBall})=>{
            if(lastBall?.state!=='flying')return false;
            const p=lastBall.body.translation();
            if(muzzle.distanceToSquared(p)>1)return false;
            // Keep a small clearance even if the following shot closes
            // the gap after leaving the mechanism.
            const before=muzzle.clone().sub(p);
            const after=before.clone().addScaledVector(vec(v.x,v.y,v.z).sub(lastBall.body.linvel()),.24);
            return !clearsBall(before,after,zero)||before.lengthSq()<(FUEL_DIAMETER+.019)**2;
        }))continue;
        ejectFuel(guide,muzzle,direction,motion,v,pass);
        if(variation)activeModel.shotCooldown=variation.timing/shooter.bps;
        activeModel.channels[guide.lane].lastBall=guide.ball;
        released.push(muzzle);
        releaseCredit=Math.max(0,releaseCredit-1);
        arrows.splice(arrows.indexOf(guide),1);
    }
}
function ejectFuel(guide,muzzle,direction,motion,v,pass){
    const {ball,lane}=guide;
    ball.lastLane=lane;
    if(verify){
        const relative=vec(v.x,v.y,v.z).sub(motion);relative.y=0;
        testExits.push({lane,error:localPoint(muzzle).distanceTo(ball.local),
            forward:direction.dot(relative.normalize()),time:elapsed,muzzle:muzzle.toArray()});
        lastLaunch={lane,position:muzzle.toArray(),direction:direction.toArray(),pass,velocity:v};
    }
    ball.body.setBodyType(R.RigidBodyType.Dynamic,true);
    ball.body.setTranslation(muzzle,true);
    ball.local=null;
    ball.body.setLinvel(v,true);
    ball.body.setAngvel({x:-v.z*11,y:.6,z:v.x*11},true);
    ball.collider.setCollisionGroups(EXIT_FUEL);
    ball.clearance=.07;
    ball.state='flying';shots++;mechanismPhysics.shot();sound('shot');
}
function setBoreProgress(guide,throat,opening,distance){
    const length=throat.distanceTo(opening);
    guide.boreProgress=clamp((guide.boreProgress??0)+distance/length,0,1);
    guide.ball.local.copy(throat).lerp(opening,guide.boreProgress);
    return guide.boreProgress===1;
}
function hubLaunchVelocity(muzzle,target,flight){
    const steps=Math.round(flight/STEP);
    const damping=1/(1+.19*STEP);
    const series=damping*(1-damping**steps)/(1-damping);
    const travel=series*STEP;
    const drop=9.81*STEP*STEP*damping*(steps-series)/(1-damping);
    return {x:(target.x-muzzle.x)/travel,y:(target.y-muzzle.y+drop)/travel,z:(target.z-muzzle.z)/travel};
}
function botLaunch(ball,b){
    const start={x:b.x,y:.83,z:b.z};
    ball.body.setBodyType(R.RigidBodyType.Dynamic,true);
    ball.body.setTranslation(start,true);ball.body.setLinearDamping(.19);
    ball.body.setLinvel(hubLaunchVelocity(start,{x:HUB_X*b.team,y:1.83,z:0},.91),true);
    ball.clearance=.12;ball.state='flying';
}
function liftRobot(){
    if(!match||!['tower','bots'].includes(matchSetup.session))return false;
    if(climbing)return true;
    const side=matchSetup.side,p=body.translation(),v=body.linvel();
    const near=Math.abs(p.x-side*7.21)<1.02&&Math.abs(p.z+side*.289)<.85;
    const hold=climbHeld||buttons.has('KeyH')||navigator.getGamepads?.()[0]?.buttons[9]?.pressed;
    if(!lift&&match.snapshot().clock<=30&&near&&hold&&Math.hypot(v.x,v.z)<.7){
        body.setBodyType(R.RigidBodyType.KinematicPositionBased,true);
        body.setLinvel({x:0,y:0,z:0},true);
    }else if(!lift)return false;
    if(!hold){
        if(lift>=1){climbing=true;return true;}
        lift=0;body.setBodyType(R.RigidBodyType.Dynamic,true);return false;
    }
    lift=Math.min(3,lift+STEP*1.05);
    body.setNextKinematicTranslation({x:p.x,y:lift*.51,z:p.z});
    match.climb(lift);
    climbing=lift===3;
    return true;
}
function tick(cmd){
    if(match&&!match.playable)return;
    const physicsStarted=performance.now();
    // In solo practice, shooting from outside your alliance zone acts as a pass.
    if(match&&cmd.shoot&&outsideMatchZone(body.translation().x))cmd={...cmd,shoot:false,pass:true};
    releaseOutpost();
    if(squad.bots.length)squad.step(match.seconds,STEP,balls,botLaunch,body.translation());
    if(!liftRobot())drive(cmd,STEP);
    else cmd={x:0,z:0,turn:0,intake:false,shoot:false,pass:false};
    feed(STEP,cmd);
    if(mode==='field'){
        for(const ball of balls){
            if(ball.state==='flying'){
                const p=ball.body.translation();
                if(p.y>=HUB_LIP)ball.preHub=p;
            }
            if(ball.state!=='hub')continue;
            ball.hubTime+=STEP;
            const {done,velocity,...point}=hubChute(ball.hub,ball.hubLane,ball.hubTime,RADIUS);
            if(!done){ball.body.setNextKinematicTranslation(point);continue;}
            ball.body.setBodyType(R.RigidBodyType.Dynamic,true);
            ball.body.setTranslation(point,true);
            ball.body.setLinvel(velocity,true);
            ball.collider.setCollisionGroups(FUEL);
            ball.state='flying';ball.clearance=.12;
        }
    }
    world.step();
    const v=body.linvel();
    const rotation=quat(body).invert();
    const angular=body.angvel();
    const rotating=vec(angular.x,angular.y,angular.z).applyQuaternion(rotation).y;
    if(stored.length||activeModel.bin.flex>0){
        const previous=activeModel.hopperVelocity;
        const force=vec((previous.x-v.x)*65,-9.81+clamp((previous.y-v.y)*46,-7,7),(previous.z-v.z)*65)
            .clampLength(0,22).applyQuaternion(rotation);
        const turnAcceleration=clamp((rotating-activeModel.hopperYaw)/STEP,-26,26);
        let roller=null;
        if(cmd.shoot||cmd.pass){
            const {min,max}=activeModel.bin;
            const lane=activeModel.channels[activeModel.laneOrder[nextLane%activeModel.channels.length]];
            const inlet=lane.points[activeModel.row.id==='5000'?0:1];
            const sign=Math.sign(inlet.x-(min[0]+max[0])/2);
            // Icarus feeds a single forward throat. Asura's two throats
            // need a gentle cross-bed nudge into the currently open lane.
            roller=vec(sign*(activeModel.row.id==='9072'?2.7:1.1),0,
                activeModel.row.id==='9072'?Math.sign(inlet.z)*.72+.38*Math.sin(elapsed*14):
                activeModel.row.id==='5000'?.33*Math.sin(elapsed*13):0);
        }else if(cmd.intake){
            roller=activeModel.row.id==='5000'?vec(0,0,deploy-secondaryDeploy).multiplyScalar(.6):
                activeModel.bin.cad?vec(captured.length?-3.6:-2.2,0,.55*Math.sin(elapsed*17)):
                vec(captured.length?-1.35:-.6,0,0);
        }
        const contact=activeModel.intakeContact;
        const blocked=cmd.intake&&!cmd.shoot&&!cmd.pass&&contact&&run<contact.until?contact:null;
        if(roller)roller.multiplyScalar(cmd.shoot||cmd.pass?mechanismSpeeds.feed:mechanismSpeeds.intake);
        activeModel.hopperWorld.step(stored,force,rotating,turnAcceleration,roller,captured,arrows,blocked,elapsed);
    }
    activeModel.hopperVelocity.set(v.x,v.y,v.z);
    activeModel.hopperYaw=rotating;

    for(const b of balls){
        if(mode==='field'&&b.preHub&&b.state==='flying'){
            const entry=hubEntry(b.preHub,b.body.translation(),RADIUS);
            b.preHub=null;
            if(entry){
                if(squad.bots.length&&entry.side!==matchSetup.side)enemy++;
                if(match&&!match.enterHub(entry.side)&&entry.side===matchSetup.side)coach.closedHub();
                b.hub=entry;b.hubLane=hubLane++;b.hubTime=0;b.state='hub';
                b.collider.setCollisionGroups(0);
                b.body.setBodyType(R.RigidBodyType.KinematicPositionBased,true);
                b.body.setTranslation(entry,true);
                continue;
            }
        }
        if(b.state!=='flying')continue;
        if(b.clearance>0){
            b.clearance-=STEP;
            if(b.clearance<=0)b.collider.setCollisionGroups(FUEL);
        }
        const p=b.body.translation();
        if(b.state==='flying'&&p.y<=RADIUS+.025&&b.body.linvel().y<.4)b.state='floor';
    }
    coach?.sample(match.seconds+STEP,body,match.points,stored.length);
    if(runRecord&&match?.playable)runRecord.capture(match.seconds,body,match.points,stored.length);
    elapsed+=STEP;
    run++;
    physicsTime+=(performance.now()-physicsStarted-physicsTime)*.025;
}

let ticket=0;
async function selectRobot(row) {
    const request=++ticket;
    loading=true;
    status.textContent='Loading '+row.id+' · '+row.name+'…';
    try{
        let next;
        try{next=lite?liteRobot(row):await loadRobot(row);}
        catch(error){
            if(ticket!==request)return;
            console.warn('Using the lightweight robot view',error);
            showLiteView();
            next=liteRobot(row);
        }
        if(ticket!==request){disposeRobot(next);return;}
        if(robot){scene.remove(robot.wrapper);disposeRobot(robot);}
        robot=next;scene.add(robot.wrapper);
        setup(row);resetRound();
        loading=false;status.textContent='';
        $('active-robot').textContent=row.id+' · '+row.name;
        window.fieldLab.ready=true;
    }catch(e){
        console.error(e);
        if(ticket===request)status.textContent='Could not load robot '+row.id+'. Try another.';
    }
}
$('reset').onclick=replayRound;
const focus=vec(),camAt=vec(),focusGoal=vec(),lookGoal=vec(),cameraGoal=vec(),camOffset=vec(),ahead=vec();
const shadowAxis=vec(),shadowRight=vec(),shadowUp=vec(),shadowAnchor=vec();
const priorPosition=vec(),priorRotation=new T.Quaternion(),nextRotation=new T.Quaternion();
let visualBody=null,accum=0,last=performance.now(),report=0,frameMean=16;
document.addEventListener("visibilitychange",()=>{last=performance.now();resetTiming();});
function capturePose(){
    if(!body)return;
    const p=body.translation(),q=body.rotation();
    visualBody=body;priorPosition.set(p.x,p.y,p.z);priorRotation.set(q.x,q.y,q.z,q.w);
}
function sampledPose(alpha,out,orientation){
    if(visualBody!==body)capturePose();
    const p=body.translation(),q=body.rotation();
    out.set(p.x,p.y,p.z).lerp(priorPosition,1-alpha);
    nextRotation.set(q.x,q.y,q.z,q.w);
    orientation.copy(priorRotation).slerp(nextRotation,alpha);
}
const inspection={ready:false,snapshot:()=>({renderedFrames,shots,elapsed,mode,intakeSide,secondaryDeploy,team:activeModel?.row.id,arena:currentMap,loaded:stored.length,inFlight:balls.filter(b=>b.state==='flying').length,intaking:captured.length,deploy,hopper,extend,spin,pixels,view:lite?'lite':'3d',sceneMeshes:renderer?.info.render.calls??0,tracks:robot?.tracks.length,physicsSteps:run,physicsProfile,selectedPhysics,physicsTime,
    position:body?.translation(),velocity:body?.linvel(),quality,resolution:renderSize(),batchedDraws:robot?.batchedDraws??0,match:match?.snapshot()??null})};
window.fieldLab=inspection;
if(!renderer)showLiteView();
renderer?.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    showLiteView();
});
initOffline();
const verify=query.has('verify');
const manualPhysics=verify&&query.has('manual');
let lastLaunch=null,peakParallel=0;
const testExits=[];
if(verify){
    inspection.advanceMatch=dt=>{match?.advance(dt);updateMatchHud();return match?.snapshot();};
    inspection.poseSample=(cmd)=>{
        const p=vec(),q=new T.Quaternion();
        capturePose();tick(cmd);
        return [0,.5,1].map(f=>{sampledPose(f,p,q);return p.toArray();});
    };
    inspection.cameraPose=()=>({free:freeCamera.active,position:camera.position.toArray(),
        rotation:camera.quaternion.toArray(),map:lite&&freeCamera.map?{...freeCamera.map}:null});
    inspection.reset=()=>setup(activeModel.row);
    inspection.physics=()=>({profile:physicsProfile,selectedPhysics,jamIntake,jamFeed,physicsTime,motors:mechanismPhysics.status(),compression:stored.map(b=>b.foamCompression??0)});
    inspection.input=control;
    inspection.trimmed=()=>robot.trimmedTriangles;
    inspection.mechanismPose=()=>{
        robot.apply({deploy,secondaryDeploy,hopper:extend,netFabric:activeModel.bin.fabric,
            aim,aims:activeModel.channels.map(channel=>channel.yaw),spin,clock:clocks});
        return Object.fromEntries(robot.tracks.filter(t=>t.mode==='hopper'||t.mode==='hood')
            .map(t=>[t.mode,t.node[t.prop].toArray()]));
    };
    inspection.downpourIntakeMaxX=()=>{
        if(robot.row.id!=='6800')return null;
        inspection.mechanismPose();
        robot.wrapper.updateWorldMatrix(true,true);
        const inv=robot.wrapper.matrixWorld.clone().invert(), transform=new T.Matrix4();
        const point=vec();
        const rig=robot.tracks.find(t=>t.mode==='deploy').node;
        let front=-Infinity;
        rig.traverse(o=>{
            if(!o.isMesh)return;
            const position=o.geometry.attributes.position;
            transform.multiplyMatrices(inv,o.matrixWorld);
            for(let i=0;i<position.count;i++){
                point.fromBufferAttribute(position,i).applyMatrix4(transform);
                front=Math.max(front,point.x);
            }
        });
        return front;
    };
    inspection.rollerTracks=()=>robot.tracks.filter(t=>t.axis).map(t=>t.node.name);
    inspection.setMode=setMode;
    inspection.fuelCount=()=>({total:balls.length,staged:balls.filter(ball=>ball.staged).length});
    inspection.trenchClearance=()=>({robot:activeModel.clearance,field:TRENCH_CLEARANCE});
    inspection.fieldReady=()=>lite?mode==='field'&&Boolean(arena):fieldArt?.name==='FortFRC REBUILT field';
    inspection.cameraOcclusion=()=>{
        const fade=fieldArt?.userData.fadeOccluders;
        return fade?{
            trench:fade(vec(2,.66,3.2),vec(5,.66,3.2),1),
            station:fade(vec(9.2,1.2,3.02),vec(7.5,1.2,3.02),1),
            clear:fade(vec(0,3,0),vec(0,.3,0),1)
        }:null;
    };
    inspection.shooter=id=>shooterProfile(id);
    inspection.turrets=()=>({aim,pivots:robot.turretPivots.map(x=>x.toArray()),lastLaunch});
    inspection.heading=radians=>{
        const heading=new T.Quaternion().setFromAxisAngle(up,radians);
        body.setRotation(heading,true);
    };
    inspection.burst=(id,heading=0,passing=false,position)=>{
        const original=activeModel.row;
        setup(roster.find(row=>row.id===id));
        if(position)inspection.place(...position);
        inspection.heading(heading);
        lastLaunch=null;testExits.length=0;
        const {bps,muzzles}=activeModel.shooter;
        const count=Math.min(activeModel.testFuel.length,Math.ceil(bps));
        for(let i=0;i<count;i++)storeFuel(balls[i],activeModel.testFuel[i]);
        for(let i=0;i<(position?490:370);i++)tick({x:0,z:0,turn:0,intake:false,shoot:!passing,pass:passing});
        const lanes=[...new Set(balls.slice(0,count).map(b=>b.lastLane).filter(Number.isInteger))].sort();
        const result={shots,lanes,expected:muzzles.length,aim,lastLaunch,exits:testExits.slice(),hubEntries:hubLane};
        setup(original);
        return result;
    };
    inspection.loadInspection=()=>{
        const {min,max}=activeModel.bin;
        const radius=detailed()?RADIUS-.0045:RADIUS;
        const outside=stored.filter(({local:p})=>{
            const [floor,roof]=hopperHeights(activeModel.bin,p.x,radius-.001,p.z);
            return p.y<floor||p.y>roof||p.x-radius<min[0]-.001||p.x+radius>max[0]+.001||
                p.z-radius<min[2]-.001||p.z+radius>max[2]+.001;
        }).length;
        return {bin:activeModel.bin,stored:stored.map(({local:{x,y,z}})=>({x,y,z})),
            transit:[...captured,...arrows].map(({ball})=>ball.local),shots,
            escaped:balls.filter(ball=>ball.accepted&&ball.state==='floor'&&ball.lastLane===undefined).length,outside,
            exits:testExits.slice(),hubEntries:hubLane,lastLaunch,peakParallel};
    };
    inspection.debugShot=()=>{
        const channel=activeModel.channels[arrows[0]?.lane??nextLane%activeModel.channels.length];
        const forward=channel.forward.clone().applyQuaternion(quat(body));
        const muzzle=globalPoint(channel.points.at(-1));
        const target=vec(...aimedHub(body.translation()).opening);
       return {forward,muzzle,target,velocity:body.linvel(),angular:body.angvel(),
            arrowIndex:arrows[0]?.index,nextLane,spin};
    };
    inspection.setIntakeSide=side=>{intakeSide=side;};
    inspection.stageFuel=(offset=0,lane=0)=>{
        const ball=balls.find(item=>item.state==='floor'&&!item.testStaged);
        if(!ball)return false;
        const route=currentIntakes()[lane]??activeModel.route;
        const mouth=route[0].clone();
        const across=Math.abs(mouth.x)>=Math.abs(mouth.z)?'z':'x';
        mouth[across]+=offset;
        ball.body.setTranslation(globalPoint(mouth),true);
        ball.body.setLinvel(vec(),true);
        ball.testStaged=true;
        return true;
    };
    inspection.contact=id=>{
        const original=activeModel.row;
        setup(roster.find(row=>row.id===id));
        const fuel=balls[0].body, neighbor=balls[1].body;
        const {x,z}=body.translation();
        const edge=activeModel.halfZ;
        fuel.setTranslation({x,y:RADIUS+.002,z:z+edge+.6},true);
        fuel.setLinvel({x:0,y:0,z:-3},true);
        neighbor.setTranslation({x,y:RADIUS+.002,z:z+edge+.31},true);
        neighbor.setLinvel({x:0,y:0,z:0},true);
        let neighborSpeed=0;
        for(let i=0;i<110;i++){
            world.step();
            neighborSpeed=Math.max(neighborSpeed,Math.abs(neighbor.linvel().z));
        }
        const stopped=neighbor.translation().z-body.translation().z>=edge+.05;
        setup(original);
        return {stopped,neighborSpeed};
    };
    inspection.step=(cmd,n)=>{if(cmd.close)closed();for(let i=0;i<n;i++)tick({x:0,z:0,turn:0,intake:false,shoot:false,...cmd});return inspection.snapshot();};
    inspection.place=(x,z)=>{body.setTranslation({x,y:.035,z},true);body.setLinvel({x:0,y:0,z:0},true);};
    inspection.choose=id=>selectRobot(roster.find(row=>row.id===id));
    inspection.net=()=>robot.tracks.filter(t=>t.prop==='morphTargetInfluences')
        .map(t=>t.node.morphTargetInfluences.reduce((a,b)=>a+b,0));
    inspection.exercise=(id=activeModel.row.id)=>{
        const original=activeModel.row;
        setup(roster.find(row=>row.id===id));
        // Place floor fuel at the measured entrance and verify the full physical handoff.
        if(id==='9072')for(let i=0;i<75;i++)tick({x:0,z:0,turn:0,intake:true,shoot:false});
        const b=balls[0],p=globalPoint(activeModel.route[0]);
        b.body.setTranslation(p,true);b.body.setLinvel({x:0,y:0,z:0},true);
        const input={x:0,z:0,turn:0,intake:true,shoot:false};
        for(let i=0;i<170;i++)tick(input);
        const intake=stored.length;
        let inFlight=0;
        for(let i=0;i<300;i++){
            tick({...input,intake:false,shoot:true});
            inFlight=Math.max(inFlight,balls.filter(x=>x.state==='flying').length);
        }
        const result={intake,inFlight,shots};
        if(original.id!==id)setup(original);
        return result;
    };
}
// On a saturated GPU avoid queuing stale poses behind an unfinished frame.
// Poll a WebGL2 fence without waiting. Keep sampling input and updating the HUD.
let pendingFrame=null,renderedFrames=0;
function gpuBusy(){
    if(!pendingFrame||lite)return false;
    const gl=renderer.getContext();
    if(gl.clientWaitSync(pendingFrame,0,0)===gl.TIMEOUT_EXPIRED)return true;
    gl.deleteSync(pendingFrame);
    pendingFrame=null;
    return false;
}
const clock=fixedClock(STEP);
function resetTiming(){
    clock.reset(performance.now());
    accum=0;
}
$('main-menu').addEventListener('close',resetTiming);
// Input events can arrive while the browser delays both timers and drawing.
// Consume only steps already owed by the shared clock, never an extra tick.
function sampleTransition(){
    if(manualPhysics)return;
    const previousStep=run;
    pump();
    // If the key arrived between ticks, request the next due step at input
    // priority. The interval remains the fallback on older browsers.
    if(run===previousStep && robot && !paused && !loading && !menuOpen()){
        window.scheduler?.postTask?.(pump,{
            priority:'user-blocking',delay:Math.ceil((STEP-accum)*1000)
        });
    }
}
function pump(){
    if(document.hidden||menuOpen()||!robot||loading||paused){
        resetTiming();
        return;
    }
    let input;
    const alpha=clock.advance(performance.now(),match,()=>{
        if(!lite)capturePose();
        tick(input??=control());
    });
    accum=alpha*STEP;
}
// A slow WebGL presentation must not determine how often inputs and
// simulation run. The same monotonic clock also serves high-refresh displays.
if(!manualPhysics)setInterval(pump,Math.max(4,500*STEP));
if(!manualPhysics)requestAnimationFrame(function draw(){
    const now=performance.now();
    requestAnimationFrame(draw);
    pump();
    if(match)updateMatchHud();
    if(!document.hidden&&!menuOpen()&&gpuBusy())return;
    const raw=now-last;
    const dt=clamp(raw/1000,0,1);
    frameMean=response(raw,frameMean,1.2,dt);
    last=now;
    // The full-screen home and garage cover the gameplay canvas.
    // Don't render the field twice just to animate the garage preview.
    if(document.hidden||menuOpen()){accum=0;governor.sample(now,frameMean,false);return;}
    const playing=robot&&!paused&&!loading&&(!match||match.playable);
    if(robot&&body){
        const {position:p,quaternion:rotation}=robot.wrapper;
        sampledPose(playing&&!lite?clamp(accum/STEP,0,1):1,p,rotation);
        robot.setAlliance?.(mode==='field'?(match?matchSetup.side:activeModel.hubSide??-1):0);
        if(!lite)robot.apply({deploy,secondaryDeploy,hopper:extend,netFabric:activeModel.bin.fabric,aim,aims:activeModel.channels.map(channel=>channel.yaw),spin,clock:clocks});
        const tracking=settings.follow==='locked'?Infinity:settings.follow==='tight'?15:7;
        const followWeight=rate=>tracking===Infinity?1:1-Math.exp(-rate*tracking*dt);
        focus.lerp(focusGoal.set(p.x,.30,p.z),followWeight(1));
        if(freeCamera.active){
            if(menuOpen())freeCamera.clear();
            freeCamera.update(dt,camAt,p);
        }else if(!lite&&driveView===4){
            camera.position.set(.15,Math.max(.78,activeModel.clearance+.1),0).applyQuaternion(rotation).add(p);
            camAt.set(4,-.69,0).applyQuaternion(rotation).add(camera.position);
            camera.lookAt(camAt);
        }else if(!lite&&driveView===3){
            // Fixed eye just inside the driver wall. Pan toward the chassis.
            camera.position.copy(viewOffset(rotation,camOffset));
            camera.position.z=(match?matchSetup.side:-1)*(match&&matchSetup.spawn==="far"?1.65:-1.65);
            camAt.lerp(focus,followWeight(1.57));
            camera.lookAt(camAt);
        }else{
            cameraGoal.copy(focus).add(viewOffset(rotation,camOffset));
            camera.position.lerp(cameraGoal,followWeight(.8));
            lookGoal.copy(focus);
            if(!lite&&driveView<2){
                ahead.set(1,0,0).applyQuaternion(rotation);ahead.y=0;
                lookGoal.addScaledVector(ahead,driveView===0?1.05:.65);
            }
            camAt.lerp(lookGoal,followWeight(1.57));
            if(!lite&&arena&&settings.fade)clearChase(camera.position,camAt,p,HUB_X);
            camera.lookAt(camAt);
        }
        const groundCenter=freeCamera.active&&!lite&&mode==='sandbox'?camera.position:p;
        ground.position.set(Math.floor(groundCenter.x),0,Math.floor(groundCenter.z));
        const lightOffset=sun.userData.offset??[-5,12,6];
        shadowAnchor.set(p.x,0,p.z);
        if(renderer?.shadowMap.enabled&&currentMap===STANDARD_MAP){
            shadowAxis.set(...lightOffset).normalize();
            shadowRight.crossVectors(up,shadowAxis).normalize();
            shadowUp.crossVectors(shadowAxis,shadowRight);
            const stepX=20/sun.shadow.mapSize.x,stepY=16/sun.shadow.mapSize.y;
            const x=shadowAnchor.dot(shadowRight),y=shadowAnchor.dot(shadowUp);
            shadowAnchor.addScaledVector(shadowRight,Math.round(x/stepX)*stepX-x)
                .addScaledVector(shadowUp,Math.round(y/stepY)*stepY-y);
        }
        sun.target.position.copy(shadowAnchor);
        sun.position.set(shadowAnchor.x+lightOffset[0],shadowAnchor.y+lightOffset[1],shadowAnchor.z+lightOffset[2]);
        contactShadow.visible=!lite&&(currentMap===STANDARD_MAP||!renderer?.shadowMap.enabled)&&p.y<.27;
        if(contactShadow.visible){
            contactShadow.position.set(p.x,.009,p.z);
            contactShadow.scale.set(activeModel.halfX*3.5,activeModel.halfZ*3.15,1);
            contactMaterial.uniforms.strength.value=(renderer?.shadowMap.enabled?.18:.29)*(1-clamp(p.y/.28,0,1));
        }
        fieldArt?.userData.updateDetail?.(camera.position,quality,governor.factor);
        fieldArt?.userData.cull?.(camera);
        fieldArt?.userData.fadeOccluders?.(camera.position,camAt,dt,settings.fade);
    }
    const ghost=online&&rival&&!rival.lost?rival:coach?.ghost?paceAt(coach.ghost,match.seconds):null;
    ghostBody.visible=!!ghost;
    if(ghost){
        ghostBody.position.set(ghost.x,ghost.y,ghost.z);
        ghostBody.rotation.y=-ghost.heading;
    }
    // Fuel casts no shadows. Compact only the visible instances in original
    // order, leaving the rigid bodies, intake and scoring inventory intact.
    if(!lite){
        camera.updateMatrixWorld();
        fuelView.setFromProjectionMatrix(fuelClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    let visible=0,fuelMoved=false;
    for(let i=0;!lite&&i<balls.length;i++){
        const b=balls[i],sleeping=!b.local&&(b.staged||b.body.isSleeping());
        const cached=b.renderedSleeping&&sleeping;
        if(cached)inst.position.copy(b.renderPosition);
        else if(b.local)inst.position.copy(b.local).applyQuaternion(robot.wrapper.quaternion).add(robot.wrapper.position);
        else {
            const pos=b.staged??b.body.translation();
            inst.position.set(pos.x,pos.y,pos.z);
        }
        b.renderedSleeping=!!sleeping;
        if(sleeping&&!cached)(b.renderPosition??=vec()).copy(inst.position);
        if(!fuelView.intersectsSphere(fuelBounds)){b.slot=-1;continue;}
        const slot=visible++;
        if(cached&&b.slot===slot)continue;
        b.slot=slot;
        fuelMoved=true;
        const rot=b.local?null:b.body?.rotation();
        if(b.hopperBody){
            const roll=b.hopperBody.rotation();
            inst.quaternion.set(roll.x,roll.y,roll.z,roll.w).premultiply(robot.wrapper.quaternion);
        }else if(rot)inst.quaternion.set(rot.x,rot.y,rot.z,rot.w);
        else inst.quaternion.identity();
        const squeeze=Math.min(.065,(b.foamCompression??0));
        inst.scale.set(1+squeeze*.36,1-squeeze,1+squeeze*.36);
        inst.updateMatrix();
        fuelMesh.setMatrixAt(slot,inst.matrix);
    }
    if(!lite)fuelMesh.count=visible;
    if(fuelMoved){
        fuelMesh.instanceMatrix.clearUpdateRanges();
        fuelMesh.instanceMatrix.addUpdateRange(0,visible*16);
        fuelMesh.instanceMatrix.needsUpdate=true;
    }
    if(now>report){
        report=now+110;
        const update=(k,x)=>{if(hud[k].textContent!==String(x))hud[k].textContent=x;};
        update('fuel',stored.length);
        update('speed',body?Math.hypot(body.linvel().x,body.linvel().z).toFixed(1):'0.0');
        const intakeLabel=activeModel?.row.id==='5000'?' · '+['BOTH','LARGE','SMALL'][intakeSide]:'';
        update('mechanism',(extend>.95?'OPEN':extend>.04?'MOVING':'STOWED')+intakeLabel);
        if(!lite&&renderer&&governor.sample(now,frameMean,playing)){
            updateLighting();updateDetail();updatePixelRatio();syncQualityStatus();
        }
    }
    if(lite)lite.draw({bots:squad.bots,ghost,arena,body,robot,model:activeModel,balls,deploy,secondaryDeploy,view:driveView,freeView:freeCamera.map});
    else {
        renderer.render(scene,camera);
        if(frameMean>40){
            const gl=renderer.getContext();
            pendingFrame=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        }
    }
    renderedFrames++;
    reportPerf(now);
});
const roster=await (await fetch('./fleet.json?v=18')).json();
const initial=roster.find(row=>row.id==='9072')||roster[0];
initDriveOptions();initMotors(roster);
const sessionOptions=sessionUI(Boolean(lite));
initMenu({roster,selected:initial.id,choose:selectRobot,play:setMode,canPreview:()=>Boolean(renderer&&!lite)});
await selectRobot(initial);
