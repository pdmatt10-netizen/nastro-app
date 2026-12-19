const $=id=>document.getElementById(id), aud=$('aud'), vid=$('vid');
let db,items=[],section='audio',cur=null,playSec='audio',url,vurl,pending;
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=(m='readonly')=>db.transaction('m',m).objectStore('m');
const other=s=>s==='audio'?'video':'audio', label=s=>s==='audio'?'Audio':'Video';
let view='',playPl='',reorder=false;
let pls=[];try{pls=JSON.parse(localStorage.getItem('pl'))||[]}catch{}
const savePls=()=>localStorage.setItem('pl',JSON.stringify(pls));
// una playlist è solo audio o solo video; i suoi brani restano anche se tolti dalla sezione
const list=(s,p=playPl)=>{const pl=pls.find(x=>x.id===p);
 if(pl)return pl.kind===s?pl.ids.map(id=>items.find(i=>i.id===id)).filter(i=>i&&!i.photo):[];
 return [...items].sort((a,b)=>(a.pos??a.id)-(b.pos??b.id)).filter(i=>i[s])};
const inPlaylist=(i,k)=>pls.some(p=>p.kind===k&&p.ids.includes(i.id));
vid.muted=true; // il suono viene sempre da "aud", il video è solo immagine

// Estrae la sola traccia audio dal video e la salva come file WAV
async function extract(file){
 try{
  const b=await new OfflineAudioContext(2,1,32000).decodeAudioData(await file.arrayBuffer());
  const n=2, len=b.length*n*2, v=new DataView(new ArrayBuffer(44+len));
  const txt=(o,s)=>[...s].forEach((c,k)=>v.setUint8(o+k,c.charCodeAt(0)));
  txt(0,'RIFF');v.setUint32(4,36+len,true);txt(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,n,true);
  v.setUint32(24,b.sampleRate,true);v.setUint32(28,b.sampleRate*n*2,true);v.setUint16(32,n*2,true);v.setUint16(34,16,true);txt(36,'data');v.setUint32(40,len,true);
  const ch=[b.getChannelData(0),b.getChannelData(b.numberOfChannels>1?1:0)];
  for(let i=0,o=44;i<b.length;i++)for(let c=0;c<n;c++,o+=2)v.setInt16(o,Math.max(-1,Math.min(1,ch[c][i]))*32767,true);
  return new Blob([v],{type:'audio/wav'});
 }catch{return null}
}
const busy=t=>{$('add').disabled=!!t;$('add').textContent=t||'Carica contenuti'};

async function init(){
 const o=indexedDB.open('nastro',1);o.onupgradeneeded=()=>o.result.createObjectStore('m',{keyPath:'id'});
 db=await req(o);items=await req(store().getAll());
 let mig=false;for(const p of pls)if(!p.kind){p.kind=p.ids.some(id=>items.find(i=>i.id===id)?.audio)?'audio':'video';mig=true}
 if(mig)savePls();
 render();
 navigator.storage?.persist?.();navigator.serviceWorker?.register('sw.js');
 // converte i video caricati in precedenza
 for(const i of items.filter(x=>!x.photo)){
  if(i.snd&&new Uint8Array(await i.snd.slice(22,23).arrayBuffer())[0]===2)continue;
  busy('Preparo: '+i.title.slice(0,18)+'…');
  i.snd=await extract(i.file);
  if(i.snd)await req(store('readwrite').put(i)).catch(()=>{});
 }
 busy();
 await shared();
}
function btn(text,fn,cls=''){const b=document.createElement('button');b.textContent=text;b.className=cls;b.onclick=fn;return b}
let plMode='',coverFor=null,thumbs=[];
function row(img,text,fn,hold){const b=btn('',fn,'row'),m=new Image();m.src=img||'icon-192.png';m.alt='';b.append(m,text);
 b.oncontextmenu=e=>{e.preventDefault();hold?.()};return b}
