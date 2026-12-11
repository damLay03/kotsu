/* kotsu (tên cũ shiratama) — luyện đề JLPT có giải thích + ôn thẻ bằng FSRS.
   Nội dung đề được mã hóa (AES-GCM) trong data/*.enc; chỉ mở được khi nhập đúng mã. */
(function(){
'use strict';
const APP='kotsu';
const EXAM_DAY=new Date('2026-12-06T09:00:00+09:00');
const $=s=>document.querySelector(s);
const $$=s=>document.querySelectorAll(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// dạng Cách dùng từ: gạch chân từ đang hỏi trong từng câu trả lời (thử cả dạng đã chia: bớt dần đuôi kana)
const ulWord=(o,w)=>{w=String(w||'').replace(/<[^>]*>/g,'').trim();const e=esc(o);if(!w)return e;
  for(let n=w.length;n>=Math.max(1,w.length-3);n--){const k=w.slice(0,n);if(n<w.length&&!/[\u3040-\u309f]/.test(w.slice(n)))break;const i=o.indexOf(k);if(i>=0){let j=i+k.length;if(n<w.length)while(j<o.length&&/[\u3040-\u309f]/.test(o[j])&&j-i-k.length<4&&!/[をにがはでとのもへや、。]/.test(o[j]))j++;return esc(o.slice(0,i))+'<u>'+esc(o.slice(i,j))+'</u>'+esc(o.slice(j))}}return e};
const rich=s=>esc(s).replace(/&lt;u&gt;/g,'<u>').replace(/&lt;\/u&gt;/g,'</u>');
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const SEC={moji:1,bunpou:1,dokkai:1,choukai:1};
const SECN={moji:['Chữ Hán & từ vựng','Kanji & vocabulary'],bunpou:['Ngữ pháp','Grammar'],dokkai:['Đọc hiểu','Reading'],choukai:['Nghe hiểu','Listening']};
const PARTN={'moji':['Chữ Hán & từ vựng','Kanji & vocabulary'],'bunpou+dokkai':['Ngữ pháp & đọc hiểu','Grammar & reading'],'choukai':['Nghe hiểu','Listening']};
const TYPEN={moji1:['Đọc chữ Hán','Kanji reading'],moji2:['Viết chữ Hán','Kanji writing'],moji3:['Điền từ theo ngữ cảnh','Word in context'],moji4:['Từ đồng nghĩa','Paraphrase'],moji5:['Cách dùng từ','Word usage'],
 bunpou1:['Chọn mẫu ngữ pháp','Grammar form'],bunpou2:['Sắp xếp câu','Sentence building'],bunpou3:['Ngữ pháp trong đoạn văn','Grammar in a text'],
 dokkai4:['Đoạn văn ngắn','Short passages'],dokkai5:['Đoạn văn vừa','Medium passages'],dokkai6:['Đoạn văn dài','Long passage'],dokkai7:['Tìm thông tin','Finding information'],
 choukai1:['Hiểu nhiệm vụ','Task-based'],choukai2:['Nắm điểm chính','Key points'],choukai3:['Hiểu khái quát','Overall gist'],choukai4:['Chọn câu nói','Verbal expressions'],choukai5:['Đáp nhanh','Quick response']};
const L=(vi,en)=>S.lang==='en'?en:vi;
const LL=a=>a?L(a[0],a[1]):'';
const secName=k=>LL(SECN[k]);
const partName=p=>LL(PARTN[p.key])||p.name;
const typeName=q=>LL(TYPEN[q.sec+q.m])||q.type;
const examTitle=ex=>ex.vi?L(ex.vi,ex.en||ex.vi):L('Đề mẫu chính thức JLPT N3 (2018)','Official JLPT N3 sample test (2018)');
const exShort=ex=>ex.short||L('Đề mẫu 2018','Sample 2018');
const srcLabel=(q,ex)=>L('Đề ','Test ')+exShort(ex)+' · '+L('câu ','Q')+q.no;
const examsSorted=()=>DATA.exams.slice().sort((a,b)=>(b.date||'0').localeCompare(a.date||'0'));
const SIZES=[14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,30,32,34,36,40,44,48],SIZES_OLD=[18,20,22,25,28,32,36];

/* ---------- state ---------- */
// bản 214–215: key khách có hạn dùng = một tài khoản riêng. Khách dùng đủ chức năng; index.html tách riêng mọi chỗ lưu trên máy (tiền tố g~), đồng bộ vào kho riêng của key (khach|id), không đụng kho của Nhân
const GUEST=(()=>{if(!window.KOTSU_GUEST)return null;const g=ls.get('kotsu-guest',null);return g&&g.k&&g.exp?g:null})();
let CODE_MEM=null,GSPACE=null;const codeNow=()=>CODE_MEM||ls.get('kotsu-code','');
const KEY=GUEST?'kotsu-guest-v1':'kotsu-v1';
const DEF={v:1,ans:{},cards:{},exams:{},theme:'auto',mode:'auto',size:2,lang:'vi'};
let S=Object.assign(structuredClone(DEF),ls.get(KEY,{}));
if(S.size==null||!S.size2){S.size=3;S.size2=1} if(!S.size3){const px=SIZES_OLD[S.size]||25;S.size=Math.max(0,SIZES.indexOf(px));S.size3=1} if(!S.mode)S.mode='auto'; if(!S.lang)S.lang='vi';
let onSave=null;const save=()=>{ls.set(KEY,S);if(onSave)onSave()};
let DATA=null, QI={}, SS=null, AK=null, TAB='home';

/* ---------- FSRS ---------- */
const hasF=typeof FSRS!=='undefined';
const F=hasF?FSRS.fsrs(FSRS.generatorParameters({request_retention:0.9,maximum_interval:180,enable_fuzz:true})):null;
function revive(c){const o=Object.assign({},c);o.due=new Date(c.due);if(c.last_review)o.last_review=new Date(c.last_review);return o}
function rate(id,grade){if(!hasF)return;const now=new Date();const cur=S.cards[id]?revive(S.cards[id]):FSRS.createEmptyCard(now);S.cards[id]=F.repeat(cur,now)[grade].card}
function dueIds(){const now=Date.now();return Object.keys(S.cards).filter(id=>QI[id]&&new Date(S.cards[id].due).getTime()<=now)}

/* ---------- ngày / đêm, cỡ chữ ---------- */
function isNight(){if(S.mode==='day')return false;if(S.mode==='night')return true;const h=new Date().getHours();return h>=18||h<6}
function applyLook(){const r=document.documentElement;r.lang=S.lang==='en'?'en':'vi';r.setAttribute('data-mode',isNight()?'night':'day');r.style.setProperty('--jp-size',SIZES[S.size]+'px');r.style.setProperty('--ex-size',SIZES[S.exSize==null?S.size:S.exSize]+'px');
  const T=themeOf();r.style.setProperty('--acc1',T.a);r.style.setProperty('--acc2',T.b);r.style.setProperty('--on-acc',lum(T.a)>.6?'#2b1d22':'#ffffff');
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=isNight()?'#2a2226':mixHex(T.a,'#ffffff',.2);applyIcon()}
// bản 84: màu chủ đạo chọn ở Hệ thống. a = màu chính (nút, chữ nhấn), b = màu phụ (băng dính, điểm nhấn).
const THEMES=[['hong',['Hồng cam','Pink'],'#ff6f91','#ff9f45'],['bien',['Biển','Sea'],'#3a86ff','#2ec4b6'],['la',['Lá','Leaf'],'#2f9e6b','#f4b400'],['tim',['Tím','Violet'],'#8b6cf0','#ff7ab6'],['cam',['Cam','Orange'],'#f97316','#facc15'],['do',['Đỏ','Red'],'#e5484d','#ff9f45'],['nau',['Nâu','Cocoa'],'#a0674b','#e9a86b']];
// bản 127: icon app vẽ bằng canvas theo màu chủ đạo (chữ コツ là đường nét sẵn từ font Zen Maru Gothic 900, khỏi phụ thuộc font máy)
function kotsuIcon(sz,mask,A,B){const T=(typeof themeOf==='function')?themeOf():{a:'#ff6f91',b:'#ff9f45'},a=A||T.a,b=B||T.b;const c=document.createElement('canvas');c.width=c.height=sz;const x=c.getContext('2d');x.scale(sz/512,sz/512);
  x.fillStyle=a;x.fillRect(0,0,512,512);const g=x.createRadialGradient(143,92,0,143,92,435);g.addColorStop(0,'rgba(255,255,255,.35)');g.addColorStop(.72,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,512,512);
  if(mask){x.translate(256,256);x.scale(.78,.78);x.translate(-256,-262)}
  const rr=(X,Y,W,H,R)=>{x.beginPath();x.moveTo(X+R,Y);x.arcTo(X+W,Y,X+W,Y+H,R);x.arcTo(X+W,Y+H,X,Y+H,R);x.arcTo(X,Y+H,X,Y,R);x.arcTo(X,Y,X+W,Y,R);x.closePath()};
  x.fillStyle='rgba(0,0,0,.16)';rr(96,192,320,270,120);x.fill();x.fillStyle='#fffdf7';rr(96,176,320,270,120);x.fill();
  x.lineJoin='round';x.lineCap='butt';x.strokeStyle=b;x.lineWidth=46;x.beginPath();x.moveTo(132,226);x.lineTo(132,120);x.lineTo(380,120);x.lineTo(380,226);x.stroke();
  x.fillStyle=b;x.fillRect(132,120,248,80);
  x.fillStyle='rgba(255,253,247,.7)';for(let i=0;i<10;i++){x.beginPath();x.arc(150+i*23.5,150,4,0,7);x.fill()}
  x.fillStyle='#fffdf7';x.beginPath();x.arc(256,82,34,0,7);x.fill();
  x.strokeStyle='#253046';x.lineCap='round';x.lineWidth=30;x.beginPath();x.moveTo(196,256);x.lineTo(210,290);x.moveTo(254,246);x.lineTo(268,280);x.stroke();
  x.lineWidth=32;x.beginPath();x.moveTo(336,252);x.bezierCurveTo(330,324,290,366,214,384);x.stroke();
  x.fillStyle='rgba(255,143,163,.6)';x.beginPath();x.ellipse(178,336,26,15,0,0,7);x.fill();x.beginPath();x.ellipse(350,336,26,15,0,0,7);x.fill();
  return c.toDataURL('image/png')}
// tab trình duyệt và icon iPhone lấy đúng màu đang chọn; icon cài đặt (manifest) lấy bộ màu có sẵn gần nhất
function applyIcon(){return;try{const T=themeOf(),key=T.a+T.b;if(applyIcon.k===key)return;applyIcon.k=key;
  const set=(sel,rel,href)=>{let l=document.querySelector(sel);if(!l){l=document.createElement('link');l.rel=rel;document.head.appendChild(l)}l.href=href};
  set('link[rel=icon]','icon',kotsuIcon(64));set('link[rel=apple-touch-icon]','apple-touch-icon',kotsuIcon(180));
  const d=h=>{const p=hexRgb(h),q=hexRgb(T.a);return p.reduce((s,v,i)=>s+(v-q[i])**2,0)};const near=THEMES.slice().sort((x,y)=>d(x[2])-d(y[2]))[0][0];
  const m=document.querySelector('link[rel=manifest]');if(m&&!m.href.endsWith('manifest-'+near+'.webmanifest'))m.href='manifest-'+near+'.webmanifest'}catch(e){}}
function themeOf(){const t=S.theme||{};return {a:/^#[0-9a-f]{6}$/i.test(t.a||'')?t.a:'#ff6f91',b:/^#[0-9a-f]{6}$/i.test(t.b||'')?t.b:'#ff9f45'}}
function hexRgb(h){h=h.replace('#','');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16))}
function lum(h){const c=hexRgb(h).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*c[0]+.7152*c[1]+.0722*c[2]}
function mixHex(a,b,t){const x=hexRgb(a),y=hexRgb(b);return '#'+x.map((v,i)=>Math.round(v*t+y[i]*(1-t)).toString(16).padStart(2,'0')).join('')}
applyLook();setInterval(applyLook,60000);

/* ---------- content (encrypted) ---------- */
async function deriveKey(code,salt){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(code.trim()),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
}
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
// bộ nhớ đệm trên máy cho đề đã giải mã, để lần mở sau không phải tải và giải mã lại (không chứa tiến độ học)
const KV=(()=>{let db;const open=()=>db||(db=new Promise((res,rej)=>{const r=indexedDB.open('kotsu-cache',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
  const run=(mode,f)=>open().then(d=>new Promise((res,rej)=>{const q=f(d.transaction('kv',mode).objectStore('kv'));q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}));
  return {get:k=>run('readonly',s=>s.get(k)).catch(()=>null),set:(k,v)=>run('readwrite',s=>s.put(v,k)).catch(()=>null)}})();
async function codeTag(code){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kotsu-ck|'+code.trim()));return [...new Uint8Array(h)].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('')}
async function loadContent(code){
  const [idx,ck]=await Promise.all([fetch('data/index.json',{cache:'no-cache'}).then(r=>r.json()),codeTag(code)]);
  const exams=await Promise.all(idx.files.map(async f=>{
    const c=await KV.get('ex:'+f),tag=idx.tag&&idx.tag[f];
    if(c&&c.ck===ck&&tag&&c.iv===tag)return c.ex;
    const enc=await fetch('data/'+f,{cache:'no-cache'}).then(r=>r.json());
    if(c&&c.ck===ck&&c.iv===enc.iv)return c.ex;
    const key=await deriveKey(code,b64(enc.salt));
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(enc.iv)},key,b64(enc.data));
    const ex=JSON.parse(new TextDecoder().decode(plain));KV.set('ex:'+f,{ck,iv:enc.iv,ex});return ex}));
  return {exams};
}
function indexData(){QI={};DATA.exams.forEach(ex=>ex.qs.forEach(q=>{QI[q.id]={q,ex}}))}

/* ---------- helpers ---------- */
function record(q,ok,mode,ms){(S.ans[q.id]=S.ans[q.id]||[]).push({t:Date.now(),ok:ok?1:0,m:mode,ms:ms|0});if(ok)try{const C=tkCfg();tkEarn({c:C.qcoin})}catch(e){}}
function lastOk(id){const a=S.ans[id];return a&&a.length?a[a.length-1].ok:null}
function toast(t){let h=document.getElementById('toasts');if(!h){h=document.createElement('div');h.id='toasts';h.setAttribute('role','status');h.setAttribute('aria-live','polite');document.body.appendChild(h)}[...h.children].forEach(x=>{if(x.textContent===String(t))x.remove()});const d=document.createElement('div');d.className='toast';d.textContent=t;h.appendChild(d);while(h.children.length>3)h.firstChild.remove();setTimeout(()=>d.remove(),t&&t.length>60?3200:1800)}
function fmtTime(s){s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function examDay(){const v=S.examDay===undefined?'2026-12-06':S.examDay;return v?new Date(v+'T09:00:00'):null}
function examName(){return S.examName||'JLPT N3'}
function daysLeft(){const d=examDay();return d?Math.max(0,Math.ceil((d-Date.now())/864e5)):null}
function examDayDialog(done){const v=document.createElement('div');v.className='veil';const cur=S.examDay===undefined?'2026-12-06':S.examDay;
  v.innerHTML=`<div class="panel"><div class="row" style="margin-bottom:10px"><div class="grow" style="font-weight:800;font-size:18px">${L('Ngày thi của anh','Your exam date')}</div><button class="iconbtn" id="edx">${I.x}</button></div>
   <label class="lab">${L('Tên kỳ thi','Exam name')}<input class="field" id="edn" value="${esc(examName())}"></label>
   <label class="lab">${L('Ngày thi','Exam date')}<input class="field" id="edd" type="date" value="${esc(cur)}"></label>
   <div class="ohint">${L('Để trống ngày thì app không đếm ngược nữa.','Leave the date empty to hide the countdown.')}</div>
   <button class="btn bee" id="eds" style="width:100%;margin-top:14px">${L('Lưu','Save')}</button></div>`;
  document.body.appendChild(v);const q=x=>v.querySelector(x);const close=()=>v.remove();v.onclick=e=>{if(e.target===v)close()};q('#edx').onclick=close;
  q('#eds').onclick=()=>{S.examDay=q('#edd').value||'';S.examName=q('#edn').value.trim()||'JLPT N3';save();close();done&&done()}}
function allBy(sec){return Object.values(QI).map(x=>x.q).filter(q=>q.sec===sec)}
function partQs(ex,p){const keys=p.key.split('+');return ex.qs.filter(q=>keys.includes(q.sec))}
function plain(s){return String(s||'').replace(/<\/?u>/g,'').replace(/\n/g,' ')}
const I={
  fish:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c3-5 9-6 13-3l5-3v12l-5-3c-4 3-10 2-13-3z"/><circle cx="8.5" cy="11" r=".9" fill="currentColor"/></svg>',
  gear:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  x:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  undo:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  play:'<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>',
  pause:'<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  again:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg>',
  cards:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="6" width="13" height="15" rx="2.5"/><path d="M8 3h10.5A2.5 2.5 0 0 1 21 5.5V17"/></svg>',
  test:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  chart:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 20V11M12 20V5M19 20v-6"/></svg>',
  search:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  dots:'<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  pen:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  note:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  plus:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  folder:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  upload:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7 9l5-5 5 5M5 20h14"/></svg>',
  shuffle:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  ok:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>'
};

/* ---------- linh vật: sticker mèo của Na ---------- */
// v77: linh vật là mèo Mụt Ruồi, sticker cắt từ tranh màu nước Na vẽ (img/st/*.webp)
const STK0={home:['co_chua','gai','dung','con_nho','bung_dua','con_cua','mat','tam','lon_be'],yay:['hun','lena','le_luoi','gia_dinh','tam','lon_be'],sad:['nam_ngua','cong','rinh','rut_ruot','hoan_doi'],fish:['ca_hong','ca_lau_kieng','ca_ro_phi','ca_trau','ca_xanh','tom'],logo:['mat'],people:['hun','lena','gia_dinh','hoan_doi','rut_ruot']};
// bản 84: bộ sticker theo vai (thường / Nhớ / Quên / cá / logo). Bố cục cố định, chỉ ảnh trong từng vai thay đổi.
// S.stkOff: sticker đã tắt (đồng bộ). Sticker tự thêm lưu ở máy này (ls kotsu-stku), id bắt đầu bằng 'u'.
const STK_ROLES=['home','yay','sad','fish','logo'];
const STKU=Object.assign({},ls.get('kotsu-stku',{})||{});
let STK={},STKALL=[];
// bản 97: tên nhóm sticker do anh tự đặt (S.stkName), mặc định không gắn với con vật nào. Chỗ hiện sticker bật/tắt theo từng màn (S.stkHide).
const STKROLES=[['home',['Sticker thường (trang chính, khi học, nền)','Usual (home, studying, background)']],['yay',['Khi bấm Nhớ, xong bài','On Remember, done']],['sad',['Khi bấm Quên','On Forgot']],['fish',['Sticker trang trí nền','Background decor']],['logo',['Logo cạnh tên app','Logo']]];
const stkDef=r=>{const d=STKROLES.find(x=>x[0]===r);return d?L(d[1][0],d[1][1]):r};
const stkName=r=>(S.stkName||{})[r]||stkDef(r);
const STKPLACES=[['home',['Trang chính','Home']],['study',['Khi học thẻ','Studying']],['flip',['Khi tự lướt','Flip decks']],['exam',['Luyện đề','Practice tests']],['tank',['Bể cá','Fish tank']],['sys',['Hệ thống','Settings']]];
function stkScreen(){return SS?'exam':AK?'study':FV?'flip':({exam:'exam',examstats:'exam',sys:'sys',tank:'tank'}[TAB]||'home')}
function stkPlace(){if(GUEST&&!S.stkG0){S.stkG0=1;S.stkHide=STKPLACES.map(x=>x[0]);try{save()}catch(e){}}if(!S.stkTank0){S.stkTank0=1;S.stkHide=[...new Set([...(S.stkHide||[]),'tank'])];try{save()}catch(e){}}const off=new Set(S.stkHide||[]);document.documentElement.classList.toggle('nostk',off.has(stkScreen()))}
function stkRebuild(){const off=new Set(S.stkOff||[]);STK={};
  STK_ROLES.forEach(r=>{STK[r]=STK0[r].filter(n=>!off.has(n))});
  Object.entries(STKU).forEach(([id,u])=>{if(off.has(id))return;(u.roles||['home']).forEach(r=>{if(STK[r])STK[r].push(id)})});
  if(!STK.home.length)STK.home=STK0.home.slice();['yay','sad'].forEach(r=>{if(!STK[r].length)STK[r]=STK.home.slice()});if(!STK.logo.length)STK.logo=STK.home.slice(0,1);
  STKALL=[...new Set([...STK.home,...STK.yay,...STK.sad])];for(const k in STKC)delete STKC[k]}
const pickOne=a=>a[Math.floor(Math.random()*a.length)];
const stkSrc=n=>STKU[n]?STKU[n].src:'img/st/'+n+'.webp';
const STKC={};stkRebuild();
function dog(cls,id,name){cls=cls||'';const c0=cls.split(' ')[0];
  const mood=/\byay\b/.test(cls)||name==='done'?'yay':/\bsad\b/.test(cls)?'sad':'';
  let n;if(mood)n=(name!=='done'&&STKC['m_'+mood])||pickOne(STK[mood]);else if(c0==='fb')n=pickOne(STK.fish.length?STK.fish:STK.home);else if(c0==='mini')n=STK.logo[0];else{const k=c0||name||'x';n=STKC[k]||(STKC[k]=pickOne(STK.home))}
  if(mood&&name!=='done'&&id)setTimeout(()=>{const el=document.getElementById(id);if(el&&el.dataset.n===n)sprAct(el,'calm')},2200);
  return `<div class="dog stk ${cls} st-${n}" ${id?`id="${id}"`:''} data-n="${n}" aria-hidden="true"><img src="${stkSrc(n)}" alt="" draggable="false"></div>`}
// đổi sticker theo tâm trạng: yay (Nhớ), sad (Quên), talk (bấm vào mèo), calm (về dáng thường)
function sprAct(el,cls,ms){if(!el)return;const im=el.querySelector('img');if(!im)return;
  const pool=cls==='yay'?STK.yay:cls==='sad'?STK.sad:STK.home;let n=pickOne(pool);if(pool.length>1)while(n===el.dataset.n)n=pickOne(pool);
  if(cls==='calm'){const k=(el.className.match(/\b(perch|buddy|big|mini)\b/)||[])[1];if(k&&STKC[k])n=STKC[k]}
  if(cls==='yay'||cls==='sad')STKC['m_'+cls]=n;el.dataset.n=n;im.src=stkSrc(n);el.classList.remove('talk','yay','sad','pop');void el.offsetWidth;el.classList.add('pop');clearTimeout(el._s);el._s=setTimeout(()=>el.classList.remove('pop'),600)}
function dogSay(el,txt,ms){if(!el)return;let b=el.querySelector('.bubble');if(!b){b=document.createElement('div');b.className='bubble';el.appendChild(b)}b.textContent=txt;b.classList.remove('show');void b.offsetWidth;b.classList.add('show');clearTimeout(b._t);b._t=setTimeout(()=>b.classList.remove('show'),ms||3200)}
function dogDo(el,act){if(!el)return;el.classList.remove('hop','tilt','buzz');void el.offsetWidth;el.classList.add(act);clearTimeout(el._d);el._d=setTimeout(()=>el.classList.remove(act),800)}
const DOG_LINES=()=>[L('Học tiếp nha anh Nhân~','Let’s keep going~'),L('Thẻ nào khó để tui canh cho.','I’ll guard the hard ones.'),L('Uống miếng nước rồi học tiếp nè.','Sip some water, then back to it.'),L('Tui nằm đây chờ anh nè~~','I’m right here waiting~~'),L('Hun một cái rồi học tiếp~','A kiss, then back to it~'),L('Một thẻ một thẻ là xong hết thôi.','One card at a time.')];
const PRAISE=()=>[L('Anh Nhân giỏi quá trời~~','You did amazing~~'),L('Thương anh nhiều lắm!','Love you lots!'),L('Hun anh một cái nè~','Here’s a kiss~'),L('Xong rồi, đi ăn gì ngon thôi!','Done! Snack time!'),L('Vui tròn như trái dưa luôn~','Round as a melon with joy~'),L('Mai học tiếp với tui nha~','Study with me again tomorrow~')];
/* ---------- audio ---------- */
let AU=null,AUQ=null,AUTick=null;
function stopAudio(){if(AU)AU.pause();clearInterval(AUTick);AUQ=null;const b=$('#aubtn');if(b)b.innerHTML=I.play}
const AUENC={};
async function encAudio(name){
  if(AUENC[name])return AUENC[name];
  return AUENC[name]=(async()=>{const buf=new Uint8Array(await fetch('data/audio/'+name+'.bin').then(r=>{if(!r.ok)throw new Error('audio '+r.status);return r.arrayBuffer()}));
    const key=await deriveKey(codeNow(),buf.slice(0,16));
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(16,28)},key,buf.slice(28));
    return URL.createObjectURL(new Blob([plain],{type:'audio/mpeg'}))})().catch(e=>{delete AUENC[name];throw e});
}
async function playSeg(q,restart){
  if(!AU){AU=new Audio();AU.preload='auto'}
  let src=q.audio;
  if(src.startsWith('enc:')){const bt=$('#aubtn');if(bt&&!AUENC[src.slice(4)])bt.classList.add('loading');
    try{src=await encAudio(src.slice(4))}catch(e){console.warn(e);toast(L('Chưa tải được file nghe','Could not load the audio'));if(bt)bt.classList.remove('loading');return}
    if(bt)bt.classList.remove('loading')}
  const [a,b]=q.t;
  const go=()=>{if(restart||AU.currentTime<a||AU.currentTime>=b-0.2)AU.currentTime=a;AU.play().catch(()=>toast(L('Không phát được âm thanh','Could not play audio')))};
  if(AU.dataset.src!==q.audio){AU.src=src;AU.dataset.src=q.audio;AU.addEventListener('loadedmetadata',go,{once:true});AU.load()}else go();
  AUQ=q.id;const bt=$('#aubtn');if(bt)bt.innerHTML=I.pause;
  clearInterval(AUTick);AUTick=setInterval(()=>{
    const tr=$('#autrack');if(tr)tr.style.width=Math.min(100,Math.max(0,(AU.currentTime-a)/(b-a)*100))+'%';
    const tt=$('#autime');if(tt)tt.textContent=fmtTime(AU.currentTime-a)+' / '+fmtTime(b-a);
    if(AU.currentTime>=b){AU.pause();stopAudio()}
  },200);
}
function audioHTML(q){return `<div class="audio"><button class="play" id="aubtn" aria-label="Play">${I.play}</button><div class="track"><i id="autrack"></i></div><span class="tiny" id="autime">0:00 / ${fmtTime(q.t[1]-q.t[0])}</span><button class="again" id="aurestart" aria-label="Replay">${I.again}</button></div>`}
function bindAudio(q){const b=$('#aubtn');if(!b)return;b.onclick=()=>{if(AUQ===q.id&&!AU.paused){AU.pause();b.innerHTML=I.play}else playSeg(q)};$('#aurestart').onclick=()=>playSeg(q,true)}

/* ---------- khung ---------- */
/* ---------- bầu trời động: mây trôi, màu theo giờ, nghiêng máy; đêm là ngân hà ---------- */
function cloud(cls,top,w,dur,delay,op){return `<div class="cloud ${cls}" style="top:${top}%;--w:${w}px;--dur:${dur}s;animation-delay:-${delay}s;opacity:${op}"><i></i><i></i><i></i><i></i></div>`}
const STARS=(()=>{let r='';let seed=7;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  for(let k=0;k<150;k++){const x=rnd()*400,y=rnd()*800,big=rnd();const rr=big>.93?1.7:big>.75?1.1:.6;r+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr}" class="tw t${k%4}"/>`}return r})();
const SPARK=[[8,6,1],[84,4,1.2],[76,47,.9],[22,72,.7],[50,20,.6],[92,30,.5],[12,38,.55],[64,64,.6],[36,90,.5],[88,82,.45]];
const SKY=`<div class="sky"><div class="sky-grad"></div>
<div class="paint pday"></div><div class="tint"></div>
<div class="meadow"></div>
<img class="bfly" src="img/butterfly.webp" alt="">
<div class="night"><div class="paint pnight"></div>
<div class="wisp w1"></div><div class="wisp w2"></div><div class="wisp w3"></div>
<svg class="stars" width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">${STARS}</svg>
${SPARK.map(([x,y,k],i)=>`<img class="spark" src="img/star.webp" alt="" style="left:${x}%;top:${y}%;--k:${k};animation-delay:-${(i*0.7).toFixed(1)}s">`).join('')}
<div id="shoot"></div></div><div class="paper"></div><div class="deco"></div></div>`;
// sticker mèo dán lệch khắp nền như sổ dán sticker; mỗi lần mở app đổi bộ khác
const DECO_SLOTS=[[90,93,-12],[82,3,10],[-7,30,8],[85,24,-9],[-5,53,-5],[84,47,12],[-6,76,10],[82,72,-7],[36,90,-4],[22,-2,6],[60,-3,-8],[48,38,5],[16,62,-10],[66,84,7]];
const DECO_SIDE=[[-9,13,-12],[79,17,10],[-10,37,8],[81,41,-9],[-9,61,-5],[80,65,12],[-10,85,10],[79,89,-7]];
function decoFill(){const d=document.querySelector('.sky .deco');if(!d)return;const dm=S.deco||'many';if(dm==='off'){d.innerHTML='';return}
  // bản 81: không đặt sẵn chỗ; DECOFREE tìm chỗ trống thật trên màn (không đè nội dung, không lọt ra mép) rồi mới hiện sticker
  const N=dm==='few'?6:16;const cats=[...STKALL].sort(()=>Math.random()-.5),fish=[...STK.fish].sort(()=>Math.random()-.5);let ci=0,fi=0;
  d.innerHTML=[...Array(N).keys()].map(k=>{const isF=k%4===3&&fish.length>0;const n=isF?fish[fi++%fish.length]:cats[ci++%cats.length];const r=((k*37)%25)-12;
    return `<img class="dk hid${isF?' fish':''}" src="${stkSrc(n)}" alt="" draggable="false" style="--r:${r}deg;--d:${(k*0.37%2.4).toFixed(2)}s">`}).join('');try{DECOFREE.refresh()}catch(e){}}
function ensureSky(){if(!document.querySelector('.sky')){document.body.insertAdjacentHTML('afterbegin',SKY);decoFill();SKYFX.start();DECOFREE.start()}}
// bản 81: sticker nền nào bị nội dung (thẻ, chữ, nút) che một phần thì ẩn đi, để không có sticker nào bị cắt mặt hay cắt nửa
const DECOFREE=(()=>{let els=[],t=0,raf=0,on=false;
  const MEDIA=/^(IMG|SVG|CANVAS|INPUT|SELECT|TEXTAREA|BUTTON|VIDEO|HR)$/i;
  function collect(){els=[];const app=document.getElementById('app');if(!app)return;
    const all=[...app.querySelectorAll('*'),...document.querySelectorAll('body>.veil *')];
    for(const e of all){const c=getComputedStyle(e);if(c.display==='none'||c.visibility==='hidden'||c.opacity==='0')continue;
      const bg=(c.backgroundColor!=='rgba(0, 0, 0, 0)'&&c.backgroundColor!=='transparent')||c.backgroundImage!=='none'||c.boxShadow!=='none';
      if(bg||MEDIA.test(e.tagName)||[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))els.push(e)}}
  function rects(){const A=innerWidth*innerHeight,R=[];
    for(const e of els){if(!e.isConnected)continue;const r=e.getBoundingClientRect();if(r.width<2||r.height<2||r.bottom<0||r.top>innerHeight||r.width*r.height>A*.85)continue;R.push({l:r.left-8,t:r.top-8,r:r.right+8,b:r.bottom+8,a:r.width*r.height})}
    R.sort((x,y)=>y.a-x.a);const K=[];for(const r of R){if(!K.some(k=>k.l<=r.l&&k.t<=r.t&&k.r>=r.r&&k.b>=r.b))K.push(r)}return K}
  const hit=(R,x,y,w,h)=>R.some(r=>r.l<x+w&&r.r>x&&r.t<y+h&&r.b>y);
  // full=true: tìm chỗ mới cho sticker đang ẩn; full=false (đang cuộn): chỉ ẩn sticker bị nội dung đè
  function check(full){raf=0;const ds=[...document.querySelectorAll('.sky .deco .dk')];if(!ds.length)return;const R=rects();const W=innerWidth,H=innerHeight,m=W<700?6:14;const placed=[];
    ds.forEach(d=>{if(d.classList.contains('hid')||!d.dataset.x)return;const x=+d.dataset.x,y=+d.dataset.y,w=d.offsetWidth;
      if(x+w>W-m+1||y+w>H-m+1||hit(R,x,y,w,w)||hit(placed,x,y,w,w)){d.classList.add('hid');return}placed.push({l:x+w*.08,t:y+w*.08,r:x+w*.92,b:y+w*.92})});
    if(!full)return;
    ds.forEach(d=>{if(!d.classList.contains('hid'))return;const w=d.offsetWidth;if(!w)return;const st=Math.max(16,w/4),C=[];
      for(let y=m;y+w<=H-m;y+=st)for(let x=m;x+w<=W-m;x+=st)C.push([x,y]);
      for(let k=C.length-1;k>0;k--){const q=Math.floor(Math.random()*(k+1));[C[k],C[q]]=[C[q],C[k]]}
      const c=C.find(([x,y])=>!hit(R,x,y,w,w)&&!hit(placed,x,y,w,w));if(!c)return;
      d.dataset.x=c[0];d.dataset.y=c[1];d.style.setProperty('--x',c[0]+'px');d.style.setProperty('--y',c[1]+'px');d.classList.remove('hid');placed.push({l:c[0]+w*.08,t:c[1]+w*.08,r:c[0]+w*.92,b:c[1]+w*.92})})}
  let st2=0;const sched=()=>{if(!on)return;if(!raf)raf=requestAnimationFrame(()=>check(false));clearTimeout(st2);st2=setTimeout(()=>check(true),300)};
  // bản 97: đợi hiệu ứng hiện vào (trượt lên, mờ dần) chạy xong mới đo chỗ trống. Trước đây đo lúc tiêu đề còn đang trượt hoặc còn trong suốt nên sticker đè lên tiêu đề, tab.
  let gen=0;
  function refresh(){clearTimeout(t);const g=++gen;t=setTimeout(async()=>{
    collect();check(false);
    try{const an=(document.getAnimations?document.getAnimations():[]).filter(a=>{const e=a.effect&&a.effect.target;if(e&&e.closest&&e.closest('.sky'))return false;const ct=a.effect&&a.effect.getComputedTiming?a.effect.getComputedTiming():null;return a.playState==='running'&&ct&&isFinite(ct.endTime)});
      if(an.length)await Promise.race([Promise.all(an.map(a=>a.finished.catch(()=>{}))),new Promise(r=>setTimeout(r,1500))])}catch(e){}
    if(g!==gen)return;collect();check(true)},150)}
  function start(){if(on)return;on=true;
    new MutationObserver(ms=>{if(ms.some(m=>!(m.target.closest&&m.target.closest('.sky,.tank'))))refresh()}).observe(document.body,{childList:true,subtree:true,characterData:true});
    addEventListener('scroll',sched,{capture:true,passive:true});addEventListener('resize',()=>{decoFill();refresh()});refresh()}
  return {start,refresh}})();
const SKYFX=(()=>{
  // màu trời theo giờ (ban ngày): bình minh hồng, trưa xanh, chiều vàng cam
  const K=[[5,'#f0a9b4','#fcd9c8'],[7,'#7fbcf0','#d4ebfb'],[11,'#5aa8ec','#cfe8fb'],[15,'#72b4ee','#d9ecfa'],[17,'#f2b07a','#fbdcc0'],[18.5,'#d98aa8','#f6cfc8'],[24,'#d98aa8','#f6cfc8']];
  const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,t)=>'#'+hex(a).map((v,i)=>Math.round(v+(hex(b)[i]-v)*t).toString(16).padStart(2,'0')).join('');
  function tint(){const d=new Date(),h=d.getHours()+d.getMinutes()/60;let i=0;while(i<K.length-1&&K[i+1][0]<=h)i++;
    const A=K[i],B=K[Math.min(i+1,K.length-1)];const t=B[0]>A[0]?Math.min(1,Math.max(0,(h-A[0])/(B[0]-A[0]))):0;
    const r=document.documentElement.style;const hh=h<5?K[0]:null;r.setProperty('--day1',hh?hh[1]:mix(A[1],B[1],t));r.setProperty('--day2',hh?hh[2]:mix(A[2],B[2],t));
    r.setProperty('--tinto',Math.min(.5,Math.pow(Math.abs(h-12.5)/6.5,1.6)*.5).toFixed(3));r.setProperty('--sunx',(10+80*Math.min(1,Math.max(0,(h-6)/12)))+'%');r.setProperty('--suny',(8+28*Math.abs((h-12)/6))+'%')}
  // nghiêng máy / rê chuột: các lớp mây lệch nhau
  let tx=0,ty=0,cx=0,cy=0,raf=0;
  function loop(){cx+=(tx-cx)*.08;cy+=(ty-cy)*.08;const r=document.documentElement.style;r.setProperty('--px',cx.toFixed(3));r.setProperty('--py',cy.toFixed(3));raf=Math.abs(tx-cx)+Math.abs(ty-cy)>.001?requestAnimationFrame(loop):0}
  const kick=()=>{if(!raf)raf=requestAnimationFrame(loop)};
  function onOri(e){if(e.gamma==null)return;tx=Math.max(-1,Math.min(1,e.gamma/30));ty=Math.max(-1,Math.min(1,((e.beta||45)-45)/30));kick()}
  function tilt(){if(S.tilt===0)return;window.addEventListener('deviceorientation',onOri)}
  function askTilt(){ // iPhone cần anh cho phép một lần
    const D=window.DeviceOrientationEvent;if(D&&typeof D.requestPermission==='function'){return D.requestPermission().then(r=>{if(r==='granted'){S.tilt=1;save();tilt();return true}return false}).catch(()=>false)}
    S.tilt=1;save();tilt();return Promise.resolve(true)}
  // sao băng
  function shoot(){const el=document.getElementById('shoot');if(el&&isNight()&&!document.hidden){const st=document.createElement('i');st.style.left=(20+Math.random()*70)+'%';st.style.top=(Math.random()*35)+'%';el.appendChild(st);setTimeout(()=>st.remove(),1600)}setTimeout(shoot,6000+Math.random()*14000)}
  let started=false;
  return {start(){if(started)return;started=true;tint();setInterval(tint,120000);
      window.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;tx=(e.clientX/innerWidth-.5)*1.4;ty=(e.clientY/innerHeight-.5)*1.4;kick()},{passive:true});
      const D=window.DeviceOrientationEvent;if(D&&typeof D.requestPermission!=='function')tilt();else if(S.tilt===1){const once=()=>{askTilt();document.removeEventListener('pointerup',once)};document.addEventListener('pointerup',once)}
      setTimeout(shoot,4000)},askTilt,needsAsk:()=>{const D=window.DeviceOrientationEvent;return !!(D&&typeof D.requestPermission==='function')}};
})();
function shell(inner,{tabs=true}={}){
  try{stkPlace()}catch(e){}
  ensureSky();document.body.classList.remove('studying');
  const same=LASTPAGE===TAB+'|'+(AK?1:0);LASTPAGE=TAB+'|'+(AK?1:0);
  $('#app').innerHTML=`<div class="wrap ${same?'':'enter'}${tabs?'':' notabs'}">${GUEST&&tabs?`<div class="gkbar"><span>${L('Bản dùng thử','Guest access')} · ${gkLeftTxt()}</span><button class="btn sm line" id="gkout">${L('Thoát','Leave')}</button></div>`:''}${inner}</div>`+(tabs?`<nav class="tabs">
   ${[['home',I.cards,L('Học thẻ','Study')],['exam',I.test,L('Luyện đề','Practice')],['tank',I.fish,L('Bể cá','Fish tank')],['sys',I.gear,L('Hệ thống','System')]].map(([k,j,v])=>`<button data-tab="${k}" class="${mainTab()===k?'on':''}"><b>${j}</b>${v}</button>`).join('')}</nav>`:'');
  if($('#gkout'))$('#gkout').onclick=()=>{if(confirm(L('Thoát bản dùng thử trên máy này?','Leave guest access on this device?')))gkOut()};
  $$('[data-tab]').forEach(b=>b.onclick=()=>{const k=b.dataset.tab;if(k==='exam')EXD=null;TAB=k==='home'?(S.lastStudy||'home'):k==='exam'?(S.lastExam||'exam'):k;if(TIP)TIP.style.display='none';render()});
  $$('[data-sub]').forEach(b=>b.onclick=()=>{TAB=b.dataset.sub;if(STUDY_SUB.includes(TAB))S.lastStudy=TAB;else if(EXAM_SUB.includes(TAB))S.lastExam=TAB;save();BR.pick=null;if(TIP)TIP.style.display='none';render()});
  window.scrollTo(0,0);
}
let LASTPAGE='';
function full(inner){LASTPAGE='';ensureSky();try{stkPlace()}catch(e){}document.body.classList.add('studying');$('#app').innerHTML=`<div class="sess">${inner}</div>`}
function greet(){const h=new Date().getHours();return L(h<11?'Chào buổi sáng':h<18?'Chào buổi chiều':'Chào buổi tối',h<11?'Good morning':h<18?'Good afternoon':'Good evening')+(GUEST?'':L(', anh Nhân',', Nhân'))}
const STUDY_SUB=['home','browse','stats'],EXAM_SUB=['exam','examstats'];
function mainTab(){return STUDY_SUB.includes(TAB)?'home':EXAM_SUB.includes(TAB)?'exam':TAB==='tank'?'tank':'sys'}
function subnav(){if(!DATA)return '';
  const m=mainTab();const it=m==='home'?[['home',L('Tổng quan','Overview')],['browse',L('Duyệt thẻ','Browse')],['stats',L('Thống kê','Stats')]]:m==='exam'?[['exam',L('Bộ đề','Tests')],['examstats',L('Thống kê','Stats')]]:null;
  return it?`<div class="subnav">${it.map(([k,l])=>`<button data-sub="${k}" class="${TAB===k?'on':''}">${l}</button>`).join('')}</div>`:''}
function header(){return `<div class="top"><div class="brand">${dog('mini')}<div>${APP}<small>${greet()}</small></div></div>${DATA?SYNC.chip():''}</div>${subnav()}`}

function sys(){
  const draw=()=>{shell(`${header()}<div class="h">${L('Hệ thống','System')}</div><div class="sysgrid">
   <div class="card"><div class="ot">${L('Ngôn ngữ','Language')}</div>
    <div class="seg">${[['vi','Tiếng Việt'],['en','English']].map(([k,l])=>`<button data-l="${k}" class="${S.lang===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="ot">${L('Giao diện','Appearance')}</div>
    <div class="seg" id="smode">${[['auto',L('Theo giờ','By time')],['day',L('Ban ngày','Day')],['night',L('Ban đêm','Night')]].map(([k,l])=>`<button data-m="${k}" class="${S.mode===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="tiny" style="margin-top:6px">${L('Theo giờ: ban đêm từ 18:00 đến 6:00.','By time: starry night from 18:00 to 6:00.')}</div></div>
   <div class="card"><div class="ot">${L('Sticker nền','Background stickers')}</div>
    <div class="seg">${[['many',L('Dán dày','Lots')],['few',L('Dán ít','A few')],['off',L('Tắt','Off')]].map(([k,l])=>`<button data-dk="${k}" class="${(S.deco||'many')===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="tiny" style="margin-top:6px">${L('Sticker do Na vẽ, mỗi lần mở app đổi bộ khác.','Stickers drawn by Na; a new mix every time you open the app.')}</div>
    <div class="tiny" style="margin:14px 0 6px">${L('Hiện sticker ở đâu (gồm sticker nền, sticker góc thẻ và sticker bật lên khi chấm)','Show stickers on (background, card corner and grading pop-ups)')}</div>
    <div class="chips stkpl">${STKPLACES.map(([k,n])=>`<button class="chip ${(S.stkHide||[]).includes(k)?'':'on'}" data-stkpl="${k}">${L(n[0],n[1])}</button>`).join('')}</div></div>
   <div class="card"><div class="ot">${L('Màu chủ đạo','Theme colour')}</div>
    <div class="thm">${THEMES.map(([k,n,a,b])=>{const T=themeOf();return `<button class="thsw ${T.a===a&&T.b===b?'on':''}" data-th="${k}" style="--a:${a};--b:${b}"><i></i><span>${L(n[0],n[1])}</span></button>`}).join('')}</div>
    <div class="thcus"><label>${L('Màu chính','Main')}<input type="color" id="tha" value="${themeOf().a}"></label><label>${L('Màu phụ','Accent')}<input type="color" id="thb" value="${themeOf().b}"></label></div>
    <div class="tiny" style="margin-top:6px">${L('Đổi màu nút, nền chấm, băng dính. Bố cục giữ nguyên. Đồng bộ giữa các máy.','Changes buttons, dotted paper and tape. Layout stays the same. Synced across devices.')}</div></div>
   <div class="card"><div class="ot">${L('Bộ sticker','Sticker set')}</div>
    <div class="tiny" style="margin-bottom:8px">${L('Chạm vào sticker để tắt hoặc bật lại. Chạm vào tên nhóm để đổi tên.','Tap a sticker to turn it off or on. Tap a group name to rename it.')}</div>
    ${STKROLES.map(([r])=>{const t=`<input class="stkrn" data-stkn="${r}" value="${esc(stkName(r))}" aria-label="${L('Tên nhóm','Group name')}">`;const off=new Set(S.stkOff||[]);const ns=[...new Set([...STK0[r],...Object.keys(STKU).filter(id=>(STKU[id].roles||[]).includes(r))])];
      return `<div class="stkrole"><div class="stkrt">${t}</div><div class="stkgrid">${ns.map(n=>`<button class="stkt ${off.has(n)?'off':''}" data-stk="${n}" title="${n}"><img src="${stkSrc(n)}" alt="" loading="lazy">${STKU[n]?`<span class="stkx" data-stkdel="${n}" aria-label="${L('Xóa','Delete')}">×</span>`:''}</button>`).join('')}</div></div>`}).join('')}
    <div class="stkadd"><select class="field sm" id="stkrole">${STKROLES.map(([k])=>`<option value="${k}">${esc(stkName(k))}</option>`).join('')}</select><label class="btn line sm">${L('+ Thêm sticker','+ Add stickers')}<input type="file" id="stkfile" accept="image/*" multiple hidden></label></div>
    <div class="tiny" style="margin-top:6px">${L('Ảnh PNG nền trong suốt đẹp nhất. Sticker tự thêm chỉ nằm trên máy này; việc tắt/bật thì đồng bộ.','Transparent PNGs look best. Added stickers stay on this device; on/off choices sync.')}</div></div>
   <div class="card"><div class="ot">${L('Nhạc nền','Background music')}</div>
    <div class="row"><div class="seg grow">${[[1,L('Bật','On')],[0,L('Tắt','Off')]].map(([k,l])=>`<button data-mu="${k}" class="${(MUSIC.on?1:0)===k?'on':''}">${l}</button>`).join('')}</div></div>
    <div class="row" style="margin-top:12px"><span class="tiny">${L('Âm lượng','Volume')}</span><input type="range" id="smv" class="grow" min="0" max="100" value="${Math.round((S.vol??0.5)*100)}" style="accent-color:var(--bee-deep)"></div>
    <div class="tiny" style="margin-top:8px">${L('Nhạc do app tự soạn, không lặp lại. Ban ngày sáng và nhịp vừa, ban đêm chậm và mơ màng hơn. Bật tắt nhanh bằng nút nốt nhạc khi học.','Generative music that never repeats: brighter by day, slower and dreamier at night. Toggle with the note button while studying.')}</div></div>
   <div class="card"><div class="ot">${L('Hiệu ứng âm thanh','Sound effects')}</div>
    <div class="seg">${[[1,L('Bật','On')],[0,L('Tắt','Off')]].map(([k,l])=>`<button data-sf="${k}" class="${(S.sfx===0?0:1)===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="row" style="margin-top:12px"><span class="tiny">${L('Âm lượng','Volume')}</span><input type="range" id="sfv" class="grow" min="0" max="100" value="${Math.round((S.sfxv??0.6)*100)}" style="accent-color:var(--bee-deep)"></div>
    <div class="row wrapbtn" style="margin-top:10px">${[['ok',L('Nhớ','Remembered')],['ng',L('Quên','Forgot')],['flip',L('Lật thẻ','Flip')],['woof',L('Bấm sticker','Tap sticker')]].map(([k,l])=>`<button class="btn line sm" data-try="${k}">▶ ${l}</button>`).join('')}</div>
    <div class="tiny" style="margin-top:8px">${L('Nếu iPhone đang gạt im lặng thì sẽ không nghe tiếng.','No sound when the iPhone silent switch is on.')}</div></div>
   <div class="card"><div class="ot">${L('Kỳ thi','Exam')}</div>
    <div class="kv"><span>${esc(examName())}</span><b>${examDay()?examDay().toLocaleDateString(L('vi-VN','en-GB')):L('chưa đặt','not set')}</b></div>
    <button class="btn line" id="sexd" style="margin-top:10px">${L('Đổi ngày thi','Change exam date')}</button></div>
   <div class="card"><div class="ot">${L('Cỡ chữ trên thẻ','Text size on cards')}</div>
    <div class="row"><button class="btn line" id="sm" ${S.size?'':'disabled'}>A−</button><b class="tiny grow center" style="font-size:15px">${SIZES[S.size]}px</b><button class="btn line" id="sp" ${S.size<SIZES.length-1?'':'disabled'}>A+</button></div>
    <div class="jp szprev" style="font-size:${SIZES[S.size]}px">日本語の勉強</div>
    <input type="range" id="srng" min="0" max="${SIZES.length-1}" value="${S.size}" style="width:100%;margin-top:12px;accent-color:var(--bee-deep)">
    <div class="tiny" style="margin-top:8px">${L(`${SIZES.length} nấc, từ ${SIZES[0]}px đến ${SIZES[SIZES.length-1]}px. Khi đang học, bấm nút hai chữ T ở góc trên để đổi nhanh. Cỡ chữ lúc làm đề là riêng, chỉnh bằng nút đó ngay trong màn làm đề.`,`${SIZES.length} steps. While studying, tap the Tt button at the top to change it.`)}</div></div>
   <div class="card"><div class="ot">${L('Ngày mới bắt đầu lúc','New day starts at')}</div>
    <div class="row"><button class="btn line" id="dhm">−</button><b class="grow center" id="dhv" style="font-size:22px">${dayHour()}:00</b><button class="btn line" id="dhp">+</button></div>
    <div class="tiny" style="margin-top:8px">${L('Đến giờ này app mới tính sang ngày mới: mở thẻ mới và đếm lại số thẻ ôn trong ngày. Hay thức khuya thì để muộn hơn.','At this hour the app rolls over to a new day: new cards open and daily counts reset. Night owls can set it later.')}</div></div>
   ${PAD.settingsHTML()}
   <div class="card"><div class="ot">${L('Dữ liệu','Data')}</div>
    <div class="kv"><span>${L('Bộ thẻ Anki cập nhật','Anki collection updated')}</span><b>${ls.get('kotsu-colv')?new Date(ls.get('kotsu-colv')*1000).toLocaleDateString(L('vi-VN','en-GB')):'—'}</b></div>
    <div class="tiny" style="margin:6px 0 12px">${L('Tiến độ học lưu trên máy này, đồng thời được gửi lên kho chung. Điện thoại và máy tính nhập cùng mã sẽ thấy cùng tiến độ.','Progress is saved here and synced. Devices with the same code share progress.')}</div>
    <div class="ot" style="margin-top:4px">${L('Đồng bộ','Sync')}</div>${SYNC.detail()}
    ${SYNC.on?`<div class="kv kvst" style="margin-top:6px"><span>${L('Dấu kiểm tra','Check code')}</span><b id="schk">…</b></div>
    <div class="tiny" style="margin-top:4px">${L('Đồng bộ xong trên cả hai máy, dấu kiểm tra và số thẻ đến hạn giống nhau là hai máy đã khớp.','After syncing both devices, matching codes mean they agree.')}</div>
    <div class="row wrapbtn" style="margin:10px 0 12px"><button class="btn line" id="ssync">${L('Đồng bộ ngay','Sync now')}</button><button class="btn line" id="sfull">${L('Gửi lại toàn bộ','Resend everything')}</button></div>`:'<div style="height:12px"></div>'}
    <button class="btn line" id="slock">${L('Khóa app trên máy này','Lock app on this device')}</button></div>
  ${GUEST?'':`<div class="h">${L('Key cho bạn làm đề','Guest key')}</div>
  <div class="card"><div class="tiny" style="margin-bottom:10px">${L('Mỗi key là một tài khoản riêng: bạn dùng đủ mọi chức năng, tiến độ đồng bộ giữa các máy của bạn bằng cùng key đó, tách hẳn khỏi dữ liệu của anh. Hết hạn thì key tự khóa.','Each key is a separate account with every feature, synced across their devices, kept apart from yours. Locks itself when it expires.')}</div>
    <div class="gkmake"><label class="gklab">${L('Tên bạn','Friend')}</label><input class="field" id="gkn" maxlength="40" placeholder="${L('vd: Hùng','e.g. Alex')}">
      <label class="gklab">${L('Dùng được trong','Valid for')}</label><div class="seg gkdays">${[1,3,7,14,30].map(d=>`<button data-gd="${d}" class="${d===3?'on':''}">${d} ${L('ngày','d')}</button>`).join('')}</div>
      <button class="btn bee gkgo" id="gkmk">${L('Tạo key và chép link','Make key & copy link')}</button></div>
    ${gkListHTML()}</div>`}
  </div>`);
    $$('[data-l]').forEach(b=>b.onclick=()=>{S.lang=b.dataset.l;save();applyLook();draw()});
    $$('[data-mu]').forEach(b=>b.onclick=()=>{MUSIC.set(b.dataset.mu==='1');draw()});
    $$('[data-sf]').forEach(b=>b.onclick=()=>{SFX.set(b.dataset.sf==='1');draw()});
    $('#sfv').oninput=e=>{S.sfxv=+e.target.value/100;save()};$('#sfv').onchange=()=>SFX.play('ok');
    $$('[data-try]').forEach(b=>b.onclick=()=>SFX.play(b.dataset.try));
    const chk=()=>{const e=$('#schk');if(e)SYNC.check().then(r=>{const x=$('#schk');if(x)x.textContent=`${r.code} · ${r.due} ${L('thẻ đến hạn','due')} · ${r.n} ${L('thẻ','cards')} · ${L('bản','v')} ${window.APPV||''}`}).catch(()=>{})};chk();
    if($('#ssync'))$('#ssync').onclick=async()=>{await SYNC.run();chk()};
    if($('#sfull'))$('#sfull').onclick=async()=>{const b=$('#sfull');b.disabled=true;b.textContent=L('Đang gửi…','Sending…');let n=0;try{n=await SYNC.full()}catch(e){}b.disabled=false;b.textContent=L('Gửi lại toàn bộ','Resend everything');toast(L(`Đã gửi lại ${n} thẻ có thay đổi`,`Resent ${n} changed cards`));chk()};
    $$('[data-dk]').forEach(b=>b.onclick=()=>{S.deco=b.dataset.dk;save();decoFill();draw()});
    $$('[data-stkpl]').forEach(b=>b.onclick=()=>{const k=b.dataset.stkpl,o=new Set(S.stkHide||[]);o.has(k)?o.delete(k):o.add(k);S.stkHide=[...o];save();stkPlace();draw()});
    $$('[data-stkn]').forEach(i=>i.onchange=()=>{const r=i.dataset.stkn,v=i.value.trim(),m=Object.assign({},S.stkName);if(v&&v!==stkDef(r))m[r]=v;else m[r]='';S.stkName=m;save();draw()});
    const setTheme=(a,b)=>{S.theme={a,b};save();applyLook();draw()};
    $$('[data-th]').forEach(b=>b.onclick=()=>{const t=THEMES.find(x=>x[0]===b.dataset.th);setTheme(t[2],t[3])});
    if($('#tha')){$('#tha').onchange=e=>setTheme(e.target.value,themeOf().b);$('#thb').onchange=e=>setTheme(themeOf().a,e.target.value)}
    const stkApply=()=>{stkRebuild();decoFill();draw()};
    $$('[data-stk]').forEach(b=>b.onclick=e=>{const n=b.dataset.stk;if(e.target.dataset.stkdel){if(!confirm(L('Xóa sticker này khỏi máy?','Delete this sticker from this device?')))return;delete STKU[n];ls.set('kotsu-stku',STKU);S.stkOff=(S.stkOff||[]).filter(x=>x!==n);save();stkApply();return}
      const o=new Set(S.stkOff||[]);o.has(n)?o.delete(n):o.add(n);S.stkOff=[...o];save();stkApply()});
    if($('#stkfile'))$('#stkfile').onchange=async e=>{const role=$('#stkrole').value;for(const f of e.target.files){try{const src=await stkShrink(f);STKU['u'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)]={src,roles:[role]}}catch(err){}}
      try{ls.set('kotsu-stku',STKU)}catch(err){alert(L('Máy hết chỗ lưu sticker. Xóa bớt sticker tự thêm rồi thử lại.','Out of storage for stickers. Delete some added stickers and try again.'))}stkApply()};
    $$('[data-tl]').forEach(b=>b.onclick=async()=>{if(b.dataset.tl==='1'){const ok=await SKYFX.askTilt();if(!ok)toast(L('iPhone chưa cho phép cảm biến chuyển động','Motion access was not allowed'))}else{S.tilt=0;save();document.documentElement.style.setProperty('--px',0);document.documentElement.style.setProperty('--py',0)}draw()});
    $('#smv').oninput=e=>{S.vol=+e.target.value/100;save();MUSIC.vol()};
    $$('[data-m]').forEach(b=>b.onclick=()=>{S.mode=b.dataset.m;save();applyLook();draw()});
    $('#sm').onclick=()=>{S.size=Math.max(0,S.size-1);save();applyLook();draw()};
    $('#sp').onclick=()=>{S.size=Math.min(SIZES.length-1,S.size+1);save();applyLook();draw()};
    $('#sexd').onclick=()=>examDayDialog(draw);PAD.bindSettings(draw);
    const dh=d=>{S.dayHour=(dayHour()+d+24)%24;save();$('#dhv').textContent=S.dayHour+':00'};$('#dhm').onclick=()=>dh(-1);$('#dhp').onclick=()=>dh(1);
    $('#srng').oninput=e=>{S.size=+e.target.value;save();applyLook();const c=e.target.closest('.card');c.querySelector('.jp').style.fontSize=SIZES[S.size]+'px';c.querySelector('b.tiny').textContent=SIZES[S.size]+'px'};
    gkListBind();
    $$('[data-gd]').forEach(b=>b.onclick=()=>{$$('[data-gd]').forEach(x=>x.classList.toggle('on',x===b))});
    if($('#gkmk'))$('#gkmk').onclick=async()=>{const on=$('[data-gd].on'),d=on?+on.dataset.gd:3,k=await gkMake(ls.get('kotsu-code',''),d),url=location.origin+location.pathname+'#k='+k;
      const g=await gkRead(k);if(g&&g.id){S.gkeys=(S.gkeys||[]).concat([{id:g.id,k,exp:g.exp,at:Date.now(),name:($('#gkn').value||'').trim().slice(0,40)}]);save();$('#gkn').value='';GKNEW=g.id;const box=$('#gklist');if(box){box.outerHTML=gkListHTML();gkListBind()}}
      try{await navigator.clipboard.writeText(url);toast(L('Đã tạo key và chép link. Dán gửi cho bạn là xong.','Key made, link copied.'))}catch(e){toast(L('Đã tạo key. Bấm Chép link ở dưới để gửi bạn.','Key made. Use Copy link below.'))}};
    $('#slock').onclick=()=>{if(GUEST){if(confirm(L('Thoát bản dùng thử trên máy này?','Leave guest access?')))gkOut();return}if(!confirm(L('Khóa app? Lần sau phải nhập lại mã. Tiến độ học vẫn giữ nguyên.','Lock the app? You will need the code again. Progress is kept.')))return;localStorage.removeItem('kotsu-code');DATA=null;render()};
  };
  draw();
}

/* ---------- v46+: deck tự lướt, thanh tự lướt, ảnh trong thẻ ---------- */
const GRADE_OF={again:1,hard:3,good:3,easy:3};
const STAR='star';
let FV=null;

// deck nào đang ở chế độ tự lướt (deck con theo deck cha gần nhất có đặt chế độ)
function modeOf(name,decks){const by={};decks.forEach(d=>by[d.name]=d);const p=name.split('::');
  for(let i=p.length;i>0;i--){const d=by[p.slice(0,i).join('::')];if(d&&d.mode)return d.mode}return 'srs'}
// màu deck: lấy màu của deck, không có thì của deck cha gần nhất
function colorOfName(name,decks){const by={};decks.forEach(d=>by[d.name]=d);const p=name.split('::');
  for(let i=p.length;i>0;i--){const d=by[p.slice(0,i).join('::')];if(d&&d.color)return d.color}return ''}
function deckColor(id,decks){if(!decks)return '';const d=decks.find(x=>x.id===id);return d?colorOfName(d.name,decks):''}
const okColor=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'';
const DCOLORS=['#2f6fb3','#3a9e8f','#5c9a06','#ee8a12','#df2a86','#8a5cd0','#e2574c','#c99a06','#4a8fd8','#6b7a8f'];
function flipIds(decks){const s=new Set();decks.forEach(d=>{if(modeOf(d.name,decks)==='flip')s.add(d.id)});return s}

/* ---- nút cỡ chữ (mọi màn học thẻ) ---- */
function sizeBtnHTML(k='size'){const cur=S[k]==null?S.size:S[k];return `<div class="szw"><button class="iconbtn szb" id="szb" aria-label="${L('Cỡ chữ','Text size')}" title="${L('Cỡ chữ','Text size')}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.5h11M8.5 5.5v13M13.5 11.5h7.5M17.25 11.5v7"/></svg></button>
  <div class="szpop" id="szpop"><button data-sz="-1" aria-label="A−">A−</button><b id="szv">${SIZES[cur]}px</b><button data-sz="1" aria-label="A+">A+</button></div></div>`}
function bindSizeBtn(after,key='size'){const b=$('#szb'),p=$('#szpop');if(!b)return;
  b.onclick=e=>{e.stopPropagation();p.classList.toggle('open')};p.addEventListener('pointerdown',e=>e.stopPropagation());
  p.onclick=e=>{e.stopPropagation();const k=e.target.closest('[data-sz]');if(!k)return;const c0=S[key]==null?S.size:S[key];S[key]=Math.max(0,Math.min(SIZES.length-1,c0+ +k.dataset.sz));save();applyLook();$('#szv').textContent=SIZES[S[key]]+'px';if(after)after()};
  document.addEventListener('pointerdown',function f(ev){const q=$('#szpop');if(!q){document.removeEventListener('pointerdown',f);return}if(!ev.target.closest('.szw'))q.classList.remove('open')})}
/* ---- thanh tự lướt (giống Anki) ---- */
function autoBarHTML(on,q,a,act,o={}){
  const st=(k,lab,v)=>`<div class="ab-s"><span>${lab}</span><button data-ab="${k}-" aria-label="−">−</button><b data-abv="${k}">${v}s</b><button data-ab="${k}+" aria-label="+">+</button></div>`;
  return `<div class="autobar" id="abar" ${S.autoBar===0&&!o.always?'hidden':''}>
    <button class="ab-play ${on?'on':''}" data-ab="play">${on?I.pause:I.play}<span>${on?L('Đang lướt','Running'):L('Tự lướt','Auto')}</span></button>
    ${st('q',L('Mặt trước','Front'),q)+st('a',L('Mặt sau','Back'),a)}
    ${o.grade?`<div class="ab-g"><span>${L('Tự bấm','Auto grade')}</span>${[['again',L('Quên','Again')],['good',L('Nhớ','Good')],['remind',L('Tự chấm','Manual')]].map(([k,l])=>`<button data-act="${k}" class="${(act==='hard'||act==='easy'?'good':act)===k?'on':''}">${l}</button>`).join('')}</div>`:''}
  </div>`}
function bindAutoBar(bar,ctl){if(!bar)return;
  bar.addEventListener('pointerdown',e=>e.stopPropagation());
  bar.onclick=e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;
    if(b.dataset.act){ctl.set('autoAct',b.dataset.act);bar.querySelectorAll('[data-act]').forEach(x=>x.classList.toggle('on',x===b));return}
    const k=b.dataset.ab;if(!k)return;
    if(k==='play'){ctl.on=!ctl.on;b.classList.toggle('on',ctl.on);b.innerHTML=(ctl.on?I.pause:I.play)+`<span>${ctl.on?L('Đang lướt','Running'):L('Tự lướt','Auto')}</span>`;return}
    const f=k[0],d=k[1]==='+'?1:-1;const field=f==='q'?'autoQ':'autoA';const nv=Math.max(1,Math.min(120,(f==='q'?ctl.q:ctl.a)+d));
    ctl.set(field,nv);const v=bar.querySelector(`[data-abv="${f}"]`);if(v)v.textContent=nv+'s'}}

/* ---- tạo deck mới: chọn cách học ---- */
function newDeckDialog(st){
  const v=document.createElement('div');v.className='veil';
  v.innerHTML=`<div class="panel"><div class="row" style="margin-bottom:10px"><div class="grow" style="font-weight:800;font-size:18px">${L('Tạo deck mới','New deck')}</div><button class="iconbtn" id="nx">${I.x}</button></div>
   <label class="lab">${L('Tên deck','Deck name')}<input class="field" id="nn" placeholder="${L('Ví dụ N3','e.g. N3')}"></label>
   <label class="lab">${L('Nằm trong deck','Inside deck')}${parentSelect('npar',st,'',null)}</label>
   <div class="ot" style="margin-top:14px">${L('Cách học','How to study')}</div>
   <div class="modepick">
    <label class="mp"><input type="radio" name="nm" value="srs" checked><span><b>${L('Học đề xuất','Scheduled')}</b><small>${L('App tính lịch ôn như Anki. Mỗi ngày chấm Nhớ/Quên các thẻ đến hạn.','Spaced repetition like Anki. Grade the cards due each day.')}</small></span></label>
    <label class="mp"><input type="radio" name="nm" value="flip"><span><b>${L('Tự lướt thẻ','Flip through')}</b><small>${L('Muốn học lúc nào thì mở ra lướt, đánh dấu ★ cái chưa thuộc. Không tính lịch, không cộng vào số thẻ hôm nay.','Open and flip whenever you like, star what you don\'t know. No schedule.')}</small></span></label>
   </div>
   <div class="ohint">${L('Đổi lại sau được trong nút ⋯ của deck.','You can change this later in the deck ⋯ menu.')}</div>
   <button class="btn bee" id="nok" style="width:100%;margin-top:14px">${L('Tạo deck','Create')}</button></div>`;
  document.body.appendChild(v);const q=s=>v.querySelector(s);q('#nn').focus();
  const close=()=>v.remove();v.onclick=e=>{if(e.target===v)close()};q('#nx').onclick=close;
  const go=async()=>{const short=q('#nn').value.trim().replace(/::+/g,' ');if(!short)return q('#nn').focus();
    const par=q('#npar').value;const nm=(par?par+'::':'')+short;
    if(st.decks.some(d=>d.name===nm)){toast(L('Đã có deck này','Deck exists'));return}
    const mode=v.querySelector('[name=nm]:checked').value;
    await ANKI.put('decks',{id:'d'+Date.now(),name:nm,at:Date.now(),cfgId:'1',mode,ord:Date.now()/1e6});close();dropState();ankiBox()};
  q('#nok').onclick=go;q('#nn').onkeydown=e=>{if(e.key==='Enter')go()};
}
// chọn deck cha (bỏ chính nó và deck con của nó)
function parentSelect(id,st,cur,self){const tree=deckTree(st);const out=[];
  const walk=(n,dep)=>{if(self&&(n===self||n.startsWith(self+'::')))return;out.push([n,dep]);tree.nodes[n].kids.forEach(k=>walk(k,dep+1))};tree.roots.forEach(r=>walk(r,0));
  return `<select class="field" id="${id}"><option value="">${L('(Không, để ở ngoài cùng)','(None, top level)')}</option>${out.map(([n,d])=>`<option value="${esc(n)}" ${n===cur?'selected':''}>${'  '.repeat(d)}${esc(n.split('::').pop())}</option>`).join('')}</select>`}

/* ---- sắp thứ tự deck ---- */
async function moveDeck(st,name,dir){
  const tree=deckTree(st);const par=name.includes('::')?name.slice(0,name.lastIndexOf('::')):null;
  const sib=(par?tree.nodes[par].kids:tree.roots).slice();const i=sib.indexOf(name),j=i+dir;if(i<0||j<0||j>=sib.length)return;
  [sib[i],sib[j]]=[sib[j],sib[i]];
  const rows=[];sib.forEach((n,k)=>{let d=tree.nodes[n].deck;if(!d){d={id:'d'+Date.now()+k,name:n,at:Date.now(),cfgId:'1'}}d.ord=k+1;rows.push(d)});
  await ANKI.putMany('decks',rows);dropState();ankiBox()}

/* ---- ngữ pháp JLPT: ảnh mã hóa, nạp thành deck thường một lần ---- */
const GRAM=(()=>{let key=null,idx=null,loading=null;
  async function load(){if(idx)return idx;if(loading)return loading;const code=codeNow();if(!code)throw new Error('no code');
    loading=(async()=>{const e=await fetch('data/gram/index.enc.json?v='+window.APPV).then(r=>{if(!r.ok)throw new Error('http');return r.json()});key=await deriveKey(code,b64(e.salt));
      const p=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(e.iv)},key,b64(e.data));idx=JSON.parse(new TextDecoder().decode(p));return idx})();
    try{return await loading}catch(e){loading=null;throw e}}
  async function blob(path){await load();const r=await fetch(`data/gram/${path}.bin?g=1`);if(!r.ok)throw new Error('http');const b=new Uint8Array(await r.arrayBuffer());
    const p=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},key,b.slice(12));return new Blob([p],{type:'image/webp'})}
  // thẻ ngữ pháp dạng chữ (HTML tiếng Việt), cũng mã hóa vì repo công khai
  let html=null;async function htmlAll(){if(html)return html;await load();const r=await fetch('data/gram/html.enc.json?v='+window.APPV);if(!r.ok)return {v:0};const e=await r.json();
    const p=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(e.iv)},key,b64(e.data));html=JSON.parse(new TextDecoder().decode(p));return html}
  return {load,blob,htmlAll};
})();
const GLV=['N5','N4','N3','N2','N1'];
// tên mẫu: "一番 いちばん" -> 一番（いちばん）, "ちゃいけない じゃだめ" -> ちゃいけない / じゃだめ; dòng dưới là romaji
function gFront(x){const t=[...new Set(String(x.jp).replace(/\s+[A-Za-z][A-Za-z ]*$/,'').trim().split(/\s+/))];
  const kana=w=>/^[\u3040-\u30ff～〜ー]+$/.test(w),kan=w=>/[\u4e00-\u9fff]/.test(w);
  const jp=t.length===2&&kan(t[0])&&kana(t[1])?`${t[0]}（${t[1]}）`:t.join(' / ');
  return `${esc(jp)}<div class="ro">${esc(String(x.ro).replace(/\s*particle$/,''))}</div>`}
async function seedGram(){
  if(!window.ANKI)return;
  // mỗi bản app chỉ kiểm tra thẻ ngữ pháp một lần, các lần mở sau bỏ qua cho nhanh
  if(ls.get('kotsu-gramseed',0)>=3&&ls.get('kotsu-gramchk','')===window.APPV)return;
  let H={v:0};try{if(ls.get('kotsu-gramseed',0)>=3){H=await GRAM.htmlAll();if((H.v||0)<=ls.get('kotsu-gramhtml',0)){ls.set('kotsu-gramchk',window.APPV);return}}}catch(e){return}
  try{const g=await GRAM.load();if(!H.v)H=await GRAM.htmlAll().catch(()=>({v:0}));const decks=await ANKI.all('decks');const old={};(await ANKI.all('cards')).forEach(c=>{if(/^gN\d-/.test(c.id))old[c.id]=c});const have=new Set(Object.keys(old));const fix=[];
    const byName={};decks.forEach(d=>byName[d.name]=d);const root='Ngữ pháp JLPT';const nd=[];const DX=new Set(ls.get('kotsu-deckdel',[])||[]);
    if(!byName[root]&&!DX.has('dgram'))nd.push({id:'dgram',name:root,at:Date.now(),cfgId:'1',mode:'flip'});
    const cards=[];const t0=Date.UTC(2026,10,23);
    GLV.forEach((lv,li)=>{if(!g[lv])return;let d=byName[root+'::'+lv];if(!d){if(DX.has('dgram'+lv)||DX.has('dgram'))return;d={id:'dgram'+lv,name:root+'::'+lv,at:Date.now(),cfgId:'1',ord:li+1};nd.push(d)}if(DX.has(d.id))return;
      g[lv].forEach((x,n)=>{const id='g'+lv+'-'+n;const tag=x.s?'s':'r';
        // thẻ một mặt: tên (ẩn khi lướt, dùng để tìm) + ảnh; không có mặt sau
        const hx=H[lv]&&H[lv][n];const front=hx||`<div class="gt">${gFront(x)}</div><img src="gram:${lv}/${n}${tag}">`,back='';
        if(have.has(id)){const c=old[id];if(!c.edited&&c.front!==front){c.front=front;c.fl=[front,back];c.back=front+'<hr id=answer>';fix.push(c)}return}
        cards.push({id,deck:d.id,guid:id,fl:[front,back],front,back:front+'<hr id=answer>',tags:'JLPT_'+lv,appAt:0,created:t0+li*1000+n,card:emptyCard()})})});
    if(nd.length)await ANKI.putMany('decks',nd);if(cards.length)await ANKI.putMany('cards',cards);if(fix.length)await ANKI.putMany('cards',fix);
    ls.set('kotsu-gramseed',3);ls.set('kotsu-gramhtml',H.v||0);ls.set('kotsu-gramchk',window.APPV);if(cards.length||fix.length)dropState()}catch(e){console.warn('gram',e)}
}
// ảnh trong thẻ mà máy chưa có: ảnh ngữ pháp mã hóa, hoặc ảnh anh tự thêm ở máy khác
window.ANKI_FB=async n=>{if(n.startsWith('gram:'))return GRAM.blob(n.slice(5));return SYNC.getMedia(n)};

/* ---- ảnh do anh tự thêm: nén webp, lưu máy, gửi lên kho đồng bộ ---- */
async function imgToCard(file){
  const bmp=await createImageBitmap(file);let max=1080,q=.82,out;
  for(let k=0;k<6;k++){const sc=Math.min(1,max/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*sc);c.height=Math.round(bmp.height*sc);
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);out=await new Promise(r=>c.toBlob(r,'image/webp',q));if(out&&out.size<550000)break;max=Math.round(max*.8);q=Math.max(.6,q-.06)}
  const h=[...new Uint8Array(await crypto.subtle.digest('SHA-1',await out.arrayBuffer()))].slice(0,10).map(x=>x.toString(16).padStart(2,'0')).join('');
  const name='u'+h+'.webp';await ANKI.put('media',{name,blob:out});SYNC.putMedia(name);return name}

/* ---- màn lướt: danh sách → lướt, ★ chưa thuộc ---- */
const isStar=c=>(' '+(c.tags||'')+' ').includes(' '+STAR+' ');
async function setStar(c,on){const t=new Set((c.tags||'').split(/\s+/).filter(Boolean));on?t.add(STAR):t.delete(STAR);c.tags=[...t].join(' ');try{await ANKI.put('cards',c)}catch(e){toast(L('Không lưu được','Could not save'))}}
function startFlipDeck(st,set,name){
  const tree=deckTree(st);const secs=[];const walk=n=>{const x=tree.nodes[n];if(x.id&&set.has(x.id))secs.push({id:x.id,name:n===name?x.name.split('::').pop():n.slice(name.length+2)});x.kids.forEach(walk)};walk(name);
  const rank={};secs.forEach((x,k)=>rank[x.id]=k);
  const all=st.cards.filter(c=>!c.susp&&set.has(c.deck)).sort((a,b)=>(rank[a.deck]-rank[b.deck])||createdAt(a)-createdAt(b)||String(a.id).localeCompare(String(b.id)));
  if(!all.length){toast(L('Deck này chưa có thẻ','This deck has no cards'));return}
  fixOneSided(all);
  S.flipPos=S.flipPos||{};FV={st,decks:st.decks,key:'d:'+name,title:name.split('::').pop(),secs,col:new Set(ls.get('kotsu-fcol:'+name,null)||(secs.filter(x=>all.some(c=>c.deck===x.id)).length>1?secs.map(x=>x.id):[])),all,only:!!(S.flipOnly||{})[name],name,shuf:false,view:'list',i:0,show:false,auto:false};
  flipItems();render()}
function flipItems(){const F=FV;let it=F.all;if(F.only)it=it.filter(isStar);if(F.shuf)it=F.shufOrder?F.shufOrder.filter(c=>it.includes(c)):it;F.items=it;
  if(F.i>=it.length)F.i=Math.max(0,it.length-1)}
function flipCfg(){S.flipAuto=Object.assign({q:4,a:4},S.flipAuto||{});return S.flipAuto}
// thẻ có mặt sau không: có <hr id=answer> thì xét phần sau nó; mẫu Anki riêng không có <hr> thì so mặt sau với mặt trước
const hasBack=c=>{const B=String(c.back||''),parts=B.split(/<hr id=["']?answer["']?\s*\/?>/i);
  if(parts.length>1){const a=parts.slice(1).join('');return stripHtml(a).trim()!==''||/<img/i.test(a)}
  const b=stripHtml(B).replace(/\s+/g,' ').trim(),f=stripHtml(String(c.front||'')).replace(/\s+/g,' ').trim();
  if(!b&&!/<img/i.test(B))return false;return b!==f&&b.replace(f,'').trim()!==''||(/<img/i.test(B)&&!/<img/i.test(String(c.front||'')))};
function renderFlip(){return FV.view==='list'?renderFlipList():renderFlipCard()}
function flipTop(extra,ttl){const F=FV,n=F.all.filter(isStar).length;
  return `<div class="sbar fvbar"><button class="iconbtn" id="fvq" aria-label="${L('Đóng','Close')}">${F.view==='list'?I.x:I.back}</button>
   <div class="ttl">${F.view==='list'||ttl===' '?'':`<small>${esc(ttl||F.title)}</small><span class="qc">${extra}</span>`}</div>
   <button class="iconbtn starf ${F.only?'on':''}" id="fvonly" aria-label="${L('Chỉ thẻ ★','Starred only')}" title="${L('Chỉ lướt thẻ ★','Starred only')}">★<small>${n}</small></button>
   ${F.view==='list'?'':sizeBtnHTML()}<button class="iconbtn ${F.shuf?'on':''}" id="fvsh" aria-label="${L('Trộn thứ tự','Shuffle')}" title="${L('Trộn thứ tự','Shuffle')}">${I.shuffle}</button></div>`}
function bindFlipTop(){const F=FV;
  $('#fvonly').onclick=()=>{if(!F.only&&!F.all.some(isStar)){toast(L('Chưa có thẻ ★ nào','No starred cards yet'));return}F.only=!F.only;S.flipOnly=S.flipOnly||{};S.flipOnly[F.name]=F.only;save();F.i=0;flipItems();render()};
  $('#fvsh').onclick=()=>{F.shuf=!F.shuf;F.shufOrder=F.shuf?shuffle(F.all):null;F.i=0;flipItems();toast(F.shuf?L('Đã trộn thứ tự','Shuffled'):L('Về thứ tự gốc','Original order'));render()}}
function cardTitle(c){const f=String(c.front);
  const gp=f.match(/<div class="gc-p">([\s\S]*?)<\/div>/);if(gp){const gr=f.match(/<div class="gc-r">([\s\S]*?)<\/div>/),gm=f.match(/<div class="gc-m">([\s\S]*?)<\/div>/);
    return {t:stripHtml(gp[1]).trim(),sub:[gr&&stripHtml(gr[1]).trim(),gm&&stripHtml(gm[1]).trim()].filter(Boolean).join(' · '),im:false}}const ro=(f.match(/<div class="ro">([\s\S]*?)<\/div>/)||[])[1];const g=f.replace(/<div class="ro">[\s\S]*?<\/div>/,'');
  const m=g.split(/<br\s*\/?>|<img/i);const t=stripHtml(m[0]).trim();const sub=ro!=null?stripHtml(ro).trim():stripHtml(g.slice(m[0].length)).trim();
  return {t:t||(/<img/i.test(f)?L('(ảnh)','(image)'):''),sub,im:!t&&/<img/i.test(f)}}
// bản 96: chỗ lướt dở lưu theo từng deck (S.flipLast[deckId] = thẻ xem gần nhất, đồng bộ). Mở deck cha hay deck con đều lấy thẻ xem gần nhất trong các deck của nó.
function flipResume(F){const ds=new Set(F.all.map(c=>c.deck));let best=null;Object.entries(S.flipLast||{}).forEach(([d,e])=>{if(ds.has(d)&&e&&(!best||e.at>best.at))best=e});
  let c=best?F.all.find(x=>x.id===best.id):null;
  if(!c){const p=(S.flipPos||{})[F.key]||0;if(p>0)c=F.all[Math.min(p,F.all.length-1)]}
  return c||null}
function renderFlipList(){
  const F=FV,N=F.items.length,rc=flipResume(F),pos=rc?F.all.indexOf(rc):0;
  const idx=new Map(F.items.map((c,k)=>[c,k]));
  const groups=F.shuf?[{id:'*',name:L('Đã trộn thứ tự','Shuffled'),cards:F.items}]:F.secs.map(x=>({id:x.id,name:x.name,cards:F.items.filter(c=>c.deck===x.id)})).filter(g=>g.cards.length);
  const multi=groups.length>1;
  const row=c=>{const k=idx.get(c),T=cardTitle(c),st=isStar(c);
    const here=rc===c;
    return `<div class="frow ${st?'st':''} ${here?'here':''}" data-fi="${k}">${here?`<span class="fhere">${L('đang dở','last here')}</span>`:''}<span class="fno">${k+1}</span>${T.im?`<div class="fth" data-th="${k}"></div>`:''}<div class="ftx"><div class="jp">${esc(T.t)}</div>${T.sub?`<small>${esc(T.sub)}</small>`:''}</div><button class="fstar ${st?'on':''}" data-fst="${k}" aria-label="★">★</button></div>`};
  full(`${flipTop(`<b>${N}</b><span class="tiny"> ${L('thẻ','cards')}${multi?` · ${groups.length} ${L('mục','sections')}`:''}</span>`)}
   <div class="flist">
    <div class="flhero">${dog('perch','fldog','search')}<div class="flh-k">${L('Bộ tự lướt','Flip deck')}</div><div class="flh-t">${esc(F.title)}</div>
      <div class="flh-s">${F.all.length} ${L('thẻ','cards')}${multi?` · ${groups.length} ${L('mục','sections')}`:''} · ★ ${F.all.filter(isStar).length}</div>
      ${rc&&idx.has(rc)?(()=>{const ds=F.all.filter(x=>x.deck===rc.deck),dn=((F.decks||[]).find(d=>d.id===rc.deck)||{}).name||F.title;return `<button class="btn bee flgo" id="fvgo">▶ ${L('Tiếp tục','Continue')} · ${esc(dn.split('::').pop())} ${ds.indexOf(rc)+1} / ${ds.length}</button>`})():''}
      <div class="tiny flh-h">${L('Chạm thẻ nào thì lướt từ thẻ đó. Vuốt lên trên thẻ để đánh dấu ★ chưa thuộc.','Tap any card to start there. Swipe up to ★.')}</div>
      <div class="meter flh-m"><i style="width:${rc?(()=>{const ds=F.all.filter(x=>x.deck===rc.deck);return (ds.indexOf(rc)+1)/ds.length*100})():0}%"></i></div>
</div>
    ${N?groups.map((g,gi)=>{const open=!multi||!F.col.has(g.id);const ns=g.cards.filter(isStar).length;
      const gcol=okColor(deckColor(g.id,F.decks));return `<section class="fsec c${gi%6+1}" ${gcol?`style="--acc:${gcol}"`:''}>${multi?`<button class="fsh" data-sec="${esc(g.id)}"><span class="car">${open?'▾':'▸'}</span><b>${esc(g.name)}</b><span class="tiny">${g.cards.length} ${L('thẻ','cards')}${ns?` · ★ ${ns}`:''}</span>${F.st&&g.name!==F.title&&!F.shuf?`<span class="fopen">${L('Mở','Open')} ›</span>`:''}</button>`:''}
       ${open?`<div class="frows">${g.cards.map(row).join('')}</div>`:''}</section>`}).join('')
      :`<div class="card center tiny">${L('Chưa có thẻ ★ nào.','No starred cards.')}</div>`}
   </div>`);
  bindFlipTop();
  $('#fvq').onclick=()=>{if(F.parent){FV=F.parent;flipItems();render();return}FV=null;TAB='home';render()};
  $$('[data-fi]').forEach(b=>b.onclick=e=>{if(e.target.closest('[data-fst]'))return;F.i=+b.dataset.fi;F.view='card';F.show=false;render()});
  if($('#fvgo'))$('#fvgo').onclick=()=>{const k=F.items.indexOf(rc);if(k<0)return;F.i=k;F.view='card';F.show=false;render()};
  $$('[data-fst]').forEach(b=>b.onclick=async e=>{e.stopPropagation();const c=F.items[+b.dataset.fst],on=!isStar(c);await setStar(c,on);b.classList.toggle('on',on);b.closest('.frow').classList.toggle('st',on);const s=$('#fvonly small');if(s)s.textContent=F.all.filter(isStar).length});
  $$('[data-sec]').forEach(b=>b.onclick=e=>{if(e.target.closest('[data-sgo]')){F.i=+e.target.closest('[data-sgo]').dataset.sgo;F.view='card';F.show=false;return render()}
    const id=b.dataset.sec;
    // bản 206: chạm tên mục con (vd N3 trong Ngữ pháp) mở hẳn deck đó như khi bấm deck N3; chạm mũi tên thì chỉ gập/mở
    const sc=F.secs.find(x=>x.id===id),sub=sc&&F.st&&sc.name!==F.title?F.name+'::'+sc.name:'';
    if(sub&&!e.target.closest('.car')){const par=FV,tr=deckTree(F.st);if(tr.nodes[sub]){startFlipDeck(F.st,nodeSet(F.st,tr,sub),sub);if(FV&&FV!==par)FV.parent=par;return}}
    F.col.has(id)?F.col.delete(id):F.col.add(id);ls.set('kotsu-fcol:'+F.name,[...F.col]);const y=$('.flist').scrollTop;renderFlipList();$('.flist').scrollTop=y});
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;io.unobserve(e.target);const c=F.items[+e.target.dataset.th];
    const m=String(c.front).match(/<img[^>]*>/i);if(m){e.target.innerHTML=m[0];ANKI.hydrate(e.target)}}),{rootMargin:'300px'});
  $$('[data-th]').forEach(x=>io.observe(x));
}
function renderFlipCard(){
  const F=FV,N=F.items.length;if(!N){F.view='list';return renderFlipList()}
  const it=F.items[F.i],cfg=flipCfg(),two=hasBack(it);
  {S.flipLast=S.flipLast||{};const e=S.flipLast[it.deck];if(!e||e.id!==it.id){S.flipLast[it.deck]={id:it.id,at:Date.now()};save()}}
  const sec=F.secs.length>1?(F.secs.find(x=>x.id===it.deck)||{}).name:'';
  // bản 93: deck có nhiều mục (vd Ngữ pháp JLPT gồm N5…N1) thì số thứ tự và thanh tiến độ tính riêng trong mục của thẻ đang xem
  // bản 95: vào từ deck cha hay deck con đều hiện như nhau: tên deck của thẻ đang xem, số thứ tự và tiến độ tính trong deck đó
  const ids=F.items.map(x=>x.deck),pn=ids.filter(d=>d===it.deck).length,pi=ids.slice(0,F.i+1).filter(d=>d===it.deck).length;
  const dn=((F.decks||[]).find(d=>d.id===it.deck)||{}).name,dttl=dn?dn.split('::').pop():F.title;
  FVACT=Date.now();full(`${flipTop('',' ')}
   <div class="prog akprog"><span class="fvcnt"><b>${pi}</b> / ${pn}</span></div>
   ${autoBarHTML(F.auto,cfg.q,cfg.a,null,{always:true})}
   <div class="deckwrap flipwrap" id="akwrap"><div class="stage fvstage" id="stage"><div class="fc ${F.show?'flip':''} ${/class="gt"/.test(it.front)&&!hasBack(it)?'imgonly':''} ${okColor(deckColor(it.deck,F.decks))?'dcol':''}" id="fc" style="--dc:${okColor(deckColor(it.deck,F.decks))||'transparent'}"><div class="face front"><div class="fin">${frontOnly(it.front)}</div></div><div class="face back"><div class="fin">${backHTML(it)}</div></div></div>
     <span class="starmark ${isStar(it)?'on':''}" id="fvstar" aria-hidden="true">★</span><svg class="aring" id="aring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/></svg><span class="fmore" id="fmore"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></div>
</div>`);
  ANKI.hydrate($('#fc'));
  bindFlipTop();bindSizeBtn(()=>setTimeout(moreHint,30));
  const ring=sec=>{const r=$('#aring');if(!r)return;r.classList.remove('run');void r.getBBox();r.style.setProperty('--t',sec+'s');r.classList.add('run')};
  const unring=()=>{const r=$('#aring');if(r)r.classList.remove('run')};
  const go=k=>{clearTimeout(F.at);if(k>=N){F.auto=false;F.view='list';toast(L('Hết lượt lướt','End of deck'));render();return}if(k<0)return;
    F.i=k;F.show=false;renderFlipCard()};
  const next=()=>go(F.i+1),prev=()=>go(F.i-1);
  const flip=()=>{if(!two)return;FVACT=Date.now();F.show=!F.show;SFX.play('flip');$('#fc').classList.toggle('flip',F.show);arm()};
  const star=async(adv)=>{const on=!isStar(it);await setStar(it,on);const b=$('#fvstar');if(b)b.classList.toggle('on',on);const s=$('#fvonly small');if(s)s.textContent=F.all.filter(isStar).length;
    toast(on?L('Đã đánh dấu ★ chưa thuộc','Starred'):L('Đã bỏ ★','Unstarred'));if(adv)setTimeout(next,250)};
  const arm=()=>{clearTimeout(F.at);if(!F.auto)return unring();
    if(!two){ring(cfg.q);F.at=setTimeout(()=>toNext(),cfg.q*1000);return}
    if(!F.show){ring(cfg.q);F.at=setTimeout(()=>{if(FV===F&&!F.show)flip()},cfg.q*1000)}else{ring(cfg.a);F.at=setTimeout(()=>toNext(),cfg.a*1000)}};
  bindAutoBar($('#abar'),{get on(){return F.auto},set on(v){F.auto=v;arm()},get q(){return cfg.q},get a(){return cfg.a},
    set(k,v){if(k==='autoQ')cfg.q=v;else cfg.a=v;save()}});
  $('#fvq').onclick=()=>{clearTimeout(F.at);F.auto=false;F.view='list';render()};
  // quẹt: thẻ chạy theo tay rồi bay đi
  const stage=$('#stage'),fc=$('#fc');let sx=0,sy=0,down=false,busy=false;
  const ry=()=>F.show?' rotateY(180deg)':'';
  const fly=(dir,then)=>{if(busy)return;busy=true;clearTimeout(F.at);fc.style.transition='transform .26s ease-in,opacity .26s';
    fc.style.transform=dir==='u'?`translateY(-115%) scale(.9)${ry()}`:`translateX(${dir==='l'?-125:125}%) rotate(${dir==='l'?-14:14}deg)${ry()}`;fc.style.opacity='0';
    SFX.play(dir==='u'?'ok':'flip');setTimeout(then,220)};
  const toNext=()=>{if(F.i>=N-1)return next();fly('l',next)},toPrev=()=>{if(!F.i){snap();return}fly('r',prev)};
  const snap=()=>{fc.style.transition='transform .25s cubic-bezier(.3,1.5,.5,1)';fc.style.transform=F.show?'rotateY(180deg)':''};
  const face=()=>fc.querySelector(F.show?'.back':'.front');
  const atEnd=el=>el.scrollTop+el.clientHeight>=el.scrollHeight-3;
  // bản 88: vuốt lên ★ chỉ khi nội dung đã dừng ở cuối một lúc (endAt). Trước đây đang cuộn xem tiếp, vừa chạm cuối là lần vuốt sau đánh dấu ★ luôn.
  let endAt=0,lastEnd=0;
  const moreHint=()=>{const el=face(),m=$('#fmore');if(!el)return;if(atEnd(el)){if(!endAt)endAt=performance.now()}else endAt=0;if(m)m.classList.toggle('on',el.scrollHeight>el.clientHeight+4&&!atEnd(el))};
  const PULL=120;
  const pullTip=v=>{let e=$('#pullst');if(!e){e=document.createElement('div');e.id='pullst';e.className='pullst';stage.appendChild(e)}
    if(v==null){e.classList.remove('on','go');return}const go=v>=PULL,on=isStar(it);e.textContent=go?(on?L('Thả tay để bỏ ★','Release to unstar'):L('Thả tay để đánh dấu ★','Release to star')):(on?L('Kéo tiếp để bỏ ★','Keep pulling to unstar'):L('Kéo tiếp để đánh dấu ★','Keep pulling to star'));e.classList.add('on');e.classList.toggle('go',go)};
  fc.querySelectorAll('.face').forEach(f=>f.addEventListener('scroll',moreHint,{passive:true}));
  setTimeout(moreHint,60);setTimeout(moreHint,600);fc.addEventListener('transitionend',moreHint);
  // cảm ứng: kéo dọc = cuộn nội dung thẻ; hết nội dung mới tính vuốt lên ★; kéo ngang = chuyển thẻ
  let T=null,vel=0,raf=0;
  const glide=el=>{cancelAnimationFrame(raf);const step=()=>{if(Math.abs(vel)<.3)return;el.scrollTop+=vel;vel*=.94;raf=requestAnimationFrame(step)};raf=requestAnimationFrame(step)};
  stage.addEventListener('touchstart',e=>{if(busy||e.touches.length>1||e.target.closest('a,button,input')){T=null;return}cancelAnimationFrame(raf);const t=e.touches[0],el=face();
    const scr=el.scrollHeight>el.clientHeight+4;if(atEnd(el)&&!endAt)endAt=performance.now();
    T={x:t.clientX,y:t.clientY,ly:t.clientY,lt:performance.now(),mode:null,el,st:el.scrollTop,end0:atEnd(el)&&(!scr||(performance.now()-endAt>700&&performance.now()-lastEnd>900))};fc.style.transition='none'},{passive:true});
  stage.addEventListener('touchmove',e=>{if(!T)return;const t=e.touches[0],dx=t.clientX-T.x,dy=t.clientY-T.y;
    if(!T.mode){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;
      T.mode=Math.abs(dx)>Math.abs(dy)?'h':(dy<0&&T.end0?'u':'v')}
    e.preventDefault();
    if(T.mode==='v'){const now=performance.now();T.el.scrollTop=T.st-dy;vel=(T.ly-t.clientY)/Math.max(1,now-T.lt)*16;T.ly=t.clientY;T.lt=now;return}
    if(T.mode==='u'){const pu=Math.max(0,-dy);fc.style.transform=`translateY(${-Math.min(pu,PULL)-Math.max(0,pu-PULL)*.25}px)${ry()}`;pullTip(pu);return}
    fc.style.transform=`translateX(${dx}px) rotate(${dx/26}deg)${ry()}`;fc.classList.toggle('tint-r',dx>50);fc.classList.toggle('tint-l',dx<-50)},{passive:false});
  stage.addEventListener('touchend',e=>{lastEnd=performance.now();if(!T)return;const t=e.changedTouches[0],dx=t.clientX-T.x,dy=t.clientY-T.y,m=T.mode,el=T.el;T=null;fc.classList.remove('tint-r','tint-l');
    if(m==='v'){snap();glide(el);return}
    if(m==='u'){pullTip(null);if(-dy>=PULL){const on=!isStar(it);setStar(it,on).then(()=>{const s=$('#fvonly small');if(s)s.textContent=F.all.filter(isStar).length});toast(on?L('Đã đánh dấu ★ chưa thuộc','Starred'):L('Đã bỏ ★','Unstarred'));return fly('u',()=>go(F.i+1))}return snap()}
    if(m==='h'){if(Math.abs(dx)>60)return dx<0?toNext():toPrev();return snap()}
    snap();if(!two){const r=stage.getBoundingClientRect();return t.clientX>r.left+r.width/2?toNext():toPrev()}
    flip();setTimeout(moreHint,450)});
  stage.addEventListener('touchcancel',()=>{T=null;pullTip(null);snap()});
  stage.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||busy||e.target.closest('a,button,input'))return;sx=e.clientX;sy=e.clientY;down=true;fc.style.transition='none';stage.setPointerCapture(e.pointerId)});
  stage.addEventListener('pointermove',e=>{if(!down)return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.abs(dx)<6&&Math.abs(dy)<6)return;
    const up=-dy>Math.abs(dx);fc.style.transform=up?`translateY(${Math.min(0,dy)}px)${ry()}`:`translateX(${dx}px) rotate(${dx/26}deg)${ry()}`;
    fc.classList.toggle('tint-r',!up&&dx>50);fc.classList.toggle('tint-l',!up&&dx<-50)});
  const end=e=>{if(!down)return;down=false;fc.classList.remove('tint-r','tint-l');const dx=e.clientX-sx,dy=e.clientY-sy;
    if(-dy>70&&-dy>Math.abs(dx)){const on=!isStar(it);setStar(it,on).then(()=>{const s=$('#fvonly small');if(s)s.textContent=F.all.filter(isStar).length});toast(on?L('Đã đánh dấu ★ chưa thuộc','Starred'):L('Đã bỏ ★','Unstarred'));return fly('u',()=>go(F.i+1))}
    if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy))return dx<0?toNext():toPrev();
    snap();if(Math.abs(dx)>12||Math.abs(dy)>12)return;
    if(!two){const r=stage.getBoundingClientRect();return e.clientX>r.left+r.width/2?toNext():toPrev()}
    flip();setTimeout(moreHint,450)};
  stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',()=>{down=false;snap()});
  F.key=e=>{if(e.target.closest&&e.target.closest('input,textarea,select'))return;
    if(e.key==='ArrowRight'){e.preventDefault();toNext()}else if(e.key==='ArrowLeft'){e.preventDefault();toPrev()}
    else if(e.key==='s'||e.key==='S'||e.key==='ArrowUp'){e.preventDefault();star(false)}
    else if(e.key===' '||e.key==='Enter'){e.preventDefault();two?flip():toNext()}else if(e.key==='Escape')$('#fvq').click()};
  arm();
}

function render(){document.body.classList.remove("tkviewing");
  stopAudio();applyLook();try{stkPlace()}catch(e){}
  if(!DATA)return lockScreen();
  if(SS){if(SSRET&&SSRET!==SS)SSRET=null;return renderSession()}
  if(AK)return renderAnki();
  if(FV)return renderFlip();
  document.body.classList.remove('editing');({home,browse,exam:examList,stats,examstats:examStats,sys,tank:tankScreen}[TAB]||home)();
}

/* ---------- bể cá săn mồi (bản 100) ----------
   Dữ liệu S.tank (đồng bộ, gộp riêng bằng mergeTank):
   fish{id:{sp,name,born,eat,fat,fa,dead,mt}}  fat = độ no 0..1 tại thời điểm fa, tụt dần theo số ngày chịu đói của loài
   items{id:{k,x,mt,del}}  earn/spent{máy:{f,l,c}} (mồi viên, mồi sống, xu; mỗi máy chỉ ghi phần của mình nên gộp không mất)
   big[ngày] (xong mục tiêu ngày = bữa lớn), cfg (tỉ lệ thưởng, độ khó nuôi), light (đèn đang bật), sand */
const TK_DEV=(()=>{let d=ls.get('kotsu-dev','');if(!d){d=Math.random().toString(36).slice(2,10);ls.set('kotsu-dev',d)}return d})();
// bản 117: xu nhân 10 cho chẵn số (bản 116 từng nhân 1000). Sổ thu chi (earn/spent/gift) vẫn lưu đơn vị cũ, đọc ra thì nhân TK_XU.
const TK_XU=250; // bản 183: hiện tiền theo đồng Việt Nam (trước là 10 xu); số lưu không đổi nên dữ liệu cũ giữ nguyên giá trị
const XU=n=>Math.floor((+n||0)+1e-6).toLocaleString('vi-VN');
// bản 183: xu từ học nhân TK_XB lần (Nhân chọn). Mức đã lưu trong cfg cũng được nhân lúc đọc (cfg.xb = hệ số đã áp), không sửa dữ liệu cũ; xu xong ngày (bcoin) giữ nguyên vì tính lùi cho mọi ngày cũ
const TK_XB=5,TK_XBK=['coin','dcoin','hardc','qcoin','bcoin','tlcoin']; // ngày xong thẻ cũ (không có bigv) vẫn tính theo mức cũ bcoin/TK_XB
const TK_C0=TK_XU/10; // mức mặc định viết theo xu cũ (x10), đổi ra đơn vị hiện tại
// bản 184: mức mặc định theo giá thật (đồng)
const TK_CFG={slots:6,shoph:4,gs:4,coin:400,dcoin:700,hardc:200,qcoin:1000,bcoin:30000,tlcoin:1000,hard:1};const TK_RATEK=['coin','dcoin','hardc','qcoin','bcoin','tlcoin','tankp'];
// tự lướt: cứ 15 giây đang lướt (có lật hay chuyển thẻ trong 60 giây gần nhất) thì cộng xu theo phút
let FVACT=0;setInterval(()=>{try{if(document.hidden||!document.querySelector('.fvstage')||Date.now()-FVACT>60000)return;const r=+tkCfg().tlcoin||0;if(r>0)tkEarn({c:r/4})}catch(e){}},15000);
// chỉ số từng loài: starve = số ngày từ no căng tới chết đói, cap = số mồi viên để no căng, grow = lượng mồi để gần trưởng thành
const TK_SP={
  piranha:{tier:1,n:['Cá piranha','Piranha'],price:352,starve:5,cap:10,grow:120,min:.55,max:1,spd:1.15,beh:'school',len:150,h:.62,mx:.42,nose:4,
    c:{back:'#5b6672',mid:'#aab6be',belly:'#d24a36',fin:'#c4472f',tail:'#4f5a64',eye:'#e2682e',ink:'#33373d'},pat:'speck',tail:'fork',teeth:3,jaw:1.15,
    d:['Đi theo đàn, thấy mồi là cả đàn lao vào giành. Đói nhanh.','Moves in a group and fights over food. Gets hungry fast.']},
  snakehead:{tier:0,n:['Cá lóc','Snakehead'],price:156,starve:12,cap:16,grow:200,min:.55,max:1.15,spd:.75,beh:'bottom',len:210,h:.27,mx:.35,nose:2,
    c:{back:'#45412f',mid:'#7a7153',belly:'#d9d0b2',fin:'#5a5340',tail:'#4d4836',eye:'#d9a441',ink:'#2c2a22'},pat:'blotch',tail:'round',teeth:1,jaw:1,
    d:['Nằm im dưới đáy, lâu lâu ngoi lên đớp không khí. Rất chịu đói.','Rests on the bottom and rises to gulp air. Very hardy.']},
  pike:{tier:3,n:['Cá chó','Pike'],price:5200,starve:8,cap:14,grow:220,min:.5,max:1.2,spd:1,beh:'ambush',len:220,h:.22,mx:.4,nose:1,
    c:{back:'#4a6236',mid:'#83a058',belly:'#e8e4c2',fin:'#9c7a3a',tail:'#7f6a34',eye:'#e6c34a',ink:'#2b3322'},pat:'spots',tail:'fork',teeth:2,jaw:1.2,snout:1,
    d:['Núp sau cây hay đá, đứng im rất lâu rồi lao ra đớp trong nháy mắt.','Hides by plants and rocks, then strikes in a flash.']},
  tiger:{tier:3,n:['Cá hổ','Tigerfish'],price:6800,starve:4,cap:12,grow:160,min:.5,max:1.1,spd:1.6,beh:'dash',len:190,h:.33,mx:.45,nose:3,
    c:{back:'#566a78',mid:'#c6d0d4',belly:'#eef1ee',fin:'#e2602f',tail:'#d9542c',eye:'#f0b23c',ink:'#30363b'},pat:'stripes',tail:'fork',teeth:4,jaw:1.1,
    d:['Bơi nhanh, hung dữ, răng nhe ra ngoài. Đói nhanh nhất bể.','Fast and fierce, teeth always showing. Gets hungry fastest.']},
  barracuda:{gone:1,tier:2,n:['Cá nhồng','Barracuda'],price:1200,starve:6,cap:14,grow:240,min:.5,max:1.2,spd:1.3,beh:'cruise',len:230,h:.17,mx:.5,nose:1,
    c:{back:'#465867',mid:'#b5c2ca',belly:'#f2f4f2',fin:'#8a98a3',tail:'#5d6d7a',eye:'#d8d1a0',ink:'#2d343b'},pat:'bars',tail:'fork',teeth:3,jaw:1.25,snout:1,
    d:['Lượn vòng quanh bể không nghỉ, thấy mồi thì phóng tới.','Patrols in loops and darts at prey.']},
  arowana:{tier:2,n:['Cá rồng','Arowana'],price:3080,starve:9,cap:18,grow:320,min:.45,max:1.3,spd:.7,beh:'surface',len:240,h:.26,mx:.38,nose:-6,
    c:{back:'#7e7b5c',mid:'#d8c27a',belly:'#f1e6b0',fin:'#b8a05a',tail:'#a08c4c',eye:'#c9a034',ink:'#3a3424'},pat:'scales',tail:'round',teeth:0,jaw:.9,barbel:1,
    d:['Lượn chậm sát mặt nước, đớp mồi ở trên, ít khi xuống đáy. Lớn rất chậm.','Glides near the surface and feeds from above. Grows slowly.']}};
// màu biến thể: bậc càng cao càng đẹp, càng hiếm, càng mắc
const TK_MORPH={
  base:{t:0,n:['',''],c:{}},
  rust:{x:1.5,t:1,n:['nâu đồng','copper'],c:{back:'#6b4a33',mid:'#c08a5a',fin:'#b0603a',tail:'#8a5434'}},
  dark:{x:1.5,t:1,n:['đen tuyền','jet black'],c:{back:'#1e2126',mid:'#454a52',belly:'#6e6461',fin:'#2c3036',tail:'#25282d',eye:'#e04a3a'}},
  jade:{x:2.5,t:2,n:['ngọc bích','jade'],c:{back:'#2c6a5f',mid:'#7cc0a6',belly:'#e2f3e7',fin:'#4c9c86',tail:'#3d8574',eye:'#f2d36a'}},
  gold:{x:3,t:2,n:['vàng kim','golden'],c:{back:'#a8842a',mid:'#ead07c',belly:'#fbeebe',fin:'#d8a636',tail:'#c99a34',eye:'#c0392b'}},
  crimson:{x:4,t:3,n:['huyết long','blood red'],c:{back:'#8a1d1b',mid:'#d9473a',belly:'#f5a084',fin:'#c22e28',tail:'#b0261f',eye:'#f6d04d'}},
  albino:{x:3,t:3,n:['bạch tạng','albino'],c:{back:'#efe7dc',mid:'#fbf6ee',belly:'#fde8e2',fin:'#f2c4bd',tail:'#ecc6bd',eye:'#e0485a',ink:'#9a8a80'}}};
const TK_TIER=[['Thường','Common',1],['Hiếm','Rare',2.5],['Quý','Epic',6],['Huyền thoại','Legendary',15]];
const tkTier=(sp,m)=>Math.min(3,(TK_SP[sp]||{tier:0}).tier+((TK_MORPH[m]||TK_MORPH.base).t));
// bản 201: giá biến thể theo chợ thật (màu lạ đắt hơn 1,5 tới 4 lần); riêng cá rồng: kim long, huyết long đắt gấp nhiều lần ngân long. Làm tròn tới 1.000đ
const TK_MXSP={arowana:{gold:12,crimson:6,albino:5,jade:3}};
const tkPrice=(sp,m)=>{const M=TK_MORPH[m]||TK_MORPH.base,x=((TK_MXSP[sp]||{})[m])||M.x||1;return Math.max(1000,Math.round(TK_SP[sp].price*TK_XU*x/1000)*1000)};
const tkFname=(sp,m)=>{const a=TK_SP[sp]||TK_SP.piranha,b=TK_MORPH[m]||TK_MORPH.base;return L(a.n[0]+(b.n[0]?' '+b.n[0]:''),(b.n[1]?b.n[1]+' ':'')+a.n[1])};
// hàng trong ngày: sinh theo hạt là ngày, nên máy nào cũng thấy cùng 4 con cá và 2 món trang trí
function tkRng(seed){let h=2166136261;for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619)}return ()=>{h+=0x6D2B79F5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
// k = số đợt hàng mỗi ngày; đổi hàng nhanh gấp k thì đồ hiếm ra ít đi k lần, để tính cả ngày vẫn như cũ
function tkOffers(day,k){k=Math.max(1,k||1);const r=tkRng('kotsu-shop|'+day);const W=[50,34,12.5,3.5];/* bản 263 (Nhân xin): mỗi ô 50% Thường, 34% Hiếm, 12,5% Quý, 3,5% Huyền thoại, không chia theo số đợt */const fishAll=[];tkSpLive().forEach(sp=>Object.keys(TK_MORPH).forEach(m=>fishAll.push({kind:'fish',sp,m,t:tkTier(sp,m),price:tkPrice(sp,m)})));
  const decAll=[...Object.keys(TK_IT).map(k=>({kind:'it',k,t:TK_DTIER[k]||0,price:TK_IT[k].price*TK_XU})),...Object.keys(TK_LIGHT).filter(k=>k!=='day').map(k=>({kind:'light',k,t:TK_DTIER[k]||0,price:TK_LIGHT[k].price*TK_XU})),...Object.keys(TK_SAND).filter(k=>k!=='light').map(k=>({kind:'sand',k,t:TK_DTIER[k]||0,price:TK_SAND[k].price*TK_XU})),
    {kind:'feeder',k:'feeder',t:1,price:TK_FEEDER},...[1,2,3].map(lv=>({kind:'filter',k:'f'+lv,lv,t:lv,price:TK_FILTER[lv].pr}))];
  const out=[],same=(a,b)=>a.kind===b.kind&&a.sp===b.sp&&a.m===b.m&&a.k===b.k;
  const NS=Math.max(1,Math.min(12,Math.round(+tkShopCfg().slots||6)));for(let i=0;i<NS;i++){let x=r()*100,t=0;while(t<3&&x>=W[t]){x-=W[t];t++}const wantFish=r()<.6;let pool=(wantFish?fishAll:decAll).filter(a=>a.t===t&&!out.some(o=>same(o,a)));if(!pool.length)pool=fishAll.filter(a=>a.t===t&&!out.some(o=>same(o,a)));if(!pool.length)pool=fishAll.filter(a=>!out.some(o=>same(o,a)));out.push(pool[Math.floor(r()*pool.length)])}
  const rs=tkRng('kotsu-size|'+day);
  return out.map(o=>{const x=rs(),y=rs();if(o.kind!=='fish')return o;const g=x<.5?y*.15:x<.85?.3+y*.3:.65+y*.25;const sp=TK_SP[o.sp]||TK_SP.piranha;
    const eat=Math.round(-sp.grow*TK_GROWK*Math.log(1-g)*100)/100,size=sp.min+(sp.max-sp.min)*g;
    return Object.assign({},o,{g,eat,cm:Math.round(tkCm(o.sp,size)),price:Math.round(o.price*tkLenMul(o.sp,size)/1000)*1000})})}
const TK_DTIER={weed:0,grass:0,pebble:0,air:0,fern:1,rock:1,wood:2,dusk:1,jade:2,deep:2,dark:1,white:1};
Object.assign(TK_SP,{
  goby:{tier:0,n:['Cá bống tượng','Marble goby'],price:92,starve:10,cap:12,grow:200,min:.55,max:1.15,spd:.5,beh:'sit',len:180,h:.3,mx:.35,nose:2,
    c:{back:'#4a3e2e',mid:'#8a7656',belly:'#d8cdb2',fin:'#6a5a44',tail:'#5a4c38',eye:'#c8a040',ink:'#2a241a'},pat:'marble',tail:'round',teeth:1,jaw:1.1,
    d:['Nằm im trên cát như cục đá, mồi bơi ngang qua thì bật lên đớp.','Sits on the sand like a stone and snaps at passing prey.']},
  peacock:{tier:2,n:['Cá hoàng đế','Peacock bass'],price:2360,starve:6,cap:14,grow:200,min:.5,max:1.2,spd:1.3,beh:'dash',len:190,h:.36,mx:.45,nose:2,
    c:{back:'#4c6a2c',mid:'#d8c040',belly:'#f0a040',fin:'#d86a2a',tail:'#7a8a3a',eye:'#d03a2a',ink:'#2a3018'},pat:'peacock',tail:'round',teeth:1,jaw:1.15,
    d:['Tuần tra khắp bể, rượt mồi tới cùng, có đốm mắt ở đuôi.','Patrols the whole tank and chases prey down.']},
  knife:{tier:1,n:['Cá thát lát còm','Clown knifefish'],price:204,starve:9,cap:14,grow:220,min:.5,max:1.2,spd:.6,beh:'hover',len:210,h:.3,mx:.3,nose:3,
    c:{back:'#5c5f66',mid:'#b9bdc4',belly:'#e8eaec',fin:'#a0a4aa',tail:'#9aa0a6',eye:'#d0c890',ink:'#2c2e33'},pat:'ocel',tail:'round',teeth:0,jaw:1,
    d:['Lơ lửng giữa nước, lượn bằng vây bụng dài như dải lụa, ăn chậm rãi.','Hovers mid-water, rippling its long ribbon fin.']},
  catfish:{tier:2,n:['Cá lăng đuôi đỏ','Redtail catfish'],price:1800,starve:11,cap:20,grow:280,min:.5,max:1.3,spd:.65,beh:'bottom',len:220,h:.25,mx:.35,nose:2,
    c:{back:'#3b3a3c',mid:'#6b6a6e',belly:'#f4f1e8',fin:'#4a4a4e',tail:'#d24a2c',eye:'#cfc8a0',ink:'#232326'},pat:'cat',tail:'fork',teeth:0,jaw:1,barbel:2,
    d:['Sục râu dưới đáy tìm mồi, ăn rất nhiều, lớn nhanh.','Searches the bottom with its whiskers. Eats a lot and grows fast.']},
  grouper:{gone:1,tier:1,n:['Cá mú','Grouper'],price:800,starve:10,cap:18,grow:260,min:.5,max:1.25,spd:.7,beh:'ambush',len:190,h:.42,mx:.45,nose:3,
    c:{back:'#6a5444',mid:'#a88a6c',belly:'#e2cfb4',fin:'#7d6150',tail:'#6e5646',eye:'#e0b04a',ink:'#33281f'},pat:'dspots',tail:'round',teeth:1,jaw:1.25,
    d:['Ở cạnh đá và lũa, miệng rộng hút mồi một phát là gọn.','Lurks by rocks and wood and inhales prey in one gulp.']},
  datnoid:{tier:1,n:['Cá hường vện','Siamese tigerfish'],price:268,starve:8,cap:12,grow:180,min:.5,max:1.1,spd:.6,beh:'hover',len:170,h:.5,mx:.45,nose:4,
    c:{back:'#5a4a2e',mid:'#d8c48c',belly:'#efe3bc',fin:'#c9b276',tail:'#c2aa6c',eye:'#e0a030',ink:'#2e271a'},pat:'vbars',tail:'round',teeth:0,jaw:1.2,
    d:['Đứng lặng giữa nước, đầu hơi chúi xuống, rình rồi đớp rất nhanh.','Holds still with its head tilted down, then strikes fast.']},
  gar:{tier:1,n:['Cá sấu hỏa tiễn','Alligator gar'],price:600,starve:14,cap:16,grow:300,min:.5,max:1.4,spd:.8,beh:'lurktop',len:250,h:.14,mx:.5,nose:0,
    c:{back:'#5e6a4a',mid:'#a7ad86',belly:'#e6e2c8',fin:'#7a7350',tail:'#6b6646',eye:'#d8b24a',ink:'#2e3124'},pat:'gar',tail:'round',teeth:3,jaw:1.4,snout:1,
    d:['Trôi sát mặt nước như khúc gỗ, mõm dài đầy răng. Chịu đói cực giỏi.','Drifts at the surface like a log. Can go very long without food.']}});
const TK_IT={
  weed:{n:['Rong đuôi chó','Hornwort'],price:68,kind:'plant'},fern:{n:['Cây ráy lá to','Anubias'],price:268,kind:'plant'},
  grass:{n:['Cỏ thìa','Vallisneria'],price:92,kind:'plant'},pebble:{n:['Sỏi cuội','Pebbles'],price:52,kind:'rock'},
  rock:{n:['Đá lớn','Big rock'],price:352,kind:'rock'},wood:{n:['Lũa gỗ','Driftwood'],price:800,kind:'rock'},
  air:{n:['Máy sục khí','Air pump'],price:156,kind:'air'}};
const TK_LIGHT={day:{n:['Đèn trắng','White light'],price:0},dusk:{n:['Đèn hoàng hôn','Sunset light'],price:268},deep:{n:['Đèn xanh sâu','Deep blue light'],price:1040},jade:{n:['Đèn ngọc bích','Jade light'],price:1040}};
const TK_SAND={light:{n:['Cát vàng','Gold sand'],price:0},dark:{n:['Cát đen','Black sand'],price:204},white:{n:['Cát trắng','White sand'],price:204}};
// mồi sống: tép bơi giữa nước, cá bảy màu bơi nhanh, trùn chìm xuống đáy, dế nổi mặt nước
const TK_PREY={l:{n:['Tép','Shrimp'],art:'shrimp',val:4,pr:4,d:['Bơi giữa tầng nước','Swims mid-water']},lg:{n:['Cá bảy màu','Guppy'],art:'guppy',val:6,pr:6,d:['Bơi nhanh, no lâu','Fast, filling']},
  lw:{n:['Trùn chỉ','Bloodworm'],art:'worm',icon:'wormclump',val:4,pr:4,d:['Mỗi lần thả một nắm 8 con, chìm xuống đáy, cá đói đớp từng con','Drops a clump of 8 worms that sink; hungry fish eat one by one']},lc:{n:['Dế','Cricket'],art:'cricket',val:5,pr:5,d:['Nổi mặt nước, hợp cá rồng','Floats, for surface feeders']},
  lt:{n:['Cá diếc mồi','Feeder crucian'],art:'tilapia',val:16,pr:16,d:['Cá mồi vừa, bơi nhanh, cho cá săn mồi cỡ vừa','Mid-size feeder fish']},
  lp:{n:['Cá chép mồi','Feeder carp'],art:'carp',val:45,pr:45,d:['Cá mồi to, cho cá ngoại cỡ','Big feeder fish for giant predators']},
  lr:{n:['Tôm càng mồi','Feeder prawn'],art:'prawn',val:12,pr:12,d:['Bò dưới đáy, búng đuôi né cá, cho cá ăn đáy cỡ lớn','Crawls on the bottom and flicks away, for big bottom feeders']},
  lf:{n:['Ếch mồi','Feeder frog'],art:'frog',val:20,pr:20,d:['Bơi quẫy trên mặt nước, cho cá săn mặt nước cỡ lớn','Kicks at the surface, for big surface hunters']}};
const TK_PK=Object.keys(TK_PREY);
const TK_WORMS=8; // số con trùn trong một nắm
const tkUnit=k=>k==='lw'?L('nắm','scoops'):L('con','pcs');
// trùn đã thả (cả nắm trừ kho lúc thả) không còn tính vào kho, các mồi khác còn bơi thì vẫn trừ khỏi số có thể thả
const tkFl=k=>k==='lw'||!TKV?0:TKV.foodCount(k);
// cỡ miệng: cá phải dài ít nhất chừng này (cm) mới nuốt được mồi đó; cá bột chỉ ăn được trùn chỉ và cám
// bản 225: cỡ miệng theo cm thật (từ bản 211 cá mua về dài thật 5–15 cm, mức cũ 6–7 cm làm piranha 5 cm không ăn được tép)
// bản 250 (Nhân): bỏ tác dụng phụ của mồi; mồi chỉ khác ở chỗ hợp với tập tính săn của từng loài cá
// khẩu vị từng loài theo cá thật: f = món thích (ăn hăng, no hơn 25%), n = món chê (chỉ ăn khi đói lả), còn lại ăn được
const TK_DIET={piranha:{f:['lg','lt'],n:[]},snakehead:{f:['lg','lt','lp','lf'],n:[]},pike:{f:['lg','lt','lp'],n:['lw','lc']},tiger:{f:['lg','lt'],n:['lw','lc','lr']},
  arowana:{f:['lc','l','lf'],n:['lw']},goby:{f:['l','lg','lr'],n:['lc','lf']},peacock:{f:['lg','lt'],n:['lw','lc']},knife:{f:['l','lw','lr'],n:['lc']},catfish:{f:['lw','lt','lp','lr'],n:['lc']},
  datnoid:{f:['l','lg'],n:['lw']},gar:{f:['lg','lt','lp'],n:['lw','lc','lr']},rodong:{f:['lc','lw'],n:[]},oscar:{f:['l','lc','lw','lr'],n:[]},bichir:{f:['lw','l','lr'],n:['lc','lf']},
  wolf:{f:['lg','lt','lf'],n:['lw','lc']},jaguar:{f:['lg','lt','l'],n:['lw']},payara:{f:['lg','lt','lp'],n:['lw','lc','l','lr','lf']},tre:{f:['lw','l','lr'],n:['lc']},
  chach:{f:['lw','l','lr'],n:['lc','lt','lp','lf']},kim:{f:['lg','lc'],n:['lw','lt','lp','lr','lf']},shovel:{f:['lg','lt','l','lr'],n:['lc','lf']},arapaima:{f:['l','lt','lp','lf'],n:['lw']},
  barracuda:{f:['lg','lt'],n:['lw','lc']},grouper:{f:['l','lt','lp'],n:['lc']}};
const tkDiet=(spk,k)=>{const d=TK_DIET[spk];if(!d||!TK_PREY[k])return 1;return d.f.includes(k)?2:d.n.includes(k)?0:1};
const tkFits=(spk,k)=>tkDiet(spk,k)===2;
const tkRefuse=(f,k,now)=>tkDiet(f.sp,k)===0&&!(tkBel(f,now)<=.05&&tkFat(f,now)<.5);
// bản 251: mồi sống biết né, cá đớp trúng hay trượt tùy khẩu vị, độ lanh của mồi và kiểu săn
const TK_AGIL={f:1,lw:.2,lc:0,l:-.05,lp:-.1,lt:-.15,lg:-.25,lr:-.05,lf:-.1};
function tkCatchP(f,k,beh,fat){if(k==='f')return 1;const d=tkDiet(f.sp,k==='lww'?'lw':k);let p=(d===2?.9:d===1?.7:.5)+(TK_AGIL[k]||0);
  if(beh==='ambush'||beh==='hover'||beh==='lurktop')p+=.1;if((beh==='dash'||beh==='school'||beh==='cruise')&&(k==='lg'||k==='lt'))p+=.1;if(fat<.2)p-=.15;return Math.max(.15,Math.min(.97,p))}
const tkFxTxt=k=>{const n=Object.keys(TK_DIET).filter(x=>TK_SP[x]&&!TK_SP[x].gone&&TK_DIET[x].f.includes(k)).map(x=>L(TK_SP[x].n[0],TK_SP[x].n[1]).replace(/^Cá /,''));return n.length?`<span class="tkfx">${L('Loài thích','Favourite of')}: ${esc(n.slice(0,5).join(', '))}${n.length>5?L(` và ${n.length-5} loài khác`,` +${n.length-5}`):''}</span>`:''};
const TK_MOUTH={l:3,lg:4,lc:4,lt:20,lp:60,lr:25,lf:35,lw:0,f:0};
// bản 211: chiều dài thật (cm). [lúc mua cỡ nhỏ nhất, trưởng thành tối đa] theo FishBase/tài liệu nuôi; cỡ vẽ trong bể giữ nguyên
const TK_CM={piranha:[5,33],snakehead:[10,130],pike:[12,150],tiger:[10,105],barracuda:[15,165],arowana:[12,90],goby:[8,65],peacock:[6,75],knife:[10,100],
  catfish:[8,134],grouper:[10,100],datnoid:[6,40],gar:[15,300],rodong:[5,25],oscar:[5,35],bichir:[8,75],wolf:[10,100],jaguar:[6,63],payara:[15,117],
  tre:[8,120],chach:[11,90],kim:[10,40],shovel:[8,130],arapaima:[10,300]};
const tkCm=(spk,size)=>{const sp=TK_SP[spk]||TK_SP.piranha,C=TK_CM[spk]||[sp.len*sp.min/10,sp.len*sp.max/10];return size<=sp.min?C[0]*size/sp.min:C[0]+(C[1]-C[0])*(size-sp.min)/(sp.max-sp.min)};
const tkCmSize=(spk,cm)=>{const sp=TK_SP[spk]||TK_SP.piranha,C=TK_CM[spk]||[sp.len*sp.min/10,sp.len*sp.max/10];return cm<=C[0]?sp.min*cm/C[0]:sp.min+(sp.max-sp.min)*(cm-C[0])/(C[1]-C[0])};
const tkCmTxt=x=>(x<10?Math.round(x*10)/10:Math.round(x)).toString().replace('.',L(',','.'))+' cm';
const tkFishCm=f=>tkCm(f.sp,tkSize(f));
const tkMouthOK=(f,k)=>tkFishCm(f)>=(TK_MOUTH[k]||0);
// bản 212: cá lớn chê mồi vặt. Dài quá mức này (cm) thì không thèm, trừ khi đói lả; lúc đó nó săn cá nhỏ trong bể (cá lớn ăn cá bé)
const TK_PMAX={lw:25,l:40,lg:55,lc:90,lt:200,lr:200};
const TK_BIG=40;
const tkPickyCm=(f,k,now)=>!!TK_PMAX[k]&&tkFishCm(f)>TK_PMAX[k]&&!(tkFat(f,now)<.35&&tkBel(f,now)<=0);
const tkPicky=(f,k,now)=>tkPickyCm(f,k,now)||(typeof tkRefuse==='function'&&tkRefuse(f,k,now));
const tkLive=T=>TK_PK.reduce((a,k)=>a+tkSum(T,k),0);
let TKPREY=(()=>{try{const v=localStorage.getItem('kotsu-tkprey');return TK_PREY[v]?v:'l'}catch(e){return 'l'}})();
function tkSetPrey(k){TKPREY=k;try{localStorage.setItem('kotsu-tkprey',k)}catch(e){}}
// bản 184: giá mồi theo chợ mồi sống thật (đồng): tép ~500đ/con, cá bảy màu mồi ~800đ, trùn chỉ ~200đ/phần, dế ~500đ
// bản 241: giá một con (đồng); mua từ 10 giảm 10%, từ 30 giảm 20%
const TK_UNIT={l:500,lg:800,lw:400,lc:500,lt:3000,lp:9000,lr:2500,lf:4000};
const TK_TANKCM=750; // bản 245: mọi bể rộng như nhau 7,5 m, đủ cho hải tượng 300 cm
const TK_PCM={f:.5,lw:3,l:4,lg:4,lc:3,lt:12,lp:25,lr:15,lf:8}; // cỡ thật của mồi (cm) để vẽ đúng tỉ lệ
const tkPreyCost=(k,n)=>{n=Math.max(0,Math.floor(n||0));const d=n>=30?.8:n>=10?.9:1;return Math.round(n*(TK_UNIT[k]||500)*d/100)*100};
const TK_PACK=[['l',1,500],['l',6,2800],['l',15,6500],['l',40,16000],['lg',6,4800],['lg',15,11000],['lw',10,4000],['lw',30,11000],['lc',6,3000],['lc',15,7000]];
// mồi viên cũ còn trong kho đổi sang mồi sống, 4 viên ra 1 con (chạy mỗi lần mở bể, chỉ đổi phần còn lại)
function tkNoPellets(){const T=tank(),f=tkSum(T,'f');if(f<=0)return;tkAdd('spent','f',f);const l=Math.floor(f/4);if(l>0)tkAdd('earn','l',l);T.mt=Date.now();save()}
const TK_MAXFISH=10;
const tkAirN=T=>Math.min(2,Object.values((T||{}).items||{}).filter(v=>!v.del&&v.k==='air').length);
/* bản 265 (Nhân chọn "Oxy theo cỡ cá thật"): hồ 7,5 m x 2 m x 1,5 m (~22.500 lít). Không sủi khí nuôi an toàn ~10 kg cá, mỗi máy sục khí +60 kg.
   Mỗi con tính theo cân nặng ước từ chiều dài (0,012 x cm^3 gam); loài thở được khí trời chỉ tính 20%. */
const TK_O2BASE=10,TK_O2AIR=60;
const tkKg=f=>{const cm=tkFishCm(f)||0;return .012*cm*cm*cm/1000};
const tkCap=T=>TK_O2BASE+TK_O2AIR*tkAirN(T)+(TK_FLO2[(T&&T.filter)|0]||0);const TK_FLO2=[0,0,30,60];
const tkLiveN=T=>Object.values((T||{}).fish||{}).filter(f=>!f.del&&!f.dead).length;
const TK_MAXN=40; // tổng số con trong bể kể cả cá bột
const tkLoad=f=>Math.max(.002,tkKg(f)*(tkHab(f.sp).air?.2:1));
const tkO2Load=T=>Object.values((T||{}).fish||{}).filter(f=>!f.del&&!f.dead).reduce((a,f)=>a+tkLoad(f),0);
const tkLowO2=T=>tkO2Load(T)>tkCap(T)+1e-6;
const tkFull=T=>tkO2Load(T)>=tkCap(T)*.98||tkLiveN(T)>=TK_MAXN;
// mỗi lứa: loài canh con đẻ ít mà con sống nhiều; loài bỏ mặc đẻ nhiều mà hao nhiều
const TK_BROOD={arowana:[3,6],snakehead:[6,12],peacock:[6,12],knife:[6,12],piranha:[8,16],goby:[8,16]};
const tkBrood=sp=>TK_BROOD[sp]||[12,25];
const TK_EGGD={arowana:4,snakehead:2.5,peacock:2.5,knife:3}; // số ngày game từ lúc đẻ tới lúc nở
const tkEggD=sp=>TK_EGGD[sp]||2;
const tkEggs=T=>Object.entries((T||{}).eggs||{}).filter(([,e])=>!e.del);
const tkEggN=T=>tkEggs(T).reduce((a,[,e])=>a+(e.n||0),0);
const TK_GUARD={snakehead:14,peacock:10,arowana:8,piranha:4,goby:4,knife:5};
const TK_HAB={piranha:{act:'day',shy:.85,terr:0},snakehead:{act:'dusk',shy:.2,terr:220,air:1},pike:{act:'day',shy:.3,terr:0,cann:1},tiger:{act:'day',shy:.6,terr:0},
  barracuda:{act:'day',shy:.3,terr:0},arowana:{act:'day',shy:.4,terr:0,jump:1},goby:{act:'night',shy:.5,terr:0},peacock:{act:'day',shy:.2,terr:240},
  knife:{act:'night',shy:.75,terr:0,air:1},catfish:{act:'night',shy:.3,terr:0},grouper:{act:'dusk',shy:.3,terr:200},datnoid:{act:'dusk',shy:.8,terr:0},gar:{act:'dusk',shy:.2,terr:0,air:1}};
const TK_AGG={piranha:.5,snakehead:.8,pike:.6,tiger:.7,barracuda:.3,arowana:.4,goby:.3,peacock:.7,knife:.1,catfish:.2,grouper:.5,datnoid:.4,gar:.2,
  /* bản 301 (Nhân chọn "Đặt theo cá thật"): các loài thêm sau trước không có chỉ số nên thành Hiền */ wolf:.8,jaguar:.8,payara:.5,oscar:.5,tre:.5,rodong:.4,chach:.3,kim:.3,shovel:.3,arapaima:.3,bichir:.2};
// bản 135: thêm 6 loài săn mồi
Object.assign(TK_SP,{
  rodong:{tier:0,n:['Cá rô đồng','Climbing perch'],price:40,starve:12,cap:10,grow:150,min:.5,max:1,spd:1,beh:'dash',len:150,h:.38,mx:.42,nose:3,
    c:{back:'#4a5530',mid:'#9aa060',belly:'#e4dcae',fin:'#7a7a44',tail:'#6c6c3c',eye:'#e0b040',ink:'#2a2e1c'},pat:'vbars',tail:'round',teeth:1,jaw:1.1,
    d:['Cá đồng quê, gan lì, đớp gì cũng được, còn ngoi lên thở không khí.','A tough paddy fish that eats anything and gulps air.']},
  oscar:{tier:2,n:['Cá tai tượng da beo','Oscar'],price:1360,starve:10,cap:16,grow:220,min:.5,max:1.15,spd:.8,beh:'hover',len:180,h:.5,mx:.45,nose:4,
    c:{back:'#3a3430',mid:'#6e5a48',belly:'#e0763a',fin:'#4a403a',tail:'#463c34',eye:'#e04a2a',ink:'#221e1a'},pat:'marble',tail:'round',teeth:0,jaw:1.2,
    d:['Khôn, nhận ra chủ, lượn chậm rồi đớp mồi một phát rất mạnh.','Smart and curious; cruises slowly then gulps prey hard.']},
  bichir:{tier:1,n:['Cá khủng long','Bichir'],price:480,starve:15,cap:14,grow:240,min:.5,max:1.2,spd:.55,beh:'bottom',len:220,h:.16,mx:.4,nose:1,
    c:{back:'#4e4a3a',mid:'#8c8466',belly:'#ddd6b8',fin:'#6c664c',tail:'#5e5842',eye:'#d8a840',ink:'#2a2820'},pat:'blotch',tail:'round',teeth:1,jaw:1.05,snout:1,
    d:['Hóa thạch sống, bò dưới đáy bằng vây ngực, lâu lâu ngoi lên hớp khí.','A living fossil that crawls on the bottom and gulps air.']},
  wolf:{tier:3,n:['Cá sói','Wolf fish'],price:4000,starve:12,cap:14,grow:220,min:.5,max:1.2,spd:.9,beh:'ambush',len:200,h:.3,mx:.42,nose:3,
    c:{back:'#3e3a34',mid:'#7a6e5e',belly:'#d6ccb8',fin:'#5a5046',tail:'#4c443c',eye:'#d84a2a',ink:'#221f1b'},pat:'spots',tail:'round',teeth:4,jaw:1.3,
    d:['Nằm rình bất động hàng giờ, răng nanh to, đớp xong là nuốt chửng.','Waits motionless for hours, then bites with huge fangs.']},
  jaguar:{tier:2,n:['Cá báo đốm','Jaguar cichlid'],price:1040,starve:8,cap:14,grow:200,min:.5,max:1.15,spd:1.1,beh:'dash',len:180,h:.44,mx:.45,nose:3,
    c:{back:'#4a4636',mid:'#c8bc8a',belly:'#eee4c4',fin:'#8a7e56',tail:'#7a7050',eye:'#d8a030',ink:'#26241a'},pat:'dspots',tail:'round',teeth:1,jaw:1.2,
    d:['Giữ lãnh thổ rất gắt, đuổi cả cá to hơn, miệng thò ra đớp mồi xa.','Very territorial; shoots its jaw out to grab prey.']},
  payara:{tier:3,n:['Cá ma cà rồng','Payara'],price:9200,starve:5,cap:12,grow:220,min:.5,max:1.2,spd:1.5,beh:'cruise',len:220,h:.26,mx:.48,nose:2,
    c:{back:'#5a6672',mid:'#c8d2d8',belly:'#f2f4f2',fin:'#9aa6b0',tail:'#7a8894',eye:'#e0c040',ink:'#2c3238'},pat:'speck',tail:'fork',teeth:4,jaw:1.25,
    d:['Hai răng nanh dài như ma cà rồng, bơi nhanh không nghỉ, đói rất nhanh.','Two long vampire fangs; fast, restless and always hungry.']}});
// bản 205: thêm 5 loài nước ngọt có bán ở VN
Object.assign(TK_SP,{
  tre:{tier:0,n:['Cá trê vàng','Walking catfish'],price:68,starve:14,cap:12,grow:180,min:.5,max:1.1,spd:.7,beh:'bottom',len:190,h:.2,mx:.38,nose:2,
    c:{back:'#5a4a2a',mid:'#a88c4a',belly:'#e8d8a8',fin:'#6a5634',tail:'#5e4c30',eye:'#d8c070',ink:'#2a2418'},pat:'speck',tail:'round',teeth:0,jaw:1,barbel:2,
    d:['Cá đồng trâu bò, có râu, đêm mới đi kiếm ăn, ngoi lên đớp khí được.','A tough paddy catfish with whiskers that hunts at night and gulps air.']},
  chach:{tier:0,n:['Cá chạch lấu','Tire track eel'],price:52,starve:12,cap:12,grow:220,min:.5,max:1.3,spd:.5,beh:'bottom',len:240,h:.1,mx:.4,nose:0,
    c:{back:'#4a3a26',mid:'#8a6a42',belly:'#d8c49a',fin:'#5a4630',tail:'#4e3c28',eye:'#d0a040',ink:'#241c12'},pat:'zig',tail:'round',teeth:0,jaw:.8,snout:1,
    d:['Thân dài như lươn, vùi mình dưới cát chỉ ló đầu, đêm ra rúc mồi.','Long and eel-like; buries itself in sand and hunts at night.']},
  kim:{tier:0,n:['Cá kìm nước ngọt','Freshwater needlefish'],price:120,starve:7,cap:8,grow:150,min:.5,max:1.1,spd:1.3,beh:'lurktop',len:200,h:.09,mx:.5,nose:0,
    c:{back:'#5a6a5a',mid:'#b8c4b0',belly:'#eef0e6',fin:'#7a8a72',tail:'#6a7a64',eye:'#d8d0a0',ink:'#2a302a'},pat:'line',tail:'round',teeth:3,jaw:1.5,snout:1,
    d:['Mỏ dài nhọn đầy răng, lơ lửng sát mặt nước rồi phóng ngang đớp cá nhỏ.','A long toothy beak; hangs under the surface and snaps sideways at small fish.']},
  shovel:{tier:1,n:['Cá hồng vỹ mỏ vịt','Redtail tiger shovelnose'],price:800,starve:12,cap:18,grow:280,min:.5,max:1.35,spd:.7,beh:'bottom',len:240,h:.2,mx:.36,nose:1,
    c:{back:'#3c3a36',mid:'#8a8478',belly:'#f2eee2',fin:'#c25a34',tail:'#c84a2a',eye:'#d0c890',ink:'#22201c'},pat:'dspots',tail:'fork',teeth:0,jaw:1.1,barbel:2,snout:1,
    d:['Lai giữa lăng đuôi đỏ và cá mỏ vịt, đầu dẹt như mỏ vịt, râu dài, ăn khỏe.','A redtail and shovelnose hybrid with a flat duck-bill head and long whiskers.']},
  arapaima:{tier:3,n:['Cá hải tượng','Arapaima'],price:12000,starve:10,cap:24,grow:400,min:.45,max:1.5,spd:.6,beh:'surface',len:260,h:.2,mx:.4,nose:-2,
    c:{back:'#3e4a3a',mid:'#8a9470',belly:'#d8d0b0',fin:'#5a5a40',tail:'#a8382a',eye:'#d0a040',ink:'#22261c'},pat:'scales',tail:'round',teeth:0,jaw:1.05,
    d:['Một trong những loài cá nước ngọt to nhất thế giới, vảy viền đỏ, phải ngoi lên thở.','One of the largest freshwater fish; red-edged scales, must breathe air.']}});
Object.assign(TK_HAB,{tre:{act:'night',shy:.5,terr:0,air:1},chach:{act:'night',shy:.8,terr:0},kim:{act:'day',shy:.6,terr:0},shovel:{act:'night',shy:.4,terr:0},arapaima:{act:'day',shy:.3,terr:0,air:1}});
Object.assign(TK_AGG,{tre:.3,chach:.2,kim:.5,shovel:.5,arapaima:.4});
Object.assign(TK_BROOD,{arapaima:[4,8]});Object.assign(TK_GUARD,{arapaima:10});
// sức chịu đựng của từng loài: d = nước bẩn, o = thiếu oxy (1 = rất trâu, 0 = rất yếu). Cá thở khí trời coi như chịu thiếu oxy tốt.
const TK_TOL={rodong:[1,1],snakehead:[.9,1],bichir:[.8,1],knife:[.7,1],gar:[.8,1],catfish:[.6,.6],goby:[.7,.6],oscar:[.6,.5],wolf:[.6,.5],jaguar:[.5,.5],piranha:[.5,.5],
  peacock:[.4,.4],grouper:[.4,.4],pike:[.4,.4],datnoid:[.3,.4],tiger:[.3,.3],arowana:[.2,.3],barracuda:[.2,.2],payara:[.2,.2],tre:[1,1],chach:[.8,.7],kim:[.4,.5],shovel:[.6,.6],arapaima:[.5,1]};
const tkTol=sp=>{const t=TK_TOL[sp]||[.5,.5];return {d:t[0],o:t[1]}};
const tkDirtK=sp=>1.6-1.2*tkTol(sp).d,tkO2K=sp=>1.6-1.2*tkTol(sp).o;
const tkO2Mul=f=>!tkHab(f.sp).air&&tkLowO2(tkCurObj())?1+.3*tkO2K(f.sp):1;
Object.assign(TK_HAB,{rodong:{act:'day',shy:.4,terr:0,air:1},oscar:{act:'day',shy:.3,terr:160},bichir:{act:'night',shy:.5,terr:0,air:1},
  wolf:{act:'night',shy:.3,terr:180},jaguar:{act:'day',shy:.2,terr:260},payara:{act:'day',shy:.5,terr:0}});
Object.assign(TK_AGG,{rodong:.4,oscar:.4,bichir:.2,wolf:.8,jaguar:.8,payara:.5});
Object.assign(TK_GUARD,{oscar:8,jaguar:8});
const tkHab=sp=>Object.assign({agg:TK_AGG[sp]||0},TK_HAB[sp]||{act:'day',shy:.4,terr:0});
const TK_GROWK=.45; // cá lớn nhanh hơn: chỉ cần 45% lượng mồi so với trước
// ngày hay đêm theo giao diện sáng/tối của app; đèn hoàng hôn hay xanh sâu làm bể tối như chạng vạng
function tkPhase(){const T=tkCurObj();let p=isNight()?'night':'day';if(p==='day'&&(T.light==='dusk'||T.light==='deep'))p='dusk';return p}
const TK_ACT={day:{day:1,dusk:.7,night:.25},night:{day:.3,dusk:.8,night:1.1},dusk:{day:.6,dusk:1.2,night:.7}};
const tkAct=sp=>TK_ACT[tkHab(sp).act][tkPhase()];
const tkPhaseLbl=p=>p==='day'?L('Ban ngày','Daytime'):p==='dusk'?L('Chạng vạng','Dusk'):L('Ban đêm','Night');
function tkHabTxt(sp){const h=tkHab(sp),a=[];a.push(h.act==='day'?L('Hoạt động ban ngày, đêm ngủ.','Active by day, sleeps at night.'):h.act==='night'?L('Ăn đêm: ban ngày núp nghỉ, tối mới đi săn.','Nocturnal: hides by day, hunts at night.'):L('Săn mạnh nhất lúc chạng vạng.','Hunts hardest at dusk and dawn.'));
  if(h.shy>=.6)a.push(L('Nhát, gõ kính là chạy trốn.','Skittish, flees when startled.'));if(h.terr)a.push(L('Giữ lãnh thổ, đuổi cá khác ra khỏi chỗ mình.','Territorial, chases others away.'));
  if(h.air)a.push(L('Thở được khí trời, hay ngoi lên đớp không khí.','Breathes air, rises to gulp it.'));if(h.jump)a.push(L('Hay nhảy khỏi mặt nước.','Likes to jump.'));if(h.cann)a.push(L('Đói thì ăn cả đồng loại.','Eats its own kind when starving.'));return a.join(' ')}
const TK_STARTERS=['piranha','snakehead','peacock'];
// bản 200: bỏ cá biển (nhồng, mú) khỏi cửa hàng/sổ tay/chợ. Con nào đang nuôi thì vẫn giữ nguyên
const tkSpLive=()=>Object.keys(TK_SP).filter(k=>!TK_SP[k].gone);
const tkSpOwned=k=>{try{return tkSvIds?Object.values(tank().fish||{}).some(f=>f.sp===k&&!f.del&&!f.dead):false}catch(e){return false}};
// bể chính là S.tank (giữ nguyên để đồng bộ cũ), các bể khác nằm trong S.tank2 {id:bể}; bể đang chọn lưu riêng từng máy
let TKCUR=(()=>{try{return localStorage.getItem('kotsu-tkcur')||'main'}catch(e){return 'main'}})();
function tkSetCur(id){TKCUR=id;try{localStorage.setItem('kotsu-tkcur',id)}catch(e){}}
function tkFresh(){const now=Date.now();return {fish:{},items:{},earn:{},spent:{},big:[],cfg:{},gift:{f:0,l:14,c:60},light:'day',lights:['day'],sand:'light',sands:['light'],mt:now}}
function tkCurObj(){if(TKCUR==='main'&&S.tank&&S.tank.hide)return tank();if(TKCUR!=='main'){const t=(S.tank2||{})[TKCUR];if(t&&t.fish&&!t.del)return t}return S.tank||{}}
function tank(){if(TKCUR!=='main'){const t=(S.tank2||{})[TKCUR];if(t&&t.fish&&!t.del)return t;tkSetCur('main')}if(!S.tank||!S.tank.fish){S.tank=tkFresh();save()}if(S.tank.hide){const o=Object.keys(S.tank2||{}).find(k=>S.tank2[k]&&S.tank2[k].fish&&!S.tank2[k].del);if(o){tkSetCur(o);return S.tank2[o]}}return S.tank}
function tkName(id){const t=id==='main'?S.tank:(S.tank2||{})[id];return (t&&t.name)||(id==='main'?L('Bể số 1','Tank 1'):L('Bể mới','New tank'))}
function tkValid(id){if(id==='main')return !!(S.tank&&S.tank.fish&&!S.tank.hide);const t=(S.tank2||{})[id];return !!(t&&t.fish&&!t.del)}
function tkObj(id){return id==='main'?S.tank:(S.tank2||{})[id]}
// chạy fn như thể đang ở bể id (để bể nhỏ trang chính, thông báo... đọc đúng bể), xong trả lại bể đang chơi
function tkWith(id,fn){const o=TKCUR;if(!id||id===o||!tkValid(id))return fn();TKCUR=id;try{try{if(typeof tkGsSync==='function')tkGsSync()}catch(e){}return fn()}finally{TKCUR=o}}
// nhóm bể dùng chung kho với bể đang chơi (save riêng thì chỉ có chính nó)
function tkSv(id){if(id==null)id=TKCUR;if(id==='main')return 'main';const t=(S.tank2||{})[id];if(!t||t.del)return 'main';if(t.solo)return id;const r=t.sv&&(S.tank2||{})[t.sv];return r&&!r.del&&r.fish&&r.solo?t.sv:'main'}
// bản 259 (Nhân xin): tự sắp thứ tự bể trong file save (t.ord, t.omt để đồng bộ)
const tkOrdOf=id=>{const t=id==='main'?S.tank:(S.tank2||{})[id];return t&&t.ord!=null?+t.ord:null};
function tkOrdSort(ids){return ids.map((id,i)=>[id,tkOrdOf(id)!=null?tkOrdOf(id):i,i]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]).map(x=>x[0])}
function tkSvMove(id,d){const sv=tkSv(id),g=tkOrdSort(sv==='main'?tkSaveIds().filter(x=>tkSv(x)==='main'):tkSvIdsRaw(sv)),i=g.indexOf(id),j=i+d;if(i<0||j<0||j>=g.length)return;[g[i],g[j]]=[g[j],g[i]];const now=Date.now();
  g.forEach((x,k)=>{if(x==='main')S.tank=Object.assign({},S.tank,{ord:k,omt:now,mt:now});else S.tank2=Object.assign({},S.tank2,{[x]:Object.assign({},S.tank2[x],{ord:k,omt:now,mt:now})})});save()}
function tkSvIds(sv){return tkOrdSort(tkSvIdsRaw(sv))}
function tkSvIdsRaw(sv){if(sv==='main')return ['main',...Object.keys(S.tank2||{})].filter(id=>id==='main'?!!(S.tank&&S.tank.fish&&!S.tank.hide):(tkValid(id)&&tkSv(id)==='main'));
  return [sv,...Object.keys(S.tank2||{}).filter(id=>id!==sv&&tkValid(id)&&tkSv(id)===sv).sort((a,b)=>(S.tank2[a].created||0)-(S.tank2[b].created||0))]}
function tkSvList(){const o=Object.keys(S.tank2||{}).filter(id=>{const t=S.tank2[id];return t&&t.fish&&!t.del&&t.solo}).sort((a,b)=>(S.tank2[a].created||0)-(S.tank2[b].created||0));return (o.length&&!tkSvIds('main').length?[]:['main']).concat(o)}
function tkSvName(sv){const O=sv==='main'?S.tank:(S.tank2||{})[sv];return (O&&O.svn)||L(`File save ${tkSvList().indexOf(sv)+1}`,`Save ${tkSvList().indexOf(sv)+1}`)}
function tkGroupIds(){return tkSvIds(tkSv())}
function tkOwner(){const v=tkSv();return v==='main'?S.tank:S.tank2[v]}
// sổ xu: mỗi ngày, mỗi máy một dòng cộng dồn theo loại (chỉ tăng, gộp hai máy lấy số lớn)
let TKCAT='',TKBOOK='dex';const TKDBG={e:0,f:0};
function tkCat(c,fn){const o=TKCAT;TKCAT=c;try{return fn()}finally{TKCAT=o}}
// bản 183: sổ tiền ghi theo đơn vị hiển thị; dòng cũ (không có u) là xu x10, đọc ra đổi sang đồng
const tkCbU=e=>{e=Object.assign({},e);const f=TK_XU/(+e.u||10);if(f!==1)for(const k in e)if(k!=='u')e[k]=Math.round((+e[k]||0)*f*100)/100;e.u=TK_XU;return e};
function tkBook(T,box,n){const c=TKCAT||(box==='earn'?'khac+':'khac-');if(c==='skip'||!(n>0)||!T)return;const d=dayKey();const cb=Object.assign({},T.cb);const day=Object.assign({},cb[d]);const e=tkCbU(day[TK_DEV]);e[c]=Math.round(((+e[c]||0)+n)*100)/100;day[TK_DEV]=e;cb[d]=day;Object.keys(cb).sort((a,b)=>Date.parse(b)-Date.parse(a)).slice(60).forEach(k=>delete cb[k]);T.cb=cb}
// sổ tay loài: quét mọi cá từng có trong nhóm bể (kể cả đã bán, đã chết) rồi lưu lại
function tkDexScan(){const O=tkOwner();if(!O||!O.fish)return {};const dx=Object.assign({},O.dex);let ch=0;
  tkGroupIds().forEach(id=>{const t=tkObj(id);Object.values((t&&t.fish)||{}).forEach(f=>{if(!f||!TK_SP[f.sp]||f.moved)return;const k=f.sp+'|'+(TK_MORPH[f.m]?f.m:'base');const at=f.born||f.mt||Date.now(),b=f.fry?1:0;const y=dx[k];
    if(!y){dx[k]={t:at,b};ch=1}else if((b&&!y.b)||at<y.t){dx[k]={t:Math.min(at,y.t||at),b:y.b||b};ch=1}})});
  if(ch){O.dex=dx;O.mt=Date.now();save()}return dx}
// chuyển cá sang bể khác cùng kho
function tkMoveFish(id,to,quiet){const T=tank(),f=T.fish[id],D=tkObj(to);if(!f||f.del||f.dead||!D||!D.fish||tkSv(to)!==tkSv()||to===TKCUR)return false;
  if(tkO2Load(D)+tkLoad(f)>tkCap(D)+1e-6||tkLiveN(D)>=TK_MAXN){if(!quiet)toast(L('Bể kia hết chỗ (thiếu oxy), cần thêm sục khí','That tank is full (oxygen); add an air stone'));return false}
  const now=Date.now(),v=Math.max(0,tkFat(f,now)),bl=tkBel(f,now),from=TKCUR,nm=f.name||tkFname(f.sp,f.m);
  const nid='v'+now.toString(36)+Math.random().toString(36).slice(2,5);const c=Object.assign({},f,{fat:v,bel:bl,fa:now,mt:now});delete c.moved;
  D.fish=Object.assign({},D.fish,{[nid]:c});D.mt=now;f.del=1;f.moved=to;f.mt=now;T.mt=now;
  if(quiet)return true;
  tkLog(L(`Đã chuyển ${nm} sang ${tkName(to)}`,`Moved ${nm} to ${tkName(to)}`),'fish');
  tkWith(to,()=>tkLog(L(`${nm} được chuyển tới từ ${tkName(from)}`,`${nm} arrived from ${tkName(from)}`),'fish'));save();if(TKV)TKV.sync();toast(L(`Đã chuyển ${nm} sang ${tkName(to)}`,`Moved ${nm} to ${tkName(to)}`));tkPanel();return true}
function tkMoveMany(ids,to){let k=0;const from=TKCUR;for(const id of ids){if(tkMoveFish(id,to,true))k++}const left=ids.length-k;TKSEL=null;
  if(k){tkLog(L(`Đã chuyển ${k} con sang ${tkName(to)}`,`Moved ${k} fish to ${tkName(to)}`),'fish');tkWith(to,()=>tkLog(L(`${k} con được chuyển tới từ ${tkName(from)}`,`${k} fish arrived from ${tkName(from)}`),'fish'))}save();if(TKV)TKV.sync();
  toast(L(`Đã chuyển ${k} con sang ${tkName(to)}${left?`, ${left} con không đủ chỗ (thiếu oxy)`:''}`,`Moved ${k} to ${tkName(to)}${left?`, ${left} did not fit`:''}`));tkPanel()}
function tkSellMany(ids){const T=tank(),now=Date.now();let sum=0,k=0;ids.forEach((id,i)=>{const f=T.fish[id];if(!f||f.del||f.dead)return;const v=tkValue(f);f.del=1;f.sold=v;f.mt=now;sum+=v;k++;T.sales=Object.assign({},T.sales,{['s'+(now+i).toString(36)]:{sp:f.sp,at:now,mt:now}})});
  if(!k)return;tkCat('ban',()=>tkAdd('earn','c',sum));TKSND.play('coin');T.mt=now;TKSEL=null;save();if(TKV)TKV.sync();toast(L(`Đã bán ${k} con được ${XU(sum)}đ`,`Sold ${k} for ${XU(sum)} coins`));tkPanel()}
// báo khi cá nguy: trang tự kiểm tra lúc đang mở; sw.js kiểm tra định kỳ khi app tắt (nếu trình duyệt cho)
const TKAL={reg:null};
async function tkAlertSetup(){try{if(!('serviceWorker' in navigator))return;TKAL.reg=await navigator.serviceWorker.register('sw.js');
  try{const st=await navigator.permissions.query({name:'periodic-background-sync'});if(st.state==='granted'&&TKAL.reg.periodicSync)await TKAL.reg.periodicSync.register('kotsu-fish',{minInterval:3*3600e3})}catch(e){}}catch(e){}}
const tkAlertHw=()=>+S.tkAlertH||Math.max(2,Math.round(24/tkGs()));
const tkQuiet=()=>Array.isArray(S.tkQuiet)?S.tkQuiet:[23,7];
// giờ im lặng: trong khung giờ ngủ thì để dành tới sáng, trừ khi cá chết trước lúc đó
function tkQuietEnd(now,q){if(!q||q[0]===q[1])return 0;const d=new Date(now),h=d.getHours()+d.getMinutes()/60,inq=q[0]<q[1]?(h>=q[0]&&h<q[1]):(h>=q[0]||h<q[1]);if(!inq)return 0;const e=new Date(now);e.setHours(q[1],0,0,0);if(e.getTime()<=now)e.setDate(e.getDate()+1);return e.getTime()}
function tkAlertList(){const out=[];['main',...Object.keys(S.tank2||{})].filter(tkValid).forEach(id=>tkWith(id,()=>{const T=tkObj(id);for(const fid in T.fish){const f=T.fish[fid];if(!f||f.del||f.dead)continue;const nm=f.name||tkFname(f.sp,f.m),bn=tkName(id),at=tkDeathAt(f),hw=tkAlertHw();
    out.push({key:id+'|'+fid+'|s|'+Math.round(at/36e5),at,hw,title:L(`Có cá sắp chết đói`,`${nm} is starving`),body:L(`Vào bể cá xem nhé`,`Open the tank to check`)});
    if(f.sick&&TK_SICK[f.sick.k]){const sk=TK_SICK[f.sick.k];out.push({key:id+'|'+fid+'|k|'+f.sick.at,at:f.sick.at+TK_SICKDAYS*tkD(),hw,title:L(`Có cá bị bệnh`,`${nm} is sick`),body:L(`Vào bể cá xem nhé`,`Open the tank to check`)})}}}));return out}
async function tkAlertCheck(test){try{if(typeof S==='undefined'||!S||(!S.tkAlert&&!test)||typeof Notification==='undefined'||Notification.permission!=='granted')return;
  const now=Date.now(),H=tkAlertHw(),Q=tkQuiet(),qe=tkQuietEnd(now,Q),U=[L(' giờ',' h'),L(' ngày',' d')],fmt=ms=>{const h=Math.max(1,Math.round(ms/36e5));return h<48?h+U[0]:Math.round(h/24)+U[1]};
  const show=async(t,o)=>{try{if(!TKAL.reg&&'serviceWorker' in navigator)TKAL.reg=await navigator.serviceWorker.getRegistration()||null}catch(e){}try{if(TKAL.reg)await TKAL.reg.showNotification(t,o);else new Notification(t,o)}catch(e){}};
  if(test){await show(L('Thử thông báo của bể cá','Test alert'),{body:L('Khi có cá sắp chết đói hay bệnh nặng, thông báo sẽ hiện như thế này.','Danger alerts will look like this.'),tag:'kotsu-test',icon:'img/ruoi-192.png'});return}
  const list=tkAlertList().filter(x=>x.at>now);let sent={},c=null;
  try{c=await caches.open('kotsu-alert');const r=await c.match('alert');if(r)sent=(await r.json()).sent||{}}catch(e){try{sent=JSON.parse(localStorage.getItem('kotsu-tkal')||'{}')}catch(e2){}}
  for(const k in sent)if(sent[k]<now-10*864e5)delete sent[k];
  for(const x of list){if(x.at-now>(x.hw||H)*36e5||sent[x.key]||(qe&&x.at>qe))continue;await show(x.title,{body:x.body.replace('{h}',fmt(x.at-now)),tag:x.key,icon:'img/ruoi-192.png'});sent[x.key]=now}
  if(c)await c.put('alert',new Response(JSON.stringify({h:H,q:Q,u:U,list,sent}),{headers:{'content-type':'application/json'}}));try{localStorage.setItem('kotsu-tkal',JSON.stringify(sent))}catch(e){}}catch(e){console.warn(e)}}
setTimeout(()=>{try{if(S&&S.tkAlert)tkAlertSetup().then(()=>tkAlertCheck())}catch(e){}},5000);setInterval(()=>tkAlertCheck(),12e4);document.addEventListener('visibilitychange',()=>tkAlertCheck());
function mergeTank2(a,b){if(!a)return b;if(!b)return a;const r={};new Set([...Object.keys(a),...Object.keys(b)]).forEach(k=>{const x=a[k],y=b[k];if((x&&x.del)||(y&&y.del))r[k]={del:1,mt:Math.max((x||{}).mt||0,(y||{}).mt||0)};else r[k]=mergeTank(x,y)||x||y});return r}
const tkCfgU=c=>{c=Object.assign({},c||{});const f=TK_XU/(+c.u||1);if(f!==1){TK_RATEK.forEach(k=>{if(c[k]!=null)c[k]=Math.round(+c[k]*f*100)/100})}c.u=TK_XU;{const g=TK_XB/(+c.xb||1);if(g!==1)TK_XBK.forEach(k=>{if(c[k]!=null)c[k]=Math.round(+c[k]*g*100)/100})}c.xb=TK_XB;return c};
const tkCfg=()=>Object.assign({},TK_CFG,tkCfgU(tkCurObj().cfg));
/* bản 287 (Nhân: hàng gacha phải chung mọi bể, mọi file save): cấu hình cửa hàng và hàng đã bán lấy chung ở bể số 1 / mọi bể */
/* bản 296 (Nhân): đổi lại hàng cửa hàng (gacha lại), mỗi lượt tốn tiền, lượt sau đắt hơn. Số lượt đã đổi của đợt lưu ở S.tank.rr {đợt: n}, chung mọi bể/save */
/* bản 297 (Nhân: khắt khe hơn): 200.000đ lượt đầu, mỗi lượt sau gấp đôi, đếm theo cả ngày (sang đợt mới trong ngày không rẻ lại) */
const TK_RRP=200000;const tkRRDay=()=>{const r=(tkRRoot()||{}).rr||{},d=dayKey();let n=0;for(const k in r)if(k===d||k.startsWith(d+' @'))n+=+r[k]||0;return n};const tkRRoot=()=>S.tank&&S.tank.fish?S.tank:tkCurObj();
const tkRR=key=>+(((tkRRoot()||{}).rr||{})[key])||0;/* bản 299 (Nhân chọn "Mỗi đợt mới"): giá về 200.000đ mỗi đợt hàng mới, trong đợt gấp đôi sau mỗi lần đổi */
const tkRRPrice=()=>TK_RRP*Math.pow(2,tkRR(tkShopSlot().key));
const tkShopCfg=()=>Object.assign({},TK_CFG,tkCfgU((S.tank&&S.tank.fish?S.tank:tkCurObj()).cfg));
// giá mở bể mới: một con số chung, lưu ở bể số 1
const tkTankPrice=()=>{const c=tkCfgU(S.tank&&S.tank.cfg);return c.tankp!=null?Math.max(0,+c.tankp||0):0};
// bản 122: mồi đang bơi là T.pf {mã:{k,t}}, mồi đã ăn là T.ate {mã:{k,t}}. Trước đây máy nào thấy cá ăn cũng tự trừ kho,
// hai máy cùng mở bể thì một con mồi bị trừ hai lần. Giờ trừ theo mã mồi, gộp hai máy chỉ tính một lần.
function tkAteN(T,k){let n=0;for(const id in T.ate||{})if(T.ate[id].k===k)n++;return n}
function tkPfMigrate(T){if(T.pf)return;const P=T.pin||{},pf={},st=(T.pmt||0).toString(36);TK_PK.forEach(k=>{const n=Math.min(+P[k]||0,30);for(let i=0;i<n;i++)pf['m'+k+i+'-'+st]={k,t:T.pmt||0}});T.pf=pf;T.pin={}}
function tkPfScoop(){const T=tank();tkPfMigrate(T);const now=Date.now(),ate=T.ate||{},ids=Object.keys(T.pf||{}).filter(id=>!ate[id]);if(!ids.length)return 0;
  const pf=Object.assign({},T.pf),x={},cut=now-30*864e5;for(const id in T.pfx||{})if(T.pfx[id]>cut)x[id]=T.pfx[id];let wn=0;ids.forEach(id=>{if(T.pf[id].w)wn++;delete pf[id];x[id]=now});
  T.pf=pf;T.pfx=x;T.pmt=T.mt=now;if(wn)tkAdd('earn','lw',wn/TK_WORMS);save();return ids.length}
// gợi ý ở bảng chọn mồi: gom cá sống trong bể theo loài, chia ăn được / miệng nhỏ quá / lớn quá nên chê
function tkFitPop(el){if(!el)return;requestAnimationFrame(()=>{const a=el.parentElement||el;const top=a.getBoundingClientRect().top;el.style.maxHeight=Math.max(220,top-24)+'px'})}
function tkPreyWho(T,k){const now=Date.now(),ok={},sm={},big={},nolk={};let n=0;Object.values(T.fish||{}).forEach(f=>{if(f.del||f.dead)return;n++;const nm=f.name||tkFname(f.sp,f.m)+(f.fry?L(' con',' fry'):'');const g=!tkMouthOK(f,k)?sm:tkPickyCm(f,k,now)?big:tkRefuse(f,k,now)?nolk:ok;const nm2=g===ok&&tkFits(f.sp,k)?nm+' ★':nm;g[nm2]=(g[nm2]||0)+1});if(!n)return '';
  const ls=o=>Object.entries(o).map(([a,c])=>c>1?a+' ×'+c:a).join(', ');
  const nOk=Object.keys(ok).length,nNo=[sm,big,nolk].reduce((a,o)=>a+Object.values(o).reduce((x,y)=>x+y,0),0);
  return `<span class="tkwho">${nOk?`<i class="ok">✓ ${esc(ls(ok))}</i>`:`<i class="no">${L('Chưa con nào ăn','None will eat')}</i>`}${nOk&&nNo?`<i class="mu">${L(`${nNo} con không ăn`,`${nNo} won't`)}</i>`:''}</span>`}
function tkPfList(T,k){return Object.keys(T.pf||{}).filter(id=>T.pf[id].k===k)}
function tkPinN(T,k){return T.pf?tkPfList(T,k).length:(+((T.pin||{})[k])||0)}
function tkPfAdd(k,w){const T=tank();tkPfMigrate(T);const now=Date.now(),fid=TK_DEV+now.toString(36)+Math.random().toString(36).slice(2,6);T.pf=Object.assign({},T.pf,{[fid]:w?{k,t:now,w:1}:{k,t:now}});T.pmt=T.mt=now;clearTimeout(tkPinAdd.t);tkPinAdd.t=setTimeout(save,800);return fid}
// mồi ăn quá 7 ngày thì gộp thành một dòng chi theo ngày (spent['ate-ngày']) cho dữ liệu khỏi phình
function tkAteFold(T){const cut=Math.floor(Date.now()/864e5)-7,ate=Object.assign({},T.ate),sp=Object.assign({},T.spent),add={};let ch=0;
  for(const id in ate){const x=ate[id],d=Math.floor((x.t||0)/864e5);if(d>=cut)continue;delete ate[id];ch=1;const key='ate-'+d;if(sp[key])continue;const a=add[key]=add[key]||{};a[x.k]=(a[x.k]||0)+1}
  if(!ch)return;Object.assign(sp,add);T.ate=ate;T.spent=sp}
// ghi một con mồi đã bị ăn; trả về false nếu mã này đã bị ăn (ở máy khác) để khỏi trừ hai lần
function tkAte(T,fid,k,t){if(!fid||(T.ate||{})[fid])return false;const pf=Object.assign({},T.pf);delete pf[fid];T.pf=pf;T.ate=Object.assign({},T.ate,{[fid]:{k,t:t||Date.now()}});T.pmt=T.mt=Date.now();tkAteFold(T);return true}
function tkSumRaw(T,k){let n=(T.gift||{})[k]||0;for(const d in T.rwd||{}){const r=T.rwd[d];if(r&&r.k===k&&!r.fish)n+=+r.n||0}for(const d in T.earn||{})n+=+(T.earn[d][k]||0);if(k==='c'){const bv=T.bigv||{},c0=tkCurObj().cfg,old=c0&&c0.bcoin!=null?tkCfgU(c0).bcoin/TK_XB/TK_XU:60;(T.big||[]).forEach(d=>{n+=bv[d]!=null?+bv[d]:old})}for(const d in T.spent||{})n-=+(T.spent[d][k]||0);if(T.ate&&TK_PREY[k])n-=tkAteN(T,k);return n}
// xu là ví chung của mọi bể: cộng số dư của từng bể (xu cũ của bể nào vẫn còn), từ nay mọi khoản thu chi xu ghi vào bể số 1
function tkWallet(k,sv){k=k||'c';const u=k==='c'?TK_XU:1;let n=0;if(sv&&sv!=='main')tkSvIds(sv).forEach(id=>{n+=tkSumRaw(S.tank2[id],k)});else{n=S.tank&&S.tank.fish?tkSumRaw(S.tank,k):0;for(const id in S.tank2||{}){const t=S.tank2[id];if(t&&t.fish&&!t.del&&tkSv(id)==='main')n+=tkSumRaw(t,k)}}return Math.max(0,Math.floor(n*u+1e-6))}
const tkSolos=()=>Object.values(S.tank2||{}).filter(t=>t&&t.fish&&!t.del&&t.solo);
function tkSum(T,k){if(T===S.tank)return tkWallet(k);const id=Object.keys(S.tank2||{}).find(i=>S.tank2[i]===T);return tkWallet(k,id?tkSv(id):'main')}
function tkAddTo(T,box,k,n){if(k==='c'){tkBook(T,box,n);n/=TK_XU}T[box]=Object.assign({},T[box]);const e=Object.assign({f:0,l:0,c:0},T[box][TK_DEV]);e[k]=Math.max(0,Math.round(((+e[k]||0)+n)*1e5)/1e5);T[box][TK_DEV]=e;T.mt=Date.now()}
function tkAdd(box,k,n){const C=tank(),v=tkSv();if(v!=='main')return tkAddTo(S.tank2[v],box,k,n);const T=S.tank&&S.tank.fish?S.tank:C;if(k==='c'){tkBook(T,box,n);n/=TK_XU}T[box]=Object.assign({},T[box]);const e=Object.assign({f:0,l:0,c:0},T[box][TK_DEV]);e[k]=Math.max(0,Math.round(((+e[k]||0)+n)*1e5)/1e5);T[box][TK_DEV]=e;T.mt=Date.now()}
// kiếm mồi, xu khi học. Trả về phần đã cộng để hoàn tác.
function tkEarn(parts){if(!TKCAT)return tkCat('hoc',()=>tkEarn(parts));tank();const out={};const M=S.tank&&S.tank.fish?S.tank:null;for(const k in parts){if(!parts[k])continue;if(M)tkAddTo(M,'earn',k,parts[k]);tkSolos().forEach(t=>tkAddTo(t,'earn',k,parts[k]));out[k]=parts[k]}if(tkSolos().length)S.tank2=Object.assign({},S.tank2);save();return out}
function tkUnearn(parts){if(!parts||!S.tank)return;if(!TKCAT)return tkCat('hocb',()=>tkUnearn(parts));for(const k in parts){if(S.tank.fish)tkAddTo(S.tank,'spent',k,parts[k]);tkSolos().forEach(t=>tkAddTo(t,'spent',k,parts[k]))}save()}
function tkBig(){const d=dayKey(),M=S.tank&&S.tank.fish?S.tank:tank();if((M.big||[]).includes(d))return false;[M,...tkSolos()].forEach(T=>{if(!(T.big||[]).includes(d)){T.big=(T.big||[]).concat(d).slice(-400);T.bigv=Object.assign({},T.bigv,{[d]:tkCfg().bcoin/TK_XU});T.mt=Date.now();tkCat('big',()=>tkBook(T,'earn',tkCfg().bcoin))}});save();return true}
/* bản 266 (Nhân xin): xong hết thẻ trong ngày thì mở 1 hộp quà ngẫu nhiên, tỉ lệ hạng như cửa hàng.
   Quà gieo theo ngày (tkRng) nên hai máy ra cùng một món; ghi ở M.rwd[ngày], gộp theo ngày. Tiền/mồi/thuốc cộng vào ví qua tkSumRaw. */
const TK_GIFTW=[50,34,12.5,3.5];
function tkGiftRoll(d){const r=tkRng('kotsu-gift|'+d);let x=r()*100,t=0;while(t<3&&x>=TK_GIFTW[t]){x-=TK_GIFTW[t];t++}const y=r(),z=r(),w=r();
  const coin=(a,b)=>({t,k:'c',n:Math.round((a+(b-a)*z)/1000)*1000/TK_XU});
  const fish=ts=>{const pool=[];tkSpLive().forEach(sp=>Object.keys(TK_MORPH).forEach(m=>{if(ts.includes(tkTier(sp,m)))pool.push({sp,m})}));if(!pool.length)return coin(100000,200000);const o=pool[Math.floor(z*pool.length)];const sp=TK_SP[o.sp]||TK_SP.piranha,g=.05+.15*w;return {t,fish:1,sp:o.sp,m:o.m,eat:Math.round(-sp.grow*TK_GROWK*Math.log(1-g)*100)/100}};
  if(t===0){if(y<.6)return coin(20000,40000);const k=['l','lg','lc','lw'][Math.floor(z*4)];return {t,k,n:Math.max(1,Math.round(30000/TK_UNIT[k]))}}
  if(t===1){if(y<.4)return coin(60000,120000);if(y<.7){const k=['mich','mfung','mrot','vit'][Math.floor(z*4)];return {t,k,n:2}}return fish([0])}
  if(t===2)return y<.5?fish([1]):coin(200000,350000);
  return y<.5?fish([2,3]):coin(800000,1200000)}
/* bản 300 (Nhân: học xong nhận cá mà không thấy cá đâu): cá quà trước luôn vào S.tank (Bể số 1 của File save 1), kể cả khi bể đó đã bị xóa (ẩn).
   Giờ cá vào bể đang xem nếu thuộc File save 1, không thì bể đầu tiên còn chỗ; cá quà lỡ rơi vào bể đã xóa được chuyển ra */
function tkGiftHome(f){const ids=tkSvIds('main');if(!ids.length)return null;const ok=id=>{const T=tkObj(id);return T&&tkLiveN(T)<TK_MAXN&&tkO2Load(T)+tkLoad(f)<=tkCap(T)*.9};
  const order=[...(ids.includes(TKCUR)?[TKCUR]:[]),...ids.filter(x=>x!==TKCUR)];return order.find(ok)||null}
function tkGiftRescue(){const M=S.tank;if(!M||!M.fish||!M.hide)return false;const now=Date.now();let ch=false;
  Object.entries(M.fish).forEach(([id,f])=>{if(id[0]!=='g'||f.del||f.dead)return;const to=tkGiftHome(f);if(!to||to==='main')return;const D=tkObj(to);
    D.fish=Object.assign({},D.fish,{[id]:Object.assign({},f,{mt:now})});D.mt=now;M.fish=Object.assign({},M.fish,{[id]:Object.assign({},f,{del:1,moved:to,mt:now})});ch=true});
  if(ch){M.mt=now;S.tank2=Object.assign({},S.tank2);save();if(TKV)setTimeout(()=>TKV.sync())}return ch}
function tkGift(){const d=dayKey(),M=S.tank&&S.tank.fish?S.tank:tank();if((M.rwd||{})[d])return null;const g=Object.assign(tkGiftRoll(d),{at:Date.now()}),now=Date.now();
  if(g.fish){tkHoldAdd(M,{sp:g.sp,m:g.m,name:'',born:now,eat:g.eat,fat:.7,bel:.8,fa:now},'g'+(Date.parse(d)||0).toString(36));g.hold=1}
  if(g.k==='c')tkCat('qua',()=>tkBook(M,'earn',g.n*TK_XU));
  M.rwd=Object.assign({},M.rwd,{[d]:g});M.mt=now;
  /* bản 284: file save riêng cũng nhận cùng hộp quà (trước chỉ File save 1 nhận) */
  tkSolos().forEach(R=>{if((R.rwd||{})[d])return;const x=Object.assign(tkGiftRoll(d),{at:now});if(x.fish){tkHoldAdd(R,{sp:x.sp,m:x.m,name:'',born:now,eat:x.eat,fat:.7,bel:.8,fa:now},'g'+(Date.parse(d)||0).toString(36));x.hold=1}
    if(x.k==='c')tkCat('qua',()=>tkBook(R,'earn',x.n*TK_XU));R.rwd=Object.assign({},R.rwd,{[d]:x});R.mt=now});if(tkSolos().length)S.tank2=Object.assign({},S.tank2);
  save();return g}
function tkGiftTxt(g){if(g.fish&&g.hold)return tkFname(g.sp,g.m)+L(' (đang chờ trong Kho, vào bể cá để thả)',' (waiting in Storage)');if(g.fish)return tkFname(g.sp,g.m)+(g.to&&tkValid(g.to)?L(` (đã thả vào ${tkName(g.to)})`,` (added to ${tkName(g.to)})`):L(' (đã thả vào bể)',' (added to the tank)'));if(g.k==='c')return XU(g.n*TK_XU)+'đ'+(g.full?L(` (bể hết chỗ nên đổi ${tkFname(g.sp,g.m)} ra tiền)`,` (tank full, ${tkFname(g.sp,g.m)} paid as coins)`):'');
  const P=TK_PREY[g.k],D=TK_MED[g.k];return P?`${g.n} ${tkUnit(g.k)} ${P.n[0].toLowerCase()}`:D?`${g.n} ${L('lọ','x')} ${D.n[0].toLowerCase()}`:''}
// độ no hiện tại (đã trừ phần tiêu hóa theo thời gian)
const TK_DIG=1; // số ngày để tiêu hết một bụng no
// nước bể: bẩn dần theo lượng cá, mồi thừa tan ra, mỗi lần cho ăn. Bẩn thì cá chậm lớn, gầy nhanh hơn. Thay nước tốn ít xu.
// máy lọc: mỗi cấp làm nước bẩn chậm hơn; nâng cấp dần
/* bản 283 (Nhân chọn cả 3): lọc có trần độ bẩn (cap), giảm bệnh (sick), lọc thác/thùng thêm oxy (TK_FLO2) */
const TK_FILTER0=[{k:1,cap:1,sick:0,n:['Không có lọc','No filter']},{k:.6,cap:.5,sick:.25,n:['Lọc vi sinh hồ','Pond bio filter'],pr:600,d:['Nước bẩn chậm hơn 40%, không bao giờ đục quá 50%. Cá ít bệnh hơn 25%.','40% slower dirt, never above 50%. 25% less disease.']},{k:.35,cap:.35,sick:.45,n:['Lọc thác hồ lớn','Pond waterfall filter'],pr:1800,d:['Nước bẩn chậm hơn 65%, không bao giờ đục quá 35%. Cá ít bệnh hơn 45%. Thác nước thêm oxy cho 30 kg cá.','65% slower, never above 35%. 45% less disease. Adds oxygen for 30 kg of fish.']},{k:.18,cap:.2,sick:.65,n:['Lọc thùng áp lực','Pressure canister filter'],pr:5200,d:['Nước bẩn chậm hơn 80%, gần như luôn trong (tối đa 20%). Cá ít bệnh hơn 65%. Bơm thêm oxy cho 60 kg cá.','80% slower, never above 20%. 65% less disease. Adds oxygen for 60 kg of fish.']}];
const TK_FILTER=TK_FILTER0.map(x=>x.pr?Object.assign({},x,{pr:x.pr*TK_XU}):x);
const TK_DIRT10=.1;
function tkWater(now){const T=tkCurObj(),w=T.water||{d:0,at:Date.now()};now=now||Date.now();let r=0,kg=0;Object.values(T.fish||{}).forEach(f=>{if(!f.del&&!f.dead)kg+=tkKg(f);else if(f.dead&&!f.del)r+=.15});
  /* bản 277 (Nhân chọn): bẩn theo tổng cân nặng cá trong hồ 22,5 m³: 10 kg không lọc ~10 ngày game mới bẩn hẳn, tăng chậm hơn tuyến tính để cá khổng lồ vẫn nuôi được */
  r+=TK_DIRT10*Math.pow(kg/10,.7);
  TK_PK.forEach(k=>r+=tkPinN(T,k)*(k==='lw'?.003:.004)); /* bản 251: trùn chỉ thừa chết nhanh, làm bẩn nước gấp 3 trước. Bản 276: dòng lọc trước đây dính vào chú thích nên lọc không có tác dụng */
  r*=(TK_FILTER[T.filter|0]||TK_FILTER[0]).k;
  return Math.min((TK_FILTER[T.filter|0]||TK_FILTER[0]).cap||1,(w.d||0)+r*Math.max(0,now-(w.at||now))/tkD())}
function tkDirt(x){const T=tank(),now=Date.now();T.water={d:Math.max(0,Math.min(1,tkWater(now)+x)),at:now};T.mt=now}
const tkWaterCost=()=>{const T=tank();return (5+Object.values(T.fish).filter(f=>!f.del&&!f.dead).length*2)*TK_XU};
const tkWaterLbl=d=>d<.25?L('Nước trong','Clear water'):d<.5?L('Nước hơi đục','A bit cloudy'):d<.8?L('Nước đục, nên thay','Cloudy, change it soon'):L('Nước rất bẩn, cá đang khổ','Very dirty, the fish suffer');
const tkDown=f=>tkGs()*(1+tkWater()*.8*tkDirtK(f.sp))*(f.sick?1.8:1)*tkO2Mul(f)/((TK_SP[f.sp]||TK_SP.piranha).starve*(+tkCfg().hard||1)),tkUp=f=>tkDown(f)*2.5/(1+tkWater()*.8*tkDirtK(f.sp))/tkO2Mul(f);
let TKGS_OVR=0;const tkGs=()=>TKGS_OVR||Math.max(.25,Math.min(50,+tkCfg().gs||1));const tkDig=()=>TK_DIG/tkGs();const tkD=()=>864e5/tkGs();
function tkGDay(){const g=tkGs();if(g<=1)return dayKey();const st=dayEnd()-864e5,len=864e5/g;return dayKey()+' @'+Math.min(Math.ceil(g)-1,Math.floor((Date.now()-st)/len))}
// đổi tốc độ (hoặc lần đầu có tốc độ) thì chốt độ no / độ béo của từng con theo tốc độ cũ, để khỏi tính ngược thời gian đã qua
function tkGsSync(){const T=tank(),c=T.cfg||{},g=tkGs(),old=+c.gsA||1;if(old===g)return;const now=Date.now();TKGS_OVR=old;
  try{T.water={d:tkWater(now),at:now};const k=old/g,past=t=>t&&t<now?Math.round(now-(now-t)*k):t,fut=t=>t&&t>now?Math.round(now+(t-now)*k):t;
    Object.values(T.fish||{}).forEach(f=>{if(f.del||f.dead)return;const v=Math.max(0,tkFat(f,now)),b=tkBel(f,now);f.fat=v;f.bel=b;f.fa=now;f.mt=now;
      if(f.sick)f.sick=Object.assign({},f.sick,{at:past(f.sick.at)});f.hurt=past(f.hurt);f.gro=past(f.gro);f.born=past(f.born);f.vit=fut(f.vit);f.colU=fut(f.colU);f.groUntil=fut(f.groUntil);
      for(const q in f)if(f[q]===undefined)delete f[q]});
    if(T.lastBreed){const lb={};for(const q in T.lastBreed)lb[q]=past(T.lastBreed[q]);T.lastBreed=lb}
    if(T.feeder&&T.feeder.last)T.feeder=Object.assign({},T.feeder,{last:past(T.feeder.last)});}finally{TKGS_OVR=0}
  T.fish=Object.assign({},T.fish);T.cfg=Object.assign({},c,{gsA:g});T.cmt=now;T.mt=now;save()}
function tkBel(f,now){if(f.dead)return 0;return Math.max(0,(f.bel||0)-((now||Date.now())-(f.fa||0))/(tkDig()*864e5))}
function tkFat(f,now){if(f.dead)return 0;now=now||Date.now();const fa=f.fa||now,te=fa+(f.bel||0)*tkDig()*864e5;
  const d1=Math.max(0,Math.min(now,te)-fa)/864e5,f1=Math.min(1,(f.fat||0)+d1*tkUp(f)*Math.min(1,(f.bel||0)*2));const d2=Math.max(0,now-Math.max(te,fa))/864e5;return f1-d2*tkDown(f)}
function tkDeathAt(f){const fa=f.fa||Date.now(),te=fa+(f.bel||0)*tkDig()*864e5,f1=tkFat(f,te);return te+Math.max(0,f1)/tkDown(f)*864e5}
function tkSize(f){const sp=TK_SP[f.sp]||TK_SP.piranha;const lo=f.fry?sp.min*.4:sp.min;return lo+(sp.max-lo)*(1-Math.exp(-(f.eat||0)/(sp.grow*TK_GROWK)))}
// bản 241: cá con còn bao lâu nữa lớn bằng cỡ bán ở cửa hàng, nếu ngày nào cũng cho ăn no (bụng no ~1 lần mỗi ngày game)
function tkFryEta(f){const sp=TK_SP[f.sp]||TK_SP.piranha;if(!f.fry||tkSize(f)>=sp.min)return null;const G=sp.grow*TK_GROWK,lo=sp.min*.4,need=-G*Math.log(1-(sp.min-lo)/(sp.max-lo));
  let e=f.eat||0,d=0;while(e<need&&d<400){const sz=lo+(sp.max-lo)*(1-Math.exp(-e/G));e+=sp.cap*Math.max(.12,Math.pow(sz/sp.min,2));d++}
  const lw=TK_PREY.lw.val;return {days:d,ms:d*tkD(),food:Math.max(1,Math.ceil((need-(f.eat||0))/lw))}}
const tkGrowP=f=>{const sp=TK_SP[f.sp]||TK_SP.piranha;return Math.max(0,Math.min(1,(tkSize(f)-sp.min)/(sp.max-sp.min)))};
// cá đói lâu (gầy, bụng rỗng) mà có con khác loài nhỏ hơn nhiều thì ăn thịt nó
function tkCannibal(){const T=tank(),now=Date.now(),day=tkGDay();const live=Object.entries(T.fish).filter(([,f])=>!f.del&&!f.dead);const out=[];T.cannDay=T.cannDay||{};
  live.forEach(([id,f])=>{if(f.del||f.fry&&tkSize(f)<(TK_SP[f.sp]||TK_SP.piranha).min)return;const starving=tkFat(f,now)<.35&&tkBel(f,now)<=0;let lim=.45;
    // cá lớn (≥ TK_BIG cm) chê mồi vặt nên hễ đói (bụng dưới nửa) là săn cá nhỏ hơn 45% thân mình, không giới hạn mỗi ngày
    const Lf=tkFishCm(f),big=Lf>=TK_BIG;
    if(!starving){if(big&&tkBel(f,now)<.5)lim=.45;else{if(tkBel(f,now)>=.8||T.cannDay[id]===day)return;T.cannDay[id]=day;if(tkRng('kotsu-snack|'+id+'|'+day)()>.3)return;lim=.3}}
    // bản 213: no theo cỡ mồi: khối lượng tỉ lệ lập phương chiều dài, mồi bằng 45% thân thì no hẳn, mồi càng nhỏ phải ăn càng nhiều con
    const pool=live.filter(([j,g])=>j!==id&&!g.del&&(g.sp!==f.sp||tkHab(f.sp).cann)&&tkFishCm(g)<Lf*lim).sort((a,b)=>tkFishCm(b[1])-tkFishCm(a[1]));
    let n=0;for(const [,g] of pool){if(g.del)continue;const gain=Math.min(1,Math.pow(tkFishCm(g)/Lf,3)/.09),b0=tkBel(f,now);
      g.del=1;g.eaten=id;g.mt=now;f.fat=Math.min(1,Math.max(0,tkFat(f,now))+.3*gain);f.bel=Math.min(1,b0+gain);f.fa=now;f.eat=(f.eat||0)+8*gain;f.mt=now;out.push([f,g,starving,big]);n++;if(f.bel>=.85||n>=12)break}});
  for(const k in T.cannDay)if(!T.fish[k]||T.fish[k].del)delete T.cannDay[k];
  if(out.length){T.fish=Object.assign({},T.fish);T.mt=now;save();out.forEach(([f,g,st,bg])=>tkNote(bg&&!st?L(`${f.name||tkFname(f.sp,f.m)} đói nên săn ${g.name||tkFname(g.sp,g.m)}`,`${f.name||tkFname(f.sp,f.m)} got hungry and hunted ${g.name||tkFname(g.sp,g.m)}`):st?L(`${f.name||tkFname(f.sp,f.m)} đói quá nên đã ăn thịt ${g.name||tkFname(g.sp,g.m)}`,`${f.name||tkFname(f.sp,f.m)} was starving and ate ${g.name||tkFname(g.sp,g.m)}`):L(`${f.name||tkFname(f.sp,f.m)} đã đớp gọn ${g.name||tkFname(g.sp,g.m)} vì vừa miệng`,`${f.name||tkFname(f.sp,f.m)} swallowed ${g.name||tkFname(g.sp,g.m)}`),'bite',L(`${g.name||tkFname(g.sp,g.m)} đã chết`,`${g.name||tkFname(g.sp,g.m)} died`)))}return out.length}
// đánh nhau: loài hung hăng, cỡ ngang nhau (0,6–1,6 lần) mỗi ngày có thể cắn nhau; con thua bị thương, gầy đi, mất giá 3 ngày, dễ bệnh; yếu quá thì chết
function tkFightTick(){const T=tank(),now=Date.now(),day=tkGDay();if(T.fightDay===day)return;T.fightDay=day;const live=Object.entries(T.fish).filter(([,f])=>!f.del&&!f.dead&&!(f.fry&&tkSize(f)<(TK_SP[f.sp]||TK_SP.piranha).min));
  const len=f=>(TK_SP[f.sp]||TK_SP.piranha).len*tkSize(f);const r=tkRng('kotsu-fight|'+day+'|'+live.length);const msg=[];let n=0;
  for(let i=0;i<live.length&&n<2;i++)for(let j=i+1;j<live.length&&n<2;j++){const [ia,a]=live[i],[ib,b]=live[j];const ra=len(a)/len(b);if(ra<.6||ra>1.6)continue;
    const ag=Math.max(tkHab(a.sp).agg,tkHab(b.sp).agg);if(a.sp===b.sp&&!tkHab(a.sp).terr&&!tkHab(a.sp).cann)continue;if(r()>ag*.25)continue;n++;
    const pa=len(a)*(.6+tkHab(a.sp).agg)*(.5+Math.max(0,tkFat(a,now))),pb=len(b)*(.6+tkHab(b.sp).agg)*(.5+Math.max(0,tkFat(b,now)));const lose=r()<pa/(pa+pb)?b:a,win=lose===a?b:a;
    tkPin(lose,now);lose.fat=Math.max(0,lose.fat-.12);lose.hurt=now;lose.mt=now;if(lose.fat<=.02){lose.dead=now;lose.dcause='fight'}
    msg.push([lose.dead?L(`${win.name||tkFname(win.sp,win.m)} đánh chết ${lose.name||tkFname(lose.sp,lose.m)}`,`${win.name||tkFname(win.sp,win.m)} killed ${lose.name||tkFname(lose.sp,lose.m)} in a fight`):L(`${win.name||tkFname(win.sp,win.m)} cắn nhau với ${lose.name||tkFname(lose.sp,lose.m)}, ${lose.name||tkFname(lose.sp,lose.m)} bị thương`,`${win.name||tkFname(win.sp,win.m)} fought ${lose.name||tkFname(lose.sp,lose.m)}, which got hurt`),lose.dead?L(`${lose.name||tkFname(lose.sp,lose.m)} đã chết`,`${lose.name||tkFname(lose.sp,lose.m)} died`):L(`${lose.name||tkFname(lose.sp,lose.m)} bị thương`,`${lose.name||tkFname(lose.sp,lose.m)} got hurt`)])}
  T.fish=Object.assign({},T.fish);T.mt=now;save();msg.forEach(([m,s])=>tkNote(m,'bite',s))}
// máy cho ăn tự động: mỗi ngày tự thả mồi sống trong kho cho con nào bụng còn dưới nửa, kể cả lúc không mở app
// nhớ giờ cho ăn: giờ nào anh cho ăn từ 3 ngày khác nhau trở lên thì tới giờ đó cá ra chỗ hay thả mồi chờ sẵn
function tkFeedNote(xr){const T=tank(),h=new Date().getHours(),day=dayKey();T.feedH=T.feedH||Array(24).fill(0);T.feedD=T.feedD||{};if(T.feedD[h]!==day){T.feedD[h]=day;T.feedH=T.feedH.map((v,i)=>i===h?Math.min(10,v+1):v)}if(xr!=null)T.feedX=Math.round(((T.feedX??.5)*.8+xr*.2)*1000)/1000}
function tkFeedHab(){const T=tkCurObj(),H=T.feedH;if(!H)return 0;const h=new Date().getHours();const c=H[h]+.5*((H[(h+23)%24]||0)+(H[(h+1)%24]||0));return c>=3?(T.feedX??.5):0}
/* bản 278: thùng nuôi mồi kiểm mỗi 1/4 ngày game (trước 1 ngày), cá bụng dưới nửa được xả tới no; chạy cho mọi bể có thùng, không chỉ bể đang xem; cá bột tính bụng theo cỡ như khi tự ăn */
/* bản 279 (Nhân muốn tự chỉnh): lo = bụng dưới mức này thì xả, hi = xả tới, n = số lần kiểm mỗi ngày game, off = mồi không dùng, fry 0 mọi cá / 1 chỉ cá lớn / 2 chỉ cá bột */
const TK_FDDEF={lo:.5,hi:1,n:4,off:[],fry:0};
const tkFdCfg=F=>Object.assign({},TK_FDDEF,(F||{}).c||{});
function tkFdSet(p){const T=tank(),F=Object.assign({},T.feeder),now=Date.now();F.c=Object.assign(tkFdCfg(F),p,{mt:now});if(F.c.hi<=F.c.lo)F.c.hi=Math.min(1,F.c.lo+.25);T.feeder=F;T.mt=now;save();tkPanel()}
function tkFeederTick(){const ids=typeof tkSaveIds==='function'?tkSaveIds():[TKCUR];ids.forEach(id=>{try{tkWith(id,tkFeederOne)}catch(e){}})}
function tkFeederOne(){const T=tank(),F=T.feeder;if(!F||!F.own||!F.on)return;const now=Date.now();if(!F.last){F.last=now;T.mt=now;save();return}const FC=tkFdCfg(F),D=tkD()/FC.n,steps=Math.floor((now-F.last)/D);if(steps<1)return;let used=0;
  for(let k=Math.max(1,steps-120);k<=steps;k++){const t=F.last+k*D;for(const id in T.fish){const f=T.fish[id];if(f.del||f.dead||(f.fa||0)>t||tkFat(f,t)<=0)continue;const sp=TK_SP[f.sp]||TK_SP.piranha;const b=tkBel(f,t);if(b>=FC.lo||(FC.fry===1&&!f.fry)||(FC.fry===2&&f.fry))continue;
    const sz=tkSize(f),cap=f.fry&&sz<sp.min?sp.cap*Math.max(.12,Math.pow(sz/sp.min,2)):sp.cap;
    let need=(FC.hi-b)*cap,got=0,j=0;for(const q of ['l','lw','lg','lc','lt','lp','lr','lf'].filter(q=>!FC.off.includes(q)).sort((x,y)=>tkFits(f.sp,y)-tkFits(f.sp,x))){if(!tkMouthOK(f,q)||tkPicky(f,q,t))continue;while(need>0&&tkSum(T,q)>0){const sw=q==='lw'?null:Object.keys(T.pf||{}).sort().find(x=>T.pf[x].k===q&&!T.pf[x].w&&!(T.ate||{})[x]); /* bản 284: dùng con đang bơi trước */tkAte(T,sw||('fd-'+id+'-'+Math.floor(t/6e4)+'-'+(j++)),q,now);used++;const v=TK_PREY[q].val*(tkDiet(f.sp,q)===2?1.25:1);got+=v;need-=v}}if(!got)continue;
    f.fat=Math.max(0,tkFat(f,t));f.bel=Math.min(1,b+got/cap);f.fa=t;f.eat=(f.eat||0)+got*.8;f.mt=now}}
  F.last=F.last+steps*D;T.feeder=Object.assign({},F);T.fish=Object.assign({},T.fish);T.mt=now;save();/* bản 288 (Nhân): bỏ thông báo thùng nuôi mồi xả mồi */}
const TK_FEEDER=480*TK_XU;
// cảnh báo trước khi mua: cá trong bể có thể ăn con mới, con mới lớn lên có thể ăn cá khác, hay đánh nhau
function tkRisk(spk){const T=tank(),now=Date.now(),sp=TK_SP[spk],nl=sp.len*sp.min,nmax=sp.len*sp.max,h=tkHab(spk),out=[];const live=Object.values(T.fish).filter(f=>!f.del&&!f.dead);
  const eat=[],prey=[],fight=[];live.forEach(f=>{const s2=TK_SP[f.sp]||TK_SP.piranha,l=s2.len*tkSize(f),nm=f.name||tkFname(f.sp,f.m);if(f.sp!==spk||tkHab(f.sp).cann){if(nl<l*.45)eat.push(nm);if(l<nmax*.45)prey.push(nm)}
    const ra=nl/l;if(ra>=.6&&ra<=1.6&&Math.max(h.agg,tkHab(f.sp).agg)>=.6)fight.push(nm)});
  if(eat.length)out.push(L(`Dễ bị ${eat.slice(0,2).join(', ')} ăn thịt`,`May be eaten by ${eat.slice(0,2).join(', ')}`));if(prey.length)out.push(L(`Lớn lên có thể ăn ${prey.slice(0,2).join(', ')}`,`May eat ${prey.slice(0,2).join(', ')} when grown`));
  if(fight.length)out.push(L(`Hay đánh nhau với ${fight.slice(0,2).join(', ')}`,`Likely to fight ${fight.slice(0,2).join(', ')}`));return out}
const tkRiskHTML=spk=>{const r=tkRisk(spk);return r.length?`<div class="tkchips">${r.map(t=>tkChip('bite',t,'warn')).join('')}</div>`:''};
// đẻ: hai con cùng loài đã lớn (≥80%) và mập khỏe (≥0.6) thì cứ ít nhất 5 ngày có thể đẻ 1-2 cá con. Cá con thường giống màu bố mẹ, đôi khi ra màu khác, có khi hiếm.
function tkBreed(){const T=tank(),now=Date.now(),day=tkGDay();const live=Object.entries(T.fish).filter(([,f])=>!f.del&&!f.dead);const CAP=tkCap(T);if(tkO2Load(T)>CAP*.9||live.length>=TK_MAXN)return 0;
  const by={};live.forEach(([id,f])=>{const sp=TK_SP[f.sp]||TK_SP.piranha;if((tkSize(f)-sp.min)/(sp.max-sp.min)>=.8&&tkFat(f,now)>=.6)(by[f.sp]=by[f.sp]||[]).push(f)});
  let n=0;T.lastBreed=Object.assign({},T.lastBreed);
  for(const sp in by){if(by[sp].length<2)continue;if(now-(T.lastBreed[sp]||0)<5*tkD())continue;const r=tkRng('kotsu-breed|'+sp+'|'+day);if(r()>=.5)continue;
    const [b0,b1]=tkBrood(sp);const kids=b0+Math.floor(r()*(b1-b0+1));
    {const eid='e'+sp+'-'+tkSoldT(day).toString(36); // cùng id trên mọi máy
     if(!(T.eggs||{})[eid]){const pa=by[sp].slice().sort((a,b)=>(a.born||0)-(b.born||0)),i0=Math.floor(r()*pa.length);let i1=Math.floor(r()*(pa.length-1));if(i1>=i0)i1++;T.eggs=Object.assign({},T.eggs,{[eid]:{sp,n:kids,pm:[pa[i0].m||'base',pa[i1].m||'base'],lay:now,hatch:now+tkEggD(sp)*tkD(),x:.15+r()*.7,mt:now}});n++;
      tkNote(L(`Cá đẻ! Một ổ ${kids} trứng ${tkFname(sp,'base').toLowerCase()}, khoảng ${tkGDur(tkEggD(sp))} nữa nở`,`Spawned: ${kids} ${tkFname(sp,'base')} eggs`),'egg',L(`${tkFname(sp,'base')} đẻ trứng`,`${tkFname(sp,'base')} spawned`))}
     T.lastBreed[sp]=now;continue}
    const n0=n;for(let k=0;k<kids&&live.length+n<TK_MAXN;k++){const par=by[sp][Math.floor(r()*2)];let m=par.m||'base';
      if(r()>=.7){const W=[60,28,10,2];let x=r()*100,t=0;while(t<3&&x>=W[t]){x-=W[t];t++}const ms=Object.keys(TK_MORPH).filter(q=>TK_MORPH[q].t===t);m=ms[Math.floor(r()*ms.length)]||m}
      const id='b'+sp+'-'+tkSoldT(day).toString(36)+'-'+k; // cùng id trên mọi máy nên đồng bộ không bị đẻ đôi
      T.fish=Object.assign({},T.fish,{[id]:{sp,m,name:'',born:now,eat:0,fat:.6,bel:.5,fa:now,mt:now,fry:1}});n++}
    if(n>n0)tkNote(L(`Cá đẻ! ${n-n0} ${tkFname(sp,'base').toLowerCase()} bột vừa nở`,`${n-n0} ${tkFname(sp,'base')} fry hatched`),'egg',L(`${tkFname(sp,'base')} đẻ con`,`${tkFname(sp,'base')} bred`));
    T.lastBreed[sp]=now}
  if(n){T.mt=now;save()}return n}
// bản 260 (Nhân báo): trứng nở trước đây luôn ra màu thường. Giờ cá con theo màu bố hoặc mẹ (70%), 30% đột biến như đẻ con.
// Trứng cũ không ghi bố mẹ thì lấy màu các con trưởng thành cùng loài trong bể.
function tkEggPM(T,e){if(Array.isArray(e.pm)&&e.pm.length)return e.pm;const ms=Object.entries(T.fish||{}).filter(([id,f])=>f&&!f.del&&!f.dead&&!f.fry&&f.sp===e.sp).map(([,f])=>f.m||'base');return ms.length?ms:['base']}
// sửa cá đã nở từ trứng ở bản cũ (id h..., màu thường): gieo lại màu theo cá trưởng thành cùng loài, một lần, cùng kết quả trên mọi máy
function tkFixHatched(T){if(!T||!T.fish||T.mfix260)return;const now=Date.now();let ch=0;const fs=Object.assign({},T.fish);
  for(const id in fs){const f=fs[id];if(!f||f.del||f.dead||id[0]!=='h'||(f.m&&f.m!=='base'))continue;const ms=Object.entries(fs).filter(([j,p])=>j[0]!=='h'&&p&&!p.del&&!p.dead&&!p.fry&&p.sp===f.sp).map(([,p])=>p.m||'base');if(!ms.some(x=>x!=='base'))continue;
    const r=tkRng('kotsu-mfix|'+id);if(r()>=.7)continue;const m=ms[Math.floor(r()*ms.length)];if(m!=='base'){fs[id]=Object.assign({},f,{m,mt:now});ch=1}}
  T.mfix260=1;if(ch)T.fish=fs;T.mt=now;return ch}
function tkHatch(){const T=tank(),now=Date.now(),day=tkGDay();let ch=0;if(tkFixHatched(T)){ch=1;save()}if(tkLampFix(T)){ch=1;save()}if(TKCUR!=='main')tkGiftRescue();const E=tkEggs(T);if(!E.length)return ch;
  const live=Object.entries(T.fish).filter(([,f])=>!f.del&&!f.dead);
  E.forEach(([eid,e])=>{
    // trứng loài không canh con: cá lớn đang đói trong bể ăn bớt mỗi ngày game
    const gd=TK_GUARD[e.sp]||0;const guarded=gd&&live.some(([,p])=>p.sp===e.sp&&!p.fry&&tkFat(p,now)>=.4);
    if(!guarded&&e.eday!==day){const eaters=live.filter(([,p])=>!p.fry&&tkBel(p,now)<.5).length;
      if(eaters){const r=tkRng('kotsu-egg|'+eid+'|'+day);const lost=Math.min(e.n,Math.round(e.n*Math.min(.6,.12*eaters)*(.5+r())));if(lost){e.n-=lost;tkNote(L(`Cá khác ăn mất ${lost} trứng ${tkFname(e.sp,'base').toLowerCase()}. Chuyển ổ trứng sang bể riêng để giữ`,`Other fish ate ${lost} eggs`),'egg',L(`Trứng ${tkFname(e.sp,'base')} bị hao`,`${tkFname(e.sp,'base')} eggs lost`))}}
      e.eday=day;e.mt=now;ch=1}
    if(e.n<=0){e.del=1;e.mt=now;ch=1;return}
    if(now<e.hatch)return;
    // nở: thiếu oxy hay nước bẩn thì nở ít hơn
    const bad=(tkLowO2(T)&&!tkHab(e.sp).air?.3:0)+(tkWater()>.6?.3:0);const r=tkRng('kotsu-hatch|'+eid);
    const k=Math.min(Math.round(e.n*(1-bad)),TK_MAXN-tkLiveN(T));const add={};
    const pm=tkEggPM(T,e);
    for(let i=0;i<k;i++){let m=pm[Math.floor(r()*pm.length)]||'base';if(r()>=.7){const W=[60,28,10,2];let x=r()*100,t=0;while(t<3&&x>=W[t]){x-=W[t];t++}const ms=Object.keys(TK_MORPH).filter(q=>TK_MORPH[q].t===t);m=ms[Math.floor(r()*ms.length)]||m}
      add['h'+eid.slice(1)+'-'+i]={sp:e.sp,m,name:'',born:e.hatch,eat:0,fat:.6,bel:.5,fa:now,mt:now,fry:1}}
    T.fish=Object.assign({},T.fish,add);e.del=1;e.mt=now;ch=1;
    tkNote(k?L(`${k} ${tkFname(e.sp,'base').toLowerCase()} bột vừa nở${k<e.n?` (${e.n-k} trứng hỏng vì ${tkLiveN(T)>=TK_MAXN?'bể hết chỗ':'nước bẩn hoặc thiếu oxy'})`:''}`,`${k} fry hatched`):L(`Ổ trứng ${tkFname(e.sp,'base').toLowerCase()} hỏng hết`,`The eggs failed`),'egg',k?L(`Trứng ${tkFname(e.sp,'base')} đã nở`,`${tkFname(e.sp,'base')} eggs hatched`):L(`Trứng ${tkFname(e.sp,'base')} hỏng`,`${tkFname(e.sp,'base')} eggs failed`))});
  if(ch){T.eggs=Object.assign({},T.eggs);T.mt=now;save()}return ch}
/* bản 291 (Nhân): chuyển ổ trứng sang bể khác mà có nguy hiểm thì phải cảnh báo trước */
function tkEggRisk(e,to){const D=tkObj(to);if(!D||!D.fish)return [];const now=Date.now(),out=[];
  tkWith(to,()=>{const live=Object.values(D.fish).filter(f=>!f.del&&!f.dead),nm=f=>f.name||tkFname(f.sp,f.m);
    const gd=TK_GUARD[e.sp]||0,guarded=gd&&live.some(p=>p.sp===e.sp&&!p.fry&&tkFat(p,now)>=.4);
    const ad=live.filter(p=>!p.fry);if(!guarded&&ad.length)out.push(L(`${ad.slice(0,2).map(nm).join(', ')}${ad.length>2?` và ${ad.length-2} con khác`:''} sẽ ăn trứng khi đói`,`${ad.slice(0,2).map(nm).join(', ')} will eat eggs when hungry`));
    const sp=TK_SP[e.sp]||TK_SP.piranha,fl=sp.len*sp.min*.5,big=live.filter(p=>(TK_SP[p.sp]||TK_SP.piranha).len*tkSize(p)*.45>fl&&(p.sp!==e.sp||tkHab(p.sp).cann));
    if(big.length)out.push(L(`Cá bột nở ra dễ bị ${big.slice(0,2).map(nm).join(', ')} ăn thịt`,`Fry may be eaten by ${big.slice(0,2).map(nm).join(', ')}`));
    if(tkLowO2(D)&&!tkHab(e.sp).air)out.push(L('Bể thiếu oxy, trứng nở ít hơn','Low oxygen, fewer eggs hatch'));
    if(tkWater()>.6)out.push(L('Nước bẩn, trứng nở ít hơn','Dirty water, fewer eggs hatch'));
    const room=TK_MAXN-tkLiveN(D);if(room<e.n)out.push(L(`Bể chỉ còn chỗ cho ${Math.max(0,room)} cá bột`,`Room for only ${Math.max(0,room)} fry`))});
  return out}
function tkMoveEggs(eid,to){const T=tank(),e=(T.eggs||{})[eid],D=tkObj(to);if(!e||e.del||!D||!D.fish||tkSv(to)!==tkSv()||to===TKCUR)return;
  const now=Date.now(),from=TKCUR,nid='e'+e.sp+'-v'+now.toString(36);
  D.eggs=Object.assign({},D.eggs,{[nid]:Object.assign({},e,{mt:now,eday:null})});D.mt=now;e.del=1;e.moved=to;e.mt=now;T.mt=now;
  const nm=L(`ổ ${e.n} trứng ${tkFname(e.sp,'base').toLowerCase()}`,`${e.n} ${tkFname(e.sp,'base')} eggs`);
  tkLog(L(`Đã chuyển ${nm} sang ${tkName(to)}`,`Moved ${nm} to ${tkName(to)}`),'fish');tkWith(to,()=>tkLog(L(`${nm} được chuyển tới từ ${tkName(from)}`,`${nm} arrived from ${tkName(from)}`),'fish'));
  save();if(TKV)TKV.sync();toast(L(`Đã chuyển ${nm} sang ${tkName(to)}`,`Moved ${nm}`));tkPanel()}
function tkFryEat(){const T=tank(),now=Date.now(),day=tkGDay();const live=Object.entries(T.fish).filter(([,f])=>!f.del&&!f.dead);const len=f=>(TK_SP[f.sp]||TK_SP.piranha).len*tkSize(f);const out=[];
  live.forEach(([cid,c])=>{if(c.del||!c.fry||tkSize(c)>=(TK_SP[c.sp]||TK_SP.piranha).min)return;
    const age=(now-(c.born||now))/tkD(),gd=TK_GUARD[c.sp]||0;const guarded=gd&&age<gd&&live.some(([,p])=>!p.del&&p.sp===c.sp&&!p.fry&&tkFat(p,now)>=.4);if(guarded)return;
    const r=tkRng('kotsu-fry|'+cid+'|'+day);
    const pr=live.find(([pid,p])=>pid!==cid&&!p.del&&len(p)>len(c)*2.2&&tkBel(p,now)<.5&&(p.sp!==c.sp||!gd)&&r()<.35);
    if(!pr)return;const p=pr[1];c.del=1;c.eaten=pr[0];c.mt=now;p.bel=Math.min(1,tkBel(p,now)+.3);p.fat=Math.max(0,tkFat(p,now));p.fa=now;p.eat=(p.eat||0)+2;p.mt=now;out.push([p,c])});
  // cá bột chỉ chết khi nuôi không kĩ: thiếu oxy, nước bẩn, đói (bố mẹ canh thì đỡ một nửa). Nuôi kĩ thì không hao con nào, trừ bị cá lớn đớp
  const lowO2=tkLowO2(T),wd=tkWater();let died=0;const dsp={};
  live.forEach(([cid,c])=>{if(c.del||!c.fry||tkSize(c)>=(TK_SP[c.sp]||TK_SP.piranha).min)return;
    const age=(now-(c.born||now))/tkD();if(age<1)return;const gd=TK_GUARD[c.sp]||0;
    const guarded=gd&&age<gd&&live.some(([,p])=>!p.del&&p.sp===c.sp&&!p.fry&&tkFat(p,now)>=.4);
    let pd=((lowO2&&!tkHab(c.sp).air?.12*tkO2K(c.sp):0)+(wd>.6?.08*tkDirtK(c.sp):0)+(tkFat(c,now)<.3?.15:0))*(guarded?.5:1);if(!pd)return;
    if(tkRng('kotsu-frydie|'+cid+'|'+day)()<pd){c.del=1;c.died=1;c.mt=now;died++;dsp[c.sp]=(dsp[c.sp]||0)+1}});
  if(died){T.fish=Object.assign({},T.fish);T.mt=now;save();Object.entries(dsp).forEach(([sp,k])=>tkNote(L(`${k} ${tkFname(sp,'base').toLowerCase()} bột chết vì nuôi chưa kĩ (thiếu oxy, nước bẩn hoặc đói)`,`${k} ${tkFname(sp,'base')} fry died`),'grave',L(`${tkFname(sp,'base')} bột đã chết`,`${tkFname(sp,'base')} fry died`)))}
  if(out.length){T.fish=Object.assign({},T.fish);T.mt=now;save();out.forEach(([p,c])=>tkNote(L(`${p.name||tkFname(p.sp,p.m)} đã đớp mất một ${tkFname(c.sp,c.m)} con`,`${p.name||tkFname(p.sp,p.m)} ate a ${tkFname(c.sp,c.m)} fry`),'bite',L(`Một ${tkFname(c.sp,c.m).toLowerCase()} con đã chết`,`A ${tkFname(c.sp,c.m)} fry died`)))}return out.length}
// bệnh: nước bẩn, cá gầy, cá mới vào bể dễ bệnh; bệnh lây sang cá khác; không chữa 6 ngày thì chết
const TK_SICK={ich:{n:['Bệnh đốm trắng','White spot'],d:['Nổi chấm trắng li ti, cá cọ mình vào đá.','Tiny white dots; the fish rubs on rocks.'],med:'mich'},
  fung:{n:['Bệnh nấm','Fungus'],d:['Mọc mảng bông trắng trên thân, vây.','Cotton-like patches on body and fins.'],med:'mfung'},
  rot:{n:['Thối vây','Fin rot'],d:['Vây rách tưa, đuôi mòn dần.','Ragged, shrinking fins.'],med:'mrot'}};
// bản 238 (Nhân chê mắc): giá thuốc một liều hạ còn khoảng 1/3, rẻ hơn con cá rẻ nhất
const TK_MED={mich:{n:['Thuốc trị đốm trắng','White spot cure'],price:8,cure:'ich'},mfung:{n:['Thuốc trị nấm','Antifungal'],price:9,cure:'fung'},mrot:{n:['Kháng sinh thối vây','Fin rot antibiotic'],price:12,cure:'rot'},
  vit:{n:['Vitamin','Vitamins'],price:6,d:['7 ngày khó bệnh hơn nhiều, thể trạng lên thêm một chút.','Much less sickness for 7 days, slight body boost.']},
  gro:{n:['Thức ăn tăng trưởng','Growth feed'],price:30,d:['7 ngày ăn vào lớn nhanh gấp rưỡi. Dùng xong cá dễ bệnh hơn chút.','Grows 1.5x faster for 7 days; slightly more prone to sickness.']}};
for(const k in TK_MED)TK_MED[k].price*=TK_XU;
const TK_SICKDAYS=6;
// chốt thể trạng trước khi tốc độ gầy thay đổi
function tkPin(f,now){const v=Math.max(0,tkFat(f,now)),b=tkBel(f,now);f.fat=v;f.bel=b;f.fa=now}
function tkSickTick(){const T=tank(),now=Date.now(),day=tkGDay();const live=Object.entries(T.fish).filter(([,f])=>!f.del&&!f.dead);const wd=tkWater(now);let ch=0;const msg=[];
  const anySick=live.some(([,f])=>f.sick);T.sickDay=T.sickDay||{};
  live.forEach(([id,f])=>{if(f.sick){if(now-f.sick.at>TK_SICKDAYS*tkD()){f.dead=Math.round(f.sick.at+TK_SICKDAYS*tkD());f.dcause='sick';f.mt=now;ch=1;msg.push([L(`${f.name||tkFname(f.sp,f.m)} đã chết vì ${TK_SICK[f.sick.k].n[0].toLowerCase()}`,`${f.name||tkFname(f.sp,f.m)} died of ${TK_SICK[f.sick.k].n[1].toLowerCase()}`),L(`${f.name||tkFname(f.sp,f.m)} đã chết`,`${f.name||tkFname(f.sp,f.m)} died`)])}return}
    if(T.sickDay[id]===day)return;T.sickDay[id]=day;ch=1;
    const r=tkRng('kotsu-sick|'+id+'|'+day);const fat=tkFat(f,now),newb=now-(f.born||now)<2*tkD()&&!f.fry;
    let pr=.01+Math.max(0,wd-.3)*.4+(fat<.35?.08:0)+(newb?.04:0)+(anySick?.12:0)+(f.gro&&now-f.gro<14*tkD()?.03:0)+(wd>.7?.12*tkDirtK(f.sp):0)+(f.hurt&&now-f.hurt<3*tkD()?.08:0);if(f.vit&&now<f.vit)pr*=.25;pr*=1-((TK_FILTER[T.filter|0]||{}).sick||0);
    if(r()<pr){const ks=Object.keys(TK_SICK),k=anySick&&r()<.7?(live.find(([,g])=>g.sick)[1].sick.k):wd>.6?'fung':ks[Math.floor(r()*ks.length)];tkPin(f,now);f.sick={k,at:now};f.mt=now;msg.push([L(`${f.name||tkFname(f.sp,f.m)} bị ${TK_SICK[k].n[0].toLowerCase()}, mua thuốc chữa cho nó nhé`,`${f.name||tkFname(f.sp,f.m)} has ${TK_SICK[k].n[1].toLowerCase()}`),L(`${f.name||tkFname(f.sp,f.m)} bị bệnh`,`${f.name||tkFname(f.sp,f.m)} is sick`)])}});
  for(const id in T.sickDay)if(!T.fish[id]||T.fish[id].del)delete T.sickDay[id];
  if(ch){T.fish=Object.assign({},T.fish);T.mt=now;save()}msg.forEach(([m,s])=>tkNote(m,'heart',s))}
// bản 258 (Nhân xin): kho cất vật phẩm của file save. Cất = item trong bể thành del, thêm vào R.kho; lấy ra thì ngược lại
function tkKhoRoot(){const v=tkSv();return v==='main'?S.tank:S.tank2[v]}
function tkKhoN(k){const R=tkKhoRoot();return Object.values((R&&R.kho)||{}).filter(v=>!v.del&&(!k||v.k===k)).length}
function tkStow(k){const T=tank(),now=Date.now(),R=tkKhoRoot();const id=Object.keys(T.items||{}).find(i=>!T.items[i].del&&T.items[i].k===k);if(!id||!R)return;
  T.items=Object.assign({},T.items,{[id]:Object.assign({},T.items[id],{del:1,mt:now})});T.mt=now;R.kho=Object.assign({},R.kho,{['k'+now.toString(36)+Math.random().toString(36).slice(2,5)]:{k,mt:now}});R.mt=now;
  if(R!==S.tank)S.tank2=Object.assign({},S.tank2);save();if(TKV)TKV.redrawItems();tkPanel()}
function tkUnstow(k){const T=tank(),now=Date.now(),R=tkKhoRoot();const id=Object.keys((R&&R.kho)||{}).find(i=>!R.kho[i].del&&R.kho[i].k===k);if(!id)return;
  if(k==='air'&&tkAirN(T)>=2){toast(L('Bể này đã có 2 máy sục khí rồi.','This tank already has 2 air stones.'));return}
  R.kho=Object.assign({},R.kho,{[id]:{k,del:1,mt:now}});R.mt=now;T.items=Object.assign({},T.items,{['i'+now.toString(36)+Math.random().toString(36).slice(2,4)]:{k,x:.1+Math.random()*.8,mt:now}});T.mt=now;
  if(R!==S.tank)S.tank2=Object.assign({},S.tank2);save();if(TKV)TKV.redrawItems();tkPanel()}
// bản 274 (Nhân chọn "Cho cất vào Kho"): gỡ lọc, thùng nuôi mồi cất vào kho chung, lắp sang bể khác cùng file save
const tkEqName=k=>k.slice(0,5)==='lamp-'?TK_LIGHT[k.slice(5)].n:k.slice(0,5)==='sand-'?TK_SAND[k.slice(5)].n:k==='feeder'?['Thùng nuôi mồi tự xả','Live-prey auto tank']:/^f[123]$/.test(k)?TK_FILTER[+k[1]].n:TK_IT[k].n;
const tkEqIn=(T,k)=>k.slice(0,5)==='lamp-'?((T.lights||[]).includes(k.slice(5))?1:0):k.slice(0,5)==='sand-'?((T.sands||[]).includes(k.slice(5))?1:0):k==='feeder'?((T.feeder||{}).own?1:0):/^f[123]$/.test(k)?((T.filter|0)===+k[1]?1:0):Object.values(T.items||{}).filter(v=>!v.del&&v.k===k).length;
function tkEqStow(k){const T=tank(),now=Date.now(),R=tkKhoRoot();if(!R||!tkEqIn(T,k))return;
  /* bản 287 (Nhân: đèn, cát cũng cất vào Kho được) */if(k.slice(0,5)==='lamp-'){const q=k.slice(5);T.lights=(T.lights||['day']).filter(x=>x!==q);if(T.light===q)T.light='day';T.smt=T.lmt=now}else if(k.slice(0,5)==='sand-'){const q=k.slice(5);T.sands=(T.sands||['light']).filter(x=>x!==q);if(T.sand===q)T.sand='light';T.smt=T.lmt=now}else if(k==='feeder')T.feeder=Object.assign({},T.feeder,{own:0,on:0,omt:now,tmt:now});else{tkDirt(0);T.filter=0;T.fmt=now} /* bản 284: chốt độ bẩn trước khi gỡ lọc, kẻo nước bị tính lùi như chưa từng có lọc */T.mt=now;
  R.kho=Object.assign({},R.kho,{['k'+now.toString(36)+Math.random().toString(36).slice(2,5)]:{k,mt:now}});R.mt=now;
  if(R!==S.tank)S.tank2=Object.assign({},S.tank2);save();if(TKV)TKV.redrawItems();tkLook(T);tkPanel()}
function tkEqUnstow(k){const T=tank(),now=Date.now(),R=tkKhoRoot();const id=Object.keys((R&&R.kho)||{}).find(i=>!R.kho[i].del&&R.kho[i].k===k);if(!id)return;
  if(k==='feeder'&&(T.feeder||{}).own){toast(L('Bể này đã có thùng nuôi mồi rồi.','This tank already has one.'));return}
  if(k.slice(0,5)==='lamp-'||k.slice(0,5)==='sand-'){if(tkEqIn(T,k)&&((k[0]==='l'?T.light:T.sand)===k.slice(5))){toast(L('Bể đang dùng món này rồi.','Already in use.'));return}tkSwapLook(k.slice(0,4),k.slice(5));return}
  const kho=Object.assign({},R.kho,{[id]:{k,del:1,mt:now}});
  if(k.slice(0,5)==='lamp-'){const q=k.slice(5);T.lights=[...new Set([...(T.lights||['day']),q])];T.light=q;T.smt=T.lmt=now}
  else if(k.slice(0,5)==='sand-'){const q=k.slice(5);T.sands=[...new Set([...(T.sands||['light']),q])];T.sand=q;T.smt=T.lmt=now}
  else if(k==='feeder')T.feeder=Object.assign({},T.feeder,{own:1,on:1,last:now,omt:now,tmt:now});
  else{const old=T.filter|0;if(old)kho['k'+now.toString(36)+'o'+old]={k:'f'+old,mt:now};tkDirt(0);T.filter=+k[1];T.fmt=now}
  R.kho=kho;R.mt=now;T.mt=now;if(R!==S.tank)S.tank2=Object.assign({},S.tank2);save();if(TKV)TKV.redrawItems();tkLook(T);tkPanel()}
/* bản 298 (Nhân chọn "Mỗi bể một đèn, một cát"): bể chỉ giữ đèn/cát đang dùng, cái khác nằm trong Kho.
   tkLampFix chuyển đèn, cát thừa của bản cũ vào Kho, id kho cố định theo bể để hai máy cùng chuyển không bị nhân đôi */
function tkLampFix(T){const R=tkKhoRoot();if(!T||!T.fish||!R)return false;const id=TKCUR,now=Date.now();let ch=false;const kho=Object.assign({},R.kho||{});
  const ex=(T.lights||[]).filter(x=>x!=='day'&&x!==T.light),es=(T.sands||[]).filter(x=>x!=='light'&&x!==T.sand);
  ex.forEach(q=>{const kid='kL'+id+'-'+q;if(!kho[kid])kho[kid]={k:'lamp-'+q,mt:now};ch=true});es.forEach(q=>{const kid='kS'+id+'-'+q;if(!kho[kid])kho[kid]={k:'sand-'+q,mt:now};ch=true});
  if(!ch)return false;T.lights=[...new Set(['day',T.light||'day'])];T.sands=[...new Set(['light',T.sand||'light'])];T.lmt=T.smt=T.mt=now;R.kho=kho;R.mt=now;if(R!==S.tank)S.tank2=Object.assign({},S.tank2);return true}
/* đổi đèn/cát: cái đang dùng cất vào Kho, cái mới lấy từ Kho (nếu có) */
function tkSwapLook(kind,q){const T=tank(),now=Date.now(),R=tkKhoRoot();if(!R)return;const isL=kind==='lamp',def=isL?'day':'light',cur=(isL?T.light:T.sand)||def;if(q===cur)return;
  const kho=Object.assign({},R.kho||{});if(q!==def){const kid=Object.keys(kho).find(i=>!kho[i].del&&kho[i].k===kind+'-'+q);if(!kid){toast(L('Kho chưa có món này','Not in storage'));return}kho[kid]={k:kind+'-'+q,del:1,mt:now}}
  if(cur!==def)kho['k'+now.toString(36)+Math.random().toString(36).slice(2,5)]={k:kind+'-'+cur,mt:now};
  if(isL){T.light=q;T.lights=[...new Set(['day',q])]}else{T.sand=q;T.sands=[...new Set(['light',q])]}T.lmt=T.smt=T.mt=now;R.kho=kho;R.mt=now;if(R!==S.tank)S.tank2=Object.assign({},S.tank2);save();tkLook(T);tkPanel()}
/* bản 302 (Nhân): túi chờ thả. Cá mua hay cá quà vào R.hold của file save trước, không tự vào bể; xem rủi ro từng bể rồi mới thả. Cá trong túi đứng yên: không đói, không lớn. Thả rồi không bắt lại vào túi được */
const tkHoldList=R=>Object.entries(((R||tkKhoRoot())||{}).hold||{}).filter(([,f])=>f&&!f.del&&f.sp);
function tkHoldAdd(R,f,id){if(!R)return;const now=Date.now();id=id||'q'+now.toString(36)+Math.random().toString(36).slice(2,5);R.hold=Object.assign({},R.hold,{[id]:Object.assign({},f,{hAt:now,mt:now})});R.mt=now;if(R!==S.tank)S.tank2=Object.assign({},S.tank2);return id}
function tkHoldRel(id,to){const R=tkKhoRoot(),f=((R||{}).hold||{})[id],D=tkObj(to);if(!f||f.del||!D||!D.fish||tkSv(to)!==tkSv())return;
  if(tkLiveN(D)>=TK_MAXN||tkO2Load(D)+tkLoad(f)>tkCap(D)){toast(L(`${tkName(to)} hết chỗ hoặc thiếu oxy`,`${tkName(to)} is full`));return}
  const now=Date.now(),nf=Object.assign({},f,{fa:now,mt:now});delete nf.hAt;D.fish=Object.assign({},D.fish,{[id]:nf});D.mt=now;R.hold=Object.assign({},R.hold,{[id]:{del:1,moved:to,mt:now}});R.mt=now;S.tank2=Object.assign({},S.tank2);
  const nm=f.name||tkFname(f.sp,f.m);tkWith(to,()=>tkLog(L(`Đã thả ${nm} từ túi chờ vào bể`,`${nm} released into the tank`),'fish'));save();if(TKV)TKV.sync();toast(L(`Đã thả ${nm} vào ${tkName(to)}`,`${nm} released into ${tkName(to)}`));tkPanel()}
function tkLook(T){const v=document.getElementById('tkview');if(v)v.className=v.className.replace(/tk-l-\w+/,'tk-l-'+(T.light||'day')).replace(/tk-s-\w+/,'tk-s-'+(T.sand||'light'))}
// bản 258: một nút chữa hết cá bệnh, miễn trong kho có đúng thuốc
function tkCureAll(){const T=tank(),now=Date.now();let ok=0,miss=0;const fs=Object.assign({},T.fish);
  for(const id in fs){const f=fs[id];if(!f||f.del||f.dead||!f.sick)continue;const k=Object.keys(TK_MED).find(m=>TK_MED[m].cure===f.sick.k);if(!k||tkSum(T,k)<1){miss++;continue}
    tkAdd('spent',k,1);tkPin(f,now);fs[id]=Object.assign({},f,{sick:null,mt:now});ok++}
  if(ok){T.fish=fs;T.mt=now;save();if(TKV)TKV.sync()}
  toast(ok?L(`Đã chữa khỏi ${ok} con`+(miss?`, ${miss} con còn lại thiếu thuốc`:''),`Cured ${ok}`+(miss?`, ${miss} need medicine you don't have`:'')):miss?L(`Thiếu thuốc cho ${miss} con bệnh. Mua thêm ở Cửa hàng nhé.`,`Missing medicine for ${miss} sick fish.`):L('Không có con nào bệnh','No sick fish'));tkPanel();tkInv()}
function tkUseMed(id,k){const T=tank(),f=T.fish[id],m=TK_MED[k],now=Date.now();if(!f||f.dead||!m)return;if(tkSum(T,k)<1){toast(L(`Hết ${m.n[0].toLowerCase()}. Mua thêm ở Cửa hàng nhé.`,`Out of ${m.n[1].toLowerCase()}. Buy more in the Shop.`));return}
  tkAdd('spent',k,1);tkPin(f,now);
  if(m.cure){if(!f.sick||f.sick.k!==m.cure){toast(L('Thuốc này không đúng bệnh','Wrong medicine'));tkAdd('earn',k,1);return}f.sick=null;toast(L(`${f.name||tkFname(f.sp,f.m)} đã khỏi bệnh`,`${f.name||tkFname(f.sp,f.m)} is cured`))}
  else if(k==='vit'){f.vit=now+7*tkD();f.fat=Math.min(1,f.fat+.08);toast(L('Đã cho uống vitamin','Vitamins given'))}
  else if(k==='gro'){f.gro=now;f.groUntil=now+7*tkD();toast(L('Đã cho ăn thức ăn tăng trưởng','Growth feed given'))}
  f.mt=now;T.fish=Object.assign({},T.fish,{[id]:Object.assign({},f)});T.mt=now;save();if(TKV)TKV.sync();tkPanel()}
function tkKgTxt(k){return k<1?Math.round(k*1000).toLocaleString('vi-VN')+' g':(Math.round(k*10)/10).toLocaleString('vi-VN')+' kg'}
function tkLog(m,ic){const T=tank(),now=Date.now();const L0=Array.isArray(T.log)?T.log:[];{const z=L0[L0.length-1];if(z&&z.m===m&&now-z.t<6e5){T.log=[...L0.slice(0,-1),Object.assign({},z,{t:now,n:(z.n||1)+1})];T.mt=now;return}}const id=now.toString(36)+Math.random().toString(36).slice(2,6);T.log=[...L0,{id,t:now,m,ic:ic||'fish'}].slice(-80);T.mt=now}
let TKBG=0;
/* bản 286 (Nhân: thông báo gọn, chỉ nêu cái chính; chi tiết xem trong bể ở chuông): toast chỉ lấy vế chính, nhiều chuyện cùng lúc gộp làm một */
const tkShort=m=>String(m).split(/\. | \(|, mua |, khoảng |, không chữa/)[0].replace(/[.,]\s*$/,'');
/* bản 289 (Nhân): thông báo nổi chỉ nói chung ("A đã chết", "A bị bệnh"), vào chuông mới thấy chi tiết */
const TKNQ=[];const tkNote=(m,ic,s)=>{tkLog(m,ic);TKNQ.push((TKBG?tkName(TKCUR)+': ':'')+(s||tkShort(m)));if(TKNQ.length===1)setTimeout(()=>{const n=TKNQ.length,f=TKNQ.find(x=>/đã chết|died/.test(x))||TKNQ[0];TKNQ.length=0;toast(n>1?L(`${f} và ${n-1} chuyện khác (xem chuông)`,`${f} and ${n-1} more (see the bell)`):f)},0)};
function tkLogKind(x){const m=String(x.m||'').toLowerCase();
  if(/chết|starved|died|hỏng hết/.test(m))return 'grave';
  if(/bệnh|thuốc|chữa|khỏi|sick|cured/.test(m))return 'pill';
  if(/trứng|đẻ|nở|egg|spawn|hatch/.test(m))return 'egg';
  if(/đớp|ăn thịt|ăn mất|cắn|thương|bite|ate|swallow|hurt/.test(m))return 'bite';
  if(/máy cho ăn|mồi|feeder|prey/.test(m))return 'bowl';
  if(/bán|xu|sold|coin/.test(m))return 'coin';
  if(/nước|water/.test(m))return 'drop';
  if(/oxy|sục khí|oxygen/.test(m))return 'air';
  if(/chuyển|moved/.test(m))return 'home';
  return x.ic&&x.ic!=='heart'&&TKI[x.ic]?x.ic:'fish'}
function tkLogSeen(){try{return +localStorage.getItem('kotsu-tklog|'+TKCUR)||0}catch(e){return 0}}
function tkLogUnread(){const T=tkCurObj();return (T.log||[]).filter(x=>x.t>tkLogSeen()).length}
/* bản 284: trước đây đẻ, nở, bệnh, đánh nhau chỉ chạy khi mở màn bể và chỉ cho bể đang xem. Giờ mỗi phút chạy cho mọi bể */
function tkTickAll(){if(typeof SYNC!=='undefined'&&SYNC.on&&!SYNC.ok1)return;const cur=TKCUR,mt0=(tkObj(cur)||{}).mt;tkSaveIds().forEach(id=>{if(id===cur)return;TKBG=1;try{tkWith(id,tkCheckDeaths)}catch(e){}finally{TKBG=0}});try{tkCheckDeaths()}catch(e){}
  if(TKV&&TKV.el&&document.body.contains(TKV.el)&&(tkObj(cur)||{}).mt!==mt0){try{TKV.sync()}catch(e){}if($('#tkpanel'))try{tkPanel()}catch(e){}}}
setInterval(()=>{try{if(!document.hidden&&S&&(S.tank||S.tank2))tkTickAll()}catch(e){}},6e4);
let TKWAIT=0;function tkCheckDeaths(){if(typeof SYNC!=='undefined'&&SYNC.on&&!SYNC.ok1&&performance.now()<60000){if(!TKWAIT)TKWAIT=setTimeout(()=>{TKWAIT=0;tkCheckDeaths();if(TKV)TKV.sync();if($('#tkpanel'))try{tkPanel()}catch(e){}},3000);return 0}try{tkGsSync()}catch(e){}const T=tank(),now=Date.now();let ch=0;try{tkFeederTick();tkCannibal();tkFightTick();tkBreed();tkHatch();tkFryEat();tkSickTick()}catch(e){}for(const id in T.fish){const f=T.fish[id];if(f.del||f.dead)continue;const v=tkFat(f,now);if(v<=0){tkNote(L(`${f.name||tkFname(f.sp,f.m)} đã chết đói`,`${f.name||tkFname(f.sp,f.m)} starved to death`),'heart',L(`${f.name||tkFname(f.sp,f.m)} đã chết`,`${f.name||tkFname(f.sp,f.m)} died`));f.dead=Math.round(Math.min(now,tkDeathAt(f)));f.mt=now;ch=1}}if(ch){T.mt=now;save()}}
function tkState(v){return v<=0?['dead',L('Đã chết','Dead')]:v<.15?['dying',L('Sắp chết đói','Starving')]:v<.35?['thin',L('Gầy trơ xương','Very thin')]:v<.6?['hungry',L('Hơi gầy','A bit thin')]:v<.85?['ok',L('Khỏe','Healthy')]:['full',L('Mập mạp','Plump')]}
function tkMarket(sp,day){const r=tkRng('kotsu-mkt|'+sp+'|'+(day||dayKey()));const base=.8+r()*.45;
  const now=Date.now();let n=0;(typeof tkGroupIds==='function'?tkGroupIds().map(tkObj):[tkCurObj()]).forEach(T=>Object.values((T&&T.sales)||{}).forEach(x=>{if(x.sp===sp)n+=Math.exp(-(now-x.at)/(3*tkD()))})); /* bản 284: bán ở bể nào trong cùng file save cũng làm giá rớt */
  return {m:base*Math.max(TK_GLUTMIN,Math.pow(TK_GLUTK,n)),base,glut:n}} /* bản 281 (Nhân: nhẹ nữa): mỗi con cùng loài bán ra -0,5%, sàn 60%, hồi sau ~3 ngày game (trước -28%, sàn 20%) */
const TK_GLUTK=.995,TK_GLUTMIN=.6;
const tkDurMs=ms=>{const h=Math.max(0,ms)/36e5;return h<36?Math.max(1,Math.round(h))+L(' giờ',' h'):L(String(Math.round(h/24*10)/10).replace('.',','),String(Math.round(h/24*10)/10))+L(' ngày',' d')};
const tkGDur=n=>tkDurMs(n*tkD());
const tkMedD=m=>L(m.d[0].replace(/(\d+) ngày/g,(_,n)=>tkGDur(+n)),m.d[1]);
function tkLeft(f){return Math.max(0,(tkDeathAt(f)-Date.now())/864e5)}
// giá bán: theo giá mua, độ lớn và thể trạng. Lớn hết cỡ, mập mạp thì được khoảng gấp 3; gầy thì mất giá; chết thì không bán được.
// bản 184: giá theo cỡ như chợ cá cảnh thật: bán lại cá vừa mua được ~50%, cá càng dài giá càng lên theo bình phương chiều dài
// bản 213: giá theo chiều dài thật, như bảng giá theo cỡ của tiệm (hải tượng 10cm 2,2tr → 65cm ~10tr): giá ≈ giá cỡ nhỏ nhất × (dài/dài lúc mua)^0,9
/* bản 268: giá trị tăng theo phần trăm đã lớn, mọi loài cùng hệ số (cỡ cửa hàng nhỏ nhất x1 tới lớn hết cỡ xTK_GROWV), để hạng trên luôn đắt hơn hạng dưới ở cùng độ lớn. Nhỏ hơn cỡ cửa hàng (cá bột) thì rẻ theo chiều dài. */
const TK_GROWV=8;
const tkLenMul=(spk,size)=>{const sp=TK_SP[spk]||TK_SP.piranha,C=TK_CM[spk]||[sp.len*sp.min/10,sp.len*sp.max/10],c0=C[0],c1=C[1]||tkCm(spk,sp.max),cm=tkCm(spk,size);return cm<c0?Math.pow(Math.max(.05,cm/c0),.9):1+(TK_GROWV-1)*Math.min(1,(cm-c0)/Math.max(1e-6,c1-c0))};
// bán lại: giá trị = giá tiệm bán con cùng cỡ chia TK_MARK, nuôi lớn tới đâu giá lên tới đó
/* bản 267 (ý Nhân): giá cửa hàng = giá trị x TK_MARK, nên mua về bán ngay bị lỗ; nuôi lớn thì giá trị lên theo cỡ, cá tự đẻ bán là lời */
const TK_MARK=1.5;
const tkSizeMul=(spk,g)=>{const sp=TK_SP[spk]||TK_SP.piranha,s=sp.min+g*(sp.max-sp.min);return tkLenMul(spk,s)/TK_MARK};
function tkValue(f){if(f.dead)return 0;const sp=TK_SP[f.sp]||TK_SP.piranha;const g=tkGrowP(f),v=Math.max(0,tkFat(f));const base=tkPrice(f.sp,f.m||'base');
  return Math.max(1000,Math.round(base/TK_MARK*tkLenMul(f.sp,tkSize(f))*(v>=.6?1:.45+.55*v/.6)*tkMarket(f.sp).m*(f.sick?.5:1)*(f.hurt&&Date.now()-f.hurt<3*tkD()?.7:1)/1000)*1000)}
// gộp hai bản bể cá từ hai máy: phần kiếm/tiêu của máy nào thì máy đó quyết, cá và đồ lấy bản sửa sau
function mergeTank(a,b){if(!a||!a.fish)return b;if(!b||!b.fish)return a;
  const o=Object.assign({},b,a);const led=(x,y)=>{const r={};const ks=new Set([...Object.keys(x||{}),...Object.keys(y||{})]);ks.forEach(d=>{{const p=(x||{})[d]||{},q=(y||{})[d]||{};r[d]={};new Set([...Object.keys(p),...Object.keys(q)]).forEach(k=>r[d][k]=Math.max(+p[k]||0,+q[k]||0))}});return r};
  o.earn=led(a.earn,b.earn);o.spent=led(a.spent,b.spent);o.big=[...new Set([...(a.big||[]),...(b.big||[])])].sort().slice(-400);if(a.bigv||b.bigv)o.bigv=Object.assign({},b.bigv,a.bigv);if(a.rwd||b.rwd){o.rwd=Object.assign({},b.rwd);for(const d in a.rwd||{}){const x=a.rwd[d],y=o.rwd[d];o.rwd[d]=!y||(x.at||0)<(y.at||0)?Object.assign({},x,{o:x.o||(y&&y.o)}):Object.assign({},y,{o:y.o||x.o})}}
  const mm=(x,y)=>{const r=Object.assign({},y||{});for(const k in x||{}){if(!r[k]||(x[k].mt||0)>=(r[k].mt||0))r[k]=x[k]}return r};
  const md=(x,y)=>{const r=mm(x,y);for(const k in r){const p=(x||{})[k],q=(y||{})[k];if(!p||!q)continue;
    if(p.del&&q.del)r[k]=(p.sold!=null)!==(q.sold!=null)?(p.sold!=null?p:q):((p.mt||0)>=(q.mt||0)?p:q);else if(p.del)r[k]=p;else if(q.del)r[k]=q}return r};
  {const w=(a.omt||0)>=(b.omt||0)?a:b;if(w.ord!=null)o.ord=w.ord;o.omt=Math.max(a.omt||0,b.omt||0)}
  {const n=(a.nmt||0)>=(b.nmt||0)?a:b;if(n.name!=null)o.name=n.name;o.nmt=Math.max(a.nmt||0,b.nmt||0);const v=(a.snmt||0)>=(b.snmt||0)?a:b;if(v.svn!=null)o.svn=v.svn;o.snmt=Math.max(a.snmt||0,b.snmt||0)}
  o.kho=Object.assign({},b.kho||{});for(const k in a.kho||{}){if(!o.kho[k]||(a.kho[k].mt||0)>=(o.kho[k].mt||0))o.kho[k]=a.kho[k]}
  if(a.rr||b.rr){o.rr=Object.assign({},b.rr);for(const k in a.rr||{})o.rr[k]=Math.max(+a.rr[k]||0,+o.rr[k]||0)}
  if(a.hold||b.hold)o.hold=md(a.hold,b.hold);
  o.fish=md(a.fish,b.fish);o.eggs=md(a.eggs,b.eggs);o.items=mm(a.items,b.items);o.sales=mm(a.sales,b.sales);
  if(a.lmt||b.lmt){const w=(a.lmt||0)>=(b.lmt||0)?a:b;o.lights=w.lights;o.sands=w.sands;o.lmt=Math.max(a.lmt||0,b.lmt||0)}else{o.lights=[...new Set([...(a.lights||[]),...(b.lights||[])])];o.sands=[...new Set([...(a.sands||[]),...(b.sands||[])])]}
  const nw=(a.smt||0)>=(b.smt||0)?a:b;o.light=nw.light;o.sand=nw.sand;o.smt=nw.smt;
  {const so={};[a.sold||{},b.sold||{}].forEach(x=>{for(const d in x)so[d]=[...new Set([...(so[d]||[]),...x[d]])]});const ks=Object.keys(so).sort((p,q)=>tkSoldT(q)-tkSoldT(p)).slice(0,8);o.sold={};ks.forEach(k=>o.sold[k]=so[k])}
  o.water=((a.water||{}).at||0)>=((b.water||{}).at||0)?a.water:b.water;o.started=a.started||b.started;o.lastBreed=Object.assign({},b.lastBreed,a.lastBreed);for(const k in (b.lastBreed||{}))o.lastBreed[k]=Math.max((a.lastBreed||{})[k]||0,b.lastBreed[k]);o.cfg=(a.cmt||0)>=(b.cmt||0)?a.cfg:b.cfg;o.cmt=Math.max(a.cmt||0,b.cmt||0);o.gift=(a.gift||b.gift)?(()=>{const g=Object.assign({},b.gift||{});for(const k in a.gift||{})g[k]=Math.max(+g[k]||0,+a.gift[k]||0);return g})():undefined;o.mt=Math.max(a.mt||0,b.mt||0);const hw=(a.hmt||0)>=(b.hmt||0)?a:b;o.hide=hw.hide||0;if(a.fmt||b.fmt){const w=(a.fmt||0)>=(b.fmt||0)?a:b;o.filter=w.filter|0;o.fmt=Math.max(a.fmt||0,b.fmt||0)}else o.filter=Math.max(a.filter|0,b.filter|0);{const mp={};[...(b.log||[]),...(a.log||[])].forEach(x=>{if(x&&x.id)mp[x.id]=x});o.log=Object.values(mp).sort((x,y)=>x.t-y.t).slice(-80)}if((a.feeder||{}).own||(b.feeder||{}).own||(a.feeder||{}).omt||(b.feeder||{}).omt){const xa=a.feeder||{},xb=b.feeder||{},ow=(xa.omt||xb.omt)?((xa.omt||0)>=(xb.omt||0)?xa:xb).own|0:1;o.feeder=Object.assign({},b.feeder,a.feeder,{own:ow,omt:Math.max(xa.omt||0,xb.omt||0)});if(xa.c||xb.c)o.feeder.c=((xa.c||{}).mt||0)>=((xb.c||{}).mt||0)?xa.c:xb.c;{const fa=a.feeder||{},fb=b.feeder||{},w=(fa.tmt||0)>=(fb.tmt||0)?fa:fb;if(w.on!=null)o.feeder.on=w.on;o.feeder.tmt=Math.max(fa.tmt||0,fb.tmt||0)}o.feeder.last=Math.max((a.feeder||{}).last||0,(b.feeder||{}).last||0)||o.feeder.last}{const pw=(a.pmt||0)>=(b.pmt||0)?a:b;o.pin=pw.pin;o.pmt=Math.max(a.pmt||0,b.pmt||0);if(a.ate||b.ate){const ate=Object.assign({},b.ate,a.ate);for(const id in ate)if(o.spent['ate-'+Math.floor((ate[id].t||0)/864e5)])delete ate[id];o.ate=ate}if(a.pfx||b.pfx)o.pfx=Object.assign({},b.pfx,a.pfx);if(a.pf||b.pf){const pf=Object.assign({},b.pf,a.pf),ate=o.ate||{},px=o.pfx||{};for(const id in pf)if(ate[id]||px[id])delete pf[id];o.pf=pf;o.pin={}}}o.hmt=Math.max(a.hmt||0,b.hmt||0);{const cb={};[b.cb||{},a.cb||{}].forEach(x=>{for(const d in x){cb[d]=Object.assign({},cb[d]);for(const v in x[d]){const p=cb[d][v]||{},q=x[d][v]||{},r=Object.assign({},p);for(const c in q)r[c]=Math.max(+p[c]||0,+q[c]||0);cb[d][v]=r}}});o.cb=cb}{const dx=Object.assign({},b.dex);for(const k in a.dex||{}){const x=a.dex[k],y=dx[k];dx[k]=y?{t:Math.min(x.t||y.t,y.t||x.t),b:(x.b||y.b)?1:0}:x}o.dex=dx}return o}

/* ---- vẽ cá kiểu màu nước (SVG, sinh ra từ chỉ số loài và độ no) ---- */
const TKA={};
function tkUrl(svg){return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)}
const TKRAS=new Map(),TKSHARP=(()=>{try{return matchMedia('(pointer:coarse)').matches}catch(e){return false}})();
function tkRas(url){if(TKRAS.has(url))return TKRAS.get(url);const pr=new Promise(ok=>{const im=new Image();im.onload=()=>{try{const w0=im.naturalWidth||240,h0=im.naturalHeight||140,k=Math.max(1,720/Math.max(w0,h0)),W=Math.round(w0*k),H=Math.round(h0*k),c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').drawImage(im,0,0,W,H);c.toBlob(b=>ok(b?URL.createObjectURL(b):url),'image/png')}catch(e){ok(url)}};im.onerror=()=>ok(url);im.src=url});TKRAS.set(url,pr);return pr}
function tkSharpAll(root){(root.querySelectorAll?root:document).querySelectorAll('img[src^="data:image/svg+xml"]').forEach(im=>{if(im._u!==im.getAttribute('src'))tkSrc(im,im.getAttribute('src'),1)})}
if(TKSHARP)try{new MutationObserver(ms=>{for(const m of ms){if(m.type==='attributes'){const im=m.target;if(im.tagName==='IMG'&&/^data:image\/svg\+xml/.test(im.getAttribute('src')||'')&&im._u!==im.getAttribute('src'))tkSrc(im,im.getAttribute('src'),1)}else m.addedNodes.forEach(n=>{if(n.nodeType!==1)return;if(n.tagName==='IMG'){if(/^data:image\/svg\+xml/.test(n.getAttribute('src')||'')&&n._u!==n.getAttribute('src'))tkSrc(n,n.getAttribute('src'),1)}else if(n.querySelector&&n.querySelector('img[src^="data:image/svg+xml"]'))tkSharpAll(n)})}}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['src']})}catch(e){}
function tkSrc(img,url,had){img._u=url;if(!TKSHARP||!url||url.slice(0,5)!=='data:'){img.src=url;return}const c=TKRAS.get(url);if(c&&c.v){img.src=c.v;return}if(!had&&!img.src)img.src=url;tkRas(url).then(u=>{const q=TKRAS.get(url);if(q)q.v=u;if(img._u===url)img.src=u})}
function tkSmooth(P){let d=`M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;for(let i=0;i<P.length-1;i++){const p0=P[i-1]||P[i],p1=P[i],p2=P[i+1],p3=P[i+2]||p2;
  d+=` C${(p1[0]+(p2[0]-p0[0])/6).toFixed(1)},${(p1[1]+(p2[1]-p0[1])/6).toFixed(1)} ${(p2[0]-(p3[0]-p1[0])/6).toFixed(1)},${(p2[1]-(p3[1]-p1[1])/6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`}return d}
function tkShade(hex,k){const n=parseInt(hex.slice(1),16);let r=n>>16,g=n>>8&255,b=n&255;const f=v=>Math.max(0,Math.min(255,Math.round(k<0?v*(1+k):v+(255-v)*k)));return '#'+[f(r),f(g),f(b)].map(v=>v.toString(16).padStart(2,'0')).join('')}
// bản 203: dáng riêng từng loài. Mỗi điểm [t, lưng, bụng]: t=0 cuống đuôi, t=1 mõm; lưng/bụng tính theo nửa chiều cao thân
const TK_SHAPE={
  piranha:[[0,.3,.3],[.14,.58,.55],[.38,.96,.95],[.6,1,1],[.78,.88,.96],[.9,.6,.8],[.97,.32,.52],[1,.14,.34]],
  snakehead:[[0,.5,.5],[.18,.85,.8],[.5,1,.95],[.8,.95,.92],[.9,.82,.8],[.97,.55,.58],[1,.3,.38]],
  pike:[[0,.36,.36],[.18,.72,.72],[.42,1,1],[.62,.92,.95],[.76,.66,.76],[.86,.36,.5],[.95,.16,.26],[1,.08,.16]],
  tiger:[[0,.3,.3],[.18,.66,.66],[.46,1,1],[.72,.9,.92],[.86,.62,.72],[.95,.3,.42],[1,.12,.24]],
  barracuda:[[0,.3,.3],[.2,.75,.75],[.5,1,1],[.75,.85,.85],[.9,.45,.55],[1,.1,.22]],
  arowana:[[0,.42,.36],[.18,.82,.66],[.45,.94,1],[.72,.96,.9],[.86,.92,.62],[.95,.86,.3],[1,.74,.08]],
  goby:[[0,.36,.36],[.25,.62,.58],[.55,.86,.82],[.78,1,1],[.9,.95,.92],[.97,.7,.66],[1,.42,.42]],
  peacock:[[0,.34,.34],[.22,.74,.72],[.48,1,.95],[.68,1,.96],[.82,.86,.86],[.93,.52,.62],[1,.2,.4]],
  knife:[[0,.06,.14],[.22,.42,.66],[.5,.98,1],[.68,1,.9],[.82,.8,.7],[.93,.48,.46],[1,.2,.3]],
  catfish:[[0,.3,.3],[.28,.62,.55],[.56,.88,.72],[.78,1,.8],[.9,.95,.72],[.97,.72,.52],[1,.46,.36]],
  grouper:[[0,.4,.4],[.25,.8,.8],[.55,1,1],[.8,.9,.9],[.93,.6,.65],[1,.25,.35]],
  datnoid:[[0,.34,.34],[.16,.68,.6],[.4,1,.9],[.56,1,1],[.72,.78,.9],[.86,.48,.66],[.95,.24,.42],[1,.1,.28]],
  gar:[[0,.42,.42],[.18,.9,.86],[.45,1,1],[.64,.92,.9],[.72,.62,.6],[.78,.3,.3],[.9,.14,.16],[1,.08,.1]],
  rodong:[[0,.36,.36],[.22,.78,.76],[.5,1,1],[.74,.92,.92],[.88,.66,.7],[.96,.36,.44],[1,.16,.28]],
  oscar:[[0,.36,.36],[.22,.84,.84],[.48,1,1],[.7,.98,.98],[.85,.78,.82],[.95,.48,.58],[1,.26,.42]],
  bichir:[[0,.62,.62],[.25,.88,.88],[.55,1,1],[.82,.96,.92],[.92,.82,.74],[.98,.52,.44],[1,.32,.28]],
  wolf:[[0,.46,.46],[.25,.82,.82],[.55,1,1],[.8,1,.98],[.92,.86,.84],[.98,.58,.6],[1,.34,.46]],
  jaguar:[[0,.36,.36],[.22,.8,.78],[.48,1,1],[.68,.92,.96],[.82,.68,.82],[.93,.38,.56],[1,.16,.38]],
  tre:[[0,.5,.5],[.3,.85,.85],[.6,1,1],[.85,.9,.82],[.95,.68,.58],[1,.4,.34]],
  chach:[[0,.5,.5],[.2,.9,.9],[.5,1,1],[.8,.9,.88],[.92,.6,.56],[.98,.3,.28],[1,.15,.14]],
  kim:[[0,.45,.45],[.2,.85,.85],[.45,1,1],[.65,.85,.85],[.72,.5,.5],[.78,.22,.22],[.9,.1,.12],[1,.06,.08]],
  shovel:[[0,.32,.32],[.25,.7,.65],[.5,.95,.9],[.7,1,.85],[.85,.78,.6],[.95,.42,.36],[1,.2,.2]],
  arapaima:[[0,.45,.45],[.2,.8,.8],[.5,1,1],[.75,.95,.92],[.88,.75,.7],[.96,.45,.42],[1,.25,.22]],
  payara:[[0,.3,.3],[.22,.56,.72],[.48,.82,1],[.7,.86,.98],[.84,.66,.82],[.95,.34,.58],[1,.18,.46]]};
function tkShapeAt(P,t,k){if(t<=P[0][0])return P[0][k];for(let i=1;i<P.length;i++)if(t<=P[i][0]){const a=P[i-1],b=P[i],u=(t-a[0])/(b[0]-a[0]),pa=P[i-2]||a,pb=P[i+1]||b;
    const p0=pa[k],p1=a[k],p2=b[k],p3=pb[k];return Math.max(.02,.5*((2*p1)+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u*u*u))}return P[P.length-1][k]}
function tkGeom(sp,fat){const x0=48,x1=200,Lb=x1-x0,hh=sp.h*Lb/2,ph=hh*.3;const ht=hh*(.84+.2*fat),hb=hh*(.5+.62*fat),m=sp.mx,ny=sp.nose||0;
  const SH=TK_SHAPE[Object.keys(TK_SP).find(k=>TK_SP[k]===sp)];
  const prof=SH?(t,H,k)=>Math.max(1.2,H*tkShapeAt(SH,t,k)*(t>.95?Math.sqrt(Math.max(0,(1-t)/.05)):1)):(t,H)=>t<=m?ph+(H-ph)*Math.pow(Math.sin(t/m*Math.PI/2),1.1):Math.max(H*Math.pow(Math.cos((t-m)/(1-m)*Math.PI/2),sp.snout?.95:.7),1.2);
  const ts=[];for(let i=0;i<=48;i++)ts.push(i/48);
  const top=ts.map(t=>[x0+t*Lb,70-prof(t,ht,1)+ny*Math.pow(t,6)]),bot=ts.map(t=>[x0+t*Lb,70+prof(t,hb,2)+ny*Math.pow(t,6)]);
  return {x0,x1,Lb,hh,ph,ht,hb,ny,top,bot,ty:x=>{const t=(x-x0)/Lb;return 70-prof(Math.max(0,Math.min(1,t)),ht,1)+ny*Math.pow(Math.max(0,t),6)},by:x=>{const t=(x-x0)/Lb;return 70+prof(Math.max(0,Math.min(1,t)),hb,2)+ny*Math.pow(Math.max(0,t),6)}}}
function tkDefs(id,seed){return `<defs><filter id="w${id}" x="-10%" y="-20%" width="120%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="g${id}"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${seed+3}"/><feColorMatrix values="0 0 0 0 0.2  0 0 0 0 0.18  0 0 0 0 0.15  0 0 0 0.55 -0.12"/></filter></defs>`}
/* bản 271 (Nhân chọn): vẽ lại cá theo ảnh thật từng loài, màu đậm rõ, viền mảnh, không nét run.
   Hệ tọa độ 240x140, CY=70; t=0 gốc đuôi, t=1 chóp mõm. p:[t, mép lưng, mép bụng] (px).
   vây: [t đầu, t cuối, 1 lưng/0 bụng, cao, kiểu r mềm|s gai|a vây mỡ|p vây bụng|l chuỗi vây nhỏ, 1 = màu nhấn]
   m (miệng): c [t khóe, dy], u dy mép trên ở chóp, l [dx, dy] chóp hàm dưới, th răng, fang răng nanh */
const TKX0=52,TKX1=206,TKL=TKX1-TKX0,TKCY=70;
const TK_ART={
 rodong:{p:[[0,-9,9],[.15,-18,18],[.45,-28,27],[.7,-27,24],[.88,-19,17],[.97,-10,10],[1,-4,5]],tl:['round',22,26],
  f:[[.25,.82,1,11,'s'],[.02,.25,1,16,'r'],[.03,.42,0,15,'r'],[.62,.67,0,9,'p']],pec:[.78,.35,13],
  m:{c:[.93,4],u:1,l:[1,6],th:0},e:[.88,-8,4.6],c:{back:'#3f4a2c',mid:'#7f8a55',belly:'#e3dca5',fin:'#66704a',tail:'#5d6844',acc:'#66704a',eye:'#d8a530',ink:'#1f2416',pat:'#2a3020'},pat:['scales','spot'],spot:[[.03,-2,5],[.74,-6,4]]},
 chach:{p:[[0,-5,5],[.2,-8,8],[.5,-9,9],[.8,-8,8],[.92,-5,5],[.98,-2.5,2],[1,-1,1]],tl:['round',9,12],
  f:[[-.02,.45,1,7,'r'],[.45,.84,1,3,'s'],[-.02,.36,0,7,'r'],[.88,.9,0,0,'n']],pec:[.86,.3,6],
  m:{c:[.955,2],u:-.5,l:[-2,2.5],th:0},e:[.92,-3.5,2.4],c:{back:'#5a3f24',mid:'#a47a49',belly:'#ecd9ad',fin:'#6a4a2c',tail:'#5a3f24',acc:'#6a4a2c',eye:'#d7a23a',ink:'#2a1c10',pat:'#25170b'},pat:['zigzag'],snout:5},
 tre:{p:[[0,-8,8],[.25,-12,13],[.55,-13,14],[.78,-12,13],[.9,-10,10],[.97,-7,6],[1,-4,3]],tl:['round',13,18],
  f:[[.08,.78,1,9,'r'],[.03,.53,0,9,'r'],[.62,.66,0,6,'p']],pec:[.84,.5,9],
  m:{c:[.96,1],u:0,l:[0,3],th:0},e:[.93,-6,2.3],c:{back:'#4c4426',mid:'#b59a3e',belly:'#efe2b0',fin:'#6e5f2e',tail:'#5f5128',acc:'#6e5f2e',eye:'#c99a2a',ink:'#221d0e',pat:'#f6ecc0'},pat:['dotrows'],bar:[4,15,1.2]},
 goby:{p:[[0,-9,9],[.2,-14,15],[.5,-17,18],[.75,-17,17],[.88,-15,13],[.96,-10,8],[1,-4,6]],tl:['round',18,22],
  f:[[.52,.66,1,12,'s'],[.14,.42,1,14,'r'],[.14,.4,0,12,'r'],[.66,.71,0,9,'p']],pec:[.79,.4,12],
  m:{c:[.91,4],u:-1,l:[3,6],th:0},e:[.89,-12,3.6],c:{back:'#3b2c1f',mid:'#8a6a45',belly:'#e8d7b0',fin:'#5c4630',tail:'#4e3b28',acc:'#5c4630',eye:'#c8962e',ink:'#1c140c',pat:'#21160c'},pat:['marble']},
 kim:{p:[[0,-5,5],[.3,-7,7],[.6,-7.5,7],[.78,-6.5,5.5],[.84,-4.5,3.5],[.9,-2,1.5],[1,-.6,.6]],tl:['fork',13,16],
  f:[[.03,.2,1,9,'r',1],[.03,.22,0,9,'r',1],[.48,.52,0,6,'p']],pec:[.76,.2,8],
  m:{c:[.82,1],u:-.5,l:[2,1],th:.8,beak:1},e:[.8,-2.5,2.8],c:{back:'#3d6b4a',mid:'#a9c6b0',belly:'#eef3ee',fin:'#88a690',tail:'#6f9078',acc:'#1d2a22',eye:'#e8d15a',ink:'#14221a',pat:'#1d2a22'},pat:['stripeH1']},
 snakehead:{p:[[0,-10,10],[.2,-15,16],[.5,-16,17],[.75,-15,15],[.88,-12,12],[.96,-8,8],[1,-3,4]],tl:['round',19,30],
  f:[[-.02,.66,1,12,'r'],[-.02,.46,0,12,'r'],[.68,.73,0,8,'p']],pec:[.8,.4,11],
  m:{c:[.86,4],u:0,l:[1,4],th:1},e:[.935,-6,3.6],c:{back:'#232733',mid:'#4a5068',belly:'#f0efe8',fin:'#262a36',tail:'#232733',acc:'#262a36',eye:'#d1442b',ink:'#10121a',pat:'#0b0c12'},pat:['stripeH2']},
 knife:{p:[[0,-3,4],[.2,-8,12],[.45,-18,22],[.62,-24,22],[.78,-20,17],[.9,-11,10],[.97,-6,5],[1,-3,2]],tl:['round',6,10],
  f:[[.5,.56,1,9,'r'],[-.04,.78,0,10,'r'],[.82,.84,0,3,'p']],pec:[.84,.45,9],
  m:{c:[.88,1],u:-1,l:[1,2],th:0},e:[.93,-4,3],c:{back:'#5d6670',mid:'#b8c0c8',belly:'#eef0f2',fin:'#8a929b',tail:'#7a828b',acc:'#8a929b',eye:'#d9b25a',ink:'#22272c',pat:'#111418'},pat:['ocelli']},
 datnoid:{p:[[0,-9,9],[.15,-20,20],[.42,-35,32],[.65,-37,32],[.82,-30,26],[.93,-17,16],[1,-5,6]],tl:['round',24,28],
  f:[[.42,.75,1,16,'s'],[.12,.42,1,16,'r'],[.1,.36,0,15,'r'],[.6,.66,0,12,'p']],pec:[.76,.3,14],
  m:{c:[.95,4],u:0,l:[1,6],th:0},e:[.86,-12,4.5],c:{back:'#8a6a1c',mid:'#e0b545',belly:'#f6e3a3',fin:'#2a2216',tail:'#c9a13d',acc:'#2a2216',eye:'#d6922a',ink:'#211a0c',pat:'#17130b'},pat:['barsV'],bars:[.05,.24,.42,.6,.8]},
 piranha:{p:[[0,-10,10],[.1,-17,18],[.3,-35,37],[.5,-43,42],[.68,-41,38],[.82,-33,33],[.92,-21,27],[.98,-10,21],[1,-3,16]],tl:['fork',34,30,1],
  f:[[.37,.52,1,22,'r'],[.11,.17,1,8,'a'],[.08,.36,0,19,'r',1],[.5,.56,0,10,'p',1]],pec:[.78,.25,14],
  m:{c:[.9,12],u:6,l:[4,14],th:1.4,under:1},e:[.87,-14,5.2],bf:.3,c:{back:'#5f6d75',mid:'#98a6ad',belly:'#e03c26',fin:'#66717a',tail:'#5d6870',acc:'#d63322',eye:'#c8322a',ink:'#1e2326',pat:'#eef3f6'},pat:['speck']},
 bichir:{p:[[0,-6,6],[.3,-9,9],[.6,-10,10],[.85,-9,9],[.95,-7,6],[1,-4,3]],tl:['round',10,18],
  f:[[0,.62,1,7,'l'],[-.02,.2,0,8,'r']],pec:[.84,.45,13,1],
  m:{c:[.97,2],u:-.5,l:[0,3],th:0},e:[.94,-4,2.6],c:{back:'#4b5236',mid:'#8b9168',belly:'#e3dfc0',fin:'#5d6440',tail:'#4b5236',acc:'#5d6440',eye:'#c99a2a',ink:'#1d2014',pat:'#2a2e1c'},pat:['ganoid'],nostril:1},
 gar:{p:[[0,-7,7],[.2,-11,11],[.5,-13,13],[.72,-12,11],[.79,-8,6],[.84,-5,3.5],[1,-2,1.5]],tl:['round',16,24],
  f:[[.02,.14,1,13,'r',1],[.02,.16,0,13,'r',1],[.4,.45,0,9,'p']],pec:[.72,.5,10],
  m:{c:[.8,1],u:0,l:[0,2],th:1,beak:1},e:[.79,-5,2.8],c:{back:'#4d5a36',mid:'#93a06a',belly:'#efe9cc',fin:'#5a5f3a',tail:'#4d5a36',acc:'#5a5f3a',eye:'#d8b24a',ink:'#1e2414',pat:'#2b311c'},pat:['ganoid','finspots']},
 shovel:{p:[[0,-7,7],[.25,-14,13],[.5,-15,14],[.72,-13,11],[.86,-9,7],[.96,-5,4],[1,-3,2]],tl:['fork',26,30],
  f:[[.55,.68,1,18,'r',1],[.12,.28,1,6,'a'],[.12,.26,0,12,'r'],[.42,.47,0,9,'p']],pec:[.78,.5,12],
  m:{c:[.94,1],u:0,l:[-2,2],th:0},e:[.86,-6,2.6],c:{back:'#3f4650',mid:'#9aa3ad',belly:'#f4f4f0',fin:'#cf3a22',tail:'#e0442a',acc:'#cf3a22',eye:'#d8b24a',ink:'#1a1e24',pat:'#141820'},pat:['spots','stripeH2'],barb:[3,30]},
 jaguar:{p:[[0,-10,10],[.15,-21,20],[.4,-30,29],[.65,-31,27],[.82,-26,21],[.93,-16,13],[1,-5,6]],tl:['round',24,26],
  f:[[.3,.78,1,10,'s'],[-.06,.3,1,20,'r'],[-.06,.3,0,18,'r'],[.58,.64,0,12,'p']],pec:[.74,.2,14],
  m:{c:[.91,4],u:0,l:[2,6],th:.8},e:[.85,-10,4.6],c:{back:'#6d6a5a',mid:'#c9c1a0',belly:'#efe9d4',fin:'#8e8668',tail:'#8e8668',acc:'#8e8668',eye:'#d8642a',ink:'#1d1b14',pat:'#121108'},pat:['jaguar']},
 oscar:{p:[[-.02,-12,12],[.12,-25,23],[.35,-37,36],[.6,-39,34],[.78,-34,28],[.9,-24,19],[.97,-13,11],[1,-5,6]],tl:['round',27,30],
  f:[[.3,.76,1,9,'s'],[-.08,.32,1,21,'r'],[-.08,.32,0,19,'r'],[.58,.64,0,10,'p']],pec:[.74,.15,15],
  m:{c:[.92,5],u:1,l:[2,7],th:0,lips:1},e:[.85,-12,5],c:{back:'#2e2a28',mid:'#4f4843',belly:'#5e544b',fin:'#34302c',tail:'#34302c',acc:'#34302c',eye:'#e0882a',ink:'#161210',pat:'#e8642a'},pat:['blot','ocel']},
 catfish:{p:[[0,-9,9],[.2,-18,16],[.45,-24,22],[.65,-25,22],[.82,-21,17],[.94,-14,11],[1,-6,4]],tl:['fork',28,30],
  f:[[.55,.68,1,22,'r',1],[.14,.3,1,10,'a'],[.12,.28,0,14,'r'],[.42,.48,0,11,'p']],pec:[.82,.55,14],
  m:{c:[.95,2],u:0,l:[0,4],th:0},e:[.88,-9,3],c:{back:'#24262b',mid:'#3c4048',belly:'#f6f4ee',fin:'#2c2f36',tail:'#e0482a',acc:'#e0482a',eye:'#d8b24a',ink:'#101216',pat:'#f6f4ee'},pat:['whiteband'],barb:[3,34]},
 peacock:{p:[[0,-9,9],[.18,-17,16],[.45,-25,22],[.68,-26,22],[.85,-20,16],[.95,-11,8],[1,-4,4]],tl:['round',22,26],
  f:[[.45,.75,1,14,'s'],[.08,.45,1,18,'r'],[.08,.32,0,14,'r',1],[.6,.66,0,12,'p',1]],pec:[.78,.3,13],
  m:{c:[.9,4],u:0,l:[4,6],th:0,under:1},e:[.87,-9,4.4],c:{back:'#556b25',mid:'#d9c64a',belly:'#f6eca4',fin:'#6a7a35',tail:'#7a8a3c',acc:'#e05a2a',eye:'#d8322a',ink:'#1c220c',pat:'#18200a'},pat:['barsV','ocel'],bars:[.28,.5,.72]},
 arowana:{p:[[-.02,-12,13],[.08,-15,20],[.25,-17,24],[.5,-17,21],[.75,-15,16],[.9,-12,10],[.97,-8,3],[1,-6,-2]],tl:['fan',25,36],
  f:[[-.04,.22,1,17,'r'],[-.04,.46,0,19,'r'],[.55,.6,0,8,'p']],pec:[.79,.45,20],
  m:{c:[.84,5],u:-6,l:[2,-6],th:0,up:1},e:[.91,-7,5],c:{back:'#3f6b3a',mid:'#93b36a',belly:'#efe7b0',fin:'#7c8a4a',tail:'#7c8a4a',acc:'#7c8a4a',eye:'#d7b04a',ink:'#182414',pat:'#f2e39a'},pat:['bigscale'],barb:[2,10,1]},
 wolf:{p:[[0,-9,9],[.2,-14,14],[.5,-17,17],[.75,-17,16],[.88,-15,13],[.96,-10,9],[1,-4,6]],tl:['round',20,24],
  f:[[.4,.56,1,15,'r'],[.12,.28,0,12,'r'],[.52,.58,0,10,'p']],pec:[.8,.4,12],
  m:{c:[.88,5],u:0,l:[3,7],th:1.2,under:1},e:[.88,-8,3.6],c:{back:'#3c3424',mid:'#8a7a52',belly:'#e8dcb4',fin:'#5a4d34',tail:'#4c412c',acc:'#5a4d34',eye:'#d8642a',ink:'#1a160c',pat:'#1d180c'},pat:['marble','eyelines']},
 pike:{p:[[0,-7,7],[.12,-11,11],[.35,-13,13],[.65,-12,12],[.82,-10,9],[.92,-6,5],[1,-2,3]],tl:['fork',20,26],
  f:[[.08,.22,1,13,'r',1],[.07,.2,0,12,'r',1],[.44,.49,0,9,'p',1]],pec:[.76,.5,10],
  m:{c:[.82,3],u:-.5,l:[2,3.5],th:.7,under:1},e:[.85,-5,3.4],c:{back:'#2f4a26',mid:'#7a9a48',belly:'#f0ecc4',fin:'#8a7a3a',tail:'#7a6a34',acc:'#c06a32',eye:'#e0b84a',ink:'#14200f',pat:'#e6eaa8'},pat:['beans']},
 tiger:{p:[[0,-8,8],[.15,-13,13],[.45,-19,18],[.7,-19,16],[.86,-14,12],[.95,-8,6],[1,-3,3]],tl:['fork',30,32,1],
  f:[[.48,.6,1,22,'r'],[.1,.15,1,7,'a'],[.12,.3,0,14,'r',1],[.46,.52,0,10,'p',1]],pec:[.8,.4,12,0,1],
  m:{c:[.9,2],u:0,l:[2,3],th:1.6,fang:1},e:[.89,-5,4],c:{back:'#5c6a72',mid:'#d7dee2',belly:'#f6f7f8',fin:'#9aa3a8',tail:'#e2442a',acc:'#e2662a',eye:'#e8c04a',ink:'#1a1e22',pat:'#1c2125'},pat:['stripes']},
 payara:{p:[[0,-8,8],[.15,-14,15],[.45,-22,24],[.7,-23,22],[.85,-18,16],[.95,-10,8],[1,-3,2]],tl:['fork',30,30,1],
  f:[[.42,.52,1,18,'r'],[.1,.14,1,7,'a'],[.1,.36,0,14,'r'],[.5,.55,0,10,'p']],pec:[.8,.45,14],
  m:{c:[.9,1],u:1,l:[3,0],th:0,fang:2,up:1},e:[.9,-6,4.2],c:{back:'#4f6470',mid:'#c9d3d8',belly:'#f5f7f8',fin:'#a9b4ba',tail:'#8a979e',acc:'#a9b4ba',eye:'#e0b23a',ink:'#182026',pat:'#14181c'},pat:['humeral']},
 arapaima:{p:[[0,-9,10],[.15,-15,16],[.45,-17,18],[.75,-16,15],[.9,-12,10],[.97,-7,5],[1,-4,2]],tl:['round',18,22],
  f:[[-.02,.24,1,14,'r',1],[-.02,.26,0,14,'r',1],[.58,.62,0,7,'p']],pec:[.86,.5,10],
  m:{c:[.93,0],u:-2,l:[1,-1],th:0,up:1},e:[.92,-5,2.8],c:{back:'#36463a',mid:'#7a8a6a',belly:'#d9d6b8',fin:'#5a4a3a',tail:'#a8322a',acc:'#a8322a',eye:'#d8b24a',ink:'#151c16',pat:'#c0302a'},pat:['bigscale','redrear']},
 barracuda:{p:[[0,-6,6],[.2,-10,10],[.5,-13,13],[.75,-12,11],[.88,-8,7],[.96,-4,4],[1,-1.5,2]],tl:['fork',24,26],
  f:[[.5,.6,1,14,'s'],[.16,.28,1,12,'r'],[.18,.3,0,10,'r'],[.4,.45,0,8,'p']],pec:[.78,.3,10],
  m:{c:[.84,2],u:0,l:[4,3],th:1.3,under:1},e:[.86,-4,3.6],c:{back:'#3a4a58',mid:'#c3ccd4',belly:'#f4f6f8',fin:'#7a8792',tail:'#5a6772',acc:'#7a8792',eye:'#e8d06a',ink:'#141a20',pat:'#1a2028'},pat:['barsV','spots'],bars:[.15,.3,.45,.6]},
 grouper:{p:[[0,-11,11],[.15,-21,20],[.42,-31,29],[.68,-31,27],[.85,-25,21],[.95,-14,13],[1,-5,7]],tl:['round',24,28],
  f:[[.42,.82,1,11,'s'],[.08,.42,1,15,'r'],[.08,.32,0,14,'r'],[.6,.66,0,12,'p']],pec:[.76,.3,15],
  m:{c:[.88,5],u:0,l:[3,7],th:.6,under:1},e:[.88,-11,4],c:{back:'#5a4a22',mid:'#b0953e',belly:'#e9d9a0',fin:'#d8b23a',tail:'#c9a332',acc:'#d8b23a',eye:'#d8a12a',ink:'#1d180a',pat:'#2a220c'},pat:['marble','finspots']}
};
function tkSmoothP(pts){let d=`M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;for(let i=0;i<pts.length-1;i++){const p0=pts[i-1]||pts[i],p1=pts[i],p2=pts[i+1],p3=pts[i+2]||p2;d+=` C${(p1[0]+(p2[0]-p0[0])/6).toFixed(1)},${(p1[1]+(p2[1]-p0[1])/6).toFixed(1)} ${(p2[0]-(p3[0]-p1[0])/6).toFixed(1)},${(p2[1]-(p3[1]-p1[1])/6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`}return d}
function tkArt(spk,fat,dead,mk){const sp=TK_SP[spk]||TK_SP.piranha;mk=TK_MORPH[mk]?mk:'base';const q=Math.round(Math.max(0,Math.min(1,fat))*10)/10;const key='v2|'+spk+'|'+mk+'|'+q+'|'+(dead?1:0);if(TKA[key])return TKA[key];
  const P=TK_ART[spk]||TK_ART.piranha,M=TK_MORPH[mk].c||{},c=Object.assign({},P.c,M);if(mk!=='base'){c.acc=M.fin||c.acc;c.tail=M.tail||c.tail}
  if(dead){['back','mid','belly','fin','tail','acc'].forEach(k=>{c[k]=tkShade(tkGrey(c[k]),.25)})}
  const id='k'+spk.slice(0,4)+mk.slice(0,2)+Math.round(q*10)+(dead?'d':''),X=t=>TKX0+t*TKL,CY=TKCY,pr=P.p;
  const fz=t=>{const w=Math.sin(Math.max(0,Math.min(1,(t-.12)/.72))*Math.PI);return 1+(q-.6)*.22*w};
  const it=(t,i)=>{t=Math.max(pr[0][0],Math.min(1,t));for(let j=0;j<pr.length-1;j++)if(t>=pr[j][0]&&t<=pr[j+1][0]){const u=(t-pr[j][0])/(pr[j+1][0]-pr[j][0]);const v=pr[j][i]+(pr[j+1][i]-pr[j][i])*u;return CY+(i===2?v*fz(t):v)}return CY};
  const ty=t=>it(t,1),by=t=>it(t,2);
  const top=pr.map(r=>[X(r[0]),CY+r[1]]),bot=pr.map(r=>[X(r[0]),by(r[0])]);
  const body=tkSmoothP(top)+' L'+tkSmoothP(bot.slice().reverse()).slice(1)+' Z';
  const sw=1.5,ink=c.ink,inkW=w=>`stroke="${ink}" stroke-width="${w}" stroke-linejoin="round"`,inkS=inkW(sw);
  /* đuôi */
  const [tt,th,tw,band]=P.tl,tb=X(pr[0][0])+3,h0=Math.abs(pr[0][1]);let tail;
  if(tt==='fork')tail=`M${tb},${CY-h0} C${tb-tw*.4},${CY-th*.6} ${tb-tw*.8},${CY-th} ${tb-tw},${CY-th-3} Q${tb-tw*.72},${CY-th*.25} ${tb-tw*.6},${CY} Q${tb-tw*.72},${CY+th*.25} ${tb-tw},${CY+th+3} C${tb-tw*.8},${CY+th} ${tb-tw*.4},${CY+th*.6} ${tb},${CY+h0} Z`;
  else if(tt==='fan')tail=`M${tb},${CY-h0} L${tb-tw*.62},${CY-th} Q${tb-tw-5},${CY} ${tb-tw*.62},${CY+th} L${tb},${CY+h0} Z`;
  else tail=`M${tb},${CY-h0} C${tb-tw*.35},${CY-th} ${tb-tw},${CY-th*.95} ${tb-tw},${CY} C${tb-tw},${CY+th*.95} ${tb-tw*.35},${CY+th} ${tb},${CY+h0} Z`;
  const tailRays=[...Array(7)].map((_,i)=>{const a=-.75+i*.25;return `M${tb-2},${CY} L${(tb-tw*.92*Math.cos(a*.6)).toFixed(1)},${(CY+th*Math.sin(a)*1.05).toFixed(1)}`}).join(' ');
  const tailSvg=`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420" viewBox="0 0 240 140"><defs><clipPath id="t${id}"><path d="${tail}"/></clipPath></defs><path d="${tail}" fill="${c.tail}"/><g clip-path="url(#t${id})"><path d="${tailRays}" stroke="${ink}" stroke-width=".6" opacity=".3" fill="none"/>${band?`<path d="${tail}" fill="none" stroke="${tkShade(c.ink,.08)}" stroke-width="7" opacity=".85"/>`:''}${P.pat.includes('ocel')?`<circle cx="${tb-3}" cy="${CY-3}" r="6" fill="#f08a2a" stroke="#111" stroke-width="2"/>`:''}${P.pat.includes('finspots')?[...Array(10)].map((_,i)=>`<circle cx="${tb-4-(i*7)%(tw-6)}" cy="${CY-th*.7+(i*11)%(th*1.4)}" r="1.6" fill="${c.pat}" opacity=".7"/>`).join(''):''}</g><path d="${tail}" fill="none" ${inkS}/></svg>`;
  /* vây */
  const fins=P.f.filter(x=>x[4]!=='n').map(([a,b,up,h,kind,acc])=>{const xa=X(a),xb=X(b),ya=up?ty(a):by(a),yb=up?ty(b):by(b),s=up?-1:1;let d;
    if(kind==='p')d=`M${xb+1},${yb-s} Q${xa+1},${ya+s*h*.35} ${xa-h*.55},${ya+s*h} Q${xa-h*.1},${ya+s*h*.35} ${xa-2},${ya-s} Z`;
    else if(kind==='a')d=`M${xa},${ya-s} Q${(xa+xb)/2+2},${ya+s*h*1.4} ${xb},${yb-s} Z`;
    else if(kind==='l'){const n=Math.max(4,Math.round((xb-xa)/12));d='';for(let i=0;i<n;i++){const t0=a+(b-a)*i/n,t1=t0+(b-a)/n*.75,x0=X(t0),x1=X(t1),y0=ty(t0),y1=ty(t1);d+=`M${x0},${y0+1} L${x0+1},${y0-h} Q${x1},${y1-h*.7} ${x1},${y1+1} Z `}}
    else if(kind==='s'){const n=Math.max(3,Math.round((xb-xa)/7));d=`M${xb},${yb-s}`;for(let i=0;i<=n;i++){const tt2=b-(b-a)*i/n,x=X(tt2),y=up?ty(tt2):by(tt2);d+=` L${(x-1).toFixed(1)},${(y+s*h).toFixed(1)} L${(x-3.5).toFixed(1)},${(y+s*h*.55).toFixed(1)}`}d+=` L${xa},${ya-s} Z`}
    else d=`M${xb+2},${yb-s} C${xb-(xb-xa)*.15},${yb+s*h*1.05} ${xa+(xb-xa)*.35},${ya+s*h*1.2} ${xa-6},${ya+s*h*.85} Q${xa-3},${ya+s*3} ${xa},${ya-s} Z`;
    return `<path d="${d}" fill="${acc?c.acc:c.fin}" ${inkW(1.2)}/>`}).join('');
  /* vây ngực */
  const [pt,pf,pl,lobe]=P.pec,px=X(pt),py=CY+(by(pt)-CY)*pf;
  const pec=lobe?`M${px+2},${py-3} Q${px-pl*.3},${py-4} ${px-pl},${py+pl*.35} Q${px-pl*.4},${py+pl*.7} ${px+2},${py+3} Z`:`M${px},${py-2} Q${px-pl*.6},${py+pl*.15} ${px-pl*1.25},${py+pl*.55} Q${px-pl*.5},${py+pl*.55} ${px+1},${py+3} Z`;
  /* miệng */
  const m=P.m,mcx=X(m.c[0]),mcy=CY+m.c[1],tipU=[TKX1+(m.beak?0:0),CY+m.u],tipL=[TKX1+m.l[0],CY+m.l[1]];
  const throat=[X(m.c[0]-.03),by(m.c[0]-.03)],chin=[TKX1+m.l[0]-3,by(.985)+(m.under?3:0)];
  const jawPath=m.beak?`M${tipL[0]},${tipL[1]} L${mcx},${mcy} L${mcx},${mcy+2.5} Q${(mcx+tipL[0])/2},${mcy+3} ${tipL[0]},${tipL[1]+.8} Z`
    :`M${tipL[0]},${tipL[1]} L${mcx},${mcy} Q${throat[0]+2},${(mcy+throat[1])/2} ${throat[0]},${throat[1]} Q${(throat[0]+chin[0])/2},${Math.max(throat[1],chin[1])+1} ${chin[0]},${chin[1]} Q${tipL[0]+1},${(chin[1]+tipL[1])/2} ${tipL[0]},${tipL[1]} Z`;
  const cav=`M${tipU[0]},${tipU[1]} L${mcx},${mcy} L${tipL[0]},${tipL[1]+4} Z`;
  const tooth=(x,y,s,dir)=>`M${(x-s*.8).toFixed(1)},${y.toFixed(1)} L${x.toFixed(1)},${(y+dir*s*2.4).toFixed(1)} L${(x+s*.8).toFixed(1)},${y.toFixed(1)}Z`;
  const nT=m.th?Math.max(3,Math.round((TKX1-mcx)/(4+m.th*1.5))):0;
  const teethU=nT?[...Array(nT)].map((_,i)=>{const f=(i+.5)/nT,x=tipU[0]+(mcx-tipU[0])*f,y=tipU[1]+(mcy-tipU[1])*f;return tooth(x,y+.3,m.th,1)}).join(' '):'';
  const teethL=nT?[...Array(nT)].map((_,i)=>{const f=(i+.3)/nT,x=tipL[0]+(mcx-tipL[0])*f,y=tipL[1]+(mcy-tipL[1])*f;return tooth(x-1.5,y-.3,m.th,-1)}).join(' '):'';
  const fangs=m.fang?(m.fang===2?`<path d="M${tipL[0]-5},${tipL[1]} L${tipL[0]-3.5},${tipL[1]-12} L${tipL[0]-1.5},${tipL[1]} Z" fill="#fbfaf2" stroke="${ink}" stroke-width=".6"/>`:`${tooth(tipU[0]-5,tipU[1]+.5,2.2,1)} ${tooth(tipU[0]-11,tipU[1]+1.5,2,1)}`):'';
  /* mắt dữ: lòng đen nhỏ, mày nhíu */
  const [et,edy,er]=P.e,ex=X(et),ey=CY+edy;
  const brow=`M${ex-er*1.9},${ey-er*1.4} Q${ex},${ey-er*1.5} ${ex+er*1.7},${ey-er*.2} L${ex+er*1.5},${ey-er*.95} Q${ex-er*.2},${ey-er*2.2} ${ex-er*1.7},${ey-er*2.05} Z`;
  const eye=dead?`<path d="M${ex-er*.8},${ey-er*.8} L${ex+er*.8},${ey+er*.8} M${ex+er*.8},${ey-er*.8} L${ex-er*.8},${ey+er*.8}" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>`
    :`<circle cx="${ex}" cy="${ey}" r="${er}" fill="${c.eye}" stroke="${ink}" stroke-width="1.2"/><circle cx="${ex+er*.2}" cy="${ey+er*.05}" r="${er*.46}" fill="#0d0d0d"/><circle cx="${ex+er*.42}" cy="${ey-er*.35}" r="${er*.17}" fill="#fff"/><path d="${brow}" fill="${ink}" opacity=".85"/>`;
  /* hoa văn */
  let r0=spk.length*97+13;const R=()=>{r0=(r0*9301+49297)%233280;return r0/233280};const pat=[],pc=c.pat;
  const has=k=>P.pat.includes(k);
  if(has('speck'))for(let i=0;i<80;i++){const t=.05+R()*.82;pat.push(`<circle cx="${X(t).toFixed(1)}" cy="${(ty(t)+R()*(CY+6-ty(t))).toFixed(1)}" r="${(.5+R()*1.1).toFixed(2)}" fill="${pc}" opacity=".8"/>`)}
  if(has('scales')||has('bigscale')||has('ganoid')){const big=has('bigscale'),gan=has('ganoid'),st=big?.075:gan?.05:.045,rh=big?7:gan?5:4.5;for(let t=.03;t<.84;t+=st)for(let y=CY-26;y<CY+26;y+=rh){const row=Math.round((y-CY+26)/rh),x=X(t+(row%2?st/2:0));if(y<ty(t)-2||y>by(t)+2)continue;pat.push(gan?`<path d="M${x},${y-rh*.55} l${rh*.7},${rh*.55} l${-rh*.7},${rh*.55} l${-rh*.7},${-rh*.55}Z" fill="none" stroke="${ink}" stroke-width=".55" opacity=".35"/>`:`<path d="M${x.toFixed(1)},${(y-rh*.6).toFixed(1)} a${rh*.75},${rh*.75} 0 0 1 0,${(rh*1.2).toFixed(1)}" fill="none" stroke="${big?pc:ink}" stroke-width="${big?1:.6}" opacity="${big?.75:.35}"/>`)}}
  if(has('redrear'))pat.push(`<path d="M${X(-.05)},0 L${X(.3)},0 Q${X(.42)},${CY} ${X(.3)},140 L${X(-.05)},140 Z" fill="${pc}" opacity=".55"/>`);
  if(has('spot'))(P.spot||[]).forEach(([t,dy,r])=>pat.push(`<circle cx="${X(t)}" cy="${CY+dy}" r="${r}" fill="${pc}" opacity=".85"/>`));
  if(has('zigzag'))for(let k=0;k<3;k++){let d=`M${X(.02)},${CY-5+k*4}`;for(let t=.02;t<.9;t+=.035)d+=` L${X(t+.0175).toFixed(1)},${(CY-5+k*4+(Math.round(t/.035)%2?-2.4:2.4)).toFixed(1)}`;pat.push(`<path d="${d}" fill="none" stroke="${pc}" stroke-width="1.3" opacity=".8"/>`)}
  if(has('dotrows'))for(let t=.08;t<.86;t+=.05)for(let y=-8;y<=6;y+=3.5)pat.push(`<circle cx="${X(t)}" cy="${CY+y}" r=".8" fill="${pc}" opacity=".85"/>`);
  if(has('marble'))for(let i=0;i<16;i++){const t=.04+R()*.82,y=ty(t)+R()*(by(t)-ty(t))*.75,rx=3+R()*6,ry=2+R()*4;const n=8,pts=[];for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,qq=.6+R()*.6;pts.push([X(t)+Math.cos(a)*rx*qq,y+Math.sin(a)*ry*qq])}pat.push(`<path d="${tkSmoothP(pts)} Z" fill="${pc}" opacity=".75"/>`)}
  if(has('stripeH1'))pat.push(`<path d="M${X(0)},${CY} L${X(.8)},${CY-1}" stroke="${pc}" stroke-width="2.2" opacity=".85"/>`);
  if(has('stripeH2'))pat.push(`<path d="M${X(0)},${CY-1} Q${X(.5)},${CY+1} ${X(.93)},${CY-4}" stroke="${pc}" stroke-width="${spk==='shovel'?2:5}" fill="none" stroke-linecap="round" opacity=".92"/>`);
  if(has('stripes'))for(let k=0;k<6;k++){const y=CY-13+k*4.2;pat.push(`<path d="M${X(.02)},${y} Q${X(.45)},${y+1} ${X(.86)},${y+k*.3}" stroke="${pc}" stroke-width=".9" fill="none" opacity=".8"/>`)}
  if(has('ocelli'))for(let i=0;i<6;i++){const t=.12+i*.09,y=by(t)-6-i*.5;pat.push(`<circle cx="${X(t)}" cy="${y}" r="3.2" fill="${pc}" stroke="#fff" stroke-width="1.2"/>`)}
  if(has('barsV'))(P.bars||[]).forEach(t=>pat.push(`<path d="M${X(t)},0 L${X(t+.07)},0 L${X(t+.05)},140 L${X(t-.02)},140 Z" fill="${pc}" opacity=".85"/>`));
  if(has('spots'))for(let i=0;i<34;i++){const t=.04+R()*.82,y=ty(t)+R()*(CY+4-ty(t));pat.push(`<circle cx="${X(t).toFixed(1)}" cy="${y.toFixed(1)}" r="${(1+R()*1.3).toFixed(2)}" fill="${pc}" opacity=".85"/>`)}
  if(has('jaguar')){[.12,.27,.42,.57,.7].forEach((t,i)=>pat.push(`<ellipse cx="${X(t)}" cy="${CY+2-i*.5}" rx="${5-i*.3}" ry="${4.5}" fill="${pc}" opacity=".9"/>`));for(let i=0;i<40;i++){const t=.04+R()*.8,y=ty(t)+R()*(by(t)-ty(t))*.8;pat.push(`<circle cx="${X(t).toFixed(1)}" cy="${y.toFixed(1)}" r="${(.8+R()*1).toFixed(2)}" fill="${pc}" opacity=".7"/>`)}}
  if(has('blot')){[[.15,-14,12,9],[.3,6,14,8],[.42,-22,9,7],[.5,10,11,9],[.62,-8,10,8],[.7,18,8,6],[.25,-28,7,5],[.55,-30,8,5],[.08,8,7,6]].forEach(([t,y,rx,ry])=>{const n=9,pts=[];for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,qq=.6+R()*.6;pts.push([X(t)+Math.cos(a)*rx*qq*1.2,CY+y+Math.sin(a)*ry*qq])}pat.push(`<path d="${tkSmoothP(pts)} Z" fill="${pc}" opacity=".95"/>`)})}
  if(has('ocel'))pat.push(`<circle cx="${X(.04)}" cy="${CY-4}" r="6.5" fill="#f08a2a" stroke="#111" stroke-width="2"/>`);
  if(has('whiteband'))pat.push(`<path d="M${X(-.02)},${CY+2} Q${X(.5)},${CY+5} ${X(1)},${CY+2} L${X(1)},${CY+9} Q${X(.5)},${CY+12} ${X(-.02)},${CY+6} Z" fill="${pc}" opacity=".95"/>`);
  if(has('beans'))for(let i=0;i<36;i++){const t=.04+R()*.78,y=ty(t)+2+R()*(by(t)-ty(t)-6);pat.push(`<ellipse cx="${X(t).toFixed(1)}" cy="${y.toFixed(1)}" rx="2.3" ry="1.2" fill="${pc}" opacity=".85" transform="rotate(${(R()*40-20).toFixed(0)} ${X(t).toFixed(1)} ${y.toFixed(1)})"/>`)}
  if(has('humeral'))pat.push(`<ellipse cx="${X(.72)}" cy="${CY-3}" rx="5" ry="6" fill="${pc}" opacity=".9"/>`);
  if(has('eyelines'))pat.push(`<path d="M${ex-er},${ey+er} l-7,6 M${ex-er*.5},${ey+er*1.2} l-3,8 M${ex+er*.2},${ey+er*1.2} l1,8" stroke="${pc}" stroke-width="1.4" opacity=".8" stroke-linecap="round"/>`);
  /* bụng sáng theo đường cong thân */
  const bf=P.bf==null?.18:P.bf,bpts=[];for(let t=-.1;t<=1.06;t+=.06)bpts.push([X(t),CY+(by(Math.min(1,t))-CY)*bf]);
  const bellyP=tkSmoothP(bpts)+` L240,140 L0,140 Z`;const midP=(()=>{const pts=[];for(let t=-.1;t<=1.06;t+=.06)pts.push([X(t),ty(Math.min(1,t))+(CY-ty(Math.min(1,t)))*.5]);return tkSmoothP(pts)+` L240,140 L0,140 Z`})();
  const snout=P.snout?`<path d="M${TKX1-1},${CY-1.4} Q${TKX1+P.snout},${CY-1} ${TKX1+P.snout+1},${CY+.3} Q${TKX1+P.snout*.5},${CY+1.4} ${TKX1-1},${CY+1.2} Z" fill="${c.mid}" ${inkW(1)}/>`:'';
  const barbN=P.barb?P.barb[0]:0,bl=P.barb?P.barb[1]:0;
  const barbs=barbN?[...Array(barbN)].map((_,i)=>P.barb[2]?`M${tipL[0]-1},${tipL[1]+1} q${bl*.5},${-2-i*2} ${bl},${-4-i*3}`:`M${TKX1-3-i*3},${CY+1+i*2} q${bl*.4},${bl*.12} ${bl*.3-i*3},${bl*.62+i*2}`).join(' '):'';
  const barbU=spk==='tre'?`M${TKX1-1},${CY-2} q6,-2 12,2 M${TKX1-3},${CY+2} q4,6 2,13 M${TKX1-6},${CY+3} q1,7 -3,12 M${TKX1-9},${CY+3} q-1,6 -6,10`:'';
  const nostril=P.nostril?`<path d="M${TKX1-3},${CY-3} l4,-2" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>`:'';
  const gt=Math.min(.9,m.c[0]-.05),gx=X(gt),gill=`M${gx},${ty(gt)+3} Q${X(gt-.055)},${CY+2} ${gx},${by(gt)-3}`;
  const bodySvg=`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420" viewBox="0 0 240 140"><defs><clipPath id="b${id}"><path d="${body}"/></clipPath></defs>
${fins}<path d="${body}" fill="${c.back}"/><g clip-path="url(#b${id})"><path d="${midP}" fill="${c.mid}"/><path d="${bellyP}" fill="${c.belly}"/>${pat.join('')}<path d="M${X(.1)},${ty(.1)+3} Q${X(.5)},${ty(.5)+2.5} ${X(.86)},${ty(.86)+3}" stroke="#fff" stroke-width="2" opacity=".28" fill="none" stroke-linecap="round"/><path d="${cav}" fill="#3a1418"/></g>
<path d="${body}" fill="none" ${inkS}/><path d="${gill}" fill="none" stroke="${ink}" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>${snout}${nostril}
<path d="M${tipU[0]},${tipU[1]} L${mcx},${mcy}" stroke="${ink}" stroke-width="1.2" stroke-linecap="round"/>${teethU?`<path d="${teethU}" fill="#fbfaf2" stroke="${ink}" stroke-width=".45"/>`:''}${fangs}
<path d="${pec}" fill="${P.pec[4]?c.acc:c.fin}" ${inkW(1.1)} opacity=".95"/>${barbU?`<path d="${barbU}" stroke="${ink}" stroke-width="1" fill="none" stroke-linecap="round"/>`:''}${eye}</svg>`;
  const jawSvg=`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420" viewBox="0 0 240 140"><path d="${jawPath}" fill="${m.under&&spk==='piranha'?c.belly:tkShade(c.belly,-.04)}" ${inkW(1.2)}/>${teethL?`<path d="${teethL}" fill="#fbfaf2" stroke="${ink}" stroke-width=".45"/>`:''}${m.fang===2?`<path d="M${tipL[0]-5},${tipL[1]} L${tipL[0]-3.6},${tipL[1]-13} L${tipL[0]-1.8},${tipL[1]} Z" fill="#fbfaf2" stroke="${ink}" stroke-width=".6"/>`:''}${barbs?`<path d="${barbs}" stroke="${ink}" stroke-width="1" fill="none" stroke-linecap="round"/>`:''}</svg>`;
  return TKA[key]={body:tkUrl(bodySvg),tail:tkUrl(tailSvg),jaw:tkUrl(jawSvg),tox:(tb-2)/240,joX:mcx/240,joY:mcy/140,mouth:{x:(TKX1+3)/240,y:(tipU[1]+tipL[1])/2/140},hx:mcx/240}}
function tkGrey(h){const n=parseInt(h.slice(1),16),r=n>>16,g=n>>8&255,b=n&255,v=Math.round(r*.3+g*.55+b*.15);return '#'+[v,v,v].map(x=>x.toString(16).padStart(2,'0')).join('')}

function tkPreyArt(k){const key='prey|'+k;if(TKA[key])return TKA[key];let s;
  if(k==='shrimp')s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('ps',5)}<g filter="url(#wps)"><path d="M6,16 C10,6 30,4 44,10 C50,13 52,17 48,20 C38,24 18,24 6,16 Z" fill="#f0a88a" fill-opacity=".85"/><path d="M6,16 L1,10 M6,16 L0,19 M6,16 L2,23" stroke="#c76a4c" stroke-width="1.2"/><path d="M48,12 C56,6 58,2 59,1 M47,13 C55,10 58,9 60,9" stroke="#b55a3c" stroke-width=".7" fill="none"/>${[14,20,26,32,38].map(x=>`<path d="M${x},9 q2,6 0,13" stroke="#c76a4c" stroke-width=".8" fill="none" opacity=".7"/>`).join('')}<circle cx="45" cy="13" r="1.6" fill="#1b1b1b"/><path d="M6,16 C10,6 30,4 44,10 C50,13 52,17 48,20 C38,24 18,24 6,16 Z" fill="none" stroke="#8d4a36" stroke-width=".8"/></g></svg>`;
  else if(k==='worm')s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('pw',6)}<g filter="url(#wpw)"><path d="M6,18 C12,8 18,24 26,14 C32,6 38,22 46,13 C50,9 54,12 56,14" stroke="#b8323a" stroke-width="4.2" stroke-linecap="round" fill="none"/><path d="M6,18 C12,8 18,24 26,14 C32,6 38,22 46,13 C50,9 54,12 56,14" stroke="#e46a6f" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".8"/></g></svg>`;
  else if(k==='tilapia')s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('pt',10)}<g filter="url(#wpt)"><path d="M2,7 Q13,15 2,24 L14,15 Z" fill="#7d8b78"/><path d="M12,15 C17,5 38,3 51,11 C56,14 56,17 51,20 C38,26 17,25 12,15 Z" fill="#a9b39c"/><path d="M20,8 C30,4 40,5 46,9" stroke="#6f7c69" stroke-width="3" fill="none"/>${[20,26,32,38].map(x=>`<path d="M${x},8 q1.5,8 0,15" stroke="#6f7c69" stroke-width="1.3" fill="none" opacity=".55"/>`).join('')}<path d="M24,23 l6,4 l3,-4" fill="#8d9a86"/><circle cx="48" cy="13.5" r="2" fill="#1b1b1b"/><circle cx="48.5" cy="13" r=".6" fill="#fff"/><path d="M12,15 C17,5 38,3 51,11 C56,14 56,17 51,20 C38,26 17,25 12,15 Z" fill="none" stroke="#4b5648" stroke-width=".8"/></g></svg>`;
  else if(k==='prawn')s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('ppr',6)}<g filter="url(#wppr)"><path d="M4,17 C8,8 26,6 40,11 C46,13 47,18 43,20 C33,24 16,24 4,17 Z" fill="#7c93a3"/><path d="M4,17 L0,11 M4,17 L-1,20 M4,17 L1,24" stroke="#4f6372" stroke-width="1.3"/>${[12,18,24,30,36].map(x=>`<path d="M${x},9 q2,6 0,13" stroke="#4f6372" stroke-width=".9" fill="none" opacity=".7"/>`).join('')}<path d="M42,14 C50,12 55,13 59,16 M42,16 C50,18 55,20 59,22" stroke="#3d6fa8" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M40,12 C50,4 56,2 60,1" stroke="#4f6372" stroke-width=".7" fill="none"/><circle cx="40" cy="13" r="1.6" fill="#111"/><path d="M4,17 C8,8 26,6 40,11 C46,13 47,18 43,20 C33,24 16,24 4,17 Z" fill="none" stroke="#33434f" stroke-width=".8"/></g></svg>`;
  else if(k==='frog')s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('pfr',8)}<g filter="url(#wpfr)"><path d="M14,18 C6,22 3,27 2,29 M16,20 C10,26 9,28 10,29" stroke="#4d7a32" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="28" cy="16" rx="15" ry="8" fill="#6f9d45"/><path d="M15,13 C24,8 34,8 41,12" stroke="#4d7a32" stroke-width="1.6" fill="none"/><ellipse cx="29" cy="20" rx="11" ry="3.5" fill="#d9d8a8" opacity=".8"/><path d="M38,20 C42,25 44,27 47,28" stroke="#4d7a32" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="40" cy="10" r="3.4" fill="#6f9d45"/><circle cx="40.6" cy="9.6" r="1.6" fill="#111"/><path d="M41,15 C44,16 46,16 48,15" stroke="#2f4a1e" stroke-width=".8" fill="none"/><ellipse cx="28" cy="16" rx="15" ry="8" fill="none" stroke="#3a5a24" stroke-width=".8"/></g></svg>`;
  else if(k==='carp')s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('pcp',10)}<g filter="url(#wpcp)"><path d="M2,7 Q13,15 2,24 L14,15 Z" fill="#b8862f"/><path d="M12,15 C17,5 38,3 51,11 C56,14 56,17 51,20 C38,26 17,25 12,15 Z" fill="#d9a74a"/><path d="M20,8 C30,4 40,5 46,9" stroke="#9a6c22" stroke-width="3" fill="none"/>${[20,26,32,38].map(x=>`<path d="M${x},8 q1.5,8 0,15" stroke="#9a6c22" stroke-width="1.3" fill="none" opacity=".55"/>`).join('')}<path d="M24,23 l6,4 l3,-4" fill="#c4913a"/><circle cx="48" cy="13.5" r="2" fill="#1b1b1b"/><circle cx="48.5" cy="13" r=".6" fill="#fff"/><path d="M12,15 C17,5 38,3 51,11 C56,14 56,17 51,20 C38,26 17,25 12,15 Z" fill="none" stroke="#6e4c18" stroke-width=".8"/></g></svg>`;
  else if(k==='wormclump')s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('pwc',9)}<g filter="url(#wpwc)"><ellipse cx="31" cy="20" rx="25" ry="8" fill="#7a1f27" opacity=".25"/><path d="M10,22 C16,12 22,26 30,18 C36,12 42,24 50,17" stroke="#a92a33" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M10,22 C16,12 22,26 30,18 C36,12 42,24 50,17" stroke="#e46a6f" stroke-width="1" stroke-linecap="round" fill="none" opacity=".75"/><path d="M8,17 C14,25 22,9 30,21 C36,28 44,11 52,22" stroke="#a92a33" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M8,17 C14,25 22,9 30,21 C36,28 44,11 52,22" stroke="#e46a6f" stroke-width="1" stroke-linecap="round" fill="none" opacity=".75"/><path d="M14,25 C18,15 26,13 30,23 C34,30 42,16 48,25" stroke="#a92a33" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M14,25 C18,15 26,13 30,23 C34,30 42,16 48,25" stroke="#e46a6f" stroke-width="1" stroke-linecap="round" fill="none" opacity=".75"/><path d="M12,14 C20,20 26,8 34,15 C40,20 46,10 52,15" stroke="#a92a33" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M12,14 C20,20 26,8 34,15 C40,20 46,10 52,15" stroke="#e46a6f" stroke-width="1" stroke-linecap="round" fill="none" opacity=".75"/><path d="M18,20 C22,10 30,28 36,16 C40,8 46,22 54,19" stroke="#a92a33" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M18,20 C22,10 30,28 36,16 C40,8 46,22 54,19" stroke="#e46a6f" stroke-width="1" stroke-linecap="round" fill="none" opacity=".75"/><path d="M6,21 C12,15 18,27 26,17 C30,12 36,20 40,13" stroke="#a92a33" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M6,21 C12,15 18,27 26,17 C30,12 36,20 40,13" stroke="#e46a6f" stroke-width="1" stroke-linecap="round" fill="none" opacity=".75"/><path d="M20,26 C26,18 32,30 38,20 C42,14 48,26 56,21" stroke="#a92a33" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M20,26 C26,18 32,30 38,20 C42,14 48,26 56,21" stroke="#e46a6f" stroke-width="1" stroke-linecap="round" fill="none" opacity=".75"/></g></svg>`;
  else if(k==='cricket')s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('pc',7)}<g filter="url(#wpc)"><path d="M14,20 L4,28 M22,21 L18,29 M30,21 L34,29" stroke="#4a3a24" stroke-width="1.4"/><path d="M36,18 L52,6 L44,22" stroke="#5a4628" stroke-width="2" fill="none"/><ellipse cx="28" cy="16" rx="18" ry="6.5" fill="#6b5330"/><path d="M14,13 C24,8 36,9 44,14" stroke="#8a6c3e" stroke-width="2" fill="none"/><circle cx="46" cy="15" r="5" fill="#4c3b22"/><circle cx="48" cy="13.5" r="1.3" fill="#111"/><path d="M50,12 C56,4 58,2 60,1 M50,13 C57,9 59,8 60,8" stroke="#3a2c18" stroke-width=".7" fill="none"/></g></svg>`;
  else s=`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 60 30">${tkDefs('pg',8)}<g filter="url(#wpg)"><path d="M2,6 Q14,15 2,24 L16,15 Z" fill="#5a8fd8" fill-opacity=".85"/><path d="M14,15 C20,7 40,6 52,12 C56,14 56,17 52,19 C40,24 20,23 14,15 Z" fill="#cfd8c8"/><path d="M22,12 C30,9 38,10 44,13" stroke="#e0703a" stroke-width="3" opacity=".6" fill="none"/><circle cx="48" cy="14" r="2.2" fill="#1b1b1b"/><circle cx="48.6" cy="13.4" r=".7" fill="#fff"/><path d="M14,15 C20,7 40,6 52,12 C56,14 56,17 52,19 C40,24 20,23 14,15 Z" fill="none" stroke="#4b5248" stroke-width=".8"/></g></svg>`;
  return TKA[key]=tkUrl(s)}
function tkItemArt(k,dark){const key='it2|'+k;if(TKA[key])return TKA[key];let s,w=120,h=120;
  /* bản 272: vẽ lại cùng nét viền đậm như cá, không nét run */
  let rs=k.length*977+13;const R=()=>{rs=(rs*9301+49297)%233280;return rs/233280};const ink='#22261f',sh=tkShade,ol=(c,v)=>`stroke="${c}" stroke-width="${v}" stroke-linejoin="round" stroke-linecap="round"`;const D='';
  if(k==='weed'){let q='';for(let i=0;i<6;i++){const bx=60+(i-3)*9,sw=(R()-.5)*34,t=118-(78+R()*36),d=`M${bx},118 Q${bx+sw},${(118+t)/2} ${bx+sw*.4},${t}`;q+=`<path d="${d}" fill="none" ${ol(ink,5)}/><path d="${d}" fill="none" stroke="#4f9a3e" stroke-width="3" stroke-linecap="round"/>`;for(let j=1;j<9;j++){const z=j/9,px=bx+sw*.4*z+sw*Math.sin(z*3)*.3,py=118+(t-118)*z;q+=`<path d="M${px},${py} l-7,-5 M${px},${py} l7,-5" ${ol(i%2?'#6ab64e':'#5aa646',2.4)}/>`}}s=q}
  else if(k==='grass'){let q='';for(let i=0;i<11;i++){const bx=60+(i-5.5)*6,sw=(R()-.3)*50,t=118-(64+R()*50);q+=`<path d="M${bx-3},118 Q${bx+sw*.4},${(118+t)/2} ${bx+sw},${t} Q${bx+sw*.4+4},${(118+t)/2} ${bx+3},118 Z" fill="${i%2?'#5aa64c':'#4a8e40'}" ${ol(ink,1.6)}/>`}s=q}
  else if(k==='fern'){let q='';for(let i=0;i<7;i++){const a=-2.75+i*.4,l=40+R()*16,ex=60+Math.cos(a)*l,ey=108+Math.sin(a)*l;q+=`<path d="M60,114 Q${(60+ex)/2},${(114+ey)/2-8} ${ex},${ey}" fill="none" ${ol(ink,2)}/><ellipse cx="${ex}" cy="${ey}" rx="17" ry="9.5" fill="${i%2?'#2f8a3e':'#277a36'}" ${ol(ink,1.6)} transform="rotate(${a*57} ${ex} ${ey})"/><path d="M${ex-13*Math.cos(a)},${ey-13*Math.sin(a)} L${ex+13*Math.cos(a)},${ey+13*Math.sin(a)}" stroke="#6fc07a" stroke-width="1.1"/>`}s=q}
  else if(k==='pebble'){h=60;const C=['#a59a86','#7a6f5a','#c7bca6','#8f8676','#b5aa94'];s=[[22,50,13,8],[44,51,12,7.5],[66,49,16,10],[90,51,13,8],[52,41,10,6.5],[76,41,9,6],[34,43,8,5]].map(([x,y,a,b],i)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${C[i%5]}" ${ol(ink,1.4)}/><ellipse cx="${x-a*.3}" cy="${y-b*.4}" rx="${a*.35}" ry="${b*.2}" fill="#fff" opacity=".35"/>`).join('')}
  else if(k==='rock'){h=90;const c='#8a8f86';s=`<path d="M6,90 Q2,54 26,30 Q50,10 80,20 Q108,32 114,64 Q116,80 114,90 Z" fill="${c}" ${ol(ink,2)}/><path d="M30,40 Q52,20 78,28" stroke="${sh(c,.35)}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M72,56 l14,18 M40,62 l-8,14" ${ol(sh(c,-.3),1.6)}/><path d="M60,22 q10,-6 22,2 q-8,4 -22,-2Z" fill="#5c9a46" ${ol(ink,1.2)}/>`}
  else if(k==='wood'){w=200;h=100;const c='#6e4a2c';s=`<path d="M6,96 Q40,70 92,64 L150,10 L160,18 L112,66 Q160,66 194,92 L192,96 Z" fill="${c}" ${ol(ink,2)}/><path d="M36,86 Q70,72 102,70 M118,52 L150,20" stroke="${sh(c,-.35)}" stroke-width="1.8" fill="none"/><path d="M60,80 Q90,72 120,74" stroke="${sh(c,.25)}" stroke-width="2" fill="none" stroke-linecap="round"/>`}
  else if(k.slice(0,5)==='sand-'){w=110;h=60;const C=(TK_POND_SAND[k.slice(5)]||TK_POND_SAND.light);let g='';for(let i=0;i<40;i++){const x=12+R()*86,y=30+R()*24;if(Math.abs(x-55)/48+Math.abs(y-50)/30>1.15)continue;g+=`<ellipse cx="${x}" cy="${y}" rx="${1.6+R()*2.4}" ry="${1.2+R()*1.6}" fill="${[C[1],sh(C[0],-.2),sh(C[1],.2)][i%3]}" ${ol(ink,.6)}/>`}s=`<path d="M6,56 Q20,22 55,20 Q92,22 104,56 Z" fill="${C[0]}" ${ol(ink,2)}/>${g}<path d="M30,30 Q50,24 70,28" stroke="${sh(C[1],.3)}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`}
  else if(k.slice(0,5)==='lamp-'){w=90;h=110;const L0={day:['#fffbe8','#f2e7b0'],dusk:['#ffb27a','#e3684a'],deep:['#8fc2ff','#2f62c8'],jade:['#a8f0cc','#2f9a72']}[k.slice(5)]||['#fffbe8','#f2e7b0'];s=`<defs><radialGradient id="lg${k}"><stop offset="0" stop-color="${L0[0]}" stop-opacity=".95"/><stop offset="1" stop-color="${L0[0]}" stop-opacity="0"/></radialGradient></defs><path d="M58,30 L86,8 L86,58 Z" fill="url(#lg${k})" opacity=".9"/><circle cx="56" cy="32" r="26" fill="url(#lg${k})" opacity=".55"/><path d="M40,46 L40,104" stroke="${ink}" stroke-width="6" stroke-linecap="round"/><path d="M40,46 L40,104" stroke="#4a4f55" stroke-width="3.4" stroke-linecap="round"/><path d="M28,104 L52,104 L48,96 L32,96 Z" fill="#3a3f44" ${ol(ink,1.6)}/><path d="M40,48 L40,40" stroke="${ink}" stroke-width="3"/><g transform="rotate(-24 40 40)"><path d="M26,22 L50,22 L58,44 L18,44 Z" fill="#2f3438" ${ol(ink,2)}/><ellipse cx="38" cy="44" rx="20" ry="5" fill="${L0[0]}" stroke="${L0[1]}" stroke-width="2"/><path d="M28,26 h12" stroke="#6a7178" stroke-width="2" stroke-linecap="round"/></g><path d="M18,106 q22,-8 44,0" stroke="#5c8a3a" stroke-width="3" fill="none" stroke-linecap="round"/>`}
  else if(k==='air'){h=40;w=60;s=`<rect x="12" y="20" width="36" height="16" rx="6" fill="#5b6066" ${ol(ink,1.6)}/><path d="M18,25 h24" stroke="#8a9096" stroke-width="2" stroke-linecap="round"/><path d="M30,20 L30,2" stroke="#9fb7c4" stroke-width="2.4" opacity=".8"/>`}
  else if(k==='feeder'){w=110;h=100;s=`<path d="M70,74 L70,96" stroke="${ink}" stroke-width="6" stroke-linecap="round"/><path d="M70,74 L70,96" stroke="#9fb7c4" stroke-width="3.4" stroke-linecap="round"/><rect x="62" y="74" width="16" height="8" rx="2" fill="#e0533a" ${ol(ink,1.4)}/><path d="M14,22 L96,22 L90,76 Q55,84 20,76 Z" fill="#3f8fd0" ${ol(ink,2)}/><path d="M20,34 L90,34 L86,70 Q55,77 24,70 Z" fill="#9fd4ea" ${ol(ink,1.2)}/>${[[38,48,1],[62,56,-1],[48,62,1],[72,44,-1]].map(([x,y,d])=>`<path d="M${x},${y} q${6*d},-5 ${12*d},0 q${-6*d},5 ${-12*d},0 Z M${x},${y} l${-4*d},-3 l0,6 Z" fill="#c9a24a" ${ol(ink,1)}/>`).join('')}<rect x="10" y="16" width="90" height="9" rx="4" fill="#2f6fa8" ${ol(ink,1.8)}/><path d="M30,40 q20,-4 40,0" stroke="#fff" stroke-width="2" opacity=".6" fill="none"/><circle cx="92" cy="30" r="6" fill="#f6d24a" ${ol(ink,1.4)}/>`}
  /* bản 274: lọc kiểu hồ ngoài trời (Nhân: lọc treo là của bể kính). Ảnh lọc 2, 3 có mặt nước ở y=70 để đặt trên bờ */
  else if(k==='f1'){w=100;h=90;s=`<path d="M64,26 L64,8 Q64,2 70,2 L84,2" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/><path d="M64,26 L64,8 Q64,2 70,2 L84,2" fill="none" stroke="#3b4a44" stroke-width="4" stroke-linecap="round"/>${[0,1,2].map(i=>`<circle cx="${90+i*3}" cy="${4-i*1}" r="${2+i*.6}" fill="rgba(255,255,255,.4)" stroke="#fff" stroke-width="1"/>`).join('')}<rect x="12" y="24" width="76" height="62" rx="9" fill="#2f4a3c" ${ol(ink,2)}/><rect x="12" y="24" width="76" height="14" rx="7" fill="#3f6450" ${ol(ink,1.6)}/>${[0,1,2,3,4,5].map(i=>`<rect x="${20+i*11}" y="46" width="6" height="30" rx="3" fill="#18261e"/>`).join('')}<path d="M18,30 h40" stroke="#6f9a80" stroke-width="2" stroke-linecap="round"/><path d="M8,86 h84" stroke="${ink}" stroke-width="2"/>`}
  else if(k==='f2'){w=120;h=90;s=`<path d="M86,40 Q100,42 102,56 L104,72 L92,72 Q92,56 84,50 Z" fill="#bfe9f2" fill-opacity=".9" ${ol('#5aa0b8',1.4)}/><path d="M94,48 q6,10 5,22 M88,46 q8,12 8,24" stroke="#fff" stroke-width="1.6" fill="none" opacity=".8"/>${[0,1,2,3,4].map(i=>`<ellipse cx="${88+i*6}" cy="${71+(i%2)*2}" rx="5" ry="2.6" fill="#fff" opacity=".85"/>`).join('')}<path d="M8,62 L10,30 Q12,22 22,20 L80,18 Q90,18 90,28 L92,62 Z" fill="#8f8a7c" ${ol(ink,2)}/>${[[20,28,14,8],[38,26,16,9],[58,26,14,8],[74,28,12,8],[16,44,14,9],[34,42,16,9],[54,42,15,9],[72,44,14,9],[26,56,14,6],[48,56,16,6],[70,56,14,6]].map(([x,y,a,b],i)=>`<ellipse cx="${x}" cy="${y}" rx="${a/2}" ry="${b/2}" fill="${['#a8a292','#7f7a6c','#9b9584'][i%3]}" ${ol(ink,1)}/>`).join('')}<path d="M10,20 Q50,12 90,20 L88,26 Q50,20 12,26 Z" fill="#5c9a46" ${ol(ink,1.3)}/><path d="M4,64 L96,64" stroke="${ink}" stroke-width="2"/>`}
  else if(k==='f3'){w=100;h=90;s=`<path d="M30,56 Q26,66 30,84 M64,56 Q70,66 66,84" fill="none" stroke="${ink}" stroke-width="6" stroke-linecap="round"/><path d="M30,56 Q26,66 30,84 M64,56 Q70,66 66,84" fill="none" stroke="#3a3f44" stroke-width="3.4" stroke-linecap="round"/><path d="M22,14 L74,14 L78,58 Q48,66 18,58 Z" fill="#3f8a4a" ${ol(ink,2)}/><rect x="18" y="6" width="60" height="12" rx="5" fill="#2a2f33" ${ol(ink,1.6)}/><rect x="40" y="0" width="16" height="8" rx="3" fill="#2a2f33" ${ol(ink,1.4)}/><rect x="28" y="26" width="14" height="22" rx="4" fill="#6fd0f0" ${ol(ink,1.4)}/><path d="M31,30 v14" stroke="#fff" stroke-width="2" opacity=".7"/><circle cx="60" cy="34" r="8" fill="#f2f2ea" ${ol(ink,1.4)}/><path d="M60,34 l4,-4" stroke="#e0533a" stroke-width="1.8" stroke-linecap="round"/><path d="M24,20 Q48,16 72,20" stroke="#7cc08a" stroke-width="2" fill="none"/><path d="M10,62 L86,62" stroke="${ink}" stroke-width="2"/>`}
  else if(k==='air'){h=40;w=60;s=`${D}<g><rect x="12" y="20" width="36" height="16" rx="6" fill="#8d8a86"/><path d="M30,20 L30,0" stroke="#bbb" stroke-width="2" opacity=".6"/></g>`}
  else s='';
  return TKA[key]={src:tkUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w*4}" height="${h*4}" viewBox="0 0 ${w} ${h}">${s}</svg>`),w,h}}

/* ---- nền bể: ao quê buổi chiều (Nhân chọn 2026-12-07), có chiều sâu: lớp xa mờ, tia nắng, hạt lơ lửng, sậy tối ở mép ---- */
const TK_POND_PAL={day:{sk:['#e58a6a','#f7b884','#fde6c0'],sun:['#ffcf74','#e0893a','#ffd08a'],w:['#d6d796','#4f8a6a','#16322f'],cl:'#fbd2b0',hz:'#c69a8a',gr:'#8aa84e'},
  dusk:{sk:['#6a4a86','#d9809a','#f6b48a'],sun:['#ff9a62','#c8582e','#ff9a6a'],w:['#d8ac8a','#5b4a6a','#1f1a35'],cl:'#e7a6a6',hz:'#9a7090',gr:'#6f8a4a'},
  deep:{sk:['#2f4f96','#6f9ad6','#bcd6f0'],sun:['#fff6d8','#c9c2a0','#e8f2ff'],w:['#9cc8f0','#2a5a8a','#0c2448'],cl:'#d6e4f6',hz:'#7f96c0',gr:'#5f8a5a'},
  jade:{sk:['#8fd0ee','#c4e8f2','#eef8ee'],sun:['#ffe27a','#e9b93a','#fff3b0'],w:['#bfeed6','#3d8f74','#14403a'],cl:'#ffffff',hz:'#9cc4b0',gr:'#7cbf5a'}};
const TK_POND_SAND={light:['#6f5a3e','#a8936c'],dark:['#3f3832','#6a6158'],white:['#b8a27a','#e6d8b8']};
const tkPond=(()=>{let rs=1;const R=()=>{rs=(rs*9301+49297)%233280;return rs/233280};const sh=tkShade;
  const ol=(c,w)=>`stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const reed=(x,y,h,col,ink)=>`<path d="M${x},${y} Q${x+4},${y-h*.5} ${x+2},${y-h}" stroke="${ink}" stroke-width="4.5" fill="none"/><path d="M${x},${y} Q${x+4},${y-h*.5} ${x+2},${y-h}" stroke="${col}" stroke-width="2.5" fill="none"/><rect x="${x-1.5}" y="${y-h*.86}" width="7" height="${h*.16}" rx="3.5" fill="#7a4b2a" ${ol(ink,1.4)}/>`;
  const blade=(x,y,h,col,ink,n)=>{let s='';for(let i=0;i<n;i++){const bx=x+(i-n/2)*5,sw=(R()-.3)*50,t=y-h*(.6+R()*.4);s+=`<path d="M${bx-3},${y} Q${bx+sw*.4},${(y+t)/2} ${bx+sw},${t} Q${bx+sw*.4+4},${(y+t)/2} ${bx+3},${y} Z" fill="${i%2?col:sh(col,-.12)}" ${ol(ink,1.6)}/>`}return s};
  const weed=(x,y,h,col,ink,n)=>{let s='';for(let i=0;i<n;i++){const bx=x+(i-n/2)*6,sw=(R()-.5)*30,t=y-h*(.7+R()*.3),d=`M${bx},${y} Q${bx+sw},${(y+t)/2} ${bx+sw*.4},${t}`;s+=`<path d="${d}" fill="none" ${ol(ink,5)}/><path d="${d}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`;for(let k=1;k<9;k++){const q=k/9,px=bx+sw*.4*q+sw*Math.sin(q*3)*.3,py=y+(t-y)*q;s+=`<path d="M${px},${py} l-7,-5 M${px},${py} l7,-5" ${ol(col,2.4)}/>`}}return s};
  const hump=(x,y,w,h,col,ink)=>`<path d="M${x-w/2},${y} C${x-w/2},${y-h*.7} ${x-w*.25},${y-h} ${x},${y-h} C${x+w*.3},${y-h} ${x+w/2},${y-h*.6} ${x+w/2},${y} Z" fill="${col}" ${ol(ink,1.8)}/>`;
  const moss=(x,y,w,col,ink)=>`<path d="M${x-w/2},${y} q${w*.15},-${w*.18} ${w*.3},-2 q${w*.2},-${w*.2} ${w*.4},0 q${w*.15},-${w*.15} ${w*.3},2 Z" fill="${col}" ${ol(ink,1.4)}/>`;
  const tree=(x,y,k,col,ink)=>`<path d="M${x-4*k},${y} L${x-3*k},${y-30*k} L${x+3*k},${y-30*k} L${x+4*k},${y} Z" fill="#6b4a2f" ${ol(ink,1.6)}/><circle cx="${x}" cy="${y-42*k}" r="${20*k}" fill="${col}" ${ol(ink,1.6)}/><circle cx="${x-16*k}" cy="${y-30*k}" r="${14*k}" fill="${sh(col,-.08)}" ${ol(ink,1.6)}/><circle cx="${x+16*k}" cy="${y-32*k}" r="${14*k}" fill="${sh(col,.06)}" ${ol(ink,1.6)}/>`;
  const palm=(x,y,h,ink)=>{let s=`<path d="M${x},${y} Q${x+6},${y-h*.5} ${x+2},${y-h}" stroke="${ink}" stroke-width="5" fill="none"/><path d="M${x},${y} Q${x+6},${y-h*.5} ${x+2},${y-h}" stroke="#7a5a3a" stroke-width="3" fill="none"/>`;[-2.6,-2.1,-1.5,-.9,-.4].forEach(a=>{const ex=x+2+Math.cos(a)*26,ey=y-h+Math.sin(a)*14+10;s+=`<path d="M${x+2},${y-h} Q${(x+ex)/2},${ey-12} ${ex},${ey}" stroke="${ink}" stroke-width="4" fill="none"/><path d="M${x+2},${y-h} Q${(x+ex)/2},${ey-12} ${ex},${ey}" stroke="#4f7a3a" stroke-width="2.4" fill="none"/>`});return s};
  const hut=(x,y,ink)=>`<path d="M${x-26},${y-18} L${x},${y-36} L${x+26},${y-18} Z" fill="#b48a4a" ${ol(ink,1.4)}/><rect x="${x-20}" y="${y-18}" width="40" height="14" fill="#8a6a42" ${ol(ink,1.4)}/><rect x="${x-4}" y="${y-14}" width="8" height="10" fill="#3a2a1a"/><path d="M${x-18},${y-4} v6 M${x+18},${y-4} v6" stroke="${ink}" stroke-width="1.4"/>`;
  const cloud=(x,y,k,c,ink)=>`<g transform="translate(${x},${y}) scale(${k})"><path d="M-40,8 Q-44,-6 -28,-8 Q-24,-22 -6,-18 Q4,-30 20,-20 Q38,-22 38,-6 Q50,-2 44,8 Z" fill="${c}" ${ol(ink,1.4)}/></g>`;
  const bird=(x,y,k)=>`<path d="M${x-6*k},${y} q${3*k},-${4*k} ${6*k},0 q${3*k},-${4*k} ${6*k},0" stroke="#4a2f2a" stroke-width="1.4" fill="none"/>`;
  const lily=(x,top,fl,ink,stem,SAND)=>`${stem?`<path d="M${x-4},${top+6} C${x-14},${top+90} ${x+12},${SAND-120} ${x-2},${SAND}" stroke="#2f6e3a" stroke-width="2.4" fill="none" opacity=".5"/>`:''}<ellipse cx="${x}" cy="${top}" rx="40" ry="8" fill="#47993f" ${ol(ink,1.8)}/><path d="M${x},${top} L${x+36},${top-4}" stroke="${ink}" stroke-width="1.6"/>${fl?`<g transform="translate(${x-12},${top-10})"><path d="M-10,4 Q-12,-8 0,-14 Q12,-8 10,4 Z" fill="#f6b3c8" ${ol(ink,1.5)}/><path d="M-5,4 Q-4,-10 0,-12 Q4,-10 5,4 Z" fill="#fbd3df" ${ol(ink,1.2)}/></g>`:''}`;
  const hyac=(x,top,ink)=>`${[...Array(6)].map((_,i)=>`<path d="M${x-10+i*4},${top+4} q${(i-3)*2},${18+i%3*8} ${(i-3)*3},${30+i%3*10}" stroke="#3a2a22" stroke-width="1.2" fill="none" opacity=".7"/>`).join('')}<path d="M${x-18},${top+3} Q${x},${top+8} ${x+18},${top+3}" fill="#5a8a3a" ${ol(ink,1.4)}/>${[[-14,-10],[-4,-16],[8,-12],[16,-6]].map(([dx,dy])=>`<ellipse cx="${x+dx}" cy="${top+dy}" rx="7" ry="9" fill="#5fa046" ${ol(ink,1.4)} transform="rotate(${dx*2} ${x+dx} ${top+dy})"/>`).join('')}<path d="M${x},${top-14} v-14" stroke="#4f7a3a" stroke-width="2"/>${[0,1,2].map(i=>`<circle cx="${x-3+i*3}" cy="${top-28-i*4}" r="3.6" fill="#b89ae6" ${ol(ink,1)}/>`).join('')}`;
  const pot=(x,y,ink)=>`<g transform="rotate(-18 ${x} ${y})"><path d="M${x-24},${y} Q${x-34},${y-26} ${x-16},${y-44} L${x-12},${y-52} L${x+12},${y-52} L${x+16},${y-44} Q${x+34},${y-26} ${x+24},${y} Z" fill="#9a5a34" ${ol(ink,1.8)}/><path d="M${x-14},${y-30} Q${x},${y-36} ${x+14},${y-30}" stroke="#c07a4a" stroke-width="2" fill="none"/></g>${moss(x-20,y-2,40,'#5c8a3a',ink)}`;
  const snail=(x,y,ink)=>`<ellipse cx="${x}" cy="${y}" rx="9" ry="3" fill="#6a5a44" ${ol(ink,1)}/><circle cx="${x+1}" cy="${y-6}" r="6" fill="#8a6a3a" ${ol(ink,1.2)}/><path d="M${x+1},${y-6} m-3,0 a3,3 0 1,0 3,-3" stroke="${ink}" stroke-width="1" fill="none"/>`;
  const C={};
  return (W,H,WL,SAND,light,sand,night)=>{const key=[W,H,WL,SAND,light,sand,night].map(v=>typeof v==='number'?Math.round(v):v).join('|');if(C[key])return C[key];
    const P=TK_POND_PAL[light]||TK_POND_PAL.day,SD=TK_POND_SAND[sand]||TK_POND_SAND.light,ink='#2a2118',top=WL,k=W/1000,D=SAND-top;rs=47;
    const sx=W*.77,sy=top*.42,sr=Math.min(20,top*.24),f=x=>x*W;
    const sunc=night?['#f4f1e0','#b9b49a','#dfe8ff']:P.sun;
    let ray='';if(!night){for(let i=0;i<7;i++){const a=-.95+i*.3+R()*.08,w=.05+R()*.05,oy=sy-150,x1=sx+Math.tan(a)*(top-oy),x2=sx+Math.tan(a+w)*(top-oy),b1=sx+Math.tan(a)*(SAND-oy),b2=sx+Math.tan(a+w)*(SAND-oy);ray+=`<path d="M${x1},${top} L${x2},${top} L${b2},${SAND} L${b1},${SAND} Z" fill="url(#ry)" opacity="${.6+R()*.4}"/>`}}
    const bg=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sk[0]}"/><stop offset=".55" stop-color="${P.sk[1]}"/><stop offset="1" stop-color="${P.sk[2]}"/></linearGradient>
<linearGradient id="cw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.w[0]}"/><stop offset=".5" stop-color="${P.w[1]}"/><stop offset="1" stop-color="${P.w[2]}"/></linearGradient>
<radialGradient id="sg"><stop offset="0" stop-color="${sunc[2]}" stop-opacity=".75"/><stop offset=".35" stop-color="${sunc[2]}" stop-opacity=".25"/><stop offset="1" stop-color="${sunc[2]}" stop-opacity="0"/></radialGradient>
<linearGradient id="ry" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe6" stop-opacity=".5"/><stop offset="1" stop-color="#fffbe6" stop-opacity="0"/></linearGradient>
<linearGradient id="hz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="${P.w[2]}" stop-opacity=".55"/></linearGradient>
<linearGradient id="gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff2c8" stop-opacity="0"/><stop offset=".5" stop-color="#fff2c8" stop-opacity=".9"/><stop offset="1" stop-color="#fff2c8" stop-opacity="0"/></linearGradient>
<filter id="b3" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3.2"/></filter><filter id="b1"><feGaussianBlur stdDeviation="1.2"/></filter></defs>
<rect width="${W}" height="${top+2}" fill="url(#sk)"/><circle cx="${sx}" cy="${sy}" r="${sr*3.2}" fill="url(#sg)"/><circle cx="${sx}" cy="${sy}" r="${sr}" fill="${sunc[0]}" stroke="${sunc[1]}" stroke-width="2"/>
${night?[...Array(26)].map(()=>`<circle cx="${R()*W}" cy="${R()*top*.7}" r="${.6+R()}" fill="#fff" opacity="${.4+R()*.5}"/>`).join(''):cloud(f(.42),top*.28,.9*k+.1,P.cl,'#a8604a')+cloud(f(.9),top*.16,.7*k+.1,P.cl,'#a8604a')+bird(f(.52),top*.23,1)+bird(f(.545),top*.33,.8)+bird(f(.565),top*.18,.7)}
<path d="M0,${top-16} C${f(.12)},${top-30} ${f(.26)},${top-24} ${f(.38)},${top-34} S${f(.64)},${top-22} ${f(.76)},${top-32} S${f(.94)},${top-26} ${W},${top-30} L${W},${top} L0,${top}Z" fill="${P.hz}" opacity=".55"/>
${palm(f(.33),top-10,Math.min(46,top*.6),ink)}${palm(f(.352),top-12,Math.min(38,top*.5),ink)}${hut(f(.47),top-12,ink)}${tree(f(.17),top-12,Math.min(.6,top/130),'#5f8236',ink)}
<path d="M0,${top} C${f(.2)},${top-16} ${f(.42)},${top-26} ${f(.6)},${top-14} S${f(.9)},${top-22} ${W},${top-10} L${W},${top+1} L0,${top+1} Z" fill="${P.gr}" ${ol(ink,1.6)}/>
${[...Array(Math.round(40*k))].map(()=>{const x=R()*W;return `<path d="M${x},${top-4} l-2,-7 M${x},${top-4} l2,-8 M${x},${top-4} l5,-6" stroke="#5f7f2e" stroke-width="1.3"/>`}).join('')}
${[...Array(9)].map((_,i)=>reed(8+i*11,top+2,top*.55+R()*top*.35,'#7f9a3e',ink)).join('')}${[...Array(5)].map((_,i)=>reed(W-70+i*14,top+2,top*.5+R()*top*.35,'#7f9a3e',ink)).join('')}
<rect x="0" y="${top}" width="${W}" height="${H-top}" fill="url(#cw)"/>
${night?'':`<rect x="${sx-140}" y="${top+2}" width="280" height="5" fill="url(#gl)" opacity=".8"/>`}${ray}
<g filter="url(#b3)" opacity=".35">${[...Array(Math.round(14*k))].map((_,i)=>reed(f(.42)+i*28,SAND-40,D*.4+R()*D*.25,'#2f5e4e','#1c3a32')).join('')}${hump(f(.86),SAND-24,260,Math.min(100,D*.3),'#355a50','#1c3a32')}${hump(f(.12),SAND-26,220,Math.min(80,D*.25),'#355a50','#1c3a32')}</g>
<g filter="url(#b1)" opacity=".5">${weed(f(.6),SAND-14,D*.55,'#2f6a4e','#1c3a32',9)}${blade(f(.34),SAND-14,D*.48,'#356e50','#1c3a32',10)}</g>
<rect x="0" y="${top}" width="${W}" height="${SAND-top}" fill="url(#hz)"/>
<path d="M0,${top} H${W}" stroke="#fff4dc" stroke-width="3"/>
${[...Array(9)].map(()=>{const x=R()*W;return `<path d="M${x},${top+5} h${20+R()*30}" stroke="#fff4dc" stroke-width="1.4" opacity=".5"/>`}).join('')}
${hyac(f(.54),top,ink)}${hyac(f(.585),top,ink)}${lily(f(.42),top,1,ink,1,SAND)}${lily(f(.7),top,0,ink,1,SAND)}${lily(f(.78),top,1,ink,0,SAND)}
<path d="M0,${SAND-2} Q${f(.3)},${SAND-12} ${f(.6)},${SAND-2} T${W},${SAND-6} L${W},${H} L0,${H} Z" fill="${SD[0]}" ${ol(ink,2.2)}/>
${night?'':[...Array(Math.round(26*k))].map(()=>`<ellipse cx="${R()*W}" cy="${SAND+4+R()*30}" rx="${10+R()*18}" ry="${2+R()*2}" fill="#ffe7a8" opacity="${.18+R()*.18}"/>`).join('')}
<path d="M0,${SAND+24} Q${f(.3)},${SAND+14} ${W},${SAND+26} L${W},${H} L0,${H}Z" fill="${sh(SD[0],-.3)}" opacity=".55"/>
${[...Array(Math.round(70*k*(H-SAND)/60))].map(()=>`<ellipse cx="${R()*W}" cy="${SAND+10+R()*(H-SAND-14)}" rx="${2+R()*4}" ry="${1.5+R()*2}" fill="${[SD[1],sh(SD[0],-.2),sh(SD[1],.15),sh(SD[0],.25)][Math.floor(R()*4)]}" ${ol(ink,.7)}/>`).join('')}
${[...Array(Math.round(14*k))].map(()=>{const x=R()*W,y=SAND+6+R()*(H-SAND-12),a=R()*180;return `<ellipse cx="${x}" cy="${y}" rx="6" ry="2.6" fill="${['#9a6a2a','#7a4a20','#b0782f'][Math.floor(R()*3)]}" transform="rotate(${a} ${x} ${y})" ${ol(ink,.7)}/>`}).join('')}
${pot(f(.39),SAND+16,ink)}${snail(f(.3),SAND+4,ink)}${snail(f(.61),SAND+6,ink)}${moss(f(.15),SAND+2,50,'#5c8a3a',ink)}
${[...Array(6)].map((_,i)=>reed(20+i*9,SAND+4,D*.5+R()*D*.2,'#6a8a3a',ink)).join('')}${[...Array(6)].map((_,i)=>reed(W-70+i*9,SAND+4,D*.48+R()*D*.2,'#6a8a3a',ink)).join('')}
${[...Array(Math.round(110*k*D/300))].map(()=>`<circle cx="${R()*W}" cy="${top+R()*D}" r="${.6+R()*1.5}" fill="#fff" opacity="${.15+R()*.45}"/>`).join('')}</svg>`;
    const fore=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><filter id="b1"><feGaussianBlur stdDeviation="1.2"/></filter></defs><g filter="url(#b1)">${blade(26,H+6,Math.min(250,D*.75),'#1c2f1c','#0b140b',8)}${weed(W-25,H+10,Math.min(270,D*.8),'#1c2f1c','#0b140b',7)}</g></svg>`;
    return C[key]={bg:tkUrl(bg),fore:tkUrl(fore)}}})();
/* ---- động cơ bể: cá bơi theo tập tính từng loài, mồi viên chìm dần, mồi sống chạy trốn ---- */
const TK_ITW={weed:120,fern:130,grass:110,pebble:110,rock:130,wood:220,air:50};
const TK_EQSHOW=0;
function tkMount(el,opt){opt=opt||{};const T=tank();tkCheckDeaths();
  el.classList.add('tank','tk-l-'+(T.light||'day'),'tk-s-'+(T.sand||'light'));
  el.innerHTML=`<div class="tk-water"></div><div class="tk-world"><div class="tk-pond"></div><div class="tk-caus"></div><div class="tk-items"></div><div class="tk-fish"></div><div class="tk-fx"></div><div class="tk-fore"></div></div><div class="tk-dim"></div><div class="tk-murk"></div><div class="tk-glass"></div>`;
  const murk=()=>{const m=el.querySelector('.tk-murk');if(m)m.style.opacity=(tkWater()*.75).toFixed(2)};murk();
  // bể luôn rộng 1000 đơn vị, cao tùy khung: điện thoại thì bể cao hơn, cá không bị to quá khổ
  let H=600,W=1000,s=1,WCM=0,Z=opt.edit?TKZOOM.z:1,PX=opt.edit?TKZOOM.px:0,PY=opt.edit?TKZOOM.py:0;const WD=el.querySelector('.tk-world');
  const wcmOf=()=>{let m=0;Object.values(tank().fish||{}).forEach(f=>{if(!f.del)m=Math.max(m,tkFishCm(f))});return TK_TANKCM};
  const LWB=o=>tkFishCm(o.f)/WCM*W; // chiều dài thân cá theo đơn vị bể
  const fit=()=>{const r=el.getBoundingClientRect();if(!r.width||!r.height)return;const LW=r.width<600?700:1000;s=r.width/LW;W=LW;H=Math.max(380,r.height/s);SAND=H*.9;WL=Math.round(Math.min(H*.2,Math.max(56,Math.min(92,H*.14),58/s)));TOP=WL+14;paint()};
  const paint=()=>{const c=el.className,lt=(c.match(/tk-l-(\w+)/)||[])[1]||'day',sd=(c.match(/tk-s-(\w+)/)||[])[1]||'light',P=tkPond(W,H,WL,SAND,lt,sd,c.includes('tk-night'));el.style.setProperty('--wl',WL*s+'px');[['.tk-pond',P.bg],['.tk-fore',P.fore]].forEach(([q,u])=>{const d=el.querySelector(q);if(!d)return;d.style.width=W*s+'px';d.style.height=H*s+'px';const v='url("'+u+'")';if(d._u!==u){d._u=u;d.style.backgroundImage=v}})};
  WCM=WCM||tkWith(opt.cid,wcmOf);const FL=el.querySelector('.tk-fish'),FX=el.querySelector('.tk-fx'),IT=el.querySelector('.tk-items');
  let SAND=H*.9,WL=56,TOP=70;fit();
  // đồ trang trí
  const items=[];
  const drawItems=()=>{IT.innerHTML='';for(const k in EQ)delete EQ[k];items.length=0;Object.entries(T.items||{}).filter(([,v])=>!v.del).forEach(([id,v])=>{const a=tkItemArt(v.k);const w=TK_ITW[v.k]||110,h=w*a.h/a.w;const im=document.createElement('img');tkSrc(im,a.src);im.className='tk-it tk-'+v.k;im.draggable=false;im.dataset.id=id;IT.appendChild(im);const o={id,k:v.k,el:im,w,h};items.push(o)});place()};
  /* bản 273: thiết bị đã mua hiện trong bể: thùng nuôi mồi treo ở mép nước, lọc đặt góc trái đáy */
  const EQ={};const eqSync=()=>tkWith(opt.cid,()=>{const t=tank(),want=[];/* bản 284 (Nhân: thiết bị nổi trên mặt nước trông kì): không vẽ thiết bị trong bể nữa, chỉ xem ở Kho và thẻ thùng nuôi mồi */if(TK_EQSHOW&&(t.feeder||{}).own)want.push(['feeder',.64,1,96]);{const fl=TK_EQSHOW?t.filter|0:0;if(fl)want.push(['f'+fl,fl===1?.1:.885,fl===1?0:1,fl===1?78:fl===2?118:92])}
    for(const k in EQ)if(!want.some(w=>w[0]===k)){EQ[k].el.remove();delete EQ[k]}
    want.forEach(([k,fx,top,w])=>{let q=EQ[k];if(!q){const a=tkItemArt(k),im=document.createElement('img');tkSrc(im,a.src);im.className='tk-it tk-eq';im.draggable=false;IT.appendChild(im);q=EQ[k]={el:im,w,h:w*a.h/a.w}}const x=fx*W;q.el.style.width=q.w*s+'px';q.el.style.transform=`translate(${(x-q.w/2)*s}px,${((top?WL+20:SAND+12)-q.h)*s}px)`})});
  const place=()=>{items.forEach(o=>{const v=T.items[o.id];const x=(v.x||.5)*W;o.x=x;o.el.style.width=o.w*s+'px';o.el.style.transform=`translate(${(x-o.w/2)*s}px,${(SAND+12-o.h)*s}px)`});eqSync()};
  drawItems();
  // cá
  const fish=[];
  const mkFish=(id,f)=>{const sp=TK_SP[f.sp]||TK_SP.piranha;const d=document.createElement('div');d.className='tk-f';d.dataset.id=id;d.innerHTML='<div class="tk-fi"><img class="tk-t" alt=""><img class="tk-b" alt=""><img class="tk-j" alt=""></div>';FL.appendChild(d);
    const o={id,f,sp,el:d,fi:d.firstChild,t:d.querySelector('.tk-t'),b:d.querySelector('.tk-b'),j:d.querySelector('.tk-j'),x:W*(.2+Math.random()*.6),y:H*(.3+Math.random()*.4),vx:(Math.random()-.5)*40,vy:0,dir:Math.random()<.5?1:-1,ang:0,ph:Math.random()*6,jaw:0,tx:0,ty:0,tt:0,mode:'wander',wait:0,burst:0,art:'',notice:0,food:null,act:1,gulpT:20+Math.random()*60,jumpT:40+Math.random()*160,tcd:Math.random()*3,scare:0,scareT:0,chase:null,chaseT:0,home:null,rest:0,beg:0,begT:15+Math.random()*25,kid:null,par:null,guard:0,jump:0,jy:0};
    o.tx=o.x;o.ty=o.y;fish.push(o);skin(o);return o};
  const skin=o=>{const fat=tkFat(o.f),dead=!!o.f.dead||fat<=0;const k=Math.round(Math.max(0,Math.min(1,fat))*10)+'|'+dead+'|'+(o.f.sick?1:0);if(o.art===k)return;o.art=k;const A=tkArt(o.f.sp,Math.max(0,fat),dead,o.f.m);o.A=A;tkSrc(o.b,A.body);tkSrc(o.t,A.tail);tkSrc(o.j,A.jaw);
    o.t.style.transformOrigin=`${A.tox*100}% 50%`;o.b.style.transformOrigin=`${(A.hx||.85)*100}% 50%`;o.j.style.transformOrigin=`${A.joX*100}% ${A.joY*100}%`;o.dead=dead;o.el.classList.toggle('dead',dead);o.el.classList.toggle('tk-leg',tkTier(o.f.sp,o.f.m)>=3&&!dead);o.el.classList.toggle('sick',!!o.f.sick&&!dead)};
  const EG=document.createElement('div');EG.className='tk-eggs';IT.after(EG);
  // bản 210: ổ trứng đặt theo khung bể thật (nằm trên mặt cát), tránh hai góc bo tròn để không bị mép bể cắt
  const drawEggs=()=>{const r=el.getBoundingClientRect(),rw=r.width||W*s,rh=r.height||H*s,es=Math.max(.75,Math.min(s,1.4));
    EG.innerHTML=tkEggs(T).map(([id,e])=>{const x=Math.max(.12,Math.min(.88,e.x||.5))*rw-22*es,y=rh*.885-16*es;return `<i class="tk-egg" title="${esc(tkFname(e.sp,'base'))}" style="--n:${Math.min(1,.4+e.n/25)};transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${es})"></i>`}).join('')};
  const sync=()=>{drawEggs();const live=Object.entries(T.fish||{}).filter(([,f])=>!f.del);el.classList.toggle('tk-many',live.length>10);live.forEach(([id,f])=>{let o=fish.find(x=>x.id===id);if(!o)o=mkFish(id,f);else{o.f=f;skin(o)}});
    for(let i=fish.length-1;i>=0;i--)if(!live.some(([id])=>id===fish[i].id)){fish[i].el.remove();fish.splice(i,1)}};
  sync();
  // mồi và bọt
  const food=[],bub=[];
  const spawnBub=(x,y,r)=>{if(bub.length>40)return;const e=document.createElement('i');e.className='tk-bub';FX.appendChild(e);bub.push({x,y,r:r||3+Math.random()*4,vy:-(40+Math.random()*40),ph:Math.random()*6,el:e})};
  const addFood=(kind,x,y0,fid)=>{const e=document.createElement(kind==='f'?'i':'img');if(kind==='f')e.className='tk-pel';else{e.className='tk-prey';tkSrc(e,tkPreyArt((TK_PREY[kind]||TK_PREY.l).art));if(kind==='lw')e.classList.add('worm');e.draggable=false}FX.appendChild(e);
    const o={kind,x:x==null?W*(.15+Math.random()*.7):x,y:kind==='f'||kind==='lc'||kind==='lf'?TOP+6:(y0==null?TOP+30:Math.max(TOP+20,Math.min(SAND-10,y0))),vx:(Math.random()-.5)*30,vy:kind==='f'?20:kind==='lw'?6:40,age:0,el:e,ph:Math.random()*6,dir:1,fid:fid||null};food.push(o);return o};
  const eat=(o,fd)=>{const ix=food.indexOf(fd);if(ix<0){o.food=null;return}fd.el.remove();food.splice(ix,1);o.jaw=1;o.food=null;fish.forEach(p=>{if(p.food===fd)p.food=null});
    for(let i=0;i<5;i++)spawnBub(fd.x+(Math.random()-.5)*14,fd.y,1.5+Math.random()*2);
    if(opt.onEat)opt.onEat(o.id,fd.kind,fd.fid)};
  // mục tiêu bơi theo tập tính
  let anchor={x:W*.5,y:H*.45,t:0},circ=Math.random()*6;
  const hideSpot=o=>{const pl=items.filter(i=>i.k==='weed'||i.k==='fern'||i.k==='grass'||i.k==='rock'||i.k==='wood');if(pl.length){const p=pl[Math.floor(Math.random()*pl.length)];return [p.x+(Math.random()<.5?-1:1)*(p.w*.4),SAND-p.h*.45]}return [Math.random()<.5?W*.08:W*.92,H*.62]};
  const pick=(o,dt)=>{const b=o.sp.beh,fat=tkFat(o.f);o.tt-=dt;
    if(b==='school'){if(anchor.t<=0){anchor={x:W*(.15+Math.random()*.7),y:H*(.25+Math.random()*.45),t:4+Math.random()*4}}if(o.tt<=0){o.tx=anchor.x+(Math.random()-.5)*160;o.ty=anchor.y+(Math.random()-.5)*90;o.tt=.8+Math.random()*1.5}return 1}
    if(b==='bottom'){if(o.tt<=0){o.wait=Math.random()<.6?5+Math.random()*10:0;o.tx=Math.max(80,Math.min(W-80,o.x+(Math.random()-.5)*360));o.ty=SAND-25-Math.random()*50;o.tt=o.wait+4+Math.random()*4}
      return o.wait>0?(o.wait-=dt,0):.55}
    if(b==='ambush'){if(o.tt<=0){const [x,y]=hideSpot(o);o.tx=x;o.ty=y;o.tt=14+Math.random()*16}return Math.hypot(o.tx-o.x,o.ty-o.y)<30?.05:.6}
    if(b==='dash'){if(o.tt<=0){o.tx=W*(.08+Math.random()*.84);o.ty=H*(.18+Math.random()*.6);o.tt=1.5+Math.random()*2.5}return 1}
    if(b==='surface'){if(o.tt<=0){o.tx=o.tx<W/2?W*(.75+Math.random()*.17):W*(.08+Math.random()*.17);o.ty=TOP+40+Math.random()*H*.18;o.tt=7+Math.random()*6}return .8}
    if(b==='lurktop'){if(o.tt<=0){o.tx=W*(.12+Math.random()*.76);o.ty=TOP+30+Math.random()*40;o.tt=12+Math.random()*14}return Math.hypot(o.tx-o.x,o.ty-o.y)<30?.04:.45}
    if(b==='hover'){if(o.tt<=0){o.tx=Math.max(80,Math.min(W-80,o.x+(Math.random()-.5)*260));o.ty=H*(.3+Math.random()*.35);o.tt=6+Math.random()*8}return Math.hypot(o.tx-o.x,o.ty-o.y)<25?.03:.35}
    if(b==='sit'){if(o.tt<=0){o.wait=4+Math.random()*12;o.tx=Math.max(80,Math.min(W-80,o.x+(Math.random()-.5)*220));o.ty=SAND-14;o.tt=o.wait+2}return o.wait>0?(o.wait-=dt,0):.7}
    if(b==='cruise'){circ+=dt*.25*o.sp.spd;o.tx=W/2+Math.cos(circ+o.id.length)*W*.36;o.ty=H*.45+Math.sin(circ*1.3+o.id.length)*H*.22;return 1}
    return 1};
  const canSee=(o,fd)=>{const b=o.sp.beh;if(b==='surface'&&fd.y>H*.62&&fd.kind==='f')return false;if(b==='ambush'&&fd.kind==='f'&&Math.hypot(fd.x-o.x,fd.y-o.y)>260)return false;if(b==='ambush'&&fd.kind[0]==='l'&&Math.hypot(fd.x-o.x,fd.y-o.y)>380)return false;if(b==='lurktop'&&fd.y>H*.55)return false;if(b==='sit'&&fd.kind==='l'&&Math.hypot(fd.x-o.x,fd.y-o.y)>300)return false;return true};
  const HB=o=>tkHab(o.f.sp);let wq=tkWater(),lowO2=tkLowO2(tank());
  const scare=(p,x,y,t)=>{const e=Math.hypot(p.x-x,p.y-y)||1;p.vx+=(p.x-x)/e*170;p.vy+=(p.y-y)/e*100;p.scare=p.scareT=t;p.food=null;p.rest=0;p.beg=0;
    if(HB(p).shy>.45||p.f.fry){const [hx,hy]=hideSpot(p);p.tx=hx;p.ty=hy}else{p.tx=Math.max(60,Math.min(W-60,p.x+(p.x-x)/e*300));p.ty=Math.max(TOP+40,Math.min(SAND-30,p.y+(p.y-y)/e*150))}};
  const over=(o,dt,fat,size)=>{const h=HB(o);
    // hoảng: lao đi rồi núp
    if(o.scare>0){o.scare-=dt;if(o.scare<=0)o.tt=0;return o.scareT-o.scare<.8?1.8:.45}
    // đuổi kẻ lấn chỗ
    if(o.chase){o.chaseT-=dt;const p=o.chase;if(o.chaseT<=0||p.dead||!fish.includes(p)){o.chase=null;o.tt=0}else{o.tx=p.x;o.ty=p.y;o.jaw=Math.max(o.jaw,.45);return 1.9}}
    // cá con: có bố mẹ canh thì bơi sát bố mẹ, không thì trốn trong cây đá
    if(o.f.fry&&size<o.sp.min){if(o.guard&&o.par&&fish.includes(o.par)){if(o.tt<=0){const p=o.par;o.tx=p.x-p.dir*(25+Math.random()*45);o.ty=p.y+(Math.random()-.5)*40;o.tt=.5+Math.random()}return 1.1}
      if(o.tt<=0){const [x,y]=hideSpot(o);o.tx=x+(Math.random()-.5)*30;o.ty=y+(Math.random()-.5)*30;o.tt=5+Math.random()*6}return .5}
    // nhảy (cá rồng)
    if(h.jump&&o.act>.6&&!o.food&&fat>.3){o.jumpT-=dt;if(o.jumpT<=0&&o.y<TOP+100){o.jumpT=150+Math.random()*250;o.jump=1.4;o.jy=o.y;if(opt.edit)TKSND.play('splash');for(let i=0;i<6;i++)spawnBub(o.x+(Math.random()-.5)*30,TOP+8,2+Math.random()*3);return null}}
    // thở khí trời; nước bẩn thì loài nào cũng phải ngoi lên thở
    if(h.air||wq>.7||lowO2){o.gulpT-=dt*(1+wq*1.5+(lowO2&&!h.air?1.5:0));if(o.gulpT<=0&&!o.food){if(!o.gasp){o.gasp=1;o.tx=Math.max(80,Math.min(W-80,o.x+(Math.random()-.5)*120));o.ty=TOP+14}
      if(o.y<TOP+42){spawnBub(o.x+o.dir*18,TOP+10,5);spawnBub(o.x,TOP+18,3);o.gasp=0;o.gulpT=h.air?40+Math.random()*60:20+Math.random()*25;o.tt=0;return null}return .9}}
    // giữ lãnh thổ hoặc canh con: đuổi cá khác loài nhỏ hơn mình đi
    const R0=o.kid?170:h.terr;if(R0&&o.act>.4&&!o.food){if(h.terr&&!o.home)o.home=hideSpot(o);o.tcd-=dt;if(o.tcd<=0){o.tcd=.5;const hx=o.kid?o.kid.x:o.home[0],hy=o.kid?o.kid.y:o.home[1],myL=o.sp.len*size;
      const intr=fish.find(p=>p!==o&&!p.dead&&p.f.sp!==o.f.sp&&!(p.jump>0)&&Math.hypot(p.x-hx,p.y-hy)<R0&&p.sp.len*tkSize(p.f)<myL*1.4);
      if(intr&&Math.hypot(intr.x-o.x,intr.y-o.y)<R0*1.6){o.chase=intr;o.chaseT=1.2+Math.random()*.8;o.tcd=6+Math.random()*6;scare(intr,o.x,o.y,2.5);return 1.9}}}
    // cá hung hăng thỉnh thoảng gây sự với con cỡ ngang mình
    if(h.agg&&o.act>.5&&!o.food&&!o.f.fry&&!o.kid){o.fcd=(o.fcd==null?15+Math.random()*30:o.fcd)-dt;if(o.fcd<=0){o.fcd=20+Math.random()*30/h.agg;if(Math.random()<h.agg){const myL=o.sp.len*size;
      const t=fish.filter(p=>p!==o&&!p.dead&&!(p.f.fry&&tkSize(p.f)<p.sp.min)&&p.sp.len*tkSize(p.f)>myL*.6&&p.sp.len*tkSize(p.f)<myL*1.6&&Math.hypot(p.x-o.x,p.y-o.y)<420)[0];
      if(t){o.chase=t;o.chaseT=1.4+Math.random();scare(t,o.x,o.y,1.6);if(HB(t).agg>.4&&Math.random()<.6)setTimeout(()=>{if(!t.dead&&fish.includes(t)){t.scare=0;t.chase=o;t.chaseT=1.1}},900);for(let i=0;i<4;i++)spawnBub(t.x,t.y,2+Math.random()*2);if(opt.edit)TKSND.play('eat');return 1.9}}}}
    // bố mẹ quanh quẩn bên cá con
    if(o.kid&&!o.food){if(o.tt<=0){o.tx=o.kid.x+(Math.random()-.5)*90;o.ty=o.kid.y+(Math.random()-.5)*50;o.tt=1+Math.random()*1.5}return .7}
    // đói lả: nằm sát đáy, bơi lờ đờ
    if(fat<.2&&!o.food){if(o.tt<=0){o.tx=Math.max(80,Math.min(W-80,o.x+(Math.random()-.5)*160));o.ty=SAND-25;o.tt=6+Math.random()*6}return .3}
    // đói bụng: lâu lâu bơi lên chỗ hay thả mồi mà chờ
    if(o.beg>0){o.beg-=dt;if(o.beg<=0){o.begT=20+Math.random()*25;o.tt=0}return .8}
    const hb=tkFeedHab();if((fat<.7&&tkBel(o.f)<.1||hb&&tkBel(o.f)<.6)&&o.act>.4&&!food.length){o.begT-=dt*(hb?3:1);if(o.begT<=0){o.beg=4+Math.random()*3;o.tx=Math.max(60,Math.min(W-60,(hb?hb*W:W*(.2+Math.random()*.6))+(Math.random()-.5)*140));o.ty=TOP+45;return .8}}
    // ngoài giờ hoạt động: tìm chỗ nghỉ (cá nhát, cá ăn đêm núp sau cây đá)
    if(o.act<.45&&!o.food){if(!o.rest){o.rest=1;const sp2=h.shy>.45||h.act==='night'?hideSpot(o):[Math.max(80,Math.min(W-80,o.x+(Math.random()-.5)*200)),SAND-30-Math.random()*40];o.tx=sp2[0];o.ty=sp2[1]}
      return Math.hypot(o.tx-o.x,o.ty-o.y)<30?.03:.35}
    o.rest=0;return null};
  // mỗi vài giây: giờ trong ngày, nước, ai là bố mẹ của cá con nào
  const upd=()=>{wq=tkWater();lowO2=tkLowO2(tank());el.classList.toggle('dirty',wq>=.5);const ph=tkPhase();el.classList.toggle('tk-night',ph==='night');el.classList.toggle('tk-dusk',ph==='dusk');const now=Date.now();
    fish.forEach(o=>{o.act=tkAct(o.f.sp);o.kid=null});
    fish.forEach(o=>{if(!o.f.fry||o.dead||tkSize(o.f)>=o.sp.min){o.par=null;o.guard=0;return}const gd=TK_GUARD[o.f.sp]||0,age=(now-(o.f.born||now))/tkD();
      const par=fish.filter(p=>p!==o&&!p.dead&&p.f.sp===o.f.sp&&!(p.f.fry&&tkSize(p.f)<p.sp.min)).sort((a,b)=>Math.hypot(a.x-o.x,a.y-o.y)-Math.hypot(b.x-o.x,b.y-o.y))[0]||null;
      o.par=par;o.guard=!!(gd&&par&&age<gd&&tkFat(par.f,now)>=.4);if(o.guard&&!par.kid)par.kid=o})};
  upd();
  // gõ kính: cá giật mình, cá nhát chạy núp
  const knock=(x,y)=>{if(x==null){x=W*(.25+Math.random()*.5);y=H*(.35+Math.random()*.3)}y=Math.max(TOP+20,Math.min(SAND-10,y));const rp=document.createElement('i');rp.className='tk-rip';rp.style.left=x*s+'px';rp.style.top=y*s+'px';FX.appendChild(rp);setTimeout(()=>rp.remove(),900);
    fish.forEach(o=>{if(o.dead||o.jump>0)return;const h=HB(o);const d=Math.hypot(o.x-x,o.y-y);if(Math.random()>.3+h.shy*.75)return;scare(o,x,y,(.5+h.shy*1.5)*(2+Math.random()*3)*Math.max(.35,1-d/700))})};
  let last=performance.now(),raf=0,alive=true,tick=0;
  const step=now=>{if(!alive)return;if(!el.isConnected){alive=false;return}raf=requestAnimationFrame(step);if(document.hidden){last=now;return}
    let dt=Math.min(.05,(now-last)/1000);last=now;tick+=dt;anchor.t-=dt;
    if(tick>3){tick=0;if(opt.edit&&(T.feeder||{}).own){const fs0=Object.values(T.fish).map(f=>f.fa).join();tkFeederTick();if(Object.values(tank().fish).map(f=>f.fa).join()!==fs0&&TKV)TKV.sync()}tkWith(opt.cid,()=>{fit();WCM=wcmOf();scaleTxt();place();drawEggs();fish.forEach(skin);murk();upd()})}
    // mồi
    for(let i=food.length-1;i>=0;i--){const fd=food[i];fd.age+=dt;fd.ph+=dt*3;
      if(fd.kind==='f'){if(fd.y<SAND){fd.vy=Math.min(26,fd.vy+dt*6);fd.y+=fd.vy*dt;fd.x+=Math.sin(fd.ph)*8*dt}else fd.y=SAND;if(fd.age>45){fd.el.remove();food.splice(i,1);try{tkDirt(.01)}catch(e){}continue}}
      else if(fd.kind==='lw'){const fl=SAND-3;if(fd.y<fl){fd.vy=Math.min(9,fd.vy+dt*4);fd.y+=fd.vy*dt}else fd.y=fl;fd.x+=Math.sin(fd.ph*2.5+i)*12*dt;fd.dir=Math.sin(fd.ph*1.3)>0?1:-1}
      else if(fd.kind==='lr'){const fl=SAND-4;if(fd.y<fl){fd.vy=Math.min(14,(fd.vy||0)+dt*6);fd.y+=fd.vy*dt;fd.x+=(fd.vx||0)*dt;fd.vx=(fd.vx||0)*.96}else{fd.y=fl;let near=null,nd=1e9;fish.forEach(o=>{if(o.dead)return;const d=Math.hypot(o.x-fd.x,o.y-fd.y);if(d<nd){nd=d;near=o}});if(near&&nd<60&&!(fd.flick>0)){fd.vx=(fd.x>=near.x?1:-1)*70;fd.flick=1.5}fd.flick=Math.max(0,(fd.flick||0)-dt);fd.vx=(fd.vx||0)*.92+Math.sin(fd.ph*.4+i)*4*dt;fd.x+=fd.vx*dt}fd.x=Math.max(20,Math.min(W-20,fd.x));fd.dir=(fd.vx||0)>=0?1:-1}
      else if(fd.kind==='lc'||fd.kind==='lf'){fd.y=TOP+6+Math.sin(fd.ph*2)*1.5;fd.x+=Math.sin(fd.ph*.5+i)*(fd.kind==='lf'?34:22)*dt+(fd.vx||0)*dt;fd.vx=(fd.vx||0)*.95;if(fd.x<30)fd.x=30;if(fd.x>W-30)fd.x=W-30;fd.dir=Math.cos(fd.ph*.5+i)>0?1:-1}
      else{let ax=Math.sin(fd.ph*.7+i)*60,ay=Math.cos(fd.ph*.9+i)*40;let near=null,nd=1e9;fish.forEach(o=>{if(o.dead)return;const d=Math.hypot(o.x-fd.x,o.y-fd.y);if(d<nd){nd=d;near=o}});
        if(near&&nd<170){ax+=(fd.x-near.x)/nd*300;ay+=(fd.y-near.y)/nd*300;fd.tire=(fd.tire||0)+dt}else fd.tire=Math.max(0,(fd.tire||0)-dt*.5);fd.vx+=ax*dt;fd.vy+=ay*dt;const sp=Math.hypot(fd.vx,fd.vy),mx=(near&&nd<170?70:35)*(fd.kind==='lg'?1.45:fd.kind==='lt'?1.25:fd.kind==='lp'?1.1:1)*Math.max(.4,1-(fd.tire||0)/12);if(sp>mx){fd.vx*=mx/sp;fd.vy*=mx/sp}
        fd.x+=fd.vx*dt;fd.y+=fd.vy*dt;if(fd.x<30){fd.x=30;fd.vx=Math.abs(fd.vx)}if(fd.x>W-30){fd.x=W-30;fd.vx=-Math.abs(fd.vx)}if(fd.y<TOP+20){fd.y=TOP+20;fd.vy=Math.abs(fd.vy)}if(fd.y>SAND-10){fd.y=SAND-10;fd.vy=-Math.abs(fd.vy)}if(Math.abs(fd.vx)>5)fd.dir=fd.vx>0?1:-1}
      const z=Math.max(fd.kind==='f'?3:7,(TK_PCM[fd.kind]||4)/WCM*W*(fd.kind==='f'?1:1.7));fd.el.style.transform=`translate(${(fd.x-z/2)*s}px,${(fd.y-z/4)*s}px)`+(fd.kind[0]==='l'?` scaleX(${fd.dir})`:'');if(fd.kind[0]==='l')fd.el.style.width=z*s+'px';else{fd.el.style.width=fd.el.style.height=z*s+'px'}}
    // cá
    fish.forEach(o=>{const f=o.f,sp=o.sp,size=tkSize(f),bu=LWB(o),Lw=bu*240/152,ks=Math.max(.2,Math.min(1.3,Math.sqrt(Lw/Math.max(1,sp.len*size*240/152))));
      if(o.dead){o.y+=(TOP+10-o.y)*dt*.3;o.x+=Math.sin(now/3000+o.ph)*6*dt;o.ang=Math.PI;o.el.style.width=Lw*s+'px';o.el.style.transform=`translate(${(o.x-Lw/2)*s}px,${(o.y-Lw*70/240)*s}px)`;o.fi.style.transform=`scaleX(${o.dir}) rotate(180deg)`;return}
      const fat=tkFat(f),weak=(fat<.2?.55:fat<.35?.8:1)*(f.sick?.7:1),hungry=tkBel((opt.edit&&tank().fish[o.id])||f)<.85&&!(o.jump>0)&&!(o.scare>.3)&&!o.chase&&!(o.f.fry&&size<sp.min&&o.guard);
      const ov=o.jump>0?0:over(o,dt,fat,size);let spd=(ov==null?pick(o,dt)*Math.max(.3,Math.min(1.2,o.act)):ov)*sp.spd*70*(0.7+size*.4)*weak*ks;
      // tìm mồi
      if(hungry&&food.length){if(!o.food||!food.includes(o.food)){if(o.notice<=0)o.notice=(.25+Math.random()*(sp.beh==='bottom'||sp.beh==='sit'?1.6:sp.beh==='school'?.4:.9))/Math.max(.35,Math.min(1,o.act))*(1+4*Math.max(0,tkBel((opt.edit&&tank().fish[o.id])||f)-.3));o.notice-=dt; /* bản 279: cá đã lưng bụng chậm để ý mồi hơn, nhường cá đói */
          if(o.notice<=0){let best=null,bd=1e9;food.forEach(fd=>{if(!canSee(o,fd)||!tkMouthOK(o.f,fd.kind)||tkPicky(o.f,fd.kind))return;const tg=fish.reduce((n,p)=>n+(p!==o&&p.food===fd?1:0),0);const d=Math.hypot(fd.x-o.x,fd.y-o.y)*(fd.kind==='f'||tkFits(o.f.sp,fd.kind)?1:2)*(1+tg*1.5);if(d<bd){bd=d;best=fd}});o.food=best;o.notice=0}}
        if(o.food){const fd=o.food;const lead=fd.kind[0]==='l'?.35:0,ml=(o.A.mouth.x-.5)*Lw,fx=fd.x+(fd.vx||0)*lead,sd=fx>=o.x?1:-1;o.tx=fx-sd*Math.cos(o.ang)*ml;o.ty=fd.y+(fd.vy||0)*lead;const d=Math.hypot(fd.x-o.x,fd.y-o.y);
          spd=sp.spd*70*(.9+size*.4)*weak*(fd.kind[0]==='l'?1.7:1.25)*((sp.beh==='ambush'||sp.beh==='lurktop'||sp.beh==='sit'||sp.beh==='hover')&&d<300?2.6:1)*(sp.beh==='dash'?1.2:1)*ks;o.tt=.5}}
      else o.food=null;
      if(o.jump>0){o.jump-=dt;const pj=Math.min(1,1-o.jump/1.4);o.x=Math.max(bu*.5+6,Math.min(W-bu*.5-6,o.x+o.dir*90*dt));o.y=o.jy-Math.sin(Math.PI*pj)*Math.max(60,o.jy-TOP+40);o.vx=o.dir*90;o.vy=-Math.cos(Math.PI*pj)*140;if(o.jump<=0){o.y=Math.max(TOP+25,o.jy);o.vy=40;for(let i=0;i<12;i++)spawnBub(o.x+(Math.random()-.5)*50,TOP+10,2+Math.random()*4);o.tt=0}}else{
      const dx=o.tx-o.x,dy=o.ty-o.y,dd=Math.hypot(dx,dy)||1;const want=dd<(o.food?1.5:Math.min(20,bu*.8+2))?0:spd*(o.food&&dd<bu*2?Math.max(.35,dd/(bu*2)):1);const k=Math.min(1,dt*(o.food?3.2:1.4));
      o.vx+=(dx/dd*want-o.vx)*k;o.vy+=(dy/dd*want*.75-o.vy)*k;
      // tách nhau ra một chút
      fish.forEach(p=>{if(p===o||p.dead)return;const ex=o.x-p.x,ey=o.y-p.y,e=Math.hypot(ex,ey);const pl=p.sp.len*tkSize(p.f);let rr=(Lw+LWB(p)*240/152)*.28;const danger=p.f.sp!==o.f.sp&&pl>sp.len*size*2.2&&tkBel(p.f)<.5;if(danger)rr*=2.4;if(e<rr&&e>0){const k2=(1-e/rr)*(danger?380:220)*dt;o.vx+=ex/e*k2;o.vy+=ey/e*k2}});
      o.x+=o.vx*dt;o.y+=o.vy*dt;const m=bu*.5+6,hh=bu*(sp.h||.3)*.5+4;o.x=Math.max(m,Math.min(W-m,o.x));o.y=Math.max(TOP+Math.max(2,hh*.7),Math.min(SAND-Math.max(3,hh*.8),o.y));if(o.x<=m&&o.vx<0||o.x>=W-m&&o.vx>0)o.vx*=-.3;
      if(o.vx>8&&o.dir<0)o.dir=1;else if(o.vx<-8&&o.dir>0)o.dir=-1}
      const ta=Math.max(-.45,Math.min(.45,Math.atan2(o.vy,Math.abs(o.vx)+10)+(sp.beh==='hover'&&!o.food?.18:0)));o.ang+=(ta-o.ang)*Math.min(1,dt*4);
      const v=Math.hypot(o.vx,o.vy);o.ph+=dt*(2.2+v/22)*(fat<.2?.6:1)*(o.rest?.45:1);
      // đớp
      o.missT=Math.max(0,(o.missT||0)-dt);if(o.food&&!(o.missT>0)){const A=o.A,mxl=(A.mouth.x-.5)*Lw,mx=o.x+o.dir*Math.cos(o.ang)*mxl,my=o.y+Math.sin(o.ang)*mxl;const fd=o.food;if(Math.hypot(fd.x-mx,fd.y-my)<Math.max(3+2*size,Lw*.2)){if(Math.random()<tkCatchP(o.f,fd.kind,sp.beh,fat))eat(o,fd);else{o.missT=.8+Math.random()*.6;o.jaw=1;if(fd.kind[0]==='l'&&fd.kind!=='lw'){const a=Math.random()*6.28,pw=fd.kind==='lc'?20:55;fd.vx=(fd.vx||0)+Math.cos(a)*pw+o.dir*pw*.6;fd.vy=(fd.vy||0)+Math.sin(a)*pw*.5;fd.tire=0}for(let i=0;i<3;i++)spawnBub(fd.x+(Math.random()-.5)*8,fd.y,1+Math.random()*1.5)}}}
      o.jaw=Math.max(0,o.jaw-dt*3.5);const jo=o.food&&Math.hypot(o.food.x-o.x,o.food.y-o.y)<Lw*.7?.7:0;
      o.el.style.width=Lw*s+'px';o.el.style.transform=`translate(${(o.x-Lw/2)*s}px,${(o.y-Lw*70/240)*s}px)`;
      o.fi.style.transform=`scaleX(${o.dir}) rotate(${o.ang.toFixed(3)}rad)`;{const pl=o.scare>0;if(o.pale!==pl){o.pale=pl;o.el.classList.toggle('pale',pl)}}
      /* bản 271: bơi thật hơn, thân uốn theo nhịp (nghiêng phần sau quanh đầu), đuôi quẫy trễ nhịp so với thân */{const A=o.A||{},amp=o.dead?0:Math.min(6,2.2+v/45),sk=Math.sin(o.ph)*amp,dy=Math.tan(sk*Math.PI/180)*((A.tox||.2)-(A.hx||.85))*240/140*100;o.b.style.transform=`skewY(${sk.toFixed(2)}deg)`;o.t.style.transform=`translateY(${dy.toFixed(2)}%) rotate(${(o.dead?0:Math.sin(o.ph-1.1)*Math.min(26,12+v/9)).toFixed(1)}deg)`}o.j.style.transform=`rotate(${(Math.max(o.jaw,jo)*24).toFixed(1)}deg)`});
    // bọt khí
    items.forEach(it=>{if(it.k==='air'&&Math.random()<dt*6)spawnBub(it.x+(Math.random()-.5)*8,SAND-6)});
    if(Math.random()<dt*.6)spawnBub(W*Math.random(),SAND-4,2);
    for(let i=bub.length-1;i>=0;i--){const b=bub[i];b.ph+=dt*4;b.y+=b.vy*dt;b.x+=Math.sin(b.ph)*10*dt;if(b.y<WL+3){b.el.remove();bub.splice(i,1);continue}b.el.style.width=b.el.style.height=b.r*2*s+'px';b.el.style.transform=`translate(${(b.x-b.r)*s}px,${(b.y-b.r)*s}px)`}};
  raf=requestAnimationFrame(step);
  const scaleTxt=()=>{const e=el.querySelector('.tk-scale');if(e)e.innerHTML=`<i></i>${L('Bể rộng','Tank')} ${WCM>=100?(Math.round(WCM/10)/10+'').replace('.',L(',','.'))+' m':WCM+' cm'}${Z>1.01?' · ×'+(Math.round(Z*10)/10+'').replace('.',L(',','.')):''}`};
  const apply=()=>{const r=el.getBoundingClientRect();PX=Math.min(0,Math.max(r.width-r.width*Z,PX));PY=Math.min(0,Math.max(r.height-r.height*Z,PY));if(opt.edit)TKZOOM={z:Z,px:PX,py:PY};WD.style.transform=Z>1.001?`translate(${PX}px,${PY}px) scale(${Z})`:'';el.classList.toggle('zoomed',Z>1.001);scaleTxt()};
  const zoomBy=(f,cx,cy)=>{const r=el.getBoundingClientRect();if(cx==null){cx=r.left+r.width/2;cy=r.top+r.height/2}const z2=Math.max(1,Math.min(30,Z*f));const ox=cx-r.left,oy=cy-r.top;PX=ox-(ox-PX)*z2/Z;PY=oy-(oy-PY)*z2/Z;Z=z2;if(Z<=1.001){Z=1;PX=PY=0}apply()};
  const zm={moved:0};
  {const sc=document.createElement('div');sc.className='tk-scale';el.appendChild(sc);scaleTxt();if(Z>1.001)requestAnimationFrame(apply)}
  if(opt.edit){const zb=document.createElement('div');zb.className='tk-zoom';zb.innerHTML=`<button type="button" data-z="in" aria-label="${L('Phóng to','Zoom in')}">+</button><button type="button" data-z="out" aria-label="${L('Thu nhỏ','Zoom out')}">−</button><button type="button" data-z="fit" aria-label="${L('Xem cả bể','Fit')}">⤢</button>`;el.appendChild(zb);
    zb.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('[data-z]');if(!b)return;const k=b.dataset.z;if(k==='fit'){Z=1;PX=PY=0;apply()}else zoomBy(k==='in'?1.6:1/1.6)});
    zb.addEventListener('pointerdown',e=>e.stopPropagation());
    el.addEventListener('wheel',e=>{e.preventDefault();const d=e.deltaMode===1?e.deltaY*33:e.deltaY;zoomBy(Math.exp(-Math.max(-200,Math.min(200,d))*(e.ctrlKey?.01:.003)),e.clientX,e.clientY)},{passive:false});
    const pts=new Map();let st=null;
    el.addEventListener('pointerdown',e=>{if(e.target.closest('.tk-it,.tk-zoom'))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pts.size===2){const [a,b]=[...pts.values()];st={d:Math.hypot(a.x-b.x,a.y-b.y),z:Z,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2}}else st={x:e.clientX,y:e.clientY,px:PX,py:PY,go:0}});
    el.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId)||!st)return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pts.size>=2&&st.d){const [a,b]=[...pts.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);zoomBy(st.z*d/st.d/Z,(a.x+b.x)/2,(a.y+b.y)/2);zm.moved=1;return}
      if(Z>1.001&&st.x!=null){const dx=e.clientX-st.x,dy=e.clientY-st.y;if(!st.go&&Math.hypot(dx,dy)>8){st.go=1;try{el.setPointerCapture(e.pointerId)}catch(_){}}if(st.go){PX=st.px+dx;PY=st.py+dy;apply();zm.moved=1}}});
    const end=e=>{pts.delete(e.pointerId);if(!pts.size)st=null;else if(pts.size===1){const [a]=[...pts.values()];st={x:a.x,y:a.y,px:PX,py:PY,go:1}}};
    el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end)}
  // kéo đồ trang trí sang trái phải (bể lớn)
  if(opt.edit)IT.addEventListener('pointerdown',e=>{const im=e.target.closest('.tk-it');if(!im)return;e.preventDefault();const id=im.dataset.id,r=el.getBoundingClientRect();im.setPointerCapture(e.pointerId);im.classList.add('drag');
    const mv=ev=>{const x=Math.max(.04,Math.min(.96,(ev.clientX-r.left-PX)/(r.width*Z)));T.items[id]=Object.assign({},T.items[id],{x,mt:Date.now()});place()};
    const up=()=>{im.classList.remove('drag');im.removeEventListener('pointermove',mv);im.removeEventListener('pointerup',up);T.mt=Date.now();save()};im.addEventListener('pointermove',mv);im.addEventListener('pointerup',up)});
  return {food:(k,x,y,fid)=>addFood(k,x,y,fid),syncFood:want=>{let ch=0;const seen=new Set();for(let i=food.length-1;i>=0;i--){const fd=food[i];if(fd.kind==='f')continue;if(!fd.fid||!(fd.fid in want)||want[fd.fid]!==fd.kind||seen.has(fd.fid)){fd.el.remove();food.splice(i,1);ch=1}else seen.add(fd.fid)}{const live=new Set(food.map(f=>f.el));FX.querySelectorAll('.tk-prey,.tk-pel').forEach(e=>{if(!live.has(e)){e.remove();ch=1}})}const have=new Set(food.map(f=>f.fid));for(const id in want)if(!have.has(id)){addFood(want[id],null,null,id);ch=1}return ch},setFood:(k,n)=>{const c=food.filter(f=>f.kind===k);while(c.length>n){const fd=c.pop();fd.el.remove();food.splice(food.indexOf(fd),1)}for(let i=c.length;i<n;i++)addFood(k,null,null)},foodCount:k=>food.filter(f=>f.kind===k).length,sync,redrawItems:drawItems,toX:cx=>{const r=el.getBoundingClientRect();return (cx-r.left-PX)/(s*Z)},toY:cy=>{const r=el.getBoundingClientRect();return (cy-r.top-PY)/(s*Z)},pan:(dx,dy)=>{if(Z<=1.001)return;PX-=dx;PY-=dy;apply()},rect:()=>el.getBoundingClientRect(),get Z(){return Z},panned:()=>{const v=zm.moved;zm.moved=0;return v},zoom:(d,cx,cy)=>zoomBy(d,cx,cy),stop(){alive=false;cancelAnimationFrame(raf)},get el(){return el},flush(){let n=0;const now=Date.now();for(const fd of food.slice()){if(!food.includes(fd))continue;const TF=tank().fish;let best=null,bs=1e9;fish.forEach(o=>{const f=(opt.edit&&TF[o.id])||o.f;if(!f||f.dead||f.del)return;const c=o.food===fd;if(!c&&(tkBel(f,now)>=.85||!tkMouthOK(f,fd.kind)||tkPicky(f,fd.kind)))return;const sc=(c?0:1e6)+(fd.kind==='f'||tkFits(f.sp,fd.kind)?0:1e5)+Math.hypot(fd.x-o.x,fd.y-o.y);if(sc<bs){bs=sc;best=o}});if(best){eat(best,fd);n++}}return n},fish:()=>fish,knock,get W(){return W}};
}

/* ---- màn Bể cá ---- */
let TKQ={},TKZOOM={z:1,px:0,py:0},TKFL=0;
// bản 257 (Nhân xin): rời bể (đổi tab, thoát app) thì mồi cá đang đuổi / cá đói ăn được tự vào bụng luôn, khỏi đợi cá bắt
function tkFlushOut(force){if(!TKV||!TKV.flush)return;const e=TKV.el;if(!force&&e&&document.body.contains(e))return;TKFL=1;try{if(TKV.flush())save()}catch(x){}TKFL=0}
document.addEventListener('visibilitychange',()=>{if(document.hidden)tkFlushOut(1)});let TKRMT=0,TKV=null,TKTAB='fish',TKSEL=null,TKADV=false;
function tkFoodSync(T){if(!TKV||!TKV.syncFood)return 0;const want={};TK_PK.forEach(k=>{const ids=tkPfList(T,k).filter(id=>!(T.ate||{})[id]).sort((a,b)=>T.pf[a].t-T.pf[b].t);ids.filter(id=>T.pf[id].w).slice(-48).forEach(id=>want[id]=k);ids.filter(id=>!T.pf[id].w).slice(0,Math.max(0,Math.min(30,tkSum(T,k)))).forEach(id=>want[id]=k)});return TKV.syncFood(want)}
function tkPinAdd(k,d){const T=tank();const P=Object.assign({},T.pin||{});P[k]=Math.max(0,Math.min(tkSum(T,k),(+P[k]||0)+d));T.pin=P;T.pmt=T.mt=Date.now();clearTimeout(tkPinAdd.t);tkPinAdd.t=setTimeout(save,800)}
function tkFeed(id,kind,paid){const T=tank();const f=T.fish[id];if(!f)return;const sp=TK_SP[f.sp]||TK_SP.piranha,now=Date.now();
  const kk=kind==='lww'?'lw':kind;const val=(kind==='lww'?TK_PREY.lw.val/TK_WORMS:(TK_PREY[kind]||{val:1}).val)*(tkDiet(f.sp,kk)===2?1.25:1);const v=Math.max(0,tkFat(f,now)),b=tkBel(f,now);f.fat=v;const sz=tkSize(f),capE=f.fry&&sz<sp.min?sp.cap*Math.max(.12,Math.pow(sz/sp.min,2)):sp.cap;f.bel=Math.min(1,b+val/capE);f.fa=now;f.eat=(f.eat||0)+Math.round(val*Math.max(.1,1-.6*tkWater(now)*tkDirtK(f.sp))*(f.sick?.3:1)*(f.groUntil>now?1.5:1)*100)/100;f.mt=now;tkDirt(.002*val);T.fish=Object.assign({},T.fish,{[id]:Object.assign({},f)});
  if(!paid)tkAdd('spent',kind,1);clearTimeout(tkFeed.t);tkFeed.t=setTimeout(save,700);tkPanel()}
function tkStarter(){const T=tank();
  shell(`${header()}<div class="tkstart-h"><button class="btn line sm" id="tkstback">‹ ${L('Chọn bể khác','Other tanks')}</button><h2>${L('Chọn con cá đầu tiên','Pick your first fish')}</h2><p>${L(`${esc(tkName(TKCUR))} đang trống. Chọn một con miễn phí để bắt đầu. Học thẻ ra tiền để mua mồi; bỏ đói lâu thì cá gầy rồi chết.`,`This tank is empty. Pick a free fish to start. Studying earns coins for food; starve it too long and it dies.`)}</p></div>
   <div class="tkstart">${TK_STARTERS.map(k=>{const sp=TK_SP[k],A=tkArt(k,.8,false,'base');return `<button class="card tkst" data-tkstart="${k}"><div class="tkfp"><img src="${A.tail}" alt=""><img src="${A.body}" alt=""><img src="${A.jaw}" alt=""></div><b>${L(sp.n[0],sp.n[1])}</b><div class="tiny">${L(sp.d[0],sp.d[1])}</div>${tkStatBars(k,{len:1,short:1})}<span class="btn bee sm tkst-go">${L('Chọn con này','Pick this one')}</span></button>`}).join('')}</div>`);
  {const b=$('#tkstback');if(b)b.onclick=()=>{TKIN=false;render()}}
  $$('[data-tkstart]').forEach(b=>b.onclick=()=>{const now=Date.now();T.fish=Object.assign({},T.fish,{f1:{sp:b.dataset.tkstart,m:'base',name:'',born:now,eat:0,fat:.8,fa:now,mt:now}});T.started=1;T.mt=now;save();tankScreen()})}
let TKTOOL='k',TKIN=false,TKOPEN=true,TKSHOP='today';
function tkSaveIds(){return [...(S.tank&&S.tank.hide?[]:['main']),...Object.keys(S.tank2||{}).filter(k=>S.tank2[k]&&S.tank2[k].fish&&!S.tank2[k].del).sort((a,b)=>(S.tank2[a].created||0)-(S.tank2[b].created||0))]}
function tkSavesScreen(){if(!S.tank||!S.tank.fish){S.tank=tkFresh();save()}const ids=tkSaveIds();
  const prev=t=>{const live=Object.values(t.fish||{}).filter(f=>!f.del&&!f.dead).slice(0,5);return live.map((f,i)=>{const A=tkArt(f.sp,.8,false,f.m);return `<div class="tkfp" style="--i:${i}"><img src="${A.tail}" alt=""><img src="${A.body}" alt=""><img src="${A.jaw}" alt=""></div>`}).join('')||`<span class="tksv-e">${L('Bể trống','Empty tank')}</span>`};
  const card=(id,n,N)=>{const t=id==='main'?S.tank:S.tank2[id];const fs=Object.values(t.fish||{}).filter(f=>!f.del),live=fs.filter(f=>!f.dead).length;
     return `<div class="tksv ${id===TKCUR?'cur':''}" style="--n:${n}"><div class="tksv-p tk-l-${t.light||'day'}"><span class="tksv-no">${n+1}</span>${id===TKCUR?`<span class="tksv-cur">${L('Đang chơi','Playing')}</span>`:''}${prev(t)}</div>
      <div class="tksv-m"><input class="tksv-n" data-tksvn="${id}" value="${esc(tkName(id))}" aria-label="${L('Tên bể','Tank name')}"><div class="tkchips">${tkChip('fish',live+' '+L('con cá','fish'))}${N>1?`<span class="tksv-ord"><button data-tksvmv="${id}|-1" ${n?'':'disabled'} aria-label="${L('Đưa lên trước','Move earlier')}">‹</button><button data-tksvmv="${id}|1" ${n<N-1?'':'disabled'} aria-label="${L('Đưa ra sau','Move later')}">›</button></span>`:''}</div></div>
      <div class="tksv-b"><button class="tkbig" data-tksvgo="${id}">${id===TKCUR?L('Tiếp tục','Continue'):L('Vào bể','Open')}</button><button class="tkbig ghost sm" data-tksvdel="${id}" data-root="${t.solo?1:''}">${t.solo&&tkSvIds(id).length>1?L('Xóa cả save','Delete save'):L('Xóa','Delete')}</button></div></div>`};
  const svs=tkSvList(),groups=svs.map(sv=>tkOrdSort(sv==='main'?ids.filter(id=>tkSv(id)==='main'):tkSvIdsRaw(sv)));
  shell(`${header()}<div class="tkgame tksaves"><div class="tksv-h"><h2>${L('Chọn file save','Choose a save')}</h2></div>
   ${svs.map((sv,i)=>`<section class="tksv-sec shared"><div class="tksv-sh"><div><input class="tksv-n" data-tksvsn="${sv}" value="${esc(tkSvName(sv))}" aria-label="${L('Tên file save','Save name')}"><p>${L('Các bể trong file save này dùng chung kho tiền, mồi và thuốc, chuyển cá qua lại được. Cá, nước, đồ trang trí và thiết bị thì riêng từng bể.','Tanks in this save share coins, prey and medicine, and fish can move between them. Fish, water, decor and equipment are per tank.')}</p></div><div class="tksv-bal">${TKCOIN}<b>${XU(tkWallet('c',sv))}</b><span>${L('tiền trong file save này','coins in this save')}</span></div>${svs.length>1?`<button class="tkbig ghost sm tksv-x" data-tksvx="${sv}">${L('Xóa file save','Delete save')}</button>`:''}</div>
    <div class="tksv-grid">${groups[i].map((id,n)=>card(id,n,groups[i].length)).join('')}<button class="tksv new" data-tksvadd="${sv}"><span class="tksv-plus">${TKI.plus}</span><b>${L('Thêm bể','Add a tank')}</b><span>${L(`${tkTankPrice()?'Giá '+XU(tkTankPrice())+'đ. ':''}Bể trống, dùng chung kho của file save này.`,`${tkTankPrice()?'Costs '+XU(tkTankPrice())+' coins. ':''}Empty tank sharing this save's store.`)}</span></button></div></section>`).join('')}
   <button class="tksv new tksv-newsave" id="tksvsolo"><span class="tksv-plus">${TKI.plus}</span><b>${L('Tạo file save mới','New save')}</b><span>${L('Chơi lại từ đầu với kho riêng: 15.000đ, 14 tép và một con cá tự chọn. Học thẻ cộng tiền cho mọi file save.','Start over with its own store: 600 coins, 14 shrimp and a starter fish. Studying pays every save.')}</span></button></div>`);
  const go=id=>{tkSetCur(id);TKIN=true;TKOPEN=true;TKSND.play('open');render()};
  $$('[data-tksvgo]').forEach(b=>b.onclick=()=>go(b.dataset.tksvgo));
  $$('[data-tksvmv]').forEach(b=>b.onclick=()=>{const [id,d]=b.dataset.tksvmv.split('|');tkSvMove(id,+d);render()});
  $$('[data-tksvn]').forEach(i=>i.onchange=()=>{const id=i.dataset.tksvn,t=id==='main'?S.tank:S.tank2[id];if(!t)return;t.name=i.value.trim().slice(0,30);t.mt=t.nmt=Date.now();if(id!=='main')S.tank2=Object.assign({},S.tank2);save()});
  /* bản 273 (Nhân xin): không cho xóa bể còn cá, trứng hoặc đồ đặt trong hồ (lọc, thùng nuôi mồi, sục khí, trang trí) */
  const tkBusy=ids=>{let f=0,e=0,q=0;ids.forEach(x=>{const t=x==='main'?S.tank:(S.tank2||{})[x];if(!t||t.del)return;f+=Object.values(t.fish||{}).filter(v=>!v.del).length;e+=tkEggs(t).length;f+=tkHoldList(t).length;q+=Object.values(t.items||{}).filter(v=>!v.del).length+((t.feeder||{}).own?1:0)+((t.filter|0)?1:0)+(t.lights||[]).filter(x=>x!=='day').length+(t.sands||[]).filter(x=>x!=='light').length}); /* bản 287: đèn, cát cũng phải cất vào Kho trước khi xóa */
    if(!f&&!e&&!q)return '';const w=[];if(f)w.push(L(f+' cá',f+' fish'));if(e)w.push(L(e+' ổ trứng',e+' egg clutches'));if(q)w.push(L(q+' đồ/thiết bị',q+' items/devices'));
    return L('Chưa xóa được: bể còn '+w.join(', ')+'. Chuyển hoặc bán cá, cất đồ vào Kho trước.','Can\'t delete: the tank still has '+w.join(', ')+'. Move or sell fish and stow items first.')};
  $$('[data-tksvdel]').forEach(b=>b.onclick=()=>{const id=b.dataset.tksvdel;{const ot=id==='main'?S.tank:(S.tank2||{})[id],why=tkBusy(ot&&ot.solo?tkSvIds(id):[id]);if(why){toast(why);return}}if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent=L('Bấm lần nữa để xóa hẳn','Tap again to delete');setTimeout(()=>{if(b.isConnected){b.dataset.ok='';b.textContent=L('Xóa','Delete')}},3500);return}
    const now=Date.now();if(id==='main'){S.tank=Object.assign({},S.tank,{hide:1,hmt:now,mt:now})}else{const ot=S.tank2[id],sv=tkSv(id),O=sv==='main'?S.tank:S.tank2[sv],dl={[id]:{del:1,mt:now}};if(ot&&ot.solo)tkSvIds(id).forEach(x=>{if(x!==id)dl[x]={del:1,mt:now}});if(ot&&ot.fish&&!ot.solo&&O&&O.fish){const ks=new Set(['c','f',...TK_PK,...Object.keys(TK_MED)]);[...Object.values(ot.earn||{}),...Object.values(ot.spent||{}),ot.gift||{}].forEach(e=>Object.keys(e||{}).forEach(k=>ks.add(k)));ks.forEach(k=>{const left=tkSumRaw(ot,k);if(Math.abs(left)>1e-9)tkCat('skip',()=>tkAddTo(O,left>0?'earn':'spent',k,(k==='c'?TK_XU:1)*Math.abs(left)))}) /* bản 284: trước chỉ chuyển phần dương, mồi đã ăn ở bể bị xóa thành mồi ảo cộng lại vào kho */}S.tank2=Object.assign({},S.tank2,dl)}
    let left=tkSaveIds();if(!left.length){const nid='t'+now.toString(36),t=tkFresh();t.gift={f:0,l:0,c:0};t.started=1;t.name=L('Bể số 1','Tank 1');t.created=now;S.tank2=Object.assign({},S.tank2,{[nid]:t});left=[nid]}
    if(TKCUR===id||!left.includes(TKCUR))tkSetCur(left[0]);save();render()});
  // bản 226: xóa cả một file save (kể cả File save 1, Nhân dặn các save ngang nhau). Bấm hai lần; phải còn ít nhất một save khác
  $$('[data-tksvx]').forEach(b=>b.onclick=()=>{const sv=b.dataset.tksvx;if(tkSvList().length<2)return;{const why=tkBusy(tkSvIds(sv));if(why){toast(why);return}}if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent=L('Bấm lần nữa: xóa hết bể, cá, tiền của save này','Tap again to delete everything in this save');setTimeout(()=>{if(b.isConnected){b.dataset.ok='';b.textContent=L('Xóa file save','Delete save')}},4000);return}
    const now=Date.now(),ids=tkSvIds(sv),dl={};ids.forEach(id=>{if(id==='main')S.tank=Object.assign({},S.tank,{hide:1,hmt:now,mt:now});else dl[id]={del:1,mt:now}});
    if(sv!=='main')dl[sv]={del:1,mt:now};S.tank2=Object.assign({},S.tank2,dl);
    const left=tkSaveIds();if(!left.includes(TKCUR)&&left.length)tkSetCur(left[0]);save();toast(L('Đã xóa file save','Save deleted'));render()});
  $$('[data-tksvsn]').forEach(i=>i.onchange=()=>{const sv=i.dataset.tksvsn,O=sv==='main'?S.tank:S.tank2[sv];if(!O)return;O.svn=i.value.trim().slice(0,30);O.mt=O.snmt=Date.now();if(sv!=='main')S.tank2=Object.assign({},S.tank2);save()});
  $$('[data-tksvadd]').forEach(b=>b.onclick=()=>{const sv=b.dataset.tksvadd,pr=tkTankPrice(),O=sv==='main'?S.tank:S.tank2[sv];if(tkWallet('c',sv)<pr){toast(L(`Cần ${XU(pr)}đ để mở bể mới`,`Need ${XU(pr)} coins for a new tank`));return}
    if(pr>0&&O)tkCat('be',()=>tkAddTo(O,'spent','c',pr));const now=Date.now(),id='t'+now.toString(36);const t=tkFresh();t.gift={f:0,l:0,c:0};t.started=1;if(sv!=='main')t.sv=sv;
    t.name=L(`Bể số ${(sv==='main'?ids.filter(x=>tkSv(x)==='main'):tkSvIds(sv)).length+1}`,`Tank ${(sv==='main'?ids.filter(x=>tkSv(x)==='main'):tkSvIds(sv)).length+1}`);t.created=now;S.tank2=Object.assign({},S.tank2,{[id]:t});save();go(id)});
  $('#tksvsolo').onclick=()=>{const now=Date.now(),id='t'+now.toString(36);const t=tkFresh();t.solo=1;t.started=0;t.name=L('Bể số 1','Tank 1');t.created=now;S.tank2=Object.assign({},S.tank2,{[id]:t});save();go(id)}}
let TKSYNCAT=0;
// bản 240: Nhân xin 100.000đ đền bù (2026-12-05). Ghi vào ô thu riêng 'bu-239' của bể số 1; máy nào ghi cũng cùng số nên gộp không bị cộng hai lần
function tkComp(){try{if(GUEST)return;const T=S.tank;if(!T||!T.fish||(T.earn&&T.earn['bu-239']))return;T.earn=Object.assign({},T.earn,{'bu-239':{c:100000/TK_XU}});T.mt=Date.now();save();setTimeout(()=>toast(L('Đã nhận 100.000đ tiền đền bù','Received 100,000 compensation')),600)}catch(e){}}
function tankScreen(){tkComp();try{if(typeof SYNC!=='undefined'&&SYNC.run&&Date.now()-TKSYNCAT>15000){TKSYNCAT=Date.now();Promise.resolve(SYNC.run()).catch(()=>{})}}catch(e){}if(!TKIN)return tkSavesScreen();const T=tank();tkCheckDeaths();if(!T.started&&!Object.keys(T.fish).length)return tkStarter();
  const tabs=[['fish',L('Cá của tui','My fish'),'fish'],['kho',L('Kho','Storage')+(tkHoldList().length?` · ${tkHoldList().length} cá chờ`:''),'box'],['shop',L('Cửa hàng','Shop'),'shop'],['market',L('Chợ cá','Market'),'chart'],['book',L('Sổ tay','Notebook'),'book'],['earn',L('Cài đặt','Settings'),'gear']];
  shell(`${header()}<div class="tkgame"><div class="tkstage" id="tkstage"><div class="tkview" id="tkview"></div>
   <div class="tkhud"><div class="hudl"><button class="hbtn" id="tksaves" title="${L('Đổi bể','Switch tank')}">${TKI.grid}</button> <button class="hbtn" id="tkbell" title="${L('Chuyện trong bể','Tank news')}">${TKI.bell}<i class="tkbadge" id="tkbadge"></i></button><button class="hbtn" id="tkview2" title="${L('Ngắm bể','Watch mode')}">${TKI.eye}</button><span class="hname">${esc(tkName(TKCUR))}</span>${tkSvList().length>1?`<span class="hsolo">${esc(tkSvName(tkSv()))}</span>`:''}</div><div class="hudr" id="tkinv"></div></div>
   <div class="tkhint" id="tkmsg"></div>
   <div class="tkfoot"><div class="tkdock">
     <button class="dk ${TKTOOL==='l'?'on':''}" data-tktool="l" id="tkfeedb"><span class="dki"><img id="tkpimg" src="${tkPreyArt(TK_PREY[TKPREY].icon||TK_PREY[TKPREY].art)}" alt=""></span><span class="dkl">${L('Thả mồi','Feed')}</span><em id="tklc"></em></button><div class="tkppop" id="tkppop"></div>
     <button class="dk med" id="tkmedb"><span class="dki">${TKI.pill}</span><span class="dkl">${L('Thuốc','Medicine')}</span><em id="tkmedc"></em></button><div class="tkppop tkmpop" id="tkmpop"></div>
     <button class="dk wash" id="tkwash"><span class="dki">${TKI.bucket}</span><span class="dkl">${L('Thay nước','Water')}</span><em id="tkwashc"></em></button><div class="tkppop tkwpop" id="tkwpop"></div></div>
    </div>
   <div class="tksheet open v114" id="tksheet"><div class="tksh-h"><b id="tksht" hidden>${(tabs.find(x=>x[0]===TKTAB)||tabs[0])[1]}</b><div class="tkshtabs">${tabs.map(([k,l,ic])=>`<button data-tks="${k}" class="mk-${k} ${TKTAB===k?'on':''}">${TKI[ic]}<span>${l}</span></button>`).join('')}</div></div><div class="tksh-b" id="tkshb"><div id="tkpanel"></div></div></div>
  </div></div>`);
  tkNoPellets();TKV=tkMount($('#tkview'),{edit:true,onEat:(id,k,fid)=>{if(!TKFL)TKSND.play('eat');TKDBG.e++;const T0=tank();const wm=k==='lw'&&fid&&(T0.pf||{})[fid]&&T0.pf[fid].w;if(wm){if(tkAte(T0,fid,'lww')){tkFeed(id,'lww',1);const o=TKV.fish().find(x=>x.id===id),T=tank();if(o&&T.fish[id])o.f=T.fish[id]}return}if(!tkAte(T0,fid,k)){TKDBG.f++;if(fid&&(T0.pf||{})[fid]){const pf=Object.assign({},T0.pf);delete pf[fid];T0.pf=pf;T0.mt=Date.now()}return}tkFeed(id,k,1);const T=tank(),all=TKV.fish(),o=all.find(x=>x.id===id);if(o&&T.fish[id])o.f=T.fish[id];
    // bản 198: một phần trùn chỉ là một nắm trùn, mấy con cá bột đang đói ở gần cùng ăn chung (tối đa 4 con nữa)
    if(k==='lw'&&o&&T.fish[id]&&T.fish[id].fry){const now=Date.now();all.filter(p=>p!==o&&p.f&&p.f.fry&&!p.f.dead&&T.fish[p.id]&&!T.fish[p.id].del&&tkBel(T.fish[p.id],now)<.85&&Math.hypot(p.x-o.x,p.y-o.y)<150)
      .sort((a,b)=>Math.hypot(a.x-o.x,a.y-o.y)-Math.hypot(b.x-o.x,b.y-o.y)).slice(0,4).forEach(p=>{tkFeed(p.id,k,1);const T2=tank();if(T2.fish[p.id])p.f=T2.fish[p.id];p.jaw=1})}}});
  {const T=tank();tkPfMigrate(T);tkAteFold(T);tkFoodSync(T)}
  const hasAir=()=>Object.values(tank().items||{}).some(v=>!v.del&&v.k==='air');
  // âm thanh cần một lần chạm mới phát được; rời tab thì tắt
  const stg=$('#tkstage');stg.addEventListener('pointerdown',()=>TKSND.wake(hasAir()),{once:true});if(TKSND.wakeOk)TKSND.wake(hasAir());
  clearInterval(tankScreen.iv);tankScreen.iv=setInterval(()=>{if(!document.querySelector('.tkgame #tkview')){TKSND.stop();tkFlushOut();clearInterval(tankScreen.iv);return}if(document.hidden)TKSND.stop();try{const T=tank();tkPfMigrate(T);if(tkFoodSync(T))tkInv()}catch(e){}},1000);
  const drop=(k,x,y)=>{const T=tank();const have=tkSum(T,k)-tkFl(k);if(have<1){const other=TK_PK.some(q=>q!==k&&tkSum(T,q)-tkFl(q)>=1);toast(other?L(`Hết ${TK_PREY[k].n[0].toLowerCase()}, đổi mồi khác`,`Out of ${TK_PREY[k].n[1].toLowerCase()}. Hold Feed to pick another prey.`):L('Hết mồi sống','No live prey'));return}
    if(TKV.foodCount(k)>=(k==='lw'?48:30))return;let fid;if(k==='lw'){tkAdd('spent','lw',1);for(let j=0;j<TK_WORMS;j++){const f2=tkPfAdd('lw',1);TKV.food('lw',x+(Math.random()-.5)*46,y+(Math.random()-.5)*20,f2)}fid=null}else fid=tkPfAdd(k);if(!Object.values(T.fish).some(f=>!f.del&&!f.dead))toast(L('Trong bể chưa có cá nào còn sống.','No living fish in the tank.'));else if(!Object.values(T.fish).some(f=>!f.del&&!f.dead&&tkBel(f,Date.now())<.85))toast(L('Cá đang no, mồi cứ bơi chờ','The fish are full'));if(fid)TKV.food(k,x,y,fid);TKSND.play('drop');try{tkFeedNote(x/(TKV.W||1000))}catch(e){}tkInv()};
  let ht=0;const tmsg=(show)=>{if(TKTOOL==='f')TKTOOL='l';const m=$('#tkmsg');if(!m)return;m.textContent=TKTOOL==='k'?L('Chạm vào bể để gõ kính · bấm nút mồi để cho ăn','Tap the tank to knock · tap the prey button to feed'):L(`Chạm vào bể để thả ${TK_PREY[TKPREY].n[0].toLowerCase()} · bấm nút Thả mồi để đổi mồi`,`Tap the tank to drop ${TK_PREY[TKPREY].n[1].toLowerCase()} · hold to switch`);if(show){m.classList.add('on');clearTimeout(ht);ht=setTimeout(()=>m.classList.remove('on'),2600)}};tmsg(true);
  const pop=$('#tkppop'),fb=$('#tkfeedb');let lp=0,lpd=false;
  const popDraw=()=>{const T=tank();pop.innerHTML=`<div class="tkpp-h">${L('Chọn mồi','Choose prey')}<span class="tkpp-k">★ ${L('món thích','favourite')}</span></div>`+TK_PK.map(k=>{const P=TK_PREY[k],n=Math.floor(tkSum(T,k)-tkFl(k)+1e-6);return `<button data-tkpk="${k}" class="${k===TKPREY?'on':''} ${n>0?'':'empty'}"><img src="${tkPreyArt(P.icon||P.art)}" alt=""><span><b>${L(P.n[0],P.n[1])}</b>${tkPreyWho(T,k)}</span><em>${Math.max(0,n)}</em></button>`}).join('')+(()=>{const m=TKV?TK_PK.reduce((a,k)=>a+TKV.foodCount(k),0):0;return m?`<button class="tkpp-x" id="tkscoop"><span><b>${L('Vớt mồi thừa','Scoop out leftover prey')}</b><small>${L(`${m} con đang bơi trong bể, vớt ra thì trả về kho`,`${m} swimming, returned to your stock`)}</small></span></button>`:''})();
    pop.insertAdjacentHTML('beforeend',`<button class="tkpp-x ${TKTOOL==='k'?'on':''}" id="tkknock"><span><b>${L('Gõ kính','Knock on glass')}</b><small>${L('Chạm vào bể để gõ, không thả mồi','Tap the tank to knock, no feeding')}</small></span></button>`);
    {const kb=document.getElementById('tkknock');if(kb)kb.onclick=e=>{e.stopPropagation();TKTOOL='k';fb.classList.remove('on');pop.classList.remove('open');tmsg(true)}}
    {const sc=document.getElementById('tkscoop');if(sc)sc.onclick=e=>{e.stopPropagation();const n=tkPfScoop();try{tkFoodSync(tank())}catch(x){}pop.classList.remove('open');tkInv();toast(n?L(`Đã vớt ${n} con mồi, trả về kho`,`Scooped ${n} prey back to stock`):L('Không còn mồi thừa','No leftover prey'))}}
    $$('[data-tkpk]',pop).forEach(b=>b.onclick=e=>{e.stopPropagation();tkSetPrey(b.dataset.tkpk);TKTOOL='l';$$('[data-tktool]').forEach(x=>x.classList.toggle('on',x.dataset.tktool==='l'));$('#tkpimg').src=tkPreyArt(TK_PREY[TKPREY].icon||TK_PREY[TKPREY].art);pop.classList.remove('open');tkInv();tmsg(true)})};
  const popOpen=()=>{popDraw();pop.classList.add('open');tkFitPop(pop);if(navigator.vibrate)try{navigator.vibrate(15)}catch(e){}};
  fb.addEventListener('pointerdown',()=>{lpd=false;clearTimeout(lp);lp=setTimeout(()=>{lpd=true;popOpen()},420)});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>fb.addEventListener(ev,()=>clearTimeout(lp)));
  fb.addEventListener('contextmenu',e=>{e.preventDefault();lpd=true;popOpen()});
  document.addEventListener('pointerdown',e=>{if(pop.classList.contains('open')&&!e.target.closest('#tkppop,#tkfeedb'))pop.classList.remove('open')},true);
  $$('[data-tktool]').forEach(b=>b.onclick=()=>{if(b===fb&&lpd){lpd=false;return}if(pop.classList.contains('open')){pop.classList.remove('open');return}popOpen()});
  $('#tkview').addEventListener('click',e=>{if(e.target.closest('.tk-it,.tk-zoom'))return;if(TKV.panned&&TKV.panned())return;const x=TKV.toX(e.clientX),y=TKV.toY(e.clientY);if(TKTOOL==='k'){TKV.knock(x,y);TKSND.play('knock');return}drop(TKPREY,x,y)});
  $('#tkwash').onclick=()=>{const c=tkWaterCost();if(tkSum(tank(),'c')<c){toast(L(`Cần ${XU(c)}đ để thay nước`,`Need ${XU(c)} coins`));return}tkCat('nuoc',()=>tkAdd('spent','c',c));const T=tank();T.water={d:0,at:Date.now()};T.mt=Date.now();save();const m=document.querySelector('#tkview .tk-murk');if(m)m.style.opacity=0;TKSND.play('splash');toast(L('Đã thay nước sạch','Water changed'));tkInv()};
  $('#tksaves').onclick=()=>{TKIN=false;TKSND.stop();render()};
  {const mb=$('#tkmedb'),mp=$('#tkmpop');let mk=null;
   const draw=()=>{const T=tank(),now=Date.now(),coins=tkSum(T,'c');
     if(!mk){const sickN=Object.values(T.fish).filter(f=>!f.del&&!f.dead&&f.sick).length;mp.innerHTML=`<div class="tkpp-h">${L('Chọn thuốc','Choose medicine')}</div>`+(sickN?`<button data-tkcureall class="tkcureall"><span class="tkpill k-cure"><i></i></span><span><b>${L('Chữa hết cá bệnh','Cure all sick fish')}</b><small>${L(`${sickN} con đang bệnh, dùng thuốc có sẵn`,`${sickN} sick, uses medicine you have`)}</small></span><em>›</em></button>`:'')+Object.keys(TK_MED).map(k=>{const m=TK_MED[k],n=tkSum(T,k);return `<button data-tkmk="${k}" class="${n>0?'':'empty'}"><span class="tkpill k-${k}"><i></i></span><span><b>${L(m.n[0],m.n[1])}</b><small>${m.cure?L(`Chữa ${TK_SICK[m.cure].n[0].toLowerCase()}`,`Cures ${TK_SICK[m.cure].n[1].toLowerCase()}`):tkMedD(m)}</small></span><em>${Math.max(0,n)}</em></button>`}).join('');
       {const ca=$('[data-tkcureall]',mp);if(ca)ca.onclick=e=>{e.stopPropagation();mp.classList.remove('open');mk=null;tkCureAll()}}
       $$('[data-tkmk]').forEach(b=>b.onclick=e=>{e.stopPropagation();const k=b.dataset.tkmk;if(tkSum(tank(),k)<1){toast(L(`Hết ${TK_MED[k].n[0].toLowerCase()}. Mua thêm ở Cửa hàng nhé.`,`Out of ${TK_MED[k].n[1].toLowerCase()}. Buy more in the Shop.`));return}mk=k;draw()});return}
     const m=TK_MED[mk],fs=Object.entries(T.fish).filter(([,f])=>!f.del&&!f.dead).sort((a,b)=>(m.cure?((b[1].sick&&b[1].sick.k===m.cure)-(a[1].sick&&a[1].sick.k===m.cure)):0));
     mp.innerHTML=`<div class="tkpp-h"><span class="tkmback" data-tkmback>‹</span> ${L(`Cho con nào uống ${m.n[0].toLowerCase()}?`,`Give ${m.n[1].toLowerCase()} to?`)}</div>`+(fs.length?fs.map(([id,f])=>{const A=tkArt(f.sp,.8,false,f.m),need=m.cure?(f.sick&&f.sick.k===m.cure):mk==='vit'?!(f.vit>now):!(f.groUntil>now);const note=f.sick?L(TK_SICK[f.sick.k].n[0],TK_SICK[f.sick.k].n[1]):mk==='vit'&&f.vit>now?L(`Vitamin còn ${tkDurMs(f.vit-now)}`,`Vitamins active`):mk==='gro'&&f.groUntil>now?L(`Kích lớn còn ${tkDurMs(f.groUntil-now)}`,`Booster active`):L('Khỏe','Healthy');return `<button data-tkmf="${id}" class="${need?'':'empty'}"><img src="${A.body}" alt=""><span><b>${esc(f.name||tkFname(f.sp,f.m))}</b><small>${note}</small></span><em>${need?'›':''}</em></button>`}).join(''):`<div class="tiny" style="padding:8px">${L('Trong bể chưa có cá nào.','No fish yet.')}</div>`);
     $('[data-tkmback]',mp).onclick=e=>{e.stopPropagation();mk=null;draw()};
     $$('[data-tkmf]',mp).forEach(b=>b.onclick=e=>{e.stopPropagation();tkUseMed(b.dataset.tkmf,mk);mp.classList.remove('open');mk=null;tkPanel();tkInv()})};
   mb.onclick=e=>{e.stopPropagation();$('#tkppop').classList.remove('open');$('#tkwpop').classList.remove('open');if(mp.classList.contains('open')){mp.classList.remove('open');return}mk=null;draw();mp.classList.add('open');tkFitPop(mp)};
   document.addEventListener('pointerdown',e=>{if(mp.classList.contains('open')&&!mp.contains(e.target)&&!mb.contains(e.target)){mp.classList.remove('open');mk=null}},true)}
  {const wb=$('#tkwash'),wp=$('#tkwpop');TKWASH=wb.onclick;wb.onclick=e=>{e.stopPropagation();$('#tkppop').classList.remove('open');if(wp.classList.contains('open')){wp.classList.remove('open');return}tkWashPop();wp.classList.add('open');tkFitPop(wp)};
   document.addEventListener('pointerdown',e=>{if(wp.classList.contains('open')&&!wp.contains(e.target)&&!wb.contains(e.target))wp.classList.remove('open')},true)}
  {const G0=$('.tkgame'),ft=$('.tkstage .tkfoot'),sh=$('.tkstage .tksheet');const row=document.createElement('div');row.className='tkrow';$('.tkstage').before(row);row.appendChild($('.tkstage'));if(sh)row.appendChild(sh);if(ft)G0.appendChild(ft);G0.classList.toggle('shopen',TKOPEN)}
  document.body.classList.remove('tkviewing');$$('.tkgame .dk,.tkgame .mk').forEach(b=>{const l=b.querySelector('.dkl');if(l){b.title=l.textContent;b.setAttribute('aria-label',l.textContent)}});{const G=$('.tkgame'),stg=$('.tkstage');$('#tkview2').onclick=e=>{e.stopPropagation();setOpen(false);G.classList.add('view');document.body.classList.add('tkviewing');toast(L('Chạm vào bể để thoát chế độ ngắm','Tap the tank to exit'))};
   stg.addEventListener('pointerdown',e=>{if(!G.classList.contains('view'))return;e.stopPropagation();e.preventDefault();G.classList.remove('view');document.body.classList.remove('tkviewing');setOpen(true)},true)}
  const sheet=$('#tksheet');const setOpen=o=>{TKOPEN=o;sheet.classList.toggle('open',o);$('.tkgame').classList.toggle('shopen',o);if(o){const r=sheet.getBoundingClientRect();if(r.top>innerHeight-120)setTimeout(()=>sheet.scrollIntoView({behavior:'smooth',block:'start'}),60)}$$('.tkshtabs [data-tks]').forEach(x=>x.classList.toggle('on',x.dataset.tks===TKTAB))};
  $$('[data-tks]').forEach(b=>b.onclick=()=>{if(TKTAB===b.dataset.tks)return;TKTAB=b.dataset.tks;$('#tksht').textContent=(tabs.find(x=>x[0]===TKTAB)||tabs[0])[1];tkPanel();$('#tkshb').scrollTop=0;setOpen(true)});
  $('#tkbell').onclick=()=>{if(TKTAB==='log'){TKTAB='fish';tkPanel();setOpen(true);return}TKTAB='log';$('#tksht').textContent=L('Chuyện trong bể','Tank news');tkPanel();$('#tkshb').scrollTop=0;setOpen(true)};
  tkInv();tkPanel()}
function tkWashPop(){const p=$('#tkwpop');if(!p)return;const T=tank(),d=tkWater(),c=tkWaterCost(),F=TK_FILTER[T.filter|0],pin=TK_PK.reduce((a,k)=>a+tkPinN(T,k),0),cl=Math.round((1-d)*100);
  p.innerHTML=`<div class="tkpp-h">${L('Độ trong của nước','Water clarity')}</div><div class="tkwp"><div class="tkwp-n"><b>${cl}%</b><span>${tkWaterLbl(d)}</span></div><div class="tkwp-bar"><i style="width:${cl}%;background:${d>=.5?'#c9a24a':'#3aa7dc'}"></i></div>
   ${(()=>{/* bản 285 (Nhân: đổi chữ cách tính thành thanh): oxy chia nguồn bằng thanh xếp chồng, lọc bằng thanh hiệu quả */
     const ld=tkO2Load(T),cap=tkCap(T),a=tkAirN(T),fo=TK_FLO2[T.filter|0]||0,lo=ld>cap+1e-6,o=Math.round(Math.min(1,cap/Math.max(.001,ld))*100),sc=Math.max(cap,ld)||1,pc=v=>Math.max(0,Math.min(100,v/sc*100)).toFixed(1)+'%';
     const row=(lab,fr,val,col)=>`<div class="tkwr"><span>${lab}</span><div class="tkwp-bar sm"><i style="width:${Math.max(0,Math.min(1,fr))*100}%;background:${col}"></i></div><b>${val}</b></div>`;
     const fl=T.filter|0;
     return `<div class="tkpp-h" style="margin-top:12px">${L('Oxy trong nước','Oxygen')}</div><div class="tkwp-n"><b>${o}%</b><span>${lo?L('Thiếu oxy, cá phải ngoi lên thở','Low oxygen'):L('Đủ oxy','Enough oxygen')}</span></div>
      <div class="tkwr"><span>${L('Có','Supply')}</span><div class="tkwp-bar sm tkwstack"><i style="width:${pc(TK_O2BASE)};background:#9fc3d8" title="${L('Nước','Water')}"></i>${a?`<i style="width:${pc(TK_O2AIR*a)};background:#3aa7dc" title="${L('Sục khí','Air')}"></i>`:''}${fo?`<i style="width:${pc(fo)};background:#2f9a8a" title="${L('Lọc','Filter')}"></i>`:''}</div><b>${tkKgTxt(cap)}</b></div>
      ${row(L('Cá dùng','Fish use'),ld/sc,tkKgTxt(ld),lo?'#e0675a':'#f0a64a')}
      <div class="tkwleg"><i style="background:#9fc3d8"></i>${L('Nước','Water')}<i style="background:#3aa7dc"></i>${L('Sục khí','Air')} ×${a}<i style="background:#2f9a8a"></i>${L('Lọc','Filter')}</div>
      <div class="tkpp-h" style="margin-top:12px">${L('Máy lọc','Filter')} · <span class="tkwfn">${L(F.n[0],F.n[1])}</span></div>
      ${row(L('Bẩn chậm hơn','Slower dirt'),1-F.k,Math.round((1-F.k)*100)+'%','#3aa7dc')}
      ${row(L('Ít bệnh hơn','Less disease'),F.sick||0,Math.round((F.sick||0)*100)+'%','#2f9a8a')}
      ${row(L('Đục tối đa','Max dirt'),F.cap||1,Math.round((F.cap||1)*100)+'%','#c9a24a')}
      ${pin?row(L('Mồi đang bơi','Prey swimming'),Math.min(1,pin/30),pin+L(' con',''),'#c9a24a'):''}`})()}
   ${cl>=97?`<button class="btn bee sm tkwgo" disabled>${L('Nước còn trong, chưa cần thay','Water is clean')}</button>`:`<button class="btn bee sm tkwgo" id="tkwgo">${L(`Thay nước · ${XU(c)}đ`,`Change water · ${XU(c)} coins`)}</button>`}</div>`;
  if($('#tkwgo'))$('#tkwgo').onclick=e=>{e.stopPropagation();p.classList.remove('open');if(TKWASH)TKWASH()}}
let TKWASH=null;
function tkLong(btn,open,pop){let t=0,fired=false;btn.addEventListener('pointerdown',()=>{fired=false;clearTimeout(t);t=setTimeout(()=>{fired=true;open();if(navigator.vibrate)try{navigator.vibrate(15)}catch(e){}},420)});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>btn.addEventListener(ev,()=>clearTimeout(t)));btn.addEventListener('contextmenu',e=>{e.preventDefault();fired=true;open()});
  btn.addEventListener('click',e=>{if(fired){fired=false;e.stopImmediatePropagation();e.preventDefault()}},true);
  document.addEventListener('pointerdown',e=>{if(pop.classList.contains('open')&&!pop.contains(e.target)&&e.target!==btn&&!btn.contains(e.target))pop.classList.remove('open')},true)}
function tkInv(){const e=$('#tkinv');if(!e)return;const T=tank(),fl=tkFl,d=tkWater(),ph=tkPhase(),lv=TK_PK.reduce((a,k)=>a+tkSum(T,k)-fl(k),0),lc1=Math.floor(tkSum(T,TKPREY)-fl(TKPREY)+1e-6);
  e.innerHTML='';const wp=$('#tkwpop');if(wp&&wp.classList.contains('open'))tkWashPop();
  {const bd=$('#tkbadge');if(bd){const n=tkLogUnread();bd.textContent=n>9?'9+':n||'';bd.style.display=n?'':'none'}}
  const lc=$('#tklc');if(lc)lc.textContent=lc1;const wc=$('#tkwashc');if(wc){wc.textContent=d>=.5?'!':'';wc.style.display=d>=.5?'':'none'}const w=$('#tkwash');if(w)w.classList.toggle('alert',d>=.5)}
const TKI=(()=>{const w=d=>`<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;return {
  grave:w('<path d="M7 21V9a5 5 0 0 1 10 0v12"/><path d="M4 21h16"/><path d="M12 8v6M9.5 10.5h5"/>'),egg:w('<path d="M12 3c-3.6 0-6.5 5.4-6.5 10a6.5 6.5 0 0 0 13 0C18.5 8.4 15.6 3 12 3z"/>'),
  book:w('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 7.5h6"/>'),pill:w('<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-40 12 12)"/><path d="m9.3 9.3 5.4 5.4"/>'),clock:w('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),bowl:w('<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 7c0-1 1-2 1-3M14 7c0-1 1-2 1-3"/>'),
  box:w('<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>'),ruler:w('<path d="M3 17 17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'),bolt:w('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  sun:w('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>'),
  moon:w('<path d="M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z"/>'),dusk:w('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 6v3M5 10l2 1.5M19 10l-2 1.5"/>'),
  shy:w('<path d="M12 3c4 0 7 3 7 8s-3 10-7 10-7-5-7-10 3-8 7-8z"/><path d="M9 11h.01M15 11h.01M10 16c1-.7 3-.7 4 0"/>'),home:w('<path d="M3 11 12 4l9 7M5 10v10h14V10"/>'),
  air:w('<circle cx="8" cy="15" r="3"/><circle cx="15" cy="8" r="2"/><circle cx="17" cy="16" r="1.5"/>'),baby:w('<path d="M3 12c3-4 7-4 10 0-3 4-7 4-10 0zM13 12l5-3v6z"/><path d="M16 4c1 1 2 1 3 0"/>'),
  jump:w('<path d="M4 20c4-10 12-10 16 0"/><path d="M12 6V3M9 7 7 5M15 7l2-2"/>'),bite:w('<path d="M4 7l4 5-4 5M20 7l-4 5 4 5M8 12h8"/>'),eye:w('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),coin:w('<circle cx="12" cy="12" r="8"/><rect x="9.8" y="9.8" width="4.4" height="4.4" rx=".5"/>'),coinOld:w('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/>'),
  gear:w('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),bell:w('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),heart:w('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>'),
  fish:w('<path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0z"/><path d="M18 12l3-3v6z"/><circle cx="8" cy="11" r=".6"/>'),shop:w('<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9h16v2a3 3 0 0 1-5.3 2 3 3 0 0 1-5.4 0A3 3 0 0 1 4 11z"/><path d="M5 13v7h14v-7"/>'),
  chart:w('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),hand:w('<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V6a1.5 1.5 0 0 1 3 0v8c0 4-3 7-7 7-3 0-5-2-6-4l-2-4a1.5 1.5 0 0 1 2.5-1.5L8 13"/>'),
  bucket:w('<path d="M5 8h14l-1.5 12h-11z"/><path d="M5 8a7 4 0 0 1 14 0"/><path d="M12 12c-1 1.5-1 2.5 0 3"/>'),snd:w('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>'),
  mute:w('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>'),note:w('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  grid:w('<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'),
  x:w('<path d="M6 6l12 12M18 6 6 18"/>'),plus:w('<path d="M12 5v14M5 12h14"/>'),drop:w('<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>')}})();
/* bản 285 (Nhân: mọi chỉ số tính toán hiện bằng thanh) */
const tkBarH=(fr,col)=>`<div class="tkwp-bar sm"><i style="width:${(Math.max(0,Math.min(1,fr||0))*100).toFixed(1)}%;background:${col||'#3aa7dc'}"></i></div>`;
const tkRowB=(lab,fr,val,col,tip)=>`<div class="tkwr" ${tip?`title="${esc(tip)}"`:''}><span>${lab}</span>${tkBarH(fr,col)}<b>${val}</b></div>`;
const tkLvTxt=x=>x>=.75?L('tốt','good'):x>=.45?L('vừa','fair'):L('kém','poor');
const tkLvCol=x=>x>=.75?'#3aa7dc':x>=.45?'#f0a64a':'#e0675a';
function tkStatBars(spk,o){const sp=TK_SP[spk]||TK_SP.piranha,h=tkHab(spk),t=tkTol(spk),hard=(+tkCfg().hard||1)/tkGs();o=o||{};let s='';
  if(o.len)s+=tkRowB(L('Dài tối đa','Max length'),((TK_CM[spk]||[0,sp.len*sp.max/10])[1])/300,tkCmTxt((TK_CM[spk]||[0,sp.len*sp.max/10])[1]),'#8a7ad0');
  s+=tkRowB(L('Nhịn đói','Fasting'),sp.starve/15,tkDurMs(sp.starve*hard*864e5),'#f0a64a',L('Nhịn đói được bao lâu','How long it survives without food'));
  s+=tkRowB(L('Tốc độ','Speed'),sp.spd/1.5,sp.spd>=1.25?L('Nhanh','Fast'):sp.spd>=.8?L('Vừa','Medium'):L('Chậm','Slow'),'#3aa7dc');
  if(!o.short){s+=tkRowB(L('Chịu bẩn','Dirty water'),t.d,tkLvTxt(t.d),tkLvCol(t.d),L('Nước bẩn làm cá gầy, chậm lớn, dễ bệnh','How well it copes with dirty water'));
    s+=tkRowB(L('Chịu thiếu oxy','Low oxygen'),h.air?1:t.o,h.air?L('thở khí','air'):tkLvTxt(t.o),h.air?'#3aa7dc':tkLvCol(t.o));
    s+=tkRowB(L('Hung dữ','Aggression'),h.agg,h.agg>=.7?L('rất hung','high'):h.agg>=.4?L('vừa','mid'):L('hiền','low'),'#e0675a')}
  return `<div class="tkbars">${s}</div>`}
const tkChip=(ic,t,cls,tip)=>`<span class="tkchip ${cls||''}" ${tip?`title="${esc(tip)}"`:''}>${TKI[ic]}${t}</span>`;
// thông số loài dạng chip: chịu đói, bụng, cỡ, giờ săn, tập tính

// bản 184: Sổ tay kiểu wiki. Mỗi loài một trang, số liệu lấy thẳng từ số liệu chạy bể nên luôn khớp game
let TKWIKI=null;
const TK_LATIN={tre:'Clarias macrocephalus',chach:'Mastacembelus armatus',kim:'Xenentodon cancila',shovel:'Phractocephalus × Pseudoplatystoma',arapaima:'Arapaima gigas',piranha:'Pygocentrus nattereri',snakehead:'Channa micropeltes',pike:'Esox lucius',tiger:'Hydrocynus vittatus',barracuda:'Sphyraena barracuda',arowana:'Scleropages formosus',goby:'Oxyeleotris marmorata',peacock:'Cichla ocellaris',knife:'Chitala ornata',catfish:'Phractocephalus hemioliopterus',grouper:'Epinephelus lanceolatus',datnoid:'Datnioides microlepis',gar:'Atractosteus spatula',rodong:'Anabas testudineus',oscar:'Astronotus ocellatus',bichir:'Polypterus senegalus',wolf:'Hoplias malabaricus',jaguar:'Parachromis managuensis',payara:'Hydrolycus scomberoides'};
function tkSpFacts(spk){const sp=TK_SP[spk],h=tkHab(spk),t=tkTol(spk),gd=TK_GUARD[spk]||0,[b0,b1]=tkBrood(spk),hard=(+tkCfg().hard||1)/tkGs();
  const cm=x=>tkCmTxt(tkCm(spk,x));
  const lv=x=>x>=.75?L('tốt','good'):x>=.45?L('vừa','fair'):L('kém','poor');
  const eatFor=(lo,g)=>{const tgt=sp.min+g*(sp.max-sp.min);const q=(tgt-lo)/(sp.max-lo);return q<=0?0:-Math.log(1-Math.min(.999,q))*sp.grow*TK_GROWK};
  const shrimp=x=>Math.ceil(x/TK_PREY.l.val);
  const mk=tkMarket(spk).m,base=tkPrice(spk,'base'),val=g=>Math.max(1000,Math.round(base*tkSizeMul(spk,g)*mk/1000)*1000);
  const beh={school:L('Bơi theo đàn giữa nước','Schools mid-water'),bottom:L('Ở tầng đáy','Bottom dweller'),ambush:L('Núp rình ở cây, đá','Ambushes from cover'),dash:L('Lao nhanh khắp bể','Darts around'),cruise:L('Lượn vòng quanh bể','Cruises in loops'),surface:L('Sát mặt nước','Surface swimmer'),lurktop:L('Rình ở tầng trên','Lurks up top'),hover:L('Lơ lửng chậm rãi','Hovers slowly'),sit:L('Nằm im dưới đáy','Sits on the bottom')}[sp.beh]||'';
  return {sp,h,t,gd,b0,b1,hard,cm,lv,mk,base,val,beh,brAdult:shrimp(eatFor(sp.min,.8)),brFry:shrimp(eatFor(sp.min*.4,.8)),
    act:h.act==='day'?L('Ban ngày','Daytime'):h.act==='night'?L('Ban đêm','Night'):L('Chạng vạng','Dusk'),
    agg:h.agg>=.7?L('Rất hung','Very aggressive'):h.agg>=.4?L('Vừa phải','Moderate'):L('Hiền','Peaceful'),
    spd:sp.spd>=1.25?L('Nhanh','Fast'):sp.spd>=.8?L('Vừa','Medium'):L('Chậm','Slow')}}
function tkWikiCard(spk,dx,ms){const sp=TK_SP[spk],got=ms.filter(m=>dx[spk+'|'+m]).length,A=tkArt(spk,.8,false,'base'),seen=got>0;
  return `<button class="tkwc ${seen?'':'unseen'}" data-tkwiki="${spk}"><span class="tkwc-i"><img src="${A.body}" alt=""></span><span class="tkwc-t"><b>${L(sp.n[0],sp.n[1])}</b><i>${TK_LATIN[spk]||''}</i></span><span class="tkwc-m"><span class="tktier t${sp.tier}">${L(TK_TIER[sp.tier][0],TK_TIER[sp.tier][1])}</span><small class="${got===ms.length?'full':''}">${got}/${ms.length} ${L('màu','colours')}</small></span></button>`}
function tkWikiPage(spk,dx,ms){const F=tkSpFacts(spk),sp=F.sp,h=F.h,A=tkArt(spk,.8,false,'base'),T=tank();const own=Object.values(T.fish||{}).filter(f=>!f.del&&!f.dead&&f.sp===spk).length;
  const tr=(k,v)=>`<tr><th>${k}</th><td>${v}</td></tr>`;
  const prey=TK_PK.map(k=>{const need=TK_MOUTH[k]||0,sreq=tkCmSize(spk,need),g=(sreq-sp.min)/(sp.max-sp.min);
    const dv=tkDiet(spk,k);return tr(L(TK_PREY[k].n[0],TK_PREY[k].n[1])+`<br><small class="tkdiet d${dv}">${dv===2?L('★ Thích','★ Favourite'):dv===0?L('Chê, đói lả mới ăn','Disliked'):L('Ăn được','Eats')}</small>`,(need<=0?L('Ăn được từ lúc còn là cá bột','From fry'):sreq<=sp.min?L(`Ăn được từ lúc mua về (cần dài ${need} cm)`,`From purchase (${need} cm)`):g<=1?tkRowB('',g,Math.ceil(g*100)+'%','#8a7ad0',L(`Khi lớn tới ${Math.ceil(g*100)}% (dài ${need} cm)`,`At ${Math.ceil(g*100)}% grown`)):L('Không ăn được, miệng quá nhỏ','Mouth too small'))+(TK_PMAX[k]&&tkCm(spk,sp.max)>TK_PMAX[k]?L(`. Dài quá ${TK_PMAX[k]} cm thì chê, chỉ ăn khi đói lả`,`. Ignored past ${TK_PMAX[k]} cm unless starving`):''))}).join('');
  const gal=ms.map(m=>{const e=dx[spk+'|'+m],tr2=tkTier(spk,m),A2=tkArt(spk,.8,false,m);let nm=m==='base'?L('Màu gốc','Original'):L(TK_MORPH[m].n[0],TK_MORPH[m].n[1]);nm=nm.charAt(0).toUpperCase()+nm.slice(1);
    return `<figure class="tkwg ${e?'on':''}" title="${esc(e?L('Nuôi lần đầu ngày ','First raised ')+new Date(e.t).toLocaleDateString(L('vi-VN','en-GB')):L('Chưa nuôi','Not raised yet'))}"><img src="${A2.body}" alt=""><figcaption><b>${e?esc(nm):'?'}</b><span class="tktier t${tr2}">${L(TK_TIER[tr2][0],TK_TIER[tr2][1])}</span>${e&&e.b?`<em>${L('Đẻ trong bể','Born here')}</em>`:''}</figcaption></figure>`}).join('');
  const sec=(id,t,b)=>`<section class="tkw-s" id="tkw-${id}"><h3>${t}</h3>${b}</section>`;
  return `<article class="tkwiki">
   <nav class="tkw-nav"><button class="tkw-back" data-tkwiki="">‹ ${L('Tất cả loài','All species')}</button><span>${L('Sổ tay','Notebook')} › ${L('Loài cá','Species')}</span></nav>
   <header class="tkw-hd"><h2>${L(sp.n[0],sp.n[1])}</h2><div class="tkw-lat">${TK_LATIN[spk]||''}</div></header>
   <aside class="tkw-box"><div class="tkw-img"><img src="${A.body}" alt=""></div><div class="tkw-cap">${L(sp.n[0],sp.n[1])}, ${L('màu gốc','original colour')}</div>
    <table>${tr(L('Bậc','Tier'),`<span class="tktier t${sp.tier}">${L(TK_TIER[sp.tier][0],TK_TIER[sp.tier][1])}</span>`)+tr(L('Dài','Length'),`${F.cm(sp.min)} → ${F.cm(sp.max)}`)+tr(L('Giá mua','Price'),XU(F.base)+'đ')+tr(L('Hoạt động','Active'),F.act)+tr(L('Tầng bơi','Swims'),F.beh)+tr(L('Tốc độ','Speed'),tkRowB('',sp.spd/1.5,F.spd,'#3aa7dc'))+tr(L('Tính nết','Temper'),tkRowB('',h.agg,F.agg,'#e0675a'))+tr(L('Đang nuôi','In tank'),own?L(`${own} con`,`${own}`):L('chưa có','none'))}</table></aside>
   <div class="tkw-lead"><p>${L(sp.d[0],sp.d[1])} ${tkHabTxt(spk)}</p>
    <ol class="tkw-toc"><li><a data-tkwgo="an">${L('Ăn uống','Feeding')}</a></li><li><a data-tkwgo="de">${L('Sinh sản','Breeding')}</a></li><li><a data-tkwgo="mt">${L('Môi trường','Water')}</a></li><li><a data-tkwgo="gt">${L('Giá trị','Value')}</a></li><li><a data-tkwgo="mau">${L('Các màu','Colours')}</a></li></ol></div>
   ${sec('an',L('Ăn uống','Feeding'),`<p>${L(`No căng sau khoảng ${String(Math.round(sp.cap/TK_PREY.l.val*10)/10).replace('.',',')} con tép, tiêu hết một bụng no trong một ngày game. Nhịn đói được tối đa ${tkDurMs(sp.starve*F.hard*864e5)} (theo độ khó và tốc độ game đang chọn).`,`Full after about ${Math.round(sp.cap/TK_PREY.l.val*10)/10} shrimp. Survives ${tkDurMs(sp.starve*F.hard*864e5)} without food.`)}</p>
     <table class="tkw-t"><thead><tr><th>${L('Mồi','Prey')}</th><th>${L('Ăn được khi','Can eat')}</th></tr></thead><tbody>${prey}</tbody></table>
     <p>${L(`Đói lâu sẽ ăn thịt cá khác loài ngắn hơn 45% thân mình${h.cann?', kể cả đồng loại':''}. Lúc lớn hết cỡ là những con dưới ${tkCmTxt(tkCm(spk,sp.max)*.45)}.`,`When starving it eats other fish under 45% of its length${h.cann?', even its own kind':''}.`)}</p>`)}
   ${sec('de',L('Sinh sản','Breeding'),`<p>${L('Cần 2 con cùng loài trong cùng một bể, cả hai lớn từ 80% (vạch trên thanh Lớn) và thể trạng từ 60%. Đủ điều kiện thì mỗi ngày game có 50% khả năng đẻ; bể hết oxy hoặc đã đủ 40 con thì không đẻ.','Needs 2 of the same species in one tank, both 80% grown with body 60%+. Then a 50% chance each game day.')}</p>
     <table class="tkw-t"><tbody>${tr(L('Mỗi lứa','Clutch'),L(`${F.b0} đến ${F.b1} trứng`,`${F.b0}-${F.b1} eggs`))+tr(L('Trứng nở sau','Hatches in'),tkGDur(tkEggD(spk)))+tr(L('Giữa hai lứa','Between clutches'),L('ít nhất ','at least ')+tkGDur(5))+tr(L('Chăm con','Parenting'),F.gd?L(`Bố mẹ canh trứng và cá con ${F.gd} ngày`,`Guards fry ${F.gd} days`):L('Không canh; cá đói trong bể sẽ ăn trứng','No guarding; hungry fish eat the eggs'))+tr(L('Mồi tới mốc đẻ','Food to breeding size'),L(`khoảng ${F.brAdult} con tép nếu mua về, ${F.brFry} con nếu nuôi từ bột`,`about ${F.brAdult} shrimp if bought, ${F.brFry} from fry`))}</tbody></table>`)}
   ${sec('mt',L('Môi trường','Water'),`<table class="tkw-t"><tbody>${tr(L('Chịu nước bẩn','Dirty water'),tkRowB('',F.t.d,F.lv(F.t.d),tkLvCol(F.t.d)))+tr(L('Chịu thiếu oxy','Low oxygen'),tkRowB('',h.air?1:F.t.o,h.air?L('thở khí trời','breathes air'):F.lv(F.t.o),h.air?'#3aa7dc':tkLvCol(F.t.o)))+tr(L('Oxy chiếm','Oxygen use'),(()=>{const S2=TK_SP[spk]||TK_SP.piranha,cm=tkCm(spk,S2.max),kg=.012*cm*cm*cm/1000*(h.air?.2:1);return tkRowB('',kg/(TK_O2BASE+2*TK_O2AIR+60),tkKgTxt(kg),'#3aa7dc',L(`Khi lớn hết cỡ${h.air?', thở khí trời nên chỉ tính 1/5':''}. Thanh đầy = hồ đủ oxy nhất (2 sục khí + lọc thùng)`,'Fully grown'))})())}</tbody></table><p>${L('Nước bẩn làm cá gầy, chậm lớn và dễ bệnh; bể đông quá thì thiếu oxy. Loài chịu kém bị nặng hơn.','Dirty water slows growth and causes illness; crowding lowers oxygen.')}</p>`)}
   ${sec('gt',L('Giá trị','Value'),`<table class="tkw-t"><thead><tr><th>${L('Lúc bán','When sold')}</th><th>${L('Giá ước tính','Estimate')}</th></tr></thead><tbody>${[[L('Vừa mua về','Just bought'),0],[L('Lớn 50%','50% grown'),.5],[L('Đủ đẻ (80%)','Breeding size'),.8],[L('Lớn hết cỡ','Fully grown'),1]].map(([l,g])=>tr(l,tkRowB('',F.val(g)/F.val(1),XU(F.val(g))+'đ','#f0a64a'))).join('')}</tbody></table><p>${L(`Theo giá chợ hôm nay (x${String(Math.round(F.mk*100)/100).replace('.',',')}), cá khỏe, màu gốc. Màu hiếm nhân giá theo bậc; bán nhiều cùng loài một lúc thì giá chợ tụt vài ngày.`,`At today's market, healthy, original colour.`)}</p>`)}
   ${sec('mau',L('Các màu','Colours'),`<div class="tkw-gal">${gal}</div>`)}
  </article>`}
function tkSpChips(spk){const sp=TK_SP[spk]||TK_SP.piranha,h=tkHab(spk),gd=TK_GUARD[spk]||0,hard=(+tkCfg().hard||1)/tkGs(),c=[];if(0){const t=tkTol(spk),lv=x=>x>=.75?L('tốt','tough'):x>=.45?L('vừa','okay'):L('kém','weak');c.push(tkChip('drop',L('Chịu nước bẩn ','Dirty water ')+lv(t.d),t.d<.45?'warn':'',L('Nước bẩn làm cá gầy, chậm lớn, dễ bệnh. Loài chịu kém thì bị nặng hơn.','How well it copes with dirty water')));if(!h.air)c.push(tkChip('bolt',L('Chịu thiếu oxy ','Low oxygen ')+lv(t.o),t.o<.45?'warn':'',L('Bể đông quá thì thiếu oxy; loài chịu kém gầy nhanh hơn. Cá thở khí trời không sợ thiếu oxy.','How well it copes with low oxygen')))}
  c.push(h.act==='day'?tkChip('sun',L('Ăn ngày','Day'),'act'):h.act==='night'?tkChip('moon',L('Ăn đêm','Night'),'act'):tkChip('dusk',L('Chạng vạng','Dusk'),'act'));
  if(h.shy>=.6)c.push(tkChip('shy',L('Nhát','Shy'),'hab'));if(h.terr)c.push(tkChip('home',L('Giữ chỗ','Territorial'),'hab'));if(h.air)c.push(tkChip('air',L('Thở khí','Air'),'hab'));
  if(h.jump)c.push(tkChip('jump',L('Hay nhảy','Jumper'),'hab'));if(h.cann)c.push(tkChip('bite',L('Ăn đồng loại','Cannibal'),'hab warn'));if(gd)c.push(tkChip('baby',L(`Canh con ${gd} ngày`,`Guards fry ${gd}d`),'hab'));
  return tkStatBars(spk,{len:1})+`<div class="tkchips">${c.join('')}</div>`}
const TKSND=(()=>{let ctx=null,out=null,amb=null,mus=null,bt=0,mt=0,air=false;const on=()=>S.tankSnd!==0,mon=()=>S.tankMus!==0;
  const init=()=>{if(ctx)return;ctx=new (window.AudioContext||window.webkitAudioContext)();out=ctx.createGain();out.gain.value=.9*(S.sfxv??.6)/.6;out.connect(ctx.destination)};
  const tone=(f,t,d,g,f2,ty)=>{const o=ctx.createOscillator(),a=ctx.createGain();o.type=ty||'sine';o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g,t+.008);a.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(a);a.connect(out);o.start(t);o.stop(t+d+.03)};
  const nb=sec=>{const n=ctx.sampleRate*sec|0,b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){l=(l+.02*(Math.random()*2-1))/1.02;d[i]=l*3.5}return b};
  const noise=(t,d,g,a,b)=>{const s=ctx.createBufferSource();s.buffer=nb(d+.05);const f=ctx.createBiquadFilter();f.type='bandpass';f.Q.value=1;f.frequency.setValueAtTime(a,t);f.frequency.exponentialRampToValueAtTime(b,t+d);const G=ctx.createGain();G.gain.setValueAtTime(0,t);G.gain.linearRampToValueAtTime(g,t+d*.2);G.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f);f.connect(G);G.connect(out);s.start(t);s.stop(t+d+.05)};
  const bub=(t,g)=>{const f=450+Math.random()*800;tone(f,t,.06+Math.random()*.04,.035*g,f*2.6)};
  const P={drop(t){noise(t,.28,.5,2200,500);bub(t+.06,1.4);bub(t+.13,1.1);bub(t+.2,.8)},eat(t){tone(240,t,.13,.28,85);noise(t,.07,.18,700,300)},
    knock(t){tone(150,t,.2,.55,80);tone(1900,t,.03,.06);noise(t,.05,.3,3000,1500)},coin(t){tone(1568,t,.1,.13);tone(2093,t+.07,.35,.13)},
    buy(t){[784,988,1175,1568].forEach((f,i)=>tone(f,t+i*.06,.28,.11))},splash(t){noise(t,.45,.55,1600,250);for(let i=0;i<5;i++)bub(t+.1+i*.06,1.3)},
    sick(t){tone(330,t,.35,.1,240,'triangle')},open(t){[523,659,784].forEach((f,i)=>tone(f,t+i*.08,.35,.1))}};
  // nhạc nền: hợp âm êm kiểu đàn chuông, lặp vòng 4 hợp âm, rất nhỏ
  const CH=[[261.6,329.6,392,493.9],[220,277.2,329.6,440],[174.6,261.6,329.6,392],[196,246.9,293.7,392]];
  const musTick=()=>{if(!mus)return;const t=ctx.currentTime+.05,c=CH[mus.i++%4];c.forEach((f,i)=>{tone(f,t+i*.35,2.6,.018,0,'triangle');tone(f*2,t+i*.35+.12,1.2,.008)});
    const mel=[c[3]*2,c[2]*2,c[1]*2,c[2]*2];mel.forEach((f,i)=>{if(Math.random()<.7)tone(f,t+1.4+i*.5,.9,.012)});mt=setTimeout(musTick,3200)};
  const startMus=()=>{if(mus||!mon()||!ctx)return;mus={i:0};musTick()};const stopMus=()=>{mus=null;clearTimeout(mt)};
  const start=()=>{if(!ctx)return;if(ctx.state==='suspended')ctx.resume();if(on()&&!amb){const s=ctx.createBufferSource();s.buffer=nb(4);s.loop=true;const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=380;const g=ctx.createGain();g.gain.setValueAtTime(0,ctx.currentTime);g.gain.linearRampToValueAtTime(.2,ctx.currentTime+1.5);
      const l=ctx.createOscillator(),lg=ctx.createGain();l.frequency.value=.1;lg.gain.value=.05;l.connect(lg);lg.connect(g.gain);l.start();s.connect(f);f.connect(g);g.connect(out);s.start();amb={s,g,l};
      const tb=()=>{if(!amb)return;bub(ctx.currentTime+.02,.6+Math.random()*.6);bt=setTimeout(tb,(air?220:800)+Math.random()*(air?500:2400))};tb()}
    if(on())startMus()};
  const stop=()=>{stopMus();if(!amb)return;const a=amb;amb=null;clearTimeout(bt);try{const t=ctx.currentTime;a.g.gain.cancelScheduledValues(t);a.g.gain.setValueAtTime(a.g.gain.value,t);a.g.gain.linearRampToValueAtTime(0,t+.5);setTimeout(()=>{try{a.s.stop();a.l.stop()}catch(e){}},700)}catch(e){}};
  return {play(k){if(!on())return;try{init();if(ctx.state==='suspended')ctx.resume();P[k](ctx.currentTime+.01)}catch(e){}},
    wake(a){air=!!a;try{init();start()}catch(e){}},stop,get on(){return on()},get mus(){return mon()},
    toggle(){S.tankSnd=on()?0:1;save();if(on())this.wake(air);else stop()},toggleMus(){S.tankMus=mon()?0:1;save();if(mon()&&on())startMus();else stopMus()}}})();
function tkMedRow(id,f,part){const T=tank(),now=Date.now(),own=k=>tkSum(T,k),lbl=k=>own(k)>0?`${L('còn','have')} ${own(k)}`:`${XU(TK_MED[k].price)}đ`;let h='';
  if(f.sick){const S2=TK_SICK[f.sick.k],m=S2.med,dl=Math.max(0,(f.sick.at+TK_SICKDAYS*tkD()-now)/864e5);h+=`<div class="tksick"><b>${L(S2.n[0],S2.n[1])}</b> · ${L(S2.d[0],S2.d[1])} ${L(`Không chữa thì khoảng ${tkDurMs(dl*864e5)} nữa sẽ chết.`,`Dies in about ${tkDurMs(dl*864e5)} untreated.`)}</div>`}
  const tags=[];if(f.vit>now)tags.push(L(`Vitamin còn ${tkDurMs(f.vit-now)}`,`Vitamins ${tkDurMs(f.vit-now)}`));if(f.groUntil>now)tags.push(L(`Kích lớn còn ${tkDurMs(f.groUntil-now)}`,`Booster ${tkDurMs(f.groUntil-now)}`));
  if(part==='sick')return h;h='';h+=`<div class="tkmeds">${tags.map(t=>`<span class="tkbuff">${t}</span>`).join('')}</div>`;return tags.length?h:''}
function tkPanel(){tkInv();const p=$('#tkpanel');if(!p)return;const T=tank(),now=Date.now();const cfg=tkCfg();
  if(TKTAB==='log'){const seen=tkLogSeen(),lg=(T.log||[]).slice().reverse();try{localStorage.setItem('kotsu-tklog|'+TKCUR,Date.now())}catch(e){}
    const fmt=t=>{const d=new Date(t),td=new Date();const same=d.toDateString()===td.toDateString();return (same?'':d.toLocaleDateString(L('vi-VN','en-GB'),{day:'numeric',month:'numeric'})+' ')+d.toLocaleTimeString(L('vi-VN','en-GB'),{hour:'2-digit',minute:'2-digit'})};
    p.innerHTML=lg.length?`<div class="tiny" style="margin:0 0 10px">${L('Bể vẫn chạy cả khi anh không mở app. Mọi chuyện xảy ra trong lúc đó được ghi lại ở đây.','The tank keeps running while the app is closed. Everything that happened is listed here.')}</div><div class="tklog">${lg.map(x=>`<div class="tklg ${x.t>seen?'new':''}"><span class="tklg-i ${tkLogKind(x)}">${TKI[tkLogKind(x)]||TKI.fish}</span><div><div>${esc(x.m)}${x.n>1?` <b class="tklg-n">×${x.n}</b>`:''}</div><small>${fmt(x.t)}</small></div></div>`).join('')}</div>`
      :`<div class="tiny">${L('Chưa có chuyện gì. Khi cá ăn nhau, đánh nhau, bệnh, đẻ hay chết, bể sẽ ghi lại ở đây, kể cả lúc anh không mở app.','Nothing yet. Fights, sickness, births and deaths will be listed here, even while the app is closed.')}</div>`;
    tkInv();return}
  if(TKTAB==='fish'){const list=Object.entries(T.fish).filter(([,f])=>!f.del).sort((a,b)=>(a[1].born||0)-(b[1].born||0));const canMv=tkGroupIds().filter(x=>x!==TKCUR).length>0;
    const FD=T.feeder||{};const fdHTML=FD.own?`<div class="card tkfeeder"><span class="tkfd-img"><img src="${tkItemArt('feeder').src}" alt=""></span><div><b>${L('Thùng nuôi mồi tự xả','Live-prey auto tank')}</b><div class="tiny">${FD.on?L(`Đang bật. Tự cho ăn bằng mồi sống trong kho (còn ${tkLive(T)} con).`,`On. Feeds daily from stock (${tkLive(T)} left).`):L('Đang tắt.','Off.')}</div></div><button class="btn ${FD.on?'line':'bee'} sm" id="tkfdon">${FD.on?L('Tắt','Turn off'):L('Bật','Turn on')}</button>${(()=>{const C=tkFdCfg(FD),pc=v=>Math.round(v*100)+'%',sg=(key,vals,cur,lab)=>`<div class="seg tkfd-seg">${vals.map(([v,t])=>`<button data-tkfd="${key}" data-v="${v}" class="${String(v)===String(cur)?'on':''}">${t}</button>`).join('')}</div>`;return `<details class="tkfd-cfg"><summary>${L('Tinh chỉnh','Settings')} · ${L(`xả khi bụng dưới ${pc(C.lo)}, tới ${pc(C.hi)}, ${C.n} lần/ngày`,`feed below ${pc(C.lo)} to ${pc(C.hi)}, ${C.n}×/day`)}</summary>
      <label>${L('Xả khi bụng dưới','Feed when belly below')}</label>${sg('lo',[[.25,'25%'],[.5,'50%'],[.75,'75%']],C.lo)}
      <label>${L('Xả tới','Fill up to')}</label>${sg('hi',[[.6,'60%'],[.8,'80%'],[1,L('No','Full')]],C.hi)}
      <label>${L('Kiểm mỗi ngày game','Checks per game day')}</label>${sg('n',[[1,'1'],[2,'2'],[4,'4'],[8,'8']],C.n)}
      <label>${L('Cho ăn','Feed')}</label>${sg('fry',[[0,L('Mọi cá','All')],[1,L('Chỉ cá lớn','Adults')],[2,L('Chỉ cá bột','Fry')]],C.fry)}
      <label>${L('Mồi được dùng (bấm để bật/tắt)','Prey used (tap to toggle)')}</label><div class="tkfd-pk">${TK_PK.map(q=>`<button class="tkchip ${C.off.includes(q)?'':'on'}" data-tkfdpk="${q}">${L(TK_PREY[q].n[0],TK_PREY[q].n[1])} · ${Math.max(0,Math.floor(tkSum(T,q)))}</button>`).join('')}</div></details>`})()}</div>`:'';
    const sel=TKSEL,alive=list.filter(([,f])=>!f.dead),fryIds=alive.filter(([,f])=>f.fry&&tkSize(f)<(TK_SP[f.sp]||TK_SP.piranha).min).map(([id])=>id);
    const tgt=(attr)=>tkGroupIds().filter(x=>x!==TKCUR).map(x=>{const D=tkObj(x),full=tkFull(D);return `<button class="btn ${full?'line':'bee'} sm tkmvo" ${attr}="${x}" ${full?'disabled':''}><span>${esc(tkName(x))}${full?' · '+L('đầy','full'):''}</span>${tkBarH(tkO2Load(D)/Math.max(.001,tkCap(D)),full?'#e0675a':'#3aa7dc')}</button>`}).join('');
    const selHTML=alive.length>1?`<div class="${sel?'card ':''}tksel ${sel?'':'tksel0'}">${sel?`<div class="row" style="flex-wrap:wrap;gap:8px;align-items:center"><b>${L(`Đã chọn ${sel.size} con`,`${sel.size} selected`)}</b><span class="grow"></span>
       ${fryIds.length?`<button class="btn line sm" id="tkselfry">${L(`Chọn ${fryIds.length} cá bột`,`Select ${fryIds.length} fry`)}</button>`:''}<button class="btn line sm" id="tkselall">${L('Chọn tất cả','Select all')}</button><button class="btn line sm" id="tkselx">${L('Xong','Done')}</button></div>
       ${sel.size?`<div class="row" style="flex-wrap:wrap;gap:8px;margin-top:10px">${canMv?`<span class="tiny">${L('Chuyển sang:','Move to:')}</span>${tgt('data-tkmvall')}`:''}<button class="btn line sm" id="tksellall">${L('Bán','Sell')} ${sel.size} ${L('con','fish')} · ${XU([...sel].reduce((a,id)=>a+(T.fish[id]&&!T.fish[id].del?tkValue(T.fish[id]):0),0))}đ</button></div>`:''}`
      :`<div class="row" style="gap:8px;align-items:center"><span class="tiny grow">${L(`${alive.length} con${fryIds.length?`, trong đó ${fryIds.length} cá bột`:''}`,`${alive.length} fish`)}</span>${fryIds.length&&canMv?`<button class="btn line sm" id="tkfrymv">${L('Chuyển hết cá bột','Move all fry')}</button>`:''}<button class="btn line sm" id="tkselon">${L('Chọn nhiều','Select')}</button></div><div class="tkmvb" id="tkfrybox" hidden></div>`}</div>`:'';
    const eggHTML=tkEggs(T).map(([eid,e])=>{const left=Math.max(0,e.hatch-now);return `<div class="card tkeggc"><i class="tk-egg big"></i><div class="grow"><b>${L(`Ổ ${e.n} trứng ${tkFname(e.sp,'base').toLowerCase()}`,`${e.n} ${tkFname(e.sp,'base')} eggs`)}</b>
      <div class="tiny">${left?L(`Nở sau ${tkDurMs(left)}`,`Hatches in ${tkDurMs(left)}`):L('Sắp nở','Hatching')} · ${TK_GUARD[e.sp]?L('bố mẹ canh trứng','parents guard them'):L('cá khác đói sẽ ăn trứng, nên chuyển sang bể riêng','hungry fish eat eggs; move them')}</div>
      ${canMv?`<div class="tkmvb" style="margin-top:8px"><span class="tiny">${L('Chuyển cả ổ sang:','Move clutch to:')}</span>${tgt('data-tkegg="'+eid+'" data-tkeggto')}</div>`:''}</div></div>`}).join('');
    p.innerHTML=fdHTML+eggHTML+selHTML+(list.length?list.map(([id,f])=>{const sp=TK_SP[f.sp]||TK_SP.piranha,v=tkFat(f,now),[st,stl]=tkState(f.dead?0:v),sz=tkSize(f),A=tkArt(f.sp,Math.max(0,v),!!f.dead,f.m),tr=tkTier(f.sp,f.m);
      const left=tkLeft(f),gd=TK_GUARD[f.sp]||0;
      return `<div class="tkfc card st-${st} ${sel&&!f.dead?'selmode':''} ${sel&&sel.has(id)?'on':''}" ${sel&&!f.dead?`data-tkpick="${id}"`:''}>${sel&&!f.dead?`<input type="checkbox" class="tkchk" tabindex="-1" ${sel.has(id)?'checked':''}>`:''}<div class="tkfp"><img src="${A.tail}" alt=""><img src="${A.body}" alt=""><img src="${A.jaw}" alt=""></div>
        <div class="tkfm"><input class="tkname" data-tkn="${id}" value="${esc(f.name||'')}" placeholder="${esc(tkFname(f.sp,f.m))}" aria-label="${L('Tên cá','Fish name')}"><div class="tiny"><span class="tktier t${tr}">${L(TK_TIER[tr][0],TK_TIER[tr][1])}</span> ${f.name?tkFname(f.sp,f.m)+' · ':''}${L('dài','length')} ${tkCmTxt(tkCm(f.sp,sz))}</div>
         <div class="tkmeter"><span>${L('Bụng','Belly')}</span><div class="meter belly"><i style="width:${tkBel(f,now)*100}%"></i></div><b>${tkBel(f,now)>=.9?L('No','Full'):tkBel(f,now)>0?L('Đang tiêu','Digesting'):L('Đói','Hungry')}</b></div>
         <div class="tkmeter"><span>${L('Thể trạng','Body')}</span><div class="meter"><i style="width:${Math.max(0,Math.min(1,v))*100}%"></i></div><b class="tkst">${stl}</b></div>
         <div class="tkmeter"><span>${L('Lớn','Growth')}</span><div class="meter grow"><i style="width:${tkGrowP(f)*100}%"></i><em class="tkbrm ${tkGrowP(f)>=.8?'on':''}" title="${L('Lớn tới vạch này thì đủ lớn để đẻ','Big enough to breed past this mark')}"></em></div><b>${f.fry&&sz<sp.min?L('Cá con','Fry'):Math.round(tkGrowP(f)*100)+'%'}</b></div>${f.dead?'':(()=>{const mx=sp.starve*(+tkCfg().hard||1)/tkGs(),w=left*24<tkAlertHw()*1.5;return `<div class="tkmeter" title="${L('Không cho ăn thêm thì còn sống được','Time left without food')}"><span>${L('Còn nhịn','Fast left')}</span><div class="meter ${w?'warn':'fast'}"><i style="width:${Math.max(0,Math.min(1,left/Math.max(.01,mx)))*100}%"></i></div><b>${tkDurMs(left*864e5).replace('.',',')}</b></div>`})()}${(()=>{const E=tkFryEta(f);const c0=(TK_CM[f.sp]||[1])[0];return E&&!f.dead?`<div class="tkmeter" title="${L(`Cho ăn no mỗi ngày thì khoảng ${tkDurMs(E.ms)} nữa lớn bằng cỡ cửa hàng ${tkCmTxt(c0)}, tốn chừng ${Math.ceil(E.food/TK_WORMS)} nắm trùn chỉ`,`Fed full daily, reaches shop size in about ${tkDurMs(E.ms)}`)}"><span>${L('Tới cỡ bán','To shop size')}</span><div class="meter grow"><i style="width:${Math.min(1,tkFishCm(f)/c0)*100}%"></i></div><b>${tkDurMs(E.ms)}</b></div>`:''})()}
         ${!f.dead?tkMedRow(id,f,'sick'):''}
         <div class="tkchips">${f.dead?tkChip('heart',f.dcause==='fight'?L(`Chết vì đánh nhau ${new Date(f.dead).toLocaleDateString('vi-VN')}`,`Died in a fight`):f.dcause==='sick'?L(`Chết vì bệnh ${new Date(f.dead).toLocaleDateString('vi-VN')}`,`Died of sickness ${new Date(f.dead).toLocaleDateString('en-GB')}`):L(`Chết đói ${new Date(f.dead).toLocaleDateString('vi-VN')}`,`Starved ${new Date(f.dead).toLocaleDateString('en-GB')}`),'warn'):''}${f.fry?tkChip('baby',L('Đẻ trong bể','Born here')):''}${!f.dead&&f.hurt&&now-f.hurt<3*tkD()?tkChip('bite',L('Bị thương','Hurt'),'warn',L('Vừa đánh nhau thua, mất giá và dễ bệnh trong '+tkGDur(3),'Lost a fight: lower value and more sickness for a while')):''}</div>
         <div class="tkfcft"><details class="tkmore"><summary>${L('Tập tính','Behaviour')}</summary>${tkSpChips(f.sp)}${!f.dead?tkMedRow(id,f,'care'):''}<div class="tiny">${L(sp.d[0],sp.d[1])}</div></details>
         <div class="tkfbtn">${f.dead?`<button class="btn line sm" data-tkrm="${id}">${L('Vớt cá ra','Remove')}</button>`:`<button class="btn line sm" data-tksell="${id}">${L('Bán','Sell')} · ${XU(tkValue(f))}đ</button>`}${!f.dead&&canMv?`<button class="btn line sm" data-tkmv="${id}">${L('Chuyển bể','Move')}</button>`:''}</div></div><div class="tkmvl" id="tkmvl-${id}" hidden></div></div></div>`}).join(''):`<div class="card tiny">${L('Bể đang trống. Vào Cửa hàng mua cá nhé.','The tank is empty. Buy a fish in the Shop.')}</div>`);
    const q=x=>$(x);
    if(q('#tkselon'))q('#tkselon').onclick=()=>{TKSEL=new Set();tkPanel()};
    if(q('#tkselx'))q('#tkselx').onclick=()=>{TKSEL=null;tkPanel()};
    if(q('#tkselall'))q('#tkselall').onclick=()=>{alive.forEach(([id])=>TKSEL.add(id));tkPanel()};
    if(q('#tkselfry'))q('#tkselfry').onclick=()=>{fryIds.forEach(id=>TKSEL.add(id));tkPanel()};
    if(q('#tkfrymv'))q('#tkfrymv').onclick=()=>{const bx=q('#tkfrybox');bx.innerHTML=`<span class="tiny">${L(`Chuyển ${fryIds.length} cá bột sang:`,`Move ${fryIds.length} fry to:`)}</span>`+tgt('data-tkfryto');bx.hidden=!bx.hidden;$$('[data-tkfryto]').forEach(c=>c.onclick=()=>tkMoveMany(fryIds,c.dataset.tkfryto))};
    $$('[data-tkpick]').forEach(c=>c.onclick=e=>{if(e.target.closest('button,input.tkname,details,summary,a'))return;const id=c.dataset.tkpick;TKSEL.has(id)?TKSEL.delete(id):TKSEL.add(id);tkPanel()});
    $$('[data-tkmvall]').forEach(c=>c.onclick=()=>tkMoveMany([...TKSEL],c.dataset.tkmvall));
    $$('[data-tkeggto]').forEach(c=>c.onclick=()=>{const eid=c.dataset.tkegg,to=c.dataset.tkeggto,e=(T.eggs||{})[eid];const rk=e?tkEggRisk(e,to):[];
      if(rk.length&&c.dataset.ok!=='1'){$$('[data-tkeggto]').forEach(x=>{if(x!==c&&x.dataset.ok==='1'){x.dataset.ok='';const s=x.querySelector('span');if(s)s.textContent=tkName(x.dataset.tkeggto)}});c.dataset.ok='1';const s=c.querySelector('span');if(s)s.textContent=L(`Vẫn chuyển sang ${tkName(to)}`,`Move to ${tkName(to)} anyway`);
        const box=c.closest('.tkmvb');let w=box.nextElementSibling;if(!w||!w.classList.contains('tkeggrisk')){w=document.createElement('div');w.className='tkchips tkeggrisk';box.after(w)}w.innerHTML=`<div class="tiny" style="width:100%">${L(`Nguy hiểm ở ${esc(tkName(to))}:`,`Risks in ${esc(tkName(to))}:`)}</div>`+rk.map(t=>tkChip('bite',t,'warn')).join('');return}
      tkMoveEggs(eid,to)});
    if(q('#tksellall'))q('#tksellall').onclick=e=>{const b=e.currentTarget;if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent=L(`Bấm lần nữa để bán ${TKSEL.size} con`,`Tap again to sell ${TKSEL.size}`);b.classList.add('bee');b.classList.remove('line');return}tkSellMany([...TKSEL])};
    $$('[data-tkfd]').forEach(b=>b.onclick=()=>{const k=b.dataset.tkfd;tkFdSet({[k]:+b.dataset.v});const d=$('.tkfd-cfg');if(d)d.open=true});$$('[data-tkfdpk]').forEach(b=>b.onclick=()=>{const q=b.dataset.tkfdpk,C=tkFdCfg(T.feeder),off=C.off.includes(q)?C.off.filter(x=>x!==q):[...C.off,q];tkFdSet({off});const d=$('.tkfd-cfg');if(d)d.open=true});const fdb=$('#tkfdon');if(fdb)fdb.onclick=()=>{const F=T.feeder;F.on=F.on?0:1;F.tmt=Date.now();if(F.on)F.last=Date.now();T.feeder=Object.assign({},F);T.mt=Date.now();save();tkPanel()};
    $$('[data-tkmed]').forEach(b=>b.onclick=()=>{const [id,k]=b.dataset.tkmed.split('|');tkUseMed(id,k)});
    $$('[data-tkn]').forEach(i=>i.onchange=()=>{const f=T.fish[i.dataset.tkn];if(!f)return;f.name=i.value.trim().slice(0,24);f.mt=Date.now();T.mt=f.mt;save()});
    $$('[data-tksell]').forEach(b=>b.onclick=()=>{const id=b.dataset.tksell,f=T.fish[id];if(!f)return;const v=tkValue(f),nm=f.name||tkFname(f.sp,f.m);
      if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent=L(`Bấm lần nữa để bán ${nm} lấy ${XU(v)}đ`,`Tap again to sell ${nm} for ${v}`);b.classList.add('bee');b.classList.remove('line');setTimeout(()=>{if(b.isConnected){b.dataset.ok='';b.textContent=`${L('Bán','Sell')} · ${XU(v)}đ`;b.classList.remove('bee');b.classList.add('line')}},3500);return}
      f.del=1;f.sold=v;f.mt=Date.now();tkCat('ban',()=>tkAdd('earn','c',v));TKSND.play('coin');T.sales=Object.assign({},T.sales,{['s'+f.mt.toString(36)]:{sp:f.sp,at:f.mt,mt:f.mt}});T.mt=f.mt;save();if(TKV)TKV.sync();toast(L(`Đã bán ${nm} được ${XU(v)}đ`,`Sold ${nm} for ${XU(v)} coins`));tkPanel()});
    $$('[data-tkmv]').forEach(b=>b.onclick=()=>{const id=b.dataset.tkmv,box=$('#tkmvl-'+id);if(!box)return;if(!box.hidden){box.hidden=true;return}
      box.innerHTML=`<div class="tiny">${L('Chuyển sang bể nào? Cá giữ nguyên độ no, bệnh và độ lớn.','Move to which tank? Hunger, health and size stay the same.')}</div><div class="tkmvb">`+tkGroupIds().filter(x=>x!==TKCUR).map(x=>{const n=tkLiveN(tkObj(x)),full=tkFull(tkObj(x));return `<button class="btn ${full?'line':'bee'} sm tkmvo" data-tkmvto="${x}" ${full?'disabled':''} title="${n} ${L('con','fish')}"><span>${esc(tkName(x))}${full?' · '+L('đầy','full'):''}</span>${tkBarH(tkO2Load(tkObj(x))/Math.max(.001,tkCap(tkObj(x))),full?'#e0675a':'#3aa7dc')}</button>`}).join('')+'</div>';box.hidden=false;
      $$('[data-tkmvto]',box).forEach(c=>c.onclick=()=>tkMoveFish(id,c.dataset.tkmvto))});
    $$('[data-tkrm]').forEach(b=>b.onclick=()=>{const f=T.fish[b.dataset.tkrm];if(!f)return;f.del=1;f.mt=Date.now();T.mt=f.mt;save();if(TKV)TKV.sync();tkPanel()});return}
  if(TKTAB==='kho'){const ks=['feeder','f1','f2','f3',...Object.keys(TK_IT),...Object.keys(TK_LIGHT).filter(x=>x!=='day').map(x=>'lamp-'+x),...Object.keys(TK_SAND).filter(x=>x!=='light').map(x=>'sand-'+x)],inT=k=>tkEqIn(T,k),EQK=k=>k==='feeder'||/^f[123]$/.test(k)||/^(lamp|sand)-/.test(k);
    const row=(k,a,b)=>`<div class="tkkho-r card"><img src="${tkItemArt(k).src}" alt=""><span class="grow"><b>${L(tkEqName(k)[0],tkEqName(k)[1])}</b><small>${L(`Trong bể ${a} · trong kho ${b}`,`In tank ${a} · stored ${b}`)}</small></span><button class="btn line sm" data-tkstow="${k}" ${a?'':'disabled'}>${L('Cất vào kho','Store')}</button><button class="btn bee sm" data-tkunstow="${k}" ${b?'':'disabled'}>${L('Đặt vào bể','Place')}</button></div>`;
    const list=ks.filter(k=>inT(k)||tkKhoN(k));
    const HL=tkHoldList(),tids=tkGroupIds();
    const holdHTML=HL.length?`<div class="tkhold"><div class="tkhold-h"><b>${L(`Cá chờ thả · ${HL.length}`,`Fish waiting · ${HL.length}`)}</b><span class="tiny">${L('Cá mua hay cá quà nằm đây, không đói, không lớn. Xem rủi ro từng bể rồi mới thả. Thả rồi thì không bắt lại được.','Bought or gifted fish wait here without eating or growing. Check each tank before releasing; it cannot be undone.')}</span></div>`+HL.map(([id,f])=>{const sp=TK_SP[f.sp]||TK_SP.piranha,A=tkArt(f.sp,.8,false,f.m),cm=Math.round(tkCm(f.sp,tkSize(f)));
      return `<div class="card tkhold-c"><div class="tkhold-t"><div class="tkfp sm"><img src="${A.tail}"><img src="${A.body}"><img src="${A.jaw}"></div><div class="grow"><b>${esc(f.name||tkFname(f.sp,f.m))}</b><div class="tiny">${cm} cm</div></div></div><div class="tkhold-b">`+tids.map(x=>{const D=tkObj(x),full=tkLiveN(D)>=TK_MAXN||tkO2Load(D)+tkLoad(f)>tkCap(D),rk=full?[]:tkWith(x,()=>tkRisk(f.sp));
        return `<div class="tkhold-x"><button class="btn ${full?'line':rk.length?'line':'bee'} sm" data-tkhold="${id}" data-tkholdto="${x}" data-rk="${rk.length}" ${full?'disabled':''}>${L(`Thả vào ${esc(tkName(x))}`,`Release into ${esc(tkName(x))}`)}${full?' · '+L('đầy','full'):''}</button>${rk.length?`<div class="tkchips">${rk.map(t=>tkChip('bite',t,'warn')).join('')}</div>`:full?'':`<div class="tkchips">${tkChip('heart',L('An toàn','Safe'),'ok')}</div>`}</div>`}).join('')+`</div></div>`}).join('')+`</div>`:'';
    p.innerHTML=holdHTML+`<div class="tksub"><span>${L(`Kho chung của ${esc(tkSvName(tkSv()))}. Cất đồ trong bể vào đây, rồi đặt lại vào bể này hay bể khác cùng file save khi cần.`,`Shared storage for this save. Store tank items here and place them in any tank of this save.`)}</span></div>`+
      (list.length?`<div class="tkkho">${list.map(k=>row(k,inT(k),tkKhoN(k))).join('')}</div>`:`<div class="card tiny">${L('Chưa có đồ hay thiết bị nào. Mua ở Cửa hàng, rồi cất vào đây khi muốn dọn bể.','No items yet. Buy decor in the Shop, then store it here.')}</div>`)+
      `<div class="tiny" style="margin-top:10px">${L('Mồi sống và thuốc luôn nằm trong kho chung, xem số lượng ở Sổ tay › Vật phẩm.','Live prey and medicine are always in shared stock; see Notebook › Items.')}</div>`;
    $$('[data-tkhold]').forEach(b=>b.onclick=()=>{if(+b.dataset.rk&&b.dataset.ok!=='1'){b.dataset.ok='1';b.classList.add('bee');b.classList.remove('line');b.textContent=L('Có rủi ro, bấm lần nữa để vẫn thả','Risky: tap again to release');return}tkHoldRel(b.dataset.tkhold,b.dataset.tkholdto)});
    $$('[data-tkstow]').forEach(b=>b.onclick=()=>{const k=b.dataset.tkstow;EQK(k)?tkEqStow(k):tkStow(k)});$$('[data-tkunstow]').forEach(b=>b.onclick=()=>{const k=b.dataset.tkunstow;EQK(k)?tkEqUnstow(k):tkUnstow(k)});return}
  if(TKTAB==='shop'){const coins=tkSum(T,'c');const nf=Object.values(T.fish).filter(f=>!f.del&&!f.dead).length;const SL=tkShopSlot(),rn=tkRR(SL.key),day=rn?SL.key+' #'+rn:SL.key,O=tkOffers(day,SL.g),sold=new Set(['main',...Object.keys(S.tank2||{})].map(tkObj).filter(t=>t&&t.fish&&!t.del).flatMap(t=>((t.sold||{})[day])||[]));
    const card=(art,name,desc,price,attr,own,cls)=>`<div class="tksh card ${cls||''}"><div class="tkshp">${art}</div><div class="tkshm"><b>${name}</b><div class="tiny">${desc}</div></div><button class="btn ${own?'line':'bee'} sm" ${attr} ${!own&&price>coins?'disabled':''}>${own||(price?XU(price)+'đ':L('Miễn phí','Free'))}</button></div>`;
    const decoName=o=>o.kind==='feeder'?['Thùng nuôi mồi tự xả','Live-prey auto tank']:o.kind==='filter'?TK_FILTER[o.lv].n:o.kind==='it'?TK_IT[o.k].n:o.kind==='light'?TK_LIGHT[o.k].n:TK_SAND[o.k].n;
    const decoArt=o=>o.kind==='feeder'?`<img src="${tkItemArt('feeder').src}" alt="">`:o.kind==='filter'?`<img src="${tkItemArt('f'+o.lv).src}" alt="">`:o.kind==='it'?`<img src="${tkItemArt(o.k).src}" alt="">`:o.kind==='light'?`<img src="${tkItemArt('lamp-'+o.k).src}" alt="">`:`<img src="${tkItemArt('sand-'+o.k).src}" alt="">`;
    const owned=o=>o.kind==='feeder'?!!(T.feeder||{}).own:o.kind==='filter'?(T.filter|0)>=o.lv:o.kind==='it'&&o.k==='air'?tkAirN(T)>=2:o.kind==='light'?(T.light||'day')===o.k:o.kind==='sand'?(T.sand||'light')===o.k:false;
    const tierB=t=>`<span class="tktier t${t}">${L(TK_TIER[t][0],TK_TIER[t][1])}</span> `;
    const sub=[['today',tkShopSlot().g>1?L('Hàng đợt này','This round'):L('Hàng hôm nay','Today')],['prey',L('Mồi sống','Live prey')],['med',L('Thuốc','Medicine')]];if(!sub.some(x=>x[0]===TKSHOP))TKSHOP='today';
    const fishDesc=spk=>{const sp=TK_SP[spk]||TK_SP.piranha,hard=(+tkCfg().hard||1)/tkGs(),r=tkRisk(spk);return `${tkStatBars(spk,{len:1,short:1})}<details class="tkdet ${r.length?'risk':''}"><summary>${r.length?TKI.bite+L(`${r.length} rủi ro trong bể này`,`${r.length} risks in this tank`):L('Tập tính','Behaviour')}</summary>${r.length?`<ul>${r.map(t=>`<li>${t}</li>`).join('')}</ul>`:''}${tkSpChips(spk)}</details>`};
    let body='';
    if(TKSHOP==='today')body=`<div class="tksub"><span class="tkcd" id="tkcd"></span><button class="btn line sm tkrr" id="tkrr">${L(`Đổi lại hàng · ${XU(tkRRPrice())}đ`,`Reroll · ${XU(tkRRPrice())}`)}</button>${tkFull(T)?`<span class="tkfull">${tkLiveN(T)<TK_MAXN?tkRowB(L('Oxy','Oxygen'),tkO2Load(T)/Math.max(.001,tkCap(T)),tkKgTxt(tkO2Load(T))+' / '+tkKgTxt(tkCap(T)),'#e0675a')+L('Hết oxy: thêm máy sục khí hoặc bán bớt cá','Oxygen is used up. Add an air stone or sell a fish'):L(`Bể đã đủ ${TK_MAXN} con, bán bớt mới mua thêm cá được`,`Tank is full (${TK_MAXN}); sell one to buy more`)}</span>`:`<span>${SL.g>1?L(`${O.length} món mỗi đợt, ${Math.round(24/SL.g*10)/10} giờ đổi một lần, mua rồi thì hết`,`${O.length} items per round, new every ${24/SL.g}h`):L(`${O.length} món mỗi ngày, mua rồi thì hết`,`${O.length} items a day, each sells once`)}</span>`}</div>
     <div class="tkgrid">${O.map((o,i)=>{const gone=sold.has('s'+i);
       if(o.kind==='fish'){const A=tkArt(o.sp,.8,false,o.m);return card(`<div class="tkfp sm ${o.t>=3?'tk-leg':''}" style="transform:scale(${(.75+.35*(o.g||0)).toFixed(2)})"><img src="${A.tail}"><img src="${A.body}"><img src="${A.jaw}"></div>`,tierB(o.t)+tkFname(o.sp,o.m),`<div class="tkchips">${tkChip('ruler',(o.g<.2?L('Cá con','Juvenile'):o.g<.62?L('Cỡ vừa','Medium'):L('Cỡ lớn','Large'))+' · '+o.cm+' cm','',L('Cỡ lúc mua','Size now'))}</div>`+fishDesc(o.sp),o.price,`data-tkbuy="${i}" ${gone?'disabled':''}`,gone?L('Đã mua','Bought'):'',`tier${o.t}${gone?' gone':''}`)}
       const own=owned(o);return card(decoArt(o),tierB(o.t)+L(decoName(o)[0],decoName(o)[1]),(o.kind==='feeder'?L('Thiết bị: mỗi ngày tự thả mồi trong kho cho cá đói, kể cả khi tắt app.','Equipment: feeds hungry fish from your stock daily.'):o.kind==='filter'?L('Thiết bị: '+TK_FILTER[o.lv].d[0],'Equipment: '+TK_FILTER[o.lv].d[1]):o.kind==='it'&&o.k==='air'?L(`Thêm oxy: mỗi cục cho nuôi thêm khoảng ${TK_O2AIR} kg cá (tối đa 2 cục có tác dụng).`,'Adds oxygen: +'+TK_O2AIR+' kg of fish per stone (max 2).'):o.kind==='it'?L('Đồ trang trí, kéo trong bể để đổi chỗ.','Decor, drag it around the tank.'):o.kind==='light'?L('Đèn bể, đổi màu nước.','Tank light.'):L('Cát nền.','Sand.'))+(own&&!gone?`<div class="tkownk">${L('Bể đã có, mua thêm sẽ cất vào Kho','Already here; extra goes to storage')}</div>`:''),o.price,`data-tkbuy="${i}" ${gone?'disabled':''}`,gone?L('Đã mua','Bought'):'',`tier${o.t}${gone?' gone':''}`)}).join('')}</div>`;
    else if(TKSHOP==='prey')body=`<div class="tksub"><span>${(tkSv()!=='main'?L('Mồi mua về nằm trong kho riêng của file save này. Bấm nút mồi dưới bể để thả.','Prey goes to this save\'s own store.'):L('Mồi mua về nằm trong kho chung của mọi bể. Bấm nút mồi dưới bể để thả.','Prey goes to the shared store. Use the prey button under the tank to drop it.'))}</span></div><div class="tklist">${TK_PK.map(k=>{const P=TK_PREY[k],have=Math.floor(tkSum(T,k)+1e-6);return `<div class="tkrowc card"><div class="tkrowc-a"><img src="${tkPreyArt(P.icon||P.art)}" alt=""></div><div class="tkrowc-m"><b>${L(P.n[0],P.n[1])}</b><div class="tiny">${TK_MOUTH[k]?L(`Cho cá từ ${TK_MOUTH[k]} cm`,`Fish ${TK_MOUTH[k]}+ cm`):L('Cá cỡ nào cũng ăn','Any size')}</div><div class="tiny tkhave">${L(`Trong kho: ${have} ${tkUnit(k)}`,`In store: ${have}`)}</div></div><div class="tkrowc-b tkqty" data-tkq="${k}"><input type="range" min="1" max="100" value="${TKQ[k]||10}" aria-label="${L('Số lượng','Amount')}"><input type="number" class="field sm" min="1" max="999" value="${TKQ[k]||10}" aria-label="${L('Số lượng','Amount')}"><button class="btn bee sm" data-tkqb="${k}"></button><div class="tiny tkqn">${XU(TK_UNIT[k])}đ/${L(tkUnit(k)==='nắm'?'nắm':'con','pc')} · ${L('mua từ 10 giảm 10%, từ 30 giảm 20%','10+ −10%, 30+ −20%')}</div></div></div>`}).join('')}</div>`;
    else if(TKSHOP==='med')body=`<div class="tksub"><span>${(tkSv()!=='main'?L('Thuốc trong kho riêng của file save này. Cá bệnh thì vào Cá của tui để cho uống.','This save\'s own store. Treat sick fish from My fish.'):L('Thuốc dùng chung cho mọi bể. Cá bệnh thì vào Cá của tui để cho uống.','Shared by all tanks. Treat sick fish from My fish.'))}</span></div><div class="tklist">${Object.keys(TK_MED).map(k=>{const m=TK_MED[k],own=tkSum(T,k);return `<div class="tkrowc card"><div class="tkrowc-a"><span class="tkpill k-${k}"><i></i></span></div><div class="tkrowc-m"><b>${L(m.n[0],m.n[1])}</b><div class="tiny">${m.cure?L(`Chữa ${TK_SICK[m.cure].n[0].toLowerCase()}.`,`Cures ${TK_SICK[m.cure].n[1].toLowerCase()}.`):tkMedD(m)}</div><div class="tiny tkhave">${L(`Trong kho: ${own}`,`In store: ${own}`)}</div></div><div class="tkrowc-b"><button class="btn bee sm" data-tkbm="${k}" ${m.price>coins?'disabled':''}>${XU(m.price)}đ</button></div></div>`}).join('')}</div>`;
    p.innerHTML=`<div class="tkshop-h"><div class="tkseg2">${sub.map(([k,l])=>`<button data-tkss="${k}" class="${TKSHOP===k?'on':''}">${l}</button>`).join('')}</div><div class="tkwal">${TKCOIN}<b>${XU(coins)}</b><span>${L('tiền của '+tkSvName(tkSv()),'coins in '+tkSvName(tkSv()))}</span></div></div>${body}`;
    $$('[data-tkss]').forEach(b=>b.onclick=()=>{TKSHOP=b.dataset.tkss;tkPanel()});
    const cd=()=>{const e=$('#tkcd');if(!e)return false;if(tkShopSlot().key!==SL.key||tkRR(SL.key)!==rn){tkPanel();return false}const ms=SL.end-Date.now(),h=Math.floor(ms/36e5),m=Math.floor(ms%36e5/6e4),sc=Math.floor(ms%6e4/1e3);e.textContent=L(`Hàng mới sau ${h}:${String(m).padStart(2,'0')}:${String(sc).padStart(2,'0')}`,`New stock in ${h}:${String(m).padStart(2,'0')}:${String(sc).padStart(2,'0')}`);return true};
    clearInterval(tkPanel.cd);if(cd())tkPanel.cd=setInterval(()=>{if(!cd())clearInterval(tkPanel.cd)},1000);
    const pay=(pr,cat)=>{if(tkSum(tank(),'c')<pr){toast(L('Chưa đủ tiền','Not enough coins'));return false}tkCat(cat||'hang',()=>tkAdd('spent','c',pr));TKSND.play('buy');return true};
    const mark=k=>{const W=tkOwner()||T;W.sold=Object.assign({},W.sold);W.sold[day]=[...new Set([...(W.sold[day]||[]),k])];W.mt=Date.now()};
    const apply=(cls,re,k)=>{const v=$('#tkview');if(v)v.className=v.className.replace(re,cls+k)};
    {const rb=$('#tkrr');if(rb)rb.onclick=()=>{const pr=tkRRPrice();if(rb.dataset.ok!=='1'){rb.dataset.ok='1';rb.classList.add('bee');rb.classList.remove('line');rb.textContent=L(`Bấm lần nữa: trả ${XU(pr)}đ đổi hết hàng đợt này`,`Tap again: pay ${XU(pr)} to reroll`);setTimeout(()=>{if(rb.isConnected&&rb.dataset.ok==='1'){rb.dataset.ok='';rb.classList.remove('bee');rb.classList.add('line');rb.textContent=L(`Đổi lại hàng · ${XU(pr)}đ`,`Reroll · ${XU(pr)}`)}},4000);return}
      if(!pay(pr,'hang'))return;const R=tkRRoot(),now=Date.now(),old=R.rr||{},rr={};Object.keys(old).sort((p,q)=>tkSoldT(q)-tkSoldT(p)).slice(0,12).forEach(k=>{rr[k]=old[k]});rr[SL.key]=rn+1;R.rr=rr;R.mt=now;if(R!==S.tank)S.tank2=Object.assign({},S.tank2);save();toast(L('Đã đổi hàng mới','New stock rolled'));tkPanel()}}
    $$('[data-tkair]').forEach(b=>b.onclick=()=>{if(tkAirN(T)>=2||!pay(TK_IT.air.price*TK_XU,'tb'))return;const now=Date.now();T.items=Object.assign({},T.items,{['i'+now.toString(36)]:{k:'air',x:.1+Math.random()*.8,mt:now}});T.mt=now;save();if(TKV)setTimeout(()=>TKV.redrawItems());toast(L('Đã lắp máy sục khí','Air pump added'));tkPanel()});
    $$('[data-tkfilter]').forEach(b=>b.onclick=()=>{const lv=+b.dataset.tkfilter,F=TK_FILTER[lv];if(!F||!pay(F.pr,'tb'))return;tkDirt(0);T.filter=lv;T.fmt=T.mt=Date.now();save();toast(L(`Đã lắp ${F.n[0].toLowerCase()}`,`${F.n[1]} installed`));tkPanel();tkInv()});
    $$('[data-tkfeed]').forEach(b=>b.onclick=()=>{if((T.feeder||{}).own||!pay(TK_FEEDER,'tb'))return;T.feeder={own:1,on:1,last:Date.now(),omt:Date.now()};T.mt=Date.now();save();toast(L('Đã lắp thùng nuôi mồi tự xả','Live-prey auto tank installed'));tkPanel()});
    $$('[data-tkbm]').forEach(b=>b.onclick=()=>{const k=b.dataset.tkbm;if(!pay(TK_MED[k].price,'thuoc'))return;tkAdd('earn',k,1);T.mt=Date.now();save();toast(L(`Đã mua ${TK_MED[k].n[0].toLowerCase()}`,`Bought ${TK_MED[k].n[1].toLowerCase()}`));tkPanel()});
    $$('[data-tkbuy]').forEach(b=>b.onclick=()=>{const i=+b.dataset.tkbuy,o=O[i];if(o.kind==='fish'&&0){const rk=tkRisk(o.sp);if(rk.length&&b.dataset.ok!=='1'){b.dataset.ok='1';const t0=b.textContent;b.textContent=L('Bấm lần nữa để vẫn mua','Tap again to buy anyway');toast(rk[0]+(rk.length>1?L(` và ${rk.length-1} rủi ro khác`,` +${rk.length-1}`):''));setTimeout(()=>{if(b.isConnected){b.dataset.ok='';b.textContent=t0}},4000);return}}if(!pay(o.price))return;const now=Date.now();mark('s'+i);
      /* bản 295 (Nhân): bể đã có thiết bị đó vẫn mua thêm được, món mua thêm cất vào Kho để dự trữ */
      const kk=o.kind==='feeder'?'feeder':o.kind==='filter'?'f'+o.lv:o.kind==='light'?'lamp-'+o.k:o.kind==='sand'?'sand-'+o.k:o.kind==='it'?o.k:null;
      if(o.kind!=='fish'&&kk&&owned(o)){const R=tkKhoRoot();if(R){R.kho=Object.assign({},R.kho,{['k'+now.toString(36)+Math.random().toString(36).slice(2,5)]:{k:kk,mt:now}});R.mt=now;if(R!==S.tank)S.tank2=Object.assign({},S.tank2);T.mt=now;save();toast(L(`Đã cất ${tkEqName(kk)[0].toLowerCase()} vào Kho`,`${tkEqName(kk)[1]} stored`));tkPanel();return}}
      if(o.kind==='fish'){tkHoldAdd(tkKhoRoot(),{sp:o.sp,m:o.m,name:'',born:now,eat:o.eat||0,fat:.7,bel:.8,fa:now},'f'+now.toString(36));toast(L(`${tkFname(o.sp,o.m)} đang chờ trong Kho, vào Kho để thả`,`${tkFname(o.sp,o.m)} waits in Storage`))}
      else if(o.kind==='feeder'){T.feeder={own:1,on:1,last:now,omt:now};toast(L('Đã lắp thùng nuôi mồi tự xả','Live-prey auto tank installed'))}
      else if(o.kind==='filter'){tkDirt(0);{const old=T.filter|0,R=tkKhoRoot();if(old&&old<o.lv&&R){R.kho=Object.assign({},R.kho,{['k'+now.toString(36)+'o'+old]:{k:'f'+old,mt:now}});R.mt=now;if(R!==S.tank)S.tank2=Object.assign({},S.tank2)}} /* bản 284: lọc cũ cất vào Kho */T.filter=Math.max(T.filter|0,o.lv);T.fmt=now;toast(L(`Đã lắp ${TK_FILTER[o.lv].n[0].toLowerCase()}`,`${TK_FILTER[o.lv].n[1]} installed`));tkInv()}
      else if(o.kind==='it'){T.items=Object.assign({},T.items,{['i'+now.toString(36)]:{k:o.k,x:.1+Math.random()*.8,mt:now}});if(TKV)setTimeout(()=>TKV.redrawItems())}
      else if(o.kind==='light'||o.kind==='sand'){const isL=o.kind==='light',def=isL?'day':'light',cur=(isL?T.light:T.sand)||def,R=tkKhoRoot();
        if(cur!==def&&cur!==o.k&&R){R.kho=Object.assign({},R.kho,{['k'+now.toString(36)+Math.random().toString(36).slice(2,5)]:{k:(isL?'lamp-':'sand-')+cur,mt:now}});R.mt=now;if(R!==S.tank)S.tank2=Object.assign({},S.tank2);toast(L(`${(isL?TK_LIGHT:TK_SAND)[cur].n[0]} cũ đã cất vào Kho`,'Old one stored'))}
        if(isL){T.lights=['day',o.k];T.light=o.k;apply('tk-l-',/tk-l-\w+/,o.k)}else{T.sands=['light',o.k];T.sand=o.k;apply('tk-s-',/tk-s-\w+/,o.k)}T.smt=T.lmt=now}
      T.mt=now;save();tkPanel()});
    $$('[data-tkul]').forEach(b=>b.onclick=()=>tkSwapLook('lamp',b.dataset.tkul));
    $$('[data-tkus]').forEach(b=>b.onclick=()=>tkSwapLook('sand',b.dataset.tkus));
    $$('[data-tkq]').forEach(w=>{const k=w.dataset.tkq,rg=w.querySelector('input[type=range]'),nb=w.querySelector('input[type=number]'),bt=w.querySelector('button');
      const upd=v=>{v=Math.max(1,Math.min(999,Math.floor(+v||1)));TKQ[k]=v;rg.value=Math.min(100,v);if(+nb.value!==v)nb.value=v;const c=tkPreyCost(k,v);bt.textContent=L(`Mua ${v} ${tkUnit(k)} · ${XU(c)}đ`,`Buy ${v} · ${XU(c)}`);bt.disabled=c>tkSum(tank(),'c')};
      rg.oninput=()=>upd(rg.value);nb.oninput=()=>{if(nb.value!=='')upd(nb.value)};nb.onchange=()=>upd(nb.value);upd(TKQ[k]||10);
      bt.onclick=()=>{const v=TKQ[k]||10,c=tkPreyCost(k,v);if(!pay(c,'moi'))return;tkAdd('earn',k,v);save();toast(L(`Đã mua ${v} ${tkUnit(k)} ${TK_PREY[k].n[0].toLowerCase()}`,`Bought ${v} ${TK_PREY[k].n[1].toLowerCase()}`));tkPanel();tkInv()}});
    $$('[data-tkbp]').forEach(b=>b.onclick=()=>{const [k,n,pr]=TK_PACK[+b.dataset.tkbp];if(!pay(pr,'moi'))return;tkAdd('earn',k,n);save();toast(L(`Đã mua ${n} ${TK_PREY[k].n[0].toLowerCase()}`,`Bought ${n} ${TK_PREY[k].n[1].toLowerCase()}`));tkPanel();tkInv()});return}
  if(TKTAB==='book'){const sub=[['dex',L('Loài cá','Species')],['item',L('Vật phẩm','Items')],['coin',L('Sổ tiền','Coin book')]];let body='';
    if(TKBOOK==='dex'){const dx=tkDexScan(),ms=Object.keys(TK_MORPH),sps=Object.keys(TK_SP).filter(k=>!TK_SP[k].gone||Object.keys(dx).some(x=>x.split('|')[0]===k)),tot=sps.length*ms.length;const keys=Object.keys(dx).filter(k=>{const [a,b]=k.split('|');return TK_SP[a]&&TK_MORPH[b]});const born=keys.filter(k=>dx[k].b&&TK_MORPH[k.split('|')[1]].t>0).length;
      if(TKWIKI&&TK_SP[TKWIKI])body=tkWikiPage(TKWIKI,dx,ms);
      else{const byT=[0,1,2,3].map(t=>sps.filter(k=>TK_SP[k].tier===t)).filter(x=>x.length);
       body=`<div class="tkwi-h"><div><b>${keys.length}</b><span>/ ${tot} ${L('loài và màu đã nuôi','species and colours raised')}</span></div><div class="fxbar"><i style="width:${keys.length/tot*100}%"></i></div><p>${L(`Bấm vào một loài để xem trang chi tiết: ăn gì, đẻ thế nào, bán được bao nhiêu. Đã có ${born} màu hiếm do cá trong bể đẻ ra.`,`Tap a species for its page. ${born} rare colours were born in your tanks.`)}</p></div>`+
        byT.map(list=>`<section class="tkwi-sec"><h4>${L('Cá bậc','Tier')} ${L(TK_TIER[TK_SP[list[0]].tier][0],TK_TIER[TK_SP[list[0]].tier][1]).toLowerCase()}</h4><div class="tkwi-g">${list.map(k=>tkWikiCard(k,dx,ms)).join('')}</div></section>`).join('')}}
    else if(TKBOOK==='item'){const lv=T.filter|0,FD=T.feeder||{},cnt=k=>Object.values(T.items||{}).filter(v=>!v.del&&v.k===k).length;
      const tb=t=>`<span class="tktier t${t}">${L(TK_TIER[t][0],TK_TIER[t][1])}</span>`;
      const it=(art,name,t,desc,st,on,act)=>`<div class="tkbi card ${on?'on':''}"><div class="tkbi-a">${art}</div><div class="tkbi-m"><b>${name}</b>${t!=null?tb(t):''}<div class="tiny">${desc}</div><div class="tkbi-s ${on?'on':''}">${st}</div>${act||''}</div></div>`;
      const img=k=>`<img src="${tkItemArt(k).src}" alt="">`,where=L('Mua ở Hàng đợt này khi có','Appears in the rotating stock');
      const sec=(h,d,list)=>`<div class="tkbi-h"><b>${h}</b><span>${d}</span></div><div class="tkbi-g">${list.join('')}</div>`;
      body=`<div class="tksub"><span>${L(`Mọi vật phẩm trong game. Món sáng là đang có ở ${esc(tkName(TKCUR))} (hoặc trong kho của ${esc(tkSvName(tkSv()))}), món mờ là chưa có.`,`Every item in the game. Bright ones are in this tank or this save's store.`)}</span></div>`+
      sec(L('Thiết bị','Equipment'),L('Gắn với từng bể','Per tank'),[
        it(img('feeder'),L('Thùng nuôi mồi tự xả','Live-prey auto tank'),1,L('Mỗi ngày tự thả mồi sống trong kho cho con nào bụng còn dưới nửa, kể cả khi tắt app.','Feeds hungry fish from your live prey every day, even when the app is closed.'),FD.own?(FD.on===0?L('Đã có, đang tắt','Owned, off'):L('Đã có, đang chạy','Owned, running')):where,!!FD.own),
        ...[1,2,3].map(l=>it(img('f'+l),L(TK_FILTER[l].n[0],TK_FILTER[l].n[1]),l-1,L(TK_FILTER[l].d[0],TK_FILTER[l].d[1]),lv===l?L('Đang lắp trong bể này','Installed'):lv>l?L('Đã có lọc tốt hơn','A better filter is installed'):where,lv>=l)),
        it(img('air'),L('Sủi khí','Air stone'),TK_DTIER.air||0,L(`Thêm oxy cho ${TK_O2AIR} kg cá mỗi máy, tối đa 2 cục.`+tkRowB('Oxy',tkO2Load(T)/Math.max(.001,tkCap(T)),tkKgTxt(tkO2Load(T))+' / '+tkKgTxt(tkCap(T)),'#3aa7dc'),`+${TK_O2AIR} kg of fish per stone (max 2). Room for ${tkKgTxt(tkCap(T))}, using ${tkKgTxt(tkO2Load(T))}.`),cnt('air')?L(`Có ${cnt('air')} cục trong bể`,`${cnt('air')} in tank`):where,cnt('air')>0)])+
      sec(L('Trang trí','Decor'),L('Kéo trong bể để đổi chỗ','Drag them around the tank'),Object.keys(TK_IT).filter(k=>k!=='air').map(k=>it(img(k),L(TK_IT[k].n[0],TK_IT[k].n[1]),TK_DTIER[k]||0,TK_IT[k].kind==='plant'?L('Cây thủy sinh.','Aquatic plant.'):L('Đá, lũa trang trí.','Rock or wood.'),cnt(k)?L(`Có ${cnt(k)} trong bể`,`${cnt(k)} in tank`):where,cnt(k)>0)))+
      sec(L('Đèn','Lights'),L('Mỗi bể gắn một đèn, đèn còn lại nằm trong Kho','One light per tank; others wait in storage'),Object.keys(TK_LIGHT).map(k=>{const own=(T.light||'day')===k||k==='day'||tkKhoN('lamp-'+k)>0;return it(`<img src="${tkItemArt('lamp-'+k).src}" alt="">`,L(TK_LIGHT[k].n[0],TK_LIGHT[k].n[1]),k==='day'?null:TK_DTIER[k]||0,L('Đổi màu nước trong bể.','Changes the water colour.'),T.light===k||(!T.light&&k==='day')?L('Đang dùng','In use'):own?L('Trong Kho','In storage'):where,own,own&&(T.light||'day')!==k?`<button class="btn line sm" data-tkul="${k}">${L('Dùng đèn này','Use it')}</button>`:'')}))+
      sec(L('Cát nền','Sand'),L('Mỗi bể một loại cát, cát còn lại nằm trong Kho','One sand per tank; others wait in storage'),Object.keys(TK_SAND).map(k=>{const own=(T.sand||'light')===k||k==='light'||tkKhoN('sand-'+k)>0;return it(`<img src="${tkItemArt('sand-'+k).src}" alt="">`,L(TK_SAND[k].n[0],TK_SAND[k].n[1]),k==='light'?null:TK_DTIER[k]||0,L('Lớp cát dưới đáy bể.','The tank floor.'),(T.sand||'light')===k?L('Đang dùng','In use'):own?L('Trong Kho','In storage'):where,own,own&&(T.sand||'light')!==k?`<button class="btn line sm" data-tkus="${k}">${L('Dùng cát này','Use it')}</button>`:'')}))+
      sec(L('Mồi sống','Live prey'),L('Mua ở Cửa hàng › Mồi sống','Shop › Live prey'),TK_PK.map(k=>{const P=TK_PREY[k],n=tkSum(T,k);return it(`<img src="${tkPreyArt(P.icon||P.art)}" alt="">`,L(P.n[0],P.n[1]),null,(L(P.d[0],P.d[1])+(TK_MOUTH[k]?L(`, cá dài từ ${TK_MOUTH[k]} cm mới ăn được`,`, fish ${TK_MOUTH[k]}+ cm`):""))+' · '+L('no','fills')+' ×'+P.val,L(`Trong kho: ${n}`,`In store: ${n}`),n>0)}))+
      sec(L('Thuốc','Medicine'),L('Mua ở Cửa hàng › Thuốc','Shop › Medicine'),Object.keys(TK_MED).map(k=>{const m=TK_MED[k],n=tkSum(T,k);return it(`<span class="tkpill k-${k}"><i></i></span>`,L(m.n[0],m.n[1]),null,m.cure?L(`Chữa ${TK_SICK[m.cure].n[0].toLowerCase()}.`,`Cures ${TK_SICK[m.cure].n[1].toLowerCase()}.`):tkMedD(m),L(`Trong kho: ${n}`,`In store: ${n}`),n>0)}))}
    else{const O=tkOwner(),cb=(O&&O.cb)||{};
      const CAT={hoc:[L('Học thẻ','Studying'),1],big:[L('Thưởng xong ngày','Day bonus'),1],qua:[L('Hộp quà xong ngày','Daily gift box'),1],ban:[L('Bán cá','Fish sold'),1],'khac+':[L('Thu khác','Other income'),1],
        hang:[L('Hàng hôm nay','Daily goods'),-1],moi:[L('Mồi sống','Live prey'),-1],thuoc:[L('Thuốc','Medicine'),-1],tb:[L('Thiết bị','Equipment'),-1],nuoc:[L('Thay nước','Water change'),-1],be:[L('Mở bể','New tank'),-1],hocb:[L('Bấm lại thẻ','Undone cards'),-1],'khac-':[L('Chi khác','Other spending'),-1]};
      const sumDay=d=>{const r={};for(const v in cb[d]||{}){const e=tkCbU(cb[d][v]);for(const c in e)if(c!=='u')r[c]=(r[c]||0)+(+e[c]||0)};return r};
      const io=r=>{let a=0,b=0;for(const c in r){const g=(CAT[c]||[0,c.endsWith('-')?-1:1])[1];if(g>0)a+=r[c];else b+=r[c]}return [a,b]};
      const td=dayKey(),yd=new Date(Date.parse(td)-864e5).toDateString();const days=Object.keys(cb).sort((a,b)=>Date.parse(b)-Date.parse(a));
      const w7=days.filter(d=>Date.parse(td)-Date.parse(d)<7*864e5).map(d=>io(sumDay(d))).reduce((s,x)=>[s[0]+x[0],s[1]+x[1]],[0,0]);const t0=io(sumDay(td));
      const sg=n=>(n>=0?'+':'−')+XU(Math.abs(n));const lbl=d=>d===td?L('Hôm nay','Today'):d===yd?L('Hôm qua','Yesterday'):new Date(d).toLocaleDateString(L('vi-VN','en-GB'),{weekday:'short',day:'numeric',month:'numeric'});
      body=`<div class="tkcbs"><div class="card"><span>${L('Hôm nay','Today')}</span><b class="${t0[0]-t0[1]>=0?'up':'dn'}">${sg(t0[0]-t0[1])}</b><small>${L('thu','in')} ${XU(t0[0])} · ${L('chi','out')} ${XU(t0[1])}</small></div><div class="card"><span>${L('7 ngày qua','Last 7 days')}</span><b class="${w7[0]-w7[1]>=0?'up':'dn'}">${sg(w7[0]-w7[1])}</b><small>${L('thu','in')} ${XU(w7[0])} · ${L('chi','out')} ${XU(w7[1])}</small></div><div class="card"><span>${L('Đang có trong '+tkSvName(tkSv()),'In '+tkSvName(tkSv()))}</span><b>${XU(tkSum(tank(),'c'))}</b><small>đ</small></div></div>`+
      (days.length?`<div class="card tkcb">${days.slice(0,30).map(d=>{const r=sumDay(d),[a,b]=io(r);const ks=Object.keys(r).filter(c=>r[c]>=.5).sort((x,y)=>((CAT[y]||[0,0])[1]-(CAT[x]||[0,0])[1])||r[y]-r[x]);
        return `<div class="tkcb-r"><div class="tkcb-d">${lbl(d)}</div><div class="tkcb-c">${ks.map(c=>{const g=(CAT[c]||[c,c.endsWith('-')?-1:1]);return `<span class="tkcb-i ${g[1]>0?'up':'dn'}"><b>${g[1]>0?'+':'−'}${XU(r[c])}</b> ${g[0]}</span>`}).join('')}</div><div class="tkcb-t ${a-b>=0?'up':'dn'}">${sg(a-b)}</div></div>`}).join('')}</div><div class="tiny" style="margin-top:8px">${L('Sổ bắt đầu ghi từ bản 121, các ngày trước đó không có số. Bể dùng kho chung ghi chung một sổ; mỗi file save riêng có sổ của nó.','The book starts at version 121. Shared tanks share one book; each separate save has its own.')}</div>`
        :`<div class="card tiny">${L('Sổ tiền bắt đầu ghi từ hôm nay. Mỗi lần học thẻ, bán cá, mua đồ hay thay nước sẽ hiện ở đây theo từng ngày.','The coin book starts today. Studying, sales and purchases will show up here day by day.')}</div>`)}
    p.innerHTML=`<div class="tkshop-h"><div class="tkseg2">${sub.map(([k,l])=>`<button data-tkbk="${k}" class="${TKBOOK===k?'on':''}">${l}</button>`).join('')}</div></div>`+body;
    $$('[data-tkbk]').forEach(b=>b.onclick=()=>{TKBOOK=b.dataset.tkbk;tkPanel()});
    $$('[data-tkwiki]').forEach(b=>b.onclick=()=>{TKWIKI=b.dataset.tkwiki||null;tkPanel();const sh=$('#tkshb')||$('#tkpanel');if(sh)sh.scrollIntoView({block:'start',behavior:'smooth'})});
    $$('[data-tkwgo]').forEach(a=>a.onclick=()=>{const e=$('#tkw-'+a.dataset.tkwgo);if(e)e.scrollIntoView({block:'start',behavior:'smooth'})});
    {const ap=(cls,re,k)=>{const v=$('#tkview');if(v)v.className=v.className.replace(re,cls+k)};
     $$('[data-tkul]').forEach(b=>b.onclick=()=>tkSwapLook('lamp',b.dataset.tkul));
     $$('[data-tkus]').forEach(b=>b.onclick=()=>tkSwapLook('sand',b.dataset.tkus))}
    return}
  if(TKTAB==='market'){const yd=new Date(Date.parse(dayKey())-864e5).toDateString();
    const rows=Object.keys(TK_SP).filter(k=>!TK_SP[k].gone||tkSpOwned(k)).map(k=>{const M=tkMarket(k),Y=tkMarket(k,yd),pc=Math.round(M.m*100),d=pc-Math.round(Y.m*100);return {k,pc,d,glut:M.glut>10,big:Math.max(1000,Math.round(tkPrice(k,'base')*tkSizeMul(k,1)*M.m/1000)*1000)} /* bản 284: trước tính x3 theo công thức cũ */}).sort((a,b)=>b.pc-a.pc);
    p.innerHTML=`<div class="tksub"><span>${L('Giá đổi mỗi ngày. Dòng cá nào anh bán nhiều thì rớt giá, vài ngày không bán thì hồi lại.','Prices change daily. Selling a lot of one kind drops its price; it recovers after a few days.')}</span></div>
     <div class="card tkmk2"><div class="tkmk2-h"><span>${L('Loài cá','Species')}</span><span>${L('Giá hôm nay','Today')}</span><span>${L('So hôm qua','vs yesterday')}</span><span>${L('Cá lớn hết cỡ bán được','Fully grown sells for')}</span></div>
     ${rows.map(r=>`<div class="tkmk2-r"><span class="tkmk2-n">${L(TK_SP[r.k].n[0],TK_SP[r.k].n[1])}${r.glut?`<em>${L('đang ế','oversupplied')}</em>`:''}</span><span class="tkmk2-p ${r.pc>=110?'hi':r.pc<90?'lo':''}"><span class="tkmkb"><i style="width:${Math.max(0,Math.min(1,r.pc/130))*100}%"></i><em></em></span>${r.pc}%</span><span class="tkmk2-d ${r.d>0?'up':r.d<0?'dn':''}">${r.d>0?'+'+r.d+'%':r.d<0?r.d+'%':L('như cũ','same')}</span><span class="tkmk2-x">~${XU(r.big)}đ</span></div>`).join('')}
     <div class="tkmk2-f">${L('100% là giá bình thường. Trên 110% là đang được giá, dưới 90% là đang rẻ. Giá bán thật còn tùy cá mập hay gầy, bệnh hay bị thương.','100% is normal. Above 110% sells well, below 90% is cheap. Actual price also depends on body, sickness and injuries.')}</div></div>`;return}
  // kiếm xu: tỉ lệ sửa được
  const rows=[['coin',L('Tiền mỗi thẻ bấm Nhớ','Coins per Remember')],['dcoin',L('Tiền mỗi thẻ nợ bấm Nhớ','Coins per debt card')],['hardc',L('Tiền thêm cho thẻ khó (hay quên, độ khó cao, trên 30 ngày mới ôn), mỗi điều','Bonus per hard trait (lapses, high difficulty, 30+ days)')],['qcoin',L('Tiền mỗi câu luyện đề đúng','Coins per correct question')],['bcoin',L(`Tiền khi xong hết thẻ trong ngày (đã được ${(T.big||[]).length} ngày)`,`Coins for finishing the day (${(T.big||[]).length} so far)`)],['tlcoin',L('Tiền mỗi phút tự lướt thẻ','Coins per minute of card flipping')]];
  const segRow=(lbl,key,cur)=>`<div class="tkrate"><span>${lbl}</span><div class="seg">${[[1,L('Bật','On')],[0,L('Tắt','Off')]].map(([v,l])=>`<button data-tkset="${key}|${v}" class="${cur===v?'on':''}">${l}</button>`).join('')}</div></div>`;
  p.innerHTML=`<div class="card"><div class="ot">${L('Âm thanh và hiển thị','Sound and display')}</div>
    ${segRow(L('Tiếng nước, bọt khí, tiếng thả mồi, gõ kính','Water, bubbles and action sounds'),'tankSnd',S.tankSnd===0?0:1)}
    ${segRow(L('Nhạc nền trong bể','Tank music'),'tankMus',S.tankMus===0?0:1)}
    <label class="tkrate"><span>${L('Bể nhỏ ở trang chính','Mini tank on the home page')}</span><select class="field sm" id="tkhomesel">${(()=>{const cur=S.tankHome===0?'off':(S.tankHomeId&&tkValid(S.tankHomeId)?S.tankHomeId:'');return [['off',L('Tắt','Off')],['',L('Bể đang chơi','Current tank')],...['main',...Object.keys(S.tank2||{})].filter(tkValid).map(id=>[id,tkName(id)+(tkSvList().length>1?' ('+tkSvName(tkSv(id))+')':'')])].map(([v,l])=>`<option value="${v}" ${cur===v?'selected':''}>${esc(l)}</option>`).join('')})()}</select></label></div>
   <div class="card"><div class="ot">${L('Báo khi cá nguy','Danger alerts')}</div><div class="tiny tkexp">${L('Máy hiện thông báo khi có con cá sắp chết đói, hoặc đang bệnh mà chưa chữa. Lúc app đang mở hay chạy nền thì báo ngay. Khi đã tắt hẳn app: điện thoại Android có thêm app ra màn hình chính thì trình duyệt vẫn thỉnh thoảng kiểm tra (vài tiếng một lần, trình duyệt tự quyết); iPhone và máy tính chỉ báo khi app còn mở.','Shows a notification when a fish is about to starve or is sick and untreated. Works right away while the app is open or in the background. With the app closed, Android home-screen installs still check every few hours (the browser decides); iPhone and desktop only alert while the app is open.')}</div>
    <div class="tkrate"><span>${L('Báo khi cá nguy','Danger alerts')}</span><div class="seg">${[[1,L('Bật','On')],[0,L('Tắt','Off')]].map(([v,l])=>`<button data-tkal="${v}" class="${(S.tkAlert?1:0)===v?'on':''}">${l}</button>`).join('')}</div></div>
    <label class="tkrate"><span>${L('Báo trước khi cá chết đói (giờ)','Warn this many hours before starving')}</span><input type="number" min="1" max="240" step="1" class="field sm" id="tkalh" value="${+S.tkAlertH||''}" placeholder="${Math.max(2,Math.round(24/tkGs()))}"></label>
    <div class="tiny tkexp">${L(`Để trống thì tự tính theo tốc độ game: x${tkGs()} là báo trước ${Math.max(2,Math.round(24/tkGs()))} giờ.`,`Leave empty to follow game speed.`)}</div>
    <div class="tkrate"><span>${L('Giờ im lặng (không báo, để dành tới sáng)','Quiet hours')}</span><span class="tkq"><input type="number" min="0" max="23" class="field sm" id="tkq0" value="${tkQuiet()[0]}"> ${L('giờ tới','to')} <input type="number" min="0" max="23" class="field sm" id="tkq1" value="${tkQuiet()[1]}"> ${L('giờ','h')}</span></div>
    <div class="tiny tkexp">${L('Hai số bằng nhau là tắt giờ im lặng. Con nào sẽ chết trước lúc hết giờ im lặng thì vẫn báo ngay.','Same numbers turn it off. A fish that would die before the quiet hours end still triggers an alert.')}</div>
    <div class="tkrate"><span class="tiny">${typeof Notification==='undefined'?L('Trình duyệt này không hỗ trợ thông báo.','This browser has no notifications.'):Notification.permission==='granted'?L('Máy này đã cho phép thông báo.','Notifications are allowed on this device.'):Notification.permission==='denied'?L('Máy này đang chặn thông báo của app. Vào cài đặt trang web của trình duyệt để cho phép.','Notifications are blocked. Allow them in the browser site settings.'):L('Máy này chưa cho phép thông báo. Bấm Bật để trình duyệt hỏi.','Not allowed yet. Tap On and the browser will ask.')}</span>${S.tkAlert&&typeof Notification!=='undefined'&&Notification.permission==='granted'?`<button class="btn line sm" id="tkaltest">${L('Thử thông báo','Test')}</button>`:''}</div></div>
   <details class="tkadv" ${TKADV?'open':''}><summary><b>${L('Luật chơi','Game rules')}</b></summary><div class="tiny tkexp">${L('Mức tiền khi học, độ khó, tốc độ game, cửa hàng. Bình thường không cần đụng tới.','Earning rates, difficulty, game speed, shop. Usually no need to touch.')}</div>
   <div class="card"><div class="ot">${L('Kiếm tiền','Earning coins')}</div><div class="tiny tkexp">${L(`Một ngày học đều (khoảng 200 thẻ) ra chừng ${XU(200*tkCfg().coin+tkCfg().bcoin)}đ: đủ nuôi cả bể và dành dần, khoảng một tuần mua được một con cá thường. Nguồn tiền lớn nhất vẫn là nuôi cá lớn, mập rồi bán: cá càng dài giá càng cao, lớn hết cỡ bán được khoảng 5 lần giá mua con nhỏ nhất.`,'A steady study day (about 200 cards) earns 2,000 to 2,500 coins: enough to feed the tank and save up for a common fish in about a week. The big money still comes from raising fish and selling them at about 5x the price.')}</div>
    ${rows.map(([k,l])=>`<label class="tkrate"><span>${l}</span><input type="number" min="0" max="1000000000" step="1" class="field sm" data-tkr="${k}" value="${k==='tankp'?tkTankPrice():cfg[k]}"></label>`).join('')}
    </div>${(()=>{const ids=tkSv()!=='main'?tkSvIds(tkSv()):[...(S.tank&&S.tank.fish?['main']:[]),...Object.keys(S.tank2||{}).filter(id=>{const t=S.tank2[id];return t&&t.fish&&!t.del&&tkSv(id)==='main'})];const ks=['c',...TK_PK];const tot={};const rows=[];
      ks.forEach(k=>{let g=0,e=0,sp=0,a=0;ids.forEach(id=>{const t=tkObj(id);g+=+((t.gift||{})[k]||0);for(const d in t.earn||{})e+=+(t.earn[d][k]||0);for(const d in t.spent||{})sp+=+(t.spent[d][k]||0);if(TK_PREY[k])a+=tkAteN(t,k)});tot[k]=[g,e,sp,a];
        if(g||e||sp||a)rows.push(`<tr><td>${k==='c'?L('Tiền (đơn vị sổ)','Coins (ledger units)'):L(TK_PREY[k].n[0],TK_PREY[k].n[1])}</td><td>${Math.round(g*100)/100}</td><td>${Math.round(e*100)/100}</td><td>${Math.round(sp*100)/100}</td><td>${a}</td><td><b>${XU(k==='c'?tkSum(T,'c'):tkSum(T,k))}</b></td></tr>`)});
      const cs=x=>x&&typeof x==='object'?(Array.isArray(x)?'['+x.map(cs).join(',')+']':'{'+Object.keys(x).sort().map(q=>q+':'+cs(x[q])).join(',')+'}'):String(x);const js=cs(ids.map(id=>{const t=tkObj(id);return [id,t.gift,t.earn,t.spent,Object.keys(t.ate||{}).sort(),Object.keys(t.pf||{}).sort()]}));let h=0;for(let i=0;i<js.length;i++)h=(h*31+js.charCodeAt(i))|0;
      return `<div class="card"><div class="ot">${L('Kiểm tra kho','Store check')}</div><div class="tiny tkexp">${L('Dùng để so điện thoại với máy tính. Hai máy đồng bộ xong mà mã kiểm tra giống nhau thì số trong kho phải giống nhau.','Compare two devices: after syncing, the same check code means the same store.')}</div>
       <div class="tkchk"><table><tr><th></th><th>${L('Quà đầu','Gift')}</th><th>${L('Nhận','In')}</th><th>${L('Dùng','Used')}</th><th>${L('Cá ăn','Eaten')}</th><th>${L('Còn','Left')}</th></tr>${rows.join('')}</table></div>
       <div class="tiny" style="margin-top:8px">${L('Mã kiểm tra','Check code')} <b>${(h>>>0).toString(36).toUpperCase()}</b> · ${L('máy này','this device')} ${TK_DEV} · ${L('bản','v')} ${window.APPV||''}</div><div class="tiny">${L('Bể đang chơi','Current tank')}: ${L('mồi đang bơi','swimming')} ${Object.keys(T.pf||{}).length} · ${L('trong bể thấy','visible')} ${TKV?TK_PK.reduce((a,k)=>a+TKV.foodCount(k),0):'-'} · ${L('cá đớp','bites')} ${TKDBG.e} · ${L('đớp hụt','missed')} ${TKDBG.f} · ${L('bể gốc ẩn','main hidden')} ${S.tank&&S.tank.hide?L('có','yes'):L('không','no')}</div></div>`})()}<div class="card"><div class="ot">${L('Luật chơi','Rules')}</div>
    <label class="tkrate"><span>${L('Giá mở một bể mới (chung cho mọi bể)','Price of a new tank (all tanks)')}</span><input type="number" min="0" max="1000000000" step="10" class="field sm" data-tkr="tankp" value="${tkTankPrice()}"></label>
    <div class="tkrate"><span>${L('Độ khó nuôi (nhân số ngày chịu đói)','Care difficulty (multiplies starve days)')}</span><div class="seg">${[[2,L('Dễ','Easy')],[1,L('Thường','Normal')],[.6,L('Khó','Hard')]].map(([v,l])=>`<button data-tkh="${v}" class="${(+cfg.hard||1)===v?'on':''}">${l}</button>`).join('')}</div></div>
    <label class="tkrate"><span>${L('Số món mỗi đợt hàng','Items per round')}</span><input type="number" min="1" max="12" step="1" class="field sm" id="tkslots" value="${Math.max(1,Math.min(12,Math.round(+tkShopCfg().slots||6)))}"></label>
    <label class="tkrate"><span>${L('Cửa hàng đổi hàng sau mấy giờ (24 = mỗi ngày)','Shop restock every N hours (24 = daily)')}</span><input type="number" min="1" max="24" step="1" class="field sm" id="tkshoph" value="${Math.max(1,Math.min(24,+tkShopCfg().shoph||24))}"></label>
    <div class="tkrate"><span>${L('Tốc độ game (đói, tiêu hóa, gầy béo nhanh gấp mấy lần, vẫn chạy theo giờ thật)','Game speed (hunger, digestion, weight change; still real time)')}</span><div class="seg">${[[1,L('Như thật','Real')],[2,'x2'],[4,'x4'],[8,'x8'],[24,'x24']].map(([v,l])=>`<button data-tkgs="${v}" class="${tkGs()===v?'on':''}">${l}</button>`).join('')}</div></div>
    </div></details>`;
  {const ad=$('.tkadv');if(ad)ad.addEventListener('toggle',()=>{TKADV=ad.open})}
  {const hs=$('#tkhomesel');if(hs)hs.onchange=()=>{if(hs.value==='off')S.tankHome=0;else{S.tankHome=1;S.tankHomeId=hs.value}save()}}
  $$('[data-tkal]').forEach(b=>b.onclick=async()=>{const v=+b.dataset.tkal;if(v){if(typeof Notification==='undefined'){toast(L('Trình duyệt này không hỗ trợ thông báo','Notifications are not supported here'));return}let pm=Notification.permission;if(pm==='default'){try{pm=await Notification.requestPermission()}catch(e){}}
      if(pm!=='granted'){toast(L('Máy đang chặn thông báo của app. Vào cài đặt trang web để cho phép rồi bật lại.','Notifications are blocked for this site.'));tkPanel();return}}
    S.tkAlert=v;save();if(v){await tkAlertSetup();tkAlertCheck()}tkPanel()});
  {const ah=$('#tkalh');if(ah)ah.onchange=()=>{const v=Math.round(+ah.value||0);S.tkAlertH=v>0?Math.min(240,v):0;save();tkAlertCheck()}}
  ['#tkq0','#tkq1'].forEach(q=>{const e=$(q);if(e)e.onchange=()=>{const a=$('#tkq0'),b=$('#tkq1');S.tkQuiet=[Math.max(0,Math.min(23,Math.round(+a.value||0))),Math.max(0,Math.min(23,Math.round(+b.value||0)))];save();tkAlertCheck()}});
  {const at=$('#tkaltest');if(at)at.onclick=()=>tkAlertCheck(true)}
  $$('[data-tkset]').forEach(b=>b.onclick=()=>{const [k,v]=b.dataset.tkset.split('|');S[k]=+v;save();if(k==='tankSnd'||k==='tankMus'){TKSND.stop();if(S.tankSnd!==0)TKSND.wake()}tkPanel()});
  $$('[data-tkr]').forEach(i=>i.onchange=()=>{if(i.dataset.tkr==='tankp'){if(S.tank&&S.tank.fish){const now=Date.now();S.tank.cfg=Object.assign({},tkCfgU(S.tank.cfg),{tankp:Math.max(0,Math.min(1e9,Math.round(+i.value||0))),u:TK_XU});S.tank.cmt=now;S.tank.mt=now;save()}return}T.cfg=Object.assign({},tkCfgU(T.cfg),{[i.dataset.tkr]:Math.max(0,Math.min(1e9,Math.round(+i.value||0))),u:TK_XU});T.cmt=Date.now();T.mt=T.cmt;save();tkInv()});
  {const i=$('#tkslots');if(i)i.onchange=()=>{const T2=S.tank&&S.tank.fish?S.tank:tank();T2.cfg=Object.assign({},T2.cfg,{slots:Math.max(1,Math.min(12,Math.round(+i.value||6)))});T2.cmt=T2.mt=Date.now();save();tkPanel()}}
  {const i=$('#tkshoph');if(i)i.onchange=()=>{const T2=S.tank&&S.tank.fish?S.tank:tank();T2.cfg=Object.assign({},T2.cfg,{shoph:Math.max(1,Math.min(24,Math.round(+i.value||4)))});T2.cmt=T2.mt=Date.now();save();tkPanel()}}
  $$('[data-tkgs]').forEach(b=>b.onclick=()=>{const T2=tank();T2.cfg=Object.assign({},T2.cfg,{gs:+b.dataset.tkgs});tkGsSync();tkPanel()});
  $$('[data-tkh]').forEach(b=>b.onclick=()=>{const T2=tank();const now=Date.now(),nh=+b.dataset.tkh,oh=+tkCfg().hard||1;
    // giữ nguyên độ no hiện tại khi đổi độ khó
    Object.values(T2.fish).forEach(f=>{if(f.del||f.dead)return;const v=Math.max(0,tkFat(f,now)),b=tkBel(f,now);f.fat=v;f.bel=b;f.fa=now;f.mt=now});T2.cfg=Object.assign({},T2.cfg,{hard:nh});T2.cmt=now;T2.mt=now;save();tkPanel()});
}
// bể nhỏ ở trang chính
function tkHomeId(){const h=S.tankHomeId;return h&&tkValid(h)?h:TKCUR}
function tkMiniHTML(){if(S.tankHome===0)return '';return tkWith(tkHomeId(),tkMiniHTML0)}
// đồng xu vẽ rõ: viền vàng đậm, vòng trong, chữ 文 kiểu tiền xu
const TKCOIN='<svg class="tkcoin" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#f5c542" stroke="#b07d12" stroke-width="1.6"/><circle cx="12" cy="12" r="7.2" fill="none" stroke="#c9951f" stroke-width="1.2"/><rect x="9.6" y="9.6" width="4.8" height="4.8" rx=".6" fill="#fff4cc" stroke="#b07d12" stroke-width="1.2"/></svg>';
function tkMiniHTML0(){const T=tank();tkCheckDeaths();tkNoPellets();const now=Date.now();
  const fs=Object.values(T.fish).filter(f=>!f.del);const warn=fs.filter(f=>!f.dead&&(tkFat(f,now)<.35||tkLeft(f)*24<tkAlertHw())),dead=fs.filter(f=>f.dead);
  const nm=f=>f.name||tkFname(f.sp,f.m);
  const wd=tkWater(now);const msg=wd>=.6&&fs.some(f=>!f.dead)?L('Nước bể bẩn rồi, vào thay nước cho cá nhé','The water is dirty, change it'):!T.started&&!fs.length?L('Bấm vào để chọn con cá đầu tiên','Tap to pick your first fish'):dead.length?L(`${dead.map(nm).join(', ')} đã chết, vào vớt ra nhé`,`${dead.map(nm).join(', ')} died`):warn.length?L(`${warn.map(nm).join(', ')} đang đói lắm, cho ăn đi anh`,`${warn.map(nm).join(', ')} is very hungry`):fs.length?L('Cá đang khỏe','All fish are fine'):L('Bể trống','Empty tank');
  return `<button class="card tkmini" id="tkmini"><div class="tkmv" id="tkmv"></div><div class="tkmt"><b>${L('Bể cá','Fish tank')} <small>${esc(tkName(TKCUR))}</small></b><span class="tiny ${dead.length||warn.length||wd>=.6?'warn':''}">${esc(msg)}</span><span class="tkmxu">${TKCOIN}<b>${XU(tkSum(T,'c'))}</b> <small>đ</small></span></div></button>`}
function tkMiniMount(){const v=$('#tkmv');if(!v)return;const hid=tkHomeId();tkWith(hid,()=>tkMount(v,{cid:hid}));const b=$('#tkmini');if(b)b.onclick=()=>{if(hid!==TKCUR&&tkValid(hid))tkSetCur(hid);TKIN=true;TAB='tank';render()}}

/* ---------- key khách ---------- */
const GK_PASS='kotsu-khach-v1';
async function gkKey(){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(GK_PASS));return crypto.subtle.importKey('raw',h,'AES-GCM',false,['encrypt','decrypt'])}
async function gkMake(code,days){const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await gkKey(),new TextEncoder().encode(JSON.stringify({c:code,exp:Date.now()+days*864e5,id:[...crypto.getRandomValues(new Uint8Array(8))].map(x=>x.toString(16).padStart(2,'0')).join('')}))));
  const a=new Uint8Array(12+ct.length);a.set(iv);a.set(ct,12);let bin='';a.forEach(x=>bin+=String.fromCharCode(x));return 'K-'+btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function gkRead(k){k=String(k||'').trim();if(!/^K-/.test(k))return null;try{const b=atob(k.slice(2).replace(/-/g,'+').replace(/_/g,'/'));const a=Uint8Array.from(b,c=>c.charCodeAt(0));
  const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:a.slice(0,12)},await gkKey(),a.slice(12));const o=JSON.parse(new TextDecoder().decode(pt));return o&&o.c&&o.exp?o:null}catch(e){return null}}
const gkLeft=()=>GUEST?Math.max(0,GUEST.exp-Date.now()):0;
const gkLeftTxt=()=>{const h=gkLeft()/36e5;return h>=24?L(`còn ${Math.floor(h/24)} ngày ${Math.floor(h%24)} giờ`,`${Math.floor(h/24)}d ${Math.floor(h%24)}h left`):L(`còn ${Math.max(1,Math.round(h))} giờ`,`${Math.max(1,Math.round(h))}h left`)};
// bản 220: chủ quản lý key đã tạo (S.gkeys đồng bộ giữa các máy của chủ): tắt / bật lại / xóa. Xóa = tắt luôn rồi bỏ khỏi danh sách
let GKNEW=null;const GKON={};let GKONT=0;
// Online: có tín hiệu trong 2,5 phút và chưa báo tắt. Offline: kèm lần cuối mở app
function gkOnTxt(id){const p=GKON[id];if(p===undefined)return '<i class="gkdot"></i>'+L('Đang kiểm tra…','Checking…');if(!p)return '<i class="gkdot off"></i>'+L('Chưa mở lần nào','Never opened');
  const on=p.on&&Date.now()-p.at<150000,ago=Date.now()-p.at,m=Math.round(ago/6e4),h=Math.floor(ago/36e5);
  return on?'<i class="gkdot on"></i><b class="gkonl">'+L('Đang online','Online')+'</b>':'<i class="gkdot off"></i>'+L('Offline · ','Offline · ')+(m<1?L('vừa xong','just now'):m<60?L(m+' phút trước',m+'m ago'):h<24?L(h+' giờ trước',h+'h ago'):new Date(p.at).toLocaleString(L('vi-VN','en-GB'),{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'}))}
async function gkOnPoll(){const box=document.getElementById('gklist');if(!box){clearInterval(GKONT);GKONT=0;return}const now=Date.now();
  const ids=(S.gkeys||[]).filter(x=>x.exp>now&&!x.off).map(x=>x.id);
  await Promise.all(ids.map(async id=>{try{GKON[id]=await SYNC.keyPingGet(id)}catch(e){}}));
  $$('[data-gkon]').forEach(e=>{e.innerHTML=gkOnTxt(e.dataset.gkon)})}
function gkListHTML(){const a=(S.gkeys||[]).slice().sort((x,y)=>y.at-x.at),now=Date.now(),dt=t=>new Date(t).toLocaleString(L('vi-VN','en-GB'),{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'});
  if(!a.length)return '<div id="gklist"></div>';
  return `<div id="gklist" class="gklist"><div class="gklh">${L('Key đã tạo','Your keys')} <span>${a.length}</span></div>`+a.map(x=>{const st=x.off?['off',L('Đã tắt','Off')]:x.exp<=now?['exp',L('Hết hạn','Expired')]:['on',L('Đang mở','Active')];
    const nm=x.name||L('Không tên','No name'),live=x.exp>now;
    return `<div class="gkrow ${st[0]}${x.id===GKNEW?' new':''}"><div class="gkav">${esc((x.name||'?').trim().charAt(0).toUpperCase()||'?')}</div>
      <div class="gkinfo"><div class="gknm"><b>${esc(nm)}</b><span class="gkst ${st[0]}">${st[1]}</span></div>
        <div class="tiny">${live&&!x.off?`<span class="gkon" data-gkon="${x.id}">${gkOnTxt(x.id)}</span> · `:''}${live?L('Hết hạn ','Until ')+dt(x.exp):L('Hết hạn từ ','Ended ')+dt(x.exp)}</div></div>
      <div class="gkact">${live&&!x.off?`<button class="btn sm bee" data-gkcp="${x.id}">${L('Chép link','Copy link')}</button>`:''}${live?`<button class="btn sm line" data-gko="${x.id}">${x.off?L('Bật lại','Turn on'):L('Tắt','Turn off')}</button>`:''}<button class="gkdel" data-gkx="${x.id}" title="${L('Xóa','Delete')}">${L('Xóa','Delete')}</button></div></div>`}).join('')+`</div>`}
function gkListBind(){const box=$('#gklist');if(!box)return;if(!GKONT&&(S.gkeys||[]).length){gkOnPoll();GKONT=setInterval(gkOnPoll,30000)}const find=id=>(S.gkeys||[]).find(x=>x.id===id),re=()=>{box.outerHTML=gkListHTML();gkListBind()};
  box.querySelectorAll('[data-gko]').forEach(b=>b.onclick=async()=>{const x=find(b.dataset.gko);if(!x)return;const off=!x.off;b.disabled=true;
    try{await SYNC.keyOff(x.id,off);x.off=off?1:0;x.mt=Date.now();S.gkeys=S.gkeys.slice();save();toast(off?L('Đã tắt key. Máy bạn sẽ bị khóa trong vòng 5 phút (khi có mạng).','Key turned off.'):L('Đã bật lại key','Key turned on'))}
    catch(e){toast(L('Chưa tắt/bật được','Could not change')+' ('+e.message+')')}re()});
  box.querySelectorAll('[data-gkcp]').forEach(b=>b.onclick=async()=>{const x=find(b.dataset.gkcp);if(!x)return;try{await navigator.clipboard.writeText(location.origin+location.pathname+'#k='+x.k);toast(L('Đã chép link','Copied'))}catch(e){toast(L('Không chép được','Copy failed'))}});
  box.querySelectorAll('[data-gkx]').forEach(b=>b.onclick=async()=>{const x=find(b.dataset.gkx);if(!x)return;
    if(!confirm(L(`Xóa key "${x.name||'không tên'}"? Key sẽ bị tắt luôn, bạn không vào được nữa.`,'Delete this key? It stops working.')))return;b.disabled=true;
    if(x.exp>Date.now()&&!x.off){try{await SYNC.keyOff(x.id,true)}catch(e){b.disabled=false;return toast(L('Chưa xóa được vì chưa tắt được key','Could not turn the key off')+' ('+e.message+')')}}
    S.gkeys=(S.gkeys||[]).filter(y=>y.id!==x.id);save();toast(L('Đã xóa key','Key deleted'));re()})}
function gkOut(){localStorage.removeItem('kotsu-guest');location.hash='';location.reload()}
/* ---------- lock ---------- */
function lockScreen(err){
  shell(`${header()}<div class="card center" style="margin-top:24px">${dog('big','','wave')}
  <p style="font-size:22px;font-weight:800;margin:0 0 4px">${L('Chào anh','Welcome')}</p><p class="muted small" style="margin:0 0 16px">${L('Nhập mã để mở bộ đề. Mỗi máy chỉ cần nhập một lần.','Enter your code to unlock the tests. Once per device.')}</p>
  <input class="field" id="code" placeholder="${L('Mã của anh','Your code')}" autocomplete="off" autocapitalize="off" spellcheck="false">
  ${err?`<p class="small" style="color:var(--ng)">${esc(err)}</p>`:''}
  <button class="btn bee" id="open" style="width:100%;margin-top:14px">${L('Mở','Open')}</button></div>`,{tabs:false});
  const go=async()=>{const c=$('#code').value.trim();if(!c)return;$('#open').disabled=true;$('#open').textContent=L('Đang mở…','Opening…');
    if(/^K-/.test(c)){const g=await gkRead(c);if(!g)return lockScreen(L('Key không đúng.','This key is not valid.'));if(g.exp<=Date.now())return lockScreen(L('Key này đã hết hạn.','This key has expired.'));
      try{await loadContent(g.c)}catch(e){return lockScreen(L('Chưa tải được đề, thử lại sau.','Could not load the tests.'))}ls.set('kotsu-guest',{k:c,exp:g.exp,id:g.id||''});history.replaceState(null,'',location.pathname+location.search);location.reload();return}
    if(GUEST){localStorage.removeItem('kotsu-guest');window.LSRAW.set('kotsu-code',JSON.stringify(c));location.reload();return}
    try{DATA=await loadContent(c);ls.set('kotsu-code',c);indexData();await openBundle(c);render();SYNC.start(c)}catch(e){lockScreen(L('Mã không đúng, hoặc chưa tải được đề.','Wrong code, or the tests could not be loaded.'))}};
  $('#open').onclick=go;$('#code').onkeydown=e=>{if(e.key==='Enter')go()};
  {const m=location.hash.match(/[#&]k=(K-[\w-]+)/);if(m&&!err){$('#code').value=m[1];go()}}
}

/* ---------- đề thi ---------- */
function examInfo(e){const H=S.exams[e.id]||[];const n=e.qs.length,d=e.qs.filter(q=>S.ans[q.id]).length;
  const parts=e.parts.map(p=>{const h=H.filter(x=>x.name===p.name);const best=h.length?h.map(x=>({c:hScore(x),n:hN(x)})).reduce((m,x)=>x.c/x.n>m.c/m.n?x:m):null;return {p,best}});
  return {n,d,parts,started:parts.some(x=>x.best)||d>0,done:parts.every(x=>x.best)}}
const PSHORT={'moji':['Từ vựng','Vocabulary'],'bunpou+dokkai':['Ngữ pháp · Đọc','Grammar · Reading'],'choukai':['Nghe','Listening']};
function ring(pct,size=54){const r=(size-8)/2,c=2*Math.PI*r;return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size/2}" cy="${size/2}" r="${r}" class="rb"/><circle cx="${size/2}" cy="${size/2}" r="${r}" class="rf" stroke-dasharray="${c}" stroke-dashoffset="${c*(1-pct)}"/><text x="50%" y="50%" dy=".35em" text-anchor="middle">${Math.round(pct*100)}%</text></svg>`}
let EXD=null; // đề đang mở (null = danh sách đề)
function examList(){
  if(VQV)return vqScreen();
  const exs=examsSorted();
  if(EXD&&exs.find(e=>e.id===EXD))return examDetail(exs.find(e=>e.id===EXD));
  const info=new Map(exs.map(e=>[e,examInfo(e)]));
  let next=exs.find(e=>!info.get(e).done)||exs[0];const ni=info.get(next);let np=ni.parts.find(x=>!x.best)||ni.parts[0];
  {const lv=Object.entries(S.exRun||{}).filter(([,r])=>r&&runDone(r)).sort((a,b)=>(b[1].mt||0)-(a[1].mt||0));
   for(const [k] of lv){const i=k.indexOf('|'),e=exs.find(x=>x.id===k.slice(0,i));const pp=e&&e.parts.find(x=>x.name===k.slice(i+1));if(pp){next=e;np={p:pp};break}}}
  const nrun=partRun(next,np.p),ndn=runDone(nrun);
  const doneN=exs.filter(e=>info.get(e).done).length,startedN=exs.filter(e=>info.get(e).started).length;
  const years={};exs.forEach(e=>{const y=(e.short||'').split('/')[1]||'—';(years[y]=years[y]||[]).push(e)});
  const card=e=>{const I_=info.get(e),[m]=(e.short||'').split('/');const pct=I_.n?I_.d/I_.n:0;
    return `<button class="excard m${m}" data-exo="${esc(e.id)}">
      <div class="exc-top"><div><small>${L('Tháng','Month')}</small><b>${esc(m)}</b></div>${ring(pct)}</div>
      <div class="exc-parts">${I_.parts.map(({p,best})=>{const v=best?best.c/best.n:0;return `<div class="exc-p"><span>${esc(LL(PSHORT[p.key])||partName(p))}</span><i class="mb"><i class="${best?(v>=1?'perf':v>=.6?'ok':'ng'):''}" style="width:${best?v*100:0}%"></i></i><b class="${best&&best.c===best.n?'perf':''}">${best?`${best.c}/${best.n}`:'—'}</b></div>`}).join('')}</div>
    </button>`};
  shell(`${header()}
  <div class="exhero">
    <div class="exh-l">
      <button class="exh-k" id="exday">${daysLeft()===null?L('Đặt ngày thi để đếm ngược','Set your exam date'):`${L('Còn','')} <b>${daysLeft()}</b> ${L('ngày tới kỳ thi','days to')} ${esc(examName())}`} <span class="edit">✎</span></button>
      <div class="exh-t">${ndn?L('Đang làm dở','In progress'):L('Nên làm tiếp','Up next')}: ${L('đề','test')} ${esc(exShort(next))}</div>
      <div class="exh-s">${L('Phần','Section')} ${esc(partName(np.p))} · ${ndn?`${L('đang làm dở','in progress')} ${ndn}/`:''}${partQs(next,np.p).length} ${L('câu','Qs')}</div>
      <div class="row wrapbtn" style="margin-top:14px"><button class="btn bee" id="exgo">${ndn?L('Làm tiếp','Continue'):L('Làm phần này','Start this section')}</button><button class="btn line" id="exopen">${L('Xem cả đề','Open test')}</button></div>
    </div>
    <div class="exh-r">
      <div class="exh-st"><b>${doneN}<small>/${exs.length}</small></b><span>${L('đề đã làm đủ 3 phần','tests fully done')}</span></div>
      <div class="exh-st"><b>${startedN}</b><span>${L('đề đã bắt đầu','tests started')}</span></div>
    </div>
  </div>
  <button class="card vqentry" id="vqopen"><div class="grow"><div style="font-weight:800;font-size:17px">${L('Từ chờ soạn','Words to make cards')}</div><div class="tiny">${L('Từ sai hoặc bôi đen trong đề, chưa có trong deck','Missed words not yet in your deck')} ${esc(vqDeckName())}</div></div><b class="vqn">${vqList().length}</b><span class="tiny">›</span></button>
  <div class="exyears">${Object.keys(years).sort((a,b)=>b.localeCompare(a)).map(y=>`<section class="exyear"><h3>${esc(y)}</h3><div class="exgrid">${years[y].map(card).join('')}</div></section>`).join('')}</div>
  <section class="exyear"><h3>${L('Luyện theo phần','Practice by section')} <small>${L('trộn câu từ mọi đề','mixed from all tests')}</small></h3>
  <div class="secgrid">${Object.keys(SEC).map(k=>{const qs=allBy(k);const t=qs.filter(q=>S.ans[q.id]).length;return `<button class="sec" data-prac="${k}"><div style="font-weight:800">${secName(k)}</div><div class="tiny" style="margin-top:6px">${t}/${qs.length} ${L('câu đã làm','done')}</div></button>`}).join('')}</div></section>
  `);
  $$('[data-exo]').forEach(b=>b.onclick=()=>{EXD=b.dataset.exo;S.exSel=EXD;save();examList()});
  $$('[data-prac]').forEach(b=>b.onclick=()=>startPractice(b.dataset.prac));
  $('#exgo').onclick=()=>startPart(next,np.p,false);
  $('#exopen').onclick=()=>{EXD=next.id;examList()};
  $('#exday').onclick=()=>examDayDialog(examList);
  if($('#vqopen'))$('#vqopen').onclick=()=>{VQV=1;vqScreen()};
}
function examDetail(ex){
  const all=S.exams[ex.id]||[];const dt=t=>new Date(t).toLocaleString(L('vi-VN','en-GB'),{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const pill=(h)=>{const n=hN(h),sc=hScore(h),fixed=h.fx&&h.fx.length&&sc!==h.c;return `<span class="hsc ${sc===n?'perf':sc/n>=.6?'ok':'ng'}">${fixed?`<em class="hfrom">${h.c} →</em>`:''}${sc}<small>/${n}</small></span>`};
  shell(`${header()}
  <button class="btn line sm exback" id="exback">‹ ${L('Tất cả đề','All tests')}</button>
  <div class="card exdh"><div class="exdh-t">${esc(examTitle(ex))}</div>${ex.note?`<div class="tiny">${esc(ex.note)}</div>`:''}</div>
  ${jlptCard(ex)}
  <div class="exparts">${ex.parts.map((p,i)=>{const qs=partQs(ex,p);const r=partRun(ex,p);const dn=runDone(r);
    const hs=all.map((h,hi)=>[h,hi]).filter(([h])=>h.name===p.name).reverse();const last=hs.length?hs[0][0]:null;
    const best=hs.length?Math.max(...hs.map(([h])=>hScore(h)/hN(h))):0;const perf=hs.some(([h])=>h.ids&&!hWrong(h).length);
    const lw=last&&last.ids?hWrong(last):[];const lr=last&&last.ids?fixRun(ex,last):null,ld=runDone(lr);
    return `<section class="card expart ${perf?'perf':''}">
     <div class="exp-h">${ring(best)}<div class="grow"><div class="exp-t">${partName(p)}</div><div class="tiny">${qs.length} ${L('câu','questions')} · ${hs.length?L(`${hs.length} lần làm`,`${hs.length} attempts`):L('chưa làm','not started')}</div></div>${perf?`<span class="exp-star" title="${L('Đã đạt điểm tuyệt đối','Perfect score reached')}">${L('Tuyệt đối','Perfect')}</span>`:''}</div>
     ${r&&dn?`<div class="exp-run"><div class="tiny">${L('Đang làm dở','In progress')} ${dn}/${qs.length}</div><div class="fxbar"><i style="width:${dn/qs.length*100}%"></i></div></div>`:''}
     ${last&&last.ids&&!(r&&dn)?(lw.length?`<div class="exp-fix"><div class="grow"><b>${L('Lần gần nhất','Last attempt')} ${pill(last)}</b><div class="tiny">${ld?L(`Đang cải thiện dở ${ld}/${lr.ids.length} câu`,`Improving ${ld}/${lr.ids.length}`):L(`Còn ${lw.length} câu sai, làm lại riêng các câu đó để lên ${hN(last)}/${hN(last)}`,`${lw.length} wrong left, redo them for a perfect score`)}</div></div><button class="btn bee" data-fix="${all.indexOf(last)}">${ld?L('Cải thiện tiếp','Keep improving'):L('Cải thiện','Improve')} (${lw.length})</button></div>`
       :`<div class="exp-fix done"><div class="grow"><b>${L('Lần gần nhất','Last attempt')} ${pill(last)}</b><div class="tiny">${L('Đúng hết. Làm lại cả phần khi muốn ôn.','All correct. Redo the section any time to review.')}</div></div></div>`):''}
     <div class="row wrapbtn exp-act">${r&&dn?`<button class="btn bee" data-pc="${i}">${L('Làm tiếp','Continue')} (${dn}/${qs.length})</button><button class="btn line" data-pn="${i}">${L('Làm mới từ đầu','Start over')}</button>`
      :`<button class="btn ${last&&lw.length?'line':'bee'}" data-pn="${i}">${hs.length?L('Làm lại cả phần','Redo section'):L('Bắt đầu','Start')}</button>`}</div>
     ${hs.length?`<details class="exhist" ${hs.length<=3?'open':''}><summary>${L('Lịch sử','History')} <small>${hs.length}</small></summary><div class="exh-list">${hs.slice(0,12).map(([h,hi])=>{const w=hWrong(h);return `<div class="exh-row"><button class="exh-open" data-hist="${hi}"><span class="grow"><span class="exh-d">${dt(h.at)}</span><span class="tiny">${h.m==='prac'?'':L('thi thật · ','timed · ')}${h.fx&&h.fx.length?L(`cải thiện ${h.fx.length} lần`,`improved ${h.fx.length}×`):L('lần đầu','first try')}</span></span>${pill(h)}</button>${h.ids&&w.length&&h!==last?`<button class="btn line sm" data-fix="${hi}">${L('Cải thiện','Improve')} (${w.length})</button>`:''}</div>`}).join('')}</div></details>`:''}
    </section>`}).join('')}</div>
  `);
  $('#exback').onclick=()=>{EXD=null;examList()};
  $$('[data-pc]').forEach(b=>b.onclick=()=>startPart(ex,ex.parts[+b.dataset.pc],false));
  $$('[data-pn]').forEach(b=>b.onclick=()=>{const p=ex.parts[+b.dataset.pn];const dn=runDone(partRun(ex,p));
    if(dn&&!confirm(L(`Bỏ ${dn} câu đang làm dở và làm lại từ đầu?`,`Discard ${dn} answered questions and start over?`)))return;startPart(ex,p,true)});
  $$('[data-hist]').forEach(b=>b.onclick=()=>histResult(ex,all[+b.dataset.hist]));
  $$('[data-fix]').forEach(b=>b.onclick=e=>{e.stopPropagation();startFix(ex,all[+b.dataset.fix])});
}

/* ---------- phiên làm bài ---------- */
// bản 172: bỏ thi thật. Luyện từng câu theo phần đề, bài dở lưu trong S.exRun[đề|phần] để vào lại làm tiếp
const runKey=(ex,part)=>ex.id+'|'+part.name;
function partRun(ex,part){const r=(S.exRun||{})[runKey(ex,part)];return r&&Array.isArray(r.ids)?r:null}
const runDone=r=>r?r.ids.filter(id=>r.shown&&r.shown[id]).length:0;
function startPart(ex,part,fresh){S.exRun=S.exRun||{};const k=runKey(ex,part);const qs=partQs(ex,part);let r=fresh?null:partRun(ex,part);
  if(!r||r.ids.length!==qs.length||r.ids.some((id,i)=>id!==qs[i].id))r={ids:qs.map(q=>q.id),picks:{},shown:{},i:0,t0:Date.now()};
  r.mt=Date.now();S.exRun=Object.assign({},S.exRun,{[k]:r});save();
  SS={kind:'practice',run:k,title:partName(part),ex,part,qs,i:Math.max(0,Math.min(r.i||0,qs.length-1)),picks:Object.assign({},r.picks),shown:Object.assign({},r.shown),t0:r.t0,qt:Date.now()};render()}
function runSave(){if(!SS||!SS.run||!S.exRun||!S.exRun[SS.run])return;
  S.exRun=Object.assign({},S.exRun,{[SS.run]:Object.assign({},S.exRun[SS.run],{picks:Object.assign({},SS.picks),shown:Object.assign({},SS.shown),i:SS.i,mt:Date.now()})});save()}
function startExam(ex,part){startPart(ex,part,false)}
// bản 181: cải thiện một lần làm. h.p = đáp án lần đầu (giữ nguyên), h.fp = đáp án sau các lần cải thiện, h.fx = [{at,c,n}] từng lần cải thiện
const hPick=h=>h.fp||h.p||[];
const hOkAt=(h,k)=>{const id=h.ids[k],q=QI[id]&&QI[id].q;return !q||hPick(h)[k]===q.a};
function hWrong(h){return h&&h.ids?h.ids.filter((id,k)=>QI[id]&&!hOkAt(h,k)):[]}
const hScore=h=>h.ids?h.ids.length-hWrong(h).length:h.c;
// bản 254: điểm theo cách chấm JLPT N3. Ba phần mỗi phần 0–60: Kiến thức ngôn ngữ (chữ, từ, ngữ pháp), Đọc hiểu, Nghe hiểu.
// Đậu khi tổng ≥ 95/180 và phần nào cũng ≥ 19. JLPT không công bố điểm từng câu và quy đổi theo cả kỳ thi,
// nên ở đây dùng bảng điểm câu hay được dân luyện thi ước lượng, rồi quy về thang 60.
const JLPT_W={moji:1,bunpou:1,dokkai4:3,dokkai5:4,dokkai6:4,dokkai7:4,choukai1:2,choukai2:2,choukai3:3,choukai4:2,choukai5:1};
const JLPT_SEC=[['lang',['Kiến thức ngôn ngữ','Language knowledge'],'言語知識'],['read',['Đọc hiểu','Reading'],'読解'],['listen',['Nghe hiểu','Listening'],'聴解']];
const JLPT_PASS={tot:95,min:19,max:180};
const jlptSec=q=>q.sec==='moji'||q.sec==='bunpou'?'lang':q.sec==='dokkai'?'read':q.sec==='choukai'?'listen':'';
const jlptW=q=>JLPT_W[q.sec+q.m]||JLPT_W[q.sec]||1;
// qs + đáp án (theo id) → {lang:{g,p,n}, …}; g điểm thô đạt, p điểm thô tối đa của những câu có trong đây
function jlptRaw(items){const o={};items.forEach(([q,ok])=>{const k=jlptSec(q);if(!k)return;const w=jlptW(q),x=o[k]=o[k]||{g:0,p:0,n:0};x.p+=w;x.n++;if(ok)x.g+=w});return o}
const jlptScaled=x=>x&&x.p?Math.round(60*x.g/x.p):null;
// điểm cả đề: lấy lần làm gần nhất của từng phần, đáp án lần đầu (chưa tính cải thiện) cho giống đi thi
function jlptExam(ex){const all=S.exams[ex.id]||[];const items=[],have={};
  ex.parts.forEach(p=>{const h=all.filter(x=>x.name===p.name&&x.ids).slice(-1)[0];if(!h)return;h.ids.forEach((id,k)=>{const q=QI[id]&&QI[id].q;if(!q)return;items.push([q,(h.p||[])[k]===q.a]);have[jlptSec(q)]=1})});
  const need={};ex.qs.forEach(q=>{const k=jlptSec(q);if(k)need[k]=(need[k]||0)+1});
  const raw=jlptRaw(items);const sec=JLPT_SEC.filter(([k])=>need[k]).map(([k,n,j])=>({k,n,j,sc:jlptScaled(raw[k]),full:raw[k]&&raw[k].n>=need[k]}));
  const done=sec.length&&sec.every(x=>x.full);const tot=sec.reduce((a,x)=>a+(x.sc||0),0);
  return {sec,done,tot,items,pass:done&&tot>=JLPT_PASS.tot&&sec.every(x=>x.sc>=JLPT_PASS.min)}}
function jlptCard(ex){const J=jlptExam(ex);if(!J.sec.some(x=>x.sc!=null))return '';
  const row=x=>`<div class="jl-r ${x.sc!=null&&x.sc<JLPT_PASS.min?'low':''}"><span class="grow">${LL(x.n)} <small class="jp">${x.j}</small>${x.sc!=null&&!x.full?`<small class="muted"> · ${L('chưa đủ câu','partial')}</small>`:''}</span><b>${x.sc==null?'–':x.sc}<small>/60</small></b></div>`;
  const st=!J.done?L(`Làm đủ cả ${J.sec.length} phần để biết đậu hay rớt`,`Finish every section to see pass or fail`):J.pass?L('Đậu','Pass'):L('Chưa đậu','Fail');
  const why=J.done&&!J.pass?(J.sec.some(x=>x.sc<JLPT_PASS.min)?L(`Có phần dưới ${JLPT_PASS.min} điểm (điểm liệt)`,`A section is under ${JLPT_PASS.min}`):L(`Tổng dưới ${JLPT_PASS.tot}`,`Total under ${JLPT_PASS.tot}`)):'';
  return `<section class="card jlcard ${J.done?(J.pass?'pass':'fail'):''}"><div class="jl-h"><div class="grow"><b>${L('Điểm JLPT ước tính','Estimated JLPT score')}</b><div class="tiny">${L(`Lần làm gần nhất của từng phần. Đậu khi tổng từ ${JLPT_PASS.tot}/${JLPT_PASS.max} và phần nào cũng từ ${JLPT_PASS.min}/60.`,`Latest attempt of each section. Pass: ${JLPT_PASS.tot}/${JLPT_PASS.max} total and ${JLPT_PASS.min}/60 in every section.`)}</div></div><div class="jl-tot"><b>${J.tot}</b><small>/${JLPT_PASS.max}</small><span>${st}</span></div></div>${J.sec.map(x=>row(x)).join('')}${why?`<div class="tiny jl-why">${why}</div>`:''}</section>`}
const hN=h=>h.ids?h.ids.length:h.n;
const fixKey=(ex,h)=>ex.id+'|'+h.name+'|fix'+h.at;
function fixRun(ex,h){const r=(S.exRun||{})[fixKey(ex,h)];return r&&Array.isArray(r.ids)?r:null}
function startFix(ex,h){const wr=hWrong(h);if(!wr.length)return;const part=ex.parts.find(p=>p.name===h.name)||{name:h.name,key:''};const k=fixKey(ex,h);S.exRun=S.exRun||{};
  let r=fixRun(ex,h);if(!r||r.ids.join()!==wr.join())r={ids:wr,picks:{},shown:{},i:0,t0:Date.now()};r.mt=Date.now();S.exRun=Object.assign({},S.exRun,{[k]:r});save();
  SS={kind:'practice',run:k,fix:h.at,title:partName(part)+' · '+L('Cải thiện','Improve'),ex,part,qs:wr.map(id=>QI[id].q),i:Math.max(0,Math.min(r.i||0,wr.length-1)),picks:Object.assign({},r.picks),shown:Object.assign({},r.shown),t0:r.t0,qt:Date.now()};render()}
function startPractice(sec,n=10){
  const score=q=>{const lo=lastOk(q.id);return lo===null?0:lo===0?1:2};
  const pick=shuffle(allBy(sec)).sort((a,b)=>score(a)-score(b)).slice(0,n);
  pick.sort((a,b)=>(a.p||'').localeCompare(b.p||'')||a.no-b.no);
  SS={kind:'practice',title:secName(sec),qs:pick,i:0,picks:{},shown:{},t0:Date.now(),qt:Date.now()};render();
}
function startReview(){const ids=shuffle(dueIds());if(!ids.length){toast(L('Chưa có câu nào đến hạn','Nothing due yet'));return}
  SS={kind:'review',title:L('Ôn câu sai','Missed questions'),qs:ids.map(id=>QI[id].q),i:0,picks:{},shown:{},t0:Date.now(),qt:Date.now()};render()}
let TIMER=null;
function passageHTML(ex,q){
  const p=ex.passages[q.p];if(!p)return '';
  let t=esc(p.text).replace(/【(.+?)】/g,'<mark>$1</mark>');
  if(q.sec==='bunpou'){const n=q.q.replace(/[［］]/g,'');t=t.replace(new RegExp('［'+n+'］'),'<mark>［'+n+'］</mark>')}
  return `${p.title?`<span class="pt">${esc(p.title)}</span>`:''}${p.intro?`<span class="muted">${esc(p.intro)}</span>\n\n`:''}${t}`;
}
function renderSession(){
  clearInterval(TIMER);
  const q=SS.qs[SS.i], ex=QI[q.id].ex, exam=SS.kind==='exam';
  const pick=SS.picks[q.id], shown=SS.shown[q.id];
  const hasP=q.p&&ex.passages[q.p];
  const hideStem=q.sec==='choukai'&&!shown&&(exam||q.m>=3);
  const qimg=q.img&&ex.imgs&&ex.imgs[q.img]?`<img class="qimg" src="${ex.imgs[q.img]}" alt="">`:'';
  const stem=qimg+(hideStem?`<div class="stem muted" style="font-size:15px">${L('Nghe để biết câu hỏi','Listen for the question')}</div>`:`<div class="stem">${rich(q.q)}</div>`);
  const opts=q.o.map((o,k)=>{
    let cls='opt';
    if(shown){if(k===q.a)cls+=' right';else if(k===pick)cls+=' wrong';else cls+=' dim'}
    else if(k===pick)cls+=' sel';
    const label=q.hideOpts&&!shown?`<span class="tiny">${L('(nghe lựa chọn trong audio)','(options are in the audio)')}</span>`:(q.sec+q.m==='moji5'?ulWord(o,q.q):esc(o));
    let ex2='';
    if(shown){const why=k===q.a?q.why:(q.w&&q.w[k]);if(why)ex2=`<div class="ex">${k===q.a?`<b>${L('Đúng.','Correct.')}</b> `:''}${esc(why)}</div>`}
    return `<div role="button" tabindex="0" class="${cls}" data-k="${k}" ${shown?'disabled aria-disabled="true"':''}><div class="l"><span class="n">${k+1}</span><span>${label}</span></div><div class="hint">${exam?L('Chạm lần nữa để chọn','Tap again to choose'):L('Chạm lần nữa để chốt','Tap again to confirm')}</div>${ex2}${shown&&!exam&&SS.kind!=='view'&&k===q.a?`<div class="hint2">${L('Chạm bất kỳ đâu hoặc bấm phím bất kỳ để sang câu tiếp','Tap anywhere or press any key for the next question')}</div>`:''}</div>`}).join('');
  let after='';
  if(shown){
    const ok=pick===q.a;
    after=`${q.script?`<details ${ok?'':'open'}><summary>${L('Lời thoại','Script')}</summary><div class="script">${esc(q.script)}</div></details>`:''}
     <div class="tiny" style="margin-top:10px">${esc(typeName(q))}${q.tag?' · '+esc(q.tag):''}</div>`;
  }
  const last=SS.i===SS.qs.length-1;
  let nav='';
  if(exam)nav=`<div class="navq"><button class="btn line" id="prev" ${SS.i?'':'disabled'}>${L('Câu trước','Previous')}</button>${last?`<button class="btn bee" id="submit">${L('Nộp bài','Submit')}</button>`:`<button class="btn bee" id="next">${L('Câu sau','Next')}</button>`}</div>
    <details><summary>${L('Phiếu trả lời','Answer sheet')}</summary><div class="sheet">${SS.qs.map((x,k)=>`<button data-go="${k}" class="${SS.picks[x.id]!=null?'done':''} ${k===SS.i?'cur':''}">${k+1}</button>`).join('')}</div></details>`;
  else if(SS.kind==='view'){const wr=SS.qs.map((x,k)=>SS.picks[x.id]!==x.a?k:-1).filter(k=>k>=0),nw=wr.find(k=>k>SS.i);const b=[];
    if(SS.i)b.push(`<button class="btn line" id="prev">${L('Câu trước','Previous')}</button>`);
    if(!last)b.push(`<button class="btn line" id="next">${L('Câu sau','Next')}</button>`);
    if(nw!=null)b.push(`<button class="btn bee" id="nextw">${L('Câu sai','Wrong')} ${nw+1}</button>`);else b.push(`<button class="btn bee" id="vback">${L('Về kết quả','Back to results')}</button>`);
    nav=`<div class="navq">${b.join('')}</div>
    <details class="sheetd" open><summary>${L('Phiếu trả lời','Answer sheet')} · ${SS.qs.length-wr.length}/${SS.qs.length} ${L('đúng','correct')}</summary><div class="sheet">${SS.qs.map((x,k)=>`<button data-go="${k}" class="${SS.picks[x.id]===x.a?'ok':'ng'} ${k===SS.i?'cur':''}">${k+1}</button>`).join('')}</div></details>`}
  else{const allDone=SS.qs.every(x=>SS.shown[x.id]);const b=[];
    if(SS.i)b.push(`<button class="btn line" id="prev">${L('Câu trước','Previous')}</button>`);
    if(!last)b.push(`<button class="btn ${shown&&!allDone?'bee':'line'}" id="next">${shown?L('Câu tiếp','Next'):L('Bỏ qua','Skip')}</button>`);
    else if(!allDone)b.push(`<button class="btn ${shown?'bee':'line'}" id="tofirst">${L('Tới câu chưa làm','Next unanswered')}</button>`);
    if(allDone)b.push(`<button class="btn bee" id="fin">${L('Xem kết quả','See results')}</button>`);
    const dn=SS.qs.filter(x=>SS.shown[x.id]).length;
    nav=`<div class="navq">${b.join('')}</div>
    <details class="sheetd" ${S.sheetOpen?'open':''}><summary>${L('Phiếu trả lời','Answer sheet')} · ${dn}/${SS.qs.length} ${L('câu đã làm','done')}</summary><div class="sheet">${SS.qs.map((x,k)=>{const sh=SS.shown[x.id];const c=sh?(SS.picks[x.id]===x.a?'ok':'ng'):SS.picks[x.id]!=null?'done':'';return `<button data-go="${k}" class="${c} ${k===SS.i?'cur':''}">${k+1}</button>`}).join('')}</div></details>`}
  const autoGo=shown&&SS.justChecked&&!exam&&SS.kind!=='view'&&pick===q.a;
  const verdict=shown?`<div class="verdict ${pick===q.a?'ok':'ng'} ${autoGo?'auto':''}">${pick===q.a?I.ok+' '+L('Chính xác','Correct')+(autoGo?`<span class="vfx" aria-hidden="true">${'<i></i>'.repeat(10)}</span>`:''):(pick==null?L('Chưa chọn','No answer'):L('Chưa đúng','Wrong'))+' · '+L('đáp án ','answer ')+(q.a+1)}</div>`:'';
  const qpane=`${q.audio?audioHTML(q):''}<div class="qmeta"><span class="pill src">${esc(srcLabel(q,ex))}</span><span class="pill">${esc(typeName(q))}</span></div>${stem}${verdict}<div class="opts">${opts}</div>${after}${nav}`;
  const bar=exam?`<div class="tbar" id="tbar"><i id="tfill"></i></div>`:'';
  full(`<div class="sbar"><button class="iconbtn" id="quit" aria-label="Quit">${SS.kind==='view'?I.back:I.x}</button><div class="ttl">${esc(SS.title)}</div>${sizeBtnHTML('exSize')}<span class="pill" id="qn">${SS.i+1}/${SS.qs.length}</span></div>
   ${bar}<div class="pbar"><i style="width:${(SS.i+1)/SS.qs.length*100}%"></i></div>
   ${hasP?`<div class="split"><div class="pane-p" id="pp" style="--ph:${SS.ph||42}%;--pw:${S.exPw||50}%">${passageHTML(ex,q)}</div><div class="grip" id="grip"><i></i></div><div class="pane-q" id="pq">${qpane}</div></div>`
         :`<div class="split"><div class="pane-q" id="pq">${qpane}</div></div>`}`);
  bindAudio(q);
  if(q.audio&&!shown&&exam&&SS.autoplayed!==q.id){SS.autoplayed=q.id;setTimeout(()=>playSeg(q,true),300)}
  // kéo thanh chia đôi
  const grip=$('#grip');if(grip){const pp=$('#pp'),sp=document.querySelector('.split');
    grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);const r=sp.getBoundingClientRect();
      const row=getComputedStyle(sp).flexDirection==='row';
      grip.onpointermove=m=>{if(row){const v=Math.min(75,Math.max(25,(m.clientX-r.left)/r.width*100));S.exPw=Math.round(v);pp.style.setProperty('--pw',v+'%');return}
        const v=Math.min(78,Math.max(15,(m.clientY-r.top)/r.height*100));SS.ph=Math.round(v);pp.style.setProperty('--ph',v+'%')};
      grip.onpointerup=()=>{grip.onpointermove=null;if(row)save()}}}
  {const se=$('.sess');if(se)se.classList.add('exsess')}bindSizeBtn(null,'exSize');
  if(SS.kind==='view')$('#quit').onclick=()=>{const b=SS.back;SS=null;resultScreen(b)};
  else $('#quit').onclick=()=>{if(SS.run){runSave();SS=null;stopAudio();render();toast(L('Đã lưu chỗ đang làm, lần sau vào làm tiếp','Saved, continue next time'));return}if(exam&&!confirm(L('Thoát bài thi? Các câu đã chọn sẽ không được chấm.','Quit the test? Your answers will not be scored.')))return;SS=null;clearInterval(TIMER);render()};
  // chạm một lần để chọn, chạm lại để chốt
  $$('.opt').forEach(b=>b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click()}});
  const goNext=()=>{if(SS.kind==='view')return;const k=SS.qs.findIndex((x,j)=>j>SS.i&&!SS.shown[x.id]),k2=k>=0?k:SS.qs.findIndex(x=>!SS.shown[x.id]);
    if(k2<0||k2===SS.i){if(SS.qs.every(x=>SS.shown[x.id]))finish();return}SS.i=k2;SS.qt=Date.now();runSave();renderSession();window.scrollTo(0,0)};
  SS.goNext=goNext;
  $$('.opt').forEach(b=>b.onclick=()=>{if(shown){const sl=window.getSelection();if(sl&&!sl.isCollapsed)return;if(!exam)goNext();return}const sl=window.getSelection();if(sl&&!sl.isCollapsed&&b.contains(sl.anchorNode))return;const k=+b.dataset.k;
    if(SS.picks[q.id]===k&&b.classList.contains('sel')){
      if(exam){if(!last){SS.i++;SS.qt=Date.now();renderSession()}else{b.classList.remove('sel');toast(L('Đã chọn. Bấm Nộp bài khi xong.','Chosen. Tap Submit when done.'))}}
      else check(q);
      return}
    SS.picks[q.id]=k;$$('.opt').forEach(o=>o.classList.toggle('sel',+o.dataset.k===k));
    const d=document.querySelector(`[data-go="${SS.i}"]`);if(d)d.classList.add('done')});
  const nx=$('#next');if(nx)nx.onclick=()=>{if(!exam&&last){if(SS.kind==='view')return;return finish()}SS.i++;SS.qt=Date.now();runSave();renderSession()};
  const pv=$('#prev');if(pv)pv.onclick=()=>{SS.i--;SS.qt=Date.now();runSave();renderSession()};
  const tf=$('#tofirst');if(tf)tf.onclick=()=>{const k=SS.qs.findIndex(x=>!SS.shown[x.id]);if(k>=0){SS.i=k;SS.qt=Date.now();runSave();renderSession()}};
  const fn=$('#fin');if(fn)fn.onclick=()=>finish();
  const nwb=$('#nextw');if(nwb)nwb.onclick=()=>{const k=SS.qs.findIndex((x,k)=>k>SS.i&&SS.picks[x.id]!==x.a);if(k>=0){SS.i=k;renderSession();window.scrollTo(0,0)}};
  const vb=$('#vback');if(vb)vb.onclick=()=>$('#quit').click();
  const sd=document.querySelector('.sheetd');if(sd&&SS.kind!=='view')sd.ontoggle=()=>{S.sheetOpen=sd.open?1:0;save()};
  const gs=$('#guess');if(gs)gs.onclick=()=>{rate(q.id,1);const a=S.ans[q.id];if(a)a[a.length-1].g=1;save();toast(L('Đã cho vào ôn lại','Added to review'));gs.remove()};
  const sb=$('#submit');if(sb)sb.onclick=()=>{const left=SS.qs.filter(x=>SS.picks[x.id]==null).length;if(left&&!confirm(L(`Còn ${left} câu chưa chọn. Nộp bài?`,`${left} unanswered. Submit?`)))return;finish()};
  $$('[data-go]').forEach(b=>b.onclick=()=>{SS.i=+b.dataset.go;SS.qt=Date.now();runSave();renderSession()});
  if(exam){let showNum=false;const tb=$('#tbar');
    const tick=()=>{const left=(SS.deadline-Date.now())/1000;const f=$('#tfill');if(f)f.style.width=Math.max(0,left/SS.total*100)+'%';if(tb)tb.classList.toggle('warn',left<300);
      const qn=$('#qn');if(qn)qn.textContent=showNum?fmtTime(left):`${SS.i+1}/${SS.qs.length}`;
      if(left<=0){clearInterval(TIMER);toast(L('Hết giờ','Time is up'));finish()}};
    if(tb)tb.onclick=()=>{showNum=!showNum;tick()};
    tick();TIMER=setInterval(tick,1000)}
  clearTimeout(SS.auto);
  if(shown&&SS.justChecked&&!exam&&SS.kind!=='view'&&pick===q.a&&S.exAuto!==0){const i0=SS.i,s0=SS;
    const st=document.querySelector('#exstay');if(st)st.onclick=e=>{e.stopPropagation();clearTimeout(SS.auto);const v=st.parentNode;v.classList.remove('auto');v.classList.add('stay');v.querySelectorAll('.vgo,.vstay').forEach(x=>x.style.display='none')}}
  if(SS.anyOff){SS.anyOff();SS.anyOff=null}
  const anyGo=shown&&!exam&&SS.kind!=='view';SS.anyGo=anyGo;
  if(anyGo){const s0=SS,i0=SS.i;const h=e=>{if(SS!==s0||SS.i!==i0)return;if(e.target.closest('button,a,summary,details,audio,input,select,textarea,.grip,.sbar,.aud,.sheet,.opt'))return;const sl=window.getSelection();if(sl&&!sl.isCollapsed)return;goNext()};
    const t0=setTimeout(()=>document.addEventListener('click',h),250);SS.anyOff=()=>{clearTimeout(t0);document.removeEventListener('click',h)}}
  SS.key=e=>{const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;const os=[...$$('.opt')];
    if(anyGo&&!e.repeat&&!['Shift','Control','Alt','Meta','ArrowLeft','Tab','CapsLock'].includes(e.key)&&!e.ctrlKey&&!e.metaKey){e.preventDefault();goNext();return}
    if(/^[1-9]$/.test(e.key)){const b=os[+e.key-1];if(b){e.preventDefault();b.click()}return}
    if(e.key==='Enter'&&!(t&&t.classList&&t.classList.contains('opt'))){e.preventDefault();if(shown){if(!exam)goNext()}else{const b=document.querySelector('.opt.sel');if(b)b.click();else{const n=$('#next');if(n)n.click()}}return}
    if((e.key==='ArrowUp'||e.key==='ArrowDown')&&!shown&&os.length){e.preventDefault();const c=os.findIndex(o=>o.classList.contains('sel'));const k=c<0?(e.key==='ArrowUp'?os.length-1:0):Math.max(0,Math.min(os.length-1,c+(e.key==='ArrowUp'?-1:1)));
      if(k!==c){SS.picks[q.id]=k;os.forEach(o=>o.classList.toggle('sel',+o.dataset.k===k));os[k].scrollIntoView({block:'nearest',behavior:'smooth'});const d=document.querySelector(`[data-go="${SS.i}"]`);if(d)d.classList.add('done')}return}
    if((e.key===' ')&&!(t&&t.classList&&t.classList.contains('opt'))){const a=$('#aubtn');if(a){e.preventDefault();a.click()}return}
    if(e.key==='ArrowRight'){const n=$('#next')||$('#nextw');if(n){e.preventDefault();n.click()}}else if(e.key==='ArrowLeft'){const n=$('#prev');if(n){e.preventDefault();n.click()}}};
  if(shown&&SS.justChecked){SS.justChecked=0;const v=document.querySelector('.verdict');if(v)v.scrollIntoView({behavior:'smooth',block:'start'})}
}
function check(q){
  const pick=SS.picks[q.id];SS.shown[q.id]=1;SS.justChecked=1;stopAudio();
  const ok=pick===q.a;SFX.play(ok?'exok':'exng');record(q,ok,SS.kind,Date.now()-SS.qt);
  if(SS.kind==='review')rate(q.id,ok?3:1);else if(!ok)rate(q.id,1);else if(S.cards[q.id])rate(q.id,3);
  save();runSave();renderSession();
}

/* ---------- từ sai trong đề → danh sách chờ soạn thẻ (deck riêng, thẻ tạm ẩn) ---------- */
const vqDeckName=()=>(S.vqDeck||'Vocabulary').trim()||'Vocabulary';
// bản 187: các deck dùng để kiểm tra từ bôi đen (kể cả deck con). Mặc định chỉ deck Vocabulary
const vqDecks=()=>Array.isArray(S.vqDecks)&&S.vqDecks.length?S.vqDecks:[vqDeckName()];
const vqDecksTxt=()=>vqDecks().join(', ');
const JPRE=/[぀-ヿ㐀-鿿豈-﫿]/, KANJI=/[㐀-鿿豈-﫿々]/;
const hira=t=>String(t||'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
const vqNorm=t=>String(t||'').replace(/[～〜~\s　]/g,'').replace(/[（(].*?[）)]/g,'');
const isKana=t=>/^[぀-ヿー・]+$/.test(t);
// cách đọc của từ đang hỏi: lấy từ đáp án / chữ gạch chân / lời giải
function vqReading(q){const w=vqNorm(q.tag);if(isKana(w))return w;
  if(q.type==='漢字読み'&&q.o&&isKana(vqNorm(q.o[q.a])))return vqNorm(q.o[q.a]);
  if(q.type==='表記'){const u=String(q.q||'').match(/<u>(.*?)<\/u>/);if(u&&isKana(vqNorm(stripHtml(u[1]))))return vqNorm(stripHtml(u[1]))}
  const toks=String(q.why||'').match(/[぀-ゟー]{2,}/g)||[];return toks.find(t=>!w.includes(t))||''}
function vqMeaning(q){return stripHtml(q.why||'').trim()}
// chỉ mục deck Vocabulary: mặt trước và cách đọc (dòng đầu mặt sau)
async function vqIndex(){const [decks,cards]=await Promise.all([ANKI.all('decks'),ANKI.all('cards')]);
  const dn={};decks.forEach(d=>dn[d.id]=d.name);const VS=vqDecks();
  const front=new Map(),read={};
  cards.forEach(c=>{const n=dn[c.deck]||'';if(!VS.some(V=>n===V||n.startsWith(V+'::')))return;
    const [f,b]=fieldsOf(c);const fw=vqNorm(stripHtml(f));front.set(fw,c);const r0=stripHtml(String(b||'').split(/<br\s*\/?>/i)[0]);
    r0.split(/\s*[\/／、]\s*/).forEach(r=>{r=hira(vqNorm(r));if(r&&isKana(r))(read[r]=read[r]||[]).push(fw)})});
  return {decks,cards,front,read,dn}}
// từ đã có trong Vocabulary chưa: trả về danh sách thẻ trùng
function vqHas(ix,w,r){w=vqNorm(w);if(!w)return [];if(ix.front.has(w))return [w];
  if(isKana(w))return ix.read[hira(w)]||[];
  if(r){const ks=[...w].filter(ch=>KANJI.test(ch));return (ix.read[hira(r)]||[]).filter(f=>ks.some(k=>f.includes(k)))}return []}
// bản 253: biến thể chính tả (思いつく ~ 思い付く): cùng ít nhất một chữ kanji, và phần kana đầu/đuôi của từ mới khớp cách đọc thẻ cũ.
// Chỉ dùng để CẢNH BÁO khi thêm tay (vẫn cho "Vẫn thêm"), không dùng để tự dọn danh sách chờ.
function vqHasLoose(ix,w){w=vqNorm(w);if(!w||isKana(w))return [];const ks=[...w].filter(ch=>KANJI.test(ch));if(!ks.length)return [];const out=new Set();
  for(const r in ix.read){if(!vqLoose(r,w))continue;ix.read[r].forEach(f=>{if(f!==w&&!isKana(f)&&ks.some(k=>f.includes(k)))out.add(f)})}return [...out]}
// danh sách chờ nằm trong S.vq (đồng bộ cùng cài đặt), hiện ở tab Luyện đề
const vqList=()=>(S.vq=Array.isArray(S.vq)?S.vq:[]);
// từ đã nằm trong Từ chờ soạn chưa: cùng chữ, hoặc cùng cách đọc (chữ kana / cùng kanji)
function vqInList(w,r){return vqInListAll(w,r)[0]||null}
// tìm cách đọc của từ kanji: thẻ nào (mọi deck) có mặt trước đúng từ này, rồi tới câu trong đề có từ này
function vqFindR(w,ix){w=vqNorm(w);if(!w||isKana(w))return w||'';
  if(ix&&ix.cards)for(const c of ix.cards){const [f,b]=fieldsOf(c);if(vqNorm(stripHtml(f))!==w)continue;const r=vqNorm(stripHtml(String(b||'').split(/<br\s*\/?>/i)[0]).split(/\s*[\/／、]\s*/)[0]);if(r&&isKana(r))return r}
  try{for(const id in QI||{}){const q=QI[id].q;if(q&&vqNorm(q.tag)===w){const r=vqReading(q);if(r&&isKana(r))return vqNorm(r)}}}catch(e){}
  return ''}
// không có cách đọc: so phần kana đầu/đuôi của từ kanji (怖がる ~ こわがる). Có thể nhầm, nên bảng vẫn cho "Vẫn thêm"
function vqLoose(k,w){k=hira(vqNorm(k));const m=vqNorm(w).match(/^([぀-ヿー]*)(.*?)([぀-ヿー]*)$/);if(!m||!m[2]||!k)return false;
  const pre=hira(m[1]),suf=hira(m[3]),n=[...m[2]].filter(ch=>KANJI.test(ch)).length;if(!n||!(pre.length+suf.length))return false;
  const L=k.length-pre.length-suf.length;return k.startsWith(pre)&&k.endsWith(suf)&&L>=n&&L<=n*3}
function vqInListAll(w,r){w=vqNorm(w);if(!w)return [];const hw=isKana(w)?hira(w):'',hr=r?hira(vqNorm(r)):'';const ks=[...w].filter(ch=>KANJI.test(ch));
  return vqList().filter(x=>{const xw=vqNorm(x.w);if(xw===w)return true;const xr=x.r?hira(vqNorm(x.r)):(isKana(xw)?hira(xw):'');
    if(hw&&(xr===hw||(isKana(xw)&&hira(xw)===hw)))return true;
    if(hr&&xr===hr&&(!ks.length||ks.some(k=>xw.includes(k))))return true;
    if(hw&&!xr&&!isKana(xw)&&vqLoose(hw,xw))return true;if(!hw&&!hr&&isKana(xw)&&vqLoose(xw,w))return true;return false})}
function vqPush(w,r,m,ctx,src){vqList().push({w,r:r||'',m:m||'',ctx:ctx||'',src:src||'',at:Date.now()});(S.vqSeen=S.vqSeen||{})[w]=1}
// bản 162–165 để từ chờ trong deck "Từ chờ soạn": chuyển sang danh sách rồi bỏ deck đó
async function vqMigrate(ix){const n=S.vqHold||'Từ chờ soạn';const d=ix.decks.find(x=>x.name===n);if(!d)return false;
  const cs=ix.cards.filter(c=>c.deck===d.id);const have=new Set(vqList().map(x=>x.w));
  cs.sort((a,b)=>createdAt(a)-createdAt(b)).forEach(c=>{const [f,b]=fieldsOf(c);const w=vqNorm(stripHtml(f));if(!w||have.has(w))return;const parts=String(b||'').split(/<br\s*\/?>\s*<br\s*\/?>/i).map(x=>stripHtml(x).trim());
    const r=isKana(vqNorm(parts[0]||''))?vqNorm(parts[0]):'';const rest=r?parts.slice(1):parts;const ctxI=rest.findIndex(x=>/^(Câu|Sentence): /.test(x));
    const ctx=ctxI>=0?rest[ctxI].replace(/^(Câu|Sentence): /,''):'';vqPush(w,r,rest.filter((x,i)=>i!==ctxI).join(' '),ctx,'');have.add(w)});
  await ANKI.delDeck(d.id);delete S.vqHold;ST=null;save();return true}
// quét mọi câu 文字・語彙 đang sai (lần làm gần nhất sai) → thêm từ chưa có trong Vocabulary vào danh sách chờ
let vqBusy=false;
async function vqScan(){if(vqBusy)return null;vqBusy=true;try{
  const ix=await vqIndex();await vqMigrate(ix);if(!ix.front.size)return null;const seen=S.vqSeen=S.vqSeen||{};
  // dọn: từ chờ đã có thẻ trong Vocabulary thì bỏ khỏi danh sách
  const before=vqList().length;S.vq=vqList().filter(x=>!vqHas(ix,x.w,x.r).length);
  const have=new Set(S.vq.map(x=>x.w));const add=[];
  for(const [id,a] of Object.entries(S.ans)){const x=QI[id];if(!x||x.q.sec!=='moji'||!a.length)continue;const q=x.q;const l=a[a.length-1];if(l.ok&&!l.g)continue;
    const w=vqNorm(q.tag);if(!w||!JPRE.test(w)||seen[w]||have.has(w))continue;const r=vqReading(q);if(vqInList(w,r)){seen[w]=1;continue}
    if(vqHas(ix,w,r).length){seen[w]=1;continue}
    vqPush(w,r,vqMeaning(q),q.type==='用法'?'':stripHtml(q.q),id);have.add(w);add.push(w)}
  if(add.length||S.vq.length!==before)save();return add.length?{n:add.length,words:add}:null}
  catch(e){console.warn('vq',e);return null}finally{vqBusy=false}}
// bản 191: rời bài đang luyện để xem thẻ / Từ chờ soạn thì có nút nổi quay lại đúng câu đó
let SSRET=null;
function retPill(){let b=document.getElementById('ssret');const want=SSRET&&!SS&&!AK&&!FV&&!document.querySelector('.veil');
  if(!want){if(b)b.remove();return}
  if(!b){b=document.createElement('button');b.id='ssret';b.className='ssret';document.body.appendChild(b);
    b.onclick=()=>{if(!SSRET)return;SS=SSRET;SSRET=null;b.remove();SS.qt=Date.now();render();window.scrollTo(0,0)}}
  const t=`‹ ${L('Quay lại câu','Back to question')} ${SSRET.i+1}/${SSRET.qs.length} · ${SSRET.title}`;if(b.textContent!==t)b.textContent=t}
setInterval(retPill,600);
function vqToast(r){if(!r)return;const d=document.createElement('div');d.className='toast vqt';
  d.innerHTML=`<span>${esc(L(`Đã thêm ${r.n} từ sai vào Từ chờ soạn`,`Added ${r.n} missed words to the waiting list`))}</span><button class="btn sm">${L('Xem','View')}</button>`;
  d.querySelector('button').onclick=()=>{d.remove();SS=null;TAB='exam';EXD=null;VQV=1;render()};
  document.body.appendChild(d);setTimeout(()=>d.remove(),8000)}
// màn danh sách từ chờ soạn (tab Luyện đề)
let VQV=0,VQHI=null;
function vqScreen(){const list=vqList().slice().reverse();
  shell(`${header()}
  <button class="btn line sm exback" id="vqback">‹ ${L('Luyện đề','Tests')}</button>
  <div class="card"><div class="row" style="flex-wrap:wrap;gap:10px"><div class="grow"><div style="font-size:21px;font-weight:800">${L('Từ chờ soạn','Words to make cards')} <span class="tiny">${list.length}</span></div>
    <div class="tiny" style="margin-top:4px">${L(`Từ anh làm sai hoặc bôi đen trong đề mà deck ${esc(vqDecksTxt())} chưa có. Gửi danh sách cho Claude soạn thẻ, dán vào deck xong thì từ tự rời khỏi đây.`,`Missed or highlighted words not yet in ${esc(vqDecksTxt())}.`)}</div></div>
    ${list.length?`<button class="btn bee" id="vqcopy">${L('Sao chép danh sách','Copy list')}</button>`:''}</div></div>
  <div class="card vqdk" id="vqdk"></div>
  <div class="card">${list.length?list.map(x=>`<div class="list-item vqi ${VQHI===x.w?'vqhi':''}" data-vqw="${esc(x.w)}"><div class="grow"><div class="jp" style="font-size:19px;font-weight:800">${esc(x.w)}${x.r&&x.r!==x.w?` <span class="tiny jp">${esc(x.r)}</span>`:''}</div>
     ${x.m?`<div class="tiny">${esc(x.m)}</div>`:''}${x.ctx?`<div class="tiny jp" style="opacity:.8">${esc(x.ctx)}</div>`:''}</div><button class="iconbtn sm" data-vqx="${esc(x.w)}" aria-label="${L('Bỏ','Remove')}">${I.x}</button></div>`).join('')
    :`<div class="empty">${dog('','','read')}${L('Chưa có từ nào. Làm đề xong, từ sai chưa có trong deck sẽ nằm ở đây.','Nothing yet.')}</div>`}</div>`);
  $('#vqback').onclick=()=>{VQV=0;examList()};
  if(VQHI){const el=document.querySelector('.vqi.vqhi');if(el)setTimeout(()=>el.scrollIntoView({block:'center',behavior:'smooth'}),80);VQHI=null}
  vqDeckPick();
  $$('[data-vqx]').forEach(b=>b.onclick=()=>{const w=b.dataset.vqx;S.vq=vqList().filter(x=>x.w!==w);(S.vqSeen=S.vqSeen||{})[w]=1;save();vqScreen()});
  const cp=$('#vqcopy');if(cp)cp.onclick=async()=>{const txt=`#deck:${vqDeckName()}\n`+vqList().map(x=>[x.w,x.r,x.m,x.ctx].filter(Boolean).join(' | ')).join('\n');
    try{await navigator.clipboard.writeText(txt);toast(L(`Đã chép ${vqList().length} từ`,`Copied ${vqList().length} words`))}catch(e){const t=document.createElement('textarea');t.value=txt;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove();toast(L('Đã chép','Copied'))}}}
// chọn deck để kiểm tra từ bôi đen (deck gốc, gồm cả deck con)
async function vqDeckPick(){const box=$('#vqdk');if(!box)return;const decks=await ANKI.all('decks').catch(()=>[]);
  const roots=[...new Set(decks.map(d=>String(d.name||'').split('::')[0]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const all=[...new Set([...vqDecks(),...roots])];
  const draw=()=>{const on=vqDecks();box.innerHTML=`<div style="font-weight:800">${L('Bôi đen thì kiểm tra trong deck','Check highlighted words in')}</div>
    <div class="tiny" style="margin:2px 0 10px">${L('Từ đã có trong các deck được chọn (kể cả deck con) sẽ không vào Từ chờ soạn. Danh sách chờ luôn được kiểm tra.','Words already in the chosen decks (and subdecks) are not added. The waiting list is always checked.')}</div>
    <div class="row" style="flex-wrap:wrap;gap:8px">${all.map(n=>`<button class="chip vqdc ${on.includes(n)?'on':''}" data-vqd="${esc(n)}">${on.includes(n)?'✓ ':''}${esc(n)}${roots.includes(n)?'':` <span class="tiny">(${L('không thấy','missing')})</span>`}</button>`).join('')}</div>`;
    box.querySelectorAll('[data-vqd]').forEach(b=>b.onclick=()=>{const n=b.dataset.vqd;let on=vqDecks().slice();if(on.includes(n)){if(on.length===1){toast(L('Cần chọn ít nhất một deck','Pick at least one deck'));return}on=on.filter(x=>x!==n)}else on.push(n);
      S.vqDecks=on;save();vqScreen()})};
  draw()}
// bôi đen chữ trong đề → thêm vào danh sách chờ
let vqBtn=null;
function vqSelInit(){document.addEventListener('selectionchange',()=>{clearTimeout(vqSelInit.t);vqSelInit.t=setTimeout(vqSelShow,250)})}
function vqSelShow(){const sel=window.getSelection();const t=sel&&!sel.isCollapsed?vqNorm(sel.toString()):'';
  const node=sel&&sel.anchorNode&&(sel.anchorNode.nodeType===1?sel.anchorNode:sel.anchorNode.parentElement);
  const okPlace=node&&!node.closest('input,textarea,[contenteditable],.vqpop')&&(SS||document.querySelector('.rvmark'));
  if(!t||t.length>20||!JPRE.test(t)||!okPlace){if(vqBtn){vqBtn.remove();vqBtn=null}return}
  const rc=sel.getRangeAt(0).getBoundingClientRect();if(!vqBtn){vqBtn=document.createElement('div');vqBtn.className='vqbtn vqbar';document.body.appendChild(vqBtn)}
  vqBtn.innerHTML=`<button class="btn sm" data-vqa="add">＋ ${L('Thêm từ','Add word')}</button><button class="btn sm line" data-vqa="br">${I.search}${L('Duyệt','Browse')}</button>`;
  vqBtn.style.top=Math.min(innerHeight-50,rc.bottom+8)+'px';vqBtn.style.left=Math.max(8,Math.min(innerWidth-230,rc.left))+'px';
  const ctx=(node.closest('.stem,.opt,p,li,div')||node).textContent.trim().slice(0,140);
  vqBtn.onpointerdown=e=>e.preventDefault();vqBtn.onclick=e=>{const b=e.target.closest('[data-vqa]');if(!b)return;vqBtn.remove();vqBtn=null;if(b.dataset.vqa==='br')vqBrowse(t);else vqManual(t,ctx)}}
// mở Duyệt thẻ tìm chữ đang bôi, giữ chỗ làm bài để quay lại đúng câu
// chữ chính ở mặt trước: thẻ ngữ pháp lấy phần mẫu (.gc-p), thẻ thường lấy dòng đầu
function brKey(c){const f=String(fieldsOf(c)[0]||'');const m=f.match(/class="gc-p"[^>]*>([\s\S]*?)<\/div>/);return stripHtml(m?m[1]:f.split(/<br\s*\/?>/i)[0]).trim()}
function vqBrowse(w){w=vqNorm(w);if(!w)return;if(SS&&SS.kind!=='view'){if(SS.run)runSave();else if(!confirm(L('Anh đang làm bài dở. Rời bài? Các câu đã chọn sẽ không được chấm.','You are in the middle of a test. Leave it? Your answers will not be scored.')))return}
  try{const sl=window.getSelection();if(sl)sl.removeAllRanges()}catch(e){}
  if(SS){SSRET=SS;SS=null;clearInterval(TIMER);stopAudio()}VQV=0;TAB='browse';BR.q=w;BR.rel=w;BR.deck='';BR.st='';BR.tag='';BR.sel=null;BR.pick=null;BR.one=1;render();window.scrollTo(0,0)}
async function vqManual(w,ctx){const ix=await vqIndex();const r=isKana(w)?w:vqFindR(w,ix);
  const doAdd=async()=>{vqPush(w,r,'',ctx,'');save();toast(L(`Đã thêm "${w}" vào Từ chờ soạn`,`Added "${w}"`))};
  const leave=()=>{const mid=SS&&SS.kind!=='view';if(!mid)return true;if(SS.run){runSave();return true}
    return confirm(L('Anh đang làm bài dở. Rời bài? Các câu đã chọn sẽ không được chấm.','You are in the middle of a test. Leave it? Your answers will not be scored.'))};
  // đã có trong Từ chờ soạn: cùng kiểu bảng như khi trùng deck, bấm từ để mở Từ chờ soạn
  {const lh=vqInListAll(w,r);if(lh.length){const same=lh.some(x=>vqNorm(x.w)===vqNorm(w));
    const v=document.createElement('div');v.className='vqpop';
    v.innerHTML=`<div class="card"><b>${esc(same?L(`"${w}" đã có trong Từ chờ soạn`,`"${w}" is already waiting`):L(`Từ chờ soạn đã có từ giống "${w}":`,`The waiting list has words like "${w}":`))}</b>
     <div class="tiny" style="margin-top:4px">${L('Bấm vào từ để xem trong Từ chờ soạn.','Tap a word to see it in the waiting list.')}</div>
     <div class="row" style="flex-wrap:wrap;gap:8px;margin:12px 0">${lh.map((x,i)=>`<button class="chip jp vqhit" data-h="${i}">${esc(x.w)}${x.r&&x.r!==x.w?` <span class="tiny">${esc(x.r)}</span>`:''} ›</button>`).join('')}</div>
     <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn line" data-x="0">${L('Thôi','Cancel')}</button>${same?'':`<button class="btn" data-x="1">${L('Vẫn thêm vào Từ chờ soạn','Add anyway')}</button>`}</div></div>`;
    document.body.appendChild(v);
    v.onclick=e=>{const h=e.target.closest('[data-h]');
      if(h){const x=lh[+h.dataset.h];if(!leave())return;v.remove();if(SS){SSRET=SS;SS=null;clearInterval(TIMER);stopAudio()}TAB='exam';EXD=null;VQV=1;VQHI=x.w;render();return}
      const b=e.target.closest('[data-x]');if(e.target===v||b){v.remove();if(b&&b.dataset.x==='1')doAdd()}};
    return}}
  let hit=vqHas(ix,w,r);if(!hit.length)hit=vqHasLoose(ix,w);
  if(!hit.length)return doAdd();
  // đã có trong deck: chặn lại, cho xem thẻ đó trong Duyệt thẻ hoặc vẫn thêm
  const same=hit.length===1&&hit[0]===vqNorm(w);
  const c0=ix.front.get(hit[0]),c0n=c0&&ix.dn[c0.deck]?ix.dn[c0.deck]:vqDecksTxt();
  const v=document.createElement('div');v.className='vqpop';
  v.innerHTML=`<div class="card"><b>${esc(same?L(`"${w}" đã có trong deck ${c0n}`,`"${w}" is already in ${c0n}`):L(`Deck ${vqDecksTxt()} đã có từ giống "${w}":`,`${vqDeckName()} has words like "${w}":`))}</b>
   <div class="tiny" style="margin-top:4px">${L('Bấm vào từ để xem thẻ trong Duyệt thẻ.','Tap a word to see its card in Browse.')}</div>
   <div class="row" style="flex-wrap:wrap;gap:8px;margin:12px 0">${hit.map((f,i)=>`<button class="chip jp vqhit" data-h="${i}">${esc(f)} ›</button>`).join('')}</div>
   <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn line" data-x="0">${L('Thôi','Cancel')}</button><button class="btn" data-x="1">${L('Vẫn thêm vào Từ chờ soạn','Add anyway')}</button></div></div>`;
  document.body.appendChild(v);
  v.onclick=e=>{const h=e.target.closest('[data-h]');
    if(h){const f=hit[+h.dataset.h];const c=ix.front.get(f);
      if(!leave())return;
      v.remove();if(SS){SSRET=SS;SS=null;clearInterval(TIMER);stopAudio()}VQV=0;TAB='browse';BR.q=`deck:"${c&&ix.dn[c.deck]?ix.dn[c.deck].split('::')[0]:vqDeckName()}" ${f}`;BR.st='';BR.tag='';BR.sel=c?c.id:null;render();return}
    const b=e.target.closest('[data-x]');if(e.target===v||b){v.remove();if(b&&b.dataset.x==='1')doAdd()}}}

function finish(){
  clearInterval(TIMER);stopAudio();const s=SS;
  if(s.kind==='exam'){
    s.qs.forEach(q=>{const ok=s.picks[q.id]===q.a;record(q,ok,'exam',0);if(!ok)rate(q.id,1);else if(S.cards[q.id])rate(q.id,3)});
    const c=s.qs.filter(q=>s.picks[q.id]===q.a).length;
    (S.exams[s.ex.id]=S.exams[s.ex.id]||[]).push({at:Date.now(),name:s.part.name,c,n:s.qs.length,secs:Math.round((Date.now()-s.t0)/1000),ids:s.qs.map(q=>q.id),p:s.qs.map(q=>s.picks[q.id]!=null?s.picks[q.id]:-1)});save();
  }
  if(s.run&&s.fix){const now=Date.now();const A=(S.exams[s.ex.id]||[]).slice();const h=A.find(x=>x.at===s.fix);
    if(h&&h.ids){const before=hScore(h),P=hPick(h).slice();let got=0;s.qs.forEach(q=>{const k=h.ids.indexOf(q.id);if(k>=0&&s.picks[q.id]===q.a){P[k]=q.a;got++}});
      h.fp=P;h.fx=(h.fx||[]).concat([{at:now,c:got,n:s.qs.length}]);S.exams=Object.assign({},S.exams,{[s.ex.id]:A});s.fixInfo={before,after:hScore(h),n:hN(h),got,tried:s.qs.length,at:h.at}}
    const o=Object.assign({},S.exRun);delete o[s.run];S.exRun=o;save();s.t1=now;s.noTime=1;s.qs.forEach(q=>s.shown[q.id]=1);SS=null;resultScreen(s);
    if(s.qs.some(q=>q.sec==='moji'))vqScan().then(vqToast);return}
  if(s.run){const c=s.qs.filter(q=>s.picks[q.id]===q.a).length;const now=Date.now();
    (S.exams[s.ex.id]=S.exams[s.ex.id]||[]).push({at:now,name:s.part.name,c,n:s.qs.length,m:'prac',ids:s.qs.map(q=>q.id),p:s.qs.map(q=>s.picks[q.id]!=null?s.picks[q.id]:-1)});
    const o=Object.assign({},S.exRun);delete o[s.run];S.exRun=o;save();s.t1=now;s.noTime=1}
  s.qs.forEach(q=>s.shown[q.id]=1);SS=null;resultScreen(s);
  if(s.qs.some(q=>q.sec==='moji'))vqScan().then(vqToast);
}
// lần làm cũ: lần nào lưu đáp án (từ bản 160) thì hiện đủ; lần trước đó chỉ biết đúng hay sai từng câu, lấy từ S.ans
function histResult(ex,h){const part=ex.parts.find(p=>p.name===h.name)||{name:h.name,key:''};let qs,picks={};
  if(h.ids){qs=h.ids.map(id=>QI[id]&&QI[id].q).filter(Boolean);h.ids.forEach((id,k)=>{const v=(h.p||[])[k];if(v!=null&&v>=0)picks[id]=v})}
  else{qs=part.key?partQs(ex,part):[];qs.forEach(q=>{const a=(S.ans[q.id]||[]).find(x=>x.m==='exam'&&Math.abs(x.t-h.at)<15000);if(a)picks[q.id]=a.ok?q.a:-2})}
  if(!qs.length){toast(L('Lần làm này không còn dữ liệu từng câu','No per-question data for this attempt'));return}
  const s={kind:'exam',title:partName(part),ex,qs,i:0,picks,shown:{},t0:h.at-(h.secs||0)*1000,t1:h.at,part,old:!h.ids,noTime:h.m==='prac'};qs.forEach(q=>s.shown[q.id]=1);resultScreen(s)}
function resAttempt(s){const at=s.fixInfo?s.fixInfo.at:s.t1;return s.ex&&at?(S.exams[s.ex.id]||[]).find(x=>x.at===at&&x.ids):null}
function resFixHTML(s){const H=resAttempt(s);if(!H)return '';const wr=hWrong(H),n=hN(H),sc=hScore(H),F=s.fixInfo;
  const top=F?`<div class="fxsum"><span>${L('Cải thiện','Improved')}</span><b>+${F.got}</b><small>${L(`đúng thêm ${F.got}/${F.tried} câu`,`${F.got} of ${F.tried} fixed`)}</small><div class="fxsc"><s>${F.before}/${n}</s> → <b>${F.after}/${n}</b></div></div>`:'';
  if(!wr.length)return `<div class="card fxperf">${top}<div class="fxp-b"><span class="fxp-i">★</span><div><b>${L('Điểm tuyệt đối','Perfect score')} ${sc}/${n}</b><div class="tiny">${H.fx&&H.fx.length?L(`Lần đầu ${H.c}/${H.n}, đã sửa hết câu sai sau ${H.fx.length} lần cải thiện`,`First try ${H.c}/${H.n}, all fixed in ${H.fx.length} rounds`):L('Đúng hết ngay lần đầu','All correct on the first try')}</div></div></div></div>`;
  return `<div class="card fxcta">${top}<div class="fxc-b"><div class="grow"><b>${L(`Còn ${wr.length} câu sai`,`${wr.length} still wrong`)}</b><div class="tiny">${L(`Làm lại riêng các câu này để lên ${n}/${n}`,`Redo just these to reach ${n}/${n}`)}</div></div><button class="btn bee" id="exfix">${L('Cải thiện','Improve')} (${wr.length})</button></div><div class="fxbar"><i style="width:${sc/n*100}%"></i></div></div>`}
function resultScreen(s){
  const c=s.qs.filter(q=>s.picks[q.id]===q.a).length, n=s.qs.length;
  const byM={};s.qs.forEach(q=>{const k=typeName(q);const o=byM[k]=byM[k]||{c:0,n:0};o.n++;if(s.picks[q.id]===q.a)o.c++});
  shell(`<div class="top"><button class="iconbtn" id="back" aria-label="Back">${I.back}</button><div class="tiny">${esc(s.title)}</div><span style="width:40px"></span></div>
   <div class="card center"><div class="big" style="font-size:46px">${c}<span class="muted" style="font-size:22px"> / ${n}</span></div><div class="muted small">${Math.round(c/n*100)}%${s.noTime?'':' · '+fmtTime(((s.t1||Date.now())-s.t0)/1000)}${s.t1?' · '+new Date(s.t1).toLocaleString(L('vi-VN','en-GB')):''}</div></div>
   ${(()=>{const raw=jlptRaw(s.qs.map(q=>[q,s.picks[q.id]===q.a]));const xs=JLPT_SEC.filter(([k])=>raw[k]);if(!xs.length)return '';
     return `<div class="card jlres">${xs.map(([k,n,j])=>{const v=jlptScaled(raw[k]);return `<div class="jl-r ${v<JLPT_PASS.min?'low':''}"><span class="grow">${LL(n)} <small class="jp">${j}</small></span><b>${v}<small>/60</small></b></div>`}).join('')}<div class="tiny">${L(`Quy theo cách chấm JLPT, chỉ tính các câu trong lần làm này. Dưới ${JLPT_PASS.min} là điểm liệt. Tổng điểm cả đề xem ở trang đề.`,`Scaled like the JLPT from this attempt only. Under ${JLPT_PASS.min} fails the section.`)}</div></div>`})()}
   ${resFixHTML(s)}
   <div class="h">${L('Theo dạng câu','By question type')}</div><div class="card">${Object.entries(byM).map(([k,o])=>`<div class="list-item"><div class="grow" style="font-size:15px">${esc(k)}</div><div class="meter ${o.c/o.n<.6?'low':''}" style="max-width:110px"><i style="width:${o.c/o.n*100}%"></i></div><b style="min-width:44px;text-align:right">${o.c}/${o.n}</b></div>`).join('')}</div>
   <div class="h">${L('Xem lại từng câu','Review each question')}</div><div class="card">${s.qs.map((q,k)=>{const ok=s.picks[q.id]===q.a;return `<div class="list-item" data-rv="${k}" style="cursor:pointer"><span class="rvmark ${ok?'ok':'ng'}">${ok?'○':'×'}</span><div class="grow jp" style="font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(plain(q.q))}<div class="tiny" style="font-family:inherit">${esc(srcLabel(q,QI[q.id].ex))}</div></div><span class="tiny">${s.picks[q.id]!=null&&s.picks[q.id]>=0?s.picks[q.id]+1:'–'} → ${q.a+1}</span></div>`}).join('')}</div>`,{tabs:false});
  $('#back').onclick=()=>{if(s.t1&&s.ex){examDetail(s.ex);return}TAB='home';render()};
  {const b=$('#exfix');if(b)b.onclick=()=>{const H=resAttempt(s);if(H)startFix(s.ex,H)}}
  if(s.sy)requestAnimationFrame(()=>window.scrollTo(0,s.sy));
  $$('[data-rv]').forEach(b=>b.onclick=()=>{s.sy=window.scrollY;SS=Object.assign({},s,{kind:'view',i:+b.dataset.rv,back:s});renderSession()});
}

/* ---------- bộ thẻ (giống Anki) ---------- */
let ST=null; // {decks, cards}
async function ankiState(force){if(!window.ANKI)return {decks:[],cards:[]};if(ST&&!force)return ST;const [decks,cards]=await Promise.all([ANKI.all('decks'),ANKI.all('cards')]);ST={decks,cards};return ST}
const dropState=()=>{ST=null};
function dayHour(){const h=+S.dayHour;return Number.isInteger(h)&&h>=0&&h<24?h:4}
function dayEnd(){const d=new Date();const e=new Date(d);e.setHours(dayHour(),0,0,0);if(e<=d)e.setDate(e.getDate()+1);return e.getTime()}
const dayKey=()=>new Date(dayEnd()-864e5).toDateString();
function tkShopSlot(){const h=Math.max(1,Math.min(24,+tkShopCfg().shoph||24)),g=Math.max(1,Math.round(24/h)),len=864e5/g,st=dayEnd()-864e5,i=Math.min(g-1,Math.floor((Date.now()-st)/len));return {key:g<=1?dayKey():dayKey()+' @'+i,end:st+(i+1)*len,g}}
const tkSoldT=k=>{k=String(k).replace(/ #\d+$/,'');const m=/^(.*) @(\d+)$/.exec(k);return (Date.parse(m?m[1]:k)||0)+(m?+m[2]*6e4:0)};
function isDue(c,now,de){if(c.card.state===0)return false;const t=new Date(c.card.due).getTime();return c.card.state===2?t<=de:t<=now+20*60000}

/* ---- cài đặt (preset) giống Anki ---- */
const PDEF={name:'Default',newDay:9999,revDay:9999,learn:[1,10],relearn:[10],gradIvl:1,minLapse:1,leechN:8,leechAct:'tag',
  newOrder:'added',revOrder:'due',mix:'before',buryNew:false,buryRev:false,showTimer:false,capSec:60,autoQ:6,autoA:4,autoAct:'again',ret:0.9,maxIvl:36500,w:''};
function presets(){let p=ls.get('kotsu-presets',null);if(!p||!p['1']){p=Object.assign({'1':Object.assign({},PDEF)},p||{});ls.set('kotsu-presets',p)}return p}
function savePresets(p){ls.set('kotsu-presets',p)}
function presetOf(d){const p=presets();return Object.assign({},PDEF,p[(d&&d.cfgId)||'1']||p['1'])}
function daily(){const k=dayKey();if(!S.daily||S.daily.day!==k)S.daily={day:k,n:0,ms:0,again:0,dbt:0,nw:{},rv:{}};return S.daily}
// bản 87: số đếm trong ngày gộp giữa các máy: cùng ngày thì lấy số lớn hơn từng mục, khác ngày thì lấy ngày mới hơn.
// Trước đây máy mở sau tạo số đếm rỗng và ghi đè số của máy kia, nên máy mới không biết hôm nay đã ôn bao nhiêu.
function mergeDaily(a,b){if(!a||!a.day)return b;if(!b||!b.day)return a;
  if(a.day!==b.day){const ta=Date.parse(a.day)||0,tb=Date.parse(b.day)||0;return tb>ta?b:a}
  const mx=(x,y)=>Math.max(+x||0,+y||0);const mo=(x,y)=>{const o=Object.assign({},x||{});for(const k in (y||{}))o[k]=mx(o[k],y[k]);return o};
  const o={day:a.day,n:mx(a.n,b.n),ms:mx(a.ms,b.ms),again:mx(a.again,b.again),dbt:mx(a.dbt,b.dbt),nw:mo(a.nw,b.nw),rv:mo(a.rv,b.rv)};
  if(a.dq!=null&&b.dq!=null&&a.dqp===b.dqp){o.dq=mx(a.dq,b.dq);o.dqp=a.dqp}else{const p=a.dq!=null?a:b;if(p.dq!=null){o.dq=p.dq;o.dqp=p.dqp}}
  {const pa=Array.isArray(a.dp),pb=Array.isArray(b.dp);if(pa||pb){const w=pa&&pb?((+a.dpt||0)<=(+b.dpt||0)?a:b):pa?a:b;o.dp=w.dp;o.dpt=w.dpt;o.dpn=w.dpn;o.dp0=w.dp0}}
  return o}
function deckTree(st){
  const nodes={};const get=name=>nodes[name]||(nodes[name]={name,id:null,kids:[],cards:[]});
  st.decks.forEach(d=>{const n=get(d.name);n.id=d.id;n.deck=d;const parts=d.name.split('::');for(let i=1;i<parts.length;i++){const p=parts.slice(0,i).join('::'),c=parts.slice(0,i+1).join('::');const pn=get(p);if(!pn.kids.includes(c))pn.kids.push(c);get(c)}});
  const ord=n=>{const d=nodes[n].deck;return d&&d.ord!=null?d.ord:1e9};const cmp=(a,b)=>ord(a)-ord(b)||a.localeCompare(b);
  const roots=Object.keys(nodes).filter(n=>!n.includes('::')).sort(cmp);
  Object.values(nodes).forEach(n=>n.kids.sort(cmp));
  return {nodes,roots};
}
function nodeSet(st,tree,name){const s=new Set();const walk=n=>{const x=tree.nodes[n];if(x.id)s.add(x.id);x.kids.forEach(walk)};walk(name);return s}
function retr(c,now){const k=c.card;if(!k.stability||!k.last_review)return 1;const t=Math.max(0,(now-new Date(k.last_review))/864e5);return Math.pow(1+19/81*t/k.stability,-0.5)}
// bản 90: thẻ nợ trả theo phần trăm (S.debtPct). Mốc tính là số nợ lớn nhất của đợt nợ này (S.debtBase): nợ 1000, 10% thì mỗi ngày 100 cho tới khi hết.
// Nợ tăng thêm thì mốc tăng theo; hết nợ thì mốc về 0. Số thẻ của hôm nay chốt một lần trong ngày (D.dq).
const debtPct=()=>S.debtPct===undefined?10:+S.debtPct||0;
function debtNow(cards,decks){const ds=dayEnd()-864e5,fl=flipIds(decks||[]);let n=0;cards.forEach(c=>{if(!c.susp&&!fl.has(c.deck)&&(c.card.state===2&&new Date(c.card.due).getTime()<ds||c.dbx&&c.card.state!==2&&c.card.state!==0))n++});return n}
function dripToday(cards,decks){const pct=debtPct();if(!(pct>0))return S.debtDrip===undefined?50:S.debtDrip;
  const D=daily();if(D.dq!=null&&D.dqp===pct)return D.dq;
  const tot=debtNow(cards,decks)+(D.dbt||0);let base=+S.debtBase||0;if(!tot)base=0;else if(tot>base)base=tot;
  if(base!==(+S.debtBase||0))S.debtBase=base;
  D.dq=Math.ceil(base*pct/100);D.dqp=pct;save();return D.dq}
/* bản 290 (Nhân): thẻ nợ trích ra mỗi ngày rời Kho nợ ngay đầu ngày, thành thẻ ôn của hôm nay (cộng thêm, không ăn vào giới hạn ôn mỗi ngày).
   Danh sách chốt ở D.dp (id), D.dpt lúc chốt, D.dpn số cần lấy; hai máy gộp lấy bản chốt sớm hơn. */
function debtPick(cards,decks){const D=daily(),q=dripToday(cards,decks);
  const want=q>=99999?1e9:Math.max(0,q-(D.dp?(D.dp0||0):(D.dbt||0)));
  if(Array.isArray(D.dp)&&D.dpn===want)return new Set(D.dp);
  const now=Date.now(),ds=dayEnd()-864e5,fl=flipIds(decks||[]),old=Array.isArray(D.dp)?D.dp:[],has=new Set(old);
  /* bản 294 (Nhân chọn): thẻ nợ đang học lại (đỏ đậm) được trích trước, rồi mới tới thẻ cam */
  const red=c=>c.dbx&&c.card.state!==2&&c.card.state!==0?1:0;
  const pool=cards.filter(c=>!c.susp&&!fl.has(c.deck)&&(red(c)||c.card.state===2&&new Date(c.card.due).getTime()<ds)&&!has.has(c.id)).sort((x,y)=>red(y)-red(x)||retr(x,now)-retr(y,now));
  const ids=old.slice(0,want).concat(pool.slice(0,Math.max(0,want-old.length)).map(c=>c.id));
  if(!Array.isArray(D.dp)){D.dp0=D.dbt||0;D.dpt=now}
  D.dp=ids;D.dpn=want;save();return new Set(ids)}
function ankiQueue(cards,deckSet,decks,topName){
  const now=Date.now(),de=dayEnd(),dk=dayKey(),D=daily();
  const byId={};(decks||[]).forEach(d=>byId[d.id]=d);
  const fl=flipIds(decks||[]);
  const mine=cards.filter(c=>!c.susp&&c.buried!==dk&&!fl.has(c.deck)&&(!deckSet||deckSet.has(c.deck)));
  const learn=[],rev=[],fresh=[];let DPS=null;
  mine.forEach(c=>{const st=c.card.state;if(st===0)fresh.push(c);else if(c.dbx&&st!==2&&!(DPS||(DPS=debtPick(cards,decks))).has(c.id))return;else if(c.dbx&&st!==2)learn.push(c);else if(isDue(c,now,de))(st===2?rev:learn).push(c)});
  const top=topName&&decks?decks.find(d=>d.name===topName):null;const TP=presetOf(top);
  // giới hạn mỗi ngày theo từng deck
  const cap=(list,key,field)=>{const used={};return list.filter(c=>{const P=presetOf(byId[c.deck]);const lim=P[field];used[c.deck]=(used[c.deck]||0)+1;return used[c.deck]+((D[key]||{})[c.deck]||0)<=lim})};
  let R=rev.slice();
  if(TP.revOrder==='random')R=shuffle(R);else if(TP.revOrder==='retr')R.sort((a,b)=>retr(a,now)-retr(b,now));else R.sort((a,b)=>new Date(a.card.due)-new Date(b.card.due));
  // kho nợ: thẻ quá hạn từ hôm trước chỉ được đưa vào phần ôn mỗi ngày tối đa S.debtDrip thẻ (sắp quên nhất trước), còn lại nằm trong kho
  const dp=debtPick(cards,decks),dsx=de-864e5,isDp=c=>dp.has(c.id)&&new Date(c.card.due).getTime()<dsx;
  const DP=R.filter(isDp);R=R.filter(c=>new Date(c.card.due).getTime()>=dsx);
  R=cap(R,'rv','revDay');
  let N=fresh.slice();N.sort((a,b)=>(a.created||parseInt(String(a.id).slice(1),10)||0)-(b.created||parseInt(String(b.id).slice(1),10)||0));if(TP.newOrder==='random')N=shuffle(N);
  N=cap(N,'nw','newDay');
  if(top){R=R.slice(0,TP.revDay);N=N.slice(0,TP.newDay)}
  if(DP.length){const o=new Map(rev.map((c,i)=>[c.id,i]));R=R.concat(DP);if(TP.revOrder==='retr')R.sort((a,b)=>retr(a,now)-retr(b,now));else if(TP.revOrder!=='random')R.sort((a,b)=>new Date(a.card.due)-new Date(b.card.due))}
  learn.sort((a,b)=>new Date(a.card.due)-new Date(b.card.due));
  return {due:learn.concat(R),learn,rev:R,fresh:N,mix:TP.mix};
}

/* ---------- giãn nợ: lùi lịch thẻ ôn còn nhớ chắc, rải đều ra vài ngày (giống Postpone của FSRS Helper) ---------- */
function backlog(st){const now=Date.now(),de=dayEnd(),ds=de-864e5,fl=flipIds(st.decks||[]);
  const due=st.cards.filter(c=>!c.susp&&!fl.has(c.deck)&&c.card.state===2&&new Date(c.card.due).getTime()<=de);
  return {due,over:due.filter(c=>new Date(c.card.due).getTime()<ds).length,now,de,fl}}
// thẻ đã giãn mà chưa ôn, vẫn còn nằm ở các ngày sau
// dấu giãn nằm trong c.card.pp nên đồng bộ sang máy khác; ôn xong thì FSRS tạo card mới, dấu tự mất
function postponed(st,de){const snap=ls.get('kotsu-giano',null)||{};const ids=snap.ids||{};
  return st.cards.filter(c=>!c.susp&&c.card.state===2&&new Date(c.card.due).getTime()>de&&((c.card.pp&&!(c.appAt>c.card.pp))||(ids[c.id]&&!(c.appAt>snap.at))))}
// máy đã giãn bằng bản cũ: ghi dấu giãn vào thẻ để máy khác cũng thấy
async function gianoMigrate(st){const snap=ls.get('kotsu-giano',null);if(!snap||!snap.ids||ls.get('kotsu-giano-mig',0)===snap.at)return;
  const rows=st.cards.filter(c=>snap.ids[c.id]&&!(c.appAt>snap.at)&&!c.card.pp).map(c=>{c.card=Object.assign({},c.card,{pp:snap.at});return c});
  try{if(rows.length)await ANKI.putMany('cards',rows);ls.set('kotsu-giano-mig',snap.at)}catch(e){}}
// trả hết nợ một lần: mọi thẻ ôn đến hạn (bỏ qua giới hạn mỗi ngày) + thẻ đã giãn, thẻ sắp quên nhất trước
function debtCards(st){const B=backlog(st);const ds=B.de-864e5;const seen=new Set();const dp=debtPick(st.cards,st.decks);
  const fl=flipIds(st.decks||[]),rl=st.cards.filter(c=>c.dbx&&c.card.state!==2&&!c.susp&&!fl.has(c.deck)&&!dp.has(c.id));
  return rl.concat(B.due.filter(c=>new Date(c.card.due).getTime()<ds&&!dp.has(c.id))).concat(postponed(st,B.de)).filter(c=>!seen.has(c.id)&&seen.add(c.id))}
function startDebt(n){ankiState(true).then(st=>{const now=Date.now();const all=debtCards(st).sort((a,b)=>(b.dbx&&b.card.state!==2?1:0)-(a.dbx&&a.card.state!==2?1:0)||retr(a,now)-retr(b,now));
  if(!all.length){toast(L('Hết nợ rồi!','No debt left!'));return}
  const list=n?all.slice(0,n):all;
  AK={list,i:0,show:false,a:0,g:0,hist:[],title:L('Trả nợ','Catch up'),decks:st.decks,t0:now,debt:all.length-list.length};render()})}
function gianoDialog(st,done){
  const B=backlog(st);const tot=B.due.length;const snap=ls.get('kotsu-giano',null);
  const byR=B.due.slice().sort((a,b)=>retr(a,B.now)-retr(b,B.now)); // sắp quên nhất trước
  const future=[];for(let k=1;k<=14;k++){const a=B.de+(k-1)*864e5,b=a+864e5;future.push(st.cards.filter(c=>!c.susp&&!B.fl.has(c.deck)&&c.card.state===2&&(t=>t>a&&t<=b)(new Date(c.card.due).getTime())).length)}
  let keep=Math.min(tot,Math.max(30,Math.round((S.gianoKeep||150)))),days=S.gianoDays||7;
  const v=document.createElement('div');v.className='veil';document.body.appendChild(v);
  function plan(){const moved=byR.slice(keep).reverse();// thẻ nhớ chắc nhất đi xa nhất
    const load=future.slice(0,days);const target=(load.reduce((a,b)=>a+b,0)+moved.length)/days;const asg=[];let d=days-1;
    moved.forEach(c=>{while(d>0&&load[d]>=target)d--;load[d]++;asg.push([c,d+1])});
    let rs=0;asg.forEach(([c,k])=>{rs+=retr(c,B.de+(k-1)*864e5+36e5)});
    return {asg,load,avg:asg.length?rs/asg.length:1}}
  function draw(){const P=plan();const mx=Math.max(keep,...P.load,1);
    v.innerHTML=`<div class="panel"><div class="row" style="margin-bottom:6px"><div class="grow" style="font-weight:800;font-size:18px">${L('Tùy chỉnh trả nợ','Debt settings')}</div><button class="iconbtn" id="gnx">${I.x}</button></div>
    ${(()=>{const n=debtCards(st).length;return n?`<div class="debtbig"><b>${n}</b><span>${L('thẻ nợ trong kho','cards in your debt box')}</span></div>${(()=>{const pp=postponed(st,B.de).length;return pp?`<div class="tiny" style="margin:-8px 0 14px">${L(`Trong đó ${pp} thẻ đã giãn, đang chờ tới ngày của nó. `,`${pp} of them were postponed and are waiting for their day.`)}</div>`:''})()}<div class="ot">${L('Mỗi ngày tự đưa vào phần ôn','Added to daily reviews')}</div>
    <div class="tiny" style="margin:0 0 6px">${L('Theo phần trăm số nợ','As a share of the debt')}</div>
    <div class="seg">${[5,10,20,30].map(k=>`<button data-gpct="${k}" class="${debtPct()===k?'on':''}">${k}%</button>`).join('')}</div>
    ${debtPct()>0?(()=>{const q=dripToday(st.cards,st.decks),b=+S.debtBase||0;return b?`<div class="tiny" style="margin-top:6px">${L(`Đợt nợ này lớn nhất ${b} thẻ, nên mỗi ngày đưa vào ${q} thẻ nợ cho tới khi hết, khoảng ${Math.ceil(n/Math.max(1,q))} ngày nữa. Nợ tăng thêm thì số mỗi ngày tăng theo.`,`Largest debt this round: ${b}. ${q} debt cards a day until it is cleared, about ${Math.ceil(n/Math.max(1,q))} more days.`)}</div>`:''})():''}
    <div class="tiny" style="margin:12px 0 6px">${L('Hoặc số thẻ cố định','Or a fixed number')}</div>
    <div class="seg">${[[0,'0'],[20,'20'],[50,'50'],[100,'100'],[99999,L('Tất cả','All')]].map(([k,l])=>`<button data-gdrip="${k}" class="${!(debtPct()>0)&&(S.debtDrip===undefined?50:S.debtDrip)===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="tiny" style="margin-top:6px">${L('Mỗi lượt ôn những thẻ nợ sắp quên nhất trước. Không vào trả thì mỗi ngày app tự lấy vài thẻ nợ (sắp quên nhất) cho vào phần ôn, số còn lại nằm chờ trong kho.','Each round starts with the debt cards you are closest to forgetting.')}</div>`:''})()}
    <div class="tiny" style="margin-top:12px">${L('Thẻ quá hạn từ hôm trước tự vào kho nợ, mỗi ngày app lấy ra một phần như chọn ở trên. Muốn ôn ít lâu dài thì giảm số thẻ mới mỗi ngày.','Overdue cards go to the debt box and come back a share per day as set above. To keep reviews low long-term, lower new cards per day.')}</div></div>`; /* bản 282 (Nhân chọn): bỏ phần Giãn ra nhiều ngày và nút Hoàn tác, kho nợ đã lo việc này */
    v.querySelector('#gnx').onclick=()=>{v.remove();done&&done()};
    v.querySelectorAll('[data-gdrip]').forEach(b=>b.onclick=()=>{S.debtDrip=+b.dataset.gdrip;S.debtPct=0;delete daily().dq;save();dropState();draw()});
    v.querySelectorAll('[data-gpct]').forEach(b=>b.onclick=()=>{S.debtPct=+b.dataset.gpct;delete daily().dq;save();dropState();draw()});
    v.querySelectorAll('[data-gpay]').forEach(b=>b.onclick=()=>{v.remove();startDebt(+b.dataset.gpay)});
    // bản 91: đang kéo chỉ đổi con số, thả tay mới vẽ lại bảng. Trước đây vẽ lại ngay khi kéo nên thanh kéo bị thay mới và tuột khỏi tay.
    const k=v.querySelector('#gnk');if(k){k.oninput=()=>{keep=+k.value;const lb=k.parentElement.querySelector('b');if(lb)lb.textContent=keep};k.onchange=()=>{keep=+k.value;S.gianoKeep=keep;save();draw()}}
    v.querySelectorAll('[data-gd]').forEach(b=>b.onclick=()=>{days=+b.dataset.gd;S.gianoDays=days;save();draw()});
    const go=v.querySelector('#gngo');if(go)go.onclick=async()=>{go.disabled=true;const ids={};const rows=P.asg.map(([c,k])=>{const old=c.card.due;ids[c.id]=typeof old==='string'?old:new Date(old).toISOString();
        const t=B.de+(k-1)*864e5+6e4;c.card=Object.assign({},c.card,{due:typeof old==='string'?new Date(t).toISOString():new Date(t),pp:Date.now()});return c});
      try{await ANKI.putMany('cards',rows);ls.set('kotsu-giano',{at:Date.now(),ids});dropState();v.remove();toast(L(`Đã giãn ${rows.length} thẻ`,`Postponed ${rows.length} cards`));SFX.play('ok');done&&done()}
      catch(e){toast(L('Không lưu được','Could not save'));go.disabled=false}};
    const un=v.querySelector('#gnun');if(un)un.onclick=async()=>{const all=(await ankiState(true)).cards;const rows=[];
      all.forEach(c=>{const o=snap.ids[c.id];if(o&&(!c.appAt||c.appAt<=snap.at)){c.card=Object.assign({},c.card,{due:typeof c.card.due==='string'?o:new Date(o)});delete c.card.pp;rows.push(c)}});
      try{if(rows.length)await ANKI.putMany('cards',rows);ls.set('kotsu-giano',null);dropState();v.remove();toast(L(`Đã trả ${rows.length} thẻ về lịch cũ`,`Restored ${rows.length} cards`));done&&done()}catch(e){toast(L('Không lưu được','Could not save'))}};
  }
  draw()}

let SORTING=false;
function home(){
  shell(`${header()}<div id="ankiBox" class="homegrid"><div class="card tiny">${L('Đang đọc thẻ…','Loading cards…')}</div></div>`);
  ankiBox();
}
async function ankiBox(){
  const box=$('#ankiBox');if(!box)return;
  let st;try{st=await ankiState()}catch(e){box.innerHTML=`<div class="muted small">${L('Trình duyệt chặn bộ nhớ, chưa dùng được phần thẻ.','The browser blocks storage, cards are unavailable.')}</div>`;return}
  if(!document.body.contains(box))return;
  const tree=deckTree(st);const tot=ankiQueue(st.cards,null,st.decks);
  const col=S.collapsed||{};const D=daily();
  const row=(name,depth)=>{const n=tree.nodes[name];const set=nodeSet(st,tree,name);const q=ankiQueue(st.cards,set,st.decks,name);const kids=n.kids.length;const short=name.split('::').pop();
    let h=`<div class="deckrow" style="--d:${depth}">
      ${kids?`<button class="tw" data-tw="${esc(name)}" aria-label="${L('Mở/đóng','Toggle')}">${col[name]?'▸':'▾'}</button>`:'<span class="tw"></span>'}
      ${modeOf(name,st.decks)==='flip'?`<button class="dn" data-flipd="${esc(name)}">${esc(short)}</button><span class="dflip">${st.cards.filter(c=>!c.susp&&set.has(c.deck)).length} ${L('thẻ · lướt','cards · flip')}</span>`
       :`<button class="dn" data-study="${esc(name)}">${esc(short)}</button>
      <span class="dc new">${q.fresh.length||''}</span><span class="dc lrn">${q.learn.length||''}</span><span class="dc due">${q.rev.length||''}</span>`}
      ${SORTING?`<span class="dsort"><button class="iconbtn sm" data-mv="${esc(name)}" data-d="-1" aria-label="${L('Lên','Up')}">↑</button><button class="iconbtn sm" data-mv="${esc(name)}" data-d="1" aria-label="${L('Xuống','Down')}">↓</button></span>`
       :`<button class="iconbtn sm" data-opt="${esc(name)}" aria-label="${L('Tùy chọn deck','Deck options')}">${I.dots}</button>`}</div>`;
    if(kids&&!col[name])n.kids.forEach(k=>h+=row(k,depth+1));return h};
  const nAll=tot.due.length+tot.fresh.length;
  box.innerHTML=`<div class="hcol">
   <div class="card hero">${dog('perch','hdog')}
     <div class="tiny">${L('Hôm nay cần học','Due today')}</div>
     <div class="hero-n">${nAll}<span> ${L('thẻ','cards')}</span></div>
     <div class="hero-split"><span><i class="dot nw"></i>${L('Mới','New')} <b>${tot.fresh.length}</b></span><span><i class="dot ln"></i>${L('Đang học','Learning')} <b>${tot.learn.length}</b></span><span><i class="dot rv"></i>${L('Ôn','Review')} <b>${tot.rev.length}</b></span></div>
     <button class="btn bee big" id="ankiAll" ${nAll?'':'disabled'}>${nAll?L('Học ngay','Study now'):L('Xong hết rồi','All done')}</button>
     ${(()=>{const debt=debtCards(st).length;return debt?`<button class="debtbar" id="gnopen"><span class="dl">${L('Kho nợ','Debt box')}</span><b>${debt}</b><span class="grow">${L('thẻ ôn','reviews')}</span><span class="dgo">${L('Vào trả','Open')} ›</span></button>`:''})()}
     <div class="tiny center" style="margin-top:10px">${L(`Đã học ${D.n} thẻ · ${Math.round(D.ms/60000)} phút hôm nay`,`${D.n} cards · ${Math.round(D.ms/60000)} min today`)}</div>
   </div>
   <div class="tools">
     <button class="tool" id="goBr">${I.search}<span>${L('Duyệt thẻ','Browse')}</span></button>
     <button class="tool" id="addC">${I.plus}<span>${L('Thêm thẻ','Add')}</span></button>
     <button class="tool" id="newD">${I.folder}<span>${L('Tạo deck','New deck')}</span></button>
     <button class="tool" id="ankiImp">${I.upload}<span>${L('Nhập .apkg','Import')}</span></button>
   </div>
   <div class="tiny" id="impMsg"></div>${tkMiniHTML()}</div>
   <div class="card deckcard">
   ${st.cards.length?`<div class="deckhead"><span class="grow">Deck <button class="sortbtn ${SORTING?'on':''}" id="dsortbtn">${SORTING?L('Xong','Done'):L('Sắp xếp','Reorder')}</button></span><span class="dc new">${L('Mới','New')}</span><span class="dc lrn">${L('Học','Learn')}</span><span class="dc due">${L('Ôn','Due')}</span><span style="width:34px"></span></div>
   <div class="decks">${tree.roots.map(r=>row(r,0)).join('')}</div>`:`<p class="muted small" style="margin:0">${L('Chưa có thẻ nào.','No cards yet.')}</p>`}
   </div>`;
  try{tkMiniMount()}catch(e){console.warn(e)}
  const a=$('#ankiAll');if(a)a.onclick=()=>startAnki(null,null);
  gianoMigrate(st);
  const gn=$('#gnopen');if(gn)gn.onclick=()=>startDebt(0);
  const hd=$('#hdog');if(hd){hd.onclick=()=>{dogDo(hd,'hop');sprAct(hd,'talk',1900);SFX.play('woof');const l=DOG_LINES();dogSay(hd,l[Math.floor(Math.random()*l.length)])};
    if(!S.greetDay||S.greetDay!==dayKey()){S.greetDay=dayKey();save();setTimeout(()=>dogSay(hd,nAll?L(`Hôm nay có ${nAll} thẻ đợi anh nè!`,`${nAll} cards are waiting today!`):L('Hôm nay xong hết rồi, giỏi ghê!','All done for today!'),4200),600)}}
  $$('[data-tw]').forEach(b=>b.onclick=()=>{S.collapsed=S.collapsed||{};S.collapsed[b.dataset.tw]=!S.collapsed[b.dataset.tw];save();ankiBox()});
  $$('[data-study]').forEach(b=>b.onclick=()=>startAnki(nodeSet(st,tree,b.dataset.study),b.dataset.study));
  $$('[data-flipd]').forEach(b=>b.onclick=()=>startFlipDeck(st,nodeSet(st,tree,b.dataset.flipd),b.dataset.flipd));
  $$('[data-opt]').forEach(b=>b.onclick=()=>deckOptions(b.dataset.opt));
  const sb=$('#dsortbtn');if(sb)sb.onclick=()=>{SORTING=!SORTING;if(SORTING)toast(L('Bấm ↑ ↓ để đổi thứ tự. Muốn bỏ deck vào deck khác thì vào ⋯ của deck.','Use ↑ ↓ to reorder. To nest a deck, use its ⋯ menu.'));ankiBox()};
  $$('[data-mv]').forEach(b=>b.onclick=()=>moveDeck(st,b.dataset.mv,+b.dataset.d));
  $('#addC').onclick=()=>addCards();
  $('#goBr').onclick=()=>{TAB='browse';S.lastStudy='browse';save();BR.sel=null;render()};
  $('#newD').onclick=()=>newDeckDialog(st);
  $('#ankiImp').onclick=()=>{const i=document.createElement('input');i.type='file';i.accept='.apkg,.colpkg';i.onchange=async()=>{const msg=$('#impMsg');
    try{const r=await ANKI.importApkg(i.files[0],t=>msg.textContent=t);msg.textContent=L(`Đã nhập ${r.cards} thẻ từ ${r.decks} deck, giữ nguyên lịch ôn.`,`Imported ${r.cards} cards from ${r.decks} decks.`);dropState();setTimeout(ankiBox,1500)}
    catch(e){msg.textContent=L('Không nhập được: ','Import failed: ')+e.message}};i.click()};
}

/* ---------- tùy chọn deck (theo Anki) ---------- */
const stepsTxt=a=>(a||[]).map(m=>m>=1440&&m%1440===0?(m/1440)+'d':m>=60&&m%60===0?(m/60)+'h':m+'m').join(' ');
function parseSteps(s){return String(s||'').trim().split(/[\s,]+/).filter(Boolean).map(t=>{const m=t.match(/^(\d+(?:\.\d+)?)([smhd]?)$/i);if(!m)return null;const v=+m[1],u=(m[2]||'m').toLowerCase();return u==='s'?v/60:u==='h'?v*60:u==='d'?v*1440:v}).filter(x=>x!=null&&x>0)}
const H=t=>`<div class="ohint">${t}</div>`;
async function deckOptions(name){
  const st=await ankiState();const tree=deckTree(st);const node=tree.nodes[name];
  let d=node.deck;if(!d){d={id:'d'+Date.now(),name,at:Date.now(),cfgId:'1'};await ANKI.put('decks',d)}
  const set=nodeSet(st,tree,name);const cards=st.cards.filter(c=>set.has(c.deck));
  let P=presets();let pid=String(d.cfgId||'1');
  const v=document.createElement('div');v.className='veil';
  const close=()=>{v.remove();dropState();render()};
  const opt=(id,val,list)=>`<select class="field" id="${id}">${list.map(([k,l])=>`<option value="${k}" ${String(val)===String(k)?'selected':''}>${l}</option>`).join('')}</select>`;
  const sw=(id,on,label,help)=>`<label class="chk"><input type="checkbox" id="${id}" ${on?'checked':''}> <span>${label}${help?`<span class="tiny" style="display:block">${help}</span>`:''}</span></label>`;
  const used=pid=>st.decks.filter(x=>String(x.cfgId||'1')===pid).length;
  let pickCol=okColor(d.color);
  const draw=()=>{const c=Object.assign({},PDEF,P[pid]);
    v.innerHTML=`<div class="panel wide opts-panel">
   <div class="row" style="margin-bottom:6px"><div class="grow" style="font-weight:800;font-size:18px;overflow:hidden;text-overflow:ellipsis">${L('Cài đặt deck','Deck options')}: ${esc(name)}</div><button class="iconbtn" id="ox">${I.x}</button></div>
   <div class="tiny">${cards.length} ${L('thẻ','cards')} · ${cards.filter(c=>c.card.state===0).length} ${L('thẻ chưa học','new')} · ${cards.filter(c=>c.susp).length} ${L('thẻ đang ẩn','suspended')}</div>
   <div class="osec"><div class="ot">${L('Bộ cài đặt dùng chung','Preset')}</div>
     <div class="row">${opt('opre',pid,Object.entries(P).map(([k,x])=>[k,`${esc(x.name)} (${L('đang dùng cho','used by')} ${used(k)} deck)`]))}<button class="iconbtn sm" id="opmenu" aria-label="Preset">${I.dots}</button></div>
     ${H(L('Nhiều deck có thể dùng chung một bộ cài đặt. Sửa ở đây là các deck đó đổi theo.','Several decks can share one preset. Changes apply to all of them.'))}
     <div class="row wrapbtn" id="opacts" style="display:none;margin-top:8px"><button class="btn line sm" data-pa="add">${L('Tạo bộ mới','Add preset')}</button><button class="btn line sm" data-pa="clone">${L('Sao chép bộ này','Clone')}</button><button class="btn line sm" data-pa="ren">${L('Đổi tên','Rename')}</button><button class="btn line sm" data-pa="del" style="color:var(--ng)">${L('Xóa bộ','Delete')}</button></div></div>
   <div class="osec"><div class="ot">${L('Mỗi ngày học bao nhiêu','How much per day')}</div>
     <label class="lab">${L('Số thẻ mới tối đa mỗi ngày','New cards per day')}<input class="field" id="onew" type="number" min="0" value="${c.newDay}"></label>
     ${H(L('Thẻ mới là thẻ anh chưa học lần nào. Để 9999 là không giới hạn.','Cards you have never studied. 9999 means no limit.'))}
     <label class="lab">${L('Số thẻ ôn tối đa mỗi ngày','Reviews per day')}<input class="field" id="orev" type="number" min="0" value="${c.revDay}"></label>
     ${H(L('Thẻ ôn là thẻ đã học, đến ngày cần nhắc lại. Để 9999 là không giới hạn.','Cards you already learned that are due again. 9999 means no limit.'))}</div>
   <div class="osec"><div class="ot">${L('Khi học thẻ mới','Learning new cards')}</div>
     <label class="lab">${L('Hỏi lại sau bao lâu trong lúc học','Learning steps')}<input class="field" id="olearn" value="${stepsTxt(c.learn)}"></label>
     ${H(L('Ví dụ "1m 10m": bấm Nhớ thì 1 phút sau hỏi lại, rồi 10 phút sau hỏi lần nữa. m = phút, h = giờ, d = ngày.','E.g. "1m 10m": asked again after 1 minute, then after 10 minutes. m = minutes, h = hours, d = days.'))}
     <label class="lab">${L('Thuộc rồi thì mấy ngày sau mới ôn','Graduating interval (days)')}<input class="field" id="ograd" type="number" min="1" value="${c.gradIvl}"></label>
     ${H(L('Sau khi qua hết các lần hỏi lại ở trên, thẻ sẽ quay lại sau từng này ngày.','After the steps above, the card comes back after this many days.'))}
     <label class="lab">${L('Thẻ mới lấy theo thứ tự nào','New card order')}${opt('onord',c.newOrder,[['added',L('Thẻ thêm trước học trước','Order added')],['random',L('Ngẫu nhiên','Random')]])}</label></div>
   <div class="osec"><div class="ot">${L('Khi quên thẻ đã thuộc','When you forget a card')}</div>
     <label class="lab">${L('Hỏi lại sau bao lâu','Relearning steps')}<input class="field" id="orelearn" value="${stepsTxt(c.relearn)}"></label>
     ${H(L('Ví dụ "10m": bấm Quên thì 10 phút sau thẻ hiện lại để học lại.','E.g. "10m": after Forgot, the card shows again 10 minutes later.'))}
     <label class="lab">${L('Ôn lại sớm nhất sau mấy ngày','Minimum interval (days)')}<input class="field" id="ominl" type="number" min="1" value="${c.minLapse}"></label>
     ${H(L('Học lại xong, thẻ quay lại không sớm hơn số ngày này.','After relearning, the card comes back no sooner than this.'))}
     <label class="lab">${L('Quên bao nhiêu lần thì coi là thẻ khó','Hard card after this many lapses')}<input class="field" id="oleech" type="number" min="1" value="${c.leechN}"></label>
     <label class="lab">${L('Gặp thẻ khó thì','Then')}${opt('oleechA',c.leechAct,[['tag',L('Chỉ đánh dấu "leech" để anh tìm lại','Only tag it "leech"')],['suspend',L('Ẩn thẻ đi, không hỏi nữa','Suspend it')]])}</label>
     ${H(L('Thẻ khó thường do nội dung thẻ chưa rõ. Vào Duyệt thẻ, gõ is:leech để xem và sửa.','Hard cards are often unclear cards. Search is:leech in Browse to fix them.'))}</div>
   <div class="osec"><div class="ot">${L('Thứ tự thẻ khi học','Order while studying')}</div>
     <label class="lab">${L('Thẻ mới và thẻ ôn','New and review cards')}${opt('omix',c.mix,[['mix',L('Xen kẽ nhau','Mixed')],['before',L('Thẻ mới trước, thẻ ôn sau','New first')],['after',L('Thẻ ôn trước, thẻ mới sau','Reviews first')]])}</label>
     <label class="lab">${L('Thẻ ôn hiện theo thứ tự','Review order')}${opt('orord',c.revOrder,[['due',L('Thẻ đến hạn trước hiện trước','By due date')],['random',L('Ngẫu nhiên','Random')],['retr',L('Thẻ sắp quên nhất hiện trước','Most likely forgotten first')]])}</label></div>
   <div class="osec"><div class="ot">${L('Thẻ cùng một từ','Cards from the same note')}</div>
     ${sw('obn',c.buryNew,L('Không hỏi 2 thẻ mới của cùng một từ trong một ngày','Hold back sibling new cards'),L('Ví dụ một từ có thẻ Nhật→Việt và Việt→Nhật thì thẻ còn lại để mai.','E.g. if a word has two cards, the other one waits until tomorrow.'))}
     ${sw('obr',c.buryRev,L('Áp dụng giống vậy cho thẻ ôn','Same for review cards'))}</div>
   <div class="osec"><div class="ot">${L('Đồng hồ','Timer')}</div>
     ${sw('otimer',c.showTimer,L('Hiện thời gian đang nghĩ trên mỗi thẻ','Show a timer on each card'))}
     <label class="lab">${L('Nghĩ lâu hơn số giây này thì chỉ tính bằng số này','Count at most this many seconds')}<input class="field" id="ocap" type="number" min="5" value="${c.capSec}"></label>
     ${H(L('Để thống kê thời gian học không bị đội lên khi anh bỏ đi giữa chừng.','Keeps study time stats sane if you walk away mid-card.'))}</div>
   <div class="osec"><div class="ot">${L('Tự lướt thẻ','Auto advance')}</div>
     ${H(L('Bấm ▶ Tự lướt trên thanh ngay dưới thẻ khi đang học. App tự lật thẻ và tự chuyển thẻ theo số giây dưới đây.','Turn on while studying from the ⋯ button.'))}
     <label class="lab">${L('Mặt trước hiện bao nhiêu giây rồi tự lật','Seconds before showing the answer')}<input class="field" id="oaq" type="number" min="1" value="${c.autoQ}"></label>
     <label class="lab">${L('Mặt sau hiện bao nhiêu giây','Seconds to show the answer')}<input class="field" id="oaa" type="number" min="1" value="${c.autoA}"></label>
     <label class="lab">${L('Hết giờ mặt sau mà anh chưa chấm thì','When time runs out')}${opt('oact',c.autoAct==='hard'||c.autoAct==='easy'?'good':c.autoAct,[['again',L('Tính là Quên','Count as Again')],['good',L('Tính là Nhớ','Count as Good')],['remind',L('Chỉ nhắc, chờ anh chấm','Just remind me')]])}</label></div>
   <div class="osec"><div class="ot">${L('Cách tính lịch ôn','Scheduling')}</div>
     <label class="lab">${L('Muốn nhớ được bao nhiêu phần trăm thẻ','Target memory rate')} <b id="oretv">${Math.round(c.ret*100)}%</b><input type="range" id="oret" min="70" max="99" value="${Math.round(c.ret*100)}"></label>
     ${H(L('Cao hơn thì ôn dày hơn, nhớ chắc hơn nhưng mỗi ngày nhiều thẻ hơn. 90% là mức Anki khuyên dùng.','Higher means more reviews per day but better memory. 90% is the usual choice.'))}
     <label class="lab">${L('Bộ số của thuật toán FSRS (không cần đụng)','FSRS parameters (optional)')}<input class="field" id="ow" value="${esc(c.w)}" placeholder="${L('Để trống là dùng mặc định','Blank = default')}"></label>
     ${H(L('Anki tính lịch ôn bằng thuật toán FSRS. Nếu anh đã có bộ số tối ưu trong Anki thì dán vào đây, không thì để trống.','Paste optimized parameters from Anki if you have them, otherwise leave blank.'))}
     <label class="lab">${L('Lâu nhất bao nhiêu ngày mới ôn một lần','Maximum interval (days)')}<input class="field" id="omax" type="number" min="1" value="${c.maxIvl}"></label>
     ${H(L('Dù thẻ dễ đến đâu cũng không để lâu hơn số ngày này.','Even easy cards come back within this many days.'))}</div>
   <div class="osec"><div class="ot">${L('Deck này','This deck')}</div>
     <label class="lab">${L('Tên deck','Deck name')}<input class="field" id="oname" value="${esc(name.split('::').pop())}"></label>
     <label class="lab">${L('Nằm trong deck','Inside deck')}${parentSelect('opar',st,name.includes('::')?name.slice(0,name.lastIndexOf('::')):'',name)}</label>
     <div class="lab">${L('Màu của deck','Deck colour')}<span class="tiny" style="display:block">${L('Tô màu thẻ và mục của deck này, deck con không chọn màu thì theo màu deck cha.','Colours this deck\'s cards and section; subdecks without a colour follow the parent.')}</span>
       <div class="dcpick">${['',...DCOLORS].map(k=>`<button class="dcs ${(pickCol||'')===k?'on':''}" data-dc="${k}" style="--c:${k||'transparent'}" aria-label="${k||L('Mặc định','Default')}">${k?'':L('Mặc định','Auto')}</button>`).join('')}<label class="dcs dcx ${pickCol&&!DCOLORS.includes(pickCol)?'on':''}" style="--c:${pickCol&&!DCOLORS.includes(pickCol)?pickCol:'transparent'}">${L('Khác','Other')}<input type="color" id="odcx" value="${pickCol||'#7a5cd0'}"></label></div></div>
     <label class="lab">${L('Cách học deck này','How to study this deck')}${opt('omode',modeOf(name,st.decks),[['srs',L('Học đề xuất (app tính lịch ôn)','Scheduled (spaced repetition)')],['flip',L('Tự lướt thẻ (không tính lịch)','Flip through (no scheduling)')]])}</label>
     ${H(L('Tự lướt: mở ra là lướt hết thẻ theo thứ tự, không chấm Nhớ/Quên, không tính vào số thẻ cần học hôm nay. Lịch ôn cũ của thẻ vẫn giữ nguyên, đổi lại học đề xuất là tiếp tục như trước.','Flip: browse all cards in order without grading. Existing schedules are kept.'))}
     ${H(L('Chọn deck cha để gom deck này vào trong deck đó (như kéo thả trong Anki). Deck con của nó đi theo.','Pick a parent to nest this deck; its subdecks move along.'))}
     ${sw('osub',false,L('Cho các deck con dùng chung bộ cài đặt này','Apply preset to all subdecks'))}</div>
   <div class="row wrapbtn" style="margin:6px 0 4px"><button class="btn line sm" id="obrowse">${L('Xem thẻ','Browse')}</button><button class="btn line sm" id="oadd">${L('Thêm thẻ','Add')}</button><button class="btn line sm" id="ostat">${L('Thống kê','Stats')}</button><button class="btn line sm" id="oexp">${L('Xuất file .txt','Export .txt')}</button><button class="btn line sm" id="oapkg">${L('Xuất Anki (.apkg)','Export .apkg')}</button><button class="btn line sm" id="odel" style="color:var(--ng)">${L('Xóa deck','Delete')}</button></div>
   <div class="osave"><button class="btn bee" id="osave" style="width:100%">${L('Lưu','Save')}</button></div>
  </div>`;
    const q=s=>v.querySelector(s);
    q('#ox').onclick=close;
    const dcOn=el=>{v.querySelectorAll('.dcs').forEach(b=>b.classList.toggle('on',b===el))};
    v.querySelectorAll('[data-dc]').forEach(b=>b.onclick=e=>{e.preventDefault();pickCol=b.dataset.dc;dcOn(b)});
    const dx=q('#odcx');if(dx)dx.oninput=()=>{pickCol=okColor(dx.value);const l=dx.closest('.dcx');l.style.setProperty('--c',pickCol);dcOn(l)};
    q('#oret').oninput=e=>q('#oretv').textContent=e.target.value+'%';
    q('#opre').onchange=e=>{collect();pid=e.target.value;draw()};
    q('#opmenu').onclick=()=>{const a=q('#opacts');a.style.display=a.style.display==='none'?'flex':'none'};
    v.querySelectorAll('[data-pa]').forEach(b=>b.onclick=()=>{collect();const k=b.dataset.pa;
      if(k==='add'||k==='clone'){const nm=prompt(L('Tên bộ cài đặt mới:','New preset name:'));if(!nm)return;const id='p'+Date.now();P[id]=Object.assign({},k==='clone'?P[pid]:PDEF,{name:nm});pid=id}
      else if(k==='ren'){const nm=prompt(L('Tên mới:','New name:'),P[pid].name);if(nm)P[pid].name=nm}
      else if(k==='del'){if(pid==='1'){toast(L('Không xóa được bộ mặc định','The default preset cannot be deleted'));return}if(!confirm(L('Xóa bộ cài đặt này? Deck đang dùng sẽ về bộ mặc định.','Delete this preset? Decks using it go back to Default.')))return;delete P[pid];st.decks.forEach(x=>{if(String(x.cfgId)===pid){x.cfgId='1';ANKI.put('decks',x)}});pid='1'}
      savePresets(P);draw()});
    const collect=()=>{if(!q('#onew'))return;const c=P[pid]=Object.assign({},PDEF,P[pid]);
      c.newDay=Math.max(0,+q('#onew').value|0);c.revDay=Math.max(0,+q('#orev').value|0);c.learn=parseSteps(q('#olearn').value);c.relearn=parseSteps(q('#orelearn').value);
      c.gradIvl=Math.max(1,+q('#ograd').value|0);c.newOrder=q('#onord').value;c.minLapse=Math.max(1,+q('#ominl').value|0);c.leechN=Math.max(1,+q('#oleech').value|0);c.leechAct=q('#oleechA').value;
      c.mix=q('#omix').value;c.revOrder=q('#orord').value;c.buryNew=q('#obn').checked;c.buryRev=q('#obr').checked;c.showTimer=q('#otimer').checked;c.capSec=Math.max(5,+q('#ocap').value|0);c.autoQ=Math.max(1,+q('#oaq').value||6);c.autoA=Math.max(1,+q('#oaa').value||4);c.autoAct=q('#oact').value;
      c.ret=+q('#oret').value/100;c.w=q('#ow').value.trim();c.maxIvl=Math.max(1,+q('#omax').value|0)};
    q('#osave').onclick=async()=>{collect();savePresets(P);for(const k in FS)delete FS[k];
      const sh=q('#oname').value.trim().replace(/::+/g,' ')||name.split('::').pop();const par=q('#opar').value;const nn=(par?par+'::':'')+sh;
      if(nn!==name&&st.decks.some(x=>x.name===nn)){toast(L('Đã có deck tên này ở chỗ đó','A deck with that name is already there'));return}
      const targets=q('#osub').checked?st.decks.filter(x=>x.name===name||x.name.startsWith(name+'::')):[d];
      targets.forEach(x=>x.cfgId=pid);if((d.color||'')!==(pickCol||'')){d.color=pickCol||'';if(!targets.includes(d))targets.push(d)}const md=q('#omode').value;if(modeOf(name,st.decks)!==md||d.mode)d.mode=md;if(!targets.includes(d))targets.push(d);await ANKI.putMany('decks',targets);
      if(nn&&nn!==name){const rows=st.decks.filter(x=>x.name===name||x.name.startsWith(name+'::'));rows.forEach(x=>x.name=nn+x.name.slice(name.length));await ANKI.putMany('decks',rows)}
      toast(L('Đã lưu','Saved'));close()};
    q('#obrowse').onclick=()=>{v.remove();TAB='browse';BR.q=`deck:"${name}"`;BR.sel=null;render()};
    q('#oadd').onclick=()=>{v.remove();addCards(d.id)};
    q('#ostat').onclick=()=>{v.remove();TAB='stats';STA.deck=name;render()};
    q('#oexp').onclick=()=>exportDeck(name,cards);
    q('#oapkg').onclick=()=>exportAnki(cards,st.decks,name,q('#oapkg'));
    q('#odel').onclick=async()=>{if(!confirm(L(`Xóa deck "${name}" và ${cards.length} thẻ trong đó? Không hoàn tác được.`,`Delete "${name}" and its ${cards.length} cards? This cannot be undone.`)))return;
      for(const id of set)await ANKI.delDeck(id);close()};
  };
  document.body.appendChild(v);v.onclick=e=>{if(e.target===v)close()};draw();
}
function prevTxt(s){return stripHtml(String(s||'').replace(/<\/(div|p|li|h\d|tr)>|<br\s*\/?>/gi,' · ').replace(/<\/span>(?=\s*<span)/gi,' ')).replace(/(\s*·\s*)+/g,' · ').replace(/\s+/g,' ').replace(/^\s*·\s*|\s*·\s*$/g,'').trim()}
function stkShrink(f){return new Promise((ok,no)=>{const u=URL.createObjectURL(f);const im=new Image();im.onload=()=>{const k=Math.min(1,360/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);let d=c.toDataURL('image/webp',.85);if(!d.startsWith('data:image/webp'))d=c.toDataURL('image/png');ok(d)};im.onerror=()=>{URL.revokeObjectURL(u);no()};im.src=u})}
function stripHtml(s){return String(s||'').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')}
function isSimple(c){return c.fl&&c.fl.length>=2&&(c.edited||String(c.front).trim()===String(c.fl[0]).trim())}
function fieldsOf(c){if(isSimple(c))return [c.fl[0],c.fl.slice(1).join('<br>')];const parts=String(c.back).split(/<hr id=["']?answer["']?\s*\/?>/i);return [c.front,parts.slice(1).join('')]}
const dl=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}`};
async function busy(btn,fn){if(btn&&btn.disabled)return;const t=btn&&btn.textContent;if(btn)btn.disabled=true;try{return await fn(m=>{if(btn)btn.textContent=m})}catch(e){console.error(e);toast(L('Lỗi: ','Error: ')+(e&&e.message||e))}finally{if(btn){btn.disabled=false;btn.textContent=t}}}
function exportAnki(cards,decks,name,btn){return busy(btn,async step=>{
  const r=await ANKI.exportApkg(cards,decks,fieldsOf,m=>step(m));
  dl(r.blob,String(name).replace(/[:\\/]+/g,'_')+'_'+stamp()+'.apkg');
  toast(L(`Đã xuất ${r.cards} thẻ, ${r.rev} lượt ôn`,`Exported ${r.cards} cards, ${r.rev} reviews`))})}
function exportDeck(name,cards){
  const rows=cards.map(c=>{const [f,b]=fieldsOf(c);return [c.guid||c.id,f,b,c.tags||''].map(x=>String(x).replace(/[\t\n\r]/g,' ')).join('\t')});
  const txt=`#separator:tab\n#html:true\n#guid column:1\n#tags column:4\n#deck:${name}\n`+rows.join('\n')+'\n';
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/plain'}));a.download=name.replace(/[:\\/]+/g,'_')+'.txt';a.click();
  toast(L(`Đã xuất ${rows.length} thẻ`,`Exported ${rows.length} cards`));
}

/* ---------- thêm thẻ (dán) ---------- */
const newGuid=()=>{const a='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&()*+,-./:;<=>?@[]^_`{|}~';let s='';for(let i=0;i<10;i++)s+=a[Math.floor(Math.random()*a.length)];return s};
const emptyCard=()=>({due:new Date(),stability:0,difficulty:0,elapsed_days:0,scheduled_days:0,reps:0,lapses:0,state:0,learning_steps:0});
function makeCard(deck,front,back,tags){const id='n'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  return {id,deck,guid:newGuid(),fl:[front,back],front,back:front+'<hr id=answer>'+back,tags:tags||'',appAt:0,created:Date.now(),card:emptyCard()}}
function deEnt(s){return String(s).replace(/&#x0*9;|&#0*9;/gi,'\t').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#0*39;|&#x0*27;/gi,"'").replace(/&amp;/g,'&')}
function splitFB(F){F=String(F||'');if(!F.includes('\t')&&/&#x0*9;|&#0*9;|&lt;\/?(b|br|div|i|u|span|p)\b/i.test(F))F=deEnt(F);
  let i=F.indexOf('\t');if(i>=0){const a=F.slice(0,i).trim(),b=F.slice(i+1).replace(/\t[^\t]*$/,'').trim();return a&&b?[a,b]:null}
  const m=F.match(/^([^<]*?[^<\s])\s*((?:<br\s*\/?>\s*)*<(?:b|div|p|i|u|span|ul|ol)\b[\s\S]*)$/i);
  if(m&&stripHtml(m[2]).trim())return [m[1].trim(),m[2].replace(/^(\s*<br\s*\/?>)+/i,'').trim()];return null}
function parsePaste(txt){
  let deckName=null,tagCol=0;const out=[];
  // "#mode:update": mỗi dòng id⇥Mặt trước⇥Mặt sau sửa thẻ có sẵn (giữ lịch ôn, tag, ★); "#delete:id" xóa thẻ
  if(/^\s*#mode:\s*update\s*$/im.test(txt)){const ups=[],dels=[],bad=[];
    txt.split(/\r?\n/).forEach(line=>{if(!line.trim())return;const d=line.match(/^#delete:\s*(.+?)\s*$/i);if(d){dels.push(d[1]);return}if(line.startsWith('#'))return;
      const c=line.split('\t');if(c.length<3||!c[0].trim()){bad.push(line);return}ups.push({key:c[0].trim(),front:c[1].trim(),back:c[2].trim()})});
    return {mode:'update',ups,dels,bad,rows:[]}}
  txt.split(/\r?\n/).forEach(line=>{if(!line.trim())return;
    const m=line.match(/^#deck:\s*(.+)$/i);if(m){deckName=m[1].trim();return}
    const tc=line.match(/^#tags column:\s*(\d+)/i);if(tc){tagCol=+tc[1];return}
    if(line.startsWith('#'))return;
    if(!line.includes('\t')&&/&#x0*9;|&#0*9;/i.test(line))line=deEnt(line);
    const i=line.indexOf('\t');if(i<0){const r=splitFB(line);return out.push(r?{front:r[0],back:r[1],tags:''}:{err:line})}
    let back=line.slice(i+1),tags='';if(tagCol===3){const j=back.lastIndexOf('\t');if(j>=0){tags=back.slice(j+1).trim();back=back.slice(0,j)}}
    out.push({front:line.slice(0,i).trim(),back:back.trim(),tags})});
  return {deckName,rows:out};
}
function fixOneSided(cards){const fx=[];cards.forEach(c=>{if(!String(c.id).startsWith('n')||hasBack(c))return;const r=splitFB(fieldsOf(c)[0]);if(!r)return;
  c.fl=[r[0],r[1]];c.front=r[0];c.back=r[0]+'<hr id=answer>'+r[1];c.edited=1;fx.push(c)});
  if(fx.length){ANKI.putMany('cards',fx).catch(()=>{});toast(L(`Đã tách mặt sau cho ${fx.length} thẻ`,`Split ${fx.length} cards into front/back`))}return fx.length}
async function addCards(deckId){
  const st=await ankiState();
  const decks=st.decks.slice().sort((a,b)=>a.name.localeCompare(b.name));
  const voc=decks.find(d=>d.name==='Vocabulary');const def=deckId||S.lastDeck||(voc||decks[0]||{}).id;
  const v=document.createElement('div');v.className='veil';
  v.innerHTML=`<div class="panel wide">
   <div class="row" style="margin-bottom:10px"><div class="grow" style="font-weight:800;font-size:18px">${L('Thêm thẻ','Add cards')}</div><button class="iconbtn" id="ax">${I.x}</button></div>
   <div class="seg" style="margin-bottom:12px"><button data-am="paste" class="on">${L('Dán nhiều thẻ','Paste many')}</button><button data-am="one">${L('Từng thẻ','One card')}</button><button data-am="img">${L('Từ ảnh','From images')}</button></div>
   <label class="lab">Deck<select class="field" id="adeck">${decks.map(d=>`<option value="${esc(d.id)}" ${d.id===def?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label>
   <div id="apaste"><label class="lab">${L('Dán các dòng Mặt trước⇥Mặt sau (HTML được). Dòng #deck:Tên đổi deck.','Paste lines Front⇥Back (HTML ok). A #deck:Name line picks the deck.')}<textarea class="field mono" id="atxt" rows="8"></textarea></label>
     <label class="chk"><input type="checkbox" id="aover"> ${L('Thẻ trùng mặt trước: ghi đè mặt sau (giữ lịch ôn)','Duplicate front: overwrite back (keep schedule)')}</label>
     <div class="tiny" id="ainfo" style="margin-top:6px"></div></div>
   <div id="aone" style="display:none"><label class="lab">${L('Mặt trước','Front')}<textarea class="field" id="af" rows="2"></textarea></label><label class="lab">${L('Mặt sau','Back')}<textarea class="field" id="ab" rows="5"></textarea></label><label class="lab">Tags<input class="field" id="at"></label></div>
   <div id="aimg" style="display:none"><label class="lab">${L('Chọn một hoặc nhiều ảnh, mỗi ảnh thành một thẻ (ảnh ở mặt trước)','Pick one or more images, one card each')}<input class="field" id="afiles" type="file" accept="image/*" multiple></label>
     <label class="lab">${L('Ảnh đặt ở','Image goes on')}<select class="field" id="aipos"><option value="back">${L('Mặt sau, mặt trước là tên file ảnh (sửa được sau)','Back; front = file name')}</option><option value="front">${L('Mặt trước','Front')}</option></select></label>
     <label class="lab" id="aibl" style="display:none">${L('Mặt sau (không bắt buộc, giống nhau cho mọi ảnh)','Back (optional)')}<input class="field" id="aib"></label><div class="tiny" id="aiinfo"></div></div>
   <button class="btn bee" id="ago" style="width:100%;margin-top:14px">${L('Thêm','Add')}</button></div>`;
  document.body.appendChild(v);
  let mode='paste';
  const close=()=>{v.remove();dropState();render()};
  v.querySelector('#ax').onclick=close;
  v.querySelectorAll('[data-am]').forEach(b=>b.onclick=()=>{mode=b.dataset.am;v.querySelectorAll('[data-am]').forEach(x=>x.classList.toggle('on',x===b));v.querySelector('#apaste').style.display=mode==='paste'?'':'none';v.querySelector('#aone').style.display=mode==='one'?'':'none';v.querySelector('#aimg').style.display=mode==='img'?'':'none'});
  v.querySelector('#aipos').onchange=e=>{v.querySelector('#aibl').style.display=e.target.value==='front'?'':'none'};
  v.querySelector('#afiles').onchange=e=>{v.querySelector('#aiinfo').textContent=L(`${e.target.files.length} ảnh → ${e.target.files.length} thẻ`,`${e.target.files.length} images`)};
  // chèn ảnh vào thẻ đơn
  [['af',L('Chèn ảnh vào mặt trước','Image on front')],['ab',L('Chèn ảnh vào mặt sau','Image on back')]].forEach(([id,lab])=>{const t=v.querySelector('#'+id);const b=document.createElement('button');b.className='btn line sm';b.style.marginTop='6px';b.textContent='🖼 '+lab;
    b.onclick=()=>{const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{const n=await imgToCard(i.files[0]);t.value+=(t.value?'<br>':'')+`<img src="${n}">`};i.click()};t.parentNode.after(b)});
  const info=()=>{const r=parsePaste(v.querySelector('#atxt').value);
    if(r.mode==='update'){v.querySelector('#ainfo').textContent=L(`Cập nhật theo id: ${r.ups.length} thẻ sửa, ${r.dels.length} thẻ xóa${r.bad.length?`, ${r.bad.length} dòng lỗi`:''}. Deck ở trên không dùng.`,`Update by id: ${r.ups.length} edits, ${r.dels.length} deletions`);return}
    const ok=r.rows.filter(x=>!x.err).length,bad=r.rows.length-ok;
    v.querySelector('#ainfo').textContent=ok||bad?L(`${ok} thẻ hợp lệ${bad?`, ${bad} dòng thiếu dấu tab`:''}${r.deckName?` · vào deck ${r.deckName}`:''}`,`${ok} cards${bad?`, ${bad} lines without a tab`:''}${r.deckName?` · into ${r.deckName}`:''}`):''};
  v.querySelector('#atxt').oninput=info;
  v.querySelector('#ago').onclick=async()=>{
    let deck=v.querySelector('#adeck').value;S.lastDeck=deck;save();
    const all=(await ankiState(true)).cards;
    if(mode==='img'){const fs=[...v.querySelector('#afiles').files];if(!fs.length)return;const bk=v.querySelector('#aib').value.trim();const add=[];
      for(let k=0;k<fs.length;k++){v.querySelector('#aiinfo').textContent=L(`Đang xử lý ảnh ${k+1}/${fs.length}…`,`Processing ${k+1}/${fs.length}…`);try{const n=await imgToCard(fs[k]);const im=`<img src="${n}">`;const c=v.querySelector('#aipos').value==='front'?makeCard(deck,im,bk,''):makeCard(deck,esc(fs[k].name.replace(/\.[^.]+$/,'')),im,'');c.created+=k;add.push(c)}catch(e){console.warn(e)}}
      if(add.length)await ANKI.putMany('cards',add);toast(L(`Đã thêm ${add.length} thẻ ảnh`,`Added ${add.length} image cards`));close();return}
    if(mode==='one'){let f=v.querySelector('#af').value.trim(),b=v.querySelector('#ab').value.trim();if(!f)return;if(!b){const r=splitFB(f);if(r&&!/\n/.test(f)){f=r[0];b=r[1]}}
      await ANKI.put('cards',makeCard(deck,f,b,v.querySelector('#at').value.trim()));toast(L('Đã thêm 1 thẻ','Added 1 card'));v.querySelector('#af').value='';v.querySelector('#ab').value='';v.querySelector('#af').focus();dropState();return}
    const r=parsePaste(v.querySelector('#atxt').value);
    if(r.mode==='update'){const key=new Map();all.forEach(c=>{if(c.guid&&!key.has(c.guid))key.set(c.guid,c)});all.forEach(c=>key.set(c.id,c));
      const ups=[],miss=[],dels=[];const seen=new Set();
      r.ups.forEach(x=>{const c=key.get(x.key);if(!c){miss.push(x.key);return}if(seen.has(c.id))return;seen.add(c.id);ups.push([c,x])});
      r.dels.forEach(k=>{const c=key.get(k);if(!c){miss.push(k);return}if(!dels.includes(c))dels.push(c)});
      const both=dels.filter(c=>seen.has(c.id)).length;
      const msg=L(`Cập nhật theo id:\n• Sửa ${ups.length} thẻ (giữ lịch ôn, tag, ★)\n• XÓA ${dels.length} thẻ, không hoàn tác được${miss.length?`\n• ${miss.length} id không tìm thấy, bỏ qua: ${miss.slice(0,5).join(', ')}${miss.length>5?'…':''}`:''}${both?`\n• ${both} thẻ vừa sửa vừa xóa: sẽ xóa`:''}${r.bad.length?`\n• ${r.bad.length} dòng thiếu cột, bỏ qua`:''}\n\nLàm luôn?`,
        `Update by id: edit ${ups.length}, DELETE ${dels.length}${miss.length?`, ${miss.length} ids not found`:''}. Continue?`);
      if(!ups.length&&!dels.length){toast(L('Không có thẻ nào khớp id','No matching ids'));return}
      if(!confirm(msg))return;
      const upd=ups.filter(([c])=>!dels.includes(c)).map(([c,x])=>{c.fl=[x.front,x.back].concat(isSimple(c)?c.fl.slice(2):[]);c.front=x.front;c.back=x.front+'<hr id=answer>'+x.back;c.edited=1;return c});
      for(let i=0;i<upd.length;i+=500)await ANKI.putMany('cards',upd.slice(i,i+500));
      for(const c of dels)await ANKI.del('cards',c.id);
      toast(L(`Đã sửa ${upd.length} thẻ, xóa ${dels.length} thẻ`,`Edited ${upd.length}, deleted ${dels.length}`));close();return}
    if(r.deckName){let d=(await ANKI.all('decks')).find(x=>x.name===r.deckName);if(!d){d={id:'d'+Date.now(),name:r.deckName,at:Date.now(),cfgId:'1'};await ANKI.put('decks',d)}deck=d.id}
    const byFront={};all.filter(c=>c.deck===deck).forEach(c=>byFront[stripHtml(fieldsOf(c)[0]).trim()]=c);
    const over=v.querySelector('#aover').checked;const add=[],upd=[];let dup=0;const seen=new Set();
    r.rows.filter(x=>!x.err).forEach(x=>{const k=stripHtml(x.front).trim();if(seen.has(k))return;seen.add(k);const ex=byFront[k];
      if(ex){if(over){ex.fl=[x.front,x.back];ex.front=x.front;ex.back=x.front+'<hr id=answer>'+x.back;ex.edited=1;upd.push(ex)}else dup++}else add.push(makeCard(deck,x.front,x.back,x.tags))});
    if(add.length)await ANKI.putMany('cards',add);if(upd.length)await ANKI.putMany('cards',upd);
    toast(L(`Đã thêm ${add.length} thẻ${upd.length?`, cập nhật ${upd.length}`:''}${dup?`, bỏ qua ${dup} thẻ trùng`:''}`,`Added ${add.length}${upd.length?`, updated ${upd.length}`:''}${dup?`, skipped ${dup} duplicates`:''}`));
    close()};
}

/* ---------- duyệt thẻ ---------- */
const BR={q:'',sel:null,lim:200,sort:'created',desc:true,pick:null,deck:'',st:'',tag:'',ms:new Set(),top:0,fold:new Set()};
function matchCard(c,q,deckName){
  const toks=q.match(/(-?\w+:"[^"]*"|-?\w+:\S+|"[^"]*"|\S+)/g)||[];
  const txt=brInfo(c).txt;
  return toks.every(t=>{let neg=false;if(t[0]==='-'){neg=true;t=t.slice(1)}let ok;
    const m=t.match(/^(\w+):"?([^"]*)"?$/);
    if(m&&['deck','is','tag','prop','added','rated'].includes(m[1])){const k=m[1],val=m[2].toLowerCase();
      if(k==='deck'){const dn=(deckName[c.deck]||'').toLowerCase();ok=dn===val||dn.startsWith(val+'::')||(val.endsWith('*')&&dn.startsWith(val.slice(0,-1)))}
      else if(k==='tag')ok=(c.tags||'').toLowerCase().split(/\s+/).some(x=>x===val||(val.endsWith('*')&&x.startsWith(val.slice(0,-1))));
      else if(k==='added'){const n=+val||1;ok=createdAt(c)>=dayEnd()-n*864e5}
      else if(k==='rated'){const n=+val||1;ok=!!c.card.last_review&&new Date(c.card.last_review).getTime()>=dayEnd()-n*864e5}
      else if(k==='prop'){const pm=val.match(/^(ivl|lapses|reps|due)(<=|>=|<|>|=)(-?\d+)$/);if(!pm)ok=true;else{const x=pm[1]==='ivl'?c.card.scheduled_days:pm[1]==='lapses'?c.card.lapses:pm[1]==='reps'?c.card.reps:Math.round((new Date(c.card.due)-dayEnd())/864e5)+1;const y=+pm[3];ok={'<':x<y,'>':x>y,'<=':x<=y,'>=':x>=y,'=':x===y}[pm[2]]}}
      else ok=val==='new'?c.card.state===0:val==='due'?isDue(c,Date.now(),dayEnd()):val==='suspended'?!!c.susp:val==='learn'?(c.card.state===1||c.card.state===3):val==='review'?c.card.state===2:val==='leech'?/\bleech\b/i.test(c.tags||''):val==='buried'?c.buried===dayKey():true}
    else ok=txt.includes(t.replace(/"/g,'').toLowerCase());
    return neg?!ok:ok});
}
function createdAt(c){if(c.created)return c.created;const n=parseInt(String(c.id).slice(1),10);return n>1e12?n:0}
const SORTS={created:c=>createdAt(c),due:c=>c.card.state===0?9e15:new Date(c.card.due).getTime(),ivl:c=>c.card.scheduled_days||0,lapses:c=>c.card.lapses||0,reps:c=>c.card.reps||0,diff:c=>c.card.difficulty||0,front:c=>stripHtml(fieldsOf(c)[0])};
// bản 163: Duyệt thẻ kiểu Anki. Máy tính: thanh bên (deck/trạng thái/tag) + bảng nhiều cột + khung sửa. Điện thoại: danh sách gọn + 3 ô lọc.
// Danh sách chỉ vẽ các dòng đang nhìn thấy nên cuộn hết hàng ngàn thẻ vẫn mượt.
const BRC=new WeakMap();
function brInfo(c){let o=BRC.get(c);if(!o){const [f,b]=fieldsOf(c);o={f:prevTxt(f),b:prevTxt(b)};o.txt=(stripHtml(c.front)+' '+stripHtml(c.back)+' '+(c.tags||'')).toLowerCase();BRC.set(c,o)}return o}
const BSTATES=()=>[['',L('Mọi trạng thái','Any state')],['is:new',L('Thẻ mới','New')],['is:learn',L('Đang học','Learning')],['is:review',L('Thẻ ôn','Review')],['is:due',L('Đến hạn','Due')],['is:suspended',L('Tạm ẩn','Suspended')],['is:leech',L('Khó nhớ (leech)','Leech')],['is:buried',L('Để mai','Buried')],['rated:1',L('Hôm nay đã ôn','Reviewed today')],['added:1',L('Thêm hôm nay','Added today')],['added:7',L('Thêm 7 ngày qua','Added this week')],['prop:lapses>=3',L('Quên từ 3 lần','Lapses ≥ 3')]];
const BCOLS=()=>[['front',L('Mặt trước','Front')],['back',L('Mặt sau','Back')],['deck','Deck'],['due',L('Đến hạn','Due')],['ivl',L('Khoảng','Ivl')],['diff',L('Độ khó','Diff')],['reps',L('Ôn','Revs')],['lapses',L('Quên','Lapses')],['created',L('Ngày thêm','Added')]];
async function browse(){
  const wide=matchMedia('(min-width:900px)').matches;
  if(!(BR.ms instanceof Set))BR.ms=new Set();const ms=BR.ms;const pick=BR.pick;
  const st=await ankiState();const deckName={};st.decks.forEach(d=>deckName[d.id]=d.name);
  const byId=new Map(st.cards.map(c=>[c.id,c]));[...ms].forEach(id=>{if(!byId.has(id))ms.delete(id)});
  // đếm deck (gồm deck con) và tag
  const dcnt={},tcnt={};st.cards.forEach(c=>{const n=deckName[c.deck]||'';const p=n.split('::');for(let i=1;i<=p.length;i++){const k=p.slice(0,i).join('::');dcnt[k]=(dcnt[k]||0)+1}
    (c.tags||'').split(/\s+/).forEach(t=>{if(t)tcnt[t]=(tcnt[t]||0)+1})});
  const dnames=Object.keys(dcnt).filter(Boolean).sort((a,b)=>a.localeCompare(b));if(BR.deck&&!dcnt[BR.deck])BR.deck='';
  const tags=Object.keys(tcnt).sort((a,b)=>a.localeCompare(b));if(BR.tag&&!tcnt[BR.tag])BR.tag='';
  if(!(BR.fold instanceof Set))BR.fold=new Set();
  const fd=s=>`<option value="">${s}</option>`;
  const side=wide?`<aside class="bside card">
     <div class="bsh">${L('Deck','Decks')}</div><button class="bsi ${!BR.deck?'on':''}" data-bd=""><span class="grow">${L('Tất cả','All')}</span><i>${st.cards.length}</i></button>
     ${dnames.map(n=>{const p=n.split('::');const par=p.slice(0,-1);for(let i=1;i<=par.length;i++)if(BR.fold.has(par.slice(0,i).join('::')))return '';const kids=dnames.some(x=>x.startsWith(n+'::'));
       return `<button class="bsi ${BR.deck===n?'on':''}" data-bd="${esc(n)}" style="padding-left:${8+(p.length-1)*14}px">${kids?`<b class="bfold" data-bf="${esc(n)}">${BR.fold.has(n)?'▸':'▾'}</b>`:'<b class="bfold"></b>'}<span class="grow">${esc(p[p.length-1])}</span><i>${dcnt[n]}</i></button>`}).join('')}
     <div class="bsh">${L('Trạng thái','State')}</div>${BSTATES().map(([v,t])=>`<button class="bsi ${(BR.st||'')===v?'on':''}" data-bs="${esc(v)}"><span class="grow">${t}</span></button>`).join('')}
     ${tags.length?`<div class="bsh">Tags</div><button class="bsi ${!BR.tag?'on':''}" data-bt=""><span class="grow">${L('Mọi tag','Any tag')}</span></button>${tags.map(t=>`<button class="bsi ${BR.tag===t?'on':''}" data-bt="${esc(t)}"><span class="grow">${esc(t)}</span><i>${tcnt[t]}</i></button>`).join('')}`:''}
   </aside>`:'';
  shell(`${header()}<div class="browse ${wide?'wide':''}">${side}<div class="blist card">
    <input class="field" id="bq" placeholder="${esc(L('Tìm: chữ, deck:"Tên", is:new, is:due, is:suspended, is:leech, tag:x, added:7, rated:1, prop:ivl>30','Search: text, deck:"Name", is:new, is:due, is:suspended, is:leech, tag:x, added:7, rated:1, prop:ivl>30'))}" value="${esc(BR.q)}">
    <div class="bfil"><select class="field sm" id="bdeck">${fd(L('Tất cả deck','All decks')+' · '+st.cards.length)}${dnames.map(n=>`<option value="${esc(n)}" ${BR.deck===n?'selected':''}>${esc(n.split('::').join(' › '))} · ${dcnt[n]}</option>`).join('')}</select>
      <select class="field sm" id="bstate">${BSTATES().map(([v,t])=>`<option value="${esc(v)}" ${(BR.st||'')===v?'selected':''}>${t}</option>`).join('')}</select>
      ${tags.length?`<select class="field sm" id="btag">${fd(L('Mọi tag','Any tag'))}${tags.map(t=>`<option value="${esc(t)}" ${BR.tag===t?'selected':''}>${esc(t)} · ${tcnt[t]}</option>`).join('')}</select>`:''}</div>
    <div class="row bbar">${wide?'':`<select class="field sm" id="bsort">${BCOLS().map(([k,t])=>`<option value="${k}" ${BR.sort===k?'selected':''}>${t}</option>`).join('')}</select>
      <button class="iconbtn sm" id="bdir" aria-label="${L('Đảo thứ tự','Reverse')}">${BR.desc?'↓':'↑'}</button>`}<span class="tiny grow" id="bcount"></span>
      ${wide?'':`<button class="btn line sm" id="bpick">${pick?L('Xong','Done'):L('Chọn nhiều','Select')}</button>`}<button class="btn line sm" id="badd">${L('+ Thêm','+ Add')}</button></div>
    <div class="bulk" id="bulk" hidden><button class="btn line sm" id="ball">${L('Chọn tất cả','Select all')}</button><button class="btn line sm" id="bnone">${L('Bỏ chọn','Clear')}</button><span class="tiny" id="bpn"></span><span class="grow"></span>
      <select class="field sm" id="bact"><option value="">${L('Làm gì với thẻ đã chọn…','Action for selected…')}</option><option value="deck">${L('Đổi deck','Change deck')}</option><option value="susp">${L('Tạm ẩn','Suspend')}</option><option value="unsusp">${L('Bỏ tạm ẩn','Unsuspend')}</option><option value="tag">${L('Thêm tag','Add tag')}</option><option value="untag">${L('Bỏ tag','Remove tag')}</option><option value="due">${L('Đặt ngày đến hạn','Set due date')}</option><option value="forget">${L('Học lại từ đầu','Reset to new')}</option><option value="del">${L('Xóa','Delete')}</option></select></div>
    <div id="brows" class="${wide?'btable':'bphone'}" tabindex="0">${wide?`<div class="bhead">${BCOLS().map(([k,t])=>`<button class="bc c-${k} ${BR.sort===k?'on':''}" data-sort="${k}">${t}${BR.sort===k?(BR.desc?' ↓':' ↑'):''}</button>`).join('')}</div>`:''}<div id="bspace"></div></div>
    ${wide?`<p class="tiny bhint">${L('Bấm chọn 1 thẻ, giữ Ctrl để chọn thêm, giữ Shift để chọn cả đoạn. ↑ ↓ để đi qua thẻ, Ctrl+A chọn hết.','Click to select, Ctrl to add, Shift for a range. ↑ ↓ to move, Ctrl+A for all.')}</p>`:''}
    </div><div class="bedit card" id="bedit"><div class="tiny">${L('Chọn một thẻ để xem và sửa.','Pick a card to view and edit.')}</div></div></div>`);
  const RH=wide?36:68;const box=$('#brows'),space=$('#bspace');
  let list=[];
  const fmtD=t=>t?new Date(t).toLocaleDateString(L('vi-VN','en-GB'),{day:'2-digit',month:'2-digit',year:'2-digit'}):'';
  const cell=(c,i)=>{const o=brInfo(c),k=c.card;const due=c.card.state===0?L('mới','new'):fmtD(k.due);
    if(!wide)return `<div class="brow ${BR.sel===c.id?'on':''} ${ms.has(c.id)?'pk':''} ${c.susp?'susp':''}" data-i="${i}" style="top:${i*RH}px">${pick?`<input type="checkbox" class="bpk" tabindex="-1" ${ms.has(c.id)?'checked':''}>`:''}<div class="bt"><span class="bf jp">${esc(o.f.slice(0,60))}</span><span class="bb">${esc(o.b.slice(0,90))}</span><span class="tiny">${esc(deckName[c.deck]||'')} · ${due}${c.susp?' · '+L('tạm ẩn','suspended'):''}</span></div></div>`;
    return `<div class="brow tr ${BR.sel===c.id?'on':''} ${ms.has(c.id)?'pk':''} ${c.susp?'susp':''}" data-i="${i}" style="top:${i*RH}px"><span class="c-front jp">${esc(o.f.slice(0,60))}</span><span class="c-back">${esc(o.b.slice(0,80))}</span><span class="c-deck">${esc((deckName[c.deck]||'').split('::').pop())}</span><span class="c-due">${due}</span><span class="c-ivl">${k.state===2?(k.scheduled_days||0)+L('n','d'):''}</span><span class="c-diff">${k.state?Math.round((k.difficulty||0)*10)/10:''}</span><span class="c-reps">${k.reps||0}</span><span class="c-lapses">${k.lapses||0}</span><span class="c-created">${fmtD(createdAt(c))}</span></div>`};
  const paint=()=>{const h=box.clientHeight||600,top=Math.max(0,box.scrollTop-space.offsetTop);const a=Math.max(0,Math.floor(top/RH)-8),b=Math.min(list.length,Math.ceil((top+h)/RH)+8);
    let s='';for(let i=a;i<b;i++)s+=cell(list[i],i);space.innerHTML=s};
  const counts=()=>{$('#bcount').textContent=L(`${list.length} thẻ`,`${list.length} cards`)+(ms.size>1||pick?L(` · ${ms.size} đã chọn`,` · ${ms.size} selected`):'');
    const bl=$('#bulk');bl.hidden=!(pick||ms.size>1);$('#bpn').textContent=L(`${ms.size} đã chọn`,`${ms.size} selected`)};
  const draw=keep=>{const bq=$('#bq');if(bq)BR.q=bq.value;const q=[BR.q.trim(),BR.st||'',BR.tag?`tag:"${BR.tag}"`:''].filter(Boolean).join(' ');
    const inDeck=c=>{if(!BR.deck)return true;const n=deckName[c.deck]||'';return n===BR.deck||n.startsWith(BR.deck+'::')};
    list=st.cards.filter(c=>inDeck(c)&&(!q||matchCard(c,q,deckName)));
    const f=BR.sort==='back'?(c=>brInfo(c).b):BR.sort==='deck'?(c=>deckName[c.deck]||''):BR.sort==='front'?(c=>brInfo(c).f):(SORTS[BR.sort]||SORTS.created);
    const key=new Map(list.map(c=>[c,f(c)]));list.sort((a,b)=>{const x=key.get(a),y=key.get(b);const r=typeof x==='string'?x.localeCompare(y,'ja'):x-y;return BR.desc?-r:r});
    // bản 235: mở từ đề (Duyệt) thì thẻ liên quan nhất lên đầu: mặt trước đúng chữ đó, rồi bắt đầu bằng chữ đó, rồi có chứa, cuối cùng chỉ khớp ở mặt sau
    if(BR.rel&&BR.q.trim()===BR.rel){const w=hira(vqNorm(BR.rel)),rk=new Map(list.map(c=>{const k=hira(vqNorm(brKey(c)));return [c,[k===w?0:k.startsWith(w)?1:k.includes(w)?2:3,k.length]]}));
      list.sort((a,b)=>{const x=rk.get(a),y=rk.get(b);return x[0]-y[0]||x[1]-y[1]})}
    space.style.height=(list.length*RH)+'px';if(!keep)box.scrollTop=0;
    if(!list.length)space.innerHTML=`<div class="empty">${dog('','','search')}${L('Không tìm thấy thẻ nào.','No cards found.')}</div>`;else paint();counts()};
  box.onscroll=()=>{BR.top=box.scrollTop;requestAnimationFrame(paint)};
  const open=(c,quiet)=>{BR.sel=c.id;editCard(c,st,()=>{dropState();browse()},quiet)};
  const idx=id=>list.findIndex(c=>c.id===id);
  const show=i=>{const o=space.offsetTop,hh=wide?o:0;if(i*RH+o-hh<box.scrollTop)box.scrollTop=i*RH+o-hh;else if((i+1)*RH+o>box.scrollTop+box.clientHeight)box.scrollTop=(i+1)*RH+o-box.clientHeight};
  let lp=null;
  space.onclick=e=>{const r=e.target.closest('.brow');if(!r)return;const i=+r.dataset.i,c=list[i];if(!c)return;
    if(pick){ms.has(c.id)?ms.delete(c.id):ms.add(c.id);paint();counts();return}
    if(wide&&(e.ctrlKey||e.metaKey)){ms.has(c.id)?ms.delete(c.id):ms.add(c.id);BR.anchor=i;BR.sel=c.id;paint();counts();if(ms.size===1)open(list.find(x=>ms.has(x.id)),true);return}
    if(wide&&e.shiftKey&&BR.anchor!=null){const a=Math.min(BR.anchor,i),b=Math.max(BR.anchor,i);ms.clear();for(let k=a;k<=b;k++)ms.add(list[k].id);BR.sel=c.id;paint();counts();return}
    ms.clear();ms.add(c.id);BR.anchor=i;BR.sel=c.id;paint();counts();open(c)};
  // điện thoại: chạm giữ để bắt đầu chọn nhiều
  if(!wide){space.onpointerdown=e=>{const r=e.target.closest('.brow');if(!r||pick)return;clearTimeout(lp);lp=setTimeout(()=>{const c=list[+r.dataset.i];if(!c)return;BR.pick=true;ms.clear();ms.add(c.id);if(navigator.vibrate)navigator.vibrate(15);browse()},550)};
    space.onpointerup=space.onpointercancel=space.onpointermove=e=>{if(e.type!=='pointermove'||Math.abs(e.movementY)>3)clearTimeout(lp)};
    space.oncontextmenu=e=>e.preventDefault()}
  box.onkeydown=e=>{if(!list.length)return;const i=idx(BR.sel);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const j=Math.max(0,Math.min(list.length-1,(i<0?-1:i)+(e.key==='ArrowDown'?1:-1)));const c=list[j];
      if(e.shiftKey){ms.add(c.id)}else{ms.clear();ms.add(c.id);BR.anchor=j}BR.sel=c.id;show(j);paint();counts();clearTimeout(box._t);box._t=setTimeout(()=>open(c,true),120)}
    else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();list.forEach(c=>ms.add(c.id));paint();counts()}
    else if(e.key==='Escape'){ms.clear();if(BR.sel)ms.add(BR.sel);paint();counts()}};
  let t=null;$('#bq').oninput=()=>{clearTimeout(t);t=setTimeout(()=>draw(),180)};
  if(wide){$$('[data-sort]').forEach(b=>b.onclick=()=>{const k=b.dataset.sort;if(BR.sort===k)BR.desc=!BR.desc;else{BR.sort=k;BR.desc=!['front','back','deck'].includes(k)}browse()});
    $$('[data-bd]').forEach(b=>b.onclick=e=>{const f=e.target.closest('[data-bf]');if(f&&f.dataset.bf){const n=f.dataset.bf;BR.fold.has(n)?BR.fold.delete(n):BR.fold.add(n);browse();return}BR.deck=b.dataset.bd;BR.top=0;browse()});
    $$('[data-bs]').forEach(b=>b.onclick=()=>{BR.st=b.dataset.bs;BR.top=0;browse()});$$('[data-bt]').forEach(b=>b.onclick=()=>{BR.tag=b.dataset.bt;BR.top=0;browse()})}
  $('#bdeck').onchange=e=>{BR.deck=e.target.value;draw()};$('#bstate').onchange=e=>{BR.st=e.target.value;draw()};if($('#btag'))$('#btag').onchange=e=>{BR.tag=e.target.value;draw()};
  if(!wide){
    $('#bsort').onchange=e=>{BR.sort=e.target.value;draw()};$('#bdir').onclick=e=>{BR.desc=!BR.desc;e.currentTarget.textContent=BR.desc?'↓':'↑';draw()};
    $('#bpick').onclick=()=>{BR.pick=!BR.pick;if(!BR.pick)ms.clear();browse()}}
  $('#badd').onclick=()=>addCards();
  $('#ball').onclick=()=>{list.forEach(c=>ms.add(c.id));paint();counts()};
  $('#bnone').onclick=()=>{ms.clear();if(pick){BR.pick=false;browse();return}paint();counts()};
  $('#bact').onchange=async e=>{const act=e.target.value;e.target.value='';if(!act||!ms.size)return;
      const sel=st.cards.filter(c=>ms.has(c.id));let ch=null;
      if(act==='deck'){const names=st.decks.map(d=>d.name).sort();const nm=prompt(L('Gõ tên deck đích:','Target deck name:')+'\n'+names.join('\n'));const d=st.decks.find(x=>x.name===nm);if(!d)return;ch=c=>{c.deck=d.id}}
      else if(act==='susp')ch=c=>{c.susp=1};else if(act==='unsusp')ch=c=>{c.susp=0};
      else if(act==='tag'||act==='untag'){const tg=(prompt(L('Tag:','Tag:'))||'').trim();if(!tg)return;ch=c=>{const s=new Set((c.tags||'').split(/\s+/).filter(Boolean));act==='tag'?s.add(tg):s.delete(tg);c.tags=[...s].join(' ')}}
      else if(act==='due'){const n=prompt(L('Đến hạn sau bao nhiêu ngày? (0 = hôm nay, có thể ghi 3-7)','Due in how many days? (0 = today, ranges like 3-7)'),'0');if(n==null)return;const m=String(n).match(/^(\d+)(?:-(\d+))?$/);if(!m)return;const a=+m[1],b=m[2]?+m[2]:a;
        ch=c=>{const dd=a+Math.floor(Math.random()*(b-a+1));if(c.card.state===0){c.card.stability=c.card.stability||1;c.card.difficulty=c.card.difficulty||5;c.card.last_review=new Date()}c.card.state=2;c.card.scheduled_days=Math.max(dd,1);c.card.due=new Date(dayEnd()-864e5+dd*864e5+3600e3);c.appAt=Date.now()}}
      else if(act==='forget'){if(!confirm(L(`Đưa ${sel.length} thẻ về thẻ mới?`,`Reset ${sel.length} cards?`)))return;ch=c=>{c.card=emptyCard();c.appAt=Date.now()}}
      else if(act==='del'){if(!confirm(L(`Xóa ${sel.length} thẻ? Không hoàn tác được.`,`Delete ${sel.length} cards? This cannot be undone.`)))return;for(const c of sel)await ANKI.del('cards',c.id);ms.clear();BR.sel=null;toast(L('Đã xóa','Deleted'));dropState();return browse()}
      sel.forEach(c=>{ch(c);c.edited=c.edited||0});await ANKI.putMany('cards',sel);toast(L(`Đã cập nhật ${sel.length} thẻ`,`Updated ${sel.length} cards`));dropState();browse()};
  draw(true);box.scrollTop=BR.top||0;paint();
  // bản 233: Duyệt từ đề thì mở luôn thẻ đầu danh sách (một thẻ hay nhiều thẻ)
  if(BR.one){BR.one=0;if(list.length&&!pick)BR.sel=list[0].id}
  if(BR.sel&&!pick){const c=byId.get(BR.sel);if(c)open(c,true)}
}
async function editCard(c,st,done,quiet){
  const box=$('#bedit');if(!box||!c)return;
  const [f,b]=fieldsOf(c);const decks=st.decks.slice().sort((a,b)=>a.name.localeCompare(b.name));
  const rev=await ANKI.getRev(c.id);const logs=rev?rev.logs:[];
  const k=c.card;const stName=[L('Mới','New'),L('Đang học','Learning'),L('Ôn','Review'),L('Học lại','Relearning')][k.state]||'';
  const ca=createdAt(c);
  box.innerHTML=`<div class="row bedhead"><button class="iconbtn sm mob" id="eclose" aria-label="${L('Quay lại','Back')}">${I.back}</button><div class="grow" style="font-weight:800">${L('Sửa thẻ','Edit card')}</div></div>
   <label class="lab">Deck<select class="field" id="edeck">${decks.map(d=>`<option value="${esc(d.id)}" ${d.id===c.deck?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label>
   <label class="lab">${L('Mặt trước (HTML)','Front (HTML)')}<textarea class="field mono" id="ef" rows="3">${esc(f)}</textarea></label>
   <label class="lab">${L('Mặt sau (HTML)','Back (HTML)')}<textarea class="field mono" id="eb" rows="7">${esc(b)}</textarea></label>
   <label class="lab">Tags<input class="field" id="etag" value="${esc(c.tags||'')}"></label>
   <div class="row wrapbtn" style="margin-top:12px"><button class="btn bee" id="esave">${L('Lưu','Save')}</button><button class="btn line" id="esusp">${c.susp?L('Bỏ tạm ẩn','Unsuspend'):L('Tạm ẩn','Suspend')}</button><button class="btn line" id="eforget">${L('Học lại từ đầu','Reset')}</button><button class="btn line" id="edel" style="color:var(--ng)">${L('Xóa','Delete')}</button></div>
   <div class="h">${L('Xem trước','Preview')}</div><div class="preview jp" id="eprev">${backHTML(c)}</div>
   <div class="h">${L('Thông tin thẻ','Card info')}</div>
   <div class="cinfo">
    <span>${L('Trạng thái','State')}</span><b>${stName}${c.susp?' · '+L('tạm ẩn','suspended'):''}</b>
    <span>${L('Ngày thêm','Added')}</span><b>${ca?new Date(ca).toLocaleDateString(L('vi-VN','en-GB')):'—'}</b>
    <span>${L('Đến hạn','Due')}</span><b>${k.state===0?'—':new Date(k.due).toLocaleString(L('vi-VN','en-GB'))}</b>
    <span>${L('Khoảng cách','Interval')}</span><b>${k.scheduled_days||0} ${L('ngày','days')}</b>
    <span>${L('Độ ổn định','Stability')}</span><b>${(+k.stability||0).toFixed(1)} ${L('ngày','days')}</b>
    <span>${L('Độ khó','Difficulty')}</span><b>${k.difficulty?Math.round((k.difficulty-1)/9*100)+'%':'—'}</b>
    <span>${L('Khả năng nhớ','Retrievability')}</span><b>${k.state===0?'—':Math.round(retr(c,Date.now())*100)+'%'}</b>
    <span>${L('Số lần ôn','Reviews')}</span><b>${logs.length||k.reps||0}</b>
    <span>${L('Số lần quên','Lapses')}</span><b>${k.lapses||0}</b>
    <span>${L('Tổng thời gian','Total time')}</span><b>${Math.round(logs.reduce((a,l)=>a+(l[4]||0),0)/1000)} ${L('giây','s')}</b></div>
   ${logs.length?`<div class="revlog"><div class="rh"><span>${L('Ngày','Date')}</span><span>${L('Loại','Type')}</span><span>${L('Chấm','Rating')}</span><span>${L('Khoảng','Ivl')}</span></div>${logs.slice().reverse().map(l=>`<div><span>${new Date(l[0]).toLocaleString(L('vi-VN','en-GB'),{dateStyle:'short',timeStyle:'short'})}</span><span>${[L('Học','Learn'),L('Ôn','Review'),L('Học lại','Relearn'),L('Lọc','Filtered'),L('Sửa tay','Manual')][l[3]]||''}</span><b class="${l[1]===1?'ng':'okc'}">${l[1]===1?L('Quên','Again'):l[1]===2?L('Khó','Hard'):l[1]===3?L('Nhớ','Good'):L('Dễ','Easy')}</b><span>${fmtIvl(l[2])}</span></div>`).join('')}</div>`:''}`;
  ANKI.hydrate($('#eprev'));
  document.body.classList.add('editing');
  if(!quiet)window.scrollTo(0,0);
  $('#eclose').onclick=()=>{document.body.classList.remove('editing');BR.sel=null;$$('.brow.on').forEach(x=>x.classList.remove('on'))};
  const upd=async(ch)=>{Object.assign(c,ch);c.edited=1;await ANKI.put('cards',c);toast(L('Đã lưu','Saved'));done()};
  $('#esave').onclick=()=>{const nf=$('#ef').value,nb=$('#eb').value;
    upd({deck:$('#edeck').value,tags:$('#etag').value.trim(),fl:isSimple(c)?[nf,nb].concat(c.fl.slice(2)):c.fl,front:nf,back:nf+'<hr id=answer>'+nb})};
  $('#esusp').onclick=()=>upd({susp:c.susp?0:1});
  $('#eforget').onclick=()=>{if(confirm(L('Đưa thẻ này về thẻ mới?','Reset this card to new?')))upd({card:emptyCard(),appAt:Date.now()})};
  $('#edel').onclick=async()=>{if(!confirm(L('Xóa thẻ này?','Delete this card?')))return;await ANKI.del('cards',c.id);BR.sel=null;document.body.classList.remove('editing');toast(L('Đã xóa','Deleted'));done()};
}
function glow(stage,ok){if(!stage)return;const d=document.createElement('div');d.className='glow '+(ok?'ok':'ng');stage.appendChild(d);setTimeout(()=>d.remove(),700)}
// chó ong thỉnh thoảng bay ngang màn hình (không bay khi đang học hay làm đề)
const FLYBY=(()=>{let t=null;
  function go(){if(!document.hidden&&!AK&&!SS&&DATA&&!document.querySelector('.veil')&&!document.getElementById('intro')){
      const d=document.createElement('div');d.className='flyby'+(Math.random()<.5?' rtl':'');d.style.setProperty('--y',(12+Math.random()*55)+'vh');d.innerHTML=dog('fb');document.body.appendChild(d);setTimeout(()=>SFX.play('buzz'),1800);setTimeout(()=>d.remove(),9000)}
    t=setTimeout(go,(70+Math.random()*110)*1000)}
  return {start(){if(!t)t=setTimeout(go,25000)}}})();
// sửa thẻ ngay trong lúc học, xong quay lại đúng thẻ đó
function quickEdit(it){
  const [f,b]=fieldsOf(it);const v=document.createElement('div');v.className='veil';
  v.innerHTML=`<div class="panel"><div class="row" style="margin-bottom:8px"><div class="grow" style="font-weight:800;font-size:18px">${L('Sửa thẻ','Edit card')}</div><button class="iconbtn" id="qx" aria-label="Close">${I.x}</button></div>
   <label class="lab">${L('Mặt trước','Front')}<textarea class="field mono" id="qf" rows="2">${esc(f)}</textarea></label>
   <label class="lab">${L('Mặt sau','Back')}<textarea class="field mono" id="qb" rows="8">${esc(b)}</textarea></label>
   <label class="lab">Tags<input class="field" id="qt" value="${esc(it.tags||'')}"></label>
   <div class="row wrapbtn" style="margin-top:14px"><button class="btn bee grow" id="qs">${L('Lưu và học tiếp','Save and continue')}</button><button class="btn line" id="qsu">${it.susp?L('Bỏ ẩn','Unsuspend'):L('Ẩn thẻ này','Suspend')}</button></div>
   <div class="ohint">${L('Mặt sau viết HTML như trong Anki: &lt;br&gt; để xuống dòng.','Back uses HTML like Anki: &lt;br&gt; for a new line.')}</div></div>`;
  const close=()=>{v.remove()};
  v.onclick=e=>{if(e.target===v)close()};v.querySelector('#qx').onclick=close;
  v.querySelector('#qs').onclick=async()=>{const nf=v.querySelector('#qf').value,nb=v.querySelector('#qb').value;
    Object.assign(it,{tags:v.querySelector('#qt').value.trim(),fl:isSimple(it)?[nf,nb].concat(it.fl.slice(2)):it.fl,front:nf,back:nf+'<hr id=answer>'+nb,edited:1});
    try{await ANKI.put('cards',it);toast(L('Đã lưu','Saved'))}catch(e){toast(L('Không lưu được','Could not save'))}
    close();const show=AK&&AK.show;renderAnki();if(show){const fc=$('#fc');if(fc){AK.show=true;fc.classList.add('flip');$('#stage')&&$('#stage').classList.add('shown')}}};
  v.querySelector('#qsu').onclick=async()=>{it.susp=it.susp?0:1;await ANKI.put('cards',it).catch(()=>{});close();if(it.susp){toast(L('Đã ẩn thẻ','Card suspended'));AK.list.splice(AK.i,1);AK.show=false}renderAnki()};
  document.body.appendChild(v);
}
function fmtIvl(d){if(d==null)return '';if(d<0){const s=-d;return s<3600?Math.round(s/60)+L(' phút','m'):Math.round(s/3600)+L(' giờ','h')}if(d===0)return '';return d<30?d+L(' ngày','d'):d<365?(d/30).toFixed(1)+L(' tháng','mo'):(d/365).toFixed(1)+L(' năm','y')}

/* ---------- học ---------- */
function startAnki(deckSet,name){
  ankiState().then(st=>{
    const q=ankiQueue(st.cards,deckSet,st.decks,name);
    let list;const R=q.rev.slice(),N=q.fresh.slice();
    if(q.mix==='before')list=N.concat(R);else if(q.mix==='after')list=R.concat(N);
    else{list=[];while(R.length||N.length){const k=Math.max(1,Math.round(R.length/Math.max(1,N.length)));for(let i=0;i<k&&R.length;i++)list.push(R.shift());if(N.length)list.push(N.shift())}}
    list=q.learn.concat(list);
    if(!list.length){toast(L('Deck này hết thẻ để học hôm nay','Nothing left in this deck today'));return}
    AK={list,i:0,show:false,a:0,g:0,hist:[],title:name?name.split('::').pop():'',decks:st.decks,t0:Date.now()};render();
  });
}
// cho phép dán cả hai mặt vào ô mặt trước, ngăn bằng <hr id=answer>: mặt trước chỉ hiện phần trên
function frontOnly(f){return String(f).split(/<hr id=["']?answer["']?\s*\/?>/i)[0]}
function backHTML(it){
  const parts=String(it.back).split(/<hr id=["']?answer["']?\s*\/?>/i);
  if(parts.length<2)return it.back;
  const ans=parts.slice(1).join('').replace(/^(\s*<br\s*\/?>)+/i,'').replace(/(<br\s*\/?>\s*){3,}/gi,'<br><br>');
  return `<div class="q">${parts[0]}</div><hr><div class="ans">${ans}</div>`;
}
function reviveA(c){const o=Object.assign({},c);o.due=new Date(c.due);if(c.last_review)o.last_review=new Date(c.last_review);return o}
const FS={};
function fsFor(P){const k=P.ret+'|'+P.maxIvl+'|'+P.w;
  if(!FS[k]){const o={request_retention:P.ret,maximum_interval:P.maxIvl,enable_fuzz:true,enable_short_term:false};const w=String(P.w||'').split(/[\s,]+/).map(Number).filter(x=>!isNaN(x)&&String(x)!=='');if(w.length>=17)o.w=w;FS[k]=FSRS.fsrs(FSRS.generatorParameters(o))}return FS[k]}
// lịch như Anki: các bước học/học lại theo phút, còn lại để FSRS tính
function schedule(card,g,P){
  const now=new Date();const prev=card.state;const step=card.lstep||0;
  const nx=fsFor(P).repeat(reviveA(card),now)[g].card;
  const out=Object.assign({},nx);delete out.pp;const min=m=>new Date(now.getTime()+m*60000);
  const day=(d)=>{out.state=2;out.scheduled_days=d;out.due=new Date(now.getTime()+d*864e5);out.lstep=0};
  if(prev===0||prev===1){const S_=P.learn;
    if(g===1){if(S_.length){out.state=1;out.lstep=0;out.due=min(S_[0]);out.scheduled_days=0}else day(Math.max(1,nx.scheduled_days))}
    else{const ns=prev===0?Math.min(1,S_.length):step+1;if(ns<S_.length){out.state=1;out.lstep=ns;out.due=min(S_[ns]);out.scheduled_days=0}else day(Math.max(P.gradIvl,nx.scheduled_days))}}
  else if(prev===2){if(g===1){if(P.relearn.length){out.state=3;out.lstep=0;out.due=min(P.relearn[0]);out.scheduled_days=0}else day(Math.max(P.minLapse,nx.scheduled_days))}}
  else{ // học lại
    if(g===1){out.state=3;out.lstep=0;out.due=min(P.relearn[0]||10);out.scheduled_days=0}
    else{const ns=step+1;if(ns<P.relearn.length){out.state=3;out.lstep=ns;out.due=min(P.relearn[ns])}else day(Math.max(P.minLapse,Math.min(nx.scheduled_days,Math.max(P.minLapse,Math.round(nx.stability||1)))))}}
  return out;
}
const revType=s=>s===2?1:s===3?2:0;
// hộp quà xong ngày (bản 266)
function giftBox(){const d=dayKey(),M=S.tank&&S.tank.fish?S.tank:tank(),g=(M.rwd||{})[d],k=document.getElementById('akb');if(!g||!k||document.getElementById('gbox'))return;
  const el=document.createElement('div');el.id='gbox';el.className='gbox';
  const odds=`<div class="gbox-odds">${TK_TIER.map((x,i)=>`<span class="tktier t${i}">${L(x[0],x[1])} ${String(TK_GIFTW[i]).replace('.',',')}%</span>`).join('')}</div>`;
  const open=()=>{const A=g.fish?tkArt(g.sp,.8,false,g.m):null;el.classList.add('on');el.innerHTML=`<div class="gbox-t">${L('Quà hôm nay','Today’s gift')}</div><span class="tktier t${g.t}">${L(TK_TIER[g.t][0],TK_TIER[g.t][1])}</span>${A?`<div class="tkfp sm ${g.t>=3?'tk-leg':''}"><img src="${A.tail}" alt=""><img src="${A.body}" alt=""><img src="${A.jaw}" alt=""></div>`:`<div class="gbox-ic">${g.k==='c'?'💰':TK_MED[g.k]?'💊':'🦐'}</div>`}<b>${esc(tkGiftTxt(g))}</b>${odds}`};
  if(g.o)open();else{el.innerHTML=`<div class="gbox-t">${L('Xong hết thẻ hôm nay, có quà nè','All cards done, here’s a gift')}</div><button class="gbox-b" id="gopen" aria-label="${L('Mở quà','Open gift')}">🎁</button><div class="tiny muted">${L('Bấm để mở','Tap to open')}</div>${odds}`;
    el.querySelector('#gopen').onclick=()=>{g.o=1;M.rwd=Object.assign({},M.rwd,{[d]:g});M.mt=Date.now();save();try{SFX.play('done')}catch(e){}open()}}
  k.before(el)}
function renderAnki(){
  const it=AK.list[AK.i];
  if(!it){dropState();SFX.play('done');const D=daily();
    // xong hết thẻ hôm nay (không còn thẻ đến hạn) thì cá có bữa lớn
    ankiState().then(st=>{const q=ankiQueue(st.cards,null,st.decks);if(!q.due.length&&!q.fresh.length){if(tkBig()){const C=tkCfg();toast(L(`Xong hết thẻ hôm nay! Thưởng ${XU(C.bcoin)}đ cho bể cá`,`All done today! ${XU(C.bcoin)} coins for the tank`))}tkGift();giftBox()}}).catch(()=>{});shell(`<div class="card center done" style="margin-top:40px">${dog('big done','','done')}<div class="hand praise">${pickOne(PRAISE())}</div><div style="font-size:22px;font-weight:800">${L('Xong rồi!','All done!')}</div><p class="muted">${L(`Xong ${AK.a+AK.g} lượt: ${AK.g} nhớ, ${AK.a} quên.`,`${AK.a+AK.g} reviews: ${AK.g} remembered, ${AK.a} forgot.`)}<br>${L(`Hôm nay: ${D.n} thẻ, ${Math.round(D.ms/60000)} phút.`,`Today: ${D.n} cards, ${Math.round(D.ms/60000)} min.`)}</p><button class="btn bee" id="akb">${L('Về','Back')}</button></div>`,{tabs:false});$('#akb').onclick=()=>{AK=null;TAB='home';render()};
    ankiState(true).then(st=>{const n=debtCards(st).length;const k=document.getElementById('akb');if(!n||!k)return;
      const b=document.createElement('button');b.className='btn line';b.style.cssText='display:block;margin:10px auto 0';b.textContent=L(`Còn nợ ${n} thẻ · trả tiếp`,`${n} cards behind · keep going`);b.onclick=()=>startDebt(0);k.after(b)}).catch(()=>{});return}
  const deck=AK.decks.find(d=>d.id===it.deck);const P=presetOf(deck);
  const left=AK.list.length-AK.i;
  const cnt={n:0,l:0,r:0};AK.list.slice(AK.i).forEach(c=>{const s=c.card.state;if(s===0)cnt.n++;else if(s===2)cnt.r++;else cnt.l++});
  // thanh tiến độ tính theo cả ngày: số lượt đã chấm hôm nay (mọi lần mở) so với số còn lại, không đếm lại từ 0 mỗi lần vào học
  const done=Math.max(daily().n,AK.a+AK.g),tot=done+left;
  full(`<div class="sbar"><button class="iconbtn" id="akq" aria-label="${L('Dừng','Stop')}">${I.x}</button>
     <div class="ttl">${P.showTimer?`<span class="qc"><span id="aktm">0:00</span></span>`:''}</div>
     ${sizeBtnHTML()}<button class="iconbtn" id="akundo" aria-label="${L('Hoàn tác','Undo')}" ${AK.hist.length?'':'disabled'}>${I.undo}</button>
     <button class="iconbtn ${AK.auto?'on':''}" id="akmenu" aria-label="${L('Tùy chọn','More')}">${I.dots}</button>
     <div class="akpop" id="akpop">
       <button id="akauto" class="${S.autoBar!==0?'on':''}">${I.play}<span>${L('Thanh tự lướt','Auto advance bar')}<small>${S.autoBar!==0?L('Đang hiện, bấm để ẩn','Shown, tap to hide'):L('Đang ẩn, bấm để hiện','Hidden, tap to show')}</small></span></button>
       <div class="row"><button id="aksm">A−</button><button id="aksp">A+</button></div>
       <button id="akmu" class="${MUSIC.on?'on':''}">${I.note}<span>${L('Nhạc nền','Music')}</span></button>
       <button id="akedit">${I.pen}<span>${L('Sửa thẻ này','Edit this card')}</span></button>
       ${AK.debt!=null?`<button id="akdebt">${I.gear}<span>${L('Tùy chỉnh trả nợ','Debt settings')}<small>${L('Số thẻ nợ mỗi ngày','Daily debt cards')}</small></span></button>`:''}
     </div></div>
   <div class="prog akprog"><span class="akleft">${AK.debt!=null?`<b class="dbt ${it.card.state===2?'cur':''}">${AK.debt+AK.list.slice(AK.i).filter(c=>c.card.state===2).length}</b> ${L('còn nợ','debt left')}<b class="dbl ${it.card.state===1||it.card.state===3?'cur':''}">${new Set(AK.list.slice(AK.i).filter(c=>c.card.state===1||c.card.state===3).map(c=>c.id)).size}</b> ${L('học lại','relearning')}<span style="display:none">`:''}<b class="cn ${it.card.state===0?'cur':''}">${cnt.n}</b> ${L('mới','new')}<b class="cl ${it.card.state===1||it.card.state===3?'cur':''}">${cnt.l}</b> ${L('đang học','learning')}<b class="cr ${it.card.state===2?'cur':''}">${cnt.r}</b> ${L('ôn','review')}${AK.debt!=null?'</span>':''}</span></div>
   ${autoBarHTML(AK.auto,P.autoQ,P.autoA,P.autoAct,{grade:true})}
   <div class="deckwrap" id="akwrap"><div class="stage" id="stage">${dog('buddy'+(AK.dogAct&&Date.now()-AK.dogAct[1]<500?' '+AK.dogAct[0]:''),'akdog')}<div class="fc ${okColor(deckColor(it.deck,AK.decks))?'dcol':''}" id="fc" style="--dc:${okColor(deckColor(it.deck,AK.decks))||'transparent'}"><div class="face front"><div class="fin">${frontOnly(it.front)}</div></div><div class="face back"><div class="fin">${backHTML(it)}</div></div></div><svg class="aring" id="aring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/></svg></div>
     <div class="gradebar"><button class="gb ng" id="gq">← ${L('Quên','Forgot')}</button><div class="tiny" id="akhint">${L('Chạm thẻ để lật','Tap the card to flip')}<span class="desk"> · ${L('phím cách','space')}</span></div><button class="gb ok" id="gn">${L('Nhớ','Remembered')} →</button></div></div>`);
  ANKI.hydrate($('#fc'));

  const shown0=Date.now();clearInterval(AK.tmr);if(P.showTimer)AK.tmr=setInterval(()=>{const e=$('#aktm');if(!e)return clearInterval(AK.tmr);e.textContent=fmtTime(Math.min(P.capSec,(Date.now()-shown0)/1000))},1000);
  $('#akq').onclick=()=>{clearInterval(AK.tmr);clearTimeout(AK.at);AK=null;dropState();TAB='home';render()};
  $('#akundo').onclick=()=>{SFX.play('undo');undoAnki()};bindSizeBtn();
  $('#aksm').onclick=e=>{e.stopPropagation();S.size=Math.max(0,S.size-1);save();applyLook()};
  $('#aksp').onclick=e=>{e.stopPropagation();S.size=Math.min(SIZES.length-1,S.size+1);save();applyLook()};
  $('#akmu').onclick=e=>{MUSIC.toggle();e.currentTarget.classList.toggle('on',MUSIC.on)};
  $('#akedit').onclick=e=>{e.stopPropagation();$('#akpop').classList.remove('open');quickEdit(it)};
  $('#akmenu').onclick=e=>{e.stopPropagation();$('#akpop').classList.toggle('open')};const akd=$('#akdebt');if(akd)akd.onclick=e=>{e.stopPropagation();$('#akpop').classList.remove('open');ankiState(true).then(st=>gianoDialog(st,null))};
  $('#akpop').onclick=e=>e.stopPropagation();
  document.body.onclick=()=>{const p=$('#akpop');if(p)p.classList.remove('open')};
  $('#akauto').onclick=()=>{S.autoBar=S.autoBar===0?1:0;save();$('#akpop').classList.remove('open');const b=$('#abar');if(b)b.hidden=S.autoBar===0;const e=$('#akauto');e.classList.toggle('on',S.autoBar!==0);e.querySelector('small').textContent=S.autoBar!==0?L('Đang hiện, bấm để ẩn','Shown, tap to hide'):L('Đang ẩn, bấm để hiện','Hidden, tap to show')};
  const fc=$('#fc'),stage=$('#stage');
  let busy=false;
  const ring=(sec)=>{const r=$('#aring');if(!r)return;r.classList.remove('run');void r.getBBox();r.style.setProperty('--t',sec+'s');r.classList.add('run')};
  const flip=()=>{AK.show=true;SFX.play('flip');dogDo($('#akdog'),'buzz');fc.classList.add('flip');stage.classList.add('shown');$('#akwrap').classList.add('shown');
    armA()};
  const armA=()=>{clearTimeout(AK.at);if(!AK.auto)return;ring(P.autoA);AK.at=setTimeout(()=>{if(!AK||AK.list[AK.i]!==it)return;if(P.autoAct==='remind'){SFX.play('tap');dogSay($('#akdog'),L('Anh ơi, chấm thẻ này nè','Time to grade this one'),2500)}else grade(GRADE_OF[P.autoAct]||1)},P.autoA*1000)};
  const armQ=()=>{clearTimeout(AK.at);if(!AK.auto)return;ring(P.autoQ);AK.at=setTimeout(()=>{if(AK&&AK.list[AK.i]===it&&!AK.show)flip()},P.autoQ*1000)};
  const unring=()=>{const r=$('#aring');if(r)r.classList.remove('run')};
  bindAutoBar($('#abar'),{get on(){return AK.auto},set on(v){AK.auto=v;if(v){AK.show?armA():armQ()}else{clearTimeout(AK.at);unring()}},
    get q(){return P.autoQ},get a(){return P.autoA},get act(){return P.autoAct},
    set(k,v){P[k]=v;const PP=presets(),id=String((deck&&deck.cfgId)||'1');PP[id]=Object.assign({},PDEF,PP[id],{[k]:v});savePresets(PP)}});
  armQ();
  const grade=async(g)=>{if(busy)return;busy=true;clearTimeout(AK.at);glow(stage,g>1);SFX.play(g>1?'ok':'ng');clearInterval(AK.tmr);dogDo($('#akdog'),g>1?'hop':'tilt');sprAct($('#akdog'),g>1?'yay':'sad',g>1?900:1300);AK.dogAct=[g>1?'yay':'sad',Date.now()];fc.style.transform='';fc.classList.add(g>1?'fly-r':'fly-l');
    const prev=JSON.parse(JSON.stringify(it));const pos=AK.i;const was=it.card.state;const ms=Math.min(P.capSec*1000,Date.now()-shown0);
    const D=daily();const dsnap=JSON.parse(JSON.stringify(D));
    const dbPrev=was===2&&new Date(prev.card.due).getTime()<dayEnd()-864e5;
    if(hasF)it.card=schedule(it.card,g,P);
    it.appAt=Date.now();
    /* bản 293 (Nhân chọn "Ở lại Kho nợ"): thẻ nợ bấm Quên trong lượt trả nợ mang dấu dbx, học lại xong (về ôn) mới bỏ dấu; thẻ có dấu không vào học ngày mà nằm trong Kho nợ */
    if(it.card.state===2){if(it.dbx)delete it.dbx}else if(AK.debt!=null&&(dbPrev||it.dbx))it.dbx=Date.now();
    // thẻ khó nhớ (leech)
    let leech=false;if(was===2&&g===1){const n=it.card.lapses||0;if(n>=P.leechN&&(n-P.leechN)%Math.max(1,Math.ceil(P.leechN/2))===0){leech=true;const s=new Set((it.tags||'').split(/\s+/).filter(Boolean));s.add('leech');it.tags=[...s].join(' ');if(P.leechAct==='suspend')it.susp=1}}
    const sib=[];if((was===0&&P.buryNew)||(was===2&&P.buryRev)){AK.list.slice(AK.i+1).forEach(c=>{if(c.nid&&c.nid===it.nid&&c.id!==it.id&&c.card.state!==1&&c.card.state!==3){c.buried=dayKey();sib.push(c)}})}
    try{await ANKI.put('cards',it);if(sib.length)await ANKI.putMany('cards',sib)}catch(e){console.error(e);toast(L('Không lưu được thẻ, anh tải lại trang giúp em','Could not save the card, please reload'))}
    try{await ANKI.logReview(it.id,[Date.now(),g,it.card.state===2?it.card.scheduled_days:-Math.round((new Date(it.card.due)-Date.now())/1000),revType(was),ms])}catch(e){console.warn('revlog',e)}
    if(leech)toast(P.leechAct==='suspend'?L('Thẻ khó nhớ, đã tạm ẩn','Leech: card suspended'):L('Thẻ khó nhớ, đã gắn tag leech','Leech: tagged'));
    D.n++;D.ms+=ms;if(g===1)D.again++;
    const wasDebt=was===2&&new Date(prev.card.due).getTime()<dayEnd()-864e5;if(wasDebt)D.dbt=(D.dbt||0)+1;
    // bể cá: học chỉ ra xu (thẻ nợ được nhiều hơn), mồi mua bằng xu
    let tkE=null;if(g>1){const C=tkCfg(),pc=prev.card||{};const el=pc.last_review?(Date.now()-new Date(pc.last_review).getTime())/864e5:0;
      // thẻ khó ra nhiều xu: thẻ nợ, thẻ hay quên, thẻ độ khó cao, thẻ lâu ngày mới ôn lại. Bấm Quên không trừ xu.
      const xc=(wasDebt?C.dcoin:C.coin)+((pc.lapses||0)>=2?C.hardc:0)+((pc.difficulty||0)>=7?C.hardc:0)+(el>=30?C.hardc:0);tkE=tkEarn({c:xc})}
    if(was===0){D.nw[it.deck]=(D.nw[it.deck]||0)+1}else if(was===2&&!wasDebt){D.rv[it.deck]=(D.rv[it.deck]||0)+1}
    save();
    if(g===1)AK.a++;else AK.g++;
    AK.hist.push({pos,prev,g,list:AK.list.slice(),dsnap,sib:sib.map(c=>c.id),tkE});
    if(sib.length){const ids=new Set(sib.map(c=>c.id));const rest=AK.list.slice(AK.i+1).filter(c=>!ids.has(c.id));AK.list=AK.list.slice(0,AK.i+1).concat(rest)}
    if(it.card.state!==2&&!it.susp&&(AK.debt!=null&&it.dbx||new Date(it.card.due)-Date.now()<20*60000)){ // đang học: đưa lại vào hàng theo thời điểm đến hạn
      const due=new Date(it.card.due).getTime();let at=AK.list.length;
      for(let j=AK.i+1;j<AK.list.length;j++){const c=AK.list[j];if((c.card.state===1||c.card.state===3)&&new Date(c.card.due).getTime()>due){at=j;break}}
      if(AK.list.length-AK.i-1<=0||due<=Date.now())at=Math.min(AK.list.length,AK.i+1+Math.min(3,AK.list.length-AK.i-1));
      AK.list.splice(at,0,it)}
    setTimeout(()=>{AK.i++;AK.show=false;renderAnki()},230)};
  let sx=0,sy=0,dx=0,drag=false,moved=false;
  fc.addEventListener('pointerdown',e=>{if(e.target.closest('a,button,input,textarea,select'))return;sx=e.clientX;sy=e.clientY;dx=0;drag=true;moved=false;fc.style.transition='none'});
  fc.addEventListener('pointermove',e=>{if(!drag||!AK.show)return;dx=e.clientX-sx;if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(e.clientY-sy))moved=true;
    if(moved){const dy=e.clientY-sy;const rx=Math.max(-14,Math.min(14,-dy/10)),ry=Math.max(-22,Math.min(22,dx/9));fc.style.transform=`translateX(${dx}px) rotate(${dx/26}deg) rotateY(${180+ry}deg) rotateX(${rx}deg)`;fc.classList.toggle('tint-r',dx>40);fc.classList.toggle('tint-l',dx<-40)}});
  const end=e=>{if(!drag)return;drag=false;fc.style.transition='';fc.classList.remove('tint-r','tint-l');
    if(!AK.show){if(Math.abs(e.clientX-sx)<12&&Math.abs(e.clientY-sy)<12)flip();return}
    if(moved){if(dx>70)return grade(3);if(dx<-70)return grade(1);fc.style.transform='';return}
    if(Math.abs(e.clientY-sy)>12)return;
    const r=stage.getBoundingClientRect();grade(e.clientX>r.left+r.width/2?3:1)};
  $('#gq').onclick=()=>{if(AK.show)grade(1)};$('#gn').onclick=()=>{if(AK.show)grade(3)};
  fc.addEventListener('pointerup',end);fc.addEventListener('pointercancel',()=>{drag=false;fc.style.transform='';fc.style.transition=''});
  AK.key=e=>{if(e.target.closest&&e.target.closest('input,textarea,select'))return;
    if(!AK.show){if(e.key===' '||e.key==='Enter'){e.preventDefault();flip()}}
    else if(e.key==='2'||e.key==='4'){e.preventDefault();grade(+e.key)}
    else if(e.key==='ArrowRight'||e.key==='3'||e.key===' '||e.key==='Enter'){e.preventDefault();grade(3)}
    else if(e.key==='ArrowLeft'||e.key==='1'){e.preventDefault();grade(1)}
    if((e.key==='z'&&(e.ctrlKey||e.metaKey))||e.key==='Backspace'){e.preventDefault();undoAnki()}};
}
async function undoAnki(){
  const h=AK.hist.pop();if(!h)return;
  AK.list=h.list.slice();AK.list[h.pos]=h.prev;AK.i=h.pos;AK.show=false;
  if(h.g===1)AK.a--;else AK.g--;
  S.daily=h.dsnap;tkUnearn(h.tkE);save();
  try{await ANKI.put('cards',h.prev);const r=await ANKI.getRev(h.prev.id);if(r){r.logs.pop();await ANKI.put('revlog',r)}
    if(h.sib&&h.sib.length){const all=await ANKI.all('cards');const back=all.filter(c=>h.sib.includes(c.id));back.forEach(c=>{delete c.buried});await ANKI.putMany('cards',back)}}catch(e){}
  dropState();renderAnki();
}
document.addEventListener('keydown',e=>{if(AK&&AK.key)AK.key(e);else if(FV&&FV.key)FV.key(e);else if(SS&&SS.key&&SS.qs&&document.querySelector('.exsess'))SS.key(e)});

/* ---------- thống kê (giống Anki) ---------- */
const STA={deck:'',range:'m1'};
const DAY=864e5;
function dIdx(t){return Math.floor((t-dayEnd())/DAY)+1} // 0 = hôm nay (tính từ 4h sáng)
function tipAttr(s){return `data-tip="${esc(s)}"`}
function legend(items){return `<div class="lgd">${items.map(([c,l])=>`<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>`}
// biểu đồ cột (có thể chồng); bins: [{label, vals:[...], tip}]
function bars(bins,colors,opt={}){
  const H=opt.h||150,n=bins.length||1,W=Math.max(300,n*6);
  const max=Math.max(1,...bins.map(b=>b.vals.reduce((a,v)=>a+v,0)));
  const bw=W/n,gap=Math.min(2,bw*.25);
  let r='';
  bins.forEach((b,i)=>{let y=H;b.vals.forEach((v,k)=>{if(!v)return;const h=v/max*(H-4);y-=h;r+=`<rect x="${(i*bw+gap/2).toFixed(2)}" y="${y.toFixed(2)}" width="${Math.max(.6,bw-gap).toFixed(2)}" height="${h.toFixed(2)}" fill="${colors[k]}"/>`});
    r+=`<rect class="hit" x="${(i*bw).toFixed(2)}" y="0" width="${bw.toFixed(2)}" height="${H}" ${tipAttr(b.tip)}/>`});
  const xl=opt.xlabels||[bins[0]&&bins[0].label,bins[Math.floor(n/2)]&&bins[Math.floor(n/2)].label,bins[n-1]&&bins[n-1].label];
  return `<div class="chart"><div class="ymax">${fmtN(max)}</div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px"><line x1="0" y1="${H-.5}" x2="${W}" y2="${H-.5}" class="axis"/><line x1="0" y1="4" x2="${W}" y2="4" class="grid"/>${r}</svg><div class="xl">${xl.map(x=>`<span>${esc(x||'')}</span>`).join('')}</div></div>`;
}
const fmtN=n=>n>=1e4?(n/1e3).toFixed(n>=1e5?0:1)+'k':String(Math.round(n));
const fmtD=t=>new Date(t).toLocaleDateString(L('vi-VN','en-GB'),{day:'numeric',month:'numeric'});
const pct=(a,b)=>b?Math.round(a/b*1000)/10+'%':'—';
function hist(vals,edges,labelFn,color){const cnt=new Array(edges.length).fill(0);vals.forEach(v=>{let i=edges.findIndex((e,k)=>v<(edges[k+1]??Infinity));if(i<0)i=edges.length-1;cnt[i]++});
  const tot=vals.length||1;return bars(cnt.map((c,i)=>({label:labelFn(i),vals:[c],tip:`${labelFn(i)}: ${c} ${L('thẻ','cards')} (${pct(c,tot)})`})),[color],{xlabels:[labelFn(0),labelFn(Math.floor(edges.length/2)),labelFn(edges.length-1)]})}

async function stats(){
  shell(`${header()}<div class="card"><div class="sthead">${dog('','','read')}<div class="row wrapbtn stctl grow"><select class="field sm" id="sdeck"></select>
    <div class="seg sm" id="srange">${[['m1',L('1 tháng','1 month')],['m3',L('3 tháng','3 months')],['y1',L('1 năm','1 year')],['all',L('Tất cả','All')]].map(([k,l])=>`<button data-r="${k}" class="${STA.range===k?'on':''}">${l}</button>`).join('')}</div></div></div></div>
    <div id="stbody"><div class="card tiny">${L('Đang tính…','Computing…')}</div></div>`);
  const st=await ankiState();const tree=deckTree(st);
  const names=Object.keys(tree.nodes).sort((a,b)=>a.localeCompare(b));
  $('#sdeck').innerHTML=`<option value="">${L('Toàn bộ bộ sưu tập','Whole collection')}</option>`+names.map(n=>`<option value="${esc(n)}" ${STA.deck===n?'selected':''}>${esc(n)}</option>`).join('');
  $('#sdeck').onchange=e=>{STA.deck=e.target.value;drawStats(st,tree)};
  $$('#srange [data-r]').forEach(b=>b.onclick=()=>{STA.range=b.dataset.r;$$('#srange [data-r]').forEach(x=>x.classList.toggle('on',x===b));drawStats(st,tree)});
  const revRows=await ANKI.all('revlog');STA.rev=revRows;
  drawStats(st,tree);
}
function drawStats(st,tree){
  const body=$('#stbody');if(!body)return;
  const set=STA.deck&&tree.nodes[STA.deck]?nodeSet(st,tree,STA.deck):null;
  const cards=set?st.cards.filter(c=>set.has(c.deck)):st.cards;
  const cid=new Set(cards.map(c=>c.id));
  const logs=[];(STA.rev||[]).forEach(r=>{if(set&&!cid.has(r.id))return;r.logs.forEach(l=>logs.push(l))});
  const now=Date.now(),de=dayEnd(),today0=de-DAY;
  const days=STA.range==='m1'?30:STA.range==='m3'?90:STA.range==='y1'?365:Math.max(30,Math.ceil((today0-Math.min(today0,...logs.map(l=>l[0])))/DAY)+1);
  const C=['var(--s1)','var(--s2)','var(--s3)','var(--s4)','var(--s5)','var(--s6)'];
  // --- hôm nay
  const tl=logs.filter(l=>l[0]>=today0);const tms=tl.reduce((a,l)=>a+(l[4]||0),0);const tAgain=tl.filter(l=>l[1]===1).length;
  const tMat=tl.filter(l=>l[3]===1);const tMatOk=tMat.filter(l=>l[1]>1).length;
  const tLearn=tl.filter(l=>l[3]===0).length,tRe=tl.filter(l=>l[3]===2).length,tRev=tl.filter(l=>l[3]===1).length;
  // --- số thẻ
  const cc={nw:0,ln:0,rl:0,yg:0,mt:0,su:0};cards.forEach(c=>{if(c.susp){cc.su++;return}const s=c.card.state;if(s===0)cc.nw++;else if(s===1)cc.ln++;else if(s===3)cc.rl++;else if((c.card.scheduled_days||0)>=21)cc.mt++;else cc.yg++});
  const ccl=[[L('Mới','New'),cc.nw],[L('Đang học','Learning'),cc.ln],[L('Học lại','Relearning'),cc.rl],[L('Non (<21 ngày)','Young'),cc.yg],[L('Thuộc (≥21 ngày)','Mature'),cc.mt],[L('Tạm ẩn','Suspended'),cc.su]];
  const ctot=cards.length||1;
  // --- sắp đến hạn
  const fd=Math.min(days,365);const fut=new Array(fd).fill(0);let overdue=0;
  cards.forEach(c=>{if(c.susp||c.card.state===0)return;const i=dIdx(new Date(c.card.due).getTime());if(i<0)overdue++;else if(i<fd)fut[i]++});
  const futBins=fut.map((v,i)=>({label:i===0?L('Hôm nay','Today'):'+'+i,vals:[i===0?v+overdue:v],tip:`${i===0?L('Hôm nay','Today'):fmtD(today0+i*DAY)}: ${i===0?v+overdue:v} ${L('thẻ','cards')}`}));
  const futTot=fut.reduce((a,b)=>a+b,0)+overdue;
  // --- lượt ôn mỗi ngày theo loại
  const rv=Array.from({length:days},()=>[0,0,0,0]);const rvT=Array.from({length:days},()=>0);
  logs.forEach(l=>{const i=days-1+dIdx(l[0]);if(i<0||i>=days)return;const t=l[3]===0?0:l[3]===2?1:(l[2]>=21?3:2);if(l[3]>2)return;rv[i][t]++;rvT[i]+=l[4]||0});
  const rvBins=rv.map((v,i)=>{const d=today0-(days-1-i)*DAY;const s=v.reduce((a,b)=>a+b,0);return {label:fmtD(d),vals:v,tip:`${fmtD(d)}: ${s} ${L('lượt','reviews')} · ${Math.round(rvT[i]/60000)} ${L('phút','min')}`}});
  const rvTot=rv.reduce((a,v)=>a+v.reduce((x,y)=>x+y,0),0),rvDays=rv.filter(v=>v.some(Boolean)).length,rvMs=rvT.reduce((a,b)=>a+b,0);
  // --- lịch (heatmap 1 năm)
  const perDay={};logs.forEach(l=>{const i=dIdx(l[0]);perDay[i]=(perDay[i]||0)+1});
  let streak=0;for(let i=0;;i--){if(perDay[i])streak++;else if(i===0)continue;else break}
  const hmMax=Math.max(1,...Object.values(perDay));
  const weeks=53;const start=today0-((weeks-1)*7+new Date(today0).getDay())*DAY;
  let hm='';for(let w=0;w<weeks;w++){for(let d=0;d<7;d++){const t=start+(w*7+d)*DAY;if(t>today0)continue;const i=dIdx(t+3600e3);const v=perDay[i]||0;const lv=v?Math.min(4,Math.ceil(v/hmMax*4)):0;
    hm+=`<rect x="${w*12}" y="${d*12}" width="10" height="10" rx="2" class="hm${lv}" ${tipAttr(`${new Date(t).toLocaleDateString(L('vi-VN','en-GB'))}: ${v} ${L('lượt','reviews')}`)}/>`}}
  // --- khoảng cách, độ khó, độ ổn định, khả năng nhớ
  const rc=cards.filter(c=>!c.susp&&c.card.state!==0);
  const ivls=rc.map(c=>c.card.scheduled_days||0);
  const ivlE=[0,1,2,3,4,5,7,10,14,21,30,45,60,90,120,180,270,365,730];
  const ivlLab=i=>i===ivlE.length-1?'≥'+fmtIvl(ivlE[i]):fmtIvl(ivlE[i])||L('<1 ngày','<1d');
  const dif=rc.filter(c=>c.card.difficulty).map(c=>(c.card.difficulty-1)/9*100);
  const difE=Array.from({length:10},(_,i)=>i*10);
  const stab=rc.map(c=>c.card.stability||0);
  const retrs=rc.map(c=>retr(c,now)*100);const retE=Array.from({length:10},(_,i)=>i*5+50);const retL=i=>i===0?'<55%':retE[i]+'%';
  const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
  // --- theo giờ
  const hr=Array.from({length:24},()=>[0,0]);logs.filter(l=>l[0]>=today0-(days-1)*DAY).forEach(l=>{const h=new Date(l[0]).getHours();hr[h][0]++;if(l[1]>1)hr[h][1]++});
  // --- nút trả lời
  const ab={0:[0,0],1:[0,0],2:[0,0]};logs.filter(l=>l[0]>=today0-(days-1)*DAY&&l[3]<=2).forEach(l=>{const t=l[3]===1?(l[2]>=21?2:1):0;ab[t][0]++;if(l[1]>1)ab[t][1]++});
  // --- thẻ mới thêm
  const ad=new Array(days).fill(0);cards.forEach(c=>{const t=createdAt(c);if(!t)return;const i=days-1+dIdx(t);if(i>=0&&i<days)ad[i]++});
  // --- tỉ lệ nhớ thật
  const tr=(from)=>{const x=logs.filter(l=>l[0]>=from&&l[3]===1);const y=x.filter(l=>l[2]<21&&true),m=x.filter(l=>l[2]>=21);return [x.length,x.filter(l=>l[1]>1).length]};
  const trRows=[[L('Hôm nay','Today'),today0],[L('Hôm qua','Yesterday'),today0-DAY],[L('7 ngày','Last week'),today0-6*DAY],[L('30 ngày','Last month'),today0-29*DAY],[L('1 năm','Last year'),today0-364*DAY],[L('Tất cả','All time'),0]];

  body.innerHTML=`
  <div class="card"><div class="ct">${L('Hôm nay','Today')}</div>
    <p class="small" style="margin:6px 0">${tl.length?L(`Đã học <b>${tl.length}</b> thẻ trong <b>${Math.round(tms/60000)}</b> phút (${(tms/1000/tl.length).toFixed(1)} giây/thẻ).`,`Studied <b>${tl.length}</b> cards in <b>${Math.round(tms/60000)}</b> minutes (${(tms/1000/tl.length).toFixed(1)}s/card).`):L('Hôm nay chưa học thẻ nào.','No cards studied today.')}</p>
    ${tl.length?`<p class="tiny" style="margin:0">${L('Quên','Again')}: ${tAgain} (${pct(tl.length-tAgain,tl.length)} ${L('đúng','correct')}) · ${L('Học','Learn')}: ${tLearn} · ${L('Ôn','Review')}: ${tRev} · ${L('Học lại','Relearn')}: ${tRe}${tMat.length?` · ${L('Tỉ lệ nhớ thẻ ôn','Review pass rate')}: ${pct(tMatOk,tMat.length)}`:''}</p>`:''}</div>
  <div class="stgrid">
  <div class="card"><div class="ct">${L('Sắp đến hạn','Future due')}</div>${bars(futBins,['var(--s1)'])}
    <div class="kv"><span>${L('Tổng','Total')}</span><b>${futTot}</b><span>${L('Trung bình','Average')}</span><b>${Math.round(futTot/fd)} ${L('thẻ/ngày','cards/day')}</b><span>${L('Ngày mai','Tomorrow')}</span><b>${fut[1]||0} ${L('thẻ','cards')}</b><span>${L('Quá hạn','Overdue')}</span><b>${overdue}</b></div></div>
  <div class="card"><div class="ct">${L('Số lượt ôn','Reviews')}</div>${legend([[C[1],L('Học','Learn')],[C[2],L('Học lại','Relearn')],[C[3],L('Non','Young')],[C[4],L('Thuộc','Mature')]])}${bars(rvBins,[C[1],C[2],C[3],C[4]])}
    <div class="kv"><span>${L('Số ngày có học','Days studied')}</span><b>${rvDays}/${days} (${pct(rvDays,days)})</b><span>${L('Tổng','Total')}</span><b>${rvTot} ${L('lượt','reviews')}</b><span>${L('Trung bình ngày có học','Avg for days studied')}</span><b>${rvDays?Math.round(rvTot/rvDays):0} ${L('lượt','reviews')}</b><span>${L('Tổng thời gian','Total time')}</span><b>${Math.round(rvMs/3600000*10)/10} ${L('giờ','h')}</b></div></div>
  </div>
  <div class="card"><div class="ct">${L('Lịch','Calendar')}</div><div class="hmwrap"><svg viewBox="0 0 ${weeks*12} 84" class="hm">${hm}</svg></div>
    <div class="tiny">${L(`Chuỗi ngày học liên tiếp: ${streak} ngày`,`Current streak: ${streak} days`)} · ${L('Ngày học nhiều nhất','Busiest day')}: ${hmMax} ${L('lượt','reviews')}</div></div>
  <div class="stgrid">
  <div class="card"><div class="ct">${L('Số thẻ','Card counts')}</div>
    <div class="stack">${ccl.map(([l,v],i)=>v?`<i style="flex:${v};background:${C[i]}" ${tipAttr(`${l}: ${v} (${pct(v,ctot)})`)}></i>`:'').join('')}</div>
    <div class="cclist">${ccl.map(([l,v],i)=>`<div><i style="background:${C[i]}"></i><span>${l}</span><b>${v}</b><span class="tiny">${pct(v,ctot)}</span></div>`).join('')}<div><i></i><span><b>${L('Tổng','Total')}</b></span><b>${cards.length}</b><span></span></div></div></div>
  <div class="card"><div class="ct">${L('Khoảng cách ôn','Review intervals')}</div>${hist(ivls,ivlE,ivlLab,'var(--s1)')}<div class="kv"><span>${L('Trung bình','Average')}</span><b>${fmtIvl(Math.round(avg(ivls)))}</b><span>${L('Dài nhất','Longest')}</span><b>${fmtIvl(Math.max(0,...ivls))}</b></div></div>
  <div class="card"><div class="ct">${L('Độ khó của thẻ','Card difficulty')}</div>${hist(dif,difE,i=>difE[i]+'%','var(--s1)')}<div class="kv"><span>${L('Trung bình','Average')}</span><b>${Math.round(avg(dif))}%</b></div></div>
  <div class="card"><div class="ct">${L('Độ ổn định','Card stability')}</div>${hist(stab,ivlE,ivlLab,'var(--s1)')}<div class="kv"><span>${L('Trung bình','Average')}</span><b>${fmtIvl(Math.round(avg(stab)))}</b></div></div>
  <div class="card"><div class="ct">${L('Khả năng nhớ hiện tại','Card retrievability')}</div>${hist(retrs,retE,retL,'var(--s1)')}<div class="kv"><span>${L('Trung bình','Average')}</span><b>${Math.round(avg(retrs))}%</b><span>${L('Ước tính số thẻ đang nhớ','Estimated total knowledge')}</span><b>${Math.round(retrs.reduce((a,b)=>a+b,0)/100)} ${L('thẻ','cards')}</b></div></div>
  <div class="card"><div class="ct">${L('Theo giờ trong ngày','Hourly breakdown')}</div>${bars(hr.map((v,h)=>({label:h+'h',vals:[v[0]],tip:`${h}:00–${h+1}:00 · ${v[0]} ${L('lượt','reviews')} · ${pct(v[1],v[0])} ${L('nhớ','correct')}`})),['var(--s1)'],{xlabels:['0h','12h','23h']})}</div>
  <div class="card"><div class="ct">${L('Nút trả lời','Answer buttons')}</div>
    <div class="kv">${[[L('Thẻ đang học','Learning'),ab[0]],[L('Thẻ non','Young'),ab[1]],[L('Thẻ thuộc','Mature'),ab[2]]].map(([l,v])=>`<span>${l}</span><b>${pct(v[1],v[0])} ${L('nhớ','correct')} <span class="tiny">(${v[1]}/${v[0]})</span></b>`).join('')}</div>
    <div class="meter2">${[ab[0],ab[1],ab[2]].map((v,i)=>`<div><span class="tiny">${[L('Đang học','Learning'),L('Non','Young'),L('Thuộc','Mature')][i]}</span><div class="mt"><i class="ok" style="width:${v[0]?v[1]/v[0]*100:0}%"></i></div></div>`).join('')}</div></div>
  <div class="card"><div class="ct">${L('Thẻ mới thêm','Added')}</div>${bars(ad.map((v,i)=>({label:fmtD(today0-(days-1-i)*DAY),vals:[v],tip:`${fmtD(today0-(days-1-i)*DAY)}: ${v} ${L('thẻ','cards')}`})),['var(--s1)'])}<div class="kv"><span>${L('Tổng','Total')}</span><b>${ad.reduce((a,b)=>a+b,0)} ${L('thẻ','cards')}</b></div></div>
  </div>
  <div class="card"><div class="ct">${L('Tỉ lệ nhớ thật (thẻ ôn)','True retention (reviews)')}</div>
    <table class="tbl"><tr><th></th><th>${L('Nhớ','Pass')}</th><th>${L('Quên','Fail')}</th><th>${L('Tỉ lệ','Retention')}</th></tr>${trRows.map(([l,f],i)=>{const to=i===1?today0:Infinity;const x=logs.filter(z=>z[0]>=f&&z[0]<to&&z[3]===1);const ok=x.filter(z=>z[1]>1).length;return `<tr><td>${l}</td><td>${ok}</td><td>${x.length-ok}</td><td><b>${pct(ok,x.length)}</b></td></tr>`}).join('')}</table></div>`;
  bindTips(body);
}
let TIP=null;
function bindTips(root){
  if(!TIP){TIP=document.createElement('div');TIP.className='tip';document.body.appendChild(TIP)}
  const show=(e,el)=>{TIP.textContent=el.dataset.tip;TIP.style.display='block';const x=Math.min(window.innerWidth-TIP.offsetWidth-8,Math.max(8,e.clientX-TIP.offsetWidth/2));TIP.style.left=x+'px';TIP.style.top=Math.max(8,e.clientY-TIP.offsetHeight-14)+'px';
    $$('.hit.on,.hm rect.on').forEach(x=>x.classList.remove('on'));el.classList.add('on')};
  root.querySelectorAll('[data-tip]').forEach(el=>{el.addEventListener('pointermove',e=>show(e,el));el.addEventListener('pointerdown',e=>show(e,el));el.addEventListener('pointerleave',()=>{TIP.style.display='none';el.classList.remove('on')})});
}

/* ---------- điểm yếu (luyện đề) ---------- */
function examStats(){
  const rows={};const tags={};
  Object.entries(S.ans).forEach(([id,a])=>{const x=QI[id];if(!x)return;const q=x.q;
    const k=secName(q.sec)+' · '+typeName(q);const r=rows[k]=rows[k]||{c:0,n:0,o:q.no};
    a.forEach(e=>{r.n++;if(e.ok&&!e.g)r.c++});
    const l=a[a.length-1];if(!l.ok||l.g){tags[q.tag]=tags[q.tag]||[];tags[q.tag].push(q)}});
  const list=Object.entries(rows).sort((a,b)=>a[1].o-b[1].o);
  const weak=Object.entries(rows).filter(([k,r])=>r.n>=2).sort((a,b)=>a[1].c/a[1].n-b[1].c/b[1].n).slice(0,3);
  shell(`${header()}
  ${weak.length?`<div class="h" style="margin-top:6px">${L('Yếu nhất hiện tại','Weakest right now')}</div><div class="card">${weak.map(([k,r],i)=>`<div class="row" style="margin-top:${i?10:0}px"><div class="grow" style="font-size:16px">${esc(k)}</div><b style="color:var(--ng)">${Math.round(r.c/r.n*100)}%</b></div>`).join('')}</div>`:''}
  <div class="h">${L('Tỉ lệ đúng theo dạng câu','Accuracy by question type')}</div>
  <div class="card">${list.length?list.map(([k,r])=>`<div class="list-item accrow"><div class="grow" style="font-size:15px">${esc(k)}</div><div class="meter ${r.c/r.n<.6?'low':''}" style="max-width:100px"><i style="width:${r.c/r.n*100}%"></i></div><b style="min-width:48px;text-align:right">${r.c}/${r.n}</b></div>`).join(''):`<div class="empty">${dog('','','read')}${L('Làm vài câu là ở đây có số liệu.','Answer a few questions to see numbers here.')}</div>`}</div>
  <div class="h">${L('Điểm ngữ pháp, từ vựng đang sai','Grammar and words you keep missing')}</div>
  <div class="card">${Object.keys(tags).length?`<div class="row" style="flex-wrap:wrap;gap:8px">${Object.keys(tags).map(t=>`<span class="chip jp">${esc(t)}</span>`).join('')}</div>`:`<div class="tiny">${L('Chưa có.','None yet.')}</div>`}</div>
  <div class="h">${L('Dữ liệu','Data')}</div>
  <div class="card"><div class="row"><button class="btn line" id="exp">${L('Sao lưu','Back up')}</button><button class="btn line" id="imp">${L('Khôi phục','Restore')}</button></div><p class="tiny" style="margin:10px 0 0">${L('Tiến độ lưu trong máy này. Sao lưu ra file để chuyển máy.','Progress is stored on this device. Back up to a file to move devices.')}</p></div>`);
  $('#exp').onclick=()=>{const b=new Blob([JSON.stringify(S)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='kotsu-saoluu-'+new Date().toISOString().slice(0,10)+'.json';a.click()};
  $('#imp').onclick=()=>{const i=document.createElement('input');i.type='file';i.accept='.json';i.onchange=async()=>{try{const d=JSON.parse(await i.files[0].text());if(!d.ans)throw 0;S=Object.assign(structuredClone(DEF),d);save();toast(L('Đã khôi phục','Restored'));render()}catch(e){toast(L('File không hợp lệ','Invalid file'))}};i.click()};
}

/* ---------- nhạc nền (tự sinh bằng Web Audio, không dùng file nhạc) ---------- */
const MUSIC=(()=>{
  // Hai bản nhạc tự sinh: ban ngày sáng, nhịp vừa, piano + đàn tre; ban đêm chậm, trầm, mơ màng, nhiều vang.
  let ctx=null,master=null,dry=null,wet=null,timer=null,step=0,nextT=0,cur=null;
  const hz=m=>440*Math.pow(2,(m-69)/12);
  const SONG={
    day:{beat:.55,chords:[[48,55,59,64],[45,52,55,60],[41,48,52,57],[43,50,55,62]],scale:[0,2,4,7,9,12,14,16,19,21,24],pluckP:[.75,.45],reg:24,wet:.35,cut:3400,padG:.03},
    night:{beat:.95,chords:[[50,57,61,64,66],[47,54,57,61],[43,50,54,57,61],[45,52,56,59]],scale:[0,2,4,6,7,9,11,12,14,16,18],pluckP:[.45,.2],reg:12,wet:.6,cut:1800,padG:.038}};
  function verb(sec){const len=ctx.sampleRate*sec,b=ctx.createBuffer(2,len,ctx.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6)}const v=ctx.createConvolver();v.buffer=b;return v}
  let lp=null;
  function init(){ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=0;
    lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=3000;const rv=verb(4);wet=ctx.createGain();wet.gain.value=.4;
    master.connect(lp);lp.connect(ctx.destination);lp.connect(rv);rv.connect(wet);wet.connect(ctx.destination)}
  // pad liền mạch: mỗi hợp âm vào sớm và tắt muộn để chồng lên nhau, không có khoảng lặng
  function pad(m,t,dur,g){[-4,4].forEach(det=>{const o=ctx.createOscillator(),a=ctx.createGain();o.type='sine';o.frequency.value=hz(m);o.detune.value=det;
    a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g,t+1.6);a.gain.setValueAtTime(g,t+dur);a.gain.linearRampToValueAtTime(0,t+dur+2.4);o.connect(a);a.connect(master);o.start(t);o.stop(t+dur+2.5)})}
  function pluck(m,t,v,soft){const o=ctx.createOscillator(),o2=ctx.createOscillator(),a=ctx.createGain(),a2=ctx.createGain();o.type=soft?'sine':'triangle';o2.type='sine';o.frequency.value=hz(m);o2.frequency.value=hz(m+12);
    a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(v,t+.012);a.gain.exponentialRampToValueAtTime(.0006,t+(soft?3.4:2.2));a2.gain.value=soft?.12:.28;
    o.connect(a);o2.connect(a2);a2.connect(a);a.connect(master);o.start(t);o2.start(t);o.stop(t+3.5);o2.stop(t+3.5)}
  function mode(){return isNight()?'night':'day'}
  function tick(){
    while(nextT<ctx.currentTime+2){
      const m=mode();if(m!==cur&&step%8===0){cur=m;const X=SONG[m];wet.gain.setTargetAtTime(X.wet,ctx.currentTime,1.5);lp.frequency.setTargetAtTime(X.cut,ctx.currentTime,1.5)}
      const X=SONG[cur||m];const bar=Math.floor(step/8)%X.chords.length;const ch=X.chords[bar];
      if(step%8===0)ch.forEach(n=>pad(n,nextT,X.beat*8,X.padG));
      if(Math.random()<X.pluckP[step%2]){const n=ch[0]+X.reg+X.scale[Math.floor(Math.random()*X.scale.length)]-12;pluck(n,nextT+Math.random()*.03,(cur==='night'?.05:.07)+Math.random()*.04,cur==='night')}
      if(step%8===0)pluck(ch[0]+12,nextT,.05,cur==='night');
      if(cur==='night'&&step%16===12&&Math.random()<.6)pluck(ch[ch.length-1]+24,nextT,.03,true); // tiếng chuông xa
      nextT+=X.beat;step++}}
  function alive(){if(!ctx)return;if(ctx.state!=='running')ctx.resume().catch(()=>{});if(!timer){nextT=Math.max(nextT,ctx.currentTime+.1);timer=setInterval(tick,250);tick()}}
  const api={on:false,
    start(){if(!ctx)init();alive();api.vol()},
    stop(){if(!ctx)return;master.gain.setTargetAtTime(0,ctx.currentTime,.4);setTimeout(()=>{if(!api.on){clearInterval(timer);timer=null;ctx.suspend()}},1500)},
    vol(){if(ctx&&api.on)master.gain.setTargetAtTime((S.vol??0.5)*0.9,ctx.currentTime,.6)},
    set(v){api.on=v;S.music=v?1:0;save();v?api.start():api.stop()},
    toggle(){api.set(!api.on)}};
  api.on=!!S.music;
  // iPhone hay tạm dừng âm thanh (khóa máy, chuyển app, có cuộc gọi): mỗi lần chạm lại thì bật lại nhạc
  document.addEventListener('pointerdown',()=>{if(api.on)api.start()},{passive:true});
  document.addEventListener('keydown',()=>{if(api.on)api.start()});
  document.addEventListener('visibilitychange',()=>{if(!ctx||!api.on)return;if(document.hidden){ctx.suspend();clearInterval(timer);timer=null}else api.start()});
  window.addEventListener('pageshow',()=>{if(api.on&&ctx)api.start()});
  return api;
})();
/* ---------- hiệu ứng âm thanh (tự sinh, không dùng file) ---------- */
const SFX=(()=>{
  let ctx=null,out=null;
  const on=()=>S.sfx!==0;
  function init(){if(ctx)return;ctx=new (window.AudioContext||window.webkitAudioContext)();out=ctx.createGain();out.connect(ctx.destination)}
  function vol(){return (S.sfxv??0.6)*0.9}
  function tone(f,t,dur,type,g,f2){const o=ctx.createOscillator(),a=ctx.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
    a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g*vol(),t+.008);a.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(a);a.connect(out);o.start(t);o.stop(t+dur+.02)}
  function noise(t,dur,g,from,to){const n=ctx.sampleRate*dur,b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
    const src=ctx.createBufferSource();src.buffer=b;const f=ctx.createBiquadFilter();f.type='bandpass';f.Q.value=1.2;f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+dur);
    const a=ctx.createGain();a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g*vol(),t+dur*.3);a.gain.exponentialRampToValueAtTime(.0001,t+dur);src.connect(f);f.connect(a);a.connect(out);src.start(t);src.stop(t+dur)}
  const P={
    flip(t){noise(t,.22,.5,900,3200)},                       // lật thẻ: tiếng giấy lướt
    ok(t){tone(880,t,.35,'sine',.22);tone(1318.5,t+.07,.5,'sine',.2);tone(2637,t+.07,.25,'sine',.04)},  // Nhớ: chuông hai nốt đi lên
    ng(t){tone(392,t,.28,'triangle',.2,330);tone(294,t+.09,.35,'sine',.14)},                           // Quên: hai nốt trầm đi xuống, nhẹ
    tap(t){tone(1500,t,.05,'sine',.12)},                     // chạm nút
    tab(t){tone(660,t,.09,'sine',.14,990)},                  // đổi tab: "pop"
    undo(t){tone(990,t,.12,'sine',.14,520)},
    buzz(t){const o=ctx.createOscillator(),l=ctx.createOscillator(),lg=ctx.createGain(),a=ctx.createGain();o.type='sawtooth';o.frequency.value=230;l.frequency.value=38;lg.gain.value=40;l.connect(lg);lg.connect(o.frequency);
      const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=900;a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(.08*vol(),t+.05);a.gain.linearRampToValueAtTime(.0001,t+.5);o.connect(f);f.connect(a);a.connect(out);o.start(t);l.start(t);o.stop(t+.52);l.stop(t+.52)}, // chó ong vo ve
    woof(t){tone(520,t,.16,'triangle',.2,900);tone(900,t+.16,.26,'triangle',.18,480)},  // meo~  // "gâu gâu" nhỏ
    done(t){[523.25,659.25,783.99,1046.5].forEach((f,i)=>tone(f,t+i*.09,.6,'sine',.16))},
    exok(t){tone(1046.5,t,.22,'sine',.09);tone(1568,t+.06,.32,'sine',.07)},   // luyện đề đúng: "ting" nhẹ
    exng(t){tone(330,t,.22,'sine',.08,300);tone(262,t+.08,.3,'sine',.06)},    // luyện đề sai: trầm, nhẹ
    open(t){tone(523.25,t,.25,'sine',.12);tone(783.99,t+.1,.4,'sine',.12)}};
  return {play(k){if(!on())return;try{init();if(ctx.state==='suspended')ctx.resume();P[k](ctx.currentTime+.01)}catch(e){}},set(v){S.sfx=v?1:0;save()},get on(){return on()}};
})();
// tiếng chạm cho mọi nút
document.addEventListener('pointerdown',e=>{const b=e.target.closest('button,.dn');if(!b||b.id==='fc'||b.closest('#fc'))return;if(b.matches('[data-tab],[data-sub]'))SFX.play('tab');else SFX.play('tap')},{passive:true});
/* ---------- bộ thẻ dựng sẵn ---------- */
async function openBundle(code){
  if(!window.ANKI)return;
  try{const r=await ANKI.loadBundle(code,t=>{ensureSky();const it=document.getElementById('intro');if(it){const m=it.querySelector('.intro-msg');if(m)m.textContent=t}else $('#app').innerHTML=`<div class="wrap"><div class="card center" style="margin-top:30vh">${dog('big','','load')}<div class="small muted">${esc(t)}</div></div></div>`});
    if(r){dropState();setTimeout(()=>toast(L(`Đã nạp ${r.cards} thẻ cùng lịch sử học`,`Loaded ${r.cards} cards with history`)),300)}
    await seedGram()}
  catch(e){console.warn(e);setTimeout(()=>toast(L('Chưa nạp được bộ thẻ','Could not load the card collection')),300)}
}
/* kotsu — đồng bộ tiến độ giữa các máy (Firestore REST, không cần SDK)
   Dữ liệu nằm ở kotsu/{mã-băm} (dự án Firebase kotsu-4d784)/s/{0..15, meta}. Mã băm tính từ mã mở app, nên máy nào nhập cùng mã là cùng một kho.
   Mỗi thẻ có mt (thời điểm sửa cuối); khi gộp, bản nào mới hơn thì thắng. */
const SYNC=(()=>{
  // database riêng của app kotsu (dự án Firebase kotsu-4d784 của anh Nhân). Để null thì tắt đồng bộ.
  const FB={apiKey:'AIzaSyB2KtNMwJKPfSXbqyY5KcqqkapVi-jODE4',project:'kotsu-4d784'};
  const ROOT=FB?`projects/${FB.project}/databases/(default)/documents`:'';
  const API='https://firestore.googleapis.com/v1/';
  const NS=16;
  try{localStorage.removeItem('kotsu-auth')}catch(e){}
  let AUTH=ls.get('kotsu-auth2',null);if(AUTH&&FB&&AUTH.p!==FB.project)AUTH=null;
  let SPACE=null,running=null,again=false,timer=null,track=false;
  const st={state:'off',at:ls.get('kotsu-syncat',0),err:''};let ok1=false;
  let dirty=ls.get('kotsu-dirty',{})||{};       // id thẻ -> mt
  let tomb=ls.get('kotsu-tomb',{})||{};          // id thẻ đã xóa -> lúc xóa
  let metaDirty=ls.get('kotsu-metad',0);
  // cài đặt và tiến độ làm đề (S) đồng bộ theo từng mục: mục nào sửa sau cùng thì thắng
  const SEXC=new Set(['tilt']);
  let sm=ls.get('kotsu-sm',{})||{};let setDirty=ls.get('kotsu-setd',0);let sprev={};
  const snapS=()=>{sprev={};Object.keys(S).forEach(k=>{sprev[k]=JSON.stringify(S[k])})};
  const DXget=()=>new Set(ls.get('kotsu-deckdel',[])||[]);
  const saveDirty=()=>{ls.set('kotsu-dirty',dirty);ls.set('kotsu-tomb',tomb);ls.set('kotsu-metad',metaDirty);ls.set('kotsu-sm',sm);ls.set('kotsu-setd',setDirty)};
  function markS(){if(!track)return;const t=Date.now();let ch=0;new Set(Object.keys(S).concat(Object.keys(sprev))).forEach(k=>{if(SEXC.has(k))return;const j=JSON.stringify(S[k]);if(j!==sprev[k]){sm[k]=t;sprev[k]=j;ch=1}});if(ch){setDirty=t;saveDirty();soon()}}

  async function idToken(){
    if(AUTH&&AUTH.exp>Date.now()+120000)return AUTH.idToken;
    let r,j;
    if(AUTH&&AUTH.refreshToken){
      r=await fetch('https://securetoken.googleapis.com/v1/token?key='+FB.apiKey,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(AUTH.refreshToken)});
      if(r.ok){j=await r.json();AUTH={idToken:j.id_token,refreshToken:j.refresh_token,exp:Date.now()+(+j.expires_in)*1000};AUTH.p=FB.project;ls.set('kotsu-auth2',AUTH);return AUTH.idToken}
    }
    r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+FB.apiKey,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"returnSecureToken":true}'});
    if(!r.ok)throw new Error('auth '+r.status);
    j=await r.json();AUTH={idToken:j.idToken,refreshToken:j.refreshToken,exp:Date.now()+(+j.expiresIn)*1000};AUTH.p=FB.project;ls.set('kotsu-auth2',AUTH);return AUTH.idToken;
  }
  async function spaceOf(code){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kotsu-sync|'+code.trim()));return [...new Uint8Array(b)].slice(0,20).map(x=>x.toString(16).padStart(2,'0')).join('')}
  const docs=()=>[...Array(NS).keys()].map(String).concat('meta','set');
  const path=k=>`kotsu/${SPACE}/s/${k}`;
  // bản 92: mỗi lần đồng bộ trước hết chỉ hỏi giờ sửa của từng doc (nhẹ). Doc nào không đổi so với lần trước thì dùng bản nhớ sẵn,
  // không tải lại, không đọc lại cả kho thẻ. Trước đây 90 giây một lần app tải và xử lý toàn bộ, làm màn hình khựng một nhịp.
  const CACHE={};
  async function bget(names,mask){const body={documents:names.map(k=>ROOT+'/'+path(k))};if(mask)body.mask={fieldPaths:['updated']};
    const r=await fetch(API+ROOT+':batchGet',{method:'POST',headers:{Authorization:'Bearer '+await idToken(),'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!r.ok){const e=new Error('pull '+r.status);e.status=r.status;throw e}return r.json()}
  async function pull(){
    const uts={};(await bget(docs(),true)).forEach(x=>{if(x.found)uts[x.found.name.split('/').pop()]=x.found.updateTime;else if(x.missing)uts[x.missing.split('/').pop()]=null});
    const need=docs().filter(k=>!CACHE[k]||CACHE[k].ut!==(uts[k]||null));
    if(need.length)(await bget(need,false)).forEach(x=>{if(x.found){const k=x.found.name.split('/').pop();let data={};try{data=JSON.parse(x.found.fields.data.stringValue||'{}')}catch(e){}CACHE[k]={data,ut:x.found.updateTime}}else if(x.missing)CACHE[x.missing.split('/').pop()]={data:{},ut:null}});
    const out={};const nd=new Set(need);
    docs().forEach(k=>{const c=CACHE[k]||(CACHE[k]={data:{},ut:null});out[k]={data:c.data,ut:c.ut,ch:nd.has(k)}});
    return out;
  }
  async function push(k,data,ut){
    const s=JSON.stringify(data);if(s.length>890000)throw new Error('shard '+k+' too big');
    const q='?updateMask.fieldPaths=data&updateMask.fieldPaths=updated&'+(ut?'currentDocument.updateTime='+encodeURIComponent(ut):'currentDocument.exists=false');
    const r=await fetch(API+ROOT+'/'+path(k)+q,{method:'PATCH',headers:{Authorization:'Bearer '+await idToken(),'Content-Type':'application/json'},body:JSON.stringify({fields:{data:{stringValue:s},updated:{integerValue:String(Date.now())}}})});
    if(!r.ok){const e=new Error('push '+r.status);e.status=r.status;throw e}
    if(docs().includes(k)){try{const j=await r.json();CACHE[k]={data,ut:j.updateTime||null}}catch(e){delete CACHE[k]}}
  }
  const shardOf=id=>{let h=0;for(let i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))|0;return String(Math.abs(h)%NS)};
  const cut=()=>(+ls.get('kotsu-colv',0)||0)*1000;  // lịch sử trước mốc này đã có sẵn trong bộ thẻ
  const HEAVY=['front','back','fl','guid','nid','created','ord','tmpl','css'];
  async function recOf(c){
    const rec={mt:c.mt||c.appAt||Date.now(),card:c.card,susp:c.susp||0,tags:c.tags||'',deck:c.deck,buried:c.buried||null,appAt:c.appAt||0};
    if(c.edited||c.id[0]==='n'){HEAVY.forEach(k=>{if(c[k]!==undefined)rec[k]=c[k]});rec.edited=c.edited||0;rec.full=1}
    const rv=await ANKI.getRev(c.id);const t0=cut();if(rv&&rv.logs){const l=rv.logs.filter(x=>x[0]>t0);if(l.length)rec.l=l}
    return rec;
  }
  // ghi vào máy mà không đánh dấu là "cần gửi đi"
  const raw={};
  async function applyRemote(R){
    let changed=0;const shards=Object.keys(R).filter(k=>k!=='meta'&&k!=='set'&&R[k].ch);
    const cards=shards.length?await raw.all('cards'):[];const byId=new Map(cards.map(c=>[c.id,c]));
    const puts=[],dels=[];const revs=[];
    for(const k of shards){const data=R[k].data;
      for(const id in data){const rec=data[id];const loc=byId.get(id);const lmt=loc?(loc.mt||loc.appAt||0):0;
        if(dirty[id]&&dirty[id]>=rec.mt)continue;
        if(rec.x){if(loc&&rec.mt>lmt){dels.push(id);changed++}continue}
        if(rec.mt<=lmt)continue;
        // máy này ôn thẻ sau bản trên máy chủ (bản đó chỉ đổi tag, tạm ẩn...): giữ lịch ôn ở đây, lấy phần còn lại, rồi gửi lại cho máy khác
        if(loc&&loc.card&&rec.card&&new Date(loc.card.last_review||0)>Math.max(new Date(rec.card.last_review||0).getTime(),rec.appAt||0)){
          const c=Object.assign({},loc,{susp:rec.susp,tags:rec.tags,deck:rec.deck,mt:Math.max(rec.mt,Date.now())});puts.push(c);dirty[id]=c.mt;changed++;continue}
        if(!loc&&!rec.full)continue;
        const c=Object.assign({},loc||{id},{card:rec.card,susp:rec.susp,tags:rec.tags,deck:rec.deck,buried:rec.buried,appAt:rec.appAt,mt:rec.mt});
        if(rec.full)HEAVY.concat('edited').forEach(f=>{if(rec[f]!==undefined)c[f]=rec[f]});
        puts.push(c);changed++;
        if(rec.l)revs.push([id,rec.l])}}
    if(puts.length){await raw.putMany('cards',puts);saveDirty()}
    for(const id of dels)await raw.del('cards',id);
    for(const [id,l] of revs){const rv=(await ANKI.getRev(id))||{id,logs:[]};const have=new Set(rv.logs.map(x=>x[0]));let add=0;l.forEach(x=>{if(!have.has(x[0])){rv.logs.push(x);add++}});if(add){rv.logs.sort((a,b)=>a[0]-b[0]);await raw.put('revlog',rv)}}
    // deck và bộ cài đặt
    const M=R.meta&&R.meta.data;
    // deck đã xóa ở bất kỳ máy nào thì xóa luôn ở máy này, kể cả khi bộ thẻ gốc hay thẻ ngữ pháp vừa nạp lại
    if(M&&M.dx&&M.dx.length){const dd=ls.get('kotsu-deckdel',[])||[];let add=0;M.dx.forEach(id=>{if(!dd.includes(id)){dd.push(id);add=1}});if(add)ls.set('kotsu-deckdel',dd)}
    if(R.meta&&R.meta.ch)changed+=await purgeDX();
    if(M&&M.mt&&M.mt>(ls.get('kotsu-metamt',0)||0)&&!(metaDirty&&metaDirty>=M.mt)){
      const ld=await raw.all('decks');const lm=new Map(ld.map(d=>[d.id,d]));
      const up=(M.decks||[]).map(d=>Object.assign({},lm.get(d.id)||{},d));if(up.length)await raw.putMany('decks',up);
      for(const id of (M.dx||[]))if(lm.has(id))await raw.del('decks',id);
      if(M.presets)ls.set('kotsu-presets',M.presets);
      ls.set('kotsu-metamt',M.mt);changed++}
    // cài đặt
    const ST=R.set&&R.set.ch&&R.set.data;
    if(ST&&ST.m){let ch=0;for(const k in ST.m){if(SEXC.has(k))continue;
        if(k==='tank'){const loc=JSON.stringify(S.tank),M=mergeTank(S.tank,(ST.v||{}).tank);if(M){S.tank=M;sprev.tank=JSON.stringify(M);if(JSON.stringify(M)!==loc){ch=1;TKRMT=1}if(JSON.stringify(M)!==JSON.stringify((ST.v||{}).tank)){sm.tank=Math.max(Date.now(),(ST.m.tank||0)+1);setDirty=Date.now();saveDirty()}else sm.tank=ST.m.tank}continue}
        if(k==='tank2'){const loc=JSON.stringify(S.tank2),M=mergeTank2(S.tank2,(ST.v||{}).tank2);if(M){S.tank2=M;sprev.tank2=JSON.stringify(M);if(JSON.stringify(M)!==loc){ch=1;TKRMT=1}if(JSON.stringify(M)!==JSON.stringify((ST.v||{}).tank2)){sm.tank2=Math.max(Date.now(),(ST.m.tank2||0)+1);setDirty=Date.now();saveDirty()}else sm.tank2=ST.m.tank2}continue}
        if(k==='daily'){const loc=JSON.stringify(S.daily),M=mergeDaily(S.daily,(ST.v||{}).daily);if(M){S.daily=M;sprev.daily=JSON.stringify(M);if(JSON.stringify(M)!==loc)ch=1;if(JSON.stringify(M)!==JSON.stringify((ST.v||{}).daily)){sm.daily=Math.max(Date.now(),(ST.m.daily||0)+1);setDirty=Date.now();saveDirty()}else sm.daily=ST.m.daily}continue}
        if(ST.m[k]>(sm[k]===1?0.5:(sm[k]||0))){if(k in (ST.v||{}))S[k]=ST.v[k];else delete S[k];sm[k]=ST.m[k];sprev[k]=JSON.stringify(S[k]);ch=1}}
      if(ch){ls.set(KEY,S);ls.set('kotsu-sm',sm);try{applyLook();stkRebuild();decoFill()}catch(e){}changed++}
      /* bản 292 (Nhân: chuyển trứng, xóa bể ở máy này, máy kia vẫn vẽ bể cũ): dữ liệu bể từ máy khác về thì vẽ lại màn bể, bể đang xem đã bị xóa thì sang bể khác */
      if(TKRMT){TKRMT=0;try{if(TAB==='tank'&&!document.querySelector('.veil')&&!AK&&!SS){if(!tkValid(TKCUR)){const l=tkSaveIds();if(l.length)tkSetCur(l[0])}render()}}catch(e){}}}
    return changed;
  }
  async function purgeDX(){const DX=DXget();if(!DX.size)return 0;let n=0;
    const ds=(await raw.all('decks')).filter(d=>DX.has(d.id));for(const d of ds){await raw.del('decks',d.id);n++}
    const cs=(await raw.all('cards')).filter(c=>DX.has(c.deck));for(const c of cs){await raw.del('cards',c.id);n++}
    return n}
  // ảnh anh tự thêm: mỗi ảnh một doc riêng s/m_<tên>, chỉ tải về khi thẻ cần
  const mdoc=n=>'m_'+String(n).replace(/[^\w.-]/g,'_');
  const blobB64=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(String(f.result).split(',')[1]);f.readAsDataURL(b)});
  function putMedia(n){const q=ls.get('kotsu-mpend',[])||[];if(!q.includes(n)){q.push(n);ls.set('kotsu-mpend',q)}if(FB&&SPACE)soon()}
  async function flushMedia(){let q=ls.get('kotsu-mpend',[])||[];
    for(const n of q.slice()){const m=await raw.getMedia(n);
      if(m&&m.blob){try{await push(mdoc(n),{t:m.blob.type,b:await blobB64(m.blob)},null)}catch(e){if(e.status!==409&&e.status!==400)throw e}}
      q=q.filter(x=>x!==n);ls.set('kotsu-mpend',q)}}
  async function getMedia(n){if(!FB||!SPACE)return null;
    const r=await fetch(API+ROOT+'/'+path(mdoc(n)),{headers:{Authorization:'Bearer '+await idToken()}});if(!r.ok)return null;
    const j=await r.json();const d=JSON.parse(j.fields.data.stringValue);const blob=new Blob([b64(d.b)],{type:d.t||'image/webp'});
    try{await ANKI.put('media',{name:n,blob})}catch(e){}return blob}
  async function once(){
    const t0=Date.now();
    await flushMedia();
    const R=await pull();
    const changed=await applyRemote(R);
    if(ls.get('kotsu-metainit',0)){ls.set('kotsu-metainit',0);metaDirty=Date.now();setDirty=Date.now();saveDirty()}
    // gửi phần đã đổi trên máy này
    const ids=Object.keys(dirty).concat(Object.keys(tomb));
    if(ids.length){
      const cards=await raw.all('cards');const byId=new Map(cards.map(c=>[c.id,c]));
      const by={};ids.forEach(id=>{(by[shardOf(id)]=by[shardOf(id)]||[]).push(id)});
      for(const k of Object.keys(by)){const data=Object.assign({},R[k].data);
        for(const id of by[k]){if(tomb[id]){const r=data[id];if(!r||r.mt<tomb[id])data[id]={x:1,mt:tomb[id]};continue}
          const c=byId.get(id);if(!c)continue;const rec=await recOf(c);const r=data[id];if(!r||r.mt<=rec.mt)data[id]=rec}
        await push(k,data,R[k].ut)}
    }
    if(metaDirty){const DX0=DXget();const decks=(await raw.all('decks')).filter(d=>!DX0.has(d.id)).map(d=>{const o={id:d.id,name:d.name,cfgId:d.cfgId||'1',at:d.at||0};if(d.mode)o.mode=d.mode;if(d.ord!=null)o.ord=d.ord;if(d.color!=null)o.color=d.color;return o});
      const M=R.meta.data||{};const dx=(M.dx||[]).slice();(ls.get('kotsu-deckdel',[])||[]).forEach(id=>{if(!dx.includes(id))dx.push(id)});
      const mt=Math.max(metaDirty,Date.now());await push('meta',{mt,decks,dx,presets:ls.get('kotsu-presets',null)},R.meta.ut);ls.set('kotsu-metamt',mt)}
    // xóa đánh dấu những gì đã gửi xong (thẻ sửa trong lúc đang đồng bộ thì giữ lại cho lần sau)
    ids.forEach(id=>{if(dirty[id]&&dirty[id]<=t0)delete dirty[id];if(tomb[id]&&tomb[id]<=t0)delete tomb[id]});
    if(setDirty){const T=R.set.data||{};const v=Object.assign({},T.v||{}),m=Object.assign({},T.m||{});let ch=0;
      Object.keys(sm).forEach(k=>{if(SEXC.has(k))return;
        if(k==='tank'){const M=mergeTank(S.tank,v.tank);if(M&&JSON.stringify(M)!==JSON.stringify(v.tank)){v.tank=M;m.tank=Math.max(sm.tank||0,(m.tank||0)+1);ch=1}return}
        if(k==='tank2'){const M=mergeTank2(S.tank2,v.tank2);if(M&&JSON.stringify(M)!==JSON.stringify(v.tank2)){v.tank2=M;m.tank2=Math.max(sm.tank2||0,(m.tank2||0)+1);ch=1}return}
        if(k==='daily'){const M=mergeDaily(v.daily,S.daily);if(M&&JSON.stringify(M)!==JSON.stringify(v.daily)){v.daily=M;m.daily=Math.max(sm.daily||0,(m.daily||0)+1);ch=1}return}
        if(sm[k]>(m[k]||0)){if(k in S)v[k]=S[k];else delete v[k];m[k]=sm[k];ch=1}});
      if(ch)await push('set',{v,m},R.set.ut)}
    if(metaDirty&&metaDirty<=t0)metaDirty=0;if(setDirty&&setDirty<=t0)setDirty=0;saveDirty();
    return changed;
  }
  function paint(){document.querySelectorAll('[data-sync]').forEach(el=>{el.className='syncchip '+st.state;el.innerHTML=chipInner()});const s=document.getElementById('sysync');if(s)s.innerHTML=detail()}
  const hm=t=>new Date(t).toLocaleTimeString(L('vi-VN','en-GB'),{hour:'2-digit',minute:'2-digit'});
  function ago(t){if(!t)return L('chưa lần nào','never');const d=new Date(t),n=new Date();const same=d.toDateString()===n.toDateString();return same?L('lúc ','at ')+hm(t):d.toLocaleDateString(L('vi-VN','en-GB'))+' '+hm(t)}
  const CLOUD='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/></svg>';
  function chipInner(){const n=Object.keys(dirty||{}).length+Object.keys(tomb||{}).length;
    if(st.state==='busy')return CLOUD+'<span>'+L('Đang đồng bộ…','Syncing…')+'</span>';
    if(st.state==='rules')return CLOUD+'<span>'+L('Chưa bật đồng bộ','Sync not set up')+'</span>';
    if(st.state==='err')return CLOUD+'<span>'+L('Lỗi đồng bộ','Sync error')+'</span>';
    if(st.state==='offline')return CLOUD+'<span>'+L('Mất mạng','Offline')+(n?` · ${n}`:'')+'</span>';
    return CLOUD+'<span>'+(st.at?L('Đã đồng bộ ','Synced ')+hm(st.at):L('Chưa đồng bộ','Not synced'))+'</span>'}
  function detail(){const n=Object.keys(dirty).length+Object.keys(tomb).length;
    if(!FB)return `<div class="ohint">${L('Chưa cài database đồng bộ. Tiến độ đang lưu riêng trên từng máy.','Sync database not set up yet.')}</div>`;
    return `<div class="kv"><span>${L('Đồng bộ lần cuối','Last synced')}</span><b>${ago(st.at)}</b><span>${L('Thay đổi chờ gửi','Changes waiting')}</span><b>${n}${metaDirty?' + deck':''}</b><span>${L('Trạng thái','Status')}</span><b>${{ok:L('Ổn','OK'),busy:L('Đang đồng bộ…','Syncing…'),err:L('Lỗi','Error'),offline:L('Mất mạng','Offline'),rules:L('Chưa bật trên máy chủ','Not enabled on the server'),off:'—'}[st.state]||'—'}</b></div>${st.err?`<div class="ohint">${esc(st.err)}</div>`:''}`}
  async function run(){
    if(!SPACE)return;if(running){again=true;return running}
    st.state='busy';paint();
    running=(async()=>{try{let ch=await once();if(again){again=false;ch+=await once()}
        st.state='ok';st.err='';st.at=Date.now();ls.set('kotsu-syncat',st.at);ok1=true;
        if(ch){dropState();if(!AK&&!SS&&!document.querySelector('.veil')&&['home','stats','sys'].includes(TAB))render()}}
      catch(e){console.warn('sync',e);
        if(!navigator.onLine||e instanceof TypeError){st.state='offline';st.err=''}
        else if(e.status===403){st.state='rules';st.err=L('Máy chủ chưa cho phép lưu dữ liệu kotsu. Cần thêm quy tắc Firestore (xem hướng dẫn).','The server does not allow kotsu data yet.')}
        else if(e.status===400||e.status===409||e.status===412){st.state='ok';again=true}   // máy khác vừa ghi: thử lại
        else{st.state='err';st.err=String(e.message||e)}}
      finally{running=null;if(!again)ok1=true;paint();if(again){again=false;setTimeout(run,800)}}})();
    return running;
  }
  const soon=()=>{clearTimeout(timer);timer=setTimeout(run,12000)};
  function wrap(){
    ['put','putMany','del','delDeck','all','getMedia'].forEach(k=>raw[k]=ANKI[k]);
    const mark=c=>{const t=Date.now();c.mt=t;dirty[c.id]=t};
    ANKI.put=async(store,v)=>{if(track&&store==='cards'){mark(v);saveDirty();soon()}if(track&&store==='decks'){metaDirty=Date.now();saveDirty();soon()}return raw.put(store,v)};
    ANKI.putMany=async(store,arr)=>{if(track&&store==='cards'){arr.forEach(mark);saveDirty();soon()}if(track&&store==='decks'){metaDirty=Date.now();saveDirty();soon()}return raw.putMany(store,arr)};
    ANKI.del=async(store,id)=>{if(track&&store==='cards'){tomb[id]=Date.now();delete dirty[id];saveDirty();soon()}return raw.del(store,id)};
    ANKI.delDeck=async(id)=>{if(track){const cs=(await raw.all('cards')).filter(c=>c.deck===id);const t=Date.now();cs.forEach(c=>{tomb[c.id]=t;delete dirty[c.id]});const dd=ls.get('kotsu-deckdel',[])||[];dd.push(id);ls.set('kotsu-deckdel',dd);metaDirty=t;saveDirty();soon()}return raw.delDeck(id)};
    const sp=savePresets;savePresets=p=>{sp(p);if(track){metaDirty=Date.now();saveDirty();soon()}};
  }
  // mọi thẻ có thay đổi trên máy này (ôn, sửa, giãn nợ, tạm ẩn, đổi lịch, tag, deck...) đánh dấu gửi lại. Máy chủ chỉ nhận bản mới hơn bản đang có nên gửi lại nhiều lần cũng không sao.
  async function markAll(){const cs=await raw.all('cards');let n=0;cs.forEach(c=>{if(c.appAt||c.mt||c.edited||c.id[0]==='n'||c.card&&c.card.pp){dirty[c.id]=Math.max(dirty[c.id]||0,c.mt||c.appAt||Date.now());n++}});ls.set('kotsu-metainit',1);saveDirty();return n}
  async function full(){if(!SPACE)return 0;const n=await markAll();await run();return n}
  // dấu kiểm tra: tóm tắt lịch của mọi thẻ, hai máy đồng bộ khớp thì giống nhau
  async function check(){const cs=await raw.all('cards');let h=2166136261,due=0;const de=dayEnd();
    cs.map(c=>c.id+'|'+(c.card?c.card.state:'')+'|'+(c.card&&c.card.due?Math.floor(new Date(c.card.due).getTime()/36e5):'')+'|'+(c.susp?1:0)).sort().forEach(x=>{for(let i=0;i<x.length;i++){h^=x.charCodeAt(i);h=Math.imul(h,16777619)}});
    cs.forEach(c=>{if(c.card&&c.card.state===2&&!c.susp&&new Date(c.card.due).getTime()<=de)due++});
    return {code:(h>>>0).toString(36).toUpperCase().slice(-5),n:cs.length,due}}
  async function start(code){
    if(!FB){st.state='off';return}
    if(!window.ANKI||SPACE)return;
    SPACE=await spaceOf(code);wrap();
    // bản 86: đồng bộ chuyển sang dự án Firebase mới (kotsu). Dự án đổi thì làm như máy mới: kéo về trước, rồi gửi lên mọi thẻ đã học/sửa, deck, cài đặt và ảnh tự thêm
    if(ls.get('kotsu-syncproj',null)!==FB.project){
      ['kotsu-syncinit','kotsu-metainit','kotsu-setinit','kotsu-metamt','kotsu-syncat'].forEach(k=>ls.set(k,0));
      sm={};setDirty=0;metaDirty=0;saveDirty();
      try{const ms=(await raw.all('media')).map(m=>m.name).filter(n=>/^u[\w-]*\.webp$/.test(n));if(ms.length){const q=ls.get('kotsu-mpend',[])||[];ms.forEach(n=>{if(!q.includes(n))q.push(n)});ls.set('kotsu-mpend',q)}}catch(e){}
      ls.set('kotsu-syncproj',FB.project)}
    // lần đầu trên máy này: gửi những thẻ đã học hoặc sửa trong app trước khi có đồng bộ
    if(!ls.get('kotsu-syncinit',0)){await markAll();ls.set('kotsu-syncinit',1)}
    // bản 89: lần chuyển dự án ở bản 86 chỉ gửi lại thẻ đã ôn, sót thẻ đã giãn nợ, tạm ẩn, đổi lịch, gắn tag... nên hai máy lệch nhau. Gửi lại một lần mọi thẻ có thay đổi.
    if(ls.get('kotsu-syncinit2',0)!==1){await markAll();ls.set('kotsu-syncinit2',1)}
    // bản 79: lần đầu đồng bộ cài đặt trên máy này. Mục nào máy chủ chưa có thì gửi lên, mục máy chủ đã có thì lấy về
    if(!ls.get('kotsu-setinit',0)){Object.keys(S).forEach(k=>{if(!SEXC.has(k)&&!sm[k])sm[k]=1});setDirty=Date.now();saveDirty();ls.set('kotsu-setinit',1)}
    snapS();onSave=markS;
    await purgeDX();
    track=true;run();
    setInterval(()=>{if(!document.hidden)run()},90000);
    document.addEventListener('visibilitychange',()=>{if(document.hidden){if(Object.keys(dirty).length||Object.keys(tomb).length||metaDirty)run()}else run()});
    window.addEventListener('online',run);
    document.addEventListener('click',e=>{if(e.target.closest('[data-sync]'))run()});
  }
   // bản 220: chủ tắt/bật key khách. Cờ là doc 'khoa' trong kho của key; máy khách hỏi doc này lúc mở và mỗi 5 phút
   async function khoaUrl(id,doc){if(!FB)throw new Error('no sync');return API+ROOT+'/kotsu/'+(await spaceOf('khach|'+id))+'/s/'+(doc||'m_khoa')}
   // bản 227: máy khách báo đang mở app (mỗi phút khi app hiện trên màn hình) và báo tắt khi đóng/ẩn app; máy chủ đọc để hiện Online/Offline
   // địa chỉ và token nhớ sẵn để lúc đóng app gửi được ngay (không chờ tính toán bất đồng bộ, trình duyệt đóng trang là mất)
   const PU={};let TOK=null;
   function keyPing(id,on){const t=Date.now(),send=(u,tok)=>fetch(u,{method:'PATCH',keepalive:true,headers:{Authorization:'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify({fields:{data:{stringValue:JSON.stringify({on:!!on,at:t})},updated:{integerValue:String(t)}}})});
     if(PU[id]&&TOK&&TOK.exp>t+60000)return send(PU[id],TOK.v);
     return (async()=>{PU[id]=await khoaUrl(id,'m_ping');const v=await idToken();TOK={v,exp:AUTH&&AUTH.exp||t+30e5};return send(PU[id],v)})()}
   async function keyPingGet(id){const r=await fetch(await khoaUrl(id,'m_ping'),{headers:{Authorization:'Bearer '+await idToken()}});if(r.status===404)return null;if(!r.ok)throw new Error('ping '+r.status);const j=await r.json();try{return JSON.parse(j.fields.data.stringValue)}catch(e){return null}}
   async function keyOff(id,off){const r=await fetch(await khoaUrl(id),{method:'PATCH',headers:{Authorization:'Bearer '+await idToken(),'Content-Type':'application/json'},body:JSON.stringify({fields:{data:{stringValue:JSON.stringify({off:!!off,at:Date.now()})},updated:{integerValue:String(Date.now())}}})});
     if(!r.ok)throw new Error('khoa '+r.status);return true}
   async function keyIsOff(id){const r=await fetch(await khoaUrl(id),{headers:{Authorization:'Bearer '+await idToken()}});if(r.status===404)return false;if(!r.ok)throw new Error('khoa '+r.status);const j=await r.json();try{return !!JSON.parse(j.fields.data.stringValue).off}catch(e){return false}}
  return {keyOff,keyIsOff,keyPing,keyPingGet,start,run,full,check,putMedia,getMedia,chip:()=>!FB?'':`<button class="syncchip ${st.state}" data-sync>${chipInner()}</button>`,detail:()=>`<div id="sysync">${detail()}</div>`,get state(){return st},get on(){return !!FB},get ok1(){return ok1||!SPACE}};
})();

/* ---------- tay cầm (controller), giống addon Contanki của Anki ---------- */
const PAD=(()=>{
  const BTN=['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','↑','↓','←','→','Xbox'];
  const CTX=[['all',L('Mọi màn','Everywhere')],['q',L('Ôn thẻ: mặt trước','Review: question')],['a',L('Ôn thẻ: mặt sau','Review: answer')],['flip',L('Deck tự lướt','Flip deck')],['ex',L('Luyện đề','Practice tests')]];
  const ACT={
    none:[L('Không làm gì','Nothing')],
    select:[L('Bấm mục đang chọn','Press selected')],click:[L('Click chuột tại con trỏ','Mouse click at cursor')],back:[L('Quay lại / thoát','Back / exit')],
    up:[L('Chọn mục trên','Move up')],down:[L('Chọn mục dưới','Move down')],left:[L('Chọn mục trái','Move left')],right:[L('Chọn mục phải','Move right')],
    flip:[L('Lật thẻ','Flip card')],good:[L('Nhớ','Remembered')],again:[L('Quên','Forgot')],undo:[L('Hoàn tác','Undo')],
    next:[L('Thẻ sau','Next card')],prev:[L('Thẻ trước','Previous card')],star:[L('Gắn sao ★','Star ★')],
    sizeup:[L('Chữ to hơn','Bigger text')],sizedn:[L('Chữ nhỏ hơn','Smaller text')],menu:[L('Mở menu ⋯','Open ⋯ menu')],
    tabn:[L('Tab kế tiếp','Next tab')],tabp:[L('Tab trước','Previous tab')],
    sup:[L('Cuộn lên','Scroll up')],sdn:[L('Cuộn xuống','Scroll down')],
    exok:[L('Chốt đáp án / câu tiếp','Confirm / next')],exup:[L('Chọn đáp án trên','Previous option')],exdn:[L('Chọn đáp án dưới','Next option')],exau:[L('Phát / dừng audio','Play / pause audio')],
    exnx:[L('Câu sau','Next question')],expick:[L('Bôi từ để thêm vào Từ chờ soạn','Pick a word to save')],exspu:[L('Thu nhỏ khung bài đọc (không có bài đọc: chữ nhỏ hơn)','Shrink passage pane')],exspd:[L('Mở rộng khung bài đọc (không có bài đọc: chữ to hơn)','Grow passage pane')],expv:[L('Câu trước','Previous question')]};
  // mặc định theo bộ nút anh đang dùng trong Contanki (Xbox Series)
  const DEF={all:{11:'click',0:'select',1:'back',4:'tabp',5:'tabn',6:'sizedn',7:'sizeup',8:'back',9:'menu',12:'up',13:'down',14:'left',15:'right'},
    q:{0:'flip',1:'none',2:'none',3:'none',4:'undo',5:'none',12:'sup',13:'sdn'},a:{0:'good',1:'again',2:'again',3:'good',4:'undo',5:'none',12:'sup',13:'sdn'},
    flip:{0:'flip',1:'back',3:'star',12:'sup',13:'sdn',14:'prev',15:'next',4:'prev',5:'next'},
    ex:{0:'exok',1:'back',2:'exau',3:'expick',6:'exspd',7:'exspu',4:'expv',5:'exnx',12:'exup',13:'exdn',14:'expv',15:'exnx'}};
  const cfg=()=>S.pad||{};
  const on=()=>cfg().on!==0;
  const map=c=>Object.assign({},DEF[c]||{},(cfg().b||{})[c]||{});
  let shown=0,raf=0,prev=[],held={},cap=null,lastId='',hint=null,focusEl=null,ax=[0,0,0,0];
  const pads=()=>[...(navigator.getGamepads?navigator.getGamepads():[])].filter(g=>g&&g.connected);
  function ctx(){if(document.querySelector('.veil,.vqpop'))return 'all';if(AK&&AK.list&&AK.list[AK.i])return AK.show?'a':'q';if(FV&&FV.view!=='list'&&FV.key)return 'flip';if(SS&&SS.key&&document.querySelector('.exsess'))return 'ex';return 'all'}
  const vis=el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2&&r.bottom>0&&r.top<innerHeight&&getComputedStyle(el).visibility!=='hidden'};
  function items(){const root=[...document.querySelectorAll('.veil,.vqpop')].pop()||document;
    const all=[...root.querySelectorAll('button,a[href],input,select,textarea,[data-tab],[data-sub],.dn,[tabindex]')].concat([...root.querySelectorAll('#app div,#app li,#app span')].filter(e=>e.onclick));
    return all.filter(e=>!e.disabled&&vis(e)&&!e.closest('.szpop:not(.open)'))}
  function mark(el){if(focusEl)focusEl.classList.remove('padfocus');focusEl=el;if(!el)return;el.classList.add('padfocus');try{el.focus({preventScroll:true})}catch(e){}el.scrollIntoView({block:'nearest',behavior:'smooth'})}
  function move(dx,dy){const list=items();if(!list.length)return;
    if(!focusEl||!document.contains(focusEl)||!list.includes(focusEl)){mark(list.find(e=>{const r=e.getBoundingClientRect();return r.top>=0})||list[0]);return}
    const a=focusEl.getBoundingClientRect(),ac=[a.left+a.width/2,a.top+a.height/2];let best=null,bs=1e9;
    list.forEach(e=>{if(e===focusEl||focusEl.contains(e)||e.contains(focusEl))return;const r=e.getBoundingClientRect(),c=[r.left+r.width/2,r.top+r.height/2];
      const d=[c[0]-ac[0],c[1]-ac[1]];const main=dx?d[0]*dx:d[1]*dy,side=dx?Math.abs(d[1]):Math.abs(d[0]);if(main<=4)return;const sc=main+side*2.5;if(sc<bs){bs=sc;best=e}});
    if(best)mark(best);else window.scrollBy({top:dy*160,behavior:'smooth'})}
  const key=k=>{const e={key:k,target:document.body,preventDefault(){},ctrlKey:false,metaKey:false};if(AK&&AK.key)AK.key(e);else if(FV&&FV.key)FV.key(e);else if(SS&&SS.key)SS.key(e)};
  const click=sel=>{const el=[...document.querySelectorAll(sel)].find(vis);if(el){el.click();return true}return false};
  function back(){const vq=document.querySelector('.vqpop [data-x="0"]');if(vq){vq.click();return}const v=[...document.querySelectorAll('.veil')].pop();if(v){const x=v.querySelector('.panel .iconbtn')||v.querySelector('.iconbtn');if(x)x.click();else v.remove();return}
    const p=document.querySelector('.szpop.open,#akpop.open');if(p){p.classList.remove('open');return}
    click('#fvq,#akq,#quit,#back,#eclose,#edx,#akb')}
  function tab(d){if(AK||SS||FV||document.querySelector('.veil'))return;const O=['home','browse','stats','exam','examstats','sys'];let i=O.indexOf(TAB);if(i<0)i=0;const n=O[(i+d+O.length)%O.length];
    const sb=document.querySelector(`[data-sub="${n}"]`);if(sb){sb.click();return}
    const mt=n==='browse'||n==='stats'?'home':n==='examstats'?'exam':n;const tb=document.querySelector(`[data-tab="${mt}"]`);if(tb)tb.click();
    if(TAB!==n){const s2=document.querySelector(`[data-sub="${n}"]`);if(s2)s2.click()}}
  function size(d){S.size=Math.max(0,Math.min(SIZES.length-1,S.size+d));save();applyLook();const v=document.getElementById('szv');if(v)v.textContent=SIZES[S.size]+'px';toast(SIZES[S.size]+'px')}
  function run(a){
    switch(a){
      case 'select':if(focusEl&&document.contains(focusEl)&&vis(focusEl))focusEl.click();else move(0,1);break;
      case 'back':back();break;
      case 'up':move(0,-1);break;case 'down':move(0,1);break;case 'left':move(-1,0);break;case 'right':move(1,0);break;
      case 'flip':key(' ');break;
      case 'exok':key('Enter');break;case 'exup':key('ArrowUp');break;case 'exdn':key('ArrowDown');break;case 'exau':key(' ');break;case 'exnx':key('ArrowRight');break;case 'expick':pick.start();break;case 'exspu':case 'exspd':{const pp=document.querySelector('.exsess #pp');if(!pp||!SS){const d=a==='exspu'?-1:1,c0=S.exSize==null?S.size:S.exSize;S.exSize=Math.max(0,Math.min(SIZES.length-1,c0+d));save();applyLook();toast(SIZES[S.exSize]+'px');break}
        const sp=pp.parentElement;if(sp&&getComputedStyle(sp).flexDirection==='row'){S.exPw=Math.min(75,Math.max(25,(S.exPw||50)+(a==='exspu'?-4:4)));pp.style.setProperty('--pw',S.exPw+'%');save();break}
        SS.ph=Math.min(78,Math.max(15,(SS.ph||42)+(a==='exspu'?-5:5)));pp.style.setProperty('--ph',SS.ph+'%');break}case 'expv':key('ArrowLeft');break;case 'good':key('3');break;case 'again':key('1');break;
      case 'undo':if(AK)key('Backspace');break;
      case 'next':key('ArrowRight');break;case 'prev':key('ArrowLeft');break;case 'star':key('s');break;
      case 'sizeup':size(1);break;case 'sizedn':size(-1);break;
      case 'menu':click('#akmenu,#opmenu,[data-menu],.dots');break;
      case 'tabn':tab(1);break;case 'tabp':tab(-1);break;
      case 'click':mclick();break;
      case 'sup':scrollBy(-innerHeight*.5);break;case 'sdn':scrollBy(innerHeight*.5);break}}
  // con trỏ chuột bằng cần phải, giống Contanki
  let cur=null,cx=innerWidth/2,cy=innerHeight/2,cmoved=0,hov=null,lt=0;
  const cursorOn=()=>cur&&Date.now()-cmoved<3500;
  function cursorEl(){if(!cur){cur=document.createElement('div');cur.className='padcursor';cur.innerHTML='<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2.5l15 9.2-6.6 1.4 3.9 7.3-3 1.6-3.9-7.4L4 19z" fill="#fff" stroke="#1d2b44" stroke-width="1.8" stroke-linejoin="round"/></svg>';document.body.appendChild(cur)}return cur}
  function under(){const el=document.elementFromPoint(cx,cy);return el}
  function clickable(el){return el&&el.closest('button,a[href],input,select,textarea,label,[data-tab],[data-sub],[data-fi],[data-study],[data-flipd],[data-sec],.dn,[tabindex],.fc,.frow,.opt,[onclick]')}
  function hover(){const el=clickable(under());if(el!==hov){if(hov)hov.classList.remove('padhover');hov=el;if(el)el.classList.add('padhover')}}
  function moveCursor(dx,dy){const c=cursorEl();cx=Math.max(2,Math.min(innerWidth-2,cx+dx));cy=Math.max(2,Math.min(innerHeight-2,cy+dy));
    c.style.transform=`translate(${cx}px,${cy}px)`;c.classList.add('on');cmoved=Date.now();hover();if(pick.on)pick.at(cx,cy)}
  function mclick(){if(!cur)return;const el=under();if(!el)return;const o={bubbles:true,cancelable:true,clientX:cx,clientY:cy,view:window,button:0};
    cur.classList.add('tap');setTimeout(()=>cur&&cur.classList.remove('tap'),160);cmoved=Date.now();
    try{el.dispatchEvent(new PointerEvent('pointerdown',Object.assign({pointerType:'mouse',isPrimary:true},o)))}catch(e){}el.dispatchEvent(new MouseEvent('mousedown',o));
    try{el.dispatchEvent(new PointerEvent('pointerup',Object.assign({pointerType:'mouse',isPrimary:true},o)))}catch(e){}el.dispatchEvent(new MouseEvent('mouseup',o));
    const t=el.closest('input,textarea,select');if(t){t.focus();if(t.tagName==='SELECT'&&t.showPicker)try{t.showPicker()}catch(e){}}
    el.dispatchEvent(new MouseEvent('click',o));setTimeout(hover,60)}
  setInterval(()=>{if(cur&&!cursorOn()){cur.classList.remove('on');if(hov){hov.classList.remove('padhover');hov=null}}},500);
  // bôi từ bằng tay cầm: ←→ đổi từ, ↑ nối thêm từ sau, ↓ bớt, A thêm vào Từ chờ soạn, B/Y thoát
  const pick=(()=>{let segs=[],i=0,j=0,eo=0,bar=null,last=null;const P={on:false};
    const qkey=()=>{const q=SS&&SS.qs&&SS.qs[SS.i];return q?(q.p?'p:'+QI[q.id].ex.id+'|'+q.p:'q:'+q.id):''};
    const txt=k=>segs[k]?segs[k].n.nodeValue.slice(segs[k].s,segs[k].e):'';
    const seg=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('ja',{granularity:'word'}):null;
    function collect(){const out=[];const roots=[...document.querySelectorAll('.exsess #pp,.exsess .stem,.exsess .opt .l>span:last-child,.exsess .opt .ex,.exsess .script')].filter(vis);
      roots.forEach(r=>{const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode())){const t=n.nodeValue;if(!JPRE.test(t))continue;
        const parts=seg?[...seg.segment(t)].map(x=>({s:x.index,e:x.index+x.segment.length,w:x.segment})):[...t.matchAll(/[぀-ヿ㐀-鿿豈-﫿々ー]+/g)].map(m=>({s:m.index,e:m.index+m[0].length,w:m[0]}));
        parts.forEach(x=>{if(JPRE.test(x.w))out.push({n,s:x.s,e:x.e})})}});return out}
    function show(){const a=segs[i],b=segs[j];if(!a||!b)return;const r=document.createRange();r.setStart(a.n,a.s);r.setEnd(b.n,Math.max(b.s+1,b.e-(j===i?eo:0)));const sl=window.getSelection();sl.removeAllRanges();sl.addRange(r);
      const el=a.n.parentElement;if(el)el.scrollIntoView({block:'nearest',behavior:'smooth'});
      if(bar){const t=vqNorm(r.toString());bar.querySelector('b').textContent=t}}
    P.start=()=>{segs=collect();if(!segs.length){toast(L('Không có chữ Nhật để bôi','No Japanese text here'));return}
      const sl=window.getSelection();let k=0;
      if(last&&last.key===qkey()){k=Math.min(last.k,segs.length-1);if(txt(k)!==last.w){let best=-1,bd=1e9;segs.forEach((x,m)=>{if(txt(m)===last.w&&Math.abs(m-last.k)<bd){bd=Math.abs(m-last.k);best=m}});if(best>=0)k=best}}
      if(sl&&sl.rangeCount&&!sl.isCollapsed){const n0=sl.getRangeAt(0).startContainer;const f=segs.findIndex(x=>x.n===n0);if(f>=0)k=f}
      if(cursorOn()){const f=segAt(cx,cy);if(f>=0)k=f}
      i=j=k;eo=0;P.on=true;document.body.classList.add('padpick');
      if(!bar){bar=document.createElement('div');bar.className='padpickbar';document.body.appendChild(bar)}
      bar.innerHTML=`<b class="jp"></b><span>${chip(14)}${chip(15)} ${L('đổi từ','move')}</span><span>${chip(12)} ${L('nối thêm','extend')}</span><span>${chip(13)} ${L('bớt','shrink')}</span><span>${chip(0)} ${L('thêm vào Từ chờ soạn','save word')}</span><span>${chip(2)} ${L('duyệt từ này','browse')}</span><span>${chip(1)} ${L('thôi','cancel')}</span>`;show()};
    const segAt=(x,y)=>{let n=null,o=0;if(document.caretRangeFromPoint){const r=document.caretRangeFromPoint(x,y);if(r){n=r.startContainer;o=r.startOffset}}
      else if(document.caretPositionFromPoint){const r=document.caretPositionFromPoint(x,y);if(r){n=r.offsetNode;o=r.offset}}
      if(!n||n.nodeType!==3)return -1;let k=segs.findIndex(x=>x.n===n&&o>=x.s&&o<x.e);if(k<0)k=segs.findIndex(x=>x.n===n&&o===x.e);return k};
    P.at=(x,y)=>{if(!P.on)return;const k=segAt(x,y);if(k>=0&&(k!==i||j!==i||eo)){i=j=k;eo=0;show()}};
    P.stop=()=>{if(P.on&&segs[i])last={key:qkey(),k:i,w:txt(i)};P.on=false;document.body.classList.remove('padpick');if(bar){bar.remove();bar=null}const sl=window.getSelection();if(sl)sl.removeAllRanges()};
    P.btn=b=>{const same=k=>segs[k]&&segs[i]&&segs[k].n===segs[i].n&&segs[k].s===segs[j].e;
      if(b===14||b===4){if(i>0){i--;j=i;eo=0;show()}}
      else if(b===15||b===5){if(j<segs.length-1){i=j+1;j=i;eo=0;show()}}
      else if(b===12){if(eo>0){eo--;show();return}const blk=x=>x.n.parentElement&&x.n.parentElement.closest('#pp,.stem,.opt,.script');const nx=segs[j+1];
        if(nx&&blk(nx)===blk(segs[j])){j++;show()}}
      else if(b===13){if(j>i){j--;show()}else if(segs[i]&&segs[i].e-segs[i].s-eo>1){eo++;show()}}
      else if(b===0){const t=vqNorm(window.getSelection().toString());const ctxEl=segs[i].n.parentElement;const c=ctxEl?(ctxEl.closest('.stem,.opt,p,li,div')||ctxEl).textContent.trim().slice(0,140):'';P.stop();if(t&&t.length<=20){vqManual(t,c);setTimeout(()=>{const x=document.querySelector('.vqpop [data-x="1"]')||document.querySelector('.vqpop [data-x="0"]');if(x)mark(x)},500)}}
      else if(b===2){const t=vqNorm(window.getSelection().toString());P.stop();if(t)vqBrowse(t)}
      else if(b===1||b===3)P.stop()};
    return P})();
  function press(b){if(cap){const c=cap;cap=null;c(b);return}if(!on())return;
    if(b===0&&cursorOn()&&ctx()==='all'){mclick();return}
    if(pick.on){if(!document.querySelector('.exsess')){pick.stop();}else{pick.btn(b);return}}
    if(ctx()==='ex'&&SS&&SS.anyGo&&SS.goNext&&![3,4,6,7,8,9,14,16].includes(b)){SS.goNext();shown=Date.now();return}
    const c=ctx();let a=c!=='all'?map(c)[b]:undefined;if(a===undefined||a==='inherit')a=map('all')[b];
    if(a&&a!=='none'){run(a);shown=Date.now();legend()}}
  function scrollAt(dy){// cuộn vùng nằm dưới con trỏ (hoặc giữa màn hình)
    let el=document.elementFromPoint(cur?cx:innerWidth/2,cur?cy:innerHeight/2);
    if(cur&&el&&el.closest&&el.closest('.padcursor'))el=null;
    while(el&&el!==document.body){const cs=getComputedStyle(el);if(/(auto|scroll)/.test(cs.overflowY)&&el.scrollHeight>el.clientHeight+2){el.scrollTop+=dy;return true}el=el.parentElement}return false}
  function scrollBy(dy){if(!on())return;if(scrollAt(dy))return;{const pp=!cur&&document.querySelector('.exsess #pp');if(pp){pp.scrollTop+=dy;return}}const f=[...document.querySelectorAll('.fvstage .face')].find(e=>vis(e)&&e.scrollHeight>e.clientHeight+2);
    const tgt=FV&&f&&f.scrollHeight>f.clientHeight?f:(document.querySelector('.sess')&&document.querySelector('.sess').scrollHeight>document.querySelector('.sess').clientHeight?document.querySelector('.sess'):null);
    if(tgt)tgt.scrollTop+=dy;else window.scrollBy(0,dy)}
  function tick(t){raf=0;const g=pads()[0];if(!g){prev=[];return}const dt=lt?Math.min(50,t-lt)/16.7:1;lt=t;
    if(g.id!==lastId){lastId=g.id;shown=Date.now();toast(L('Đã nhận tay cầm','Controller connected'));legend()}
    const tkon=on()&&ctx()==='all'&&typeof TKV!=='undefined'&&TKV&&TKV.zoom&&document.getElementById('tkview');
    g.buttons.forEach((b,i)=>{const p=b.pressed||b.value>.5;
      if(p&&!prev[i]&&!(tkon&&(i===6||i===7))){held[i]=t;press(i)}
      else if(p&&prev[i]&&(i>=12&&i<=15||(i===6||i===7)&&ctx()==='ex')&&t-held[i]>380){held[i]=t-(i<8?340:300);press(i)}
      prev[i]=p});
    const dz=.12,cv=v=>{const a=Math.abs(v);if(a<dz)return 0;const k=(a-dz)/(1-dz);return Math.sign(v)*(k*k*.75+k*.25)};
    const tkz=on()&&ctx()==='all'&&typeof TKV!=='undefined'&&TKV&&TKV.zoom&&document.getElementById('tkview')&&document.getElementById('tkview').isConnected?TKV:null;
    if(tkz){const tr=tkz.rect(),inT=cur&&cx>=tr.left&&cx<=tr.right&&cy>=tr.top&&cy<=tr.bottom;const lt2=(g.buttons[6]||{}).value||0,rt2=(g.buttons[7]||{}).value||0,zv=(rt2>.08?rt2:0)-(lt2>.08?lt2:0);
      if(zv)tkz.zoom(Math.exp(zv*.03*dt),inT?cx:null,inT?cy:null);
      const px=cv(g.axes[0]||0),py=cv(g.axes[1]||0);if(tkz.Z>1.001&&(inT||!cur)&&(px||py)){tkz.pan(px*14*dt,py*14*dt);raf=requestAnimationFrame(tick);g.buttons.forEach((b,i)=>prev[i]=b.pressed||b.value>.5);return}}
    const y1=cv(g.axes[1]||0);if(y1)scrollBy(y1*30*dt);
    const cz=v=>Math.hypot(g.axes[2]||0,g.axes[3]||0)<.28?0:cv(v);const mx=cz(g.axes[2]||0),my=cz(g.axes[3]||0);if((mx||my)&&on())moveCursor(mx*20*dt,my*20*dt);
    const x=g.axes[0]||0,y0=g.axes[1]||0;// cần trái gạt ngang = như phím trái/phải
    const st=Math.abs(x)>.6?(x>0?15:14):0;if(st&&!ax[0]){ax[0]=1;press(st)}else if(!st)ax[0]=0;
    raf=requestAnimationFrame(tick)}
  function start(){if(!raf&&pads().length)raf=requestAnimationFrame(tick)}
  addEventListener('gamepadconnected',start);addEventListener('gamepaddisconnected',()=>{lastId='';if(!pads().length){toast(L('Đã ngắt tay cầm','Controller disconnected'));legend()}});
  setInterval(start,1500);
  const chip=b=>`<span class="pbtn pb${b}">${BTN[b]||('#'+b)}</span>`;
  function legend(){const want=on()&&cfg().hint===1&&pads().length&&(ctx()!=='all')&&Date.now()-shown<5000;
    document.body.classList.toggle('padon',!!want);if(!want){if(hint){hint.remove();hint=null}return}
    if(!hint){hint=document.createElement('div');hint.className='padhint';document.body.appendChild(hint)}
    const c=ctx(),m=map(c),seen=new Set(),rows=Object.entries(m).filter(([b,a])=>a&&a!=='none'&&a!=='inherit'&&!seen.has(a)&&seen.add(a)).slice(0,5);
    hint.innerHTML=rows.map(([b,a])=>`<span>${chip(+b)}${esc(ACT[a]?ACT[a][0]:a)}</span>`).join('')}
  setInterval(legend,800);
  function settingsHTML(){const g=pads()[0];
    return `<div class="card"><div class="ot">${L('Tay cầm chơi game','Game controller')}</div>
    <div class="kv"><span>${L('Trạng thái','Status')}</span><b>${g?esc(g.id.replace(/\s*\(.*$/,'').slice(0,40)):L('chưa thấy, cắm vào rồi bấm 1 nút','not found, plug in and press a button')}</b></div>
    <div class="seg" style="margin-top:10px">${[[1,L('Bật','On')],[0,L('Tắt','Off')]].map(([k,l])=>`<button data-pon="${k}" class="${(on()?1:0)===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="tiny" style="margin-top:12px">${L('Bảng nút gợi ý khi học','Button hints while studying')}</div><div class="seg" style="margin-top:6px">${[[1,L('Hiện','Show')],[0,L('Ẩn','Hide')]].map(([k,l])=>`<button data-phi="${k}" class="${(cfg().hint===1?1:0)===k?'on':''}">${l}</button>`).join('')}</div>
    <button class="btn line" id="pmap" style="margin-top:12px">${L('Gán nút','Button mapping')}</button>
    <div class="tiny" style="margin-top:8px">${L('Mặc định giống Contanki: A lật thẻ / Nhớ, B Quên, LB hoàn tác. Cần phải là con trỏ chuột, bấm A hoặc nhấn cần phải để click. Cần trái để cuộn, mũi tên chọn mục, View để thoát.','Defaults follow Contanki: A flip / remembered, B forgot, LB undo. Right stick moves a mouse cursor, A or R3 clicks. Left stick scrolls, D-pad moves, View exits.')}</div></div>`}
  function bindSettings(redraw){
    document.querySelectorAll('[data-pon]').forEach(b=>b.onclick=()=>{S.pad=Object.assign({},cfg(),{on:+b.dataset.pon});save();legend();redraw()});
    document.querySelectorAll('[data-phi]').forEach(b=>b.onclick=()=>{S.pad=Object.assign({},cfg(),{hint:+b.dataset.phi});save();legend();redraw()});
    const m=document.getElementById('pmap');if(m)m.onclick=mapDialog}
  function mapDialog(){let cur='all';const v=document.createElement('div');v.className='veil';document.body.appendChild(v);
    const draw=()=>{const m=map(cur);const used=[...new Set(Object.keys(DEF.all).concat(Object.keys(DEF[cur]||{}),Object.keys(m)))].map(Number).sort((a,b)=>a-b);
      v.innerHTML=`<div class="panel"><div class="row" style="margin-bottom:10px"><div class="grow" style="font-weight:800;font-size:18px">${L('Gán nút tay cầm','Controller buttons')}</div><button class="iconbtn" id="pmx">${I.x}</button></div>
      <div class="seg wrapseg">${CTX.map(([k,l])=>`<button data-pc="${k}" class="${k===cur?'on':''}">${esc(l)}</button>`).join('')}</div>
      <div class="pmrows">${used.map(b=>`<div class="pmrow">${chip(b)}<select data-pb="${b}" class="field">${(cur==='all'?[]:[['inherit',L('Như "Mọi màn"','Same as Everywhere')]]).concat(Object.entries(ACT).map(([k,[l]])=>[k,l])).map(([k,l])=>`<option value="${k}" ${((m[b]===undefined||m[b]==='inherit')?(cur==='all'?k==='none':k==='inherit'):m[b]===k)?'selected':''}>${esc(l)}</option>`).join('')}</select></div>`).join('')}</div>
      <div class="row wrapbtn" style="margin-top:12px"><button class="btn line" id="padd">${L('Thêm nút: bấm trên tay cầm','Add: press a button')}</button><button class="btn line" id="prst">${L('Về mặc định','Reset')}</button></div></div>`;
      v.querySelector('#pmx').onclick=()=>v.remove();
      v.querySelectorAll('[data-pc]').forEach(b=>b.onclick=()=>{cur=b.dataset.pc;draw()});
      v.querySelectorAll('[data-pb]').forEach(s=>s.onchange=()=>{const P=Object.assign({},cfg());P.b=Object.assign({},P.b||{});P.b[cur]=Object.assign({},P.b[cur]||{});
        P.b[cur][s.dataset.pb]=s.value;S.pad=P;save()});
      v.querySelector('#padd').onclick=e=>{e.target.textContent=L('Đang chờ bạn bấm nút…','Press a button…');cap=b=>{const P=Object.assign({},cfg());P.b=Object.assign({},P.b||{});P.b[cur]=Object.assign({},P.b[cur]||{});if(!(b in map(cur)))P.b[cur][b]=cur==='all'?'none':'inherit';S.pad=P;save();draw()};start()};
      v.querySelector('#prst').onclick=()=>{const P=Object.assign({},cfg());if(P.b)delete P.b[cur];S.pad=P;save();draw()}};
    draw()}
  return {settingsHTML,bindSettings,start}})();

/* ---------- boot ---------- */
(async()=>{
  // mở link key khách trên máy đã có tài khoản chủ: hỏi rồi chuyển sang tài khoản khách (dữ liệu chủ giữ nguyên, bấm Thoát là về)
  {const hk=location.hash.match(/[#&]k=(K-[\w-]+)/);if(hk&&!GUEST&&ls.get('kotsu-code',null)){history.replaceState(null,'',location.pathname+location.search);
    if(confirm(L('Mở app bằng key khách trên máy này? Dữ liệu của anh vẫn giữ nguyên, bấm Thoát ở dải trên cùng là quay về.','Open with this guest key here? Your data stays; tap Leave to come back.'))){const g=await gkRead(hk[1]);
      if(g&&g.exp>Date.now()){window.LSRAW.set('kotsu-guest',JSON.stringify({k:hk[1],exp:g.exp,id:g.id||''}));location.reload();return}alert(L('Key không đúng hoặc đã hết hạn.','Invalid or expired key.'))}}}
  let c=ls.get('kotsu-code',null),gerr='';window.BOOTSTEP=GUEST?'đọc key khách':'đọc mã';
  if(GUEST){c=null;const g=GUEST.exp>Date.now()?await gkRead(GUEST.k):null;if(g&&g.exp>Date.now()){c=g.c;CODE_MEM=c;GSPACE='khach|'+(g.id||GUEST.k)}else{localStorage.removeItem('kotsu-guest');gerr=L('Key đã hết hạn. Nhờ người gửi key tạo key mới nhé.','This key has expired.')}
    setInterval(()=>{if(GUEST.exp<=Date.now()){localStorage.removeItem('kotsu-guest');location.reload()}},60000);
    if(c){const gid=g.id||GUEST.k,chk=()=>SYNC.keyIsOff(gid).then(off=>{if(off){localStorage.removeItem('kotsu-guest');window.LSRAW.set('kotsu-gkoff','1');location.reload()}}).catch(()=>{});setTimeout(chk,3000);setInterval(chk,300000);
      const ping=on=>{try{SYNC.keyPing(gid,on).catch(()=>{})}catch(e){}};const beat=()=>{if(!document.hidden)ping(true)};setTimeout(beat,2000);setInterval(beat,60000);
      document.addEventListener('visibilitychange',()=>ping(!document.hidden));addEventListener('pagehide',()=>ping(false))}}
  if(!GUEST&&window.LSRAW.get('kotsu-gkoff')){window.LSRAW.del('kotsu-gkoff');const m=L('Key này đã bị tắt. Nhờ người gửi key bật lại hoặc tạo key mới nhé.','This key was turned off.');if(!c)gerr=m;else setTimeout(()=>toast(m),1500)}
  window.BOOTSTEP='tải bộ đề';if(c){try{DATA=await loadContent(c);indexData()}catch(e){DATA=null}}
  window.BOOTSTEP='mở bộ thẻ';
  // bản 223: khách không nhận deck nào của Nhân (kể cả Ngữ pháp JLPT, Nhân dặn), chỉ có bộ đề; khách tự tạo deck nếu muốn
  if(DATA&&!GUEST)await openBundle(c);
  window.BOOTSTEP='vẽ màn hình';
  // bản 219: vẽ lỗi thì ghi lỗi (hộp trợ giúp ở màn chào hiện ra), rồi thử vẽ lại từ màn Học thẻ để app vẫn mở được
  if(gerr)lockScreen(gerr);else try{render()}catch(e){console.error(e);try{window.BOOTERR&&window.BOOTERR(e)}catch(_){}SS=null;AK=null;FV=null;TAB='home';try{render()}catch(e2){try{window.BOOTERR&&window.BOOTERR(e2)}catch(_){}TAB='sys';render()}}window.BOOTSTEP='xong';if(DATA)SYNC.start(GUEST?GSPACE:c);
  // bản 223: khách nào đã lỡ nhận deck Ngữ pháp JLPT (bản 216–222) thì gỡ khỏi kho của khách (chỉ kho khách, sau khi đồng bộ bật để xóa cả bản trên mây)
  if(GUEST&&DATA)setTimeout(async()=>{try{const ds=(await ANKI.all('decks')).filter(d=>/^dgram/.test(d.id)).sort((a,b)=>b.id.length-a.id.length);if(!ds.length)return;for(const d of ds)await ANKI.delDeck(d.id);ST=null;if(!SS&&!AK&&!FV)render()}catch(e){console.warn('gỡ deck ngữ pháp khách',e)}},8000);FLYBY.start();vqSelInit();if(DATA)setTimeout(()=>vqScan().then(vqToast),25000);
  const it=document.getElementById('intro');if(it){const wait=Math.max(0,1800-(Date.now()-(window.T0||0)));setTimeout(()=>{it.classList.add('out');setTimeout(()=>it.remove(),700)},wait)}
})();
})();
