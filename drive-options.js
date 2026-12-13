// These are driver commands. Maximum wheel force and gearing remain unchanged.
const ranges={speed:[40,100,100],turn:[25,100,100],brake:[20,100,100],curve:[1,2.5,1.4]};
export const tuning={};
export function initDriveOptions(){
    let saved={};
    try{saved=JSON.parse(localStorage.getItem('fuel-drive-1'))||{};}catch{}
    const save=()=>{try{localStorage.setItem('fuel-drive-1',JSON.stringify(tuning));}catch{}};
    const frame=document.getElementById('drive-frame');
    frame.value=['camera','robot','alliance'].includes(saved.frame)?saved.frame:'camera';
    tuning.frame=frame.value;
    frame.onchange=()=>{tuning.frame=frame.value;save();};
    for(const [key,[min,max,initial]] of Object.entries(ranges)){
        const el=document.getElementById('drive-'+key);
        el.min=min;el.max=max;el.step=key==='curve'?.1:1;
        el.value=Number.isFinite(saved[key])?saved[key]:initial;
        const sync=()=>{
            tuning[key]=Number(el.value);
            el.nextElementSibling.textContent=key==='curve'?tuning[key].toFixed(1):el.value+'%';
        };
        el.oninput=()=>{sync();save();};sync();
    }
    document.getElementById('drive-reset').onclick=()=>{
        for(const [key,[,,initial]] of Object.entries(ranges)){
            const el=document.getElementById('drive-'+key);
            el.value=initial;el.oninput();
        }
        frame.value='camera';frame.onchange();
    };
}
export function shapeStick(x,y,deadzone,exponent){
    const mag=Math.hypot(x,y);
    if(!mag||mag<=deadzone)return [0,0];
    const gain=Math.min(1,(mag-deadzone)/(1-deadzone))**exponent/mag;
    return [x*gain,y*gain];
}
