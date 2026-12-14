# Documentation — Site Résultats para-tir de Maxence Dupont

Mise à jour : 14 décembre 2026

## Présentation

Le site présente les résultats, le palmarès et la progression de Maxence Dupont, tireur para-tir (carabine, catégorie SH2, épreuves R4, R5 et R9) depuis 2014. Il est en ligne à l'adresse [maxdup37.github.io/resultats-sportifs](https://maxdup37.github.io/resultats-sportifs/), en français et en anglais, sur ordinateur et sur téléphone.

Il vise trois publics : le grand public et les proches, les clubs et la fédération, les partenaires et les médias.

| Rôle | Qui | Ce qu'il peut faire |
| --- | --- | --- |
| Visiteur | Toute personne qui ouvre le site | Consulter les résultats, le palmarès, la progression, le calendrier, Instagram ; rechercher, filtrer, partager, exporter en CSV |
| Administrateur | Maxence, connecté avec son e-mail et son mot de passe | En plus : ajouter, modifier, dupliquer, supprimer des résultats ; voir les observations ; gérer la présentation, le calendrier et les publications Instagram |

Les observations (notes personnelles sur chaque match) ne sont jamais envoyées aux visiteurs : la base les refuse aux personnes non connectées.

## Spécifications fonctionnelles

Le site compte cinq pages reliées par un menu toujours visible, sous une bannière commune. Chaque page a sa propre adresse (`#accueil`, `#palmares`, `#progression`, `#resultats`, `#section-instagram`) : on peut la partager et revenir en arrière.

### Bannière et boutons communs

- **Bannière** : photo, nom, discipline, les trois épreuves, liens Instagram et fiche officielle FFTir.
- **Prochaine compétition internationale** : la prochaine compétition du calendrier reconnue comme internationale, avec le nombre de jours restants.
- **Chiffres clés** : médailles (or, argent, bronze), record R4, R5 et R9, nombre de résultats enregistrés.
- **Boutons en haut à droite** : langue FR/EN, partager (lien, QR code), mode clair/sombre, connexion/déconnexion.
- Sur les pages autres que l'accueil, la bannière devient un bandeau compact.

### Pages

| Page | Contenu | Réservé à l'administrateur |
| --- | --- | --- |
| Accueil | À propos ; prochaines compétitions ; 4 derniers podiums ; raccourcis vers les autres pages ; bloc Contact (e-mail) | Modifier la présentation (FR/EN) ; ajouter, modifier, supprimer une compétition du calendrier ; « + Résultat » sur une compétition commencée ou passée |
| Palmarès | Podiums en deux colonnes : International (WSPS) et National (Championnat de France), avec le nombre de médailles | — |
| Progression | Par épreuve : record, moyenne de la dernière saison comparée à la précédente, meilleur classement, nombre de matchs. Graphique des scores. Historique des records | — |
| Résultats | Liste de tous les résultats en tableau ou en fiches ; recherche ; filtres par épreuve, saison et type ; tri par colonne ; export CSV | Observations visibles ; ajouter, modifier ⧉ dupliquer, supprimer un résultat |
| Instagram | Publications choisies, intégrées depuis Instagram, la plus récente en premier | Choisir les publications (liens collés) |

### Graphique de progression

- Score total des matchs individuels, une courbe par épreuve, cochable dans la légende.
- Deux vues : **moyenne par saison** ou **chaque match**.
- Choix de la plage de saisons ; option « Inclure les évaluations ».
- **Courbe de tendance** (régression linéaire) avec la progression en points par saison.
- Une saison sans match est reliée en pointillés.
- Survol ou flèches du clavier : valeur exacte dans une infobulle.

### Saisie d'un résultat (administrateur)

