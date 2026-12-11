import {getRecords,driverName,setDriverName,previousBest,replayFrame} from './driver-records.js?v=1';

const $=id=>document.getElementById(id);
const elt=(tag,attrs={},value='')=>{
    const e=document.createElement(tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
    e.textContent=value;return e;
};
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const date=t=>t?new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(t):'Previous best';
const phase=t=>t>=160?'FINAL':t<20?'AUTO':t<30?'TRANSITION':t<130?'SHIFT '+(1+Math.floor((t-30)/25)):'ENDGAME';

export function initRecordsUI({roster,maps,go}){
    const name=$('driver-name'), board=$('records-filter'), canvas=$('replay-canvas'), seek=$('replay-seek'), play=$('replay-play');
    const rows=$('replay-list'), meta=$('replay-meta'), label=$('replay-clock'), viewer=$('replay-viewer');
    const context=canvas.getContext('2d');
    const robot=id=>roster.find(t=>t.id===id);
    const arena=id=>maps.find(m=>m.id===id)?.name??'REBUILT';
    let active=null,position=0,playing=false,raf=0,started=0;
    board.append(new Option('All robots','all'));
    for(const row of roster)board.append(new Option(row.id+' · '+row.name,row.id));
    board.onchange=leaderboard;
    name.onchange=()=>{name.value=setDriverName(name.value);profile();};
    name.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();name.blur();}};
    function profile(){
        name.value=driverName();
        $('driver-initial').textContent=Array.from(name.value)[0]?.toUpperCase()||'D';
        const {totals,runs}=getRecords();
        const top=Object.entries(totals.teams).sort((a,b)=>b[1]-a[1])[0]?.[0];
        const best=Math.max(0,...runs.map(r=>r.score),...roster.map(r=>previousBest(r.id)));
        const stats=[
            ['Matches played',totals.count,'Since driver records launched'],
            ['Best score',best,'Fuel points'],
            ['Average score',totals.count?(totals.points/totals.count).toFixed(1):'—','Fuel points per match'],
            ['Favorite robot',top??'—',robot(top)?.name??'Play a solo match'],
            ['Match time',clock(totals.seconds),'Completed solo matches']
        ];
        const target=$('driver-stats');target.replaceChildren();
        for(const [title,value,foot] of stats){
            const card=elt('article',{class:'driver-stat'});
            card.append(elt('span',{},title),elt('strong',{},String(value)),elt('small',{},foot));target.append(card);
        }
    }
    function ranked(){
        const all=[...getRecords().runs];
        for(const row of roster){
            const legacy=previousBest(row.id);
            if(legacy&&!all.some(x=>x.team===row.id&&x.score>=legacy))all.push({id:'legacy-'+row.id,team:row.id,name:driverName(),score:legacy,arena:null,time:null});
        }
        return all.filter(r=>board.value==='all'||r.team===board.value).sort((a,b)=>b.score-a.score||((b.time||0)-(a.time||0)));
    }
    function replayButton(run){
        const b=elt('button',{type:'button',class:'record-watch'},'Watch replay');
        b.onclick=()=>{go('replays');openRun(run);};
        return b;
    }
    function leaderboard(){
        const rank=ranked(),podium=$('score-podium'),list=$('personal-scores');
        podium.replaceChildren();list.replaceChildren();
        $('score-board-note').textContent=rank.length?'SOLO · ON THIS DEVICE':'Finish a solo match to set your first time and score.';
        for(const [i,r] of rank.slice(0,3).entries()){
            const card=elt('article',{class:'podium-card podium-'+(i+1)});
            card.append(elt('span',{class:'podium-place'},'#'+(i+1)),elt('strong',{class:'podium-score'},String(r.score)),
                elt('span',{},r.name),elt('small',{},r.team+' · '+(robot(r.team)?.name??'Robot')));
            if(r.trace?.length)card.append(replayButton(r));
            podium.append(card);
        }
        for(const [i,r] of rank.slice(3,25).entries()){
            const row=elt('li',{class:'record-row'});
            row.append(elt('span',{class:'record-rank'},'#'+(i+4)),elt('span',{},r.name+' · '+r.team),elt('b',{},String(r.score)));
            if(r.trace?.length)row.append(replayButton(r));
            list.append(row);
        }
    }
    function showReplays(){
        rows.replaceChildren();
        const list=getRecords().runs.filter(x=>x.trace?.length);
        $('replays-note').textContent=list.length?'Recent solo matches · saved on this device':'Finish a solo match to save your first replay.';
        for(const run of list){
            const button=elt('button',{type:'button',class:'record-row'});
            button.append(elt('span',{},run.team+' · '+(robot(run.team)?.name??run.name)),elt('b',{},run.score+' pts'),elt('small',{},date(run.time)));
            button.onclick=()=>openRun(run);rows.append(button);
        }
        if(!active&&list.length)openRun(list[0]);
        viewer.hidden=!active;
    }
    function openRun(run){
        if(!run?.trace?.length)return;
        stop();active=run;position=0;viewer.hidden=false;
        seek.max=String(run.duration);seek.value='0';
        meta.textContent=run.name+' · '+(robot(run.team)?.name??run.team)+' · '+arena(run.arena);
        paint();
    }
    function paint(){
        if(!active)return;
        const {width:w,height:h}=canvas, cx=context, frame=replayFrame(active.trace,position);
        if(!frame||!cx)return;
        const px=x=>w/2+x*(w-70)/16.54,py=z=>h/2+z*(h-56)/8.07;
        cx.fillStyle='#0e1621';cx.fillRect(0,0,w,h);
        const left=px(-8.27),right=px(8.27),top=py(-4.035),bottom=py(4.035);
        cx.fillStyle='#253042';cx.fillRect(left,top,right-left,bottom-top);
        cx.fillStyle='#286fd337';cx.fillRect(left,top,px(-3.645)-left,bottom-top);
        cx.fillStyle='#db52613f';cx.fillRect(px(3.645),top,right-px(3.645),bottom-top);
        cx.strokeStyle='#546986';cx.lineWidth=2;cx.strokeRect(left,top,right-left,bottom-top);
        cx.beginPath();cx.moveTo(px(0),top);cx.lineTo(px(0),bottom);cx.stroke();
        for(const side of [-1,1]){
            const x=px(side*3.645);cx.fillStyle=side<0?'#568ee5':'#ea6b76';
            cx.beginPath();cx.arc(x,py(0),9,0,Math.PI*2);cx.fill();
            cx.globalAlpha=.7;cx.fillRect(x-3,top+12,6,35);cx.fillRect(x-3,bottom-47,6,35);cx.globalAlpha=1;
        }
        const accent=active.side<0?'#8ebcff':'#ff9ca7';
        cx.strokeStyle=accent;cx.lineWidth=2.4;cx.globalAlpha=.62;cx.beginPath();
        for(let i=0;i<=frame.index;i++){
            const [,x,z]=active.trace[i];if(i===0)cx.moveTo(px(x),py(z));else cx.lineTo(px(x),py(z));
        }
        cx.lineTo(px(frame.x),py(frame.z));cx.stroke();cx.globalAlpha=1;
        cx.save();cx.translate(px(frame.x),py(frame.z));cx.rotate(frame.heading);
        cx.fillStyle=accent;cx.fillRect(-8,-8,16,16);
        cx.fillStyle='#0b121d';cx.beginPath();cx.moveTo(10,0);cx.lineTo(1,-5);cx.lineTo(1,5);cx.closePath();cx.fill();cx.restore();
        seek.value=String(position);label.textContent=clock(position)+' / '+clock(active.duration)+' · '+phase(position)+' · '+frame.score+' pts · '+frame.onboard+' onboard';
    }
    function stop(){playing=false;cancelAnimationFrame(raf);play.textContent='Play replay';play.setAttribute('aria-pressed','false');}
    function animate(now){
        if(!playing||!active)return;
        position=Math.min(active.duration,(now-started)/1000);
        paint();if(position<active.duration)raf=requestAnimationFrame(animate);else stop();
    }
    play.onclick=()=>{
        if(!active)return;
        if(playing){stop();return;}
        if(position>=active.duration)position=0;
        started=performance.now()-position*1000;playing=true;play.textContent='Pause replay';play.setAttribute('aria-pressed','true');raf=requestAnimationFrame(animate);
    };
    seek.oninput=()=>{stop();position=Number(seek.value);paint();};
    return {pane(key){
        if(key!=='replays')stop();
        if(key==='profile')profile();
        if(key==='scores')leaderboard();
        if(key==='replays')showReplays();
    },latest(){const r=getRecords().runs.find(item=>item.trace?.length);if(r)openRun(r);},close:stop};
}
