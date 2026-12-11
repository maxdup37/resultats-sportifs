// Gestion des résultats para-tir : ajout, modification, suppression, recherche.
// Les données sont stockées en ligne dans Supabase : tout le monde peut les voir,
// seul l'administrateur connecté peut les modifier.

const EPREUVES = ["R4", "R5", "R9"];
const base = window.supabase.createClient(window.CONFIG_SUPABASE.url, window.CONFIG_SUPABASE.cle);

let resultats = [];
let estAdmin = false;
let idEnCours = null; // null = ajout, sinon id du résultat modifié
let doublonAccepte = null; // doublon signalé : un second clic sur « Enregistrer » confirme
let tri = { champ: "date", sens: -1 };

const $ = (sel) => document.querySelector(sel);
const corpsTableau = $("#tableau tbody");
const dialogue = $("#formulaire-dialogue");
const formulaire = $("#formulaire");

// ---------- Données ----------

// Les visiteurs ne reçoivent pas les observations (notes personnelles) : seules ces colonnes leur sont demandées.
const COLONNES_PUBLIQUES = "id,section,categorie,saison,epreuve,competition,date,lieu,titre,clt_match,finale,clt_final,series,score,score_finale,modifie_le";
let chargementFait = false;

async function chargerResultats() {
  chargementFait = true;
  $("#compteur").textContent = t("compteur.chargement");
  const { data, error } = await base.from("resultats").select(estAdmin ? "*" : COLONNES_PUBLIQUES)
    .order("date", { ascending: false, nullsFirst: false });
  if (error) {
    afficherMessage(t("erreur.chargement", { d: error.message || error.code || "?" }), "erreur");
    $("#compteur").textContent = "";
    return;
  }
  resultats = data.map(normaliserLigne);
  rafraichir();
}

// La base renvoie null pour une date vide ; le reste du code attend des textes.
// Saison sportive (septembre à août) toujours calculée depuis la date, quand il y en a une :
// le fichier Excel d'origine mélangeait « 2024-25 » et « 2025 ».
function normaliserLigne(r) {
  const date = r.date ?? "";
  return { ...r, date, saison: date ? saisonDe(date) : r.saison, series: r.series ?? [] };
}

// ---------- Messages ----------

let minuterieMessage;
function afficherMessage(texte, type = "info") {
  const m = $("#message");
  m.textContent = texte;
  m.className = `message message-${type}`;
  m.hidden = false;
  clearTimeout(minuterieMessage);
  if (type !== "erreur") minuterieMessage = setTimeout(() => { m.hidden = true; }, 4000);
}

// ---------- Outils ----------

