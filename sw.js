const C='galenica-v4';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','app.js','style.css','collegamenti.js','bersagli.js','ui-collegamenti.js','ui-bersagli.js','data/bersagli.json','data/fonti-collegate.json','data/collegati/manuale-micologia.json','manifest.webmanifest','icons/icon.svg','data/index.json'])));self.skipWaiting()});
self.addEventListener('fetch',e=>{e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request)))});
