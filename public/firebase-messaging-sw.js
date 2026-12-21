/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js');

const PWA_STATIC_CACHE = 'gs-music-pwa-v3';
const PRECACHE_ASSETS = [
  '/offline',
  '/manifest.json',
  '/favicon.ico',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/musics_logo.png',
];

const INLINE_OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>You Are Offline - GaneshSpace Music</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;background:#121212;color:#fff;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;justify-content:space-between;padding:24px;}
  header,footer{max-width:860px;width:100%;margin:0 auto;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#737373;}
  header{border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:14px;color:#fff;font-weight:900;font-size:15px;}
  header span.g{color:#1ed760;}
  header span.s{font-family:ui-monospace,monospace;font-size:11px;color:#737373;letter-spacing:.14em;}
  main{max-width:860px;width:100%;margin:auto;padding:36px 0;display:grid;grid-template-columns:1fr;gap:32px;}
  @media(min-width:768px){main{grid-template-columns:5fr 7fr;align-items:start;}}
  .tag{color:#1ed760;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;}
  h1{font-size:40px;margin:10px 0 12px;font-weight:900;letter-spacing:-.03em;line-height:1.05;}
  p{color:#a3a3a3;font-size:14px;line-height:1.6;margin:0 0 22px;max-width:340px;}
  button{background:#1ed760;color:#0a0a0a;border:0;border-radius:4px;padding:11px 20px;font-size:14px;font-weight:700;cursor:pointer;}
  .hud{display:flex;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:10px;margin-bottom:12px;font-family:ui-monospace,monospace;font-size:11px;color:#737373;}
  .hud b{color:#fff;} .hud b.hi{color:#1ed760;}
  canvas{width:100%;height:auto;display:block;cursor:pointer;touch-action:manipulation;}
  footer{border-top:1px solid rgba(255,255,255,.1);padding-top:14px;}
</style>
</head>
<body>
  <header><div>GaneshSpace <span class="g">Music</span></div><span class="s">OFFLINE</span></header>
  <main>
    <section>
      <div class="tag">No Connection</div>
      <h1>You are offline.</h1>
      <p>Check your Wi-Fi or mobile data and try again to open GaneshSpace Music.</p>
      <button onclick="window.location.reload()">Try Again</button>
    </section>
    <section>
      <div class="hud"><span>TEMPO RUN</span><span>SCORE <b id="sc">0000</b> &nbsp; BEST <b class="hi" id="bs">0000</b></span></div>
      <canvas id="c" width="540" height="200"></canvas>
    </section>
  </main>
  <footer><span>Streaming resumes when online.</span><span style="font-family:ui-monospace,monospace;font-size:11px">GS MUSIC</span></footer>
  <script>
  (function(){
    var c=document.getElementById('c'),x=c.getContext('2d'),scEl=document.getElementById('sc'),bsEl=document.getElementById('bs');
    var G=162,PX=64,W=540,H=200,run=0,over=0,py=0,vy=0,gr=1,sp=250,sc=0,bs=0,obs=[],st=0.9,lt=0;
    try{bs=+(localStorage.getItem('gs_offline_tempo_best_v1')||0)||0;}catch(e){}
    bsEl.textContent=String(bs).padStart(4,'0');
    function jump(){if(!run||over){run=1;over=0;sc=0;sp=250;py=0;vy=0;gr=1;obs=[];st=0.9;lt=0;return;}if(gr){vy=-440;gr=0;}}
    c.addEventListener('pointerdown',function(e){e.preventDefault();jump();});
    window.addEventListener('keydown',function(e){if(e.code==='Space'||e.code==='ArrowUp'){e.preventDefault();jump();}});
    function tick(t){
      if(!lt)lt=t;var dt=Math.min(0.05,(t-lt)/1000);lt=t;
      if(run&&!over){
        sp=Math.min(460,sp+dt*9);sc+=dt*11;scEl.textContent=String(Math.floor(sc)).padStart(4,'0');
        vy+=1300*dt;py+=vy*dt;if(py>=0){py=0;vy=0;gr=1;}
        st-=dt;if(st<=0){obs.push({x:W+10,w:13,h:22+Math.floor(Math.random()*22)});st=Math.max(0.7,1.35-(sp-250)/480)+Math.random()*0.5;}
        for(var i=obs.length-1;i>=0;i--){var o=obs[i];o.x-=sp*dt;if(o.x<-20){obs.splice(i,1);continue;}if(PX+16>o.x&&PX+3<o.x+o.w&&G+py>G-o.h+3){over=1;var f=Math.floor(sc);if(f>bs){bs=f;bsEl.textContent=String(bs).padStart(4,'0');try{localStorage.setItem('gs_offline_tempo_best_v1',String(bs));}catch(e){}}}}
      }
      x.fillStyle='#121212';x.fillRect(0,0,W,H);
      x.fillStyle='#333';x.fillRect(0,G,W,1);
      x.fillStyle='#e5e5e5';for(var j=0;j<obs.length;j++){x.fillRect(obs[j].x,G-obs[j].h,obs[j].w,obs[j].h);}
      x.fillStyle=over?'#f59e0b':'#1ed760';x.fillRect(PX,G-24+py,5,24);x.fillRect(PX+7,G-28+py,5,28);x.fillRect(PX+14,G-22+py,5,22);
      if(!run||over){x.fillStyle=over?'#fff':'#737373';x.font='600 12px monospace';x.textAlign='center';x.fillText(over?'OFF BEAT — TAP OR SPACE':'TAP OR PRESS SPACE',W/2,84);}
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })();
  </script>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PWA_STATIC_CACHE)
      .then(async (cache) => {
        await Promise.all(
          PRECACHE_ASSETS.map((assetUrl) => cache.add(assetUrl).catch(() => {}))
        );
        // Also precache Next.js JS/CSS chunks referenced by /offline so the React mini-games
        // hydrate cleanly when launched offline with zero prior visit to /offline.
        try {
          const offlineRes = await fetch('/offline', { cache: 'no-store' });
          if (offlineRes && offlineRes.ok) {
            await cache.put('/offline', offlineRes.clone());
            const html = await offlineRes.text();
            const assetMatches = html.match(/\/_next\/static\/[^"'\s<>)]+/g) || [];
            const uniqueAssets = Array.from(new Set(assetMatches)).slice(0, 40);
            await Promise.all(
              uniqueAssets.map((u) => cache.add(u).catch(() => {}))
            );
          }
        } catch {}
      })
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('gs-music-pwa-') && k !== PWA_STATIC_CACHE).map((k) => caches.delete(k))
        )
      )
      .catch(() => {})
      .then(() => self.clients.claim())
  );
});

// Static-asset caching + offline navigation fallback for Web, PWA, and Android TWA
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls, auth handlers, or Next.js HMR dev sockets
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/webpack') ||
    url.pathname.includes('firebase-messaging-sw.js')
  ) {
    return;
  }

  // Network-first page navigation with branded /offline fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && url.pathname === '/offline') {
            const clone = res.clone();
            caches.open(PWA_STATIC_CACHE).then((c) => c.put('/offline', clone)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cachedOffline = await caches.match('/offline');
          if (cachedOffline) return cachedOffline;
          const cachedPage = await caches.match(req);
          if (cachedPage) return cachedPage;
          return new Response(INLINE_OFFLINE_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        })
    );
    return;
  }

  const isCacheableStatic =
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/screenshots/') ||
    url.pathname.startsWith('/_next/static/') ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/favicon.ico';

  if (isCacheableStatic) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(PWA_STATIC_CACHE).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        });
      })
    );
  }
});