const normaliser = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function echapper(t) {
  return String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Surligne les termes recherchés (insensible aux accents et à la casse).
function surligner(texte, termes) {
  const brut = String(texte ?? "");
  if (!termes.length || !brut) return echapper(brut);
  const norm = normaliser(brut);
  const zones = [];
  for (const terme of termes) {
    let i = norm.indexOf(terme);
    while (i !== -1) { zones.push([i, i + terme.length]); i = norm.indexOf(terme, i + 1); }
  }
  if (!zones.length) return echapper(brut);
  zones.sort((a, b) => a[0] - b[0]);
  let html = "", pos = 0;
  for (const [debut, fin] of zones) {
    if (debut < pos) continue;
    html += echapper(brut.slice(pos, debut)) + "<mark>" + echapper(brut.slice(debut, fin)) + "</mark>";
    pos = fin;
  }
  return html + echapper(brut.slice(pos));
}

const formatDate = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
const formatScore = (n) => (n == null ? "" : nombreTexte(n));
const classementFinal = (r) => r.clt_final ?? (r.finale === "O" ? null : r.clt_match);

// ---------- Affichage ----------

// Les 6 séries d'un match, en grille 3 × 2 ; la meilleure est mise en avant.
function seriesHtml(series) {
  const valeurs = (series || []).map((v) => (v == null ? null : Number(v)));
  if (!valeurs.some((v) => v != null)) return "";
  const max = Math.max(...valeurs.filter((v) => v != null));
  return `<span class="series" aria-label="${echapper(t("series.aria", { v: valeurs.map((v) => (v == null ? t("series.vide") : formatScore(v))).join(langue === "fr" ? " ; " : ", ") }))}">${
    valeurs.map((v) => (v == null ? '<span class="vide-serie">–</span>'
      : `<span${v === max ? ' class="max"' : ""}>${formatScore(v)}</span>`)).join("")}</span>`;
}

function resultatsFiltres() {
  const termes = normaliser($("#recherche").value).split(/\s+/).filter(Boolean);
  const epreuve = $("#filtre-epreuve").value;
  const section = $("#filtre-section").value;
  const saison = $("#filtre-saison").value;
  const liste = resultats.filter((r) => {
    if (epreuve && r.epreuve !== epreuve) return false;
    if (saison && r.saison !== saison) return false;
    if (section && r.section !== section) return false;
    if (!termes.length) return true;
    const texte = normaliser([r.saison, r.epreuve, r.competition, r.lieu, r.titre, r.observation,
      r.categorie, formatDate(r.date), formatScore(r.score), r.score].join(" "));
    return termes.every((t) => texte.includes(t));
  });
  const { champ, sens } = tri;
  liste.sort((a, b) => {
    const va = a[champ], vb = b[champ];
    if (va == null || va === "") return 1;
    if (vb == null || vb === "") return -1;
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * sens;
    return String(va).localeCompare(String(vb), "fr", { numeric: true }) * sens;
  });
  return { liste, termes };
}

function afficherTableau() {
  const { liste, termes } = resultatsFiltres();
  $("#compteur").textContent = tn("compteur.texte", liste.length, { total: resultats.length });
  if (!liste.length) {
    corpsTableau.innerHTML = `<tr><td colspan="13" class="vide">${echapper(t("tableau.aucun"))}</td></tr>`;
    return;
  }
  const s = (t) => surligner(t, termes);
  corpsTableau.innerHTML = liste.map((r) => {
    const clt = (v) => (v == null ? "" : `<span class="medaille ${v <= 3 ? "medaille-" + v : ""}">${v}</span>`);
    return `<tr>
      <td class="c-date" data-l="${t("col.date")}">${s(formatDate(r.date))}</td>
      <td class="c-saison" data-l="${t("col.saison")}">${s(r.saison)}</td>
      <td class="c-epreuve" data-l="${t("col.epreuve")}">${r.epreuve ? `<span class="badge">${s(r.epreuve)}</span>` : ""}</td>
      <td class="c-competition">${s(r.competition)}</td>
      <td class="c-lieu" data-l="${t("col.lieu")}">${s(r.lieu)}</td>
      <td class="c-type" data-l="${t("col.type")}">${s(nomType(r.titre))}</td>
      <td class="num" data-l="${t("col.score")}">${s(formatScore(r.score))}</td>
      <td class="c-series" data-l="${t("col.series")}">${seriesHtml(r.series)}</td>
      <td class="num" data-l="${t("col.clt_match")}">${clt(r.clt_match)}</td>
      <td class="num" data-l="${t("col.clt_final")}">${clt(r.clt_final)}</td>
      <td class="num" data-l="${t("col.score_finale")}">${s(formatScore(r.score_finale))}</td>
      <td class="observation admin-seulement" data-l="${t("col.observation")}">${s(r.observation)}</td>
      <td class="admin-seulement c-actions"><div class="actions">
        <button data-modifier="${r.id}" aria-label="Modifier" title="Modifier">✎</button>
        <button data-dupliquer="${r.id}" aria-label="Dupliquer" title="Dupliquer (même match, en individuel ou en équipe)">⧉</button>
        <button data-supprimer="${r.id}" class="danger" aria-label="Supprimer" title="Supprimer">✕</button>
      </div></td>
    </tr>`;
  }).join("");

  document.querySelectorAll("th[data-tri]").forEach((th) => {
    th.classList.toggle("tri-asc", th.dataset.tri === tri.champ && tri.sens === 1);
    th.classList.toggle("tri-desc", th.dataset.tri === tri.champ && tri.sens === -1);
  });
}

// Médailles : comme dans le fichier Excel, seuls comptent le Championnat de France (CdF)
// et les compétitions internationales (WSPS).
const estMedaillable = (r) => r.section === "Compétition" && (r.competition === "CdF" || r.competition.startsWith("WSPS"));
const estInternational = (r) => r.competition.startsWith("WSPS");

// ---------- Palmarès ----------

// Noms complets des compétitions connues (CdF, WSPS…) ; les autres restent tels quels.
const nomCompetition = (code) => (TEXTES.fr["competition." + code] ? t("competition." + code) : code);
const nomType = (titre) => (TEXTES.fr["type." + titre] ? t("type." + titre) : titre);

function afficherPalmares() {
  const medailles = resultats
    .filter((r) => estMedaillable(r) && [1, 2, 3].includes(classementFinal(r)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const item = (r) => {
    const place = classementFinal(r);
    const details = [r.epreuve, nomType(r.titre), r.lieu, formatDate(r.date)].filter(Boolean);
    return `<li>
      <span class="medaille-pastille medaille-fond-${place}" aria-label="${echapper(t("medaille.aria", { m: t("medaille." + place) }))}">${place}</span>
      <span class="palmares-texte">
        <strong>${echapper(nomCompetition(r.competition))}</strong>
        <span>${echapper(t("medaille." + place))} · ${details.map(echapper).join(" · ")}</span>
      </span>
    </li>`;
  };
  // Accueil : les 4 podiums les plus récents.
  $("#derniers-podiums").innerHTML = medailles.slice(0, 4).map((r) => {
    const place = classementFinal(r);
    return `<li class="podium-carte podium-${place}">
      <span class="medaille-pastille medaille-fond-${place}" aria-label="${echapper(t("medaille.aria", { m: t("medaille." + place) }))}">${place}</span>
      <strong>${echapper(nomCompetition(r.competition))}</strong>
      <span>${echapper([t("medaille." + place), r.epreuve, nomType(r.titre)].filter(Boolean).join(" · "))}</span>
      <span class="podium-lieu">${echapper([r.lieu, r.date ? r.date.slice(0, 4) : ""].filter(Boolean).join(" · "))}</span>
    </li>`;
  }).join("") || `<li class="vide-texte">${echapper(t("palmares.aucune"))}</li>`;
  for (const [id, filtre] of [["#palmares-int", estInternational], ["#palmares-nat", (r) => !estInternational(r)]]) {
    const liste = medailles.filter(filtre);
    $(id).innerHTML = liste.length ? liste.map(item).join("") : `<li class="vide">${echapper(t("palmares.aucune"))}</li>`;
  }
}

function afficherResume() {
  const competitions = resultats.filter((r) => r.section === "Compétition");
  const medailles = competitions.filter((r) => estMedaillable(r) && [1, 2, 3].includes(classementFinal(r)));
  const compte = (filtre) => [1, 2, 3].map((p) => medailles.filter((r) => filtre(r) && classementFinal(r) === p).length);
  const [or, argent, bronze] = compte(() => true);
  const [natO, natA, natB] = compte((r) => !estInternational(r));
  const [intO, intA, intB] = compte(estInternational);
  const pastilles = (o, a, b) => `<span class="pastilles"><span class="pastille p-or" title="${echapper(t("medaille.1"))}">${o}</span><span class="pastille p-argent" title="${echapper(t("medaille.2"))}">${a}</span><span class="pastille p-bronze" title="${echapper(t("medaille.3"))}">${b}</span></span>`;
  const tuiles = [
    { classe: "stat-medailles", libelle: t("resume.medailles"), valeur: or + argent + bronze, detailHtml: pastilles(or, argent, bronze) },
  ];
  for (const ep of EPREUVES) {
    const meilleur = competitions.filter((r) => r.titre === "Individuel" && r.score != null && r.epreuve === ep)
      .sort((a, b) => b.score - a.score)[0];
    if (meilleur) tuiles.push({
      libelle: t("resume.record", { ep }), valeur: formatScore(meilleur.score),
      detailHtml: echapper([nomCompetition(meilleur.competition), meilleur.date ? meilleur.date.slice(0, 4) : ""].filter(Boolean).join(" · ")),
    });
  }
  tuiles.push({ libelle: t("resume.resultats"), valeur: resultats.length, detailHtml: echapper(t("resume.en-competition", { n: competitions.length })) });
  $("#resume").innerHTML = tuiles.map((c) => `<div class="stat ${c.classe || ""}">
      <div class="stat-valeur">${echapper(c.valeur)}</div>
      <div class="stat-libelle">${echapper(c.libelle)}</div>
      <div class="stat-detail">${c.detailHtml}</div>
    </div>`).join("");
  $("#compte-int").textContent = intO + intA + intB;
  $("#compte-nat").textContent = natO + natA + natB;

}

// Liste déroulante des compétitions du formulaire : toutes celles déjà utilisées (+ celle à garder).
function remplirCompetitions(aGarder) {
  const codes = [...new Set([...resultats.map((r) => r.competition), aGarder].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "fr"));
  const liste = formulaire.elements.competition;
  liste.replaceChildren(new Option("— Choisir —", ""), ...codes.map((c) => {
    const complet = TEXTES.fr["competition." + c];
    return new Option(complet ? `${c} — ${complet}` : c, c);
  }));
}

$("#btn-nouvelle-competition").addEventListener("click", () => {
  const nom = (prompt("Nom de la nouvelle compétition (par exemple : CdF, WSPS WC, CRég…) :") || "").trim();
  if (!nom) return;
  const liste = formulaire.elements.competition;
  const existante = [...liste.options].find((o) => o.value.toLowerCase() === nom.toLowerCase());
  if (existante) { liste.value = existante.value; return; }
  liste.add(new Option(nom, nom));
  liste.value = nom;
});

function rafraichir() {
  remplirFiltreSaisons();
  afficherResume();
  afficherPalmares();
  afficherTableau();
  afficherStatsEpreuves();
  afficherRecords();
  dessinerGraphique(resultats);
}

// Liste « Toutes les saisons » de la page Résultats (de la plus récente à la plus ancienne).
function remplirFiltreSaisons() {
  const liste = $("#filtre-saison");
  const choisie = liste.value;
  const saisons = [...new Set(resultats.map((r) => r.saison).filter(Boolean))].sort().reverse();
  liste.replaceChildren(new Option(t("outils.saisons-toutes"), ""), ...saisons.map((s) => new Option(s, s)));
  liste.options[0].dataset.i18n = "outils.saisons-toutes";
  liste.value = saisons.includes(choisie) ? choisie : "";
}

// ---------- Progression : statistiques par épreuve et historique des records ----------

// Matchs individuels en compétition avec un score, du plus ancien au plus récent.
const matchsIndividuels = (ep) => resultats
  .filter((r) => r.section === "Compétition" && r.titre === "Individuel" && r.score != null && r.epreuve === ep)
  .sort((a, b) => String(a.date).localeCompare(String(b.date)));
const COULEUR_EPREUVE = { R4: "var(--serie-1)", R5: "var(--serie-2)", R9: "var(--serie-3)" };
const placeTexte = (n) => t(n === 1 ? "stats.place-1" : "stats.place", { n });
const ecartTexte = (d) => (d > 0 ? "+" : d < 0 ? "−" : "±") + nombreTexte(Math.abs(d));
const anneeDe = (r) => (r.date ? r.date.slice(0, 4) : r.saison || "");

function afficherStatsEpreuves() {
  $("#stats-epreuves").innerHTML = EPREUVES.map((ep) => {
    const matchs = matchsIndividuels(ep);
    const entete = `<h3 class="stats-titre"><span class="badge-epreuve" style="--c:${COULEUR_EPREUVE[ep]}">${ep}</span> ${echapper(t("epreuve." + ep))}</h3>`;
    if (!matchs.length) return `<article class="stats-carte">${entete}<p class="vide-texte">${echapper(t("stats.aucun"))}</p></article>`;
    const record = matchs.reduce((m, r) => (r.score > m.score ? r : m));
    // Moyenne de la dernière saison jouée, comparée à la saison jouée précédente.
    const parSaison = new Map();
    for (const r of matchs) { if (!parSaison.has(r.saison)) parSaison.set(r.saison, []); parSaison.get(r.saison).push(r.score); }
    const saisons = [...parSaison.keys()].sort();
    const moyenne = (s) => parSaison.get(s).reduce((a, b) => a + b, 0) / parSaison.get(s).length;
    const derniere = saisons[saisons.length - 1], precedente = saisons[saisons.length - 2];
    const ecart = precedente ? moyenne(derniere) - moyenne(precedente) : null;
    // Meilleur classement : en international (WSPS) s'il y en a, sinon toutes compétitions.
    const classes = matchs.filter((r) => classementFinal(r) ?? r.clt_match);
    const internationaux = classes.filter(estInternational);
    const pool = internationaux.length ? internationaux : classes;
    const place = (r) => classementFinal(r) ?? r.clt_match;
    const meilleur = pool.length ? pool.reduce((m, r) => (place(r) < place(m) || (place(r) === place(m) && r.date > m.date) ? r : m)) : null;
    const ligne = (libelle, valeur, detail, classe = "") => `<div class="stats-ligne ${classe}"><dt>${echapper(libelle)}</dt><dd><strong>${valeur}</strong>${detail ? `<span>${detail}</span>` : ""}</dd></div>`;
    return `<article class="stats-carte" style="--c:${COULEUR_EPREUVE[ep]}">${entete}<dl>
      ${ligne(t("stats.record"), echapper(formatScore(record.score)), echapper([nomCompetition(record.competition), anneeDe(record)].filter(Boolean).join(" · ")), "stats-record")}
      ${ligne(t("stats.moyenne", { s: derniere }), echapper(nombreTexte(moyenne(derniere))),
        ecart == null ? "" : `<span class="ecart ${ecart > 0 ? "hausse" : ecart < 0 ? "baisse" : ""}">${echapper(t("stats.vs", { d: ecartTexte(ecart), s: precedente }))}</span>`)}
      ${meilleur ? ligne(t("stats.meilleur-clt"), echapper(placeTexte(place(meilleur))), echapper([nomCompetition(meilleur.competition), anneeDe(meilleur)].filter(Boolean).join(" · "))) : ""}
      ${ligne(t("stats.matchs"), matchs.length, echapper(t("stats.matchs-detail", { a: anneeDe(matchs[0]) })))}
    </dl></article>`;
  }).join("");
}

function afficherRecords() {
  $("#records-historique").innerHTML = EPREUVES.map((ep) => {
    const records = [];
    let meilleur = null;
    for (const r of matchsIndividuels(ep)) {
      if (meilleur == null || r.score > meilleur) { records.push({ r, gain: meilleur == null ? null : r.score - meilleur }); meilleur = r.score; }
    }
    const items = records.reverse().map(({ r, gain }, i) => `<li class="${i === 0 ? "record-actuel" : ""}">
        <span class="record-score">${echapper(formatScore(r.score))}</span>
        <span class="record-gain">${echapper(gain == null ? t("records.premier") : ecartTexte(gain))}</span>
        <span class="record-detail">${echapper([formatDate(r.date), nomCompetition(r.competition), r.lieu].filter(Boolean).join(" · "))}</span>
      </li>`).join("");
    return `<div class="records-colonne" style="--c:${COULEUR_EPREUVE[ep]}">
      <h3 class="stats-titre"><span class="badge-epreuve" style="--c:${COULEUR_EPREUVE[ep]}">${ep}</span> ${echapper(t("epreuve." + ep))}</h3>
      <ol class="records-liste">${items || `<li class="vide-texte">${echapper(t("records.aucun"))}</li>`}</ol></div>`;
  }).join("");
}

// ---------- Formulaire (ajouter / modifier) ----------

// mode « copie » : nouveau résultat prérempli à partir d'un existant (bouton ⧉ Dupliquer).
// mode « prerempli » : nouveau résultat dont seuls quelques champs sont remplis (depuis le calendrier).
function ouvrirFormulaire(resultat, mode = null) {
  formulaire.reset();
  doublonAccepte = null;
  $("#alerte-doublon").hidden = true;
  const copie = mode === "copie";
  idEnCours = resultat && !mode ? resultat.id : null;
  $("#formulaire-titre").textContent = copie ? "Dupliquer le résultat" : resultat && !mode ? "Modifier le résultat" : "Ajouter un résultat";
  remplirCompetitions(resultat && resultat.competition);
  remplirSaisonsFormulaire(resultat && resultat.saison);
  if (resultat) {
    const el = formulaire.elements;
    for (const champ of ["section", "categorie", "saison", "epreuve", "competition", "date", "lieu", "titre",
      "clt_match", "finale", "clt_final", "score_finale", "score", "observation"]) {
      if (mode === "prerempli" && !(champ in resultat)) continue;
      el[champ].value = resultat[champ] ?? "";
    }
    (resultat.series || []).forEach((v, i) => { el["s" + (i + 1)].value = v ?? ""; });
    if (copie) {
      // Le plus souvent, le double d'un match individuel est le résultat par équipe (et inversement).
      el.titre.value = resultat.titre === "Equipe" ? "Individuel" : "Equipe";
      for (const champ of ["clt_match", "finale", "clt_final", "score_finale", "observation"]) el[champ].value = "";
    }
  }
  dialogue.showModal();
}

function lireFormulaire() {
  const el = formulaire.elements;
  const nombre = (v) => (v === "" ? null : Number(v));
  const series = [1, 2, 3, 4, 5, 6].map((i) => nombre(el["s" + i].value));
  let score = nombre(el.score.value);
  const seriesRemplies = series.filter((v) => v != null);
  if (score == null && seriesRemplies.length) {
    score = Math.round(seriesRemplies.reduce((a, b) => a + b, 0) * 10) / 10;
  }
  return {
    section: el.section.value, categorie: el.categorie.value, saison: el.date.value ? saisonDe(el.date.value) : el.saison.value,
    epreuve: el.epreuve.value, competition: el.competition.value.trim(), date: el.date.value,
    lieu: el.lieu.value.trim(), titre: el.titre.value,
    clt_match: nombre(el.clt_match.value), finale: el.finale.value, clt_final: nombre(el.clt_final.value),
    observation: el.observation.value.trim(), series, score, score_finale: nombre(el.score_finale.value),
  };
}

formulaire.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!formulaire.reportValidity()) return;
  const donnees = { ...lireFormulaire(), modifie_le: new Date().toISOString() };
  donnees.date = donnees.date || null;
  // Alerte doublon : même date, même épreuve, même type et même score qu'un résultat déjà enregistré.
  const doublon = resultats.find((r) => r.id !== idEnCours && r.date && r.date === donnees.date && r.epreuve === donnees.epreuve
    && r.titre === donnees.titre && r.score === donnees.score && r.score_finale === donnees.score_finale);
  const signature = JSON.stringify([donnees.date, donnees.epreuve, donnees.titre, donnees.score, donnees.score_finale]);
  if (doublon && doublonAccepte !== signature) {
    doublonAccepte = signature;
    const alerte = $("#alerte-doublon");
    alerte.textContent = `⚠ Ce résultat existe peut-être déjà : ${[doublon.competition, doublon.epreuve, nomType(doublon.titre), formatDate(doublon.date),
      doublon.lieu, doublon.score != null ? formatScore(doublon.score) + " pts" : ""].filter(Boolean).join(" · ")}. `
      + "Cliquez à nouveau sur « Enregistrer » pour l'enregistrer quand même.";
    alerte.hidden = false;
    alerte.scrollIntoView({ block: "nearest" });
    return;
  }
  const bouton = $("#btn-enregistrer");
  bouton.disabled = true;
  bouton.textContent = "Enregistrement…";
  const requete = idEnCours == null
    ? base.from("resultats").insert(donnees).select()
    : base.from("resultats").update(donnees).eq("id", idEnCours).select();
  const { data, error } = await requete;
  bouton.disabled = false;
  bouton.textContent = "Enregistrer";
  if (error || !data || !data.length) {
    afficherMessage("L'enregistrement a échoué. Êtes-vous bien connecté ? " + (error ? `(${error.message})` : ""), "erreur");
    return;
  }
  const ligne = normaliserLigne(data[0]);
  const ajout = idEnCours == null;
  if (ajout) resultats.push(ligne);
  else resultats[resultats.findIndex((r) => r.id === idEnCours)] = ligne;
  dialogue.close();
  rafraichir();
  afficherMessage(ajout ? "Résultat ajouté." : "Résultat modifié.", "succes");
});