const empty=t=>$('list').insertAdjacentHTML('beforeend','<p>'+t+'</p>');
// elimina dal telefono i brani rimasti solo in una playlist che non esiste più
async function cleanup(){
 for(const i of items.filter(i=>!i.photo&&!i.audio&&!i.video&&!pls.some(p=>p.ids.includes(i.id))))await req(store('readwrite').delete(i.id));
 items=items.filter(i=>i.photo||i.audio||i.video||pls.some(p=>p.ids.includes(i.id)));
}
const delPl=async id=>{if(confirm('Eliminare la playlist? I brani presenti in Audio o Video restano.')){pls=pls.filter(p=>p.id!==id);view='';savePls();await cleanup();render()}};
function render(){
 if(!pls.some(p=>p.id===view))view='';
 $('head').textContent={audio:'Audio',video:'Video',playlist:'Playlist',foto:'Foto',stats:'Statistiche'}[section];
 $('mix').hidden=!(section==='audio'||(section==='playlist'&&view&&plMode==='audio'));
 $('list').innerHTML='';thumbs.forEach(URL.revokeObjectURL);thumbs=[];
 if(section==='foto')return photos();
 if(section==='stats')return stats();
 if(section==='playlist'&&!view){
  if(!plMode){for(const m of ['audio','video'])$('list').append(btn(label(m),()=>{plMode=m;render()},'big'));return}
  $('head').textContent='Playlist '+label(plMode).toLowerCase();
  $('list').append(btn('‹ Playlist',()=>{plMode='';render()}));
  const mine=pls.filter(p=>p.kind===plMode);
  for(const p of mine){const all=list(plMode,p.id);
   $('list').append(row(all[0]?.cover,`${p.name} · ${all.length}`,()=>{view=p.id;render()},()=>sheet([['Elimina playlist',()=>delPl(p.id)]])))}
  if(!mine.length)empty('Nessuna playlist. Tieni premuto un brano per crearne una.');
  return;
 }
 const inPl=section==='playlist', sec=inPl?plMode:section;
 const bar=document.createElement('div');bar.className='chips';
 if(inPl)bar.append(btn('‹ Playlist '+label(plMode).toLowerCase(),()=>{view='';render()}));
 else bar.append(btn('Tutti',()=>{view='';render()},view?'':'on'),...pls.filter(p=>p.kind===section).map(p=>btn(p.name,()=>{view=p.id;render()},view===p.id?'on':'')));
 bar.append(btn(reorder?'✓ Fine':'↕ Riordina',()=>{reorder=!reorder;render()}));
 if(view)bar.append(btn('🗑 Elimina playlist',()=>delPl(view)));
 $('list').append(bar);
 if(inPl)$('head').textContent=pls.find(p=>p.id===view).name;
 const l=list(sec,view);
 l.forEach((i,k)=>{
  const w=document.createElement('div');w.className='line';
  w.append(row(i.cover,i.title,()=>{playPl=view;play(i,sec)},()=>options(i)));
  if(reorder)w.append(btn('↑',()=>move(l,k,-1)),btn('↓',()=>move(l,k,1)));
  $('list').append(w);
 });
 if(!l.length)empty('Ancora niente qui.');
}
function photos(){
 $('list').append(btn('Carica foto',()=>$('pics').click(),'pri'));
 const g=document.createElement('div');g.className='grid';
 for(const i of items.filter(i=>i.photo)){
  const u=URL.createObjectURL(i.file),m=new Image();thumbs.push(u);m.src=u;m.alt=i.title;
  m.onclick=()=>{const d=$('view');d.innerHTML='';const big=new Image();big.src=u;
   d.append(big,btn('Chiudi',()=>d.close()),btn('Elimina',async()=>{if(!confirm('Eliminare la foto?'))return;
    await req(store('readwrite').delete(i.id));items=items.filter(x=>x!==i);d.close();render()}));d.showModal()};
  g.append(m);
 }
 $('list').append(g);
 if(!g.children.length)empty('Nessuna foto. Caricala o inviala a Nastro con Condividi.');
}
async function square(f){
 const m=await createImageBitmap(f),d=Math.min(m.width,m.height),c=document.createElement('canvas');c.width=c.height=512;
 c.getContext('2d').drawImage(m,(m.width-d)/2,(m.height-d)/2,d,d,0,0,512,512);return c.toDataURL('image/jpeg',.85);
}
function pickCover(i){coverFor=i;$('img').click()}
$('img').onchange=async e=>{const f=e.target.files[0],i=coverFor;e.target.value='';if(!f||!i)return;
 try{i.cover=await square(f)}catch{return alert('Immagine non leggibile.')}
 await req(store('readwrite').put(i));if(cur===i){$('cover').src=i.cover;meta()}render()};
