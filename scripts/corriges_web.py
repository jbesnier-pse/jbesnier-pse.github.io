#!/usr/bin/env python3
"""Fabrique la version web des corrigés publiés (ceux de donnees/contenu.js), à partir de leurs PDF :
donnees/corriges/<niveau>-<code>.js, la liste donnees/corriges/liste.js et les schémas fichiers/<niveau>/<code>/web/.
À relancer après toute publication ou tout changement de corrigé :  python3 scripts/corriges_web.py
Le texte est repris tel quel. Si un corrigé ne se convertit pas à l'identique, le site garde son PDF."""
import hashlib, json, re, html, pathlib, collections, shutil
import pdfplumber
from fiches_web import lignes, gras, ital, nu
RACINE = pathlib.Path(__file__).resolve().parent.parent

def couleur(c):
    k = c["non_stroking_color"]
    if not k or len(k) != 3: return ""
    r, v, b = k
    if v > r + .2 and v > b + .1: return "v"
    if r > v + .4 and r > b + .4: return "r"
    return ""

INDICES, EXPOSANTS = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉"), str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")
def indices(chars):
    """CO2, O2, m2 : le petit chiffre est rattaché à la lettre qui le précède"""
    for s in chars:
        if not s["text"].isdigit(): continue
        ms = (s["top"] + s["bottom"]) / 2
        for c in chars:
            if c["size"] > s["size"] * 1.1 and abs(c["x1"] - s["x0"]) < 1.2 and .8 < abs(ms - (c["top"] + c["bottom"]) / 2) < 9 and c["text"].isalpha():
                s["text"] = s["text"].translate(INDICES if ms > (c["top"] + c["bottom"]) / 2 else EXPOSANTS)
                s["top"], s["bottom"], s["size"] = c["top"], c["bottom"], c["size"]; break
    return chars

def couper(l):
    """plusieurs puces sur la même ligne -> une ligne par puce"""
    debut = "".join(c["text"] for c in l["c"][:4])
    if not re.match(r"[•▪]|\d\d?\)[•▪]", debut): return [l]
    out = [] if debut[0] in "•▪" else [dict(l, c=[])]
    for c in l["c"]:
        if c["text"] in "•▪": out.append(dict(l, c=[], x0=c["x0"]))
        out[-1]["c"].append(c); out[-1]["x1"] = c["x1"]
    for x in out: x["gras"] = all(gras(c) for c in x["c"])
    return out

def riche(ls):
    suite = []
    for l in ls:
        if suite: suite.append((" ", None))
        p = None
        for c in l["c"]:
            if p is not None and c["x0"] - p["x1"] > .14 * c["size"]: suite.append((" ", None))
            suite.append((c["text"], (couleur(c), gras(c), ital(c)))); p = c
    st = [s for _, s in suite]
    for i, s in enumerate(st):
        if s is None: st[i] = tuple(x if x == y else type(x)() for x, y in zip(st[i-1], next(x for x in st[i+1:] if x is not None)))
    h, cour = "", ("", False, False)
    fin = lambda s: ("</i>" if s[2] else "") + ("</b>" if s[1] else "") + ("</span>" if s[0] else "")
    for (t, _), s in zip(suite, st):
        if s != cour:
            h += fin(cour) + (f'<span class="{s[0]}">' if s[0] else "") + ("<b>" if s[1] else "") + ("<i>" if s[2] else ""); cour = s
        h += html.escape(t, quote=False)
    h = (h + fin(cour)).strip()
    h = re.sub(r'<span class="\w"></span>', "", h)
    for k in "vr":
        a = 1
        while a: h, a = re.subn(rf'<span class="{k}">((?:(?!</span>).)*)</span>(\s?)<span class="{k}">', rf'<span class="{k}">\1\2', h)
    return h

