#!/usr/bin/env python3
"""Fabrique donnees/fiches.js : version web des fiches de révision, à partir des PDF du site.
À relancer après tout ajout ou changement de fiche de révision :  python3 scripts/fiches_web.py
Le texte est repris tel quel. Si une fiche ne se convertit pas à l'identique, le site garde son PDF."""
import json, re, sys, html, pathlib, collections
import pdfplumber
RACINE = pathlib.Path(__file__).resolve().parent.parent

def gras(c): return "bold" in c["fontname"].lower()
def ital(c): return "italic" in c["fontname"].lower() or "oblique" in c["fontname"].lower()

def lignes(chars):
    out = []
    for c in sorted((c for c in chars if c["text"].strip()), key=lambda c: (c["top"] + c["bottom"]) / 2):
        m = (c["top"] + c["bottom"]) / 2
        if out and abs(m - out[-1]["m"]) < 4.2: out[-1]["c"].append(c)
        else: out.append({"m": m, "c": [c]})
    for l in out:
        l["c"].sort(key=lambda c: c["x0"])
        l["x0"], l["x1"] = l["c"][0]["x0"], max(c["x1"] for c in l["c"])
        l["taille"] = collections.Counter(round(c["size"], 1) for c in l["c"]).most_common(1)[0][0]
        l["gras"] = all(gras(c) for c in l["c"])
    return out

def riche(ls):
    """lignes -> HTML avec gras et italique"""
    suite = []
    for l in ls:
        if suite: suite.append((" ", None))
        p = None
        for c in l["c"]:
            if p is not None and c["x0"] - p["x1"] > .14 * c["size"]: suite.append((" ", None))
            suite.append((c["text"], (gras(c), ital(c)))); p = c
    # une espace prend le style de ses voisins s'il est le même
    st = [s for _, s in suite]
    for i, s in enumerate(st):
        if s is None:
            a = st[i-1] if i else (False, False)
            b = next((x for x in st[i+1:] if x is not None), (False, False))
            st[i] = a if a == b else (False, False)
    h, cour = "", (False, False)
    for (t, _), s in zip(suite, st):
        if s != cour:
            h += ("</i>" if cour[1] else "") + ("</b>" if cour[0] else "") + ("<b>" if s[0] else "") + ("<i>" if s[1] else "")
            cour = s
        h += html.escape(t, quote=False)
    return (h + ("</i>" if cour[1] else "") + ("</b>" if cour[0] else "")).strip()

def nu(t): return re.sub(r"\s+", "", html.unescape(re.sub(r"<[^>]+>", "", t)))

