'use strict';
const STAGES=['Na fila','Esboço / Tracing','Pintura','Pronto','Entregue'];
const PAYS=['Evento / Cortesia','Sinal pago','Pago','Em falta'];
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- IndexedDB ---------- */
let db;
const open=()=>new Promise((res,rej)=>{const r=indexedDB.open('pincelive',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('events',{keyPath:'id'});r.result.createObjectStore('works',{keyPath:'id'})};
  r.onsuccess=()=>{db=r.result;res()};r.onerror=()=>rej(r.error)});
const tx=(s,m,f)=>new Promise((res,rej)=>{const t=db.transaction(s,m),st=t.objectStore(s),q=f(st);t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)});
const all=s=>tx(s,'readonly',st=>st.getAll());
const put=(s,o)=>tx(s,'readwrite',st=>st.put(o));
const del=(s,id)=>tx(s,'readwrite',st=>st.delete(id));

/* ---------- state ---------- */
let events=[],works=[],view={name:'home'},filter='all',urls=[];
const load=async()=>{events=(await all('events')).sort((a,b)=>b.date.localeCompare(a.date));works=await all('works')};
const wOf=id=>works.filter(w=>w.eventId===id).sort((a,b)=>b.created-a.created);
const status=e=>{const w=wOf(e.id);if(!w.length)return'new';return w.every(x=>x.stage===4)?'done':'run'};
const fmt=d=>{const[y,m,dd]=d.split('-');return`${dd}/${m}/${y.slice(2)}`};
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.remove('hidden');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.add('hidden'),2200)};
const imgUrl=b=>{if(!b)return'';const u=URL.createObjectURL(b);urls.push(u);return u};

/* ---------- render ---------- */
async function render(){
  urls.forEach(URL.revokeObjectURL);urls=[];
  await load();
  $('#btnBack').classList.toggle('hidden',view.name==='home');
  const app=$('#app');
  if(view.name==='home'){
    const d=new Date(),ds=d.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    app.innerHTML=`<h1>Olá, Adm</h1><p class="date">${ds[0].toUpperCase()+ds.slice(1)}</p>
    <div class="banner">Dudinha Linda<i>→</i></div><h2>Seus eventos</h2>
    ${events.length?`<div class="tl">${events.map(e=>{const s=status(e),n=wOf(e.id).length;
      const lbl=s==='run'?`<span class="st-run">Em andamento</span> · ${n} obras`:s==='done'?`<span class="st-done">Concluído</span> · ${n} obras`:'Não iniciado · sem obras';
      return`<div class="card" data-ev="${e.id}"><span class="dot ${s}"></span><div class="ico ${s}">${s==='done'?'✓':s==='run'?'🖌':'🕒'}</div>
      <div class="ct"><b>${esc(e.name)}</b><small>${lbl}</small></div><div class="dt">📅<br>${fmt(e.date)}</div></div>`}).join('')}</div>`
      :'<div class="empty">Nenhum evento ainda.<br>Toque em + para criar o primeiro.</div>'}`;
  }else{
    const e=events.find(x=>x.id===view.id);if(!e){view={name:'home'};return render()}
    const ws=wOf(e.id),shown=ws.filter(w=>filter==='all'||w.stage===+filter);
    app.innerHTML=`<h1>${esc(e.name)}</h1><p class="date">${fmt(e.date)} · ${ws.length} obras
      · <a href="#" id="delEv" style="color:var(--warn)">excluir evento</a></p>
      <div class="chips"><button class="chip ${filter==='all'?'on':''}" data-f="all">Todas</button>
      ${STAGES.map((s,i)=>`<button class="chip ${filter==i?'on':''}" data-f="${i}">${s} (${ws.filter(w=>w.stage===i).length})</button>`).join('')}</div>
      ${shown.length?shown.map(w=>`<div class="obra" data-w="${w.id}"><img src="${imgUrl(w.photo)}" alt="">
      <div class="ct"><b>${esc(w.name)}</b><div class="tags"><span class="tag">${STAGES[w.stage]}</span>
      <span class="tag pay-${PAYS[w.pay].includes('Pago')&&w.pay===2?'Pago':w.pay===3?'Em-falta':'x'}">${PAYS[w.pay]}</span>${w.format?`<span class="tag">${esc(w.format)}</span>`:''}</div>
      ${w.note?`<div class="sm">${esc(w.note)}</div>`:''}
      <div class="acts">${w.stage<4?`<button class="btn" data-adv="${w.id}">Avançar →</button>`:''}
      <button class="btn main" data-trace="${w.id}">Abrir no Tracing</button><button class="btn" data-edit="${w.id}">⋯</button></div></div></div>`).join('')
      :'<div class="empty">Nenhuma obra aqui.<br>Toque em + para adicionar.</div>'}`;
  }
}