$("#btn-annuler").addEventListener("click", () => dialogue.close());
$("#btn-ajouter").addEventListener("click", () => ouvrirFormulaire(null));

// ---------- Tableau : modifier, supprimer, trier ----------

corpsTableau.addEventListener("click", (e) => {
  const bouton = e.target.closest("button");
  if (!bouton) return;
  if (bouton.dataset.dupliquer) {
    ouvrirFormulaire(resultats.find((r) => r.id === Number(bouton.dataset.dupliquer)), "copie");
  } else if (bouton.dataset.modifier) {
    ouvrirFormulaire(resultats.find((r) => r.id === Number(bouton.dataset.modifier)));
  } else if (bouton.dataset.supprimer) {
    const r = resultats.find((x) => x.id === Number(bouton.dataset.supprimer));
    const description = [r.epreuve, r.competition, r.lieu, formatDate(r.date)].filter(Boolean).join(" · ");
    if (confirm(`Supprimer ce résultat ?\n\n${description}`)) supprimer(r.id);
  }
});

async function supprimer(id) {
  const { data, error } = await base.from("resultats").delete().eq("id", id).select();
  if (error || !data || !data.length) {
    afficherMessage("La suppression a échoué. Êtes-vous bien connecté ? " + (error ? `(${error.message})` : ""), "erreur");
    return;
  }
  resultats = resultats.filter((x) => x.id !== id);
  rafraichir();
  afficherMessage("Résultat supprimé.", "succes");
}