(function initMessagingSw() {
  try {
    const params = new URLSearchParams(self.location.search || '');
    const apiKey = params.get('apiKey');
    const projectId = params.get('projectId');
    const messagingSenderId = params.get('messagingSenderId');
    const appId = params.get('appId');

    if (apiKey && projectId && messagingSenderId && appId) {
      if (!firebase.apps.length) {
        firebase.initializeApp({
          apiKey,
          authDomain: params.get('authDomain') || `${projectId}.firebaseapp.com`,
          projectId,
          storageBucket: params.get('storageBucket') || '',
          messagingSenderId,
          appId,
        });
      }

      const messaging = firebase.messaging();
      messaging.onBackgroundMessage((payload) => {
        const title = payload?.notification?.title || payload?.data?.title || 'GaneshSpace Music';
        const body = payload?.notification?.body || payload?.data?.body || 'New vibes are waiting for you.';
        const image = payload?.notification?.image || payload?.data?.image || '';
        const targetUrl = payload?.fcmOptions?.link || payload?.data?.url || '/musics';

        const options = {
          body,
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-96x96.png',
          data: { url: targetUrl },
          ...(image ? { image } : {}),
        };

        return self.registration.showNotification(title, options);
      });
    }
  } catch (err) {
    console.error('[firebase-messaging-sw] Init error:', err);
  }
})();

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/musics';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