$('chg').onclick=()=>{$('menu').close();pickCover(cur)};
async function move(l,k,n){
 const x=l[k],y=l[k+n];if(!y)return;
 const pl=pls.find(p=>p.id===view);
 if(pl){const a=pl.ids.indexOf(x.id),b=pl.ids.indexOf(y.id);[pl.ids[a],pl.ids[b]]=[pl.ids[b],pl.ids[a]];savePls()}
 else{const px=x.pos??x.id,py=y.pos??y.id;x.pos=py;y.pos=px;await req(store('readwrite').put(x));await req(store('readwrite').put(y))}
 render();
}
function sheet(choices){
 const d=$('pick');d.innerHTML='';
 for(const[t,f]of[...choices,['Annulla',()=>{}]])d.append(btn(t,()=>{d.close();f()}));
 if(!d.open)d.showModal();
}
function addTo(p,i){if(!p.ids.includes(i.id))p.ids.push(i.id);savePls();render()}
function options(i){
 const sec=section==='playlist'?plMode:section, mine=pls.filter(p=>p.kind===sec);
 const c=[['Cambia copertina',()=>pickCover(i)],['Aggiungi a nuova playlist',()=>{const n=prompt('Titolo della playlist')?.trim();if(!n)return;const p={id:'p'+Date.now(),name:n,kind:sec,ids:[]};pls.push(p);addTo(p,i)}]];
 if(mine.length)c.push(['Aggiungi a playlist già esistente',()=>sheet(mine.map(p=>[p.name,()=>addTo(p,i)]))]);
 if(i[sec]&&inPlaylist(i,sec))c.push([`Togli da ${label(sec).toLowerCase()} ma lascia in playlist`,async()=>{i[sec]=false;await req(store('readwrite').put(i));render()}]);
 if(view)c.push(['Rimuovi da questa playlist',()=>{const p=pls.find(x=>x.id===view);p.ids=p.ids.filter(x=>x!==i.id);savePls();cleanup().then(render)}]);
 sheet(c);
}
// file inviato all'app con "Condividi"
async function shared(){
 const c=await caches.open('share'),r=await c.match('shared');if(!r)return;
 const blob=await r.blob(),name=decodeURIComponent(r.headers.get('x-name')||'file');await c.delete('shared');
 ask(new File([blob],name,{type:blob.type}));
}
async function addPhoto(f){
 const i={id:Date.now(),title:f.name,file:f,photo:true,audio:false,video:false};
 try{await req(store('readwrite').put(i))}catch{return alert('Spazio insufficiente sul telefono.')}
 items.push(i);section='foto';view='';tabs();
}
function ask(f){if(f.type.startsWith('image'))return addPhoto(f);pending=f;$('title').value=f.name.replace(/\.[^.]+$/,'');$('imp').returnValue='';$('imp').showModal()}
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
$('pics').onchange=async e=>{const l=[...e.target.files];e.target.value='';for(const f of l)await addPhoto(f)};

