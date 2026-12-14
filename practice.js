import {replayFrame} from './driver-records.js?v=1';

export const sessions={
    bots:{seconds:90,label:'2v2 practice',hint:'One ally and two opponents share the field. Both hubs stay active. Climb in the last 30 seconds.'},
    tower:{seconds:30,label:'Tower climb',hint:'Drive back to your tower near the middle of the alliance wall. Stop and hold H or Climb for up to 30 points.'},
    solo:{seconds:160,label:'Solo match',hint:'Full match with hub shifts and a local leaderboard.'},
    auto:{seconds:20,label:'Auto sprint',hint:'Drive the opening 20 seconds. Find a faster first score.'},
    cycle:{seconds:60,label:'Cycle drill',hint:'Collect and score for one minute with an always-active hub.'},
    outpost:{seconds:90,label:'Outpost drill',hint:'Fuel rolls out along your alliance wall every 0.6 s until the chute is empty. Hub always active.'}
};
const key=(mode,team,side)=>'fuel-lab-pace-1-'+mode+'-'+team+'-'+side;
const memory=new Map();
export function parsePace(text){
    if(text.length>160000)throw Error('File too large');
    const r=JSON.parse(text);
    const valid=r?.version===1 && typeof r.mode==='string' && (r.closesFirst===undefined || typeof r.closesFirst==='boolean') && Object.hasOwn(sessions,r.mode) && typeof r.team==='string' &&
        /^\d{1,5}$/.test(r.team) && [-1,1].includes(r.side) && Array.isArray(r.trace) &&
        r.trace.length>=2 && r.trace.length<=1300 && r.trace.every((a,i)=>
            Array.isArray(a)&&a.length===7&&a.every(Number.isFinite)&&a[0]>=0&&
            (!i?a[0]<=.15:a[0]>r.trace[i-1][0])&&Math.abs(a[1])<=10&&Math.abs(a[2])<=6&&
            Math.abs(a[3])<=3.15&&Number.isInteger(a[4])&&a[4]>=0&&a[4]<=10000&&
            (!i||a[4]>=r.trace[i-1][4])&&a[5]>=0&&a[5]<=600&&Math.abs(a[6])<6) &&
        r.trace.at(-1)[0]===sessions[r.mode].seconds;
    if(!valid)throw Error('Invalid Fuel Lab pace file');
    return r;
}
export function savedPace(mode,team,side){
    const id=key(mode,team,side);
    if(memory.has(id))return memory.get(id);
    try{return parsePace(localStorage.getItem(id));}catch{return null;}
}
export function paceAt(run,time){
    if(!run)return null;
    const pose=replayFrame(run.trace,Math.max(0,time));
    const a=run.trace[pose.index],b=run.trace[pose.index+1];
    pose.y=b?a[6]+(b[6]-a[6])*Math.max(0,(time-a[0])/(b[0]-a[0])):a[6];
    return pose;
}
export function createCoach(mode,team,side,ghost){
    const trace=[],id=key(mode,team,side);
    const data={version:1,mode,team,side,trace};
    let last=-1,peak=0,first=null,closed=0,complete=false;
    function sample(t,body,score,onboard,force=false){
        peak=Math.max(peak,onboard);
        if(score>0&&first===null)first=t;
        if(!force&&t-last<.125-1e-6)return;
        const p=body.translation(),q=body.rotation();
        const yaw=Math.atan2(2*(q.x*q.z-q.w*q.y),1-2*(q.y*q.y+q.z*q.z));
        const row=[+t.toFixed(3),+p.x.toFixed(3),+p.z.toFixed(3),+yaw.toFixed(3),score,onboard,+p.y.toFixed(3)];
        if(trace.at(-1)?.[0]===row[0])trace.pop();
        trace.push(row);last=t;
    }
    return {
        data,ghost,sample,
        closedHub(){closed++;},
        stats(){return {peak,first:first===null?'—':first.toFixed(2)+' s',closed};},
        finish(body,score,onboard){
            if(complete)return;
            complete=true;
            sample(sessions[mode].seconds,body,score,onboard,true);
            const old=savedPace(mode,team,side)?.trace.at(-1)[4];
            if(old!==undefined && old>=score)return 'Best for this side · '+old;
            memory.set(id,data);
            try{localStorage.setItem(id,JSON.stringify(data));return 'New best for this side · '+score;}
            catch{return 'Best this session · '+score+' (storage unavailable)';}
        }
    };
}
export function downloadPace(data){
    const link=document.createElement('a');
    link.download='fuel-lab-'+data.team+'-'+data.mode+'.json';
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