def convertir(chemin):
    blocs, attendu = [], []
    with pdfplumber.open(chemin) as pdf:
        for page in pdf.pages:
            tabs = [t for t in page.find_tables()]
            dans = lambda c, b: b[0] - 1 <= (c["x0"] + c["x1"]) / 2 <= b[2] + 1 and b[1] - 1 <= (c["top"] + c["bottom"]) / 2 <= b[3] + 1
            libres, elements = [], []
            contenu = [[] for _ in tabs]
            for c in page.chars:
                if c["text"] in "\uf0b7\uf0a7": c["text"] = "•"       # puces de la police Symbol
                k = next((i for i, t in enumerate(tabs) if dans(c, t.bbox)), None)
                (libres if k is None else contenu[k]).append(c)
            for t, cs in zip(tabs, contenu):
                brut = "".join(c["text"] for c in cs)
                if "FICHE DE R" in brut.upper(): continue          # cadre de titre
                rangs = []
                for r in t.rows:
                    cells = [lignes([c for c in cs if b[0] <= (c["x0"]+c["x1"])/2 < b[2] and b[1] <= (c["top"]+c["bottom"])/2 < b[3]]) for b in r.cells if b]
                    rangs.append([riche(x) for x in cells])
                attendu.append(re.sub(r"\s", "", brut))
                elements.append((t.bbox[1], "tab", rangs))
            for l in lignes(libres):
                txt = "".join(c["text"] for c in l["c"])
                if re.search(r"FICHE\s*DE\s*R", txt.upper()): continue
                attendu.append(re.sub(r"\s", "", txt)); elements.append((l["m"], "ligne", l))
            elements.sort(key=lambda e: e[0])
            corps = collections.Counter(e[2]["taille"] for e in elements if e[1] == "ligne").most_common(1)
            corps = corps[0][0] if corps else 10
            droite = max((e[2]["x1"] for e in elements if e[1] == "ligne"), default=0)
            gauche = min((e[2]["x0"] for e in elements if e[1] == "ligne"), default=0)
            ouvert = None
            for y, genre, v in elements:
                if genre == "tab": blocs.append(["tab", v]); ouvert = None; continue
                p = v["c"][0]["text"]; txt = "".join(c["text"] for c in v["c"])
                titre = v["gras"] and (v["taille"] > corps + .3 or re.match(r"\d\.|Jevérifie|(?i:proposerdessolutions)", txt)) and p not in "•●▪-–"
                if titre: blocs.append(["h", [v]]); ouvert = None
                elif p in "•●▪": blocs.append(["li", [v]]); ouvert = v
                elif ouvert is not None and y - ouvert["m"] < 1.75 * corps and (blocs[-1][0] == "li" and v["x0"] > blocs[-1][1][0]["x0"] + 2 or blocs[-1][0] == "p" and ouvert["x1"] > droite - 75):
                    blocs[-1][1].append(v); ouvert = v
                else: blocs.append(["p", [v]]); ouvert = v
    h, liste = "", False
    for g, v in blocs:
        if g != "li" and liste: h += "</ul>"; liste = False
        if g == "li":
            if not liste: h += "<ul>"; liste = True
            h += "<li>" + re.sub(r"^((?:<[bi]>)*)[•●▪]\s*", r"\1", riche(v)) + "</li>"
        elif g == "h": h += "<h2>" + re.sub(r"</?b>", "", riche(v)) + "</h2>"
        elif g == "p": h += "<p>" + riche(v) + "</p>"
        elif all(len(r) == 2 for r in v): h += "<dl>" + "".join(f"<div><dt>{a}</dt><dd>{b}</dd></div>" for a, b in v) + "</dl>"
        else: h += '<div class="defile"><table>' + "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in v) + "</table></div>"
    if liste: h += "</ul>"
    h = re.sub(r"<([bi])></\1>", "", h)
    sans = lambda t: collections.Counter(re.sub(r"[•●▪]", "", t))
    a, b = sans("".join(attendu)), sans(nu(h))
    ecart = sum(((a - b) + (b - a)).values())
    # hors sujet sur le site : titre du module (déjà en haut de page) et invitation à scanner le QR code
    h = re.sub(r"<p>(?:<[bi]>)*Scanne.*?</p>", "", h)
    h = re.sub(r"^(?:<h2>(?!\d).*?</h2>)+(?=<p>|<h2>\d)", "", h)
    return h, ecart

if __name__ == "__main__":
    t = (RACINE / "donnees/contenu.js").read_text()
    d = json.loads(t[t.index("{"):t.rindex("}") + 1]); fiches = {}
    for n, mods in d.items():
        if n in ("methode", "methode_max"): continue
        for code, m in mods.items():
            for x in m.get("essentiel", []):
                try: h, ecart = convertir(RACINE / x["url"])
                except Exception as e: h, ecart = "", repr(e)
                ok = ecart == 0 and h.count("<h2>") >= 2
                print("ok " if ok else "PDF", n, code, ecart, h.count("<h2>"), "titres")
                if ok: fiches[x["url"]] = h
    (RACINE / "donnees/fiches.js").write_text("/* Fabriqué par scripts/fiches_web.py : ne pas modifier à la main. */\nwindow.FICHES = " + json.dumps(fiches, ensure_ascii=False, indent=1) + ";\n")
    print(len(fiches), "fiches web")
