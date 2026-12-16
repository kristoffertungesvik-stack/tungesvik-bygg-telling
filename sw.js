/* Tungesvik Bygg – opne appen utan nett.
   - App-sidene: nettet først (alltid nyaste versjon når det er dekning), lagra kopi når nettet sviktar.
   - Bibliotek frå CDN (versjonerte adresser): lagra kopi først.
   - GitHub-API-et (teljedata og varelista) går alltid rett til nettet og blir aldri lagra her. */
const VER = 'tb-v1';
const APP = 'tb-app-' + VER, LIB = 'tb-lib-' + VER;
const SIDER = ['./', './index.html', './tilsett/', './tilsett/index.html', './plan/', './plan/index.html',
  './manifest.json?v=tb2', './tilsett/manifest.json?v=tb2', './logo.svg', './ikon.svg',
  './ikon-192.png?v=tb2', './ikon-512.png?v=tb2', './apple-touch-icon.png?v=tb2'];
const CDN = ['cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com'];
const VENT_MS = 4000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => Promise.all(SIDER.map(u => c.add(new Request(u, {cache: 'reload'})).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tb-') && k !== APP && k !== LIB).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function medTid(p, ms){ return new Promise((ok, feil) => { const t = setTimeout(() => feil(new Error('tid')), ms); p.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); feil(e); }); }); }

async function appSide(req){
  const c = await caches.open(APP);
  const nett = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; });
  try { return await medTid(nett, VENT_MS); }
  catch (e) {
    const lagra = await c.match(req, {ignoreSearch: true});
    if (lagra) { nett.catch(() => null); return lagra; }
    try { return await nett; }
    catch (e2) {
      /* ukjend adresse under appen: vis startsida for den delen */
      const u = new URL(req.url), base = u.pathname.includes('/tilsett/') ? './tilsett/' : u.pathname.includes('/plan/') ? './plan/' : './';
      return (await c.match(new URL(base, self.registration.scope).href)) || Response.error();
    }
  }
}
async function bibliotek(req){
  const c = await caches.open(LIB);
  const lagra = await c.match(req);
  if (lagra) return lagra;
  const r = await fetch(req);
  if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.hostname === 'api.github.com' || u.hostname.endsWith('githubusercontent.com')) return;
  if (CDN.includes(u.hostname)) { e.respondWith(bibliotek(req)); return; }
  if (u.origin === self.location.origin && u.pathname.startsWith(new URL(self.registration.scope).pathname)) e.respondWith(appSide(req));
});
