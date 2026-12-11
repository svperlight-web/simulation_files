// Solo data stays on this device. Keep recordings bounded independently of
// cumulative stats so long play sessions don't fill browser storage.
const RECORDS='fuel-lab-driver-records-v1';
const NAME='fuel-lab-driver-name-v1';
const interval=.125;
const historyCap=64, replayCap=8;
const finite=n=>Number.isFinite(n);
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
function fresh(){return {runs:[],totals:{count:0,points:0,seconds:0,teams:{}}};}
function read(){
    try{
        const v=JSON.parse(localStorage.getItem(RECORDS)||'null');
        if(Array.isArray(v?.runs)&&v?.totals?.teams)return v;
    }catch{}
    return fresh();
}
let memory=null;
function write(data){
    memory=data;
    try{localStorage.setItem(RECORDS,JSON.stringify(data));}
    catch{
        // Scores should still save when an older browser has less space.
        const scores={...data,runs:data.runs.map(({trace,...row})=>row)};
        try{localStorage.setItem(RECORDS,JSON.stringify(scores));}catch{}
    }
}
export function getRecords(){return memory??read();}
export function driverName(){
    try{return localStorage.getItem(NAME)||'Driver';}catch{return 'Driver';}
}
export function setDriverName(value){
    const name=String(value).replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,24)||'Driver';
    try{localStorage.setItem(NAME,name);}catch{}
    return name;
}
export function previousBest(team){
    try{return Math.max(0,Number(localStorage.getItem('fuel-lab-solo-best-'+team))||0);}catch{return 0;}
}
const round=n=>Math.round(n*100)/100;
export function recordSolo({team,arena,side}){
    const trace=[],name=driverName();
    let last=-Infinity,saved=false;
    function capture(time,body,points,onboard,force=false){
        if(!body||!finite(time)||time<0||(!force&&time-last<interval-.00001))return;
        const p=body.translation(),q=body.rotation();
        if(!finite(p.x)||!finite(p.z))return;
        const heading=Math.atan2(2*(q.x*q.z-q.w*q.y),1-2*(q.y*q.y+q.z*q.z));
        const row=[round(time),round(p.x),round(p.z),round(heading),points,onboard];
        if(trace.at(-1)?.[0]===row[0])trace[trace.length-1]=row;
        else trace.push(row);
        last=time;
    }
    return {
        capture,
        finish(summary,body,onboard){
            if(saved)return;
            saved=true;capture(summary.duration,body,summary.score,onboard,true);
            const data=getRecords(), totals=data.totals;
            totals.count++;totals.points+=summary.score;totals.seconds+=summary.duration;
            totals.teams[team]=(totals.teams[team]??0)+1;
            const id=globalThis.crypto?.randomUUID?.()??String(Date.now())+'-'+String(Math.random()).slice(2);
            const run={id,team,arena,side,name,time:Date.now(),score:summary.score,auto:summary.auto,
                duration:summary.duration,trace:trace.length>1?trace:null};
            data.runs.unshift(run);data.runs.splice(historyCap);
            let complete=0;
            for(const item of data.runs)if(item.trace&&++complete>replayCap)delete item.trace;
            write(data);
        }
    };
}

export function replayFrame(trace,t){
    if(!trace?.length)return null;
    let lo=0,hi=trace.length-1;
    while(lo<hi){const mid=(lo+hi+1)>>1;if(trace[mid][0]<=t)lo=mid;else hi=mid-1;}
    const a=trace[lo],b=trace[Math.min(lo+1,trace.length-1)];
    const f=a===b?0:clamp((t-a[0])/(b[0]-a[0]),0,1);
    const heading=a[3]+Math.atan2(Math.sin(b[3]-a[3]),Math.cos(b[3]-a[3]))*f;
    return {x:a[1]+(b[1]-a[1])*f,z:a[2]+(b[2]-a[2])*f,heading,score:a[4],onboard:a[5],index:lo};
}
