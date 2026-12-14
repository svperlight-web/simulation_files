import {sessions,parsePace,savedPace,paceAt} from './practice.js?v=2';

export function sessionUI(lite){
    const $=id=>document.getElementById(id);
    const mode=$('session'),side=$('match-side'),camera=$('match-camera');
    const source=$('pace-source'),file=$('pace-file'),start=$('robot-start');
    const menu=$('main-menu');
    if(lite){
        ['Overview','Close view','Wide view'].forEach((name,i)=>camera.options[i].text=name);
    }else {camera.add(new Option('Driver station','3'));camera.add(new Option('Robot POV','4'));}
    let imported=null,error='',ghost=null;
    function refresh(){
        const team=menu.querySelector('[data-team][aria-pressed=true]')?.dataset.team;
        const s=sessions[mode.value],useFile=source.value==='file';
        ghost=useFile?imported:source.value==='best'?savedPace(mode.value,team,+side.value):null;
        file.hidden=!useFile;
        const different=ghost&&(ghost.mode!==mode.value||ghost.side!==+side.value);
        if(source.value!=='off'&&!ghost||different)$('pace-settings').open=true;
        let note='';
        if(different){
            note='Choose '+sessions[ghost.mode].label+' on '+(ghost.side<0?'Blue':'Red')+' to use this file.';
            ghost=null;
        }else if(ghost)note='Team '+ghost.team+' · '+ghost.trace.at(-1)[4]+' points';
        else if(useFile)note=error||'Choose a ghost saved from the results screen.';
        else if(source.value==='best')note='Finish this session with team '+team+' on this side first, or turn off the ghost.';
        $('pace-state').textContent=ghost?'Team '+ghost.team:source.value==='off'?'Off':'Setup';
        $('pace-message').textContent=note;
        $('session-hint').textContent=s.hint;
        start.disabled=source.value!=='off'&&!ghost;
        start.textContent=ghost?'Race ghost':'Start '+s.label.toLowerCase();
    }
    file.onchange=async()=>{
        const f=file.files[0];imported=null;error='';refresh();
        if(!f)return;
        try{
            if(f.size>160000)throw Error();
            const data=parsePace(await f.text());
            if(f!==file.files[0])return;
            imported=data;
        }catch{error='Invalid ghost. Choose a Fuel Lab JSON file under 160 KB.';}
        refresh();
    };
    for(const el of [mode,side,source])el.addEventListener('change',refresh);
    menu.addEventListener('panechange',refresh);
    new MutationObserver(refresh).observe($('garage'),{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
    refresh();
    return ()=>({session:mode.value,ghost,camera:+camera.value});
}

// A compact field map of the current run. Scrub both paths on one match clock.
export function reviewSession(coach){
    const $=id=>document.getElementById(id);
    const slider=$('run-time'),canvas=$('run-map'),ctx=canvas.getContext('2d');
    const run=coach.data,seconds=sessions[run.mode].seconds;
    $('run-review').open=false;
    slider.max=seconds;slider.value=seconds;
    const x=v=>360+v*42,z=v=>180+v*42;
    function paint(){
        const t=Number(slider.value);
        ctx.fillStyle='#172739';ctx.fillRect(0,0,720,360);
        ctx.lineWidth=2;ctx.strokeStyle='#46617a';ctx.strokeRect(13,11,694,338);
        ctx.fillStyle='#496178';ctx.fillRect(359,11,2,338);
        for(const side of [-1,1]){
            ctx.fillStyle=side<0?'#2756a7':'#a23850';
            const middle=x(side*3.645);
            ctx.fillRect(middle-3,11,6,338);
            ctx.fillRect(middle-25,155,50,50);
        }
        function path(record,color){
            const frame=paceAt(record,t);
            ctx.beginPath();
            for(let i=0;i<=frame.index;i++){
                const point=record.trace[i];
                ctx.lineTo(x(point[1]),z(point[2]));
            }
            ctx.lineTo(x(frame.x),z(frame.z));
            ctx.lineWidth=4;ctx.strokeStyle=color;ctx.stroke();
            ctx.save();ctx.translate(x(frame.x),z(frame.z));ctx.rotate(frame.heading);
            ctx.fillStyle=color;ctx.fillRect(-16,-16,32,32);
            ctx.fillStyle='#0c1b2b';ctx.fillRect(6,-12,6,24);ctx.restore();
            return frame;
        }
        const ghost=coach.ghost&&path(coach.ghost,'#52ffce');
        const frame=path(run,'#ffdc83');
        $('run-position').textContent=t.toFixed(1)+' s · '+frame.score+' pts · '+frame.onboard+' onboard'+
            (ghost?' · Ghost '+ghost.score+' pts':'');
    }
    slider.oninput=paint;
    $('run-review').ontoggle=()=>{if($('run-review').open)paint();};
}
