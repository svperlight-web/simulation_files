const key=id=>'fuel-motor-1-'+id;
export function drivetrain(id){
    let type='stock',ratio=6;
    try{
        const data=JSON.parse(localStorage.getItem(key(id)));
        if(['stock','torque','speed'].includes(data?.type)&&data.ratio>=5&&data.ratio<=8){type=data.type;ratio=+data.ratio;}
    }catch{}
    const speed=(type==='speed'?1.08:type==='torque'?.92:1)*6/ratio;
    return {type,ratio,speed,torque:1/speed,custom:type!=='stock'||ratio!==6};
}
export function initMotors(roster){
    const el=id=>document.getElementById(id),team=el('motor-team'),type=el('motor-type'),ratio=el('ratio');
    for(const row of roster)team.add(new Option(row.id+' · '+row.name,row.id));
    function show(){
        const drive=drivetrain(team.value);
        type.value=drive.type;ratio.value=drive.ratio;el('ratio-text').textContent=ratio.value+' : 1';
    }
    team.onchange=show;
    type.onchange=ratio.oninput=()=>{
        try{localStorage.setItem(key(team.value),JSON.stringify({type:type.value,ratio:+ratio.value}));}catch{}
        show();
    };
    document.getElementById('main-menu').addEventListener('panechange',e=>{
        if(e.detail==='settings'){team.value=document.getElementById('active-robot').textContent.split(' ')[0];show();}
    });
    show();
}