$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)ask(f)};
$('imp').onclose=async()=>{const c=$('imp').returnValue;if(!c)return;
 const title=$('title').value.trim()||'Senza titolo',file=pending;busy('Carico…');
 const i={id:Date.now(),title,file,snd:await extract(file),cover:'',audio:c!=='video',video:c!=='audio'};
 if(file.type.startsWith('audio')){i.audio=true;i.video=false}else i.cover=await cover(file);
 busy();
 try{await req(store('readwrite').put(i))}catch{return alert('Spazio insufficiente sul telefono.')}
 if(!i.snd)alert('Non sono riuscito a estrarre l’audio: questo file potrebbe fermarsi quando esci dall’app.');
 items.push(i);section=c==='both'?section:c;tabs()};
function tabs(){document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.s===section));render()}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{section=b.dataset.s;view='';statCat='';reorder=false;tabs()});

let tracks=[],qkey='',shown='';
function play(i,s){
 playSec=s;
 let l=i.snd?list(s).filter(x=>x.snd):[i];
 if(shuffle&&s==='audio'&&i.snd){
  if(mix.length!==l.length||l.some(x=>!mix.includes(x.id))){
   const r=l.filter(x=>x!==i).map(x=>x.id);
   for(let k=r.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[r[k],r[j]]=[r[j],r[k]]}
   mix=[i.id,...r];
  }
  l=mix.map(id=>l.find(x=>x.id===id));
 }
 const key=l.map(x=>x.id).join();
 if(key!==qkey){
  qkey=key;let at=0;
  tracks=l.map(x=>{const dur=x.snd?(x.snd.size-44)/128000:0,t={item:x,start:at,dur};at+=dur;return t});
  let src=i.file;
  if(i.snd){
   // un unico file WAV con tutti i brani: al cambio canzone non si riavvia nulla
   const len=l.reduce((n,x)=>n+x.snd.size-44,0), h=new DataView(new ArrayBuffer(44));
   const txt=(o,t)=>[...t].forEach((c,k)=>h.setUint8(o+k,c.charCodeAt(0)));
   txt(0,'RIFF');h.setUint32(4,36+len,true);txt(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,2,true);
   h.setUint32(24,32000,true);h.setUint32(28,128000,true);h.setUint16(32,4,true);h.setUint16(34,16,true);txt(36,'data');h.setUint32(40,len,true);
   src=new Blob([h,...l.map(x=>x.snd.slice(44))],{type:'audio/wav'});
  }
  const old=url;url=URL.createObjectURL(src);aud.src=url;aud.loop=!!i.snd;
  if(old)setTimeout(()=>URL.revokeObjectURL(old),5000);
 }
 aud.currentTime=tracks.find(t=>t.item.id===i.id).start+.01;
 aud.play().catch(()=>{});
 $('player').hidden=false;shown='';show(i);
}
let shuffle=false,mix=[];
$('mix').onclick=()=>{
 shuffle=!shuffle;mix=[];$('mix').classList.toggle('on',shuffle);$('mix').setAttribute('aria-pressed',shuffle);
 if(cur&&playSec==='audio'&&!aud.paused){const p=now().pos;qkey='';play(cur,'audio');$('player').hidden=true;aud.currentTime=tracks.find(t=>t.item===cur).start+p}
 else qkey='';
};
function show(i){
 cur=i;if(shown===i.id+playSec)return;shown=i.id+playSec;
 const old=vurl;vurl=playSec==='video'?URL.createObjectURL(i.file):null;
 if(vurl)vid.src=vurl;else{vid.pause();vid.removeAttribute('src')}
 if(old)setTimeout(()=>URL.revokeObjectURL(old),5000);
 $('cover').hidden=playSec!=='audio';vid.hidden=playSec!=='video';
 $('cover').src=i.cover||'icon-512.png';$('name').textContent=i.title;meta();
}
// brano in cui ci si trova, con posizione e durata relative
function now(){
 let t=tracks[0];for(const x of tracks)if(aud.currentTime>=x.start)t=x;
 const dur=t?.dur||aud.duration||0;
 return{t,dur,pos:Math.max(0,aud.currentTime-(t?.start||0))};
}
const seekTo=p=>{const{t,dur}=now();if(t&&dur)aud.currentTime=t.start+Math.max(0,Math.min(dur-.2,p))};
function meta(){if(!('mediaSession' in navigator)||!cur)return;
 navigator.mediaSession.metadata=new MediaMetadata({title:cur.title,artist:'Nastro · '+label(playSec),artwork:[{src:cur.cover||'icon-512.png',sizes:'512x512'}]});}