document.querySelectorAll("th[data-tri]").forEach((th) => {
  th.addEventListener("click", () => {
    const champ = th.dataset.tri;
    tri = tri.champ === champ ? { champ, sens: -tri.sens } : { champ, sens: champ === "date" || champ === "score" ? -1 : 1 };
    afficherTableau();
  });
});

["#recherche", "#filtre-epreuve", "#filtre-saison", "#filtre-section"].forEach((sel) => $(sel).addEventListener("input", afficherTableau));

// ---------- Export CSV ----------

function telecharger(nom, contenu, type) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nom });
  a.click();
  URL.revokeObjectURL(url);
}

$("#btn-exporter-csv").addEventListener("click", () => {
  const entetes = ["Type", "Catégorie", "Saison", "Epreuve", "Compétition", "Date", "Lieu", "Titre", "Résultat match",
    "Finale O/N", "Résultat finale", "Observation", "S1", "S2", "S3", "S4", "S5", "S6", "Score", "Score finale"];
  const cellule = (v) => {
    const t = typeof v === "number" ? String(v).replace(".", ",") : String(v ?? "");
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const lignes = resultats.map((r) => [r.section, r.categorie, r.saison, r.epreuve, r.competition, r.date, r.lieu,
    r.titre, r.clt_match, r.finale, r.clt_final, r.observation, ...(r.series || []), r.score, r.score_finale].map(cellule).join(";"));
  telecharger("resultats-paratir.csv", "﻿" + [entetes.join(";"), ...lignes].join("\r\n"), "text/csv");
});

// ---------- Affichage des résultats : fiches ou tableau ----------
// Choix mémorisé séparément sur téléphone (fiches par défaut) et sur ordinateur (tableau par défaut).

const ecranEtroit = window.matchMedia("(max-width: 700px)");
const cleVue = () => (ecranEtroit.matches ? "vue-resultats" : "vue-resultats-ordinateur");
function appliquerVueResultats(vue, enregistrer) {
  document.body.classList.toggle("vue-fiches", vue === "fiches");
  document.querySelector(`[name=vue-resultats][value=${vue}]`).checked = true;
  if (enregistrer) { try { localStorage.setItem(cleVue(), vue); } catch (e) { /* navigation privée */ } }
}
function vueMemorisee() {
  let vue = ecranEtroit.matches ? "fiches" : "tableau";
  try { const v = localStorage.getItem(cleVue()); if (v === "fiches" || v === "tableau") vue = v; } catch (e) { /* ignoré */ }
  return vue;
}
document.querySelectorAll("[name=vue-resultats]").forEach((radio) =>
  radio.addEventListener("change", (e) => appliquerVueResultats(e.target.value, true)));
ecranEtroit.addEventListener("change", () => appliquerVueResultats(vueMemorisee(), false));
appliquerVueResultats(vueMemorisee(), false);

// ---------- Mode clair / sombre ----------

const ICONES_THEME = {
  // Lune : proposée en mode clair pour passer en sombre ; soleil : l'inverse.
  dark: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  light: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
};

function appliquerTheme(theme, enregistrer) {
  document.documentElement.dataset.theme = theme;
  $("#icone-theme").innerHTML = ICONES_THEME[theme];
  $("#texte-theme").textContent = t(theme === "dark" ? "theme.clair" : "theme.sombre");
  $("#btn-theme").setAttribute("aria-label", t(theme === "dark" ? "theme.aria-clair" : "theme.aria-sombre"));
  $("#btn-theme").title = t(theme === "dark" ? "theme.aria-clair" : "theme.aria-sombre");
  if (enregistrer) { try { localStorage.setItem("theme", theme); } catch (e) { /* navigation privée */ } }
}

$("#btn-theme").addEventListener("click", () => {
  appliquerTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
});

// Sans choix enregistré, on suit le réglage de l'appareil, y compris s'il change.
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  let choix = null;
  try { choix = localStorage.getItem("theme"); } catch (err) { /* ignoré */ }
  if (!choix) appliquerTheme(e.matches ? "dark" : "light", false);
});

