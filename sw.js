// kotsu: service worker chỉ để báo khi cá nguy. Không chặn tải trang, không lưu đệm file nào.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick',e=>{e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('focus' in c)return c.focus()}return self.clients.openWindow('./')}))});
// app ghi danh sách hạn chết của từng con vào cache 'kotsu-alert'; ở đây chỉ đọc ra và báo con nào sắp tới hạn
async function check(){const c=await caches.open('kotsu-alert');const r=await c.match('alert');if(!r)return;const d=await r.json();
  const now=Date.now(),H=(d.h||24)*36e5,sent=d.sent||{},u=d.u||[' giờ',' ngày'];let ch=0;
  const q=d.q||[23,7];let qe=0;if(q[0]!==q[1]){const t=new Date(now),h=t.getHours()+t.getMinutes()/60;if(q[0]<q[1]?(h>=q[0]&&h<q[1]):(h>=q[0]||h<q[1])){const e=new Date(now);e.setHours(q[1],0,0,0);if(e.getTime()<=now)e.setDate(e.getDate()+1);qe=e.getTime()}}
  for(const x of d.list||[]){if(x.at<=now||x.at-now>(x.hw?x.hw*36e5:H)||sent[x.key]||(qe&&x.at>qe))continue;const h=Math.max(1,Math.round((x.at-now)/36e5));
    await self.registration.showNotification(x.title,{body:x.body.replace('{h}',h<48?h+u[0]:Math.round(h/24)+u[1]),tag:x.key,icon:'img/ruoi-192.png'});sent[x.key]=now;ch=1}
  if(ch){d.sent=sent;await c.put('alert',new Response(JSON.stringify(d),{headers:{'content-type':'application/json'}}))}}
self.addEventListener('periodicsync',e=>{if(e.tag==='kotsu-fish')e.waitUntil(check())});
