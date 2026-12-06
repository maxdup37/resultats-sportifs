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
- **Tableau des résultats** : 122 résultats importés depuis le fichier Excel (compétitions de 2014 à 2026, évaluations et stages).
- **Barre de recherche** : lieu, compétition, saison, observation, score… Elle ne tient pas compte des accents ni des majuscules et surligne les termes trouvés.
- **Filtres** par épreuve (R4, R5, R9) et par type (compétitions ou autres résultats).
- **Tri** en cliquant sur les en-têtes de colonnes.
- **Ajouter, modifier, supprimer** un résultat avec un formulaire. Le score total se calcule à partir des 6 séries.
- **Résumé** : médailles nationales (CdF) et internationales (WSPS), record par épreuve en compétition.
- **Export** en JSON ou en CSV (ouvrable dans Excel), **import** d'un export JSON.

## Où sont enregistrées les modifications ?

Le site est statique, sans serveur. Les ajouts, modifications et suppressions sont enregistrés **dans le navigateur** (localStorage) :
ils restent après fermeture de la page, mais uniquement sur cet appareil et ce navigateur.
Pour les sauvegarder ou les transférer, utilisez **Exporter (JSON)**, puis **Importer (JSON)** sur l'autre appareil.

## Utilisation

Ouvrir `index.html` dans un navigateur. Pas d'installation nécessaire.

## Fichiers

- `index.html`, `style.css`, `app.js` : le site.
- `graphique.js` : le graphique d'évolution (SVG, sans bibliothèque externe).
- `donnees/resultats.js` : les données d'origine, extraites de « DUPONT Maxence - Résultats paratir sportif v8.xlsx ».

## Auteur

Maxence Dupont