/* ---------- events ---------- */
document.addEventListener('click',async ev=>{
  const t=ev.target,q=s=>t.closest(s);
  if(q('#btnBack')){view={name:'home'};filter='all';return render()}
  if(q('[data-ev]')){view={name:'event',id:q('[data-ev]').dataset.ev};filter='all';return render()}
  if(q('[data-f]')){filter=q('[data-f]').dataset.f;return render()}
  if(q('#delEv')){ev.preventDefault();if(confirm('Excluir evento e todas as obras?')){for(const w of wOf(view.id))await del('works',w.id);await del('events',view.id);view={name:'home'};render()}return}
  if(q('[data-adv]')){const w=works.find(x=>x.id===q('[data-adv]').dataset.adv);w.stage++;await put('works',w);return render()}
  if(q('[data-trace]'))return openTrace(works.find(x=>x.id===q('[data-trace]').dataset.trace));
  if(q('[data-edit]'))return workForm(works.find(x=>x.id===q('[data-edit]').dataset.edit));
  if(q('#fab'))return view.name==='home'?eventForm():workForm();
});
$('#btnBack').setAttribute('type','button');

/* ---------- forms ---------- */
const modal=h=>{$('#sheet').innerHTML=h;$('#modal').classList.remove('hidden')};
const closeModal=()=>$('#modal').classList.add('hidden');
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});

function eventForm(){
  modal(`<h3>Novo evento</h3><label>Nome</label><input id="fn" placeholder="Ex: Casamento Ana e Beto">
  <label>Data</label><input id="fd" type="date" value="${new Date().toISOString().slice(0,10)}">
  <div class="row"><button class="btn" id="cx">Cancelar</button><button class="btn main" id="ok">Criar</button></div>`);
  $('#cx').onclick=closeModal;
  $('#ok').onclick=async()=>{const name=$('#fn').value.trim();if(!name)return toast('Dê um nome ao evento');
    await put('events',{id:uid(),name,date:$('#fd').value});closeModal();render()};
}

function workForm(w){
  let photo=w?.photo||null;
  modal(`<h3>${w?'Editar obra':'Nova obra'}</h3>
  <label class="photo" for="fp" id="ph">${photo?`<img src="${imgUrl(photo)}">`:'📷 Tirar foto ou escolher da galeria'}</label>
  <input id="fp" type="file" accept="image/*" hidden>
  <label>Nome / nº da ficha / mesa</label><input id="fn" value="${esc(w?.name)}">
  <label>Formato</label><input id="ff" placeholder="Ex: postal rápido, quadro A4" value="${esc(w?.format)}">
  <label>Pagamento</label><select id="fpay">${PAYS.map((p,i)=>`<option value="${i}" ${w?.pay===i?'selected':''}>${p}</option>`).join('')}</select>
  <label>Etapa</label><select id="fst">${STAGES.map((p,i)=>`<option value="${i}" ${w?.stage===i?'selected':''}>${p}</option>`).join('')}</select>
  <label>Nota rápida</label><input id="fnote" value="${esc(w?.note)}">
  <div class="row">${w?'<button class="btn" id="rm" style="color:var(--warn)">Excluir</button>':''}<button class="btn" id="cx">Cancelar</button><button class="btn main" id="ok">Salvar</button></div>`);
  $('#fp').onchange=e=>{const f=e.target.files[0];if(!f)return;photo=f;$('#ph').innerHTML=`<img src="${imgUrl(f)}">`};
  $('#cx').onclick=closeModal;
  if(w)$('#rm').onclick=async()=>{if(confirm('Excluir esta obra?')){await del('works',w.id);closeModal();render()}};
  $('#ok').onclick=async()=>{
    const name=$('#fn').value.trim();if(!photo)return toast('Adicione uma foto');if(!name)return toast('Informe o nome ou nº da ficha');
    await put('works',{...(w||{id:uid(),created:Date.now(),eventId:view.id}),name,photo,format:$('#ff').value.trim(),
      pay:+$('#fpay').value,stage:+$('#fst').value,note:$('#fnote').value.trim()});
    closeModal();render()};
}

