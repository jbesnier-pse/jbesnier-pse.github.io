/* Compteur de visites anonyme (GoatCounter), sans cookie. Une visite par page du site. */
(() => {
  if (location.hostname !== "jbesnier-pse.github.io") return;
  window.goatcounter = {no_onload: true};
  let derniere = null;
  const page = () => {
    const p = location.hash.replace(/^#?\/?/, "").split("/").filter(Boolean);
    return "/" + p.slice(0, 4).join("/");
  };
  const envoyer = (path, event) => { try { window.goatcounter.count({path, title: path === "/" ? "Accueil" : path.replace(/^\//, "").replace(/\//g, " · "), event: !!event}); } catch (e) { /* compteur bloqué : le site marche quand même */ } };
  const compter = () => { const p = page(); if (p === "/en-parler" || p === derniere || !window.goatcounter.count) return; derniere = p; envoyer(p); };
  const s = document.createElement("script");
  s.async = true; s.src = "https://gc.zgo.at/count.js"; s.dataset.goatcounter = "https://pse-besnier.goatcounter.com/count";
  s.onload = compter;
  document.head.append(s);
  window.addEventListener("hashchange", compter);
  document.addEventListener("click", e => {          // ouverture d'un PDF ou d'un document du site
    const a = e.target.closest && e.target.closest('a[href*="fichiers/"]');
    if (a && window.goatcounter.count) envoyer("document : " + decodeURIComponent(a.getAttribute("href").split("fichiers/")[1].split(/[?#]/)[0]), true);
  }, true);
})();
