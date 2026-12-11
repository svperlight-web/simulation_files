// Keep physics independent of rendering resolution. A 16:9 viewport can render
// a real UHD backbuffer even on a smaller screen; other aspects stay unstretched.
export const profiles={
    smooth:{width:1280,height:720,dpr:1,phoneDpr:1,floor:.60,shadow:0,phoneShadow:0,exposure:1.04},
    balanced:{width:2560,height:1440,dpr:1.5,phoneDpr:1.20,floor:.60,shadow:1024,phoneShadow:0,exposure:1.05},
    '4k':{width:3840,height:2160,dpr:Infinity,phoneDpr:Infinity,floor:1,shadow:3072,phoneShadow:2048,exposure:1.05}
};
export const validQuality=value=>Object.hasOwn(profiles,value);
export function qualityRatio(value,width,height,dpr,mobile,limit){
    const profile=profiles[value];
    const portrait=height>width;
    const targetWidth=portrait?profile.height:profile.width;
    const targetHeight=portrait?profile.width:profile.height;
    const native=value==='4k'?Infinity:Math.min(dpr,mobile?profile.phoneDpr:profile.dpr);
    return Math.min(native,Math.min(targetWidth,limit[0])/Math.max(1,width),Math.min(targetHeight,limit[1])/Math.max(1,height));
}
export function qualityGovernor(quality){
    let factor=1,slow=0,fast=0,last=0;
    return {
        get factor(){return factor;},
        set(value){quality=value;factor=1;slow=fast=last=0;},
        sample(now,mean,active){
            if(quality==='4k'||!active){slow=fast=0;last=now;return false;}
            const previous=factor, floor=profiles[quality].floor;
            const budget=quality==='smooth'?20:22;
            if(mean>budget){
                fast=0;slow=slow||now;
                if(now-slow>(mean>45?280:950)&&now-last>(mean>45?350:1100)){factor=Math.max(floor,Math.round((factor-(mean>45?.22:.12))*100)/100);last=now;slow=now;}
            }else if(mean<17.8){
                slow=0;fast=fast||now;
                if(now-fast>6500&&now-last>3200){factor=Math.min(1,factor+.06);last=now;fast=now;}
            }else slow=fast=0;
            return factor!==previous;
        }
    };
}

