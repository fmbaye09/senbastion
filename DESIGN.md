# Design System — SENbastion (Flat Design)

Reproduction fidèle du modèle `app-dashboard-template-with-flat-design` (`377278-PC3UFV-522.jpg` + `Fonts.txt`), adapté aux données réelles de conformité Loi n° 2026-20.

## Polices (`Fonts.txt`)
- **Titres, étiquettes & axes** : `Advent Pro` (`500`, `600`, `700`).
- **Corps & valeurs** : `Lato` (`400`, `700`).
- **Logs, références & compteurs** : `JetBrains Mono` en `tabular-nums`.

## Palette Flat exacte
- **Fond extérieur** : `#DFDFDF` (sombre `#0D1519`)
- **Fenêtre applicative** : `#F6F7F8` (sombre `#142128`)
- **Rail d'icônes gauche (`72px`)** : `#2B5B6C` avec découpe active blanche `#F6F7F8` + icône `#F7846E`
- **Corail (`Priorités 24 h`, KPI `Échéance 24 h`, courbe & jours critiques)** : `#F7846E`
- **Cyan (`Dossiers Art. 35`, bouton principal)** : `#00A6B6`
- **Menthe (`Menaces`, KPI `Visas validés`, barre de courbe & jours dans les délais)** : `#00C997`
- **Ambre (`Maturité 2026-20`, bloc `Exports PDF Art. 35`, carrés de tâches)** : `#FFCE71`
- **Contours encadrés (`Statistiques`, `Calendrier 24 h`, `Registre`)** : `1.5px solid #2B5B6C`

## Structure (3 rangées)
1. **Rangée 1** : `Priorités 24 h` (corail + carrés jaunes + rail blanc/cyan) | `Statistiques` (encadrée pétrole + courbe corail + curseur menthe) | `Menaces` (menthe + donut plat + légende 2×2).
2. **Rangée 2** : 4 cartes KPI plates (`Échéance 24 h` corail, `Dossiers Art. 35` cyan, `Maturité 2026-20` ambre, `Visas validés` menthe).
3. **Rangée 3** : `Exports PDF Art. 35` (ambre + pilules blanches + chiffres pétrole) | `Calendrier 24 h` (encadrée pétrole + matrice de 24 carrés menthe/corail + événements + rail vertical menthe).
4. **Registre complet** : tableau filtrable en dessous avec accès direct aux dossiers et exports PDF.
