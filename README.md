# Résultats para-tir — Maxence Dupont

Site web de suivi des résultats sportifs de **Maxence Dupont**, tireur para-tir en catégorie SH2.

| Épreuve | Description |
|---|---|
| R4 | 10 m carabine à air, debout, mixte SH2 |
| R5 | 10 m carabine à air, couché, mixte SH2 |
| R9 | 50 m carabine, couché, mixte SH2 |

![Aperçu du site](apercu.png)

![Graphique d'évolution](apercu-graphique.png)

## Fonctionnalités

- **Graphique de l'évolution des scores** par épreuve (R4, R5, R9), en moyenne par saison ou match par match.
  Survolez le graphique (ou utilisez les flèches du clavier) pour lire les valeurs ; cochez/décochez les épreuves,
  et incluez si besoin les évaluations et stages. Il se met à jour à chaque ajout ou modification.
- **Tableau des résultats** : résultats repris du fichier Excel (compétitions depuis 2014, évaluations), stockés en ligne. Affichage en tableau ou en fiches, au choix.
- **Par épreuve** (page Progression) : record, moyenne de la dernière saison comparée à la précédente, meilleur classement, nombre de matchs.
- **Historique des records** : chaque record personnel battu, avec la date et le gain.
- **Alerte doublon** : le site prévient avant d'enregistrer un résultat qui semble déjà exister.
- **Barre de recherche** : lieu, compétition, saison, observation, score… Elle ne tient pas compte des accents ni des majuscules et surligne les termes trouvés.
- **Filtres** par épreuve (R4, R5, R9), par saison et par type (compétitions ou évaluations).
- **Tri** en cliquant sur les en-têtes de colonnes.
- **Ajouter, modifier, supprimer** un résultat (réservé à l'administrateur connecté). Le score total se calcule à partir des 6 séries.
- **Bannière** : photo, chiffres clés (médailles, records R4/R5/R9) et prochaine compétition ; menu des sections toujours visible.
- **Palmarès** : podiums au Championnat de France et en compétition internationale WSPS.
- **Présentation** (« À propos ») et **publications Instagram** choisies, modifiables une fois connecté.
- **Prochaines compétitions** : calendrier modifiable une fois connecté, avec le nombre de jours restants ; bouton « + Résultat » sur une compétition commencée ou passée pour saisir le résultat déjà prérempli.
- **Contact** : bouton e-mail sur l'accueil et en bas de page.
- **CV sportif** (`cv.html`, réservé à l'administrateur connecté) : feuille A4 remplie avec les données en ligne sur une page (chiffres clés, records, progression, prochaines compétitions, palmarès), bouton « Imprimer / Enregistrer en PDF ».
- **Partager** : envoi du lien, copie, et QR code (`qr-code.svg`, `qr-code.png` à imprimer).
- **Français / English** : bouton de langue ; la langue du téléphone est choisie par défaut (`?lang=en` force l'anglais).
- **Mode clair / sombre**.
- **Export** en CSV (ouvrable dans Excel).

## Données et connexion

Les résultats sont stockés dans une base **Supabase** :

- **tout le monde** peut consulter le site ;
- seul **l'administrateur** peut ajouter, modifier ou supprimer, après s'être connecté (icône de profil en haut à droite) ;
- chaque modification est visible immédiatement sur tous les appareils.

La protection est assurée par les règles d'accès de la base (`supabase/schema.sql`), pas par la page :
les clés présentes dans `config.js` sont publiques par nature et ne permettent que la lecture.
Les inscriptions sont fermées dans Supabase ; le mot de passe se change dans
Supabase → Authentication → Users.

## Utilisation

Site en ligne : https://maxdup37.github.io/resultats-sportifs/ (publié par GitHub Pages depuis la branche `main`).

## Fichiers

- `index.html`, `style.css`, `app.js` : le site.
- `graphique.js` : le graphique d'évolution (SVG, sans bibliothèque externe).
- `i18n.js` : textes en français et en anglais.
- `config.js` : adresse et clé publique de la base Supabase.
- `supabase/schema.sql` : structure complète de la base et règles d'accès.
- `supabase/ajout-presentation-calendrier.sql` : ajout des tables de la présentation et du calendrier (à lancer une fois si la base a été créée avant).
- `.github/workflows/garder-base-active.yml` : lit la base deux fois par semaine pour éviter sa mise en pause (offre gratuite Supabase).

## Auteur

Maxence Dupont

## Mise à jour du site

Après une modification de `style.css` ou d'un fichier `.js`, changer le numéro `?v=…` dans `index.html`
pour que les navigateurs chargent la nouvelle version tout de suite.

## Documentation

Spécifications fonctionnelles, architecture technique, données, exploitation : [docs/documentation.md](docs/documentation.md) (version PDF : [docs/documentation.pdf](docs/documentation.pdf)).