appliquerTheme(document.documentElement.dataset.theme || "light", false);

// ---------- Connexion ----------

const dialogueConnexion = $("#connexion-dialogue");
const formulaireConnexion = $("#connexion-formulaire");

async function mettreAJourCompte(session) {
  estAdmin = false;
  if (session) {
    const { data } = await base.rpc("est_administrateur");
    estAdmin = data === true;
  }
  const changement = document.body.classList.contains("admin") !== estAdmin;
  document.body.classList.toggle("admin", estAdmin);
  // Connexion ou déconnexion : on recharge pour obtenir (ou retirer) les observations.
  if (!chargementFait || changement) chargerResultats();
  $("#btn-connexion").hidden = !!session;
  $("#btn-deconnexion").hidden = !session;
  estConnecte = !!session;
  afficherCompte();
  if (changement) { afficherApropos(); afficherCalendrier(); afficherInstagram(); }
}

let estConnecte = false;
function afficherCompte() {
  $("#compte-etat").textContent = estConnecte ? t(estAdmin ? "compte.admin" : "compte.lecture") : "";
  $("#btn-deconnexion").title = `${$("#compte-etat").textContent} — ${t("compte.deconnexion")}`;
  // Les visiteurs ne voient pas les observations : on ne les propose pas dans la recherche.
  $("#recherche").dataset.i18nPlaceholder = estAdmin ? "outils.recherche-admin" : "outils.recherche";
  $("#recherche").placeholder = t($("#recherche").dataset.i18nPlaceholder);
}

$("#btn-connexion").addEventListener("click", () => {
  formulaireConnexion.reset();
  $("#connexion-erreur").hidden = true;
  dialogueConnexion.showModal();
});
$("#btn-connexion-annuler").addEventListener("click", () => dialogueConnexion.close());

formulaireConnexion.addEventListener("submit", async (e) => {
  e.preventDefault();
  const bouton = $("#btn-connexion-valider");
  bouton.disabled = true;
  bouton.textContent = "Connexion…";
  const { error } = await base.auth.signInWithPassword({
    email: formulaireConnexion.elements.email.value.trim(),
    password: formulaireConnexion.elements.motdepasse.value,
  });
  bouton.disabled = false;
  bouton.textContent = "Se connecter";
  if (error) {
    const erreur = $("#connexion-erreur");
    erreur.textContent = /invalid/i.test(error.message) ? "E-mail ou mot de passe incorrect." : `Connexion impossible (${error.message}).`;
    erreur.hidden = false;
    return;
  }
  dialogueConnexion.close();
  afficherMessage("Vous êtes connecté.", "succes");
});

