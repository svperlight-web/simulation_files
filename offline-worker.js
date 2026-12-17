// Keep the version and the static module URLs in step with index.html.
const cacheName='fuel-lab-offline-84-physics';
const scope=self.registration.scope;
const home=new URL('./',scope).href;
const index=new URL('index.html',scope).href;
const marker=new URL('offline-complete',scope).href;
const remoteField='https://raw.githubusercontent.com/svperlight-web/FortFRC/727daf200bb0b9588ab75945c98d8be33027fb95/assets/rebuilt/field.glb';
const urls=[
    'motor.js?v=1','arena-play.js?v=1','duel.js?v=1','peer.min.js',
    'fixed-clock.js?v=1','field-culling.js?v=1',
    'index.html','style.css?v=29','game.js?v=84','three.module.js','rapier.js','render-quality.js?v=2','match-mode.js?v=6','practice.js?v=2','drive-options.js?v=1','session-ui.js?v=2','chase-view.js?v=1','garage-view.js?v=10','robot-showcase.webp?v=1','menu-field.webp?v=2','garage-field.webp?v=1','team-badges.webp?v=1',
    'fuel-flow.js?v=27','foam-contact.js?v=1','contact-transport.js?v=1','mechanism-physics.js?v=1','hopper-floor.js?v=2','hopper-net.js?v=4','hub.js?v=3','hub.js?v=2',
    'field-fuel.js?v=2','fort-field.js?v=17','fort-field.js?v=19','lighting.js?v=1','shooters.js?v=18','arena.js?v=27',
    'menu.js?v=58','environments.js?v=17','RoomEnvironment.js','driver-records.js?v=1','records-ui.js?v=1','start-spot.js?v=1','robot.js?v=42','physics.js?v=25','lite-view.js?v=8','free-camera.js?v=1',
    'offline.js?v=1','capacity.js?v=2','fleet.json?v=18','GLTFLoader.js','BufferGeometryUtils.js','meshopt_decoder.module.js','meshopt_simplifier.js',
    'hopper-fabric.glb',...['581','1114','1425','1678','1690','1706','4915','5000','6328','6800','7769','9072'].map(id=>id+'.glb?v=3')
].map(path=>new URL(path,scope).href);
const fieldUrl=new URL(home).hostname.endsWith('.github.io')?remoteField:new URL('fort-field.glb',scope).href;
urls.push(fieldUrl);
const assets=new Set(urls);
const assetPaths=new Set(urls.map(url=>url.split('?')[0]));

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>{
    event.waitUntil(self.clients.claim().then(()=>refreshSavedGame()).catch(()=>{}));
});

let saving;
const previousNames=async()=> (await caches.keys()).filter(name=>
    name!==cacheName&&name.startsWith('fuel-lab-offline-')).reverse();
function startSave(report=()=>{}){
    saving??=saveGame(report).finally(()=>{saving=null;});
    return saving;
}
async function refreshSavedGame(){
    const current=await caches.has(cacheName)&&await (await caches.open(cacheName)).match(marker);
    if(current)return;
    for(const name of await previousNames()){
        if(await (await caches.open(name)).match(marker)){
            // Continue serving the saved release until the refreshed one is complete.
            await startSave();
            return;
        }
    }
}
async function saveGame(report){
    const cache=await caches.open(cacheName);
    if(await cache.match(marker))return;
    let done=0;
    // Limit concurrent model downloads on phones and flaky connections.
    for(let i=0;i<urls.length;i+=3){
        await Promise.all(urls.slice(i,i+3).map(async url=>{
            if(!await cache.match(url))await cache.add(new Request(url,{cache:'reload'}));
            report(++done+'/'+urls.length);
        }));
    }
    await cache.put(marker,new Response('saved'));
    for(const name of await caches.keys()){
        if(name!==cacheName&&name.startsWith('fuel-lab-offline-'))await caches.delete(name);
    }
}

self.addEventListener('message',event=>{
    const port=event.ports[0];
    if(!port)return;
    if(event.data?.type==='status'){
        event.waitUntil(caches.has(cacheName).then(async exists=>{
            const saved=Boolean((exists&&await (await caches.open(cacheName)).match(marker))||
                await previousSavedAsset(index));
            port.postMessage({saved});
        }).catch(()=>port.postMessage({error:'Offline storage unavailable'})));
    }
    if(event.data?.type==='save'){
        event.waitUntil(startSave(progress=>port.postMessage({progress})).then(()=>port.postMessage({saved:true}),
            ()=>port.postMessage({error:'Download incomplete'})));
    }
});

async function previousSavedAsset(url){
    for(const name of await previousNames()){
        const cache=await caches.open(name);
        if(await cache.match(marker)){
            const response=await cache.match(url);
            if(response)return response;
        }
    }
}
async function cached(url){
    if(await caches.has(cacheName)){
        const cache=await caches.open(cacheName);
        if(url!==index||await cache.match(marker)){
            const response=await cache.match(url);
            if(response)return response;
        }
    }
    return previousSavedAsset(url);
}
let lastRefresh=0;
self.addEventListener('fetch',event=>{
    const {request}=event;
    if(request.method!=='GET')return;
    const url=new URL(request.url);
    const page=url.href.split('?')[0];
    if(request.mode==='navigate'&&(page===home||page===index)){
        const online=fetch(request).catch(()=>null);
        event.respondWith((async()=>{
            const response=await online;
            if(response?.ok)return response;
            return await cached(index)??response??Response.error();
        })());
        event.waitUntil(online.then(response=>{
            const now=Date.now();
            if(!response?.ok||now-lastRefresh<30000)return;
            lastRefresh=now;
            return refreshSavedGame().catch(()=>{});
        }));
    }else if(assetPaths.has(page)){
        event.respondWith((async()=>{
            if(assets.has(url.href)&&await caches.has(cacheName)){
                const current=await (await caches.open(cacheName)).match(url.href);
                if(current)return current;
            }
            const response=await fetch(request).catch(()=>null);
            if(response?.ok)return response;
            return await previousSavedAsset(url.href)??response??Response.error();
        })());
    }
});
