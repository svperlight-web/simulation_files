// Both clocks consume the same fixed steps. Drop excess wall time together
// after a long browser stall, instead of skipping scoring or replay windows.
export function fixedClock(step) {
    let previous, debt=0;
    return {
        reset(now) { previous=now; debt=0; },
        advance(now, match, simulate) {
            if(previous===undefined)previous=now;
            debt=Math.min(.25,debt+Math.max(0,now-previous)/1000);
            previous=now;
            let count=0;
            while(debt+1e-10>=step && count<8){
                if(match && !match.playable && match.seconds>=0){debt=0;break;}
                if(!match || match.playable)simulate();
                match?.advance(step);
                debt=Math.max(0,debt-step);
                count++;
            }
            return Math.min(1,debt/step);
        }
    };
}