$("#btn-deconnexion").addEventListener("click", async () => {
  await base.auth.signOut();
  afficherMessage("Vous êtes déconnecté.");
});

base.auth.onAuthStateChange((evenement, session) => {
  // Appel différé : on ne fait pas de requête Supabase directement dans ce rappel.
  setTimeout(() => mettreAJourCompte(session), 0);
});

// Sécurité : si l'état de connexion tarde, on charge quand même la version publique.
setTimeout(() => { if (!chargementFait) chargerResultats(); }, 2500);

// ---------- Fenêtres : boutons « Annuler » ----------

document.querySelectorAll("dialog [data-fermer]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

// Message clair si les tables ajoutées (présentation, calendrier) n'existent pas encore dans Supabase.
const MESSAGE_SCRIPT = "Cette partie n'est pas encore activée : lancez le script supabase/ajout-presentation-calendrier.sql dans Supabase (SQL Editor).";
function echecEnregistrement(error) {
  const tableAbsente = error && (error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message));
  afficherMessage(tableAbsente ? MESSAGE_SCRIPT
    : "L'enregistrement a échoué. Êtes-vous bien connecté ? " + (error ? `(${error.message})` : ""), "erreur");
}

// ---------- Présentation et publications Instagram ----------

const PHOTO = "photo.jpg"; // ex. "photo.jpg" : photo affichée à côté de la présentation (sinon les initiales)
let profil = {};

async function chargerProfil() {
  const { data, error } = await base.from("profil").select("cle,valeur");
  profil = error ? {} : Object.fromEntries(data.map((l) => [l.cle, l.valeur]));
  afficherApropos();
  afficherInstagram();
}

function afficherApropos() {
  if (PHOTO) $("#avatar").outerHTML = `<img class="avatar" id="avatar" src="${PHOTO}" alt="${echapper(t("apropos.photo-alt"))}">`;
  const p = profil.presentation || {};
  const texte = (langue === "en" && p.en) || p.fr || t("apropos.defaut");
  $("#apropos-contenu").innerHTML = texte.split(/\n\s*\n/).map((par) => par.trim()).filter(Boolean)
    .map((par) => `<p>${echapper(par).replace(/\n/g, "<br>")}</p>`).join("");
}

$("#btn-modifier-apropos").addEventListener("click", () => {
  const f = $("#apropos-formulaire");
  const p = profil.presentation || {};
  f.elements.fr.value = p.fr || TEXTES.fr["apropos.defaut"];
  f.elements.en.value = p.en || (p.fr ? "" : TEXTES.en["apropos.defaut"]);
  $("#apropos-dialogue").showModal();
});

async function enregistrerProfil(cle, valeur) {
  const { data, error } = await base.from("profil")
    .upsert({ cle, valeur, modifie_le: new Date().toISOString() }).select();
  if (error || !data || !data.length) { echecEnregistrement(error); return false; }
  profil[cle] = data[0].valeur;
  return true;
}

$("#apropos-formulaire").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const ok = await enregistrerProfil("presentation", { fr: f.elements.fr.value.trim(), en: f.elements.en.value.trim() });
  if (!ok) return;
  $("#apropos-dialogue").close();
  afficherApropos();
  afficherMessage("Présentation enregistrée.", "succes");
});

// Lien d'une publication Instagram -> adresse propre (sans les paramètres de suivi), ou null.
function lienInstagram(texte) {
  const m = texte.trim().match(/^https?:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(p|reel|tv)\/([\w-]+)/i);
  return m ? `https://www.instagram.com/${m[1].toLowerCase()}/${m[2]}/` : null;
}

let instagramAffiche = null; // liste actuellement affichée (évite de recharger les publications pour rien)
function afficherInstagram() {
  const liens = Array.isArray(profil.instagram) ? profil.instagram : [];
  $("#section-instagram").hidden = !liens.length && !estAdmin;
  document.querySelector('.nav-sections a[href="#section-instagram"]').hidden = $("#section-instagram").hidden;
  const cle = liens.join(" ") + "|" + estAdmin;
  if (cle === instagramAffiche) return;
  instagramAffiche = cle;
  const grille = $("#instagram-grille");
  if (!liens.length) {
    grille.innerHTML = `<p class="vide-texte">${echapper(t("instagram.aucune"))}</p>`;
    return;
  }
  // Intégration officielle d'Instagram : chaque lien devient la publication (photo, légende, lien vers le compte).
  // La dernière publication ajoutée (en bas de la liste) s'affiche en premier.
  grille.innerHTML = [...liens].reverse().map((lien) => `<blockquote class="instagram-media" data-instgrm-permalink="${echapper(lien)}" data-instgrm-version="14">
      <a href="${echapper(lien)}" target="_blank" rel="noopener">${echapper(t("instagram.voir"))}</a></blockquote>`).join("");
  if (window.instgrm) window.instgrm.Embeds.process();
  else if (!document.querySelector("script[src*='instagram.com/embed.js']")) {
    document.body.append(Object.assign(document.createElement("script"), { src: "https://www.instagram.com/embed.js", async: true }));
  }
}

$("#btn-gerer-instagram").addEventListener("click", () => {
  $("#instagram-formulaire").elements.liens.value = (profil.instagram || []).join("\n");
  $("#instagram-erreur").hidden = true;
  $("#instagram-dialogue").showModal();
});

$("#instagram-formulaire").addEventListener("submit", async (e) => {
  e.preventDefault();
  const lignes = e.target.elements.liens.value.split(/\s+/).filter(Boolean);
  const invalides = lignes.filter((l) => !lienInstagram(l));
  if (invalides.length) {
    $("#instagram-erreur").textContent = `Ce lien n'est pas une publication Instagram : ${invalides[0]}`;
    $("#instagram-erreur").hidden = false;
    return;
  }
  const liens = [...new Set(lignes.map(lienInstagram))];
  if (!(await enregistrerProfil("instagram", liens))) return;
  $("#instagram-dialogue").close();
  afficherInstagram();
  afficherMessage("Publications Instagram enregistrées.", "succes");
});

// ---------- Prochaines compétitions ----------

let calendrier = [];
let calendrierDisponible = true;
let idCalendrierEnCours = null;

async function chargerCalendrier() {
  const { data, error } = await base.from("calendrier").select("*").order("date_debut");
  calendrierDisponible = !error;
  calendrier = error ? [] : data;
  afficherCalendrier();
}

const aujourdhuiIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dateLocale = (iso) => new Date(iso + "T12:00:00");

function periodeTexte(debut, fin) {
  const format = new Intl.DateTimeFormat(langue === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  if (!fin || fin === debut) return format.format(dateLocale(debut));
  return format.formatRange ? format.formatRange(dateLocale(debut), dateLocale(fin))
    : `${format.format(dateLocale(debut))} – ${format.format(dateLocale(fin))}`;
}

function delaiTexte(c, aujourdhui) {
  const fin = c.date_fin || c.date_debut;
  if (fin < aujourdhui) return t("calendrier.passee");
  if (c.date_debut <= aujourdhui) return t(c.date_debut === fin ? "calendrier.aujourdhui" : "calendrier.en-cours");
  const jours = Math.round((dateLocale(c.date_debut) - dateLocale(aujourdhui)) / 864e5);
  return jours === 1 ? t("calendrier.demain") : t("calendrier.dans", { n: jours });
}

const MOTS_INTERNATIONAL = /wsps|world|monde|europ|grand ?prix|paralymp|international/i;
const estInternationaleCalendrier = (c) => MOTS_INTERNATIONAL.test(`${c.competition} ${codeCompetition(c.competition)} ${c.note || ""}`);

function afficherCalendrier() {
  const section = $("#section-calendrier");
  const aujourdhui = aujourdhuiIso();
  // Bannière : la prochaine compétition internationale (WSPS, Coupe/Championnat du monde ou d'Europe, Grand Prix…).
  const prochaine = calendrier.find((c) => (c.date_fin || c.date_debut) >= aujourdhui && estInternationaleCalendrier(c));
  const lienProchaine = $("#hero-prochaine");
  lienProchaine.hidden = !prochaine;
  if (prochaine) {
    lienProchaine.innerHTML = `<span class="hp-libelle">${echapper(t("hero.prochaine"))}</span>
      <strong>${echapper(nomCompetition(prochaine.competition))}</strong>
      <span>${echapper([prochaine.lieu, periodeTexte(prochaine.date_debut, prochaine.date_fin)].filter(Boolean).join(" · "))}</span>
      <span class="hp-delai">${echapper(delaiTexte(prochaine, aujourdhui))}</span>`;
  }
  // Les visiteurs ne voient que les compétitions à venir (ou en cours) ; l'administrateur voit aussi les passées.
  const liste = calendrier.filter((c) => estAdmin || (c.date_fin || c.date_debut) >= aujourdhui);
  section.hidden = !estAdmin && !liste.length;
  document.querySelector(".duo").classList.toggle("sans-calendrier", section.hidden);
  if (!calendrierDisponible) {
    $("#calendrier-liste").innerHTML = `<li class="vide-texte">${echapper(MESSAGE_SCRIPT)}</li>`;
    return;
  }
  if (!liste.length) {
    $("#calendrier-liste").innerHTML = `<li class="vide-texte">${echapper(t("calendrier.vide"))}</li>`;
    return;
  }
  const jourMois = new Intl.DateTimeFormat(langue === "fr" ? "fr-FR" : "en-GB", { month: "short" });
  $("#calendrier-liste").innerHTML = liste.map((c) => {
    const d = dateLocale(c.date_debut);
    const passee = (c.date_fin || c.date_debut) < aujourdhui;
    const details = [c.lieu, c.epreuves].filter(Boolean).map(echapper).join(" · ");
    return `<li class="${passee ? "passee" : ""}">
      <span class="calendrier-date" aria-hidden="true"><strong>${d.getDate()}</strong>${echapper(jourMois.format(d).replace(".", ""))}</span>
      <span class="calendrier-texte">
        <strong>${echapper(nomCompetition(c.competition))}</strong>
        <span>${echapper(periodeTexte(c.date_debut, c.date_fin))} <span class="calendrier-delai">${echapper(delaiTexte(c, aujourdhui))}</span></span>
        ${details ? `<span>${details}</span>` : ""}
        ${c.note ? `<span class="calendrier-note">${echapper(c.note)}</span>` : ""}
      </span>
      <span class="actions admin-seulement">
        ${c.date_debut <= aujourdhui ? `<button data-resultat-calendrier="${c.id}" class="bouton-resultat" title="Ajouter le résultat de cette compétition" aria-label="Ajouter le résultat de cette compétition">+<span class="texte-large"> Résultat</span></button>` : ""}
        <button data-modifier-calendrier="${c.id}" aria-label="Modifier" title="Modifier">✎</button>
        <button data-supprimer-calendrier="${c.id}" class="danger" aria-label="Supprimer" title="Supprimer">✕</button>
      </span>
    </li>`;
  }).join("");
}

function ouvrirCalendrier(c) {
  const f = $("#calendrier-formulaire");
  f.reset();
  idCalendrierEnCours = c ? c.id : null;
  $("#calendrier-formulaire-titre").textContent = c ? "Modifier la compétition" : "Ajouter une compétition";
  if (c) for (const champ of ["competition", "lieu", "date_debut", "date_fin", "epreuves", "note"]) f.elements[champ].value = c[champ] ?? "";
  $("#calendrier-dialogue").showModal();
}

$("#btn-ajouter-calendrier").addEventListener("click", () => ouvrirCalendrier(null));

$("#calendrier-liste").addEventListener("click", async (e) => {
  const bouton = e.target.closest("button");
  if (!bouton) return;
  if (bouton.dataset.resultatCalendrier) {
    ajouterResultatDepuisCalendrier(calendrier.find((c) => c.id === Number(bouton.dataset.resultatCalendrier)));
  } else if (bouton.dataset.modifierCalendrier) {
    ouvrirCalendrier(calendrier.find((c) => c.id === Number(bouton.dataset.modifierCalendrier)));
  } else if (bouton.dataset.supprimerCalendrier) {
    const id = Number(bouton.dataset.supprimerCalendrier);
    const c = calendrier.find((x) => x.id === id);
    if (!confirm(`Supprimer cette compétition du calendrier ?\n\n${c.competition} · ${formatDate(c.date_debut)}`)) return;
    const { data, error } = await base.from("calendrier").delete().eq("id", id).select();
    if (error || !data || !data.length) { echecEnregistrement(error); return; }
    calendrier = calendrier.filter((x) => x.id !== id);
    afficherCalendrier();
    afficherMessage("Compétition supprimée du calendrier.", "succes");
  }
});

// Compétition du calendrier (texte libre) -> code utilisé dans les résultats (CdF, WSPS WC…) quand on le reconnaît.
function codeCompetition(texte) {
  const cherche = normaliser(texte).trim();
  const codes = new Set([...resultats.map((r) => r.competition),
    ...Object.keys(TEXTES.fr).filter((k) => k.startsWith("competition.")).map((k) => k.slice(12))]);
  for (const code of codes) {
    if (!code) continue;
    if ([code, TEXTES.fr["competition." + code], TEXTES.en["competition." + code]].some((n) => n && normaliser(n) === cherche)) return code;
  }
  return texte;
}

function ajouterResultatDepuisCalendrier(c) {
  const epreuves = EPREUVES.filter((ep) => (c.epreuves || "").toUpperCase().includes(ep));
  const dernier = [...resultats].sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  ouvrirFormulaire({
    section: "Compétition", titre: "Individuel", competition: codeCompetition(c.competition), date: c.date_debut,
    saison: saisonDe(c.date_debut), lieu: c.lieu || "", categorie: (dernier && dernier.categorie) || "",
    ...(epreuves.length === 1 ? { epreuve: epreuves[0] } : {}),
  }, "prerempli");
}

$("#calendrier-formulaire").addEventListener("submit", async (e) => {
  e.preventDefault();
  const el = e.target.elements;
  const donnees = {
    competition: el.competition.value.trim(), lieu: el.lieu.value.trim(), epreuves: el.epreuves.value.trim(),
    note: el.note.value.trim(), date_debut: el.date_debut.value, date_fin: el.date_fin.value || null,
    modifie_le: new Date().toISOString(),
  };
  if (donnees.date_fin && donnees.date_fin < donnees.date_debut) [donnees.date_debut, donnees.date_fin] = [donnees.date_fin, donnees.date_debut];
  const requete = idCalendrierEnCours == null
    ? base.from("calendrier").insert(donnees).select()
    : base.from("calendrier").update(donnees).eq("id", idCalendrierEnCours).select();
  const { data, error } = await requete;
  if (error || !data || !data.length) { echecEnregistrement(error); return; }
  const ajout = idCalendrierEnCours == null;
  if (ajout) calendrier.push(data[0]);
  else calendrier[calendrier.findIndex((c) => c.id === idCalendrierEnCours)] = data[0];
  calendrier.sort((a, b) => a.date_debut.localeCompare(b.date_debut));
  $("#calendrier-dialogue").close();
  afficherCalendrier();
  afficherMessage(ajout ? "Compétition ajoutée au calendrier." : "Compétition modifiée.", "succes");
});

// ---------- Partager le site ----------

const ADRESSE_SITE = "https://maxdup37.github.io/resultats-sportifs/";

$("#btn-partager").addEventListener("click", () => {
  $("#btn-partage-envoyer").hidden = !navigator.share;
  $("#btn-partage-copier").textContent = t("partage.copier");
  $("#partage-dialogue").showModal();
});
$("#btn-partage-fermer").addEventListener("click", () => $("#partage-dialogue").close());
$("#btn-partage-envoyer").addEventListener("click", () => {
  navigator.share({ title: t("page.titre"), text: t("partage.message"), url: ADRESSE_SITE }).catch(() => { /* annulé */ });
});
$("#btn-partage-copier").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(ADRESSE_SITE);
  } catch (e) {
    // Ancien navigateur : on sélectionne le lien pour une copie manuelle.
    getSelection().selectAllChildren($("#partage-lien"));
    return;
  }
  $("#btn-partage-copier").textContent = t("partage.copie");
});

