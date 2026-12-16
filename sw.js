/* Offline mode. Registered only while "Offline mode" is on in Settings; switching it off
   unregisters this worker and deletes every cache below. Private/encrypted files are never cached. */
const V='dawra-v2',D='dawra-data-v1';
const SHELL=['./','./index.html','./manifest.json'];
const LIBS=['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js','https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js','https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'];
self.addEventListener('install',e=>{e.waitUntil((async()=>{const c=await caches.open(V);await Promise.all([...SHELL,...LIBS].map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})));self.skipWaiting()})())});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==V&&k!==D)await caches.delete(k);await self.clients.claim()})())});
const timeout=(p,ms)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout')),ms);p.then(v=>{clearTimeout(t);res(v)},e=>{clearTimeout(t);rej(e)})});
async function cacheFirst(req,name,key){
  const c=await caches.open(name),hit=await c.match(key||req,{ignoreVary:true});if(hit)return hit;
  const r=await fetch(req);if(r&&(r.ok||r.type==='opaque'))c.put(key||req,r.clone());return r;
}
/* app shell: answer instantly from cache, refresh it in the background for the next visit */
async function swr(e,key){
  const req=e.request,c=await caches.open(V),hit=await c.match(key,{ignoreSearch:true,ignoreVary:true});
  const net=fetch(req).then(r=>{if(r&&r.ok)c.put(key,r.clone());return r}).catch(()=>null);
  if(hit){e.waitUntil(net);return hit}
  const r=await net;if(r)return r;
  const f=await c.match('./index.html',{ignoreSearch:true});if(f)return f;
  return Response.error();
}
/* book data: fast network (2.5 s) else the saved copy; saved copy straight away when offline */
async function netFirst(req,key){
  const c=await caches.open(D),hit=await c.match(key,{ignoreVary:true});
  if(hit&&!self.navigator.onLine)return hit;
  try{const r=await (hit?timeout(fetch(req),2500):fetch(req));if(r&&r.ok)c.put(key,r.clone());return r}
  catch(err){if(hit)return hit;throw err}
}
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.hostname==='cdnjs.cloudflare.com'||u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){e.respondWith(cacheFirst(r,V));return}
  if(u.origin===location.origin){e.respondWith(swr(e,r.mode==='navigate'?new Request(u.origin+u.pathname):r));return}
  if(u.hostname.endsWith('workers.dev')){
    if(u.pathname.includes('/_'))return;                       /* sync links, account list, encrypted notes: never cached */
    const raw=(r.headers.get('Accept')||'').includes('raw'),key=new Request(u.origin+u.pathname+'?acc='+(raw?'raw':'json'));
    if(u.pathname.endsWith('/book.pdf'))e.respondWith(cacheFirst(r,D,key));
    else if(raw||u.pathname.split('/').length<=4)e.respondWith(netFirst(r,key));
  }
});
