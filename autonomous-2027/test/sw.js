const CACHE='cubelink-car-2027-rc1-v2';
const assets=["./", "./Blockly-LICENSE.txt", "./course.js", "./app.js", "./blockly.min.js", "./engine.js", "./icon192.png", "./icon512.png", "./index.html", "./ko.js", "./manifest.webmanifest", "./media/1x1.gif", "./media/dropdown-arrow.svg", "./media/handclosed.cur", "./media/handdelete.cur", "./media/handopen.cur", "./media/pilcrow.png", "./media/quote0.png", "./media/quote1.png", "./media/sprites.png", "./media/sprites.svg", "./offline.js", "./style.css"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return;
 e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request))||fetch(e.request)));});
