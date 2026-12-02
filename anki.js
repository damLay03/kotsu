/* kotsu — nhập deck Anki (.apkg/.colpkg) và ôn bằng FSRS, giữ nguyên lịch ôn cũ.
   Hỗ trợ collection.anki21b (Anki 23.10+, nén zstd), collection.anki21 và collection.anki2. */
(function(){
'use strict';
const LIBS={
  zip:'lib/jszip.min.js',
  sql:'lib/sql-wasm.js',
  wasm:'lib/sql-wasm.wasm',
  zstd:'lib/fzstd.js'
};
const loaded={};
function script(u){return loaded[u]||(loaded[u]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=u;s.onload=res;s.onerror=()=>rej(new Error('Không tải được thư viện'));document.head.appendChild(s)}))}

/* ---------- IndexedDB ---------- */
const DBN='kotsu-anki',DBN_OLD='shiratama-anki';
let dbp=null,dbName=null;
// bản 85: đổi tên kho thẻ từ 'shiratama-anki' sang 'kotsu-anki'. Chép từng lô sang kho mới, đếm đủ mới dùng; kho cũ giữ nguyên làm dự phòng.
// Chép lỗi thì app tiếp tục dùng kho cũ, không mất gì.
function idbOpen(name,ver,up){return new Promise((res,rej)=>{const r=ver?indexedDB.open(name,ver):indexedDB.open(name);r.onupgradeneeded=e=>up(r,e);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>{}})}
function mkStores(d){const has=n=>d.objectStoreNames.contains(n);
  if(!has('cards'))d.createObjectStore('cards',{keyPath:'id'}).createIndex('deck','deck');
  if(!has('decks'))d.createObjectStore('decks',{keyPath:'id'});
  if(!has('media'))d.createObjectStore('media',{keyPath:'name'});
  if(!has('revlog'))d.createObjectStore('revlog',{keyPath:'id'})}
