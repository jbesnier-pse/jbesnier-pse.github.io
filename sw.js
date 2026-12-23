/* Hors connexion : le réseau d'abord (donc toujours la dernière version), la copie enregistrée seulement s'il ne répond pas. */
const RESERVE = "pse-1", MAX = 160;
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(RESERVE), r = await fetch("./", {cache: "no-cache"});
    if (!r.ok) return;
    const page = await r.clone().text(); await c.put("./", r);
    const f = [...page.matchAll(/(?:src|href)="([^":]+\.(?:js|css)(?:\?[^"]*)?)"/g)].map(m => m[1]);
    await Promise.allSettled(f.map(u => c.add(u)));
  })());
});
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== RESERVE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== "GET" || u.origin !== location.origin || q.headers.has("range")) return;
  e.respondWith((async () => {
    const c = await caches.open(RESERVE), cle = q.mode === "navigate" && !/\.\w+$/.test(u.pathname) ? "./" : q;
    const reseau = fetch(q).then(r => { if (r.status === 200) e.waitUntil(ranger(c, cle, r.clone())); return r; });
    reseau.catch(() => {});
    const copie = async () => await c.match(cle) || await c.match(cle, {ignoreSearch: true});
    try {
      const lent = new Promise(ok => setTimeout(ok, 5000));
      const r = await Promise.race([reseau, lent]);
      return r || await copie() || await reseau;
    } catch (err) { const r = await copie(); if (r) return r; throw err; }
  })());
});
async function ranger(c, cle, r){
  try {
    await c.put(cle, r);
    const k = await c.keys();
    const vieux = k.filter(x => /\/(fichiers|backgrounds|images)\//.test(x.url));
    for (const x of vieux.slice(0, Math.max(0, k.length - MAX))) await c.delete(x);
  } catch (e) { /* mémoire pleine : tant pis, le site marche en ligne */ }
}
