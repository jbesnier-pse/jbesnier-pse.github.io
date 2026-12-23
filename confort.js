/* Confort de lecture (élèves dys) : panneau ouvert par le bouton « Aa » */
(() => {
  const racine = document.documentElement, app = document.getElementById("app");
  const bouton = document.getElementById("toggle-lecture");
  const CLE = "pse-confort", voix = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  const defaut = {taille:0, police:"", espace:false, fond:"", regle:false, ecoute:false};
  let r = {...defaut};
  try {
    const s = localStorage.getItem(CLE);
    if (s) { r = {...defaut, ...JSON.parse(s)}; if (r.creme) r.fond = "creme"; delete r.creme; }
    else if (localStorage.getItem("pse-lecture-confortable") === "true") r = {...defaut, taille:1, espace:true};
  } catch (e) { console.warn("Réglages non récupérés.", e); }

  const panneau = document.createElement("div");
  panneau.className = "confort"; panneau.id = "confort"; panneau.hidden = true;
  panneau.setAttribute("role", "dialog"); panneau.setAttribute("aria-label", "Lire mieux");
  const b = (cle, val, texte) => `<button type="button" data-cle="${cle}" data-val="${val}">${texte}</button>`;
  panneau.innerHTML = `<h2>Lire mieux</h2>
    <button type="button" class="dys">Mode dys : tout régler d'un coup</button>
    <p>Taille du texte</p><div class="rang">${b("taille",0,"Normale")}${b("taille",1,"Grande")}${b("taille",2,"Très grande")}</div>
    <p>Police</p><div class="rang">${b("police","","Arial")}${b("police","atkinson","Atkinson")}${b("police","dys","OpenDys")}</div>
    <p>Fond</p><div class="rang">${b("fond","clair","Clair")}${b("fond","creme","Crème")}${b("fond","sombre","Sombre")}</div>
    <p>Aides</p><div class="rang colonne">${b("espace","","Texte plus aéré")}${b("regle","","Règle de lecture")}${voix ? b("ecoute","","🔊 Écouter les textes") : ""}</div>
    <button type="button" class="zero">Tout remettre comme avant</button>`;
  const regle = document.createElement("div"); regle.className = "regle"; regle.setAttribute("aria-hidden", "true");
  document.body.append(panneau, regle);

  bouton.textContent = "Aa Lire mieux";
  bouton.removeAttribute("aria-label"); bouton.title = "Régler la lecture";
  bouton.setAttribute("aria-controls", "confort"); bouton.removeAttribute("aria-pressed");

  const modeDys = () => r.taille > 0 && r.espace && r.fond === "creme";
  /* sans choix de l'élève, le fond suit le réglage de son appareil */
  const sombre = document.getElementById("theme-sombre"), appareil = window.matchMedia("(prefers-color-scheme:dark)");
  const fondVu = () => r.fond || (appareil.matches ? "sombre" : "clair");
  function appliquer() {
    const d = racine.dataset;
    const poser = (nom, v) => v ? d[nom] = v : delete d[nom];
    poser("taille", r.taille); poser("police", r.police);
    for (const k of ["espace","regle"]) poser(k, r[k] ? "1" : "");
    poser("creme", r.fond === "creme" ? "1" : "");
    sombre.media = r.fond === "" ? "(prefers-color-scheme:dark)" : r.fond === "sombre" ? "all" : "not all";
    poser("aide", r.taille || r.police || r.espace || r.fond || r.regle || r.ecoute ? "1" : "");
    panneau.querySelector(".dys").setAttribute("aria-pressed", String(modeDys()));
    panneau.querySelectorAll("[data-cle]").forEach(x => {
      const k = x.dataset.cle;
      if (k === "fond") return x.setAttribute("aria-pressed", String(fondVu() === x.dataset.val));
      x.setAttribute("aria-pressed", String(typeof r[k] === "boolean" ? r[k] : String(r[k] || (k === "taille" ? 0 : "")) === x.dataset.val));
    });
    boutonsEcoute();
    document.dispatchEvent(new Event("reglages-lecture"));
    try { localStorage.setItem(CLE, JSON.stringify(r)); } catch (e) { console.warn("Réglages non mémorisés.", e); }
  }
  panneau.addEventListener("click", e => {
    const x = e.target.closest("button"); if (!x) return;
    if (x.classList.contains("zero")) r = {...defaut};
    else if (x.classList.contains("dys")) r = modeDys() ? {...r, taille:0, espace:false, fond:""} : {...r, taille:r.taille || 1, espace:true, fond:"creme"};
    else {
      const k = x.dataset.cle;
      r[k] = k === "taille" ? +x.dataset.val : k === "police" || k === "fond" ? x.dataset.val : !r[k];
    }
    appliquer();
  });
  const ouvrir = oui => { panneau.hidden = !oui; bouton.setAttribute("aria-expanded", String(oui)); };
  bouton.addEventListener("click", () => ouvrir(panneau.hidden));
  document.addEventListener("keydown", e => { if (e.key === "Escape") ouvrir(false); });
  document.addEventListener("pointerdown", e => { if (!panneau.hidden && !panneau.contains(e.target) && e.target !== bouton) ouvrir(false); });

  /* règle de lecture : suit le doigt ou la souris */
  const suivre = y => { if (r.regle) regle.style.top = y + "px"; };
  document.addEventListener("pointermove", e => suivre(e.clientY), {passive:true});
  document.addEventListener("pointerdown", e => { if (!panneau.contains(e.target)) suivre(e.clientY); }, {passive:true});
  document.addEventListener("touchmove", e => suivre(e.touches[0].clientY), {passive:true});

  /* lecture à voix haute */
  let enCours = null, file = [];
  /* voix française choisie explicitement : Android et Windows lisent sinon parfois avec une voix anglaise */
  const voixFr = () => {
    const v = speechSynthesis.getVoices().filter(x => /^fr/i.test(x.lang));
    return v.find(x => /^fr[-_]FR/i.test(x.lang) && x.localService) || v.find(x => /^fr[-_]FR/i.test(x.lang)) || v[0];
  };
  if (voix) speechSynthesis.getVoices();
  function taire() {
    if (voix) speechSynthesis.cancel();
    file = [];
    enCours?.setAttribute("aria-pressed", "false"); enCours = null;
  }
  function dire(texte, x) {
    const deja = enCours === x; taire(); if (deja) return;
    enCours = x; x.setAttribute("aria-pressed", "true");
    /* phrase par phrase : certains navigateurs coupent les textes longs */
    const morceaux = texte.replace(/\s+/g, " ").match(/[^.!?;:]+[.!?;:]*/g) || [];
    morceaux.forEach((m, i) => {
      const u = new SpeechSynthesisUtterance(m); u.lang = "fr-FR"; u.rate = .9;
      const v = voixFr(); if (v) u.voice = v;
      file.push(u); /* gardé en mémoire : sinon Safari et Chrome perdent la fin de lecture */
      if (i === morceaux.length - 1) u.onend = () => { if (enCours === x) taire(); };
      speechSynthesis.speak(u);
    });
  }
  function bouton_ecoute(texte) {
    const x = document.createElement("button");
    x.type = "button"; x.className = "ecouter"; x.textContent = "🔊";
    x.setAttribute("aria-label", "Écouter"); x.setAttribute("aria-pressed", "false");
    x.onclick = e => { e.preventDefault(); e.stopPropagation(); dire(texte(), x); };
    return x;
  }
  window.boutonEcoute = f => r.ecoute && voix ? bouton_ecoute(f) : null;
  const lisible = el => {
    const c = el.cloneNode(true);
    c.querySelectorAll(".ecouter,[aria-hidden],select,svg").forEach(n => n.replaceWith(" … "));
    c.querySelectorAll("p,li,h2,h3,h4,dt,dd,td,tr,button,span,div,br").forEach(n => n.append(". "));
    return c.textContent.replace(/[☐✓✔]/g, "").replace(/→/g, ", ").replace(/(\s*\.\s*){2,}/g, ". ");
  };
  const CIBLES = ".fiche-sec,.mot>p,.etape-rev details>p,.etape-rev details>ul,.entete-module h1,.chapeau,.partie>p,.boite.exo:not(.fiche-sec)>h3,.boite.exo:not(.fiche-sec)>p,.boite.exo:not(.fiche-sec)>ul,.boite.exo:not(.fiche-sec)>ol,.boite.exo:not(.fiche-sec)>table,.corrige,.jeu h3,.jeu>p:not(.prog):not(.score-jeu),.jeu .carte,.jeu .ligne-jeu,.retour-jeu>p";
  function boutonsEcoute() {
    if (!r.ecoute || !voix) { taire(); document.querySelectorAll(".ecouter").forEach(x => x.remove()); return; }
    app.querySelectorAll(CIBLES).forEach(el => {
      if (el.dataset.son && el.previousElementSibling?.classList.contains("ecouter")) return;
      el.dataset.son = "1";
      const x = bouton_ecoute(() => {
        let t = lisible(el);
        /* question de quiz : on lit aussi les réponses proposées */
        if (el.matches(".jeu h3")) el.parentElement.querySelectorAll(".choix button").forEach((c, i) => t += `. Réponse ${i + 1} : ${c.textContent}`);
        return t;
      });
      el.before(x);
    });
  }
  new MutationObserver(() => {
    if (!r.ecoute) return;
    if (enCours && !enCours.isConnected) taire();
    boutonsEcoute();
  }).observe(app, {childList:true, subtree:true});
  addEventListener("hashchange", taire);
  addEventListener("pagehide", taire);

  /* documents PDF : ouverture dans le lecteur du site avec un bouton d'écoute par page */
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]");
    if (!r.ecoute || !a || !a.closest("#app") || !/\.pdf(\?|#|$)/i.test(a.getAttribute("href"))) return;
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    window.ouvrirPdf(a.href, a.textContent.replace("🔊", "").trim().replace(/\s+/g, " ").slice(0, 80) || "Document");
  }, true);
  const zone = document.getElementById("lecteur-pages");
  new MutationObserver(() => {
    if (!r.ecoute) return;
    zone.querySelectorAll("canvas:not([data-son])").forEach(c => {
      c.dataset.son = "1";
      const n = zone.querySelectorAll("canvas").length, url = document.getElementById("lecteur-lien").href;
      const x = bouton_ecoute(() => "");
      x.className = "ecouter page-ecoute"; x.textContent = "🔊 Écouter la page " + n; x.style.cssText = "width:auto;border-radius:99px;padding:0 14px";
      let texte = null;
      window.pdfjsLib.getDocument(url).promise.then(p => p.getPage(n)).then(p => p.getTextContent()).then(t => {
        /* texte en biais = filigrane, on ne le lit pas */
        texte = t.items.filter(i => Math.abs(i.transform[1]) < .01).map(i => i.str + (i.hasEOL ? " " : "")).join("")
          .replace(/à recopier dans ton cours.*?imprimer/gi, "");
      }).catch(err => console.warn("Texte du PDF illisible.", err));
      x.onclick = () => dire(texte || "Le texte de cette page ne peut pas être lu.", x);
      c.before(x);
    });
  }).observe(zone, {childList:true});
  document.getElementById("lecteur-fermer").addEventListener("click", taire);

  appliquer();
})();
