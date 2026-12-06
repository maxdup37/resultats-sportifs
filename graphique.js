// Graphique de l'évolution des scores (résultats individuels), par épreuve.
// SVG dessiné à la main, sans bibliothèque externe.

const SERIES_GRAPHIQUE = [
  { epreuve: "R4", couleur: "var(--serie-1)" },
  { epreuve: "R5", couleur: "var(--serie-2)" },
  { epreuve: "R9", couleur: "var(--serie-3)" },
];

const etatGraphique = {
  saisonDebut: "",            // "" = première saison disponible
  saisonFin: "",              // "" = dernière saison disponible
  vue: "saison",              // "saison" (moyenne) ou "match" (chaque match)
  inclureAutres: false,       // inclure évaluations, stages…
  tendance: true,             // droite de tendance par épreuve
  visibles: new Set(["R4", "R5", "R9"]),
  donnees: [],
};

const NS = "http://www.w3.org/2000/svg";
const el = (nom, attrs = {}) => {
  const n = document.createElementNS(NS, nom);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

// Saison sportive de septembre à août : 2025-10-03 -> "2025-26".
function saisonDe(iso) {
  const [a, m] = iso.split("-").map(Number);
  const debut = m >= 9 ? a : a - 1;
  return `${debut}-${String(debut + 1).slice(2)}`;
}

const scoreTexte = (n) => nombreTexte(n);
const dateTexte = (iso) => iso.split("-").reverse().join("/");

// Prépare les points : { x (nombre), etiquetteX, valeur, detail, n }
function preparerSeries(resultats) {
  const { saisonDebut, saisonFin } = etatGraphique;
  const base = resultats.filter((r) => r.titre === "Individuel" && r.score != null && r.date
    && (etatGraphique.inclureAutres || r.section === "Compétition")
    && (!saisonDebut || saisonDe(r.date) >= saisonDebut)
    && (!saisonFin || saisonDe(r.date) <= saisonFin));
  return SERIES_GRAPHIQUE.map((s) => {
    const liste = base.filter((r) => r.epreuve === s.epreuve).sort((a, b) => a.date.localeCompare(b.date));
    let points;
    if (etatGraphique.vue === "match") {
      points = liste.map((r) => ({
        x: Date.parse(r.date), cle: r.date, etiquetteX: dateTexte(r.date), valeur: r.score,
        detail: `${r.competition} · ${r.lieu}`,
        series: r.series || [],
      }));
    } else {
      const parSaison = new Map();
      for (const r of liste) {
        const sa = saisonDe(r.date);
        if (!parSaison.has(sa)) parSaison.set(sa, []);
        parSaison.get(sa).push(r.score);
      }
      points = [...parSaison].map(([sa, scores]) => ({
        x: Number(sa.slice(0, 4)), cle: sa, etiquetteX: t("graphique.saison", { s: sa }),
        valeur: scores.reduce((a, b) => a + b, 0) / scores.length,
        detail: tn("graphique.moyenne", scores.length, { m: scoreTexte(Math.max(...scores)) }),
      }));
    }
    return { ...s, points };
  });
}

function graduations(min, max, nb) {
  const brut = (max - min) / nb;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((m) => m * puissance).find((p) => p >= brut);
  const debut = Math.floor(min / pas) * pas;
  const fin = Math.ceil(max / pas) * pas;
  const ticks = [];
  for (let v = debut; v <= fin + 1e-9; v += pas) ticks.push(Math.round(v * 10) / 10);
  return ticks;
}

function dessinerGraphique(resultats) {
  if (resultats) { etatGraphique.donnees = resultats; remplirSaisons(); }
  const conteneur = document.getElementById("graphique");
  const infobulle = document.getElementById("graphique-infobulle");
  const toutes = preparerSeries(etatGraphique.donnees);
  const series = toutes.filter((s) => etatGraphique.visibles.has(s.epreuve) && s.points.length);
  conteneur.querySelector("svg")?.remove();
  infobulle.hidden = true;

  const largeur = conteneur.clientWidth || 800;
  const hauteur = Math.max(280, Math.min(420, largeur * 0.45));
  const marge = { haut: 16, droite: largeur < 600 ? 44 : 64, bas: 36, gauche: 48 };
  const lp = largeur - marge.gauche - marge.droite;
  const hp = hauteur - marge.haut - marge.bas;

  const svg = el("svg", { width: largeur, height: hauteur, viewBox: `0 0 ${largeur} ${hauteur}`, role: "img",
    "aria-label": t("graphique.aria") });
  conteneur.prepend(svg);

  const tousPoints = series.flatMap((s) => s.points);
  afficherResumeTendance(series);
  if (!tousPoints.length) {
    const vide = el("text", { x: largeur / 2, y: hauteur / 2, "text-anchor": "middle", class: "g-vide" });
    vide.textContent = t("graphique.vide");
    svg.append(vide);
    return;
  }

  // Échelles
  const xs = tousPoints.map((p) => p.x);
  let xMin = Math.min(...xs), xMax = Math.max(...xs);
  if (xMin === xMax) { xMin -= 1; xMax += 1; }
  const ticksY = graduations(Math.min(...tousPoints.map((p) => p.valeur)) - 2, Math.max(...tousPoints.map((p) => p.valeur)) + 2, 5);
  const yMin = ticksY[0], yMax = ticksY[ticksY.length - 1];
  const X = (v) => marge.gauche + ((v - xMin) / (xMax - xMin)) * lp;
  const Y = (v) => marge.haut + (1 - (v - yMin) / (yMax - yMin)) * hp;

  // Grille et axe Y
  const grille = el("g", { class: "g-grille" });
  for (const v of ticksY) {
    grille.append(el("line", { x1: marge.gauche, x2: marge.gauche + lp, y1: Y(v), y2: Y(v) }));
    const lab = el("text", { x: marge.gauche - 8, y: Y(v), dy: "0.32em", "text-anchor": "end" });
    lab.textContent = Number.isInteger(v) ? String(v) : nombreTexte(v);
    grille.append(lab);
  }
  svg.append(grille);

  // Axe X : années
  const axeX = el("g", { class: "g-axe" });
  axeX.append(el("line", { x1: marge.gauche, x2: marge.gauche + lp, y1: marge.haut + hp, y2: marge.haut + hp }));
  const anneeDebut = etatGraphique.vue === "match" ? new Date(xMin).getFullYear() : xMin;
  const anneeFin = etatGraphique.vue === "match" ? new Date(xMax).getFullYear() + 1 : xMax;
  const pasAnnee = Math.max(1, Math.ceil((anneeFin - anneeDebut) / Math.max(2, Math.floor(lp / 70))));
  for (let a = anneeDebut; a <= anneeFin; a += pasAnnee) {
    const xv = etatGraphique.vue === "match" ? Date.parse(`${a}-01-01`) : a;
    if (xv < xMin || xv > xMax) continue;
    const lab = el("text", { x: X(xv), y: marge.haut + hp + 22, "text-anchor": "middle" });
    lab.textContent = etatGraphique.vue === "match" ? a : `${a}-${String(a + 1).slice(2)}`;
    axeX.append(lab);
  }
  svg.append(axeX);

  // Lignes et points
  const couche = el("g");
  for (const s of series) {
    // En vue par saison, une saison sans résultat coupe la ligne pleine (le saut est tracé en pointillés).
    const d = s.points.map((p, i) => {
      const coupe = i === 0 || (etatGraphique.vue === "saison" && p.x - s.points[i - 1].x > 1);
      return `${coupe ? "M" : "L"}${X(p.x).toFixed(1)},${Y(p.valeur).toFixed(1)}`;
    }).join("");
    // Saisons sans résultat : les points de part et d'autre sont reliés en pointillés.
    const sauts = s.points.slice(1).map((p, i) => [s.points[i], p])
      .filter(([a, b]) => etatGraphique.vue === "saison" && b.x - a.x > 1)
      .map(([a, b]) => `M${X(a.x).toFixed(1)},${Y(a.valeur).toFixed(1)}L${X(b.x).toFixed(1)},${Y(b.valeur).toFixed(1)}`).join("");
    if (sauts) couche.append(el("path", { d: sauts, class: "g-ligne g-ligne-pointilles", stroke: s.couleur }));
    couche.append(el("path", { d, class: "g-ligne", stroke: s.couleur }));
    for (const p of s.points) {
      couche.append(el("circle", { cx: X(p.x), cy: Y(p.valeur), r: etatGraphique.vue === "match" ? 3.5 : 4.5,
        class: "g-point", fill: s.couleur }));
    }
  }
  svg.append(couche);

  // Tendance : droite des moindres carrés sur les points affichés de chaque épreuve.
  if (etatGraphique.tendance) {
    const tendances = el("g", { class: "g-tendances" });
    for (const s of series) {
      const reg = regression(s.points);
      if (!reg) continue;
      const x1 = s.points[0].x, x2 = s.points[s.points.length - 1].x;
      tendances.append(el("line", { x1: X(x1), y1: Y(reg.a + reg.b * x1), x2: X(x2), y2: Y(reg.a + reg.b * x2),
        class: "g-tendance", stroke: s.couleur }));
    }
    couche.before(tendances);
  }

  // Étiquettes directes en bout de ligne (écartées si elles se chevauchent)
  const fins = series.map((s) => ({ s, p: s.points[s.points.length - 1] }))
    .map((f) => ({ ...f, y: Y(f.p.valeur) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < fins.length; i++) if (fins[i].y - fins[i - 1].y < 14) fins[i].y = fins[i - 1].y + 14;
  for (const f of fins) {
    const xFin = X(f.p.x);
    if (Math.abs(f.y - Y(f.p.valeur)) > 1) {
      svg.append(el("line", { x1: xFin + 6, y1: Y(f.p.valeur), x2: xFin + 10, y2: f.y, class: "g-guide" }));
    }
    const etiquette = el("text", { x: xFin + 12, y: f.y, dy: "0.32em", class: "g-etiquette" });
    etiquette.textContent = f.s.epreuve;
    svg.append(etiquette);
  }

  // Survol : réticule vertical qui se cale sur la position X la plus proche
  const cles = [...new Map(tousPoints.map((p) => [p.cle, p])).values()].sort((a, b) => a.x - b.x);
  const reticule = el("line", { y1: marge.haut, y2: marge.haut + hp, class: "g-reticule", visibility: "hidden" });
  const marques = el("g", { visibility: "hidden" });
  svg.append(reticule, marques);
  const zone = el("rect", { x: marge.gauche, y: marge.haut, width: lp, height: hp, fill: "transparent", tabindex: 0,
    "aria-label": t("graphique.zone-aria") });
  svg.append(zone);

  let indexCourant = cles.length - 1;
  function montrer(index) {
    indexCourant = Math.max(0, Math.min(cles.length - 1, index));
    const cle = cles[indexCourant];
    const x = X(cle.x);
    reticule.setAttribute("x1", x); reticule.setAttribute("x2", x);
    reticule.setAttribute("visibility", "visible");
    marques.replaceChildren(); marques.setAttribute("visibility", "visible");

    infobulle.replaceChildren();
    const titre = document.createElement("div");
    titre.className = "ib-titre";
    titre.textContent = cle.etiquetteX;
    infobulle.append(titre);
    for (const s of series) {
      const p = s.points.find((q) => q.cle === cle.cle);
      if (!p) continue;
      marques.append(el("circle", { cx: x, cy: Y(p.valeur), r: 6, class: "g-point-actif", fill: s.couleur }));
      const ligne = document.createElement("div");
      ligne.className = "ib-ligne";
      const cleCouleur = document.createElement("span");
      cleCouleur.className = "ib-cle";
      cleCouleur.style.background = s.couleur;
      const valeur = document.createElement("strong");
      valeur.textContent = scoreTexte(p.valeur);
      const nom = document.createElement("span");
      nom.className = "ib-nom";
      nom.textContent = `${s.epreuve} · ${p.detail}`;
      ligne.append(cleCouleur, valeur, nom);
      infobulle.append(ligne);
      // Vue « Chaque match » : les 6 séries du match, la meilleure en gras.
      const series = (p.series || []).map((v) => (v == null ? null : Number(v)));
      if (series.some((v) => v != null)) {
        const max = Math.max(...series.filter((v) => v != null));
        const bloc = document.createElement("div");
        bloc.className = "ib-series";
        series.forEach((v, i) => {
          const cellule = document.createElement("span");
          const etiquette = document.createElement("small");
          etiquette.textContent = `S${i + 1}`;
          const nombre = document.createElement("span");
          nombre.textContent = v == null ? "–" : scoreTexte(v);
          if (v != null && v === max) nombre.className = "max";
          cellule.append(etiquette, nombre);
          bloc.append(cellule);
        });
        infobulle.append(bloc);
      }
    }
    if (etatGraphique.vue === "saison") {
      const aide = document.createElement("div");
      aide.className = "ib-aide";
      aide.textContent = t("graphique.aide");
      infobulle.append(aide);
    }
    infobulle.hidden = false;
    const largeurIb = infobulle.offsetWidth;
    const gauche = x + 14 + largeurIb > largeur ? x - 14 - largeurIb : x + 14;
    infobulle.style.left = `${Math.max(0, gauche)}px`;
    infobulle.style.top = `${marge.haut + 4}px`;
  }
  function cacher() {
    reticule.setAttribute("visibility", "hidden");
    marques.setAttribute("visibility", "hidden");
    infobulle.hidden = true;
  }
  function suivrePointeur(e) {
    const rect = svg.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let meilleur = 0;
    cles.forEach((c, i) => { if (Math.abs(X(c.x) - px) < Math.abs(X(cles[meilleur].x) - px)) meilleur = i; });
    montrer(meilleur);
  }
  // Souris : survol. Téléphone : un appui (ou un glissement horizontal) montre les valeurs,
  // un appui ailleurs sur la page les cache.
  zone.addEventListener("pointermove", suivrePointeur);
  zone.addEventListener("pointerdown", suivrePointeur);
  zone.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") cacher(); });
  zone.addEventListener("focus", () => montrer(indexCourant));
  zone.addEventListener("blur", cacher);
  zone.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { montrer(indexCourant + 1); e.preventDefault(); }
    if (e.key === "ArrowLeft") { montrer(indexCourant - 1); e.preventDefault(); }
  });
}

// Listes « De … à … » : saisons présentes dans les données (selon la date des résultats).
function remplirSaisons() {
  const saisons = [...new Set(etatGraphique.donnees.filter((r) => r.date).map((r) => saisonDe(r.date)))].sort();
  for (const [id, cle, libelleVide] of [["graphique-saison-debut", "saisonDebut", t("graphique.premiere")], ["graphique-saison-fin", "saisonFin", t("graphique.derniere")]]) {
    const liste = document.getElementById(id);
    if (etatGraphique[cle] && !saisons.includes(etatGraphique[cle])) etatGraphique[cle] = "";
    liste.replaceChildren(new Option(libelleVide, ""), ...saisons.map((sa) => new Option(sa, sa)));
    liste.value = etatGraphique[cle];
  }
}

// Commandes : vue, saisons, résultats inclus, épreuves affichées
function initialiserGraphique() {
  for (const [id, cle] of [["graphique-saison-debut", "saisonDebut"], ["graphique-saison-fin", "saisonFin"]]) {
    document.getElementById(id).addEventListener("change", (e) => {
      etatGraphique[cle] = e.target.value;
      // Si les bornes sont inversées, on les remet dans l'ordre.
      const { saisonDebut: d, saisonFin: f } = etatGraphique;
      if (d && f && d > f) {
        etatGraphique.saisonDebut = f; etatGraphique.saisonFin = d;
        document.getElementById("graphique-saison-debut").value = f;
        document.getElementById("graphique-saison-fin").value = d;
      }
      dessinerGraphique();
    });
  }
  document.getElementById("graphique-saisons-tout").addEventListener("click", () => {
    etatGraphique.saisonDebut = ""; etatGraphique.saisonFin = "";
    document.getElementById("graphique-saison-debut").value = "";
    document.getElementById("graphique-saison-fin").value = "";
    dessinerGraphique();
  });
  document.querySelectorAll("[name=vue-graphique]").forEach((radio) => radio.addEventListener("change", (e) => {
    etatGraphique.vue = e.target.value;
    dessinerGraphique();
  }));
  document.getElementById("graphique-tendance").addEventListener("change", (e) => {
    etatGraphique.tendance = e.target.checked;
    dessinerGraphique();
  });
  document.getElementById("graphique-autres").addEventListener("change", (e) => {
    etatGraphique.inclureAutres = e.target.checked;
    dessinerGraphique();
  });
  document.querySelectorAll("[data-serie]").forEach((case_) => case_.addEventListener("change", (e) => {
    const ep = e.target.dataset.serie;
    if (e.target.checked) etatGraphique.visibles.add(ep); else etatGraphique.visibles.delete(ep);
    dessinerGraphique();
  }));
  let largeurPrecedente = 0;
  new ResizeObserver(([entree]) => {
    const l = Math.round(entree.contentRect.width);
    if (l !== largeurPrecedente) { largeurPrecedente = l; dessinerGraphique(); }
  }).observe(document.getElementById("graphique"));
}

initialiserGraphique();

// Droite des moindres carrés : valeur = a + b × x. Il faut au moins 2 positions différentes.
function regression(points) {
  if (points.length < 2) return null;
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.valeur, 0) / n;
  const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  if (!sxx) return null;
  const b = points.reduce((s, p) => s + (p.x - mx) * (p.valeur - my), 0) / sxx;
  return { a: my - b * mx, b };
}

// Sous le graphique : progression moyenne par saison selon la tendance (ex. « R9 +2,1 pts / saison »).
function afficherResumeTendance(series) {
  const zone = document.getElementById("graphique-tendance-resume");
  const morceaux = etatGraphique.tendance ? series.map((s) => {
    const reg = regression(s.points);
    if (!reg) return "";
    const parSaison = etatGraphique.vue === "match" ? reg.b * 365.25 * 864e5 : reg.b;
    const signe = parSaison > 0.05 ? "+" : parSaison < -0.05 ? "−" : "±";
    return `<span><span class="cle-ligne cle-tendance" style="border-color:${s.couleur}"></span><strong>${s.epreuve}</strong> ${signe}${nombreTexte(Math.abs(parSaison))} ${t("graphique.par-saison")}</span>`;
  }).filter(Boolean) : [];
  zone.hidden = !morceaux.length;
  zone.innerHTML = morceaux.length ? `<span class="tendance-titre">${t("graphique.tendance-titre")}</span> ${morceaux.join("")}` : "";
}
