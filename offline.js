export function initOffline(){
    const button=document.getElementById('save-offline');
    const status=document.getElementById('offline-status');
    const area=button.closest('[data-offline]');
    if(!('serviceWorker' in navigator)||!/^https?:$/.test(location.protocol))return;
    area.hidden=false;

    function ask(worker,type,report){
        return new Promise((resolve,reject)=>{
            const channel=new MessageChannel();
            channel.port1.onmessage=({data})=>{
                if(data.progress){report?.(data.progress);return;}
                channel.port1.close();
                if(data.error)reject(new Error(data.error));
                else resolve(data.saved);
            };
            worker.postMessage({type},[channel.port2]);
        });
    }

    const ready=navigator.serviceWorker.register('./offline-worker.js')
        .then(()=>navigator.serviceWorker.ready)
        .then(registration=>registration.active);
    ready.then(worker=>ask(worker,'status')).then(saved=>{
        if(saved)status.textContent='Saved on this device for offline play.';
    }).catch(()=>{
        button.disabled=true;
        status.textContent='Offline storage is unavailable in this browser.';
    });

    button.onclick=async()=>{
        button.disabled=true;
        status.textContent='Saving the field and robot models…';
        try{
            await ask(await ready,'save',progress=>{
                status.textContent='Saving game files '+progress+'…';
            });
            status.textContent='Saved on this device. Reopen this play link to play offline.';
        }catch{
            status.textContent='The offline download was interrupted. Try again while connected.';
        }finally{button.disabled=false;}
    };
}
