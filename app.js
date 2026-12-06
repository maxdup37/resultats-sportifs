// Gestion des résultats para-tir : ajout, modification, suppression, recherche.
// Les données sont gardées dans le navigateur (localStorage).

const CLE_STOCKAGE = "resultats-paratir-v1";
const EPREUVES = ["R4", "R5", "R9"];

let resultats = charger();
let idEnCours = null; // null = ajout, sinon id du résultat modifié
let tri = { champ: "date", sens: -1 };

const $ = (sel) => document.querySelector(sel);
const corpsTableau = $("#tableau tbody");
const dialogue = $("#formulaire-dialogue");
const formulaire = $("#formulaire");

// ---------- Données ----------

function charger() {
  try {
    const brut = localStorage.getItem(CLE_STOCKAGE);
    if (brut) return JSON.parse(brut);
  } catch (e) { /* données illisibles : on repart des données d'origine */ }
  return structuredClone(window.RESULTATS_INITIAUX || []);
}

function sauvegarder() {
  localStorage.setItem(CLE_STOCKAGE, JSON.stringify(resultats));
}

function prochainId() {
  return resultats.reduce((max, r) => Math.max(max, r.id), 0) + 1;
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
const formatScore = (n) => (n == null ? "" : Number(n).toFixed(1).replace(".", ","));
const classementFinal = (r) => r.clt_final ?? (r.finale === "O" ? null : r.clt_match);

// ---------- Affichage ----------

function resultatsFiltres() {
  const termes = normaliser($("#recherche").value).split(/\s+/).filter(Boolean);
  const epreuve = $("#filtre-epreuve").value;
  const section = $("#filtre-section").value;
  const liste = resultats.filter((r) => {
    if (epreuve && r.epreuve !== epreuve) return false;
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
  $("#compteur").textContent = `${liste.length} résultat${liste.length > 1 ? "s" : ""} affiché${liste.length > 1 ? "s" : ""} sur ${resultats.length}`;
  if (!liste.length) {
    corpsTableau.innerHTML = `<tr><td colspan="11" class="vide">Aucun résultat ne correspond à la recherche.</td></tr>`;
    return;
  }
  const s = (t) => surligner(t, termes);
  corpsTableau.innerHTML = liste.map((r) => {
    const clt = (v) => (v == null ? "" : `<span class="medaille ${v <= 3 ? "medaille-" + v : ""}">${v}</span>`);
    return `<tr>
      <td>${s(formatDate(r.date))}</td>
      <td>${s(r.saison)}</td>
      <td>${r.epreuve ? `<span class="badge">${s(r.epreuve)}</span>` : ""}</td>
      <td>${s(r.competition)}</td>
      <td>${s(r.lieu)}</td>
      <td>${s(r.titre === "Equipe" ? "Équipe" : r.titre)}</td>
      <td class="num">${s(formatScore(r.score))}</td>
      <td class="num">${clt(r.clt_match)}</td>
      <td class="num">${clt(r.clt_final)}</td>
      <td class="observation">${s(r.observation)}</td>
      <td><div class="actions">
        <button data-modifier="${r.id}" aria-label="Modifier" title="Modifier">✎</button>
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

function afficherResume() {
  const competitions = resultats.filter((r) => r.section === "Compétition");
  const medailles = competitions.filter((r) => estMedaillable(r) && [1, 2, 3].includes(classementFinal(r)));
  const compte = (filtre) => [1, 2, 3].map((p) => medailles.filter((r) => filtre(r) && classementFinal(r) === p).length);
  const [or, argent, bronze] = compte(() => true);
  const [natO, natA, natB] = compte((r) => !estInternational(r));
  const [intO, intA, intB] = compte(estInternational);
  const cartes = [
    { libelle: "Résultats enregistrés", valeur: resultats.length, detail: `${competitions.length} en compétition` },
    { libelle: "Médailles", valeur: or + argent + bronze, detail: `${or} or · ${argent} argent · ${bronze} bronze` },
    { libelle: "Médailles nationales (CdF)", valeur: natO + natA + natB, detail: `${natO} or · ${natA} argent · ${natB} bronze` },
    { libelle: "Médailles internationales", valeur: intO + intA + intB, detail: `${intO} or · ${intA} argent · ${intB} bronze` },
  ];
  for (const ep of EPREUVES) {
    const meilleur = competitions.filter((r) => r.titre === "Individuel" && r.score != null && r.epreuve === ep)
      .sort((a, b) => b.score - a.score)[0];
    if (meilleur) cartes.push({
      libelle: `Record ${ep} en compétition`, valeur: formatScore(meilleur.score),
      detail: `${meilleur.competition} · ${meilleur.lieu}${meilleur.date ? " · " + formatDate(meilleur.date) : ""}`,
    });
  }
  $("#resume").innerHTML = cartes.map((c) => `<div class="carte">
      <div class="libelle">${echapper(c.libelle)}</div>
      <div class="valeur">${echapper(c.valeur)}</div>
      <div class="detail">${echapper(c.detail)}</div>
    </div>`).join("");

  const competitionsConnues = [...new Set(resultats.map((r) => r.competition).filter(Boolean))].sort();
  $("#liste-competitions").innerHTML = competitionsConnues.map((c) => `<option value="${echapper(c)}">`).join("");
}

function rafraichir() {
  afficherResume();
  afficherTableau();
  dessinerGraphique(resultats);
}

// ---------- Formulaire (ajouter / modifier) ----------

function ouvrirFormulaire(resultat) {
  formulaire.reset();
  idEnCours = resultat ? resultat.id : null;
  $("#formulaire-titre").textContent = resultat ? "Modifier le résultat" : "Ajouter un résultat";
  if (resultat) {
    const el = formulaire.elements;
    for (const champ of ["section", "categorie", "saison", "epreuve", "competition", "date", "lieu", "titre",
      "clt_match", "finale", "clt_final", "score_finale", "score", "observation"]) {
      el[champ].value = resultat[champ] ?? "";
    }
    (resultat.series || []).forEach((v, i) => { el["s" + (i + 1)].value = v ?? ""; });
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
    section: el.section.value, categorie: el.categorie.value, saison: el.saison.value.trim(),
    epreuve: el.epreuve.value, competition: el.competition.value.trim(), date: el.date.value,
    lieu: el.lieu.value.trim(), titre: el.titre.value,
    clt_match: nombre(el.clt_match.value), finale: el.finale.value, clt_final: nombre(el.clt_final.value),
    observation: el.observation.value.trim(), series, score, score_finale: nombre(el.score_finale.value),
  };
}

formulaire.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!formulaire.reportValidity()) return;
  const donnees = lireFormulaire();
  if (idEnCours == null) {
    resultats.push({ id: prochainId(), ...donnees });
  } else {
    const i = resultats.findIndex((r) => r.id === idEnCours);
    resultats[i] = { ...resultats[i], ...donnees };
  }
  sauvegarder();
  dialogue.close();
  rafraichir();
});

$("#btn-annuler").addEventListener("click", () => dialogue.close());
$("#btn-ajouter").addEventListener("click", () => ouvrirFormulaire(null));

// ---------- Tableau : modifier, supprimer, trier ----------

corpsTableau.addEventListener("click", (e) => {
  const bouton = e.target.closest("button");
  if (!bouton) return;
  if (bouton.dataset.modifier) {
    ouvrirFormulaire(resultats.find((r) => r.id === Number(bouton.dataset.modifier)));
  } else if (bouton.dataset.supprimer) {
    const r = resultats.find((x) => x.id === Number(bouton.dataset.supprimer));
    const description = [r.epreuve, r.competition, r.lieu, formatDate(r.date)].filter(Boolean).join(" · ");
    if (confirm(`Supprimer ce résultat ?\n\n${description}`)) {
      resultats = resultats.filter((x) => x.id !== r.id);
      sauvegarder();
      rafraichir();
    }
  }
});

document.querySelectorAll("th[data-tri]").forEach((th) => {
  th.addEventListener("click", () => {
    const champ = th.dataset.tri;
    tri = tri.champ === champ ? { champ, sens: -tri.sens } : { champ, sens: champ === "date" || champ === "score" ? -1 : 1 };
    afficherTableau();
  });
});

["#recherche", "#filtre-epreuve", "#filtre-section"].forEach((sel) => $(sel).addEventListener("input", afficherTableau));

// ---------- Export / import / réinitialisation ----------

function telecharger(nom, contenu, type) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nom });
  a.click();
  URL.revokeObjectURL(url);
}

$("#btn-exporter").addEventListener("click", () => {
  telecharger("resultats-paratir.json", JSON.stringify(resultats, null, 1), "application/json");
});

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

$("#fichier-import").addEventListener("change", async (e) => {
  const fichier = e.target.files[0];
  if (!fichier) return;
  try {
    const donnees = JSON.parse(await fichier.text());
    if (!Array.isArray(donnees)) throw new Error("format");
    if (confirm(`Remplacer les ${resultats.length} résultats actuels par les ${donnees.length} du fichier ?`)) {
      resultats = donnees.map((r, i) => ({ ...r, id: r.id ?? i + 1 }));
      sauvegarder();
      rafraichir();
    }
  } catch {
    alert("Ce fichier n'est pas un export valide de cette page.");
  }
  e.target.value = "";
});

$("#btn-reinitialiser").addEventListener("click", () => {
  if (confirm("Effacer toutes vos modifications et revenir aux données du fichier Excel d'origine ?")) {
    localStorage.removeItem(CLE_STOCKAGE);
    resultats = charger();
    rafraichir();
  }
});

rafraichir();