def convertir(chemin, dossier_img, prefixe):
    blocs, attendu, titres, alerte = [], [], [], []
    with pdfplumber.open(chemin) as pdf:
        for np, page in enumerate(pdf.pages):
            chars = indices([dict(c) for c in page.chars if abs(c["matrix"][1]) < .01])      # sans le filigrane en biais
            imgs = [(max(i["x0"], 0), max(i["top"], 0), min(i["x1"], page.width), min(i["bottom"], page.height)) for i in page.images if i["width"] > 40]
            if page.curves or any(abs(l["x0"] - l["x1"]) > 1 and abs(l["top"] - l["bottom"]) > 1 for l in page.lines): alerte.append("dessin")
            tabs = [t for t in page.find_tables() if len(t.rows) > 1 or len(t.rows[0].cells) > 1]
            dans = lambda c, b: b[0] - 1 <= (c["x0"] + c["x1"]) / 2 <= b[2] + 1 and b[1] - 1 <= (c["top"] + c["bottom"]) / 2 <= b[3] + 1
            elements, libres, contenu = [], [], [[] for _ in tabs]
            for c in chars:
                if any(dans(c, b) for b in imgs): continue
                k = next((i for i, t in enumerate(tabs) if dans(c, t.bbox)), None)
                (libres if k is None else contenu[k]).append(c)
            for b in imgs:
                nom = f"{prefixe}-{np + 1}-{len(elements) + 1}.webp"
                dossier_img.mkdir(exist_ok=True)
                page.crop(b).to_image(resolution=170).original.convert("RGB").save(dossier_img / nom, quality=82)
                elements.append((b[1], "img", (dossier_img / nom).relative_to(RACINE).as_posix()))
            for t, cs in zip(tabs, contenu):
                attendu.append("".join(c["text"] for c in cs))
                elements.append((t.bbox[1], "tab", [[riche(lignes([c for c in cs if b[0] <= (c["x0"]+c["x1"])/2 < b[2] and b[1] <= (c["top"]+c["bottom"])/2 < b[3]])) for b in r.cells if b] for r in t.rows]))
            ls = [x for l in lignes(libres) for x in couper(l)]
            droite = page.width - 42
            for l in ls: elements.append((l["m"], "ligne", l))
            elements.sort(key=lambda e: e[0])
            prec, entete = None, False
            for y, genre, v in elements:
                if genre != "ligne":
                    if genre == "tab" and blocs and blocs[-1][0] == "tab" and blocs[-1][2] != np and len(blocs[-1][1][-1]) == len(v[0]): blocs[-1][1].extend(v)
                    else: blocs.append([genre, v, np])
                    prec = None; entete = False; continue
                txt = "".join(c["text"] for c in v["c"]); brut = re.sub(r"\s", "", txt)
                if "nepasimprimer" in brut.lower() and v["taille"] < 9.5: continue
                centre = v["x0"] > 60 and abs((v["x0"] + v["x1"]) / 2 - page.width / 2) < 4
                if np == 0 and v["gras"] and centre and not blocs: titres.append(riche([v])); continue
                attendu.append(txt)
                blanc = v["c"][0]["non_stroking_color"] and min(v["c"][0]["non_stroking_color"]) > .95
                if v["gras"] and (blanc or re.match(r"FEUILLEDUCOURS|MANUEL|Voiractivit|DEVOIR|DM\b", brut) and v["c"][0]["size"] > 11):
                    blocs.append(["manuel" if brut.startswith("MANUEL") else "h", [v], np]); prec = v; entete = True; continue
                mot = next((i for i, c in enumerate(v["c"]) if i and c["x0"] - v["c"][i-1]["x1"] > .14 * c["size"]), len(v["c"]))
                large = v["c"][mot-1]["x1"] - v["x0"]
                suite = prec is not None and not entete and y - prec["m"] < 1.62 * v["taille"] and prec["x1"] + large + .2 * v["taille"] > droite - 6 \
                    and txt[0] not in "•▪" and not re.match(r"(\d+|[a-h])\)", brut)
                # le début d'un nouveau point est toujours en gras « 1) » ou une puce
                if prec is not None and not entete and re.match(r"(\d+|[a-h])\)", brut) and not gras(v["c"][0]) and y - prec["m"] < 1.62 * v["taille"] and prec["x1"] + large > droite - 6: suite = True
                if prec is not None and not entete and re.match(r"[a-zà-ÿœ](?![).])", txt) and re.sub(r"\s", "", "".join(c["text"] for c in prec["c"]))[-1] not in ".;:!?" and y - prec["m"] < 1.62 * v["taille"]: suite = True
                if suite: blocs[-1][1].append(v)
                else: blocs.append(["li" if txt[0] in "•▪" else "p", [v], np])
                prec = v; entete = False
    h, liste = "", False
    for g, v, _ in blocs:
        if g != "li" and liste: h += "</ul>"; liste = False
        if g == "li":
            if not liste: h += "<ul>"; liste = True
            h += "<li>" + re.sub(r"^((?:<[^>]+>)*)[•▪]\s*", r"\1", riche(v)) + "</li>"
        elif g in ("h", "manuel"): h += ('<h2 class="manuel">' if g == "manuel" else "<h2>") + re.sub(r"</?(b|span)[^>]*>", "", riche(v)) + "</h2>"
        elif g == "p": h += "<p>" + riche(v) + "</p>"
        elif g == "img": h += f'<a href="{html.escape(v)}" target="_blank" rel="noopener"><img src="{html.escape(v)}" alt="Schéma ou document corrigé" loading="lazy"></a>'
        else:
            tete = len(v) > 1 and all(re.fullmatch(r"<b>[^<]*</b>|", c) for c in v[0]) and len(v[0]) > 1
            if len(v[0]) == 2 and not tete and all(len(r) == 2 for r in v): h += "<dl>" + "".join(f"<div><dt>{a}</dt><dd>{b}</dd></div>" for a, b in v) + "</dl>"
            else:
                h += '<div class="defile"><table' + (' class="empile"' if tete and len(v[0]) > 2 else "") + ">"
                for i, r in enumerate(v):
                    if tete and i == 0: h += "<tr>" + "".join(f"<th>{c}</th>" for c in r) + "</tr>"; continue
                    noms = [html.escape(nu2(c)) for c in v[0]] if tete and len(r) == len(v[0]) else [""] * len(r)
                    h += "<tr>" + "".join(f'<td data-t="{t}">{c}</td>' if t else f"<td>{c}</td>" for t, c in zip(noms, r)) + "</tr>"
                h += "</table></div>"
    if liste: h += "</ul>"
    sans = lambda t: collections.Counter(re.sub(r"[•▪\s]", "", t))
    a, b = sans("".join(attendu)), sans(nu(h))
    titre = nu2(" ".join(titres[1:])) if len(titres) > 1 else ""
    return h, titre, sum(((a - b) + (b - a)).values()), alerte

