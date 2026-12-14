import {sessions} from './practice.js?v=2';
// REBUILT solo scoring practice. The Auto segment is driver-controlled in
// this mode; there is no simulated opposing alliance or climb scoring.
const phases=[
    ['auto','Auto practice',20],['transition','Transition',10],
    ['shift-1','Shift 1',25],['shift-2','Shift 2',25],
    ['shift-3','Shift 3',25],['shift-4','Shift 4',25],['endgame','Endgame',30]
];
export const MATCH_SECONDS=phases.reduce((time,[,,duration])=>time+duration,0);
export function matchTime(seconds){
    const s=Math.ceil(Math.max(0,seconds)-1e-8);
    return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}
export function createSoloMatch(team,random=Math.random,side=-1,mode='solo',ranked=true,ghostShift=null){
    const {seconds:duration,label}=sessions[mode];
    ranked=ranked&&mode==='solo';
    let tower=0,time=-3,score=0,auto=0,closedOnTie=random()<.5,lastMiss=-Infinity;
    const key='fuel-lab-solo-best-'+team;
    let best=0,newBest=false;
    try{best=Number(localStorage.getItem(key))||0;}catch{}
    // Ghost sessions must play against the same open and closed windows.
    const closesFirst=()=>!ranked&&typeof ghostShift==='boolean'?ghostShift:auto>0||closedOnTie;
    function phase(){
        if(time<0)return {key:'ready',label:'Get ready',remaining:-time,hub:false};
        if(time>=duration)return {key:'final',label:'Final',remaining:0,hub:false};
        if(mode!=='solo')return {key:mode,label,remaining:duration-time,hub:true};
        let end=0;
        for(const [key,label,duration] of phases){
            end+=duration;
            if(time<end){
                const ownHubClosesFirst=closesFirst();
                const shift=key.startsWith('shift-')?Number(key.at(-1)):0;
                return {key,label,remaining:end-time,hub:!shift||(shift%2===1)!==ownHubClosesFirst};
            }
        }
    }
    return {
        get playable(){return time>=0&&time<duration;},
        get seconds(){return time;},
        get points(){return score+tower;},
        climb(level){
            if(this.playable&&['tower','bots'].includes(mode)&&duration-time<=30)
                tower=Math.max(tower,10*Math.min(3,Math.max(0,Math.floor(level))));
        },
        advance(dt){
            if(!Number.isFinite(dt)||dt<=0||time>=duration)return;
            time=Math.min(duration,time+dt);
            // Avoid an extra tick at exact countdown, shift and final boundaries.
            const whole=Math.round(time);
            if(Math.abs(time-whole)<1e-10)time=whole;
            if(ranked&&time===duration&&score>best){
                best=score;newBest=true;
                try{localStorage.setItem(key,String(best));}catch{}
            }
        },
        enterHub(scoredSide){
            if(scoredSide!==side||!this.playable)return false;
            const now=phase();
            if(!now.hub){lastMiss=time;return false;}
            if(now.key==='auto')auto++;
            score++;
            return true;
        },
        snapshot(){
            return {...phase(),duration,mode,ranked,closesFirst:closesFirst(),clock:Math.min(duration,duration-time),score:score+tower,tower,auto,best,newBest,closedShot:time-lastMiss<1.25};
        }
    };
}
