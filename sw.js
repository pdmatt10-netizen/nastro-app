const F=['./','index.html','app.js','manifest.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open('n10').then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method==='POST'&&new URL(e.request.url).pathname.endsWith('/share'))
  return e.respondWith((async()=>{
   const f=(await e.request.formData()).get('file');
   if(f)await (await caches.open('share')).put('shared',new Response(f,{headers:{'content-type':f.type,'x-name':encodeURIComponent(f.name)}}));
   return Response.redirect('./',303);
  })());
 e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});