// ---------- Contact ----------
// Adresse assemblée ici (et non écrite telle quelle dans la page) pour limiter les robots qui collectent les e-mails.
const MAIL_CONTACT = ["maxence-h.dupont", "wanadoo.fr"].join("@");
document.querySelectorAll(".lien-mail").forEach((a) => { a.href = "mailto:" + MAIL_CONTACT; });
document.querySelectorAll(".adresse-mail").forEach((n) => { n.textContent = MAIL_CONTACT; });

// ---------- Langue ----------

function afficherBoutonLangue() {
  $("#btn-langue").lang = langue === "fr" ? "en" : "fr";
}
$("#btn-langue").addEventListener("click", () => changerLangue(langue === "fr" ? "en" : "fr"));
document.addEventListener("langue", () => {
  afficherBoutonLangue();
  appliquerTheme(document.documentElement.dataset.theme, false);
  afficherCompte();
  if (chargementFait && resultats.length) rafraichir();
  afficherApropos();
  afficherCalendrier();
});
afficherBoutonLangue();
afficherApropos();
chargerProfil();
chargerCalendrier();

// ---------- Pages : Accueil, Palmarès, Progression, Résultats, Instagram ----------
// Chaque page a son adresse (…/#palmares) : on peut la partager ou revenir en arrière.

function afficherPage() {
  const cible = (location.hash && document.getElementById(location.hash.slice(1))) || $("#accueil");
  const page = cible.closest("[data-page]") || $("#accueil");
  const nom = page.dataset.page;
  const changement = document.body.dataset.ecran !== nom;
  document.body.dataset.ecran = nom;
  document.querySelectorAll("[data-page]").forEach((p) => p.classList.toggle("page-active", p === page));
  document.querySelectorAll(".nav-sections a:not(.nav-nom)").forEach((a) => {
    const lien = document.getElementById(a.getAttribute("href").slice(1));
    const actif = lien && (lien.closest("[data-page]") || lien) === page;
    if (actif) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  if (cible !== page) cible.scrollIntoView();
  else if (changement) window.scrollTo(0, 0);
}
window.addEventListener("hashchange", afficherPage);
afficherPage();

// Formulaire : la saison se remplit toute seule quand on choisit la date.
formulaire.elements.date.addEventListener("input", (e) => {
  if (e.target.value) formulaire.elements.saison.value = saisonDe(e.target.value);
});

// Liste des saisons du formulaire : de la plus ancienne des résultats jusqu'à 8 saisons après la saison en cours.
function remplirSaisonsFormulaire(aGarder) {
  const anneeDe = (s) => Number(String(s).slice(0, 4));
  const enCours = anneeDe(saisonDe(aujourdhuiIso()));
  const debut = Math.min(enCours, ...resultats.map((r) => anneeDe(r.saison)).filter((a) => a > 1990));
  const saisons = [];
  for (let a = enCours + 8; a >= debut; a--) saisons.push(`${a}-${String(a + 1).slice(2)}`);
  if (aGarder && !saisons.includes(aGarder)) saisons.push(aGarder);
  formulaire.elements.saison.replaceChildren(new Option("—", ""), ...saisons.map((s) => new Option(s, s)));
  formulaire.elements.saison.value = aGarder || "";
}
