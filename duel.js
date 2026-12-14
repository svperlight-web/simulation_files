// Direct, unranked score races. The signaling service never receives game state.
export function initDuel(){
    const $=id=>document.getElementById(id),button=$('pair'),notice=$('network-state');
    let peer,channel,waiting=false,active=false,timer,serial=0,remote=null,ended=false,last=0,ready=false;
    function close(reason=''){
        serial++;clearTimeout(timer);
        const old=peer;peer=channel=null;active=waiting=ready=false;
        old?.destroy();
        button.textContent='Find opponent';notice.textContent=reason;
    }
    function launch(){
        if(!waiting||!channel?.open)return;
        clearTimeout(timer);waiting=false;active=true;last=0;ended=false;
        button.textContent='Leave duel';
        notice.textContent='Connected';
        $('session').value='cycle';$('match-side').value='-1';$('match-spawn').value='near';
        $('match-spawn').dispatchEvent(new Event('change'));$('spawn-reset').click();
        $('pace-source').value='off';$('pace-source').dispatchEvent(new Event('change'));
        $('robot-start').click();
    }
    button.onclick=async()=>{
        if(active||waiting)return close('Left queue or duel.');
        const code=$('room').value.trim().toLowerCase();
        if(code&&!/^[a-z0-9]{4,24}$/.test(code)){notice.textContent='Use 4–24 letters or digits.';return;}
        const id='fuellab83-'+(code?'private-'+code:'quick');
        waiting=true;remote=null;button.textContent='Cancel';
        notice.textContent='Connecting…';
        const attempt=++serial;
        const fail=()=>{if(attempt===serial)close('Connection failed. Try again or use another network.');};
        timer=setTimeout(fail,90000);
        try{
            const relay=$('relay').value.trim();
            if(relay){
                const url=new URL(relay);
                if(url.protocol!=='wss:'&&!(url.protocol==='ws:'&&url.hostname==='127.0.0.1'&&location.hostname==='127.0.0.1'))return fail();
                const ws=new WebSocket(url.origin+'/duel/'+id);
                peer={destroy:()=>ws.close(),disconnect:()=>{}};
                const handlers={};
                const c={open:true,on:(event,fn)=>handlers[event]=fn,
                    close:()=>ws.close(),send:value=>{if(ws.readyState===1)ws.send(JSON.stringify(value));}};
                ws.onopen=()=>{notice.textContent='Waiting on relay…';};
                ws.onerror=fail;
                ws.onclose=()=>handlers.close?handlers.close():fail();
                ws.onmessage=event=>{
                    if(!channel&&['host','guest'].includes(event.data)){
                        bind(c,event.data==='host');handlers.open?.();
                    }else{
                        try{handlers.data?.(JSON.parse(event.data));}catch{fail();}
                    }
                };
                return;
            }
            if(!window.Peer)await import('./peer.min.js');
            if(serial!==attempt)return;
            function bind(c,host){
                if(channel||!waiting||attempt!==serial){c.close();return;}
                channel=c;
                c.on('error',fail);
                c.on('close',()=>{if(attempt===serial)close('Opponent disconnected');});
                c.on('open',()=>{
                    if(host){peer.disconnect();c.send('ready');}
                });
                c.on('data',packet=>{
                    if(attempt!==serial)return;
                    if(waiting){
                        if(!host&&packet==='ready'){c.send('go');launch();}
                        else if(host&&packet==='go')launch();
                        return;
                    }
                    if(!Array.isArray(packet)||packet.length!==6||!packet.every(Number.isFinite)||remote?.done)return;
                    const [x,y,z,heading,score,done]=packet;
                    if(Math.abs(x)>10||Math.abs(z)>6||Math.abs(y)>5||!Number.isInteger(score)||score<0||score>5000)return;
                    remote={x,y,z,heading,score,done:done===1};
                });
            }
            function connect(host){
                const p=peer=new window.Peer(host?id:undefined);
                p.on('error',e=>{
                    if(serial!==attempt||p!==peer)return;
                    if(host&&e.type==='unavailable-id'){p.destroy();connect(false);}
                    else fail();
                });
                p.on('connection',c=>host?bind(c,true):c.close());
                p.on('open',()=>{
                    if(serial!==attempt)return;
                    notice.textContent=host?'Waiting for opponent…':'Pairing…';
                    if(!host)bind(p.connect(id,{reliable:true}),false);
                });
            }
            connect(true);
        }catch{fail();}
    };
    $('main-menu').addEventListener('close',()=>{if(waiting)close();});
    $('main-menu').addEventListener('panechange',()=>{if(waiting)close();});
    return {
        begin(){
            if(active&&!ready){ready=true;return true;}
            if(active)close();
            return false;
        },
        update(body,score,final){
            if(!active)return remote?.done?remote:{lost:true};
            const now=performance.now();
            if(!ended&&(final||now-last>=65)){
                const p=body.translation(),q=body.rotation();
                channel.send([p.x,p.y,p.z,Math.atan2(2*(q.x*q.z-q.w*q.y),1-2*(q.y*q.y+q.z*q.z)),score,+final]);
                last=now;ended=final;
            }
            return remote;
        }
    };
}
