// Gestion des résultats para-tir : ajout, modification, suppression, recherche.
// Les données sont stockées en ligne dans Supabase : tout le monde peut les voir,
// seul l'administrateur connecté peut les modifier.

const EPREUVES = ["R4", "R5", "R9"];
const base = window.supabase.createClient(window.CONFIG_SUPABASE.url, window.CONFIG_SUPABASE.cle);

let resultats = [];
let estAdmin = false;
let idEnCours = null; // null = ajout, sinon id du résultat modifié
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
  $("#compteur").textContent = "Chargement des résultats…";
  const { data, error } = await base.from("resultats").select(estAdmin ? "*" : COLONNES_PUBLIQUES)
    .order("date", { ascending: false, nullsFirst: false });
  if (error) {
    afficherMessage(`Impossible de charger les résultats. Vérifiez votre connexion internet et rechargez la page. (Détail : ${error.message || error.code || "inconnu"})`, "erreur");
    $("#compteur").textContent = "";
    return;
  }
  resultats = data.map(normaliserLigne);
  rafraichir();
}

// La base renvoie null pour une date vide ; le reste du code attend des textes.
function normaliserLigne(r) {
  return { ...r, date: r.date ?? "", series: r.series ?? [] };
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
const formatScore = (n) => (n == null ? "" : Number(n).toFixed(1).replace(".", ","));
const classementFinal = (r) => r.clt_final ?? (r.finale === "O" ? null : r.clt_match);

// ---------- Affichage ----------

// Les 6 séries d'un match, en grille 3 × 2 ; la meilleure est mise en avant.
function seriesHtml(series) {
  const valeurs = (series || []).map((v) => (v == null ? null : Number(v)));
  if (!valeurs.some((v) => v != null)) return "";
  const max = Math.max(...valeurs.filter((v) => v != null));
  return `<span class="series" aria-label="Séries : ${valeurs.map((v) => (v == null ? "vide" : formatScore(v))).join(", ")}">${
    valeurs.map((v) => (v == null ? '<span class="vide-serie">–</span>'
      : `<span${v === max ? ' class="max"' : ""}>${formatScore(v)}</span>`)).join("")}</span>`;
}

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
    corpsTableau.innerHTML = `<tr><td colspan="13" class="vide">Aucun résultat ne correspond à la recherche.</td></tr>`;
    return;
  }
  const s = (t) => surligner(t, termes);
  corpsTableau.innerHTML = liste.map((r) => {
    const clt = (v) => (v == null ? "" : `<span class="medaille ${v <= 3 ? "medaille-" + v : ""}">${v}</span>`);
    return `<tr>
      <td class="c-date" data-l="Date">${s(formatDate(r.date))}</td>
      <td class="c-saison" data-l="Saison">${s(r.saison)}</td>
      <td class="c-epreuve" data-l="Épreuve">${r.epreuve ? `<span class="badge">${s(r.epreuve)}</span>` : ""}</td>
      <td class="c-competition">${s(r.competition)}</td>
      <td class="c-lieu" data-l="Lieu">${s(r.lieu)}</td>
      <td class="c-type" data-l="Type">${s(r.titre === "Equipe" ? "Équipe" : r.titre)}</td>
      <td class="num" data-l="Score">${s(formatScore(r.score))}</td>
      <td class="c-series" data-l="Séries">${seriesHtml(r.series)}</td>
      <td class="num" data-l="Résultat match">${clt(r.clt_match)}</td>
      <td class="num" data-l="Résultat finale">${clt(r.clt_final)}</td>
      <td class="num" data-l="Score finale">${s(formatScore(r.score_finale))}</td>
      <td class="observation admin-seulement" data-l="Observation">${s(r.observation)}</td>
      <td class="admin-seulement c-actions"><div class="actions">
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

// ---------- Palmarès ----------

const NOMS_COMPETITIONS = {
  "CdF": "Championnat de France",
  "WSPS WC": "Coupe du monde WSPS",
  "WSPS WCS": "Championnat du monde WSPS",
  "WSPS ECS": "Championnat d'Europe WSPS",
  "WSPS Grand prix": "Grand Prix WSPS",
};
const MEDAILLES = { 1: "Or", 2: "Argent", 3: "Bronze" };

function afficherPalmares() {
  const medailles = resultats
    .filter((r) => estMedaillable(r) && [1, 2, 3].includes(classementFinal(r)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const item = (r) => {
    const place = classementFinal(r);
    const details = [r.epreuve, r.titre === "Equipe" ? "Équipe" : "Individuel", r.lieu, formatDate(r.date)].filter(Boolean);
    return `<li>
      <span class="medaille-pastille medaille-fond-${place}" aria-label="Médaille d'${MEDAILLES[place].toLowerCase()}">${place}</span>
      <span class="palmares-texte">
        <strong>${echapper(NOMS_COMPETITIONS[r.competition] || r.competition)}</strong>
        <span>${MEDAILLES[place]} · ${details.map(echapper).join(" · ")}</span>
      </span>
    </li>`;
  };
  for (const [id, filtre] of [["#palmares-int", estInternational], ["#palmares-nat", (r) => !estInternational(r)]]) {
    const liste = medailles.filter(filtre);
    $(id).innerHTML = liste.length ? liste.map(item).join("") : `<li class="vide">Aucune médaille pour l'instant.</li>`;
  }
}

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
  afficherPalmares();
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

formulaire.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!formulaire.reportValidity()) return;
  const donnees = { ...lireFormulaire(), modifie_le: new Date().toISOString() };
  donnees.date = donnees.date || null;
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
  if (bouton.dataset.modifier) {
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

["#recherche", "#filtre-epreuve", "#filtre-section"].forEach((sel) => $(sel).addEventListener("input", afficherTableau));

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

// ---------- Affichage sur téléphone : fiches ou tableau ----------

function appliquerVueResultats(vue, enregistrer) {
  document.body.classList.toggle("vue-fiches", vue === "fiches");
  document.querySelector(`[name=vue-resultats][value=${vue}]`).checked = true;
  if (enregistrer) { try { localStorage.setItem("vue-resultats", vue); } catch (e) { /* navigation privée */ } }
}
document.querySelectorAll("[name=vue-resultats]").forEach((radio) =>
  radio.addEventListener("change", (e) => appliquerVueResultats(e.target.value, true)));
{
  let vue = "fiches";
  try { vue = localStorage.getItem("vue-resultats") === "tableau" ? "tableau" : "fiches"; } catch (e) { /* ignoré */ }
  appliquerVueResultats(vue, false);
}

// ---------- Mode clair / sombre ----------

const ICONES_THEME = {
  // Lune : proposée en mode clair pour passer en sombre ; soleil : l'inverse.
  dark: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  light: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
};

function appliquerTheme(theme, enregistrer) {
  document.documentElement.dataset.theme = theme;
  $("#icone-theme").innerHTML = ICONES_THEME[theme];
  $("#texte-theme").textContent = theme === "dark" ? "Mode clair" : "Mode sombre";
  $("#btn-theme").setAttribute("aria-label", theme === "dark" ? "Passer en mode clair" : "Passer en mode sombre");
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
  $("#compte-etat").textContent = session ? (estAdmin ? "Connecté · modification activée" : "Connecté · lecture seule") : "";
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