def nu2(t): return html.unescape(re.sub(r"<[^>]+>", "", t)).strip()

if __name__ == "__main__":
    t = (RACINE / "donnees/contenu.js").read_text()
    d = json.loads(t[t.index("{"):t.rindex("}") + 1])
    sortie = RACINE / "donnees/corriges"; shutil.rmtree(sortie, ignore_errors=True); sortie.mkdir()
    liste, n_pdf = [], 0
    for n, mods in d.items():
        if n in ("methode", "methode_max"): continue
        for code, m in mods.items():
            web, img = {}, RACINE / "fichiers" / n / code / "web"
            shutil.rmtree(img, ignore_errors=True)
            for k, x in enumerate(m.get("corrections", [])):
                if not x["url"].lower().endswith(".pdf"): continue
                n_pdf += 1
                try: h, titre, ecart, alerte = convertir(RACINE / x["url"], img, f"{code}-{k + 1}")
                except Exception as e: h, titre, ecart, alerte = "", "", repr(e), []
                if ecart == 0 and h and not alerte: web[x["url"]] = {"titre": titre, "html": h}; liste.append(x["url"])
                else: print("PDF gardé :", n, code, x["titre"], "| écart", ecart, alerte[:1])
            if web: (sortie / f"{n}-{code}.js").write_text("Object.assign(window.CORRIGES = window.CORRIGES || {}, " + json.dumps(web, ensure_ascii=False, indent=1) + ");\n")
    empreinte = hashlib.md5(b"".join(f.read_bytes() for f in sorted(sortie.glob("*.js")))).hexdigest()[:8]
    (sortie / "liste.js").write_text("/* Fabriqué par scripts/corriges_web.py */\nwindow.CORRIGES_WEB = " + json.dumps(liste, ensure_ascii=False, indent=1) + ";\nwindow.CORRIGES_VERSION = \"" + empreinte + "\";\n")
    print(len(liste), "corrigés web sur", n_pdf, "PDF")
