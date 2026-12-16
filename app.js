const $=id=>document.getElementById(id), aud=$('aud'), vid=$('vid');
let db,items=[],section='audio',cur=null,playSec='audio',media=aud,url,pending,seekTimer=null,retryTimer=null,wantPlay=false,userPaused=false,resumeTimer=null;
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=(m='readonly')=>db.transaction('m',m).objectStore('m');
const other=s=>s==='audio'?'video':'audio', label=s=>s==='audio'?'Audio':'Video';
const list=s=>items.filter(i=>i[s]);
async function init(){
 const o=indexedDB.open('nastro',1);o.onupgradeneeded=()=>o.result.createObjectStore('m',{keyPath:'id'});
 db=await req(o);items=await req(store().getAll());render();
 navigator.storage?.persist?.();navigator.serviceWorker?.register('sw.js');
}
function render(){
 $('head').textContent=label(section);$('list').innerHTML='';
 for(const i of list(section)){
  const b=document.createElement('button');b.className='row';
  const img=new Image();img.src=i.cover||'icon-192.png';img.alt='';
  b.append(img,i.title);b.onclick=()=>play(i,section);$('list').append(b);
 }
 if(!list(section).length)$('list').innerHTML='<p>Ancora niente qui. Carica un video dalla galleria.</p>';
}
function cover(file){return new Promise(ok=>{
 const v=document.createElement('video'),u=URL.createObjectURL(file);
 const done=c=>{clearTimeout(to);URL.revokeObjectURL(u);ok(c)},to=setTimeout(()=>done(''),6000);
 v.muted=true;v.playsInline=true;v.preload='auto';
 v.onloadeddata=()=>v.currentTime=Math.min(1,v.duration/2||0);
 v.onseeked=()=>{const s=Math.min(v.videoWidth,v.videoHeight),c=document.createElement('canvas');c.width=c.height=512;
  c.getContext('2d').drawImage(v,(v.videoWidth-s)/2,(v.videoHeight-s)/2,s,s,0,0,512,512);done(c.toDataURL('image/jpeg',.8))};
 v.onerror=()=>done('');v.src=u;v.load();
})}
$('add').onclick=()=>$('file').click();
$('file').onchange=e=>{pending=e.target.files[0];e.target.value='';if(!pending)return;
 $('title').value=pending.name.replace(/\.[^.]+$/,'');$('imp').returnValue='';$('imp').showModal()};
$('imp').onclose=async()=>{const c=$('imp').returnValue;if(!c)return;
 const i={id:Date.now(),title:$('title').value.trim()||'Senza titolo',file:pending,cover:await cover(pending),audio:c!=='video',video:c!=='audio'};
 try{await req(store('readwrite').put(i))}catch{return alert('Spazio insufficiente sul telefono.')}
 items.push(i);section=c==='both'?section:c;tabs()};
function tabs(){document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.s===section));render()}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{section=b.dataset.s;tabs()});

function clearSeekTimer(){if(seekTimer){clearTimeout(seekTimer);seekTimer=null}}
function clearRetryTimer(){if(retryTimer){clearTimeout(retryTimer);retryTimer=null}}
function clearResumeTimer(){if(resumeTimer){clearInterval(resumeTimer);resumeTimer=null}}
function setPlaybackState(state){
 if('mediaSession' in navigator){
  try{navigator.mediaSession.playbackState=state}catch{}
 }
}
function setPos(el,pos){
 clearSeekTimer();
 const apply=()=>{try{el.currentTime=pos}catch{}};
 if(el.readyState>=1){apply()}
 else{
  const onMeta=()=>apply();
  el.addEventListener('loadedmetadata',onMeta,{once:true});
  seekTimer=setTimeout(()=>{el.removeEventListener('loadedmetadata',onMeta)},4000);
 }
}
function startMedia(el=media){
 if(!el)return;
 wantPlay=true;
 userPaused=false;
 setPlaybackState('playing');
 clearRetryTimer();
 const attempt=()=>{
  if(!wantPlay||userPaused||media!==el)return;
  const p=el.play();
  if(p&&typeof p.catch==='function'){
   p.catch(()=>{
    if(!wantPlay||userPaused||media!==el)return;
    retryTimer=setTimeout(attempt,350);
   });
  }
 };
 attempt();
}
function pauseMedia(el=media){
 wantPlay=false;
 userPaused=true;
 clearRetryTimer();
 clearResumeTimer();
 setPlaybackState('paused');
 try{el.pause()}catch{}
}
function play(i,s,at=0){
 const prevUrl=url;
 clearRetryTimer();
 try{media.pause()}catch{}
 cur=i;playSec=s;media=aud;
 const nextUrl=URL.createObjectURL(i.file);
 url=nextUrl;
 media.src=nextUrl;
 media.load();
 if(at)setPos(media,at);
 $('player').hidden=false;$('cover').hidden=false;vid.hidden=true;
 $('cover').src=i.cover||'icon-512.png';$('name').textContent=i.title;meta();
 startMedia(media);
 if(prevUrl)setTimeout(()=>URL.revokeObjectURL(prevUrl),2000);
}
function meta(){if(!('mediaSession' in navigator)||!cur)return;
 navigator.mediaSession.metadata=new MediaMetadata({title:cur.title,artist:'Nastro · '+label(playSec),artwork:[{src:cur.cover||'icon-512.png',sizes:'512x512'}]});}