function idbCount(d,st){return new Promise((res,rej)=>{if(!d.objectStoreNames.contains(st))return res(0);const q=d.transaction(st).objectStore(st).count();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
function idbBatch(d,st,after,n){return new Promise((res,rej)=>{const s=d.transaction(st).objectStore(st);const q=after===undefined?s.getAll(null,n):s.getAll(IDBKeyRange.lowerBound(after,true),n);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
function idbPut(d,st,arr){return new Promise((res,rej)=>{const t=d.transaction(st,'readwrite');const s=t.objectStore(st);arr.forEach(v=>s.put(v));t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||new Error('abort'))})}
async function pickDb(){
  if(lsg('kotsu-idbmig',0)===1)return DBN;
  // kho cũ có không? mở không kèm số phiên bản; nếu trình duyệt định tạo mới (oldVersion 0) thì hủy, nghĩa là không có kho cũ
  let old=null;try{old=await idbOpen(DBN_OLD,0,(r,e)=>{if(e.oldVersion===0)r.transaction.abort()})}catch(e){old=null}
  if(!old){lss('kotsu-idbmig',1);return DBN}
  try{const nw=await idbOpen(DBN,2,r=>mkStores(r.result));
    for(const st of ['decks','cards','revlog','media']){if(!old.objectStoreNames.contains(st))continue;
      const kp=st==='media'?'name':'id';let after;for(;;){const b=await idbBatch(old,st,after,st==='media'?40:500);if(!b.length)break;await idbPut(nw,st,b);after=b[b.length-1][kp];if(b.length<(st==='media'?40:500))break}
      const [a,c]=await Promise.all([idbCount(old,st),idbCount(nw,st)]);if(c<a)throw new Error('thiếu '+st+' '+c+'/'+a)}
    nw.close();old.close();lss('kotsu-idbmig',1);return DBN}
  catch(e){try{old.close()}catch(_){}console.warn('chưa chép được kho thẻ sang tên mới, dùng kho cũ',e);return DBN_OLD}}
function db(){return dbp||(dbp=(async()=>{if(!dbName)dbName=await pickDb();return dbName})().then(name=>new Promise((res,rej)=>{const r=indexedDB.open(name,2);r.onupgradeneeded=()=>{const d=r.result;const has=n=>d.objectStoreNames.contains(n);
  if(!has('cards'))d.createObjectStore('cards',{keyPath:'id'}).createIndex('deck','deck');
  if(!has('decks'))d.createObjectStore('decks',{keyPath:'id'});
  if(!has('media'))d.createObjectStore('media',{keyPath:'name'});
  if(!has('revlog'))d.createObjectStore('revlog',{keyPath:'id'})};r.onsuccess=()=>{const d=r.result;d.onclose=()=>{dbp=null};d.onversionchange=()=>{d.close();dbp=null};res(d)};r.onerror=()=>{dbp=null;rej(r.error)};r.onblocked=()=>{}})))}
// máy để lâu ở nền có thể đóng kết nối IndexedDB: mở lại và thử thêm một lần
async function withDb(run){try{return await run(await db())}catch(e){if(e&&(e.name==='InvalidStateError'||e.name==='TransactionInactiveError'||/clos/i.test(e.message||''))){dbp=null;return await run(await db())}throw e}}
function tx(store,mode,fn){return withDb(d=>new Promise((res,rej)=>{const t=d.transaction(store,mode);const out=fn(t.objectStore(store));t.oncomplete=()=>res(out instanceof IDBRequest?out.result:out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||new Error('abort'))}))}
const all=(store)=>tx(store,'readonly',s=>s.getAll());
const put=(store,v)=>tx(store,'readwrite',s=>s.put(v));
function putMany(store,arr){return withDb(d=>new Promise((res,rej)=>{const t=d.transaction(store,'readwrite');const s=t.objectStore(store);arr.forEach(v=>s.put(v));t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||new Error('abort'))}))}
async function delDeck(id){const d=await db();const cards=(await all('cards')).filter(c=>c.deck===id);return new Promise((res,rej)=>{const t=d.transaction(['cards','decks'],'readwrite');cards.forEach(c=>t.objectStore('cards').delete(c.id));t.objectStore('decks').delete(id);t.oncomplete=res;t.onerror=()=>rej(t.error)})}

/* ---------- protobuf (đọc chuỗi trong cấu hình template của Anki mới) ---------- */
function pbStrings(buf){const out={};let i=0;const u=buf;
  const varint=()=>{let x=0,s=0,b;do{b=u[i++];x+= (b&0x7f)*Math.pow(2,s);s+=7}while(b&0x80);return x};
  while(i<u.length){const key=varint();const f=Math.floor(key/8),w=key&7;
    if(w===0)varint();else if(w===1)i+=8;else if(w===5)i+=4;
    else if(w===2){const n=varint();out[f]=new TextDecoder().decode(u.subarray(i,i+n));i+=n}else break}
  return out}

/* ---------- template ---------- */
function renderTpl(tpl,fields,front){
  let s=tpl.replace(/\{\{FrontSide\}\}/g,front||'');
  // {{#F}}...{{/F}} và {{^F}}...{{/F}}
  for(let k=0;k<3;k++)s=s.replace(/\{\{([#^])([^}]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g,(m,t,f,inner)=>{const v=(fields[f.trim()]||'').replace(/<[^>]*>/g,'').trim();return (t==='#'?v:!v)?inner:''});
  s=s.replace(/\{\{([^}]+)\}\}/g,(m,expr)=>{const parts=expr.split(':');const name=parts.pop().trim();const filters=parts.map(x=>x.trim());
    if(name==='Tags'||name==='Deck'||name==='Card'||name==='Subdeck'||name==='Type')return '';
    let v=fields[name];if(v==null)return '';
    if(filters.includes('cloze'))v=v.replace(/\{\{c\d+::(.*?)(::.*?)?\}\}/g,'$1');
    if(filters.includes('text'))v=v.replace(/<[^>]*>/g,'');
    if(filters.includes('type'))return '';
    if(filters.includes('kana'))return furi(v,'kana');
    if(filters.includes('kanji'))return furi(v,'kanji');
    if(filters.includes('furigana'))return furi(v,'ruby');
    return v});
  return s}
function furi(v,mode){return v.replace(/ ?([^ >\[]+?)\[(.+?)\]/g,(m,base,rd)=>mode==='kana'?rd:mode==='kanji'?base:`<ruby>${base}<rt>${rd}</rt></ruby>`)}
function clean(html){return html.replace(/\[sound:[^\]]+\]/g,'').replace(/<script[\s\S]*?<\/script>/gi,'').replace(/ on\w+="[^"]*"/gi,'')}

/* ---------- import ---------- */
async function importApkg(file,onStep){
  onStep('Đang tải thư viện…');
  await script(LIBS.zip);await script(LIBS.sql);
  const SQL=await initSqlJs({locateFile:()=>LIBS.wasm});
  onStep('Đang giải nén…');
  const zip=await JSZip.loadAsync(file);
  let bytes=null;
  if(zip.file('collection.anki21b')){await script(LIBS.zstd);bytes=fzstd.decompress(new Uint8Array(await zip.file('collection.anki21b').async('uint8array')))}
  else if(zip.file('collection.anki21'))bytes=await zip.file('collection.anki21').async('uint8array');
  else if(zip.file('collection.anki2'))bytes=await zip.file('collection.anki2').async('uint8array');
  else throw new Error('Không thấy dữ liệu Anki trong file');
  let d=new SQL.Database(bytes);
  // Anki 2.1.50+ dùng collation 'unicase' mà sql.js không có: gỡ khỏi schema rồi mở lại
  try{const u=d.exec("select count(*) from sqlite_master where sql like '%unicase%'");if(u.length&&u[0].values[0][0]>0){
    d.exec("PRAGMA writable_schema=ON;DELETE FROM sqlite_master WHERE type='index' AND sql LIKE '%unicase%';UPDATE sqlite_master SET sql=replace(sql,'COLLATE unicase','') WHERE sql LIKE '%unicase%';PRAGMA writable_schema=OFF;");
    const b2=d.export();d.close();d=new SQL.Database(b2)}}catch(e){console.warn('unicase',e)}
  const q=(sql)=>{const r=d.exec(sql);if(!r.length)return[];const {columns,values}=r[0];return values.map(v=>Object.fromEntries(columns.map((c,i)=>[c,v[i]])))};
  const has=(t)=>q(`select name from sqlite_master where type='table' and name='${t}'`).length>0;
  const col=q('select * from col')[0];
  const crt=col.crt; // giây
  // ---- note types
  const models={};
  if(has('notetypes')){
    q('select id,name from notetypes').forEach(m=>models[m.id]={name:m.name,flds:[],tmpls:[]});
    q('select ntid,ord,name from fields order by ntid,ord').forEach(f=>{if(models[f.ntid])models[f.ntid].flds[f.ord]=f.name});
    const st=d.prepare('select ntid,ord,name,config from templates order by ntid,ord');
    while(st.step()){const r=st.getAsObject();const cfg=pbStrings(r.config);if(models[r.ntid])models[r.ntid].tmpls[r.ord]={name:r.name,q:cfg[1]||'',a:cfg[2]||''}}st.free();
  }
  if(!Object.keys(models).length&&col.models){const ms=JSON.parse(col.models);Object.values(ms).forEach(m=>models[m.id]={name:m.name,flds:m.flds.map(f=>f.name),tmpls:m.tmpls.map(t=>({name:t.name,q:t.qfmt,a:t.afmt}))})}
  // ---- decks
  const decks={};
  if(has('decks'))q('select id,name from decks').forEach(x=>decks[x.id]=x.name.replace(/\x1f/g,'::'));
  else if(col.decks)Object.values(JSON.parse(col.decks)).forEach(x=>decks[x.id]=x.name);
  // ---- notes
  const notes={};q('select id,guid,mid,flds,tags from notes').forEach(n=>notes[n.id]=n);
  // ---- revlog
  const rev={};q('select id,cid,ease,ivl,type from revlog order by id').forEach(r=>(rev[r.cid]=rev[r.cid]||[]).push(r));
  // ---- cards
  onStep('Đang chuyển lịch ôn…');
  const cards=q('select id,nid,did,ord,type,queue,due,ivl,factor,reps,lapses,data,odid,odue from cards');
  const out=[];let fsrsN=0,replay=0,skipped=0,kept=0;
  // thẻ đã ôn trong app (appAt) giữ lịch của app khi nhập lại deck đã cập nhật
  const prev={};(await all('cards')).forEach(x=>prev[x.id]=x);
  const now=Date.now();const today=Math.floor((now/1000-crt)/86400);
  for(const c of cards){
    const n=notes[c.nid];if(!n)continue;const m=models[n.mid]||{flds:[],tmpls:[]};
    const vals=n.flds.split('\x1f');
    if((vals[0]||'').trim()==='dsdshdids'){skipped++;continue} // thẻ dư đã gộp khi chuẩn hóa
    const fields={};vals.forEach((v,i)=>fields[m.flds[i]||('F'+i)]=v);
    const t=m.tmpls[c.ord]||m.tmpls[0];
    let front,back;
    if(t&&t.q){front=renderTpl(t.q,fields,'');back=renderTpl(t.a,fields,front)}else{front=vals[0];back=front+'<hr id=answer>'+vals.slice(1).join('<br>')}
    const did=c.odid||c.did, due0=c.odid?c.odue:c.due;
    // ---- lịch
    let card={due:new Date(now),stability:0,difficulty:0,elapsed_days:0,scheduled_days:0,reps:c.reps,lapses:c.lapses,state:0,learning_steps:0};
    const logs=(rev[c.id]||[]).filter(r=>r.ease>=1&&r.ease<=4&&r.type<=3);
    let data={};try{data=c.data?JSON.parse(c.data):{}}catch(e){}
    if(c.type!==0&&logs.length&&typeof FSRS!=='undefined'){
      if(data.s&&data.d){card.stability=data.s;card.difficulty=data.d;fsrsN++}
      else{ // dựng lại trạng thái nhớ từ lịch sử ôn
        const F=FSRS.fsrs(FSRS.generatorParameters({enable_fuzz:false}));let k=FSRS.createEmptyCard(new Date(logs[0].id));
        for(const r of logs){try{k=F.repeat(k,new Date(r.id))[r.ease].card}catch(e){}}
        card.stability=k.stability;card.difficulty=k.difficulty;replay++}
      card.last_review=new Date(data.lrt?data.lrt*1000:logs[logs.length-1].id);
    }
    if(c.type===2||c.type===3||c.type===1){
      card.state=c.type===2?2:c.type===3?3:1;
      if(c.queue===1||(c.type!==2&&due0>1e9))card.due=new Date(due0*1000);          // học/học lại: timestamp
      else card.due=new Date((crt+due0*86400)*1000);                                    // ôn: số ngày từ lúc tạo
      card.scheduled_days=Math.max(0,c.ivl);
      if(!card.last_review)card.last_review=new Date(card.due.getTime()-Math.max(1,c.ivl)*864e5);
      card.elapsed_days=Math.max(0,Math.round((now-card.last_review.getTime())/864e5));
      if(!card.stability){card.stability=Math.max(0.5,c.ivl||1);card.difficulty=Math.min(10,Math.max(1,11-(c.factor||2500)/250))}
    }
    const old=prev['a'+c.id];
    if(old&&old.appAt&&old.appAt>(data.lrt?data.lrt*1000:0)){card=old.card;kept++}
    out.push({id:'a'+c.id,appAt:old&&old.appAt||0,deck:String(did),front:clean(front),back:clean(back),card,susp:c.queue<0?1:0,nid:c.nid,guid:n.guid,fl:vals,tags:(n.tags||'').trim()});
  }
  // ---- media (ảnh) — lưu vào máy để hiện trong thẻ
  onStep('Đang lưu ảnh…');
  let mediaMap={};try{const mf=zip.file('media');if(mf){const txt=await mf.async('uint8array');try{mediaMap=JSON.parse(new TextDecoder().decode(txt))}catch(e){mediaMap={}}}}catch(e){}
  const media=[];
  for(const [k,name] of Object.entries(mediaMap)){if(!/\.(png|jpe?g|gif|webp|svg)$/i.test(name))continue;const f=zip.file(k);if(f)media.push({name,blob:await f.async('blob')})}
  // ---- lưu
  onStep('Đang lưu thẻ…');
  const deckRows=[...new Set(out.map(c=>c.deck))].map(id=>({id,name:decks[id]||'Deck '+id,src:file.name,at:Date.now()}));
  await putMany('decks',deckRows);await putMany('cards',out);if(media.length)await putMany('media',media);
  d.close();
  // bỏ thẻ dư còn sót trong app từ lần nhập trước
  const ids=new Set(out.map(o=>o.id)),cids=new Set(cards.map(c=>'a'+c.id));const stale=Object.values(prev).filter(x=>!ids.has(x.id)&&cids.has(x.id));
  if(stale.length)await tx('cards','readwrite',s=>{stale.forEach(x=>s.delete(x.id))});
  return {cards:out.length,decks:deckRows.length,fsrsN,replay,media:media.length,skipped,kept};
}

/* ---------- bộ sưu tập dựng sẵn trong app (data/col, mã hóa bằng mã mở đề) ---------- */
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function kdf(code,salt){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(code.trim()),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt'])}
async function gunzip(buf){const ds=new DecompressionStream('gzip');const st=new Blob([buf]).stream().pipeThrough(ds);return await new Response(st).text()}
const lsg=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}};
const lss=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
async function loadBundle(code,onStep){
  // xem số phiên bản nhỏ trước, khỏi tải lại cả bộ thẻ 2MB mỗi lần mở app
  try{const vv=await fetch('data/col/ver.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null);if(vv&&lsg('kotsu-colv',0)>=vv.v&&await tx('cards','readonly',s=>s.count())>0)return null}catch(e){}
  let head;try{head=await fetch('data/col/col.enc.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.json()})}catch(e){return null}
  const have=lsg('kotsu-colv',0);
  const cnt=await tx('cards','readonly',s=>s.count());
  if(have>=head.v&&cnt>0)return null;
  onStep&&onStep('Đang mở bộ thẻ…');
  const key=await kdf(code,b64(head.salt));
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(head.iv)},key,b64(head.data));
  const B=JSON.parse(await gunzip(plain));
  onStep&&onStep('Đang lưu thẻ…');
  const prev={};(await all('cards')).forEach(x=>prev[x.id]=x);
  const ids=new Set();let kept=0;
  const cards=B.cards.map(c=>{ids.add(c.id);const o=prev[c.id];const lr=c.card.last_review?new Date(c.card.last_review).getTime():0;
    if(o&&o.appAt&&o.appAt>lr){kept++;return Object.assign({},c,{card:o.card,appAt:o.appAt,susp:o.susp,mt:o.mt,edited:o.edited,tags:o.tags??c.tags,buried:o.buried,front:o.edited?o.front:c.front,back:o.edited?o.back:c.back})}return c});
  await putMany('decks',B.decks);await putMany('cards',cards);
  // lịch sử ôn: gộp với lượt ôn đã làm trong app
  const oldRev={};(await all('revlog')).forEach(r=>oldRev[r.id]=r.logs);
  const revRows=Object.entries(B.revlog).map(([id,logs])=>{const extra=(oldRev[id]||[]).filter(l=>l[0]>(logs.length?logs[logs.length-1][0]:0));return {id,logs:logs.concat(extra)}});
  await putMany('revlog',revRows);
  // thẻ đã xóa bên Anki (id 'a…' không còn trong bộ mới)
  const stale=Object.keys(prev).filter(id=>id[0]==='a'&&!ids.has(id));
  if(stale.length)await tx('cards','readwrite',s=>{stale.forEach(id=>s.delete(id))});
  lss('kotsu-media',{map:B.media,salt:B.msalt});lss('kotsu-colv',head.v);
  return {cards:cards.length,kept,removed:stale.length};
}

/* ---------- media trong thẻ ---------- */
const urlCache={};let mkey=null;
async function mediaFromBundle(n){
  const M=lsg('kotsu-media',null);if(!M||!M.map[n])return null;
  const code=lsg('kotsu-code',null);if(!code)return null;
  if(!mkey)mkey=await kdf(code,b64(M.salt));
  const [h,type]=M.map[n];const buf=new Uint8Array(await fetch('data/col/m/'+h+'.bin').then(r=>r.arrayBuffer()));
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.subarray(0,12)},mkey,buf.subarray(12));
  const blob=new Blob([raw],{type});try{await put('media',{name:n,blob})}catch(e){}return blob;
}
async function hydrate(el){const imgs=el.querySelectorAll('img[src]');for(const im of imgs){const n=decodeURIComponent(im.getAttribute('src'));if(/^(https?:|data:|blob:)/.test(n))continue;
  try{if(!urlCache[n]){const m=await tx('media','readonly',s=>s.get(n));let blob=m?m.blob:await mediaFromBundle(n);
    if(!blob&&window.ANKI_FB){blob=await window.ANKI_FB(n);if(blob&&n.startsWith('gram:'))try{await put('media',{name:n,blob})}catch(e){}}
    if(blob)urlCache[n]=URL.createObjectURL(blob)}}catch(e){}
  if(urlCache[n])im.src=urlCache[n]}}

async function logReview(id,entry){const r=await tx('revlog','readonly',s=>s.get(id));const row=(r&&Array.isArray(r.logs))?r:{id,logs:[]};row.logs.push(entry);await put('revlog',row)}
async function getRev(id){return tx('revlog','readonly',s=>s.get(id))}
const del=(store,id)=>tx(store,'readwrite',s=>s.delete(id));

/* ---------- xuất .apkg (Anki 2.1, schema 11): giữ lịch ôn và lịch sử ôn ---------- */
async function getBlob(n){let m=null;try{m=await tx('media','readonly',s=>s.get(n))}catch(e){}if(m&&m.blob)return m.blob;let b=null;try{b=await mediaFromBundle(n)}catch(e){}
  if(!b&&window.ANKI_FB){try{b=await window.ANKI_FB(n)}catch(e){}}return b}
const APKG_SQL=`create table col(id integer primary key,crt integer not null,mod integer not null,scm integer not null,ver integer not null,dty integer not null,usn integer not null,ls integer not null,conf text not null,models text not null,decks text not null,dconf text not null,tags text not null);
create table notes(id integer primary key,guid text not null,mid integer not null,mod integer not null,usn integer not null,tags text not null,flds text not null,sfld integer not null,csum integer not null,flags integer not null,data text not null);
create table cards(id integer primary key,nid integer not null,did integer not null,ord integer not null,mod integer not null,usn integer not null,type integer not null,queue integer not null,due integer not null,ivl integer not null,factor integer not null,reps integer not null,lapses integer not null,left integer not null,odue integer not null,odid integer not null,flags integer not null,data text not null);
create table revlog(id integer primary key,cid integer not null,usn integer not null,ease integer not null,ivl integer not null,lastIvl integer not null,factor integer not null,time integer not null,type integer not null);
create table graves(usn integer not null,oid integer not null,type integer not null);
create index ix_notes_usn on notes(usn);create index ix_cards_usn on cards(usn);create index ix_revlog_usn on revlog(usn);
create index ix_cards_nid on cards(nid);create index ix_cards_sched on cards(did,queue,due);create index ix_revlog_cid on revlog(cid);create index ix_notes_csum on notes(csum);`;
function apkgDeck(id,name,mod){return {id,name,mod,usn:-1,lrnToday:[0,0],revToday:[0,0],newToday:[0,0],timeToday:[0,0],collapsed:false,browserCollapsed:false,desc:'',dyn:0,conf:1,extendNew:0,extendRev:0}}
function apkgStrip(h){return String(h||'').replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&').trim()}
// cards: thẻ của app; decks: mọi deck (để lấy tên); fieldsOf(c) -> [mặt trước, mặt sau]
async function exportApkg(cards,decks,fieldsOf,onStep){
  onStep('Đang tải thư viện…');await script(LIBS.zip);await script(LIBS.sql);
  const SQL=await initSqlJs({locateFile:()=>LIBS.wasm});const d=new SQL.Database();d.exec(APKG_SQL);
  const now=Date.now(),nowS=Math.floor(now/1000);
  const crtMs=new Date(2015,0,1,4).getTime(),crt=Math.floor(crtMs/1000);
  // deck: tên đầy đủ có '::', thêm cả deck cha cho chắc
  const deckName={};decks.forEach(x=>deckName[x.id]=x.name);
  let seq=now;const dk={},deckJson={'1':apkgDeck(1,'Default',nowS)};
  const ensure=name=>{if(dk[name])return dk[name];const p=name.split('::');if(p.length>1)ensure(p.slice(0,-1).join('::'));const id=++seq;dk[name]=id;deckJson[id]=apkgDeck(id,name,nowS);return id};
  const mid=1735689600000;
  const model={id:mid,name:'kotsu',type:0,mod:nowS,usn:-1,sortf:0,did:1,vers:[],tags:[],req:[[0,'any',[0]]],
    flds:['Front','Back'].map((n,i)=>({name:n,ord:i,sticky:false,rtl:false,font:'Arial',size:20,media:[]})),
    tmpls:[{name:'Card 1',ord:0,qfmt:'{{Front}}',afmt:'{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}',bqfmt:'',bafmt:'',did:null,bfont:'',bsize:0}],
    css:'.card{font-family:arial;font-size:20px;text-align:center;color:black;background-color:white}',
    latexPre:'\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n',latexPost:'\\end{document}'};
  const dconf={'1':{id:1,name:'Default',mod:0,usn:0,maxTaken:60,autoplay:true,timer:0,replayq:true,dyn:false,
    new:{bury:false,delays:[1,10],initialFactor:2500,ints:[1,4,0],order:1,perDay:9999},
    lapse:{delays:[10],leechAction:1,leechFails:8,minInt:1,mult:0},
    rev:{bury:false,ease4:1.3,ivlFct:1,maxIvl:36500,perDay:9999,hardFactor:1.2}}};
  const conf={schedVer:2,activeDecks:[1],curDeck:1,newSpread:0,collapseTime:1200,timeLim:0,estTimes:true,dueCounts:true,curModel:mid,nextPos:1,sortType:'noteFld',sortBackwards:false,addToCur:true};
  // ảnh trong thẻ: đổi tên cho hợp lệ trong Anki
  const media={},mname={};let mi=0;
  const fixImg=async h=>{const re=/<img[^>]*?src=["']([^"']+)["']/gi;let m;const names=[];while((m=re.exec(h)))names.push(m[1]);
    for(const raw of names){let n;try{n=decodeURIComponent(raw)}catch(e){n=raw}if(/^(https?:|data:|blob:)/.test(n))continue;
      if(!(n in mname)){let b=null;try{b=await getBlob(n)}catch(e){}if(!b){mname[n]=null;continue}
        let safe=n.replace(/[^\w.\-]+/g,'_');if(!/\.\w{2,4}$/.test(safe))safe+='.'+((b.type||'image/webp').split('/')[1]||'webp').replace('jpeg','jpg').replace('svg+xml','svg');
        while(Object.values(mname).includes(safe))safe='_'+safe;mname[n]=safe;media[mi++]={safe,b}}
      if(mname[n])h=h.split(raw).join(mname[n])}return h};
  onStep('Đang ghi thẻ…');
  const usedC=new Set(),usedN=new Set(),usedG=new Set(),usedR=new Set();
  const uniq=(set,v)=>{v=Math.floor(v);while(set.has(v))v++;set.add(v);return v};
  const gch='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const ins={n:d.prepare('insert into notes values(?,?,?,?,?,?,?,?,?,?,?)'),c:d.prepare('insert into cards values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'),r:d.prepare('insert into revlog values(?,?,?,?,?,?,?,?,?)')};
  const rev={};(await all('revlog')).forEach(r=>rev[r.id]=r.logs||[]);
  let pos=1,nrev=0,k0=0;
  d.exec('begin');
  for(const c of cards){
    if(++k0%300===0)onStep(`Đang ghi thẻ… ${k0}/${cards.length}`);
    const [f0,b0]=fieldsOf(c);const f=await fixImg(String(f0||'')),b=await fixImg(String(b0||''));
    const num=/^a\d+$/.test(c.id)?+c.id.slice(1):0;
    const cid=uniq(usedC,num||c.created||now);const nid=uniq(usedN,(c.nid&&!usedN.has(c.nid)?c.nid:0)||cid);
    let guid=c.guid&&!usedG.has(c.guid)?c.guid:'';if(!guid){do{guid='';for(let i=0;i<10;i++)guid+=gch[Math.floor(Math.random()*gch.length)]}while(usedG.has(guid))}usedG.add(guid);
    const sf=apkgStrip(f);const h=new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(sf)));
    const csum=((h[0]<<24)>>>0)+(h[1]<<16)+(h[2]<<8)+h[3];
    const tags=String(c.tags||'').trim();
    ins.n.run([nid,guid,mid,nowS,-1,tags?' '+tags+' ':'',f+'\x1f'+b,sf,csum,0,'']);
    const dn=deckName[c.deck]||'kotsu';const did=ensure(dn);
    const k=c.card||{};const st=k.state|0;const dueMs=k.due?new Date(k.due).getTime():now;
    let type=0,queue=0,due=0,ivl=0,left=0;
    if(st===0){due=pos++}
    else if(st===2){type=2;queue=2;ivl=Math.max(1,Math.round(k.scheduled_days||1));due=Math.max(0,Math.floor((dueMs-crtMs)/864e5))}
    else{type=st===3?3:1;queue=1;due=Math.round(dueMs/1000);ivl=st===3?Math.max(1,Math.round(k.scheduled_days||1)):0;left=1001}
    if(c.susp)queue=-1;
    const data=k.stability>0?JSON.stringify({s:Math.round(k.stability*1e4)/1e4,d:Math.round(k.difficulty*1e3)/1e3}):'';
    ins.c.run([cid,nid,did,0,nowS,-1,type,queue,due,ivl,st===0?0:2500,k.reps|0,k.lapses|0,left,0,0,0,data]);
    let last=0;for(const l of rev[c.id]||[]){if(!Array.isArray(l)||!l[0])continue;const e=l[1]|0;if(e<1||e>4)continue;
      ins.r.run([uniq(usedR,l[0]),cid,-1,e,Math.round(l[2]||0),last,l[3]===0?0:2500,Math.min(60000,Math.max(0,Math.round(l[4]||0))),l[3]|0]);last=Math.round(l[2]||0);nrev++}
  }
  d.exec('commit');ins.n.free();ins.c.free();ins.r.free();
  const run=d.prepare('insert into col values(?,?,?,?,?,?,?,?,?,?,?,?,?)');
  run.run([1,crt,now,now,11,0,0,0,JSON.stringify(conf),JSON.stringify({[mid]:model}),JSON.stringify(deckJson),JSON.stringify(dconf),'{}']);run.free();
  onStep('Đang nén file…');
  const zip=new JSZip();zip.file('collection.anki2',d.export());d.close();
  const map={};for(const [i,{safe,b}] of Object.entries(media)){map[i]=safe;zip.file(String(i),b)}
  zip.file('media',JSON.stringify(map));
  const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});
  return {blob,cards:cards.length,rev:nrev,media:mi};
}

window.ANKI={importApkg,exportApkg,all,put,putMany,del,delDeck,hydrate,loadBundle,logReview,getRev,getMedia:n=>tx('media','readonly',s=>s.get(n))};
})();
