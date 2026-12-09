// Keep the version and the static module URLs in step with index.html.
const cacheName='fuel-lab-offline-45.4';
const scope=self.registration.scope;
const home=new URL('./',scope).href;
const index=new URL('index.html',scope).href;
const marker=new URL('offline-complete',scope).href;
const remoteField='https://raw.githubusercontent.com/svperlight-web/FortFRC/727daf200bb0b9588ab75945c98d8be33027fb95/assets/rebuilt/field.glb';
const urls=[
    'index.html','style.css?v=17','game.js?v=45.4','three.module.js','rapier.js',
    'fuel-flow.js?v=17','hopper-floor.js','hopper-net.js?v=1','hub.js?v=3','hub.js?v=2',
    'field-fuel.js?v=2','fort-field.js?v=4','shooters.js?v=16','arena.js?v=27',
    'menu.js?v=31','RoomEnvironment.js','robot.js?v=30','physics.js?v=24','lite-view.js?v=1',
    'offline.js?v=1','fleet.json?v=14','GLTFLoader.js','BufferGeometryUtils.js','meshopt_decoder.module.js',
    'hopper-fabric.glb',...['581','1114','1425','1678','1690','1706','4915','5000','6328','7769','9072'].map(id=>id+'.glb')
].map(path=>new URL(path,scope).href);
const fieldUrl=new URL(home).hostname.endsWith('.github.io')?remoteField:new URL('fort-field.glb',scope).href;
urls.push(fieldUrl);
const assets=new Set(urls);

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

let saving;
async function saveGame(report){
    const cache=await caches.open(cacheName);
    if(await cache.match(marker))return;
    let done=0;
    // Limit concurrent model downloads on phones and flaky connections.
    for(let i=0;i<urls.length;i+=3){
        await Promise.all(urls.slice(i,i+3).map(async url=>{
            if(!await cache.match(url))await cache.add(url);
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
            const saved=exists&&Boolean(await (await caches.open(cacheName)).match(marker));
            port.postMessage({saved});
        }).catch(()=>port.postMessage({error:'Offline storage unavailable'})));
    }
    if(event.data?.type==='save'){
        saving??=saveGame(progress=>port.postMessage({progress})).finally(()=>{saving=null;});
        event.waitUntil(saving.then(()=>port.postMessage({saved:true}),
            ()=>port.postMessage({error:'Download incomplete'})));
    }
});

async function cached(url){
    if(!await caches.has(cacheName))return undefined;
    return (await caches.open(cacheName)).match(url);
}
self.addEventListener('fetch',event=>{
    const {request}=event;
    if(request.method!=='GET')return;
    const url=new URL(request.url);
    const page=url.href.split('?')[0];
    if(request.mode==='navigate'&&(page===home||page===index)){
        event.respondWith((async()=>{
            const response=await fetch(request).catch(()=>null);
            if(response?.ok)return response;
            return await cached(index)??response??Response.error();
        })());
    }else if(assets.has(url.href)){
        event.respondWith((async()=>await cached(url.href)??fetch(request))());
    }
});
