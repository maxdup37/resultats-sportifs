"""Statistiques à partir de donnees/resultats.csv — Dupont Maxence."""
import csv
from collections import defaultdict
from pathlib import Path

FICHIER = Path(__file__).parent / "donnees" / "resultats.csv"


def main():
    stats = defaultdict(lambda: {"J": 0, "V": 0, "N": 0, "D": 0, "Pts": 0})
    with open(FICHIER, newline="", encoding="utf-8") as f:
        for m in csv.DictReader(f):
            a, b = m["domicile"], m["exterieur"]
            sa, sb = int(m["score_domicile"]), int(m["score_exterieur"])
            for equipe, pour, contre in ((a, sa, sb), (b, sb, sa)):
                s = stats[equipe]
                s["J"] += 1
                if pour > contre:
                    s["V"] += 1; s["Pts"] += 3
                elif pour == contre:
                    s["N"] += 1; s["Pts"] += 1
                else:
                    s["D"] += 1
    if not stats:
        print("Aucun résultat pour l'instant : ajoutez des lignes dans donnees/resultats.csv.")
        return
    print(f"{'Équipe':<25}{'J':>4}{'V':>4}{'N':>4}{'D':>4}{'Pts':>5}")
    for equipe, s in sorted(stats.items(), key=lambda x: -x[1]["Pts"]):
        print(f"{equipe:<25}{s['J']:>4}{s['V']:>4}{s['N']:>4}{s['D']:>4}{s['Pts']:>5}")


if __name__ == "__main__":
    main()
