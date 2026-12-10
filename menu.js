import {DRIVE_SPEED,DRIVE_ACCELERATION} from './physics.js?v=24';
import {shooterProfile} from './shooters.js?v=17';
import {capacityRows} from './capacity.js?v=1';
import {chooseMap} from './environments.js?v=12';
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
let selectedPane='play', pending=null;
function pane(name){
    selectedPane=name;pending=null;
    for(const tab of menu.querySelectorAll('[data-pane]')){
        tab.setAttribute('aria-pressed',String(tab.dataset.pane===name));
    }
    for(const panel of menu.querySelectorAll('[data-panel]'))panel.hidden=panel.dataset.panel!==name;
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
export function initMenu({roster,selected,choose,play}){
    let selectedId=selected;
    for(const entry of roster){
        const button=document.createElement('button');
        button.className='robot-choice';
        const number=document.createElement('strong');number.textContent=entry.id;
        button.append(number,document.createTextNode(entry.name));
        button.onclick=()=>{selectedId=entry.id;choose(entry);mark();};
        $('garage').append(button);button.dataset.team=entry.id;
    }
    function mark(){
        for(const button of $('garage').children)button.setAttribute('aria-pressed',String(button.dataset.team===selectedId));
        const entry=roster.find(item=>item.id===selectedId);
        $('current-robot').textContent=entry.id+' · '+entry.name;
        const profile=shooterProfile(entry.id);
        const spec=$('robot-spec');
        const heading=document.createElement('h2');heading.textContent=entry.name;
        const list=document.createElement('dl');
        for(const [label,value,reference] of [
            ['Launcher',profile.type],['Exit lanes',profile.muzzles.length],
            ['Fire-rate target',profile.bps+' balls/s'],['Rate basis',profile.bpsSource,profile.bpsReference],
            ...capacityRows(entry.id),
            ['Drive target',DRIVE_SPEED.toFixed(2)+' m/s'],
            ['Acceleration target',DRIVE_ACCELERATION.toFixed(2)+' m/s²']
        ]){
            const dt=document.createElement('dt'),dd=document.createElement('dd');
            dt.textContent=label;
            if(reference){
                const link=document.createElement('a');
                link.href=reference;link.target='_blank';link.rel='noopener';
                link.textContent=value;link.style.color='inherit';
                dd.append(link);
            }else dd.textContent=value;
            list.append(dt,dd);
        }
        spec.replaceChildren(heading,list);
    }
    $('open-menu').onclick=()=>{pane(selectedPane);menu.showModal();};
    $('return-game').onclick=()=>menu.close();
    menu.querySelectorAll('[data-pane]').forEach(button=>button.onclick=()=>pane(button.dataset.pane));
    menu.querySelectorAll('[data-play]').forEach(button=>button.onclick=()=>{if(button.dataset.play==='field'){chooseMap(menu,id=>{play('field',id);menu.close();});}else{play(button.dataset.play);menu.close();}});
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
    mark();save();pane('play');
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
