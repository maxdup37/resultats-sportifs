# Résultats sportifs

Dépôt de suivi des résultats sportifs, créé par **Dupont Maxence**.

## Contenu

- `donnees/resultats.csv` : les résultats, un match par ligne.
- `statistiques.py` : calcule victoires, nuls, défaites et points par équipe.

## Format des données

| Colonne | Description |
|---|---|
| date | Date du match (AAAA-MM-JJ) |
| sport | Sport concerné |
| competition | Nom de la compétition |
| domicile | Équipe à domicile |
| exterieur | Équipe à l'extérieur |
| score_domicile | Score de l'équipe à domicile |
| score_exterieur | Score de l'équipe à l'extérieur |

## Utilisation

```bash
python3 statistiques.py
```

## Auteur

Dupont Maxence