/* ---------- tracing ---------- */
const T={w:null,x:0,y:0,s:1,r:0,mirror:false,locked:false,mode:'light',contrast:false,grid:false,wake:null,stream:null};
const ptrs=new Map();let lastTap=0;
function applyT(){
  $('#ref').style.transform=`translate(${T.x}px,${T.y}px) rotate(${T.r}deg) scale(${T.s*(T.mirror?-1:1)},${T.s})`;
  $('#ref').style.opacity=$('#sOp').value/100;
  $('#ref').style.filter=T.contrast?'grayscale(1) contrast(2.6)':'none';
  drawGrid();
}
function drawGrid(){
  const c=$('#gridc'),w=c.width=innerWidth,h=c.height=innerHeight,g=c.getContext('2d');g.clearRect(0,0,w,h);
  if(!T.grid)return;g.strokeStyle=T.mode==='cam'?'#fff8':'#0006';g.lineWidth=1;g.beginPath();
  const n=4;for(let i=1;i<n;i++){g.moveTo(w*i/n,0);g.lineTo(w*i/n,h);g.moveTo(0,h*i/n);g.lineTo(w,h*i/n)}g.stroke();
}
async function wake(){try{if('wakeLock'in navigator)T.wake=await navigator.wakeLock.request('screen')}catch{}}
document.addEventListener('visibilitychange',()=>{if(!$('#tracing').classList.contains('hidden')&&document.visibilityState==='visible')wake()});
async function setMode(m){
  T.mode=m;$('#tracing').classList.toggle('cam',m==='cam');
  $('#mLight').classList.toggle('on',m==='light');$('#mCam').classList.toggle('on',m==='cam');
  if(m==='cam'){
    try{T.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});$('#cam').srcObject=T.stream}
    catch{toast('Câmera indisponível (use HTTPS e permita o acesso)');return setMode('light')}
  }else if(T.stream){T.stream.getTracks().forEach(t=>t.stop());T.stream=null}
  applyT();
}
function openTrace(w){
  Object.assign(T,{w,x:0,y:0,s:1,r:0,mirror:false,locked:false,contrast:false,grid:false});
  $('#ref').src=imgUrl(w.photo);$('#sRot').value=0;$('#sOp').value=40;
  ['tContrast','tMirror','tGrid'].forEach(i=>$('#'+i).classList.remove('on'));
  $('#lockLayer').classList.add('hidden');$('#bar').classList.remove('hidden');$('#showBar').classList.add('hidden');
  $('#tracing').classList.remove('hidden');setMode('light');wake();
  if(w.stage<1){w.stage=1;put('works',w)}
}
function closeTrace(){
  if(T.stream)T.stream.getTracks().forEach(t=>t.stop());T.stream=null;
  T.wake?.release?.();T.wake=null;$('#tracing').classList.add('hidden');render();
}
$('#tClose').onclick=closeTrace;
$('#mLight').onclick=()=>setMode('light');$('#mCam').onclick=()=>setMode('cam');
$('#sOp').oninput=applyT;
$('#sRot').oninput=e=>{T.r=+e.target.value;applyT()};
const tog=(id,k)=>{$('#'+id).onclick=e=>{T[k]=!T[k];e.currentTarget.classList.toggle('on',T[k]);applyT()}};
tog('tContrast','contrast');tog('tMirror','mirror');tog('tGrid','grid');
$('#tReset').onclick=()=>{Object.assign(T,{x:0,y:0,s:1,r:0});$('#sRot').value=0;applyT()};
$('#tHide').onclick=()=>{$('#bar').classList.add('hidden');$('#showBar').classList.remove('hidden')};
$('#showBar').onclick=()=>{$('#bar').classList.remove('hidden');$('#showBar').classList.add('hidden')};
$('#tLock').onclick=()=>{T.locked=true;$('#lockLayer').classList.remove('hidden');$('#bar').classList.add('hidden');$('#showBar').classList.add('hidden')};
$('#lockLayer').addEventListener('pointerdown',e=>{e.stopPropagation();const n=Date.now();
  if(n-lastTap<350){T.locked=false;$('#lockLayer').classList.add('hidden');$('#bar').classList.remove('hidden')}lastTap=n});
$('#tDone').onclick=async()=>{const w=T.w;if(w.stage<4)w.stage=Math.min(w.stage+1,3);await put('works',w);toast('Etapa concluída');closeTrace()};

// gestos: arrastar, pinça (zoom + rotação)
const tr=$('#tracing');
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
tr.addEventListener('pointerdown',e=>{if(T.locked||e.target.closest('#bar,#showBar'))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});tr.setPointerCapture(e.pointerId)});
tr.addEventListener('pointermove',e=>{
  if(!ptrs.has(e.pointerId)||T.locked)return;const p=ptrs.get(e.pointerId),prev={...p};
  p.x=e.clientX;p.y=e.clientY;
  if(ptrs.size===1){T.x+=p.x-prev.x;T.y+=p.y-prev.y}
  else if(ptrs.size===2){const[a,b]=[...ptrs.values()];const o=e.pointerId===[...ptrs.keys()][0]?b:a;
    const before=[prev,o],after=[p,o];
    T.s=Math.max(.1,Math.min(8,T.s*dist(...after)/dist(...before)));
    T.r+=ang(...after)-ang(...before);if(T.r>180)T.r-=360;if(T.r<-180)T.r+=360;$('#sRot').value=T.r;
    T.x+=((p.x+o.x)-(prev.x+o.x))/2;T.y+=((p.y+o.y)-(prev.y+o.y))/2}
  applyT()});
['pointerup','pointercancel'].forEach(n=>tr.addEventListener(n,e=>ptrs.delete(e.pointerId)));
tr.addEventListener('wheel',e=>{T.s=Math.max(.1,Math.min(8,T.s*(e.deltaY<0?1.08:.92)));applyT()},{passive:true});
addEventListener('resize',drawGrid);

/* ---------- init ---------- */
(async()=>{
  await open();
  if(!(await all('events')).length&&!localStorage.seeded){ // dados de exemplo para o teste
    localStorage.seeded=1;
    await put('events',{id:uid(),name:'Evento de teste',date:new Date().toISOString().slice(0,10)});
  }
  render();
  if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
