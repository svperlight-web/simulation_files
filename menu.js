import {DRIVE_SPEED,DRIVE_ACCELERATION} from './physics.js?v=25';
import {shooterProfile} from './shooters.js?v=18';
import {garageView} from './garage-view.js?v=6';
import {capacityRows} from './capacity.js?v=2';
import {chooseMap,maps,STANDARD_MAP} from './environments.js?v=14';
const rows=[
    ['forward','Drive forward','KeyW'],['back','Drive backward','KeyS'],
    ['left','Strafe left','KeyA'],['right','Strafe right','KeyD'],
    ['turnLeft','Turn left','KeyQ'],['turnRight','Turn right','KeyE'],
    ['intake','Intake','ShiftLeft',6],['hopper','Open hopper','KeyR',3],
    ['close','Stow hopper and intake','KeyX',2],['shoot','Shoot','Space',7],['pass','Pass','KeyV',5],
    ['intakeMode','5000 intake selection','KeyC',4]
];
const defaults=Object.fromEntries(rows.map(([id,,key,pad])=>[id,{key,pad}]));
let saved={};
try{saved=JSON.parse(localStorage.getItem('rebuilt-settings-v2')||'{}')||{};}catch{}
export const settings={bindings:{...defaults,...saved.bindings},deadzone:saved.deadzone??.12,volume:saved.volume??.45};
const $=name=>document.getElementById(name);
const menu=$('main-menu');
export const menuOpen=()=>menu.open;
function save(){
    try{localStorage.setItem('rebuilt-settings-v2',JSON.stringify(settings));}catch{}
}
const keyName=key=>key==='ShiftLeft'?'Left Shift':key.replace(/^Key/,'');
const padNames=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS','↑','↓','←','→'];
let selectedPane='home', pending=null;
function pane(name){
    selectedPane=name;pending=null;
    for(const tab of menu.querySelectorAll('[data-pane]')){
        tab.setAttribute('aria-pressed',String(tab.dataset.pane===name));
    }
    for(const panel of menu.querySelectorAll('[data-panel]'))panel.hidden=panel.dataset.panel!==name;
    menu.dataset.openPane=name;
    menu.dispatchEvent(new CustomEvent('panechange',{detail:name}));
    rebuild();
}
function rebuild(){
    const container=$('bindings');container.replaceChildren();
    for(const [id,label,,pad] of rows){
        const row=document.createElement('div');
        const title=document.createElement('span');title.textContent=label;row.append(title);
        const key=document.createElement('button');key.textContent=keyName(settings.bindings[id].key);
        key.onclick=()=>{pending={id,key};key.textContent='Press a key';};row.append(key);
        if(pad!==undefined){
            const select=document.createElement('select');select.setAttribute('aria-label',label+' controller binding');
            padNames.forEach((name,i)=>select.add(new Option(name,i)));
            select.value=settings.bindings[id].pad;
            select.onchange=()=>{settings.bindings[id]={...settings.bindings[id],pad:Number(select.value)};save();};
            row.append(select);
        }
        container.append(row);
    }
}
export function initMenu({roster,selected,choose,play,canPreview}){
    let selectedId=selected,draftId=selected,previewed=null;
    const rail=$('garage'),stage=$('robot-stage'),preview=garageView(stage,canPreview);
    const teamBadges=new Set(["581","1114","1425","1678","1690","1706","4915","5000","6328","6800","7769","9072"]);
    const cardById=new Map(),stageMap=$('match-map'),side=$('match-side');
    for(const map of maps)stageMap.add(new Option(map.name,map.id));
    stageMap.value=STANDARD_MAP;
    side.onchange=()=>preview.setAlliance(Number(side.value));
    function scores(){
        const list=$('personal-scores');list.replaceChildren();
        const rows=roster.map(row=>{
            let pts=0;try{pts=Number(localStorage.getItem('fuel-lab-solo-best-'+row.id))||0;}catch{}
            return {row,pts};
        }).filter(x=>x.pts>0).sort((a,b)=>b.pts-a.pts);
        if(!rows.length){const item=document.createElement('li');item.textContent='Finish a solo match to set your first score.';list.append(item);}
        for(const {row,pts} of rows){
            const item=document.createElement('li'),score=document.createElement('strong');
            score.textContent=pts+' pts';item.append(row.id+' · '+row.name,score);list.append(item);
        }
    }
    function sprite(node,i){
        node.style.backgroundPosition=(i%4*100/3)+'% '+(Math.floor(i/4)*50)+'%';
    }
    for(const [i,entry] of roster.entries()){
        const button=document.createElement('button');
        button.type='button';button.className='robot-choice';button.dataset.team=entry.id;
        const icon=document.createElement('span');icon.className='roster-thumb';icon.setAttribute('aria-hidden','true');
        if(teamBadges.has(entry.id)){icon.classList.add('team-badge');sprite(icon,i);}
        else{icon.classList.add('team-badge-fallback');icon.textContent=entry.id;}
        button.setAttribute('aria-label',entry.id+' '+entry.name);
        const label=document.createElement('span');label.className='roster-team';label.textContent=entry.id;
        const title=document.createElement('span');title.className='roster-name';title.textContent=entry.name;
        button.append(icon,label,title);button.onclick=()=>browse(entry.id);
        rail.append(button);cardById.set(entry.id,button);
    }
    function selectedStatus(){
        for(const [id,button] of cardById){
            button.setAttribute('aria-pressed',String(id===draftId));
            button.dataset.equipped=String(id===selectedId);
        }
        $('robot-confirm').textContent=draftId===selectedId?'Selected':'Select robot';
        $('robot-confirm').disabled=draftId===selectedId;
        const locked=roster.find(row=>row.id===selectedId);
        $('current-robot').textContent=locked.id+' · '+locked.name;
        $('robot-locked').textContent='Selected: '+locked.id+' · '+locked.name;
    }
    function browse(id,focus=false){
        draftId=id;
        const i=roster.findIndex(item=>item.id===draftId),entry=roster[i],profile=shooterProfile(entry.id);
        selectedStatus();sprite($('robot-poster'),i);
        $('garage-count').textContent=String(i+1).padStart(2,'0')+' / '+roster.length;
        stage.setAttribute('aria-label',entry.name+' preview');
        const badge=document.createElement('small');badge.textContent='TEAM '+entry.id;
        const heading=document.createElement('h3');heading.textContent=entry.name;
        const metrics=document.createElement('div');metrics.className='showcase-metrics';
        for(const [label,value] of [['Launcher',profile.type],['Fire rate',profile.bps+' / sec'],['Drive speed',DRIVE_SPEED.toFixed(1)+' m/s']]){
            const stat=document.createElement('div'), number=document.createElement('b'),short=document.createElement('small');
            number.textContent=value;short.textContent=label;stat.append(number,short);metrics.append(stat);
        }
        const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Robot details';
        const list=document.createElement('dl');
        for(const [label,value,reference] of [
            ['Exit lanes',profile.muzzles.length],['Rate basis',profile.bpsSource,profile.bpsReference],
            ...capacityRows(entry.id),['Acceleration',DRIVE_ACCELERATION.toFixed(1)+' m/s²']
        ]){
            const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;
            if(reference){
                const link=document.createElement('a');link.href=reference;link.target='_blank';link.rel='noopener';link.textContent=value;dd.append(link);
            }else dd.textContent=value;
            list.append(dt,dd);
        }
        details.append(summary,list);$('robot-spec').replaceChildren(badge,heading,metrics,details);
        if(selectedPane==='robots'&&menu.open){
            const card=cardById.get(id);
            rail.scrollLeft+=card.offsetLeft-rail.offsetLeft-rail.scrollLeft-(rail.clientWidth-card.offsetWidth)/2;
            if(previewed!==id){previewed=id;preview.show(entry);}
            if(focus)card.focus({preventScroll:true});
        }
    }
    function shift(by,focus=false){
        const i=roster.findIndex(e=>e.id===draftId);
        browse(roster[(i+by+roster.length)%roster.length].id,focus);
    }
    function confirm(){
        if(draftId!==selectedId){
            selectedId=draftId;
            choose(roster.find(e=>e.id===selectedId));selectedStatus();
        }
    }
    $('robot-prev').onclick=()=>shift(-1);$('robot-next').onclick=()=>shift(1);
    rail.addEventListener('keydown',event=>{
        if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
        event.preventDefault();shift(event.key==='ArrowRight'?1:-1,true);
    });
    $('robot-confirm').onclick=confirm;
    $('robot-start').onclick=()=>{
        confirm();
        play('match',stageMap.value,{side:Number(side.value),camera:Number($('match-camera').value),spawn:$('match-spawn').value});
        menu.close();
    };
    menu.addEventListener('panechange',event=>{
        if(event.detail==='robots')browse(draftId);
        else {previewed=null;preview.hide();if(event.detail==='scores')scores();}
    });
    menu.addEventListener('close',()=>{previewed=null;preview.hide();draftId=selectedId;});
    $('open-menu').onclick=()=>{menu.showModal();pane('home');};
    $('return-game').onclick=()=>menu.close();
    menu.querySelectorAll('[data-pane]').forEach(button=>button.onclick=()=>pane(button.dataset.pane));
    menu.querySelectorAll('[data-play]').forEach(button=>button.onclick=()=>{if(button.dataset.play==='match'){pane('robots');}else if(button.dataset.play==='themed'){chooseMap(menu,id=>{play('field',id);menu.close();},{themedOnly:true});}else{play(button.dataset.play);menu.close();}});
    $('volume').value=settings.volume;$('deadzone').value=settings.deadzone;
    $('volume').oninput=e=>{settings.volume=Number(e.target.value);save();};
    $('deadzone').oninput=e=>{settings.deadzone=Number(e.target.value);save();};
    $('defaults').onclick=()=>{settings.bindings={...defaults};settings.volume=.45;settings.deadzone=.12;
        $('volume').value=settings.volume;$('deadzone').value=settings.deadzone;pending=null;rebuild();save();};
    menu.addEventListener('keydown',e=>{
        if(!pending)return;
        e.preventDefault();e.stopPropagation();
        const {id}=pending;pending=null;
        if(e.code!=='Escape'&&e.code!=='Tab')settings.bindings[id]={...settings.bindings[id],key:e.code};
        rebuild();save();
    });
    browse(selectedId);save();pane('home');
    if(!location.search.includes('verify'))menu.showModal();
}
let audio;
export function activateSound(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return;
    audio??=new Context();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
}
export function sound(kind){
    if(!audio||audio.state!=='running'||settings.volume<=0)return;
    const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
    osc.type=kind==='shot'?'triangle':'sine';
    osc.frequency.setValueAtTime(kind==='shot'?210:410,now);
    osc.frequency.exponentialRampToValueAtTime(kind==='shot'?52:265,now+.09);
    gain.gain.setValueAtTime(.055*settings.volume,now);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.12);
    osc.connect(gain).connect(audio.destination);osc.start(now);osc.stop(now+.12);
}
