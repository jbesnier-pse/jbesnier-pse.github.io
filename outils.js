/* Outils de révision : parcours « Réviser avant l'éval », glossaire, manuels, hors connexion.
   Rien n'est envoyé : les cases cochées restent sur l'appareil de l'élève. */
const memo = {
  lire(k, d){ try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
  ecrire(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage refusé */ } }
};
const norme = t => t.toLowerCase().replace(/œ/g, "oe").replace(/[’']/g, " ").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
const sections = h => h.split(/(?=<h2[ >])/).filter(Boolean);
const contenuDe = (n, code) => ((window.CONTENU || {})[n.id] || {})[code];
const enteteSimple = (retour, texte, titre) => `<div class="cadre"><header class="haut"><a class="retour" href="${retour}">${ICO.retour}${texte}</a><h1 class="titre-page noir">${titre}</h1></header></div>`;

/* ---------- Fiche élève : le fichier classique, et dessous les liens directs vers les versions Arial 14 et 16 ---------- */
const classeFiche = x => (x.titre.match(/^(?:Document élève|Fiche élève à compléter ◆) (\S+)$/) || [])[1] || "";
function blocFiche(n, code, c){
  const F = new Map(), ligne = k => F.get(k) || F.set(k, {url: "", versions: []}).get(k);
  if (c.eleve) ligne("").url = c.eleve;
  (c.eleves || []).forEach(x => { const k = classeFiche(x); if (k) ligne(k).url = x.url; });
  (c.adaptes || []).forEach(x => ligne(classeFiche(x)).versions.push([x.police || 14, x.url]));
  return [...F].map(([k, f]) => {
    const liens = f.versions.sort((a, b) => a[0] - b[0]).map(([p, u]) => `<a href="${encodeURI(u)}" target="_blank" rel="noopener">Arial ${p}</a>`).join("");
    const titre = "Fiche élève à compléter" + (k ? " · " + esc(k) : "");
    return `<div class="fiche-eleve">${f.url ? doc("fiche", titre, "", f.url) : `<p class="aide-fiche"><b>${titre}</b></p>`}${liens ? `<p class="versions"><em>Pour les élèves bénéficiant d'aménagements :</em> ${liens}</p>` : ""}</div>`;
  }).join("");
}

/* ---------- Réviser avant l'éval ---------- */
function peutReviser(c){ return !!c && ((c.essentiel || []).length > 0 && (c.quiz || []).length > 0); }
function etapesRevision(n, code){
  const c = contenuDe(n, code), base = `#/${n.id}/${code}`;
  const lienQuiz = (x, i) => x.jeu ? doc("quiz", esc(x.titre), esc(x.detail || ""), `${base}/quiz/${i}`) : doc("quiz", esc(x.titre), esc(x.detail || ""), x.url);
  const mots = x => x.jeu === "cartes" || /mots? cl[ée]s|vocabulaire|d[ée]finition/i.test(x.titre);
  const q = c.quiz.map((x, i) => [x, i]);
  const e = [["fiche", "Je lis la fiche de révision", "Lis une partie, cache-la, puis redis-la avec tes mots.",
    c.essentiel.map((x, i) => ficheWeb(x) ? doc("revision", esc(x.titre), "", `${base}/fiche/${i}`) : doc("revision", esc(x.titre), "PDF", x.url)).join("")]];
  const m = q.filter(([x]) => mots(x)), r = q.filter(([x]) => !mots(x));
  if (m.length) e.push(["mots", "J'apprends les mots clés", "", m.map(([x, i]) => lienQuiz(x, i)).join("")]);
  if (r.length) e.push(["quiz", "Je me teste avec les quiz", "Si tu te trompes, relis la fiche et recommence.", r.map(([x, i]) => lienQuiz(x, i)).join("")]);
  if (c.exercice && c.exercice.enonce) e.push(["exercice", "Je m'entraîne", "Écris tes réponses avant d'ouvrir le corrigé.",
    `<details class="exo"><summary>Ouvrir l'exercice : ${esc(c.exercice.titre || "")}</summary>${c.exercice.enonce}${c.exercice.corrige ? `<details><summary>Voir le corrigé</summary><div class="corrige">${c.exercice.corrige}</div></details>` : ""}</details>`]);
  const bilan = c.essentiel.map(x => sections(ficheWeb(x) || "").filter(p => /<h2>[^<]*vérifie/i.test(p)).map(p => p.replace(/<h2>.*?<\/h2>/, "")).join("")).join("");
  if (bilan) e.push(["bilan", "Je vérifie que je sais", "Tu bloques sur une ligne ? Reviens à la fiche.", `<div class="exo fiche-sec bilan-revision">${typo(bilan)}</div>`]);
  return e;
}
function pageReviser(n, code){
  const c = contenuDe(n, code);
  if (!peutReviser(c)) return module(n, code);
  const L = code[0], m = n.modules.find(x => x[0] === code), faits = memo.lire("pse-revision", {})[`${n.id}/${code}`] || [];
  return `<header class="entete-module" style="--t:var(--${L})"><div class="cadre large">
      <a class="retour" href="#/${n.id}/${code}">${ICO.retour}Module ${code}</a>
      <p>Réviser avant l'éval · ${code}</p><h1 class="noir">${esc(m[1])}</h1>
      <span class="geant noir" aria-hidden="true">${code}</span></div></header>
    <div class="cadre fiche-web revision" data-cle="${n.id}/${code}" style="--t:var(--${L});--tp:var(--${L}-p)">
      <p class="avance" role="status"></p>
      ${etapesRevision(n, code).map(([cle, titre, aide, h], i) => `<section class="boite etape-rev">
        <label class="tete-rev"><input type="checkbox" value="${cle}" ${faits.includes(cle) ? "checked" : ""}><b>${i + 1}. ${titre}</b></label>
        ${aide ? `<p class="aide-rev">${aide}</p>` : ""}${h}</section>`).join("")}
      <p class="note">Les cases cochées restent seulement sur ton appareil.</p></div>`;
}
function brancherRevision(z){
  const cases = [...z.querySelectorAll(".tete-rev input")];
  const voir = () => {
    const f = cases.filter(x => x.checked).length;
    z.querySelector(".avance").textContent = f === cases.length ? "Tout est fait, bravo !" : f ? `${f} étape${f > 1 ? "s" : ""} sur ${cases.length}` : `${cases.length} étapes. Coche chaque étape terminée.`;
    cases.forEach(x => x.closest(".etape-rev").classList.toggle("faite", x.checked));
  };
  cases.forEach(x => x.onchange = () => {
    const t = memo.lire("pse-revision", {}); t[z.dataset.cle] = cases.filter(y => y.checked).map(y => y.value);
    memo.ecrire("pse-revision", t); voir();
  });
  voir();
}

/* ---------- Glossaire : un panneau commun à toutes les classes ----------
   Une seule définition par mot : celle de donnees/definitions.js si le mot y est, sinon celle du module. */
const HORS_GLOSSAIRE = /^(effets|vertèbres|social|équipe|responsable|18 \/ 15|112 \/ 114|instructions, formations|posture, économie d.effort|protection collective, individuelle|supprimer, réduire le risque|sauveteur|acteurs? (in|ex)ternes?)$/i;
function motsDuModule(n, code){
  const c = contenuDe(n, code), vus = new Set(), out = [];
  if (!c) return out;
  const ajouter = (mot, def) => {
    mot = mot.replace(/(\S)- (?=\S)/g, "$1-").trim(); def = def.trim(); const k = cleMot(mot).plein;
    if (!k || !def || vus.has(k) || HORS_GLOSSAIRE.test(mot)) return;
    vus.add(k); out.push({mot: mot[0].toUpperCase() + mot.slice(1), def: def[0].toUpperCase() + def.slice(1), code, n});
  };
  (c.quiz || []).filter(x => x.jeu === "cartes").forEach(x => x.cartes.forEach(k => ajouter(k.recto, k.verso)));
  (c.essentiel || []).forEach(x => {
    for (const p of sections(ficheWeb(x) || "")) {
      if (/^<h2[^>]*>[^<]*(vérifie|proposer)/i.test(p)) continue;
      const d = document.createElement("div"); d.innerHTML = p;
      for (const div of d.querySelectorAll("dl div")) {
        const t = div.querySelector("dt"), mot = t.textContent;
        if (/vérifie|Compétence|☐|^\s*C\d\b/.test(mot)) break;
        if (/^\s*\d+[a-z]?[.)]/.test(mot) || !t.querySelector("b")) continue;
        ajouter(mot, div.querySelector("dd").textContent);
      }
    }
  });
  return out;
}
/* « TMS », « Troubles musculo-squelettiques (TMS) » et « Nutriments / Nutriment » : même entrée */
function cleMot(mot){
  const sigle = (mot.match(/\(([A-Z]{2,})\)/) || [])[1];
  const plein = norme(mot.replace(/\(.*?\)/g, "")).replace(/[^a-z0-9 ]/g, "").split(" ").filter(x => x && x !== "l" && x !== "d").map(x => x.replace(/(.{3})[sx]$/, "$1")).join("");
  return {plein, sigle: sigle && plein[0] === sigle[0].toLowerCase() ? sigle.toLowerCase() : ""};
}
let glossaire = null;
function construireGlossaire(){
  const tous = NIVEAUX.flatMap(n => n.modules.filter(m => m[2] !== "av").flatMap(m => motsDuModule(n, m[0])));
  const alias = {}; tous.forEach(m => { const k = cleMot(m.mot); if (k.sigle) alias[k.sigle] = k.plein; });
  const G = new Map(), jetons = t => new Set(norme(t).match(/[a-z0-9]{3,}/g) || []);
  tous.forEach(m => {
    let k = cleMot(m.mot).plein; k = alias[k] || k;
    if (!G.has(k)) G.set(k, {mot: m.mot, defs: []});
    const e = G.get(k), J = jetons(m.def);
    if (/\([A-Z]{2,}\)/.test(m.mot) && !/\(/.test(e.mot)) e.mot = m.mot;
    const proche = e.defs.find(d => { const K = jetons(d.def); let c = 0; J.forEach(x => K.has(x) && c++); return c / Math.max(1, Math.min(J.size, K.size)) > .75; });
    if (proche) { if (!proche.ou.some(o => o.n === m.n && o.code === m.code)) proche.ou.push(m); }
    else e.defs.push({def: m.def, ou: [m]});
  });
  /* définitions communes : elles remplacent celles des modules et ajoutent les mots des manuels */
  const plein = m => { const k = cleMot(m).plein; return alias[k] || k; };
  (window.DEFINITIONS || []).forEach(d => {
    const ks = [...new Set([d.mot, ...(d.aussi || [])].flatMap(m => [plein(m), cleMot(m).plein]))], ou = [];
    const mettre = (n, code) => { if (!ou.some(o => o.n === n && o.code === code)) ou.push({n, code}); };
    ks.forEach(k => { const e = G.get(k); if (e) { e.defs.forEach(x => x.ou.forEach(o => mettre(o.n, o.code))); G.delete(k); } });
    (d.ou || []).forEach(x => { const [i, code] = x.split("/"), n = NIVEAUX.find(y => y.id === i); if (n && n.modules.some(m => m[0] === code && m[2] !== "av")) mettre(n, code); });
    ou.sort((a, b) => a.code.localeCompare(b.code));
    if (ou.length) G.set(ks[0], {mot: d.mot, defs: [{def: d.def, ou}]});
  });
  G.forEach(e => { if (e.defs.length > 1) e.defs = [{def: e.defs[0].def, ou: e.defs.flatMap(d => d.ou)}]; });
  return [...G.values()].map(e => ({...e, cle: norme(e.mot + " " + e.defs.map(d => d.def).join(" ")), cleMot: norme(e.mot), lettre: norme(e.mot)[0].toUpperCase()})).sort((a, b) => a.mot.localeCompare(b.mot, "fr"));
}
function panneauGlossaire(){
  let z = document.getElementById("glossaire");
  if (z) return z;
  z = document.createElement("aside"); z.id = "glossaire"; z.className = "panneau"; z.hidden = true;
  z.setAttribute("role", "dialog"); z.setAttribute("aria-label", "Lexique");
  z.innerHTML = `<header><h2>Lexique</h2><button type="button" class="fermer" aria-label="Fermer le lexique">Fermer</button></header>
    <div class="outils-barre"><input type="search" placeholder="Chercher un mot" aria-label="Chercher un mot" autocomplete="off">
    <select aria-label="Classe"><option value="">Toutes les classes</option>${NIVEAUX.map(n => `<option value="${n.id}">${esc(n.nom)}</option>`).join("")}</select></div>
    <p class="avance" role="status"></p><nav class="lettres" aria-label="Aller à une lettre"></nav><div class="entrees" tabindex="-1"></div>`;
  document.body.append(z);
  z.querySelector("input").oninput = voirGlossaire; z.querySelector("select").onchange = () => { voirGlossaire(); z.querySelector(".entrees").scrollTop = 0; };
  z.querySelector(".fermer").onclick = fermerPanneaux;
  z.addEventListener("click", e => {
    const L = e.target.closest("[data-lettre]");
    if (L) { const c = z.querySelector(".entrees"), h = c.querySelector(`[data-debut="${L.dataset.lettre}"]`); if (h) c.scrollTop += h.getBoundingClientRect().top - c.getBoundingClientRect().top; }
    if (e.target.closest(".entrees a") && innerWidth < 1024) fermerPanneaux();
  });
  return z;
}
function voirGlossaire(){
  const z = panneauGlossaire(), q = norme(z.querySelector("input").value).trim(), niv = z.querySelector("select").value;
  glossaire = glossaire || construireGlossaire();
  const L = glossaire.map(e => niv ? {...e, defs: e.defs.map(d => ({...d, ou: d.ou.filter(o => o.n.id === niv)})).filter(d => d.ou.length)} : e)
    .filter(e => e.defs.length && (!q || e.cleMot.includes(q) || (q.length > 2 && e.cle.includes(q))));
  if (q) L.sort((a, b) => b.cleMot.startsWith(q) - a.cleMot.startsWith(q) || b.cleMot.includes(q) - a.cleMot.includes(q));
  z.querySelector(".avance").textContent = L.length ? `${L.length} mot${L.length > 1 ? "s" : ""}` : "Aucun mot trouvé.";
  const lettres = q ? [] : [...new Set(L.map(e => e.lettre))];
  z.querySelector(".lettres").innerHTML = lettres.map(x => `<button type="button" data-lettre="${x}">${x}</button>`).join("");
  const ou = d => NIVEAUX.map(n => { const m = d.ou.filter(o => o.n === n); return m.length ? m.map(o => `<a href="#/${n.id}/${o.code}">${esc(n.onglet)} · ${o.code}</a>`).join("") : ""; }).join("");
  let avant = "";
  const zone = z.querySelector(".entrees");
  zone.innerHTML = L.map(e => {
    const t = !q && e.lettre !== avant ? `<h3 data-debut="${avant = e.lettre}">${e.lettre}</h3>` : "";
    return t + `<article><h4>${esc(e.mot)}</h4>${e.defs.map(d => `<p>${typo(esc(d.def))}</p><div class="ou">${ou(d)}</div>`).join("")}</article>`;
  }).join("");
  if (window.boutonEcoute) zone.querySelectorAll("article").forEach(a => {
    const x = window.boutonEcoute(() => a.querySelector("h4").textContent + ". " + [...a.querySelectorAll("p")].map(p => p.textContent).join(". ")); if (x) a.prepend(x);
  });
}

/* ---------- Manuels : le même panneau que le glossaire ---------- */
function panneauManuels(){
  let z = document.getElementById("manuels");
  if (z) return z;
  z = document.createElement("aside"); z.id = "manuels"; z.className = "panneau"; z.hidden = true;
  z.setAttribute("role", "dialog"); z.setAttribute("aria-label", "Mon manuel");
  document.body.append(z);
  z.addEventListener("click", e => { if (e.target.closest(".fermer")) fermerPanneaux(); });
  return z;
}
function voirManuels(){
  const id = location.hash.replace(/^#/, "").split("/")[1], ici = /^cap/.test(id) ? id : /^(seconde|premiere|terminale)$/.test(id) ? "bacPro" : "";
  const L = [["cap1", "CAP 1re année"], ["cap2", "CAP 2e année"], ["bacPro", "Seconde · Première · Terminale bac pro"]].sort((a, b) => (b[0] === ici) - (a[0] === ici));
  panneauManuels().innerHTML = `<header><h2>Mon manuel</h2><button type="button" class="fermer" aria-label="Fermer les manuels">Fermer</button></header>
    <div class="entrees" tabindex="-1">${L.map(([k, public_]) => { const m = MANUELS[k]; return `<article class="manuel"><img src="${esc(m.couverture)}" alt="" loading="lazy" decoding="async">
      <div><h4>${public_}</h4><p>${esc(m.titre)}</p><p class="boutiques"><a class="manuel-action" href="${esc(m.fnac)}" target="_blank" rel="noopener noreferrer" aria-label="Voir ce manuel sur Fnac">Fnac</a> <a class="manuel-action" href="${esc(m.amazon)}" target="_blank" rel="noopener noreferrer" aria-label="Voir ce manuel sur Amazon">Amazon</a></p></div></article>`; }).join("")}</div>`;
}

/* ---------- Ouverture et fermeture des panneaux ---------- */
let avantPanneau = null;
const panneauOuvert = () => document.querySelector(".panneau:not([hidden])");
function ouvrirPanneau(nom, niv){
  const z = nom === "manuels" ? panneauManuels() : panneauGlossaire(), autre = panneauOuvert();
  if (!autre) avantPanneau = document.activeElement; else if (autre !== z) autre.hidden = true;
  if (nom === "manuels") voirManuels(); else if (niv !== undefined) z.querySelector("select").value = niv;
  z.hidden = false; document.body.classList.add("panneau-ouvert"); if (nom !== "manuels") voirGlossaire();
  if (innerWidth >= 1024 && nom !== "manuels") z.querySelector("input").focus(); else z.querySelector(".fermer").focus();
}
function fermerPanneaux(){
  const z = panneauOuvert(); if (!z) return;
  z.hidden = true; document.body.classList.remove("panneau-ouvert"); if (avantPanneau && avantPanneau.isConnected) avantPanneau.focus();
}
document.addEventListener("click", e => {
  const a = e.target.closest("[data-panneau]"); if (!a) return;
  e.preventDefault(); const o = panneauOuvert();
  if (o && o.id === a.dataset.panneau && !a.dataset.niveau) fermerPanneaux(); else ouvrirPanneau(a.dataset.panneau, a.dataset.niveau);
});
document.addEventListener("keydown", e => { if (e.key === "Escape") fermerPanneaux(); });
document.addEventListener("reglages-lecture", () => { const o = panneauOuvert(); if (o && o.id === "glossaire") voirGlossaire(); });

/* ---------- Réviser l'examen (bac ou CCF) ou une évaluation : questions au hasard, prises dans les QCM des modules ---------- */
/* évaluation (choix: true) : l'élève coche les modules, parmi ceux qui ont au moins une correction en ligne */
const revisionEvaluation = (niveau, nom, lettres, sans) => ({page: "evaluation", titre: "Réviser l'évaluation", sigle: "ÉVAL", annees: nom,
  ligne: "Choisis tes modules", detail: "Des questions mélangées sur les modules de ton évaluation. À la fin, tu sais quoi revoir.",
  niveaux: [niveau], lettres, sans, choix: true});
const EXAMENS = {
  seconde: revisionEvaluation("seconde", "Seconde bac pro", ["A", "B", "C"], []),
  premiere: revisionEvaluation("premiere", "Première bac pro", ["A", "B", "C"], ["premiere/C6"]),
  cap1: revisionEvaluation("cap1", "CAP 1re année", ["A", "B", "C"], []),
  terminale: {page: "bac", titre: "Réviser le bac", sigle: "BAC", annees: "Seconde · Première · Terminale",
    detail: "Sur les modules des trois années. À la fin, tu sais quoi revoir.", fin: "Les modules de terminale",
    niveaux: ["seconde", "premiere", "terminale"], lettres: ["A", "B", "C"],
    sans: ["premiere/C6"]},   /* C6 : le risque étudié change selon le métier */
  cap2: {page: "ccf", titre: "Révise ton CCF", sigle: "CCF", annees: "CAP 1re année · CAP 2e année",
    detail: "Sur les modules des deux années. À la fin, tu sais quoi revoir.", fin: "Les modules de 2e année",
    niveaux: ["cap1", "cap2"], lettres: ["A", "B", "C", "D"], sans: []}
};
const NB_EXAMEN = 20;
const examenDe = (n, code) => { const x = n && EXAMENS[n.id]; return x && x.page === code ? x : null; };
/* la dernière année, un module entre dans le tirage dès que sa première correction est en ligne */
function modulesExamen(x, lettre){
  const derniere = x.niveaux[x.niveaux.length - 1];
  return x.niveaux.flatMap(id => {
    const n = NIVEAUX.find(y => y.id === id);
    return n.modules.map(([code, titre]) => {
      const c = contenuDe(n, code), vues = new Set();
      if (!c || x.sans.includes(`${id}/${code}`) || (lettre && code[0] !== lettre) || (id === derniere && !c.corrections.length)) return null;
      const questions = c.quiz.filter(q => q.jeu === "qcm").flatMap(q => q.questions)
        .filter(q => { const k = norme(q.q); return vues.has(k) ? false : vues.add(k); })
        .map(q => ({...q, module: {niv: id, code, titre}, origine: `Module ${code} · ${titre}`}));
      return questions.length ? {niv: id, code, titre, questions} : null;
    }).filter(Boolean);
  });
}
/* une question par module à chaque tour : le tirage couvre le plus de modules possible.
   choix : une lettre de thématique, "" pour tout, ou la liste des codes cochés */
function tirerExamen(x, choix){
  const M = Array.isArray(choix) ? modulesExamen(x).filter(m => choix.includes(m.code)) : modulesExamen(x, choix);
  const piles = M.map(m => melanger(m.questions)), serie = [];
  while (serie.length < NB_EXAMEN && piles.some(p => p.length))
    for (const p of melanger(piles)) if (p.length && serie.length < NB_EXAMEN) serie.push(p.pop());
  return serie;
}
function lienExamen(n){
  const x = EXAMENS[n.id];
  return !x ? "" : `<section class="maintenant page-examen"><h2>${x.titre}</h2><div class="boite">
    ${doc("quiz", x.ligne || `${NB_EXAMEN} questions au hasard`, x.detail, `#/${n.id}/${x.page}`)}</div></section>`;
}
function pageExamen(n, x){
  return `<div class="page-examen"><header class="entete-module"><div class="cadre large">
      <a class="retour" href="#/${n.id}">${ICO.retour}${esc(n.nom)}</a>
      <p>${x.annees}</p><h1 class="noir">${x.titre}</h1>
      <span class="geant noir" aria-hidden="true">${x.sigle}</span></div></header>
    <div class="cadre large"><section class="partie"><div class="boite jeu" id="jeu-examen"></div></section></div></div>`;
}
function listeARevoir(x, cles){
  const M = modulesExamen(x), L = cles.map(k => M.find(m => `${m.niv}/${m.code}` === k)).filter(Boolean);
  return L.length ? `<h4>${L.length > 1 ? `Les ${L.length} modules à revoir` : "Le module à revoir"}</h4><ul class="a-revoir">${L.map(m =>
    `<li><a href="#/${m.niv}/${m.code}/reviser"><b class="noir">${m.code}</b><span>${esc(m.titre)}</span>${ICO.suite}</a></li>`).join("")}</ul>` : "";
}
function demarrerExamen(el, x){
  const CLE = "pse-" + x.page + (x.choix ? "-" + x.niveaux[0] : "");
  const lancer = lettre => jouer(tirerExamen(x, lettre), lettre, true);
  const jouer = (serie, lettre, complete) => {
    jeuQcm(el, {questions: serie, fin: (_, score, Q, rates) => {
      const revoir = [...new Set(rates.map(q => `${q.module.niv}/${q.module.code}`))]
        .sort((a, b) => a.split("/")[1].localeCompare(b.split("/")[1], "fr", {numeric: true}));
      if (complete) memo.ecrire(CLE, {score, total: Q.length, revoir});
      el.innerHTML = `<h3>${score} / ${Q.length}${score === Q.length ? " · Parfait !" : ""}</h3>${listeARevoir(x, revoir)}
        <div class="choix">${rates.length ? `<button class="bj suite" data-e>${rates.length > 1 ? `Refaire mes ${rates.length} erreurs` : "Refaire mon erreur"}</button>` : ""}
          <button class="bj ${rates.length ? "" : "suite"}" data-n>Nouvelle série</button><button class="bj" data-c>${x.choix ? "Changer de modules" : "Changer de thématique"}</button></div>`;
      if (rates.length) el.querySelector("[data-e]").onclick = () => jouer(rates, lettre, false);
      el.querySelector("[data-n]").onclick = () => lancer(lettre);
      el.querySelector("[data-c]").onclick = choisir;
      el.scrollIntoView({block: "start"});
    }});
  };
  function choisirModules(){
    const d = memo.lire(CLE, null), M = modulesExamen(x), k = maClasse();
    const coches = memo.lire(CLE + "-modules", null) || (k && k.n.id === x.niveaux[0] ? [k.code] : []);
    el.innerHTML = `${d && d.total ? `<div class="dernier"><h3>Ta dernière série : ${+d.score} / ${+d.total}</h3>${listeARevoir(x, d.revoir || [])}</div>` : ""}
      <h3>Quels modules sont dans ton évaluation ?</h3>
      <div class="cases">${M.map(m => `<label><input type="checkbox" value="${m.code}" ${coches.includes(m.code) ? "checked" : ""}><b class="noir">${m.code}</b><span>${esc(m.titre)}</span></label>`).join("")}</div>
      <div class="choix"><button class="bj suite" data-go></button></div>
      <p class="note">Les modules s'ajoutent au fur et à mesure du cours. Ton résultat reste seulement sur ton appareil.</p>`;
    const cases = [...el.querySelectorAll(".cases input")], go = el.querySelector("[data-go]");
    const pris = () => cases.filter(c => c.checked).map(c => c.value);
    const voir = () => {
      const t = pris(), nb = Math.min(NB_EXAMEN, M.filter(m => t.includes(m.code)).reduce((s, m) => s + m.questions.length, 0));
      go.disabled = !nb; go.textContent = nb ? `Commencer · ${nb} questions` : "Coche au moins un module";
    };
    cases.forEach(c => c.onchange = () => { memo.ecrire(CLE + "-modules", pris()); voir(); });
    go.onclick = () => { lancer(pris()); el.scrollIntoView({block: "start"}); };
    voir();
  }
  function choisir(){
    if (x.choix) return choisirModules();
    const d = memo.lire(CLE, null), M = modulesExamen(x);
    const nb = L => {
      const m = M.filter(y => !L || y.code[0] === L), q = m.reduce((t, y) => t + y.questions.length, 0);
      return `${m.length} module${m.length > 1 ? "s" : ""}${q < NB_EXAMEN ? ` · ${q} questions` : ""}`;
    };
    el.innerHTML = `${d && d.total ? `<div class="dernier"><h3>Ta dernière série : ${+d.score} / ${+d.total}</h3>${listeARevoir(x, d.revoir || [])}</div>` : ""}
      <h3>${NB_EXAMEN} questions au hasard</h3><div class="choix">
        <button class="bj suite" data-l="">Tout le programme<small>${nb("")}</small></button>
        ${x.lettres.filter(L => M.some(m => m.code[0] === L)).map(L => `<button class="bj" data-l="${L}">Thématique ${L}<small>${esc(THEMES[L])} · ${nb(L)}</small></button>`).join("")}</div>
      <p class="note">${x.fin} s'ajoutent au fur et à mesure du cours. Ton résultat reste seulement sur ton appareil.</p>`;
    el.querySelectorAll("[data-l]").forEach(b => b.onclick = () => lancer(b.dataset.l));
  }
  choisir();
}

/* ---------- Ma classe : un raccourci vers le module en cours ; tous les niveaux restent ouverts ---------- */
function maClasse(){
  const nom = memo.lire("pse-classe", "");
  for (const n of NIVEAUX) { const x = (EN_COURS[n.id] || []).find(y => y[0] === nom); if (x) return {n, nom, code: x[1]}; }
  return null;
}
function blocClasse(){
  const k = maClasse();
  if (!k) return `<section class="ma-classe"><h2>Ma classe</h2><div class="boite"><label class="choix-classe"><span>Choisis ta classe pour aller plus vite à ton module.</span>
      <select data-classe><option value="">Ma classe…</option>${NIVEAUX.map(n => `<optgroup label="${esc(n.nom)}">${(EN_COURS[n.id] || []).map(([c]) => `<option>${esc(c)}</option>`).join("")}</optgroup>`).join("")}</select></label></div></section>`;
  const m = k.n.modules.find(y => y[0] === k.code), x = EXAMENS[k.n.id];
  return `<section class="ma-classe"><div class="tete-classe"><h2>Ma classe : ${esc(k.nom)}</h2><button type="button" data-changer>Changer</button></div><div class="boite">
      <a class="module-classe" href="#/${k.n.id}/${k.code}" style="--t:var(--${k.code[0]})"><b class="noir">${k.code}</b><span><b>${m ? esc(m[1]) : ""}</b><small>En ce moment en classe</small></span>${ICO.suite}</a>
      ${doc("fiche", "Tous les modules", esc(k.n.nom), "#/" + k.n.id)}${x ? doc("quiz", x.titre, x.ligne || `${NB_EXAMEN} questions au hasard`, `#/${k.n.id}/${x.page}`) : ""}</div></section>`;
}
function rafraichirClasse(){
  const z = document.querySelector(".ma-classe"); if (!z) return;
  z.outerHTML = blocClasse(); const f = document.querySelector(".ma-classe h2"); f.tabIndex = -1; f.style.outline = "none"; f.focus({preventScroll: true});
}
document.addEventListener("change", e => { if (e.target.matches("[data-classe]") && e.target.value) { memo.ecrire("pse-classe", e.target.value); rafraichirClasse(); } });
document.addEventListener("click", e => { if (e.target.closest("[data-changer]")) { memo.ecrire("pse-classe", ""); rafraichirClasse(); } });

/* ---------- Le site sur l'écran d'accueil du téléphone ---------- */
const dejaInstalle = () => navigator.standalone || ["standalone", "minimal-ui", "fullscreen"].some(m => matchMedia(`(display-mode: ${m})`).matches);
const blocInstaller = () => dejaInstalle() ? "" : `<details class="installer boite"><summary>Mettre PSE sur l'écran d'accueil de ton téléphone</summary>
  <p><b>iPhone :</b> dans Safari, touche Partager, puis « Sur l'écran d'accueil ».</p>
  <p><b>Android :</b> dans Chrome, touche les trois points ⋮, puis « Ajouter à l'écran d'accueil ».</p></details>`;

/* ---------- Avant ta PFMP ---------- */
const PREPARER_PFMP = [
  "Ma convention est signée.",
  "J'ai l'adresse, mes horaires et le nom de mon tuteur.",
  "Le numéro de mon tuteur et celui du lycée sont dans mon téléphone.",
  "J'ai la tenue et les équipements demandés (chaussures de sécurité, blouse…).",
  "J'ai un souci de santé ou un traitement : j'en ai parlé à l'infirmière du lycée ou à un professeur."
];
const REPERER_PFMP = [
  ["Les sorties", "Le plan d'évacuation, les issues de secours et le point de rassemblement."],
  ["Le matériel de secours", "Les extincteurs, la trousse de secours et le défibrillateur."],
  ["Le sauveteur secouriste du travail (SST)", "Son nom, et où le trouver."],
  ["Les consignes de mon poste", "La fiche de poste, les panneaux et les équipements de protection à porter."],
  ["Ce que je n'ai pas le droit de faire", "Les machines et les produits que je ne touche pas seul. Avant 18 ans, les travaux dangereux sont interdits, sauf dérogation."]
];
const REVISER_PFMP = {seconde: ["C1", "C2"], premiere: ["C3", "C4", "C5"], terminale: ["C8", "C10", "C11"], cap1: ["C1"], cap2: ["C2", "C3", "C4", "C6"]};
const lienPfmp = (n, code) => (REVISER_PFMP[n.id] || []).includes(code) ? `<section class="partie"><h2>Bientôt en PFMP ?</h2><div class="boite">
  ${doc("fiche", "Avant ta PFMP", "Ce qu'il faut repérer, et quoi faire en cas de danger ou d'accident.", "#/pfmp")}</div></section>` : "";
function pagePfmp(){
  const faits = memo.lire("pse-pfmp", []), k = maClasse(), liste = t => `<ol class="etapes-pfmp">${t.map(x => `<li>${x}</li>`).join("")}</ol>`;
  const revoir = (k ? [k.n] : NIVEAUX).map(n => `${k ? "" : `<h3>${esc(n.nom)}</h3>`}${REVISER_PFMP[n.id].map(c => { const m = n.modules.find(y => y[0] === c);
    return `<a class="ligne" href="#/${n.id}/${c}" style="--t:var(--${c[0]})"><span class="code noir">${c}</span><span class="nom">${esc(m[1])}</span>${ICO.suite}</a>`; }).join("")}`).join("");
  return `<div class="cadre page-parler page-pfmp"><header class="haut"><a class="retour" href="#/">${ICO.retour}Accueil</a>
      <h1 class="titre-page noir">Avant ta PFMP</h1>
      <p class="chapeau">Cinq minutes à lire avant de partir en stage, et à relire si tu as un problème.</p></header>
    <section class="partie"><h2>Avant de partir</h2><div class="boite cases" id="cases-pfmp">${PREPARER_PFMP.map((t, i) => `<label><input type="checkbox" value="${i}" ${faits.includes(String(i)) ? "checked" : ""}><span>${t}</span></label>`).join("")}</div>
      <p class="note">Les cases cochées restent seulement sur ton appareil. <button type="button" class="lien" id="vider-pfmp">Tout décocher</button></p></section>
    <section class="partie"><h2>Le premier jour, je repère</h2><div class="boite">${REPERER_PFMP.map(([t, d]) => `<div class="ecoute"><div><b>${t}</b><p>${d}</p></div></div>`).join("")}</div>
      <p class="note">Un doute sur une machine, un produit ou un geste ? Demande avant de faire.</p></section>
    <section class="partie"><h2>Je vois un danger</h2><div class="boite texte-pfmp">${liste(["Je m'arrête et je m'éloigne.", "Je préviens tout de suite mon tuteur.", "Rien ne change ? J'appelle le lycée."])}
      <p>Devant un danger grave et immédiat, tu as le droit de quitter ton poste.</p></div></section>
    <section class="boite urgence"><h2>Accident : quelqu'un est blessé</h2>
      ${liste(["Je protège, sans me mettre en danger.", "J'alerte ou je fais alerter les secours : le lieu précis, ce qui s'est passé, le nombre de victimes et leur état.", "Je ne raccroche jamais en premier.", "Je fais seulement les gestes que je connais."])}
      ${blocSecours()}</section>
    <section class="partie"><h2>Accident : c'est moi, même si ce n'est pas grave</h2><div class="boite texte-pfmp">${liste(["Je le dis tout de suite à mon tuteur.", "Je vois un médecin, qui fait un certificat médical.", "Je préviens le lycée le jour même."])}
      <p>C'est l'entreprise qui déclare l'accident, dans les 48 heures. Un accident sur le trajet compte aussi.</p></div></section>
    <section class="partie"><h2>Ça se passe mal</h2><div class="boite texte-pfmp"><p>Insultes, moqueries, gestes déplacés, horaires trop longs : ce n'est pas à toi de le supporter. Appelle le lycée ou un professeur sans attendre la fin du stage.</p>
      <p>Avant 18 ans, tu ne dépasses pas 8 heures par jour ni 35 heures par semaine.</p></div>
      <div class="boite" style="margin-top:12px">${doc("fiche", "Besoin d'en parler ?", "Des personnes t'écoutent, sans te juger.", "#/en-parler")}</div></section>
    <section class="partie"><h2>À réviser avant de partir</h2><div class="boite revoir-pfmp">${revoir}</div></section></div>`;
}
function brancherPfmp(){
  const z = document.getElementById("cases-pfmp"); if (!z) return;
  const cases = [...z.querySelectorAll("input")], garder = () => memo.ecrire("pse-pfmp", cases.filter(c => c.checked).map(c => c.value));
  cases.forEach(c => c.onchange = garder);
  document.getElementById("vider-pfmp").onclick = () => { cases.forEach(c => c.checked = false); garder(); };
}

/* ---------- Besoin d'en parler ? Numéros vérifiés le 26/12/2026 (Santé publique France, solidarites.gouv.fr, sante.fr) ---------- */
const PARLER = [
  {titre: "Tu vas mal", lignes: [
    ["Fil santé jeunes", "0 800 235 236", "Santé, amour, sexualité, moral : tu peux tout demander. Pour les 12-25 ans.", "Tous les jours, de 9 h à 23 h. Gratuit et anonyme."],
    ["Le 3114", "3114", "Tu as des idées suicidaires, ou tu t'inquiètes pour quelqu'un. Un professionnel de santé te répond.", "Jour et nuit, 7 jours sur 7. Gratuit."]]},
  {titre: "On te fait du mal", lignes: [
    ["Harcèlement et cyberharcèlement", "3018", "Tu es victime ou témoin, au lycée ou sur les réseaux. Il y a aussi un tchat sur 3018.fr.", "Tous les jours, de 9 h à 23 h. Gratuit et anonyme."],
    ["Enfants et ados en danger", "119", "Violences, négligence, chez toi ou ailleurs. L'appel n'apparaît pas sur la facture.", "Jour et nuit, 7 jours sur 7. Gratuit et confidentiel."]]},
  {titre: "Sexualité, contraception, IST", lignes: [
    ["Sexualités, contraception, IVG", "0 800 08 11 11", "Toutes tes questions sur la contraception, la sexualité ou l'IVG.", "Du lundi au samedi, de 9 h à 20 h. Gratuit et anonyme."],
    ["Sida info service", "0 800 840 800", "VIH et autres IST : risques, dépistage, traitements.", "Jour et nuit, 7 jours sur 7. Gratuit et anonyme."],
    ["CeGIDD d'Orléans", "02 38 74 45 54", "Dépistage et traitement des IST, gratuits. Adresse : 1 rue Porte Madeleine, Grand Espace de Santé d'Orléans.", "Du lundi au vendredi, avec ou sans rendez-vous. Appelle avant pour vérifier l'horaire."]]},
  {titre: "Alcool, tabac, drogues, jeux", lignes: [
    ["Drogues info service", "0 800 23 13 13", "Pour toi ou pour un proche.", "Tous les jours, de 8 h à 2 h du matin. Gratuit et anonyme."],
    ["Alcool info service", "0 980 980 930", "Pour toi ou pour un proche.", "Tous les jours, de 8 h à 2 h du matin. Anonyme, appel non surtaxé."],
    ["Joueurs info service", "09 74 75 13 13", "Jeux d'argent, paris en ligne.", "Tous les jours, de 8 h à 2 h du matin. Anonyme, appel non surtaxé."],
    ["Tabac info service", "39 89", "Pour arrêter de fumer, avec un suivi.", "Du lundi au samedi, de 8 h à 20 h. Service gratuit, prix d'un appel."]]}
];
const MODULES_PARLER = ["seconde/A4", "seconde/A5", "premiere/A6", "premiere/A8", "cap1/A4", "cap1/A5", "cap1/A6"];
const lienParler = (n, code) => MODULES_PARLER.includes(`${n.id}/${code}`) ? `<section class="partie"><h2>Besoin d'en parler ?</h2><div class="boite">
  ${doc("fiche", "Les numéros d'écoute", "Des personnes t'écoutent, sans te juger.", "#/en-parler")}</div></section>` : "";
const appel = num => `<a class="appel noir" href="tel:${num.replace(/ /g, "")}">${num}</a>`;
const blocSecours = () => `<div class="secours">${[["15", "Samu"], ["17", "Police"], ["18", "Pompiers"], ["112", "Toutes les urgences"]].map(([x, t]) => `<div>${appel(x)}<span>${t}</span></div>`).join("")}
        <div><a class="appel noir" href="sms:114">114</a><span>Par SMS, si tu ne peux pas parler ou entendre</span></div></div>`;
function pageParler(){
  return `<div class="cadre page-parler"><header class="haut"><a class="retour" href="#/">${ICO.retour}Accueil</a>
      <h1 class="titre-page noir">Besoin d'en parler ?</h1>
      <p class="chapeau">Tu peux aussi en parler à un adulte de confiance, au lycée ou dans ta famille.</p></header>
    <section class="boite urgence"><h2>Danger immédiat</h2>
      ${blocSecours()}</section>
    ${PARLER.map(g => `<section class="partie"><h2>${g.titre}</h2><div class="boite">${g.lignes.map(([nom, num, quoi, quand]) =>
      `<div class="ecoute"><div><b>${nom}</b><p>${quoi}</p><small>${quand}</small></div>${appel(num)}</div>`).join("")}</div></section>`).join("")}
    <p class="note">Numéros vérifiés en décembre 2026. Le site ne compte pas les visites de cette page.</p></div>`;
}

/* ---------- Aiguillage, appelé par router() ---------- */
function pageOutil(n, id, code, sousPage){
  if (id === "en-parler") return pageParler();
  if (id === "pfmp") return pagePfmp();
  const x = examenDe(n, code); if (x) return pageExamen(n, x);
  if (n && code && sousPage === "reviser") return pageReviser(n, code);
  return null;
}
function brancherOutils(){
  const r = document.querySelector("#app .revision"), [, id, code] = location.hash.replace(/^#/, "").split("/");
  if (r) brancherRevision(r);
  brancherPfmp();
  if (code === "mots") ouvrirPanneau("glossaire", id);
  if (id === "manuels") ouvrirPanneau("manuels");
}

/* ---------- Hors connexion ---------- */
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1"))
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(e => console.warn("Hors connexion indisponible.", e)));
function etatReseau(){
  let b = document.getElementById("hors-ligne");
  document.body.classList.toggle("sans-reseau", !navigator.onLine);
  if (navigator.onLine) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement("p"); b.id = "hors-ligne"; b.setAttribute("role", "status"); b.textContent = "Hors connexion : dernière version enregistrée"; document.body.prepend(b); }
}
addEventListener("online", etatReseau); addEventListener("offline", etatReseau); etatReseau();