function step(n){
 const l=list(playSec);
 if(!l.length)return;
 const k=l.findIndex(i=>i.id===cur?.id);
 const nextIdx=k>=0?(k+n+l.length)%l.length:0;
 play(l[nextIdx],playSec);
}
const toggle=()=>{if(media.paused){startMedia(media)}else{pauseMedia(media)}},
 skip=n=>media.currentTime=Math.max(0,Math.min(media.duration||0,media.currentTime+n));
$('pp').onclick=toggle;$('rw').onclick=()=>skip(-10);$('fw').onclick=()=>skip(10);$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
const fmt=s=>isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
for(const m of [aud,vid]){
 m.ontimeupdate=()=>{if(m!==media)return;$('t').textContent=fmt(m.currentTime);$('d').textContent=fmt(m.duration);$('seek').value=m.currentTime/m.duration*100||0};
 m.onplay=()=>{if(m===media){wantPlay=true;userPaused=false;clearRetryTimer();$('pp').textContent='❚❚';setPlaybackState('playing');meta()}};
 m.onpause=()=>{
  if(m===media){
   $('pp').textContent='▶';
   if(userPaused){setPlaybackState('paused');return}
   if(wantPlay){
    setPlaybackState('playing');
    setTimeout(()=>{if(wantPlay&&!userPaused&&media===m&&m.paused)m.play().catch(()=>{})},250);
   }
  }
 };
 m.onended=()=>{if(m===media&&!userPaused){wantPlay=true;step(1)}};
}
$('seek').oninput=e=>{if(media.duration)media.currentTime=e.target.value/100*media.duration};
if('mediaSession' in navigator){
 const h={
  play:()=>startMedia(media),
  pause:()=>pauseMedia(media),
  previoustrack:()=>step(-1),
  nexttrack:()=>step(1)
 };
 for(const k in h)navigator.mediaSession.setActionHandler(k,h[k]);
}
document.addEventListener('visibilitychange',()=>{
 clearResumeTimer();
 if(document.hidden&&wantPlay&&!userPaused&&media){
  resumeTimer=setInterval(()=>{
   if(!wantPlay||userPaused||!media){clearResumeTimer();return}
   if(media.paused)media.play().catch(()=>{});
  },1200);
 }else if(!document.hidden&&wantPlay&&!userPaused&&media&&media.paused){
  startMedia(media);
 }
});
$('back').onclick=()=>{$('player').hidden=true};
$('more').onclick=()=>{const o=other(playSec);$('copy').textContent=`Carica anche su "${label(o)}"`;$('copy').hidden=cur[o];
 $('del').textContent=`Rimuovi da "${label(playSec)}"`;$('menu').returnValue='';$('menu').showModal()};
$('menu').onclose=async()=>{const a=$('menu').returnValue;if(!a)return;
 if(a==='copy')cur[other(playSec)]=true;
 if(a==='ren'){const t=prompt('Nuovo titolo',cur.title)?.trim();if(t){cur.title=t;$('name').textContent=t;meta()}}
 if(a==='del'){cur[playSec]=false;pauseMedia(media);$('player').hidden=true}
 if(cur.audio||cur.video)await req(store('readwrite').put(cur));
 else{await req(store('readwrite').delete(cur.id));items=items.filter(i=>i!==cur)}
 render()};
init();