function step(n){const l=tracks.length>1?tracks.map(t=>t.item):list(playSec);if(!l.length)return;const k=l.findIndex(i=>i.id===cur?.id);play(l[(k+n+l.length)%l.length],playSec)}
function sync(){
 if(playSec!=='video'||document.hidden||!vurl)return;
 const p=now().pos;if(Math.abs(vid.currentTime-p)>.3)vid.currentTime=p;
 if(aud.paused)vid.pause();else if(vid.paused)vid.play().catch(()=>{});
}
const skip=n=>seekTo(now().pos+n);
$('pp').onclick=()=>aud.paused?aud.play():aud.pause();
$('rw').onclick=()=>skip(-10);$('fw').onclick=()=>skip(10);$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
const fmt=s=>isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
const state=s=>{if('mediaSession' in navigator)navigator.mediaSession.playbackState=s};
aud.ontimeupdate=()=>{
 const{t,pos,dur}=now();if(!t)return;
 if(t.item!==cur)show(t.item);
 count(t.item);
 $('t').textContent=fmt(pos);$('d').textContent=fmt(dur);$('seek').value=pos/dur*100||0;
 try{if(dur)navigator.mediaSession?.setPositionState({duration:dur,position:Math.min(pos,dur),playbackRate:1})}catch{}
 sync();
};
aud.onplay=()=>{$('pp').textContent='❚❚';state('playing');sync()};
aud.onpause=()=>{$('pp').textContent='▶';if(!aud.ended)state('paused');sync()};
aud.onended=()=>step(1);
$('seek').oninput=e=>seekTo(e.target.value/100*now().dur);
if('mediaSession' in navigator){const h={play:()=>aud.play(),pause:()=>aud.pause(),previoustrack:()=>step(-1),nexttrack:()=>step(1),seekto:d=>seekTo(d.seekTime)};
 for(const k in h)navigator.mediaSession.setActionHandler(k,h[k])}
document.addEventListener('visibilitychange',sync);
$('back').onclick=()=>{$('player').hidden=true};
$('more').onclick=()=>{const o=other(playSec);$('copy').textContent=`Carica anche su "${label(o)}"`;$('copy').hidden=cur[o];
 $('del').textContent=`Rimuovi da "${label(playSec)}"`;$('menu').returnValue='';$('menu').showModal()};
$('menu').onclose=async()=>{const a=$('menu').returnValue;if(!a)return;
 if(a==='copy')cur[other(playSec)]=true;
 if(a==='ren'){const t=prompt('Nuovo titolo',cur.title)?.trim();if(t){cur.title=t;$('name').textContent=t;meta()}}
 if(a==='del'){cur[playSec]=false;for(const p of pls)if(p.kind===playSec)p.ids=p.ids.filter(x=>x!==cur.id);savePls();aud.pause();aud.removeAttribute('src');tracks=[];qkey='';$('player').hidden=true}
 if(cur.audio||cur.video||pls.some(p=>p.ids.includes(cur.id)))await req(store('readwrite').put(cur));
 else{await req(store('readwrite').delete(cur.id));items=items.filter(i=>i!==cur)}
 render()};
