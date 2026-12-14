// CV sportif : une feuille A4 imprimable, remplie avec les données en ligne (Supabase).
// Toujours en français ; les règles (médailles, records, saisons) sont celles du site.

langue = "fr"; // i18n.js choisit la langue de l'appareil : le CV reste en français.
document.title = "CV sportif — Maxence Dupont";

const base = window.supabase.createClient(window.CONFIG_SUPABASE.url, window.CONFIG_SUPABASE.cle);
const EPREUVES = ["R4", "R5", "R9"];
const $ = (sel) => document.querySelector(sel);

const echapper = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const formatDate = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
const score = (n) => (n == null ? "" : nombreTexte(n));
const NOMS_NATIONAUX = { "CDép": "Championnat départemental", "CRég": "Championnat régional" };
const nomCompetition = (code) => TEXTES.fr["competition." + code] || NOMS_NATIONAUX[code] || code;
const annee = (r) => (r.date ? r.date.slice(0, 4) : "");
const place = (n) => (n === 1 ? "1er" : `${n}e`);
function saisonDe(iso) {
  const [a, m] = iso.split("-").map(Number);
  const debut = m >= 9 ? a : a - 1;
  return `${debut}-${String(debut + 1).slice(2)}`;
}

// Mêmes règles que le site : médailles au CdF et en WSPS ; classement final = finale s'il y en a une, sinon le match.
const classementFinal = (r) => r.clt_final ?? (r.finale === "O" ? null : r.clt_match);
const estInternational = (r) => r.competition.startsWith("WSPS");
const estMedaillable = (r) => r.section === "Compétition" && (r.competition === "CdF" || estInternational(r));
const MEDAILLE = { 1: "Or", 2: "Argent", 3: "Bronze" };

// Contact : adresse assemblée ici, comme sur le site, pour gêner les robots.
const MAIL_CONTACT = ["maxence-h.dupont", "wanadoo.fr"].join("@");
document.querySelectorAll(".lien-mail").forEach((a) => { a.href = "mailto:" + MAIL_CONTACT; });
document.querySelectorAll(".adresse-mail").forEach((n) => { n.textContent = MAIL_CONTACT; });

$("#btn-imprimer").addEventListener("click", () => window.print());

async function charger() {
  const colonnes = "id,section,categorie,saison,epreuve,competition,date,lieu,titre,clt_match,finale,clt_final,series,score,score_finale";
  const [res, prof, cal] = await Promise.all([
    base.from("resultats").select(colonnes).order("date", { ascending: false, nullsFirst: false }),
    base.from("profil").select("cle,valeur"),
    base.from("calendrier").select("*").order("date_debut"),
  ]);
  if (res.error) {
    $("#etat").textContent = "Impossible de charger les résultats. Vérifiez la connexion et rechargez la page.";
    return;
  }
  const resultats = res.data.map((r) => ({ ...r, date: r.date ?? "", saison: r.date ? saisonDe(r.date) : r.saison }));
  const profil = prof.error ? {} : Object.fromEntries(prof.data.map((l) => [l.cle, l.valeur]));
  remplir(resultats, profil, cal.error ? [] : cal.data);
  $("#cv").removeAttribute("aria-busy");
  $("#etat").textContent = `${resultats.length} résultats chargés.`;
  $("#btn-imprimer").disabled = false;
}