- Champs : type (Compétition / Évaluation), catégorie, saison, épreuve, compétition (liste + bouton « + »), date, lieu, Individuel/Équipe, classement match, finale O/N, classement finale, score final, 6 séries, score total, observation.
- La saison se remplit seule à partir de la date ; le score total se calcule à partir des séries s'il est laissé vide.
- **Dupliquer** (⧉) : même match, Individuel ↔ Équipe inversé, classements et observation vidés.
- **Depuis le calendrier** : compétition, date, saison, lieu, Individuel, catégorie (et l'épreuve si une seule est prévue) déjà remplis.

### Règles métier

| Règle | Définition |
| --- | --- |
| Saison | De septembre à août, calculée depuis la date : un match du 15/09/2026 compte en 2026-27 |
| Médaille | Classement final 1, 2 ou 3, uniquement au Championnat de France (CdF) et en compétition WSPS. Classement final = classement en finale s'il y en a une, sinon classement du match |
| International | Compétition dont le code commence par « WSPS » |
| Record | Meilleur score d'un match individuel en compétition, par épreuve. Les évaluations ne comptent pas |
| Meilleur classement | Le meilleur en international s'il y en a, sinon toutes compétitions confondues |
| Doublon | Même date, même épreuve, même type, même score et même score final qu'un résultat existant : alerte, puis enregistrement au second clic |
| Compétition internationale du calendrier | Nom ou note contenant WSPS, monde, world, Europe, Grand Prix, paralympique ou international |
| Fiches / Tableau | Choix mémorisé séparément sur téléphone (fiches par défaut) et sur ordinateur (tableau par défaut) |
| Langue | `?lang=en` dans l'adresse, sinon le dernier choix, sinon la langue de l'appareil |

## Architecture technique

Le site est statique : GitHub Pages sert les fichiers, puis le navigateur lit et écrit directement dans Supabase, sans serveur intermédiaire.

![Architecture : GitHub, navigateur, Supabase](architecture.png)

GitHub ne voit jamais les résultats : il publie le code, et la base Postgres (en couleur) reste la seule source des données. Les règles d'accès de la base décident qui peut écrire.

### Fichiers du dépôt

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure des 5 pages, des boutons et des fenêtres (formulaires) ; balises d'aperçu de partage |
| `style.css` | Mise en page, thèmes clair et sombre, version téléphone, fiches |
| `app.js` | Chargement et enregistrement des données, tableau, palmarès, statistiques, records, calendrier, Instagram, connexion, routage des pages |
| `graphique.js` | Graphique SVG dessiné à la main : vues, saisons, pointillés, courbe de tendance, infobulle ; calcul de la saison (`saisonDe`) |
| `i18n.js` | Tous les textes en français et en anglais, choix de la langue, nombres (virgule en français) |
| `config.js` | Adresse de la base Supabase et clé publique |
| `supabase/schema.sql` | Création complète des tables, des règles d'accès et des droits |
| `supabase/ajout-presentation-calendrier.sql` | Ajout des tables `profil` et `calendrier` à une base existante |
| `.github/workflows/garder-base-active.yml` | Tâche planifiée qui garde la base active |
| `photo.jpg`, `qr-code.svg`, `qr-code.png`, `apercu-partage-2026b.jpg` | Photo, QR code du site, image d'aperçu pour les partages |
| `README.md` | Présentation du projet |
| `docs/documentation.md`, `docs/documentation.pdf` | Cette documentation |

### Choix techniques

- **Aucune étape de construction** : HTML, CSS et JavaScript simples, sans framework ; ce qui est dans le dépôt est ce qui est servi.
- **Bibliothèque** : `@supabase/supabase-js` 2.119.2, chargée depuis jsDelivr.
- **Pages** : une seule page HTML ; l'ancre de l'adresse (`#palmares`…) choisit la section affichée et le menu actif.
- **Graphique** : SVG généré par le script, sans bibliothèque ; tendance par régression linéaire.
- **Langue** : attributs `data-i18n` dans la page, remplacés par les textes de `i18n.js`.
- **Préférences** (thème, langue, fiches/tableau) : gardées dans le navigateur (`localStorage`).
- **Cache** : un numéro de version `?v=…` sur les fichiers CSS et JS force le rechargement après chaque mise à jour.

## Données et sécurité

Toutes les données vivent dans une base Postgres hébergée par Supabase (formule gratuite), en quatre tables. Le script complet est dans `supabase/schema.sql`.

| Table | Contenu | Colonnes principales |
| --- | --- | --- |
| `resultats` | Un match ou une évaluation | `id`, `section` (Compétition / Autre), `categorie`, `saison`, `epreuve`, `competition`, `date`, `lieu`, `titre` (Individuel / Equipe), `clt_match`, `finale` (O/N), `clt_final`, `series` (6 nombres), `score`, `score_finale`, `observation`, `modifie_le` |
| `calendrier` | Une compétition à venir ou passée | `id`, `date_debut`, `date_fin`, `competition`, `lieu`, `epreuves`, `note`, `modifie_le` |
| `profil` | Réglages du site, clé → valeur JSON | `presentation` ({fr, en}), `instagram` (liste de liens) |
| `administrateurs` | E-mails autorisés à modifier | `email` |

### Qui peut faire quoi

La sécurité repose sur les règles d'accès de la base (Row Level Security), pas sur le site : même en contournant la page, personne d'autre ne peut écrire.

| Action | Visiteur (anon) | Connecté non administrateur | Administrateur |
| --- | --- | --- | --- |
| Lire résultats, calendrier, profil | Oui | Oui | Oui |
| Lire la colonne `observation` | Non | Oui | Oui |
| Ajouter, modifier, supprimer | Non | Non | Oui |

- **Administrateur** : la fonction `est_administrateur()` vérifie que l'e-mail de la session figure dans la table `administrateurs`.
- **Clé publique** : `config.js` contient l'adresse de la base et une clé « publishable ». Elles sont publiques par nature et ne donnent que les droits ci-dessus.
- **Connexion** : e-mail et mot de passe gérés par Supabase Auth. La clé secrète (service\_role) et le mot de passe de la base ne sont jamais dans le code.
- **E-mail de contact** : assemblé par le script à l'affichage, pour gêner les robots qui collectent les adresses.

## Exploitation

Le site n'a aucun serveur à entretenir : GitHub publie les fichiers, Supabase garde les données, et une tâche automatique empêche la mise en pause de la base.

### Mise en ligne

1. Modifier les fichiers sur la branche `main` du dépôt `maxdup37/resultats-sportifs`.
2. GitHub Pages publie automatiquement en une à deux minutes.
3. Après une modification de `style.css` ou d'un fichier `.js`, changer le numéro `?v=…` de leurs liens dans `index.html` : les navigateurs chargent ainsi la nouvelle version au lieu de celle en cache.

Les résultats, le calendrier, la présentation et Instagram ne passent pas par GitHub : ils se modifient sur le site, une fois connecté, et sont visibles immédiatement partout.

### Tâche « Garder la base active »

- Fichier `.github/workflows/garder-base-active.yml`, lancé le lundi et le jeudi à 06:17 UTC, et à la demande depuis l'onglet Actions.
- Elle lit un résultat avec la clé publique et échoue si la base ne répond pas 200.
- Raison : Supabase met en pause un projet gratuit après une période sans activité.
- GitHub désactive une tâche programmée après environ 60 jours sans modification du dépôt ; il prévient par e-mail et un clic la réactive.

### Procédures courantes (administrateur)

| Besoin | Procédure |
| --- | --- |
| Se connecter | Bouton silhouette en haut à droite, e-mail et mot de passe ; un point vert indique la connexion |
| Saisir le résultat d'une compétition prévue | Accueil → Prochaines compétitions → « + Résultat », compléter, Enregistrer |
| Saisir un autre résultat | Résultats → « + Ajouter un résultat » |
| Résultat par équipe du même match | ⧉ Dupliquer sur la ligne individuelle |
| Ajouter une compétition au calendrier | Accueil → « + Ajouter une compétition » |
| Changer la présentation | Accueil → « ✎ Modifier la présentation » (texte FR et EN) |
| Ajouter une publication Instagram | Page Instagram → « ✎ Choisir les publications », coller le lien en bas de la liste |
| Sauvegarder les résultats | Résultats → « Exporter (CSV pour Excel) » |

### Dépannage

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| L'ancienne version du site s'affiche | Cache du navigateur | Recharger la page ; vérifier que le numéro `?v=` a changé |
| « Impossible de charger les résultats » | Base en pause ou connexion coupée | Vérifier le projet dans le tableau de bord Supabase et relancer la tâche « Garder la base active » |
| « L'enregistrement a échoué » | Session expirée ou e-mail absent de `administrateurs` | Se déconnecter puis se reconnecter |
| « Cette partie n'est pas encore activée » | Tables `profil` / `calendrier` absentes | Lancer `supabase/ajout-presentation-calendrier.sql` dans le SQL Editor de Supabase |
| Erreur de syntaxe en collant un script SQL depuis un téléphone | Caractère ajouté au collage (souvent une `)` en trop) | Vérifier la fin du script et la ligne indiquée |
| Le partage montre un ancien aperçu | Cache de WhatsApp ou Messenger | Attendre ; l'image d'aperçu change de nom à chaque nouvelle version |

## Limites connues et évolutions possibles

### Limites connues

- **Observations et comptes** : tout compte connecté peut lire les observations côté base. Si l'inscription libre est ouverte dans Supabase, une personne pourrait créer un compte et les lire. À vérifier : Authentication → Sign In / Providers → désactiver « Allow new users to sign up ».
- **Sauvegarde** : seul l'export CSV manuel existe. La formule gratuite de Supabase ne garde pas de sauvegarde téléchargeable.
- **Compétition internationale du calendrier** : reconnue par mots-clés ; un nom sans ces mots (par exemple une ville seule) n'apparaît pas dans la bannière.
- **Dépendances externes** : bibliothèque Supabase (cdn.jsdelivr.net), polices Google Fonts, intégration Instagram. Si l'un de ces services tombe, la partie concernée ne s'affiche pas.
- **Fenêtres d'administration** : en français uniquement.

### Évolutions possibles

| Évolution | Intérêt |
| --- | --- |
| Sauvegarde automatique hebdomadaire des tables dans le dépôt, par la tâche GitHub existante | Aucune perte de données si Supabase a un problème |
| Lignes d'objectif (MQS, objectif de saison) sur le graphique | Situer chaque score par rapport aux minima |
| CV sportif imprimable / PDF | Dossiers de subvention et de sponsoring |
| Section Partenaires (logos) | Visibilité des soutiens |
| Compteur de visites sans pistage | Mesurer l'audience |
| Nom de domaine personnalisé (environ 10 €/an), relié à GitHub Pages | Adresse courte pour cartes de visite et réseaux |
