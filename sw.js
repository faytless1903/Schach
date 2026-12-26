// Offline-Betrieb: neueste Version vom Server, sonst die gespeicherte. Bei jeder Veröffentlichung V hochzählen.
const V = 'schach-v31', FILES = ["./", "index.html", "config.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "css/app.css", "js/app.js", "js/board.js", "js/bot.js", "js/chess.js", "js/chesscom.js", "js/cloud.js", "js/engine.js", "js/insight.js", "js/openings.js", "js/pieces.js", "js/book.js", "js/stats.js", "js/fazit.js", "js/taktik.js", "data/r400.json", "data/r500.json", "data/r600.json", "data/r700.json", "data/r800.json", "data/r900.json", "data/r1000.json", "data/r1100.json", "data/r1200.json", "js/store.js", "engine/stockfish-wasm.js", "css/native.css", "js/intro.js", "js/native.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('schach-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || (u.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) return;
  const big = u.pathname.includes('/engine/'), hit = () => caches.open(V).then(c => c.match(r, { ignoreSearch: true }));
  const net = () => fetch(r, u.origin === location.origin && r.mode !== 'navigate' ? { cache: 'no-cache' } : undefined).then(x => { if (x.ok) { const y = x.clone(); caches.open(V).then(c => c.put(r, y)); } return x; });
  e.respondWith(big ? hit().then(m => m || net()) : net().catch(() => hit().then(m => m || Response.error())));
});