function remplir(resultats, profil, calendrier) {
  const competitions = resultats.filter((r) => r.section === "Compétition");
  const individuels = (ep) => competitions.filter((r) => r.titre === "Individuel" && r.score != null && r.epreuve === ep);
  const medailles = competitions.filter((r) => estMedaillable(r) && [1, 2, 3].includes(classementFinal(r)))
    .sort((a, b) => b.date.localeCompare(a.date));
  const compte = (liste) => [1, 2, 3].map((p) => liste.filter((r) => classementFinal(r) === p).length);

  // Chiffres clés
  const [o, a, b] = compte(medailles);
  const intl = medailles.filter(estInternational);
  const premiere = competitions.map((r) => r.date).filter(Boolean).sort()[0];
  const records = EPREUVES.map((ep) => individuels(ep).reduce((m, r) => (!m || r.score > m.score ? r : m), null));
  const chiffres = [
    { v: o + a + b, l: "médailles", d: `${o} or · ${a} argent · ${b} bronze` },
    { v: intl.length, l: "podiums internationaux", d: "circuit WSPS" },
    ...EPREUVES.map((ep, i) => records[i] && { v: score(records[i].score), l: `record ${ep}`, d: `${nomCompetition(records[i].competition)} · ${annee(records[i])}` }).filter(Boolean),
    { v: competitions.length, l: "résultats en compétition", d: premiere ? `depuis ${premiere.slice(0, 4)}` : "" },
  ];
  $("#cv-chiffres").innerHTML = chiffres.map((c) => `<div class="cv-chiffre"><strong>${echapper(c.v)}</strong><span>${echapper(c.l)}</span><small>${echapper(c.d)}</small></div>`).join("");

  // Profil
  const texte = (profil.presentation && profil.presentation.fr) || TEXTES.fr["apropos.defaut"];
  $("#cv-profil").innerHTML = texte.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${echapper(p).replace(/\n/g, "<br>")}</p>`).join("");

  // Records
  $("#cv-records").innerHTML = `<thead><tr><th>Épreuve</th><th class="num">Score</th><th>Compétition</th><th>Date</th></tr></thead><tbody>${
    EPREUVES.map((ep, i) => records[i] ? `<tr><td><b class="ep">${ep}</b></td><td class="num"><b>${score(records[i].score)}</b></td><td>${echapper(nomCompetition(records[i].competition))}</td><td>${formatDate(records[i].date)}</td></tr>` : "").join("")}</tbody>`;

  // Progression : 5 dernières saisons jouées
  const saisons = [...new Set(EPREUVES.flatMap((ep) => individuels(ep).map((r) => r.saison)))].sort().slice(-5);
  const moyenne = (ep, s) => {
    const l = individuels(ep).filter((r) => r.saison === s);
    return l.length ? score(l.reduce((t, r) => t + r.score, 0) / l.length) : "–";
  };
  $("#cv-progression").innerHTML = `<thead><tr><th>Saison</th>${EPREUVES.map((ep) => `<th class="num">${ep}</th>`).join("")}</tr></thead><tbody>${
    saisons.slice().reverse().map((s) => `<tr><td>${s}</td>${EPREUVES.map((ep) => `<td class="num">${moyenne(ep, s)}</td>`).join("")}</tr>`).join("")}</tbody>`;

  // Palmarès
  const ligne = (r) => {
    const p = classementFinal(r);
    const type = r.titre === "Equipe" ? "par équipe" : "individuel";
    return `<li><span class="pastille p-${p}">${p}</span><span><b>${echapper(MEDAILLE[p])} · ${echapper(nomCompetition(r.competition))}</b>
      <small>${echapper([`${r.epreuve} ${type}`, r.lieu, annee(r)].filter(Boolean).join(" · "))}</small></span></li>`;
  };
  $("#cv-palmares-int").innerHTML = intl.map(ligne).join("") || "<li>Aucun podium pour l'instant.</li>";
  // National : tout est au Championnat de France (dit dans le titre), une ligne par podium.
  const ligneCourte = (r) => {
    const p = classementFinal(r);
    return `<li><span class="pastille p-${p}">${p}</span><span><b>${echapper(MEDAILLE[p])}</b> · ${echapper([`${r.epreuve} ${r.titre === "Equipe" ? "par équipe" : "individuel"}`, r.lieu, annee(r)].filter(Boolean).join(" · "))}</span></li>`;
  };
  $("#cv-palmares-nat").innerHTML = medailles.filter((r) => !estInternational(r)).map(ligneCourte).join("") || "<li>Aucun podium pour l'instant.</li>";

  // Résultats internationaux (matchs individuels)
  const internationaux = competitions.filter((r) => estInternational(r) && r.titre === "Individuel")
    .sort((a, b) => b.date.localeCompare(a.date));
  $("#cv-internationaux").innerHTML = `<thead><tr><th>Date</th><th>Compétition</th><th>Lieu</th><th>Épreuve</th><th class="num">Score</th><th class="num">Classement match</th><th class="num">Classement finale</th></tr></thead><tbody>${
    internationaux.map((r) => `<tr><td>${formatDate(r.date)}</td><td>${echapper(nomCompetition(r.competition))}</td><td>${echapper(r.lieu)}</td>
      <td><b class="ep">${echapper(r.epreuve)}</b></td><td class="num">${score(r.score)}</td>
      <td class="num">${r.clt_match ? place(r.clt_match) : ""}</td><td class="num">${r.clt_final ? `<b>${place(r.clt_final)}</b>` : ""}</td></tr>`).join("")}</tbody>`;

  // Prochaines compétitions
  const d = new Date();
  const aujourdhui = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const aVenir = calendrier.filter((c) => (c.date_fin || c.date_debut) >= aujourdhui).slice(0, 8);
  $("#cv-bloc-calendrier").hidden = !aVenir.length;
  $("#cv-calendrier").innerHTML = `<thead><tr><th>Dates</th><th>Compétition</th><th>Lieu</th><th>Épreuves</th></tr></thead><tbody>${
    aVenir.map((c) => `<tr><td>${formatDate(c.date_debut)}${c.date_fin && c.date_fin !== c.date_debut ? " – " + formatDate(c.date_fin) : ""}</td>
      <td>${echapper(nomCompetition(c.competition))}</td><td>${echapper(c.lieu)}</td><td>${echapper(c.epreuves)}</td></tr>`).join("")}</tbody>`;

  $("#cv-pied").textContent = `Données à jour au ${formatDate(aujourdhui)} · version en ligne toujours à jour : maxdup37.github.io/resultats-sportifs/cv.html`;
}

charger();