// statistiche: secondi ascoltati per giorno, sezione, brano e playlist
let st={},last=0,saved=0,statCat='';try{st=JSON.parse(localStorage.getItem('st'))||{}}catch{}
const dk=d=>`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
const saveStats=()=>{try{localStorage.setItem('st',JSON.stringify(st))}catch{}};
function count(i){
 const d=aud.currentTime-last;last=aud.currentTime;if(aud.paused||aud.seeking||d<=0||d>2)return;
 const day=st[dk(new Date())]??={};
 for(const c of [playSec,playPl&&'playlist']){if(!c)continue;
  const o=day[c]??={t:0,i:{},p:{}};o.t+=d;o.i[i.id]=(o.i[i.id]||0)+d;if(playPl)o.p[playPl]=(o.p[playPl]||0)+d}
 if(Date.now()-saved>5000){saved=Date.now();saveStats()}
}
aud.addEventListener('pause',saveStats);document.addEventListener('visibilitychange',saveStats);
const tm=s=>s<60?Math.round(s)+' s':s<3600?Math.floor(s/60)+' min':Math.floor(s/3600)+' h '+Math.floor(s%3600/60)+' min';
const secs=d=>st[dk(d)]?.[statCat]?.t||0, ago=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-n);return d};
const sum=a=>a.reduce((x,y)=>x+y,0);
const bars=rows=>{const m=Math.max(1,...rows.map(r=>r[1]));return rows.map(([n,v])=>`<div class="bar"><span>${n}</span><i style="width:${v/m*45}%"></i>${tm(v)}</div>`).join('')};
function best1(k,names){
 const t={};for(const d of Object.values(st))for(const[id,v]of Object.entries(d[statCat]?.[k]||{}))t[id]=(t[id]||0)+v;
 const best=Object.entries(t).filter(([id])=>names(id)).sort((a,b)=>b[1]-a[1])[0];
 return best?[names(best[0]),tm(best[1])]:['Ancora nessun dato',''];
}
function card(html,tag='div'){const e=document.createElement(tag);e.className='card';e.innerHTML=html;$('list').append(e);return e}
function fav(title,[name,time]){const e=card('<small></small><h3></h3><small></small>');const[a,n,c]=e.children;a.textContent=title;n.textContent=name;c.textContent=time}
function stats(){
 if(!statCat){for(const[c,n]of[['audio','Audio'],['video','Video'],['playlist','Playlist']])$('list').append(btn(n,()=>{statCat=c;render()},'big'));return}
 $('head').textContent={audio:'Audio',video:'Video',playlist:'Playlist'}[statCat];
 $('list').append(btn('‹ Statistiche',()=>{statCat='';render()}));
 // blocchi fissi di 3 giorni, l'ultimo è quello in corso
 const now3=new Date(), num=Math.floor(Date.UTC(now3.getFullYear(),now3.getMonth(),now3.getDate())/864e5), off=num%3;
 const blocks=[5,4,3,2,1,0].map(b=>{const start=off+b*3,days=[0,1,2].map(k=>ago(start-k));const f=days[0];return[`${f.getDate()}/${f.getMonth()+1}`,sum(days.map(secs))]});
 const p=blocks[4][1],c=blocks[5][1];
 card(`<b>Ogni 3 giorni</b><p>${p?`Blocco in corso: ${c>=p?'+':''}${Math.round((c-p)/p*100)}% sul precedente`:'Il confronto appare dopo i primi 3 giorni'}</p>${bars(blocks)}`);
 fav('Brano più ascoltato',best1('i',id=>items.find(i=>i.id==id)?.title));
 fav('Playlist più ascoltata',best1('p',id=>pls.find(x=>x.id===id)?.name));
 card(`<b>Oggi: ${tm(secs(new Date()))}</b>`);
 const monday=(new Date().getDay()+6)%7;
 const week=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'].map((n,k)=>[n,secs(ago(monday-k))]);
 card(`<summary><b>Settimana: ${tm(sum(week.map(r=>r[1])))}</b></summary>${bars(week)}`,'details');
 const month=[0,0,0,0];for(let g=1;g<=now3.getDate();g++)month[Math.min(3,Math.floor((g-1)/7))]+=secs(new Date(now3.getFullYear(),now3.getMonth(),g,12));
 card(`<summary><b>Mese: ${tm(sum(month))}</b></summary>${bars(month.map((v,k)=>[`Settimana ${k+1}`,v]))}<small>La settimana 4 va dal giorno 22 a fine mese.</small>`,'details');
}
init();
